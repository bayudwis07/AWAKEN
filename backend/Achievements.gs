/**
 * AWAKEN — Achievements.gs
 * Aggregates over a user's completion history, streaks, and achievement unlocking.
 *
 * RequirementType values: QUESTS_COMPLETED, LEVEL, TOTAL_EXP, STREAK, DAILY_COMPLETED, MORNING_QUEST,
 *   CATEGORY_<Category>, DIFFICULTY_<Difficulty>   (RequirementValue is the number to reach)
 */

var MORNING_HOUR_ = 8;

function allAchievements() {
  var cached = cacheGetJson_('achievements_all');
  if (cached) return cached;
  var rows = dbAll('ACHIEVEMENTS').filter(function (a) { return toBool(a.Active); })
    .map(function (a) { var o = pick(a, SHEETS.ACHIEVEMENTS); o.RequirementValue = toNum(a.RequirementValue, 0); return o; });
  cachePutJson_('achievements_all', rows);
  return rows;
}

function achievementView(a, unlockedAt) {
  if (!a) return null;
  return { id: a.AchievementID, name: a.AchievementName, nameId: a.AchievementNameID || a.AchievementName,
    description: a.Description, descriptionId: a.DescriptionID || a.Description, rarity: a.Rarity, icon: a.Icon,
    requirementType: a.RequirementType, requirementValue: toNum(a.RequirementValue, 0), unlockedAt: unlockedAt || '' };
}

/**
 * One pass over QUEST_HISTORY for this user.
 * shortcut: reads the whole history sheet per request; archive old rows or add a per-user summary sheet past ~50k rows.
 */
function userAggregates(user) {
  var agg = { total: 0, daily: 0, morning: 0, byCategory: {}, byDifficulty: {}, byDay: {} };
  dbAll('QUEST_HISTORY').forEach(function (h) {
    if (h.UserID !== user.UserID || h.CompletionStatus !== 'COMPLETED') return;
    agg.total++;
    if (h.QuestType === 'Daily') agg.daily++;
    if (toNum(h.LocalHour, 99) < MORNING_HOUR_) agg.morning++;
    agg.byCategory[h.Category] = (agg.byCategory[h.Category] || 0) + 1;
    agg.byDifficulty[h.Difficulty] = (agg.byDifficulty[h.Difficulty] || 0) + 1;
    var day = String(h.CompletionDate).slice(0, 10); // CompletionDate is stored as the user's local yyyy-MM-dd HH:mm
    var d = agg.byDay[day] || (agg.byDay[day] = { count: 0, exp: 0 });
    d.count++; d.exp += toNum(h.EXPGranted, 0);
  });
  return agg;
}

/**
 * A day counts toward the streak when it has at least one completion and no missed daily quest.
 * Today only extends the streak; an unfinished today never breaks it.
 */
function computeStreak(user) {
  var tz = user.TimeZone || APP.DEFAULT_TIMEZONE;
  var days = {};
  dbAll('DAILY_ACTIVITY').forEach(function (r) {
    if (r.UserID !== user.UserID) return;
    var d = days[r.ActivityDate] || (days[r.ActivityDate] = { done: 0, missed: 0 });
    if (r.Status === 'COMPLETED') d.done++; else if (r.Status === 'MISSED') d.missed++;
  });
  var good = function (k) { var d = days[k]; return d && d.done > 0 && d.missed === 0; };
  var key = localDateKey(new Date(), tz);
  if (!good(key)) key = shiftDateKey(key, -1);
  var streak = 0;
  while (good(key) && streak < 3660) { streak++; key = shiftDateKey(key, -1); }
  var best = 0, run = 0;
  Object.keys(days).sort().forEach(function (k, i, arr) {
    run = good(k) && (i > 0 && arr[i - 1] === shiftDateKey(k, -1) && good(arr[i - 1])) ? run + 1 : (good(k) ? 1 : 0);
    if (run > best) best = run;
  });
  return { current: streak, best: Math.max(best, streak) };
}

function requirementProgress_(a, ctx) {
  var t = String(a.RequirementType);
  if (t === 'QUESTS_COMPLETED') return ctx.agg.total;
  if (t === 'LEVEL') return ctx.level;
  if (t === 'TOTAL_EXP') return ctx.totalExp;
  if (t === 'STREAK') return Math.max(ctx.streak.current, ctx.streak.best);
  if (t === 'DAILY_COMPLETED') return ctx.agg.daily;
  if (t === 'MORNING_QUEST') return ctx.agg.morning;
  if (t.indexOf('CATEGORY_') === 0) return ctx.agg.byCategory[t.slice(9)] || 0;
  if (t.indexOf('DIFFICULTY_') === 0) return ctx.agg.byDifficulty[t.slice(11)] || 0;
  return 0;
}

function achievementContext_(user, agg) {
  return { agg: agg || userAggregates(user), level: toNum(user.Level, 1), totalExp: toNum(user.TotalEXP, 0), streak: computeStreak(user) };
}

/** Unlocks every achievement whose requirement is now met. Caller holds the lock. Returns new unlocks + total count. */
function evaluateAchievements(user, agg) {
  var ctx = achievementContext_(user, agg);
  var have = {};
  dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === user.UserID; }).forEach(function (r) { have[r.AchievementID] = true; });
  var t = nowIso();
  var unlocked = allAchievements().filter(function (a) { return !have[a.AchievementID] && requirementProgress_(a, ctx) >= a.RequirementValue; });
  dbInsertMany('USER_ACHIEVEMENTS', unlocked.map(function (a) { return { ID: newId('UA'), UserID: user.UserID, AchievementID: a.AchievementID, UnlockedAt: t }; }));
  unlocked.forEach(function (a) { logActivity(user.UserID, 'ACHIEVEMENT', 'Unlocked: ' + a.AchievementName); });
  return { unlocked: unlocked.map(function (a) { return achievementView(a, t); }), count: Object.keys(have).length + unlocked.length };
}

function listAchievements(user) {
  var ctx = achievementContext_(user);
  var mine = {};
  dbFilter('USER_ACHIEVEMENTS', function (r) { return r.UserID === user.UserID; }).forEach(function (r) { mine[r.AchievementID] = r.UnlockedAt; });
  var order = {}; RARITIES.forEach(function (r, i) { order[r] = i; });
  var items = allAchievements().map(function (a) {
    var v = achievementView(a, mine[a.AchievementID]);
    v.progress = Math.min(requirementProgress_(a, ctx), v.requirementValue);
    return v;
  }).sort(function (a, b) { return (order[a.rarity] - order[b.rarity]) || (a.requirementValue - b.requirementValue); });
  return { items: items, unlocked: Object.keys(mine).length, total: items.length };
}
