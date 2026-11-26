// TV Media Hub — logjika e panelit web.
const $ = (s) => document.querySelector(s);
const state = {
  tvs: [],
  media: [],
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
};

async function api(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Gabim ${res.status}`);
  return data;
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 7000 : 3500);
}

// ---------------- TV ----------------

function tvStatus(tv) {
  if (!tv.online) return { cls: 'err', label: 'Offline', text: 'TV është fikur ose jashtë rrjetit' };
  const pb = tv.playback;
  if (!pb) return { cls: 'ok', label: 'Online', text: 'Gati' };
  if (pb.state === 'error') return { cls: 'warn', label: 'Gabim', text: pb.error || 'Gabim' };
  if (pb.state === 'finished') return { cls: 'ok', label: 'Online', text: 'Playlist-a mbaroi' };
  const n = pb.items.length > 1 ? ` (${pb.index + 1}/${pb.items.length})` : '';
  const verb = pb.state === 'playing' ? '▶' : '…';
  return { cls: 'ok', label: pb.state === 'playing' ? 'Po luan' : 'Duke ngarkuar', text: `${verb} ${pb.current?.name || ''}${n}` };
}

function renderTvs() {
  const grid = $('#tvGrid');
  const online = state.tvs.filter((t) => t.online).length;
  $('#onlineChip').innerHTML = `<i class="dot ${online ? 'ok' : ''}"></i><span>${online} / ${state.tvs.length} online</span>`;
  $('#scanBtn').classList.toggle('spin', state.scanning);
  $('#scanBtn span').textContent = state.scanning ? 'Duke kërkuar…' : 'Kërko TV';

  if (!state.tvs.length) {
    grid.innerHTML = `<div class="empty">
      <strong>${state.scanning ? 'Duke kërkuar TV në rrjet…' : 'Nuk u gjet asnjë TV ende'}</strong>
      Sigurohu që:
      <ul>
        <li>TV-të janë <b>ndezur</b> dhe në të njëjtin WiFi/rrjet me këtë PC</li>
        <li>Në Windows, kur pyet Firewall-i, ke zgjedhur <b>Allow</b> për Node.js (rrjet "Private")</li>
        <li>Në TV: Settings → General → External Device Manager → Device Connection Manager → Access Notification</li>
      </ul>
      <div style="margin-top:14px">Nëse prapë nuk shfaqen, përdor <b>Shto me IP</b>.</div>
    </div>`;
    return;
  }

  grid.innerHTML = state.tvs.map((tv) => {
    const st = tvStatus(tv);
    const thumb = tv.playback?.current?.thumb;
    return `<div class="tv-card ${tv.online ? '' : 'offline'} ${state.selected.has(tv.id) ? 'selected' : ''}" data-id="${esc(tv.id)}">
      <div class="tv-check" data-check="${esc(tv.id)}" title="Zgjidh">${icons.check}</div>
      <div class="tv-screen">
        ${thumb && tv.online ? `<img src="/thumbs/${esc(thumb)}" alt="">` : `<div class="idle">${icons.tv}<span>${tv.online ? 'Pa përmbajtje' : 'Offline'}</span></div>`}
        <span class="tv-badge"><i class="dot ${st.cls}"></i>${st.label}</span>
      </div>
      <div class="tv-stand"></div>
      <div class="tv-name" title="${esc(tv.name)}">${esc(tv.name)}</div>
      <div class="tv-sub">${esc(tv.model || tv.manufacturer || 'TV')} · ${esc(tv.ip)}</div>
      <div class="tv-state"><span class="txt" title="${esc(st.text)}">${esc(st.text)}</span></div>
    </div>`;
  }).join('');
  renderSelectionBar();
}

function renderSelectionBar() {
  const n = state.selected.size;
  $('#selectionBar').hidden = n === 0;
  $('#selectionCount').textContent = `${n} TV të zgjedhur`;
  $('#selectAllBtn').textContent = n && n === state.tvs.length ? 'Hiq zgjedhjen' : 'Zgjidh të gjitha';
}

$('#tvGrid').addEventListener('click', (e) => {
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
  else state.tvs.forEach((t) => state.selected.add(t.id));
  renderTvs();
};
$('#bulkClearBtn').onclick = () => { state.selected.clear(); renderTvs(); };
$('#bulkSendBtn').onclick = () => openDrawer([...state.selected]);
$('#bulkStopBtn').onclick = async () => {
  const r = await api('/api/broadcast', { method: 'POST', body: { tvIds: [...state.selected], action: 'stop' } }).catch((e) => toast(e.message, 'err'));
  if (r) toast('U ndalua në TV-të e zgjedhur', 'ok');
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
    toast(found > 0 ? `U gjetën ${found} TV të reja` : `Kërkimi përfundoi: ${r.tvs.length} TV`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
  state.scanning = false;
  renderTvs();
};

$('#manualBtn').onclick = () => { $('#manualIp').value = ''; $('#manualDialog').showModal(); };
$('#manualForm').addEventListener('submit', async (e) => {
  if (e.submitter?.value !== 'ok') return;
  const ip = $('#manualIp').value.trim();
  toast(`Duke u lidhur me ${ip}…`);
  try {
    const tv = await api('/api/tvs/manual', { method: 'POST', body: { address: ip } });
    toast(`U shtua: ${tv.name}`, 'ok');
    refreshTvs();
  } catch (err) { toast(err.message, 'err'); }
});

// ---------------- Drawer ----------------

function openDrawer(tvIds) {
  const tvs = tvIds.map((id) => state.tvs.find((t) => t.id === id)).filter(Boolean);
  if (!tvs.length) return;
  const single = tvs.length === 1 ? tvs[0] : null;
  const prev = single?.playback || single?.lastPlaylist;
  state.drawer = { tvIds, chosen: prev ? prev.items.filter((id) => state.media.some((m) => m.id === id)) : [] };

  $('#drawerName').value = single ? single.name : `${tvs.length} TV të zgjedhur`;
  $('#drawerName').readOnly = !single;
  $('#drawerMeta').textContent = single ? `${single.model || single.friendlyName} · ${single.ip}` : tvs.map((t) => t.name).join(', ');
  $('#optLoop').checked = prev ? prev.loop !== false : true;
  $('#optPhotoSec').value = prev?.photoSeconds || 10;
  $('#forgetBtn').hidden = !single;
  $('#volumeSection').hidden = !single || !single.canVolume;
  $('#volumeValue').textContent = '—';
  if (single?.canVolume && single.online) {
    api(`/api/tvs/${encodeURIComponent(single.id)}/volume`).then((r) => {
      if (r.level != null && !Number.isNaN(r.level)) { $('#volume').value = r.level; $('#volumeValue').textContent = r.level; }
    }).catch(() => {});
  }

  renderNowPlaying();
  renderPicker();
  $('#scrim').hidden = false;
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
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
  const tvs = state.drawer.tvIds.map((id) => state.tvs.find((t) => t.id === id)).filter(Boolean);
  const el = $('#nowPlaying');
  if (tvs.length !== 1) {
    const on = tvs.filter((t) => t.online).length;
    el.innerHTML = `<div class="np-text"><b>Dërgim në grup</b><span class="muted small">${on} nga ${tvs.length} online. E njëjta përmbajtje do të dërgohet te të gjithë.</span></div>`;
    return;
  }
  const tv = tvs[0];
  const st = tvStatus(tv);
  const thumb = tv.playback?.current?.thumb;
  el.innerHTML = `<div class="np-thumb" style="${thumb ? `background-image:url('/thumbs/${esc(thumb)}')` : ''}"></div>
    <div class="np-text">
      <span class="muted small"><i class="dot ${st.cls}"></i> ${esc(st.label)}</span>
      <b>${esc(tv.playback?.current?.name || (tv.online ? 'Asgjë nuk po luhet' : 'TV është offline'))}</b>
      ${tv.playback?.state === 'error' ? `<div class="err-text">${esc(tv.playback.error)}</div>` : ''}
    </div>`;
}

function renderPicker() {
  if (!state.drawer) return;
  const ready = state.media.filter((m) => m.status === 'ready');
  const chosen = state.drawer.chosen;
  $('#chosenCount').textContent = chosen.length ? `${chosen.length} të zgjedhura` : '';
  if (!ready.length) {
    $('#picker').innerHTML = '<div class="empty" style="padding:20px">Biblioteka është bosh. Ngarko video ose foto më poshtë.</div>';
    return;
  }
  $('#picker').innerHTML = ready.map((m) => {
    const i = chosen.indexOf(m.id);
    return `<div class="pick ${i >= 0 ? 'on' : ''}" data-id="${esc(m.id)}">
      <div class="thumb">${m.thumb ? `<img src="/thumbs/${esc(m.thumb)}" alt="" loading="lazy">` : icons.image}
        <span class="tag">${m.type === 'video' ? 'Video' : 'Foto'}</span>
        ${m.type === 'video' ? `<span class="dur">${fmtDur(m.duration)}</span>` : ''}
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
  if (!d.chosen.length) return toast('Zgjidh të paktën një video ose foto', 'err');
  const body = { mediaIds: d.chosen, loop: $('#optLoop').checked, photoSeconds: Number($('#optPhotoSec').value) || 10 };
  $('#playBtn').disabled = true;
  try {
    if (d.tvIds.length === 1) {
      await api(`/api/tvs/${encodeURIComponent(d.tvIds[0])}/play`, { method: 'POST', body });
      toast('U dërgua në TV ✅', 'ok');
    } else {
      const r = await api('/api/broadcast', { method: 'POST', body: { ...body, tvIds: d.tvIds } });
      const ok = r.results.filter((x) => x.ok).length;
      toast(`U dërgua në ${ok} nga ${r.results.length} TV`, ok === r.results.length ? 'ok' : 'err');
      for (const x of r.results.filter((y) => !y.ok)) {
        const tv = state.tvs.find((t) => t.id === x.id);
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
    toast('U ndalua', 'ok');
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

$('#drawerName').addEventListener('change', async (e) => {
  const id = state.drawer?.tvIds.length === 1 && state.drawer.tvIds[0];
  if (!id) return;
  await api(`/api/tvs/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name: e.target.value } }).catch((err) => toast(err.message, 'err'));
  refreshTvs();
});

$('#forgetBtn').onclick = async () => {
  const id = state.drawer?.tvIds[0];
  if (!id || !confirm('Ta heq këtë TV nga lista? (Do të rishfaqet në kërkimin e ardhshëm nëse është online.)')) return;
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
    grid.innerHTML = `<div class="empty">${state.media.length ? 'Asnjë skedar në këtë kategori.' : 'Ende nuk ke ngarkuar asnjë video ose foto.'}</div>`;
    return;
  }
  grid.innerHTML = list.map((m) => {
    let overlay = '';
    if (m.status === 'processing') overlay = `<div class="overlay"><div class="spinner"></div>${m.converting ? 'Duke konvertuar për TV…' : 'Duke përpunuar…'}</div>`;
    if (m.status === 'error') overlay = `<div class="overlay" style="color:var(--err)">Gabim: ${esc(m.error)}</div>`;
    return `<div class="media-card">
      <div class="thumb">${m.thumb ? `<img src="/thumbs/${esc(m.thumb)}" alt="" loading="lazy">` : icons.image}
        <span class="tag">${m.type === 'video' ? 'Video' : 'Foto'}</span>
        ${m.type === 'video' && m.duration ? `<span class="dur">${fmtDur(m.duration)}</span>` : ''}
        ${overlay}
      </div>
      <div class="media-info">
        <span class="nm" title="${esc(m.name)}">${esc(m.name)}</span>
        <button data-del="${esc(m.id)}" title="Fshi">${icons.trash}</button>
      </div>
    </div>`;
  }).join('');
}

$('#mediaGrid').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const m = state.media.find((x) => x.id === b.dataset.del);
  if (!confirm(`Ta fshish "${m?.name}"?`)) return;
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
  if (!files.length) return toast('Zgjidh skedarë video ose foto', 'err');
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  const bar = $('#uploadProgress');
  bar.hidden = false;
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/media');
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.firstElementChild.style.width = `${(e.loaded / e.total) * 100}%`; };
  xhr.onload = () => {
    bar.hidden = true;
    bar.firstElementChild.style.width = '0';
    try {
      const r = JSON.parse(xhr.responseText);
      if (r.added?.length) toast(`U ngarkuan ${r.added.length} skedarë`, 'ok');
      (r.errors || []).forEach((m) => toast(m, 'err'));
      if (r.error) toast(r.error, 'err');
    } catch { toast('Ngarkimi dështoi', 'err'); }
    refreshMedia();
  };
  xhr.onerror = () => { bar.hidden = true; toast('Ngarkimi dështoi', 'err'); };
  xhr.send(fd);
}

$('#fileInput').addEventListener('change', (e) => { uploadFiles(e.target.files); e.target.value = ''; });
const dz = $('#dropzone');
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', (e) => uploadFiles(e.dataTransfer.files));

// ---------------- Rifreskimi ----------------

async function refreshTvs() {
  try {
    const r = await api('/api/tvs');
    state.tvs = r.tvs;
    if (!state.scanning || !r.scanning) state.scanning = r.scanning;
    for (const id of [...state.selected]) if (!state.tvs.some((t) => t.id === id)) state.selected.delete(id);
    renderTvs();
    renderNowPlaying();
  } catch {}
}

let lastMediaSig = '';
async function refreshMedia() {
  try {
    state.media = await api('/api/media');
    const sig = JSON.stringify(state.media.map((m) => [m.id, m.status, m.converting, m.name]));
    if (sig !== lastMediaSig) {
      lastMediaSig = sig;
      renderMedia();
      renderPicker();
    }
  } catch {}
}

async function init() {
  try {
    const info = await api('/api/info');
    const addr = info.addresses[0] ? `http://${info.addresses[0]}:${info.port}` : '';
    $('#serverInfo').textContent = `${addr ? `Nga telefoni: ${addr}` : 'Serveri aktiv'}${info.ffmpeg ? '' : ' · ⚠ FFmpeg mungon'}`;
  } catch {
    $('#serverInfo').textContent = 'Serveri nuk përgjigjet';
  }
  await Promise.all([refreshTvs(), refreshMedia()]);
  setInterval(refreshTvs, 2500);
  setInterval(() => {
    if (state.media.some((m) => m.status === 'processing') || document.hasFocus()) refreshMedia();
  }, 3000);
}
init();
