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

/** Dërgon një komandë SOAP dhe kthen përgjigjen pa e kthyer gabimin në përjashtim (code = UPnPError). */
async function soapRaw(service, action, args = {}) {
  const body =
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:${action} xmlns:u="${service.type}">` +
    Object.entries(args).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('') +
    `</u:${action}></s:Body></s:Envelope>`;

  const res = await fetch(service.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset="utf-8"',
      SOAPACTION: `"${service.type}#${action}"`,
    },
    body,
    signal: AbortSignal.timeout(6000),
  });
  const text = await res.text();
  let code = null;
  let desc = '';
  if (!res.ok) {
    try {
      const err = parser.parse(text)?.Envelope?.Body?.Fault?.detail?.UPnPError;
      if (err) { code = Number(err.errorCode) || null; desc = String(err.errorDescription || ''); }
    } catch {}
  }
  return { status: res.status, ok: res.ok, text, code, desc };
}

async function soap(service, action, args = {}) {
  const r = await soapRaw(service, action, args);
  if (!r.ok) {
    const detail = r.code ? ` (${r.code} ${r.desc})`.trimEnd() : '';
    const e = new Error(`${action} failed: HTTP ${r.status}${detail}`);
    e.upnp = r.code;
    throw e;
  }
  return parser.parse(r.text)?.Envelope?.Body?.[`${action}Response`] || {};
}

// Kodet UPnP me të cilat një TV refuzon çdo komandë nga ky PC (p.sh. Samsung Signage me "Netzwerksperre").
const BLOCK_CODES = [401, 402, 403, 606];

/** Mime-i i vërtetë i skedarit (nga media.mime ose nga prapashtesa). */
function mimeOf(media) {
  if (media.mime) return media.mime;
  const ext = String(media.file || media.name || '').toLowerCase().split('.').pop();
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', ts: 'video/mp2t' })[ext]
    || (media.type === 'image' ? 'image/jpeg' : 'video/mp4');
}

/** Pjesa e katërt e protocolInfo / header-i contentFeatures.dlna.org. JPEG_LRG vetëm për JPEG. */
function dlnaFeatures(mime) {
  if (mime === 'image/jpeg') return 'DLNA.ORG_PN=JPEG_LRG;DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=00f00000000000000000000000000000';
  if (/^image\//.test(mime)) return 'DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=00f00000000000000000000000000000';
  return 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01500000000000000000000000000000';
}

// Mënyrat e metadata-s, nga më e plota te më e thjeshta (disa TV, p.sh. Samsung Signage, refuzojnë profilet DLNA).
const MODES = ['full', 'simple', 'none'];

function didl(media, url, mode = 'full') {
  if (mode === 'none') return '';
  const mime = mimeOf(media);
  const cls = media.type === 'image' ? 'object.item.imageItem.photo' : 'object.item.videoItem';
  const full = mode === 'full';
  const pi = full ? `http-get:*:${mime}:${dlnaFeatures(mime)}` : `http-get:*:${mime}:*`;
  const dur = full && media.duration ? ` duration="${formatDuration(media.duration)}"` : '';
  const size = full && media.size ? ` size="${media.size}"` : '';
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:dlna="urn:schemas-dlna-org:metadata-1-0/">' +
    `<item id="${esc(media.id)}" parentID="0" restricted="1">` +
    `<dc:title>${esc(media.name)}</dc:title>` +
    `<upnp:class>${cls}</upnp:class>` +
    `<res protocolInfo="${pi}"${size}${dur}>${esc(url)}</res>` +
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

/** A i pranon TV-ja komandat nga ky PC? false = i refuzon të gjitha (401/402/403/606). */
async function accepts(tv) {
  try {
    const r = await soapRaw(tv.avTransport, 'GetTransportInfo', I);
    return r.ok || !BLOCK_CODES.includes(r.code);
  } catch {
    return true; // s'përgjigjet fare: kjo është "offline", jo bllokim
  }
}

/**
 * Dërgon URL-në te TV-ja. Nëse TV-ja e refuzon metadata-n (402 Invalid Args), provon mënyra më të
 * thjeshta dhe mban mend (tv.metaMode) atë që funksionoi. Nëse TV-ja refuzon edhe GetTransportInfo,
 * ajo e bllokon këtë PC: ndalohet menjëherë me "tv_blocked".
 */
async function load(tv, media, url) {
  const key = media.type === 'image' ? 'image' : 'video';
  tv.metaMode = tv.metaMode || {};
  const pref = tv.metaMode[key];
  const order = MODES.includes(pref) ? [pref, ...MODES.filter((m) => m !== pref)] : MODES;
  let lastErr;
  for (const mode of order) {
    try {
      await soap(tv.avTransport, 'SetAVTransportURI', { ...I, CurrentURI: url, CurrentURIMetaData: didl(media, url, mode) });
      if (tv.metaMode[key] !== mode) { tv.metaMode[key] = mode; try { require('./store').save(); } catch {} }
      return mode;
    } catch (e) {
      lastErr = e;
      if (e.upnp !== 402) throw e;
      if (mode === order[0] && !(await accepts(tv))) {
        throw new (require('./i18n').AppError)('tv_blocked', { detail: e.message });
      }
    }
  }
  throw lastErr;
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

module.exports = { soap, soapRaw, accepts, didl, mimeOf, dlnaFeatures, MODES, BLOCK_CODES, load, play, stop, pause, transportState, setVolume, getVolume };
