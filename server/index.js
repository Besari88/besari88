// Hegart Media Hub — serveri kryesor.
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');
const paths = require('./paths');

// Si program i instaluar (pa dritare konsole) shkruajmë mesazhet në një skedar log.
if (paths.isPackaged) {
  const logFile = path.join(paths.DATA_DIR, 'hegart-media-hub.log');
  try { if (fs.statSync(logFile).size > 5 * 1024 * 1024) fs.renameSync(logFile, logFile + '.old'); } catch {}
  const out = fs.createWriteStream(logFile, { flags: 'a' });
  const write = (lvl) => (...a) => out.write(`[${new Date().toISOString()}] ${lvl} ${a.map(String).join(' ')}\n`);
  console.log = write('INFO');
  console.error = write('ERROR');
  process.on('uncaughtException', (e) => console.error('uncaught', e.stack || e));
}

const ARGS = process.argv.slice(2);
const PORT_ = Number(process.env.PORT) || 8080;
const LOCAL_URL = `http://localhost:${PORT_}`;

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
}

async function alreadyRunning() {
  try {
    const r = await fetch(`${LOCAL_URL}/api/info`, { signal: AbortSignal.timeout(1500) });
    return r.ok && ['hegart-media-hub', 'tv-media-hub'].includes((await r.json()).app);
  } catch { return false; }
}

(async () => {
  // --self-update: nisur nga detyra e Windows (me të drejta administratori) për të instaluar versionin e ri.
  if (ARGS.includes('--self-update')) {
    try { await require('./updater').selfUpdate(); } catch (e) { console.error('[update] self-update:', e.message); }
    setTimeout(() => process.exit(0), 500);
    return;
  }
  // --stop: ndal serverin që po punon në sfond.
  if (ARGS.includes('--stop')) {
    try { await fetch(`${LOCAL_URL}/api/shutdown`, { method: 'POST', signal: AbortSignal.timeout(3000) }); } catch {}
    process.exit(0);
  }
  // Një instancë e vetme: nëse po punon, thjesht hap panelin.
  if (await alreadyRunning()) {
    if (!ARGS.includes('--background')) openBrowser(LOCAL_URL);
    process.exit(0);
  }
  main();
})();

function main() {
const express = require('express');
const multer = require('multer');
const { db } = require('./store');
const media = require('./media');
const tvs = require('./tvs');

const app = express();

// Mbrojtje nga faqet e huaja të hapura në shfletuesin e këtij PC-je (DNS rebinding / CSRF):
// nga vetë PC-ja pranohet vetëm adresa localhost; kërkesat që ndryshojnë diçka nga një faqe tjetër refuzohen.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
app.use((req, res, next) => {
  const host = String(req.headers.host || '').toLowerCase();
  if (auth.fromLoopback(req) && !LOOPBACK_HOSTS.has(host.replace(/:\d+$/, ''))) return res.status(403).end();
  const origin = req.headers.origin;
  if (origin && origin !== 'null' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    let oh = '';
    try { oh = new URL(origin).host.toLowerCase(); } catch {}
    if (oh !== host) return res.status(403).json({ error: 'forbidden' });
  }
  if (origin === 'null' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return res.status(403).json({ error: 'forbidden' });
  next();
});
app.use(express.json());

const upload = multer({ dest: media.UPLOAD_DIR, limits: { fileSize: 8 * 1024 ** 3 } });

const i18n = require('./i18n');
const auth = require('./auth');
const QRCode = require('qrcode');

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: i18n.message(e, i18n.pickLang(req)) }));

// ---------- Kyçja nga Hegart Media Hub ----------
// Kur admini e bllokon lokalin (ose PC-ja s'lidhet me serverin për shumë ditë), paneli kyçet:
// lejohen vetëm faqja e kyçjes, lidhja e re me serverin dhe ndalimi i programit.
const hub = require('./hub');
const LOCK_OPEN = new Set(['/locked.html', '/locked.js', '/styles.css', '/i18n.js', '/api/info', '/api/lock', '/api/lock/relink', '/api/shutdown', '/manifest.webmanifest', '/sw.js']);
app.use((req, res, next) => {
  if (!hub.lockReason() || LOCK_OPEN.has(req.path) || req.path.startsWith('/icons/')) return next();
  if (req.path.startsWith('/api/')) return res.status(423).json({ error: i18n.t('hub_locked', i18n.pickLang(req)), locked: true });
  if (req.method === 'GET') return res.redirect('/locked.html');
  res.status(423).end();
});
app.get('/api/lock', (req, res) => {
  const s = hub.status();
  res.json({ locked: s.locked, isLocal: auth.isLocal(req), url: s.url, username: s.username, location: s.location, maxOfflineDays: s.maxOfflineDays, lastOnline: s.lastOnline });
});
app.post('/api/lock/relink', (req, res, next) => (auth.isLocal(req) ? next()
  : res.status(403).json({ error: i18n.t('local_only', i18n.pickLang(req)) })),
wrap(async (req, res) => res.json(await hub.link(req.body || {}))));

