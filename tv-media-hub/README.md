# TV Media Hub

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
- **Kontroll nga telefoni:** hap adresën që shfaqet në krye të panelit, nga i njëjti WiFi.

## Instalimi në PC (Windows)

1. Instalo **Node.js LTS** nga https://nodejs.org
2. Shkarko këtë dosje (`tv-media-hub`) në PC.
3. Kliko dy herë **`start-windows.bat`**.
   - Herën e parë instalon paketat (1–2 minuta).
   - Kur Windows Firewall pyet, zgjidh **Allow** për rrjetet **Private**. Pa këtë, TV-të nuk gjenden dhe nuk mund të shkarkojnë videot.
4. Paneli hapet vetë në `http://localhost:8080`.

> Nga terminali: `npm install` dhe pastaj `npm start`.

### Që të niset vetë kur ndizet PC-ja
Shtyp `Win + R`, shkruaj `shell:startup` dhe vendos aty një shortcut të `start-windows.bat`.

## Përgatitja e Samsung TV-ve (një herë)

1. TV-të dhe PC-ja duhet të jenë në **të njëjtin rrjet** (i njëjti router).
2. Herën e parë që dërgon diçka, TV-ja mund të shfaqë një dritare **"Allow / Lejo"**: zgjidh **Allow**.
   Që të mos pyesë më: **Settings → General → External Device Manager → Device Connection Manager → Access Notification → Off** (ose "First Time Only").
3. Që TV-ja të gjendet edhe kur ndizet nga standby: **Settings → General → Network → Expert Settings → Power On with Mobile → On**.
4. Rekomandohet t'i jepet çdo TV-je **IP fikse** në router (DHCP reservation).

## Zgjidhja e problemeve

| Problemi | Zgjidhja |
|---|---|
| Nuk gjendet asnjë TV | Kontrollo firewall-in (Allow për Node.js), që TV është ndezur dhe në të njëjtin rrjet. Provo **Shto me IP**. |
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
public/           Paneli web
tools/fake-tv.js  Simulator Samsung TV për testim pa TV
data/             Media dhe databaza (krijohet automatikisht)
```

### Testim pa TV
```
node tools/fake-tv.js --port 9197 --name "[TV] Samsung Test"
npm start
```
