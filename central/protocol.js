// Protokolli binar mes serverit qendror dhe PC-së së lokalit (një kornizë WebSocket = një mesazh).
// [1 bajt lloji][4 bajt id e kërkesës][të dhënat]
// E njëjta skemë është edhe te ../server/hub.js — ndryshoji bashkë.
const REQ_HEAD = 1, REQ_BODY = 2, REQ_END = 3, RES_HEAD = 4, RES_BODY = 5, RES_END = 6, ABORT = 7;
const CHUNK = 256 * 1024;

function encode(type, id, payload) {
  const p = payload ? Buffer.from(payload) : Buffer.alloc(0);
  const b = Buffer.allocUnsafe(5 + p.length);
  b.writeUInt8(type, 0);
  b.writeUInt32BE(id, 1);
  p.copy(b, 5);
  return b;
}

function decode(data) {
  const b = Buffer.isBuffer(data) ? data : Buffer.concat(data);
  if (b.length < 5) throw new Error('short frame');
  return { type: b.readUInt8(0), id: b.readUInt32BE(1), payload: b.subarray(5) };
}

module.exports = { REQ_HEAD, REQ_BODY, REQ_END, RES_HEAD, RES_BODY, RES_END, ABORT, CHUNK, encode, decode };