// ---------- Hyrja me fjalëkalim ----------
app.post('/api/login', wrap(async (req, res) => {
  auth.login(req, res, req.body.password || '');
  res.json({ ok: true });
}));
app.get('/api/login-info', (req, res) => res.json({ hasPassword: auth.hasPassword() }));
app.use(auth.middleware);
app.post('/api/logout', (req, res) => { auth.logout(res); res.json({ ok: true }); });

app.get('/api/settings', (req, res) => {
  res.json({ hasPassword: auth.hasPassword(), isLocal: auth.isLocal(req), isRemote: auth.isRemote(req) });
});

app.post('/api/settings/password', wrap(async (req, res) => {
  const { current, password } = req.body;
  // Nga vetë PC-ja lejohet pa fjalëkalimin aktual (p.sh. kur është harruar).
  if (auth.hasPassword() && !auth.isLocal(req) && !auth.checkPassword(current || '')) throw new i18n.AppError('current_password_wrong');
  auth.setPassword(password || '');
  // Pajisja që e ndryshoi mbetet e kyçur.
  if (password) auth.login(req, res, password);
  res.json({ ok: true, hasPassword: auth.hasPassword() });
}));

// Kodi QR (SVG) për hapjen e panelit nga celulari.
app.get('/api/qr', wrap(async (req, res) => {
  const text = String(req.query.text || '').slice(0, 300);
  if (!/^https?:\/\//.test(text)) throw new Error('bad url');
  res.type('image/svg+xml').send(await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }));
}));

// ---------- Skedarët që TV-të i shkarkojnë (me header-at DLNA) ----------
app.use('/media', express.static(media.MEDIA_DIR, {
  acceptRanges: true,
  setHeaders(res, file) {
    // Mime-i i vërtetë i skedarit; profili JPEG_LRG vetëm për JPEG.
    const { mimeOf, dlnaFeatures } = require('./dlna');
    const mime = mimeOf({ file });
    res.setHeader('transferMode.dlna.org', mime.startsWith('image/') ? 'Interactive' : 'Streaming');
    res.setHeader('contentFeatures.dlna.org', dlnaFeatures(mime));
    res.setHeader('Access-Control-Allow-Origin', '*');
  },
}));
app.use('/thumbs', express.static(media.THUMB_DIR, { maxAge: '7d' }));

// ---------- API: media ----------
app.get('/api/media', (req, res) => res.json(db.media));

app.post('/api/media', upload.array('files', 50), wrap(async (req, res) => {
  const added = [];
  const errors = [];
  for (const f of req.files || []) {
    try { added.push(media.addUpload(f)); } catch (e) { errors.push(i18n.message(e, i18n.pickLang(req))); }
  }
  res.json({ added, errors });
}));

app.patch('/api/media/:id', wrap(async (req, res) => {
  const m = db.media.find((x) => x.id === req.params.id);
  if (!m) throw new i18n.AppError('media_not_found');
  if (req.body.name) m.name = String(req.body.name).slice(0, 120);
  // Orari i elementit: kur shfaqet (p.sh. menuja e drekës 11:00–15:00). null = gjithmonë.
  if ('schedule' in req.body) {
    m.schedule = require('./schedule').clean(req.body.schedule);
    tvs.mediaChanged(m.id);
  }
  require('./store').save();
  res.json(m);
}));

app.delete('/api/media/:id', wrap(async (req, res) => {
  if (!media.remove(req.params.id)) throw new i18n.AppError('media_not_found');
  tvs.mediaChanged(req.params.id);
  res.json({ ok: true });
}));

// ---------- API: TV ----------
app.post('/api/tvs/:id/check', wrap(async (req, res) => res.json(await tvs.check(req.params.id))));
app.get('/api/tvs', (req, res) => res.json({ scanning: tvs.isScanning(), tvs: tvs.list(), hidden: tvs.hidden() }));

app.post('/api/tvs/scan', wrap(async (req, res) => {
  await tvs.scan();
  res.json({ tvs: tvs.list() });
}));

app.post('/api/tvs/manual', wrap(async (req, res) => {
  const tv = await tvs.addManual(req.body.address);
  res.json(tv);
}));

app.patch('/api/tvs/:id', wrap(async (req, res) => {
  tvs.configure(req.params.id, req.body || {});
  res.json({ ok: true });
}));

// TV e fshehur (e hequr nga lista) kthehet sërish.
app.post('/api/tvs/:id/restore', wrap(async (req, res) => {
  await tvs.restore(req.params.id);
  res.json({ ok: true });
}));

