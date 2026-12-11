// Menaxhimi i TV-ve: zbulimi, statusi online/offline dhe motori i luajtjes (playlist, loop).
const dgram = require('dgram');
const { db, save } = require('./store');
const ssdp = require('./ssdp');
const dlna = require('./dlna');
const cast = require('./cast');

// Çdo TV ka "drejtuesin" e vet: DLNA (Samsung etj.) ose Google Cast (Chromecast, Google TV).
const drv = (tv) => (tv.kind === 'cast' ? cast : dlna);
const { AppError } = require('./i18n');
const sched = require('./schedule');
const { execFile } = require('child_process');

// TV-të që përdoruesi i ka hequr: kërkimi automatik i anashkalon derisa të rikthehen.
if (!Array.isArray(db.hiddenTvs)) db.hiddenTvs = [];
const isHidden = (id) => db.hiddenTvs.some((h) => h.id === id);

const PORT = Number(process.env.PORT) || 8080;
const runtime = new Map(); // id -> { online, playback }
let scanning = false;

function rt(id) {
  if (!runtime.has(id)) runtime.set(id, { online: false, playback: null, volume: null, misses: 0 });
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

function upsert(info, { manual = false } = {}) {
  if (isHidden(info.id)) {
    if (!manual) return null;
    db.hiddenTvs = db.hiddenTvs.filter((h) => h.id !== info.id); // e shtoi vetë me IP: rikthehet
  }
  let tv = db.tvs.find((t) => t.id === info.id);
  if (!tv) {
    // E njëjta pajisje me ID tjetër (p.sh. Samsung që lajmëron dy shërbime) nuk shtohet dy herë.
    const twin = db.tvs.find((t) => t.ip === info.ip && (t.kind || 'dlna') === (info.kind || 'dlna') && rt(t.id).online);
    if (twin && !manual) return twin;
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
    // Njëra pas tjetrës: kështu kontrolli për dyfishime sheh pajisjet e shtuara pak më parë.
    for (const r of results) {
      try {
        const tv = upsert(await ssdp.describe(r.location));
        if (tv) dlnaIps.add(tv.ip);
      } catch (e) {
        // Pajisje vetëm-audio që ishte shtuar nga versionet e vjetra: hiqet nga lista.
        if (e.notVisual) removeTv(e.deviceId);
      }
    }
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
  if (forced) return upsert(await cast.describe(forced[1], Number(forced[2]) || 8009), { manual: true });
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
    try { return upsert(await ssdp.describe(loc), { manual: true }); } catch (e) {
      if (e.notVisual) throw new AppError('tv_audio_only', { name: e.friendlyName || raw });
      lastErr = e;
    }
  }
  // Pa DLNA: provo Google Cast (porti 8009, ose porti i dhënë).
  if (!/^https?:\/\//i.test(raw)) {
    const [host, port] = raw.split(':');
    try { return upsert(await cast.describe(host, Number(port) || 8009), { manual: true }); } catch (e) { lastErr = e; }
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
  if (!cameBack) return;
  learnMac(tv);
  if (locked) return;
  if (r.playback && r.playback.state !== 'finished' && r.playback.state !== 'waiting') {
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

// TV-të në Wi-Fi ndonjëherë vonojnë një përgjigje: një kontroll i dështuar s'do të thotë që u fik.
// Pa këtë, "kthimi online" fals e niste përmbajtjen nga e para çdo herë.
const OFFLINE_AFTER = Number(process.env.TVMH_OFFLINE_AFTER) || 3;

async function healthCheck() {
  await Promise.all(db.tvs.map(async (tv) => {
    let ok = false;
    try {
      ok = tv.kind === 'cast' ? await cast.reachable(tv.ip, tv.castPort || 8009)
        : (await fetch(tv.location, { signal: AbortSignal.timeout(5000) })).ok;
    } catch { /* s'u përgjigj */ }
    const r = rt(tv.id);
    if (ok) {
      r.misses = 0;
      tv.lastSeen = Date.now();
      setOnline(tv, true);
    } else if (++r.misses >= OFFLINE_AFTER || !r.online) {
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
  const first = nextActive(tv, pb, 0, true);
  if (first < 0) return wait(tv, pb); // asgjë në orar tani: pret pa gabim
  await playIndex(tv, pb, first, true);
}

// ---------------- Oraret ----------------

const CHECK_MS = Number(process.env.TVMH_SCHEDULE_CHECK_MS) || 30000;
const mediaById = (id) => db.media.find((x) => x.id === id);
const tvOpen = (tv) => sched.isOpen(tv.hours || null);
/** Elementet e playlist-ës që mund të shfaqen tani (TV në orar + elementi në orarin e vet). */
const activeIdx = (tv, pb) => (tvOpen(tv)
  ? pb.items.map((id, i) => [mediaById(id), i]).filter(([m]) => m && m.status === 'ready' && sched.isOpen(m.schedule)).map(([, i]) => i)
  : []);

/**
 * Indeksi i elementit të radhës që është në orar, duke nisur nga `from` (përfshirë kur inclusive).
 * -1 = asgjë tani; -2 = playlist-a mbaroi (pa loop).
 */
function nextActive(tv, pb, from, inclusive = false) {
  const act = new Set(activeIdx(tv, pb));
  if (!act.size) return -1;
  const n = pb.items.length;
  for (let k = inclusive ? 0 : 1; k <= n; k++) {
    const raw = from + k;
    if (raw >= n && !pb.loop) return -2;
    const i = raw % n;
    if (act.has(i)) return i;
  }
  return -1;
}

/** A ka ende të paktën një element të playlist-ës në bibliotekë? */
const playable = (pb) => pb.items.some((id) => mediaById(id));

/** Të gjitha mediat e playlist-ës u fshinë: ndal motorin dhe TV-në (pa riprovuar pafundësisht). */
function emptied(tv, pb) {
  if (rt(tv.id).playback !== pb) return;
  stopEngine(tv.id);
  tv.active = false;
  tv.lastPlaylist = null;
  save();
  Promise.resolve().then(() => drv(tv).stop(tv)).catch(() => {});
}

/** Asgjë në orar: ndal TV-në dhe kontrollo sërish pas pak. */
function wait(tv, pb) {
  if (rt(tv.id).playback !== pb) return;
  if (!playable(pb)) return emptied(tv, pb);
  clearTimeout(pb.timer);
  if (pb.state !== 'waiting') {
    pb.state = 'waiting';
    pb.error = null;
    pb.index = -1;
    Promise.resolve().then(() => drv(tv).stop(tv)).catch(() => {});
  }
  pb.timer = setTimeout(() => {
    if (!playable(pb)) return emptied(tv, pb);
    const i = nextActive(tv, pb, 0, true);
    if (i >= 0) playIndex(tv, pb, i);
    else wait(tv, pb);
  }, CHECK_MS);
}

/** Gabimi teknik i TV-së → çelës mesazhi i kuptueshëm (i përkthyer te paneli: err.<çelësi>). */
function explain(e) {
  const m = String(e?.message || e || '');
  if (e?.key) return e.key; // p.sh. tv_blocked nga dlna.load
  if (/HTTP 501/.test(m)) return 'tv_refused';
  if (/HTTP 40[13]|\b(701|703|704)\b/.test(m)) return 'tv_denied';
  if (/\b716\b|HTTP 404|Resource not found|LOAD_FAILED/i.test(m)) return 'tv_cant_fetch';
  if (/\b714\b|HTTP 415|Illegal MIME|unsupported/i.test(m)) return 'tv_format';
  if (/timeout|aborted|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|fetch failed|connection closed|socket/i.test(m)) return 'tv_no_answer';
  if (/HTTP 5\d\d/.test(m)) return 'tv_busy';
  return 'tv_other';
}

async function playIndex(tv, pb, index, throwErrors = false) {
  if (rt(tv.id).playback !== pb) return;
  clearTimeout(pb.timer);
  if (!playable(pb)) return emptied(tv, pb);
  const m = mediaById(pb.items[index]);
  // Elementi u fshi: kalo te i radhës asinkronisht (pa rekursion playIndex ↔ advance).
  if (!m) { pb.timer = setTimeout(() => advance(tv, pb), 0); return; }
  // Elementi doli nga orari (p.sh. TV u rindez më vonë): kalo te i radhës që është në orar.
  if (!activeIdx(tv, pb).includes(index)) {
    const i = nextActive(tv, pb, index, true);
    if (i < 0) return i === -2 ? finish(pb) : wait(tv, pb);
    if (i !== index) return playIndex(tv, pb, i, throwErrors);
  }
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
    pb.errorKey = explain(e);
    pb.failures = (pb.failures || 0) + 1;
    if (throwErrors) throw new AppError(pb.errorKey, { detail: e.message });
    // Provo sërish pas pak (p.sh. TV u fik përkohësisht). TV që e bllokon PC-në: rrallë, çdo 5 min.
    const delay = pb.errorKey === 'tv_blocked' ? 5 * 60000 : Math.min(60000, 5000 * pb.failures);
    pb.timer = setTimeout(() => playIndex(tv, pb, index), delay);
    return;
  }
  schedule(tv, pb, m);
}

function schedule(tv, pb, m) {
  if (m.type === 'image') {
    const act = activeIdx(tv, pb);
    if (act.length === 1 && act[0] === pb.index) {
      // E vetmja foto në orar qëndron në ekran pa u ridërguar; kontrollojmë herë pas here
      // nëse ka ndryshuar orari (hyn një foto tjetër ose kjo del nga orari).
      hold(tv, pb);
      return;
    }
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

// "Mbaje zgjuar": foto e vetme ridërgohet herë pas here, që TV të mos e kalojë në mbrojtës ekrani.
const REFRESH_MS = Number(process.env.TVMH_KEEPAWAKE_REFRESH_MS) || 15 * 60000;

function hold(tv, pb) {
  const since = Date.now();
  const check = () => {
    if (rt(tv.id).playback !== pb) return;
    const act = activeIdx(tv, pb);
    if (act.length !== 1 || act[0] !== pb.index) return advance(tv, pb);
    if (tv.wake && Date.now() - since >= REFRESH_MS) return playIndex(tv, pb, pb.index);
    pb.timer = setTimeout(check, CHECK_MS);
  };
  pb.timer = setTimeout(check, CHECK_MS);
}

function finish(pb) { pb.state = 'finished'; }

function advance(tv, pb) {
  if (rt(tv.id).playback !== pb) return;
  if (!playable(pb)) return emptied(tv, pb);
  const next = nextActive(tv, pb, pb.index);
  if (next === -2) return finish(pb);
  if (next < 0) return wait(tv, pb);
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
      hours: tv.hours || null,
      group: tv.group || '',
      open: tvOpen(tv),
      wake: !!tv.wake,
      mac: tv.mac || '',
      playback: pb ? {
        state: pb.state,
        error: pb.error,
        errorKey: pb.errorKey || null,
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

function removeTv(id) {
  const i = db.tvs.findIndex((t) => t.id === id);
  if (i < 0) return null;
  stopEngine(id);
  runtime.delete(id);
  const [tv] = db.tvs.splice(i, 1);
  save();
  return tv;
}

/** Heq TV-në dhe e mban mend, që kërkimi automatik të mos e shtojë sërish. */
function forget(id) {
  const tv = removeTv(id);
  if (!tv || isHidden(id)) return;
  db.hiddenTvs.push({ id, name: tv.name, model: tv.model || '', ip: tv.ip, kind: tv.kind || 'dlna', location: tv.location, hiddenAt: Date.now() });
  save();
}

function hidden() {
  return db.hiddenTvs.map(({ id, name, model, ip, kind, hiddenAt }) => ({ id, name, model, ip, kind, hiddenAt }));
}

/** Rikthen një TV të fshehur; shtohet në listë sapo kërkimi e gjen. */
async function restore(id) {
  const h = db.hiddenTvs.find((x) => x.id === id);
  if (!h) throw new AppError('tv_not_found');
  db.hiddenTvs = db.hiddenTvs.filter((x) => x.id !== id);
  save();
  try {
    if (h.kind === 'cast') upsert(await cast.describe(h.ip, 8009));
    else if (h.location) upsert(await ssdp.describe(h.location));
  } catch { /* offline tani: do të shfaqet në kërkimin e ardhshëm */ }
}

/** Cilësimet e TV-së: orari i punës, "mbaje zgjuar" dhe MAC (për ta zgjuar nga rrjeti). */
function configure(id, body = {}) {
  const tv = db.tvs.find((t) => t.id === id);
  if (!tv) throw new AppError('tv_not_found');
  if ('name' in body) tv.name = String(body.name).trim().slice(0, 60) || tv.name;
  if ('hours' in body) tv.hours = sched.clean(body.hours);
  if ('group' in body) tv.group = String(body.group || '').trim().slice(0, 40);
  if ('wake' in body) tv.wake = !!body.wake;
  if ('mac' in body) {
    const mac = normMac(body.mac);
    if (body.mac && !mac) throw new AppError('bad_mac');
    tv.mac = mac;
  }
  save();
  // Ndryshimi i orarit zbatohet menjëherë.
  const pb = rt(id).playback;
  if (pb && pb.state !== 'finished') {
    const i = nextActive(tv, pb, Math.max(0, pb.index), true);
    if (i < 0) wait(tv, pb);
    else if (pb.state === 'waiting' || i !== pb.index) playIndex(tv, pb, i);
  }
}

/** Kur ndryshon orari i një fotoje/videoje, playlist-at që e përmbajnë rivlerësohen. */
function mediaChanged(mediaId) {
  for (const tv of db.tvs) {
    const pb = rt(tv.id).playback;
    if (!pb || !pb.items.includes(mediaId)) continue;
    if (!playable(pb)) { emptied(tv, pb); continue; }
    if (pb.state === 'finished') continue;
    if (pb.state === 'waiting') { const i = nextActive(tv, pb, 0, true); if (i >= 0) playIndex(tv, pb, i); continue; }
    // Elementi në ekran doli nga orari: kalo menjëherë. Ndryshimet e tjera i kap rrotullimi ose hold() brenda 30 s.
    if (!activeIdx(tv, pb).includes(pb.index)) advance(tv, pb);
  }
}

// ---------------- "Kontrollo lidhjen" ----------------

/**
 * Kontrollon hap pas hapi lidhjen me një TV dhe kthen një përfundim të qartë:
 *   ok | offline | blocked | media_unreachable | rejected
 * plus detajet teknike (për ndihmë). Pas provës rikthehet playlist-a që po luhej.
 */
async function check(tvId) {
  const tv = db.tvs.find((t) => t.id === tvId);
  if (!tv) throw new AppError('tv_not_found');
  const log = [];
  const line = (...a) => log.push(a.join(' '));
  const cut = (t, n = 400) => (String(t).length > n ? `${String(t).slice(0, n)} …` : String(t));
  const pcIp = await localIpFor(tv.ip).catch(() => null);
  const done = (result, extra = {}) => ({ result, pcIp, tvIp: tv.ip, ...extra, details: log.join('\n') });
  line('Hegart Media Hub', require('../package.json').version, '·', new Date().toISOString());
  line(tv.name, '·', tv.model || '', '·', tv.ip, '·', tv.kind === 'cast' ? 'Google Cast' : 'DLNA');
  line('IP e PC-së për TV-në:', pcIp);

  if (tv.kind === 'cast') {
    const okNet = await cast.reachable(tv.ip, tv.castPort || 8009, 4000).catch(() => false);
    line('Cast TCP', `${tv.ip}:${tv.castPort || 8009}`, okNet ? 'OK' : 'pa përgjigje');
    return done(okNet ? 'ok' : 'offline');
  }

  // 1. A përgjigjet TV-ja në rrjet?
  try {
    const info = await ssdp.describe(tv.location);
    Object.assign(tv, { avTransport: info.avTransport, rendering: info.rendering, connection: info.connection || tv.connection });
    line('description.xml: OK', tv.location);
  } catch (e) {
    line('description.xml GABIM:', e.message);
    return done('offline');
  }

  // 2. A i pranon TV-ja komandat nga ky PC?
  try {
    const r = await dlna.soapRaw(tv.avTransport, 'GetTransportInfo', { InstanceID: 0 });
    line(`GetTransportInfo: HTTP ${r.status}${r.code ? ` (UPnP ${r.code} ${r.desc})` : ''}`);
    if (!r.ok) line(cut(r.text));
    if (!r.ok && dlna.BLOCK_CODES.includes(r.code)) return done('blocked');
  } catch (e) {
    line('GetTransportInfo GABIM:', e.message);
    return done('offline');
  }

  // 3. A arrihet media nga PC-ja?
  const pb = rt(tv.id).playback;
  const cur = pb && pb.index >= 0 ? mediaById(pb.items[pb.index]) : null;
  const m = (cur && cur.status === 'ready' && cur) || db.media.find((x) => x.status === 'ready' && x.type === 'image') || db.media.find((x) => x.status === 'ready');
  if (!m) { line('S\'ka foto/video të gatshme për provë.'); return done('ok', { noMedia: true }); }
  const url = await mediaUrl(tv, m);
  line('Media për provë:', m.name, m.type, dlna.mimeOf(m), m.size, 'bytes');
  line('URL:', url);
  try {
    const h = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
    line('HEAD nga PC-ja:', h.status, h.headers.get('content-type'), h.headers.get('contentfeatures.dlna.org') || '');
    if (!h.ok) return done('media_unreachable', { url });
  } catch (e) {
    line('HEAD GABIM:', e.message);
    return done('media_unreachable', { url });
  }

  // 4. A e pranon TV-ja? Metadata e plotë → e thjeshtë → pa metadata.
  let accepted = null;
  let blocked = false;
  for (const mode of dlna.MODES) {
    try {
      const r = await dlna.soapRaw(tv.avTransport, 'SetAVTransportURI', { InstanceID: 0, CurrentURI: url, CurrentURIMetaData: dlna.didl(m, url, mode) });
      line(`SetAVTransportURI [${mode}]: HTTP ${r.status}${r.code ? ` (UPnP ${r.code} ${r.desc})` : ''}`);
      if (r.ok) { accepted = mode; break; }
      line(cut(r.text));
      if (r.code !== 402) { blocked = dlna.BLOCK_CODES.includes(r.code); break; }
    } catch (e) {
      line(`SetAVTransportURI [${mode}] GABIM:`, e.message);
      break;
    }
  }
  if (accepted) {
    tv.metaMode = { ...(tv.metaMode || {}), [m.type === 'image' ? 'image' : 'video']: accepted };
    save();
  }
  // Rikthe atë që po luhej para provës.
  const now = rt(tv.id).playback;
  if (now && now.index >= 0 && !locked) playIndex(tv, now, now.index).catch(() => {});
  else if (accepted) dlna.stop(tv).catch(() => {});
  if (accepted) return done('ok', { mode: accepted });
  return done(blocked ? 'blocked' : 'rejected', { url });
}

// ---------------- Zgjimi nga rrjeti (Wake-on-LAN) ----------------

function normMac(v) {
  const hex = String(v || '').toLowerCase().replace(/[^0-9a-f]/g, '');
  return hex.length === 12 ? hex.match(/../g).join(':') : '';
}

/** Gjen MAC-un e TV-së nga tabela ARP e PC-së (kur TV është online). */
function learnMac(tv) {
  if (tv.mac || !tv.ip) return;
  execFile('arp', ['-a', tv.ip], { windowsHide: true, timeout: 5000 }, (err, out) => {
    if (err) return;
    const line = String(out).split(/\r?\n/).find((l) => l.includes(tv.ip)) || '';
    const m = line.match(/([0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}/i);
    const mac = m && normMac(m[0].split(/[:-]/).map((x) => x.padStart(2, '0')).join(''));
    if (mac && mac !== '00:00:00:00:00:00' && mac !== 'ff:ff:ff:ff:ff:ff') { tv.mac = mac; save(); }
  });
}

function wakeOnLan(tv) {
  if (!tv.mac) return;
  const mac = Buffer.from(tv.mac.replace(/:/g, ''), 'hex');
  const pkt = Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(mac)]);
  const subnet = tv.ip ? tv.ip.replace(/\.\d+$/, '.255') : null;
  const s = dgram.createSocket('udp4');
  s.on('error', () => { try { s.close(); } catch {} });
  s.bind(() => {
    s.setBroadcast(true);
    const targets = ['255.255.255.255', subnet, tv.ip].filter(Boolean);
    let left = targets.length * 2;
    for (const host of targets) for (const port of [9, 7]) s.send(pkt, port, host, () => { if (--left === 0) s.close(); });
  });
}

/** TV-të me "mbaje zgjuar" që janë fikur brenda orarit zgjohen nga rrjeti. */
function wakeCheck() {
  if (locked) return;
  for (const tv of db.tvs) {
    if (tv.wake && tv.active && tvOpen(tv) && !rt(tv.id).online) wakeOnLan(tv);
  }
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
  setInterval(wakeCheck, 60000);
  setTimeout(() => healthCheck().catch(() => {}), 5000);
}

module.exports = { check, start, setLocked, isLocked: () => locked, scan, addManual, list, playList, stop, setVolume, refreshVolume, rename, forget, hidden, restore, configure, mediaChanged, isScanning: () => scanning, PORT };
