// Mesazhet e serverit në shqip, anglisht dhe italisht.
// Gabimet hidhen si AppError('çelësi') dhe përkthehen sipas gjuhës së panelit (header "X-Lang").
const MESSAGES = {
  hub_unreachable: {
    sq: 'Serveri {url} nuk u arrit. Kontrollo internetin dhe adresën.',
    en: 'Could not reach {url}. Check the internet connection and the address.',
    it: 'Impossibile raggiungere {url}. Controlla la connessione e l\'indirizzo.',
  },
  hub_wrong_login: {
    sq: 'Përdoruesi ose fjalëkalimi i lokalit është i gabuar',
    en: 'Wrong location username or password',
    it: 'Nome utente o password del locale errati',
  },
  hub_blocked: {
    sq: 'Ky lokal është bllokuar nga administratori',
    en: 'This location has been blocked by the administrator',
    it: 'Questo locale è stato bloccato dall\'amministratore',
  },
  hub_locked: {
    sq: 'Programi është i kyçur nga Hegart Media Hub',
    en: 'The program is locked by Hegart Media Hub',
    it: 'Il programma è bloccato da Hegart Media Hub',
  },
  hub_not_location: {
    sq: 'Ky është përdorues admini. Në PC përdor përdoruesin e lokalit.',
    en: 'This is an admin user. On the PC, use the location\'s user.',
    it: 'Questo è un utente amministratore. Sul PC usa l\'utente del locale.',
  },
  tv_audio_only: {
    sq: '"{name}" luan vetëm audio (p.sh. amplifikator ose altoparlant), nuk shfaq foto ose video',
    en: '"{name}" plays audio only (e.g. an amplifier or speaker) and cannot show photos or videos',
    it: '"{name}" riproduce solo audio (es. amplificatore o altoparlante) e non mostra foto o video',
  },
  bad_mac: {
    sq: 'Adresa MAC nuk është e saktë (p.sh. a0:b1:c2:d3:e4:f5)',
    en: 'Invalid MAC address (e.g. a0:b1:c2:d3:e4:f5)',
    it: 'Indirizzo MAC non valido (es. a0:b1:c2:d3:e4:f5)',
  },
  tv_refused: {
    sq: 'TV nuk e pranoi. Zakonisht TV është në standby (ekrani i fikur) ose duhet lejuar programi: Settings → General → External Device Manager → Device Connection Manager.',
    en: 'The TV refused it. Usually the TV is in standby (screen off) or the program must be allowed: Settings → General → External Device Manager → Device Connection Manager.',
    it: "La TV l'ha rifiutato. Di solito la TV è in standby (schermo spento) oppure il programma va autorizzato: Impostazioni → Generali → Gestione dispositivi esterni → Gestione connessione dispositivi.",
  },
  tv_denied: {
    sq: 'TV e ka bllokuar këtë PC. Te TV: Device Connection Manager → Device List → lejo PC-në (Allow).',
    en: 'The TV has blocked this PC. On the TV: Device Connection Manager → Device List → allow the PC.',
    it: 'La TV ha bloccato questo PC. Sulla TV: Gestione connessione dispositivi → Elenco dispositivi → consenti il PC.',
  },
  tv_cant_fetch: {
    sq: "TV s'e hapi dot skedarin nga PC-ja. Kontrollo Windows Firewall dhe që PC e TV janë në të njëjtin rrjet.",
    en: 'The TV could not open the file from the PC. Check Windows Firewall and that the PC and TV are on the same network.',
    it: 'La TV non è riuscita ad aprire il file dal PC. Controlla Windows Firewall e che PC e TV siano sulla stessa rete.',
  },
  tv_format: {
    sq: 'TV nuk e luan këtë format. Ngarkoje sërish skedarin ose provo një tjetër.',
    en: 'The TV cannot play this format. Upload the file again or try another one.',
    it: 'La TV non riproduce questo formato. Ricarica il file o provane un altro.',
  },
  tv_no_answer: {
    sq: 'TV nuk përgjigjet: është e fikur, në standby të thellë ose jashtë Wi-Fi-t. Programi provon sërish vetë.',
    en: 'The TV does not answer: it is off, in deep standby or off the Wi-Fi. The program keeps retrying by itself.',
    it: 'La TV non risponde: è spenta, in standby profondo o fuori dal Wi-Fi. Il programma riprova da solo.',
  },
  tv_busy: {
    sq: 'TV është e zënë (p.sh. po hap një aplikacion tjetër). Programi provon sërish vetë.',
    en: 'The TV is busy (e.g. opening another app). The program keeps retrying by itself.',
    it: "La TV è occupata (es. sta aprendo un'altra app). Il programma riprova da solo.",
  },
  tv_other: {
    sq: 'TV ktheu një gabim. Programi provon sërish vetë.',
    en: 'The TV returned an error. The program keeps retrying by itself.',
    it: 'La TV ha restituito un errore. Il programma riprova da solo.',
  },
  tv_not_found: {
    sq: 'TV nuk u gjet',
    en: 'TV not found',
    it: 'TV non trovata',
  },
  media_not_found: {
    sq: 'Media nuk u gjet',
    en: 'Media not found',
    it: 'Contenuto non trovato',
  },
  select_media: {
    sq: 'Zgjidh të paktën një video ose foto të gatshme',
    en: 'Select at least one ready video or photo',
    it: 'Seleziona almeno un video o una foto pronti',
  },
  unsupported_format: {
    sq: 'Formati nuk mbështetet: {name}',
    en: 'Unsupported format: {name}',
    it: 'Formato non supportato: {name}',
  },
  tv_not_reachable: {
    sq: 'Nuk u gjet TV në {addr}. Sigurohu që TV është ndezur dhe në të njëjtin rrjet. ({detail})',
    en: 'No TV found at {addr}. Make sure the TV is on and on the same network. ({detail})',
    it: 'Nessuna TV trovata a {addr}. Verifica che la TV sia accesa e nella stessa rete. ({detail})',
  },
  tv_blocked: {
    sq: 'TV-ja e bllokon këtë PC. Te TV-ja: Menu → System → Sicherheit → Netzwerksperre: Aus (ose përdor "Kontrollo lidhjen" në panel).',
    en: 'The TV is blocking this PC. On the TV: Menu → System → Security → Network Lock: Off (or use "Check connection" in the panel).',
    it: 'La TV blocca questo PC. Sulla TV: Menu → Sistema → Sicurezza → Blocco rete: Off (o usa "Verifica connessione" nel pannello).',
  },
  no_volume: {
    sq: 'Ky TV nuk lejon ndryshimin e volumit me DLNA',
    en: 'This TV does not allow volume control over DLNA',
    it: 'Questa TV non consente di regolare il volume via DLNA',
  },
  local_only: {
    sq: 'Lejohet vetëm nga ky PC',
    en: 'Only allowed from this PC',
    it: 'Consentito solo da questo PC',
  },
  login_required: {
    sq: 'Duhet të hysh me fjalëkalim',
    en: 'Please sign in with the password',
    it: 'Accedi con la password',
  },
  no_password_set: {
    sq: 'Paneli s\'ka fjalëkalim. Vendose në PC-në e lokalit te Cilësimet → Fjalëkalimi i panelit, pastaj hyr nga këtu.',
    en: 'The panel has no password yet. Set one on the shop PC under Settings → Panel password, then sign in here.',
    it: 'Il pannello non ha ancora una password. Impostala sul PC del locale in Impostazioni → Password del pannello, poi accedi da qui.',
  },
  wrong_password: {
    sq: 'Fjalëkalim i gabuar',
    en: 'Wrong password',
    it: 'Password errata',
  },
  too_many_attempts: {
    sq: 'Shumë përpjekje të gabuara. Provo pas {sec} sekondash.',
    en: 'Too many failed attempts. Try again in {sec} seconds.',
    it: 'Troppi tentativi errati. Riprova tra {sec} secondi.',
  },
  password_too_short: {
    sq: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere',
    en: 'The password must have at least 6 characters',
    it: 'La password deve avere almeno 6 caratteri',
  },
  current_password_wrong: {
    sq: 'Fjalëkalimi aktual është i gabuar',
    en: 'The current password is wrong',
    it: 'La password attuale è errata',
  },
};

const LANGS = ['sq', 'en', 'it'];

class AppError extends Error {
  constructor(key, params = {}) {
    super(key);
    this.key = key;
    this.params = params;
  }
}

function pickLang(req) {
  const l = String(req?.headers?.['x-lang'] || req?.query?.lang || '').slice(0, 2).toLowerCase();
  return LANGS.includes(l) ? l : 'sq';
}

function t(key, lang = 'sq', params = {}) {
  const m = MESSAGES[key];
  if (!m) return key;
  return (m[lang] || m.sq).replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

/** Mesazhi i një gabimi në gjuhën e kërkuar. */
function message(err, lang) {
  if (err instanceof AppError || (err && err.key && MESSAGES[err.key])) return t(err.key, lang, err.params);
  return err?.message || String(err);
}

module.exports = { AppError, pickLang, t, message, LANGS };
