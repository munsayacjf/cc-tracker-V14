import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, CloudOff, RefreshCw, X } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const copy = {
  pending: { title: 'Saving changes', body: 'Your encrypted changes are being saved on this device.', tone: 'neutral', duration: 4200, Icon: RefreshCw },
  syncing: { title: 'Syncing securely', body: 'Sending your encrypted changes to your account.', tone: 'neutral', duration: 4500, Icon: RefreshCw },
  offline: { title: "You're offline", body: 'Your encrypted local copy is retained. Sync will resume when you reconnect.', tone: 'neutral', duration: 6500, Icon: CloudOff },
  error: { title: 'Sync issue', body: "Your encrypted local copy is safe. You can reload the latest cloud copy if this device has no new changes.", tone: 'warning', duration: 0, Icon: AlertCircle },
  conflict: { title: 'Sync conflict', body: 'Your local edits are kept. Review is needed before syncing.', tone: 'warning', duration: 0, Icon: AlertCircle },
  synced: { title: 'All changes synced', body: 'Your tracker is up to date.', tone: 'success', duration: 3800, Icon: CheckCircle2 },
};

export default function SyncFeedback() {
  const { syncStatus, notice, user, authStatus, recoverFromCloud } = useTracker();
  const previous = useRef(syncStatus);
  const previousNotice = useRef(notice);
  const previousAuth = useRef(authStatus);
  const timer = useRef(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const before = previous.current;
    const noticeChanged = previousNotice.current !== notice;
    const becameAuthenticated = previousAuth.current !== 'authenticated' && authStatus === 'authenticated';
    previous.current = syncStatus;
    previousNotice.current = notice;
    previousAuth.current = authStatus;
    if (!user || authStatus !== 'authenticated') return;
    if (before === syncStatus && !noticeChanged && !becameAuthenticated) return;
    const next = copy[syncStatus];
    if (!next) return;
    if (syncStatus === 'synced' && !['pending', 'syncing', 'offline', 'error'].includes(before)) return;
    clearTimeout(timer.current);
    const detail = notice && ['offline', 'error', 'conflict'].includes(syncStatus) ? notice : next.body;
    setToast({ ...next, body: detail, id: Date.now() });
    if (next.duration) timer.current = window.setTimeout(() => setToast(null), next.duration);
  }, [syncStatus, notice, user, authStatus]);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!toast) return null;
  const Icon = toast.Icon;
  return <div className="cc-sync-toast-host" aria-live="polite" aria-atomic="true">
    <section className={'cc-sync-toast ' + toast.tone} role={toast.tone === 'warning' ? 'alert' : 'status'}>
      <Icon size={19} className="cc-sync-toast-icon" aria-hidden="true"/>
      <span className="cc-sync-toast-copy"><b>{toast.title}</b><small>{toast.body}</small></span>
      {syncStatus === 'error' && <button type="button" className="cc-sync-toast-close" aria-label="Reload latest cloud copy" onClick={async () => { const ok = await recoverFromCloud(); if (ok) { clearTimeout(timer.current); setToast(null); } }} style={{ width: 'auto', padding: '0 8px', fontSize: 12, whiteSpace: 'nowrap' }}>Reload cloud</button>}<button type="button" className="cc-sync-toast-close" aria-label="Dismiss notification" onClick={() => { clearTimeout(timer.current); setToast(null); }}><X size={17}/></button>
    </section>
  </div>;
}
