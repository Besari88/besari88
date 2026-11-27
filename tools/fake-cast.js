// TV e simuluar me Google Cast (për testet): TLS + protokolli Cast v2, si një TCL/Chromecast.
// Përdorimi: node tools/fake-cast.js --port 19009
// GET http://127.0.0.1:<port+1>/state  → çfarë po "shfaq" (për testet).
const tls = require('tls');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { encode, decode } = require('../server/cast');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('--port', 19009));
const APP = 'CC1AD845';

const state = { app: null, media: null, volume: 0.3, loads: [], stops: 0 };
let session = 0;
const socks = new Set();

function receiverStatus() {
  return {
    applications: state.app ? [{ appId: APP, sessionId: state.app, transportId: state.app, displayName: 'Default Media Receiver' }] : [],
    volume: { level: state.volume, muted: false },
  };
}
function mediaStatus() {
  return state.media ? [{ mediaSessionId: 1, playerState: state.media.playerState, idleReason: state.media.idleReason, media: { contentId: state.media.url } }] : [];
}
const broadcast = (ns, data) => { for (const s of socks) s.write(encode('receiver-0', '*', ns, data)); };

const server = tls.createServer({
  key: fs.readFileSync(path.join(__dirname, 'fake-cast.key')),
  cert: fs.readFileSync(path.join(__dirname, 'fake-cast.crt')),
}, (sock) => {
  socks.add(sock);
  let buf = Buffer.alloc(0);
  const reply = (m, ns, data) => sock.write(encode(m.dest, m.source, ns, data));
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 4) {
      const len = buf.readUInt32BE(0);
      if (buf.length < 4 + len) break;
      const m = decode(buf.subarray(4, 4 + len));
      buf = buf.subarray(4 + len);
      const q = m.data || {};
      const id = q.requestId;
      if (q.type === 'PING') reply(m, m.namespace, { type: 'PONG' });
      else if (q.type === 'GET_STATUS' && /receiver/.test(m.namespace)) reply(m, m.namespace, { type: 'RECEIVER_STATUS', requestId: id, status: receiverStatus() });
      else if (q.type === 'LAUNCH') {
        state.app = `session-${++session}`;
        state.media = null;
        reply(m, m.namespace, { type: 'RECEIVER_STATUS', requestId: id, status: receiverStatus() });
      } else if (q.type === 'STOP' && /receiver/.test(m.namespace)) {
        state.app = null; state.media = null; state.stops++;
        reply(m, m.namespace, { type: 'RECEIVER_STATUS', requestId: id, status: receiverStatus() });
      } else if (q.type === 'SET_VOLUME') {
        state.volume = q.volume.level;
        reply(m, m.namespace, { type: 'RECEIVER_STATUS', requestId: id, status: receiverStatus() });
      } else if (q.type === 'LOAD') {
        if (!state.app || q.sessionId !== state.app) { reply(m, m.namespace, { type: 'LOAD_FAILED', requestId: id }); continue; }
        const isVideo = /^video\//.test(q.media.contentType);
        state.media = { url: q.media.contentId, type: q.media.contentType, playerState: isVideo ? 'PLAYING' : 'PAUSED' };
        state.loads.push(q.media.contentId);
        reply(m, m.namespace, { type: 'MEDIA_STATUS', requestId: id, status: mediaStatus() });
        if (isVideo) {
          const cur = state.media;
          // Video "mbaron" pas 2 sekondash.
          setTimeout(() => {
            if (state.media !== cur) return;
            cur.playerState = 'IDLE'; cur.idleReason = 'FINISHED';
            broadcast('urn:x-cast:com.google.cast.media', { type: 'MEDIA_STATUS', status: mediaStatus() });
          }, 2000);
        }
      }
    }
  });
  sock.on('close', () => socks.delete(sock));
  sock.on('error', () => socks.delete(sock));
});
server.listen(PORT, '127.0.0.1', () => console.log(`fake cast në ${PORT}`));

http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ ...state, playing: !!state.app && !!state.media }));
}).listen(PORT + 1, '127.0.0.1');
