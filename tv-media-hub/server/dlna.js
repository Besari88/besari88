// Kontrolli i TV-së me UPnP/DLNA (SOAP): dërgo media, luaj, ndalo, volumi.
const { XMLParser } = require('fast-xml-parser');

const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true });

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// style: 'std' (si në specifikim) ose 'plain' (pa encodingStyle/deklaratë XML) për TV më të rrepta.
function envelope(service, action, args, style = 'std') {
  const inner =
    `<s:Body><u:${action} xmlns:u="${service.type}">` +
    Object.entries(args).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('') +
    `</u:${action}></s:Body></s:Envelope>`;
  if (style === 'plain') return '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/">' + inner;
  return '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' + inner;
}

// Dërgojmë me modulin "http" që header-at të ruajnë shkronjat e mëdha (SOAPACTION).
// dhe kërkesa i ngjan asaj të Windows "Play To"; disa TV Samsung (Smart Signage) e refuzojnë kërkesën e fetch() me 402.
const HEADER_STYLES = ['upper', 'camel', 'fetch'];

function httpPost(url, headers, body) {
  const http = require('http');
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const buf = Buffer.from(body, 'utf8');
    const req = http.request({
      host: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: 'POST',
      headers: { ...headers, 'Content-Length': buf.length, Connection: 'close' },
      timeout: 8000,
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (data += d));
      res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, text: data }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(buf);
  });
}

async function soapRaw(service, action, args = {}, style = 'std', headerStyle = service.headerStyle || 'upper') {
  const body = envelope(service, action, args, style);
  const ctype = style === 'plain' ? 'text/xml; charset=utf-8' : 'text/xml; charset="utf-8"';
  const soapAction = `"${service.type}#${action}"`;
  if (headerStyle === 'fetch') {
    const res = await fetch(service.url, {
      method: 'POST', headers: { 'Content-Type': ctype, SOAPACTION: soapAction }, body, signal: AbortSignal.timeout(8000),
    });
    return { status: res.status, ok: res.ok, text: await res.text() };
  }
  const h = headerStyle === 'camel'
    ? { 'Content-Type': ctype, SOAPAction: soapAction }
    : { 'Content-Type': ctype, SOAPACTION: soapAction };
  // Si "Play To" i Windows-it, që TV-të Samsung e pranojnë.
  Object.assign(h, { 'Cache-Control': 'no-cache', Pragma: 'no-cache', 'User-Agent': 'Microsoft-Windows/10.0 UPnP/1.0 DLNADOC/1.50' });
  return httpPost(service.url, h, body);
}

/** Si soapRaw, por nëse TV-ja kthen 402 provon stilet e tjera të header-ave dhe mban mend atë që punon. */
async function soapAuto(service, action, args, style) {
  let r = await soapRaw(service, action, args, style);
  if (r.ok || !/<errorCode>\s*402\s*</.test(r.text) || service.headerStyleConfirmed) return r;
  for (const hs of HEADER_STYLES.filter((x) => x !== (service.headerStyle || 'upper'))) {
    const r2 = await soapRaw(service, action, args, style, hs);
    if (r2.ok) { service.headerStyle = hs; service.headerStyleConfirmed = true; try { require('./store').save(); } catch {} return r2; }
  }
  return r;
}

async function soap(service, action, args = {}, style = 'std') {
  const { status, ok, text } = await soapAuto(service, action, args, style);
  if (ok && !service.headerStyleConfirmed) { service.headerStyleConfirmed = true; }
  if (!ok) {
    let detail = '';
    try {
      const err = parser.parse(text)?.Envelope?.Body?.Fault?.detail?.UPnPError;
      if (err) detail = ` (${err.errorCode} ${err.errorDescription || ''})`.trimEnd();
    } catch {}
    throw new Error(`${action} failed: HTTP ${status}${detail}`);
  }
  return parser.parse(text)?.Envelope?.Body?.[`${action}Response`] || {};
}

