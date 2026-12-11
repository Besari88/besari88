// Ndërton programin Windows:
//   dist/HegartMediaHub-Setup-<version>.exe   (instaluesi)
//   dist/HegartMediaHub-Portable-<version>.zip (pa instalim)
//
// Përdorimi (në Linux/macOS/Windows me "makensis" të instaluar):  npm run build:win
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import * as ResEdit from 'resedit';

const require = createRequire(import.meta.url);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build');
const CACHE = path.join(BUILD, '.cache');
const DIST = path.join(ROOT, 'dist');
const STAGE = path.join(DIST, 'win');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const NODE_VERSION = process.version; // blob-i SEA duhet të përputhet me versionin e node.exe
const FFMPEG_URL = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-win32-x64.gz';

const step = (m) => console.log(`\n▶ ${m}`);
fs.mkdirSync(CACHE, { recursive: true });
fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });

function download(url, dest) {
  if (fs.existsSync(dest)) return console.log(`  (nga cache) ${path.basename(dest)}`);
  console.log(`  shkarkim: ${url}`);
  execFileSync('curl', ['-fL', '--retry', '3', '-o', dest + '.part', url], { stdio: 'inherit' });
  fs.renameSync(dest + '.part', dest);
}

// 1. Bashko gjithë serverin në një skedar të vetëm.
step('Bundle i serverit (esbuild)');
const bundle = path.join(CACHE, 'app.cjs');
await esbuild.build({
  entryPoints: [path.join(ROOT, 'server', 'index.js')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: bundle,
  external: ['ffmpeg-static'],
  logLevel: 'warning',
});

// 2. Blob-i "Single Executable Application" i Node.js.
step('Krijimi i blob-it SEA');
const blob = path.join(CACHE, 'sea-prep.blob');
const seaConfig = path.join(CACHE, 'sea-config.json');
fs.writeFileSync(seaConfig, JSON.stringify({ main: bundle, output: blob, disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false }));
execFileSync(process.execPath, ['--experimental-sea-config', seaConfig], { stdio: 'inherit' });

// 3. node.exe për Windows (i njëjti version).
step(`node.exe ${NODE_VERSION} për Windows`);
const nodeExe = path.join(CACHE, `node-${NODE_VERSION}-win-x64.exe`);
download(`https://nodejs.org/dist/${NODE_VERSION}/win-x64/node.exe`, nodeExe);

const exeOut = path.join(STAGE, 'HegartMediaHub.exe');

// 4. Fut aplikacionin brenda exe-së (në node.exe të pastër, si në dokumentimin e Node.js).
step('Injektimi i aplikacionit (postject)');
fs.copyFileSync(nodeExe, exeOut);
execFileSync(process.execPath, [
  path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js'),
  exeOut, 'NODE_SEA_BLOB', blob,
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
], { stdio: 'inherit' });

// 5. Ikona, informacioni i versionit, heqja e nënshkrimit të vjetër (i pavlefshëm pas injektimit).
step('Ikona dhe informacioni i programit');
{
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exeOut), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(BUILD, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const target = groups.length ? groups[0] : { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, target.id, target.lang, ico.icons.map((i) => i.data));

  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
  const [a, b, c] = VERSION.split('.').map(Number);
  const langs = vi.getAllLanguagesForStringValues();
  for (const lang of langs.length ? langs : [{ lang: 1033, codepage: 1200 }]) {
    vi.setStringValues(lang, {
      ProductName: 'Hegart Media Hub',
      FileDescription: 'Hegart Media Hub',
      CompanyName: 'Hegart Media Hub',
      InternalName: 'HegartMediaHub',
      OriginalFilename: 'HegartMediaHub.exe',
      LegalCopyright: 'Hegart Media Hub',
      FileVersion: VERSION,
      ProductVersion: VERSION,
    });
  }
  vi.setFileVersion(a, b, c, 0);
  vi.setProductVersion(a, b, c, 0);
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exeOut, Buffer.from(exe.generate()));
}

// 6. Program pa dritare konsole (punon në sfond).
step('Subsystem → Windows GUI (pa dritare të zezë)');
{
  const buf = fs.readFileSync(exeOut);
  const pe = buf.readUInt32LE(0x3c);
  if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('PE header i pavlefshëm');
  const opt = pe + 24;
  buf.writeUInt16LE(2, opt + 68); // IMAGE_SUBSYSTEM_WINDOWS_GUI
  fs.writeFileSync(exeOut, buf);
}

// 7. FFmpeg për Windows (konvertimi i videove).
step('FFmpeg për Windows');
const ffGz = path.join(CACHE, 'ffmpeg-win32-x64.gz');
download(FFMPEG_URL, ffGz);
const zlib = await import('node:zlib');
fs.writeFileSync(path.join(STAGE, 'ffmpeg.exe'), zlib.gunzipSync(fs.readFileSync(ffGz)));

