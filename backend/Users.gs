/**
 * AWAKEN — Users.gs
 * User lookup, the public user shape, profile/preferences, password change and the dashboard payload.
 */

var AVATARS = ['sword', 'shield', 'flame', 'moon', 'star', 'bolt', 'book', 'crown', 'leaf', 'mountain', 'compass', 'gem'];

function findUserById(id) { return id ? dbFind('USERS', function (r) { return r.UserID === id; }) : null; }
function findUserByEmail(email) { email = normalizeEmail(email); return dbFind('USERS', function (r) { return String(r.Email).toLowerCase() === email; }); }
function findUserByUsername(u) { u = String(u || '').toLowerCase(); return dbFind('USERS', function (r) { return String(r.Username).toLowerCase() === u; }); }
function findUserByLogin(id) { id = String(id || '').trim(); return id.indexOf('@') > -1 ? findUserByEmail(id) : findUserByUsername(id); }

/** The only user shape that ever leaves the server: no hashes, salts, wraps or lockout fields. */
function publicUser(u) {
  return {
    userId: u.UserID, username: u.Username, fullName: u.FullName, displayName: u.DisplayName || u.FullName,
    email: u.Email, role: u.Role, occupation: u.Occupation, language: u.Language, theme: u.Theme,
    timeZone: u.TimeZone || APP.DEFAULT_TIMEZONE, dateOfBirth: u.DateOfBirth || '', bio: u.Bio || '',
    avatar: u.Avatar || 'sword', level: toNum(u.Level, 1), totalExp: toNum(u.TotalEXP, 0), rank: u.Rank || 'F',
    status: u.Status, createdAt: u.CreatedAt, lastLoginAt: u.LastLoginAt || ''
  };
}

function validateDob_(dob) {
  if (!dob) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(Date.parse(dob + 'T00:00:00Z'))) fail('VALIDATION', 'Date of birth is invalid');
  if (dob > new Date().toISOString().slice(0, 10) || dob < '1900-01-01') fail('VALIDATION', 'Date of birth is invalid');
  return dob;
}

function getProfile(user) {
  var agg = userAggregates(user);
  var achCount = dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === user.UserID; }).length;
  var rankHistory = dbFilter('ACTIVITY_LOGS', function (r) { return r.UserID === user.UserID && r.Action === 'RANK_UP'; })
    .map(function (r) { return { description: r.Description, at: r.Timestamp }; }).reverse();
  return {
    user: publicUser(user), level: levelInfo(user.TotalEXP), rank: computeRank(toNum(user.Level, 1), achCount),
    stats: statsView(getStatsRow(user.UserID)), streak: computeStreak(user), totalCompleted: agg.total,
    achievementCount: achCount, rankHistory: rankHistory, avatars: AVATARS
  };
}

function updateProfile(user, data) {
  var changes = { UpdatedAt: nowIso() };
  if (data.fullName !== undefined) changes.FullName = cleanText(reqStr(data, 'fullName', { min: 2, max: 80 }));
  if (data.displayName !== undefined) changes.DisplayName = cleanText(reqStr(data, 'displayName', { optional: true, max: 40 }));
  if (data.bio !== undefined) changes.Bio = cleanText(reqStr(data, 'bio', { optional: true, max: 280 }));
  if (data.occupation !== undefined) changes.Occupation = reqStr(data, 'occupation', { oneOf: OCCUPATIONS });
  if (data.avatar !== undefined) changes.Avatar = reqStr(data, 'avatar', { oneOf: AVATARS });
  if (data.dateOfBirth !== undefined) changes.DateOfBirth = validateDob_(reqStr(data, 'dateOfBirth', { optional: true }));
  if (data.timeZone !== undefined) {
    var tz = reqStr(data, 'timeZone');
    if (!isValidTimeZone(tz)) fail('VALIDATION', 'Time zone is invalid');
    changes.TimeZone = tz;
  }
  if (data.language !== undefined) changes.Language = reqStr(data, 'language', { oneOf: APP.LANGUAGES });
  if (data.theme !== undefined) changes.Theme = reqStr(data, 'theme', { oneOf: APP.THEMES });
  return withLock(function () {
    var fresh = findUserById(user.UserID);
    dbUpdate('USERS', fresh, changes);
    logActivity(user.UserID, 'PROFILE_UPDATE', 'Updated: ' + Object.keys(changes).filter(function (k) { return k !== 'UpdatedAt'; }).join(', '));
    return { user: publicUser(fresh) };
  });
}

function updatePreferences(user, data) {
  var changes = { UpdatedAt: nowIso() };
  if (data.language !== undefined) changes.Language = reqStr(data, 'language', { oneOf: APP.LANGUAGES });
  if (data.theme !== undefined) changes.Theme = reqStr(data, 'theme', { oneOf: APP.THEMES });
  return withLock(function () {
    var fresh = findUserById(user.UserID);
    dbUpdate('USERS', fresh, changes);
    return { user: publicUser(fresh) };
  });
}

