// TV Media Hub — serveri kryesor.
const path = require('path');
const os = require('os');
const express = require('express');
const multer = require('multer');
const { db } = require('./store');
const media = require('./media');
const tvs = require('./tvs');

const app = express();
app.use(express.json());

const upload = multer({ dest: media.UPLOAD_DIR, limits: { fileSize: 8 * 1024 ** 3 } });

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message }));

// ---------- Skedarët që TV-të i shkarkojnë (me header-at DLNA) ----------
app.use('/media', express.static(media.MEDIA_DIR, {
  acceptRanges: true,
  setHeaders(res, file) {
    const isImg = /\.(jpe?g)$/i.test(file);
    res.setHeader('transferMode.dlna.org', isImg ? 'Interactive' : 'Streaming');
    res.setHeader('contentFeatures.dlna.org', isImg
      ? 'DLNA.ORG_PN=JPEG_LRG;DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=00f00000000000000000000000000000'
      : 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01500000000000000000000000000000');
    res.setHeader('Access-Control-Allow-Origin', '*');
  },
}));
app.use('/thumbs', express.static(media.THUMB_DIR, { maxAge: '7d' }));

// ---------- API: media ----------
app.get('/api/media', (req, res) => res.json(db.media));

app.post('/api/media', upload.array('files', 50), wrap(async (req, res) => {
  const added = [];
  const errors = [];
  for (const f of req.files || []) {
    try { added.push(media.addUpload(f)); } catch (e) { errors.push(e.message); }
  }
  res.json({ added, errors });
}));

app.patch('/api/media/:id', wrap(async (req, res) => {
  const m = db.media.find((x) => x.id === req.params.id);
  if (!m) throw new Error('Media nuk u gjet');
  if (req.body.name) m.name = String(req.body.name).slice(0, 120);
  require('./store').save();
  res.json(m);
}));

app.delete('/api/media/:id', wrap(async (req, res) => {
  if (!media.remove(req.params.id)) throw new Error('Media nuk u gjet');
  res.json({ ok: true });
}));

// ---------- API: TV ----------
app.get('/api/tvs', (req, res) => res.json({ scanning: tvs.isScanning(), tvs: tvs.list() }));

app.post('/api/tvs/scan', wrap(async (req, res) => {
  await tvs.scan();
  res.json({ tvs: tvs.list() });
}));

app.post('/api/tvs/manual', wrap(async (req, res) => {
  const tv = await tvs.addManual(req.body.address);
  res.json(tv);
}));

app.patch('/api/tvs/:id', wrap(async (req, res) => {
  tvs.rename(req.params.id, req.body.name);
  res.json({ ok: true });
}));

app.delete('/api/tvs/:id', wrap(async (req, res) => {
  tvs.forget(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/play', wrap(async (req, res) => {
  const { mediaIds, loop, photoSeconds } = req.body;
  await tvs.playList(req.params.id, mediaIds || [], { loop, photoSeconds });
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/stop', wrap(async (req, res) => {
  await tvs.stop(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/tvs/:id/volume', wrap(async (req, res) => {
  await tvs.setVolume(req.params.id, Number(req.body.level));
  res.json({ ok: true });
}));

app.get('/api/tvs/:id/volume', wrap(async (req, res) => {
  res.json({ level: await tvs.refreshVolume(req.params.id) });
}));

// Dërgo të njëjtën përmbajtje në disa TV njëherësh.
app.post('/api/broadcast', wrap(async (req, res) => {
  const { tvIds = [], mediaIds = [], loop, photoSeconds, action } = req.body;
  const results = await Promise.all(tvIds.map(async (id) => {
    try {
      if (action === 'stop') await tvs.stop(id);
      else await tvs.playList(id, mediaIds, { loop, photoSeconds });
      return { id, ok: true };
    } catch (e) {
      return { id, ok: false, error: e.message };
    }
  }));
  res.json({ results });
}));

app.get('/api/info', (req, res) => {
  res.json({ ffmpeg: media.hasFfmpeg(), addresses: lanAddresses(), port: tvs.PORT, version: require('../package.json').version });
});

// ---------- Paneli web ----------
app.use(express.static(path.join(__dirname, '..', 'public')));

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

media.ffmpegReady.then(() => {
  app.listen(tvs.PORT, '0.0.0.0', () => {
    const addrs = lanAddresses();
    console.log('\n  TV Media Hub po punon ✅');
    console.log(`  Hape në këtë PC:      http://localhost:${tvs.PORT}`);
    for (const a of addrs) console.log(`  Nga telefoni (WiFi):  http://${a}:${tvs.PORT}`);
    console.log(`  FFmpeg: ${media.hasFfmpeg() ? 'aktiv (videot konvertohen automatikisht)' : 'NUK u gjet — videot nuk konvertohen'}\n`);
    tvs.start();
  });
});
