import { useRef, useState } from 'react';
import { Camera, KeyRound } from 'lucide-react';
import { loadQrScannerLibrary } from '../../services/devicePairing.js';
import { useTracker } from '../../context/TrackerProvider.jsx';

export default function PairDevice() {
  const { pairWithCode, notice } = useTracker();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const scannerRef = useRef(null);
  const stopScanner = async () => {
    if (!scannerRef.current) return;
    try { await scannerRef.current.stop(); } catch {}
    try { scannerRef.current.clear(); } catch {}
    scannerRef.current = null;
  };
  const connect = async value => {
    if (busy) return;
    setBusy(true); setMessage('Connecting to your trusted device…');
    await stopScanner();
    try {
      await pairWithCode(value);
      setMessage('Device paired. Your existing encrypted tracker is now available.');
    } catch (error) {
      setMessage(error.message || 'Pairing failed. No cloud data was changed.');
      setBusy(false);
    }
  };
  const scan = async () => {
    setMessage('Starting camera…');
    try {
      const Html5Qrcode = await loadQrScannerLibrary();
      const scanner = new Html5Qrcode('v15-pair-qr-reader', { verbose: false });
      scannerRef.current = scanner;
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1 }, decoded => connect(decoded), () => {});
      setMessage('Camera ready. Scan the pairing QR shown on your V14 device.');
    } catch (error) {
      setMessage(error.message || 'Could not start the camera. You can enter the pairing code manually.');
    }
  };
  return <section className="pair-device-panel">
    <div className="pair-device-icon"><KeyRound size={22}/></div>
    <h2>Connect your existing tracker</h2>
    <p>This browser does not have the V14 device key yet. Open V14 on your trusted device, choose <b>Connect another device</b>, then scan its QR code here.</p>
    <div id="v15-pair-qr-reader" className="pair-device-reader"/>
    <button type="button" className="pair-device-scan" onClick={scan} disabled={busy}><Camera size={17}/> Scan V14 QR code</button>
    <label>Or enter the 32-character pairing code<input value={code} onChange={event=>setCode(event.target.value.toLowerCase())} maxLength={32} autoComplete="off" spellCheck="false" placeholder="Paste pairing code"/></label>
    <button type="button" className="pair-device-connect" disabled={busy||!/^[a-f0-9]{32}$/.test(code)} onClick={()=>connect(code)}>Connect this device</button>
    {(message||notice)&&<p className="pair-device-status" role="status">{message||notice}</p>}
    <small>Pairing transfers only the encryption key using a one-time ECDH exchange. Your tracker data stays encrypted in Supabase.</small>
  </section>;
}
