// Përditësimi automatik i programit nga serveri qendror (media.hegart.de).
//
// 1. Serveri njofton versionin e fundit (manifest: version, sha256, sig, size, immediate).
//    sig = nënshkrimi Ed25519 i bërë te Mac-u gjatë ndërtimit (shih update-sign.js). Pa nënshkrim
//    të vlefshëm përditësimi refuzohet, edhe nëse vjen nga serveri qendror.
// 2. Programi (si përdorues i zakonshëm) e shkarkon instaluesin dhe kontrollon sha256.
// 3. Instalimi bëhet natën (03:00–06:00), sapo ndizet PC-ja, ose menjëherë kur admini e kërkon.
//    Programi nis detyrën e Windows "Hegart Media Hub Update" (e krijuar nga instaluesi, me të drejta
//    administratori pa dritaren UAC). Ajo nis këtë program me --self-update, i cili e kontrollon
//    sërish instaluesin te serveri, e kopjon te dosja e programit dhe e nis në heshtje (/S).
//    Instaluesi ndal programin, e përditëson dhe e rinis.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { db, save, DATA_DIR } = require('./store');
const paths = require('./paths');
const signing = require('./update-sign');

const TASK = 'Hegart Media Hub Update';
const DIR = path.join(DATA_DIR, 'update');
const PENDING = path.join(DIR, 'pending.json');
const CHECK_MS = Number(process.env.TVMH_UPDATE_CHECK_MS) || 10 * 60000;
const QUIET_FROM = 3;
const QUIET_TO = 6;
const STARTUP_MS = 15 * 60000; // pak pas ndezjes së PC-së TV-të zakonisht s'kanë nisur ende

let current = '0.0.0';
let hub = null; // { request(path) → Response, cfg() }
let latest = null;
let st = { state: 'idle', version: null, error: null };
let busy = false;
let timer = null;
const startedAt = Date.now();

