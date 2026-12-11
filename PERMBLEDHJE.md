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

## v1.3.1 (2026-12-04): TV s'del më "Offline" nga një vonesë e vetme
- Kontrolli i statusit (çdo 15 s) e shënon TV-në Offline vetëm pas 3 dështimeve radhazi (~45 s); koha e pritjes 5 s në vend të 3 s. Ndryshohet me `TVMH_OFFLINE_AFTER`.
- Arsyeja: një Samsung në Wi-Fi të dobët (lokali, 192.168.2.126) kalonte Offline/Online dhe çdo "kthim" fals e niste foton/videon nga e para ("Caricamento").

## v1.4.0 (2026-12-05): oraret, TV të hequra, filtri i amplifikatorëve, "Mbaje zgjuar"
- **Orari për çdo foto/video** (ikona e orës te biblioteka): nga–deri + ditët (bosh = çdo ditë; kalon edhe mesnatën). Në çdo playlist elementi shfaqet vetëm në orarin e vet; kur s'ka asgjë në orar, TV ndalohet dhe statusi del "Në pritje". Kontrolli çdo 30 s (`TVMH_SCHEDULE_CHECK_MS`). Logjika: `server/schedule.js`.
- **Orari i TV-së** (paneli anësor → "Orari dhe ndezja"): jashtë orarit TV ndalohet, brenda orarit playlist-a vazhdon vetë.
- **Mbaje TV-në zgjuar** (fikur si parazgjedhje): kur TV fiket brenda orarit dërgohet Wake-on-LAN çdo 60 s (MAC gjendet vetë nga ARP ose shkruhet me dorë); foto e vetme ridërgohet çdo 15 min (`TVMH_KEEPAWAKE_REFRESH_MS`). Te Samsung duhet "Power On with Mobile" = On. **E paprovuar në TV të vërtetë.**
- **TV e hequr nuk rishfaqet më**: ruhet te `db.hiddenTvs`; kërkimi e anashkalon; "TV të hequra (n) → Rikthe" poshtë ekraneve. "Shto me IP" e rikthen gjithashtu.
- **Pajisjet vetëm-audio** (p.sh. Yamaha R-N803D në lokal, 192.168.2.91) pyeten me ConnectionManager/GetProtocolInfo; kur s'pranojnë image/ ose video/ nuk shtohen dhe hiqen nga lista nëse ishin shtuar më parë. Dyfishimet me të njëjtën IP (pajisje online) nuk shtohen.
- `tools/fake-tv.js` ka ConnectionManager dhe `--audio-only`.

## v1.5.0 (2026-12-05) + serveri qendror 1.1.0: përditësimi automatik, përmbajtja qendrore, grupet, gabimet e qarta
- **Përditësimi automatik** (`server/updater.js`): media.hegart.de → Admin → "Përditësimi i programit" → ngarko `HegartMediaHub-Setup-X.Y.Z.exe`. PC-të e marrin manifestin (version + sha256) në lidhje, e shkarkojnë me token-in e PC-së dhe e instalojnë natën 03:00–06:00, në 15 min e para pas nisjes, menjëherë ("Instaloje menjëherë") ose me "↻ Përditëso tani" për një lokal. Instaluesi krijon detyrën e Windows **"Hegart Media Hub Update"** (`/RL HIGHEST`, vetëm me `schtasks /Run`) → `HegartMediaHub.exe --self-update` rikontrollon sha256 te serveri, kopjon te `<INSTDIR>\update\setup.exe` dhe e nis `/S`; në heshtje instaluesi rinis programin përmes shkurtores Startup (`--background`). Instalimet para 1.5.0 s'e kanë detyrën → instaloje 1.5.0 një herë me dorë. **Pjesa Windows (detyra, /S, rinisja) s'është provuar në PC të vërtetë.** Paneli lokal: Cilësimet → Përditësimi (auto on/off, Instalo tani — vetëm nga PC).
- **Përmbajtja qendrore** (`central/files.js`, `server/remote-content.js`): admini ngarkon foto/video (≤95 MB nga Cloudflare) dhe i dërgon te lokalet; PC-të offline i marrin kur lidhen (radha `loc.pendingContent`, konfirmim `content-ack`); shtohen te biblioteka si ngarkim normal.
- **Grupet e TV-ve**: fusha "Grupi" te paneli i TV-së; ekranet ndahen sipas grupit, "Zgjidh grupin" → "Dërgo përmbajtje".
- **Gabimet e qarta**: `explain()` te tvs.js e kthen gabimin teknik (HTTP 501, 716, timeout…) në çelës `tv_refused/tv_denied/tv_cant_fetch/tv_format/tv_no_answer/tv_busy/tv_other`, përkthyer në 3 gjuhë; detajet teknike mbeten poshtë.
- Testet: `central/npm test` ka hapat e përditësimit dhe përmbajtjes qendrore.

