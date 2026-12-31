/**
 * AWAKEN — Quests.gs
 * Quest CRUD, the quest state machine, EXP-granting completion, history and the daily system.
 *
 * EXP is never taken from the client: it comes from SYSTEM_CONFIG.EXP_REWARDS at completion time.
 * Duplicate completions are blocked by a unique (QuestID, PeriodKey) record in QUEST_HISTORY checked under the lock.
 * Recurring quests (Daily/Weekly/Monthly) can be completed once per day/ISO week/month.
 */

function userTz_(user) { return user.TimeZone || APP.DEFAULT_TIMEZONE; }

function ownQuest_(user, questId) {
  var q = dbFind('QUESTS', function (r) { return r.QuestID === questId; });
  if (!q || q.UserID !== user.UserID) fail('NOT_FOUND', 'Quest not found.', 404); // same answer for "not yours"
  return q;
}

/** Status as the user should see it today (recurring quests reset each period, overdue ones expire). */
function questView(q, todayKey) {
  var schedule = q.RecurringSchedule || 'NONE';
  var status = q.Status;
  var currentPeriod = periodKey(schedule, todayKey);
  if (schedule !== 'NONE') {
    if (q.LastCompletedPeriod === currentPeriod) status = QUEST_STATUS.COMPLETED;
    else if (status === QUEST_STATUS.COMPLETED) status = QUEST_STATUS.AVAILABLE;
  }
  if ((status === QUEST_STATUS.AVAILABLE || status === QUEST_STATUS.IN_PROGRESS) && q.Deadline && String(q.Deadline).slice(0, 10) < todayKey) status = QUEST_STATUS.EXPIRED;
  return {
    id: q.QuestID, title: q.QuestTitle, description: q.Description, category: q.Category, difficulty: q.Difficulty,
    type: q.QuestType, expReward: toNum(getConfig('EXP_REWARDS')[q.Difficulty], toNum(q.EXPReward, 0)), relatedStat: q.RelatedStat,
    deadline: q.Deadline ? String(q.Deadline).slice(0, 10) : '', status: status, progress: toNum(q.Progress, 0),
    recurring: schedule, completionDate: q.CompletionDate || '', createdAt: q.CreatedAt, fromTemplate: !!q.TemplateID
  };
}

function listQuests(user, data) {
  data = data || {};
  var today = localDateKey(new Date(), userTz_(user));
  var items = dbFilter('QUESTS', function (q) { return q.UserID === user.UserID; }).map(function (q) { return questView(q, today); });
  if (data.status) items = items.filter(function (q) { return q.status === data.status; });
  if (data.type) items = items.filter(function (q) { return q.type === data.type; });
  if (data.category) items = items.filter(function (q) { return q.category === data.category; });
  if (data.q) { var s = String(data.q).toLowerCase(); items = items.filter(function (q) { return (q.title + ' ' + q.description).toLowerCase().indexOf(s) > -1; }); }
  var order = {}; [QUEST_STATUS.IN_PROGRESS, QUEST_STATUS.AVAILABLE, QUEST_STATUS.COMPLETED, QUEST_STATUS.EXPIRED, QUEST_STATUS.FAILED].forEach(function (s, i) { order[s] = i; });
  items.sort(function (a, b) { return (order[a.status] - order[b.status]) || (a.createdAt < b.createdAt ? 1 : -1); });
  return { items: items, today: today };
}

function questFields_(data, partial) {
  var f = {};
  var has = function (k) { return !partial || data[k] !== undefined; };
  if (has('title')) f.QuestTitle = cleanText(reqStr(data, 'title', { min: 2, max: 100 }));
  if (has('description')) f.Description = cleanText(reqStr(data, 'description', { optional: true, max: 500 }));
  if (has('category')) f.Category = reqStr(data, 'category', { oneOf: CATEGORIES });
  if (has('difficulty')) f.Difficulty = reqStr(data, 'difficulty', { oneOf: DIFFICULTIES });
  if (has('type')) { f.QuestType = reqStr(data, 'type', { oneOf: QUEST_TYPES }); f.RecurringSchedule = RECURRING[f.QuestType] || 'NONE'; }
  if (has('relatedStat')) f.RelatedStat = reqStr(data, 'relatedStat', { oneOf: STATS });
  if (has('deadline')) {
    var d = reqStr(data, 'deadline', { optional: true });
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d + 'T00:00:00Z')))) fail('VALIDATION', 'Deadline must be a date (YYYY-MM-DD)');
    f.Deadline = d;
  }
  if (f.Difficulty) f.EXPReward = toNum(getConfig('EXP_REWARDS')[f.Difficulty], 0);
  return f;
}

