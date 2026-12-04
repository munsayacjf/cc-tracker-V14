const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 600000;
const FORMAT = 'cc-tracker-v15-transfer';
const VERSION = 1;

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}
async function deriveTransferKey(password, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Creates a password-protected transfer package. This is a new migration
 * envelope, not the original V14 backup format.
 */
export async function createTransferPackage(payload, password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Use a temporary transfer password with at least 12 characters.');
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveTransferKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(payload)),
  );
  return {
    format: FORMAT,
    version: VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    createdAt: new Date().toISOString(),
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

/** Decrypts only the dedicated V15 transfer envelope; never changes storage. */
export async function openTransferPackage(pkg, password) {
  if (!pkg || pkg.format !== FORMAT || pkg.version !== VERSION ||
      pkg.kdf !== 'PBKDF2-SHA256' || pkg.iterations !== ITERATIONS ||
      !pkg.salt || !pkg.iv || !pkg.ciphertext) {
    throw new Error('Unsupported transfer package. Export a fresh V15 migration package from V14.');
  }
  const key = await deriveTransferKey(password, fromBase64(pkg.salt));
  let plaintext;
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(pkg.iv) },
      key,
      fromBase64(pkg.ciphertext),
    );
  } catch {
    throw new Error('Could not decrypt this package. Check the temporary transfer password.');
  }
  const payload = JSON.parse(decoder.decode(plaintext));
  if (!payload || !Array.isArray(payload.cards) || !Array.isArray(payload.buys) || !Array.isArray(payload.inst)) {
    throw new Error('The decrypted transfer data is incomplete or invalid.');
  }
  return payload;
}
