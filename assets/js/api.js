/**
 * AWAKEN — api.js
 * Session storage and the single entry point to the Apps Script backend.
 *
 * Requests are POST with Content-Type text/plain so the browser treats them as "simple" requests and
 * skips the CORS preflight that Apps Script cannot answer. The session token goes in the JSON body.
 */
(function () {
  'use strict';
  const CFG = window.AWAKEN_CONFIG;
  const KEY = 'awaken.session';

  /** Remember Me keeps the session in localStorage; otherwise it lives only for this browser tab session. */
  const Session = {
    _read() {
      try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
    },
    get() {
      const s = this._read();
      if (!s || !s.token) return null;
      if (s.expiresAt && Date.parse(s.expiresAt) <= Date.now()) { this.clear(); return null; }
      return s;
    },
    token() { const s = this.get(); return s ? s.token : null; },
    user() { const s = this.get(); return s ? s.user : null; },
    set(token, expiresAt, user, remember) {
      this.clear();
      (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ token, expiresAt, user, remember: !!remember }));
    },
    setUser(user) {
      const s = this.get(); if (!s) return;
      s.user = user;
      (s.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
    },
    clear() { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }
  };

  class ApiError extends Error {
    constructor(code, message, extra) { super(message || code); this.code = code; Object.assign(this, extra || {}); }
  }

  // Read-only actions may be retried and de-duplicated safely; writes are never retried automatically.
  const READ_ACTIONS = new Set(['public.config', 'auth.me', 'user.dashboard', 'user.profile', 'user.activity', 'quest.list', 'quest.history',
    'daily.get', 'achievement.list', 'admin.stats', 'admin.users.list', 'admin.users.get', 'admin.templates.list', 'admin.config.get',
    'admin.achievements.list', 'admin.settings.get', 'admin.logs.list']);
  const RETRYABLE = new Set(['NETWORK', 'TIMEOUT', 'BUSY', 'INTERNAL']);
  const inflight = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function once(action, data, timeoutMs) {
    if (!navigator.onLine) throw new ApiError('OFFLINE', 'You are offline.');
    if (/REPLACE_WITH/.test(CFG.API_URL)) throw new ApiError('NOT_CONFIGURED', 'API_URL is not set in assets/js/config.js');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(CFG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: Session.token() || undefined, data: data || {} }),
        signal: ctrl.signal,
        redirect: 'follow',
        cache: 'no-store',
        credentials: 'omit'
      });
    } catch (e) {
      throw new ApiError(e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', e.message);
    } finally { clearTimeout(timer); }
    let body;
    try { body = await res.json(); } catch (e) { throw new ApiError('INTERNAL', 'Unexpected server response.'); }
    if (!body.ok) throw new ApiError(body.error.code, body.error.message, body.error);
    return body.data;
  }

  async function call(action, data, opts) {
    opts = opts || {};
    const isRead = READ_ACTIONS.has(action);
    const key = isRead ? action + '|' + JSON.stringify(data || {}) : null;
    if (key && inflight.has(key)) return inflight.get(key);
    const run = (async () => {
      const tries = isRead ? 3 : 1;
      for (let i = 0; ; i++) {
        try { return await once(action, data, opts.timeout || CFG.REQUEST_TIMEOUT_MS); }
        catch (e) {
          if (e.code === 'UNAUTHORIZED' && !action.startsWith('auth.login')) {
            Session.clear();
            if (!opts.noRedirect) window.dispatchEvent(new CustomEvent('awaken:unauthorized'));
          }
          if (i + 1 < tries && RETRYABLE.has(e.code)) { await sleep(600 * Math.pow(2, i)); continue; }
          throw e;
        }
      }
    })();
    if (key) { inflight.set(key, run); run.finally(() => inflight.delete(key)); }
    return run;
  }

  /** Public, non-sensitive config, cached for 10 minutes in sessionStorage. */
  async function publicConfig() {
    try {
      const c = JSON.parse(sessionStorage.getItem('awaken.config') || 'null');
      if (c && c.t > Date.now() - 600000) return c.v;
    } catch (e) { /* ignore */ }
    const v = await call('public.config');
    sessionStorage.setItem('awaken.config', JSON.stringify({ t: Date.now(), v }));
    return v;
  }

  window.Session = Session;
  window.ApiError = ApiError;
  window.Api = { call, publicConfig };
})();