function createQuest(user, data) {
  var f = questFields_(data, false);
  var count = dbFilter('QUESTS', function (q) { return q.UserID === user.UserID; }).length;
  if (count >= 300) fail('LIMIT', 'You have reached the maximum of 300 quests. Delete some first.');
  return withLock(function () {
    var t = nowIso();
    f.QuestID = newId('QST'); f.UserID = user.UserID; f.Status = QUEST_STATUS.AVAILABLE; f.Progress = 0;
    f.LastCompletedPeriod = ''; f.CompletionDate = ''; f.TemplateID = ''; f.CreatedAt = t; f.UpdatedAt = t;
    dbInsert('QUESTS', f);
    logActivity(user.UserID, 'QUEST_CREATE', f.QuestTitle);
    return { quest: questView(f, localDateKey(new Date(), userTz_(user))) };
  });
}

function updateQuest(user, data) {
  var id = reqStr(data, 'id');
  var f = questFields_(data, true);
  return withLock(function () {
    var q = ownQuest_(user, id);
    if (q.Status === QUEST_STATUS.COMPLETED && (q.RecurringSchedule || 'NONE') === 'NONE') fail('INVALID_STATE', 'Completed quests cannot be edited.');
    f.UpdatedAt = nowIso();
    dbUpdate('QUESTS', q, f);
    return { quest: questView(q, localDateKey(new Date(), userTz_(user))) };
  });
}

function deleteQuest(user, data) {
  var id = reqStr(data, 'id');
  return withLock(function () {
    var q = ownQuest_(user, id);
    dbDelete('QUESTS', q);
    logActivity(user.UserID, 'QUEST_DELETE', q.QuestTitle);
    return { deleted: id }; // history rows are kept so earned EXP stays auditable
  });
}

/** start / cancel / fail / progress — small transitions on one quest. */
function transitionQuest(user, data, action) {
  var id = reqStr(data, 'id');
  return withLock(function () {
    var q = ownQuest_(user, id);
    var today = localDateKey(new Date(), userTz_(user));
    var view = questView(q, today);
    var ch = { UpdatedAt: nowIso() };
    if (action === 'start') {
      if (view.status !== QUEST_STATUS.AVAILABLE) fail('INVALID_STATE', 'Only available quests can be started.');
      ch.Status = QUEST_STATUS.IN_PROGRESS;
    } else if (action === 'cancel') {
      if (view.status !== QUEST_STATUS.IN_PROGRESS) fail('INVALID_STATE', 'Only quests in progress can be cancelled.');
      ch.Status = QUEST_STATUS.AVAILABLE; ch.Progress = 0;
    } else if (action === 'fail') {
      if (view.status !== QUEST_STATUS.IN_PROGRESS && view.status !== QUEST_STATUS.AVAILABLE) fail('INVALID_STATE', 'This quest cannot be marked as failed.');
      if (q.RecurringSchedule && q.RecurringSchedule !== 'NONE') fail('INVALID_STATE', 'Recurring quests reset by themselves; skip them instead.');
      ch.Status = QUEST_STATUS.FAILED;
      dbInsert('QUEST_HISTORY', { HistoryID: newId('HIS'), QuestID: q.QuestID, UserID: user.UserID, PeriodKey: 'ONCE',
        CompletionDate: Utilities.formatDate(new Date(), userTz_(user), 'yyyy-MM-dd HH:mm'), EXPGranted: 0, CompletionStatus: 'FAILED',
        Category: q.Category, Difficulty: q.Difficulty, QuestType: q.QuestType, RelatedStat: q.RelatedStat, LocalHour: '', VerifiedAt: nowIso() });
    } else if (action === 'progress') {
      if (view.status !== QUEST_STATUS.IN_PROGRESS && view.status !== QUEST_STATUS.AVAILABLE) fail('INVALID_STATE', 'Progress can only be set on open quests.');
      var p = Math.round(toNum(data.progress, -1));
      if (p < 0 || p > 99) fail('VALIDATION', 'Progress must be between 0 and 99. Complete the quest to finish it.');
      ch.Progress = p;
      if (view.status === QUEST_STATUS.AVAILABLE && p > 0) ch.Status = QUEST_STATUS.IN_PROGRESS;
    }
    dbUpdate('QUESTS', q, ch);
    return { quest: questView(q, today) };
  });
}

