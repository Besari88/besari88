// Menaxhimi i TV-ve: zbulimi, statusi online/offline dhe motori i luajtjes (playlist, loop).
const dgram = require('dgram');
const { db, save } = require('./store');
const ssdp = require('./ssdp');
const dlna = require('./dlna');
const { AppError } = require('./i18n');

const PORT = Number(process.env.PORT) || 8080;
const runtime = new Map(); // id -> { online, playback }
let scanning = false;

function rt(id) {
  if (!runtime.has(id)) runtime.set(id, { online: false, playback: null, volume: null });
  return runtime.get(id);
}

/** IP-ja e këtij PC-je që TV-ja e arrin (e rëndësishme kur PC ka disa rrjete). */
function localIpFor(remoteIp) {
  if (process.env.HOST_IP) return Promise.resolve(process.env.HOST_IP);
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    s.connect(9, remoteIp, () => {
      const addr = s.address().address;
      s.close();
      resolve(addr);
    });
    s.on('error', () => { try { s.close(); } catch {} resolve('127.0.0.1'); });
  });
}

function upsert(info) {
  let tv = db.tvs.find((t) => t.id === info.id);
  if (!tv) {
    tv = { ...info, name: cleanName(info.friendlyName), addedAt: Date.now() };
    db.tvs.push(tv);
  } else {
    Object.assign(tv, { ...info, name: tv.name });
  }
  tv.lastSeen = Date.now();
  setOnline(tv, true);
  save();
  return tv;
}

function cleanName(n) {
  return String(n).replace(/^\[TV\]\s*/i, '').trim() || 'Samsung TV';
}

async function scan() {
  if (scanning) return;
  scanning = true;
  try {
    const results = await ssdp.search({ timeoutMs: 4000 });
    await Promise.all(results.map(async (r) => {
      try { upsert(await ssdp.describe(r.location)); } catch { /* jo media renderer */ }
    }));
  } finally {
    scanning = false;
  }
}

/** Shto TV me IP (kur zbulimi automatik bllokohet nga firewall/router). */
async function addManual(input) {
  const raw = String(input).trim();
  const candidates = [];
  if (/^https?:\/\//i.test(raw)) candidates.push(raw);
  else {
    const [host, port] = raw.split(':');
    if (port) candidates.push(`http://${host}:${port}/dmr`, `http://${host}:${port}/description.xml`);
    // Porti standard i Samsung DMR është 9197.
    candidates.push(`http://${host}:9197/dmr`);
    const found = await ssdp.search({ timeoutMs: 2500, target: host });
    candidates.unshift(...found.map((f) => f.location));
  }
  let lastErr;
  for (const loc of candidates) {
    try { return upsert(await ssdp.describe(loc)); } catch (e) { lastErr = e; }
  }
  throw new AppError('tv_not_reachable', { addr: raw, detail: lastErr?.message || '' });
}

/** Kur TV kthehet online (u ndez sërish), rifillon automatikisht përmbajtjen e fundit. */
function setOnline(tv, online) {
  const r = rt(tv.id);
  const cameBack = online && !r.online;
  r.online = online;
  if (!cameBack) return;
  if (r.playback && r.playback.state !== 'finished') {
    const pb = r.playback;
    pb.failures = 0;
    // TV-ja ka nevojë për pak kohë pasi ndizet para se të pranojë media.
    clearTimeout(pb.timer);
    pb.timer = setTimeout(() => playIndex(tv, pb, pb.index), 4000);
  } else if (!r.playback && tv.active && tv.lastPlaylist) {
    // P.sh. pas rinisjes së serverit/PC-së: vazhdo playlist-ën e fundit.
    const { items, loop, photoSeconds } = tv.lastPlaylist;
    setTimeout(() => {
      if (!rt(tv.id).playback && tv.active) playList(tv.id, items, { loop, photoSeconds }).catch(() => {});
    }, 4000);
  }
}

async function healthCheck() {
  await Promise.all(db.tvs.map(async (tv) => {
    try {
      const res = await fetch(tv.location, { signal: AbortSignal.timeout(3000) });
      setOnline(tv, res.ok);
      if (res.ok) tv.lastSeen = Date.now();
    } catch {
      setOnline(tv, false);
    }
  }));
}

// ---------------- Motori i luajtjes ----------------

async function mediaUrl(tv, m) {
  const ip = await localIpFor(tv.ip);
  return `http://${ip}:${PORT}/media/${encodeURIComponent(m.file)}`;
}

/**
 * Nis luajtjen e një liste (video/foto) në TV.
 * opts: { loop: bool, photoSeconds: number }
 */
async function playList(tvId, mediaIds, opts = {}) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) throw new AppError('tv_not_found');
  const items = mediaIds.map((id) => db.media.find((m) => m.id === id)).filter((m) => m && m.status === 'ready');
  if (!items.length) throw new AppError('select_media');

  stopEngine(tvId);
  const pb = {
    token: Symbol('pb'),
    items: items.map((m) => m.id),
    index: 0,
    loop: opts.loop !== false,
    photoSeconds: Math.max(3, Number(opts.photoSeconds) || 10),
    state: 'starting',
    error: null,
    startedAt: Date.now(),
    timer: null,
  };
  rt(tvId).playback = pb;
  tv.lastPlaylist = { items: pb.items, loop: pb.loop, photoSeconds: pb.photoSeconds };
  tv.active = true;
  save();
  await playIndex(tv, pb, 0, true);
}

