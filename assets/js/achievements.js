/**
 * AWAKEN — achievements.js
 * Achievement gallery with unlock progress. Unlocking happens only on the server when a quest is completed.
 */
(function () {
  'use strict';
  const { esc, num, fmtDate, skeleton } = App;
  const t = (k, v) => I18n.t(k, v);

  async function render(view) {
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(2)}</div><div class="row g-3">${('<div class="col-md-6 col-xl-4"><div class="aw-card">' + skeleton(3) + '</div></div>').repeat(6)}</div>`;
    const d = await Api.call('achievement.list');
    let filter = 'all';
    view.innerHTML = `
      <section class="aw-card mb-3 d-flex flex-wrap gap-3 align-items-center justify-content-between">
        <div><div class="small-caps">${esc(t('ach.collection'))}</div><div class="h3 mb-0">${d.unlocked} <span class="text-secondary fs-6">/ ${d.total}</span></div></div>
        <div class="flex-grow-1" style="max-width:24rem">${App.progressBar(d.total ? d.unlocked / d.total * 100 : 0, t('ach.collection'))}</div>
        <div class="seg" role="group" aria-label="${esc(t('common.filter'))}">${['all', 'unlocked', 'locked'].map((f) => `<button data-f="${f}" aria-pressed="${f === filter}">${esc(t('ach.f.' + f))}</button>`).join('')}</div>
      </section>
      <div class="row g-3" id="achGrid"></div>`;
    const grid = view.querySelector('#achGrid');
    const draw = () => {
      const items = d.items.filter((a) => filter === 'all' || (filter === 'unlocked' ? a.unlockedAt : !a.unlockedAt));
      grid.innerHTML = items.length ? items.map((a) => {
        const name = I18n.lang === 'id' ? a.nameId : a.name;
        const desc = I18n.lang === 'id' ? a.descriptionId : a.description;
        const pct = a.requirementValue ? Math.round(a.progress / a.requirementValue * 100) : 0;
        return `<div class="col-md-6 col-xl-4"><article class="ach-card ${a.unlockedAt ? '' : 'locked'}">
          <span class="ach-icon" style="--c: var(--rar-${esc(a.rarity)})" aria-hidden="true"><i class="bi ${esc(a.icon)}"></i></span>
          <div class="flex-grow-1 min-w-0">
            <div class="d-flex justify-content-between gap-2"><h3 class="ach-name h6 mb-0 text-truncate">${esc(name)}</h3><span class="rarity" style="color: var(--rar-${esc(a.rarity)})">${esc(t('rarity.' + a.rarity))}</span></div>
            <p class="small text-secondary mb-1">${esc(desc)}</p>
            ${a.unlockedAt ? `<div class="small text-success"><i class="bi bi-unlock me-1"></i>${esc(t('ach.unlockedOn', { date: fmtDate(a.unlockedAt) }))}</div>`
              : `<div class="d-flex align-items-center gap-2"><div class="flex-grow-1">${App.progressBar(pct, name)}</div><span class="small text-secondary text-nowrap">${num(a.progress)}/${num(a.requirementValue)}</span></div>`}
          </div></article></div>`;
      }).join('') : `<div class="col-12"><div class="aw-card empty-state"><i class="bi bi-trophy"></i><p class="mb-0">${esc(t('ach.none'))}</p></div></div>`;
    };
    view.querySelector('.seg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      filter = b.dataset.f;
      view.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    });
    draw();
  }

  App.registerView('achievements', { title: 'nav.achievements', render });
})();
