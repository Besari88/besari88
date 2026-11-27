# Hegart Media Hub

🇦🇱 Shqip · [🇬🇧 English](README.en.md) · [🇮🇹 Italiano](README.it.md)

Aplikacion për të menaxhuar videot dhe fotot në **Samsung Smart TV** në rrjetin lokal.
Ngarkon median një herë, gjen automatikisht TV-të në rrjet, i shfaq si ikona dhe
dërgon te secila (ose te disa njëherësh) videon, foton ose një playlist.

Funksionon me **DLNA/UPnP**, që e kanë të gjitha Samsung Smart TV-të, pa instaluar asgjë te TV-të.

## Çfarë bën

- **Biblioteka e medias:** ngarkim me drag & drop. Videot konvertohen automatikisht në MP4 (H.264/AAC) që i luan çdo Samsung. Fotot konvertohen në JPEG.
- **Zbulim automatik i TV-ve** në rrjet (SSDP), me status live 🟢 online / 🔴 offline dhe thumbnail të asaj që po luhet.
- **Dërgim te një TV ose te disa njëherësh** (zgjidh ☐ disa TV → "Dërgo përmbajtje").
- **Playlist:** video dhe foto të përziera, me renditjen që zgjedh, loop, dhe sa sekonda qëndron çdo foto.
- **Rifillim automatik:** kur TV fiket e ndizet, ose kur riniset PC-ja, përmbajtja vazhdon vetë.
- **Volumi**, emërtim i TV-ve (p.sh. "Bari", "Hyrja"), shtim me IP nëse zbulimi bllokohet.
- **Kontroll nga celulari:** butoni **Celulari** tregon një kod QR. E skanon dhe paneli hapet; mund ta shtosh edhe si aplikacion në ekran.
- **Fjalëkalim** për panelin dhe **kontroll nga kudo** me Tailscale (falas).
- **Kontroll nga kudo me media.hegart.de:** te **Cilësimet → Hegart Media Hub** PC-ja lidhet me përdoruesin e lokalit. Admini i menaxhon të gjitha lokalet nga një panel (shih `central/README.md`).
- **Tri gjuhë:** shqip, anglisht dhe italisht (Cilësimet → Gjuha). Instaluesi pyet edhe ai për gjuhën.

## Instalimi në PC (Windows 10 / 11)

### Mënyra e rekomanduar: instaluesi `.exe`
1. Nise **`HegartMediaHub-Setup.exe`** dhe ndiq hapat (Next → Install → Finish).
   - Nëse Windows shfaq "Windows protected your PC", kliko **More info → Run anyway**. Kjo ndodh sepse programi nuk ka certifikatë komerciale (code signing).
2. Instaluesi bën vetë këto:
   - instalon programin në `C:\Program Files\Hegart Media Hub` (nuk ka nevojë për Node.js);
   - krijon ikonën **Hegart Media Hub** në Desktop dhe në Start Menu;
   - e nis programin **automatikisht kur ndizet PC-ja**, në sfond dhe pa dritare;
   - konfiguron **Windows Firewall** që TV-të ta gjejnë.
3. Për të hapur panelin, kliko ikonën në Desktop. Hapet në browser te `http://localhost:8080`.
4. Për ta ndalur: **Start Menu → Hegart Media Hub → Ndalo Hegart Media Hub**.
5. Për ta çinstaluar: **Settings → Apps**, ose **Start Menu → Hegart Media Hub → Çinstalo**.

Videot, fotot dhe lista e TV-ve ruhen te `%LOCALAPPDATA%\Hegart Media Hub`. Aty është edhe log-u `hegart-media-hub.log`, që ndihmon kur ka probleme.

> **Siguria:** paneli nuk ka fjalëkalim. Kushdo në të njëjtin rrjet mund ta hapë.

### Versioni portable (pa instalim)
Hap `HegartMediaHub-Portable.zip` dhe nis `HegartMediaHub.exe`. Në këtë rast firewall-i dhe nisja automatike nuk konfigurohen.

### Nga kodi burimor (për zhvillim)
Instalo Node.js LTS dhe nis `start-windows.bat`, ose `npm install` dhe pastaj `npm start`.

## Ndërtimi i instaluesit `.exe`

```
npm install
npm run build:win     # kërkon "makensis" (NSIS) dhe "curl"
```
Rezultati del te `dist/`. Instaluesi ndërtohet dhe testohet edhe automatikisht në Windows me GitHub Actions (`.github/workflows/tv-media-hub-windows.yml`). Skedarët e gatshëm shkarkohen nga faqja e workflow-it, te **Artifacts**.

