// Lidhja me serverin qendror të Hegart Media Hub (p.sh. https://media.hegart.de).
//
// PC-ja hap vetë një WebSocket drejt serverit (lidhje dalëse, pa porte në router).
// Serveri dërgon kërkesat HTTP të panelit nga larg; këtu ekzekutohen te paneli lokal
// (http://127.0.0.1:PORT) dhe përgjigja kthehet mbrapsht.
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { db, save } = require('./store');
const { AppError } = require('./i18n');
const updater = require('./updater');
const remoteContent = require('./remote-content');

// Protokolli: [1 bajt lloji][4 bajt id][të dhënat] — i njëjti si te central/protocol.js.
const REQ_HEAD = 1, REQ_BODY = 2, REQ_END = 3, RES_HEAD = 4, RES_BODY = 5, RES_END = 6, ABORT = 7;
const CHUNK = 256 * 1024;
const MAX_BUFFERED = 4 * 1024 * 1024;
const DEFAULT_URL = 'https://media.hegart.de';
// Pasi PC-ja lidhet një herë, duhet të takohet me serverin të paktën kaq shpesh; ndryshe programi kyçet.
const MAX_OFFLINE_MS = Number(process.env.TVMH_HUB_MAX_OFFLINE_MS) || 7 * 86400000;
const CHECK_MS = Number(process.env.TVMH_HUB_CHECK_MS) || 3600000;

// Kërkesat që vijnë nga serveri qendror mbajnë këtë header; paneli lokal i njeh me të.
const AGENT_SECRET = crypto.randomBytes(24).toString('hex');

let port = 8080;
let version = '0';
let tvsModule = null;
let ws = null;
let state = 'off'; // off | connecting | online | offline | revoked | blocked
let lastError = null;
let retryTimer = null;
let retryDelay = 2000;
let statusTimer = null;
let checkTimer = null;
let lastSeenSaved = 0;
const streams = new Map();

const cfg = () => db.settings?.hub || null;
function ensureCfg() {
  if (!db.settings) db.settings = {};
  if (!db.settings.hub) db.settings.hub = { url: DEFAULT_URL, username: '', location: '' };
  return db.settings.hub;
}

// ---------- Kyçja e programit ----------
// Arsyet: 'blocked' (admini e bllokoi), 'deleted' (lokali u fshi), 'offline' (s'u lidh me serverin për shumë ditë).
const lockReason = () => cfg()?.locked || null;

function lock(reason) {
  const c = ensureCfg();
  if (c.locked === reason) return;
  c.locked = reason;
  save();
  console.log(`[hub] programi u kyç (${reason})`);
  if (tvsModule?.setLocked) tvsModule.setLocked(true);
}

function unlock() {
  const c = cfg();
  if (!c?.locked) return;
  delete c.locked;
  save();
  console.log('[hub] programi u zhkyç');
  if (tvsModule?.setLocked) tvsModule.setLocked(false);
}

function markSeen(force) {
  const c = cfg();
  if (!c) return;
  c.lastOnline = Date.now();
  // Ruaje në disk jo më shpesh se çdo 10 minuta.
  if (force || Date.now() - lastSeenSaved > 600000) { lastSeenSaved = Date.now(); save(); }
}

function checkOffline() {
  const c = cfg();
  if (!c?.required || c.locked || state === 'online') return;
  const last = c.lastOnline || 0;
  if (Date.now() - last > MAX_OFFLINE_MS) lock('offline');
}

function encode(type, id, payload) {
  const p = payload ? Buffer.from(payload) : Buffer.alloc(0);
  const b = Buffer.allocUnsafe(5 + p.length);
  b.writeUInt8(type, 0);
  b.writeUInt32BE(id, 1);
  p.copy(b, 5);
  return b;
}

function send(data) {
  if (ws && ws.readyState === 1) ws.send(data);
}

function normalizeUrl(u) {
  let s = String(u || DEFAULT_URL).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  const url = new URL(s);
  return `${url.protocol}//${url.host}`;
}

