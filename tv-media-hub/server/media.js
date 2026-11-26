// Biblioteka e medias: ngarkimi, konvertimi (FFmpeg) në formate që Samsung i luan, thumbnail.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { db, save, DATA_DIR } = require('./store');
const { AppError } = require('./i18n');

const MEDIA_DIR = path.join(DATA_DIR, 'media');
const THUMB_DIR = path.join(DATA_DIR, 'thumbs');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
for (const d of [MEDIA_DIR, THUMB_DIR, UPLOAD_DIR]) fs.mkdirSync(d, { recursive: true });

let FFMPEG = null;
function detectFfmpeg() {
  const { APP_DIR, isPackaged } = require('./paths');
  const candidates = [];
  if (isPackaged) candidates.push(path.join(APP_DIR, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'));
  else { try { const p = require('ffmpeg-static'); if (p) candidates.push(p); } catch {} }
  candidates.push('ffmpeg');
  return (async () => {
    for (const c of candidates) {
      const ok = await new Promise((res) => {
        const p = spawn(c, ['-version'], { stdio: 'ignore', windowsHide: true });
        p.on('error', () => res(false));
        p.on('exit', (code) => res(code === 0));
      });
      if (ok) return (FFMPEG = c);
    }
    return null;
  })();
}
const ffmpegReady = detectFfmpeg();

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-y', ...args], { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => { err += d; if (err.length > 200000) err = err.slice(-100000); });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve(err) : reject(new Error(err.split('\n').slice(-4).join(' ')))));
  });
}

// Lexon informacionin e skedarit nga dalja e "ffmpeg -i".
async function probe(file) {
  const out = await new Promise((resolve) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('exit', () => resolve(err));
    p.on('error', () => resolve(''));
  });
  const d = out.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  return {
    duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0,
    video: (out.match(/Stream #.*Video: (\w+)/) || [])[1] || null,
    audio: (out.match(/Stream #.*Audio: (\w+)/) || [])[1] || null,
    container: (out.match(/Input #0, ([\w,]+)/) || [])[1] || '',
    pixfmt: (out.match(/Video: \w+[^,]*, (\w+)/) || [])[1] || '',
  };
}

const VIDEO_EXT = /\.(mp4|m4v|mov|mkv|avi|webm|wmv|flv|mpg|mpeg|ts|3gp)$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|bmp|webp|heic|heif|tiff?)$/i;

function mediaType(file) {
  if (VIDEO_EXT.test(file.originalname) || file.mimetype.startsWith('video/')) return 'video';
  if (IMAGE_EXT.test(file.originalname) || file.mimetype.startsWith('image/')) return 'image';
  return null;
}

/** Shton një skedar të ngarkuar në bibliotekë dhe e përpunon në sfond. */
function addUpload(file) {
  const type = mediaType(file);
  if (!type) {
    fs.rm(file.path, () => {});
    throw new AppError('unsupported_format', { name: file.originalname });
  }
  const id = crypto.randomBytes(6).toString('hex');
  const item = {
    id,
    name: Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/\.[^.]+$/, ''),
    type,
    status: 'processing',
    file: null,
    mime: type === 'image' ? 'image/jpeg' : 'video/mp4',
    size: 0,
    duration: 0,
    width: 0,
    height: 0,
    createdAt: Date.now(),
    error: null,
  };
  db.media.unshift(item);
  save();
  process_(item, file).catch((e) => {
    item.status = 'error';
    item.error = e.message;
    save();
  }).finally(() => fs.rm(file.path, () => {}));
  return item;
}

async function process_(item, upload) {
  await ffmpegReady;
  const ext = path.extname(upload.originalname).toLowerCase();

  if (!FFMPEG) {
    // Pa FFmpeg: ruajmë skedarin origjinal (TV mund të mos i luajë të gjitha formatet).
    const fileName = item.id + ext;
    fs.copyFileSync(upload.path, path.join(MEDIA_DIR, fileName));
    item.file = fileName;
    item.mime = upload.mimetype || item.mime;
    item.thumb = item.type === 'image' ? fileName : null;
    item.thumbInMedia = item.type === 'image';
    item.size = fs.statSync(path.join(MEDIA_DIR, fileName)).size;
    item.status = 'ready';
    return save();
  }

  if (item.type === 'image') {
    const fileName = item.id + '.jpg';
    const out = path.join(MEDIA_DIR, fileName);
    // JPEG, maksimumi 3840x2160, ruan proporcionin.
    await run(['-i', upload.path, '-frames:v', '1', '-vf',
      "scale='min(3840,iw)':'min(2160,ih)':force_original_aspect_ratio=decrease,format=yuvj420p", '-q:v', '2', out]);
    await run(['-i', out, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', path.join(THUMB_DIR, item.id + '.jpg')]);
    item.file = fileName;
  } else {
    const info = await probe(upload.path);
    if (!info.video) throw new Error('err_no_video');
    const fileName = item.id + '.mp4';
    const out = path.join(MEDIA_DIR, fileName);
    const compatible = info.video === 'h264' && /mp4|mov/.test(info.container) && (!info.audio || info.audio === 'aac') && /yuv420p|yuvj420p/.test(info.pixfmt);
    if (compatible) {
      // Vetëm "remux" me faststart (shpejt, pa humbje cilësie).
      await run(['-i', upload.path, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', out]);
    } else {
      item.converting = true;
      save();
      await run(['-i', upload.path, '-map', '0:v:0', '-map', '0:a:0?',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-profile:v', 'high', '-level', '4.1', '-pix_fmt', 'yuv420p',
        '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', out]);
      delete item.converting;
    }
    const final = await probe(out);
    item.duration = final.duration;
    await run(['-ss', String(Math.min(1, final.duration / 3)), '-i', out, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4',
      path.join(THUMB_DIR, item.id + '.jpg')]).catch(() => {});
    item.file = fileName;
  }
  item.thumb = fs.existsSync(path.join(THUMB_DIR, item.id + '.jpg')) ? item.id + '.jpg' : null;
  item.size = fs.statSync(path.join(MEDIA_DIR, item.file)).size;
  item.status = 'ready';
  save();
}

function remove(id) {
  const i = db.media.findIndex((m) => m.id === id);
  if (i < 0) return false;
  const [m] = db.media.splice(i, 1);
  if (m.file) fs.rm(path.join(MEDIA_DIR, m.file), () => {});
  if (m.thumb && !m.thumbInMedia) fs.rm(path.join(THUMB_DIR, m.thumb), () => {});
  save();
  return true;
}

// Media që mbetën "processing" nga një nisje e mëparshme konsiderohen me gabim.
for (const m of db.media) if (m.status === 'processing') { m.status = 'error'; m.error = 'err_interrupted'; }

module.exports = { addUpload, remove, MEDIA_DIR, THUMB_DIR, UPLOAD_DIR, ffmpegReady, hasFfmpeg: () => !!FFMPEG };
