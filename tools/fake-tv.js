// Simulator i një Samsung TV (DLNA MediaRenderer) për testim pa TV fizike.
// Përdorimi: node tools/fake-tv.js --port 9197 --name "[TV] Samsung Test" [--video-seconds 8] [--audio-only] [--strict] [--blocked]
//   --strict  (ose STRICT=1): si Samsung Smart Signage (QB/QM), refuzon metadata me profil DLNA ose size= (402).
//   --blocked (ose BLOCKED=1): si TV me "Netzwerksperre", refuzon ÇDO komandë me HTTP 400 / UPnP 402.
//             GET /_block?on=0|1 e ndryshon gjatë punës (për testet).
const http = require('http');
const dgram = require('dgram');
const os = require('os');
const crypto = require('crypto');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 9197));
const NAME = arg('name', `[TV] Samsung Test ${PORT}`);
const VIDEO_SECONDS = Number(arg('video-seconds', 8));
// --audio-only: si një amplifikator (Yamaha MusicCast etj.) që pranon vetëm audio.
const AUDIO_ONLY = process.argv.includes('--audio-only');
const SINK = AUDIO_ONLY ? 'http-get:*:audio/mpeg:*,http-get:*:audio/flac:*'
  : 'http-get:*:image/jpeg:*,http-get:*:video/mp4:*,http-get:*:audio/mpeg:*';
