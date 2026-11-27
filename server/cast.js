// Kontrolli i TV-ve me Chromecast (Google Cast): TCL/Sony/Philips/Hisense me Google TV, Chromecast stick.
// Protokolli Cast v2: TLS te porti 8009, mesazhe protobuf "CastMessage" me JSON brenda.
// Ka të njëjtën ndërfaqe si dlna.js (load, play, stop, transportState, setVolume, getVolume),
// që motori i luajtjes në tvs.js t'i trajtojë njësoj.
const tls = require('tls');
const net = require('net');
const { AppError } = require('./i18n');

const DEFAULT_RECEIVER = 'CC1AD845'; // "Default Media Receiver" i Google
const NS = {
  conn: 'urn:x-cast:com.google.cast.tp.connection',
  heartbeat: 'urn:x-cast:com.google.cast.tp.heartbeat',
  receiver: 'urn:x-cast:com.google.cast.receiver',
  media: 'urn:x-cast:com.google.cast.media',
};
const SENDER = 'sender-hmh';
const TIMEOUT = 10000;

// ---------- Protobuf minimal për CastMessage ----------
function varint(n) {
  const out = [];
  while (n > 127) { out.push((n & 127) | 128); n >>>= 7; }
  out.push(n);
  return Buffer.from(out);
}
function field(no, str) {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([varint((no << 3) | 2), varint(b.length), b]);
}
function encode(source, dest, namespace, data) {
  const msg = Buffer.concat([
    Buffer.from([0x08, 0x00]), // protocol_version = CASTV2_1_0
    field(2, source), field(3, dest), field(4, namespace),
    Buffer.from([0x28, 0x00]), // payload_type = STRING
    field(6, JSON.stringify(data)),
  ]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(msg.length);
  return Buffer.concat([len, msg]);
}
function decode(buf) {
  const out = {};
  let i = 0;
  const readVarint = () => {
    let n = 0, shift = 0, b;
    do { b = buf[i++]; n += (b & 127) * 2 ** shift; shift += 7; } while (b & 128);
    return n;
  };
  while (i < buf.length) {
    const tag = readVarint();
    const no = tag >> 3, type = tag & 7;
    if (type === 0) { out[no] = readVarint(); continue; }
    if (type !== 2) break;
    const len = readVarint();
    out[no] = buf.subarray(i, i + len);
    i += len;
  }
  return {
    source: out[2]?.toString('utf8'),
    dest: out[3]?.toString('utf8'),
    namespace: out[4]?.toString('utf8'),
    data: out[6] ? safeJson(out[6].toString('utf8')) : null,
  };
}
const safeJson = (s) => { try { return JSON.parse(s); } catch { return null; } };

// ---------- Lidhja me një pajisje ----------
class Device {
  constructor(host, port) {
    this.host = host;
    this.port = port;
    this.sock = null;
    this.ready = null;
    this.reqId = 1;
    this.pending = new Map();
    this.connected = new Set(); // destinacionet ku është dërguar CONNECT
    this.receiver = null; // statusi i fundit i pajisjes (apps, volume)
    this.media = null; // statusi i fundit i luajtjes
    this.hb = null;
  }

  open() {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      const sock = tls.connect({ host: this.host, port: this.port, rejectUnauthorized: false, timeout: TIMEOUT }, () => {
        sock.setTimeout(0);
        this.sock = sock;
        this.connect('receiver-0');
        this.hb = setInterval(() => this.send('receiver-0', NS.heartbeat, { type: 'PING' }), 5000);
        this.hb.unref?.();
        resolve(this);
      });
      let buf = Buffer.alloc(0);
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        while (buf.length >= 4) {
          const len = buf.readUInt32BE(0);
          if (buf.length < 4 + len) break;
          this.onMessage(decode(buf.subarray(4, 4 + len)));
          buf = buf.subarray(4 + len);
        }
      });
      const fail = (e) => { this.close(); reject(e instanceof Error ? e : new Error('cast connection closed')); };
      sock.on('timeout', () => fail(new Error('cast timeout')));
      sock.on('error', fail);
      sock.on('close', () => this.close());
    });
    return this.ready;
  }

  close() {
    clearInterval(this.hb);
    if (this.sock) { try { this.sock.destroy(); } catch {} }
    this.sock = null;
    this.ready = null;
    this.connected.clear();
    for (const p of this.pending.values()) { clearTimeout(p.t); p.reject(new Error('cast connection closed')); }
    this.pending.clear();
  }

  send(dest, namespace, data) {
    if (this.sock) this.sock.write(encode(SENDER, dest, namespace, data));
  }

  connect(dest) {
    if (this.connected.has(dest)) return;
    this.connected.add(dest);
    this.send(dest, NS.conn, { type: 'CONNECT' });
  }

  request(dest, namespace, data) {
    const requestId = this.reqId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(requestId); reject(new Error(`cast ${data.type} timeout`)); }, TIMEOUT);
      this.pending.set(requestId, { resolve, reject, t });
      this.send(dest, namespace, { ...data, requestId });
    });
  }

  onMessage(m) {
    const d = m.data;
    if (!d) return;
    if (m.namespace === NS.heartbeat && d.type === 'PING') return this.send(m.source, NS.heartbeat, { type: 'PONG' });
    if (m.namespace === NS.conn && d.type === 'CLOSE') { this.connected.delete(m.source); return; }
    if (d.type === 'RECEIVER_STATUS') this.receiver = d.status || null;
    if (d.type === 'MEDIA_STATUS') this.media = (d.status || [])[0] || null;
    const p = d.requestId && this.pending.get(d.requestId);
    if (!p) return;
    this.pending.delete(d.requestId);
    clearTimeout(p.t);
    if (/FAILED|INVALID|ERROR/.test(d.type)) p.reject(new Error(`cast ${d.type}${d.reason ? ` (${d.reason})` : ''}`));
    else p.resolve(d);
  }

  /** Aplikacioni ynë (Default Media Receiver), nisur nëse s'po punon. */
  async app() {
    await this.open();
    let st = this.receiver || (await this.request('receiver-0', NS.receiver, { type: 'GET_STATUS' })).status;
    let a = (st?.applications || []).find((x) => x.appId === DEFAULT_RECEIVER);
    if (!a) {
      st = (await this.request('receiver-0', NS.receiver, { type: 'LAUNCH', appId: DEFAULT_RECEIVER })).status;
      a = (st?.applications || []).find((x) => x.appId === DEFAULT_RECEIVER);
      if (!a) throw new Error('cast: receiver did not start');
      this.media = null;
    }
    this.connect(a.transportId);
    return a;
  }
}

