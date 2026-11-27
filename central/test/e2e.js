// Test i plotë: serveri qendror + programi i lokalit + TV e simuluar, të gjitha në këtë kompjuter.
// Përdorimi (nga dosja central/):  npm test
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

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
  assert.equal(r.status, 403, 'header i rremë nuk e bën kërkesën lokale');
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