/** The only path that grants EXP. Fully re-validated under the script lock. */
function completeQuest(user, data) {
  var id = reqStr(data, 'id');
  return withLock(function () {
    var fresh = findUserById(user.UserID);
    var q = ownQuest_(fresh, id);
    var tz = userTz_(fresh), now = new Date(), today = localDateKey(now, tz);
    var view = questView(q, today);
    if (view.status === QUEST_STATUS.COMPLETED) fail('ALREADY_COMPLETED', 'This quest is already completed for this period.', 409);
    if (view.status !== QUEST_STATUS.AVAILABLE && view.status !== QUEST_STATUS.IN_PROGRESS) fail('INVALID_STATE', 'This quest can no longer be completed.');
    var schedule = q.RecurringSchedule || 'NONE';
    var pk = periodKey(schedule, today);
    var dup = dbFind('QUEST_HISTORY', function (h) { return h.QuestID === q.QuestID && h.PeriodKey === pk && h.CompletionStatus === 'COMPLETED'; });
    if (dup) fail('ALREADY_COMPLETED', 'This quest is already completed for this period.', 409);

    var reward = toNum(getConfig('EXP_REWARDS')[q.Difficulty], 0);
    var cap = toNum(getConfig('MAX_DAILY_EXP'), 0);
    var agg = userAggregates(fresh);
    var earnedToday = agg.byDay[today] ? agg.byDay[today].exp : 0;
    var granted = cap > 0 ? Math.max(0, Math.min(reward, cap - earnedToday)) : reward;
    var localStamp = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');

    dbInsert('QUEST_HISTORY', { HistoryID: newId('HIS'), QuestID: q.QuestID, UserID: fresh.UserID, PeriodKey: pk, CompletionDate: localStamp,
      EXPGranted: granted, CompletionStatus: 'COMPLETED', Category: q.Category, Difficulty: q.Difficulty, QuestType: q.QuestType,
      RelatedStat: q.RelatedStat, LocalHour: localHour(now, tz), VerifiedAt: nowIso() });
    dbInsert('DAILY_ACTIVITY', { ActivityID: newId('ACT'), UserID: fresh.UserID, ActivityDate: today, ActivityName: q.QuestTitle,
      QuestID: q.QuestID, Status: 'COMPLETED', EXPReward: granted });
    var qch = { LastCompletedPeriod: pk, CompletionDate: localStamp, UpdatedAt: nowIso() };
    if (schedule === 'NONE') { qch.Status = QUEST_STATUS.COMPLETED; qch.Progress = 100; } else { qch.Status = QUEST_STATUS.AVAILABLE; qch.Progress = 0; }
    dbUpdate('QUESTS', q, qch);

    var points = toNum(getConfig('STAT_POINTS')[q.Difficulty], 1);
    var gains = {}; gains[q.RelatedStat] = points;
    if (q.QuestType === 'Daily') gains.DISC = (gains.DISC || 0) + 1; // daily consistency trains Discipline

    var achCountBefore = dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === fresh.UserID; }).length;
    var progress = applyProgress(fresh, granted, gains, achCountBefore);
    // count this completion in the aggregates before evaluating achievements
    agg.total++; if (q.QuestType === 'Daily') agg.daily++; if (localHour(now, tz) < MORNING_HOUR_) agg.morning++;
    agg.byCategory[q.Category] = (agg.byCategory[q.Category] || 0) + 1;
    agg.byDifficulty[q.Difficulty] = (agg.byDifficulty[q.Difficulty] || 0) + 1;
    var ach = evaluateAchievements(fresh, agg);
    if (ach.unlocked.length) {
      var rankChanged = refreshRank(fresh, ach.count);
      if (rankChanged) { progress.rankChanged = progress.rankBefore !== fresh.Rank; progress.rankAfter = fresh.Rank; }
    }
    logActivity(fresh.UserID, 'QUEST_COMPLETE', q.QuestTitle + ' (+' + granted + ' EXP)');
    return {
      quest: questView(q, today), expGranted: granted, expReward: reward, capped: granted < reward,
      progress: progress, achievements: ach.unlocked, user: publicUser(fresh)
    };
  });
}

