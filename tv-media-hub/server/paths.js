// Shtigjet e aplikacionit: punon si nga kodi (npm start) ashtu edhe si TVMediaHub.exe i paketuar.
const path = require('path');
const fs = require('fs');

let isPackaged = false;
try { isPackaged = require('node:sea').isSea(); } catch {}

// Dosja ku ndodhen "public/" dhe ffmpeg.exe.
const APP_DIR = isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');

// Të dhënat (media, databaza) — në program të instaluar ruhen te dosja e përdoruesit,
// sepse "Program Files" nuk lejon shkrim.
const DATA_DIR = process.env.TVMH_DATA ||
  (isPackaged
    ? path.join(process.env.LOCALAPPDATA || path.join(require('os').homedir(), 'AppData', 'Local'), 'TV Media Hub')
    : path.join(APP_DIR, 'data'));

fs.mkdirSync(DATA_DIR, { recursive: true });

module.exports = { isPackaged, APP_DIR, DATA_DIR, PUBLIC_DIR: path.join(APP_DIR, 'public') };
