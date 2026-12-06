const encoder = new TextEncoder();
const decoder = new TextDecoder();
const DB_NAME = 'cc-tracker-device-keys';
const STORE_NAME = 'keys';
const VERSION = 1;

export function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
export function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
export function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}
export function openDeviceKeyDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function getDeviceKey(userId) {
  const db = await openDeviceKeyDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(userId);
      request.onsuccess = () => resolve(request.result?.key || null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export async function rememberDeviceKey(userId, key) {
  const db = await openDeviceKeyDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ key, savedAt: Date.now() }, userId);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } finally { db.close(); }
}
export async function forgetDeviceKey(userId) {
  const db = await openDeviceKeyDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(userId);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}
export async function encryptObject(value, key) {
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(value)),
  );
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(encrypted)) };
}
export async function decryptObject(record, key) {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv) },
    key, base64ToBytes(record.ciphertext),
  );
  return JSON.parse(decoder.decode(decrypted));
}
export async function createDeviceKey() {
  // Extractability is required only so this device can securely wrap the same key
  // for another trusted device during ECDH pairing. The raw key is never sent to Supabase.
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
export async function encryptCloudPayload(payload, key, salt) {
  const encrypted = await encryptObject(payload, key);
  return {
    __ccEncrypted: true,
    version: VERSION,
    keyMode: 'device',
    kdf: 'AES-256-GCM',
    salt,
    iv: encrypted.iv,
    ciphertext: encrypted.ciphertext,
  };
}
