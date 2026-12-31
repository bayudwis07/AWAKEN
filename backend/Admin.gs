/**
 * AWAKEN — Admin.gs
 * Admin-only operations. The router (Code.gs) checks Role === ADMIN on the server before any of these run,
 * and every change is written to ACTIVITY_LOGS. Admins never see password hashes, salts or OTPs.
 */

function adminStats() {
  var users = dbAll('USERS');
  var by = function (key) { var o = {}; users.forEach(function (u) { var k = u[key] || '—'; o[k] = (o[k] || 0) + 1; }); return o; };
  var today = localDateKey(new Date(), APP.DEFAULT_TIMEZONE);
  var regs = {}, completions = {};
  for (var i = 29; i >= 0; i--) { var k = shiftDateKey(today, -i); regs[k] = 0; completions[k] = 0; }
  users.forEach(function (u) { var k = localDateKey(new Date(u.CreatedAt), APP.DEFAULT_TIMEZONE); if (regs[k] !== undefined) regs[k]++; });
  var totalCompleted = 0, totalExp = 0;
  dbAll('QUEST_HISTORY').forEach(function (h) {
    if (h.CompletionStatus !== 'COMPLETED') return;
    totalCompleted++; totalExp += toNum(h.EXPGranted, 0);
    var k = String(h.CompletionDate).slice(0, 10);
    if (completions[k] !== undefined) completions[k]++;
  });
  var activeToday = {};
  dbAll('DAILY_ACTIVITY').forEach(function (a) { if (a.ActivityDate === today && a.Status === 'COMPLETED') activeToday[a.UserID] = true; });
  return {
    totalUsers: users.length, byStatus: by('Status'), byOccupation: by('Occupation'), byRank: by('Rank'), byRole: by('Role'),
    registrations: Object.keys(regs).map(function (k) { return { date: k, count: regs[k] }; }),
    completions: Object.keys(completions).map(function (k) { return { date: k, count: completions[k] }; }),
    totalCompleted: totalCompleted, totalExpGranted: totalExp, activeToday: Object.keys(activeToday).length,
    totalQuests: dbAll('QUESTS').length
  };
}

