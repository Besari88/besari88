// Përmbajtja që admini dërgon nga serveri qendror: shkarkohet dhe shtohet te biblioteka e këtij PC-je.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, save } = require('./store');
const media = require('./media');

let hub = null; // { request(path), send(obj) }
const queue = [];
let working = false;

function received() {
  if (!db.settings) db.settings = {};
  if (!Array.isArray(db.settings.receivedContent)) db.settings.receivedContent = [];
  return db.settings.receivedContent;
}

function enqueue(items) {
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || !/^[0-9a-f]{16}$/.test(String(it.id)) || queue.some((q) => q.id === it.id)) continue;
    queue.push(it);
  }
  run();
}

async function run() {
  if (working || !hub) return;
  working = true;
  try {
    while (queue.length) {
      const it = queue[0];
      try {
        if (!received().includes(it.id)) await fetchOne(it);
        hub.send({ t: 'content-ack', id: it.id });
        queue.shift();
      } catch (e) {
        console.error('[content]', it.name, e.message);
        // Provo sërish më vonë (p.sh. interneti ra gjatë shkarkimit); lidhja e re e ridërgon listën.
        queue.length = 0;
      }
    }
  } finally {
    working = false;
  }
}

async function fetchOne(it) {
  const res = await hub.request(`/hub/api/agent/content/${it.id}`);
  if (res.status === 404) return; // admini e fshiu ndërkohë
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const tmp = path.join(media.UPLOAD_DIR, `hub-${it.id}-${crypto.randomBytes(3).toString('hex')}`);
  const out = fs.createWriteStream(tmp);
  const h = crypto.createHash('sha256');
  let size = 0;
  for await (const chunk of res.body) {
    h.update(chunk);
    size += chunk.length;
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (it.sha256 && h.digest('hex') !== it.sha256) { fs.rmSync(tmp, { force: true }); throw new Error('sha256 mismatch'); }
  // addUpload pret emrin si multer (latin1); kështu shkronjat ë/ç ruhen saktë.
  const name = String(it.name || 'media');
  media.addUpload({ path: tmp, originalname: Buffer.from(name, 'utf8').toString('latin1'), mimetype: '', size });
  received().push(it.id);
  if (received().length > 500) received().splice(0, received().length - 500);
  save();
  console.log(`[content] u shtua nga qendra: ${name}`);
}

function start(opts) {
  hub = opts.hub;
}

module.exports = { start, enqueue };
