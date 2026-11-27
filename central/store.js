// Të dhënat e serverit qendror në një skedar JSON (pak përdorues, pa databazë).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
const FILE = path.join(DATA_DIR, 'db.json');

let db = { users: [], secret: null };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { /* i ri */ }
if (!db.secret) db.secret = crypto.randomBytes(32).toString('hex');

let timer = null;
function flush() {
  clearTimeout(timer);
  timer = null;
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}
function save() {
  if (!timer) timer = setTimeout(flush, 300);
}
if (!fs.existsSync(FILE)) flush();

const findUser = (id) => db.users.find((u) => u.id === id);
const findByUsername = (name) => db.users.find((u) => u.username.toLowerCase() === String(name).toLowerCase());
const hasAdmin = () => db.users.some((u) => u.role === 'admin');

module.exports = {
  get db() { return db; },
  DATA_DIR, save, flush, findUser, findByUsername, hasAdmin,
};
