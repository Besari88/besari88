// Hegart Media Hub — serveri qendror (media.hegart.de).
//
// - Llogaritë: admini dhe një përdorues për çdo lokal.
// - PC-ja e çdo lokali lidhet vetë këtu me WebSocket (lidhje dalëse, pa porte në router).
// - Paneli i lokalit hapet nga kudo: çdo kërkesë HTTP kalon përmes WebSocket-it te PC-ja.
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const store = require('./store');
const auth = require('./auth');
const P = require('./protocol');
const files = require('./files');

const PORT = Number(process.env.PORT) || 8098;
const VERSION = require('./package.json').version;
const PUBLIC = path.join(__dirname, 'public');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', false);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

const json = express.json({ limit: '50kb' });
const fail = (res, status, key, extra = {}) => res.status(status).json({ error: key, ...extra });
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  if (e instanceof auth.AppError) return fail(res, e.status, e.key, e.extra);
  if (e instanceof files.FileError) return fail(res, e.status, e.key);
  console.error(e);
  fail(res, 500, 'server_error');
});

// ---------- Lidhjet me PC-të e lokaleve ----------
/** locationId -> Agent */
const agents = new Map();

class Agent {
  constructor(ws, loc, hello) {
    this.ws = ws;
    this.locId = loc.id;
    this.version = String(hello.version || '').slice(0, 20);
    this.machine = String(hello.machine || '').slice(0, 80);
    this.connectedAt = Date.now();
    this.status = null;
    this.streams = new Map();
    this.nextId = 1;
  }
  send(buf) { if (this.ws.readyState === 1) this.ws.send(buf); }
  close(code, reason) {
    try { this.ws.close(code, reason); } catch {}
    setTimeout(() => { try { this.ws.terminate(); } catch {} }, 2000);
  }
}

function kickAgent(locId, code = 4001, reason = 'revoked') {
  const a = agents.get(locId);
  if (a) a.close(code, reason);
}

function onlineInfo(loc) {
  const a = agents.get(loc.id);
  return {
    online: !!a,
    connectedAt: a?.connectedAt || null,
    version: a?.version || loc.lastVersion || null,
    machine: a?.machine || loc.lastMachine || null,
    tvs: a?.status?.tvs || loc.lastStatus?.tvs || null,
    lastSeen: a ? Date.now() : loc.lastSeen || null,
  };
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  let agent = null;
  const authTimer = setTimeout(() => ws.close(4000, 'auth timeout'), 10000);

  ws.on('message', (data, isBinary) => {
    if (!agent) {
      // Mesazhi i parë: {t:'auth', token, version, machine}
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return ws.close(4000, 'bad auth'); }
      const loc = msg?.t === 'auth' ? auth.locationByAgentToken(msg.token) : null;
      clearTimeout(authTimer);
      if (!loc) { ws.send(JSON.stringify({ t: 'error', code: 'revoked' })); return ws.close(4001, 'revoked'); }
      if (loc.blocked) { ws.send(JSON.stringify({ t: 'error', code: 'blocked' })); return ws.close(4003, 'blocked'); }
      // Vetëm një PC për lokal: lidhja e vjetër mbyllet.
      const old = agents.get(loc.id);
      if (old) old.close(4002, 'replaced');
      agent = new Agent(ws, loc, msg);
      agents.set(loc.id, agent);
      loc.lastVersion = agent.version;
      loc.lastMachine = agent.machine;
      loc.lastSeen = Date.now();
      store.save();
      ws.send(JSON.stringify({ t: 'ok', name: loc.name, username: loc.username, update: files.updateManifest() }));
      sendPending(agent, loc);
      console.log(`[agent] u lidh: ${loc.username} (${agent.machine}, v${agent.version}) nga ${auth.clientIp(req)}`);
      return;
    }
    if (!isBinary) {
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.t === 'status' && msg.tvs) {
        agent.status = { tvs: sanitizeTvs(msg.tvs), update: sanitizeUpdate(msg.update), at: Date.now() };
      } else if (msg.t === 'content-ack' && typeof msg.id === 'string') {
        // PC-ja e mori elementin (ose e kishte): hiqet nga radha e lokalit.
        const loc = store.findUser(agent.locId);
        if (loc?.pendingContent) {
          loc.pendingContent = loc.pendingContent.filter((x) => x !== msg.id);
          store.save();
        }
      }
      return;
    }
    let f;
    try { f = P.decode(data); } catch { return; }
    const s = agent.streams.get(f.id);
    if (!s) return;
    if (f.type === P.RES_HEAD) s.onHead(JSON.parse(f.payload.toString('utf8')));
    else if (f.type === P.RES_BODY) s.onBody(f.payload);
    else if (f.type === P.RES_END) s.onEnd();
    else if (f.type === P.ABORT) s.onAbort();
  });

  ws.on('close', () => {
    clearTimeout(authTimer);
    if (!agent) return;
    for (const s of agent.streams.values()) s.onAbort();
    agent.streams.clear();
    if (agents.get(agent.locId) === agent) {
      agents.delete(agent.locId);
      const loc = store.findUser(agent.locId);
      if (loc) {
        loc.lastSeen = Date.now();
        if (agent.status) loc.lastStatus = agent.status;
        store.save();
        console.log(`[agent] u shkëput: ${loc.username}`);
      }
    }
  });
  ws.on('error', () => {});
});

