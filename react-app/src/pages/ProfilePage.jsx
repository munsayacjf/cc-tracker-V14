import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import TextArrowLink from '../components/ui/TextArrowLink.jsx';
import { Download, Upload, ShieldCheck, LogOut, ClipboardCheck, ChevronRight, Smartphone, ChartNoAxesCombined, ReceiptText, Archive, Pencil, Check, X, History, CreditCard, Wallet, CalendarDays } from 'lucide-react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, parseDate, statementFor, upcomingPayments } from '../services/trackerModel.js';
import PairAnotherDevice from '../components/profile/PairAnotherDevice.jsx';
import PairThisDevice from '../components/profile/PairThisDevice.jsx';
import TrackerDataNotice from '../components/dashboard/TrackerDataNotice.jsx';

export default function ProfilePage(){
 const {data,updateData,user,exportBackup,restoreBackup,signOut,syncStatus}=useTracker();
 const name=data.name||user?.user_metadata?.full_name||'';
 const [cardId,setCardId]=useState(data.cards[0]?.id||'');
 const [month,setMonth]=useState(new Date().toISOString().slice(0,7));
 const [actual,setActual]=useState('');
 const [checked,setChecked]=useState({});
 const [reconOpen,setReconOpen]=useState(false);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [editingName,setEditingName]=useState(false);
 const [nameDraft,setNameDraft]=useState(name);

 const input=useRef(null);
 const upcoming=useMemo(()=>upcomingPayments(data).slice(0,1)[0],[data]);
 const candidates=useMemo(()=>{
  const card=data.cards.find(item=>item.id===cardId);if(!card||!month)return[];
  return data.buys.filter(buy=>buy.card===cardId&&statementFor(card,parseDate(buy.date)).statement.toISOString().slice(0,7)===month);
 },[data,cardId,month]);
 const logged=candidates.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
 const saveReconciliation=()=>{
  const card=data.cards.find(item=>item.id===cardId);if(!card||actual==='')return;
  const verified=Object.keys(checked).filter(id=>checked[id]);
  const entry={id:'r'+Date.now(),card:cardId,cardName:card.name,month,actual:Number(actual),logged,difference:Number(actual)-logged,verified,date:new Date().toISOString()};
  updateData(previous=>({...previous,reconciliations:[...(previous.reconciliations||[]),entry]}));
  setReconOpen(false);setActual('');setChecked({});
 };
 const download=async()=>{setBusy(true);setMessage('Encrypting backup locally…');try{await exportBackup();setMessage('Encrypted backup downloaded. Keep it somewhere safe.');}catch(error){setMessage(error.message||'Backup export failed.');}finally{setBusy(false);}};
 const restore=async file=>{if(!file)return;const confirmed=window.confirm('Restore this backup? Your current tracker data will be replaced.');if(!confirmed){if(input.current)input.current.value='';return;}setBusy(true);setMessage('Decrypting and validating backup…');try{const result=await restoreBackup(file);setMessage('Backup restored: '+result.cards.length+' cards, '+result.buys.length+' active purchases and '+result.inst.length+' installment plans.');}catch(error){setMessage(error.message||'Backup restore failed.');}finally{setBusy(false);if(input.current)input.current.value='';}};
 return <main className="app profile-page">
  <header className="head"><div className="col" style={{gap:4}}><h1>Profile</h1><span className="sub">Manage your account and tracker settings</span></div></header>
  <section className="profile-account-header">
   <div className="profile-account-row"><div className="av profile-avatar">{(name||user?.email||'A').trim().charAt(0).toUpperCase()}</div><div className="profile-account-identity"><b>{name||'My account'}</b><span className="sub">{user?.email||'Signed in'}</span><TrackerDataNotice statusOnly/></div><ShieldCheck className="profile-account-shield" size={22} color="#27945a"/></div>
  </section>
  <section className="profile-settings-category profile-quick-access"><h2>Quick Access</h2>
   <Link className="profile-setting-link profile-quick-link" to="/payments" state={{openStatementHistory:true}}><span className="profile-setting-icon"><History size={19}/></span><span className="profile-setting-label">Statement History</span><ChevronRight className="profile-setting-chevron" size={18}/></Link>
   <Link className="profile-setting-link profile-quick-link" to="/cards"><span className="profile-setting-icon"><CreditCard size={19}/></span><span className="profile-setting-label">My Cards</span><ChevronRight className="profile-setting-chevron" size={18}/></Link>
   <Link className="profile-setting-link profile-quick-link" to="/payments"><span className="profile-setting-icon"><Wallet size={19}/></span><span className="profile-setting-label">Payments</span><ChevronRight className="profile-setting-chevron" size={18}/></Link>
   <Link className="profile-setting-link profile-quick-link" to="/analytics" state={{analyticsSection:"credit"}}><span className="profile-setting-icon"><ChartNoAxesCombined size={19}/></span><span className="profile-setting-label">Credit</span><ChevronRight className="profile-setting-chevron" size={18}/></Link>
   <Link className="profile-setting-link profile-quick-link" to="/analytics" state={{analyticsSection:"planning"}}><span className="profile-setting-icon"><CalendarDays size={19}/></span><span className="profile-setting-label">Planning</span><ChevronRight className="profile-setting-chevron" size={18}/></Link>
  </section>
  <section className="profile-settings-category"><h2>General</h2>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><ChartNoAxesCombined size={19}/></span><span className="profile-setting-label">Tracker summary</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><div className="feature-grid"><div className="feature-stat"><small>Cards</small><b>{data.cards.length}</b></div><div className="feature-stat"><small>Active purchases</small><b>{data.buys.length}</b></div><div className="feature-stat"><small>Installment plans</small><b>{data.inst.length}</b></div><div className="feature-stat"><small>Archived purchases</small><b>{data.archiveBuys.length}</b></div></div><div className="row" style={{justifyContent:'space-between'}}><span className="sub">Next payment</span><b>{upcoming?upcoming.dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short'}):'None scheduled'}</b></div></div></details>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><ReceiptText size={19}/></span><span className="profile-setting-label">Payment forecast</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><p className="sub">Review upcoming commitments and projected payments.</p><Link className="profile-setting-link" to="/payments" state={{openForecast:true}}>View payments <span>→</span></Link></div></details>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><Archive size={19}/></span><span className="profile-setting-label">Completed payments archive</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><p className="sub">Review purchases and installment plans you have already completed.</p><Link className="profile-setting-link" to="/payments" state={{openArchive:true}}>Open payment history <span>→</span></Link><small className="sub">{data.archiveBuys.length} archived purchases · {data.archiveInst.length} completed plans</small></div></details>
  </section>
  <section className="profile-settings-category"><h2>Account Settings</h2>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><ShieldCheck size={19}/></span><span className="profile-setting-label">Account & sync status</span><ChevronRight className="profile-setting-chevron" size={18}/></summary>
    <div className="profile-setting-content"><div className="profile-account-settings">
     <div className="profile-name-row"><div><small className="sub">Display name</small>{editingName?<input className="profile-name-input" value={nameDraft} maxLength={60} onChange={e=>setNameDraft(e.target.value)} autoFocus/>:<b>{name||'Add your name'}</b>}</div>{editingName?<div className="profile-name-actions"><button type="button" aria-label="Save name" onClick={()=>{updateData(previous=>({...previous,name:nameDraft.trim()}));setEditingName(false);}}><Check size={17}/></button><button type="button" aria-label="Cancel editing name" onClick={()=>{setNameDraft(name);setEditingName(false);}}><X size={17}/></button></div>:<button className="profile-edit-name" type="button" onClick={()=>{setNameDraft(name);setEditingName(true);}}><Pencil size={15}/> Edit name</button>}</div>
     <div className="profile-account-detail"><small className="sub">Email</small><b>{user?.email||'Not signed in'}</b></div>
     <div className="profile-account-detail"><small className="sub">Sync status</small><span className={`profile-sync-status ${syncStatus||'synced'}`}>{({synced:'Synced',syncing:'Syncing…',pending:'Saving…',offline:'Offline',error:'Sync issue',conflict:'Conflict'})[syncStatus]||'Synced'}</span></div>
    </div></div>
   </details>
  </section>
  <section className="profile-settings-category"><h2>App Settings</h2>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><Smartphone size={19}/></span><span className="profile-setting-label">Device & security</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><PairThisDevice/><PairAnotherDevice/></div></details>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><ClipboardCheck size={19}/></span><span className="profile-setting-label">Statement reconciliation</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><div className="row" style={{justifyContent:'space-between',alignItems:'center'}}><b>Compare statement balance</b><TextArrowLink as="button" label={reconOpen?'Close':'Start'} onClick={()=>setReconOpen(v=>!v)}/></div><p className="sub">Compare your actual statement balance against tracked purchases for a card and statement month.</p>
    {reconOpen&&<><div className="two"><label className="fld">Card<select value={cardId} onChange={e=>{setCardId(e.target.value);setChecked({});}}>{data.cards.map(card=><option key={card.id} value={card.id}>{card.name}</option>)}</select></label><label className="fld">Statement month<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setChecked({});}}/></label></div><label className="fld">Actual statement balance (₱)<input type="number" min="0" step="0.01" value={actual} onChange={e=>setActual(e.target.value)} placeholder="Enter statement total"/></label><div className="feature-grid"><div className="feature-stat"><small>Actual statement</small><b>{formatPHP(actual)}</b></div><div className="feature-stat"><small>Logged transactions</small><b>{formatPHP(logged)}</b></div><div className="feature-stat"><small>Difference</small><b>{formatPHP((Number(actual)||0)-logged)}</b></div><div className="feature-stat"><small>Transactions</small><b>{candidates.length}</b></div></div><b>Tracked transactions</b>{candidates.map(buy=><label className="recon-item" key={buy.id}><input type="checkbox" checked={!!checked[buy.id]} onChange={e=>setChecked(value=>({...value,[buy.id]:e.target.checked}))}/><span><b>{buy.note||'Purchase'}</b><small>{buy.date} · {formatPHP(buy.amt)}</small></span></label>)}{!candidates.length&&<div className="empty">No logged transactions in this statement cycle.</div>}<button className="btn reconciliation-save-button" type="button" disabled={actual===''||!cardId} onClick={saveReconciliation}><ClipboardCheck size={17}/> Save reconciliation</button></>}
    {(data.reconciliations||[]).slice().reverse().map(item=><div className="profile-history-row" key={item.id}><span><b>{item.cardName} · {item.month}</b><small>Actual {formatPHP(item.actual)} · tracked {formatPHP(item.logged)}</small></span><b>{formatPHP(item.difference)}</b></div>)}{!(data.reconciliations||[]).length&&<small className="sub">No saved reconciliations yet.</small>}
   </div></details>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><Archive size={19}/></span><span className="profile-setting-label">Data backup & recovery</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><p className="sub">Your backup is encrypted with this device's existing V14 key. It can be restored only on a device that has the matching key.</p><button className="btn g profile-backup-action" type="button" onClick={download} disabled={busy}><Download size={16}/> Download encrypted backup</button><button className="btn g profile-backup-action" type="button" onClick={()=>input.current?.click()} disabled={busy}><Upload size={16}/> Restore backup</button><input ref={input} hidden type="file" accept=".json,application/json" onChange={e=>restore(e.target.files?.[0])}/>{message&&<small role="status">{message}</small>}<TrackerDataNotice restoreOnly/></div></details>

  </section>
  <section className="profile-settings-category"><h2>Support</h2>
   <details className="profile-setting-item"><summary><span className="profile-setting-icon"><ShieldCheck size={19}/></span><span className="profile-setting-label">Help & FAQ</span><ChevronRight className="profile-setting-chevron" size={18}/></summary><div className="profile-setting-content"><div className="profile-help-item"><b>How do I sync another device?</b><span className="sub">Open Device & Security, start pairing on the trusted device, then scan its one-time QR code on the new device.</span></div><div className="profile-help-item"><b>How do I protect my tracker data?</b><span className="sub">Download an encrypted backup regularly and keep it somewhere secure. Restoring replaces the current tracker data.</span></div><div className="profile-help-item"><b>What does reconciliation compare?</b><span className="sub">It compares the actual statement balance you enter with purchases recorded for the selected card and statement month.</span></div></div></details>
   <a className="profile-setting-link profile-support-link" href={`${import.meta.env.BASE_URL}terms.html`} target="_blank" rel="noreferrer"><span className="profile-setting-icon"><ShieldCheck size={19}/></span><span className="profile-setting-label">Terms & Privacy Policy</span><span className="profile-setting-chevron">›</span></a>
   <div className="profile-about-row"><span>Card Calendar</span><span>Version 1.0.0</span></div>
  </section>
  <button className="btn d profile-signout" type="button" onClick={signOut}><LogOut size={17}/> Sign out</button>
 </main>;
}
