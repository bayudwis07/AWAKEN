/**
 * AWAKEN — Leveling.gs
 * EXP curve, levels, ranks and character stats. All values are computed on the server.
 *
 * EXP needed to go from level L to L+1 = round(LEVEL_BASE × L^LEVEL_EXPONENT)  (defaults 100 and 1.5)
 */

var MAX_LEVEL_ = 1000;

function expForLevel(level) {
  return Math.round(toNum(getConfig('LEVEL_BASE'), 100) * Math.pow(level, toNum(getConfig('LEVEL_EXPONENT'), 1.5)));
}

function levelInfo(totalExp) {
  totalExp = Math.max(0, Math.floor(toNum(totalExp, 0)));
  var level = 1, remaining = totalExp, need = expForLevel(1);
  while (remaining >= need && level < MAX_LEVEL_) { remaining -= need; level++; need = expForLevel(level); }
  return {
    level: level,
    nextLevel: level + 1,
    totalExp: totalExp,
    currentExp: remaining,
    nextLevelExp: need,
    progress: need ? Math.min(100, Math.round((remaining / need) * 1000) / 10) : 0
  };
}

function rankTable_() {
  var t = getConfig('RANK_REQUIREMENTS');
  return (Array.isArray(t) && t.length ? t : DEFAULT_CONFIG.RANK_REQUIREMENTS).slice()
    .sort(function (a, b) { return a.minLevel - b.minLevel; });
}

/** Highest rank whose level AND achievement requirements are both met. Users can never set this. */
function computeRank(level, achievementCount) {
  var table = rankTable_(), idx = 0;
  for (var i = 0; i < table.length; i++) {
    if (level >= table[i].minLevel && achievementCount >= table[i].minAchievements) idx = i;
    else break; // ranks are sequential: a later rank cannot be reached while an earlier one is unmet
  }
  return { rank: table[idx].rank, title: table[idx].title, index: idx, next: table[idx + 1] || null, table: table };
}

function getStatsRow(userId) {
  var row = dbFind('CHARACTER_STATS', function (r) { return r.UserID === userId; });
  if (!row) row = dbInsert('CHARACTER_STATS', { StatID: newId('STA'), UserID: userId, STR: 0, INT: 0, VIT: 0, AGI: 0, WIS: 0, DISC: 0, UpdatedAt: nowIso() });
  return row;
}

function statsView(row) {
  var out = {};
  STATS.forEach(function (s) { out[s] = toNum(row[s], 0); });
  return out;
}

/**
 * Adds EXP and stat points to a user and recomputes level and rank. Caller must hold the lock.
 * statGains: { STR: 2, DISC: 1 } etc.
 */
function applyProgress(user, expGained, statGains, achievementCount) {
  var before = { level: toNum(user.Level, 1), rank: String(user.Rank || 'F') };
  var total = toNum(user.TotalEXP, 0) + expGained;
  var info = levelInfo(total);
  var rank = computeRank(info.level, achievementCount);
  dbUpdate('USERS', user, { TotalEXP: total, Level: info.level, Rank: rank.rank, UpdatedAt: nowIso() });

  var stats = getStatsRow(user.UserID), changes = { UpdatedAt: nowIso() }, any = false;
  Object.keys(statGains || {}).forEach(function (s) {
    if (STATS.indexOf(s) !== -1 && statGains[s]) { changes[s] = toNum(stats[s], 0) + statGains[s]; any = true; }
  });
  if (any) dbUpdate('CHARACTER_STATS', stats, changes);

  if (info.level > before.level) logActivity(user.UserID, 'LEVEL_UP', 'Level ' + before.level + ' → ' + info.level);
  if (rank.rank !== before.rank) logActivity(user.UserID, 'RANK_UP', 'Rank ' + before.rank + ' → ' + rank.rank);
  return {
    expGained: expGained,
    levelBefore: before.level, levelAfter: info.level, leveledUp: info.level > before.level,
    rankBefore: before.rank, rankAfter: rank.rank, rankChanged: rank.rank !== before.rank,
    level: info, stats: statsView(stats)
  };
}

/** Recompute rank only (after achievements unlock without EXP change). Caller holds the lock. */
function refreshRank(user, achievementCount) {
  var rank = computeRank(toNum(user.Level, 1), achievementCount);
  if (rank.rank !== user.Rank) {
    logActivity(user.UserID, 'RANK_UP', 'Rank ' + user.Rank + ' → ' + rank.rank);
    dbUpdate('USERS', user, { Rank: rank.rank, UpdatedAt: nowIso() });
    return true;
  }
  return false;
}
