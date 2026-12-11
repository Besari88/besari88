// Përkthimet e panelit: shqip (sq), anglisht (en), italisht (it).
(function () {
  const D = {
    'server.connecting': ['Duke u lidhur…', 'Connecting…', 'Connessione…'],
    'server.down': ['Serveri nuk përgjigjet', 'The server is not responding', 'Il server non risponde'],
    'server.ok': ['Serveri aktiv', 'Server running', 'Server attivo'],
    'server.phone': ['Nga telefoni: {url}', 'From your phone: {url}', 'Dal telefono: {url}'],
    'ffmpeg.missing': ['⚠ FFmpeg mungon', '⚠ FFmpeg missing', '⚠ FFmpeg mancante'],
    'online.count': ['{n} / {total} online', '{n} / {total} online', '{n} / {total} online'],
    'lang.label': ['Gjuha', 'Language', 'Lingua'],

    'btn.addIp': ['Shto me IP', 'Add by IP', 'Aggiungi per IP'],
    'btn.scan': ['Kërko TV', 'Find TVs', 'Cerca TV'],
    'btn.scanning': ['Duke kërkuar…', 'Searching…', 'Ricerca…'],
    'btn.phone': ['Celulari', 'Phone', 'Telefono'],
    'btn.settings': ['Cilësimet', 'Settings', 'Impostazioni'],
    'btn.selectAll': ['Zgjidh të gjitha', 'Select all', 'Seleziona tutte'],
    'btn.unselectAll': ['Hiq zgjedhjen', 'Clear selection', 'Deseleziona'],
    'btn.sendContent': ['Dërgo përmbajtje', 'Send content', 'Invia contenuto'],
    'btn.stop': ['Ndalo', 'Stop', 'Ferma'],
    'btn.stopIcon': ['■ Ndalo', '■ Stop', '■ Ferma'],
    'btn.play': ['▶ Luaj në TV', '▶ Play on TV', '▶ Riproduci sulla TV'],
    'btn.cancel': ['Anulo', 'Cancel', 'Annulla'],
    'btn.close': ['Mbyll', 'Close', 'Chiudi'],
    'btn.add': ['Shto', 'Add', 'Aggiungi'],
    'btn.forget': ['Hiqe TV-në', 'Remove TV', 'Rimuovi TV'],
    'btn.logout': ['Dil', 'Sign out', 'Esci'],

    'screens.title': ['Ekranet', 'Screens', 'Schermi'],
    'screens.hint': ["Kliko një TV për t'i dërguar video ose foto. Zgjidh disa njëherësh me ☐.",
      'Click a TV to send it a video or photo. Select several at once with ☐.',
      'Clicca su una TV per inviarle un video o una foto. Selezionane più di una con ☐.'],
    'library.title': ['Biblioteka e medias', 'Media library', 'Libreria multimediale'],
    'library.hint': ['Videot konvertohen automatikisht në format që e luajnë TV-të (Samsung, Google TV/Chromecast etj.).',
      'Videos are converted automatically to a format the TVs can play (Samsung, Google TV/Chromecast, etc.).',
      'I video vengono convertiti automaticamente in un formato riproducibile dalle TV (Samsung, Google TV/Chromecast, ecc.).'],
    'tab.all': ['Të gjitha', 'All', 'Tutti'],
    'tab.video': ['Video', 'Videos', 'Video'],
    'tab.photo': ['Foto', 'Photos', 'Foto'],
    'tag.video': ['Video', 'Video', 'Video'],
    'tag.photo': ['Foto', 'Photo', 'Foto'],
    'drop.html': ["<strong>Tërhiq skedarët këtu</strong> ose <u>kliko për t'i zgjedhur</u>",
      '<strong>Drag files here</strong> or <u>click to choose</u>',
      '<strong>Trascina qui i file</strong> oppure <u>clicca per sceglierli</u>'],

    'selection.count': ['{n} TV të zgjedhur', '{n} TVs selected', '{n} TV selezionate'],
    'drawer.choose': ['Zgjidh përmbajtjen', 'Choose content', 'Scegli il contenuto'],
    'drawer.chooseHint': ['Zgjidh një ose më shumë. Renditja e klikimeve bëhet renditja e playlist-ës.',
      'Pick one or more. The order you click is the playlist order.',
      "Scegline uno o più. L'ordine dei clic è l'ordine della playlist."],
    'drawer.chosen': ['{n} të zgjedhura', '{n} selected', '{n} selezionati'],
    'opt.loop': ['Përsërit pafundësisht (loop)', 'Repeat forever (loop)', "Ripeti all'infinito (loop)"],
    'opt.photoSec': ['Sa sekonda qëndron çdo foto', 'Seconds each photo is shown', 'Secondi di visualizzazione per foto'],
    'volume': ['Volumi', 'Volume', 'Volume'],
    'tv.name': ['Emri i TV-së', 'TV name', 'Nome della TV'],
    'tv.noContent': ['Pa përmbajtje', 'No content', 'Nessun contenuto'],

    'manual.title': ['Shto TV me adresë IP', 'Add a TV by IP address', 'Aggiungi una TV tramite indirizzo IP'],
    'manual.hint': ['Në TV: <b>Settings → General → Network → Network Status → IP Settings</b>.',
      'On the TV: <b>Settings → General → Network → Network Status → IP Settings</b>.',
      'Sulla TV: <b>Impostazioni → Generali → Rete → Stato rete → Impostazioni IP</b>.'],
    'manual.placeholder': ['p.sh. 192.168.1.45', 'e.g. 192.168.1.45', 'es. 192.168.1.45'],

    'status.offline': ['Offline', 'Offline', 'Offline'],
    'status.offlineText': ['TV është fikur ose jashtë rrjetit', 'The TV is off or not on the network', 'La TV è spenta o fuori rete'],
    'status.online': ['Online', 'Online', 'Online'],
    'status.ready': ['Gati', 'Ready', 'Pronta'],
    'status.error': ['Gabim', 'Error', 'Errore'],
    'status.finished': ['Playlist-a mbaroi', 'Playlist finished', 'Playlist terminata'],
    'status.playing': ['Po luan', 'Playing', 'In riproduzione'],
    'status.loading': ['Duke ngarkuar', 'Loading', 'Caricamento'],

    'empty.searching': ['Duke kërkuar TV në rrjet…', 'Searching for TVs on the network…', 'Ricerca di TV nella rete…'],
    'empty.none': ['Nuk u gjet asnjë TV ende', 'No TVs found yet', 'Nessuna TV trovata finora'],
    'empty.checks': ['Sigurohu që:', 'Make sure that:', 'Verifica che:'],
    'empty.c1': ['TV-të janë <b>ndezur</b> dhe në të njëjtin WiFi/rrjet me këtë PC',
      'the TVs are <b>on</b> and on the same Wi-Fi/network as this PC',
      'le TV siano <b>accese</b> e nella stessa rete/Wi-Fi di questo PC'],
    'empty.c2': ['Windows Firewall nuk e bllokon <b>Hegart Media Hub</b>', 'Windows Firewall is not blocking <b>Hegart Media Hub</b>',
      'Windows Firewall non blocchi <b>Hegart Media Hub</b>'],
    'empty.c3': ['Në TV: Settings → General → External Device Manager → Device Connection Manager → Access Notification',
      'On the TV: Settings → General → External Device Manager → Device Connection Manager → Access Notification',
      'Sulla TV: Impostazioni → Generali → Gestione dispositivi esterni → Gestione connessione dispositivi → Notifica di accesso'],
    'empty.manual': ['Nëse prapë nuk shfaqen, përdor <b>Shto me IP</b>.', "If they still don't appear, use <b>Add by IP</b>.",
      'Se ancora non compaiono, usa <b>Aggiungi per IP</b>.'],

    'toast.foundNew': ['U gjetën {n} TV të reja', 'Found {n} new TVs', 'Trovate {n} nuove TV'],
    'toast.scanDone': ['Kërkimi përfundoi: {n} TV', 'Search finished: {n} TVs', 'Ricerca completata: {n} TV'],
    'toast.connecting': ['Duke u lidhur me {ip}…', 'Connecting to {ip}…', 'Connessione a {ip}…'],
    'toast.added': ['U shtua: {name}', 'Added: {name}', 'Aggiunta: {name}'],
    'toast.stoppedSel': ['U ndalua në TV-të e zgjedhur', 'Stopped on the selected TVs', 'Fermato sulle TV selezionate'],
    'toast.stopped': ['U ndalua', 'Stopped', 'Fermato'],
    'toast.sent': ['U dërgua në TV ✅', 'Sent to the TV ✅', 'Inviato alla TV ✅'],
    'toast.sentMany': ['U dërgua në {ok} nga {total} TV', 'Sent to {ok} of {total} TVs', 'Inviato a {ok} TV su {total}'],
    'toast.chooseOne': ['Zgjidh të paktën një video ose foto', 'Choose at least one video or photo', 'Scegli almeno un video o una foto'],
    'toast.uploaded': ['U ngarkuan {n} skedarë', 'Uploaded {n} files', 'Caricati {n} file'],
    'toast.uploadFailed': ['Ngarkimi dështoi', 'Upload failed', 'Caricamento non riuscito'],
    'toast.chooseFiles': ['Zgjidh skedarë video ose foto', 'Choose video or photo files', 'Scegli file video o foto'],

    'group.title': ['Dërgim në grup', 'Group send', 'Invio di gruppo'],
    'group.text': ['{on} nga {total} online. E njëjta përmbajtje do të dërgohet te të gjithë.',
      '{on} of {total} online. The same content will be sent to all of them.',
      '{on} di {total} online. Lo stesso contenuto verrà inviato a tutte.'],
    'np.nothing': ['Asgjë nuk po luhet', 'Nothing is playing', 'Nessuna riproduzione'],
    'np.offline': ['TV është offline', 'The TV is offline', 'La TV è offline'],
    'picker.empty': ['Biblioteka është bosh. Ngarko video ose foto më poshtë.', 'The library is empty. Upload videos or photos below.',
      'La libreria è vuota. Carica video o foto qui sotto.'],
    'confirm.forget': ['Ta heq këtë TV nga lista? Kërkimi nuk do ta shtojë më; mund ta rikthesh te "TV të hequra".',
      'Remove this TV from the list? Searching will not add it again; you can bring it back under "Removed TVs".',
      "Rimuovere questa TV dall'elenco? La ricerca non la aggiungerà più; puoi ripristinarla in \"TV rimosse\"."],
    'hidden.title': ['TV të hequra ({n})', 'Removed TVs ({n})', 'TV rimosse ({n})'],
    'hidden.restore': ['Rikthe', 'Restore', 'Ripristina'],
    'hidden.restored': ['"{name}" u rikthye', '"{name}" restored', '"{name}" ripristinata'],

    'err.tv_refused': ['TV nuk e pranoi. Zakonisht TV është në standby (ekrani i fikur) ose duhet lejuar programi: Settings → General → External Device Manager → Device Connection Manager.', 'The TV refused it. Usually the TV is in standby (screen off) or the program must be allowed: Settings → General → External Device Manager → Device Connection Manager.', "La TV l'ha rifiutato. Di solito la TV è in standby (schermo spento) oppure il programma va autorizzato: Impostazioni → Generali → Gestione dispositivi esterni → Gestione connessione dispositivi."],
    'err.tv_denied': ['TV e ka bllokuar këtë PC. Te TV: Device Connection Manager → Device List → lejo PC-në (Allow).', 'The TV has blocked this PC. On the TV: Device Connection Manager → Device List → allow the PC.', 'La TV ha bloccato questo PC. Sulla TV: Gestione connessione dispositivi → Elenco dispositivi → consenti il PC.'],
    'err.tv_blocked': ['TV-ja e bllokon këtë PC. Te TV-ja: Menu → System → Sicherheit → Netzwerksperre: Aus. Pastaj shtyp "Kontrollo lidhjen".',
      'The TV is blocking this PC. On the TV: Menu → System → Security → Network Lock: Off. Then press "Check connection".',
      'La TV blocca questo PC. Sulla TV: Menu → Sistema → Sicurezza → Blocco rete: Off. Poi premi "Verifica connessione".'],
    'check.title': ['Lidhja me TV-në', 'Connection to the TV', 'Connessione alla TV'],
    'check.btn': ['Kontrollo lidhjen', 'Check connection', 'Verifica connessione'],
    'check.running': ['Po kontrollohet… (deri në 30 sekonda)', 'Checking… (up to 30 seconds)', 'Verifica in corso… (fino a 30 secondi)'],
    'check.ok': ['✅ Lidhja funksionon: TV-ja i pranon komandat dhe e hap skedarin nga ky PC.', '✅ The connection works: the TV accepts commands and opens the file from this PC.', '✅ La connessione funziona: la TV accetta i comandi e apre il file da questo PC.'],
    'check.okNoMedia': ['✅ TV-ja përgjigjet dhe i pranon komandat. Ngarko një foto që të provohet edhe shfaqja.', '✅ The TV answers and accepts commands. Upload a photo to also test showing it.', '✅ La TV risponde e accetta i comandi. Carica una foto per provare anche la visualizzazione.'],
    'check.offline': ['❌ TV-ja nuk përgjigjet. A është e ndezur dhe në të njëjtin rrjet me këtë PC?', '❌ The TV does not answer. Is it switched on and on the same network as this PC?', '❌ La TV non risponde. È accesa e nella stessa rete di questo PC?'],
    'check.blocked': ['⛔ TV-ja e bllokon këtë PC (IP {ip}). Te TV-ja: Menu → System → Sicherheit → Netzwerksperre: Aus. Te disa modele duhet lejuar PC-ja edhe te "Mobilgeräte-Anschluss…". Menyja kërkon PIN-in e TV-së (merre nga instaluesi ose nga Samsung).',
      '⛔ The TV is blocking this PC (IP {ip}). On the TV: Menu → System → Security → Network Lock: Off. On some models the PC must also be allowed under "Mobile device connection…". The menu asks for the TV PIN (get it from the installer or Samsung).',
      '⛔ La TV blocca questo PC (IP {ip}). Sulla TV: Menu → Sistema → Sicurezza → Blocco rete: Off. Su alcuni modelli il PC va consentito anche in "Connessione dispositivi mobili…". Il menu chiede il PIN della TV (chiedilo all\'installatore o a Samsung).'],
    'check.media_unreachable': ['⚠️ TV-ja përgjigjet, por skedari nuk hapet nga {url}. Kontrollo Windows Firewall (lejo Hegart Media Hub në rrjetet private) dhe që IP-ja e PC-së është e saktë.',
      '⚠️ The TV answers, but the file cannot be opened at {url}. Check Windows Firewall (allow Hegart Media Hub on private networks) and that the PC IP is correct.',
      '⚠️ La TV risponde, ma il file non si apre da {url}. Controlla Windows Firewall (consenti Hegart Media Hub sulle reti private) e che l\'IP del PC sia corretto.'],
    'check.rejected': ['⚠️ TV-ja i pranon komandat, por e refuzon skedarin në të gjitha mënyrat. Ky format nuk pranohet nga kjo TV: provo një foto JPEG ose video MP4 (H.264).',
      '⚠️ The TV accepts commands but rejects the file in every way. This format is not accepted by this TV: try a JPEG photo or an MP4 (H.264) video.',
      '⚠️ La TV accetta i comandi ma rifiuta il file in tutti i modi. Questo formato non è accettato da questa TV: prova una foto JPEG o un video MP4 (H.264).'],
    'check.details': ['Detajet teknike', 'Technical details', 'Dettagli tecnici'],
    'err.tv_cant_fetch': ["TV s'e hapi dot skedarin nga PC-ja. Kontrollo Windows Firewall dhe që PC e TV janë në të njëjtin rrjet.", 'The TV could not open the file from the PC. Check Windows Firewall and that the PC and TV are on the same network.', 'La TV non è riuscita ad aprire il file dal PC. Controlla Windows Firewall e che PC e TV siano sulla stessa rete.'],
    'err.tv_format': ['TV nuk e luan këtë format. Ngarkoje sërish skedarin ose provo një tjetër.', 'The TV cannot play this format. Upload the file again or try another one.', 'La TV non riproduce questo formato. Ricarica il file o provane un altro.'],
    'err.tv_no_answer': ['TV nuk përgjigjet: është e fikur, në standby të thellë ose jashtë Wi-Fi-t. Programi provon sërish vetë.', 'The TV does not answer: it is off, in deep standby or off the Wi-Fi. The program keeps retrying by itself.', 'La TV non risponde: è spenta, in standby profondo o fuori dal Wi-Fi. Il programma riprova da solo.'],
    'err.tv_busy': ['TV është e zënë (p.sh. po hap një aplikacion tjetër). Programi provon sërish vetë.', 'The TV is busy (e.g. opening another app). The program keeps retrying by itself.', "La TV è occupata (es. sta aprendo un'altra app). Il programma riprova da solo."],
    'err.tv_other': ['TV ktheu një gabim. Programi provon sërish vetë.', 'The TV returned an error. The program keeps retrying by itself.', 'La TV ha restituito un errore. Il programma riprova da solo.'],
    'err.detail': ['Detaje teknike', 'Technical details', 'Dettagli tecnici'],
    'group.label': ['Grupi', 'Group', 'Gruppo'],
    'group.placeholder': ['p.sh. Salla, Bari', 'e.g. Hall, Bar', 'es. Sala, Bar'],
    'group.none': ['Pa grup', 'No group', 'Senza gruppo'],
    'group.select': ['Zgjidh grupin', 'Select group', 'Seleziona gruppo'],
    'group.send': ['Dërgo te grupi', 'Send to group', 'Invia al gruppo'],
    'upd.title': ['Përditësimi', 'Updates', 'Aggiornamenti'],
    'upd.auto': ['Përditëso automatikisht (natën ose kur ndizet PC-ja)', 'Update automatically (at night or when the PC starts)', "Aggiorna automaticamente (di notte o all'avvio del PC)"],
    'upd.now': ['Instalo tani', 'Install now', 'Installa ora'],
    'upd.current': ['Versioni {v}.', 'Version {v}.', 'Versione {v}.'],
    'upd.uptodate': ['Është versioni i fundit.', 'It is the latest version.', "È l'ultima versione."],
    'upd.noHub': ['Përditësimet vijnë nga Hegart Media Hub kur PC-ja është e lidhur.', 'Updates come from Hegart Media Hub when the PC is linked.', 'Gli aggiornamenti arrivano da Hegart Media Hub quando il PC è collegato.'],
    'upd.st.available': ['Versioni {v} është gati për instalim.', 'Version {v} is available.', 'La versione {v} è disponibile.'],
    'upd.st.downloading': ['Po shkarkohet versioni {v}…', 'Downloading version {v}…', 'Download della versione {v}…'],
    'upd.st.ready': ['Versioni {v} u shkarkua; instalohet natën (03:00–06:00) ose kur ndizet PC-ja.', 'Version {v} is downloaded; it installs at night (03:00–06:00) or when the PC starts.', "La versione {v} è scaricata; si installa di notte (03:00–06:00) o all'avvio del PC."],
    'upd.st.installing': ['Po instalohet versioni {v}; programi rinis vetë pas pak.', 'Installing version {v}; the program restarts by itself shortly.', 'Installazione della versione {v}; il programma si riavvia da solo a breve.'],
    'upd.st.error': ['Përditësimi dështoi: {e}', 'The update failed: {e}', "L'aggiornamento non è riuscito: {e}"],
    'upd.taskMissing': ['ky PC s\'ka ende përditësimin automatik. Instalo një herë me dorë versionin e ri; më pas përditësohet vetë.', 'this PC does not have automatic updates yet. Install the new version manually once; after that it updates itself.', "questo PC non ha ancora gli aggiornamenti automatici. Installa una volta a mano la nuova versione; poi si aggiornerà da solo."],
    'upd.started': ['Instalimi nisi', 'Installation started', 'Installazione avviata'],
    'status.waiting': ['Në pritje', 'Waiting', 'In attesa'],
    'status.waitingText': ['Asnjë foto ose video nuk është në orar tani', 'No photo or video is scheduled right now', 'Nessuna foto o video in programma ora'],
    'status.closedText': ['Jashtë orarit të TV-së', "Outside the TV's hours", "Fuori dall'orario della TV"],

    'tvset.title': ['Orari dhe ndezja', 'Hours and power', 'Orari e accensione'],
    'tvset.hours': ['Shfaq përmbajtje vetëm në këto orë', 'Show content only during these hours', 'Mostra contenuti solo in questi orari'],
    'tvset.hoursHint': ['Jashtë orarit TV-ja ndalohet. Kur hyn orari, playlist-a vazhdon vetë.',
      'Outside these hours the TV is stopped. When the hours start, the playlist resumes by itself.',
      "Fuori orario la TV viene fermata. All'inizio dell'orario la playlist riprende da sola."],
    'tvset.wake': ['Mbaje TV-në zgjuar', 'Keep the TV awake', 'Mantieni la TV attiva'],
    'tvset.mac': ['Adresa MAC e TV-së', "TV's MAC address", 'Indirizzo MAC della TV'],
    'tvset.wakeHint': ['Nëse TV fiket brenda orarit, programi e zgjon nga rrjeti (Wake-on-LAN) dhe rifillon playlist-ën. Një foto e vetme ridërgohet çdo 15 min. Te Samsung duhet: Settings → General → Network → Expert Settings → Power On with Mobile = On. MAC-u gjendet vetë kur TV është online.',
      'If the TV turns off during its hours, the program wakes it over the network (Wake-on-LAN) and restarts the playlist. A single photo is re-sent every 15 min. On Samsung enable: Settings → General → Network → Expert Settings → Power On with Mobile. The MAC is detected automatically while the TV is online.',
      "Se la TV si spegne durante l'orario, il programma la riattiva dalla rete (Wake-on-LAN) e riavvia la playlist. Una singola foto viene reinviata ogni 15 min. Su Samsung attiva: Impostazioni → Generali → Rete → Impostazioni esperto → Accensione con dispositivo mobile. Il MAC viene rilevato da solo quando la TV è online."],
    'tvset.saved': ['U ruajt', 'Saved', 'Salvato'],

    'sched.title': ['Orari i shfaqjes', 'Display schedule', 'Orario di visualizzazione'],
    'sched.only': ['Shfaqe vetëm në këto orë', 'Show only during these hours', 'Mostra solo in questi orari'],
    'sched.hint': ['Në çdo playlist, ky element shfaqet vetëm brenda orarit. P.sh. menuja e mëngjesit 07:00–11:00, e drekës 11:00–15:00. Pa ditë të zgjedhura = çdo ditë.',
      'In every playlist this item is shown only during its hours. E.g. breakfast menu 07:00–11:00, lunch 11:00–15:00. No days selected = every day.',
      'In ogni playlist questo elemento viene mostrato solo nel suo orario. Es. menù colazione 07:00–11:00, pranzo 11:00–15:00. Nessun giorno scelto = tutti i giorni.'],
    'sched.save': ['Ruaj', 'Save', 'Salva'],
    'sched.btn': ['Orari i shfaqjes', 'Display schedule', 'Orario di visualizzazione'],
    'sched.saved': ['Orari u ruajt', 'Schedule saved', 'Orario salvato'],
    'sched.offNow': ['jashtë orarit tani', 'not scheduled now', 'fuori orario ora'],
    'day.0': ['Di', 'Sun', 'Dom'],
    'day.1': ['Hë', 'Mon', 'Lun'],
    'day.2': ['Ma', 'Tue', 'Mar'],
    'day.3': ['Më', 'Wed', 'Mer'],
    'day.4': ['En', 'Thu', 'Gio'],
    'day.5': ['Pr', 'Fri', 'Ven'],
    'day.6': ['Sh', 'Sat', 'Sab'],
    'confirm.delete': ['Ta fshish "{name}"?', 'Delete "{name}"?', 'Eliminare "{name}"?'],
    'media.emptyCat': ['Asnjë skedar në këtë kategori.', 'No files in this category.', 'Nessun file in questa categoria.'],
    'media.empty': ['Ende nuk ke ngarkuar asnjë video ose foto.', "You haven't uploaded any videos or photos yet.", 'Non hai ancora caricato video o foto.'],
    'media.converting': ['Duke konvertuar për TV…', 'Converting for TV…', 'Conversione per la TV…'],
    'media.processing': ['Duke përpunuar…', 'Processing…', 'Elaborazione…'],
    'media.error': ['Gabim: {msg}', 'Error: {msg}', 'Errore: {msg}'],
    'media.delete': ['Fshi', 'Delete', 'Elimina'],
    'media.select': ['Zgjidh', 'Select', 'Seleziona'],
    'err_no_video': ['Skedari nuk përmban video', 'The file contains no video', 'Il file non contiene video'],
    'err_interrupted': ['Përpunimi u ndërpre', 'Processing was interrupted', 'Elaborazione interrotta'],

    'phone.title': ['Hape nga celulari', 'Open on your phone', 'Apri dal telefono'],
    'phone.scan': ['Skano kodin me kamerën e celularit. Celulari duhet të jetë në të njëjtin WiFi me këtë PC.',
      "Scan the code with your phone's camera. The phone must be on the same Wi-Fi as this PC.",
      'Inquadra il codice con la fotocamera del telefono. Il telefono deve essere sulla stessa rete Wi-Fi di questo PC.'],
    'phone.or': ['Ose shkruaj në browser:', 'Or type in the browser:', 'Oppure digita nel browser:'],
    'phone.other': ['Adresa të tjera të këtij PC-je:', 'Other addresses of this PC:', 'Altri indirizzi di questo PC:'],
    'phone.install': ['Shtoje si aplikacion në ekran', 'Add it to your home screen as an app', "Aggiungila alla schermata Home come app"],
    'phone.android': ['<b>Android (Chrome):</b> menyja ⋮ → <b>Add to Home screen</b>',
      '<b>Android (Chrome):</b> menu ⋮ → <b>Add to Home screen</b>',
      '<b>Android (Chrome):</b> menu ⋮ → <b>Aggiungi a schermata Home</b>'],
    'phone.ios': ['<b>iPhone (Safari):</b> butoni ⬆ → <b>Add to Home Screen</b>',
      '<b>iPhone (Safari):</b> share button ⬆ → <b>Add to Home Screen</b>',
      '<b>iPhone (Safari):</b> pulsante Condividi ⬆ → <b>Aggiungi alla schermata Home</b>'],
    'phone.fixedIp': ['Këshillë: jepi PC-së IP fikse në router, që adresa të mos ndryshojë.',
      "Tip: give this PC a fixed IP in your router so the address doesn't change.",
      "Suggerimento: assegna a questo PC un IP fisso nel router, così l'indirizzo non cambia."],
    'phone.remoteTitle': ['Nga kudo (Tailscale)', 'From anywhere (Tailscale)', 'Da ovunque (Tailscale)'],
    'phone.remoteHint': ['Funksionon kudo, edhe me internet mobil, në celularët ku është instaluar Tailscale.',
      'Works anywhere, even on mobile data, on phones that have Tailscale installed.',
      'Funziona ovunque, anche con i dati mobili, sui telefoni con Tailscale installato.'],
    'phone.remoteSetup': ['Do ta përdorësh edhe jashtë shtëpisë/biznesit? Shiko <b>Cilësimet → Tailscale</b>.',
      'Want to use it away from home/work too? See <b>Settings → Tailscale</b>.',
      'Vuoi usarlo anche fuori casa/ufficio? Vedi <b>Impostazioni → Tailscale</b>.'],
    'phone.noLan': ['Nuk u gjet adresë rrjeti. Kontrollo që PC-ja është e lidhur me WiFi ose kabllo.',
      'No network address found. Check that this PC is connected via Wi-Fi or cable.',
      'Nessun indirizzo di rete trovato. Verifica che il PC sia connesso via Wi-Fi o cavo.'],

    'settings.title': ['Cilësimet', 'Settings', 'Impostazioni'],
    'pw.title': ['Fjalëkalimi i panelit', 'Panel password', 'Password del pannello'],
    'pw.on': ['🔒 Aktiv: celularët dhe kompjuterët e tjerë hyjnë me fjalëkalim. Ky PC hyn pa fjalëkalim.',
      "🔒 On: phones and other computers must sign in with the password. This PC doesn't need it.",
      '🔒 Attiva: telefoni e altri computer accedono con la password. Questo PC non ne ha bisogno.'],
    'pw.off': ['🔓 Pa fjalëkalim: paneli hapet vetëm nga ky PC dhe nga media.hegart.de. Vendos një fjalëkalim për ta hapur nga celulari ose kompjuterë të tjerë.',
      '🔓 No password: the panel opens only on this PC and from media.hegart.de. Set a password to open it from a phone or other computers.',
      '🔓 Nessuna password: il pannello si apre solo su questo PC e da media.hegart.de. Imposta una password per aprirlo dal telefono o da altri computer.'],
    'phone.needPw': ['⚠ Vendos fillimisht një fjalëkalim te Cilësimet. Pa të celulari nuk hyn dot në panel.',
      '⚠ First set a password in Settings. Without it the phone cannot open the panel.',
      '⚠ Imposta prima una password nelle Impostazioni. Senza, il telefono non può aprire il pannello.'],
    'pw.current': ['Fjalëkalimi aktual', 'Current password', 'Password attuale'],
    'pw.new': ['Fjalëkalimi i ri (min. 6 karaktere)', 'New password (min. 6 characters)', 'Nuova password (min. 6 caratteri)'],
    'pw.save': ['Ruaj fjalëkalimin', 'Save password', 'Salva password'],
    'pw.remove': ['Hiq fjalëkalimin', 'Remove password', 'Rimuovi password'],
    'pw.saved': ['Fjalëkalimi u ruajt', 'Password saved', 'Password salvata'],
    'pw.removed': ['Fjalëkalimi u hoq', 'Password removed', 'Password rimossa'],
    'pw.confirmRemove': ['Ta heq fjalëkalimin? Paneli do të hapet vetëm nga ky PC; celularët dhe kompjuterët e tjerë s\'hyjnë më.',
      'Remove the password? The panel will open only on this PC; phones and other computers will lose access.',
      'Rimuovere la password? Il pannello si aprirà solo su questo PC; telefoni e altri computer perderanno l\'accesso.'],

    'ts.title': ['Kontroll nga jashtë rrjetit (Tailscale)', 'Control from outside the network (Tailscale)', 'Controllo da fuori rete (Tailscale)'],
    'ts.active': ['✅ Tailscale është aktiv në këtë PC. Adresa nga kudo: {url}', '✅ Tailscale is active on this PC. Address from anywhere: {url}',
      '✅ Tailscale è attivo su questo PC. Indirizzo da ovunque: {url}'],
    'ts.inactive': ['Tailscale nuk është aktiv në këtë PC.', 'Tailscale is not active on this PC.', 'Tailscale non è attivo su questo PC.'],
    'ts.why': ['Tailscale (falas) krijon një lidhje private dhe të enkriptuar mes celularit dhe këtij PC-je. Nuk ka nevojë të hapësh porte në router.',
      'Tailscale (free) creates a private, encrypted connection between your phone and this PC. No need to open ports on your router.',
      'Tailscale (gratuito) crea una connessione privata e cifrata tra il telefono e questo PC. Non serve aprire porte sul router.'],
    'ts.steps': [
      '<li>Instalo <b>Tailscale</b> në këtë PC nga <a href="https://tailscale.com/download" target="_blank" rel="noopener">tailscale.com/download</a> dhe hyr (p.sh. me Google ose Microsoft).</li><li>Instalo aplikacionin <b>Tailscale</b> në celular (Play Store / App Store) dhe hyr me <b>të njëjtën llogari</b>.</li><li>Rifresko këtë faqe. Te <b>Celulari</b> do të shfaqet adresa dhe kodi QR që funksionon nga kudo.</li>',
      '<li>Install <b>Tailscale</b> on this PC from <a href="https://tailscale.com/download" target="_blank" rel="noopener">tailscale.com/download</a> and sign in (e.g. with Google or Microsoft).</li><li>Install the <b>Tailscale</b> app on your phone (Play Store / App Store) and sign in with <b>the same account</b>.</li><li>Reload this page. Under <b>Phone</b> you will see the address and QR code that work from anywhere.</li>',
      '<li>Installa <b>Tailscale</b> su questo PC da <a href="https://tailscale.com/download" target="_blank" rel="noopener">tailscale.com/download</a> ed esegui l\'accesso (es. con Google o Microsoft).</li><li>Installa l\'app <b>Tailscale</b> sul telefono (Play Store / App Store) e accedi con <b>lo stesso account</b>.</li><li>Ricarica questa pagina. In <b>Telefono</b> vedrai l\'indirizzo e il codice QR che funzionano da ovunque.</li>'],
    'ts.warnNoPw': ['⚠ Vendos një fjalëkalim më sipër para se ta përdorësh nga jashtë.', '⚠ Set a password above before using it from outside.',
      '⚠ Imposta una password qui sopra prima di usarlo da remoto.'],

    'hub.title': ['Hegart Media Hub: kontroll nga kudo', 'Hegart Media Hub: control from anywhere', 'Hegart Media Hub: controllo da ovunque'],
    'hub.why': ['Lidhe këtë PC me serverin qendror me përdoruesin e lokalit. Pastaj TV-të kontrollohen nga media.hegart.de, edhe jashtë WiFi-t.',
      'Link this PC to the central server with the location\'s user. The TVs can then be controlled from media.hegart.de, even outside the WiFi.',
      'Collega questo PC al server centrale con l\'utente del locale. Le TV si potranno controllare da media.hegart.de, anche fuori dal WiFi.'],
    'hub.url': ['Adresa e serverit', 'Server address', 'Indirizzo del server'],
    'hub.user': ['Përdoruesi i lokalit', 'Location username', 'Nome utente del locale'],
    'hub.password': ['Fjalëkalimi i lokalit', 'Location password', 'Password del locale'],
    'hub.connect': ['Lidhu', 'Connect', 'Collega'],
    'hub.disconnect': ['Shkëpute këtë PC', 'Unlink this PC', 'Scollega questo PC'],
    'hub.confirmDisconnect': ['Të shkëputet ky PC nga serveri qendror? Kontrolli nga larg ndalet.', 'Unlink this PC from the central server? Remote control stops.', 'Scollegare questo PC dal server centrale? Il controllo remoto si interrompe.'],
    'hub.st.off': ['Jo i lidhur.', 'Not linked.', 'Non collegato.'],
    'hub.st.connecting': ['Duke u lidhur me {url}…', 'Connecting to {url}…', 'Connessione a {url}…'],
    'hub.st.online': ['🟢 I lidhur si {user} ({loc}) me {url}', '🟢 Linked as {user} ({loc}) to {url}', '🟢 Collegato come {user} ({loc}) a {url}'],
    'hub.st.offline': ['🔴 Pa lidhje me {url}. Provon vetë sërish.', '🔴 No connection to {url}. Retrying automatically.', '🔴 Nessuna connessione a {url}. Riprova automaticamente.'],
    'hub.st.revoked': ['Lidhja u anulua nga administratori. Hyr sërish.', 'The link was revoked by the administrator. Sign in again.', 'Il collegamento è stato revocato dall\'amministratore. Accedi di nuovo.'],
    'hub.st.blocked': ['⛔ Lokali është bllokuar nga administratori.', '⛔ The location is blocked by the administrator.', '⛔ Il locale è bloccato dall\'amministratore.'],
    'lock.title': ['Programi është i kyçur', 'The program is locked', 'Il programma è bloccato'],
    'lock.blocked': ['Ky lokal është bllokuar nga Hegart Studio. TV-të janë ndalur. Programi hapet vetë sapo të zhbllokohet.',
      'This location has been blocked by Hegart Studio. The TVs are stopped. The program reopens by itself as soon as it is unblocked.',
      'Questo locale è stato bloccato da Hegart Studio. Le TV sono ferme. Il programma si riapre da solo appena viene sbloccato.'],
    'lock.deleted': ['Ky lokal u mbyll nga Hegart Studio. TV-të janë ndalur.', 'This location was closed by Hegart Studio. The TVs are stopped.', 'Questo locale è stato chiuso da Hegart Studio. Le TV sono ferme.'],
    'lock.offline': ['Ky PC nuk është lidhur me Hegart Media Hub prej më shumë se {days} ditësh. Kontrollo internetin: programi hapet vetë sapo lidhja të kthehet.',
      'This PC has not connected to Hegart Media Hub for more than {days} days. Check the internet: the program reopens by itself as soon as the connection is back.',
      'Questo PC non si collega a Hegart Media Hub da più di {days} giorni. Controlla internet: il programma si riapre da solo appena torna la connessione.'],
    'lock.contact': ['Për ndihmë kontakto Hegart Studio.', 'For help, contact Hegart Studio.', 'Per assistenza contatta Hegart Studio.'],
    'lock.relink': ['Lidhu me një përdorues tjetër lokali', 'Link with another location user', 'Collega con un altro utente del locale'],
    'hub.linked': ['PC-ja u lidh me serverin qendror', 'The PC is linked to the central server', 'Il PC è collegato al server centrale'],

    'login.noPw': ['Ky panel ende s\'ka fjalëkalim, ndaj hapet vetëm nga PC-ja e lokalit. Vendose atje te Cilësimet → Fjalëkalimi i panelit, pastaj hyr nga këtu.',
      'This panel has no password yet, so it only opens on the shop PC. Set one there under Settings → Panel password, then sign in here.',
      'Questo pannello non ha ancora una password, quindi si apre solo sul PC del locale. Impostala lì in Impostazioni → Password del pannello, poi accedi da qui.'],
    'login.title': ['Hyr në Hegart Media Hub', 'Sign in to Hegart Media Hub', 'Accedi a Hegart Media Hub'],
    'login.password': ['Fjalëkalimi', 'Password', 'Password'],
    'login.submit': ['Hyr', 'Sign in', 'Accedi'],
    'login.forgot': ['E harrove? Hape panelin në PC-në ku është instaluar programi dhe ndryshoje te Cilësimet.',
      'Forgot it? Open the panel on the PC where the program is installed and change it in Settings.',
      'Dimenticata? Apri il pannello sul PC dove è installato il programma e cambiala in Impostazioni.'],
  };

  const LANGS = { sq: 0, en: 1, it: 2 };
  const NAMES = { sq: 'Shqip', en: 'English', it: 'Italiano' };

  function detect() {
    try {
      const saved = localStorage.getItem('tvmh-lang');
      if (saved in LANGS) return saved;
    } catch {}
    for (const l of navigator.languages || [navigator.language || '']) {
      const p = String(l).slice(0, 2).toLowerCase();
      if (p in LANGS) return p;
    }
    return 'sq';
  }

  let lang = detect();

  function t(key, params) {
    const row = D[key];
    let s = row ? row[LANGS[lang]] ?? row[0] : key;
    if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
    return s;
  }

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
  }

  function setLang(l) {
    if (!(l in LANGS)) return;
    lang = l;
    try { localStorage.setItem('tvmh-lang', l); } catch {}
    apply();
    document.dispatchEvent(new CustomEvent('langchange'));
  }

  function fillSelect(sel) {
    sel.innerHTML = Object.entries(NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    sel.value = lang;
    sel.addEventListener('change', () => setLang(sel.value));
  }

  window.I18N = { t, apply, setLang, fillSelect, get lang() { return lang; } };
})();
