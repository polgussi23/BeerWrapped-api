import { randomInt } from 'crypto';

// Codis de 6 xifres per verificar el correu i recuperar la contrasenya.
// Es guarden en memòria: si el servidor es reinicia, cal demanar-ne un de nou.
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;            // intents per codi abans d'invalidar-lo
const RESEND_COOLDOWN_MS = 45 * 1000; // una mica menys que el compte enrere de l'app (60s)
const MAX_SENDS_PER_WINDOW = 5;    // codis per correu cada hora
const SEND_WINDOW_MS = 60 * 60 * 1000;

const entries = new Map();

const keyFor = (purpose, email) => `${purpose}:${email}`;

/**
 * Genera un codi nou i invalida l'anterior.
 * @returns {string|null} El codi, o null si s'han demanat massa codis.
 */
const issueCode = (purpose, email) => {
  const now = Date.now();
  const key = keyFor(purpose, email);
  let entry = entries.get(key);

  if (!entry || now - entry.windowStart >= SEND_WINDOW_MS) {
    entry = { windowStart: now, sends: 0, lastSentAt: 0 };
  }
  if (entry.sends >= MAX_SENDS_PER_WINDOW || now - entry.lastSentAt < RESEND_COOLDOWN_MS) {
    return null;
  }

  entry.sends += 1;
  entry.lastSentAt = now;
  entry.code = randomInt(100000, 1000000).toString();
  entry.expiresAt = now + CODE_TTL_MS;
  entry.attempts = 0;
  entries.set(key, entry);
  return entry.code;
};

/** Si el correu no s'ha pogut enviar, permet tornar-ho a provar sense esperar. */
const cancelCode = (purpose, email) => {
  const entry = entries.get(keyFor(purpose, email));
  if (!entry) return;
  entry.code = null;
  entry.lastSentAt = 0;
};

/**
 * Comprova un codi. Si és correcte, queda gastat.
 * @returns {'ok'|'missing'|'expired'|'wrong'}
 */
const consumeCode = (purpose, email, code) => {
  const entry = entries.get(keyFor(purpose, email));
  if (!entry?.code) return 'missing';

  if (Date.now() > entry.expiresAt) {
    entry.code = null;
    return 'expired';
  }
  if (entry.code !== code) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_ATTEMPTS) entry.code = null;
    return 'wrong';
  }

  entry.code = null;
  return 'ok';
};

// Neteja periòdica perquè el Map no creixi indefinidament
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of entries) {
    if (now - entry.windowStart >= SEND_WINDOW_MS && now > entry.expiresAt) entries.delete(key);
  }
}, CODE_TTL_MS).unref();

export default { issueCode, cancelCode, consumeCode };
