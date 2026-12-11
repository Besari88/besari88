// Zbulimi i TV-ve në rrjet me SSDP (UPnP) dhe leximi i përshkrimit të pajisjes.
const dgram = require('dgram');
const { XMLParser } = require('fast-xml-parser');

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const MEDIA_RENDERER = 'urn:schemas-upnp-org:device:MediaRenderer:1';

const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true });

function parseHeaders(msg) {
  const headers = {};
  for (const line of msg.split(/\r?\n/).slice(1)) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return headers;
}

function mSearch(st, mx = 2) {
  return Buffer.from(
    'M-SEARCH * HTTP/1.1\r\n' +
      `HOST: ${SSDP_ADDR}:${SSDP_PORT}\r\n` +
      'MAN: "ssdp:discover"\r\n' +
      `MX: ${mx}\r\n` +
      `ST: ${st}\r\n` +
      'USER-AGENT: HegartMediaHub/1.0 UPnP/1.1\r\n\r\n'
  );
}

/**
 * Dërgon M-SEARCH në rrjet dhe kthen listën e URL-ve LOCATION të gjetura.
 * @param {object} opts { timeoutMs, target } — target: IP specifike (unicast), përndryshe multicast.
 */
function search({ timeoutMs = 4000, target = SSDP_ADDR } = {}) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });

    sock.on('message', (buf, rinfo) => {
      const text = buf.toString();
      if (!/^HTTP\/1\.\d 200/i.test(text)) return;
      const h = parseHeaders(text);
      if (h.location && !found.has(h.location)) {
        found.set(h.location, { location: h.location, usn: h.usn, st: h.st, address: rinfo.address });
      }
    });
    sock.on('error', () => {
      try { sock.close(); } catch {}
      resolve([...found.values()]);
    });

    sock.bind(0, () => {
      try { sock.setMulticastTTL(4); } catch {}
      const send = () => {
        for (const st of [MEDIA_RENDERER, 'urn:schemas-upnp-org:service:AVTransport:1']) {
          sock.send(mSearch(st), SSDP_PORT, target, () => {});
        }
      };
      send();
      setTimeout(send, 600);
      setTimeout(send, 1500);
    });

    setTimeout(() => {
      try { sock.close(); } catch {}
      resolve([...found.values()]);
    }, timeoutMs);
  });
}

function asArray(x) {
  if (!x) return [];
  return Array.isArray(x) ? x : [x];
}

// Gjen rekursivt një shërbim (p.sh. AVTransport) në pemën e pajisjes.
function findService(device, name) {
  for (const s of asArray(device?.serviceList?.service)) {
    if (String(s.serviceType || '').includes(`:service:${name}:`)) return s;
  }
  for (const d of asArray(device?.deviceList?.device)) {
    const s = findService(d, name);
    if (s) return s;
  }
  return null;
}

function findRenderer(device) {
  if (String(device?.deviceType || '').includes('MediaRenderer') || findService({ serviceList: device?.serviceList }, 'AVTransport')) return device;
  for (const d of asArray(device?.deviceList?.device)) {
    const r = findRenderer(d);
    if (r) return r;
  }
  return device;
}

/** Lexon XML-in e përshkrimit dhe kthen të dhënat e TV-së. */
async function describe(location) {
  const res = await fetch(location, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const root = parser.parse(xml).root;
  if (!root?.device) throw new Error('Invalid UPnP description');

  const base = root.URLBase || location;
  const device = findRenderer(root.device);
  const av = findService(root.device, 'AVTransport');
  if (!av) throw new Error('Device does not support AVTransport (not a media renderer)');
  const rc = findService(root.device, 'RenderingControl');
  const abs = (u) => new URL(String(u), base).toString();
  const id = String(device.UDN || location).replace(/^uuid:/, '');

  // Disa pajisje (amplifikatorë, altoparlantë si Yamaha MusicCast) kanë AVTransport, por luajnë vetëm audio.
  // I pyesim çfarë pranojnë; kur s'pranojnë as foto as video, nuk janë ekrane.
  const cm = findService(root.device, 'ConnectionManager');
  if (cm) {
    let sink = null;
    try {
      const r = await require('./dlna').soap({ url: abs(cm.controlURL), type: String(cm.serviceType) }, 'GetProtocolInfo');
      sink = String(r.Sink ?? '');
    } catch { /* s'u përgjigj: e pranojmë si më parë */ }
    if (sink && !/(image|video)\//i.test(sink)) {
      const e = new Error(`${device.friendlyName || 'Device'} plays audio only (not a screen)`);
      e.notVisual = true;
      e.deviceId = id;
      e.friendlyName = String(device.friendlyName || '');
      throw e;
    }
  }

  return {
    id,
    friendlyName: String(device.friendlyName || 'TV'),
    manufacturer: String(device.manufacturer || ''),
    model: String(device.modelName || '') + (device.modelNumber ? ` ${device.modelNumber}` : ''),
    ip: new URL(location).hostname,
    location,
    avTransport: { url: abs(av.controlURL), type: String(av.serviceType) },
    rendering: rc ? { url: abs(rc.controlURL), type: String(rc.serviceType) } : null,
  };
}

module.exports = { search, describe };
