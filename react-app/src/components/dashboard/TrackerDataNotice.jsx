import { AlertCircle, CheckCircle2, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const statusCopy = {
  synced: ['Synced', 'Your encrypted tracker is up to date.'],
  pending: ['Saving changes', 'Your latest changes are being encrypted and synced.'],
  offline: ['Offline', 'Your encrypted local copy is retained. Sync will resume when you reconnect.'],
  error: ['Sync issue', 'Your encrypted local copy is retained. The cloud could not be updated.'],
  conflict: ['Sync conflict', 'A newer cloud version exists. Your local changes are preserved; syncing is paused.'],
};
export default function TrackerDataNotice() {
  const { syncStatus, notice, requiresPairing, authStatus } = useTracker();
  if (requiresPairing || authStatus === 'pairing-required') {
    return <section className="tracker-data-notice" role="alert"><b>Connect this device securely</b><p>{notice || 'This device does not have the existing V14 encryption key. No cloud data was changed.'}</p><small>Use the original trusted device to pair this browser. Do not reset the tracker or create a new account.</small></section>;
  }
  const [title, description] = statusCopy[syncStatus] || statusCopy.synced;
  const Icon = syncStatus === 'synced' ? CheckCircle2 : syncStatus === 'offline' ? CloudOff : syncStatus === 'error' || syncStatus === 'conflict' ? AlertCircle : RefreshCw;
  return <section className={'tracker-data-notice sync-'+syncStatus} role="status"><Icon size={18}/><div><b>{title}</b><p>{notice || description}</p></div><Cloud size={17} aria-hidden="true"/></section>;
}