// ---------- Kërkesat nga larg → paneli lokal ----------
function onRequestHead(id, head) {
  const headers = { ...head.headers, 'x-mh-agent': AGENT_SECRET, host: `127.0.0.1:${port}` };
  const req = http.request({ host: '127.0.0.1', port, method: head.method, path: head.path, headers }, (res) => {
    const out = {};
    for (const [k, v] of Object.entries(res.headers)) if (!['set-cookie', 'connection', 'transfer-encoding', 'keep-alive'].includes(k)) out[k] = v;
    send(encode(RES_HEAD, id, JSON.stringify({ status: res.statusCode, headers: out })));
    res.on('data', (chunk) => {
      for (let i = 0; i < chunk.length; i += CHUNK) send(encode(RES_BODY, id, chunk.subarray(i, i + CHUNK)));
      if (ws && ws.bufferedAmount > MAX_BUFFERED) {
        res.pause();
        const t = setInterval(() => {
          if (!ws || ws.readyState !== 1 || !streams.has(id)) { clearInterval(t); res.destroy(); return; }
          if (ws.bufferedAmount < MAX_BUFFERED / 2) { clearInterval(t); res.resume(); }
        }, 50);
      }
    });
    res.on('end', () => { streams.delete(id); send(encode(RES_END, id)); });
    res.on('error', () => { streams.delete(id); send(encode(ABORT, id)); });
  });
  req.on('error', () => { if (streams.delete(id)) send(encode(ABORT, id)); });
  streams.set(id, req);
}

function onBinary(buf) {
  if (buf.length < 5) return;
  const type = buf.readUInt8(0);
  const id = buf.readUInt32BE(1);
  const payload = buf.subarray(5);
  if (type === REQ_HEAD) {
    try { onRequestHead(id, JSON.parse(payload.toString('utf8'))); } catch { send(encode(ABORT, id)); }
    return;
  }
  const req = streams.get(id);
  if (!req) return;
  if (type === REQ_BODY) req.write(payload);
  else if (type === REQ_END) req.end();
  else if (type === ABORT) { streams.delete(id); req.destroy(); }
}

// ---------- Statusi i TV-ve për panelin e adminit ----------
function pushStatus() {
  if (!tvsModule || state !== 'online') return;
  markSeen();
  try {
    const list = tvsModule.list().map((tv) => ({
      name: tv.name,
      online: tv.online,
      playing: tv.playback && tv.playback.state === 'playing' ? (tv.playback.current?.name || '▶') : null,
    }));
    const u = updater.status();
    send(JSON.stringify({ t: 'status', tvs: { list }, update: { state: u.state, version: u.version, error: u.error, auto: u.auto } }));
  } catch (e) { console.error('[hub] status', e.message); }
}

// ---------- Lidhja ----------
function closeStreams() {
  for (const req of streams.values()) { try { req.destroy(); } catch {} }
  streams.clear();
}

function connect() {
  clearTimeout(retryTimer);
  const c = cfg();
  if (!c?.token) { state = 'off'; return; }
  if (typeof WebSocket !== 'function') { state = 'offline'; lastError = 'WebSocket missing'; return; }
  state = 'connecting';
  const url = c.url.replace(/^http/i, 'ws') + '/hub/agent';
  let socket;
  try { socket = new WebSocket(url); } catch (e) { lastError = e.message; return scheduleRetry(); }
  socket.binaryType = 'arraybuffer';
  ws = socket;

  socket.onopen = () => {
    socket.send(JSON.stringify({ t: 'auth', token: c.token, version, machine: os.hostname() }));
  };
  socket.onmessage = (ev) => {
    if (typeof ev.data === 'string') {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === 'ok') {
        state = 'online';
        lastError = null;
        retryDelay = 2000;
        if (msg.name && c.location !== msg.name) { c.location = msg.name; save(); }
        c.required = true;
        markSeen(true);
        unlock();
        console.log(`[hub] u lidh me ${c.url} si ${c.username}`);
        if (msg.update) updater.setLatest(msg.update);
        pushStatus();
      } else if (msg.t === 'update') {
        updater.setLatest(msg.update);
      } else if (msg.t === 'update-now') {
        updater.installNow(msg.update).then(pushStatus).catch(() => {});
      } else if (msg.t === 'content') {
        remoteContent.enqueue(msg.items);
      } else if (msg.t === 'error') {
        state = msg.code === 'blocked' ? 'blocked' : 'revoked';
        if (msg.code === 'blocked') lock('blocked');
      }
      return;
    }
    onBinary(Buffer.from(ev.data));
  };
  socket.onclose = (ev) => {
    if (ws === socket) ws = null;
    closeStreams();
    if (ev.code === 4001 || ev.code === 4004) {
      // Token-i u anulua: 4001 = PC-ja u shkëput nga admini, 4004 = lokali u fshi.
      state = 'revoked';
      const cur = cfg();
      if (cur) { delete cur.token; save(); }
      if (ev.code === 4004) lock('deleted');
      console.log('[hub] lidhja u anulua nga serveri');
      return;
    }
    if (ev.code === 4003) { state = 'blocked'; lock('blocked'); }
    else if (state !== 'off') state = 'offline';
    if (ev.code === 4002) return scheduleRetry(30000); // një PC tjetër u lidh me të njëjtin lokal
    scheduleRetry();
  };
  socket.onerror = () => { lastError = 'network'; };
}

