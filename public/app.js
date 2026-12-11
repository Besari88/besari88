// Hegart Media Hub — logjika e panelit web.
const $ = (s) => document.querySelector(s);
const { t } = window.I18N;
const state = {
  tvs: [],
  hidden: [], // TV të hequra nga përdoruesi
  hiddenOpen: false,
  media: [],
  info: null,
  settings: null,
  scanning: false,
  filter: 'all',
  selected: new Set(), // TV të zgjedhur për dërgim në grup
  drawer: null, // { tvIds: [], chosen: [] }
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDur = (s) => { s = Math.round(s || 0); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
const icons = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  tv: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 20h8"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

// ---------------- Oraret ----------------
// E njëjta logjikë si server/schedule.js (për treguesit në panel).
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
function schedOpen(sch, now = new Date()) {
  if (!sch) return true;
  const f = hm(sch.from), to = hm(sch.to), n = now.getHours() * 60 + now.getMinutes(), d = now.getDay();
  const ok = (x) => !sch.days?.length || sch.days.includes(x);
  if (f === to) return ok(d);
  if (f < to) return ok(d) && n >= f && n < to;
  if (n >= f) return ok(d);
  return n < to && ok((d + 6) % 7);
}
function schedLabel(sch) {
  if (!sch) return '';
  const days = sch.days?.length ? ` · ${DAY_ORDER.filter((d) => sch.days.includes(d)).map((d) => t(`day.${d}`)).join(' ')}` : '';
  return `${sch.from}–${sch.to}${days}`;
}
function renderDays(el, days = []) {
  el.innerHTML = DAY_ORDER.map((d) => `<button type="button" data-day="${d}" class="${days.includes(d) ? 'on' : ''}">${esc(t(`day.${d}`))}</button>`).join('');
}
const readDays = (el) => [...el.querySelectorAll('button.on')].map((b) => Number(b.dataset.day));
document.addEventListener('click', (e) => {
  const b = e.target.closest('.days button');
  if (!b) return;
  b.classList.toggle('on');
  b.closest('.days').dispatchEvent(new Event('change', { bubbles: true }));
});

async function api(url, opts = {}) {
  const json = opts.body && !(opts.body instanceof FormData);
  const res = await fetch(url, {
    ...opts,
    headers: { 'X-Lang': window.I18N.lang, ...(json ? { 'Content-Type': 'application/json' } : {}) },
    body: json ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.login) {
    location.href = '/login.html';
    throw new Error(t('login.title'));
  }
  if (res.status === 423 && data.locked) {
    location.href = '/locked.html';
    throw new Error(data.error);
  }
  if (!res.ok) throw new Error(data.error || `${t('status.error')} ${res.status}`);
  return data;
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 7000 : 3500);
}

const phoneUrl = (addr) => `http://${addr}:${state.info?.port || location.port || 8080}`;

// ---------------- TV ----------------

function tvStatus(tv) {
  if (!tv.online) return { cls: 'err', label: t('status.offline'), text: t('status.offlineText') };
  const pb = tv.playback;
  if (!pb) return { cls: 'ok', label: t('status.online'), text: t('status.ready') };
  if (pb.state === 'error') return { cls: 'warn', label: t('status.error'), text: pb.errorKey ? t(`err.${pb.errorKey}`) : (pb.error || t('status.error')) };
  if (pb.state === 'finished') return { cls: 'ok', label: t('status.online'), text: t('status.finished') };
  if (pb.state === 'waiting') return { cls: 'warn', label: t('status.waiting'), text: t(tv.open === false ? 'status.closedText' : 'status.waitingText') };
  const n = pb.items.length > 1 ? ` (${pb.index + 1}/${pb.items.length})` : '';
  const playing = pb.state === 'playing';
  return { cls: 'ok', label: t(playing ? 'status.playing' : 'status.loading'), text: `${playing ? '▶' : '…'} ${pb.current?.name || ''}${n}` };
}

function renderTvs() {
  const grid = $('#tvGrid');
  const online = state.tvs.filter((x) => x.online).length;
  $('#onlineChip').innerHTML = `<i class="dot ${online ? 'ok' : ''}"></i><span>${esc(t('online.count', { n: online, total: state.tvs.length }))}</span>`;
  $('#scanBtn').classList.toggle('spin', state.scanning);
  $('#scanBtn span').textContent = t(state.scanning ? 'btn.scanning' : 'btn.scan');

  if (!state.tvs.length) {
    grid.innerHTML = `<div class="empty">
      <strong>${esc(t(state.scanning ? 'empty.searching' : 'empty.none'))}</strong>
      ${esc(t('empty.checks'))}
      <ul>
        <li>${t('empty.c1')}</li>
        <li>${t('empty.c2')}</li>
        <li>${esc(t('empty.c3'))}</li>
      </ul>
      <div style="margin-top:14px">${t('empty.manual')}</div>
    </div>`;
    renderSelectionBar();
    renderHidden();
    return;
  }

  // Me grupe: TV-të renditen nën titullin e grupit; "Zgjidh grupin" i zgjedh të gjitha për dërgim.
  const groups = [...new Set(state.tvs.map((x) => x.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const card = (tv) => {
    const st = tvStatus(tv);
    const thumb = tv.playback?.current?.thumb;
    return `<div class="tv-card ${tv.online ? '' : 'offline'} ${state.selected.has(tv.id) ? 'selected' : ''}" data-id="${esc(tv.id)}">
      <div class="tv-check" data-check="${esc(tv.id)}" title="${esc(t('media.select'))}">${icons.check}</div>
      <div class="tv-screen">
        ${thumb && tv.online ? `<img src="/thumbs/${esc(thumb)}" alt="">` : `<div class="idle">${icons.tv}<span>${esc(tv.online ? t('tv.noContent') : t('status.offline'))}</span></div>`}
        <span class="tv-badge"><i class="dot ${st.cls}"></i>${esc(st.label)}</span>
      </div>
      <div class="tv-stand"></div>
      <div class="tv-name" title="${esc(tv.name)}">${esc(tv.name)}</div>
      <div class="tv-sub">${esc(tv.model || tv.manufacturer || 'TV')} · ${esc(tv.ip)}</div>
      <div class="tv-state"><span class="txt" title="${esc(st.text)}">${esc(st.text)}</span></div>
    </div>`;
  };
  if (!groups.length) grid.innerHTML = state.tvs.map(card).join('');
  else {
    const sections = [...groups, ''].map((g) => {
      const list = state.tvs.filter((x) => (x.group || '') === g);
      if (!list.length) return '';
      const on = list.filter((x) => x.online).length;
      return `<div class="group-head"><h3>${esc(g || t('group.none'))}</h3><span class="muted">${on} / ${list.length} online</span><span class="spacer"></span>
        ${g ? `<button class="btn ghost small" data-group="${esc(g)}">${esc(t('group.select'))}</button>` : ''}</div>${list.map(card).join('')}`;
    });
    grid.innerHTML = sections.join('');
  }
  renderSelectionBar();
  renderHidden();
}

function renderHidden() {
  const el = $('#hiddenTvs');
  if (!state.hidden.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<details ${state.hiddenOpen ? 'open' : ''}><summary>${esc(t('hidden.title', { n: state.hidden.length }))}</summary>
    ${state.hidden.map((h) => `<div class="row"><span>${esc(h.name)} · ${esc(h.model || h.kind)} · ${esc(h.ip)}</span>
      <button class="btn ghost small" data-restore="${esc(h.id)}">${esc(t('hidden.restore'))}</button></div>`).join('')}
  </details>`;
}
$('#hiddenTvs').addEventListener('toggle', (e) => { state.hiddenOpen = e.target.open; }, true);
$('#hiddenTvs').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-restore]');
  if (!b) return;
  const h = state.hidden.find((x) => x.id === b.dataset.restore);
  b.disabled = true;
  try {
    await api(`/api/tvs/${encodeURIComponent(b.dataset.restore)}/restore`, { method: 'POST' });
    toast(t('hidden.restored', { name: h?.name || 'TV' }), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  refreshTvs();
});

function renderSelectionBar() {
  const n = state.selected.size;
  $('#selectionBar').hidden = n === 0;
  $('#selectionCount').textContent = t('selection.count', { n });
  $('#selectAllBtn').textContent = t(n && n === state.tvs.length ? 'btn.unselectAll' : 'btn.selectAll');
  $('#selectAllBtn').hidden = state.tvs.length === 0;
}

$('#tvGrid').addEventListener('click', (e) => {
  const gb = e.target.closest('[data-group]');
  if (gb) {
    const ids = state.tvs.filter((x) => x.group === gb.dataset.group).map((x) => x.id);
    const all = ids.every((id) => state.selected.has(id));
    ids.forEach((id) => (all ? state.selected.delete(id) : state.selected.add(id)));
    return renderTvs();
  }
  const check = e.target.closest('[data-check]');
  if (check) {
    const id = check.dataset.check;
    state.selected.has(id) ? state.selected.delete(id) : state.selected.add(id);
    return renderTvs();
  }
  const card = e.target.closest('.tv-card');
  if (card) openDrawer([card.dataset.id]);
});

$('#selectAllBtn').onclick = () => {
  if (state.selected.size === state.tvs.length) state.selected.clear();
  else state.tvs.forEach((x) => state.selected.add(x.id));
  renderTvs();
};
$('#bulkClearBtn').onclick = () => { state.selected.clear(); renderTvs(); };
$('#bulkSendBtn').onclick = () => openDrawer([...state.selected]);
$('#bulkStopBtn').onclick = async () => {
  const r = await api('/api/broadcast', { method: 'POST', body: { tvIds: [...state.selected], action: 'stop' } }).catch((e) => toast(e.message, 'err'));
  if (r) toast(t('toast.stoppedSel'), 'ok');
  refreshTvs();
};

$('#scanBtn').onclick = async () => {
  state.scanning = true;
  renderTvs();
  try {
    const before = state.tvs.length;
    const r = await api('/api/tvs/scan', { method: 'POST' });
    state.tvs = r.tvs;
    const found = r.tvs.length - before;
    toast(found > 0 ? t('toast.foundNew', { n: found }) : t('toast.scanDone', { n: r.tvs.length }), 'ok');
  } catch (e) { toast(e.message, 'err'); }
  state.scanning = false;
  renderTvs();
};

$('#manualBtn').onclick = () => { $('#manualIp').value = ''; $('#manualDialog').showModal(); };
$('#manualForm').addEventListener('submit', async (e) => {
  if (e.submitter?.value !== 'ok') return;
  const ip = $('#manualIp').value.trim();
  toast(t('toast.connecting', { ip }));
  try {
    const tv = await api('/api/tvs/manual', { method: 'POST', body: { address: ip } });
    toast(t('toast.added', { name: tv.name }), 'ok');
    refreshTvs();
  } catch (err) { toast(err.message, 'err'); }
});

// ---------------- Paneli anësor i TV-së ----------------

function openDrawer(tvIds) {
  const tvs = tvIds.map((id) => state.tvs.find((x) => x.id === id)).filter(Boolean);
  if (!tvs.length) return;
  const single = tvs.length === 1 ? tvs[0] : null;
  const prev = single?.playback || single?.lastPlaylist;
  state.drawer = { tvIds, chosen: prev ? prev.items.filter((id) => state.media.some((m) => m.id === id)) : [] };

  $('#drawerName').readOnly = !single;
  $('#optLoop').checked = prev ? prev.loop !== false : true;
  $('#optPhotoSec').value = prev?.photoSeconds || 10;
  $('#forgetBtn').hidden = !single;
  $('#tvSettings').hidden = !single;
  $('#tvGroupBox').hidden = !single;
  $('#groupList').innerHTML = [...new Set(state.tvs.map((x) => x.group).filter(Boolean))].map((g) => `<option value="${esc(g)}">`).join('');
  if (single) $('#tvGroup').value = single.group || '';
  if (single) {
    $('#optHours').checked = !!single.hours;
    $('#tvFrom').value = single.hours?.from || '10:00';
    $('#tvTo').value = single.hours?.to || '23:00';
    renderDays($('#tvDays'), single.hours?.days || []);
    $('#optWake').checked = !!single.wake;
    $('#tvMac').value = single.mac || '';
    $('#hoursBox').hidden = !single.hours;
    $('#wakeBox').hidden = !single.wake;
  }
  $('#checkSection').hidden = !single;
  $('#checkResult').hidden = true;
  $('#checkBtn').disabled = false;
  $('#volumeSection').hidden = !single || !single.canVolume;
  $('#volumeValue').textContent = '—';
  if (single?.canVolume && single.online) {
    api(`/api/tvs/${encodeURIComponent(single.id)}/volume`).then((r) => {
      if (r.level != null && !Number.isNaN(r.level)) { $('#volume').value = r.level; $('#volumeValue').textContent = r.level; }
    }).catch(() => {});
  }

  renderDrawerHead();
  renderNowPlaying();
  renderPicker();
  $('#scrim').hidden = false;
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
}

function renderDrawerHead() {
  if (!state.drawer) return;
  const tvs = state.drawer.tvIds.map((id) => state.tvs.find((x) => x.id === id)).filter(Boolean);
  const single = tvs.length === 1 ? tvs[0] : null;
  if (document.activeElement !== $('#drawerName')) {
    $('#drawerName').value = single ? single.name : t('selection.count', { n: tvs.length });
  }
  $('#drawerMeta').textContent = single ? `${single.model || single.friendlyName} · ${single.ip}` : tvs.map((x) => x.name).join(', ');
}

function closeDrawer() {
  state.drawer = null;
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden', 'true');
  $('#scrim').hidden = true;
}
$('#drawerClose').onclick = closeDrawer;
$('#scrim').onclick = closeDrawer;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.drawer) closeDrawer(); });

function renderNowPlaying() {
  if (!state.drawer) return;
  const tvs = state.drawer.tvIds.map((id) => state.tvs.find((x) => x.id === id)).filter(Boolean);
  const el = $('#nowPlaying');
  if (tvs.length !== 1) {
    const on = tvs.filter((x) => x.online).length;
    el.innerHTML = `<div class="np-text"><b>${esc(t('group.title'))}</b><span class="muted small">${esc(t('group.text', { on, total: tvs.length }))}</span></div>`;
    return;
  }
  const tv = tvs[0];
  const st = tvStatus(tv);
  const thumb = tv.playback?.current?.thumb;
  el.innerHTML = `<div class="np-thumb" style="${thumb ? `background-image:url('/thumbs/${esc(thumb)}')` : ''}"></div>
    <div class="np-text">
      <span class="muted small"><i class="dot ${st.cls}"></i> ${esc(st.label)}</span>
      <b>${esc(tv.playback?.current?.name || t(tv.online ? 'np.nothing' : 'np.offline'))}</b>
      ${tv.playback?.state === 'error' ? `<div class="err-text">${esc(tv.playback.errorKey ? t(`err.${tv.playback.errorKey}`) : tv.playback.error)}</div>
        ${tv.playback.errorKey ? `<div class="muted small" title="${esc(tv.playback.error)}">${esc(t('err.detail'))}: ${esc(tv.playback.error)}</div>` : ''}` : ''}
    </div>`;
}

function renderPicker() {
  if (!state.drawer) return;
  const ready = state.media.filter((m) => m.status === 'ready');
  const chosen = state.drawer.chosen;
  $('#chosenCount').textContent = chosen.length ? t('drawer.chosen', { n: chosen.length }) : '';
  if (!ready.length) {
    $('#picker').innerHTML = `<div class="empty" style="padding:20px">${esc(t('picker.empty'))}</div>`;
    return;
  }
  $('#picker').innerHTML = ready.map((m) => {
    const i = chosen.indexOf(m.id);
    return `<div class="pick ${i >= 0 ? 'on' : ''}" data-id="${esc(m.id)}">
      <div class="thumb">${m.thumb ? `<img src="/thumbs/${esc(m.thumb)}" alt="" loading="lazy">` : icons.image}
        <span class="tag">${esc(t(m.type === 'video' ? 'tag.video' : 'tag.photo'))}</span>
        ${m.type === 'video' ? `<span class="dur">${fmtDur(m.duration)}</span>` : ''}
        ${m.schedule ? `<span class="clock ${schedOpen(m.schedule) ? '' : 'off'}" title="${esc(schedLabel(m.schedule))}">🕒 ${esc(m.schedule.from)}–${esc(m.schedule.to)}</span>` : ''}
      </div>
      <span class="order">${i + 1}</span>
      <div class="lbl" title="${esc(m.name)}">${esc(m.name)}</div>
    </div>`;
  }).join('');
}

$('#picker').addEventListener('click', (e) => {
  const p = e.target.closest('.pick');
  if (!p || !state.drawer) return;
  const c = state.drawer.chosen;
  const i = c.indexOf(p.dataset.id);
  i >= 0 ? c.splice(i, 1) : c.push(p.dataset.id);
  renderPicker();
});

$('#playBtn').onclick = async () => {
  const d = state.drawer;
  if (!d) return;
  if (!d.chosen.length) return toast(t('toast.chooseOne'), 'err');
  const body = { mediaIds: d.chosen, loop: $('#optLoop').checked, photoSeconds: Number($('#optPhotoSec').value) || 10 };
  $('#playBtn').disabled = true;
  try {
    if (d.tvIds.length === 1) {
      await api(`/api/tvs/${encodeURIComponent(d.tvIds[0])}/play`, { method: 'POST', body });
      toast(t('toast.sent'), 'ok');
    } else {
      const r = await api('/api/broadcast', { method: 'POST', body: { ...body, tvIds: d.tvIds } });
      const ok = r.results.filter((x) => x.ok).length;
      toast(t('toast.sentMany', { ok, total: r.results.length }), ok === r.results.length ? 'ok' : 'err');
      for (const x of r.results.filter((y) => !y.ok)) {
        const tv = state.tvs.find((z) => z.id === x.id);
        toast(`${tv?.name || 'TV'}: ${x.error}`, 'err');
      }
    }
  } catch (e) { toast(e.message, 'err'); }
  $('#playBtn').disabled = false;
  refreshTvs();
};

$('#stopBtn').onclick = async () => {
  const d = state.drawer;
  if (!d) return;
  try {
    await api('/api/broadcast', { method: 'POST', body: { tvIds: d.tvIds, action: 'stop' } });
    toast(t('toast.stopped'), 'ok');
  } catch (e) { toast(e.message, 'err'); }
  refreshTvs();
};

let volTimer;
$('#volume').addEventListener('input', (e) => {
  $('#volumeValue').textContent = e.target.value;
  clearTimeout(volTimer);
  volTimer = setTimeout(() => {
    const id = state.drawer?.tvIds[0];
    if (id) api(`/api/tvs/${encodeURIComponent(id)}/volume`, { method: 'POST', body: { level: Number(e.target.value) } }).catch((err) => toast(err.message, 'err'));
  }, 250);
});

// "Kontrollo lidhjen": hap pas hapi (rrjeti, bllokimi, skedari, formati) me përfundim të qartë.
$('#checkBtn').onclick = async () => {
  const id = state.drawer?.tvIds.length === 1 && state.drawer.tvIds[0];
  if (!id) return;
  const btn = $('#checkBtn');
  btn.disabled = true;
  $('#checkResult').hidden = false;
  $('#checkText').className = 'small';
  $('#checkText').textContent = t('check.running');
  $('#checkDetails').textContent = '';
  try {
    const r = await api(`/api/tvs/${encodeURIComponent(id)}/check`, { method: 'POST' });
    if (state.drawer?.tvIds[0] !== id) return;
    const key = r.result === 'ok' && r.noMedia ? 'check.okNoMedia' : `check.${r.result}`;
    $('#checkText').textContent = t(key, { ip: r.pcIp || '?', url: r.url || '' });
    $('#checkText').className = `small ${r.result === 'ok' ? 'ok-text' : 'err-text'}`;
    $('#checkDetails').textContent = r.details || '';
  } catch (err) {
    $('#checkText').textContent = err.message;
    $('#checkText').className = 'small err-text';
  } finally {
    btn.disabled = false;
    refreshTvs();
  }
};

async function saveTvSettings(extra = {}) {
  const id = state.drawer?.tvIds.length === 1 && state.drawer.tvIds[0];
  if (!id) return;
  $('#hoursBox').hidden = !$('#optHours').checked;
  $('#wakeBox').hidden = !$('#optWake').checked;
  const body = {
    hours: $('#optHours').checked ? { from: $('#tvFrom').value, to: $('#tvTo').value, days: readDays($('#tvDays')) } : null,
    wake: $('#optWake').checked,
    ...extra,
  };
  try {
    await api(`/api/tvs/${encodeURIComponent(id)}`, { method: 'PATCH', body });
    toast(t('tvset.saved'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  refreshTvs();
}
['#optHours', '#tvFrom', '#tvTo', '#tvDays', '#optWake'].forEach((sel) => $(sel).addEventListener('change', () => saveTvSettings()));
$('#tvGroup').addEventListener('change', async (e) => {
  const id = state.drawer?.tvIds.length === 1 && state.drawer.tvIds[0];
  if (!id) return;
  try {
    await api(`/api/tvs/${encodeURIComponent(id)}`, { method: 'PATCH', body: { group: e.target.value } });
    toast(t('tvset.saved'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  refreshTvs();
});
$('#tvMac').addEventListener('change', (e) => saveTvSettings({ mac: e.target.value.trim() }));

$('#drawerName').addEventListener('change', async (e) => {
  const id = state.drawer?.tvIds.length === 1 && state.drawer.tvIds[0];
  if (!id) return;
  await api(`/api/tvs/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name: e.target.value } }).catch((err) => toast(err.message, 'err'));
  refreshTvs();
});

$('#forgetBtn').onclick = async () => {
  const id = state.drawer?.tvIds[0];
  if (!id || !confirm(t('confirm.forget'))) return;
  await api(`/api/tvs/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'err'));
  state.selected.delete(id);
  closeDrawer();
  refreshTvs();
};

// ---------------- Media ----------------

function renderMedia() {
  const list = state.media.filter((m) => state.filter === 'all' || m.type === state.filter);
  const grid = $('#mediaGrid');
  if (!list.length) {
    grid.innerHTML = `<div class="empty">${esc(t(state.media.length ? 'media.emptyCat' : 'media.empty'))}</div>`;
    return;
  }
  grid.innerHTML = list.map((m) => {
    let overlay = '';
    if (m.status === 'processing') overlay = `<div class="overlay"><div class="spinner"></div>${esc(t(m.converting ? 'media.converting' : 'media.processing'))}</div>`;
    if (m.status === 'error') overlay = `<div class="overlay" style="color:var(--err)">${esc(t('media.error', { msg: t(m.error) }))}</div>`;
    return `<div class="media-card">
      <div class="thumb">${m.thumb ? `<img src="/thumbs/${esc(m.thumb)}" alt="" loading="lazy">` : icons.image}
        <span class="tag">${esc(t(m.type === 'video' ? 'tag.video' : 'tag.photo'))}</span>
        ${m.type === 'video' && m.duration ? `<span class="dur">${fmtDur(m.duration)}</span>` : ''}
        ${m.schedule ? `<span class="clock ${schedOpen(m.schedule) ? '' : 'off'}" title="${esc(schedOpen(m.schedule) ? schedLabel(m.schedule) : `${schedLabel(m.schedule)} · ${t('sched.offNow')}`)}">🕒 ${esc(schedLabel(m.schedule))}</span>` : ''}
        ${overlay}
      </div>
      <div class="media-info">
        <span class="nm" title="${esc(m.name)}">${esc(m.name)}</span>
        <button class="sched ${m.schedule ? 'on' : ''}" data-sched="${esc(m.id)}" title="${esc(t('sched.btn'))}">${icons.clock}</button>
        <button data-del="${esc(m.id)}" title="${esc(t('media.delete'))}">${icons.trash}</button>
      </div>
    </div>`;
  }).join('');
}

let schedMediaId = null;
function openSchedule(id) {
  const m = state.media.find((x) => x.id === id);
  if (!m) return;
  schedMediaId = id;
  $('#schedName').textContent = m.name;
  $('#schedOn').checked = !!m.schedule;
  $('#schedBox').hidden = !m.schedule;
  $('#schedFrom').value = m.schedule?.from || '11:00';
  $('#schedTo').value = m.schedule?.to || '15:00';
  renderDays($('#schedDays'), m.schedule?.days || []);
  $('#schedDialog').showModal();
}
$('#schedOn').addEventListener('change', (e) => { $('#schedBox').hidden = !e.target.checked; });
$('#schedForm').addEventListener('submit', async (e) => {
  if (e.submitter?.value !== 'ok' || !schedMediaId) return;
  const schedule = $('#schedOn').checked ? { from: $('#schedFrom').value, to: $('#schedTo').value, days: readDays($('#schedDays')) } : null;
  try {
    await api(`/api/media/${encodeURIComponent(schedMediaId)}`, { method: 'PATCH', body: { schedule } });
    toast(t('sched.saved'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  refreshMedia(true);
});

$('#mediaGrid').addEventListener('click', async (e) => {
  const sb = e.target.closest('[data-sched]');
  if (sb) return openSchedule(sb.dataset.sched);
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const m = state.media.find((x) => x.id === b.dataset.del);
  if (!confirm(t('confirm.delete', { name: m?.name }))) return;
  await api(`/api/media/${b.dataset.del}`, { method: 'DELETE' }).catch((err) => toast(err.message, 'err'));
  refreshMedia();
});

$('#mediaTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.filter = b.dataset.filter;
  document.querySelectorAll('#mediaTabs button').forEach((x) => x.classList.toggle('active', x === b));
  renderMedia();
});

function uploadFiles(files) {
  files = [...files].filter((f) => /^(video|image)\//.test(f.type) || /\.(mkv|heic|heif|avi|wmv|flv|ts|mts)$/i.test(f.name));
  if (!files.length) return toast(t('toast.chooseFiles'), 'err');
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  const bar = $('#uploadProgress');
  bar.hidden = false;
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/media');
  xhr.setRequestHeader('X-Lang', window.I18N.lang);
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.firstElementChild.style.width = `${(e.loaded / e.total) * 100}%`; };
  xhr.onload = () => {
    bar.hidden = true;
    bar.firstElementChild.style.width = '0';
    if (xhr.status === 401) { location.href = '/login.html'; return; }
    if (xhr.status === 423) { location.href = '/locked.html'; return; }
    try {
      const r = JSON.parse(xhr.responseText);
      if (r.added?.length) toast(t('toast.uploaded', { n: r.added.length }), 'ok');
      (r.errors || []).forEach((m) => toast(m, 'err'));
      if (r.error) toast(r.error, 'err');
    } catch { toast(t('toast.uploadFailed'), 'err'); }
    refreshMedia();
  };
  xhr.onerror = () => { bar.hidden = true; toast(t('toast.uploadFailed'), 'err'); };
  xhr.send(fd);
}

$('#fileInput').addEventListener('change', (e) => { uploadFiles(e.target.files); e.target.value = ''; });
const dz = $('#dropzone');
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', (e) => uploadFiles(e.dataTransfer.files));

// ---------------- Celulari (QR) ----------------

function qrImg(url, size = 220) {
  return `<img class="qr" width="${size}" height="${size}" alt="QR" src="/api/qr?text=${encodeURIComponent(url)}">`;
}

function renderPhone() {
  const nets = state.info?.networks || [];
  const lan = nets.filter((n) => n.kind === 'lan');
  const ts = nets.find((n) => n.kind === 'tailscale');
  // Nëse paneli është hapur tashmë nga një adresë rrjeti, përdor atë (është e sigurt që punon).
  const current = !['localhost', '127.0.0.1'].includes(location.hostname) && !nets.some((n) => n.kind === 'tailscale' && n.address === location.hostname)
    ? location.hostname : null;
  const main = current || lan[0]?.address;

  let html = '';
  if (main) {
    const url = phoneUrl(main);
    html += `<div class="qr-block">
      ${qrImg(url)}
      <div>
        <p class="small">${esc(t('phone.scan'))}</p>
        ${state.info?.hasPassword ? '' : `<p class="small warn">${esc(t('phone.needPw'))}</p>`}
        <p class="small muted">${esc(t('phone.or'))}</p>
        <p class="url">${esc(url)}</p>
        ${lan.length > 1 ? `<p class="small muted">${esc(t('phone.other'))} ${lan.filter((n) => n.address !== main).map((n) => esc(phoneUrl(n.address))).join(', ')}</p>` : ''}
      </div>
    </div>`;
  } else {
    html += `<p class="small warn">${esc(t('phone.noLan'))}</p>`;
  }

  html += `<div class="settings-block">
      <h4>${esc(t('phone.install'))}</h4>
      <ul class="small steps"><li>${t('phone.android')}</li><li>${t('phone.ios')}</li></ul>
      <p class="small muted">${esc(t('phone.fixedIp'))}</p>
    </div>`;

  if (ts) {
    const url = phoneUrl(ts.address);
    html += `<div class="settings-block">
      <h4>${esc(t('phone.remoteTitle'))}</h4>
      <div class="qr-block">
        ${qrImg(url, 160)}
        <div>
          <p class="small">${esc(t('phone.remoteHint'))}</p>
          <p class="url">${esc(url)}</p>
          ${state.info?.hasPassword ? '' : `<p class="small warn">${esc(t('ts.warnNoPw'))}</p>`}
        </div>
      </div>
    </div>`;
  } else {
    html += `<p class="small muted">${t('phone.remoteSetup')}</p>`;
  }
  $('#phoneBody').innerHTML = html;
}

$('#phoneBtn').onclick = async () => {
  await refreshInfo();
  renderPhone();
  $('#phoneDialog').showModal();
};

// ---------------- Cilësimet ----------------

function renderSettings() {
  const s = state.settings || {};
  $('#pwStatus').textContent = t(s.hasPassword ? 'pw.on' : 'pw.off');
  // Fjalëkalimi aktual kërkohet vetëm nga pajisje të tjera (jo nga vetë PC-ja).
  $('#pwCurrent').hidden = !s.hasPassword || s.isLocal;
  $('#pwRemove').hidden = !s.hasPassword;
  $('#logoutBtn').hidden = !s.hasPassword || s.isLocal;
  const ts = (state.info?.networks || []).find((n) => n.kind === 'tailscale');
  $('#tsStatus').textContent = ts ? t('ts.active', { url: phoneUrl(ts.address) }) : t('ts.inactive');
  $('#tsWarn').hidden = !ts || s.hasPassword;
}

// ---------------- Serveri qendror (Hegart Media Hub) ----------------

// ---------------- Përditësimi ----------------

let updState = null;
async function refreshUpdate() {
  try { updState = await api('/api/update'); } catch { updState = null; }
}
function renderUpdate() {
  const u = updState;
  const local = !!state.settings?.isLocal;
  $('#updBlock').hidden = !u;
  if (!u) return;
  let txt = t('upd.current', { v: u.current });
  const v = u.latest?.version || u.version;
  if (!u.latest) txt += ' ' + t('upd.noHub');
  else if (u.state === 'error') txt += ' ' + t('upd.st.error', { e: u.error === 'task_missing' ? t('upd.taskMissing') : u.error });
  else if (['available', 'downloading', 'ready', 'installing'].includes(u.state)) txt += ' ' + t(`upd.st.${u.state}`, { v });
  else txt += ' ' + t('upd.uptodate');
  $('#updStatus').textContent = txt;
  $('#updAuto').checked = u.auto;
  $('#updAuto').disabled = !local;
  $('#updNow').hidden = !local || !u.latest || !['available', 'ready', 'error'].includes(u.state);
}
$('#updAuto').addEventListener('change', async (e) => {
  try { updState = await api('/api/update/auto', { method: 'POST', body: { auto: e.target.checked } }); } catch (err) { toast(err.message, 'err'); }
  renderUpdate();
});
$('#updNow').onclick = async () => {
  $('#updNow').disabled = true;
  try { updState = await api('/api/update/install', { method: 'POST' }); toast(t('upd.started'), 'ok'); } catch (err) { toast(err.message, 'err'); }
  $('#updNow').disabled = false;
  renderUpdate();
};

let hubState = null;
let hubTimer = null;
function renderHub() {
  const s = state.settings || {};
  $('#hubBlock').hidden = !s.isLocal || !hubState;
  if (!hubState) return;
  const h = hubState;
  const st = h.linked ? h.state : (h.state === 'revoked' ? 'revoked' : 'off');
  $('#hubStatus').textContent = t(`hub.st.${st}`, { url: h.url.replace(/^https?:\/\//, ''), user: h.username, loc: h.location || h.username });
  $('#hubForm').hidden = h.linked;
  $('#hubLinked').hidden = !h.linked;
  if (!$('#hubUrl').value) $('#hubUrl').value = h.url;
  if (!$('#hubUser').value) $('#hubUser').value = h.username;
}
async function refreshHub() {
  if (!state.settings?.isLocal) { hubState = null; return; }
  try { hubState = await api('/api/hub'); } catch { hubState = null; }
}

$('#hubForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#hubConnect');
  btn.disabled = true;
  try {
    hubState = await api('/api/hub/connect', { method: 'POST', body: { url: $('#hubUrl').value, username: $('#hubUser').value, password: $('#hubPw').value } });
    $('#hubPw').value = '';
    toast(t('hub.linked'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  btn.disabled = false;
  renderHub();
});

$('#hubUnlink').onclick = async () => {
  if (!confirm(t('hub.confirmDisconnect'))) return;
  try { hubState = await api('/api/hub/disconnect', { method: 'POST' }); } catch (err) { toast(err.message, 'err'); }
  renderHub();
};

async function refreshSettings() {
  try { state.settings = await api('/api/settings'); } catch {}
}

$('#settingsBtn').onclick = async () => {
  await Promise.all([refreshSettings(), refreshInfo()]);
  await Promise.all([refreshHub(), refreshUpdate()]);
  renderUpdate();
  $('#pwCurrent').value = '';
  $('#pwNew').value = '';
  renderSettings();
  renderHub();
  $('#settingsDialog').showModal();
  clearInterval(hubTimer);
  hubTimer = setInterval(async () => {
    if (!$('#settingsDialog').open) { clearInterval(hubTimer); return; }
    await Promise.all([refreshHub(), refreshUpdate()]);
    renderHub();
    renderUpdate();
  }, 2000);
};

async function savePassword(password) {
  const r = await api('/api/settings/password', { method: 'POST', body: { current: $('#pwCurrent').value, password } });
  state.settings = { ...state.settings, hasPassword: r.hasPassword };
  if (state.info) state.info.hasPassword = r.hasPassword;
  $('#pwCurrent').value = '';
  $('#pwNew').value = '';
  renderSettings();
}

$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await savePassword($('#pwNew').value);
    toast(t('pw.saved'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
});

$('#pwRemove').onclick = async () => {
  if (!confirm(t('pw.confirmRemove'))) return;
  try {
    await savePassword('');
    toast(t('pw.removed'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
};

$('#logoutBtn').onclick = async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  location.href = '/login.html';
};

window.I18N.fillSelect($('#langSelect'));

document.querySelectorAll('dialog [data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// ---------------- Rifreskimi ----------------

async function refreshTvs() {
  try {
    const r = await api('/api/tvs');
    state.tvs = r.tvs;
    state.hidden = r.hidden || [];
    if (!state.scanning || !r.scanning) state.scanning = r.scanning;
    for (const id of [...state.selected]) if (!state.tvs.some((x) => x.id === id)) state.selected.delete(id);
    renderTvs();
    renderDrawerHead();
    renderNowPlaying();
  } catch {}
}

let lastMediaSig = '';
async function refreshMedia(force = false) {
  try {
    state.media = await api('/api/media');
    // Minuta hyn në nënshkrim që treguesi "jashtë orarit" të përditësohet.
    const sig = JSON.stringify([new Date().getMinutes(), state.media.map((m) => [m.id, m.status, m.converting, m.name, m.schedule])]);
    if (force || sig !== lastMediaSig) {
      lastMediaSig = sig;
      renderMedia();
      renderPicker();
    }
  } catch {}
}

async function refreshInfo() {
  try { state.info = await api('/api/info'); } catch { state.info = null; }
  renderServerInfo();
}

function renderServerInfo() {
  const info = state.info;
  if (!info) { $('#serverInfo').textContent = t('server.down'); return; }
  const lan = (info.networks || []).find((n) => n.kind === 'lan');
  $('#serverInfo').textContent = (lan ? t('server.phone', { url: phoneUrl(lan.address) }) : t('server.ok')) + (info.ffmpeg ? '' : ` · ${t('ffmpeg.missing')}`);
}

// Kur ndryshon gjuha, rindërto pjesët dinamike.
document.addEventListener('langchange', () => {
  renderServerInfo();
  renderTvs();
  renderMedia();
  renderDrawerHead();
  renderNowPlaying();
  renderPicker();
  if ($('#settingsDialog').open) { renderSettings(); renderHub(); renderUpdate(); }
  if ($('#phoneDialog').open) renderPhone();
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

async function init() {
  window.I18N.apply();
  renderSelectionBar();
  await refreshInfo();
  await Promise.all([refreshTvs(), refreshMedia(true), refreshSettings()]);
  setInterval(refreshTvs, 2500);
  setInterval(() => {
    if (state.media.some((m) => m.status === 'processing') || document.hasFocus()) refreshMedia();
  }, 3000);
}
init();
