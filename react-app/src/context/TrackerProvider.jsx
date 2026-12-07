import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { emptyTracker, normalizeTracker } from '../services/trackerModel.js';
import { loadLegacyGuestData } from '../services/trackerStorage.js';
import { fetchTrackerRecord, getCurrentSession, onSessionChange, saveTrackerRecord, saveTrackerRecordIfUnchanged, signOut, subscribeToTracker, removeTrackerSubscription } from '../services/auth.js';
import { createDeviceKey, decryptObject, encryptCloudPayload, encryptObject, getDeviceKey, randomBytes, rememberDeviceKey, bytesToBase64 } from '../services/trackerCrypto.js';
import { pairThisDevice, startDevicePairing } from '../services/devicePairing.js';

const TrackerContext = createContext(null);
const STORAGE_BASE = 'cardcalendar.v1';
const keyFor = userId => STORAGE_BASE + '.user.' + userId;
const safeRead = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };

export function TrackerProvider({ children }) {
  const [data, setData] = useState(() => loadLegacyGuestData().data);
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('checking');
  const [syncStatus, setSyncStatus] = useState('synced');
  const [notice, setNotice] = useState('');
  const [requiresPairing, setRequiresPairing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isRecovering, setIsRecovering] = useState(false);
  const keyRef = useRef(null);
  const saltRef = useRef(null);
  const userRef = useRef(null);
  const editVersion = useRef(0);
  const syncedVersion = useRef(0);
  const cacheWriteVersion = useRef(0);
  const cloudBusy = useRef(false);
  const conflict = useRef(false);
  const channelRef = useRef(null);
  const saveTimer = useRef(null);
  const cloudUpdatedAt = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  userRef.current = user;

  const stopRealtime = useCallback(async () => {
    if (channelRef.current) {
      await removeTrackerSubscription(channelRef.current);
      channelRef.current = null;
    }
    clearTimeout(saveTimer.current);
  }, []);

  const loadAccount = useCallback(async (account, pairedDeviceKey = null) => {
    await stopRealtime();
    setUser(account);
    userRef.current = account;
    setAuthStatus('loading');
    setRequiresPairing(false);
    setNotice('Opening your encrypted tracker…');
    keyRef.current = null;
    saltRef.current = null;
    editVersion.current = 0;
    syncedVersion.current = 0;
    conflict.current = false;
    const storageKey = keyFor(account.id);
    let envelope = null;
    try {
      const record = await fetchTrackerRecord(account.id);
      envelope = record?.data || null;
      if (envelope?.__ccEncrypted) {
        const deviceKey = pairedDeviceKey || await getDeviceKey(account.id);
        if (!deviceKey) {
          setRequiresPairing(true);
          setAuthStatus('pairing-required');
          setNotice('This device does not have the V14 encryption key. Your cloud data is untouched. Connect using your existing trusted device.');
          return;
        }
        keyRef.current = deviceKey;
        saltRef.current = envelope.salt;
        cloudUpdatedAt.current = record.updated_at || null;
        setLastUpdated(record.updated_at || null);
        const meta = safeRead(storageKey + '.syncmeta') || {};
        const cached = safeRead(storageKey + '.encrypted');
        let payload;
        if (meta.dirty && cached && !pairedDeviceKey) {
          payload = await decryptObject(cached, deviceKey);
          editVersion.current = Number(meta.editVersion) || 1;
          syncedVersion.current = Number(meta.syncedVersion) || 0;
          if (editVersion.current <= syncedVersion.current) editVersion.current = syncedVersion.current + 1;
          // The trusted browser may reopen with a dirty local snapshot whose
          // base timestamp is stale (for example, after a deployment/re-login).
          // Preserve that local snapshot, but rebase its pending write against
          // the cloud version just fetched. The conditional UPDATE below still
          // prevents overwriting any cloud write that happens after this read.
          conflict.current = false;
          localStorage.setItem(storageKey + '.syncmeta', JSON.stringify({
            baseUpdatedAt: cloudUpdatedAt.current,
            editVersion: editVersion.current,
            syncedVersion: syncedVersion.current,
            dirty: editVersion.current > syncedVersion.current,
          }));
        } else {
          payload = await decryptObject(envelope, deviceKey);
          localStorage.setItem(storageKey + '.syncmeta', JSON.stringify({ baseUpdatedAt: cloudUpdatedAt.current, editVersion: 0, syncedVersion: 0, dirty: false }));
        }
        const normalized = normalizeTracker(payload);
        setData(normalized);
        encryptObject(normalized, deviceKey).then(encrypted => {
          localStorage.setItem(storageKey + '.encrypted', JSON.stringify({ ...encrypted, salt: envelope.salt }));
        }).catch(cacheError => console.warn('Encrypted local cache refresh failed', cacheError));
        setAuthStatus('authenticated');
        setSyncStatus(conflict.current ? 'conflict' : editVersion.current > syncedVersion.current ? 'pending' : 'synced');
        setNotice('');
        channelRef.current = subscribeToTracker(account.id, () => refreshCloud());
        return;
      }

      if (envelope) {
        // V14 upgrades legacy plaintext cloud payloads to device encryption.
        const key = await createDeviceKey();
        const salt = bytesToBase64(randomBytes(16));
        const payload = normalizeTracker(envelope);
        const encrypted = await encryptCloudPayload(payload, key, salt);
        const written = await saveTrackerRecord(account.id, encrypted);
        cloudUpdatedAt.current = written?.updated_at || null;
        setLastUpdated(cloudUpdatedAt.current);
        await rememberDeviceKey(account.id, key);
        keyRef.current = key;
        saltRef.current = salt;
        setData(payload);
      } else {
        // V14 creates a new encrypted account only when no cloud row exists.
        const key = await createDeviceKey();
        const salt = bytesToBase64(randomBytes(16));
        const payload = emptyTracker();
        payload.name = account.user_metadata?.full_name || account.user_metadata?.name || account.user_metadata?.given_name || '';
        const encrypted = await encryptCloudPayload(payload, key, salt);
        const written = await saveTrackerRecord(account.id, encrypted);
        cloudUpdatedAt.current = written?.updated_at || null;
        setLastUpdated(cloudUpdatedAt.current);
        await rememberDeviceKey(account.id, key);
        keyRef.current = key;
        saltRef.current = salt;
        setData(payload);
      }
      editVersion.current = 0;
      syncedVersion.current = 0;
      setAuthStatus('authenticated');
      setSyncStatus('synced');
      setNotice('');
      channelRef.current = subscribeToTracker(account.id, () => refreshCloud());
    } catch (error) {
      console.warn('Cloud load failed; checking the encrypted local cache.', error);
      try {
        const deviceKey = await getDeviceKey(account.id);
        const cached = safeRead(storageKey + '.encrypted');
        if (!deviceKey || !cached) throw error;
        const payload = await decryptObject(cached, deviceKey);
        const meta = safeRead(storageKey + '.syncmeta') || {};
        keyRef.current = deviceKey;
        saltRef.current = cached.salt || bytesToBase64(randomBytes(16));
        cloudUpdatedAt.current = meta.baseUpdatedAt || null;
        setLastUpdated(meta.baseUpdatedAt || null);
        editVersion.current = Number(meta.editVersion) || 0;
        syncedVersion.current = Number(meta.syncedVersion) || 0;
        if (meta.dirty && editVersion.current <= syncedVersion.current) editVersion.current = syncedVersion.current + 1;
        setData(normalizeTracker(payload));
        setAuthStatus('authenticated');
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setNotice('Cloud is unavailable. Your encrypted local tracker is open; changes will sync when the connection returns.');
      } catch (cacheError) {
        console.error('Could not open encrypted tracker', { cloudError: error, cacheError });
        // The cloud envelope exists but neither it nor the local cache can be
        // decrypted with this browser's stored key. Offer trusted-device
        // pairing instead of trapping the user on the generic login error.
        if (envelope?.__ccEncrypted) {
          setRequiresPairing(true);
          setAuthStatus('pairing-required');
          setNotice('This browser key cannot decrypt the current tracker. Your local encrypted cache and old key have been preserved. Connect to your trusted V14 device to receive the current key.');
        } else {
          setAuthStatus('error');
          setNotice(error.message || 'Unable to open your encrypted tracker.');
        }
      }
    }
  }, [stopRealtime]);

  const refreshCloud = useCallback(async () => {
    const account = userRef.current;
    // Ignore realtime/poll refreshes while this tab is writing its own snapshot.
    // The save response updates cloudUpdatedAt; the next poll can then detect any genuinely newer remote write.
    if (!account || !keyRef.current || cloudBusy.current || document.hidden || !navigator.onLine) return;
    try {
      const record = await fetchTrackerRecord(account.id);
      if (!record?.data?.__ccEncrypted || !record.updated_at || record.updated_at === cloudUpdatedAt.current) return;
      if (cloudUpdatedAt.current && Date.parse(record.updated_at) <= Date.parse(cloudUpdatedAt.current)) return;
      if (editVersion.current !== syncedVersion.current) {
        conflict.current = true;
        setSyncStatus('conflict');
        setNotice('Another device has newer changes. Your current edits are preserved; syncing is paused.');
        return;
      }
      const versionBeforeDecrypt = editVersion.current;
      const payload = await decryptObject(record.data, keyRef.current);
      // A local edit may happen while WebCrypto is decrypting. Recheck immediately
      // before applying the remote snapshot so it cannot overwrite a newer local edit.
      if (editVersion.current !== versionBeforeDecrypt || editVersion.current !== syncedVersion.current) {
        conflict.current = true;
        setSyncStatus('conflict');
        setNotice('A newer cloud version arrived while you were editing. Your local changes are preserved; syncing is paused.');
        return;
      }
      cloudUpdatedAt.current = record.updated_at;
      setLastUpdated(record.updated_at);
      editVersion.current = 0;
      syncedVersion.current = 0;
      const normalized = normalizeTracker(payload);
      setData(normalized);
      dataRef.current = normalized;
      setSyncStatus('synced');
      setNotice('');
      encryptObject(normalized, keyRef.current).then(encrypted => {
        localStorage.setItem(keyFor(account.id) + '.encrypted', JSON.stringify({ ...encrypted, salt: saltRef.current }));
      }).catch(cacheError => console.warn('Encrypted local cache refresh failed', cacheError));
      localStorage.setItem(keyFor(account.id) + '.syncmeta', JSON.stringify({ baseUpdatedAt: cloudUpdatedAt.current, editVersion: 0, syncedVersion: 0, dirty: false }));
    } catch (error) {
      console.warn('Cloud refresh failed; local data remains available.', error);
      setSyncStatus('error');
      setNotice('Cloud refresh failed: ' + (error.message || 'Unable to read the encrypted cloud record.'));
    }
  }, []);

  // Explicit recovery for a device with no new local edits: replace its stale
  // browser snapshot with the latest encrypted cloud record. This is user-
  // initiated so it never silently discards local data.
  const recoverFromCloud = useCallback(async () => {
    const account = userRef.current;
    if (!account) { setNotice('Recovery stopped: this device is not signed in.'); return false; }
    if (!keyRef.current) { setNotice('Recovery stopped: this device encryption key is not available. Do not sign out or clear this browser.'); return false; }
    if (cloudBusy.current) { setNotice('Another sync operation is still running. Wait a few seconds, then try Reload cloud again.'); return false; }
    try {
      cloudBusy.current = true;
      setIsRecovering(true);
      setNotice('Fetching and decrypting the latest cloud tracker…');
      const record = await fetchTrackerRecord(account.id);
      if (!record?.data?.__ccEncrypted || !record.updated_at) {
        throw new Error('The latest encrypted cloud tracker could not be found.');
      }
      const payload = await decryptObject(record.data, keyRef.current);
      const normalized = normalizeTracker(payload);
      cloudUpdatedAt.current = record.updated_at;
      setLastUpdated(record.updated_at);
      editVersion.current = 0;
      syncedVersion.current = 0;
      conflict.current = false;
      cacheWriteVersion.current += 1;
      dataRef.current = normalized;
      setData(normalized);
      localStorage.setItem(keyFor(account.id) + '.syncmeta', JSON.stringify({
        baseUpdatedAt: cloudUpdatedAt.current, editVersion: 0, syncedVersion: 0, dirty: false,
      }));
      const encrypted = await encryptObject(normalized, keyRef.current);
      localStorage.setItem(keyFor(account.id) + '.encrypted', JSON.stringify({ ...encrypted, salt: record.data.salt }));
      setSyncStatus('synced');
      setNotice('');
      return true;
    } catch (error) {
      console.warn('Cloud recovery failed; local tracker remains available.', error);
      setSyncStatus('error');
      setNotice('Could not reload the cloud tracker: ' + (error.message || 'Please try again.'));
      return false;
    } finally {
      cloudBusy.current = false;
      setIsRecovering(false);
    }
  }, []);

  const saveNow = useCallback(async () => {
    const account = userRef.current;
    if (!account || !keyRef.current || !saltRef.current || cloudBusy.current || conflict.current) return false;
    if (!navigator.onLine) { setSyncStatus('offline'); return false; }
    if (editVersion.current <= syncedVersion.current) return true;
    cloudBusy.current = true;
    setSyncStatus('syncing');
    const version = editVersion.current;
    try {
      const expectedCloudVersion = cloudUpdatedAt.current;
      if (!expectedCloudVersion) {
        setSyncStatus('conflict');
        setNotice('The cloud version could not be verified. Your local changes are preserved; refresh before syncing again.');
        conflict.current = true;
        return false;
      }
      const envelope = await encryptCloudPayload(dataRef.current, keyRef.current, saltRef.current);
      // The database checks updated_at as part of the UPDATE itself. A separate
      // read followed by an upsert is not safe: another device could write between them.
      const written = await saveTrackerRecordIfUnchanged(account.id, envelope, expectedCloudVersion);
      cloudUpdatedAt.current = written?.updated_at || cloudUpdatedAt.current;
      setLastUpdated(cloudUpdatedAt.current);
      syncedVersion.current = Math.max(syncedVersion.current, version);
      localStorage.setItem(keyFor(account.id) + '.syncmeta', JSON.stringify({
        baseUpdatedAt: cloudUpdatedAt.current, editVersion: editVersion.current,
        syncedVersion: syncedVersion.current, dirty: editVersion.current > syncedVersion.current,
      }));
      const fullySynced = editVersion.current <= syncedVersion.current;
      setSyncStatus(fullySynced ? 'synced' : 'pending');
      setNotice('');
      return fullySynced;
    } catch (error) {
      console.warn('Encrypted sync failed', error);
      if (error.code === 'TRACKER_VERSION_CONFLICT') {
        conflict.current = true;
        setSyncStatus('conflict');
        setNotice(error.message);
      } else {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setNotice('Cloud sync failed: ' + (error.message || 'Your encrypted browser copy is retained and can be retried.'));
      }
      return false;
    } finally {
      cloudBusy.current = false;
      if (!conflict.current && editVersion.current > syncedVersion.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => saveNow(), 500);
      }
    }
  }, []);

  const updateData = useCallback(updater => {
    const previous = dataRef.current;
    const next = normalizeTracker(typeof updater === 'function' ? updater(previous) : updater);
    dataRef.current = next;
    setData(next);
    const account = userRef.current;
    if (account && keyRef.current && saltRef.current) {
      editVersion.current += 1;
      const storageKey = keyFor(account.id);
      localStorage.setItem(storageKey + '.syncmeta', JSON.stringify({
        baseUpdatedAt: cloudUpdatedAt.current, editVersion: editVersion.current,
        syncedVersion: syncedVersion.current, dirty: true,
      }));
      const cacheVersion = ++cacheWriteVersion.current;
      encryptObject(next, keyRef.current).then(encrypted => {
        // WebCrypto operations can finish out of order. Never let an older
        // snapshot overwrite a newer encrypted local recovery copy.
        if (cacheVersion !== cacheWriteVersion.current) return;
        localStorage.setItem(storageKey + '.encrypted', JSON.stringify({ ...encrypted, salt: saltRef.current }));
      }).catch(error => console.warn('Encrypted local cache failed', error));
      setSyncStatus(navigator.onLine ? 'pending' : 'offline');
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveNow(), 500);
    }
    return next;
  }, [saveNow]);

  const pairWithCode = useCallback(async code => {
    if (!userRef.current) throw new Error('Sign in with the Google account that owns the existing tracker first.');
    setAuthStatus('loading');
    setNotice('Connecting securely to your trusted V14 device…');
    const result = await pairThisDevice(userRef.current.id, code, setNotice);
    keyRef.current = result.key;
    saltRef.current = result.salt;
    await loadAccount(userRef.current, result.key);
    return true;
  }, [loadAccount]);

  const startPairing = useCallback(async (onStatus, signal) => {
    if (!userRef.current || !keyRef.current) throw new Error('Unlock your encrypted tracker before pairing another device.');
    if (editVersion.current > syncedVersion.current) {
      const saved = await saveNow();
      if (!saved || editVersion.current > syncedVersion.current) {
        throw new Error('Your latest changes are not safely synced yet. Pairing is paused to protect your payment records. Resolve the sync issue and try again.');
      }
    }
    try {
      const result = await startDevicePairing(userRef.current.id, keyRef.current, dataRef.current, cloudUpdatedAt.current, onStatus, signal);
      keyRef.current = result.key;
      saltRef.current = result.salt;
      cloudUpdatedAt.current = result.updatedAt || cloudUpdatedAt.current;
      setLastUpdated(cloudUpdatedAt.current);
      setSyncStatus('synced');
      setNotice('');
      return result;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      if (error.rotation) {
        keyRef.current = error.rotation.key;
        saltRef.current = error.rotation.salt;
        cloudUpdatedAt.current = error.rotation.updatedAt || cloudUpdatedAt.current;
        setSyncStatus('error');
        setNotice('The encryption key rotated successfully, but the new device notification failed. Keep this trusted device open and retry pairing.');
      }
      throw error;
    }
  }, [saveNow]);

  const exportBackup = useCallback(async () => {
    const account = userRef.current;
    if (!account || !keyRef.current || !saltRef.current) throw new Error('Unlock your encrypted account before exporting a backup.');
    const encrypted = await encryptObject(dataRef.current, keyRef.current);
    const backup = {
      format: 'cc-tracker-encrypted-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      kdf: 'PBKDF2-SHA256',
      iterations: 600000,
      salt: saltRef.current,
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      recovery: null,
    };
    const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = 'cc-tracker-encrypted-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    localStorage.setItem(keyFor(account.id) + '.backupLast', JSON.stringify(new Date().toISOString()));
    return backup;
  }, []);

  const restoreBackup = useCallback(async file => {
    if (!userRef.current || !keyRef.current) throw new Error('Unlock your encrypted account before restoring a backup.');
    const backup = JSON.parse(await file.text());
    let payload;
    if (backup?.version === 2 && Array.isArray(backup.cards) && Array.isArray(backup.buys) && Array.isArray(backup.inst)) {
      payload = backup;
    } else if (backup?.format === 'cc-tracker-encrypted-backup' && backup.salt && backup.iv && backup.ciphertext) {
      payload = await decryptObject(backup, keyRef.current);
    } else {
      throw new Error('Unsupported backup. Select a V2 JSON backup or a V14 encrypted backup.');
    }
    if (!payload || !Array.isArray(payload.cards) || !Array.isArray(payload.buys) || !Array.isArray(payload.inst)) {
      throw new Error('The backup data is incomplete or invalid.');
    }
    updateData(payload);
    return payload;
  }, [updateData]);

  const previewV14Backup = useCallback(async file => {
    if (!userRef.current || !keyRef.current) throw new Error('Pair this device with your existing V14 device before importing its encrypted backup.');
    if (!file) throw new Error('Choose your V14 encrypted backup JSON file.');
    let backup;
    try { backup = JSON.parse(await file.text()); }
    catch { throw new Error('This file is not valid JSON.'); }
    let payload;
    if (backup?.format === 'cc-tracker-encrypted-backup' && backup.iv && backup.ciphertext) {
      payload = await decryptObject(backup, keyRef.current);
    } else if (backup?.version === 2 && Array.isArray(backup.cards) && Array.isArray(backup.buys) && Array.isArray(backup.inst)) {
      payload = backup;
    } else {
      throw new Error('Unsupported backup. Choose the encrypted JSON downloaded from V14.');
    }
    if (!payload || !Array.isArray(payload.cards) || !Array.isArray(payload.buys) || !Array.isArray(payload.inst)) {
      throw new Error('The decrypted backup is incomplete or invalid.');
    }
    const normalized = normalizeTracker(payload);
    return {
      data: normalized,
      exportedAt: backup.exportedAt || null,
      counts: {
        cards: normalized.cards.length,
        purchases: normalized.buys.length + normalized.archiveBuys.length,
        unpaidPurchases: normalized.buys.length,
        installments: normalized.inst.length + normalized.archiveInst.length,
        activeInstallments: normalized.inst.length,
        archivedInstallments: normalized.archiveInst.length,
        reconciliations: normalized.reconciliations.length,
        recurringExpenses: normalized.recurringExpenses.length,
        savingsGoals: normalized.savingsGoals.length,
      },
    };
  }, []);

  const importMigrationPayload = useCallback(payload => {
    if (!userRef.current || !keyRef.current) throw new Error('Sign in and connect this device to your existing tracker before importing.');
    if (!payload || !Array.isArray(payload.cards) || !Array.isArray(payload.buys) || !Array.isArray(payload.inst)) {
      throw new Error('The migration data is incomplete or invalid.');
    }
    updateData(payload);
    setNotice('V14 data imported. Encrypting and syncing your tracker to the existing account…');
    return true;
  }, [updateData]);

  const handleSignOut = useCallback(async () => {
    if (editVersion.current > syncedVersion.current) {
      const saved = await saveNow();
      if (!saved || editVersion.current > syncedVersion.current) {
        throw new Error('Sign out paused because your latest changes are not confirmed in the cloud. Check your connection and sync status, then try again.');
      }
    }
    await stopRealtime();
    await signOut();
    setUser(null);
    userRef.current = null;
    keyRef.current = null;
    saltRef.current = null;
    setData(loadLegacyGuestData().data);
    setAuthStatus('signed-out');
    setSyncStatus('synced');
    setNotice('');
    setRequiresPairing(false);
  }, [stopRealtime, saveNow]);

  useEffect(() => {
    let alive = true;
    getCurrentSession().then(session => {
      if (!alive) return;
      if (session?.user) loadAccount(session.user);
      else setAuthStatus('signed-out');
    }).catch(error => {
      if (alive) { setAuthStatus('error'); setNotice(error.message || 'Unable to check your session.'); }
    });
    const unsubscribe = onSessionChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        stopRealtime();
        setUser(null); userRef.current = null; keyRef.current = null; saltRef.current = null;
        setData(loadLegacyGuestData().data); setAuthStatus('signed-out'); setSyncStatus('synced'); setRequiresPairing(false);
      } else if (session?.user && (event === 'SIGNED_IN')) {
        loadAccount(session.user);
      }
    });
    const onOnline = () => { if (editVersion.current > syncedVersion.current) saveNow(); else refreshCloud(); };
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const poll = window.setInterval(() => {
      if (editVersion.current > syncedVersion.current && !conflict.current) saveNow();
      else refreshCloud();
    }, 4000);
    return () => {
      alive = false;
      unsubscribe();
      stopRealtime();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(poll);
    };
  }, [loadAccount, refreshCloud, saveNow, stopRealtime]);

  const value = useMemo(() => ({
    data, updateData, user, authStatus, syncStatus, notice, requiresPairing, lastUpdated, isRecovering, pairWithCode, startPairing, recoverFromCloud, exportBackup, restoreBackup, previewV14Backup, importMigrationPayload,
    signOut: handleSignOut,
  }), [data, updateData, user, authStatus, syncStatus, notice, requiresPairing, lastUpdated, isRecovering, pairWithCode, startPairing, exportBackup, restoreBackup, previewV14Backup, importMigrationPayload, recoverFromCloud, handleSignOut]);
  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}
export function useTracker() {
  const value = useContext(TrackerContext);
  if (!value) throw new Error('useTracker must be used inside TrackerProvider');
  return value;
}