## v1.6.0 (2026-12-09) + serveri qendror 1.2.0: siguria
- **Përditësimet e nënshkruara (Ed25519).** Build-i nënshkruan instaluesin me çelësin privat `~/.hegart-media-hub/update-signing-key.pem` (VETËM në Mac, s'është në kod dhe s'duhet kopjuar në server/NAS) → `dist/HegartMediaHub-Setup-X.Y.Z.exe.sig`. Çelësi publik është te `server/update-sign.js` dhe `central/update-sign.js` (mbaji njësoj). Mesazhi i nënshkruar: `HEGART-MEDIA-HUB-UPDATE\n<version>\n<sha256>`.
  - Serveri qendror refuzon ngarkimin pa `.sig` të vlefshëm (`bad_signature`); te admini zgjidhen njëherësh `.exe` dhe `.exe.sig`.
  - Programi në PC e verifikon nënshkrimin kur merr manifestin dhe sërish në `--self-update` (procesi me të drejta admini), plus refuzon versionet jo më të reja (`not_newer`). Kështu as llogaria admin e vjedhur, as vetë serveri qendror s'mund të instalojnë program të huaj në PC.
  - PC-të me 1.5.0 s'e kontrollojnë ende nënshkrimin: mbrojtja vlen pasi të kenë marrë 1.6.0.
  - **Nëse humbet çelësi privat**: s'mund të dërgohen më përditësime automatike; duhet çelës i ri + instalim me dorë i versionit me çelësin e ri në çdo PC. Mbaje një kopje offline (USB/menaxher fjalëkalimesh).
- **Paneli lokal nga rrjeti vetëm me fjalëkalim.** Pa fjalëkalim hapet vetëm nga vetë PC-ja (localhost) dhe nga media.hegart.de; celularët/kompjuterët e tjerë marrin faqen e hyrjes me shpjegimin (`/api/login-info`, `no_password_set`). `/media/` mbetet i hapur për TV-të. Me fjalëkalim gjithçka si më parë.
- **Mbrojtje nga faqet e huaja në shfletuesin e PC-së**: nga loopback pranohet vetëm Host `localhost/127.0.0.1/[::1]` (kundër DNS rebinding); POST/PUT/DELETE me `Origin` të huaj → 403.
- Testet (`central/npm test`) mbulojnë nënshkrimin (pa sig, sig e skedarit/versionit tjetër, çelës i huaj) dhe qasjen nga IP-ja LAN.

## v1.6.1 (2026-12-11): TV që e bllokon PC-në, "Kontrollo lidhjen"
Rasti: Samsung QB43C (Smart Signage, IP 192.168.2.84) refuzonte çdo komandë UPnP nga PC-ja me `HTTP 400 / UPnP 402`, edhe `GetTransportInfo`. Shkaku është te TV-ja: Menu → System → Sicherheit → "Netzwerksperre" (dhe "Mobilgeräte-Anschluss…"), menu me PIN 6-shifror që e jep instaluesi ose Samsung Business Support. Programi nuk mund ta anashkalojë.
- `dlna.load()` provon metadata `full` (me profil DLNA, size, duration) → `simple` (`http-get:*:<mime>:*`) → `none` dhe mban mend te `tv.metaMode` atë që punon. Pas 402 të parë kontrollon `GetTransportInfo`: 401/402/403/606 → `tv_blocked`, pa provuar më. Riprovimi i një TV-je të bllokuar bëhet çdo 5 min.
- `POST /api/tvs/:id/check` + butoni "Kontrollo lidhjen" te paneli i TV-së: description.xml → GetTransportInfo → HEAD i medias → SetAVTransportURI në 3 mënyra. Rezultati: ok / offline / blocked (me IP-në e PC-së) / media_unreachable / rejected, me detajet në `<details>`. Pas provës rikthehet playlist-a.
- Kur fshihen të gjitha mediat e një playlist-e, luajtja ndalet (`emptied()`), pa cikël `playIndex ↔ advance`.
- `protocolInfo` dhe `contentFeatures.dlna.org` përdorin mime-in e vërtetë; `DLNA.ORG_PN=JPEG_LRG` vetëm për JPEG.
- Dërgimi i SOAP mbeti i njëjtë (`fetch` me `SOAPACTION`). Ideja dhe copa kodi u morën nga dega `claude/nifty-hawking-kvzvq1` (7689aa6), pa e bashkuar degën.
- `tools/fake-tv.js --strict` (refuzon metadata me profil DLNA) dhe `--blocked` (402 për çdo komandë; `GET /_block?on=0|1`). Testi e2e e mbulon.