app.delete('/api/tvs/:id', wrap(async (req, res) => {
  tvs.forget(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/play', wrap(async (req, res) => {
  const { mediaIds, loop, photoSeconds } = req.body;
  await tvs.playList(req.params.id, mediaIds || [], { loop, photoSeconds });
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/stop', wrap(async (req, res) => {
  await tvs.stop(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/volume', wrap(async (req, res) => {
  await tvs.setVolume(req.params.id, Number(req.body.level));
  res.json({ ok: true });
}));

app.get('/api/tvs/:id/volume', wrap(async (req, res) => {
  res.json({ level: await tvs.refreshVolume(req.params.id) });
}));

// Dërgo të njëjtën përmbajtje në disa TV njëherësh.
app.post('/api/broadcast', wrap(async (req, res) => {
  const { tvIds = [], mediaIds = [], loop, photoSeconds, action } = req.body;
  const results = await Promise.all(tvIds.map(async (id) => {
    try {
      if (action === 'stop') await tvs.stop(id);
      else await tvs.playList(id, mediaIds, { loop, photoSeconds });
      return { id, ok: true };
    } catch (e) {
      return { id, ok: false, error: i18n.message(e, i18n.pickLang(req)) };
    }
  }));
  res.json({ results });
}));

// ---------- Lidhja me serverin qendror (vetëm nga ky PC) ----------
const localOnly = (req, res, next) => (auth.isLocal(req) ? next()
  : res.status(403).json({ error: i18n.t('local_only', i18n.pickLang(req)) }));
app.get('/api/hub', localOnly, (req, res) => res.json(hub.status()));

// Përditësimi i programit (statusi shihet edhe nga larg; instalimi vetëm nga PC ose admini).
const updater = require('./updater');
app.get('/api/update', (req, res) => res.json(updater.status()));
app.post('/api/update/install', localOnly, wrap(async (req, res) => { await updater.installNow(); res.json(updater.status()); }));
app.post('/api/update/auto', localOnly, wrap(async (req, res) => { updater.setAuto(!!req.body.auto); res.json(updater.status()); }));
app.post('/api/hub/connect', localOnly, wrap(async (req, res) => res.json(await hub.link(req.body || {}))));
app.post('/api/hub/disconnect', localOnly, wrap(async (req, res) => res.json(hub.unlink())));

// Ndalimi i serverit (vetëm nga i njëjti PC).
app.post('/api/shutdown', (req, res) => {
  if (!auth.isLocal(req)) return res.status(403).json({ error: i18n.t('local_only', i18n.pickLang(req)) });
  res.json({ ok: true });
  console.log('Ndalim i kërkuar nga përdoruesi');
  setTimeout(() => process.exit(0), 300);
});

app.get('/api/info', (req, res) => {
  res.json({
    app: 'hegart-media-hub',
    ffmpeg: media.hasFfmpeg(),
    addresses: lanAddresses(),
    networks: networkAddresses(),
    port: tvs.PORT,
    version: require('../package.json').version,
    hasPassword: auth.hasPassword(),
  });
});

// ---------- Paneli web ----------
app.use(express.static(paths.PUBLIC_DIR));

function lanAddresses() {
  return networkAddresses().filter((n) => n.kind === 'lan').map((n) => n.address);
}

/**
 * Adresat e këtij PC-je: "lan" (WiFi/Ethernet) dhe "tailscale" (100.64.0.0/10, qasje nga jashtë).
 * Rrjetet shtëpiake 192.168.x renditen të parat; adresat virtuale (Hyper-V, VPN) në fund.
 */
function networkAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family !== 'IPv4' || i.internal || i.address.startsWith('169.254.')) continue;
      const [a, b] = i.address.split('.').map(Number);
      const tailscale = a === 100 && b >= 64 && b <= 127;
      const virtual = /vEthernet|VirtualBox|VMware|docker|WSL|Hyper-V|vboxnet|br-|veth/i.test(name);
      const rank = tailscale ? 9 : virtual ? 8 : a === 192 && b === 168 ? 0 : a === 10 ? 1 : 2;
      out.push({ address: i.address, interface: name, kind: tailscale ? 'tailscale' : 'lan', rank });
    }
  }
  return out.sort((x, y) => x.rank - y.rank).map(({ rank, ...n }) => n);
}

media.ffmpegReady.then(() => {
  const server = app.listen(tvs.PORT, '0.0.0.0', () => {
    const addrs = lanAddresses();
    console.log('\n  Hegart Media Hub po punon ✅');
    console.log(`  Hape në këtë PC:      http://localhost:${tvs.PORT}`);
    for (const a of addrs) console.log(`  Nga telefoni (WiFi):  http://${a}:${tvs.PORT}`);
    console.log(`  FFmpeg: ${media.hasFfmpeg() ? 'aktiv (videot konvertohen automatikisht)' : 'NUK u gjet — videot nuk konvertohen'}\n`);
    console.log(`  Të dhënat: ${paths.DATA_DIR}\n`);
    tvs.start();
    hub.start({ port: tvs.PORT, version: require('../package.json').version, tvs });
    if (paths.isPackaged && !ARGS.includes('--background')) openBrowser(LOCAL_URL);
  });
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Porti ${tvs.PORT} është i zënë nga një program tjetër.` : e.message);
    process.exit(1);
  });
});
}