const parseVer = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
function newer(a, b) {
  const x = parseVer(a), y = parseVer(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

function settings() {
  if (!db.settings) db.settings = {};
  if (!db.settings.update) db.settings.update = { auto: true };
  return db.settings.update;
}

function set(state, extra = {}) {
  st = { state, version: latest?.version || null, error: null, ...extra };
  if (state === 'error') console.error('[update]', extra.error);
}

function status() {
  return { current, latest: latest ? { version: latest.version, notes: latest.notes, immediate: latest.immediate } : null, auto: settings().auto !== false, ...st, supported: process.platform === 'win32' && paths.isPackaged };
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

const fileFor = (m) => path.join(DIR, `HegartMediaHub-Setup-${m.version}.exe`);

async function download(m) {
  fs.mkdirSync(DIR, { recursive: true });
  const dest = fileFor(m);
  if (fs.existsSync(dest) && (await sha256File(dest)) === m.sha256) return dest;
  set('downloading');
  const res = await hub.request('/hub/api/agent/update/file');
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const tmp = `${dest}.part`;
  const out = fs.createWriteStream(tmp);
  const h = crypto.createHash('sha256');
  for await (const chunk of res.body) { h.update(chunk); if (!out.write(chunk)) await new Promise((r) => out.once('drain', r)); }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (h.digest('hex') !== m.sha256) { fs.rmSync(tmp, { force: true }); throw new Error('sha256 mismatch'); }
  fs.renameSync(tmp, dest);
  // Hiq instaluesit e vjetër.
  for (const f of fs.readdirSync(DIR)) if (f.endsWith('.exe') && path.join(DIR, f) !== dest) fs.rmSync(path.join(DIR, f), { force: true });
  return dest;
}

function quietTime() {
  const h = new Date().getHours();
  return (h >= QUIET_FROM && h < QUIET_TO) || Date.now() - startedAt < STARTUP_MS;
}

/** Kontrollon nëse ka version të ri, e shkarkon dhe e instalon kur është koha. force = "Përditëso tani". */
async function tick(force = false) {
  if (busy || !latest || !hub) return;
  if (!newer(latest.version, current)) { if (st.state !== 'error') set('idle'); return; }
  if (!force && settings().auto === false) { set('available'); return; }
  busy = true;
  try {
    const file = await download(latest);
    set('ready');
    if (force || latest.immediate || quietTime()) await install(file);
  } catch (e) {
    set('error', { error: e.message });
  } finally {
    busy = false;
  }
}

function install(file) {
  if (process.platform !== 'win32' || !paths.isPackaged) { set('ready', { error: 'install only on Windows' }); return Promise.resolve(); }
  fs.writeFileSync(PENDING, JSON.stringify({ version: latest.version, sha256: latest.sha256, file }));
  set('installing');
  console.log(`[update] instalimi i v${latest.version} po nis`);
  return new Promise((resolve) => {
    execFile('schtasks', ['/Run', '/TN', TASK], { windowsHide: true, timeout: 15000 }, (err) => {
      // Pa detyrën (instalim i vjetër ose llogari pa të drejta admini): duhet instaluar me dorë një herë.
      if (err) set('error', { error: 'task_missing' });
      resolve();
    });
  });
}

function setLatest(m) {
  if (!m || !/^\d+\.\d+\.\d+$/.test(String(m.version || '')) || !/^[0-9a-f]{64}$/.test(String(m.sha256 || ''))) return;
  if (!signing.verify(m.version, m.sha256, m.sig)) {
    latest = null;
    // Një version i vjetër (p.sh. 1.5.0 pa nënshkrim) thjesht injorohet; një version i ri pa nënshkrim është alarm.
    if (newer(m.version, current)) set('error', { error: 'bad_signature', version: m.version });
    return;
  }
  latest = m;
  tick().catch(() => {});
}

function installNow(m) {
  if (m) setLatest(m);
  return tick(true);
}

function setAuto(on) {
  settings().auto = !!on;
  save();
  tick().catch(() => {});
}

function start(opts) {
  current = opts.version;
  hub = opts.hub;
  clearInterval(timer);
  timer = setInterval(() => tick().catch(() => {}), CHECK_MS);
  timer.unref?.();
  // Pas një përditësimi të suksesshëm, pastro.
  try {
    const p = JSON.parse(fs.readFileSync(PENDING, 'utf8'));
    if (!newer(p.version, current)) { fs.rmSync(PENDING, { force: true }); console.log(`[update] tani punon v${current}`); }
  } catch {}
}

// ---------- Mënyra --self-update (nisur nga detyra e Windows, me të drejta administratori) ----------
async function selfUpdate() {
  const p = JSON.parse(fs.readFileSync(PENDING, 'utf8'));
  const c = db.settings?.hub;
  if (!c?.token || !c.url) throw new Error('no hub link');
  // Instaluesi kontrollohet sërish te serveri: vetëm skedari që publikoi serveri instalohet.
  const r = await fetch(`${c.url}/hub/api/agent/update/latest`, { headers: { Authorization: `Bearer ${c.token}` }, signal: AbortSignal.timeout(20000) });
  const m = (await r.json()).update;
  if (!m || m.version !== p.version || m.sha256 !== p.sha256) throw new Error('manifest changed');
  // Kontrolli kryesor i sigurisë: bëhet këtu, në procesin me të drejta administratori.
  if (!signing.verify(m.version, m.sha256, m.sig)) throw new Error('bad_signature');
  if (!newer(m.version, require('../package.json').version)) throw new Error('not_newer');
  const dir = path.join(paths.APP_DIR, 'update');
  fs.mkdirSync(dir, { recursive: true });
  const copy = path.join(dir, 'setup.exe');
  fs.copyFileSync(p.file, copy);
  if ((await sha256File(copy)) !== m.sha256) { fs.rmSync(copy, { force: true }); throw new Error('sha256 mismatch'); }
  console.log(`[update] po instalohet v${m.version}`);
  spawn(copy, ['/S'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

module.exports = { start, status, setLatest, installNow, setAuto, selfUpdate, newer };
