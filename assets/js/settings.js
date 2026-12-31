/**
 * AWAKEN — settings.js
 * Profile view (character sheet, rank ladder, edit profile) and Settings view (language, theme,
 * time zone, password change, install, sign out).
 */
(function () {
  'use strict';
  const { esc, num, fmtDate, skeleton, guard, errMsg, toast, avatarHtml, AVATAR_ICONS } = App;
  const t = (k, v) => I18n.t(k, v);
  const OCCUPATIONS = ['Student', 'University Student', 'Employee', 'Entrepreneur', 'Freelancer', 'Government Employee', 'Job Seeker', 'Professional', 'Homemaker', 'General', 'Other'];

  function timeZones(selected) {
    let list = [];
    try { list = Intl.supportedValuesOf('timeZone'); } catch (e) { list = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'UTC']; }
    if (selected && !list.includes(selected)) list.unshift(selected);
    return list.map((z) => `<option ${z === selected ? 'selected' : ''}>${esc(z)}</option>`).join('');
  }

  /* ---------------- profile ---------------- */
  async function renderProfile(view) {
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(6)}</div><div class="aw-card">${skeleton(4)}</div>`;
    const p = await Api.call('user.profile');
    const u = p.user;
    Session.setUser(u);
    view.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-5">
          <section class="aw-card system h-100">
            <div class="d-flex gap-3 align-items-center mb-3">${avatarHtml(u.avatar, 'lg')}
              <div class="min-w-0"><h2 class="h4 mb-0 text-truncate">${esc(u.displayName)}</h2><div class="text-secondary">@${esc(u.username)}</div>
              <div class="small mt-1"><span class="chip">${esc(t('occ.' + u.occupation))}</span> ${u.role === 'ADMIN' ? '<span class="chip accent">ADMIN</span>' : ''}</div></div></div>
            ${u.bio ? `<p class="mb-3">${esc(u.bio)}</p>` : `<p class="text-secondary small mb-3">${esc(t('profile.noBio'))}</p>`}
            <dl class="row small mb-3">
              <dt class="col-6 text-secondary fw-normal">${esc(t('profile.joined'))}</dt><dd class="col-6 text-end mb-1">${esc(fmtDate(u.createdAt))}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('profile.level'))}</dt><dd class="col-6 text-end mb-1">${p.level.level}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('profile.totalExp'))}</dt><dd class="col-6 text-end mb-1">${num(p.level.totalExp)}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('profile.rank'))}</dt><dd class="col-6 text-end mb-1">${esc(u.rank)} · ${esc(Leveling.rankTitle(u.rank))}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('dash.streak'))}</dt><dd class="col-6 text-end mb-1">${esc(t('profile.streakVal', { n: p.streak.current, best: p.streak.best }))}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('dash.completed'))}</dt><dd class="col-6 text-end mb-1">${num(p.totalCompleted)}</dd>
              <dt class="col-6 text-secondary fw-normal">${esc(t('nav.achievements'))}</dt><dd class="col-6 text-end mb-1">${num(p.achievementCount)}</dd>
            </dl>
            <button class="btn btn-outline-primary w-100" id="editProfile"><i class="bi bi-pencil me-1"></i>${esc(t('profile.edit'))}</button>
          </section>
        </div>
        <div class="col-lg-7 d-flex flex-column gap-3">
          <section class="aw-card">${Leveling.levelCard(Object.assign({}, p, { achievementCount: p.achievementCount }))}</section>
          <section class="aw-card"><div class="aw-card-title"><h3>${esc(t('stat.title'))}</h3></div>${Leveling.statsGrid(p.stats)}${Leveling.statsLegend()}</section>
          <section class="aw-card"><div class="aw-card-title"><h3>${esc(t('rank.ladder'))}</h3></div>${Leveling.rankLadder(p.rank)}
            <h4 class="small-caps mt-3">${esc(t('rank.history'))}</h4>
            ${p.rankHistory.length ? `<ul class="activity-list">${p.rankHistory.map((r) => `<li><span class="dot"></span><div>${esc(r.description)}<div class="small text-secondary">${esc(fmtDate(r.at))}</div></div></li>`).join('')}</ul>` : `<p class="small text-secondary mb-0">${esc(t('rank.noHistory'))}</p>`}
          </section>
        </div>
      </div>`;
    view.querySelector('#editProfile').addEventListener('click', () => openEditProfile(u, p.avatars));
  }

  function openEditProfile(u, avatars) {
    let avatar = u.avatar;
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="modal fade" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="epTitle"><div class="modal-dialog modal-dialog-centered modal-lg modal-fullscreen-sm-down"><form class="modal-content" novalidate>
      <div class="modal-header border-0"><h2 class="modal-title h5" id="epTitle">${esc(t('profile.edit'))}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${esc(t('common.close'))}"></button></div>
      <div class="modal-body"><div class="row g-3">
        <div class="col-12"><span class="form-label d-block">${esc(t('profile.avatar'))}</span><div class="avatar-picker" role="group" aria-label="${esc(t('profile.avatar'))}">
          ${(avatars || Object.keys(AVATAR_ICONS)).map((a) => `<button type="button" data-avatar="${esc(a)}" aria-pressed="${a === avatar}" aria-label="${esc(a)}"><i class="bi ${AVATAR_ICONS[a]}"></i></button>`).join('')}</div></div>
        <div class="col-sm-6"><label class="form-label" for="pFull">${esc(t('auth.fullName'))}</label><input class="form-control" id="pFull" name="fullName" required minlength="2" maxlength="80" value="${esc(u.fullName)}"><div class="invalid-feedback">${esc(t('val.fullName'))}</div></div>
        <div class="col-sm-6"><label class="form-label" for="pDisp">${esc(t('profile.displayName'))}</label><input class="form-control" id="pDisp" name="displayName" maxlength="40" value="${esc(u.displayName)}"></div>
        <div class="col-sm-6"><label class="form-label" for="pOcc">${esc(t('auth.occupation'))}</label><select class="form-select" id="pOcc" name="occupation">${OCCUPATIONS.map((o) => `<option value="${esc(o)}" ${o === u.occupation ? 'selected' : ''}>${esc(t('occ.' + o))}</option>`).join('')}</select></div>
        <div class="col-sm-6"><label class="form-label" for="pDob">${esc(t('auth.dob'))}</label><input type="date" class="form-control" id="pDob" name="dateOfBirth" value="${esc(u.dateOfBirth)}" max="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="col-12"><label class="form-label" for="pBio">${esc(t('profile.bio'))}</label><textarea class="form-control" id="pBio" name="bio" rows="3" maxlength="280">${esc(u.bio)}</textarea></div>
      </div></div>
      <div class="modal-footer border-0"><button type="button" class="btn btn-ghost" data-bs-dismiss="modal">${esc(t('common.cancel'))}</button><button type="submit" class="btn btn-primary">${esc(t('common.save'))}</button></div></form></div></div>`;
    const el = wrap.firstElementChild; document.body.appendChild(el);
    const m = new bootstrap.Modal(el);
    el.querySelector('.avatar-picker').addEventListener('click', (e) => {
      const b = e.target.closest('[data-avatar]'); if (!b) return;
      avatar = b.dataset.avatar;
      el.querySelectorAll('[data-avatar]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
    const form = el.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault(); form.classList.add('was-validated');
      if (!form.checkValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      data.avatar = avatar;
      guard(form.querySelector('[type=submit]'), async () => {
        try { const r = await Api.call('user.updateProfile', data); Session.setUser(r.user); m.hide(); toast(t('profile.saved'), 'success'); App.renderShell('app', 'profile'); App.route(); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    el.addEventListener('hidden.bs.modal', () => el.remove());
    m.show();
  }

  /* ---------------- settings ---------------- */
  async function renderSettings(view) {
    const u = Session.user() || {};
    view.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-6 d-flex flex-column gap-3">
          <section class="aw-card"><div class="aw-card-title"><h2>${esc(t('settings.preferences'))}</h2></div>
            <label class="form-label" for="sLang">${esc(t('settings.language'))}</label>
            <select class="form-select mb-3" id="sLang"><option value="id" ${I18n.lang === 'id' ? 'selected' : ''}>Bahasa Indonesia</option><option value="en" ${I18n.lang === 'en' ? 'selected' : ''}>English</option></select>
            <span class="form-label d-block">${esc(t('settings.theme'))}</span>
            <div class="seg mb-3" role="group" aria-label="${esc(t('settings.theme'))}">${['light', 'dark', 'system'].map((m) => `<button data-set-theme="${m}" aria-pressed="${App.Theme.get() === m}">${esc(t('theme.' + m))}</button>`).join('')}</div>
            <label class="form-label" for="sTz">${esc(t('auth.timeZone'))}</label>
            <div class="d-flex gap-2"><select class="form-select" id="sTz">${timeZones(u.timeZone)}</select><button class="btn btn-outline-primary" id="saveTz">${esc(t('common.save'))}</button></div>
            <p class="small text-secondary mt-2 mb-0">${esc(t('settings.tzHint'))}</p>
          </section>
          <section class="aw-card"><div class="aw-card-title"><h2>${esc(t('settings.app'))}</h2></div>
            <p class="small text-secondary">${esc(t('settings.installHint'))}</p>
            <button class="btn btn-outline-primary d-none mb-2" data-install><i class="bi bi-download me-1"></i>${esc(t('pwa.install'))}</button>
            <div class="small text-secondary">AWAKEN v${esc(window.AWAKEN_CONFIG.APP_VERSION)}</div>
          </section>
        </div>
        <div class="col-lg-6 d-flex flex-column gap-3">
          <section class="aw-card"><div class="aw-card-title"><h2>${esc(t('settings.changePassword'))}</h2></div>
            <form id="pwForm" novalidate>
              <label class="form-label" for="curPw">${esc(t('settings.currentPassword'))}</label>
              <div class="input-group mb-3"><input class="form-control" type="password" id="curPw" name="currentPassword" autocomplete="current-password" required>
                <button class="btn btn-toggle-pw" type="button" data-toggle-pw="curPw" aria-label="${esc(t('auth.showPassword'))}" aria-pressed="false"><i class="bi bi-eye"></i></button></div>
              <label class="form-label" for="newPw">${esc(t('settings.newPassword'))}</label>
              <div class="input-group"><input class="form-control" type="password" id="newPw" name="newPassword" autocomplete="new-password" required maxlength="128">
                <button class="btn btn-toggle-pw" type="button" data-toggle-pw="newPw" aria-label="${esc(t('auth.showPassword'))}" aria-pressed="false"><i class="bi bi-eye"></i></button></div>
              <div class="pw-strength"><span id="pwMeter"></span></div>
              <label class="form-label mt-3" for="newPw2">${esc(t('auth.confirmPassword'))}</label>
              <div class="input-group"><input class="form-control" type="password" id="newPw2" name="confirmPassword" autocomplete="new-password" required maxlength="128">
                <button class="btn btn-toggle-pw" type="button" data-toggle-pw="newPw2" aria-label="${esc(t('auth.showPassword'))}" aria-pressed="false"><i class="bi bi-eye"></i></button></div>
              <ul class="pw-checklist" id="pwList" aria-live="polite"></ul>
              <button class="btn btn-primary mt-3" type="submit">${esc(t('settings.updatePassword'))}</button>
            </form>
          </section>
          <section class="aw-card"><div class="aw-card-title"><h2>${esc(t('settings.session'))}</h2></div>
            <p class="small text-secondary">${esc(t('settings.sessionHint'))}</p>
            <button class="btn btn-outline-danger" id="logoutBtn2"><i class="bi bi-box-arrow-right me-1"></i>${esc(t('auth.logout'))}</button>
          </section>
        </div>
      </div>`;
    view.querySelector('#sLang').addEventListener('change', (e) => App.setLanguage(e.target.value, true));
    const tzBtn = view.querySelector('#saveTz');
    tzBtn.addEventListener('click', () => guard(tzBtn, async () => {
      try { const r = await Api.call('user.updateProfile', { timeZone: view.querySelector('#sTz').value }); Session.setUser(r.user); toast(t('settings.saved'), 'success'); }
      catch (err) { toast(errMsg(err), 'error'); }
    }));
    view.querySelector('#logoutBtn2').addEventListener('click', () => App.logout());
    App.Pwa.bindInstall();

    const form = view.querySelector('#pwForm');
    App.bindPasswordToggles(form);
    const allOk = App.bindPasswordChecklist(form.newPassword, form.confirmPassword, view.querySelector('#pwList'), view.querySelector('#pwMeter'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.currentPassword.value || !allOk()) { toast(t('val.passwordRules'), 'error'); return; }
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          await Api.call('user.changePassword', Object.fromEntries(new FormData(form).entries()));
          form.reset(); allOk(); toast(t('settings.passwordChanged'), 'success');
        } catch (err) { toast(errMsg(err), 'error'); }
      });
    });
  }

  App.registerView('profile', { title: 'nav.profile', render: renderProfile });
  App.registerView('settings', { title: 'nav.settings', render: renderSettings });
})();
