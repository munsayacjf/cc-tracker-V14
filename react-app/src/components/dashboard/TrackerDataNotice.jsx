import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, CloudOff, FileUp, RefreshCw, ShieldCheck } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const statusCopy = {
  synced: ['Synced', 'Your encrypted tracker is up to date.'],
  pending: ['Saving changes', 'Your latest changes are being encrypted and synced.'],
  offline: ['Offline', 'Your encrypted local copy is retained. Sync will resume when you reconnect.'],
  error: ['Sync issue', 'Your encrypted local copy is retained. The cloud could not be updated.'],
  conflict: ['Sync conflict', 'A newer cloud version exists. Your local changes are preserved; syncing is paused.'],
};

function V14BackupImport({ ready, previewV14Backup, importMigrationPayload }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inspect = async selected => {
    setFile(selected);
    setPreview(null);
    setError('');
    if (!selected) return;
    setBusy(true);
    try {
      const result = await previewV14Backup(selected);
      setPreview(result);
    } catch (issue) {
      setError(issue.message || 'Could not decrypt this V14 backup.');
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!preview || !ready) return;
    const counts = preview.counts;
    const summary = [
      counts.cards + ' cards',
      counts.purchases + ' purchases (including archive)',
      counts.installments + ' installment plans (including archive)',
      counts.reconciliations + ' reconciliations',
      counts.recurringExpenses + ' recurring expenses',
      counts.savingsGoals + ' savings goals',
    ].join(', ');
    if (!window.confirm('Replace the current React tracker with the V14 backup?\n\n' + summary + '\n\nThe imported data will sync to your existing encrypted account. Your original V14 data will not be changed.')) return;
    setBusy(true);
    try {
      importMigrationPayload(preview.data);
      setPreview(null);
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      setError('');
    } catch (issue) {
      setError(issue.message || 'Import could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  return <details className="v14-migration-panel"><summary><span>Optional: Restore from a V14 encrypted backup</span><ChevronDown className="v14-migration-chevron" size={18} aria-hidden="true"/></summary><div className="v14-migration-panel-content">
    <div className="v14-migration-heading"><span className="v14-migration-icon"><FileUp size={18}/></span><div><b>Import your V14 tracker</b><p>Use the regular encrypted backup from your original V14 account. No new export format or transfer password is needed.</p></div></div>
    {!ready && <p className="v14-migration-help">First sign in to the same Google account and pair this React device with V14 using the trusted-device QR flow. The existing encryption key is required to decrypt your backup.</p>}
    <input ref={fileRef} className="v14-migration-file" type="file" accept="application/json,.json" disabled={!ready||busy} onChange={event=>inspect(event.target.files?.[0]||null)}/>
    <button className="btn g" type="button" disabled={!ready||busy} onClick={()=>fileRef.current?.click()}>{busy?'Decrypting…':'Choose V14 encrypted backup'}</button>
    {error&&<p className="v14-migration-error" role="alert">{error}</p>}
    {preview&&<div className="v14-migration-preview"><div className="v14-migration-preview-title"><ShieldCheck size={17}/><b>V14 backup decrypted successfully</b></div><small>{file?.name}{preview.exportedAt?' · Exported '+new Date(preview.exportedAt).toLocaleString():''}</small><div className="v14-migration-counts">{Object.entries({Cards:preview.counts.cards,Purchases:preview.counts.purchases,'Unpaid purchases':preview.counts.unpaidPurchases,Installments:preview.counts.installments,Reconciliations:preview.counts.reconciliations,'Recurring expenses':preview.counts.recurringExpenses,'Savings goals':preview.counts.savingsGoals}).map(([label,value])=><span key={label}><b>{value}</b><small>{label}</small></span>)}</div><p>This replaces the current React tracker and syncs the imported data to your existing encrypted account. Your V14 data and backup remain unchanged.</p><button className="btn" type="button" disabled={busy||!ready} onClick={confirmImport}>Import and sync to my account</button></div>}
    <small className="v14-migration-footnote">The backup is decrypted locally using your paired device key. Its contents and encryption key are not sent to a third-party service.</small>
  </div></details>;
}

export default function TrackerDataNotice({ statusOnly = false, restoreOnly = false } = {}) {
  const { syncStatus, notice, requiresPairing, authStatus, user, previewV14Backup, importMigrationPayload } = useTracker();
  const ready = !!user && authStatus === 'authenticated' && !requiresPairing;
  const [title, description] = statusCopy[syncStatus] || statusCopy.synced;
  const Icon = syncStatus === 'synced' ? CheckCircle2 : syncStatus === 'offline' ? CloudOff : syncStatus === 'error' || syncStatus === 'conflict' ? AlertCircle : RefreshCw;
  const status = <div className={'tracker-sync-chip sync-'+syncStatus} role={requiresPairing?'alert':'status'}>{requiresPairing?<AlertCircle size={14}/>:<Icon size={14}/>}<span>{requiresPairing?'Connect this device securely':title}</span></div>;
  if (statusOnly) return status;
  if (restoreOnly) return <V14BackupImport ready={ready} previewV14Backup={previewV14Backup} importMigrationPayload={importMigrationPayload}/>;
  return <>{status}<V14BackupImport ready={ready} previewV14Backup={previewV14Backup} importMigrationPayload={importMigrationPayload}/></>;
}
