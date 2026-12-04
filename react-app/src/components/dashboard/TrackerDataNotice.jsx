import { useRef,useState } from 'react';
import { useTracker } from '../../context/TrackerProvider.jsx';
export default function TrackerDataNotice(){
 const {source,warning,importTransfer}=useTracker();
 const input=useRef(null);const [password,setPassword]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const imported=source==='imported-transfer';
 return <section className="tracker-data-notice">
  <div><b>{imported?'V14 data imported for preview':source==='legacy-guest-plaintext'?'Legacy guest data detected':'Connect your V14 data'}</b><p>{warning||'Import the password-protected migration package exported from your unlocked V14 tracker.'}</p></div>
  <div className="tracker-data-actions"><button type="button" onClick={()=>input.current?.click()} disabled={busy}>Choose encrypted transfer package</button><input ref={input} type="file" accept=".json,application/json" hidden onChange={async event=>{const file=event.target.files?.[0];if(!file)return;setMessage('Package selected: '+file.name);event.target.value='';}}/></div>
  <label className="tracker-transfer-password">Temporary transfer password<input type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter the password used during V14 export"/></label>
  <button type="button" className="tracker-transfer-import" disabled={busy||!password||!input.current?.files?.length} onClick={async()=>{const file=input.current.files[0];setBusy(true);setMessage('Decrypting locally…');try{const result=await importTransfer(file,password);setMessage('Imported '+result.cards.length+' cards, '+result.buys.length+' active purchases and '+result.inst.length+' installment plans.');setPassword('');input.current.value='';}catch(error){setMessage(error.message||'Could not import transfer package.');}finally{setBusy(false);}}}>{busy?'Decrypting…':'Decrypt and load into V15'}</button>
  {message&&<small role="status">{message}</small>}
  <small>Safe preview mode: import does not write to V14 storage, your encryption key, or Supabase.</small>
 </section>;
}
