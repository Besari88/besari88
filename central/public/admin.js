// Paneli i adminit: lokalet, përdoruesit dhe statusi i PC-ve.
const { t, api, esc } = window.HUB;
const $ = (s) => document.querySelector(s);
let locations = [];
let editing = null;
let update = null; // manifesti i versionit të publikuar
let content = [];

const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const parseVer = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
const older = (a, b) => { const x = parseVer(a), y = parseVer(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 7000 : 3500);
}

function ago(ts) {
  if (!ts) return '—';
  const s = Math.round((Date.now() - ts) / 1000);
  const rtf = new Intl.RelativeTimeFormat(window.HUB.lang, { numeric: 'auto' });
  if (s < 60) return rtf.format(-s, 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}

function render() {
  const online = locations.filter((l) => l.online).length;
  $('#onlineChip').innerHTML = `<i class="dot ${online ? 'ok' : ''}"></i><span>${online} / ${locations.length} online</span>`;
  if (!locations.length) { $('#list').innerHTML = `<div class="empty">${esc(t('admin.empty'))}</div>`; return; }
  $('#list').innerHTML = locations.map((l) => {
    const status = l.blocked ? `<i class="dot err"></i> ${esc(t('st.blocked'))}`
      : l.online ? `<i class="dot ok"></i> ${esc(t('st.online'))}`
      : !l.hasPc ? `<i class="dot"></i> ${esc(t('st.noPc'))}`
      : `<i class="dot warn"></i> ${esc(t('st.offline'))} · ${esc(t('st.lastSeen', { when: ago(l.lastSeen) }))}`;
    const tvs = l.tvs?.list?.length
      ? `<div>${esc(t('st.tvs', { n: l.tvs.online, total: l.tvs.total }))}</div><div class="tvs-line">${l.tvs.list.map((x) =>
        `<span title="${esc(x.playing || '')}"><i class="dot ${x.online ? 'ok' : 'err'}"></i>${esc(x.name)}${x.playing ? ' ▶' : ''}</span>`).join('')}</div>`
      : '<div class="muted">—</div>';
    return `<div class="loc ${l.blocked ? 'blocked' : ''}">
      <div><div class="name">${esc(l.name)}</div><div class="sub">${esc(l.username)}${l.note ? ' · ' + esc(l.note) : ''}</div></div>
      <div class="small">${status}${l.machine ? `<div class="sub">${esc(l.machine)}${l.version ? ' · v' + esc(l.version) : ''}</div>` : ''}${updLine(l)}${l.pending ? `<div class="upd-line">${esc(t('loc.pending', { n: l.pending }))}</div>` : ''}</div>
      <div class="small">${tvs}</div>
      <div class="actions">
        ${l.online && update && l.version && older(l.version, update.version) ? `<button class="btn ghost small" data-upd="${esc(l.id)}">${esc(t('upd.btn'))}</button>` : ''}
        <button class="btn ghost small" data-edit="${esc(l.id)}">${esc(t('btn.edit'))}</button>
        <button class="btn primary small" data-open="${esc(l.id)}" ${l.online && !l.blocked ? '' : 'disabled'}>${esc(t('btn.open'))}</button>
      </div>
    </div>`;
  }).join('');
}

function updLine(l) {
  const u = l.update;
  if (u && ['downloading', 'ready', 'installing'].includes(u.state)) return `<div class="upd-line">${esc(t(`upd.st.${u.state}`))}</div>`;
  if (u?.state === 'error') return `<div class="upd-line warn">${esc(t('upd.st.error', { e: u.error === 'task_missing' ? t('upd.taskMissing') : u.error }))}</div>`;
  if (update && l.version && older(l.version, update.version)) return `<div class="upd-line warn">${esc(t('upd.old', { v: l.version }))}</div>`;
  return '';
}

function renderUpdate() {
  $('#updInfo').textContent = update
    ? t('upd.info', { v: update.version, size: fmtSize(update.size), when: ago(update.uploadedAt) })
    : t('upd.none');
  $('#updImmRow').hidden = !update;
  $('#updImmediate').checked = !!update?.immediate;
}

function renderContent() {
  if (!content.length) { $('#contentList').innerHTML = `<div class="empty">${esc(t('cnt.empty'))}</div>`; return; }
  $('#contentList').innerHTML = content.map((c) => {
    const names = c.pendingAt.map((id) => locations.find((l) => l.id === id)?.name).filter(Boolean);
    return `<div class="content-item">
      <div class="nm">${esc(c.name)}</div>
      <div class="sub muted small">${fmtSize(c.size)} · ${esc(ago(c.createdAt))}</div>
      ${names.length ? `<div class="upd-line">${esc(t('cnt.pending', { names: names.join(', ') }))}</div>` : ''}
      <div class="row-gap">
        <button class="btn primary small" data-send="${esc(c.id)}">${esc(t('cnt.sendBtn'))}</button>
        <button class="btn ghost small danger" data-cdel="${esc(c.id)}">${esc(t('cnt.del'))}</button>
      </div>
    </div>`;
  }).join('');
}

async function refresh() {
  try {
    const [locs, u, c] = await Promise.all([api('/hub/api/admin/locations'), api('/hub/api/admin/update'), api('/hub/api/admin/content')]);
    locations = locs;
    update = u.update;
    content = c;
    render();
    renderUpdate();
    renderContent();
  } catch (e) { toast(e.message, 'err'); }
}

/** Ngarkim i papërpunuar (body = skedari) me shirit progresi. */
function uploadRaw(url, file, bar) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    bar.hidden = false;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.firstElementChild.style.width = `${(e.loaded / e.total) * 100}%`; };
    const done = () => { bar.hidden = true; bar.firstElementChild.style.width = '0'; };
    xhr.onload = () => {
      done();
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error && t(`err.${data.error}`) !== `err.${data.error}` ? t(`err.${data.error}`) : (data.error || `Error ${xhr.status}`)));
    };
    xhr.onerror = () => { done(); reject(new Error(t('err.server_error'))); };
    xhr.send(file);
  });
}