function scheduleRetry(delay) {
  clearTimeout(retryTimer);
  if (!cfg()?.token) return;
  const d = delay || retryDelay;
  retryDelay = Math.min(retryDelay * 2, 60000);
  retryTimer = setTimeout(connect, d);
}

function disconnectSocket() {
  clearTimeout(retryTimer);
  if (ws) { const s = ws; ws = null; try { s.close(1000, 'bye'); } catch {} }
  closeStreams();
}

// ---------- API për panelin lokal ----------
function status() {
  const c = cfg();
  return {
    url: c?.url || DEFAULT_URL,
    username: c?.username || '',
    location: c?.location || '',
    linked: !!c?.token,
    state,
    error: lastError,
    locked: c?.locked || null,
    lastOnline: c?.lastOnline || null,
    maxOfflineDays: Math.round(MAX_OFFLINE_MS / 86400000),
  };
}

async function link({ url, username, password }) {
  const base = normalizeUrl(url);
  let r;
  try {
    r = await fetch(`${base}/hub/api/agent/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: String(username || '').trim(), password: String(password || ''), machine: os.hostname() }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new AppError('hub_unreachable', { url: base });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.token) {
    if (data.error === 'too_many_attempts') throw new AppError('too_many_attempts', { sec: data.sec || 60 });
    if (data.error === 'blocked') throw new AppError('hub_blocked');
    if (data.error === 'not_location') throw new AppError('hub_not_location');
    if (r.status === 401) throw new AppError('hub_wrong_login');
    throw new AppError('hub_unreachable', { url: base });
  }
  disconnectSocket();
  if (!db.settings) db.settings = {};
  const prev = db.settings.hub || {};
  db.settings.hub = {
    url: base, username: data.username, location: data.name, token: data.token,
    required: true, lastOnline: Date.now(), ...(prev.locked ? { locked: prev.locked } : {}),
  };
  save();
  retryDelay = 2000;
  connect();
  return status();
}

function unlink() {
  // Gjatë kyçjes PC-ja nuk shkëputet dot vetë (ndryshe bllokimi anashkalohet).
  if (lockReason()) throw new AppError('hub_locked');
  disconnectSocket();
  if (db.settings?.hub) { delete db.settings.hub.token; db.settings.hub.location = ''; save(); }
  state = 'off';
  return status();
}

/** Kërkesë HTTP te serveri qendror me token-in e PC-së (shkarkimet). */
function request(p) {
  const c = cfg();
  if (!c?.token) return Promise.reject(new Error('not linked'));
  return fetch(`${c.url}${p}`, { headers: { Authorization: `Bearer ${c.token}` }, signal: AbortSignal.timeout(30 * 60000) });
}

function start(opts) {
  port = opts.port;
  version = opts.version;
  tvsModule = opts.tvs;
  const api = { request, send: (obj) => send(JSON.stringify(obj)) };
  updater.start({ version, hub: api });
  remoteContent.start({ hub: api });
  clearInterval(statusTimer);
  statusTimer = setInterval(pushStatus, Number(process.env.TVMH_HUB_STATUS_MS) || 15000);
  statusTimer.unref?.();
  // PC-të e lidhura para v1.2.1 nuk e kanë "required": mjafton që të kenë token.
  const c = cfg();
  if (c?.token && !c.required) { c.required = true; c.lastOnline = c.lastOnline || Date.now(); save(); }
  if (c?.locked && tvsModule?.setLocked) tvsModule.setLocked(true);
  clearInterval(checkTimer);
  checkTimer = setInterval(checkOffline, CHECK_MS);
  checkTimer.unref?.();
  checkOffline();
  if (c?.token) connect();
}

module.exports = { start, status, link, unlink, lockReason, AGENT_SECRET, DEFAULT_URL };
