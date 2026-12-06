import { supabase, fetchTrackerRecord } from './auth.js';
import { base64ToBytes, bytesToBase64, decryptObject, encryptObject, forgetDeviceKey, getDeviceKey, randomBytes, rememberDeviceKey } from './trackerCrypto.js';
import { saveTrackerRecordIfUnchanged } from './auth.js';

const encoder = new TextEncoder();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function derivePairWrappingKey(privateKey, publicKey) {
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  return crypto.subtle.importKey('raw', secret, { name: 'HKDF' }, false, ['deriveKey']);
}
async function makePairAesKey(hkdfKey, context) {
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('cc-tracker-pair-v1'), info: encoder.encode(context) },
    hkdfKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}
export function loadQrScannerLibrary() {
  return new Promise((resolve, reject) => {
    if (window.Html5Qrcode) return resolve(window.Html5Qrcode);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    script.async = true;
    script.onload = () => window.Html5Qrcode ? resolve(window.Html5Qrcode) : reject(new Error('QR scanner failed to initialize.'));
    script.onerror = () => reject(new Error('Could not load the QR scanner. Check your internet connection.'));
    document.head.appendChild(script);
  });
}
export async function pairThisDevice(userId, rawCode, onStatus = () => {}, signal = null) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const code = String(rawCode || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(code)) throw new Error('This is not a valid V14 pairing QR code.');
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const publicBytes = await crypto.subtle.exportKey('raw', keys.publicKey);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const pendingId = 'pair.pending.' + code;
  await rememberDeviceKey(pendingId, keys.privateKey);
  const { error: insertError } = await supabase.from('cc_device_pairings').insert({
    pair_code: code, user_id: userId,
    target_public_key: bytesToBase64(new Uint8Array(publicBytes)),
    expires_at: expiresAt,
  });
  if (insertError) { await forgetDeviceKey(pendingId); throw insertError; }

  onStatus('Waiting for approval on your trusted V14 device…');
  for (let attempt = 0; attempt < 180; attempt += 1) {
    if (signal?.aborted) throw new DOMException('Pairing cancelled.', 'AbortError');
    await sleep(3000);
    if (signal?.aborted) throw new DOMException('Pairing cancelled.', 'AbortError');
    const { data: pair, error } = await supabase.from('cc_device_pairings').select('*')
      .eq('pair_code', code).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (pair && Date.parse(pair.expires_at) <= Date.now()) throw new Error('The pairing code expired. Generate a new QR code on your trusted device.');
    if (!pair?.completed_at) continue;
    onStatus('Device approved. Receiving the existing encryption key…');
    const privateKey = await getDeviceKey(pendingId);
    if (!privateKey) throw new Error('The temporary pairing key is missing. Restart pairing.');
    const sourcePublic = await crypto.subtle.importKey('raw', base64ToBytes(pair.source_public_key), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const hkdf = await derivePairWrappingKey(privateKey, sourcePublic);
    const wrapKey = await makePairAesKey(hkdf, code);
    const wrapped = JSON.parse(pair.wrapped_key);
    const raw = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(wrapped.iv) }, wrapKey, base64ToBytes(wrapped.ciphertext),
    ));
    const sharedKey = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    raw.fill(0);
    const record = await fetchTrackerRecord(userId);
    if (!record?.data?.__ccEncrypted) throw new Error('The encrypted tracker record was not found after pairing.');
    await decryptObject(record.data, sharedKey);

    await rememberDeviceKey(userId, sharedKey);
    const persistedKey = await getDeviceKey(userId);
    if (!persistedKey) throw new Error('The encryption key was received but could not be saved on this browser. Check that site data is allowed, then retry pairing.');
    await decryptObject(record.data, persistedKey);
    await forgetDeviceKey(pendingId);
    return { key: persistedKey, salt: record.data.salt, updatedAt: record.updated_at };
  }
  throw new Error('Pairing timed out. Keep the V14 trusted device open and try again.');
}