## Përdorimi nga celulari

1. Celulari duhet të jetë në **të njëjtin WiFi** me PC-në.
2. Në panelin e PC-së kliko **Celulari** dhe skano kodin QR me kamerën e celularit.
3. Shtoje si aplikacion në ekran:
   - **Android (Chrome):** menyja ⋮ → **Add to Home screen**
   - **iPhone (Safari):** butoni ⬆ → **Add to Home Screen**
4. Këshillë: jepi PC-së **IP fikse** në router, që adresa të mos ndryshojë.

## Fjalëkalimi

Te **Cilësimet** (⚙) vendos një fjalëkalim. Pas kësaj, celularët dhe kompjuterët e tjerë hyjnë me fjalëkalim (mbahen mend 60 ditë). PC-ja ku është instaluar programi hyn gjithmonë pa fjalëkalim, prandaj aty mund ta ndryshosh ose ta heqësh edhe nëse e ke harruar. TV-të nuk preken, sepse ato vetëm shkarkojnë videot.

## Kontroll nga kudo (Tailscale)

Me [Tailscale](https://tailscale.com) (falas) e kontrollon panelin edhe jashtë rrjetit, p.sh. me internet mobil, pa hapur porte në router:

1. Vendos **fjalëkalim** te Cilësimet.
2. Instalo Tailscale në PC (tailscale.com/download) dhe hyr me një llogari (Google, Microsoft…).
3. Instalo aplikacionin Tailscale në celular dhe hyr me **të njëjtën llogari**.
4. Te butoni **Celulari** shfaqet një kod QR i dytë, "Nga kudo (Tailscale)". Skanoje.

## Përgatitja e Samsung TV-ve (një herë)

1. TV-të dhe PC-ja duhet të jenë në **të njëjtin rrjet** (i njëjti router).
2. Herën e parë që dërgon diçka, TV-ja mund të shfaqë një dritare **"Allow / Lejo"**: zgjidh **Allow**.
   Që të mos pyesë më: **Settings → General → External Device Manager → Device Connection Manager → Access Notification → Off** (ose "First Time Only").
3. Që TV-ja të gjendet edhe kur ndizet nga standby: **Settings → General → Network → Expert Settings → Power On with Mobile → On**.
4. Rekomandohet t'i jepet çdo TV-je **IP fikse** në router (DHCP reservation).

## Zgjidhja e problemeve

| Problemi | Zgjidhja |
|---|---|
| Nuk gjendet asnjë TV | Kontrollo që TV është ndezur dhe në të njëjtin rrjet. Provo **Shto me IP**. (Me versionin nga kodi: lejo Node.js në firewall.) |
| TV gjendet, por nuk luan | Prano dritaren "Allow" te TV-ja. Kontrollo që firewall-i lejon portin **8080**. |
| Videoja nuk luhet | Prit derisa të mbarojë "Duke konvertuar për TV…" në bibliotekë. |
| PC ka disa rrjete (VPN, Ethernet + WiFi) | Nise me `set HOST_IP=192.168.x.x` (IP-ja e PC-së në rrjetin e TV-ve) para `npm start`. |

## Kufizime të DLNA (që duhen ditur)

- Kur një TV është në standby të thellë, nuk mund ta ndezim nga aplikacioni.
- Nëse dikush shtyp **Stop/Back** me telekomandë, aplikacioni e rinis përmbajtjen pas pak sekondash. Kjo është e qëllimshme ("kiosk mode"). Për ta ndaluar, përdor butonin **Ndalo** në panel.
- PC-ja duhet të jetë ndezur, sepse TV-të i marrin videot prej saj.

## Struktura

```
server/index.js   Serveri web dhe API
server/tvs.js     Zbulimi i TV-ve, statusi, motori i playlist-ave
server/ssdp.js    Kërkimi në rrjet (SSDP/UPnP)
server/dlna.js    Komandat DLNA për TV-të (luaj, ndalo, volumi)
server/media.js   Ngarkimi dhe konvertimi me FFmpeg
server/paths.js   Shtigjet (kod burimor ose .exe i paketuar)
build/            Ndërtimi i .exe dhe i instaluesit (NSIS)
public/           Paneli web
tools/fake-tv.js  Simulator Samsung TV për testim pa TV
data/             Media dhe databaza (krijohet automatikisht)
```

### Testim pa TV
```
node tools/fake-tv.js --port 9197 --name "[TV] Samsung Test"
npm start
```
