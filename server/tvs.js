// Menaxhimi i TV-ve: zbulimi, statusi online/offline dhe motori i luajtjes (playlist, loop).
const dgram = require('dgram');
const { db, save } = require('./store');
const ssdp = require('./ssdp');
const dlna = require('./dlna');
const cast = require('./cast');

// Çdo TV ka "drejtuesin" e vet: DLNA (Samsung etj.) ose Google Cast (Chromecast, Google TV).
const drv = (tv) => (tv.kind === 'cast' ? cast : dlna);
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
  return String(n).replace(/^\[TV\]\s*/i, '').trim() || 'TV';
}

async function scan() {
  if (scanning) return;
  scanning = true;
  try {
    const [results, casts] = await Promise.all([ssdp.search({ timeoutMs: 4000 }), cast.search({ timeoutMs: 3500 }).catch(() => [])]);
    const dlnaIps = new Set();
    await Promise.all(results.map(async (r) => {
      try { const tv = upsert(await ssdp.describe(r.location)); dlnaIps.add(tv.ip); } catch { /* jo media renderer */ }
    }));
    // Një TV që pranon edhe DLNA edhe Cast shtohet vetëm një herë (DLNA ka përparësi, s'ka logo Cast).
    for (const c of casts) {
      if (dlnaIps.has(c.ip) || db.tvs.some((t) => t.kind !== 'cast' && t.ip === c.ip)) continue;
      upsert(c);
    }
  } finally {
    scanning = false;
  }
}

/** Shto TV me IP (kur zbulimi automatik bllokohet nga firewall/router). */
async function addManual(input) {
  const raw = String(input).trim();
  // "cast://IP[:port]" = vetëm Google Cast (p.sh. kur TV-ja ka edhe DLNA, por do Cast).
  const forced = raw.match(/^cast:\/\/([^:/]+)(?::(\d+))?/i);
  if (forced) return upsert(await cast.describe(forced[1], Number(forced[2]) || 8009));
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
  // Pa DLNA: provo Google Cast (porti 8009, ose porti i dhënë).
  if (!/^https?:\/\//i.test(raw)) {
    const [host, port] = raw.split(':');
    try { return upsert(await cast.describe(host, Number(port) || 8009)); } catch (e) { lastErr = e; }
  }
  throw new AppError('tv_not_reachable', { addr: raw, detail: lastErr?.message || '' });
}

/** Kur TV kthehet online (u ndez sërish), rifillon automatikisht përmbajtjen e fundit. */
// Kur programi është i kyçur (bllokuar nga Hegart Media Hub), asnjë TV nuk luan.
let locked = false;

function setOnline(tv, online) {
  const r = rt(tv.id);
  const cameBack = online && !r.online;
  r.online = online;
  if (!cameBack || locked) return;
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
      if (!locked && !rt(tv.id).playback && tv.active) playList(tv.id, items, { loop, photoSeconds }).catch(() => {});
    }, 4000);
  }
}

async function healthCheck() {
  await Promise.all(db.tvs.map(async (tv) => {
    try {
      const ok = tv.kind === 'cast' ? await cast.reachable(tv.ip, tv.castPort || 8009)
        : (await fetch(tv.location, { signal: AbortSignal.timeout(3000) })).ok;
      setOnline(tv, ok);
      if (ok) tv.lastSeen = Date.now();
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
  if (locked) throw new AppError('hub_locked');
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
  const m = db.media.find((x) => x.id === pb.items[index]);
  if (!m) return advance(tv, pb);
  pb.index = index;
  pb.state = 'loading';
  pb.seenPlaying = false;
  pb.itemStartedAt = Date.now();
  try {
    // Te Cast nuk ndalim mes elementeve (ndryshe aplikacioni mbyllet dhe del logoja çdo herë).
    if (tv.kind !== 'cast') { try { await dlna.stop(tv); } catch {} }
    await drv(tv).load(tv, m, await mediaUrl(tv, m));
    await drv(tv).play(tv);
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
    try { state = await drv(tv).transportState(tv); } catch { state = 'UNKNOWN'; }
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
  await drv(tv).stop(tv);
}

async function setVolume(tvId, level) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) throw new AppError('tv_not_found');
  await drv(tv).setVolume(tv, level);
  rt(tvId).volume = level;
}

async function refreshVolume(tvId) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) return null;
  try { rt(tvId).volume = await drv(tv).getVolume(tv); } catch {}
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
      canVolume: tv.kind === 'cast' || !!tv.rendering,
      kind: tv.kind || 'dlna',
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

/** Kyç/zhkyç luajtjen. Gjatë kyçjes TV-të ndalen; "active" mbetet që pas zhkyçjes të vazhdojnë vetë. */
function setLocked(on) {
  if (on === locked) return;
  locked = on;
  for (const tv of db.tvs) {
    if (on) {
      stopEngine(tv.id);
      if (rt(tv.id).online) Promise.resolve().then(() => drv(tv).stop(tv)).catch(() => {});
    } else if (tv.active && tv.lastPlaylist && rt(tv.id).online) {
      const { items, loop, photoSeconds } = tv.lastPlaylist;
      playList(tv.id, items, { loop, photoSeconds }).catch(() => {});
    }
  }
}

function start() {
  scan().catch(() => {});
  setInterval(() => scan().catch(() => {}), 60000);
  setInterval(() => healthCheck().catch(() => {}), 15000);
  setTimeout(() => healthCheck().catch(() => {}), 5000);
}

module.exports = { start, setLocked, isLocked: () => locked, scan, addManual, list, playList, stop, setVolume, refreshVolume, rename, forget, isScanning: () => scanning, PORT };
