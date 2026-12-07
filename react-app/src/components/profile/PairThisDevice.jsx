import { useRef, useState } from 'react';
import { Camera, ShieldCheck } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

function loadScanner() {
  return new Promise((resolve,reject)=>{
    if(window.Html5Qrcode)return resolve(window.Html5Qrcode);
    const script=document.createElement('script');
    script.src='https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    script.async=true;
    script.onload=()=>window.Html5Qrcode?resolve(window.Html5Qrcode):reject(new Error('QR scanner failed to initialize.'));
    script.onerror=()=>reject(new Error('Could not load the QR scanner. Check your internet connection.'));
    document.head.appendChild(script);
  });
}

export default function PairThisDevice(){
 const {pairWithCode,user,authStatus}=useTracker();
 const [scanning,setScanning]=useState(false);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const scannerRef=useRef(null);const hostId='react-pair-qr-reader';
 const stop=async()=>{try{if(scannerRef.current){await scannerRef.current.stop();scannerRef.current.clear();}}catch{}scannerRef.current=null;setScanning(false);};
 const start=async()=>{
  if(!user||authStatus!=='authenticated'){setMessage('Sign in with the Google account that owns your V14 tracker first.');return;}
  setMessage('Starting camera…');setScanning(true);
  try{
   const Html5Qrcode=await loadScanner();const scanner=new Html5Qrcode(hostId,{verbose:false});scannerRef.current=scanner;
   const onDecoded=async decoded=>{
    if(busy)return;const code=String(decoded||'').trim().toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(code)){setMessage('This is not a V14 pairing QR. Scan the QR shown by V14 Profile.');return;}
    setBusy(true);setMessage('QR scanned. Connecting securely to V14…');await stop();
    try{await pairWithCode(code);setMessage('This React device is now paired with your existing V14 tracker.');}
    catch(error){setMessage(error.message||'Secure pairing failed.');}
    finally{setBusy(false);}
   };
   const config={fps:12,qrbox:{width:230,height:230},aspectRatio:1.0};
   try{await scanner.start({facingMode:'environment'},config,onDecoded,()=>{});}
   catch(rearError){const cameras=await Html5Qrcode.getCameras();const camera=cameras.find(item=>/back|rear|environment|wide/i.test(item.label||''))||cameras[0];if(!camera)throw rearError;await scanner.start(camera.id,config,onDecoded,()=>{});}
   setMessage('Camera ready. Scan the one-time QR code displayed on V14.');
  }catch(error){await stop();setMessage(error.message||'Could not start the camera. Check camera permission.');}
 };
 return <section className="profile-pair-inner"><div className="row" style={{justifyContent:'space-between',alignItems:'center'}}><div className="pair-device-heading"><b>Connect to existing V14</b><small className="sub">Pair this React browser with your trusted V14 device. Your cards and history will load automatically after pairing.</small></div><ShieldCheck size={21} color="#27945a"/></div><p className="sub">On V14, open Profile and choose “Pair another device (show QR)”. Then scan that QR here. Use the same Google account on both apps.</p>
  {!scanning?<button className="btn g pair-scan-button" type="button" onClick={start} disabled={busy||!user}><Camera size={16}/> Scan V14 pairing QR</button>:<><div id={hostId} className="pair-host-qr"/><button className="btn g" type="button" onClick={stop}>Cancel scan</button></>}
  {message&&<small className="pair-device-status" role="status">{message}</small>}
 </section>;
}
