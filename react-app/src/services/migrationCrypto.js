import { normalizeTracker } from './trackerModel.js';

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function decodeBase64(value) {
  if (typeof value !== 'string' || !value.length) throw new Error('The migration package is missing encrypted data.');
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

export async function decryptV14MigrationPackage(file, password) {
  if (!file) throw new Error('Choose the migration JSON file exported from V14.');
  if (!password) throw new Error('Enter the temporary transfer password you created in V14.');
  let pack;
  try {
    pack = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (pack?.format !== 'cc-tracker-v15-migration' || pack?.version !== 1) {
    if (pack?.format === 'cc-tracker-encrypted-backup') {
      throw new Error('This is a regular V14 encrypted backup, not a V15 migration package. Open V14 and choose “Export for React V15”.');
    }
    throw new Error('Unsupported file. Choose the package created with V14 “Export for React V15”.');
  }
  if (pack.kdf !== 'PBKDF2-SHA256' || pack.iterations !== 600000) {
    throw new Error('The migration package uses an unsupported encryption configuration.');
  }
  let plaintext;
  try {
    const salt = decodeBase64(pack.salt);
    const iv = decodeBase64(pack.iv);
    const ciphertext = decodeBase64(pack.ciphertext);
    if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid encryption parameters.');
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  } catch {
    throw new Error('Could not decrypt this package. Check the transfer password and try again.');
  }
  let payload;
  try {
    payload = JSON.parse(decoder.decode(plaintext));
  } catch {
    throw new Error('The decrypted tracker data is invalid or incomplete.');
  }
  if (!payload || !Array.isArray(payload.cards) || !Array.isArray(payload.buys) || !Array.isArray(payload.inst)) {
    throw new Error('The package does not contain the required V14 cards, purchases and installment data.');
  }
  const data = normalizeTracker(payload);
  return {
    data,
    exportedAt: pack.createdAt || null,
    counts: {
      cards: data.cards.length,
      purchases: data.buys.length + data.archiveBuys.length,
      unpaidPurchases: data.buys.length,
      installments: data.inst.length + data.archiveInst.length,
      activeInstallments: data.inst.length,
      archivedInstallments: data.archiveInst.length,
      reconciliations: data.reconciliations.length,
      recurringExpenses: data.recurringExpenses.length,
      savingsGoals: data.savingsGoals.length,
    },
  };
}