async function playIndex(tv, pb, index, throwErrors = false) {
  if (rt(tv.id).playback !== pb) return;
  clearTimeout(pb.timer);
  // Hiq nga playlist-a mediat që janë fshirë nga biblioteka.
  const before = pb.items.length;
  pb.items = pb.items.filter((id) => db.media.some((x) => x.id === id && x.status === 'ready'));
  if (!pb.items.length) {
    // Asgjë për të luajtur (p.sh. biblioteka u zbraz): ndalo, mos provo pafundësisht.
    stopEngine(tv.id);
    tv.active = false;
    tv.lastPlaylist = null;
    save();
    return;
  }
  if (pb.items.length !== before) {
    index = Math.min(index, pb.items.length - 1);
    tv.lastPlaylist = { items: pb.items, loop: pb.loop, photoSeconds: pb.photoSeconds };
    save();
  }
  const m = db.media.find((x) => x.id === pb.items[index]);
  pb.index = index;
  pb.state = 'loading';
  pb.seenPlaying = false;
  pb.itemStartedAt = Date.now();
  try {
    try { await dlna.stop(tv); } catch {}
    await dlna.load(tv, m, await mediaUrl(tv, m));
    await dlna.play(tv);
    if (rt(tv.id).playback !== pb) return;
    pb.state = 'playing';
    pb.error = null;
    pb.failures = 0;
  } catch (e) {
    pb.state = 'error';
    pb.error = e.message;
    pb.failures = (pb.failures || 0) + 1;
    if (throwErrors) throw e;
    // Provo sërish pas pak (p.sh. TV u fik përkohësisht).
    pb.timer = setTimeout(() => playIndex(tv, pb, index), Math.min(60000, 5000 * pb.failures));
    return;
  }
  schedule(tv, pb, m);
}

function schedule(tv, pb, m) {
  if (m.type === 'image') {
    // Një foto e vetme qëndron në ekran pa u ridërguar.
    if (pb.items.length === 1) return;
    pb.timer = setTimeout(() => advance(tv, pb), pb.photoSeconds * 1000);
    return;
  }
  // Për video: kontrollojmë gjendjen e TV-së derisa video të mbarojë.
  const poll = async () => {
    if (rt(tv.id).playback !== pb) return;
    let state;
    try { state = await dlna.transportState(tv); } catch { state = 'UNKNOWN'; }
    if (rt(tv.id).playback !== pb) return;
    if (state === 'PLAYING') pb.seenPlaying = true;
    const elapsed = (Date.now() - pb.itemStartedAt) / 1000;
    const ended = (state === 'STOPPED' || state === 'NO_MEDIA_PRESENT') &&
      (pb.seenPlaying || elapsed > Math.max(15, (m.duration || 0) + 5));
    if (ended) return advance(tv, pb);
    pb.timer = setTimeout(poll, 2000);
  };
  pb.timer = setTimeout(poll, 3000);
}

function advance(tv, pb) {
  if (rt(tv.id).playback !== pb) return;
  let next = pb.index + 1;
  if (next >= pb.items.length) {
    if (!pb.loop) { pb.state = 'finished'; return; }
    next = 0;
  }
  playIndex(tv, pb, next);
}

function stopEngine(tvId) {
  const r = rt(tvId);
  if (r.playback) clearTimeout(r.playback.timer);
  r.playback = null;
}

async function stop(tvId) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) throw new AppError('tv_not_found');
  stopEngine(tvId);
  tv.active = false;
  save();
  await dlna.stop(tv);
}

async function setVolume(tvId, level) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) throw new AppError('tv_not_found');
  await dlna.setVolume(tv, level);
  rt(tvId).volume = level;
}

async function refreshVolume(tvId) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) return null;
  try { rt(tvId).volume = await dlna.getVolume(tv); } catch {}
  return rt(tvId).volume;
}

function list() {
  return db.tvs.map((tv) => {
    const r = rt(tv.id);
    const pb = r.playback;
    const current = pb ? db.media.find((m) => m.id === pb.items[pb.index]) : null;
    return {
      id: tv.id,
      name: tv.name,
      friendlyName: tv.friendlyName,
      model: tv.model,
      manufacturer: tv.manufacturer,
      ip: tv.ip,
      online: r.online,
      lastSeen: tv.lastSeen,
      canVolume: !!tv.rendering,
      volume: r.volume,
      lastPlaylist: tv.lastPlaylist || null,
      playback: pb ? {
        state: pb.state,
        error: pb.error,
        items: pb.items,
        index: pb.index,
        loop: pb.loop,
        photoSeconds: pb.photoSeconds,
        current: current ? { id: current.id, name: current.name, type: current.type, thumb: current.thumb } : null,
      } : null,
    };
  });
}

