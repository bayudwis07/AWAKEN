/**
 * AWAKEN — leveling.js
 * Rendering helpers for level, EXP, rank and character stats. All numbers come from the backend;
 * nothing here computes or changes progress.
 */
(function () {
  'use strict';
  const { esc, num, rankBadge, progressBar, STAT_ICONS } = App;
  const t = (k, v) => I18n.t(k, v);

  function rankTitle(rank) { return t('rankTitle.' + rank); }

  /** Next-rank requirement text from the rank object returned by the backend. */
  function nextRankText(rank, level, achievementCount) {
    if (!rank || !rank.next) return t('rank.maxReached');
    const n = rank.next, parts = [];
    if (level < n.minLevel) parts.push(t('rank.needLevel', { n: n.minLevel }));
    if (achievementCount < n.minAchievements) parts.push(t('rank.needAch', { n: n.minAchievements }));
    return t('rank.next', { rank: n.rank }) + ': ' + (parts.length ? parts.join(' · ') : t('rank.readySoon'));
  }

  function levelCard(d) {
    const L = d.level, R = d.rank;
    return `
      <div class="hero">
        ${rankBadge(R.rank, 'lg')}
        <div class="flex-grow-1 min-w-0">
          <div class="small-caps">${esc(t('rank.rankOf', { rank: R.rank, title: rankTitle(R.rank) }))}</div>
          <div class="d-flex align-items-baseline gap-2 flex-wrap">
            <span class="level-num">${esc(t('level.short'))} ${L.level}</span>
            <span class="text-secondary small">${esc(t('level.totalExp', { exp: num(L.totalExp) }))}</span>
          </div>
          <div class="d-flex justify-content-between small mt-2 mb-1">
            <span>${num(L.currentExp)} / ${num(L.nextLevelExp)} EXP</span>
            <span class="text-secondary">${esc(t('level.toNext', { n: L.nextLevel }))} · ${L.progress}%</span>
          </div>
          ${progressBar(L.progress, t('level.progressLabel'))}
          <div class="small text-secondary mt-2"><i class="bi bi-signpost-2 me-1"></i>${esc(nextRankText(R, L.level, d.achievementCount || 0))}</div>
        </div>
      </div>`;
  }

  function statsGrid(stats) {
    const max = Math.max(10, ...Object.values(stats));
    return `<div class="stat-grid">${Object.entries(stats).map(([k, v]) => `
      <div class="stat-tile" title="${esc(t('stat.' + k))}">
        <div class="k"><i class="bi ${STAT_ICONS[k]}" aria-hidden="true"></i>${k}</div>
        <div class="v">${num(v)}</div>
        <div class="aw-progress thin mt-1" aria-hidden="true"><div class="bar" style="width:${Math.round(v / max * 100)}%"></div></div>
      </div>`).join('')}</div>`;
  }

  function statsLegend() {
    return `<ul class="list-unstyled small text-secondary mb-0 mt-3">${['STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC'].map((k) => `<li><b>${k}</b> · ${esc(t('stat.' + k))}</li>`).join('')}</ul>`;
  }

  function rankLadder(rank) {
    const table = rank.table || [];
    return `<div class="rank-ladder" role="list">${table.map((r, i) => `
      <div class="step ${i <= rank.index ? 'reached' : ''} ${i === rank.index ? 'current' : ''}" role="listitem" title="${esc(rankTitle(r.rank))}">
        ${rankBadge(r.rank, 'sm')}
        <div class="small mt-1 fw-semibold">${esc(r.rank)}</div>
        <div class="text-secondary" style="font-size:.65rem">Lv ${r.minLevel}</div>
      </div>`).join('')}</div>`;
  }

  window.Leveling = { levelCard, statsGrid, statsLegend, rankLadder, rankTitle, nextRankText };
})();
