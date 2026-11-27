# Hegart Media Hub

[🇦🇱 Shqip](README.md) · 🇬🇧 English · [🇮🇹 Italiano](README.it.md)

Manage videos and photos on **Samsung Smart TVs** on your local network. Upload media once, find the TVs automatically, see them as icons and send a video, a photo or a playlist to one TV or to several at once. It uses **DLNA/UPnP**, which every Samsung Smart TV supports, so nothing is installed on the TVs.

## Features
- Media library with drag & drop and automatic conversion to MP4 (H.264/AAC) and JPEG
- Automatic TV discovery with live online/offline status and a thumbnail of what's playing
- Send to one TV or to a group; playlists with loop and photo duration
- Auto-resume when a TV or the PC restarts; volume control; rename TVs; add a TV by IP
- **Phone:** the **Phone** button shows a QR code; add it to your home screen as an app
- **Password** for the panel and **remote control from anywhere** via Tailscale
- Interface in **Albanian, English and Italian**

## Install (Windows 10/11)
1. Run **`HegartMediaHub-Setup.exe`** and follow the steps. The installer asks for your language.
   - If **Smart App Control** blocks it, the program is not code-signed. Turn Smart App Control off (Windows Security → App & browser control), or run from source (below).
2. The installer adds Desktop/Start Menu shortcuts, starts the program with Windows (in the background) and configures Windows Firewall.
3. Click the **Hegart Media Hub** icon to open the panel at `http://localhost:8080`.

Data and logs: `%LOCALAPPDATA%\Hegart Media Hub`.

## Using it from your phone
1. The phone must be on the **same Wi-Fi** as the PC.
2. Click **Phone** in the panel and scan the QR code.
3. Add it to the home screen: Android (Chrome) ⋮ → *Add to Home screen*; iPhone (Safari) ⬆ → *Add to Home Screen*.
4. Tip: give the PC a **fixed IP** in your router.

## Password
In **Settings** (⚙) set a password. Phones and other computers must then sign in (remembered for 60 days). The PC running the program never needs it, so you can change or remove it there even if you forgot it. The TVs are not affected.

## Control from anywhere (Tailscale)
1. Set a **password** in Settings.
2. Install [Tailscale](https://tailscale.com/download) on the PC and sign in.
3. Install the Tailscale app on your phone and sign in with **the same account**.
4. The **Phone** button now shows a second QR code, "From anywhere (Tailscale)".

## Prepare the Samsung TVs (once)
- TVs and PC on the **same network**.
- The first time, the TV may show an **Allow** prompt: accept it. To disable it: *Settings → General → External Device Manager → Device Connection Manager → Access Notification*.
- *Settings → General → Network → Expert Settings → Power On with Mobile → On*.

## Run from source
```
npm install
npm start            # http://localhost:8080
npm run build:win    # builds the Windows installer (needs NSIS + curl)
```