function sanitizeUpdate(u) {
  if (!u || typeof u !== 'object') return null;
  return {
    state: String(u.state || '').slice(0, 20),
    version: u.version ? String(u.version).slice(0, 20) : null,
    error: u.error ? String(u.error).slice(0, 200) : null,
    auto: u.auto !== false,
  };
}

function sendPending(agent, loc) {
  const items = files.pendingFor(loc);
  if (items.length) agent.send(JSON.stringify({ t: 'content', items }));
}

function sanitizeTvs(t) {
  const list = Array.isArray(t.list) ? t.list.slice(0, 50).map((x) => ({
    name: String(x.name || '').slice(0, 80),
    online: !!x.online,
    playing: x.playing ? String(x.playing).slice(0, 120) : null,
  })) : [];
  return { total: list.length, online: list.filter((x) => x.online).length, list };
}

// Kontroll i lidhjeve: Cloudflare mbyll lidhjet pa trafik; ping çdo 25 s.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch {}
  }
}, 25000).unref();

// ---------- API: hyrja ----------
app.get('/hub/api/me', (req, res) => {
  const u = auth.currentUser(req);
  if (!u) return res.json({ user: null, setup: !store.hasAdmin() });
  const out = { user: { id: u.id, username: u.username, role: u.role, name: u.name || u.username } };
  const loc = auth.selectedLocation(req, u);
  if (loc) out.location = { id: loc.id, name: loc.name, ...onlineInfo(loc) };
  res.json(out);
});

app.post('/hub/api/login', json, wrap(async (req, res) => {
  const u = auth.login(req, String(req.body.username || ''), String(req.body.password || ''));
  auth.setSession(req, res, u);
  res.json({ ok: true, role: u.role });
}));

app.post('/hub/api/logout', (req, res) => { auth.clearSession(req, res); res.json({ ok: true }); });

// Krijimi i adminit të parë: vetëm kur s'ka admin dhe vetëm nga rrjeti lokal (jo përmes Cloudflare).
app.post('/hub/api/setup', json, wrap(async (req, res) => {
  if (store.hasAdmin()) throw new auth.AppError('setup_done', 403);
  if (!auth.isLanRequest(req)) throw new auth.AppError('setup_lan_only', 403);
  const u = auth.createUser({ role: 'admin', username: req.body.username, password: req.body.password, name: req.body.username });
  auth.setSession(req, res, u);
  res.json({ ok: true });
}));

// ---------- API: PC-ja e lokalit merr token-in ----------
app.post('/hub/api/agent/login', json, wrap(async (req, res) => {
  const u = auth.login(req, String(req.body.username || ''), String(req.body.password || ''));
  if (u.role !== 'location') throw new auth.AppError('not_location', 403);
  const token = auth.issueAgentToken(u);
  kickAgent(u.id, 4002, 'replaced');
  console.log(`[agent] token i ri për ${u.username} (${String(req.body.machine || '').slice(0, 80)})`);
  res.json({ token, name: u.name, username: u.username });
}));

// ---------- API: shkarkimet e PC-së (me token-in e PC-së) ----------
function agentFromReq(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer (.+)$/);
  const loc = m ? auth.locationByAgentToken(m[1]) : null;
  if (!loc || loc.blocked) throw new auth.AppError('unauthorized', 401);
  return loc;
}

app.get('/hub/api/agent/update/latest', wrap(async (req, res) => {
  agentFromReq(req);
  res.json({ update: files.updateManifest() });
}));

