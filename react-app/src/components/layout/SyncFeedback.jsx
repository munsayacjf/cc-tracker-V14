import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, CloudOff, RefreshCw, X } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const copy = {
  offline: { title: "You're offline", body: 'Changes are saved securely on this device.', tone: 'neutral', duration: 4200, Icon: CloudOff },
  error: { title: 'Sync issue', body: "Your encrypted local copy is safe. We'll try again.", tone: 'warning', duration: 5200, Icon: AlertCircle },
  conflict: { title: 'Sync conflict', body: 'Your local edits are kept. Review is needed before syncing.', tone: 'warning', duration: 0, Icon: AlertCircle },
  synced: { title: 'All changes synced', body: 'Your tracker is up to date.', tone: 'success', duration: 2400, Icon: CheckCircle2 },
};

export default function SyncFeedback() {
  const { syncStatus, notice, user, authStatus } = useTracker();
  const previous = useRef(syncStatus);
  const timer = useRef(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = syncStatus;
    if (!user || authStatus !== 'authenticated' || before === syncStatus) return;
    const next = copy[syncStatus];
    if (!next) return;
    if (syncStatus === 'synced' && !['pending', 'syncing', 'offline', 'error'].includes(before)) return;
    clearTimeout(timer.current);
    setToast({ ...next, body: syncStatus === 'conflict' && notice ? notice : next.body, id: Date.now() });
    if (next.duration) timer.current = window.setTimeout(() => setToast(null), next.duration);
    return () => clearTimeout(timer.current);
  }, [syncStatus, notice, user, authStatus]);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!toast) return null;
  const Icon = toast.Icon;
  return <div className="cc-sync-toast-host" aria-live="polite" aria-atomic="true">
    <section className={'cc-sync-toast ' + toast.tone} role={toast.tone === 'warning' ? 'alert' : 'status'}>
      <Icon size={19} className="cc-sync-toast-icon" aria-hidden="true"/>
      <span className="cc-sync-toast-copy"><b>{toast.title}</b><small>{toast.body}</small></span>
      <button type="button" className="cc-sync-toast-close" aria-label="Dismiss notification" onClick={() => { clearTimeout(timer.current); setToast(null); }}><X size={17}/></button>
    </section>
  </div>;
}