// 8. Paneli web dhe dokumentet.
step('Skedarët e panelit');
fs.cpSync(path.join(ROOT, 'public'), path.join(STAGE, 'public'), { recursive: true });
fs.writeFileSync(path.join(STAGE, 'README.txt'),
`Hegart Media Hub ${VERSION}

=== SHQIP ===
Hape panelin: kliko ikonën "Hegart Media Hub" në Desktop, ose shko te http://localhost:8080
Nga celulari: butoni "Celulari" në panel tregon kodin QR (i njëjti WiFi).
Programi punon në sfond dhe niset vetë me Windows.
Ndalo: Start Menu → Hegart Media Hub → "Ndalo Hegart Media Hub".
Të dhënat: %LOCALAPPDATA%\\Hegart Media Hub  (log: hegart-media-hub.log)

=== ENGLISH ===
Open the panel: click the "Hegart Media Hub" icon on the Desktop, or go to http://localhost:8080
From your phone: the "Phone" button in the panel shows a QR code (same Wi-Fi).
The program runs in the background and starts automatically with Windows.
Stop: Start Menu → Hegart Media Hub → "Stop Hegart Media Hub".
Data: %LOCALAPPDATA%\\Hegart Media Hub  (log: hegart-media-hub.log)

=== ITALIANO ===
Apri il pannello: clicca l'icona "Hegart Media Hub" sul Desktop, oppure vai su http://localhost:8080
Dal telefono: il pulsante "Telefono" nel pannello mostra un codice QR (stessa rete Wi-Fi).
Il programma funziona in background e si avvia automaticamente con Windows.
Arresta: menu Start → Hegart Media Hub → "Arresta Hegart Media Hub".
Dati: %LOCALAPPDATA%\\Hegart Media Hub  (log: hegart-media-hub.log)

FFmpeg (https://ffmpeg.org) — GPL.
`.replace(/\n/g, '\r\n'));

// 9. Instaluesi.
step('Instaluesi (NSIS)');
const sizeKb = Math.round(fs.readdirSync(STAGE, { recursive: true })
  .map((f) => path.join(STAGE, f)).filter((f) => fs.statSync(f).isFile())
  .reduce((s, f) => s + fs.statSync(f).size, 0) / 1024);
const setup = path.join(DIST, `HegartMediaHub-Setup-${VERSION}.exe`);
execFileSync('makensis', [
  '-V2',
  '-INPUTCHARSET', 'UTF8',
  `-DVERSION=${VERSION}`,
  `-DSRC=${STAGE}`,
  `-DOUTFILE=${setup}`,
  `-DSIZE_KB=${sizeKb}`,
  path.join(BUILD, 'installer.nsi'),
], { stdio: 'inherit', cwd: BUILD, env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' } }); // pa locale UTF-8 makensis në macOS refuzon tekstin shqip

// 9b. Nënshkrimi i instaluesit për përditësimin automatik (çelësi privat vetëm në këtë Mac).
step('Nënshkrimi i përditësimit');
const KEY = process.env.HMH_SIGNING_KEY || path.join(os.homedir(), '.hegart-media-hub', 'update-signing-key.pem');
const sigFile = `${setup}.sig`;
fs.rmSync(sigFile, { force: true });
if (fs.existsSync(KEY)) {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(setup)).digest('hex');
  const signing = require('../server/update-sign.js');
  const sig = signing.sign(VERSION, sha, fs.readFileSync(KEY, 'utf8'));
  if (!signing.verify(VERSION, sha, sig)) throw new Error('nënshkrimi nuk përputhet me çelësin publik te server/update-sign.js');
  fs.writeFileSync(sigFile, `${sig}\n`);
  console.log(`  ${path.relative(ROOT, sigFile)}`);
} else {
  console.log(`  ⚠️  Çelësi ${KEY} mungon — instaluesi s'mund të shpërndahet si përditësim automatik.`);
}

// 10. Versioni portable (zip).
step('Versioni portable (zip)');
const zip = path.join(DIST, `HegartMediaHub-Portable-${VERSION}.zip`);
fs.rmSync(zip, { force: true });
try {
  execFileSync('zip', ['-qr9', zip, '.'], { cwd: STAGE, stdio: 'inherit' });
} catch {
  console.log('  (zip nuk u gjet — kapërcehet)');
}

const mb = (f) => (fs.existsSync(f) ? `${(fs.statSync(f).size / 1024 ** 2).toFixed(1)} MB` : '—');
console.log(`\n✅ Gati:\n  ${path.relative(ROOT, setup)}  (${mb(setup)})\n  ${path.relative(ROOT, zip)}  (${mb(zip)})\n`);
