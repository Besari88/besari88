// Përkthimet e faqeve të serverit qendror (sq/en/it). Gjuha ndahet me panelin (localStorage "tvmh-lang").
(function () {
  const D = {
    'app': ['Hegart Media Hub', 'Hegart Media Hub', 'Hegart Media Hub'],
    'login.title': ['Hyr në Hegart Media Hub', 'Sign in to Hegart Media Hub', 'Accedi a Hegart Media Hub'],
    'login.user': ['Përdoruesi', 'Username', 'Nome utente'],
    'login.password': ['Fjalëkalimi', 'Password', 'Password'],
    'login.submit': ['Hyr', 'Sign in', 'Accedi'],
    'login.forgot': ['E harrove fjalëkalimin? Kontakto administratorin.', 'Forgot your password? Contact the administrator.', 'Password dimenticata? Contatta l\'amministratore.'],
    'setup.title': ['Krijo llogarinë e adminit', 'Create the admin account', 'Crea l\'account amministratore'],
    'setup.hint': ['Ky hap bëhet vetëm një herë, nga rrjeti i studios.', 'This is done only once, from the studio network.', 'Si fa una sola volta, dalla rete dello studio.'],
    'setup.submit': ['Krijo adminin', 'Create admin', 'Crea amministratore'],
    'pw.repeat': ['Përsërit fjalëkalimin', 'Repeat password', 'Ripeti la password'],
    'pw.mismatch': ['Fjalëkalimet nuk përputhen', 'Passwords do not match', 'Le password non coincidono'],
    'pw.hint': ['Të paktën 8 shkronja.', 'At least 8 characters.', 'Almeno 8 caratteri.'],

    'admin.title': ['Lokalet', 'Locations', 'Locali'],
    'admin.hint': ['Çdo lokal ka përdoruesin e vet. PC-ja e lokalit lidhet me këtë përdorues te Cilësimet e programit.',
      'Each location has its own user. The location\'s PC connects with this user in the program\'s Settings.',
      'Ogni locale ha il proprio utente. Il PC del locale si collega con questo utente nelle Impostazioni del programma.'],
    'admin.new': ['+ Lokal i ri', '+ New location', '+ Nuovo locale'],
    'admin.empty': ['Ende s\'ka lokale. Krijo të parin.', 'No locations yet. Create the first one.', 'Ancora nessun locale. Crea il primo.'],
    'admin.myPw': ['Fjalëkalimi im', 'My password', 'La mia password'],
    'admin.logout': ['Dil', 'Sign out', 'Esci'],
    'col.name': ['Lokali', 'Location', 'Locale'],
    'col.user': ['Përdoruesi', 'User', 'Utente'],
    'col.pc': ['PC', 'PC', 'PC'],
    'col.tvs': ['TV', 'TVs', 'TV'],
    'st.online': ['Online', 'Online', 'Online'],
    'st.offline': ['Offline', 'Offline', 'Offline'],
    'st.noPc': ['PC pa lidhur', 'No PC linked', 'PC non collegato'],
    'st.blocked': ['I bllokuar', 'Blocked', 'Bloccato'],
    'st.lastSeen': ['parë {when}', 'seen {when}', 'visto {when}'],
    'st.tvs': ['{n}/{total} online', '{n}/{total} online', '{n}/{total} online'],
    'btn.open': ['Hap panelin', 'Open panel', 'Apri pannello'],
    'btn.edit': ['Ndrysho', 'Edit', 'Modifica'],
    'btn.save': ['Ruaj', 'Save', 'Salva'],
    'btn.cancel': ['Anulo', 'Cancel', 'Annulla'],
    'btn.create': ['Krijo', 'Create', 'Crea'],
    'btn.block': ['Blloko', 'Block', 'Blocca'],
    'btn.unblock': ['Zhblloko', 'Unblock', 'Sblocca'],
    'btn.unlink': ['Shkëput PC-në', 'Unlink PC', 'Scollega PC'],
    'btn.delete': ['Fshi lokalin', 'Delete location', 'Elimina locale'],
    'f.name': ['Emri i lokalit (p.sh. Bar Roma)', 'Location name (e.g. Bar Roma)', 'Nome del locale (es. Bar Roma)'],
    'f.user': ['Përdoruesi (p.sh. bar-roma)', 'Username (e.g. bar-roma)', 'Nome utente (es. bar-roma)'],
    'f.pw': ['Fjalëkalimi', 'Password', 'Password'],
    'f.newPw': ['Fjalëkalim i ri (bosh = pa ndryshim)', 'New password (empty = unchanged)', 'Nuova password (vuota = invariata)'],
    'f.current': ['Fjalëkalimi aktual', 'Current password', 'Password attuale'],
    'f.note': ['Shënim (adresa, telefoni…)', 'Note (address, phone…)', 'Nota (indirizzo, telefono…)'],
    'dlg.new': ['Lokal i ri', 'New location', 'Nuovo locale'],
    'dlg.edit': ['Ndrysho lokalin', 'Edit location', 'Modifica locale'],
    'dlg.myPw': ['Ndrysho fjalëkalimin tim', 'Change my password', 'Cambia la mia password'],
    'ok.saved': ['U ruajt', 'Saved', 'Salvato'],
    'ok.created': ['Lokali u krijua. Tani lidh PC-në e lokalit me këtë përdorues.', 'Location created. Now link the location\'s PC with this user.', 'Locale creato. Ora collega il PC del locale con questo utente.'],
    'confirm.delete': ['Të fshihet lokali "{name}"? Përdoruesi nuk hyn dot më dhe programi në PC-në e tij kyçet (TV-të ndalen).', 'Delete location "{name}"? The user can no longer sign in and the program on its PC is locked (TVs stop).', 'Eliminare il locale "{name}"? L\'utente non potrà più accedere e il programma sul suo PC viene bloccato (le TV si fermano).'],
    'confirm.unlink': ['Të shkëputet PC-ja e "{name}"? Në PC duhet të hyhet sërish me përdoruesin dhe fjalëkalimin.', 'Unlink the PC of "{name}"? The PC must sign in again with the username and password.', 'Scollegare il PC di "{name}"? Sul PC bisognerà accedere di nuovo con utente e password.'],
    'confirm.block': ['Të bllokohet "{name}"? Përdoruesi nuk hyn dot dhe programi në PC-në e lokalit kyçet (TV-të ndalen) derisa ta zhbllokosh.', 'Block "{name}"? The user cannot sign in and the program on the location\'s PC is locked (TVs stop) until you unblock it.', 'Bloccare "{name}"? L\'utente non può accedere e il programma sul PC del locale viene bloccato (le TV si fermano) finché non lo sblocchi.'],

    'bar.location': ['Lokali', 'Location', 'Locale'],
    'bar.admin': ['← Të gjitha lokalet', '← All locations', '← Tutti i locali'],
    'bar.logout': ['Dil', 'Sign out', 'Esci'],
    'bar.remote': ['Nga larg', 'Remote', 'Da remoto'],
    'offline.title': ['PC-ja e lokalit është offline', 'The location\'s PC is offline', 'Il PC del locale è offline'],
    'offline.hint': ['Paneli hapet kur PC-ja e lokalit është ndezur dhe ka internet. Faqja provon vetë çdo 10 sekonda.',
      'The panel opens when the location\'s PC is on and has internet. This page retries every 10 seconds.',
      'Il pannello si apre quando il PC del locale è acceso e connesso a internet. La pagina riprova ogni 10 secondi.'],

    'err.wrong_login': ['Përdoruesi ose fjalëkalimi është i gabuar', 'Wrong username or password', 'Nome utente o password errati'],
    'err.too_many_attempts': ['Shumë prova. Provo sërish pas {sec} sekondash.', 'Too many attempts. Try again in {sec} seconds.', 'Troppi tentativi. Riprova tra {sec} secondi.'],
    'err.blocked': ['Ky përdorues është i bllokuar', 'This user is blocked', 'Questo utente è bloccato'],
    'err.password_too_short': ['Fjalëkalimi duhet të ketë të paktën 8 shkronja', 'The password must have at least 8 characters', 'La password deve avere almeno 8 caratteri'],
    'err.password_too_long': ['Fjalëkalimi është shumë i gjatë', 'The password is too long', 'La password è troppo lunga'],
    'err.bad_username': ['Përdoruesi: 3–32 shkronja të vogla, numra, pikë, - ose _', 'Username: 3–32 lowercase letters, digits, dot, - or _', 'Nome utente: 3–32 lettere minuscole, cifre, punto, - o _'],
    'err.username_taken': ['Ky përdorues ekziston', 'This username already exists', 'Questo nome utente esiste già'],
    'err.name_required': ['Shkruaj emrin e lokalit', 'Enter the location name', 'Inserisci il nome del locale'],
    'err.current_password_wrong': ['Fjalëkalimi aktual është i gabuar', 'The current password is wrong', 'La password attuale è errata'],
    'err.setup_done': ['Admini ekziston tashmë', 'The admin already exists', 'L\'amministratore esiste già'],
    'err.setup_lan_only': ['Admini i parë krijohet vetëm nga rrjeti i studios', 'The first admin can only be created from the studio network', 'Il primo amministratore si crea solo dalla rete dello studio'],
    'err.pc_offline': ['PC-ja e lokalit është offline', 'The location\'s PC is offline', 'Il PC del locale è offline'],
    'upd.title': ['Përditësimi i programit', 'Program updates', 'Aggiornamenti del programma'],
    'upd.none': ['Ende s\'është ngarkuar asnjë version. Ngarko instaluesin (HegartMediaHub-Setup-X.Y.Z.exe); PC-të e lokaleve e shkarkojnë dhe e instalojnë vetë natën (03:00–06:00) ose kur ndizen.',
      'No version uploaded yet. Upload the installer (HegartMediaHub-Setup-X.Y.Z.exe); the locations\' PCs download it and install it by themselves at night (03:00–06:00) or when they start.',
      'Nessuna versione caricata. Carica il programma di installazione (HegartMediaHub-Setup-X.Y.Z.exe); i PC dei locali lo scaricano e lo installano da soli di notte (03:00–06:00) o all\'avvio.'],
    'upd.info': ['Versioni i publikuar: {v} ({size}, {when}). PC-të e instalojnë natën (03:00–06:00) ose kur ndizen.',
      'Published version: {v} ({size}, {when}). PCs install it at night (03:00–06:00) or when they start.',
      'Versione pubblicata: {v} ({size}, {when}). I PC la installano di notte (03:00–06:00) o all\'avvio.'],
    'upd.upload': ['Ngarko version të ri (.exe + .sig)', 'Upload new version (.exe + .sig)', 'Carica nuova versione (.exe + .sig)'],
    'upd.immediate': ['Instaloje menjëherë (pa pritur natën)', 'Install immediately (do not wait for the night)', 'Installa subito (senza aspettare la notte)'],
    'upd.uploaded': ['Versioni {v} u publikua', 'Version {v} published', 'Versione {v} pubblicata'],
    'upd.askVersion': ['Cili është versioni i këtij instaluesi? (p.sh. 1.5.0)', 'Which version is this installer? (e.g. 1.5.0)', 'Quale versione è questo programma di installazione? (es. 1.5.0)'],
    'upd.btn': ['↻ Përditëso tani', '↻ Update now', '↻ Aggiorna ora'],
    'upd.sent': ['Kërkesa u dërgua te PC-ja', 'Request sent to the PC', 'Richiesta inviata al PC'],
    'upd.old': ['v{v} · ka version të ri', 'v{v} · update available', 'v{v} · aggiornamento disponibile'],
    'upd.st.downloading': ['po shkarkon përditësimin', 'downloading the update', 'scarica l\'aggiornamento'],
    'upd.st.ready': ['përditësimi gati, instalohet natën', 'update ready, installs at night', 'aggiornamento pronto, si installa di notte'],
    'upd.st.installing': ['po instalohet…', 'installing…', 'installazione…'],
    'upd.st.error': ['përditësimi dështoi: {e}', 'update failed: {e}', 'aggiornamento non riuscito: {e}'],
    'upd.taskMissing': ['instaloje një herë me dorë', 'install it manually once', 'installalo a mano una volta'],
    'cnt.title': ['Përmbajtja qendrore', 'Central content', 'Contenuti centrali'],
    'cnt.hint': ['Ngarko foto ose video një herë dhe dërgoji te një ose disa lokale. Shtohen te biblioteka e lokalit (PC-të offline i marrin kur lidhen). Deri në 95 MB për skedar.',
      'Upload photos or videos once and send them to one or more locations. They are added to the location\'s library (offline PCs receive them when they connect). Up to 95 MB per file.',
      'Carica foto o video una volta e inviale a uno o più locali. Vengono aggiunti alla libreria del locale (i PC offline li ricevono quando si collegano). Fino a 95 MB per file.'],
    'cnt.upload': ['+ Ngarko foto/video', '+ Upload photos/videos', '+ Carica foto/video'],
    'cnt.empty': ['Ende s\'ka përmbajtje qendrore.', 'No central content yet.', 'Ancora nessun contenuto centrale.'],
    'cnt.sendBtn': ['Dërgo te lokalet…', 'Send to locations…', 'Invia ai locali…'],
    'cnt.del': ['Fshi', 'Delete', 'Elimina'],
    'cnt.confirmDel': ['Të fshihet "{name}" nga serveri? (Lokalet që e kanë marrë e mbajnë.)', 'Delete "{name}" from the server? (Locations that received it keep it.)', 'Eliminare "{name}" dal server? (I locali che l\'hanno ricevuto lo conservano.)'],
    'cnt.pending': ['në pritje te: {names}', 'waiting at: {names}', 'in attesa presso: {names}'],
    'cnt.sendTitle': ['Dërgo te lokalet', 'Send to locations', 'Invia ai locali'],
    'cnt.all': ['Të gjitha lokalet', 'All locations', 'Tutti i locali'],
    'cnt.send': ['Dërgo', 'Send', 'Invia'],
    'cnt.sent': ['U dërgua te {n} lokale', 'Sent to {n} locations', 'Inviato a {n} locali'],
    'cnt.uploaded': ['U ngarkua: {name}', 'Uploaded: {name}', 'Caricato: {name}'],
    'cnt.tooBig': ['"{name}" është mbi 95 MB', '"{name}" is over 95 MB', '"{name}" supera i 95 MB'],
    'loc.pending': ['{n} skedarë në pritje', '{n} files waiting', '{n} file in attesa'],
    'err.file_too_large': ['Skedari është shumë i madh', 'The file is too large', 'Il file è troppo grande'],
    'err.bad_version': ['Versioni duhet të jetë si 1.5.0', 'The version must look like 1.5.0', 'La versione deve essere come 1.5.0'],
    'err.bad_signature': ['Nënshkrimi nuk përputhet me instaluesin. Ngarko .exe dhe .exe.sig nga i njëjti build.', 'The signature does not match the installer. Upload the .exe and .exe.sig from the same build.', 'La firma non corrisponde al programma di installazione. Carica .exe e .exe.sig della stessa build.'],
    'upd.needSig': ['Zgjidh njëherësh instaluesin (.exe) dhe nënshkrimin (.exe.sig) nga dosja dist.', 'Select both the installer (.exe) and its signature (.exe.sig) from the dist folder.', 'Seleziona insieme il programma (.exe) e la firma (.exe.sig) dalla cartella dist.'],
    'err.not_installer': ['Ky nuk është instalues Windows (.exe)', 'This is not a Windows installer (.exe)', 'Questo non è un programma di installazione Windows (.exe)'],
    'err.unsupported_file': ['Lejohen vetëm foto dhe video', 'Only photos and videos are allowed', 'Sono consentite solo foto e video'],
    'err.empty_file': ['Skedari është bosh', 'The file is empty', 'Il file è vuoto'],
    'err.not_found': ['Nuk u gjet', 'Not found', 'Non trovato'],
    'err.server_error': ['Gabim në server', 'Server error', 'Errore del server'],
  };
  const LANGS = { sq: 0, en: 1, it: 2 };
  const NAMES = { sq: 'Shqip', en: 'English', it: 'Italiano' };
  let lang = 'sq';
  try { const s = localStorage.getItem('tvmh-lang'); if (s in LANGS) lang = s; else {
    for (const l of navigator.languages || []) { const p = String(l).slice(0, 2); if (p in LANGS) { lang = p; break; } }
  } } catch {}
  function t(key, params) {
    const row = D[key];
    let s = row ? row[LANGS[lang]] ?? row[0] : key;
    if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '');
    return s;
  }
  const err = (data, status) => (data && data.error && D['err.' + data.error] ? t('err.' + data.error, data) : (data && data.error) || `Error ${status}`);
  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  }
  function fillSelect(sel, onChange) {
    sel.innerHTML = Object.entries(NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    sel.value = lang;
    sel.addEventListener('change', () => {
      lang = sel.value;
      try { localStorage.setItem('tvmh-lang', lang); } catch {}
      apply();
      if (onChange) onChange();
    });
  }
  async function api(url, opts = {}) {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.login) { location.href = '/hub/login'; throw new Error(t('login.title')); }
    if (!res.ok) throw new Error(err(data, res.status));
    return data;
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.HUB = { t, apply, fillSelect, api, esc, get lang() { return lang; } };
})();
