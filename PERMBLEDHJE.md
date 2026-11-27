# Hegart Media Hub (ish TV Media Hub): përmbledhje e projektit (për vazhdim)

## Qëllimi
Një aplikacion për të menaxhuar videot dhe fotot në **6 Samsung Smart TV** (seria UE, televizorë të zakonshëm, jo Smart Signage) në të njëjtin rrjet me një **PC Windows**. Përdoruesi krijon një bibliotekë me video dhe foto, gjen TV-të në rrjet, i sheh si ikona, klikon njërën (ose disa) dhe i dërgon videon, foton ose një playlist.

## Ku ndodhet kodi
- **Lokal** (që nga 2026-11-27, pa GitHub): `~/Documents/HEGART STUDIO/Hegart Media Hub` (git lokal).
- Kopje te NAS-i: `studio/Hegart Media Hub/Kodi` dhe instaluesit te `studio/Hegart Media Hub/Instaluesi`.
- Ndërtimi në Mac: `npm run build:win` (duhet `makensis` nga Homebrew) → `dist/HegartMediaHub-Setup-<versioni>.exe`.
- Historia e vjetër: GitHub `Besari88/besari88`, branch `claude/dazzling-goodall-264fpn` (nuk përditësohet më).
- Udhëzimet: `README.md` (shqip), `README.en.md` dhe `README.it.md`

## Arkitektura aktuale (v1.1.0): punon vetëm në rrjetin lokal
- **Teknologjia:** server **Node.js** (Express) në PC dhe panel web (HTML/JS pa framework).
- **Lidhja me TV-të:** me **DLNA/UPnP**, pa instaluar asgjë te TV-të.
  - TV-të gjenden me **SSDP**.
  - Kontrollohen me komanda SOAP: `SetAVTransportURI`, `Play`, `Stop`, `GetTransportInfo`, `SetVolume`.
  - Videot dhe fotot i shkarkojnë nga PC-ja (`http://IP-e-PC:8080/media/...`), me header-at DLNA.
- **Konvertimi:** me **FFmpeg**, videot në MP4 H.264/AAC (maksimum 1080p) dhe fotot në JPEG.
- **Ruajtja:** `%LOCALAPPDATA%\TV Media Hub` (`db.json`, media, thumbnails, log).
- **Skedarët kryesorë:**
  - `server/index.js`: API dhe nisja e serverit
  - `server/tvs.js`: zbulimi, statusi online, motori i playlist-ave, rifillimi automatik
  - `server/ssdp.js` dhe `server/dlna.js`: protokollet e TV-ve
  - `server/media.js`: ngarkimi dhe konvertimi me FFmpeg
  - `server/auth.js`: fjalëkalimi i panelit
  - `server/i18n.js` dhe `public/i18n.js`: përkthimet (sq/en/it)
  - `public/`: paneli web
  - `tools/fake-tv.js`: simulator Samsung TV për testim
  - `build/`: ndërtimi i `.exe` dhe i instaluesit

## Funksionet e gatshme
- Biblioteka e medias me drag & drop dhe konvertim automatik
- Zbulim automatik i TV-ve, me status 🟢/🔴 dhe thumbnail të asaj që po luhet
- Dërgim te një TV ose te disa njëherësh, me playlist (video dhe foto), loop dhe sa sekonda qëndron çdo foto
- Rifillim automatik kur TV fiket e ndizet, ose kur riniset PC-ja
- Volumi, riemërtimi i TV-ve dhe shtimi me IP
- **Celulari:** kod QR në panel; paneli mund të shtohet në ekranin e celularit si aplikacion (PWA)
- **Fjalëkalim** opsional për panelin. PC-ja hyn pa fjalëkalim; pas 5 provave të gabuara hyrja bllokohet 1 minutë.
- Udhëzime për **Tailscale**, për kontroll nga jashtë rrjetit
- **Tri gjuhë:** shqip, anglisht, italisht, në panel dhe në instalues

## Programi Windows
- Një `.exe` i vetëm (Node.js SEA), me ikonën e vet, pa dritare konsole, që lejon vetëm një instancë.
- Instaluesi NSIS (3 gjuhë):
  - instalon në Program Files;
  - krijon ikonat në Desktop dhe Start Menu, plus "Ndalo" dhe "Çinstalo";
  - e nis programin me Windows (`--background`);
  - shton rregullën e Windows Firewall.
- Ndërtimi: `npm run build:win`. Testohet automatikisht në Windows me GitHub Actions (`.github/workflows/tv-media-hub-windows.yml`). Të dy versionet, v1.0 dhe v1.1, i kaluan testet.
- **Problem i njohur:** **Smart App Control** i Windows 11 e bllokon `.exe`-në, sepse programi nuk ka nënshkrim dixhital.
  - Përdoruesi e zgjidhi duke e fikur Smart App Control, dhe programi **funksionon**.
  - Zgjidhja e përhershme do të ishte code signing, p.sh. Microsoft Trusted Signing (~10 $/muaj).

