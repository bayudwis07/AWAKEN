/**
 * AWAKEN — app.js
 * Shared UI core: escaping, toasts, theme, app shell (sidebar / topbar / bottom nav), PWA, auth guard,
 * system windows (level-up), and the hash router used by index.html.
 */
(function () {
  'use strict';
  const t = (k, v) => I18n.t(k, v);

  /* ---------------- small helpers ---------------- */
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const debounce = (fn, ms) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };
  const num = (n) => new Intl.NumberFormat(I18n.lang === 'id' ? 'id-ID' : 'en-US').format(n || 0);

  function fmtDate(iso, opts) {
    if (!iso) return '—';
    const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T00:00:00') : new Date(String(iso).replace(' ', 'T'));
    if (isNaN(d)) return esc(iso);
    return new Intl.DateTimeFormat(I18n.lang === 'id' ? 'id-ID' : 'en-US', opts || { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  }
  function timeAgo(iso) {
    const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
    if (isNaN(s)) return '';
    const rtf = new Intl.RelativeTimeFormat(I18n.lang, { numeric: 'auto' });
    if (s < 60) return rtf.format(-s, 'second');
    if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
    if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
    return rtf.format(-Math.round(s / 86400), 'day');
  }

  function setBusy(btn, busy) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  /** Runs an async action from a button once at a time (prevents duplicate submissions). */
  async function guard(btn, fn) {
    if (btn && btn.getAttribute('aria-busy') === 'true') return;
    setBusy(btn, true);
    try { return await fn(); } finally { setBusy(btn, false); }
  }

  function errMsg(e) {
    if (!e) return t('err.INTERNAL');
    const key = 'err.' + e.code;
    let msg = I18n.has(key) ? t(key, e) : (e.message || t('err.INTERNAL'));
    if (e.code === 'INVALID_OTP' && e.attemptsLeft !== undefined) msg += ' ' + t('otp.attemptsLeft', { n: e.attemptsLeft });
    return msg;
  }

  function toast(msg, type) {
    let box = $('#toastBox');
    if (!box) { box = document.createElement('div'); box.id = 'toastBox'; box.className = 'toast-container position-fixed bottom-0 end-0 p-3'; document.body.appendChild(box); }
    const el = document.createElement('div');
    const icon = { success: 'bi-check-circle-fill text-success', error: 'bi-exclamation-circle-fill text-danger', warning: 'bi-exclamation-triangle-fill text-warning' }[type] || 'bi-info-circle-fill text-accent';
    el.className = 'toast align-items-center';
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    el.innerHTML = `<div class="d-flex"><div class="toast-body d-flex gap-2 align-items-start"><i class="bi ${icon}"></i><span>${esc(msg)}</span></div>
      <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="${esc(t('common.close'))}"></button></div>`;
    box.appendChild(el);
    const tt = new bootstrap.Toast(el, { delay: type === 'error' ? 6000 : 3500 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    tt.show();
  }

  /** Bootstrap modal built on demand; resolves true/false. */
  function confirmDialog(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<div class="modal fade" tabindex="-1" aria-modal="true" role="dialog"><div class="modal-dialog modal-dialog-centered modal-sm"><div class="modal-content p-2">
        <div class="modal-body"><h2 class="h6 mb-2">${esc(opts.title || t('common.confirm'))}</h2><p class="mb-0 text-secondary small">${esc(message)}</p></div>
        <div class="modal-footer border-0"><button class="btn btn-ghost" data-r="0">${esc(t('common.cancel'))}</button>
        <button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${esc(opts.ok || t('common.confirm'))}</button></div></div></div></div>`;
      const el = wrap.firstElementChild; document.body.appendChild(el);
      const m = new bootstrap.Modal(el);
      let result = false;
      el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-r]'); if (b) { result = b.dataset.r === '1'; m.hide(); } });
      el.addEventListener('hidden.bs.modal', () => { el.remove(); resolve(result); });
      m.show();
    });
  }

  /* ---------------- theme ---------------- */
  const Theme = {
    get() { return localStorage.getItem('awaken.theme') || 'system'; },
    resolved(pref) { pref = pref || this.get(); return pref === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref; },
    apply(pref) {
      document.documentElement.setAttribute('data-bs-theme', this.resolved(pref));
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', this.resolved(pref) === 'dark' ? '#101114' : '#FFFFFF');
      $$('[data-theme-icon]').forEach((i) => { i.className = 'bi ' + ({ light: 'bi-sun', dark: 'bi-moon-stars', system: 'bi-circle-half' }[this.get()]); });
      $$('[data-set-theme]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setTheme === this.get())));
      window.dispatchEvent(new CustomEvent('awaken:theme'));
    },
    set(pref, sync) {
      localStorage.setItem('awaken.theme', pref);
      this.apply(pref);
      if (sync && Session.token()) Api.call('user.updatePreferences', { theme: pref }).then((r) => Session.setUser(r.user)).catch(() => {});
    },
    init() {
      this.apply();
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (this.get() === 'system') this.apply(); });
    }
  };

  function setLanguage(lang, sync) {
    I18n.setLang(lang);
    if (sync && Session.token()) Api.call('user.updatePreferences', { language: lang }).then((r) => Session.setUser(r.user)).catch(() => {});
  }

  /** Apply a signed-in user's saved preferences on this device. */
  function adoptUserPrefs(user) {
    if (!user) return;
    if (user.theme && user.theme !== Theme.get()) { localStorage.setItem('awaken.theme', user.theme); Theme.apply(); }
    if (user.language && user.language !== I18n.lang) I18n.setLang(user.language);
  }

  /* ---------------- icons & badges ---------------- */
  const AVATAR_ICONS = { sword: 'bi-crosshair', shield: 'bi-shield-fill', flame: 'bi-fire', moon: 'bi-moon-stars-fill', star: 'bi-star-fill', bolt: 'bi-lightning-charge-fill',
    book: 'bi-book-fill', crown: 'bi-trophy-fill', leaf: 'bi-tree-fill', mountain: 'bi-triangle-fill', compass: 'bi-compass-fill', gem: 'bi-gem' };
  const STAT_ICONS = { STR: 'bi-lightning-charge', INT: 'bi-lightbulb', VIT: 'bi-heart-pulse', AGI: 'bi-wind', WIS: 'bi-eye', DISC: 'bi-shield-check' };
  const CAT_ICONS = { 'Education': 'bi-mortarboard', 'Career': 'bi-briefcase', 'Financial': 'bi-cash-coin', 'Health': 'bi-heart-pulse', 'Fitness': 'bi-bicycle',
    'Spiritual': 'bi-moon-stars', 'Productivity': 'bi-lightning', 'Social': 'bi-people', 'Personal Development': 'bi-person-up', 'Daily Habits': 'bi-sunrise' };
  const avatarHtml = (a, cls) => `<span class="avatar ${cls || ''}" aria-hidden="true"><i class="bi ${AVATAR_ICONS[a] || AVATAR_ICONS.sword}"></i></span>`;
  const rankBadge = (rank, cls) => `<span class="rank-badge ${cls || ''}" data-rank="${esc(rank)}" style="--c: var(--rank-${esc(rank)}, var(--rank-F))" role="img" aria-label="${esc(t('rank.label', { rank }))}"><span>${esc(rank)}</span></span>`;
  const statusChip = (s) => `<span class="chip ${({ 'Completed': 'success', 'In Progress': 'accent', 'Failed': 'danger', 'Expired': 'warning' })[s] || ''}">${esc(t('status.' + s))}</span>`;
  const progressBar = (pct, label) => `<div class="aw-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="${esc(label || '')}"><div class="bar" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
  const skeleton = (h, n) => Array.from({ length: n || 1 }, () => `<div class="skeleton mb-2" style="height:${h || 1}rem"></div>`).join('');
  const LOGO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18 12 6l8 12"/><path d="M8 13h8"/></svg>';

  /* ---------------- auth guard ---------------- */
  function loginUrl(base) { return (base || '') + 'login.html?next=' + encodeURIComponent((base ? 'admin/' : '') + (location.pathname.split('/').pop() || 'index.html') + location.hash); }

  function requireAuth(opts) {
    opts = opts || {};
    const s = Session.get();
    if (!s) { location.replace(loginUrl(opts.base)); return null; }
    if (opts.admin && s.user.role !== 'ADMIN') { location.replace((opts.base || '') + 'index.html'); return null; }
    window.addEventListener('awaken:unauthorized', () => location.replace(loginUrl(opts.base)));
    adoptUserPrefs(s.user);
    // Re-check with the server in the background: role/status changes take effect immediately.
    Api.call('auth.me', {}, { noRedirect: true }).then((r) => {
      Session.setUser(r.user);
      if (opts.admin && r.user.role !== 'ADMIN') location.replace((opts.base || '') + 'index.html');
    }).catch((e) => { if (e.code === 'UNAUTHORIZED') location.replace(loginUrl(opts.base)); });
    return s.user;
  }

  async function logout(base) {
    try { await Api.call('auth.logout', {}, { noRedirect: true, timeout: 8000 }); } catch (e) { /* signing out locally anyway */ }
    Session.clear();
    location.replace((base || '') + 'login.html');
  }

  /* ---------------- app shell ---------------- */
  const USER_NAV = [
    { id: 'dashboard', icon: 'bi-grid-1x2', key: 'nav.dashboard', mobile: true },
    { id: 'quests', icon: 'bi-journal-check', key: 'nav.quests', mobile: true },
    { id: 'daily', icon: 'bi-calendar-check', key: 'nav.daily', mobile: true },
    { id: 'achievements', icon: 'bi-trophy', key: 'nav.achievements', mobile: true },
    { id: 'profile', icon: 'bi-person', key: 'nav.profile', mobile: true },
    { id: 'settings', icon: 'bi-gear', key: 'nav.settings' }
  ];
  const ADMIN_NAV = [
    { id: 'admin-dashboard', href: 'index.html', icon: 'bi-speedometer2', key: 'nav.adminDashboard', mobile: true },
    { id: 'admin-users', href: 'users.html', icon: 'bi-people', key: 'nav.users', mobile: true },
    { id: 'admin-quests', href: 'quests.html', icon: 'bi-journal-text', key: 'nav.questTemplates', mobile: true },
    { id: 'admin-achievements', href: 'achievements.html', icon: 'bi-trophy', key: 'nav.achievements', mobile: true },
    { id: 'admin-settings', href: 'settings.html', icon: 'bi-sliders', key: 'nav.settings', mobile: true }
  ];

  /**
   * Builds sidebar + topbar + bottom nav around #view. mode: 'app' (index.html, hash routes) or 'admin' (admin/*.html).
   */
  function renderShell(mode, active) {
    const base = mode === 'admin' ? '../' : '';
    const user = Session.user() || {};
    const nav = mode === 'admin' ? ADMIN_NAV : USER_NAV;
    const href = (n) => (mode === 'admin' ? n.href : '#' + n.id);
    const link = (n) => `<a class="nav-link-aw" href="${href(n)}" data-nav="${n.id}" title="${esc(t(n.key))}"><i class="bi ${n.icon}" aria-hidden="true"></i><span class="label" data-i18n="${n.key}">${esc(t(n.key))}</span></a>`;
    const extra = mode === 'admin'
      ? `<div class="nav-section small-caps label" data-i18n="nav.app">${esc(t('nav.app'))}</div><a class="nav-link-aw" href="../index.html"><i class="bi bi-arrow-left-circle"></i><span class="label" data-i18n="nav.backToApp">${esc(t('nav.backToApp'))}</span></a>`
      : (user.role === 'ADMIN' ? `<div class="nav-section small-caps label" data-i18n="nav.admin">${esc(t('nav.admin'))}</div><a class="nav-link-aw" href="admin/index.html"><i class="bi bi-shield-lock"></i><span class="label" data-i18n="nav.adminPanel">${esc(t('nav.adminPanel'))}</span></a>` : '');
    const view = document.getElementById('view');
    const root = document.getElementById('app');
    root.innerHTML = `
      <a class="visually-hidden-focusable" href="#view" data-i18n="common.skip">${esc(t('common.skip'))}</a>
      <div class="app">
        <aside class="sidebar" aria-label="${esc(t('nav.main'))}">
          <a class="brand" href="${base}index.html"><span class="brand-mark">${LOGO_SVG}</span><span class="brand-text">AWAKEN</span></a>
          <nav>${nav.map(link).join('')}${extra}</nav>
          <div class="sidebar-foot">
            <div class="d-flex align-items-center gap-2 px-1">${avatarHtml(user.avatar)}
              <div class="label text-truncate small"><div class="fw-semibold text-truncate">${esc(user.displayName || user.username || '')}</div>
              <div class="text-secondary text-truncate">@${esc(user.username || '')}</div></div></div>
          </div>
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="btn btn-ghost btn-icon hide-mobile" id="sidebarToggle" aria-label="${esc(t('nav.toggleSidebar'))}"><i class="bi bi-layout-sidebar"></i></button>
            <a class="brand show-mobile" href="${base}index.html" aria-label="AWAKEN"><span class="brand-mark">${LOGO_SVG}</span></a>
            <h1 class="page-title" id="pageTitle"></h1>
            <button class="btn btn-ghost btn-icon d-none" id="installBtn" aria-label="${esc(t('pwa.install'))}" title="${esc(t('pwa.install'))}"><i class="bi bi-download"></i></button>
            <button class="btn btn-ghost btn-sm fw-bold" id="langBtn" aria-label="${esc(t('settings.language'))}">${I18n.lang.toUpperCase()}</button>
            <div class="dropdown">
              <button class="btn btn-ghost btn-icon" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${esc(t('settings.theme'))}"><i data-theme-icon class="bi bi-circle-half"></i></button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li><button class="dropdown-item" data-set-theme="light"><i class="bi bi-sun me-2"></i><span data-i18n="theme.light">${esc(t('theme.light'))}</span></button></li>
                <li><button class="dropdown-item" data-set-theme="dark"><i class="bi bi-moon-stars me-2"></i><span data-i18n="theme.dark">${esc(t('theme.dark'))}</span></button></li>
                <li><button class="dropdown-item" data-set-theme="system"><i class="bi bi-circle-half me-2"></i><span data-i18n="theme.system">${esc(t('theme.system'))}</span></button></li>
              </ul>
            </div>
            <div class="dropdown">
              <button class="btn btn-ghost p-1" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${esc(t('nav.account'))}">${avatarHtml(user.avatar)}</button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li><span class="dropdown-item-text small text-secondary">@${esc(user.username || '')}</span></li>
                <li><a class="dropdown-item" href="${base}index.html#profile"><i class="bi bi-person me-2"></i><span data-i18n="nav.profile">${esc(t('nav.profile'))}</span></a></li>
                <li><a class="dropdown-item" href="${base}index.html#settings"><i class="bi bi-gear me-2"></i><span data-i18n="nav.settings">${esc(t('nav.settings'))}</span></a></li>
                ${user.role === 'ADMIN' ? `<li><a class="dropdown-item" href="${base}admin/index.html"><i class="bi bi-shield-lock me-2"></i><span data-i18n="nav.adminPanel">${esc(t('nav.adminPanel'))}</span></a></li>` : ''}
                <li><hr class="dropdown-divider"></li>
                <li><button class="dropdown-item text-danger" id="logoutBtn"><i class="bi bi-box-arrow-right me-2"></i><span data-i18n="auth.logout">${esc(t('auth.logout'))}</span></button></li>
              </ul>
            </div>
          </header>
          <main class="content" id="viewHost" tabindex="-1"></main>
        </div>
      </div>
      <nav class="bottom-nav" aria-label="${esc(t('nav.main'))}">${nav.filter((n) => n.mobile).map((n) => `<a href="${href(n)}" data-nav="${n.id}"><i class="bi ${n.icon}" aria-hidden="true"></i><span data-i18n="${n.key}">${esc(t(n.key))}</span></a>`).join('')}</nav>`;
    $('#viewHost').appendChild(view);
    if (localStorage.getItem('awaken.sidebar') === 'collapsed') document.body.classList.add('sidebar-collapsed');
    $('#sidebarToggle').addEventListener('click', () => {
      document.body.classList.toggle('sidebar-collapsed');
      localStorage.setItem('awaken.sidebar', document.body.classList.contains('sidebar-collapsed') ? 'collapsed' : 'open');
    });
    $('#langBtn').addEventListener('click', () => setLanguage(I18n.lang === 'id' ? 'en' : 'id', true));
    $('#logoutBtn').addEventListener('click', () => logout(base));
    if (!root.dataset.bound) {
      root.dataset.bound = '1';
      root.addEventListener('click', (e) => { const b = e.target.closest('[data-set-theme]'); if (b) Theme.set(b.dataset.setTheme, true); });
      window.addEventListener('awaken:lang', () => { const b = $('#langBtn'); if (b) b.textContent = I18n.lang.toUpperCase(); });
    }
    Theme.apply();
    setActiveNav(active);
    Pwa.bindInstall();
  }

  function setActiveNav(id) {
    $$('[data-nav]').forEach((a) => { const on = a.dataset.nav === id; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  function setTitle(key) {
    const el = $('#pageTitle');
    if (el) { el.setAttribute('data-i18n', key); el.textContent = t(key); }
    document.title = t(key) + ' · AWAKEN';
  }

  /* ---------------- system windows ---------------- */
  function systemWindow(html, opts) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="modal fade system-window" tabindex="-1" role="dialog" aria-modal="true"><div class="modal-dialog modal-dialog-centered ${opts && opts.size ? opts.size : ''}"><div class="modal-content p-3">${html}</div></div></div>`;
    const el = wrap.firstElementChild; document.body.appendChild(el);
    const m = new bootstrap.Modal(el);
    el.addEventListener('hidden.bs.modal', () => el.remove());
    m.show();
    return { el, modal: m };
  }

  /** Shows the result of a quest completion: EXP, level-up window, rank-up and unlocked achievements. */
  function celebrate(res) {
    const p = res.progress || {};
    if (res.capped) toast(t('quest.capped', { exp: res.expGranted }), 'warning');
    else toast(t('quest.completedToast', { exp: res.expGranted }), 'success');
    if (p.leveledUp || p.rankChanged) {
      const stats = Object.entries(p.stats || {}).map(([k, v]) => `<div class="stat-tile"><div class="k"><i class="bi ${STAT_ICONS[k]}"></i>${k}</div><div class="v">${num(v)}</div></div>`).join('');
      systemWindow(`
        <div class="text-center levelup-anim">
          <div class="sys-head mb-3">[ ${esc(t('system.notification'))} ]</div>
          ${p.leveledUp ? `<div class="small-caps">${esc(t('level.levelUp'))}</div>
          <div class="d-flex align-items-center justify-content-center gap-3 my-2"><span class="levelup-num text-secondary">${p.levelBefore}</span><i class="bi bi-arrow-right fs-3 text-accent"></i><span class="levelup-num text-accent">${p.levelAfter}</span></div>` : ''}
          ${p.rankChanged ? `<div class="my-3"><div class="small-caps mb-2">${esc(t('rank.rankUp'))}</div>${rankBadge(p.rankAfter, 'lg')}</div>` : ''}
          <p class="mb-3">${esc(t('level.expGained', { exp: res.expGranted }))}</p>
          <div class="stat-grid mb-3 text-start">${stats}</div>
          <button class="btn btn-primary w-100" data-bs-dismiss="modal">${esc(t('common.continue'))}</button>
        </div>`);
    }
    (res.achievements || []).forEach((a, i) => setTimeout(() => toast(t('ach.unlockedToast', { name: I18n.lang === 'id' ? a.nameId : a.name }), 'success'), 600 + i * 700));
  }

  /* ---------------- PWA ---------------- */
  const Pwa = {
    deferred: null,
    register(base) {
      if (!('serviceWorker' in navigator)) return;
      window.addEventListener('load', () => {
        navigator.serviceWorker.register((base || '') + 'service-worker.js', { scope: base || './' }).then((reg) => {
          const notify = (w) => this.offerUpdate(w);
          if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
          reg.addEventListener('updatefound', () => {
            const w = reg.installing;
            w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) notify(w); });
          });
          setInterval(() => reg.update().catch(() => {}), 3600000);
        }).catch((e) => console.warn('SW registration failed', e));
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
      });
      window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.deferred = e; this.bindInstall(); });
      window.addEventListener('appinstalled', () => { this.deferred = null; this.bindInstall(); toast(t('pwa.installed'), 'success'); });
    },
    bindInstall() {
      $$('#installBtn, [data-install]').forEach((b) => {
        b.classList.toggle('d-none', !this.deferred);
        b.onclick = async () => { if (!this.deferred) return; this.deferred.prompt(); await this.deferred.userChoice; this.deferred = null; this.bindInstall(); };
      });
    },
    offerUpdate(worker) {
      let box = $('#toastBox');
      if (!box) { box = document.createElement('div'); box.id = 'toastBox'; box.className = 'toast-container position-fixed bottom-0 end-0 p-3'; document.body.appendChild(box); }
      const el = document.createElement('div');
      el.className = 'toast show'; el.setAttribute('role', 'status');
      el.innerHTML = `<div class="toast-body d-flex align-items-center gap-2"><i class="bi bi-arrow-repeat text-accent"></i><span class="flex-grow-1">${esc(t('pwa.updateAvailable'))}</span>
        <button class="btn btn-primary btn-sm">${esc(t('pwa.reload'))}</button></div>`;
      el.querySelector('button').addEventListener('click', () => worker.postMessage({ type: 'SKIP_WAITING' }));
      box.appendChild(el);
    }
  };

  function initOffline() {
    const bar = document.createElement('div');
    bar.className = 'offline-bar d-none'; bar.setAttribute('role', 'status');
    bar.innerHTML = `<i class="bi bi-wifi-off me-1"></i><span data-i18n="pwa.offline">${esc(t('pwa.offline'))}</span>`;
    document.body.appendChild(bar);
    const upd = () => bar.classList.toggle('d-none', navigator.onLine);
    window.addEventListener('online', upd); window.addEventListener('offline', upd); upd();
  }

  /* ---------------- password field helpers (auth + settings) ---------------- */
  const PW_RULES = { length: (p) => p.length >= 8, upper: (p) => /[A-Z]/.test(p), lower: (p) => /[a-z]/.test(p), number: (p) => /[0-9]/.test(p), special: (p) => /[^A-Za-z0-9]/.test(p) };

  function bindPasswordToggles(root) {
    $$('[data-toggle-pw]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.togglePw);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.querySelector('i').className = 'bi ' + (show ? 'bi-eye-slash' : 'bi-eye');
        btn.setAttribute('aria-label', t(show ? 'auth.hidePassword' : 'auth.showPassword'));
        btn.setAttribute('aria-pressed', String(show));
      });
    });
  }

  /** Live checklist; returns a function telling whether everything passes. */
  function bindPasswordChecklist(pwInput, confirmInput, listEl, meterEl) {
    const rules = Object.assign({}, PW_RULES, { match: (p) => confirmInput && p.length > 0 && p === confirmInput.value });
    listEl.innerHTML = Object.keys(rules).map((r) => `<li data-rule="${r}"><i class="bi bi-circle" aria-hidden="true"></i><span data-i18n="pw.${r}">${esc(t('pw.' + r))}</span></li>`).join('');
    const update = () => {
      const p = pwInput.value; let okCount = 0;
      Object.keys(rules).forEach((r) => {
        const ok = rules[r](p); if (ok) okCount++;
        const li = listEl.querySelector(`[data-rule="${r}"]`);
        li.classList.toggle('ok', ok);
        li.querySelector('i').className = 'bi ' + (ok ? 'bi-check-circle-fill' : 'bi-circle');
      });
      if (meterEl) meterEl.style.width = Math.round(okCount / Object.keys(rules).length * 100) + '%';
      return okCount === Object.keys(rules).length;
    };
    pwInput.addEventListener('input', update);
    if (confirmInput) confirmInput.addEventListener('input', update);
    update();
    return update;
  }

  /* ---------------- SPA router (index.html) ---------------- */
  const views = {};
  function registerView(id, def) { views[id] = def; }
  async function route() {
    const id = (location.hash || '#dashboard').slice(1).split('?')[0];
    const def = views[id] || views.dashboard;
    const key = views[id] ? id : 'dashboard';
    setActiveNav(key);
    setTitle(def.title);
    const view = $('#view');
    Charts.destroyAll();
    view.innerHTML = '';
    try { await def.render(view); }
    catch (e) {
      console.error(e);
      view.innerHTML = `<div class="aw-card empty-state"><i class="bi bi-exclamation-triangle"></i><p>${esc(errMsg(e))}</p><button class="btn btn-primary" id="retryView">${esc(t('common.retry'))}</button></div>`;
      $('#retryView').addEventListener('click', route);
    }
    const host = $('#viewHost'); if (host) host.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function startRouter() {
    window.addEventListener('hashchange', route);
    window.addEventListener('awaken:lang', route);
    window.addEventListener('awaken:theme', () => { if (Charts._list.length) route(); });
    route();
  }

  /* ---------------- charts (Chart.js loaded lazily, only on pages that draw charts) ---------------- */
  const CHART_SRC = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
  const Charts = {
    _p: null, _list: [],
    load() {
      if (window.Chart) return Promise.resolve(window.Chart);
      if (!this._p) {
        this._p = new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = CHART_SRC; s.async = true; s.crossOrigin = 'anonymous';
          s.onload = () => resolve(window.Chart); s.onerror = () => { this._p = null; reject(new Error('Chart.js failed to load')); };
          document.head.appendChild(s);
        });
      }
      return this._p;
    },
    colors() {
      const cs = getComputedStyle(document.documentElement);
      return { accent: cs.getPropertyValue('--aw-accent').trim() || '#FF7A18', text: cs.getPropertyValue('--aw-text-2').trim(), grid: cs.getPropertyValue('--aw-border').trim(),
        palette: ['#FF7A18', '#3B82F6', '#22C55E', '#8B5CF6', '#06B6D4', '#F59E0B', '#EF4444', '#EC4899', '#84CC16', '#64748B'] };
    },
    destroyAll() { this._list.forEach((c) => c.destroy()); this._list = []; },
    async draw(canvas, config) {
      if (!canvas) return null;
      try {
        const Chart = await this.load();
        const c = this.colors();
        Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
        Chart.defaults.color = c.text;
        Chart.defaults.borderColor = c.grid;
        const chart = new Chart(canvas, config(c));
        this._list.push(chart);
        return chart;
      } catch (e) {
        canvas.replaceWith(Object.assign(document.createElement('p'), { className: 'text-secondary small', textContent: t('common.chartUnavailable') }));
        return null;
      }
    }
  };

  /** Common boot for every page: theme, i18n, offline bar, service worker. */
  function boot(base) {
    Theme.init();
    I18n.init();
    initOffline();
    Pwa.register(base);
  }

  // index.html: everything loads with `defer`, so DOMContentLoaded fires after all view modules registered.
  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.dataset.page !== 'app') return;
    boot('');
    if (!requireAuth()) return;
    renderShell('app', 'dashboard');
    startRouter();
  });

  window.App = {
    esc, $, $$, debounce, num, fmtDate, timeAgo, setBusy, guard, errMsg, toast, confirmDialog,
    Theme, setLanguage, adoptUserPrefs, requireAuth, logout, renderShell, setTitle, setActiveNav,
    avatarHtml, rankBadge, statusChip, progressBar, skeleton, systemWindow, celebrate, LOGO_SVG,
    AVATAR_ICONS, STAT_ICONS, CAT_ICONS, bindPasswordToggles, bindPasswordChecklist, PW_RULES,
    registerView, route, startRouter, boot, Pwa, Charts
  };
})();