function questHistory(user, data) {
  var rows = dbFilter('QUEST_HISTORY', function (h) { return h.UserID === user.UserID; }).reverse();
  var titles = {};
  dbFilter('QUESTS', function (q) { return q.UserID === user.UserID; }).forEach(function (q) { titles[q.QuestID] = q.QuestTitle; });
  var acts = {};
  dbFilter('DAILY_ACTIVITY', function (a) { return a.UserID === user.UserID; }).forEach(function (a) { acts[a.QuestID] = a.ActivityName; });
  var page = paginate(rows, data.page, data.pageSize);
  page.items = page.items.map(function (h) {
    return { id: h.HistoryID, questId: h.QuestID, title: titles[h.QuestID] || acts[h.QuestID] || '—', date: h.CompletionDate,
      exp: toNum(h.EXPGranted, 0), status: h.CompletionStatus, category: h.Category, difficulty: h.Difficulty, type: h.QuestType };
  });
  return page;
}

/* ---------------- Daily system ---------------- */

/**
 * Records MISSED daily quests for days since the last rollover (max 14 days back), lazily on the user's next visit.
 * Returns the (possibly updated) user row.
 */
function rolloverIfNeeded(user) {
  var tz = userTz_(user);
  var yesterday = shiftDateKey(localDateKey(new Date(), tz), -1);
  if (user.LastRolloverDate === yesterday) return user;
  return withLock(function () {
    var fresh = findUserById(user.UserID);
    if (fresh.LastRolloverDate === yesterday) return fresh;
    var start = fresh.LastRolloverDate ? shiftDateKey(fresh.LastRolloverDate, 1) : yesterday;
    if (start < shiftDateKey(yesterday, -13)) start = shiftDateKey(yesterday, -13);
    var dailies = dbFilter('QUESTS', function (q) { return q.UserID === fresh.UserID && q.RecurringSchedule === 'DAILY'; });
    var done = {};
    dbFilter('QUEST_HISTORY', function (h) { return h.UserID === fresh.UserID && h.CompletionStatus === 'COMPLETED'; })
      .forEach(function (h) { done[h.QuestID + '|' + h.PeriodKey] = true; });
    var missed = [];
    for (var day = start; day <= yesterday; day = shiftDateKey(day, 1)) {
      dailies.forEach(function (q) {
        var created = localDateKey(new Date(q.CreatedAt), tz);
        if (created <= day && !done[q.QuestID + '|' + day]) {
          missed.push({ ActivityID: newId('ACT'), UserID: fresh.UserID, ActivityDate: day, ActivityName: q.QuestTitle, QuestID: q.QuestID, Status: 'MISSED', EXPReward: 0 });
        }
      });
    }
    // first visit ever: nothing to backfill, just start counting from today
    if (!fresh.LastRolloverDate) missed = [];
    dbInsertMany('DAILY_ACTIVITY', missed);
    dbUpdate('USERS', fresh, { LastRolloverDate: yesterday });
    return fresh;
  });
}

