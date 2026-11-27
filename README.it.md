# Hegart Media Hub

[🇦🇱 Shqip](README.md) · [🇬🇧 English](README.en.md) · 🇮🇹 Italiano

Gestisci video e foto sulle **Smart TV Samsung** della tua rete locale. Carichi i contenuti una volta, il programma trova le TV automaticamente, le mostra come icone e invia un video, una foto o una playlist a una TV o a più TV insieme. Usa **DLNA/UPnP**, supportato da tutte le Smart TV Samsung, quindi sulle TV non si installa nulla.

## Funzioni
- Libreria multimediale con trascinamento e conversione automatica in MP4 (H.264/AAC) e JPEG
- Rilevamento automatico delle TV con stato online/offline e anteprima di ciò che viene riprodotto
- Invio a una TV o a un gruppo; playlist con ripetizione e durata delle foto
- Ripresa automatica quando la TV o il PC si riavviano; volume; rinomina TV; aggiunta tramite IP
- **Telefono:** il pulsante **Telefono** mostra un codice QR; puoi aggiungerlo alla schermata Home come app
- **Password** per il pannello e **controllo da ovunque** con Tailscale
- Interfaccia in **albanese, inglese e italiano**

## Installazione (Windows 10/11)
1. Avvia **`HegartMediaHub-Setup.exe`** e segui i passaggi. L'installazione chiede la lingua.
   - Se **Smart App Control** lo blocca, è perché il programma non ha una firma digitale. Disattiva Smart App Control (Sicurezza di Windows → Controllo app e browser) oppure avvialo dal codice sorgente (sotto).
2. Vengono create le icone su Desktop e menu Start, il programma si avvia con Windows (in background) e Windows Firewall viene configurato.
3. Clicca l'icona **Hegart Media Hub** per aprire il pannello su `http://localhost:8080`.

Dati e log: `%LOCALAPPDATA%\Hegart Media Hub`.

## Uso dal telefono
1. Il telefono deve essere sulla **stessa rete Wi-Fi** del PC.
2. Nel pannello clicca **Telefono** e inquadra il codice QR.
3. Aggiungilo alla schermata Home: Android (Chrome) ⋮ → *Aggiungi a schermata Home*; iPhone (Safari) ⬆ → *Aggiungi alla schermata Home*.
4. Suggerimento: assegna al PC un **IP fisso** nel router.

## Password
In **Impostazioni** (⚙) imposta una password. Telefoni e altri computer dovranno accedere (ricordato per 60 giorni). Il PC su cui gira il programma non ne ha mai bisogno, quindi lì puoi cambiarla o rimuoverla anche se l'hai dimenticata. Le TV non sono interessate.

## Controllo da ovunque (Tailscale)
1. Imposta una **password** in Impostazioni.
2. Installa [Tailscale](https://tailscale.com/download) sul PC ed esegui l'accesso.
3. Installa l'app Tailscale sul telefono e accedi con **lo stesso account**.
4. Il pulsante **Telefono** mostrerà un secondo codice QR, "Da ovunque (Tailscale)".

## Preparare le TV Samsung (una volta)
- TV e PC nella **stessa rete**.
- La prima volta la TV può chiedere **Consenti**: accetta. Per disattivare la richiesta: *Impostazioni → Generali → Gestione dispositivi esterni → Gestione connessione dispositivi → Notifica di accesso*.
- *Impostazioni → Generali → Rete → Impostazioni avanzate → Accensione con dispositivo mobile → Attivo*.

## Avvio dal codice sorgente
```
npm install
npm start            # http://localhost:8080
npm run build:win    # crea l'installer Windows (richiede NSIS + curl)
```