## Testimi
- I testuar me TV të simuluara (simulatori DLNA) dhe në Windows të vërtetë (GitHub Actions).
- Përdoruesi e ka instaluar dhe thotë që **punon**.

## HAPI I ARDHSHËM: sistem me llogari dhe server qendror
**Kërkesa e përdoruesit:**
- Një **llogari admini** që kontrollon të gjithë përdoruesit dhe mund t'u ndryshojë fjalëkalimet **nga kudo**, jo vetëm nga i njëjti WiFi.
- Çdo **lokal ose dyqan ka përdoruesin e vet**. Në PC-në e lokalit, programi hyn me atë përdorues.

**Plani i propozuar:**
- **Server qendror** në serverin ekzistues të **Hegart Studio**: llogaritë, paneli i adminit dhe ndërmjetësimi i lidhjeve.
- **PC-ja e çdo lokali** lidhet vetë me serverin me një lidhje dalëse (WebSocket), pa hapur porte në router.
  - Herën e parë kërkon përdoruesin dhe fjalëkalimin e lokalit; pastaj ruan një token.
- **Admini** (nga kudo):
  - krijon, bllokon ose fshin përdorues;
  - u ndryshon fjalëkalimet;
  - sheh statusin online/offline të çdo lokali dhe të TV-ve të tij;
  - hyn në panelin e çdo lokali dhe kontrollon TV-të e tij.
- **Përdoruesi i lokalit** sheh vetëm TV-të e veta, edhe nga celulari jashtë WiFi-t, përmes serverit qendror.
- **Videot mbeten në PC-në e lokalit**, sepse TV-të i marrin prej aty. Kur ngarkohet një video nga larg, ajo kalon përmes serverit te PC-ja.
- **Faza e parë:** (a) menaxhimi i përdoruesve dhe fjalëkalimeve, plus statusi, dhe (b) kontrolli i TV-ve nga larg. Një përdorues për lokal.
- **Më vonë:** (c) përmbajtje e përbashkët, p.sh. e njëjta reklamë në të gjitha lokalet njëherësh.

**Pyetje ende pa përgjigje:**
1. **Serveri i Hegart Studio:** a është VPS me SSH apo hosting i përbashkët (cPanel/Plesk me Node.js)? Cili OS? A ka Docker?
2. **Domain ose subdomain** për panelin, p.sh. `tv.hegartstudio.com`.
3. **Sa lokale/dyqane** do të ketë afërsisht?
4. A mjafton **një përdorues për lokal**, apo duhen disa (p.sh. pronar dhe punonjës)?

**Shënim sigurie:** mos ndaj fjalëkalime ose çelësa SSH në chat. Skripti i instalimit ekzekutohet nga ai që menaxhon serverin.

## v1.2.0 (2026-11-27): emri i ri dhe serveri qendror
- Programi u riemërtua **Hegart Media Hub** (`HegartMediaHub.exe`, `%LOCALAPPDATA%\Hegart Media Hub`). Instaluesi heq versionin e vjetër "TV Media Hub" dhe programi i zhvendos vetë të dhënat e vjetra.
- **Serveri qendror** te `tv-media-hub/central/` (Node.js + Express + ws, të dhënat në JSON), për `https://media.hegart.de`. Shih `central/README.md`.
  - Admini (`/hub/admin`): lokale, fjalëkalime, bllokim, shkëputje e PC-së, statusi online i PC-ve dhe TV-ve, hapja e panelit të çdo lokali.
  - PC-ja lidhet te Cilësimet → "Hegart Media Hub" me përdoruesin e lokalit (`server/hub.js`); ruhet vetëm token-i.
  - Paneli nga larg është i njëjti panel lokal, i përcjellë përmes WebSocket-it (protokolli binar te `central/protocol.js`).
- Testi i plotë: `cd central && npm test` (edhe në GitHub Actions, job `central`).
- Instalimi i planifikuar: LXC i ri në Proxmox-in e Hegart Studio, Debian 13, port 8098, Cloudflare Tunnel për media.hegart.de.

## v1.2.0 shtesë (2026-11-27): kyçja e programit
- Bllokimi ose fshirja e lokalit te media.hegart.de kyç programin në PC-në e lokalit (TV-të ndalen, paneli tregon faqen e kyçjes, ruhet edhe pas rindezjes). Zhbllokimi e hap vetë.
- PC-ja që s'lidhet me serverin për 7 ditë kyçet vetë; hapet sapo lidhja kthehet.

## v1.3.0 (2026-11-27): Google Cast (Chromecast, TCL/Sony/Philips/Hisense me Google TV)
- `server/cast.js`: protokolli Cast v2 (TLS 8009) pa librari të jashtme + gjetja mDNS (`multicast-dns`).
- TV-të Cast shfaqen në panel si të tjerat (video, foto, loop, volum, kyçje). Kur një TV ka edhe DLNA, përdoret DLNA.
- Shto me IP: IP e thjeshtë provon DLNA pastaj Cast; `cast://IP` detyron Cast.
- Testuar në TCL Google TV të studios (192.168.178.135) me DLNA dhe me Cast; testi automatik ka TV Cast të simuluar (`tools/fake-cast.js`).
