import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, CloudOff, FileUp, RefreshCw, ShieldCheck } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { decryptV14MigrationPackage } from '../../services/migrationCrypto.js';

const statusCopy = {
  synced: ['Synced', 'Your encrypted tracker is up to date.'],
  pending: ['Saving changes', 'Your latest changes are being encrypted and synced.'],
  offline: ['Offline', 'Your encrypted local copy is retained. Sync will resume when you reconnect.'],
  error: ['Sync issue', 'Your encrypted local copy is retained. The cloud could not be updated.'],
  conflict: ['Sync conflict', 'A newer cloud version exists. Your local changes are preserved; syncing is paused.'],
};

function V14MigrationImport({ ready, importMigrationPayload }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState('');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inspect = async selected => {
    setFile(selected);
    setPreview(null);
    setError('');
    if (!selected) return;
    if (!password) {
      setError('Enter the temporary transfer password, then select the package again.');
      return;
    }
    setBusy(true);
    try {
      const result = await decryptV14MigrationPackage(selected, password);
      setPreview(result);
    } catch (issue) {
      setError(issue.message || 'Could not read this migration package.');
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
    if (!window.confirm('Replace the current React tracker with the V14 data?\n\n' + summary + '\n\nThis will sync the imported data to the signed-in encrypted account. Your V14 data will not be changed.')) return;
    setBusy(true);
    try {
      importMigrationPayload(preview.data);
      setPreview(null);
      setFile(null);
      setPassword('');
      if (fileRef.current) fileRef.current.value = '';
      setError('');
    } catch (issue) {
      setError(issue.message || 'Import could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="v14-migration-panel">
    <div className="v14-migration-heading"><span className="v14-migration-icon"><FileUp size={18}/></span><div><b>Bring your V14 tracker into React</b><p>Import your existing cards and financial history using a temporary password-protected package.</p></div></div>
    {!ready && <p className="v14-migration-help">Sign in and securely connect this device to your existing tracker before importing. No data will be uploaded until you confirm the import.</p>}
    <label className="fld">Temporary transfer password<input type="password" autoComplete="off" value={password} onChange={event=>{setPassword(event.target.value);setPreview(null);setError('');}} placeholder="Password created in V14" disabled={!ready||busy}/></label>
    <input ref={fileRef} className="v14-migration-file" type="file" accept="application/json,.json" disabled={!ready||busy} onChange={event=>inspect(event.target.files?.[0]||null)}/>
    <button className="btn g" type="button" disabled={!ready||busy||!password} onClick={()=>fileRef.current?.click()}>{busy?'Processing…':'Choose V14 migration package'}</button>
    {error&&<p className="v14-migration-error" role="alert">{error}</p>}
    {preview&&<div className="v14-migration-preview"><div className="v14-migration-preview-title"><ShieldCheck size={17}/><b>Package decrypted successfully</b></div><small>{file?.name}{preview.exportedAt?' · Exported '+new Date(preview.exportedAt).toLocaleString():''}</small><div className="v14-migration-counts">{Object.entries({Cards:preview.counts.cards,Purchases:preview.counts.purchases,'Unpaid purchases':preview.counts.unpaidPurchases,Installments:preview.counts.installments,Reconciliations:preview.counts.reconciliations,'Recurring expenses':preview.counts.recurringExpenses,'Savings goals':preview.counts.savingsGoals}).map(([label,value])=><span key={label}><b>{value}</b><small>{label}</small></span>)}</div><p>This replaces the current React tracker and syncs the imported data to your existing encrypted account. Your original V14 data remains unchanged.</p><button className="btn" type="button" disabled={busy||!ready} onClick={confirmImport}>Import and sync to my account</button></div>}
    <small className="v14-migration-footnote">The package is decrypted locally in this browser. The temporary password is not saved or sent to the server.</small>
  </section>;
}

export default function TrackerDataNotice() {
  const { syncStatus, notice, requiresPairing, authStatus, user, importMigrationPayload } = useTracker();
  if (requiresPairing || authStatus === 'pairing-required') {
    return <><section className="tracker-data-notice" role="alert"><b>Connect this device securely</b><p>{notice || 'This device does not have the existing V14 encryption key. No cloud data was changed.'}</p><small>Use the original trusted device to pair this browser. Do not reset the tracker or create a new account.</small></section><V14MigrationImport ready={false} importMigrationPayload={importMigrationPayload}/></>;
  }
  const [title, description] = statusCopy[syncStatus] || statusCopy.synced;
  const Icon = syncStatus === 'synced' ? CheckCircle2 : syncStatus === 'offline' ? CloudOff : syncStatus === 'error' || syncStatus === 'conflict' ? AlertCircle : RefreshCw;
  return <><section className={'tracker-data-notice sync-'+syncStatus} role="status"><Icon size={18}/><div><b>{title}</b><p>{notice || description}</p></div><Cloud size={17} aria-hidden="true"/></section><V14MigrationImport ready={!!user&&authStatus==='authenticated'} importMigrationPayload={importMigrationPayload}/></>;
}