$('#updUpload').onclick = () => $('#updFile').click();
$('#updFile').addEventListener('change', async (e) => {
  // Zgjidhen dy skedarë njëherësh: instaluesi (.exe) dhe nënshkrimi i tij (.exe.sig) nga dosja dist/.
  const list = [...e.target.files];
  e.target.value = '';
  const f = list.find((x) => /\.exe$/i.test(x.name));
  const s = list.find((x) => /\.sig$/i.test(x.name));
  if (!f) return;
  if (!s) { toast(t('upd.needSig'), 'err'); return; }
  let v = (f.name.match(/(\d+\.\d+\.\d+)/) || [])[1];
  if (!v) v = prompt(t('upd.askVersion')) || '';
  try {
    const sig = (await s.text()).trim();
    const r = await uploadRaw(`/hub/api/admin/update?version=${encodeURIComponent(v)}&filename=${encodeURIComponent(f.name)}&sig=${encodeURIComponent(sig)}&immediate=${$('#updImmediate').checked ? 1 : 0}`, f, $('#updProg'));
    toast(t('upd.uploaded', { v: r.update.version }), 'ok');
  } catch (err) { toast(err.message, 'err'); }
  refresh();
});
$('#updImmediate').addEventListener('change', async (e) => {
  if (!update) return;
  try { await api('/hub/api/admin/update', { method: 'PATCH', body: { immediate: e.target.checked } }); toast(t('ok.saved'), 'ok'); } catch (err) { toast(err.message, 'err'); }
  refresh();
});

$('#cUpload').onclick = () => $('#cFile').click();
$('#cFile').addEventListener('change', async (e) => {
  const list = [...e.target.files];
  e.target.value = '';
  for (const f of list) {
    if (f.size > 95 * 1048576) { toast(t('cnt.tooBig', { name: f.name }), 'err'); continue; }
    try {
      await uploadRaw(`/hub/api/admin/content?filename=${encodeURIComponent(f.name)}`, f, $('#cProg'));
      toast(t('cnt.uploaded', { name: f.name }), 'ok');
    } catch (err) { toast(`${f.name}: ${err.message}`, 'err'); }
  }
  refresh();
});

let sending = null;
$('#contentList').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.cdel) {
    const c = content.find((x) => x.id === b.dataset.cdel);
    if (!confirm(t('cnt.confirmDel', { name: c?.name }))) return;
    try { await api(`/hub/api/admin/content/${b.dataset.cdel}`, { method: 'DELETE' }); } catch (err) { toast(err.message, 'err'); }
    refresh();
  } else if (b.dataset.send) {
    sending = content.find((x) => x.id === b.dataset.send);
    $('#sendName').textContent = sending?.name || '';
    $('#sendAll').checked = false;
    $('#sendLocs').innerHTML = locations.filter((l) => !l.blocked).map((l) =>
      `<label class="check-row"><input type="checkbox" value="${esc(l.id)}"> ${esc(l.name)} <span class="muted small">${esc(l.online ? t('st.online') : t('st.offline'))}</span></label>`).join('');
    $('#sendDialog').showModal();
  }
});
$('#sendAll').addEventListener('change', (e) => { $('#sendLocs').querySelectorAll('input').forEach((x) => { x.checked = e.target.checked; }); });
$('#sendForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ids = [...$('#sendLocs').querySelectorAll('input:checked')].map((x) => x.value);
  if (!sending || !ids.length) return;
  try {
    const r = await api(`/hub/api/admin/content/${sending.id}/send`, { method: 'POST', body: { locations: ids } });
    toast(t('cnt.sent', { n: r.sent }), 'ok');
    $('#sendDialog').close();
  } catch (err) { toast(err.message, 'err'); }
  refresh();
});

