// Fjalëkalimi i panelit (opsional). Kur është vendosur, kërkohet për çdo pajisje
// përveç vetë PC-së (localhost). TV-të shkarkojnë /media pa fjalëkalim (DLNA s'e mbështet).
const crypto = require('crypto');
const { db, save } = require('./store');
const { AppError } = require('./i18n');

const COOKIE = 'tvmh_session';
const SESSION_DAYS = 60;

function settings() {
  if (!db.settings) db.settings = {};
  if (!db.settings.sessionSecret) {
    db.settings.sessionSecret = crypto.randomBytes(32).toString('hex');
    save();
  }
  return db.settings;
}

const hasPassword = () => !!settings().passwordHash;

function hash(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function checkPassword(password) {
  const s = settings();
  if (!s.passwordHash) return true;
  const a = Buffer.from(hash(password, s.passwordSalt), 'hex');
  const b = Buffer.from(s.passwordHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function setPassword(password) {
  const s = settings();
  if (password) {
    if (String(password).length < 6) throw new AppError('password_too_short');
    s.passwordSalt = crypto.randomBytes(16).toString('hex');
    s.passwordHash = hash(password, s.passwordSalt);
  } else {
    delete s.passwordHash;
    delete s.passwordSalt;
  }
  // Çdo ndryshim i fjalëkalimit nxjerr jashtë të gjitha pajisjet.
  s.sessionSecret = crypto.randomBytes(32).toString('hex');
  save();
}

function sign(value) {
  return crypto.createHmac('sha256', settings().sessionSecret).update(value).digest('base64url');
}

function makeToken() {
  const exp = String(Date.now() + SESSION_DAYS * 86400000);
  return `${exp}.${sign(exp)}`;
}

function validToken(token) {
  if (!token) return false;
  const [exp, sig] = String(token).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = sign(exp);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function fromLoopback(req) {
  const ip = req.socket.remoteAddress || '';
  return ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');
}

// Kërkesë nga serveri qendror (Hegart Media Hub), e përcjellë nga hub.js në këtë PC.
// Përdoruesi është verifikuar te serveri qendror, por kërkesa NUK llogaritet si "nga ky PC".
function isRemote(req) {
  const h = req.headers['x-mh-agent'];
  if (!h || !fromLoopback(req)) return false;
  const { AGENT_SECRET } = require('./hub');
  return h.length === AGENT_SECRET.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(AGENT_SECRET));
}

function isLocal(req) {
  return fromLoopback(req) && !req.headers['x-mh-agent'];
}

// Pa fjalëkalim paneli hapet VETËM nga ky PC (dhe nga media.hegart.de). Celularët dhe kompjuterët e
// tjerë në rrjetin e lokalit (p.sh. WiFi-i i klientëve) s'kanë qasje derisa të vendoset një fjalëkalim.
function isAuthenticated(req) {
  return isLocal(req) || isRemote(req) || (hasPassword() && validToken(readCookie(req, COOKIE)));
}

// Faqet/skedarët që hapen pa hyrje.
const PUBLIC = [/^\/media\//, /^\/login\.html$/, /^\/api\/login$/, /^\/api\/login-info$/, /^\/i18n\.js$/, /^\/styles\.css$/, /^\/login\.js$/,
  /^\/manifest\.webmanifest$/, /^\/icons\//, /^\/sw\.js$/, /^\/favicon/];

function middleware(req, res, next) {
  if (isAuthenticated(req) || PUBLIC.some((r) => r.test(req.path))) return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/thumbs/')) return res.status(401).json({ error: 'login_required', login: true });
  return res.redirect('/login.html');
}

// Kufizim i thjeshtë kundër provave të shumta.
const attempts = new Map();
function login(req, res, password) {
  const ip = req.socket.remoteAddress || '';
  const a = attempts.get(ip) || { fails: 0, until: 0 };
  if (a.until > Date.now()) throw new AppError('too_many_attempts', { sec: Math.ceil((a.until - Date.now()) / 1000) });
  if (!hasPassword()) throw new AppError('no_password_set');
  if (!checkPassword(password)) {
    a.fails += 1;
    if (a.fails >= 5) { a.until = Date.now() + 60000; a.fails = 0; }
    attempts.set(ip, a);
    throw new AppError('wrong_password');
  }
  attempts.delete(ip);
  res.setHeader('Set-Cookie', `${COOKIE}=${makeToken()}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax`);
}

function logout(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

module.exports = { middleware, login, logout, hasPassword, checkPassword, setPassword, isLocal, isRemote, fromLoopback };
