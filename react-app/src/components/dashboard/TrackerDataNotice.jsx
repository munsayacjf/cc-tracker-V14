import { useRef,useState } from 'react';
import { useTracker } from '../../context/TrackerProvider.jsx';
export default function TrackerDataNotice(){
 const {source,warning,importBackup,data}=useTracker();const input=useRef(null);const [message,setMessage]=useState('');
 const imported=source==='imported-backup';
 return <section className="tracker-data-notice">
  <div><b>{imported?'V14 backup loaded for preview':source==='legacy-guest-plaintext'?'Legacy guest data detected':'Connect your V14 data'}</b><p>{warning||'Your existing V14 browser data may be stored under a different site origin. Import a V14 backup to preview your real cards and transactions here.'}</p></div>
  <div className="tracker-data-actions"><button type="button" onClick={()=>input.current?.click()}>Import V14 backup</button><input ref={input} type="file" accept=".json,application/json" hidden onChange={async event=>{const file=event.target.files?.[0];if(!file)return;try{await importBackup(file);setMessage('Backup loaded. '+data.cards.length+' cards detected.')}catch(error){setMessage(error.message)}event.target.value='';}}/></div>
  {message&&<small role="status">{message}</small>}
  <small>Safe mode: this React preview does not write to or delete V14 data, encrypted browser records, or Supabase.</small>
 </section>;
}