$('#list').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.upd) {
    try { await api(`/hub/api/admin/locations/${b.dataset.upd}/update-now`, { method: 'POST' }); toast(t('upd.sent'), 'ok'); } catch (err) { toast(err.message, 'err'); }
  } else if (b.dataset.open) {
    try { await api(`/hub/api/admin/open/${b.dataset.open}`, { method: 'POST' }); location.href = '/'; } catch (err) { toast(err.message, 'err'); }
  } else if (b.dataset.edit) openDialog(locations.find((l) => l.id === b.dataset.edit));
});

function openDialog(loc) {
  editing = loc || null;
  $('#locTitle').textContent = t(loc ? 'dlg.edit' : 'dlg.new');
  $('#locSubmit').textContent = t(loc ? 'btn.save' : 'btn.create');
  $('#fName').value = loc?.name || '';
  $('#fUser').value = loc?.username || '';
  $('#fNote').value = loc?.note || '';
  $('#fPw').value = '';
  $('#fPw').placeholder = t(loc ? 'f.newPw' : 'f.pw');
  $('#fPw').required = !loc;
  $('#dangerZone').hidden = !loc;
  if (loc) {
    $('#blockBtn').textContent = t(loc.blocked ? 'btn.unblock' : 'btn.block');
    $('#unlinkBtn').hidden = !loc.hasPc;
  }
  $('#locDialog').showModal();
  $('#fName').focus();
}

$('#newBtn').onclick = () => openDialog(null);

$('#locForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { name: $('#fName').value, username: $('#fUser').value, note: $('#fNote').value };
  if ($('#fPw').value) body.password = $('#fPw').value;
  try {
    if (editing) {
      await api(`/hub/api/admin/locations/${editing.id}`, { method: 'PATCH', body });
      toast(t('ok.saved'), 'ok');
    } else {
      await api('/hub/api/admin/locations', { method: 'POST', body });
      toast(t('ok.created'), 'ok');
    }
    $('#locDialog').close();
    refresh();
  } catch (err) { toast(err.message, 'err'); }
});

$('#blockBtn').onclick = async () => {
  if (!editing) return;
  if (!editing.blocked && !confirm(t('confirm.block', { name: editing.name }))) return;
  try {
    await api(`/hub/api/admin/locations/${editing.id}`, { method: 'PATCH', body: { blocked: !editing.blocked } });
    $('#locDialog').close();
    refresh();
  } catch (err) { toast(err.message, 'err'); }
};

$('#unlinkBtn').onclick = async () => {
  if (!editing || !confirm(t('confirm.unlink', { name: editing.name }))) return;
  try {
    await api(`/hub/api/admin/locations/${editing.id}/unlink`, { method: 'POST' });
    $('#locDialog').close();
    refresh();
  } catch (err) { toast(err.message, 'err'); }
};

$('#deleteBtn').onclick = async () => {
  if (!editing || !confirm(t('confirm.delete', { name: editing.name }))) return;
  try {
    await api(`/hub/api/admin/locations/${editing.id}`, { method: 'DELETE' });
    $('#locDialog').close();
    refresh();
  } catch (err) { toast(err.message, 'err'); }
};

$('#myPwBtn').onclick = () => { $('#pwForm').reset(); $('#pwDialog').showModal(); };
$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('#pwNew').value !== $('#pwNew2').value) return toast(t('pw.mismatch'), 'err');
  try {
    await api('/hub/api/admin/password', { method: 'POST', body: { current: $('#pwCurrent').value, password: $('#pwNew').value } });
    $('#pwDialog').close();
    toast(t('ok.saved'), 'ok');
  } catch (err) { toast(err.message, 'err'); }
});

$('#logoutBtn').onclick = async () => {
  await api('/hub/api/logout', { method: 'POST' }).catch(() => {});
  location.href = '/hub/login';
};

document.querySelectorAll('dialog [data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });

window.HUB.apply();
window.HUB.fillSelect($('#langSelect'), () => { render(); renderUpdate(); renderContent(); });
api('/hub/api/me').then((r) => { $('#who').textContent = r.user ? `Admin · ${r.user.username}` : ''; }).catch(() => {});
refresh();
setInterval(() => { if (!document.querySelector('dialog[open]')) refresh(); }, 5000);