const devices = new Map(); // tv.id -> Device
function dev(tv) {
  let d = devices.get(tv.id);
  if (!d || d.host !== tv.ip || d.port !== (tv.castPort || 8009)) {
    if (d) d.close();
    d = new Device(tv.ip, tv.castPort || 8009);
    devices.set(tv.id, d);
  }
  return d;
}

// ---------- Ndërfaqja e njëjtë me dlna.js ----------
async function load(tv, media, url) {
  const d = dev(tv);
  const a = await d.app();
  const r = await d.request(a.transportId, NS.media, {
    type: 'LOAD',
    sessionId: a.sessionId,
    autoplay: true,
    media: {
      contentId: url,
      contentType: media.type === 'image' ? 'image/jpeg' : (media.mime || 'video/mp4'),
      streamType: 'BUFFERED',
      metadata: { metadataType: 0, title: media.name },
    },
  });
  d.media = (r.status || [])[0] || d.media;
}

const play = async () => {}; // LOAD me autoplay e nis vetë

async function stop(tv) {
  const d = devices.get(tv.id);
  if (!d?.sock) return;
  const a = (d.receiver?.applications || []).find((x) => x.appId === DEFAULT_RECEIVER);
  if (a) await d.request('receiver-0', NS.receiver, { type: 'STOP', sessionId: a.sessionId }).catch(() => {});
  d.media = null;
}

