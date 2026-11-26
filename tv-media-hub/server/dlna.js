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

async function soap(service, action, args = {}) {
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
  if (!res.ok) {
    let detail = '';
    try {
      const err = parser.parse(text)?.Envelope?.Body?.Fault?.detail?.UPnPError;
      if (err) detail = ` (${err.errorCode} ${err.errorDescription || ''})`.trimEnd();
    } catch {}
    throw new Error(`${action} dështoi: HTTP ${res.status}${detail}`);
  }
  return parser.parse(text)?.Envelope?.Body?.[`${action}Response`] || {};
}

// Profilet DLNA që Samsung i pret për video dhe foto.
function protocolInfo(media) {
  if (media.type === 'image') {
    return 'http-get:*:image/jpeg:DLNA.ORG_PN=JPEG_LRG;DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=00f00000000000000000000000000000';
  }
  return `http-get:*:${media.mime}:DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01500000000000000000000000000000`;
}

function didl(media, url) {
  const cls = media.type === 'image' ? 'object.item.imageItem.photo' : 'object.item.videoItem';
  const dur = media.duration ? ` duration="${formatDuration(media.duration)}"` : '';
  const size = media.size ? ` size="${media.size}"` : '';
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:dlna="urn:schemas-dlna-org:metadata-1-0/">' +
    `<item id="${esc(media.id)}" parentID="0" restricted="1">` +
    `<dc:title>${esc(media.name)}</dc:title>` +
    `<upnp:class>${cls}</upnp:class>` +
    `<res protocolInfo="${protocolInfo(media)}"${size}${dur}>${esc(url)}</res>` +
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

async function load(tv, media, url) {
  await soap(tv.avTransport, 'SetAVTransportURI', { ...I, CurrentURI: url, CurrentURIMetaData: didl(media, url) });
}
const play = (tv) => soap(tv.avTransport, 'Play', { ...I, Speed: 1 });
const stop = (tv) => soap(tv.avTransport, 'Stop', I);
const pause = (tv) => soap(tv.avTransport, 'Pause', I);

async function transportState(tv) {
  const r = await soap(tv.avTransport, 'GetTransportInfo', I);
  return String(r.CurrentTransportState || 'UNKNOWN');
}

async function setVolume(tv, level) {
  if (!tv.rendering) throw new Error('Ky TV nuk lejon ndryshimin e volumit me DLNA');
  await soap(tv.rendering, 'SetVolume', { ...I, Channel: 'Master', DesiredVolume: Math.max(0, Math.min(100, Math.round(level))) });
}

async function getVolume(tv) {
  if (!tv.rendering) return null;
  const r = await soap(tv.rendering, 'GetVolume', { ...I, Channel: 'Master' });
  return Number(r.CurrentVolume);
}

module.exports = { load, play, stop, pause, transportState, setVolume, getVolume };
