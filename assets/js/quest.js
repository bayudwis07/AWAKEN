/**
 * AWAKEN — quest.js
 * Quest board (filters, create/edit, start/progress/cancel/fail/complete/delete, history) and the Daily view.
 * The list is fetched once per visit and patched locally after each change to avoid extra round trips.
 */
(function () {
  'use strict';
  const { esc, num, fmtDate, skeleton, progressBar, statusChip, guard, errMsg, toast, celebrate, confirmDialog, debounce, CAT_ICONS } = App;
  const t = (k, v) => I18n.t(k, v);
  const CATEGORIES = ['Education', 'Career', 'Financial', 'Health', 'Fitness', 'Spiritual', 'Productivity', 'Social', 'Personal Development', 'Daily Habits'];
  const TYPES = ['Daily', 'Weekly', 'Monthly', 'Main', 'Side', 'Special', 'Challenge'];
  const DIFFS = ['Easy', 'Normal', 'Hard', 'Epic', 'Legendary'];
  const STATS = ['STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC'];
  const STATUSES = ['Available', 'In Progress', 'Completed', 'Failed', 'Expired'];
  const DEFAULT_STAT = { Education: 'INT', Career: 'AGI', Financial: 'WIS', Health: 'VIT', Fitness: 'STR', Spiritual: 'WIS', Productivity: 'AGI', Social: 'WIS', 'Personal Development': 'WIS', 'Daily Habits': 'DISC' };

  let rewards = { Easy: 10, Normal: 25, Hard: 50, Epic: 100, Legendary: 250 };
  Api.publicConfig().then((c) => { if (c && c.expRewards) rewards = c.expRewards; }).catch(() => {});

  const opts = (list, prefix, sel) => list.map((v) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t(prefix + v))}</option>`).join('');

  /* ---------------- quest form modal ---------------- */
  function openQuestModal(quest, preset, onSaved) {
    const q = quest || Object.assign({ title: '', description: '', category: 'Productivity', difficulty: 'Normal', type: 'Side', relatedStat: 'AGI', deadline: '' }, preset || {});
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="modal fade" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="qmTitle"><div class="modal-dialog modal-dialog-centered modal-lg modal-fullscreen-sm-down"><form class="modal-content" novalidate>
      <div class="modal-header border-0"><h2 class="modal-title h5" id="qmTitle">${esc(t(quest ? 'quest.edit' : 'quest.new'))}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${esc(t('common.close'))}"></button></div>
      <div class="modal-body"><div class="row g-3">
        <div class="col-12"><label class="form-label" for="qTitle">${esc(t('quest.fTitle'))}</label><input class="form-control" id="qTitle" name="title" required minlength="2" maxlength="100" value="${esc(q.title)}"><div class="invalid-feedback">${esc(t('val.title'))}</div></div>
        <div class="col-12"><label class="form-label" for="qDesc">${esc(t('quest.fDesc'))}</label><textarea class="form-control" id="qDesc" name="description" rows="2" maxlength="500">${esc(q.description)}</textarea></div>
        <div class="col-sm-6"><label class="form-label" for="qCat">${esc(t('quest.fCategory'))}</label><select class="form-select" id="qCat" name="category">${opts(CATEGORIES, 'cat.', q.category)}</select></div>
        <div class="col-sm-6"><label class="form-label" for="qType">${esc(t('quest.fType'))}</label><select class="form-select" id="qType" name="type">${opts(TYPES, 'qtype.', q.type)}</select></div>
        <div class="col-sm-6"><label class="form-label" for="qDiff">${esc(t('quest.fDifficulty'))}</label><select class="form-select" id="qDiff" name="difficulty">${DIFFS.map((d) => `<option value="${d}" ${d === q.difficulty ? 'selected' : ''}>${esc(t('diff.' + d))} · ${rewards[d]} EXP</option>`).join('')}</select></div>
        <div class="col-sm-6"><label class="form-label" for="qStat">${esc(t('quest.fStat'))}</label><select class="form-select" id="qStat" name="relatedStat">${STATS.map((s) => `<option value="${s}" ${s === q.relatedStat ? 'selected' : ''}>${s} · ${esc(t('stat.' + s))}</option>`).join('')}</select></div>
        <div class="col-sm-6"><label class="form-label" for="qDeadline">${esc(t('quest.fDeadline'))}</label><input type="date" class="form-control" id="qDeadline" name="deadline" value="${esc(q.deadline || '')}"></div>
        <div class="col-sm-6 d-flex align-items-end"><p class="small text-secondary mb-2" id="qRecurNote"></p></div>
      </div></div>
      <div class="modal-footer border-0"><button type="button" class="btn btn-ghost" data-bs-dismiss="modal">${esc(t('common.cancel'))}</button><button type="submit" class="btn btn-primary">${esc(t('common.save'))}</button></div>
    </form></div></div>`;
    const el = wrap.firstElementChild; document.body.appendChild(el);
    const modal = new bootstrap.Modal(el);
    const form = el.querySelector('form');
    const note = () => { const ty = form.type.value; el.querySelector('#qRecurNote').textContent = ['Daily', 'Weekly', 'Monthly'].includes(ty) ? t('quest.recurNote.' + ty) : t('quest.onceNote'); };
    form.type.addEventListener('change', note); note();
    if (!quest) form.category.addEventListener('change', () => { form.relatedStat.value = DEFAULT_STAT[form.category.value]; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.classList.add('was-validated');
      if (!form.checkValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      if (quest) data.id = quest.id;
      guard(form.querySelector('[type=submit]'), async () => {
        try {
          const r = await Api.call(quest ? 'quest.update' : 'quest.create', data);
          toast(t(quest ? 'quest.saved' : 'quest.created'), 'success');
          modal.hide();
          onSaved && onSaved(r.quest);
        } catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    el.addEventListener('shown.bs.modal', () => form.title.focus());
    el.addEventListener('hidden.bs.modal', () => el.remove());
    modal.show();
  }

  function openProgressModal(quest, onSaved) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="modal fade" tabindex="-1" role="dialog" aria-modal="true"><div class="modal-dialog modal-dialog-centered modal-sm"><form class="modal-content">
      <div class="modal-body"><h2 class="h6">${esc(t('quest.updateProgress'))}</h2><p class="small text-secondary">${esc(quest.title)}</p>
      <label class="form-label" for="pRange">${esc(t('quest.progress'))}: <span id="pVal">${quest.progress}</span>%</label>
      <input type="range" class="form-range" id="pRange" min="0" max="99" step="1" value="${quest.progress}"></div>
      <div class="modal-footer border-0"><button type="button" class="btn btn-ghost" data-bs-dismiss="modal">${esc(t('common.cancel'))}</button><button class="btn btn-primary" type="submit">${esc(t('common.save'))}</button></div></form></div></div>`;
    const el = wrap.firstElementChild; document.body.appendChild(el);
    const m = new bootstrap.Modal(el);
    const range = el.querySelector('#pRange');
    range.addEventListener('input', () => { el.querySelector('#pVal').textContent = range.value; });
    el.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      guard(el.querySelector('[type=submit]'), async () => {
        try { const r = await Api.call('quest.progress', { id: quest.id, progress: Number(range.value) }); m.hide(); onSaved(r.quest); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    el.addEventListener('hidden.bs.modal', () => el.remove());
    m.show();
  }

  /* ---------------- quest board ---------------- */
  function questCard(q) {
    const open = q.status === 'Available' || q.status === 'In Progress';
    const recurring = q.recurring !== 'NONE';
    const actions = [];
    if (q.status === 'Available') actions.push(`<button class="btn btn-outline-primary btn-sm" data-act="start">${esc(t('quest.start'))}</button>`);
    if (open) actions.push(`<button class="btn btn-primary btn-sm" data-act="complete"><i class="bi bi-check-lg me-1"></i>${esc(t('quest.complete'))}</button>`);
    if (q.status === 'In Progress') actions.push(`<button class="btn btn-ghost btn-sm" data-act="progress">${esc(t('quest.progress'))}</button>`, `<button class="btn btn-ghost btn-sm" data-act="cancel">${esc(t('quest.cancel'))}</button>`);
    const menu = [];
    if (q.status !== 'Completed' || recurring) menu.push(`<li><button class="dropdown-item" data-act="edit"><i class="bi bi-pencil me-2"></i>${esc(t('common.edit'))}</button></li>`);
    if (open && !recurring) menu.push(`<li><button class="dropdown-item" data-act="fail"><i class="bi bi-flag me-2"></i>${esc(t('quest.markFailed'))}</button></li>`);
    menu.push(`<li><button class="dropdown-item text-danger" data-act="delete"><i class="bi bi-trash me-2"></i>${esc(t('common.delete'))}</button></li>`);
    return `<div class="col-md-6 col-xxl-4"><article class="quest-card status-${esc(q.status.replace(' ', ''))}" data-id="${esc(q.id)}">
      <div class="q-head"><div class="min-w-0"><div class="small-caps mb-1"><i class="bi ${CAT_ICONS[q.category] || 'bi-dot'} me-1"></i>${esc(t('cat.' + q.category))}</div><h3 class="q-title">${esc(q.title)}</h3></div>
        <div class="dropdown"><button class="btn btn-ghost btn-icon btn-sm" data-bs-toggle="dropdown" aria-label="${esc(t('common.more'))}"><i class="bi bi-three-dots"></i></button><ul class="dropdown-menu dropdown-menu-end">${menu.join('')}</ul></div></div>
      ${q.description ? `<p class="q-desc">${esc(q.description)}</p>` : ''}
      <div class="q-meta">${statusChip(q.status)}<span class="chip">${esc(t('qtype.' + q.type))}</span><span class="chip diff-${esc(q.difficulty)}">${esc(t('diff.' + q.difficulty))}</span>
        <span class="chip accent">+${q.expReward} EXP · ${esc(q.relatedStat)}</span>${q.deadline ? `<span class="chip ${q.status === 'Expired' ? 'warning' : ''}"><i class="bi bi-clock"></i>${esc(fmtDate(q.deadline))}</span>` : ''}</div>
      ${q.status === 'In Progress' ? progressBar(q.progress, t('quest.progress')) : ''}
      ${q.status === 'Completed' && q.completionDate ? `<div class="small text-secondary"><i class="bi bi-check2-all me-1"></i>${esc(t(recurring ? 'quest.doneThisPeriod' : 'quest.completedOn', { date: fmtDate(q.completionDate) }))}</div>` : ''}
      ${actions.length ? `<div class="q-actions">${actions.join('')}</div>` : ''}
    </article></div>`;
  }

  async function renderQuests(view) {
    const params = new URLSearchParams((location.hash.split('?')[1]) || '');
    const state = { status: params.get('status') || '', type: params.get('type') || '', category: '', q: '', tab: params.get('tab') || 'board', items: [] };
    view.innerHTML = `
      <div class="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
        <div class="seg" role="group" aria-label="${esc(t('quest.view'))}"><button data-tab="board">${esc(t('quest.board'))}</button><button data-tab="history">${esc(t('quest.history'))}</button></div>
        <button class="btn btn-primary" id="newQuest"><i class="bi bi-plus-lg me-1"></i>${esc(t('quest.new'))}</button>
      </div>
      <div id="questTab"></div>`;
    const tabHost = view.querySelector('#questTab');

    const setTab = (tab) => {
      state.tab = tab;
      view.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
      tab === 'history' ? renderHistory(tabHost, 1) : renderBoard();
    };
    view.querySelector('.seg').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
    view.querySelector('#newQuest').addEventListener('click', () => openQuestModal(null, null, (q) => { state.items.unshift(q); if (state.tab === 'board') draw(); }));

    const filtered = () => state.items.filter((q) => (!state.status || q.status === state.status) && (!state.type || q.type === state.type) && (!state.category || q.category === state.category)
      && (!state.q || (q.title + ' ' + q.description).toLowerCase().includes(state.q.toLowerCase())));
    const draw = () => {
      const list = filtered();
      const grid = tabHost.querySelector('#questGrid');
      if (!grid) return;
      grid.innerHTML = list.length ? list.map(questCard).join('') : `<div class="col-12"><div class="aw-card empty-state"><i class="bi bi-journal-plus"></i><p class="mb-0">${esc(t(state.items.length ? 'quest.noMatch' : 'quest.empty'))}</p></div></div>`;
      tabHost.querySelector('#questCount').textContent = t('quest.count', { n: list.length });
    };
    const replace = (q) => { const i = state.items.findIndex((x) => x.id === q.id); if (i > -1) state.items[i] = q; draw(); };

    async function renderBoard() {
      tabHost.innerHTML = `
        <div class="aw-card mb-3"><div class="filter-bar">
          <div class="input-group" style="max-width:18rem"><span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span><input class="form-control" type="search" id="qSearch" placeholder="${esc(t('common.search'))}" aria-label="${esc(t('common.search'))}" value="${esc(state.q)}"></div>
          <select class="form-select w-auto" id="fStatus" aria-label="${esc(t('quest.fStatus'))}"><option value="">${esc(t('quest.allStatus'))}</option>${opts(STATUSES, 'status.', state.status)}</select>
          <select class="form-select w-auto" id="fType" aria-label="${esc(t('quest.fType'))}"><option value="">${esc(t('quest.allTypes'))}</option>${opts(TYPES, 'qtype.', state.type)}</select>
          <select class="form-select w-auto" id="fCat" aria-label="${esc(t('quest.fCategory'))}"><option value="">${esc(t('quest.allCategories'))}</option>${opts(CATEGORIES, 'cat.', state.category)}</select>
          <span class="ms-auto small text-secondary" id="questCount"></span>
        </div></div>
        <div class="row g-3" id="questGrid">${('<div class="col-md-6 col-xxl-4"><div class="aw-card">' + skeleton(1, 4) + '</div></div>').repeat(3)}</div>`;
      tabHost.querySelector('#qSearch').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); draw(); }, 250));
      tabHost.querySelector('#fStatus').addEventListener('change', (e) => { state.status = e.target.value; draw(); });
      tabHost.querySelector('#fType').addEventListener('change', (e) => { state.type = e.target.value; draw(); });
      tabHost.querySelector('#fCat').addEventListener('change', (e) => { state.category = e.target.value; draw(); });
      tabHost.querySelector('#questGrid').addEventListener('click', onAction);
      const r = await Api.call('quest.list');
      state.items = r.items;
      draw();
    }

    function onAction(e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const card = b.closest('[data-id]'); const q = state.items.find((x) => x.id === card.dataset.id); if (!q) return;
      const act = b.dataset.act;
      if (act === 'edit') return openQuestModal(q, null, replace);
      if (act === 'progress') return openProgressModal(q, replace);
      guard(b, async () => {
        try {
          if (act === 'delete') {
            if (!(await confirmDialog(t('quest.confirmDelete', { title: q.title }), { danger: true, ok: t('common.delete') }))) return;
            await Api.call('quest.delete', { id: q.id });
            state.items = state.items.filter((x) => x.id !== q.id); draw(); toast(t('quest.deleted'), 'success');
          } else if (act === 'fail') {
            if (!(await confirmDialog(t('quest.confirmFail'), { ok: t('quest.markFailed') }))) return;
            replace((await Api.call('quest.fail', { id: q.id })).quest);
          } else if (act === 'complete') {
            const r = await Api.call('quest.complete', { id: q.id });
            replace(r.quest); celebrate(r);
          } else {
            replace((await Api.call('quest.' + act, { id: q.id })).quest);
          }
        } catch (err) { toast(errMsg(err), 'error'); }
      });
    }

    setTab(state.tab);
    if (params.get('new')) {
      history.replaceState(null, '', '#quests');
      openQuestModal(null, params.get('type') ? { type: params.get('type') } : null, (q) => { state.items.unshift(q); draw(); });
    }
  }

  async function renderHistory(host, page) {
    host.innerHTML = `<div class="aw-card">${skeleton(1.2, 6)}</div>`;
    const r = await Api.call('quest.history', { page, pageSize: 20 });
    host.innerHTML = `<div class="aw-card"><div class="table-wrap"><table class="table table-aw">
      <thead><tr><th>${esc(t('quest.fTitle'))}</th><th>${esc(t('common.date'))}</th><th class="hide-mobile">${esc(t('quest.fCategory'))}</th><th>${esc(t('common.result'))}</th><th class="text-end">EXP</th></tr></thead>
      <tbody>${r.items.length ? r.items.map((h) => `<tr><td>${esc(h.title)}<div class="small text-secondary">${esc(t('qtype.' + h.type))} · ${esc(t('diff.' + h.difficulty))}</div></td>
        <td class="text-nowrap">${esc(fmtDate(h.date, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td class="hide-mobile">${esc(t('cat.' + h.category))}</td>
        <td>${h.status === 'COMPLETED' ? `<span class="chip success">${esc(t('status.Completed'))}</span>` : `<span class="chip danger">${esc(t('status.Failed'))}</span>`}</td>
        <td class="text-end fw-semibold">${h.exp ? '+' + num(h.exp) : '0'}</td></tr>`).join('') : `<tr><td colspan="5" class="text-center text-secondary py-4">${esc(t('quest.noHistory'))}</td></tr>`}</tbody></table></div>
      ${pager(r)}</div>`;
    host.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => renderHistory(host, Number(b.dataset.page))));
  }

  function pager(r) {
    if (r.pages <= 1) return '';
    return `<div class="d-flex justify-content-between align-items-center mt-3 small"><span class="text-secondary">${esc(t('common.pageOf', { page: r.page, pages: r.pages, total: r.total }))}</span>
      <div class="btn-group"><button class="btn btn-ghost btn-sm" data-page="${r.page - 1}" ${r.page <= 1 ? 'disabled' : ''} aria-label="${esc(t('common.prev'))}"><i class="bi bi-chevron-left"></i></button>
      <button class="btn btn-ghost btn-sm" data-page="${r.page + 1}" ${r.page >= r.pages ? 'disabled' : ''} aria-label="${esc(t('common.next'))}"><i class="bi bi-chevron-right"></i></button></div></div>`;
  }

  /* ---------------- daily view ---------------- */
  async function renderDaily(view) {
    view.innerHTML = `<div class="aw-card mb-3">${skeleton(3)}</div><div class="aw-card">${skeleton(1.4, 5)}</div>`;
    const d = await Api.call('daily.get');
    view.innerHTML = `
      ${d.missedYesterday.length ? `<div class="aw-card system mb-3"><div class="d-flex gap-3 align-items-start flex-wrap">
        <div class="flex-grow-1"><h2 class="h6 mb-1">${esc(t('daily.missedTitle'))}</h2><p class="small text-secondary mb-0">${esc(t('daily.missedBody', { n: d.missedYesterday.length }))}</p></div>
        <button class="btn btn-outline-primary btn-sm" id="recoveryBtn"><i class="bi bi-heart me-1"></i>${esc(t('daily.addRecovery'))}</button></div></div>` : ''}
      <div class="row g-3 mb-3">
        <div class="col-lg-4"><section class="aw-card h-100 text-center">
          <div class="small-caps">${esc(t('daily.today'))}</div>
          <div class="display-5 fw-bold my-1">${d.percent}%</div>
          <div class="text-secondary small mb-2">${esc(t('daily.doneOf', { done: d.done, total: d.total }))}</div>
          ${progressBar(d.percent, t('daily.title'))}
        </section></div>
        <div class="col-lg-8"><section class="aw-card h-100">
          <div class="aw-card-title"><h2>${esc(t('daily.last7'))}</h2><span class="chip accent"><i class="bi bi-fire"></i>${esc(t('daily.streakN', { n: d.streak.current }))}</span></div>
          <div class="calendar-strip">${d.strip.map((s) => `<div class="day ${s.good ? 'good' : ''}" title="${esc(t('daily.dayTitle', { done: s.done, missed: s.missed }))}">${esc(fmtDate(s.date, { weekday: 'short' }))}<b>${esc(s.date.slice(8))}</b></div>`).join('')}</div>
          <div class="row text-center mt-3 g-2 small">
            <div class="col-4"><div class="fw-bold fs-5">${d.week.consistency}%</div><div class="text-secondary">${esc(t('daily.weekConsistency'))}</div></div>
            <div class="col-4"><div class="fw-bold fs-5">${d.month.completionRate}%</div><div class="text-secondary">${esc(t('daily.monthRate'))}</div></div>
            <div class="col-4"><div class="fw-bold fs-5">${d.month.missed}</div><div class="text-secondary">${esc(t('daily.missed30'))}</div></div>
          </div>
        </section></div>
      </div>
      <section class="aw-card">
        <div class="aw-card-title"><h2>${esc(t('daily.checklist'))}</h2><a class="btn btn-primary btn-sm" href="#quests?new=1&type=Daily"><i class="bi bi-plus-lg me-1"></i>${esc(t('daily.add'))}</a></div>
        <div id="dailyItems">${d.quests.length ? d.quests.map((q) => {
          const done = q.status === 'Completed';
          return `<div class="quest-item ${done ? 'is-done' : ''}"><button class="quest-check ${done ? 'done' : ''}" data-complete="${esc(q.id)}" ${done ? 'disabled' : ''} aria-label="${esc(t(done ? 'quest.doneLabel' : 'quest.completeLabel', { title: q.title }))}"><i class="bi bi-check-lg"></i></button>
            <div class="flex-grow-1 min-w-0"><div class="title">${esc(q.title)}</div>${q.description ? `<div class="small text-secondary">${esc(q.description)}</div>` : ''}</div>
            <span class="chip accent">+${q.expReward} EXP</span></div>`;
        }).join('') : `<div class="empty-state"><i class="bi bi-calendar-plus"></i><p>${esc(t('daily.empty'))}</p></div>`}</div>
        <p class="small text-secondary mt-3 mb-0"><i class="bi bi-info-circle me-1"></i>${esc(t('daily.manageHint'))} <a href="#quests?type=Daily">${esc(t('daily.manage'))}</a></p>
      </section>`;
    view.querySelector('#dailyItems').addEventListener('click', (e) => {
      const b = e.target.closest('[data-complete]'); if (!b) return;
      guard(b, async () => {
        try { const r = await Api.call('quest.complete', { id: b.dataset.complete }); celebrate(r); App.route(); }
        catch (err) { toast(errMsg(err), 'error'); }
      });
    });
    const rb = view.querySelector('#recoveryBtn');
    if (rb) rb.addEventListener('click', () => guard(rb, async () => {
      try { const r = await Api.call('daily.recovery'); toast(t(r.existed ? 'daily.recoveryExists' : 'daily.recoveryAdded'), 'success'); location.hash = '#quests'; }
      catch (err) { toast(errMsg(err), 'error'); }
    }));
  }

  App.registerView('quests', { title: 'nav.quests', render: renderQuests });
  App.registerView('daily', { title: 'nav.daily', render: renderDaily });
  window.Quests = { pager, openQuestModal };
})();
