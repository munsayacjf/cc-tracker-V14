import { useEffect, useRef, useState } from 'react';
import { loadQrGeneratorLibrary } from '../../services/devicePairing.js';
import { useTracker } from '../../context/TrackerProvider.jsx';

export default function PairAnotherDevice(){
 const {startPairing}=useTracker();
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [code,setCode]=useState('');
 const [message,setMessage]=useState('');
 const qrRef=useRef(null);
 const abortRef=useRef(null);

 useEffect(()=>{
  let active=true;
  if(open&&code&&qrRef.current){
   loadQrGeneratorLibrary().then(QRCode=>{
    if(!active||!qrRef.current)return;
    qrRef.current.innerHTML='';
    new QRCode(qrRef.current,{text:code,width:210,height:210,colorDark:'#111111',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
   }).catch(error=>setMessage(error.message));
  }
  return()=>{active=false;};
 },[open,code]);

 const close=()=>{
  abortRef.current?.abort();
  abortRef.current=null;
  setOpen(false);
  setBusy(false);
  setCode('');
  setMessage('');
 };

 const begin=async()=>{
  const controller=new AbortController();
  abortRef.current=controller;
  setOpen(true);setBusy(true);setMessage('Preparing secure pairing…');
  try{
   await startPairing(({code:nextCode,message:nextMessage})=>{
    if(controller.signal.aborted)return;
    setCode(nextCode||'');
    setMessage(nextMessage||'');
   },controller.signal);
  }catch(error){
   if(error.name!=='AbortError')setMessage(error.message||'Pairing could not be completed.');
  }finally{
   if(abortRef.current===controller){abortRef.current=null;setBusy(false);}
  }
 };

 return <section className="trusted-device-section col">
  <div className="col trusted-device-heading" style={{gap:5}}>
   <b>Trusted devices</b><small className="sub">Securely connect another browser or phone.</small>
  </div>
  <button className="btn g trusted-device-button" type="button" onClick={()=>open?close():begin()} disabled={busy&&!open}>
   {busy?'Waiting…':'Pair another device (show QR)'}
  </button>
  {open&&<div className="pair-host-panel">
   <div className="pair-host-qr" ref={qrRef}/>
   <p role="status">{message}</p>
   <small>Open V15 on the new device, sign in with the same Google account, then scan this one-time QR code. The existing cloud key will be securely shared with the new device.</small>
   <button className="btn g pair-close-button" type="button" onClick={close}>Close</button>
  </div>}
 </section>;
}
