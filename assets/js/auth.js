/**
 * AWAKEN — auth.js
 * Login, registration, OTP verification, forgot and reset password. The page is picked from <body data-page>.
 * Client-side checks are for convenience only; the backend re-validates everything.
 */
(function () {
  'use strict';
  const { $, esc, guard, errMsg, toast } = App;
  const t = (k, v) => I18n.t(k, v);
  const page = document.body.dataset.page;
  const PENDING_KEY = 'awaken.pendingEmail';

  App.boot('');

  // Signed-in users skip the auth pages (except verify/reset, which work without a session anyway).
  if ((page === 'login' || page === 'register') && Session.get()) { location.replace(safeNext()); return; }

  App.bindPasswordToggles(document);
  document.querySelectorAll('[data-lang-switch]').forEach((b) => b.addEventListener('click', () => App.setLanguage(I18n.lang === 'id' ? 'en' : 'id')));
  document.querySelectorAll('[data-theme-switch]').forEach((b) => b.addEventListener('click', () => {
    const order = ['light', 'dark', 'system']; App.Theme.set(order[(order.indexOf(App.Theme.get()) + 1) % 3]);
  }));
  const updateLangBtns = () => document.querySelectorAll('[data-lang-switch]').forEach((b) => { b.textContent = I18n.lang === 'id' ? 'EN' : 'ID'; });
  window.addEventListener('awaken:lang', updateLangBtns); updateLangBtns();

  /** Only same-site relative targets are allowed after login (no open redirects). */
  function safeNext() {
    const n = new URLSearchParams(location.search).get('next') || '';
    return /^(admin\/)?[a-z0-9\-]+\.html(#[a-z\-]*)?$/i.test(n) ? n : 'index.html';
  }

  function showError(form, msg) {
    const box = form.querySelector('[data-error]');
    if (box) { box.textContent = msg; box.classList.toggle('d-none', !msg); }
    if (msg) box && box.focus();
  }

  function setFieldError(input, msg) {
    input.classList.toggle('is-invalid', !!msg);
    const fb = input.closest('.mb-3, .col-12, .col-sm-6, .field')?.querySelector('.invalid-feedback');
    if (fb && msg) fb.textContent = msg;
  }

  /** Countdown on a resend button; returns a function to restart it. */
  function cooldownButton(btn, seconds) {
    let timer;
    const label = btn.textContent;
    const start = (s) => {
      clearInterval(timer);
      let left = s;
      btn.disabled = true;
      const tick = () => { btn.textContent = t('otp.resendIn', { s: left }); if (left-- <= 0) { clearInterval(timer); btn.disabled = false; btn.textContent = label; } };
      tick(); timer = setInterval(tick, 1000);
    };
    if (seconds) start(seconds);
    return start;
  }

  /* ---------------- login ---------------- */
  if (page === 'login') {
    const form = $('#loginForm');
    const params = new URLSearchParams(location.search);
    if (params.get('reset') === '1') toast(t('auth.resetDone'), 'success');
    if (params.get('expired') === '1') toast(t('err.UNAUTHORIZED'), 'warning');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.classList.add('was-validated');
      showError(form, '');
      if (!form.checkValidity()) return;
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          const r = await Api.call('auth.login', { identifier: form.identifier.value.trim(), password: form.password.value, remember: form.remember.checked });
          Session.set(r.token, r.expiresAt, r.user, form.remember.checked);
          App.adoptUserPrefs(r.user);
          location.replace(safeNext());
        } catch (err) {
          if (err.code === 'NOT_VERIFIED') {
            sessionStorage.setItem(PENDING_KEY, err.email || form.identifier.value.trim());
            location.href = 'verify-otp.html?resend=1';
            return;
          }
          showError(form, errMsg(err));
          form.password.value = '';
        }
      });
    });
  }

  /* ---------------- register ---------------- */
  if (page === 'register') {
    const form = $('#registerForm');
    const allOk = App.bindPasswordChecklist(form.password, form.confirmPassword, $('#pwList'), $('#pwMeter'));
    try { form.timeZone.value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok'; } catch (e) { /* keep default */ }
    const tzSel = form.timeZone;
    try {
      const zones = Intl.supportedValuesOf('timeZone');
      const cur = tzSel.value || 'Asia/Bangkok';
      tzSel.innerHTML = zones.map((z) => `<option ${z === cur ? 'selected' : ''}>${esc(z)}</option>`).join('');
      if (!zones.includes(cur)) tzSel.insertAdjacentHTML('afterbegin', `<option selected>${esc(cur)}</option>`);
    } catch (e) { /* static list from HTML */ }
    form.language.value = I18n.lang;
    form.language.addEventListener('change', () => App.setLanguage(form.language.value));
    form.dateOfBirth.max = new Date().toISOString().slice(0, 10);

    Api.publicConfig().then((c) => {
      if (!c.registrationOpen) { showError(form, t('err.REGISTRATION_CLOSED')); form.querySelector('[type=submit]').disabled = true; }
    }).catch(() => {});

    form.username.addEventListener('input', () => setFieldError(form.username, /^[a-zA-Z0-9_.]{3,20}$/.test(form.username.value) || !form.username.value ? '' : t('val.username')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      showError(form, '');
      form.classList.add('was-validated');
      const pwOk = allOk();
      form.password.setCustomValidity(pwOk ? '' : t('val.passwordRules'));
      form.confirmPassword.setCustomValidity(form.password.value === form.confirmPassword.value ? '' : t('pw.match'));
      if (!form.checkValidity()) { form.querySelector(':invalid')?.focus(); return; }
      const data = Object.fromEntries(new FormData(form).entries());
      data.email = data.email.trim().toLowerCase();
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          const r = await Api.call('auth.register', data);
          sessionStorage.setItem(PENDING_KEY, r.email);
          sessionStorage.setItem('awaken.otpCooldown', String(Date.now() + ((r.otp && r.otp.cooldown) || 60) * 1000));
          location.href = 'verify-otp.html';
        } catch (err) {
          if (err.code === 'EMAIL_TAKEN') setFieldError(form.email, errMsg(err));
          if (err.code === 'USERNAME_TAKEN') setFieldError(form.username, errMsg(err));
          showError(form, errMsg(err));
        }
      });
    });
  }

  /* ---------------- verify OTP ---------------- */
  if (page === 'verify') {
    const form = $('#otpForm');
    const email = sessionStorage.getItem(PENDING_KEY) || new URLSearchParams(location.search).get('email') || '';
    if (!email) { location.replace('register.html'); return; }
    $('#otpEmail').textContent = email;
    const resendBtn = $('#resendBtn');
    const left = Math.ceil((Number(sessionStorage.getItem('awaken.otpCooldown') || 0) - Date.now()) / 1000);
    const startCooldown = cooldownButton(resendBtn, left > 0 ? left : 0);
    const doResend = () => guard(resendBtn, async () => {
      try {
        const r = await Api.call('auth.resendOtp', { email, purpose: 'REGISTER' });
        toast(t('otp.sent'), 'success');
        startCooldown(r.cooldown || 60);
      } catch (err) {
        if (err.retryAfter) startCooldown(err.retryAfter);
        toast(errMsg(err), 'error');
      }
    });
    resendBtn.addEventListener('click', doResend);
    if (new URLSearchParams(location.search).get('resend') === '1') { history.replaceState(null, '', 'verify-otp.html'); doResend(); }
    form.code.addEventListener('input', () => {
      form.code.value = form.code.value.replace(/\D/g, '').slice(0, 6);
      if (form.code.value.length === 6) form.requestSubmit();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      showError(form, '');
      if (!/^\d{6}$/.test(form.code.value)) { showError(form, t('otp.enter6')); return; }
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          const r = await Api.call('auth.verifyOtp', { email, code: form.code.value });
          sessionStorage.removeItem(PENDING_KEY); sessionStorage.removeItem('awaken.otpCooldown');
          Session.set(r.token, r.expiresAt, r.user, false);
          toast(t('otp.verified'), 'success');
          location.replace('index.html#dashboard');
        } catch (err) { showError(form, errMsg(err)); form.code.value = ''; form.code.focus(); }
      });
    });
    form.code.focus();
  }

  /* ---------------- forgot password ---------------- */
  if (page === 'forgot') {
    const form = $('#forgotForm');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.classList.add('was-validated');
      showError(form, '');
      if (!form.checkValidity()) return;
      const email = form.email.value.trim().toLowerCase();
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          await Api.call('auth.forgotPassword', { email });
          sessionStorage.setItem('awaken.resetEmail', email);
          sessionStorage.setItem('awaken.otpCooldown', String(Date.now() + 60000));
          location.href = 'reset-password.html';
        } catch (err) { showError(form, errMsg(err)); }
      });
    });
  }

  /* ---------------- reset password ---------------- */
  if (page === 'reset') {
    const form = $('#resetForm');
    const stored = sessionStorage.getItem('awaken.resetEmail') || new URLSearchParams(location.search).get('email') || '';
    form.email.value = stored;
    const allOk = App.bindPasswordChecklist(form.password, form.confirmPassword, $('#pwList'), $('#pwMeter'));
    const resendBtn = $('#resendBtn');
    const left = Math.ceil((Number(sessionStorage.getItem('awaken.otpCooldown') || 0) - Date.now()) / 1000);
    const startCooldown = cooldownButton(resendBtn, left > 0 ? left : 0);
    resendBtn.addEventListener('click', () => {
      if (!form.email.checkValidity()) { form.email.focus(); return; }
      guard(resendBtn, async () => {
        try { const r = await Api.call('auth.resendOtp', { email: form.email.value.trim().toLowerCase(), purpose: 'RESET' }); toast(t('otp.sentIfExists'), 'success'); startCooldown(r.cooldown || 60); }
        catch (err) { if (err.retryAfter) startCooldown(err.retryAfter); toast(errMsg(err), 'error'); }
      });
    });
    form.code.addEventListener('input', () => { form.code.value = form.code.value.replace(/\D/g, '').slice(0, 6); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      showError(form, '');
      form.classList.add('was-validated');
      form.password.setCustomValidity(allOk() ? '' : t('val.passwordRules'));
      if (!form.checkValidity()) { form.querySelector(':invalid')?.focus(); return; }
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          await Api.call('auth.resetPassword', { email: form.email.value.trim().toLowerCase(), code: form.code.value, password: form.password.value, confirmPassword: form.confirmPassword.value });
          sessionStorage.removeItem('awaken.resetEmail'); sessionStorage.removeItem('awaken.otpCooldown');
          Session.clear();
          location.replace('login.html?reset=1');
        } catch (err) { showError(form, errMsg(err)); }
      });
    });
  }
})();
