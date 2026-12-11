// Test i plotë: serveri qendror + programi i lokalit + TV e simuluar, të gjitha në këtë kompjuter.
// Përdorimi (nga dosja central/):  npm test
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const signing = require('../update-sign');
// Nënshkrimi i testit bëhet me çelësin e vërtetë të Mac-ut (s'ka "derë të pasme" për testet).
const SIGN_KEY = fs.readFileSync(process.env.HMH_SIGNING_KEY || path.join(os.homedir(), '.hegart-media-hub', 'update-signing-key.pem'), 'utf8');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const ROOT = path.join(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-e2e-'));
const C = 'http://127.0.0.1:18098';
const L = 'http://127.0.0.1:18080';
const L2 = 'http://127.0.0.1:18081';
const procs = [];

function run(name, file, args, env, cwd) {
  const p = spawn(process.execPath, [file, ...args], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = fs.createWriteStream(path.join(TMP, `${name}.log`));
  p.stdout.pipe(log); p.stderr.pipe(log);
  procs.push(p);
  return p;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, what = 'condition') {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await sleep(250);
  }
  throw new Error(`timeout: ${what} (${last?.message || JSON.stringify(last)})`);
}

class Client {
  constructor(base) { this.base = base; this.cookies = {}; }
  async req(method, url, body, extra = {}) {
    const headers = { ...(extra.headers || {}) };
    const c = Object.entries(this.cookies).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ');
    if (c) headers.cookie = c;
    let payload = body;
    if (body && !(body instanceof FormData)) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch(this.base + url, { method, headers, body: payload, redirect: 'manual' });
    for (const sc of r.headers.getSetCookie()) {
      const [kv] = sc.split(';');
      const [k, ...v] = kv.split('=');
      this.cookies[k.trim()] = v.join('=');
    }
    const text = await r.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { status: r.status, data, headers: r.headers, text };
  }
  get(u, o) { return this.req('GET', u, undefined, o); }
  post(u, b, o) { return this.req('POST', u, b, o); }
  patch(u, b) { return this.req('PATCH', u, b); }
}

const step = (m) => console.log(`▶ ${m}`);

(async () => {
  run('central', path.join(ROOT, 'central', 'server.js'), [], { PORT: '18098', DATA_DIR: path.join(TMP, 'central') }, path.join(ROOT, 'central'));
  run('local', path.join(ROOT, 'server', 'index.js'), [], { PORT: '18080', TVMH_DATA: path.join(TMP, 'local'), TVMH_HUB_STATUS_MS: '1000' }, ROOT);
  // PC e dytë me afat offline 3 sekonda (në vend të 7 ditëve).
  run('local2', path.join(ROOT, 'server', 'index.js'), [], { PORT: '18081', TVMH_DATA: path.join(TMP, 'local2'), TVMH_HUB_MAX_OFFLINE_MS: '3000', TVMH_HUB_CHECK_MS: '300' }, ROOT);
  run('cast', path.join(ROOT, 'tools', 'fake-cast.js'), ['--port', '19009'], {}, ROOT);
  run('tv', path.join(ROOT, 'tools', 'fake-tv.js'), ['--port', '19197', '--name', '[TV] Samsung E2E', '--ip', '127.0.0.1'], {}, ROOT);
  // Samsung Smart Signage (QB43C): refuzon profilet DLNA dhe, me "Netzwerksperre", çdo komandë.
  run('tvsig', path.join(ROOT, 'tools', 'fake-tv.js'), ['--port', '19198', '--name', '[TV] Signage E2E', '--ip', '127.0.0.1', '--strict', '--blocked'], {}, ROOT);
  await until(async () => (await fetch(`${C}/hub/api/health`)).ok, 10000, 'central up');
  await until(async () => (await fetch(`${L}/api/info`)).ok, 20000, 'local up');
  await until(async () => (await fetch(`${L2}/api/info`)).ok, 20000, 'local2 up');

  const admin = new Client(C);
  const shop = new Client(C);
  const local = new Client(L);

  step('pa hyrje: / → /hub/setup, API → 401');
  let r = await admin.get('/');
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/hub/setup');
  assert.equal((await admin.get('/api/tvs')).status, 401);

  step('setup nga Cloudflare refuzohet; nga LAN krijohet admini');
  r = await admin.post('/hub/api/setup', { username: 'admin', password: 'admin-pass-123' }, { headers: { 'cf-connecting-ip': '1.2.3.4' } });
  assert.equal(r.data.error, 'setup_lan_only');
  r = await admin.post('/hub/api/setup', { username: 'admin', password: 'admin-pass-123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await admin.post('/hub/api/setup', { username: 'admin2', password: 'admin-pass-123' });
  assert.equal(r.data.error, 'setup_done');

  step('admini krijon lokalin');
  r = await admin.post('/hub/api/admin/locations', { name: 'Bar Test', username: 'bar-test', password: 'bar-pass-123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const locId = r.data.id;
  r = await admin.post('/hub/api/admin/locations', { name: 'X', username: 'bar-test', password: 'bar-pass-123' });
  assert.equal(r.data.error, 'username_taken');

  step('përdoruesi i lokalit s\'hyn dot te API e adminit; paneli → offline');
  r = await shop.post('/hub/api/login', { username: 'bar-test', password: 'gabim-123' });
  assert.equal(r.data.error, 'wrong_login');
  r = await shop.post('/hub/api/login', { username: 'Bar-Test', password: 'bar-pass-123' });
  assert.equal(r.status, 200);
  assert.equal((await shop.get('/hub/api/admin/locations')).status, 403);
  assert.equal((await shop.get('/api/tvs')).data.error, 'pc_offline');

  step('PC-ja e lokalit lidhet (admini s\'mund të përdoret si lokal)');
  r = await local.post('/api/hub/connect', { url: C, username: 'admin', password: 'admin-pass-123' });
  assert.equal(r.status, 400); assert.match(r.data.error, /admin/i);
  r = await local.post('/api/hub/connect', { url: C, username: 'bar-test', password: 'bar-pass-123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await local.get('/api/hub')).data.state === 'online', 10000, 'agent online');
  const saved = JSON.parse(fs.readFileSync(path.join(TMP, 'local', 'db.json'), 'utf8'));
  assert.ok(saved.settings.hub.token && !JSON.stringify(saved).includes('bar-pass-123'), 'token ruhet, fjalëkalimi jo');

  step('TV e simuluar shtohet në PC');
  r = await local.post('/api/tvs/manual', { address: '127.0.0.1:19197' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const tvId = r.data.id;

  step('nga larg: paneli, TV-të, ngarkimi, dërgimi');
  r = await shop.get('/');
  assert.equal(r.status, 200); assert.match(r.text, /hub\/remote\.js/); assert.match(r.text, /Hegart Media Hub/);
  r = await shop.get('/styles.css');
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /css/);
  r = await shop.get('/api/tvs');
  assert.ok(r.data.tvs.some((x) => /Samsung E2E/.test(x.name)));
  r = await shop.get('/api/settings');
  assert.equal(r.data.isLocal, false); assert.equal(r.data.isRemote, true);
  // Foto PNG e vogël + një skedar 3 MB (kalon në disa copa).
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  const fd = new FormData();
  fd.append('files', new Blob([png], { type: 'image/png' }), 'foto.png');
  r = await shop.post('/api/media', fd);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.added.length, 1, JSON.stringify(r.data));
  const big = new FormData();
  big.append('files', new Blob([Buffer.alloc(3 * 1024 * 1024, 7)], { type: 'application/octet-stream' }), 'e-madhe.xyz');
  r = await shop.post('/api/media', big);
  assert.equal(r.status, 200); assert.equal(r.data.errors.length, 1, 'formati i panjohur refuzohet pas ngarkimit të plotë');
  const media = await until(async () => {
    const m = (await shop.get('/api/media')).data;
    return m.length && m.every((x) => x.status === 'ready') && m;
  }, 30000, 'media ready');
  if (media[0].thumb) {
    r = await shop.get(`/thumbs/${media[0].thumb}`);
    assert.equal(r.status, 200);
  }
  r = await shop.post(`/api/tvs/${tvId}/play`, { mediaIds: [media[0].id], loop: true, photoSeconds: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await shop.get('/api/tvs')).data.tvs.find((x) => x.id === tvId).playback?.state === 'playing', 10000, 'playing');

  step('TV Signage që e bllokon PC-në: mesazh i qartë, "Kontrollo lidhjen", pastaj luan me metadata të thjeshtë');
  const sigCtl = async (on) => (await fetch(`http://127.0.0.1:19198/_block?on=${on ? 1 : 0}`)).json();
  r = await local.post('/api/tvs/manual', { address: '127.0.0.1:19198' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const sigId = r.data.id;
  r = await local.post(`/api/tvs/${sigId}/check`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.result, 'blocked', r.data.details);
  assert.ok(r.data.pcIp, 'IP-ja e PC-së jepet për udhëzimin');
  assert.match(r.data.details, /GetTransportInfo: HTTP 400 \(UPnP 402/);
  r = await local.post(`/api/tvs/${sigId}/play`, { mediaIds: [media[0].id], loop: true, photoSeconds: 5 });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /bllokon këtë PC|blocking this PC/, `mesazh i qartë, jo "402 Invalid Args": ${r.data.error}`);
  r = await local.get('/api/tvs');
  assert.equal(r.data.tvs.find((x) => x.id === sigId).playback.errorKey, 'tv_blocked');
  await sigCtl(false);
  r = await local.post(`/api/tvs/${sigId}/check`);
  assert.equal(r.data.result, 'ok', r.data.details);
  assert.equal(r.data.mode, 'simple', 'metadata me profil DLNA refuzohet, e thjeshta pranohet');
  r = await local.post(`/api/tvs/${sigId}/play`, { mediaIds: [media[0].id], loop: true, photoSeconds: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const sigState = await until(async () => { const x = await sigCtl(false); return x.state === 'PLAYING' && x; }, 10000, 'signage plays');
  assert.match(sigState.meta, /http-get:\*:image\/jpeg:\*/);
  assert.doesNotMatch(sigState.meta, /DLNA\.ORG_PN|size=/);
  // Header-i i medias: mime i vërtetë, JPEG_LRG vetëm për JPEG.
  r = await fetch(`${L}/media/${encodeURIComponent(media[0].file)}`, { method: 'HEAD' });
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.match(r.headers.get('contentfeatures.dlna.org'), /^DLNA\.ORG_PN=JPEG_LRG;/);

  step('fshirja e të gjitha mediave të një playlist-e ndal luajtjen (pa cikël të pafund)');
  const del = new FormData();
  del.append('files', new Blob([png], { type: 'image/png' }), 'per-fshirje.png');
  r = await local.post('/api/media', del);
  const delId = r.data.added[0].id;
  await until(async () => (await local.get('/api/media')).data.find((x) => x.id === delId)?.status === 'ready', 20000, 'delete media ready');
  r = await local.post(`/api/tvs/${sigId}/play`, { mediaIds: [delId], loop: true, photoSeconds: 3 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await local.req('DELETE', `/api/media/${delId}`);
  assert.equal(r.status, 200);
  await until(async () => !(await local.get('/api/tvs')).data.tvs.find((x) => x.id === sigId).playback, 5000, 'playback stopped');
  await sleep(4000);
  r = await local.get('/api/tvs');
  assert.equal(r.status, 200, 'programi punon ende');
  assert.equal(r.data.tvs.find((x) => x.id === sigId).playback, null);
  r = await local.req('DELETE', `/api/tvs/${sigId}`);

  step('TV me Google Cast (TCL/Chromecast): shtohet, luan, volumi');
  const castState = async () => (await fetch('http://127.0.0.1:19010/')).json();
  r = await local.post('/api/tvs/manual', { address: 'cast://127.0.0.1:19009' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const castId = r.data.id;
  r = await local.get('/api/tvs');
  assert.equal(r.data.tvs.find((x) => x.id === castId).kind, 'cast');
  r = await shop.post(`/api/tvs/${castId}/play`, { mediaIds: [media[0].id], loop: true, photoSeconds: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await castState()).playing, 5000, 'cast playing');
  assert.match((await castState()).loads[0], /\/media\//);
  r = await shop.post(`/api/tvs/${castId}/volume`, { level: 55 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await castState()).volume, 0.55);

  step('shtigjet lokale janë të bllokuara nga larg');
  assert.equal((await shop.post('/api/shutdown')).status, 403);
  assert.equal((await shop.get('/api/hub')).status, 403);
  r = await local.get('/api/hub', { headers: { 'x-mh-agent': 'fake' } });
  assert.ok([401, 403].includes(r.status), 'header i rremë nuk e bën kërkesën lokale');
  assert.equal((await shop.get('/login.html')).headers.get('location'), '/hub/login');

  step('admini sheh statusin dhe hap panelin e lokalit');
  r = await until(async () => {
    const l = (await admin.get('/hub/api/admin/locations')).data.find((x) => x.id === locId);
    return l.online && l.tvs?.list.some((x) => /Samsung E2E/.test(x.name) && x.playing) && l;
  }, 10000, 'status in admin');
  assert.ok(r.tvs.online >= 1);
  assert.equal((await admin.get('/')).headers.get('location'), '/hub/admin');
  r = await admin.post(`/hub/api/admin/open/${locId}`);
  assert.equal(r.status, 200);
  r = await admin.get('/api/tvs');
  assert.ok(r.data.tvs.some((x) => x.id === tvId));
  r = await admin.get('/hub/api/me');
  assert.equal(r.data.location.name, 'Bar Test'); assert.equal(r.data.location.online, true);

  step('përditësimi: admini publikon versionin, PC-ja e shkarkon dhe e verifikon');
  const raw = (url, buf) => fetch(C + url, { method: 'POST', headers: { cookie: Object.entries(admin.cookies).map(([k, v]) => `${k}=${v}`).join('; '), 'content-type': 'application/octet-stream' }, body: buf });
  r = await raw('/hub/api/admin/update?version=1.0.0', Buffer.from('nuk-eshte-exe'));
  assert.equal((await r.json()).error, 'not_installer');
  const fakeExe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(300000, 3)]);
  // Pa nënshkrim, me nënshkrim të një skedari tjetër ose të një versioni tjetër → refuzohet.
  r = await raw('/hub/api/admin/update?filename=HegartMediaHub-Setup-99.0.0.exe', fakeExe);
  assert.equal((await r.json()).error, 'bad_signature', 'pa nënshkrim refuzohet');
  const otherSig = signing.sign('99.0.0', sha(Buffer.from('tjeter')), SIGN_KEY);
  r = await raw(`/hub/api/admin/update?filename=HegartMediaHub-Setup-99.0.0.exe&sig=${encodeURIComponent(otherSig)}`, fakeExe);
  assert.equal((await r.json()).error, 'bad_signature', 'nënshkrimi i një skedari tjetër refuzohet');
  const sig98 = signing.sign('98.0.0', sha(fakeExe), SIGN_KEY);
  r = await raw(`/hub/api/admin/update?filename=HegartMediaHub-Setup-99.0.0.exe&sig=${encodeURIComponent(sig98)}`, fakeExe);
  assert.equal((await r.json()).error, 'bad_signature', 'nënshkrimi i një versioni tjetër refuzohet');
  // Një çelës tjetër (p.sh. i një sulmuesi) refuzohet edhe nga PC-ja.
  const evil = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
  assert.equal(signing.verify('99.0.0', sha(fakeExe), signing.sign('99.0.0', sha(fakeExe), evil)), false, 'çelës i huaj');
  const goodSig = signing.sign('99.0.0', sha(fakeExe), SIGN_KEY);
  r = await raw(`/hub/api/admin/update?filename=HegartMediaHub-Setup-99.0.0.exe&sig=${encodeURIComponent(goodSig)}`, fakeExe);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).update.version, '99.0.0');
  assert.equal((await fetch(`${C}/hub/api/agent/update/file`)).status, 401, 'instaluesi s\'shkarkohet pa token');
  r = await until(async () => {
    const u = (await local.get('/api/update')).data;
    return u.latest?.version === '99.0.0' && u.state === 'ready' && u;
  }, 15000, 'update downloaded');
  const dl = fs.readFileSync(path.join(TMP, 'local', 'update', 'HegartMediaHub-Setup-99.0.0.exe'));
  assert.ok(dl.equals(fakeExe), 'instaluesi i shkarkuar është identik');
  await until(async () => {
    const l = (await admin.get('/hub/api/admin/locations')).data.find((x) => x.id === locId);
    return l.update?.state === 'ready';
  }, 10000, 'admin sees update state');
  assert.equal((await shop.post('/api/update/install')).status, 403, 'instalimi s\'niset nga larg përmes panelit');

  step('paneli lokal: nga rrjeti vetëm me fjalëkalim; faqet e huaja refuzohen');
  const lanIp = Object.values(os.networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal)?.address;
  if (lanIp) {
    const LAN = `http://${lanIp}:18080`;
    assert.equal((await fetch(`${LAN}/api/tvs`)).status, 401, 'pa fjalëkalim: rrjeti s\'hyn');
    assert.equal((await fetch(`${LAN}/`, { redirect: 'manual' })).headers.get('location'), '/login.html');
    assert.equal((await fetch(`${LAN}/media/x.jpg`)).status === 401, false, 'TV-të marrin ende /media/');
    r = await fetch(`${LAN}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: '' }) });
    assert.match((await r.json()).error, /fjalëkalim|password/i, 'hyrja pa fjalëkalim të vendosur refuzohet');
    assert.equal((await (await fetch(`${LAN}/api/login-info`)).json()).hasPassword, false);
    r = await local.post('/api/settings/password', { password: 'panel-pass-1' });
    assert.equal(r.status, 200);
    r = await fetch(`${LAN}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'panel-pass-1' }) });
    assert.equal(r.status, 200, 'me fjalëkalim rrjeti hyn');
    const ck = r.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(`${LAN}/api/tvs`, { headers: { cookie: ck } })).status, 200);
    r = await local.post('/api/settings/password', { password: '' });
    assert.equal((await fetch(`${LAN}/api/tvs`, { headers: { cookie: ck } })).status, 401, 'pa fjalëkalim cookie-t e vjetra s\'vlejnë');
  } else console.log('   (s\'ka IP LAN — kapërcehet pjesa e rrjetit)');
  // DNS rebinding: Host i huaj nga vetë PC-ja → 403.
  const hostStatus = await new Promise((res, rej) => http.get({ host: '127.0.0.1', port: 18080, path: '/api/tvs', headers: { host: 'evil.example:18080' } }, (x) => { x.resume(); res(x.statusCode); }).on('error', rej));
  assert.equal(hostStatus, 403, 'Host i huaj refuzohet');
  r = await fetch(`${L}/api/tvs/scan`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403, 'POST nga një faqe e huaj refuzohet');
  r = await fetch(`${L}/api/tvs`, { headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 200, 'GET-i i thjeshtë s\'preket');

  step('përmbajtja qendrore: admini dërgon foto te lokali, PC-ja e shton te biblioteka');
  r = await raw('/hub/api/admin/content?filename=skript.js', Buffer.from('x'));
  assert.equal((await r.json()).error, 'unsupported_file');
  r = await raw(`/hub/api/admin/content?filename=${encodeURIComponent('Menuja e drekës.png')}`, png);
  const item = await r.json();
  assert.ok(item.id, JSON.stringify(item));
  assert.equal((await fetch(`${C}/hub/api/agent/content/${item.id}`)).status, 401);
  r = await admin.post(`/hub/api/admin/content/${item.id}/send`, { locations: [locId] });
  assert.equal(r.data.sent, 1);
  await until(async () => (await local.get('/api/media')).data.some((m) => m.name === 'Menuja e drekës' && m.status === 'ready'), 20000, 'content in library');
  await until(async () => (await admin.get('/hub/api/admin/content')).data.find((c) => c.id === item.id).pendingAt.length === 0, 5000, 'content acked');
  r = await admin.req('DELETE', `/hub/api/admin/content/${item.id}`);
  assert.equal(r.status, 200);

  step('ndryshimi i fjalëkalimit nxjerr jashtë sesionet, PC-ja mbetet e lidhur');
  r = await admin.patch(`/hub/api/admin/locations/${locId}`, { password: 'bar-pass-456' });
  assert.equal(r.status, 200);
  assert.equal((await shop.get('/api/tvs')).status, 401);
  r = await shop.post('/hub/api/login', { username: 'bar-test', password: 'bar-pass-456' });
  assert.equal(r.status, 200);
  assert.equal((await shop.get('/api/tvs')).status, 200);

  step('bllokimi: PC-ja shkëputet, hyrja refuzohet, programi në PC kyçet');
  await admin.patch(`/hub/api/admin/locations/${locId}`, { blocked: true });
  await until(async () => (await local.get('/api/lock')).data.locked === 'blocked', 5000, 'program locked');
  assert.equal((await shop.get('/api/tvs')).status, 401);
  r = await shop.post('/hub/api/login', { username: 'bar-test', password: 'bar-pass-456' });
  assert.equal(r.data.error, 'blocked');
  r = await local.get('/api/tvs');
  assert.equal(r.status, 423); assert.equal(r.data.locked, true);
  r = await local.get('/');
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/locked.html');
  assert.equal((await local.get('/locked.html')).status, 200);
  await until(async () => !(await castState()).playing, 5000, 'cast stopped by lock');
  assert.equal((await local.post('/api/hub/disconnect')).status, 423, 'PC-ja s\'shkëputet dot vetë gjatë kyçjes');
  assert.equal((await local.get(`/media/${media[0].file || 'x'}`)).status, 302, 'TV-të s\'marrin media gjatë kyçjes');
  r = await local.post('/api/lock/relink', { url: C, username: 'bar-test', password: 'bar-pass-456' });
  assert.equal(r.status, 400, 'lokali i bllokuar nuk lidhet dot sërish');
  // Kyçja mbetet edhe pas rindezjes (ruhet në db.json).
  assert.equal(JSON.parse(fs.readFileSync(path.join(TMP, 'local', 'db.json'), 'utf8')).settings.hub.locked, 'blocked');
  await admin.patch(`/hub/api/admin/locations/${locId}`, { blocked: false });

  step('zhbllokimi: programi hapet vetë dhe TV-ja vazhdon të luajë');
  // Pas zhbllokimit PC-ja provon vetë sërish (backoff).
  await until(async () => (await local.get('/api/hub')).data.state === 'online', 40000, 'agent back online');
  assert.equal((await local.get('/api/lock')).data.locked, null);
  await until(async () => (await local.get('/api/tvs')).data.tvs.find((x) => x.id === tvId).playback?.state === 'playing', 15000, 'playing again');
  await until(async () => (await castState()).playing, 15000, 'cast playing again');

  step('shkëputja nga admini: token-i anulohet');
  r = await admin.post(`/hub/api/admin/locations/${locId}/unlink`);
  assert.equal(r.data.hasPc, false);
  await until(async () => {
    const h = (await local.get('/api/hub')).data;
    return h.state === 'revoked' && !h.linked;
  }, 5000, 'agent revoked');

  step('rregulli offline: PC-ja pa lidhje përtej afatit kyçet, lidhja e re e hap');
  const local2 = new Client(L2);
  r = await admin.post('/hub/api/admin/locations', { name: 'Bar Dy', username: 'bar-dy', password: 'bar-dy-123' });
  const loc2 = r.data.id;
  r = await local2.post('/api/hub/connect', { url: C, username: 'bar-dy', password: 'bar-dy-123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await local2.get('/api/hub')).data.state === 'online', 10000, 'local2 online');
  await sleep(3500);
  assert.equal((await local2.get('/api/lock')).data.locked, null, 'e lidhur = s\'kyçet');
  await admin.post(`/hub/api/admin/locations/${loc2}/unlink`);
  await until(async () => (await local2.get('/api/lock')).data.locked === 'offline', 8000, 'offline lock');
  r = await local2.post('/api/lock/relink', { url: C, username: 'bar-dy', password: 'bar-dy-123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await local2.get('/api/lock')).data.locked === null, 10000, 'unlocked after relink');

  step('fshirja e lokalit kyç programin në PC');
  await admin.req('DELETE', `/hub/api/admin/locations/${loc2}`);
  await until(async () => (await local2.get('/api/lock')).data.locked === 'deleted', 5000, 'deleted lock');

  step('kufizimi i provave të hyrjes');
  const bad = new Client(C);
  let last;
  for (let i = 0; i < 11; i++) last = await bad.post('/hub/api/login', { username: 'admin', password: 'gabim-gabim' }, { headers: {} });
  assert.equal(last.data.error, 'too_many_attempts');

  console.log('\n✅ Të gjitha testet kaluan');
  cleanup(0);
})().catch((e) => {
  console.error('\n❌', e.stack || e);
  for (const f of fs.readdirSync(TMP).filter((x) => x.endsWith('.log'))) {
    console.error(`\n--- ${f} ---\n${fs.readFileSync(path.join(TMP, f), 'utf8').slice(-3000)}`);
  }
  cleanup(1);
});

function cleanup(code) {
  for (const p of procs) { try { p.kill(); } catch {} }
  setTimeout(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} process.exit(code); }, 500);
}
