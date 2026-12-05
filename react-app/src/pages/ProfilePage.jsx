import { useMemo, useRef, useState } from 'react';
import { Download, Upload, ShieldCheck, LogOut, ClipboardCheck, ChevronDown, Smartphone, ChartNoAxesCombined, ReceiptText, Archive } from 'lucide-react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, parseDate, statementFor, upcomingPayments } from '../services/trackerModel.js';
import PairAnotherDevice from '../components/profile/PairAnotherDevice.jsx';
import PairThisDevice from '../components/profile/PairThisDevice.jsx';
import TrackerDataNotice from '../components/dashboard/TrackerDataNotice.jsx';

export default function ProfilePage(){
 const {data,updateData,user,exportBackup,restoreBackup,inspectPreviousLocalPurchases,recoverPreviousLocalPurchases,signOut}=useTracker();
 const name=data.name||user?.user_metadata?.full_name||'';
 const [cardId,setCardId]=useState(data.cards[0]?.id||'');
 const [month,setMonth]=useState(new Date().toISOString().slice(0,7));
 const [actual,setActual]=useState('');
 const [checked,setChecked]=useState({});
 const [reconOpen,setReconOpen]=useState(false);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [recoveryItems,setRecoveryItems]=useState(null);
 const [recoveryMessage,setRecoveryMessage]=useState('');
 const [recoverySelected,setRecoverySelected]=useState({});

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
 const inspectRecovery=async()=>{setBusy(true);setRecoveryMessage('Checking preserved encrypted V15 cache…');try{const items=await inspectPreviousLocalPurchases();setRecoveryItems(items);setRecoverySelected({});setRecoveryMessage(items.length?'Found purchases in the preserved V15 cache that are not in the current tracker. Review them before recovering.':'No missing purchases were found in the preserved V15 cache.');}catch(error){console.error('[V15 recovery inspection failed]',error);setRecoveryItems(null);const detail=error?.message||error?.name||String(error)||'Unknown error';setRecoveryMessage('Inspection failed: '+detail);}finally{setBusy(false);}};
 const recoverSelected=async()=>{const ids=Object.keys(recoverySelected).filter(id=>recoverySelected[id]);if(!ids.length){setRecoveryMessage('Select at least one purchase to recover.');return;}setBusy(true);setRecoveryMessage('Recovering selected purchases…');try{const count=await recoverPreviousLocalPurchases(ids);setRecoveryMessage(count+' purchase(s) recovered into the current tracker and queued for encrypted sync.');setRecoveryItems(null);setRecoverySelected({});}catch(error){setRecoveryMessage(error.message||'Purchase recovery failed.');}finally{setBusy(false);}};
 const download=async()=>{setBusy(true);setMessage('Encrypting backup locally…');try{await exportBackup();setMessage('Encrypted backup downloaded. Keep it somewhere safe.');}catch(error){setMessage(error.message||'Backup export failed.');}finally{setBusy(false);}};
 const restore=async file=>{if(!file)return;const confirmed=window.confirm('Restore this backup? Your current tracker data will be replaced.');if(!confirmed){if(input.current)input.current.value='';return;}setBusy(true);setMessage('Decrypting and validating backup…');try{const result=await restoreBackup(file);setMessage('Backup restored: '+result.cards.length+' cards, '+result.buys.length+' active purchases and '+result.inst.length+' installment plans.');}catch(error){setMessage(error.message||'Backup restore failed.');}finally{setBusy(false);if(input.current)input.current.value='';}};
 return <main className="app profile-page">
  <header className="head"><div className="col" style={{gap:4}}><h1>Profile</h1><span className="sub">Your account, data and recovery tools</span></div></header>
  <section className="glass pad col profile-account-card">
   <div className="profile-account-row">
    <div className="av profile-avatar">{(name||user?.email||'A').trim().charAt(0).toUpperCase()}</div>
    <div className="profile-account-identity"><b>{user?.email||'Signed in'}</b><span className="sub">Google account · Encrypted cloud tracker</span><TrackerDataNotice statusOnly/></div>
    <ShieldCheck className="profile-account-shield" size={22} color="#27945a"/>
   </div>
  </section>
  <details className="glass pad col profile-accordion"><summary><span className="profile-accordion-title"><ChartNoAxesCombined size={19}/> Tracker summary</span><ChevronDown className="profile-chevron" size={19}/></summary><div className="profile-accordion-content"><div className="feature-grid"><div className="feature-stat"><small>Cards</small><b>{data.cards.length}</b></div><div className="feature-stat"><small>Active purchases</small><b>{data.buys.length}</b></div><div className="feature-stat"><small>Installment plans</small><b>{data.inst.length}</b></div><div className="feature-stat"><small>Archived purchases</small><b>{data.archiveBuys.length}</b></div></div><div className="row" style={{justifyContent:'space-between'}}><span className="sub">Next payment</span><b>{upcoming?upcoming.dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short'}):'None scheduled'}</b></div></div></details>
  <details className="glass pad col profile-accordion"><summary><span className="profile-accordion-title"><ReceiptText size={19}/> Statement reconciliation</span><ChevronDown className="profile-chevron" size={19}/></summary><div className="profile-accordion-content">
   <div className="row" style={{justifyContent:'space-between'}}><b>Compare statement balance</b><button className="btn g" type="button" onClick={()=>setReconOpen(v=>!v)}>{reconOpen?'Close':'Start reconciliation'}</button></div>
   <p className="sub">Compare your actual statement balance against tracked purchases for a card and statement month.</p>
   {reconOpen&&<><div className="two"><label className="fld">Card<select value={cardId} onChange={e=>{setCardId(e.target.value);setChecked({});}}>{data.cards.map(card=><option key={card.id} value={card.id}>{card.name}</option>)}</select></label><label className="fld">Statement month<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setChecked({});}}/></label></div><label className="fld">Actual statement balance (₱)<input type="number" min="0" step="0.01" value={actual} onChange={e=>setActual(e.target.value)} placeholder="Enter statement total"/></label><div className="feature-grid"><div className="feature-stat"><small>Actual statement</small><b>{formatPHP(actual)}</b></div><div className="feature-stat"><small>Logged transactions</small><b>{formatPHP(logged)}</b></div><div className="feature-stat"><small>Difference</small><b>{formatPHP((Number(actual)||0)-logged)}</b></div><div className="feature-stat"><small>Transactions</small><b>{candidates.length}</b></div></div><b>Tracked transactions</b>{candidates.map(buy=><label className="recon-item" key={buy.id}><input type="checkbox" checked={!!checked[buy.id]} onChange={e=>setChecked(value=>({...value,[buy.id]:e.target.checked}))}/><span><b>{buy.note||'Purchase'}</b><small>{buy.date} · {formatPHP(buy.amt)}</small></span></label>)}{!candidates.length&&<div className="empty">No logged transactions in this statement cycle.</div>}<button className="btn" disabled={!actual||!cardId} onClick={saveReconciliation}><ClipboardCheck size={16}/> Save reconciliation</button></>}
   {(data.reconciliations||[]).slice().reverse().map(item=><div className="profile-history-row" key={item.id}><span><b>{item.cardName} · {item.month}</b><small>Actual {formatPHP(item.actual)} · tracked {formatPHP(item.logged)}</small></span><b>{formatPHP(item.difference)}</b></div>)}
   {!(data.reconciliations||[]).length&&<small className="sub">No saved reconciliations yet.</small>}
  </div></details>
  <details className="glass pad col profile-accordion"><summary><span className="profile-accordion-title"><Archive size={19}/> Data backup & recovery</span><ChevronDown className="profile-chevron" size={19}/></summary><div className="profile-accordion-content">
   <p className="sub">Your backup is encrypted with this device's existing V14 key. It can be restored only on a device that has the matching key.</p>
   <button className="btn g profile-backup-action" type="button" onClick={download} disabled={busy}><Download size={16}/> Download encrypted backup</button>
   <button className="btn g profile-backup-action" type="button" onClick={()=>input.current?.click()} disabled={busy}><Upload size={16}/> Restore backup</button>
   <input ref={input} hidden type="file" accept=".json,application/json" onChange={e=>restore(e.target.files?.[0])}/>
   {message&&<small role="status">{message}</small>}
   <TrackerDataNotice restoreOnly/>
  </div></details>
  <details className="glass pad col profile-accordion"><summary><span className="profile-accordion-title"><Archive size={19}/> Recover previous V15 purchases</span><ChevronDown className="profile-chevron" size={19}/></summary><div className="profile-accordion-content">
   <p className="sub">Inspect the encrypted V15 cache preserved before re-pairing. This only previews purchases missing from the current tracker; nothing is imported until you select and confirm it.</p>
   <button className="btn g profile-backup-action" type="button" onClick={inspectRecovery} disabled={busy}>{busy?'Inspecting…':'Inspect preserved V15 cache'}</button>
   {recoveryMessage&&<small role="status" aria-live="polite">{recoveryMessage}</small>}
   {recoveryItems&&<><div className="col" style={{gap:8}}>{recoveryItems.length===0?<small>No additional purchases found.</small>:recoveryItems.map(item=><label className="recon-item" key={item.id}><input type="checkbox" checked={!!recoverySelected[item.id]} onChange={e=>setRecoverySelected(value=>({...value,[item.id]:e.target.checked}))}/><span><b>{item.note}</b><small>{item.date} · {data.cards.find(card=>card.id===item.card)?.name||item.card} · {item.bucket==='archiveBuys'?'Archived':'Active'}</small></span><b>{formatPHP(item.amount)}</b></label>)}</div>
    {recoveryItems.length>0&&<button className="btn" type="button" disabled={busy||!Object.values(recoverySelected).some(Boolean)} onClick={recoverSelected}>Recover selected purchases</button>}</>}
  </div></details>
  <details className="glass pad col profile-accordion"><summary><span className="profile-accordion-title"><Smartphone size={19}/> Device & security</span><ChevronDown className="profile-chevron" size={19}/></summary><div className="profile-accordion-content"><PairThisDevice/><PairAnotherDevice/></div></details>
  <button className="btn d profile-signout" type="button" onClick={signOut}><LogOut size={17}/> Sign out</button>
 </main>;
}
