/**
 * AWAKEN — dashboard.js
 * The dashboard view. One backend call (user.dashboard) returns every number shown here.
 */
(function () {
  'use strict';
  const { esc, num, fmtDate, timeAgo, skeleton, progressBar, guard, errMsg, toast, celebrate, Charts, CAT_ICONS } = App;
  const t = (k, v) => I18n.t(k, v);

  function greeting() {
    const h = new Date().getHours();
    return t(h < 11 ? 'dash.morning' : h < 15 ? 'dash.afternoon' : h < 19 ? 'dash.evening' : 'dash.night');
  }

  function dailyList(daily) {
    if (!daily.quests.length) {
      return `<div class="empty-state"><i class="bi bi-calendar-plus"></i><p class="mb-2">${esc(t('daily.empty'))}</p><a class="btn btn-primary btn-sm" href="#daily">${esc(t('daily.setup'))}</a></div>`;
    }
    return daily.quests.map((q) => {
      const done = q.status === 'Completed';
      return `<div class="quest-item ${done ? 'is-done' : ''}">
        <button class="quest-check ${done ? 'done' : ''}" data-complete="${esc(q.id)}" ${done ? 'disabled' : ''} aria-label="${esc(t(done ? 'quest.doneLabel' : 'quest.completeLabel', { title: q.title }))}"><i class="bi bi-check-lg"></i></button>
        <div class="flex-grow-1 min-w-0"><div class="title">${esc(q.title)}</div>
          <div class="small text-secondary"><i class="bi ${CAT_ICONS[q.category] || 'bi-dot'} me-1"></i>${esc(t('cat.' + q.category))} · <span class="diff-${esc(q.difficulty)}">${esc(t('diff.' + q.difficulty))}</span></div></div>
        <span class="chip accent">+${q.expReward} EXP</span></div>`;
    }).join('');
  }

  function activityList(items) {
    if (!items.length) return `<p class="text-secondary small mb-0">${esc(t('dash.noActivity'))}</p>`;
    return `<ul class="activity-list">${items.map((a) => `<li><span class="dot" aria-hidden="true"></span><div class="min-w-0"><div>${esc(t('log.' + a.action, null, a.action))}${a.description ? ': <span class="text-secondary">' + esc(a.description) + '</span>' : ''}</div><div class="small text-secondary">${esc(timeAgo(a.at))}</div></div></li>`).join('')}</ul>`;
  }

  function achList(items) {
    if (!items.length) return `<p class="text-secondary small mb-0">${esc(t('dash.noAchievements'))}</p>`;
    return items.map((a) => `<div class="d-flex align-items-center gap-2 mb-2"><span class="ach-icon" style="--c: var(--rar-${esc(a.rarity)})"><i class="bi ${esc(a.icon)}"></i></span>
      <div class="min-w-0"><div class="ach-name text-truncate">${esc(I18n.lang === 'id' ? a.nameId : a.name)}</div><div class="rarity" style="color: var(--rar-${esc(a.rarity)})">${esc(t('rarity.' + a.rarity))}</div></div></div>`).join('');
  }

  async function render(view) {
    const sk = '<div class="aw-card">' + skeleton(2.5) + '</div>';
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(5)}</div><div class="kpi-row mb-3">${sk.repeat(4)}</div><div class="aw-card">${skeleton(1.2, 5)}</div>`;
    const d = await Api.call('user.dashboard');
    Session.setUser(d.user);
    const name = d.user.displayName || d.user.username;
    const last7 = d.last30.slice(-7);
    view.innerHTML = `
      ${d.announcement ? `<div class="aw-card announcement mb-3 py-2 small"><i class="bi bi-megaphone text-accent me-2"></i>${esc(d.announcement)}</div>` : ''}
      <section class="aw-card system mb-3" aria-labelledby="welcomeTitle">
        <div class="d-flex justify-content-between flex-wrap gap-2 mb-3">
          <div><h2 class="h4 mb-0" id="welcomeTitle">${esc(greeting())}, ${esc(name)}</h2>
          <div class="text-secondary small">${esc(fmtDate(d.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div></div>
          <a class="btn btn-primary btn-sm align-self-start" href="#quests?new=1"><i class="bi bi-plus-lg me-1"></i>${esc(t('quest.new'))}</a>
        </div>
        ${Leveling.levelCard(d)}
      </section>
      <div class="kpi-row mb-3">
        <div class="aw-card kpi"><div class="k"><i class="bi bi-fire text-accent me-1"></i>${esc(t('dash.streak'))}</div><div class="v">${num(d.streak.current)} <small class="fs-6 text-secondary">${esc(t('common.days'))}</small></div><div class="small text-secondary">${esc(t('dash.best', { n: d.streak.best }))}</div></div>
        <div class="aw-card kpi"><div class="k"><i class="bi bi-check2-circle text-accent me-1"></i>${esc(t('dash.completed'))}</div><div class="v">${num(d.totalCompleted)}</div><div class="small text-secondary">${esc(t('dash.allTime'))}</div></div>
        <div class="aw-card kpi"><div class="k"><i class="bi bi-lightning-charge text-accent me-1"></i>${esc(t('dash.expToday'))}</div><div class="v">${num(d.expToday)}</div><div class="small text-secondary">${d.maxDailyExp ? esc(t('dash.cap', { n: num(d.maxDailyExp) })) : '&nbsp;'}</div></div>
        <div class="aw-card kpi"><div class="k"><i class="bi bi-trophy text-accent me-1"></i>${esc(t('nav.achievements'))}</div><div class="v">${num(d.achievementCount)}</div><div class="small text-secondary">${esc(t('dash.unlocked'))}</div></div>
      </div>
      <div class="content-grid">
        <div class="d-flex flex-column gap-3 min-w-0">
          <section class="aw-card" aria-labelledby="dailyTitle">
            <div class="aw-card-title"><h3 id="dailyTitle"><i class="bi bi-calendar-check text-accent me-2"></i>${esc(t('daily.title'))}</h3>
              <span class="small text-secondary">${d.daily.done}/${d.daily.total} · ${d.daily.percent}%</span></div>
            ${progressBar(d.daily.percent, t('daily.title'))}
            ${d.daily.missedYesterday.length ? `<div class="small mt-2 text-warning"><i class="bi bi-info-circle me-1"></i>${esc(t('daily.missedYesterday', { n: d.daily.missedYesterday.length }))} <a href="#daily">${esc(t('daily.recoveryLink'))}</a></div>` : ''}
            <div class="mt-2" id="dailyList">${dailyList(d.daily)}</div>
          </section>
          <section class="aw-card" aria-labelledby="prodTitle">
            <div class="aw-card-title"><h3 id="prodTitle">${esc(t('dash.productivity'))}</h3><span class="small text-secondary">${esc(t('dash.last30'))}</span></div>
            <div class="chart-box"><canvas id="prodChart" role="img" aria-label="${esc(t('dash.productivity'))}"></canvas></div>
          </section>
          <div class="row g-3">
            <div class="col-md-6"><section class="aw-card h-100" aria-labelledby="weekTitle">
              <div class="aw-card-title"><h3 id="weekTitle">${esc(t('dash.weekly'))}</h3><span class="small text-secondary">${esc(t('dash.consistency', { n: d.daily.week.consistency }))}</span></div>
              <div class="chart-box sm"><canvas id="weekChart" role="img" aria-label="${esc(t('dash.weekly'))}"></canvas></div>
            </section></div>
            <div class="col-md-6"><section class="aw-card h-100" aria-labelledby="catTitle">
              <div class="aw-card-title"><h3 id="catTitle">${esc(t('dash.analytics'))}</h3><span class="small text-secondary">${esc(t('dash.monthRate', { n: d.daily.month.completionRate }))}</span></div>
              <div class="chart-box sm">${Object.keys(d.byCategory).length ? `<canvas id="catChart" role="img" aria-label="${esc(t('dash.analytics'))}"></canvas>` : `<p class="text-secondary small">${esc(t('dash.noData'))}</p>`}</div>
              <div class="d-flex flex-wrap gap-1 mt-2">${Object.entries(d.statusCounts).map(([s, n]) => `<span class="chip">${esc(t('status.' + s))}: ${n}</span>`).join('')}</div>
            </section></div>
          </div>
        </div>
        <aside class="status-panel">
          <section class="aw-card" aria-labelledby="statsTitle"><div class="aw-card-title"><h3 id="statsTitle">${esc(t('stat.title'))}</h3></div>${Leveling.statsGrid(d.stats)}</section>
          <section class="aw-card" aria-labelledby="achTitle"><div class="aw-card-title"><h3 id="achTitle">${esc(t('dash.recentAch'))}</h3><a class="small" href="#achievements">${esc(t('common.viewAll'))}</a></div>${achList(d.recentAchievements)}</section>
          <section class="aw-card" aria-labelledby="actTitle"><div class="aw-card-title"><h3 id="actTitle">${esc(t('dash.activity'))}</h3></div>${activityList(d.activity)}</section>
        </aside>
      </div>`;

    view.querySelector('#dailyList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-complete]');
      if (!b) return;
      guard(b, async () => {
        try { const r = await Api.call('quest.complete', { id: b.dataset.complete }); celebrate(r); App.route(); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });

    const labels = d.last30.map((x) => fmtDate(x.date, { day: 'numeric', month: 'short' }));
    Charts.draw(view.querySelector('#prodChart'), (c) => ({
      type: 'line',
      data: { labels, datasets: [{ label: 'EXP', data: d.last30.map((x) => x.exp), borderColor: c.accent, backgroundColor: c.accent + '22', fill: true, tension: .35, pointRadius: 0, borderWidth: 2 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } }, y: { beginAtZero: true, ticks: { precision: 0 } } }, interaction: { intersect: false, mode: 'index' } }
    }));
    Charts.draw(view.querySelector('#weekChart'), (c) => ({
      type: 'bar',
      data: { labels: last7.map((x) => fmtDate(x.date, { weekday: 'short' })), datasets: [{ label: t('dash.questsDone'), data: last7.map((x) => x.count), backgroundColor: c.accent, borderRadius: 6, maxBarThickness: 28 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } }
    }));
    const cats = Object.entries(d.byCategory);
    Charts.draw(view.querySelector('#catChart'), (c) => ({
      type: 'doughnut',
      data: { labels: cats.map(([k]) => t('cat.' + k)), datasets: [{ data: cats.map(([, v]) => v), backgroundColor: c.palette, borderWidth: 0 }] },
      options: { maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } } } }
    }));
  }

  App.registerView('dashboard', { title: 'nav.dashboard', render });
})();