function changePassword(user, data) {
  rateLimit('chpw', user.UserID, 5, 900);
  var current = reqStr(data, 'currentPassword', { max: 128 });
  var pw = String(data.newPassword || '');
  validatePassword(pw, data.confirmPassword);
  if (!verifyPassword(current, user)) fail('INVALID_CREDENTIALS', 'Current password is incorrect.', 400);
  var h = hashPassword(pw);
  return withLock(function () {
    var fresh = findUserById(user.UserID);
    h.UpdatedAt = nowIso();
    dbUpdate('USERS', fresh, h);
    // keep the current session, sign out everywhere else
    var others = dbFilter('SESSIONS', function (r) { return r.UserID === user.UserID && r.Status === 'ACTIVE' && r.TokenHash !== user._tokenHash; });
    if (others.length) {
      CacheService.getScriptCache().removeAll(others.map(function (r) { return 'sess_' + r.TokenHash; }));
      others.forEach(function (r) { r.Status = 'REVOKED'; });
      dbUpdateMany('SESSIONS', others);
    }
    logActivity(user.UserID, 'PASSWORD_CHANGE', 'Password changed; other sessions signed out');
    return { changed: true };
  });
}

/** Creates the starter quests for a newly verified user from the templates of their occupation + General. */
function seedQuestsForUser(user) {
  var t = nowIso();
  var tpl = dbFilter('QUEST_TEMPLATES', function (r) { return toBool(r.Active) && (r.Occupation === user.Occupation || r.Occupation === 'General'); });
  var rewards = getConfig('EXP_REWARDS');
  dbInsertMany('QUESTS', tpl.map(function (q) {
    return { QuestID: newId('QST'), UserID: user.UserID, QuestTitle: q.QuestTitle, Description: q.Description, Category: q.Category,
      Difficulty: q.Difficulty, QuestType: q.QuestType, EXPReward: toNum(rewards[q.Difficulty], 0), RelatedStat: q.RelatedStat,
      Deadline: '', Status: QUEST_STATUS.AVAILABLE, Progress: 0, RecurringSchedule: RECURRING[q.QuestType] || 'NONE',
      LastCompletedPeriod: '', CompletionDate: '', TemplateID: q.TemplateID, CreatedAt: t, UpdatedAt: t };
  }));
  return tpl.length;
}

/** One call returns everything the dashboard renders. */
function getDashboard(user) {
  user = rolloverIfNeeded(user);
  var tz = user.TimeZone || APP.DEFAULT_TIMEZONE;
  var today = localDateKey(new Date(), tz);
  var agg = userAggregates(user);
  var userAch = dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === user.UserID; });
  var achMap = {};
  allAchievements().forEach(function (a) { achMap[a.AchievementID] = a; });
  var recentAch = userAch.slice().sort(function (a, b) { return a.UnlockedAt < b.UnlockedAt ? 1 : -1; }).slice(0, 5)
    .map(function (r) { return achievementView(achMap[r.AchievementID], r.UnlockedAt); }).filter(Boolean);

  var days = [];
  for (var i = 29; i >= 0; i--) {
    var k = shiftDateKey(today, -i), d = agg.byDay[k] || { count: 0, exp: 0 };
    days.push({ date: k, count: d.count, exp: d.exp });
  }
  var activity = dbFilter('ACTIVITY_LOGS', function (r) { return r.UserID === user.UserID; }).slice(-15).reverse()
    .map(function (r) { return { action: r.Action, description: r.Description, at: r.Timestamp }; });
  var quests = dbFilter('QUESTS', function (q) { return q.UserID === user.UserID; }).map(function (q) { return questView(q, today); });
  var statusCounts = {};
  quests.forEach(function (q) { statusCounts[q.status] = (statusCounts[q.status] || 0) + 1; });

  return {
    user: publicUser(user),
    today: today,
    level: levelInfo(user.TotalEXP),
    rank: computeRank(toNum(user.Level, 1), userAch.length),
    stats: statsView(getStatsRow(user.UserID)),
    streak: computeStreak(user),
    daily: dailySummary(user, today, quests),
    last30: days,
    byCategory: agg.byCategory,
    statusCounts: statusCounts,
    totalCompleted: agg.total,
    expToday: agg.byDay[today] ? agg.byDay[today].exp : 0,
    maxDailyExp: toNum(getConfig('MAX_DAILY_EXP'), 0),
    recentAchievements: recentAch,
    achievementCount: userAch.length,
    activity: activity,
    announcement: getSetting('ANNOUNCEMENT') || ''
  };
}

function getActivity(user, data) {
  var rows = dbFilter('ACTIVITY_LOGS', function (r) { return r.UserID === user.UserID; }).reverse()
    .map(function (r) { return { action: r.Action, description: r.Description, at: r.Timestamp }; });
  return paginate(rows, data.page, data.pageSize);
}
