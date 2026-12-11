// Skedarët që serveri qendror u shpërndan PC-ve të lokaleve:
//  - instaluesi i versionit të ri të programit (përditësimi automatik)
//  - përmbajtja qendrore (foto/video që admini i dërgon te një ose disa lokale)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const signing = require('./update-sign');

const UPD_DIR = path.join(store.DATA_DIR, 'updates');
const CONTENT_DIR = path.join(store.DATA_DIR, 'content');
for (const d of [UPD_DIR, CONTENT_DIR]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });

const MAX_UPDATE = 300 * 1024 ** 2;
const MAX_CONTENT = 500 * 1024 ** 2; // disku i LXC-së është i vogël; Cloudflare lejon ≤100 MB për kërkesë
const MEDIA_EXT = /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?|mp4|m4v|mov|mkv|avi|wmv|webm|mpe?g|ts|flv|3gp)$/i;

class FileError extends Error {
  constructor(key, status = 400) { super(key); this.key = key; this.status = status; }
}

/** Ruan trupin e kërkesës (skedar i papërpunuar) në `dest`; kthen madhësinë dhe sha256. */
function receive(req, dest, max) {
  return new Promise((resolve, reject) => {
    const tmp = `${dest}.part-${crypto.randomBytes(4).toString('hex')}`;
    const out = fs.createWriteStream(tmp, { mode: 0o600 });
    const h = crypto.createHash('sha256');
    let size = 0;
    let failed = false;
    const fail = (e) => {
      if (failed) return;
      failed = true;
      req.unpipe?.(out);
      out.destroy();
      fs.rm(tmp, () => {});
      reject(e);
    };
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { fail(new FileError('file_too_large', 413)); req.resume(); return; }
      h.update(c);
    });
    req.on('error', fail);
    req.on('aborted', () => fail(new FileError('upload_aborted')));
    out.on('error', fail);
    out.on('finish', () => {
      if (failed) return;
      if (!size) { fs.rm(tmp, () => {}); return reject(new FileError('empty_file')); }
      fs.renameSync(tmp, dest);
      resolve({ size, sha256: h.digest('hex') });
    });
    req.pipe(out);
  });
}

// ---------- Versionet ----------
const parseVer = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
function cmpVer(a, b) {
  const x = parseVer(a), y = parseVer(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Manifesti që u dërgohet PC-ve (pa shtegun e skedarit në server). */
function updateManifest() {
  const u = store.db.update;
  if (!u) return null;
  return { version: u.version, sha256: u.sha256, sig: u.sig || null, size: u.size, immediate: !!u.immediate, notes: u.notes || '', uploadedAt: u.uploadedAt };
}

async function saveUpdate(req, { version, immediate, notes, filename, sig }) {
  const v = String(version || (String(filename || '').match(/(\d+\.\d+\.\d+)/) || [])[1] || '').trim();
  if (!/^\d+\.\d+\.\d+$/.test(v)) throw new FileError('bad_version');
  const file = `HegartMediaHub-Setup-${v}.exe`;
  const dest = path.join(UPD_DIR, file);
  // Ruhet fillimisht me emër të përkohshëm: një ngarkim i refuzuar s'prek instaluesin aktual.
  const tmp = `${dest}.new`;
  const { size, sha256 } = await receive(req, tmp, MAX_UPDATE);
  // Kontroll i thjeshtë: instaluesi Windows nis me "MZ".
  const fd = fs.openSync(tmp, 'r');
  const head = Buffer.alloc(2);
  fs.readSync(fd, head, 0, 2, 0);
  fs.closeSync(fd);
  if (head.toString('latin1') !== 'MZ') { fs.rmSync(tmp, { force: true }); throw new FileError('not_installer'); }
  // Pranohet vetëm instaluesi i nënshkruar te Mac-u (skedari .sig që krijon build-i).
  if (!signing.verify(v, sha256, sig)) { fs.rmSync(tmp, { force: true }); throw new FileError('bad_signature'); }
  fs.renameSync(tmp, dest);
  // Mbahet vetëm versioni i fundit.
  for (const f of fs.readdirSync(UPD_DIR)) if (f !== file) fs.rmSync(path.join(UPD_DIR, f), { force: true });
  store.db.update = { version: v, file, sha256, sig: String(sig).trim(), size, immediate: !!immediate, notes: String(notes || '').slice(0, 500), uploadedAt: Date.now() };
  store.save();
  return updateManifest();
}

const updatePath = () => (store.db.update ? path.join(UPD_DIR, store.db.update.file) : null);

// ---------- Përmbajtja qendrore ----------
function contentList() {
  if (!Array.isArray(store.db.content)) store.db.content = [];
  return store.db.content;
}

async function saveContent(req, filename) {
  const name = path.basename(String(filename || '')).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '').trim().slice(0, 160);
  if (!name || !MEDIA_EXT.test(name)) throw new FileError('unsupported_file');
  const id = crypto.randomBytes(8).toString('hex');
  const { size, sha256 } = await receive(req, path.join(CONTENT_DIR, id), MAX_CONTENT);
  const item = { id, name, size, sha256, createdAt: Date.now() };
  contentList().unshift(item);
  store.save();
  return item;
}

function removeContent(id) {
  const list = contentList();
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) throw new FileError('not_found', 404);
  list.splice(i, 1);
  fs.rmSync(path.join(CONTENT_DIR, id), { force: true });
  for (const u of store.db.users) if (u.pendingContent) u.pendingContent = u.pendingContent.filter((x) => x !== id);
  store.save();
}

const contentById = (id) => contentList().find((c) => c.id === id) || null;
const contentPath = (id) => path.join(CONTENT_DIR, id);

/** Elementet që një lokal ende s'i ka marrë. */
function pendingFor(loc) {
  return (loc.pendingContent || []).map(contentById).filter(Boolean).map(({ id, name, size, sha256 }) => ({ id, name, size, sha256 }));
}

module.exports = {
  FileError, receive, cmpVer, updateManifest, saveUpdate, updatePath,
  contentList, saveContent, removeContent, contentById, contentPath, pendingFor,
};