const UUID = crypto.createHash('md5').update(NAME + PORT).digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
const IP = arg('ip', Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1');

const STRICT = process.argv.includes('--strict') || !!process.env.STRICT;
let BLOCKED = process.argv.includes('--blocked') || !!process.env.BLOCKED;
const fault402 = (res, status) => {
  res.writeHead(status, { 'Content-Type': 'text/xml' });
  res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="urn:schemas-upnp-org:control-1-0"><errorCode>402</errorCode><errorDescription>Invalid Args</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>');
};

const tv = { state: 'NO_MEDIA_PRESENT', uri: '', meta: '', volume: 15, timer: null };

const description = `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0"><specVersion><major>1</major><minor>0</minor></specVersion>
<device><deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType>
<friendlyName>${NAME}</friendlyName><manufacturer>Samsung Electronics</manufacturer>
<modelName>UE55TU7100</modelName><UDN>uuid:${UUID}</UDN>
<serviceList>
<service><serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType><serviceId>urn:upnp-org:serviceId:RenderingControl</serviceId><controlURL>/upnp/control/RenderingControl1</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s</SCPDURL></service>
<service><serviceType>urn:schemas-upnp-org:service:ConnectionManager:1</serviceType><serviceId>urn:upnp-org:serviceId:ConnectionManager</serviceId><controlURL>/upnp/control/ConnectionManager1</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s</SCPDURL></service>
<service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><serviceId>urn:upnp-org:serviceId:AVTransport</serviceId><controlURL>/upnp/control/AVTransport1</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s</SCPDURL></service>
</serviceList></device></root>`;

const tag = (xml, t) => (xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || '';
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const log = (...a) => console.log(`[${NAME}]`, ...a);

function reply(res, service, action, inner = '') {
  res.writeHead(200, { 'Content-Type': 'text/xml; charset="utf-8"' });
  res.end(`<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:${action}Response xmlns:u="urn:schemas-upnp-org:service:${service}:1">${inner}</u:${action}Response></s:Body></s:Envelope>`);
}

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/_block')) {
    BLOCKED = /on=1/.test(req.url);
    log('bllokimi:', BLOCKED);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ blocked: BLOCKED, uri: tv.uri, meta: tv.meta, state: tv.state }));
  }
  if (req.method === 'GET' && req.url === '/dmr') {
    res.writeHead(200, { 'Content-Type': 'text/xml' });
    return res.end(description);
  }
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const action = String(req.headers.soapaction || '').replace(/"/g, '').split('#')[1];
    const service = req.url.includes('Rendering') ? 'RenderingControl' : req.url.includes('ConnectionManager') ? 'ConnectionManager' : 'AVTransport';
    if (BLOCKED) { log(action, '→ 400 / 402 (TV e bllokon këtë PC)'); return fault402(res, 400); }
    switch (action) {
      case 'SetAVTransportURI': {
        const meta = unesc(tag(body, 'CurrentURIMetaData'));
        if (STRICT && /DLNA\.ORG_PN|size=/.test(meta)) { log('SetAVTransportURI → 402 (STRICT: metadata me profil DLNA)'); return fault402(res, 500); }
        tv.uri = unesc(tag(body, 'CurrentURI'));
        tv.meta = meta;
        // Si TV e vërtetë: kontrollon që URL-ja arrihet.
        try {
          const r = await fetch(tv.uri, { method: 'HEAD' });
          log('SetAVTransportURI', tv.uri, '→', r.status, r.headers.get('content-type'), r.headers.get('contentfeatures.dlna.org') ? '(DLNA headers ✓)' : '(pa DLNA headers)');
          if (!r.ok) throw new Error();
        } catch {
          res.writeHead(500, { 'Content-Type': 'text/xml' });
          return res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><detail><UPnPError><errorCode>716</errorCode><errorDescription>Resource not found</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>');
        }
        tv.state = 'STOPPED';
        return reply(res, service, action);
      }
      case 'Play': {
        clearTimeout(tv.timer);
        tv.state = 'PLAYING';
        const isVideo = tv.meta.includes('videoItem');
        log('Play', isVideo ? `(video, mbaron pas ${VIDEO_SECONDS}s)` : '(foto)');
        if (isVideo) tv.timer = setTimeout(() => { tv.state = 'STOPPED'; log('Video mbaroi → STOPPED'); }, VIDEO_SECONDS * 1000);
        return reply(res, service, action);
      }
      case 'Stop':
        clearTimeout(tv.timer);
        if (tv.state !== 'NO_MEDIA_PRESENT') tv.state = 'STOPPED';
        return reply(res, service, action);
      case 'Pause':
        tv.state = 'PAUSED_PLAYBACK';
        return reply(res, service, action);
      case 'GetTransportInfo':
        return reply(res, service, action, `<CurrentTransportState>${tv.state}</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus><CurrentSpeed>1</CurrentSpeed>`);
      case 'SetVolume':
        tv.volume = Number(tag(body, 'DesiredVolume'));
        log('Volumi →', tv.volume);
        return reply(res, service, action);
      case 'GetProtocolInfo':
        return reply(res, service, action, `<Source></Source><Sink>${SINK}</Sink>`);
      case 'GetVolume':
        return reply(res, service, action, `<CurrentVolume>${tv.volume}</CurrentVolume>`);
      default:
        res.writeHead(500);
        res.end();
    }
  });
}).listen(PORT, '0.0.0.0', () => log(`gati në http://${IP}:${PORT}/dmr`));

// Përgjigje SSDP (që TV-ja të gjendet me "Kërko TV").
const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
sock.on('message', (msg, rinfo) => {
  const t = msg.toString();
  if (!t.startsWith('M-SEARCH') || !/ST:\s*(ssdp:all|upnp:rootdevice|urn:schemas-upnp-org:(device:MediaRenderer|service:AVTransport):1)/i.test(t)) return;
  const st = (t.match(/ST:\s*(.+)/i) || [])[1].trim();
  const r = `HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nEXT:\r\nLOCATION: http://${IP}:${PORT}/dmr\r\nSERVER: SHP, UPnP/1.0, Samsung UPnP SDK/1.0\r\nST: ${st}\r\nUSN: uuid:${UUID}::${st}\r\n\r\n`;
  sock.send(r, rinfo.port, rinfo.address);
});
sock.on('error', (e) => log('SSDP nuk u aktivizua:', e.message, '(përdor "Shto me IP")'));
sock.bind(1900, () => {
  try { sock.addMembership('239.255.255.250'); } catch (e) { log('Multicast jo i disponueshëm:', e.message); }
});
