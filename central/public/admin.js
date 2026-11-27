// Paneli i adminit: lokalet, përdoruesit dhe statusi i PC-ve.
const { t, api, esc } = window.HUB;
const $ = (s) => document.querySelector(s);
let locations = [];
let editing = null;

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
      <div class="small">${status}${l.machine ? `<div class="sub">${esc(l.machine)}${l.version ? ' · v' + esc(l.version) : ''}</div>` : ''}</div>
      <div class="small">${tvs}</div>
      <div class="actions">
        <button class="btn ghost small" data-edit="${esc(l.id)}">${esc(t('btn.edit'))}</button>
        <button class="btn primary small" data-open="${esc(l.id)}" ${l.online && !l.blocked ? '' : 'disabled'}>${esc(t('btn.open'))}</button>
      </div>
    </div>`;
  }).join('');
}

async function refresh() {
  try { locations = await api('/hub/api/admin/locations'); render(); } catch (e) { toast(e.message, 'err'); }
}

$('#list').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.open) {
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
window.HUB.fillSelect($('#langSelect'), render);
api('/hub/api/me').then((r) => { $('#who').textContent = r.user ? `Admin · ${r.user.username}` : ''; }).catch(() => {});
refresh();
setInterval(() => { if (!document.querySelector('dialog[open]')) refresh(); }, 5000);
