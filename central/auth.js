// Llogaritë, fjalëkalimet, sesionet dhe token-at e PC-ve.
const crypto = require('crypto');
const store = require('./store');

class AppError extends Error {
  constructor(key, status = 400, extra = {}) { super(key); this.key = key; this.status = status; this.extra = extra; }
}

const SESSION_COOKIE = 'mh_session';
const LOC_COOKIE = 'mh_loc';
const SESSION_DAYS = 30;

// ---------- IP-ja e klientit ----------
const isLoopback = (ip) => ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');
function clientIp(req) {
  const sock = req.socket.remoteAddress || '';
  // Cloudflare Tunnel (cloudflared) lidhet nga i njëjti server dhe jep IP-në reale.
  if (isLoopback(sock) && req.headers['cf-connecting-ip']) return String(req.headers['cf-connecting-ip']);
  return sock.replace(/^::ffff:/, '');
}
function isLanRequest(req) {
  if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) return false;
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return isLoopback(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^f[cd]/i.test(ip);
}
const isHttps = (req) => /https/.test(String(req.headers['cf-visitor'] || '')) || req.headers['x-forwarded-proto'] === 'https';

// ---------- Fjalëkalimet ----------
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 64).toString('hex');

function setPassword(u, password) {
  password = String(password || '');
  if (password.length < 8) throw new AppError('password_too_short');
  if (password.length > 200) throw new AppError('password_too_long');
  u.salt = crypto.randomBytes(16).toString('hex');
  u.hash = hash(password, u.salt);
}

function checkPassword(u, password) {
  const a = Buffer.from(hash(password, u?.salt || 'x'.repeat(32)), 'hex');
  if (!u?.hash) return false;
  const b = Buffer.from(u.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Përdoruesit ----------
function cleanUsername(name, selfId) {
  const n = String(name || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(n)) throw new AppError('bad_username');
  const other = store.findByUsername(n);
  if (other && other.id !== selfId) throw new AppError('username_taken');
  return n;
}
const cleanName = (s) => {
  const n = String(s || '').trim().slice(0, 80);
  if (!n) throw new AppError('name_required');
  return n;
};

function createUser({ role, username, password, name, note }) {
  const u = {
    id: crypto.randomBytes(8).toString('hex'),
    role,
    username: cleanUsername(username),
    name: cleanName(name || username),
    note: String(note || '').slice(0, 300),
    ver: 1,
    blocked: false,
    createdAt: Date.now(),
  };
  setPassword(u, password);
  store.db.users.push(u);
  store.save();
  return u;
}

const bumpSessions = (u) => { u.ver = (u.ver || 1) + 1; };

// ---------- Hyrja me kufizim provash ----------
const fails = new Map(); // çelësi -> { n, until, first }
function limited(key, max, windowMs) {
  const f = fails.get(key);
  if (!f) return null;
  if (f.until > Date.now()) return Math.ceil((f.until - Date.now()) / 1000);
  if (Date.now() - f.first > windowMs) fails.delete(key);
  return null;
}
function addFail(key, max, lockMs) {
  const f = fails.get(key) || { n: 0, until: 0, first: Date.now() };
  f.n += 1;
  if (f.n >= max) { f.until = Date.now() + lockMs; f.n = 0; f.first = Date.now(); }
  fails.set(key, f);
}
setInterval(() => { const now = Date.now(); for (const [k, f] of fails) if (f.until < now && now - f.first > 3600000) fails.delete(k); }, 600000).unref();

function login(req, username, password) {
  const ipKey = `ip:${clientIp(req)}`;
  const userKey = `u:${String(username).toLowerCase()}`;
  const wait = limited(ipKey, 10, 600000) || limited(userKey, 20, 900000);
  if (wait) throw new AppError('too_many_attempts', 429, { sec: wait });
  const u = store.findByUsername(username.trim());
  if (!checkPassword(u, password)) {
    addFail(ipKey, 10, 600000);
    addFail(userKey, 20, 900000);
    throw new AppError('wrong_login', 401);
  }
  if (u.blocked) throw new AppError('blocked', 403);
  fails.delete(ipKey);
  return u;
}

// ---------- Sesionet (cookie e nënshkruar) ----------
const sign = (v) => crypto.createHmac('sha256', store.db.secret).update(v).digest('base64url');
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) { try { return decodeURIComponent(v.join('=')); } catch { return null; } }
  }
  return null;
}
function cookie(req, name, value, maxAgeSec) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax${isHttps(req) ? '; Secure' : ''}`;
}
function appendCookie(res, c) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(prev) ? prev : prev ? [prev] : []), c]);
}

function setSession(req, res, u) {
  const body = Buffer.from(JSON.stringify({ u: u.id, v: u.ver, e: Date.now() + SESSION_DAYS * 86400000 })).toString('base64url');
  appendCookie(res, cookie(req, SESSION_COOKIE, `${body}.${sign('s.' + body)}`, SESSION_DAYS * 86400));
}
function clearSession(req, res) {
  appendCookie(res, cookie(req, SESSION_COOKIE, '', 0));
  appendCookie(res, cookie(req, LOC_COOKIE, '', 0));
}

function currentUser(req) {
  if (req._mhUser !== undefined) return req._mhUser;
  req._mhUser = null;
  const raw = readCookie(req, SESSION_COOKIE);
  if (!raw) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig || !safeEq(sig, sign('s.' + body))) return null;
  let s;
  try { s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!s || s.e < Date.now()) return null;
  const u = store.findUser(s.u);
  if (!u || u.blocked || u.ver !== s.v) return null;
  req._mhUser = u;
  return u;
}

function selectLocation(req, res, locId) {
  appendCookie(res, cookie(req, LOC_COOKIE, `${locId}.${sign('l.' + locId)}`, SESSION_DAYS * 86400));
}

/** Lokali, paneli i të cilit hapet: përdoruesi i lokalit → i veti; admini → ai që zgjodhi. */
function selectedLocation(req, u) {
  if (!u) return null;
  if (u.role === 'location') return u.blocked ? null : u;
  const raw = readCookie(req, LOC_COOKIE);
  if (!raw) return null;
  const [id, sig] = raw.split('.');
  if (!id || !sig || !safeEq(sig, sign('l.' + id))) return null;
  const l = store.findUser(id);
  return l && l.role === 'location' ? l : null;
}

// ---------- Token-at e PC-ve të lokaleve ----------
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
function issueAgentToken(u) {
  const token = crypto.randomBytes(32).toString('base64url');
  u.agentTokenHash = sha(token);
  store.save();
  return token;
}
function locationByAgentToken(token) {
  if (!token || typeof token !== 'string') return null;
  const h = sha(token);
  return store.db.users.find((u) => u.role === 'location' && u.agentTokenHash && safeEq(u.agentTokenHash, h)) || null;
}

module.exports = {
  AppError, clientIp, isLanRequest, setPassword, checkPassword, cleanUsername, cleanName, createUser, bumpSessions,
  login, setSession, clearSession, currentUser, selectLocation, selectedLocation, issueAgentToken, locationByAgentToken,
};