app.get('/hub/api/agent/update/file', wrap(async (req, res) => {
  agentFromReq(req);
  const p = files.updatePath();
  if (!p) throw new auth.AppError('not_found', 404);
  res.sendFile(p, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
}));

app.get('/hub/api/agent/content/:id', wrap(async (req, res) => {
  const loc = agentFromReq(req);
  if (!(loc.pendingContent || []).includes(req.params.id) || !files.contentById(req.params.id)) throw new auth.AppError('not_found', 404);
  res.sendFile(files.contentPath(req.params.id), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
}));

// ---------- API: admini ----------
const adminApi = express.Router();
adminApi.use(json, (req, res, next) => {
  const u = auth.currentUser(req);
  if (!u) return fail(res, 401, 'login_required', { login: true });
  if (u.role !== 'admin') return fail(res, 403, 'admin_only');
  req.user = u;
  next();
});

const locationView = (l) => ({
  id: l.id, name: l.name, username: l.username, blocked: !!l.blocked, note: l.note || '',
  createdAt: l.createdAt, hasPc: !!l.agentTokenHash, pending: files.pendingFor(l).length,
  update: agents.get(l.id)?.status?.update || null, ...onlineInfo(l),
});

adminApi.get('/locations', (req, res) => {
  res.json(store.db.users.filter((u) => u.role === 'location').map(locationView)
    .sort((a, b) => a.name.localeCompare(b.name)));
});

adminApi.post('/locations', wrap(async (req, res) => {
  const u = auth.createUser({ role: 'location', username: req.body.username, password: req.body.password, name: req.body.name, note: req.body.note });
  res.json(locationView(u));
}));

function getLocation(id) {
  const l = store.findUser(id);
  if (!l || l.role !== 'location') throw new auth.AppError('not_found', 404);
  return l;
}

adminApi.patch('/locations/:id', wrap(async (req, res) => {
  const l = getLocation(req.params.id);
  const b = req.body;
  if (b.name !== undefined) l.name = auth.cleanName(b.name);
  if (b.note !== undefined) l.note = String(b.note).slice(0, 300);
  if (b.username !== undefined && b.username !== l.username) {
    l.username = auth.cleanUsername(b.username, l.id);
    auth.bumpSessions(l);
  }
  if (b.password) { auth.setPassword(l, b.password); auth.bumpSessions(l); }
  if (b.blocked !== undefined) {
    l.blocked = !!b.blocked;
    if (l.blocked) { auth.bumpSessions(l); kickAgent(l.id, 4003, 'blocked'); }
  }
  store.save();
  res.json(locationView(l));
}));

// Shkëput PC-në: token-i fshihet, PC-ja duhet të lidhet sërish me fjalëkalimin.
adminApi.post('/locations/:id/unlink', wrap(async (req, res) => {
  const l = getLocation(req.params.id);
  delete l.agentTokenHash;
  store.save();
  kickAgent(l.id, 4001, 'revoked');
  res.json(locationView(l));
}));

adminApi.delete('/locations/:id', wrap(async (req, res) => {
  const l = getLocation(req.params.id);
  store.db.users = store.db.users.filter((u) => u.id !== l.id);
  store.save();
  // 4004: PC-ja e kupton që lokali u mbyll dhe kyç programin.
  kickAgent(l.id, 4004, 'deleted');
  res.json({ ok: true });
}));

// ---------- Përditësimi i programit ----------
adminApi.get('/update', (req, res) => res.json({ update: files.updateManifest() }));

// Instaluesi dërgohet si trup i papërpunuar (fetch me body = File).
adminApi.post('/update', wrap(async (req, res) => {
  const m = await files.saveUpdate(req, {
    version: req.query.version, immediate: req.query.immediate === '1', notes: req.query.notes, filename: req.query.filename, sig: req.query.sig,
  });
  for (const a of agents.values()) a.send(JSON.stringify({ t: 'update', update: m }));
  console.log(`[update] versioni ${m.version} u ngarkua (${Math.round(m.size / 1048576)} MB)`);
  res.json({ update: m });
}));

adminApi.patch('/update', wrap(async (req, res) => {
  if (!store.db.update) throw new auth.AppError('not_found', 404);
  if (req.body.immediate !== undefined) store.db.update.immediate = !!req.body.immediate;
  store.save();
  const m = files.updateManifest();
  for (const a of agents.values()) a.send(JSON.stringify({ t: 'update', update: m }));
  res.json({ update: m });
}));

// "Përditëso tani" për një lokal (pa pritur natën).
adminApi.post('/locations/:id/update-now', wrap(async (req, res) => {
  const l = getLocation(req.params.id);
  const a = agents.get(l.id);
  if (!a) throw new auth.AppError('pc_offline', 409);
  if (!store.db.update) throw new auth.AppError('not_found', 404);
  a.send(JSON.stringify({ t: 'update-now', update: files.updateManifest() }));
  res.json({ ok: true });
}));

// ---------- Përmbajtja qendrore ----------
adminApi.get('/content', (req, res) => {
  const locs = store.db.users.filter((u) => u.role === 'location');
  res.json(files.contentList().map((c) => ({ ...c, pendingAt: locs.filter((l) => (l.pendingContent || []).includes(c.id)).map((l) => l.id) })));
});

adminApi.post('/content', wrap(async (req, res) => {
  res.json(await files.saveContent(req, req.query.filename));
}));

adminApi.delete('/content/:id', wrap(async (req, res) => {
  files.removeContent(req.params.id);
  res.json({ ok: true });
}));

// Dërgo elementin te lokalet e zgjedhura; PC-të offline e marrin kur lidhen.
adminApi.post('/content/:id/send', wrap(async (req, res) => {
  const c = files.contentById(req.params.id);
  if (!c) throw new auth.AppError('not_found', 404);
  const ids = Array.isArray(req.body.locations) ? req.body.locations : [];
  let n = 0;
  for (const id of ids) {
    const l = store.findUser(id);
    if (!l || l.role !== 'location') continue;
    l.pendingContent = [...new Set([...(l.pendingContent || []), c.id])];
    n++;
    const a = agents.get(l.id);
    if (a) sendPending(a, l);
  }
  store.save();
  res.json({ ok: true, sent: n });
}));

// Admini zgjedh panelin e cilit lokal hap.
adminApi.post('/open/:id', wrap(async (req, res) => {
  const l = getLocation(req.params.id);
  auth.selectLocation(req, res, l.id);
  res.json({ ok: true });
}));

adminApi.post('/password', wrap(async (req, res) => {
  const u = req.user;
  if (!auth.checkPassword(u, String(req.body.current || ''))) throw new auth.AppError('current_password_wrong', 400);
  auth.setPassword(u, req.body.password);
  auth.bumpSessions(u);
  store.save();
  auth.setSession(req, res, u);
  res.json({ ok: true });
}));

app.use('/hub/api/admin', adminApi);
app.get('/hub/api/health', (req, res) => res.json({ ok: true, app: 'hegart-media-hub-central', version: VERSION, agents: agents.size }));

// ---------- Faqet e serverit qendror ----------
// Cloudflare ruan .js/.css në cache dhe e zgjat afatin; "no-cache" e detyron të pyesë çdo herë
// (ETag → 304), dhe ?v=<versioni> te faqet sjell skedarët e rinj menjëherë pas përditësimit.
app.use('/hub', express.static(PUBLIC, { index: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
const pages = new Map();
function render(name) {
  if (!pages.has(name)) {
    pages.set(name, fs.readFileSync(path.join(PUBLIC, name), 'utf8')
      .replace(/((?:src|href)="\/hub\/[^"?]+\.(?:js|css))"/g, `$1?v=${VERSION}"`));
  }
  return pages.get(name);
}
const sendPage = (res, name, status = 200) => res.status(status).set('Cache-Control', 'no-cache').type('html').send(render(name));
const page = (name) => (req, res) => sendPage(res, name);
app.get('/hub/login', page('login.html'));
app.get('/hub/setup', page('setup.html'));
app.get('/hub/admin', (req, res) => {
  const u = auth.currentUser(req);
  if (!u) return res.redirect('/hub/login');
  if (u.role !== 'admin') return res.redirect('/');
  sendPage(res, 'admin.html');
});
app.get(['/hub', '/hub/'], (req, res) => res.redirect('/'));

// ---------- Paneli i lokalit (përmes PC-së së lokalit) ----------
// Këto shtigje të panelit lokal nuk lejohen nga larg.
const BLOCKED = [/^\/api\/shutdown/, /^\/api\/hub(\/|$)/, /^\/api\/login$/];

app.use((req, res) => {
  const u = auth.currentUser(req);
  const isApi = req.path.startsWith('/api/') || req.path.startsWith('/thumbs/');
  if (!u) {
    if (isApi) return fail(res, 401, 'login_required', { login: true });
    return res.redirect(store.hasAdmin() ? '/hub/login' : '/hub/setup');
  }
  // Faqja e hyrjes së panelit lokal → hyrja qendrore.
  if (req.path === '/login.html') return res.redirect('/hub/login');
  if (req.path === '/api/logout') { auth.clearSession(req, res); return res.json({ ok: true }); }
  const loc = auth.selectedLocation(req, u);
  if (!loc) {
    if (isApi) return fail(res, 409, 'no_location');
    return res.redirect('/hub/admin');
  }
  if (BLOCKED.some((r) => r.test(req.path))) return fail(res, 403, 'local_only');
  const agent = agents.get(loc.id);
  if (!agent) {
    if (isApi) return fail(res, 503, 'pc_offline');
    return sendPage(res, 'offline.html', 503);
  }
  proxy(agent, req, res, u, loc);
});

const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer',
  'host', 'cookie', 'authorization', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'cf-connecting-ip',
  'cf-ipcountry', 'cf-ray', 'cf-visitor', 'cdn-loop', 'x-real-ip', 'x-mh-agent', 'origin', 'referer']);
const HEAD_TIMEOUT = 120000;
const MAX_BUFFERED = 8 * 1024 * 1024;

function proxy(agent, req, res, user, loc) {
  const id = agent.nextId++;
  if (agent.nextId > 0xfffffff0) agent.nextId = 1;
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers[k] = v;
  headers['x-mh-user'] = encodeURIComponent(user.username);
  headers['x-mh-role'] = user.role;
  // HTML-ja kryesore merr shiritin e lokalit; e kërkojmë pa kompresim.
  const isIndex = req.method === 'GET' && (req.path === '/' || req.path === '/index.html');
  if (isIndex) delete headers['accept-encoding'];

  let done = false;
  let headTimer = null;
  let html = null;
  const finish = () => { done = true; clearTimeout(headTimer); agent.streams.delete(id); };

  const stream = {
    onHead(h) {
      if (done) return;
      clearTimeout(headTimer);
      const status = Number(h.status) || 502;
      for (const [k, v] of Object.entries(h.headers || {})) {
        const key = k.toLowerCase();
        if (HOP.has(key) || key === 'set-cookie' || key === 'content-length' && isIndex) continue;
        try { res.setHeader(k, v); } catch {}
      }
      // Paneli i çdo lokali kalon nga i njëjti domain: Cloudflare s'duhet ta ruajë në cache.
      res.setHeader('Cache-Control', 'private, no-cache');
      res.status(status);
      if (isIndex && /text\/html/.test(String(h.headers?.['content-type'] || ''))) html = [];
      else res.flushHeaders();
    },
    onBody(chunk) {
      if (done) return;
      if (html) html.push(chunk);
      else res.write(chunk);
    },
    onEnd() {
      if (done) return;
      finish();
      if (html) {
        const body = Buffer.concat(html).toString('utf8').replace('</body>', `<script src="/hub/remote.js?v=${VERSION}"></script>\n</body>`);
        res.setHeader('Content-Length', Buffer.byteLength(body));
        res.end(body);
      } else res.end();
    },
    onAbort() {
      if (done) return;
      finish();
      if (!res.headersSent) fail(res, 502, 'pc_offline');
      else res.destroy();
    },
  };
  agent.streams.set(id, stream);

  agent.send(P.encode(P.REQ_HEAD, id, Buffer.from(JSON.stringify({ method: req.method, path: req.originalUrl, headers }))));
  req.on('data', (chunk) => {
    for (let i = 0; i < chunk.length; i += P.CHUNK) agent.send(P.encode(P.REQ_BODY, id, chunk.subarray(i, i + P.CHUNK)));
    if (agent.ws.bufferedAmount > MAX_BUFFERED) {
      req.pause();
      const t = setInterval(() => {
        if (done || agent.ws.readyState !== 1) { clearInterval(t); return; }
        if (agent.ws.bufferedAmount < MAX_BUFFERED / 2) { clearInterval(t); req.resume(); }
      }, 50);
    }
  });
  req.on('end', () => {
    if (done) return;
    agent.send(P.encode(P.REQ_END, id));
    headTimer = setTimeout(() => { if (!res.headersSent) { agent.send(P.encode(P.ABORT, id)); stream.onAbort(); } }, HEAD_TIMEOUT);
  });
  res.on('close', () => {
    if (!done) { agent.send(P.encode(P.ABORT, id)); finish(); }
  });
}

// ---------- Nisja ----------
const server = http.createServer(app);
server.requestTimeout = 0; // ngarkimet e mëdha zgjasin
server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/hub/agent') return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  console.log(`Hegart Media Hub (qendror) v${VERSION} në portin ${PORT}; të dhënat: ${store.DATA_DIR}`);
  if (!store.hasAdmin()) console.log(`Ende s'ka admin: hap http://<IP-ja e serverit>:${PORT}/hub/setup nga rrjeti lokal.`);
});

const shutdown = () => { store.flush(); process.exit(0); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = { server, agents };
