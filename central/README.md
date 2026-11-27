# Hegart Media Hub: serveri qendror

Serveri që mban llogaritë dhe lidh PC-të e lokaleve me panelin nga larg (`https://media.hegart.de`).

## Si funksionon
- **Admini** hyn te `/hub/admin`: krijon lokale (një përdorues për lokal), u ndryshon fjalëkalimet, i bllokon ose i fshin, sheh cilat PC dhe TV janë online, dhe hap panelin e çdo lokali.
- **PC-ja e lokalit** (programi Windows, v1.2+) lidhet te **Cilësimet → Hegart Media Hub** me përdoruesin dhe fjalëkalimin e lokalit. Ruhet vetëm një token, jo fjalëkalimi. Lidhja është dalëse (WebSocket), pa porte në router.
- **Përdoruesi i lokalit** hyn te `media.hegart.de` dhe sheh vetëm panelin e lokalit të vet, edhe nga celulari jashtë WiFi-t.
- Paneli nga larg është i njëjti panel i PC-së: çdo kërkesë kalon përmes serverit te PC-ja. Videot mbeten në PC.
- Nga larg nuk lejohen: ndalimi i programit, fjalëkalimi i panelit lokal dhe lidhja me serverin.

## Kufizime
- Cloudflare (plani falas) pranon ngarkime deri në **100 MB** për skedar. Videot më të mëdha ngarkohen nga PC-ja e lokalit.
- Një PC për lokal. Nëse lidhet një PC tjetër me të njëjtin përdorues, i vjetri shkëputet.

## Ndërrimet e adminit
| Veprimi | Çfarë ndodh |
|---|---|
| Ndrysho fjalëkalimin | Përdoruesi del nga të gjitha pajisjet. PC-ja mbetet e lidhur. |
| Blloko | Përdoruesi dhe PC-ja shkëputen derisa të zhbllokohet. |
| Shkëput PC-në | Token-i i PC-së anulohet; në PC duhet hyrë sërish. |
| Fshi | Lokali fshihet dhe PC-ja shkëputet. |

## Instalimi (LXC Debian 13 në Proxmox)
1. Kopjo dosjen `central/` (me `node_modules`, `npm ci --omit=dev`) në LXC dhe nis `sh install-lxc.sh` si root.
2. Shërbimi `mediahub` punon në portin `8098`; të dhënat te `/var/lib/mediahub/db.json` (kopjet rezervë para përditësimeve te `/root/mediahub-backup`).
3. Admini i parë krijohet te `http://<IP-ja e LXC>:8098/hub/setup`, **vetëm nga rrjeti lokal** (përmes Cloudflare refuzohet).
4. Cloudflare Tunnel: `media.hegart.de` → `http://localhost:8098`.

## Testi
```
npm ci && npm test
```
Nis serverin, programin e lokalit dhe një TV të simuluar, dhe provon hyrjen, ngarkimin, dërgimin, bllokimin dhe shkëputjen.