function rename(id, name) {
  const tv = db.tvs.find((t) => t.id === id);
  if (!tv) throw new AppError('tv_not_found');
  tv.name = String(name).trim().slice(0, 60) || tv.name;
  save();
}

function forget(id) {
  stopEngine(id);
  runtime.delete(id);
  const i = db.tvs.findIndex((t) => t.id === id);
  if (i >= 0) db.tvs.splice(i, 1);
  save();
}

function start() {
  scan().catch(() => {});
  setInterval(() => scan().catch(() => {}), 60000);
  setInterval(() => healthCheck().catch(() => {}), 15000);
  setTimeout(() => healthCheck().catch(() => {}), 5000);
}

/** Diagnostikë e detajuar për një TV (tekst), që përdoruesi ta dërgojë kur diçka nuk punon. */
async function diagnose(tvId) {
  const out = [];
  const line = (...a) => out.push(a.join(' '));
  const cut = (t, n = 1500) => (String(t).length > n ? String(t).slice(0, n) + ' …' : String(t));
  line('TV Media Hub', require('../package.json').version, '·', new Date().toISOString());
  const list = tvId ? db.tvs.filter((t) => t.id === tvId) : db.tvs;
  if (!list.length) { line('Asnjë TV.'); return out.join('\n'); }
  for (const tv of list) {
    line('\n==================', tv.name, '·', tv.model, '·', tv.ip);
    line('location:', tv.location);
    try {
      const info = await ssdp.describe(tv.location);
      Object.assign(tv, { avTransport: info.avTransport, rendering: info.rendering, connection: info.connection });
      line('AVTransport:', JSON.stringify(info.avTransport));
      line('ConnectionManager:', JSON.stringify(info.connection));
    } catch (e) { line('describe GABIM:', e.message); }
    try { line('\n--- description.xml ---\n' + cut(await ssdp.fetchText(tv.location), 2500)); } catch (e) { line('description GABIM', e.message); }
    if (tv.connection) {
      try {
        const r = await dlna.soap(tv.connection, 'GetProtocolInfo', {});
        line('\n--- GetProtocolInfo Sink ---\n' + cut(String(r.Sink || '').split(',').filter((x) => /image|video\/mp4/.test(x)).join('\n'), 3000));
      } catch (e) { line('GetProtocolInfo GABIM:', e.message); }
    }
    line('\n--- GetTransportInfo me stile të ndryshme header-ash ---');
    for (const hs of dlna.HEADER_STYLES) for (const st of ['std', 'plain']) {
      try { const r = await dlna.soapRaw(tv.avTransport, 'GetTransportInfo', { InstanceID: 0 }, st, hs); line(`[${hs}/${st}] HTTP ${r.status}`); }
      catch (e) { line(`[${hs}/${st}] GABIM:`, e.message); }
    }
    for (const a of ['GetTransportInfo', 'GetMediaInfo', 'GetCurrentTransportActions']) {
      try { const r = await dlna.soapRaw(tv.avTransport, a, { InstanceID: 0 }); line(`\n${a}: HTTP ${r.status}\n${cut(r.text, 800)}`); }
      catch (e) { line(a, 'GABIM:', e.message); }
    }
    const m = db.media.find((x) => x.status === 'ready' && x.type === 'image') || db.media.find((x) => x.status === 'ready');
    if (!m) { line('\nNuk ka media "ready" për testim.'); continue; }
    const url = await mediaUrl(tv, m);
    line('\nMedia për test:', m.name, m.type, m.mime, m.size, 'bytes');
    line('URL:', url);
    try {
      const h = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
      line('HEAD nga PC:', h.status, h.headers.get('content-type'), h.headers.get('content-length'));
    } catch (e) { line('HEAD nga PC GABIM:', e.message); }
    try { const r = await dlna.soapRaw(tv.avTransport, 'Stop', { InstanceID: 0 }); line('Stop: HTTP', r.status); } catch (e) { line('Stop GABIM', e.message); }
    for (const v of dlna.VARIANTS) {
      const [mode, style] = v.split('/');
      try {
        const r = await dlna.soapRaw(tv.avTransport, 'SetAVTransportURI', { InstanceID: 0, CurrentURI: url, CurrentURIMetaData: dlna.didl(m, url, mode) }, style);
        line(`\nSetAVTransportURI [${v}]: HTTP ${r.status}`);
        if (!r.ok) line(cut(r.text, 600));
      } catch (e) { line(`SetAVTransportURI [${v}] GABIM:`, e.message); }
    }
    // Rikthe atë që po luhej para testit.
    const pb = rt(tv.id).playback;
    if (pb) playIndex(tv, pb, pb.index).catch(() => {});
  }
  save();
  return out.join('\n');
}

module.exports = { diagnose, start, scan, addManual, list, playList, stop, setVolume, refreshVolume, rename, forget, isScanning: () => scanning, PORT };