function dailySummary(user, today, questViews) {
  var dailies = questViews.filter(function (q) { return q.recurring === 'DAILY'; });
  var done = dailies.filter(function (q) { return q.status === QUEST_STATUS.COMPLETED; }).length;
  var acts = dbFilter('DAILY_ACTIVITY', function (a) { return a.UserID === user.UserID; });
  var yesterday = shiftDateKey(today, -1);
  var perDay = {};
  acts.forEach(function (a) {
    var d = perDay[a.ActivityDate] || (perDay[a.ActivityDate] = { done: 0, missed: 0 });
    if (a.Status === 'COMPLETED') d.done++; else if (a.Status === 'MISSED') d.missed++;
  });
  var window = function (n) {
    var good = 0, done2 = 0, missed2 = 0;
    for (var i = 1; i <= n; i++) {
      var d = perDay[shiftDateKey(today, -i)];
      if (d) { done2 += d.done; missed2 += d.missed; if (d.done > 0 && d.missed === 0) good++; }
    }
    return { goodDays: good, days: n, consistency: Math.round(good / n * 100), completionRate: done2 + missed2 ? Math.round(done2 / (done2 + missed2) * 100) : 0, missed: missed2 };
  };
  return {
    quests: dailies,
    done: done,
    total: dailies.length,
    percent: dailies.length ? Math.round(done / dailies.length * 100) : 0,
    missedYesterday: acts.filter(function (a) { return a.ActivityDate === yesterday && a.Status === 'MISSED'; }).map(function (a) { return a.ActivityName; }),
    week: window(7),
    month: window(30)
  };
}

function getDaily(user) {
  user = rolloverIfNeeded(user);
  var today = localDateKey(new Date(), userTz_(user));
  var quests = dbFilter('QUESTS', function (q) { return q.UserID === user.UserID; }).map(function (q) { return questView(q, today); });
  var s = dailySummary(user, today, quests);
  s.today = today;
  s.streak = computeStreak(user);
  var perDay = {};
  dbFilter('DAILY_ACTIVITY', function (a) { return a.UserID === user.UserID; }).forEach(function (a) {
    var d = perDay[a.ActivityDate] || (perDay[a.ActivityDate] = { done: 0, missed: 0 });
    if (a.Status === 'COMPLETED') d.done++; else if (a.Status === 'MISSED') d.missed++;
  });
  s.strip = [];
  for (var i = 6; i >= 0; i--) {
    var k = shiftDateKey(today, -i), d = perDay[k] || { done: 0, missed: 0 };
    s.strip.push({ date: k, done: d.done, missed: d.missed, good: d.done > 0 && d.missed === 0 });
  }
  return s;
}

/**
 * Gentle "recovery" quest offered after a missed day. Motivational only: no punishment, no money, nothing unsafe.
 */
function addRecoveryQuest(user) {
  var today = localDateKey(new Date(), userTz_(user));
  var exists = dbFind('QUESTS', function (q) { return q.UserID === user.UserID && q.Deadline === today && q.QuestType === 'Special' && q.Category === 'Personal Development' && q.Status !== QUEST_STATUS.COMPLETED && q.TemplateID === 'RECOVERY'; });
  if (exists) return { quest: questView(exists, today), existed: true };
  var id = user.Language === 'id';
  return withLock(function () {
    var t = nowIso();
    var q = { QuestID: newId('QST'), UserID: user.UserID,
      QuestTitle: id ? 'Pemulihan: jalan santai & refleksi 10 menit' : 'Recovery: 10-minute walk & reflection',
      Description: id ? 'Hari kemarin terlewat, itu wajar. Jalan santai sebentar lalu tulis satu hal yang akan kamu lakukan hari ini.'
        : 'Missing a day happens. Take a short easy walk, then write down one thing you will do today.',
      Category: 'Personal Development', Difficulty: 'Easy', QuestType: 'Special', EXPReward: toNum(getConfig('EXP_REWARDS').Easy, 10),
      RelatedStat: 'WIS', Deadline: today, Status: QUEST_STATUS.AVAILABLE, Progress: 0, RecurringSchedule: 'NONE',
      LastCompletedPeriod: '', CompletionDate: '', TemplateID: 'RECOVERY', CreatedAt: t, UpdatedAt: t };
    dbInsert('QUESTS', q);
    return { quest: questView(q, today), existed: false };
  });
}