function adminListUsers(data) {
  var q = String(data.q || '').toLowerCase().trim();
  var rows = dbAll('USERS').filter(function (u) {
    if (data.occupation && u.Occupation !== data.occupation) return false;
    if (data.rank && u.Rank !== data.rank) return false;
    if (data.status && u.Status !== data.status) return false;
    if (data.role && u.Role !== data.role) return false;
    if (q && (u.Username + ' ' + u.FullName + ' ' + u.Email).toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
  var sort = ['CreatedAt', 'Level', 'TotalEXP', 'Username'].indexOf(data.sort) > -1 ? data.sort : 'CreatedAt';
  var dir = data.dir === 'asc' ? 1 : -1;
  rows.sort(function (a, b) {
    var x = sort === 'Username' ? String(a[sort]).toLowerCase() : (sort === 'CreatedAt' ? a[sort] : toNum(a[sort], 0));
    var y = sort === 'Username' ? String(b[sort]).toLowerCase() : (sort === 'CreatedAt' ? b[sort] : toNum(b[sort], 0));
    return x < y ? -dir : x > y ? dir : 0;
  });
  var page = paginate(rows, data.page, data.pageSize);
  page.items = page.items.map(publicUser);
  return page;
}

function adminGetUser(data) {
  var u = findUserById(reqStr(data, 'userId'));
  if (!u) fail('NOT_FOUND', 'User not found.', 404);
  var agg = userAggregates(u);
  return {
    user: publicUser(u), level: levelInfo(u.TotalEXP), stats: statsView(getStatsRow(u.UserID)), streak: computeStreak(u),
    totalCompleted: agg.total, byCategory: agg.byCategory,
    achievements: dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === u.UserID; }).length,
    quests: dbFilter('QUESTS', function (q) { return q.UserID === u.UserID; }).length,
    lockedUntil: u.LockedUntil || '',
    logs: dbFilter('ACTIVITY_LOGS', function (r) { return r.UserID === u.UserID; }).slice(-20).reverse()
      .map(function (r) { return { action: r.Action, description: r.Description, at: r.Timestamp }; })
  };
}

function adminSetUserStatus(admin, data) {
  var userId = reqStr(data, 'userId');
  var status = reqStr(data, 'status', { oneOf: [USER_STATUS.ACTIVE, USER_STATUS.INACTIVE, USER_STATUS.SUSPENDED] });
  var reason = cleanText(reqStr(data, 'reason', { optional: true, max: 200 }));
  if (userId === admin.UserID) fail('FORBIDDEN', 'You cannot change your own status.', 403);
  return withLock(function () {
    var u = findUserById(userId);
    if (!u) fail('NOT_FOUND', 'User not found.', 404);
    if (u.Status === USER_STATUS.PENDING && status === USER_STATUS.ACTIVE) fail('INVALID_STATE', 'Unverified accounts are activated by email verification.');
    dbUpdate('USERS', u, { Status: status, FailedLogins: 0, LockedUntil: '', UpdatedAt: nowIso() });
    if (status !== USER_STATUS.ACTIVE) revokeAllSessions(u.UserID);
    logActivity(admin.UserID, 'ADMIN_SET_STATUS', u.Username + ' → ' + status + (reason ? ' (' + reason + ')' : ''));
    return { user: publicUser(u) };
  });
}

function adminSetUserRole(admin, data) {
  var userId = reqStr(data, 'userId');
  var role = reqStr(data, 'role', { oneOf: [ROLES.USER, ROLES.ADMIN] });
  if (userId === admin.UserID) fail('FORBIDDEN', 'You cannot change your own role.', 403);
  return withLock(function () {
    var u = findUserById(userId);
    if (!u) fail('NOT_FOUND', 'User not found.', 404);
    if (u.Status !== USER_STATUS.ACTIVE) fail('INVALID_STATE', 'Only active users can change role.');
    dbUpdate('USERS', u, { Role: role, UpdatedAt: nowIso() });
    revokeAllSessions(u.UserID); // new permissions take effect on next sign-in
    logActivity(admin.UserID, 'ADMIN_SET_ROLE', u.Username + ' → ' + role);
    return { user: publicUser(u) };
  });
}

/** Secure reset: emails the user a reset code and signs them out. The admin never sets or sees a password. */
function adminResetPassword(admin, data) {
  var userId = reqStr(data, 'userId');
  return withLock(function () {
    var u = findUserById(userId);
    if (!u) fail('NOT_FOUND', 'User not found.', 404);
    if (u.Status !== USER_STATUS.ACTIVE) fail('INVALID_STATE', 'Only active users can receive a reset code.');
    var otp = issueOtp(u, OTP_PURPOSE.RESET);
    revokeAllSessions(u.UserID);
    dbUpdate('USERS', u, { FailedLogins: 0, LockedUntil: '', UpdatedAt: nowIso() });
    logActivity(admin.UserID, 'ADMIN_RESET_PASSWORD', 'Reset code sent to ' + u.Username);
    return { sent: true, expiresAt: otp.expiresAt };
  });
}

/* ---------------- Quest templates ---------------- */

function templateView_(t) {
  return { id: t.TemplateID, occupation: t.Occupation, title: t.QuestTitle, description: t.Description, category: t.Category,
    difficulty: t.Difficulty, type: t.QuestType, relatedStat: t.RelatedStat, active: toBool(t.Active) };
}

function adminListTemplates() { return { items: dbAll('QUEST_TEMPLATES').map(templateView_) }; }

function templateFields_(data) {
  return {
    Occupation: reqStr(data, 'occupation', { oneOf: OCCUPATIONS }),
    QuestTitle: cleanText(reqStr(data, 'title', { min: 2, max: 100 })),
    Description: cleanText(reqStr(data, 'description', { optional: true, max: 500 })),
    Category: reqStr(data, 'category', { oneOf: CATEGORIES }),
    Difficulty: reqStr(data, 'difficulty', { oneOf: DIFFICULTIES }),
    QuestType: reqStr(data, 'type', { oneOf: QUEST_TYPES }),
    RelatedStat: reqStr(data, 'relatedStat', { oneOf: STATS }),
    Active: toBool(data.active) ? 'true' : 'false'
  };
}

function adminSaveTemplate(admin, data) {
  var f = templateFields_(data);
  return withLock(function () {
    var row;
    if (data.id) {
      row = dbFind('QUEST_TEMPLATES', function (t) { return t.TemplateID === data.id; });
      if (!row) fail('NOT_FOUND', 'Template not found.', 404);
      dbUpdate('QUEST_TEMPLATES', row, f);
    } else {
      f.TemplateID = newId('TPL'); f.CreatedAt = nowIso();
      row = dbInsert('QUEST_TEMPLATES', f);
    }
    logActivity(admin.UserID, 'ADMIN_TEMPLATE_SAVE', f.QuestTitle);
    return { template: templateView_(row) };
  });
}

function adminDeleteTemplate(admin, data) {
  var id = reqStr(data, 'id');
  return withLock(function () {
    var row = dbFind('QUEST_TEMPLATES', function (t) { return t.TemplateID === id; });
    if (!row) fail('NOT_FOUND', 'Template not found.', 404);
    dbDelete('QUEST_TEMPLATES', row);
    logActivity(admin.UserID, 'ADMIN_TEMPLATE_DELETE', row.QuestTitle);
    return { deleted: id };
  });
}

/* ---------------- Game config: EXP rewards, stat points, daily cap, rank requirements ---------------- */

function adminGetConfig() {
  return {
    EXP_REWARDS: getConfig('EXP_REWARDS'), STAT_POINTS: getConfig('STAT_POINTS'), MAX_DAILY_EXP: getConfig('MAX_DAILY_EXP'),
    LEVEL_BASE: getConfig('LEVEL_BASE'), LEVEL_EXPONENT: getConfig('LEVEL_EXPONENT'), RANK_REQUIREMENTS: rankTable_()
  };
}

function validDifficultyMap_(obj, max, name) {
  if (!obj || typeof obj !== 'object') fail('VALIDATION', name + ' is required');
  var out = {};
  DIFFICULTIES.forEach(function (d) {
    var n = Number(obj[d]);
    if (!isFinite(n) || n < 0 || n > max || Math.floor(n) !== n) fail('VALIDATION', name + '.' + d + ' must be a whole number from 0 to ' + max);
    out[d] = n;
  });
  return out;
}

function adminUpdateConfig(admin, data) {
  var changes = {};
  if (data.EXP_REWARDS !== undefined) changes.EXP_REWARDS = validDifficultyMap_(data.EXP_REWARDS, 10000, 'EXP_REWARDS');
  if (data.STAT_POINTS !== undefined) changes.STAT_POINTS = validDifficultyMap_(data.STAT_POINTS, 100, 'STAT_POINTS');
  if (data.MAX_DAILY_EXP !== undefined) {
    var cap = Number(data.MAX_DAILY_EXP);
    if (!isFinite(cap) || cap < 0 || cap > 100000) fail('VALIDATION', 'MAX_DAILY_EXP must be 0 (no cap) to 100000');
    changes.MAX_DAILY_EXP = Math.floor(cap);
  }
  if (data.LEVEL_BASE !== undefined) {
    var b = Number(data.LEVEL_BASE);
    if (!isFinite(b) || b < 10 || b > 10000) fail('VALIDATION', 'LEVEL_BASE must be 10 to 10000');
    changes.LEVEL_BASE = b;
  }
  if (data.LEVEL_EXPONENT !== undefined) {
    var x = Number(data.LEVEL_EXPONENT);
    if (!isFinite(x) || x < 1 || x > 3) fail('VALIDATION', 'LEVEL_EXPONENT must be 1 to 3');
    changes.LEVEL_EXPONENT = x;
  }
  if (data.RANK_REQUIREMENTS !== undefined) {
    var list = data.RANK_REQUIREMENTS;
    if (!Array.isArray(list) || list.length < 2 || list.length > 20) fail('VALIDATION', 'RANK_REQUIREMENTS must list 2 to 20 ranks');
    var prev = null;
    changes.RANK_REQUIREMENTS = list.map(function (r, i) {
      var rank = cleanText(r.rank, 12), title = cleanText(r.title, 30);
      var lv = Math.floor(Number(r.minLevel)), ach = Math.floor(Number(r.minAchievements));
      if (!rank || !isFinite(lv) || !isFinite(ach) || lv < 1 || ach < 0) fail('VALIDATION', 'Rank row ' + (i + 1) + ' is invalid');
      if (i === 0 && lv !== 1) fail('VALIDATION', 'The first rank must start at level 1');
      if (prev && (lv < prev.minLevel || ach < prev.minAchievements)) fail('VALIDATION', 'Ranks must be in ascending order');
      prev = { rank: rank, title: title, minLevel: lv, minAchievements: ach };
      return prev;
    });
  }
  if (!Object.keys(changes).length) fail('VALIDATION', 'Nothing to update');
  return withLock(function () {
    Object.keys(changes).forEach(function (k) { setConfig(k, changes[k]); });
    logActivity(admin.UserID, 'ADMIN_CONFIG_UPDATE', 'Updated ' + Object.keys(changes).join(', '));
    return adminGetConfig();
  });
}

/* ---------------- Achievements ---------------- */

function adminListAchievements() {
  var counts = {};
  dbAll('USER_ACHIEVEMENTS').forEach(function (r) { counts[r.AchievementID] = (counts[r.AchievementID] || 0) + 1; });
  return { items: dbAll('ACHIEVEMENTS').map(function (a) {
    var v = achievementView(a); v.active = toBool(a.Active); v.unlockedBy = counts[a.AchievementID] || 0; return v;
  }) };
}

var REQUIREMENT_RE_ = /^(QUESTS_COMPLETED|LEVEL|TOTAL_EXP|STREAK|DAILY_COMPLETED|MORNING_QUEST|CATEGORY_[A-Za-z ]+|DIFFICULTY_[A-Za-z]+)$/;

function adminSaveAchievement(admin, data) {
  var type = reqStr(data, 'requirementType', { pattern: REQUIREMENT_RE_ });
  if (type.indexOf('CATEGORY_') === 0 && CATEGORIES.indexOf(type.slice(9)) === -1) fail('VALIDATION', 'Unknown category in requirementType');
  if (type.indexOf('DIFFICULTY_') === 0 && DIFFICULTIES.indexOf(type.slice(11)) === -1) fail('VALIDATION', 'Unknown difficulty in requirementType');
  var value = Math.floor(Number(data.requirementValue));
  if (!isFinite(value) || value < 1 || value > 1000000) fail('VALIDATION', 'requirementValue must be a positive number');
  var icon = reqStr(data, 'icon', { optional: true, def: 'bi-award', pattern: /^bi-[a-z0-9-]{1,40}$/ });
  var f = {
    AchievementName: cleanText(reqStr(data, 'name', { min: 2, max: 60 })),
    AchievementNameID: cleanText(reqStr(data, 'nameId', { optional: true, max: 60 })),
    Description: cleanText(reqStr(data, 'description', { max: 200 })),
    DescriptionID: cleanText(reqStr(data, 'descriptionId', { optional: true, max: 200 })),
    Rarity: reqStr(data, 'rarity', { oneOf: RARITIES }), Icon: icon, RequirementType: type, RequirementValue: value,
    Active: toBool(data.active) ? 'true' : 'false'
  };
  return withLock(function () {
    var row;
    if (data.id) {
      row = dbFind('ACHIEVEMENTS', function (a) { return a.AchievementID === data.id; });
      if (!row) fail('NOT_FOUND', 'Achievement not found.', 404);
      dbUpdate('ACHIEVEMENTS', row, f);
    } else {
      f.AchievementID = newId('ACH');
      row = dbInsert('ACHIEVEMENTS', f);
    }
    CacheService.getScriptCache().remove('achievements_all');
    logActivity(admin.UserID, 'ADMIN_ACHIEVEMENT_SAVE', f.AchievementName);
    return { achievement: achievementView(row) };
  });
}

function adminDeleteAchievement(admin, data) {
  var id = reqStr(data, 'id');
  return withLock(function () {
    var row = dbFind('ACHIEVEMENTS', function (a) { return a.AchievementID === id; });
    if (!row) fail('NOT_FOUND', 'Achievement not found.', 404);
    if (dbFind('USER_ACHIEVEMENTS', function (r) { return r.AchievementID === id; })) fail('IN_USE', 'Users have unlocked this achievement. Deactivate it instead.');
    dbDelete('ACHIEVEMENTS', row);
    CacheService.getScriptCache().remove('achievements_all');
    logActivity(admin.UserID, 'ADMIN_ACHIEVEMENT_DELETE', row.AchievementName);
    return { deleted: id };
  });
}

/* ---------------- Settings & logs ---------------- */

function adminUpdateSettings(admin, data) {
  var keys = Object.keys(data || {}).filter(function (k) { return DEFAULT_SETTINGS.hasOwnProperty(k); });
  if (!keys.length) fail('VALIDATION', 'Nothing to update');
  var clean = {};
  keys.forEach(function (k) {
    var v = String(data[k]);
    if (k === 'REGISTRATION_OPEN' || k === 'MAINTENANCE_MODE') v = toBool(v) ? 'true' : 'false';
    else if (k === 'DEFAULT_LANGUAGE') { if (APP.LANGUAGES.indexOf(v) === -1) fail('VALIDATION', 'Invalid language'); }
    else if (k === 'SUPPORT_EMAIL') { v = v.trim() ? validateEmail(v) : ''; }
    else v = cleanText(v, k === 'ANNOUNCEMENT' ? 300 : 60);
    clean[k] = v;
  });
  return withLock(function () {
    keys.forEach(function (k) { setSetting(k, clean[k]); });
    logActivity(admin.UserID, 'ADMIN_SETTINGS_UPDATE', 'Updated ' + keys.join(', '));
    return getAllSettings();
  });
}

function adminListLogs(data) {
  var q = String(data.q || '').toLowerCase();
  var names = {};
  dbAll('USERS').forEach(function (u) { names[u.UserID] = u.Username; });
  var rows = dbAll('ACTIVITY_LOGS').filter(function (r) {
    if (data.action && r.Action !== data.action) return false;
    if (data.userId && r.UserID !== data.userId) return false;
    if (q && (r.Action + ' ' + r.Description + ' ' + (names[r.UserID] || '')).toLowerCase().indexOf(q) === -1) return false;
    return true;
  }).reverse();
  var page = paginate(rows, data.page, data.pageSize);
  page.items = page.items.map(function (r) {
    return { id: r.LogID, userId: r.UserID, username: names[r.UserID] || '', action: r.Action, description: r.Description, at: r.Timestamp, ip: r.IPAddress };
  });
  return page;
}
