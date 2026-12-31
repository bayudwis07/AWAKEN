/**
 * AWAKEN — admin.js
 * Admin pages (admin/*.html, picked by <body data-page>). Hiding these pages is only convenience:
 * every admin.* action is authorised on the server by role.
 */
(function () {
  'use strict';
  const { $, esc, num, fmtDate, timeAgo, skeleton, guard, errMsg, toast, confirmDialog, debounce, avatarHtml, rankBadge, Charts } = App;
  const t = (k, v) => I18n.t(k, v);
  const page = document.body.dataset.page;
  const OCC = ['Student', 'University Student', 'Employee', 'Entrepreneur', 'Freelancer', 'Government Employee', 'Job Seeker', 'Professional', 'Homemaker', 'General', 'Other'];
  const CATEGORIES = ['Education', 'Career', 'Financial', 'Health', 'Fitness', 'Spiritual', 'Productivity', 'Social', 'Personal Development', 'Daily Habits'];
  const TYPES = ['Daily', 'Weekly', 'Monthly', 'Main', 'Side', 'Special', 'Challenge'];
  const DIFFS = ['Easy', 'Normal', 'Hard', 'Epic', 'Legendary'];
  const STATS = ['STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC'];
  const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythical'];
  const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'Monarch'];
  const REQ_TYPES = ['QUESTS_COMPLETED', 'LEVEL', 'TOTAL_EXP', 'STREAK', 'DAILY_COMPLETED', 'MORNING_QUEST']
    .concat(CATEGORIES.map((c) => 'CATEGORY_' + c), DIFFS.map((d) => 'DIFFICULTY_' + d));
  const opts = (list, prefix, sel) => list.map((v) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(prefix ? t(prefix + v) : v)}</option>`).join('');
  const statusChip = (s) => `<span class="chip ${({ ACTIVE: 'success', PENDING: 'info', INACTIVE: '', SUSPENDED: 'danger' })[s] || ''}">${esc(t('ustatus.' + s))}</span>`;

  App.boot('../');
  const me = App.requireAuth({ admin: true, base: '../' });
  if (!me) return;
  const TITLES = { dashboard: 'nav.adminDashboard', users: 'nav.users', quests: 'nav.questTemplates', achievements: 'nav.achievements', settings: 'nav.settings' };
  App.renderShell('admin', 'admin-' + page);
  const view = $('#view');

  function pager(r, onPage) {
    const wrap = document.createElement('div');
    wrap.innerHTML = Quests_pager(r);
    wrap.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => onPage(Number(b.dataset.page))));
    return wrap;
  }
  function Quests_pager(r) {
    if (r.pages <= 1) return `<div class="small text-secondary mt-3">${esc(t('common.total', { n: r.total }))}</div>`;
    return `<div class="d-flex justify-content-between align-items-center mt-3 small"><span class="text-secondary">${esc(t('common.pageOf', { page: r.page, pages: r.pages, total: r.total }))}</span>
      <div class="btn-group"><button class="btn btn-ghost btn-sm" data-page="${r.page - 1}" ${r.page <= 1 ? 'disabled' : ''} aria-label="${esc(t('common.prev'))}"><i class="bi bi-chevron-left"></i></button>
      <button class="btn btn-ghost btn-sm" data-page="${r.page + 1}" ${r.page >= r.pages ? 'disabled' : ''} aria-label="${esc(t('common.next'))}"><i class="bi bi-chevron-right"></i></button></div></div>`;
  }

  function modal(html, size) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="modal fade" tabindex="-1" role="dialog" aria-modal="true"><div class="modal-dialog modal-dialog-centered modal-dialog-scrollable ${size || ''} modal-fullscreen-sm-down"><div class="modal-content">${html}</div></div></div>`;
    const el = wrap.firstElementChild; document.body.appendChild(el);
    const m = new bootstrap.Modal(el);
    el.addEventListener('hidden.bs.modal', () => el.remove());
    m.show();
    return { el, m };
  }

  /* ---------------- dashboard + logs ---------------- */
  async function renderDashboard() {
    view.innerHTML = `<div class="kpi-row mb-3">${('<div class="aw-card">' + skeleton(2.5) + '</div>').repeat(4)}</div><div class="aw-card">${skeleton(12)}</div>`;
    const s = await Api.call('admin.stats');
    const by = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="d-flex justify-content-between small py-1 border-bottom"><span>${esc(k)}</span><b>${num(v)}</b></div>`).join('') || `<p class="small text-secondary">${esc(t('dash.noData'))}</p>`;
    view.innerHTML = `
      <div class="kpi-row mb-3">
        <div class="aw-card kpi"><div class="k">${esc(t('admin.totalUsers'))}</div><div class="v">${num(s.totalUsers)}</div><div class="small text-secondary">${esc(t('admin.activeN', { n: s.byStatus.ACTIVE || 0 }))}</div></div>
        <div class="aw-card kpi"><div class="k">${esc(t('admin.activeToday'))}</div><div class="v">${num(s.activeToday)}</div><div class="small text-secondary">${esc(t('admin.completedToday'))}</div></div>
        <div class="aw-card kpi"><div class="k">${esc(t('admin.questsCompleted'))}</div><div class="v">${num(s.totalCompleted)}</div><div class="small text-secondary">${esc(t('admin.questsTotal', { n: num(s.totalQuests) }))}</div></div>
        <div class="aw-card kpi"><div class="k">${esc(t('admin.expGranted'))}</div><div class="v">${num(s.totalExpGranted)}</div><div class="small text-secondary">EXP</div></div>
      </div>
      <div class="row g-3 mb-3">
        <div class="col-lg-8"><section class="aw-card h-100"><div class="aw-card-title"><h2>${esc(t('admin.registrations'))}</h2><span class="small text-secondary">${esc(t('dash.last30'))}</span></div><div class="chart-box"><canvas id="regChart" role="img" aria-label="${esc(t('admin.registrations'))}"></canvas></div></section></div>
        <div class="col-lg-4"><section class="aw-card h-100"><div class="aw-card-title"><h2>${esc(t('admin.byRank'))}</h2></div>${by(s.byRank)}<h3 class="small-caps mt-3">${esc(t('admin.byStatus'))}</h3>${by(s.byStatus)}</section></div>
      </div>
      <div class="row g-3 mb-3"><div class="col-lg-4"><section class="aw-card h-100"><div class="aw-card-title"><h2>${esc(t('admin.byOccupation'))}</h2></div>${by(s.byOccupation)}</section></div>
        <div class="col-lg-8"><section class="aw-card h-100"><div class="aw-card-title"><h2>${esc(t('admin.logs'))}</h2></div>
          <div class="filter-bar mb-2"><input class="form-control" style="max-width:16rem" type="search" id="logQ" placeholder="${esc(t('common.search'))}" aria-label="${esc(t('common.search'))}">
          <select class="form-select w-auto" id="logAction" aria-label="${esc(t('admin.action'))}"><option value="">${esc(t('admin.allActions'))}</option>${['LOGIN', 'LOGIN_FAILED', 'REGISTER', 'VERIFY', 'PASSWORD_RESET', 'QUEST_COMPLETE', 'LEVEL_UP', 'RANK_UP', 'ACHIEVEMENT', 'ACCESS_DENIED', 'ADMIN_SET_STATUS', 'ADMIN_SET_ROLE', 'ADMIN_RESET_PASSWORD', 'ADMIN_CONFIG_UPDATE', 'ADMIN_SETTINGS_UPDATE'].map((a) => `<option>${a}</option>`).join('')}</select></div>
          <div id="logBox">${skeleton(1, 6)}</div></section></div></div>`;
    Charts.draw($('#regChart'), (c) => ({
      type: 'bar',
      data: { labels: s.registrations.map((x) => fmtDate(x.date, { day: 'numeric', month: 'short' })), datasets: [
        { label: t('admin.registrations'), data: s.registrations.map((x) => x.count), backgroundColor: c.accent, borderRadius: 4, maxBarThickness: 18 },
        { type: 'line', label: t('admin.questsCompleted'), data: s.completions.map((x) => x.count), borderColor: c.palette[1], tension: .35, pointRadius: 0, yAxisID: 'y1' }] },
      options: { maintainAspectRatio: false, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { precision: 0 } }, y1: { beginAtZero: true, position: 'right', grid: { display: false }, ticks: { precision: 0 } } } }
    }));
    const st = { page: 1, q: '', action: '' };
    const load = async () => {
      const box = $('#logBox');
      try {
        const r = await Api.call('admin.logs.list', { page: st.page, pageSize: 15, q: st.q, action: st.action });
        box.innerHTML = `<div class="table-wrap"><table class="table table-aw"><thead><tr><th>${esc(t('common.time'))}</th><th>${esc(t('admin.user'))}</th><th>${esc(t('admin.action'))}</th><th class="hide-mobile">${esc(t('admin.details'))}</th></tr></thead><tbody>
          ${r.items.map((l) => `<tr><td class="text-nowrap small" title="${esc(l.at)}">${esc(timeAgo(l.at))}</td><td>${esc(l.username || '—')}</td><td><span class="chip">${esc(l.action)}</span></td><td class="hide-mobile small text-secondary">${esc(l.description)}</td></tr>`).join('') || `<tr><td colspan="4" class="text-secondary text-center py-3">${esc(t('dash.noData'))}</td></tr>`}</tbody></table></div>`;
        box.appendChild(pager(r, (p) => { st.page = p; load(); }));
      } catch (e) { box.innerHTML = `<p class="text-danger small">${esc(errMsg(e))}</p>`; }
    };
    $('#logQ').addEventListener('input', debounce((e) => { st.q = e.target.value.trim(); st.page = 1; load(); }, 350));
    $('#logAction').addEventListener('change', (e) => { st.action = e.target.value; st.page = 1; load(); });
    load();
  }

  /* ---------------- users ---------------- */
  async function renderUsers() {
    const st = { page: 1, pageSize: 20, q: '', occupation: '', rank: '', status: '', role: '', sort: 'CreatedAt', dir: 'desc' };
    view.innerHTML = `
      <section class="aw-card mb-3"><div class="filter-bar">
        <div class="input-group" style="max-width:18rem"><span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span><input class="form-control" type="search" id="uq" placeholder="${esc(t('admin.searchUsers'))}" aria-label="${esc(t('admin.searchUsers'))}"></div>
        <select class="form-select w-auto" id="fOcc" aria-label="${esc(t('auth.occupation'))}"><option value="">${esc(t('admin.allOccupations'))}</option>${opts(OCC, 'occ.')}</select>
        <select class="form-select w-auto" id="fRank" aria-label="${esc(t('profile.rank'))}"><option value="">${esc(t('admin.allRanks'))}</option>${opts(RANKS)}</select>
        <select class="form-select w-auto" id="fStatus" aria-label="${esc(t('quest.fStatus'))}"><option value="">${esc(t('admin.allStatus'))}</option>${opts(['ACTIVE', 'PENDING', 'INACTIVE', 'SUSPENDED'], 'ustatus.')}</select>
        <select class="form-select w-auto" id="fSort" aria-label="${esc(t('admin.sort'))}"><option value="CreatedAt">${esc(t('admin.sortNewest'))}</option><option value="TotalEXP">${esc(t('admin.sortExp'))}</option><option value="Level">${esc(t('admin.sortLevel'))}</option><option value="Username">${esc(t('admin.sortName'))}</option></select>
      </div></section>
      <section class="aw-card"><div id="userBox">${skeleton(1.4, 8)}</div></section>`;
    const load = async () => {
      const box = $('#userBox');
      box.setAttribute('aria-busy', 'true');
      try {
        const r = await Api.call('admin.users.list', st);
        box.innerHTML = `<div class="table-wrap"><table class="table table-aw"><thead><tr><th>${esc(t('admin.user'))}</th><th class="hide-mobile">${esc(t('auth.occupation'))}</th><th>${esc(t('profile.level'))}</th><th>${esc(t('profile.rank'))}</th><th>${esc(t('quest.fStatus'))}</th><th class="hide-mobile">${esc(t('profile.joined'))}</th><th></th></tr></thead><tbody>
          ${r.items.map((u) => `<tr><td><div class="d-flex align-items-center gap-2">${avatarHtml(u.avatar)}<div class="min-w-0"><div class="fw-semibold text-truncate">${esc(u.fullName)} ${u.role === 'ADMIN' ? '<span class="chip accent">ADMIN</span>' : ''}</div><div class="small text-secondary text-truncate">@${esc(u.username)} · ${esc(u.email)}</div></div></div></td>
            <td class="hide-mobile">${esc(t('occ.' + u.occupation))}</td><td>${u.level}<div class="small text-secondary">${num(u.totalExp)} EXP</div></td><td>${rankBadge(u.rank, 'sm')}</td><td>${statusChip(u.status)}</td>
            <td class="hide-mobile small">${esc(fmtDate(u.createdAt))}</td><td class="text-end"><button class="btn btn-ghost btn-sm" data-user="${esc(u.userId)}">${esc(t('common.view'))}</button></td></tr>`).join('') || `<tr><td colspan="7" class="text-center text-secondary py-4">${esc(t('admin.noUsers'))}</td></tr>`}</tbody></table></div>`;
        box.appendChild(pager(r, (p) => { st.page = p; load(); }));
      } catch (e) { box.innerHTML = `<p class="text-danger">${esc(errMsg(e))}</p>`; }
      box.removeAttribute('aria-busy');
    };
    $('#uq').addEventListener('input', debounce((e) => { st.q = e.target.value.trim(); st.page = 1; load(); }, 350));
    [['#fOcc', 'occupation'], ['#fRank', 'rank'], ['#fStatus', 'status']].forEach(([sel, k]) => $(sel).addEventListener('change', (e) => { st[k] = e.target.value; st.page = 1; load(); }));
    $('#fSort').addEventListener('change', (e) => { st.sort = e.target.value; st.dir = e.target.value === 'Username' ? 'asc' : 'desc'; load(); });
    $('#userBox').addEventListener('click', (e) => { const b = e.target.closest('[data-user]'); if (b) openUser(b.dataset.user, load); });
    load();
  }

  async function openUser(userId, reload) {
    const { el, m } = modal(`<div class="modal-header border-0"><h2 class="modal-title h5">${esc(t('admin.userDetails'))}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${esc(t('common.close'))}"></button></div><div class="modal-body" id="udBody">${skeleton(10)}</div>`, 'modal-lg');
    const body = el.querySelector('#udBody');
    let d;
    try { d = await Api.call('admin.users.get', { userId }); } catch (e) { body.innerHTML = `<p class="text-danger">${esc(errMsg(e))}</p>`; return; }
    const u = d.user, self = u.userId === me.userId;
    body.innerHTML = `
      <div class="d-flex gap-3 align-items-center mb-3">${avatarHtml(u.avatar, 'lg')}<div class="min-w-0 flex-grow-1"><div class="h5 mb-0">${esc(u.fullName)}</div><div class="text-secondary small">@${esc(u.username)} · ${esc(u.email)}</div>
        <div class="mt-1">${statusChip(u.status)} <span class="chip">${esc(u.role)}</span> <span class="chip">${esc(t('occ.' + u.occupation))}</span></div></div>${rankBadge(u.rank)}</div>
      <div class="kpi-row mb-3">
        <div class="stat-tile"><div class="k">${esc(t('profile.level'))}</div><div class="v">${d.level.level}</div></div>
        <div class="stat-tile"><div class="k">EXP</div><div class="v">${num(d.level.totalExp)}</div></div>
        <div class="stat-tile"><div class="k">${esc(t('dash.completed'))}</div><div class="v">${num(d.totalCompleted)}</div></div>
        <div class="stat-tile"><div class="k">${esc(t('dash.streak'))}</div><div class="v">${d.streak.current}</div></div>
      </div>
      ${Leveling.statsGrid(d.stats)}
      <dl class="row small mt-3 mb-2"><dt class="col-5 text-secondary fw-normal">${esc(t('profile.joined'))}</dt><dd class="col-7">${esc(fmtDate(u.createdAt))}</dd>
        <dt class="col-5 text-secondary fw-normal">${esc(t('admin.lastLogin'))}</dt><dd class="col-7">${u.lastLoginAt ? esc(fmtDate(u.lastLoginAt, { dateStyle: 'medium', timeStyle: 'short' })) : '—'}</dd>
        <dt class="col-5 text-secondary fw-normal">${esc(t('auth.timeZone'))}</dt><dd class="col-7">${esc(u.timeZone)}</dd>
        <dt class="col-5 text-secondary fw-normal">${esc(t('nav.quests'))} / ${esc(t('nav.achievements'))}</dt><dd class="col-7">${d.quests} / ${d.achievements}</dd>
        ${d.lockedUntil && Date.parse(d.lockedUntil) > Date.now() ? `<dt class="col-5 text-secondary fw-normal">${esc(t('admin.lockedUntil'))}</dt><dd class="col-7 text-warning">${esc(fmtDate(d.lockedUntil, { timeStyle: 'short' }))}</dd>` : ''}</dl>
      ${self ? `<p class="small text-secondary">${esc(t('admin.selfNote'))}</p>` : `<div class="d-flex flex-wrap gap-2 mb-3">
        ${u.status !== 'ACTIVE' && u.status !== 'PENDING' ? `<button class="btn btn-outline-primary btn-sm" data-do="status" data-v="ACTIVE"><i class="bi bi-check-circle me-1"></i>${esc(t('admin.activate'))}</button>` : ''}
        ${u.status === 'ACTIVE' ? `<button class="btn btn-ghost btn-sm" data-do="status" data-v="INACTIVE"><i class="bi bi-pause-circle me-1"></i>${esc(t('admin.deactivate'))}</button>
          <button class="btn btn-outline-danger btn-sm" data-do="status" data-v="SUSPENDED"><i class="bi bi-slash-circle me-1"></i>${esc(t('admin.suspend'))}</button>
          <button class="btn btn-ghost btn-sm" data-do="reset"><i class="bi bi-key me-1"></i>${esc(t('admin.resetPassword'))}</button>
          <button class="btn btn-ghost btn-sm" data-do="role" data-v="${u.role === 'ADMIN' ? 'USER' : 'ADMIN'}"><i class="bi bi-shield me-1"></i>${esc(t(u.role === 'ADMIN' ? 'admin.makeUser' : 'admin.makeAdmin'))}</button>` : ''}</div>`}
      <h3 class="small-caps">${esc(t('dash.activity'))}</h3>
      <ul class="activity-list">${d.logs.map((l) => `<li><span class="dot"></span><div><span class="chip me-1">${esc(l.action)}</span>${esc(l.description)}<div class="small text-secondary">${esc(timeAgo(l.at))}</div></div></li>`).join('') || `<li class="text-secondary">${esc(t('dash.noActivity'))}</li>`}</ul>`;
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]'); if (!b) return;
      guard(b, async () => {
        try {
          if (b.dataset.do === 'status') {
            if (!(await confirmDialog(t('admin.confirmStatus', { user: u.username, status: t('ustatus.' + b.dataset.v) }), { danger: b.dataset.v !== 'ACTIVE' }))) return;
            await Api.call('admin.users.setStatus', { userId, status: b.dataset.v });
          } else if (b.dataset.do === 'reset') {
            if (!(await confirmDialog(t('admin.confirmReset', { user: u.username }), {}))) return;
            await Api.call('admin.users.resetPassword', { userId });
          } else if (b.dataset.do === 'role') {
            if (!(await confirmDialog(t('admin.confirmRole', { user: u.username, role: b.dataset.v }), { danger: b.dataset.v === 'ADMIN' }))) return;
            await Api.call('admin.users.setRole', { userId, role: b.dataset.v });
          }
          toast(t('admin.done'), 'success'); m.hide(); reload();
        } catch (err) { toast(errMsg(err), 'error'); }
      });
    });
  }

  /* ---------------- quest templates + rewards ---------------- */
  async function renderQuests() {
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(6)}</div><div class="aw-card">${skeleton(1.4, 8)}</div>`;
    const [cfg, tpl] = await Promise.all([Api.call('admin.config.get'), Api.call('admin.templates.list')]);
    let items = tpl.items;
    view.innerHTML = `
      <section class="aw-card mb-3"><div class="aw-card-title"><h2>${esc(t('admin.expRewards'))}</h2></div>
        <form id="cfgForm" class="row g-3">
          ${DIFFS.map((d) => `<div class="col-6 col-md"><label class="form-label" for="exp${d}">${esc(t('diff.' + d))} · EXP</label><input type="number" class="form-control" id="exp${d}" name="exp_${d}" min="0" max="10000" step="1" required value="${cfg.EXP_REWARDS[d]}"></div>`).join('')}
          <div class="w-100 m-0"></div>
          ${DIFFS.map((d) => `<div class="col-6 col-md"><label class="form-label" for="sp${d}">${esc(t('diff.' + d))} · ${esc(t('admin.statPoints'))}</label><input type="number" class="form-control" id="sp${d}" name="sp_${d}" min="0" max="100" step="1" required value="${cfg.STAT_POINTS[d]}"></div>`).join('')}
          <div class="col-md-4"><label class="form-label" for="cap">${esc(t('admin.dailyCap'))}</label><input type="number" class="form-control" id="cap" name="cap" min="0" max="100000" step="1" required value="${cfg.MAX_DAILY_EXP}"><div class="form-text">${esc(t('admin.dailyCapHint'))}</div></div>
          <div class="col-md-4"><label class="form-label" for="lb">${esc(t('admin.levelBase'))}</label><input type="number" class="form-control" id="lb" name="lb" min="10" max="10000" step="1" required value="${cfg.LEVEL_BASE}"></div>
          <div class="col-md-4"><label class="form-label" for="le">${esc(t('admin.levelExp'))}</label><input type="number" class="form-control" id="le" name="le" min="1" max="3" step="0.05" required value="${cfg.LEVEL_EXPONENT}"><div class="form-text">${esc(t('admin.levelFormula'))}</div></div>
          <div class="col-12"><button class="btn btn-primary" type="submit">${esc(t('common.save'))}</button></div>
        </form></section>
      <section class="aw-card"><div class="aw-card-title"><h2>${esc(t('nav.questTemplates'))}</h2><button class="btn btn-primary btn-sm" id="newTpl"><i class="bi bi-plus-lg me-1"></i>${esc(t('admin.newTemplate'))}</button></div>
        <p class="small text-secondary">${esc(t('admin.templatesHint'))}</p>
        <div class="filter-bar mb-2"><select class="form-select w-auto" id="tplOcc" aria-label="${esc(t('auth.occupation'))}"><option value="">${esc(t('admin.allOccupations'))}</option>${opts(OCC, 'occ.')}</select></div>
        <div id="tplBox"></div></section>`;
    const form = $('#cfgForm');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const f = Object.fromEntries(new FormData(form).entries());
      const payload = { EXP_REWARDS: {}, STAT_POINTS: {}, MAX_DAILY_EXP: Number(f.cap), LEVEL_BASE: Number(f.lb), LEVEL_EXPONENT: Number(f.le) };
      DIFFS.forEach((d) => { payload.EXP_REWARDS[d] = Number(f['exp_' + d]); payload.STAT_POINTS[d] = Number(f['sp_' + d]); });
      guard(form.querySelector('[type=submit]'), async () => {
        try { await Api.call('admin.config.update', payload); sessionStorage.removeItem('awaken.config'); toast(t('settings.saved'), 'success'); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    let occFilter = '';
    const draw = () => {
      const list = items.filter((x) => !occFilter || x.occupation === occFilter);
      $('#tplBox').innerHTML = `<div class="table-wrap"><table class="table table-aw"><thead><tr><th>${esc(t('quest.fTitle'))}</th><th>${esc(t('auth.occupation'))}</th><th class="hide-mobile">${esc(t('quest.fType'))}</th><th class="hide-mobile">${esc(t('quest.fDifficulty'))}</th><th>${esc(t('admin.active'))}</th><th></th></tr></thead><tbody>
        ${list.map((x) => `<tr><td>${esc(x.title)}<div class="small text-secondary">${esc(t('cat.' + x.category))} · ${esc(x.relatedStat)}</div></td><td>${esc(t('occ.' + x.occupation))}</td><td class="hide-mobile">${esc(t('qtype.' + x.type))}</td><td class="hide-mobile">${esc(t('diff.' + x.difficulty))}</td>
          <td>${x.active ? '<span class="chip success">✓</span>' : '<span class="chip">—</span>'}</td><td class="text-end text-nowrap"><button class="btn btn-ghost btn-sm" data-edit="${esc(x.id)}" aria-label="${esc(t('common.edit'))}"><i class="bi bi-pencil"></i></button><button class="btn btn-ghost btn-sm text-danger" data-del="${esc(x.id)}" aria-label="${esc(t('common.delete'))}"><i class="bi bi-trash"></i></button></td></tr>`).join('') || `<tr><td colspan="6" class="text-center text-secondary py-3">${esc(t('dash.noData'))}</td></tr>`}</tbody></table></div>`;
    };
    $('#tplOcc').addEventListener('change', (e) => { occFilter = e.target.value; draw(); });
    const edit = (x) => {
      const v = x || { occupation: 'General', title: '', description: '', category: 'Productivity', difficulty: 'Normal', type: 'Daily', relatedStat: 'AGI', active: true };
      const { el, m } = modal(`<form novalidate><div class="modal-header border-0"><h2 class="modal-title h5">${esc(t(x ? 'admin.editTemplate' : 'admin.newTemplate'))}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${esc(t('common.close'))}"></button></div>
        <div class="modal-body"><div class="row g-3">
          <div class="col-12"><label class="form-label" for="tTitle">${esc(t('quest.fTitle'))}</label><input class="form-control" id="tTitle" name="title" required minlength="2" maxlength="100" value="${esc(v.title)}"></div>
          <div class="col-12"><label class="form-label" for="tDesc">${esc(t('quest.fDesc'))}</label><textarea class="form-control" id="tDesc" name="description" maxlength="500" rows="2">${esc(v.description)}</textarea></div>
          <div class="col-sm-6"><label class="form-label" for="tOcc">${esc(t('auth.occupation'))}</label><select class="form-select" id="tOcc" name="occupation">${opts(OCC, 'occ.', v.occupation)}</select></div>
          <div class="col-sm-6"><label class="form-label" for="tCat">${esc(t('quest.fCategory'))}</label><select class="form-select" id="tCat" name="category">${opts(CATEGORIES, 'cat.', v.category)}</select></div>
          <div class="col-sm-4"><label class="form-label" for="tType">${esc(t('quest.fType'))}</label><select class="form-select" id="tType" name="type">${opts(TYPES, 'qtype.', v.type)}</select></div>
          <div class="col-sm-4"><label class="form-label" for="tDiff">${esc(t('quest.fDifficulty'))}</label><select class="form-select" id="tDiff" name="difficulty">${opts(DIFFS, 'diff.', v.difficulty)}</select></div>
          <div class="col-sm-4"><label class="form-label" for="tStat">${esc(t('quest.fStat'))}</label><select class="form-select" id="tStat" name="relatedStat">${opts(STATS, '', v.relatedStat)}</select></div>
          <div class="col-12 form-check form-switch ms-2"><input class="form-check-input" type="checkbox" role="switch" id="tActive" name="active" ${v.active ? 'checked' : ''}><label class="form-check-label" for="tActive">${esc(t('admin.active'))}</label></div>
        </div></div><div class="modal-footer border-0"><button type="button" class="btn btn-ghost" data-bs-dismiss="modal">${esc(t('common.cancel'))}</button><button class="btn btn-primary" type="submit">${esc(t('common.save'))}</button></div></form>`);
      const f = el.querySelector('form');
      f.addEventListener('submit', (e) => {
        e.preventDefault(); f.classList.add('was-validated'); if (!f.checkValidity()) return;
        const data = Object.fromEntries(new FormData(f).entries()); data.active = f.active.checked; if (x) data.id = x.id;
        guard(f.querySelector('[type=submit]'), async () => {
          try {
            const r = await Api.call('admin.templates.save', data);
            const i = items.findIndex((y) => y.id === r.template.id); if (i > -1) items[i] = r.template; else items.push(r.template);
            m.hide(); draw(); toast(t('settings.saved'), 'success');
          } catch (err) { toast(errMsg(err), 'error'); }
        });
      });
    };
    $('#newTpl').addEventListener('click', () => edit(null));
    $('#tplBox').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
      if (ed) edit(items.find((x) => x.id === ed.dataset.edit));
      if (del) guard(del, async () => {
        const x = items.find((y) => y.id === del.dataset.del);
        if (!(await confirmDialog(t('admin.confirmDeleteTpl', { title: x.title }), { danger: true, ok: t('common.delete') }))) return;
        try { await Api.call('admin.templates.delete', { id: x.id }); items = items.filter((y) => y.id !== x.id); draw(); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    draw();
  }

  /* ---------------- achievements ---------------- */
  async function renderAchievements() {
    view.innerHTML = `<div class="aw-card">${skeleton(1.4, 10)}</div>`;
    let items = (await Api.call('admin.achievements.list')).items;
    view.innerHTML = `<section class="aw-card"><div class="aw-card-title"><h2>${esc(t('nav.achievements'))}</h2><button class="btn btn-primary btn-sm" id="newAch"><i class="bi bi-plus-lg me-1"></i>${esc(t('admin.newAchievement'))}</button></div><div id="achBox"></div></section>`;
    const draw = () => {
      $('#achBox').innerHTML = `<div class="table-wrap"><table class="table table-aw"><thead><tr><th>${esc(t('admin.achievement'))}</th><th>${esc(t('admin.rarity'))}</th><th class="hide-mobile">${esc(t('admin.requirement'))}</th><th>${esc(t('admin.unlockedBy'))}</th><th>${esc(t('admin.active'))}</th><th></th></tr></thead><tbody>
        ${items.map((a) => `<tr><td><div class="d-flex align-items-center gap-2"><span class="ach-icon" style="--c: var(--rar-${esc(a.rarity)})"><i class="bi ${esc(a.icon)}"></i></span><div class="min-w-0"><div class="fw-semibold">${esc(a.name)}</div><div class="small text-secondary">${esc(a.description)}</div></div></div></td>
          <td><span class="rarity" style="color: var(--rar-${esc(a.rarity)})">${esc(t('rarity.' + a.rarity))}</span></td><td class="hide-mobile small mono">${esc(a.requirementType)} ≥ ${num(a.requirementValue)}</td><td>${num(a.unlockedBy)}</td>
          <td>${a.active ? '<span class="chip success">✓</span>' : '<span class="chip">—</span>'}</td><td class="text-end text-nowrap"><button class="btn btn-ghost btn-sm" data-edit="${esc(a.id)}" aria-label="${esc(t('common.edit'))}"><i class="bi bi-pencil"></i></button><button class="btn btn-ghost btn-sm text-danger" data-del="${esc(a.id)}" aria-label="${esc(t('common.delete'))}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody></table></div>`;
    };
    const edit = (a) => {
      const v = a || { name: '', nameId: '', description: '', descriptionId: '', rarity: 'Common', icon: 'bi-award', requirementType: 'QUESTS_COMPLETED', requirementValue: 1, active: true };
      const { el, m } = modal(`<form novalidate><div class="modal-header border-0"><h2 class="modal-title h5">${esc(t(a ? 'admin.editAchievement' : 'admin.newAchievement'))}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${esc(t('common.close'))}"></button></div>
        <div class="modal-body"><div class="row g-3">
          <div class="col-sm-6"><label class="form-label" for="aName">${esc(t('admin.nameEn'))}</label><input class="form-control" id="aName" name="name" required minlength="2" maxlength="60" value="${esc(v.name)}"></div>
          <div class="col-sm-6"><label class="form-label" for="aNameId">${esc(t('admin.nameId'))}</label><input class="form-control" id="aNameId" name="nameId" maxlength="60" value="${esc(v.nameId)}"></div>
          <div class="col-sm-6"><label class="form-label" for="aDesc">${esc(t('admin.descEn'))}</label><input class="form-control" id="aDesc" name="description" required maxlength="200" value="${esc(v.description)}"></div>
          <div class="col-sm-6"><label class="form-label" for="aDescId">${esc(t('admin.descId'))}</label><input class="form-control" id="aDescId" name="descriptionId" maxlength="200" value="${esc(v.descriptionId)}"></div>
          <div class="col-sm-4"><label class="form-label" for="aRar">${esc(t('admin.rarity'))}</label><select class="form-select" id="aRar" name="rarity">${opts(RARITIES, 'rarity.', v.rarity)}</select></div>
          <div class="col-sm-4"><label class="form-label" for="aIcon">${esc(t('admin.icon'))}</label><input class="form-control" id="aIcon" name="icon" pattern="bi-[a-z0-9\\-]{1,40}" value="${esc(v.icon)}"><div class="form-text">Bootstrap Icons, e.g. bi-fire</div></div>
          <div class="col-sm-4 d-flex align-items-end"><span class="ach-icon" id="aIconPrev" style="--c: var(--rar-${esc(v.rarity)})"><i class="bi ${esc(v.icon)}"></i></span></div>
          <div class="col-sm-8"><label class="form-label" for="aReq">${esc(t('admin.requirement'))}</label><select class="form-select" id="aReq" name="requirementType">${opts(REQ_TYPES, '', v.requirementType)}</select></div>
          <div class="col-sm-4"><label class="form-label" for="aVal">${esc(t('admin.value'))}</label><input type="number" class="form-control" id="aVal" name="requirementValue" min="1" step="1" required value="${v.requirementValue}"></div>
          <div class="col-12 form-check form-switch ms-2"><input class="form-check-input" type="checkbox" role="switch" id="aActive" name="active" ${v.active ? 'checked' : ''}><label class="form-check-label" for="aActive">${esc(t('admin.active'))}</label></div>
        </div></div><div class="modal-footer border-0"><button type="button" class="btn btn-ghost" data-bs-dismiss="modal">${esc(t('common.cancel'))}</button><button class="btn btn-primary" type="submit">${esc(t('common.save'))}</button></div></form>`, 'modal-lg');
      const f = el.querySelector('form');
      const prev = () => { const ic = el.querySelector('#aIconPrev'); ic.style.setProperty('--c', `var(--rar-${f.rarity.value})`); ic.querySelector('i').className = 'bi ' + (/^bi-[a-z0-9-]+$/.test(f.icon.value) ? f.icon.value : 'bi-award'); };
      f.icon.addEventListener('input', prev); f.rarity.addEventListener('change', prev);
      f.addEventListener('submit', (e) => {
        e.preventDefault(); f.classList.add('was-validated'); if (!f.checkValidity()) return;
        const data = Object.fromEntries(new FormData(f).entries()); data.active = f.active.checked; data.requirementValue = Number(data.requirementValue); if (a) data.id = a.id;
        guard(f.querySelector('[type=submit]'), async () => {
          try { await Api.call('admin.achievements.save', data); items = (await Api.call('admin.achievements.list')).items; m.hide(); draw(); toast(t('settings.saved'), 'success'); }
          catch (err) { toast(errMsg(err), 'error'); }
        });
      });
    };
    $('#newAch').addEventListener('click', () => edit(null));
    $('#achBox').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
      if (ed) edit(items.find((x) => x.id === ed.dataset.edit));
      if (del) guard(del, async () => {
        const a = items.find((x) => x.id === del.dataset.del);
        if (!(await confirmDialog(t('admin.confirmDeleteAch', { name: a.name }), { danger: true, ok: t('common.delete') }))) return;
        try { await Api.call('admin.achievements.delete', { id: a.id }); items = items.filter((x) => x.id !== a.id); draw(); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    draw();
  }

  /* ---------------- settings + rank requirements ---------------- */
  async function renderSettings() {
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(8)}</div>`;
    const [s, cfg] = await Promise.all([Api.call('admin.settings.get'), Api.call('admin.config.get')]);
    view.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-5"><section class="aw-card"><div class="aw-card-title"><h2>${esc(t('admin.appSettings'))}</h2></div>
          <form id="setForm" novalidate>
            <label class="form-label" for="sName">${esc(t('admin.appName'))}</label><input class="form-control mb-3" id="sName" name="APP_NAME" maxlength="60" value="${esc(s.APP_NAME)}">
            <label class="form-label" for="sLang2">${esc(t('admin.defaultLanguage'))}</label><select class="form-select mb-3" id="sLang2" name="DEFAULT_LANGUAGE"><option value="id" ${s.DEFAULT_LANGUAGE === 'id' ? 'selected' : ''}>Bahasa Indonesia</option><option value="en" ${s.DEFAULT_LANGUAGE === 'en' ? 'selected' : ''}>English</option></select>
            <label class="form-label" for="sSupport">${esc(t('admin.supportEmail'))}</label><input type="email" class="form-control mb-3" id="sSupport" name="SUPPORT_EMAIL" value="${esc(s.SUPPORT_EMAIL)}">
            <label class="form-label" for="sAnn">${esc(t('admin.announcement'))}</label><textarea class="form-control mb-3" id="sAnn" name="ANNOUNCEMENT" maxlength="300" rows="3">${esc(s.ANNOUNCEMENT)}</textarea>
            <div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" role="switch" id="sReg" name="REGISTRATION_OPEN" ${String(s.REGISTRATION_OPEN) === 'true' ? 'checked' : ''}><label class="form-check-label" for="sReg">${esc(t('admin.registrationOpen'))}</label></div>
            <div class="form-check form-switch mb-3"><input class="form-check-input" type="checkbox" role="switch" id="sMaint" name="MAINTENANCE_MODE" ${String(s.MAINTENANCE_MODE) === 'true' ? 'checked' : ''}><label class="form-check-label" for="sMaint">${esc(t('admin.maintenance'))}</label><div class="form-text">${esc(t('admin.maintenanceHint'))}</div></div>
            <button class="btn btn-primary" type="submit">${esc(t('common.save'))}</button>
          </form></section></div>
        <div class="col-lg-7"><section class="aw-card"><div class="aw-card-title"><h2>${esc(t('admin.rankRequirements'))}</h2></div>
          <p class="small text-secondary">${esc(t('admin.rankHint'))}</p>
          <form id="rankForm"><div class="table-wrap"><table class="table table-aw"><thead><tr><th>${esc(t('profile.rank'))}</th><th>${esc(t('admin.title'))}</th><th>${esc(t('admin.minLevel'))}</th><th>${esc(t('admin.minAch'))}</th></tr></thead><tbody>
            ${cfg.RANK_REQUIREMENTS.map((r, i) => `<tr><td>${rankBadge(r.rank, 'sm')}</td><td><input class="form-control form-control-sm" name="title_${i}" value="${esc(r.title)}" maxlength="30" aria-label="${esc(t('admin.title'))} ${esc(r.rank)}"></td>
              <td><input type="number" class="form-control form-control-sm" name="lv_${i}" min="1" step="1" required value="${r.minLevel}" ${i === 0 ? 'readonly' : ''} aria-label="${esc(t('admin.minLevel'))} ${esc(r.rank)}"></td>
              <td><input type="number" class="form-control form-control-sm" name="ach_${i}" min="0" step="1" required value="${r.minAchievements}" aria-label="${esc(t('admin.minAch'))} ${esc(r.rank)}"></td></tr>`).join('')}
          </tbody></table></div><button class="btn btn-primary mt-2" type="submit">${esc(t('common.save'))}</button></form></section></div>
      </div>`;
    const sf = $('#setForm');
    sf.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!sf.checkValidity()) { sf.reportValidity(); return; }
      const data = { APP_NAME: sf.APP_NAME.value, DEFAULT_LANGUAGE: sf.DEFAULT_LANGUAGE.value, SUPPORT_EMAIL: sf.SUPPORT_EMAIL.value, ANNOUNCEMENT: sf.ANNOUNCEMENT.value,
        REGISTRATION_OPEN: sf.REGISTRATION_OPEN.checked, MAINTENANCE_MODE: sf.MAINTENANCE_MODE.checked };
      guard(sf.querySelector('[type=submit]'), async () => {
        try { await Api.call('admin.settings.update', data); sessionStorage.removeItem('awaken.config'); toast(t('settings.saved'), 'success'); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    const rf = $('#rankForm');
    rf.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!rf.checkValidity()) { rf.reportValidity(); return; }
      const f = Object.fromEntries(new FormData(rf).entries());
      const list = cfg.RANK_REQUIREMENTS.map((r, i) => ({ rank: r.rank, title: f['title_' + i], minLevel: Number(f['lv_' + i]), minAchievements: Number(f['ach_' + i]) }));
      guard(rf.querySelector('[type=submit]'), async () => {
        try { await Api.call('admin.config.update', { RANK_REQUIREMENTS: list }); sessionStorage.removeItem('awaken.config'); toast(t('settings.saved'), 'success'); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
  }

  const PAGES = { dashboard: renderDashboard, users: renderUsers, quests: renderQuests, achievements: renderAchievements, settings: renderSettings };
  async function run() {
    App.setTitle(TITLES[page]);
    Charts.destroyAll();
    try { await PAGES[page](); }
    catch (e) {
      view.innerHTML = `<div class="aw-card empty-state"><i class="bi bi-exclamation-triangle"></i><p>${esc(errMsg(e))}</p><button class="btn btn-primary" id="retry">${esc(t('common.retry'))}</button></div>`;
      $('#retry').addEventListener('click', run);
    }
  }
  window.addEventListener('awaken:lang', run);
  run();
})();