// Profilet DLNA që Samsung i pret për video dhe foto.
// mode: 'full' (me profil DLNA), 'simple' (pa profil), 'none' (pa metadata fare).
// Disa TV (p.sh. Samsung Smart Signage QB/QM) e refuzojnë metadata-n e plotë me "402 Invalid Args".
function protocolInfo(media, mode = 'full') {
  const mime = media.mime || (media.type === 'image' ? 'image/jpeg' : 'video/mp4');
  if (mode === 'simple') return `http-get:*:${mime}:*`;
  if (media.type === 'image') {
    const pn = mime === 'image/jpeg' ? 'DLNA.ORG_PN=JPEG_LRG;' : '';
    return `http-get:*:${mime}:${pn}DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=00f00000000000000000000000000000`;
  }
  return `http-get:*:${mime}:DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01500000000000000000000000000000`;
}

function didl(media, url, mode = 'full') {
  if (mode === 'none') return '';
  const cls = media.type === 'image' ? 'object.item.imageItem.photo' : 'object.item.videoItem';
  const full = mode === 'full';
  const dur = full && media.duration ? ` duration="${formatDuration(media.duration)}"` : '';
  const size = full && media.size ? ` size="${media.size}"` : '';
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:dlna="urn:schemas-dlna-org:metadata-1-0/">' +
    `<item id="${esc(media.id)}" parentID="0" restricted="1">` +
    `<dc:title>${esc(media.name)}</dc:title>` +
    `<upnp:class>${cls}</upnp:class>` +
    `<res protocolInfo="${protocolInfo(media, mode)}"${size}${dur}>${esc(url)}</res>` +
    '</item></DIDL-Lite>'
  );
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = (sec % 60).toFixed(3);
  return `${h}:${String(m).padStart(2, '0')}:${s.padStart(6, '0')}`;
}

const I = { InstanceID: 0 };

const MODES = ['full', 'simple', 'none'];
const STYLES = ['std', 'plain'];
const VARIANTS = STYLES.flatMap((style) => MODES.map((mode) => `${mode}/${style}`));

/**
 * Dërgon URL-në te TV-ja. Nëse TV-ja e refuzon (402 Invalid Args ose të ngjashme),
 * provon variante të tjera (metadata më e thjeshtë, SOAP më i thjeshtë) dhe mban mend
 * (tv.loadVariant) atë që funksionoi.
 */
async function load(tv, media, url) {
  tv.loadVariant = tv.loadVariant || {};
  const key = media.type === 'image' ? 'image' : 'video';
  const preferred = tv.loadVariant[key];
  const order = preferred && VARIANTS.includes(preferred) ? [preferred, ...VARIANTS.filter((v) => v !== preferred)] : VARIANTS;
  let lastErr;
  let tried = 0;
  for (const v of order) {
    const [mode, style] = v.split('/');
    tried++;
    try {
      await soap(tv.avTransport, 'SetAVTransportURI', { ...I, CurrentURI: url, CurrentURIMetaData: didl(media, url, mode) }, style);
      if (tv.loadVariant[key] !== v) {
        tv.loadVariant[key] = v;
        try { require('./store').save(); } catch {}
      }
      return v;
    } catch (e) {
      lastErr = e;
      if (!/HTTP (400|500)|\((402|714|701|600)\b/.test(e.message)) throw e;
    }
  }
  throw new Error(`${lastErr.message} [${tried} variante]`);
}
const play = (tv) => soap(tv.avTransport, 'Play', { ...I, Speed: 1 });
const stop = (tv) => soap(tv.avTransport, 'Stop', I);
const pause = (tv) => soap(tv.avTransport, 'Pause', I);

async function transportState(tv) {
  const r = await soap(tv.avTransport, 'GetTransportInfo', I);
  return String(r.CurrentTransportState || 'UNKNOWN');
}

async function setVolume(tv, level) {
  if (!tv.rendering) throw new (require('./i18n').AppError)('no_volume');
  await soap(tv.rendering, 'SetVolume', { ...I, Channel: 'Master', DesiredVolume: Math.max(0, Math.min(100, Math.round(level))) });
}

async function getVolume(tv) {
  if (!tv.rendering) return null;
  const r = await soap(tv.rendering, 'GetVolume', { ...I, Channel: 'Master' });
  return Number(r.CurrentVolume);
}

module.exports = { soap, soapRaw, HEADER_STYLES, didl, VARIANTS, load, play, stop, pause, transportState, setVolume, getVolume };
