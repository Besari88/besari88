// Mesazhet e serverit në shqip, anglisht dhe italisht.
// Gabimet hidhen si AppError('çelësi') dhe përkthehen sipas gjuhës së panelit (header "X-Lang").
const MESSAGES = {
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
    sq: 'TV-ja e bllokon këtë PC. Te TV-ja: Menu → System → Sicherheit → Netzwerksperre: Aus (ose "Kontrollo lidhjen" në panel).',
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
