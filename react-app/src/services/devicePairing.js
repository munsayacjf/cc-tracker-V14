import { supabase, fetchTrackerRecord } from './auth.js';
import { base64ToBytes, bytesToBase64, decryptObject, forgetDeviceKey, getDeviceKey, rememberDeviceKey } from './trackerCrypto.js';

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
export async function pairThisDevice(userId, rawCode, onStatus = () => {}) {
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
    await sleep(3000);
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
    await forgetDeviceKey(pendingId);
    return { key: sharedKey, salt: record.data.salt, updatedAt: record.updated_at };
  }
  throw new Error('Pairing timed out. Keep the V14 trusted device open and try again.');
}