/** Gjendja në formatin e DLNA: PLAYING / STOPPED / PAUSED_PLAYBACK / TRANSITIONING. */
async function transportState(tv) {
  const d = dev(tv);
  await d.open();
  const apps = d.receiver?.applications || [];
  if (!apps.some((x) => x.appId === DEFAULT_RECEIVER)) return 'STOPPED'; // dikush hapi YouTube/Netflix etj.
  const s = d.media?.playerState;
  if (s === 'PLAYING') return 'PLAYING';
  if (s === 'PAUSED') return 'PAUSED_PLAYBACK';
  if (s === 'BUFFERING' || s === 'LOADING') return 'TRANSITIONING';
  return 'STOPPED';
}

async function setVolume(tv, level) {
  const d = dev(tv);
  await d.open();
  await d.request('receiver-0', NS.receiver, { type: 'SET_VOLUME', volume: { level: Math.max(0, Math.min(100, level)) / 100 } });
}

async function getVolume(tv) {
  const d = dev(tv);
  await d.open();
  const st = d.receiver || (await d.request('receiver-0', NS.receiver, { type: 'GET_STATUS' })).status;
  const v = st?.volume?.level;
  return typeof v === 'number' ? Math.round(v * 100) : null;
}

/** A përgjigjet pajisja (porti 8009 hapet)? */
function reachable(host, port = 8009, ms = 3000) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    const done = (ok) => { s.destroy(); resolve(ok); };
    s.setTimeout(ms, () => done(false));
    s.on('connect', () => done(true));
    s.on('error', () => done(false));
  });
}

// ---------- Gjetja në rrjet (mDNS _googlecast._tcp) ----------
const SERVICE = '_googlecast._tcp.local';

function txtMap(data) {
  const out = {};
  for (const b of [].concat(data || [])) {
    const s = Buffer.isBuffer(b) ? b.toString('utf8') : String(b);
    const i = s.indexOf('=');
    if (i > 0) out[s.slice(0, i)] = s.slice(i + 1);
  }
  return out;
}

/** Kërko pajisjet Cast; kthen [{ id, friendlyName, model, ip, castPort }]. */
function search({ timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    let mdns;
    try { mdns = require('multicast-dns')(); } catch { return resolve([]); }
    const found = new Map();
    const records = [];
    mdns.on('response', (res) => records.push(...res.answers, ...res.additionals));
    mdns.on('error', () => {});
    mdns.query({ questions: [{ name: SERVICE, type: 'PTR' }] });
    setTimeout(() => mdns.query({ questions: [{ name: SERVICE, type: 'PTR' }] }), 1000);
    setTimeout(() => {
      try { mdns.destroy(); } catch {}
      const ptrs = records.filter((r) => r.type === 'PTR' && r.name === SERVICE).map((r) => r.data);
      for (const inst of new Set(ptrs)) {
        const srv = records.find((r) => r.type === 'SRV' && r.name === inst)?.data;
        const txt = txtMap(records.find((r) => r.type === 'TXT' && r.name === inst)?.data);
        const ip = srv && records.find((r) => r.type === 'A' && r.name === srv.target)?.data;
        if (!srv || !ip) continue;
        // Grupet e altoparlantëve (Cast groups) s'janë ekrane.
        if (txt.md === 'Google Cast Group') continue;
        const id = `cast-${String(txt.id || inst).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        found.set(id, { id, kind: 'cast', friendlyName: txt.fn || 'Chromecast', model: txt.md || '', manufacturer: 'Google Cast', ip, castPort: srv.port || 8009 });
      }
      resolve([...found.values()]);
    }, timeoutMs);
  });
}

/** Shto me IP: lexo emrin nga pajisja (porti 8008), ndryshe emër i përgjithshëm. */
async function describe(host, port = 8009) {
  if (!(await reachable(host, port))) throw new AppError('tv_not_reachable', { addr: host, detail: 'cast' });
  let info = {};
  try { info = await (await fetch(`http://${host}:8008/setup/eureka_info`, { signal: AbortSignal.timeout(3000) })).json(); } catch {}
  const uid = String(info.ssdp_udn || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return { id: uid ? `cast-${uid}` : `cast-${host.replace(/[^0-9a-z]/gi, '-')}-${port}`, kind: 'cast', friendlyName: info.name || 'Chromecast', model: info.model_name || '', manufacturer: 'Google Cast', ip: host, castPort: port };
}

module.exports = { load, play, stop, transportState, setVolume, getVolume, reachable, search, describe, encode, decode };