export async function approvePairingRequest(userId, code, currentKey, payload, expectedUpdatedAt) {
  const pairCode = String(code || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(pairCode)) throw new Error('Enter the full 32-character pairing code.');
  const { data: pair, error: readError } = await supabase.from('cc_device_pairings').select('*')
    .eq('pair_code', pairCode).eq('user_id', userId).maybeSingle();
  if (readError) throw readError;
  if (!pair) throw new Error('Pairing request not found for this Google account.');
  if (pair.completed_at) throw new Error('This pairing code has already been used.');
  if (Date.parse(pair.expires_at) <= Date.now()) throw new Error('This pairing code has expired. Generate a new QR code.');
  if (!currentKey) throw new Error('Unlock this tracker before pairing another device.');

  // Pair against the latest cloud snapshot. Existing extractable keys are shared
  // as-is; legacy non-extractable keys are migrated exactly once.
  const record = await fetchTrackerRecord(userId);
  if (!record?.data?.__ccEncrypted || !record.updated_at) throw new Error('The encrypted tracker record is unavailable.');
  if (expectedUpdatedAt && record.updated_at !== expectedUpdatedAt) {
    const conflictError = new Error('The cloud tracker changed before pairing. Refresh and save the latest version, then generate a new pairing QR.');
    conflictError.code = 'TRACKER_VERSION_CONFLICT';
    throw conflictError;
  }
  const cloudPayload = await decryptObject(record.data, currentKey);
  const targetPublic = await crypto.subtle.importKey('raw', base64ToBytes(pair.target_public_key), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const sourceKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const hkdf = await derivePairWrappingKey(sourceKeys.privateKey, targetPublic);
  const wrapKey = await makePairAesKey(hkdf, pairCode);

  const needsLegacyMigration = !currentKey.extractable;
  const sharedKey = needsLegacyMigration
    ? await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
    : currentKey;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', sharedKey));
  const wrapIv = randomBytes(12);
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wrapIv }, wrapKey, raw));
  raw.fill(0);
  const sourcePublic = await crypto.subtle.exportKey('raw', sourceKeys.publicKey);

  let salt = record.data.salt;
  let updatedAt = record.updated_at;
  let cloudRotated = false;
  const backupId = userId + '.pre-pair';
  if (needsLegacyMigration) {
    // Old V14/V15 device keys were created non-extractable. A one-time
    // migration is required before they can be shared with another browser.
    salt = bytesToBase64(randomBytes(16));
    const encrypted = await encryptObject(cloudPayload, sharedKey);
    const envelope = { ...record.data, salt, iv: encrypted.iv, ciphertext: encrypted.ciphertext };
    if (!await rememberDeviceKey(backupId, currentKey)) throw new Error('Could not preserve the previous encryption key before migration.');
    await rememberDeviceKey(userId, sharedKey);
    try {
      const written = await saveTrackerRecordIfUnchanged(userId, envelope, record.updated_at);
      cloudRotated = true;
      updatedAt = written?.updated_at || updatedAt;
    } catch (error) {
      await rememberDeviceKey(userId, currentKey);
      await forgetDeviceKey(backupId);
      throw error;
    }
  }

  try {
    const { error: pairError } = await supabase.from('cc_device_pairings').update({
      source_public_key: bytesToBase64(new Uint8Array(sourcePublic)),
      wrapped_key: JSON.stringify({ iv: bytesToBase64(wrapIv), ciphertext: bytesToBase64(wrapped) }),
      completed_at: new Date().toISOString(),
    }).eq('pair_code', pairCode).eq('user_id', userId).is('completed_at', null);
    if (pairError) throw pairError;
    if (needsLegacyMigration) await forgetDeviceKey(backupId);
    return { key: sharedKey, salt, updatedAt };
  } catch (error) {
    if (cloudRotated) {
      error.rotation = { key: sharedKey, salt, updatedAt };
      error.message = 'The one-time encryption-key migration succeeded, but pairing notification failed. Keep this trusted browser open and retry pairing.';
    }
    throw error;
  }
}

export async function startDevicePairing(userId, currentKey, payload, expectedUpdatedAt, onStatus = () => {}, signal) {
  const code = Array.from(randomBytes(16), byte => byte.toString(16).padStart(2, '0')).join('');
  onStatus({ code, message: 'Show this QR code on your trusted device. Waiting for another device to scan…' });
  for (let attempt = 0; attempt < 180; attempt += 1) {
    if (signal?.aborted) throw new DOMException('Pairing cancelled.', 'AbortError');
    await sleep(3000);
    if (signal?.aborted) throw new DOMException('Pairing cancelled.', 'AbortError');
    const { data: pair, error } = await supabase.from('cc_device_pairings')
      .select('pair_code,target_public_key,expires_at,completed_at')
      .eq('pair_code', code).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (!pair) continue;
    if (Date.parse(pair.expires_at) <= Date.now()) throw new Error('Pairing QR expired. Generate a new one.');
    if (pair.target_public_key) {
      onStatus({ code, message: 'Device connected. Approving securely…' });
      if (signal?.aborted) throw new DOMException('Pairing cancelled.', 'AbortError');
      const result = await approvePairingRequest(userId, code, currentKey, payload, expectedUpdatedAt);
      onStatus({ code: null, message: 'Device paired. The shared encryption key is now active.' });
      return result;
    }
  }
  throw new Error('Pairing request timed out. Generate a new QR code.');
}

export function loadQrGeneratorLibrary() {
  return new Promise((resolve, reject) => {
    if (window.QRCode) return resolve(window.QRCode);
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    script.async = true;
    script.onload = () => window.QRCode ? resolve(window.QRCode) : reject(new Error('QR generator failed to initialize.'));
    script.onerror = () => reject(new Error('Could not load the QR generator.'));
    document.head.appendChild(script);
  });
}
