const FRESH_MODE=new URLSearchParams(location.search).get('fresh')==='1';
const STORAGE_BASE='cardcalendar.v1'+(FRESH_MODE?'.fresh':'');
let KEY=STORAGE_BASE+'.guest';
const MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const SUPABASE_URL='https://mmtprogptncshnvojugb.supabase.co', SUPABASE_KEY='sb_publishable_yv-2MeHVPZubGiviOnCDEw_ovPzvQnm';
const cloudClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let cloudUser=null,cloudReady=false,cloudBusy=false,cloudTimer=null;
let cloudSyncTimer=null,cloudSyncChannel=null,lastCloudUpdatedAt=null,localEditVersion=0,lastSyncedEditVersion=0,cloudSaveQueued=false;
let cloudConflict=false,cloudSyncState="synced";
let lastToastSyncState=null,toastTimer=null;
function setCloudSyncState(state){
  const previous=cloudSyncState;
  cloudSyncState=state;
  updateSyncStatus();
  if(previous!==state)showSyncToast(state,previous);
}
function showSyncToast(state,previous){
  const messages={
    offline:{icon:"⌁",title:"You're offline",body:"Changes are saved securely on this device.",tone:"neutral",duration:4200},
    error:{icon:"!",title:"Sync issue",body:"Your encrypted local copy is safe. We'll try again.",tone:"warning",duration:5200},
    conflict:{icon:"!",title:"Sync conflict",body:"Your local edits are kept. Review is needed before syncing.",tone:"warning",duration:0},
    synced:{icon:"✓",title:"All changes synced",body:"Your tracker is up to date.",tone:"success",duration:2400}
  };
  const config=messages[state];
  if(!config||!cloudUser||!cloudReady)return;
  if(state==="synced"&&!["syncing","pending","offline","error"].includes(previous))return;
  let host=document.getElementById("cc-sync-toasts");
  if(!host){host=document.createElement("div");host.id="cc-sync-toasts";host.setAttribute("aria-live","polite");host.setAttribute("aria-atomic","true");document.body.appendChild(host);}
  host.innerHTML="";
  const toast=document.createElement("div");
  toast.className="cc-sync-toast "+config.tone;
  toast.innerHTML='<span class="cc-sync-toast-icon" aria-hidden="true">'+config.icon+'</span><span class="cc-sync-toast-copy"><b>'+config.title+'</b><small>'+config.body+'</small></span><button type="button" class="cc-sync-toast-close" aria-label="Dismiss notification">×</button>';
  host.appendChild(toast);
  requestAnimationFrame(()=>toast.classList.add("visible"));
  const dismiss=()=>{toast.classList.remove("visible");setTimeout(()=>toast.remove(),220);};
  toast.querySelector(".cc-sync-toast-close").addEventListener("click",dismiss);
  clearTimeout(toastTimer);
  if(config.duration)toastTimer=setTimeout(dismiss,config.duration);
}
function syncIndicatorMarkup(){
  const states={
    synced:{icon:"✓",label:"Synced"},
    pending:{icon:"↻",label:"Saving"},
    syncing:{icon:"↻",label:"Syncing"},
    offline:{icon:"⌁",label:"Offline"},
    error:{icon:"!",label:"Sync issue"},
    conflict:{icon:"!",label:"Conflict"}
  };
  const item=states[cloudSyncState]||states.synced;
  return cloudUser&&cloudReady?'<span id="cc-sync-indicator" class="sync-indicator '+cloudSyncState+'" role="status" aria-live="polite" title="'+item.label+'"><span class="sync-indicator-icon" aria-hidden="true">'+item.icon+'</span><span class="sync-indicator-label">'+item.label+'</span></span>':"";
}
function updateSyncStatus(){
  const el=document.getElementById("cc-sync-indicator");
  if(el){el.outerHTML=syncIndicatorMarkup()||'<span id="cc-sync-indicator" hidden></span>';}
}

function setAccountStorageScope(userId){
  KEY=STORAGE_BASE+(userId?'.user.'+userId:'.guest');
}

function resetTrackerForAccount(user){
  S.cards=[];
  S.buys=[];
  S.inst=[];
  S.archiveBuys=[];
  S.archiveInst=[];
  S.reconciliations=[];
  S.categories=DEFAULT_CATEGORIES.slice();
  S.customCategories=[];
  S.recurringExpenses=[];
  S.savingsGoals=[];
  S.monthlyIncome=0;
  S.name=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.user_metadata?.given_name||'';
  S.backupLast=null;
  S.reconCard=null;
  S.reconDate='';
  S.reconTotal='';
  S.reconCsv=[];
  S.reconChecks={};
  S.upcomingPaymentsMonths={};
  S.upcomingPaymentsCards={};
  saveLocalOnly();
}
// ─────────────────────────────────────────────────────────────
// SUPABASE AUTHENTICATION AND CLOUD SYNC
// ─────────────────────────────────────────────────────────────
let authStep='google';

function authNotice(title,message,tone='success'){
  const modal=document.getElementById('auth-feedback');
  if(!modal)return;
  document.getElementById('auth-feedback-title').textContent=title;
  document.getElementById('auth-feedback-message').textContent=message;
  document.getElementById('auth-feedback-icon').textContent=tone==='error'?'!':'✓';
  modal.dataset.tone=tone;
  modal.hidden=false;
}

function authMsg(msg){
  const status=document.getElementById('auth-status');
  if(status)status.textContent=msg||'';
  if(!msg)return;
  const progress=/loading|checking|redirecting|signing in|creating account/i.test(msg);
  if(!progress && msg!=='Log in or create an account.'){
    authNotice(/failed|error|invalid|enter |password|not found|expired/i.test(msg)?'Something went wrong':'Notice',msg,/failed|error|invalid|enter |password|not found|expired/i.test(msg)?'error':'success');
  }
}

function setAuthStep(){
  authStep='google';
  const cover=document.getElementById('auth-cover');
  if(cover)cover.dataset.step='google';
  const title=document.getElementById('auth-title');
  const description=document.getElementById('auth-description');
  if(title)title.innerHTML='The Tracker for<br>Your Digital Life';
  if(description)description.textContent='Sign in to access your personal cloud tracker.';
}

function closeAuthNotice(){
  const modal=document.getElementById('auth-feedback');
  if(modal)modal.hidden=true;
}

function showAuth(show){
  const el=document.getElementById('auth-cover');
  if(el)el.style.display=show?'flex':'none'
}
function trackerPayload(){
  return {
    cards:S.cards.map(c=>({...c,template:c.template||"7",customColor:c.customColor||null,cardholder:c.cardholder||""})),
    buys:S.buys,
    inst:S.inst,
    archiveBuys:S.archiveBuys,
    archiveInst:S.archiveInst,
    reconciliations:S.reconciliations||[],categories:S.categories||DEFAULT_CATEGORIES,customCategories:S.customCategories||[],
    recurringExpenses:S.recurringExpenses||[],savingsGoals:S.savingsGoals||[],monthlyIncome:Number(S.monthlyIncome)||0,
    name:S.name||''
  }
}
let activeDataKey=null;
let activeRecoveryKey=null;
let encryptionReady=false;
let pendingCloudUser=null;
let pendingCloudRecord=null;
let pendingLegacyPayload=null;
let localSaveTimer=null;

const DEVICE_KEY_DB="cc-tracker-device-keys";
function openDeviceKeyDb(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DEVICE_KEY_DB,1);
    request.onupgradeneeded=()=>request.result.createObjectStore("keys");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function getRememberedDeviceKeyRecord(userId){
  try{
    const db=await openDeviceKeyDb();
    return await new Promise((resolve,reject)=>{
      const request=db.transaction("keys","readonly").objectStore("keys").get(userId);
      request.onsuccess=()=>{db.close();resolve(request.result||null);};
      request.onerror=()=>{db.close();reject(request.error);};
    });
  }catch(error){console.warn("Device key lookup unavailable",error);return null;}
}
async function getRememberedDeviceKey(userId){
  const record=await getRememberedDeviceKeyRecord(userId);
  return record?.key||null;
}
async function rememberDeviceKey(userId,key){
  try{
    const db=await openDeviceKeyDb();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("keys","readwrite");
      tx.objectStore("keys").put({key,savedAt:Date.now()},userId);
      tx.oncomplete=resolve;
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
    db.close();
    return true;
  }catch(error){console.warn("Could not remember this device key",error);return false;}
}
async function forgetDeviceKey(userId){
  try{
    const db=await openDeviceKeyDb();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("keys","readwrite");
      tx.objectStore("keys").delete(userId);
      tx.oncomplete=resolve;
      tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }catch(error){console.warn("Could not clear device key",error);}
}

const PAIR_MODE=new URLSearchParams(location.search).get("pair")==="1";
function bytesToHex(bytes){return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
async function derivePairWrappingKey(privateKey,publicKey){
  const secret=await crypto.subtle.deriveBits({name:"ECDH",public:publicKey},privateKey,256);
  return crypto.subtle.importKey("raw",secret,{name:"HKDF"},false,["deriveKey"]);
}
async function makePairAesKey(hkdfKey,context){
  return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:encoder.encode("cc-tracker-pair-v1"),info:encoder.encode(context)},hkdfKey,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function createPairingRequest(user,pairCode){
  const code=String(pairCode||"").trim().toLowerCase();
  if(!/^[a-f0-9]{32}$/.test(code))throw new Error("Invalid pairing QR code.");
  const keys=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);
  const publicBytes=await crypto.subtle.exportKey("raw",keys.publicKey);
  const expiresAt=new Date(Date.now()+10*60*1000).toISOString();
  if(!await rememberDeviceKey("pair.pending."+code,keys.privateKey))throw new Error("Could not securely save the temporary pairing key on this device.");
  const {error}=await cloudClient.from("cc_device_pairings").insert({pair_code:code,user_id:user.id,target_public_key:bytesToBase64(new Uint8Array(publicBytes)),expires_at:expiresAt});
  if(error){await forgetDeviceKey("pair.pending."+code);throw error;}
  return code;
}
function loadPairingLibrary(src,globalName){
  return new Promise((resolve,reject)=>{
    if(window[globalName]){resolve(window[globalName]);return;}
    const script=document.createElement("script");script.src=src;script.async=true;
    script.onload=()=>window[globalName]?resolve(window[globalName]):reject(new Error("QR utility did not initialize."));
    script.onerror=()=>reject(new Error("Could not load the QR utility. Check your internet connection."));
    document.head.appendChild(script);
  });
}
async function renderPairingQr(button,code){
  let panel=document.getElementById("pairing-qr-panel");
  if(!panel){panel=document.createElement("div");panel.id="pairing-qr-panel";panel.style.cssText="margin:14px auto;padding:18px;border:1px solid var(--line,#ddd);border-radius:18px;background:var(--card,#fff);text-align:center;max-width:340px;color:var(--text,#222)";button.insertAdjacentElement("afterend",panel);}
  panel.innerHTML='<div style="font-weight:700;margin-bottom:8px">Scan this QR with your other device</div><div id="pairing-qr-image" style="display:flex;justify-content:center;background:#fff;padding:12px;border-radius:12px;min-height:210px;align-items:center">Loading QR…</div><div style="font-size:12px;opacity:.75;margin-top:8px">One-time pairing · expires in 10 minutes</div><div id="pairing-host-status" style="font-size:13px;margin-top:8px">Waiting for your other device to scan…</div>';
  await loadPairingLibrary("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js","QRCode");
  const target=document.getElementById("pairing-qr-image");target.innerHTML="";
  new QRCode(target,{text:code,width:210,height:210,colorDark:"#111111",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
}
async function scanDevicePairingQr(user,button){
  let modal=document.getElementById("pairing-scan-modal");
  if(!modal){
    modal=document.createElement("div");modal.id="pairing-scan-modal";
    modal.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(15,18,24,.58);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);display:flex;align-items:center;justify-content:center;padding:20px";
    modal.innerHTML='<section style="width:min(420px,100%);background:var(--card,#fff);color:var(--text,#1c1c1e);border:1px solid rgba(120,120,128,.18);border-radius:28px;padding:24px 20px 18px;box-shadow:0 24px 80px rgba(0,0,0,.2);text-align:center"><div style="width:42px;height:42px;border-radius:50%;background:rgba(0,122,255,.1);color:#007aff;display:grid;place-items:center;margin:0 auto 14px;font-size:21px">⌗</div><h2 style="font-size:22px;letter-spacing:-.5px;margin:0 0 7px;font-weight:700">Scan QR code</h2><p style="font-size:14px;line-height:1.45;color:var(--muted,#86868b);margin:0 auto 18px;max-width:290px">Scan the QR code displayed on your trusted device to connect this device securely.</p><div id="pair-qr-reader" style="width:100%;min-height:250px;overflow:hidden;border-radius:20px;background:#111"></div><div id="pair-scan-status" style="font-size:13px;color:var(--muted,#86868b);margin:14px 0 4px">Starting camera…</div><button id="pair-scan-close" type="button" style="width:100%;margin-top:14px;padding:13px 16px;border:0;border-radius:14px;background:rgba(120,120,128,.12);color:var(--text,#1c1c1e);font-size:16px;font-weight:600">Cancel</button></section>';
    document.body.appendChild(modal);
  }
  modal.style.display="flex";
  let scanner=null,finished=false;
  const close=async()=>{if(finished)return;finished=true;try{if(scanner)await scanner.stop();}catch(e){}try{if(scanner)scanner.clear();}catch(e){}modal.style.display="none";button.disabled=false;};
  const submit=async(raw)=>{
    if(finished)return;
    const code=String(raw||"").trim().toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(code)){const status=document.getElementById("pair-scan-status");if(status)status.textContent="That QR code isn't a valid pairing code. Try again.";return;}
    finished=true;try{if(scanner)await scanner.stop();}catch(e){}try{if(scanner)scanner.clear();}catch(e){}
    modal.style.display="none";
    try{
      await createPairingRequest(user,code);
      await waitForPairingCompletion(user,button);
    }catch(error){button.disabled=false;authMsg("Pairing failed: "+(error.message||error));}
  };
  document.getElementById("pair-scan-close").onclick=close;
  try{
    await loadPairingLibrary("https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js","Html5Qrcode");
    scanner=new Html5Qrcode("pair-qr-reader",{verbose:false});
    const config={fps:12,qrbox:{width:230,height:230},aspectRatio:1.0};
    try{
      await scanner.start({facingMode:"environment"},config,decoded=>submit(decoded),()=>{});
    }catch(rearError){
      const cameras=await Html5Qrcode.getCameras();
      const isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const rearCamera=(isMobile?cameras.find(camera=>/back|rear|environment|wide/i.test(camera.label||"")):null)||cameras[0];
      if(!rearCamera)throw rearError;
      await scanner.start(rearCamera.id,config,decoded=>submit(decoded),()=>{});
    }
    const video=document.querySelector("#pair-qr-reader video");
    if(video){video.style.transform="none";video.style.webkitTransform="none";video.setAttribute("playsinline","true");}
    const status=document.getElementById("pair-scan-status");if(status)status.textContent="Camera ready · scan the QR on your other device";
  }catch(error){
    const status=document.getElementById("pair-scan-status");if(status)status.textContent="Unable to start the camera. Check camera permission and try again.";
    console.warn("Rear camera scanner unavailable",error);
  }
}
async function startDevicePairing(button){
  button.disabled=true;
  const code=bytesToHex(randomBytes(16));
  try{
    await renderPairingQr(button,code);
    const status=document.getElementById("pairing-host-status");
    for(let attempt=0;attempt<180;attempt++){
      await new Promise(resolve=>setTimeout(resolve,3000));
      const {data:pair,error}=await cloudClient.from("cc_device_pairings").select("pair_code,target_public_key,expires_at,completed_at").eq("pair_code",code).eq("user_id",cloudUser.id).maybeSingle();
      if(error)throw error;
      if(pair){
        if(Date.parse(pair.expires_at)<=Date.now())throw new Error("Pairing QR expired. Generate a new one.");
        if(pair.target_public_key){
          if(status)status.textContent="Device connected. Approving securely…";
          const message=await approveDevicePairing(code);
          if(status)status.textContent=message;
          authNotice("Pairing complete",message,"success");
          button.disabled=false;button.textContent="Pair another device (show QR)";
          return;
        }
      }
      if(status)status.textContent="Waiting for your other device to scan…";
    }
    throw new Error("Pairing request timed out. Generate a new QR code.");
  }catch(error){
    const status=document.getElementById("pairing-host-status");if(status)status.textContent=error.message||String(error);
    authNotice("Pairing not completed",error.message||String(error),"error");
    button.disabled=false;
  }
}
async function approveDevicePairing(pairCode){
  const code=String(pairCode||"").trim().toLowerCase();
  if(!/^[a-f0-9]{32}$/.test(code))throw new Error("Enter the full 32-character pairing code shown on the new device.");
  const {data:pair,error:readError}=await cloudClient.from("cc_device_pairings").select("*").eq("pair_code",code).eq("user_id",cloudUser.id).maybeSingle();
  if(readError)throw readError;
  if(!pair)throw new Error("Pairing request not found for this Google account.");
  if(pair.completed_at)throw new Error("This pairing code has already been used.");
  if(Date.parse(pair.expires_at)<=Date.now())throw new Error("This pairing code has expired. Generate a new QR code on the trusted device.");
  if(!activeDataKey||!cloudReady)throw new Error("Unlock the tracker on this Mac before pairing.");
  await cloudSaveNow();
  const targetPublic=await crypto.subtle.importKey("raw",base64ToBytes(pair.target_public_key),{name:"ECDH",namedCurve:"P-256"},false,[]);
  const sourceKeys=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);
  const hkdf=await derivePairWrappingKey(sourceKeys.privateKey,targetPublic);
  const wrapKey=await makePairAesKey(hkdf,code);
  const extractableKey=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
  const raw=new Uint8Array(await crypto.subtle.exportKey("raw",extractableKey));
  const newLocalKey=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt","decrypt"]);
  const wrapIv=randomBytes(12);
  const wrapped=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:wrapIv},wrapKey,raw));
  raw.fill(0);
  const sourcePublic=await crypto.subtle.exportKey("raw",sourceKeys.publicKey);
  const salt=bytesToBase64(randomBytes(16));
  const encrypted=await encryptObject(trackerPayload(),newLocalKey);
  const envelope={__ccEncrypted:true,version:ENCRYPTION_VERSION,keyMode:"device",kdf:"AES-256-GCM",salt,iv:encrypted.iv,ciphertext:encrypted.ciphertext};
  const oldKey=activeDataKey,backupId=cloudUser.id+".pre-pair";
  if(!await rememberDeviceKey(backupId,oldKey))throw new Error("Could not preserve the current device key before rotation.");
  if(!await rememberDeviceKey(cloudUser.id,newLocalKey))throw new Error("Could not save the new shared key locally.");
  let cloudRotated=false;
  try{
    const {error:writeError}=await cloudClient.from("cc_tracker_data").upsert({user_id:cloudUser.id,data:envelope},{onConflict:"user_id"});
    if(writeError)throw writeError;
    cloudRotated=true;
    activeDataKey=newLocalKey;activeEnvelopeSalt=salt;
    const {error:pairError}=await cloudClient.from("cc_device_pairings").update({source_public_key:bytesToBase64(new Uint8Array(sourcePublic)),wrapped_key:JSON.stringify({iv:bytesToBase64(wrapIv),ciphertext:bytesToBase64(wrapped)}),completed_at:new Date().toISOString()}).eq("pair_code",code).eq("user_id",cloudUser.id).is("completed_at",null);
    if(pairError)throw pairError;
    await forgetDeviceKey(backupId);
    return "Device paired. The shared encryption key is now active.";
  }catch(error){
    if(!cloudRotated){await rememberDeviceKey(cloudUser.id,oldKey);activeDataKey=oldKey;}
    else console.error("Cloud key rotated; keep the new key and pre-pair backup until pairing notification is retried.");
    throw error;
  }
}
async function completeDevicePairing(user){
  const {data:rows,error}=await cloudClient.from("cc_device_pairings").select("*").eq("user_id",user.id).not("completed_at","is",null).order("completed_at",{ascending:false}).limit(5);
  if(error)throw error;
  for(const pair of rows||[]){
    const privateKey=await getRememberedDeviceKey("pair.pending."+pair.pair_code);
    if(!privateKey||Date.parse(pair.expires_at)<=Date.now())continue;
    const sourcePublic=await crypto.subtle.importKey("raw",base64ToBytes(pair.source_public_key),{name:"ECDH",namedCurve:"P-256"},false,[]);
    const hkdf=await derivePairWrappingKey(privateKey,sourcePublic);
    const wrapKey=await makePairAesKey(hkdf,pair.pair_code);
    const wrapped=JSON.parse(pair.wrapped_key);
    const raw=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:base64ToBytes(wrapped.iv)},wrapKey,base64ToBytes(wrapped.ciphertext)));
    const sharedKey=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt","decrypt"]);raw.fill(0);
    const {data:cloud,error:cloudError}=await cloudClient.from("cc_tracker_data").select("data").eq("user_id",user.id).single();
    if(cloudError)throw cloudError;
    const payload=await decryptObject(cloud.data,sharedKey);
    if(!await rememberDeviceKey(user.id,sharedKey))throw new Error("Could not save the shared key securely on this iPhone.");
    await forgetDeviceKey("pair.pending."+pair.pair_code);
    cloudUser=user;activeDataKey=sharedKey;activeEnvelopeSalt=cloud.data.salt;activeRecoveryEnvelope=null;
    setAccountStorageScope(user.id);hydratePayload(payload);encryptionReady=true;cloudReady=true;startCloudSync();showAuth(false);render();
    authNotice("Device paired","This device can now decrypt your encrypted tracker.","success");
    return true;
  }
  return false;
}
async function waitForPairingCompletion(user,button){
  button.textContent="Waiting for your other device to approve…";
  for(let attempt=0;attempt<180;attempt++){
    await new Promise(resolve=>setTimeout(resolve,3000));
    try{if(await completeDevicePairing(user))return;}
    catch(error){console.warn("Pairing check failed",error);}
    if(!cloudUser&&attempt>0)return;
  }
  button.disabled=false;button.textContent="Pairing timed out — create a new code";
  authMsg("Pairing request expired or was not approved. Create a new code and try again.");
}
function offerPairingRequest(user){
  const status=document.getElementById("auth-status");
  if(!status||document.getElementById("pair-this-device"))return;
  const button=document.createElement("button");button.id="pair-this-device";button.type="button";button.className="auth-primary";button.textContent="Connect to an existing device (scan QR)";
  button.onclick=async()=>{button.disabled=true;await scanDevicePairingQr(user,button);};
  status.insertAdjacentElement("afterend",button);
}



const ENCRYPTION_VERSION=1;
const PBKDF2_ITERATIONS=600000;
const encoder=new TextEncoder();
const decoder=new TextDecoder();

function bytesToBase64(bytes){
  let binary="";
  bytes.forEach(byte=>binary+=String.fromCharCode(byte));
  return btoa(binary);
}
function base64ToBytes(value){
  const binary=atob(value);
  return Uint8Array.from(binary,char=>char.charCodeAt(0));
}
function randomBytes(length){
  return crypto.getRandomValues(new Uint8Array(length));
}
async function encryptObject(value,key){
  const iv=randomBytes(12);
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,encoder.encode(JSON.stringify(value)));
  return {iv:bytesToBase64(iv),ciphertext:bytesToBase64(new Uint8Array(encrypted))};
}
async function decryptObject(record,key){
  const decrypted=await crypto.subtle.decrypt(
    {name:"AES-GCM",iv:base64ToBytes(record.iv)},
    key,base64ToBytes(record.ciphertext)
  );
  return JSON.parse(decoder.decode(decrypted));
}
function purgePlaintextLocalData(){
  [KEY,KEY+".name",KEY+".buys",KEY+".inst",KEY+".archiveBuys",KEY+".archiveInst",KEY+".reconciliations",KEY+".categories",KEY+".customCategories",KEY+".recurringExpenses",KEY+".savingsGoals",KEY+".monthlyIncome",KEY+".autosnapshots"].forEach(key=>localStorage.removeItem(key));
}
function saveLocalOnly(){
  if(!cloudUser||!encryptionReady||!activeDataKey)return;
  clearTimeout(localSaveTimer);
  localSaveTimer=setTimeout(async()=>{
    try{
      const encrypted=await encryptObject(trackerPayload(),activeDataKey);
      localStorage.setItem(KEY+".encrypted",JSON.stringify({...encrypted,salt:activeEnvelopeSalt}));
      [KEY,KEY+".buys",KEY+".inst",KEY+".archiveBuys",KEY+".archiveInst",KEY+".reconciliations",KEY+".categories",KEY+".customCategories",KEY+".recurringExpenses",KEY+".savingsGoals",KEY+".monthlyIncome"].forEach(key=>localStorage.removeItem(key));
      localStorage.removeItem(KEY+".autosnapshots");
      S.storageError=null;updateSyncStatus();
    }catch(error){S.storageError="Encrypted browser save failed";setCloudSyncState("error");}
  },100);
}
function hydratePayload(d){
  S.cards=Array.isArray(d.cards)?d.cards.map(c=>({...c,template:c.template||"7",customColor:c.customColor||null,cardholder:c.cardholder||""})):[];
  const incomingBuys=Array.isArray(d.buys)?d.buys:[];
  S.inst=Array.isArray(d.inst)?d.inst:[];
  S.archiveBuys=Array.isArray(d.archiveBuys)?d.archiveBuys:[];
  // Move legacy paid purchases into the archive without losing their details.
  const alreadyArchived=new Set(S.archiveBuys.map(x=>x.id));
  const paidLegacy=incomingBuys.filter(x=>x.paid).map(x=>({...x,archivedAt:x.archivedAt||x.paidAt||new Date().toISOString()}));
  S.archiveBuys.push(...paidLegacy.filter(x=>!alreadyArchived.has(x.id)));
  S.buys=incomingBuys.filter(x=>!x.paid);
  S.archiveInst=Array.isArray(d.archiveInst)?d.archiveInst:[];
  S.reconciliations=Array.isArray(d.reconciliations)?d.reconciliations:[];
  S.categories=Array.isArray(d.categories)?d.categories:DEFAULT_CATEGORIES;
  S.customCategories=Array.isArray(d.customCategories)?d.customCategories:[];
  S.recurringExpenses=Array.isArray(d.recurringExpenses)?d.recurringExpenses:[];
  S.savingsGoals=Array.isArray(d.savingsGoals)?d.savingsGoals:[];
  S.monthlyIncome=Number(d.monthlyIncome)||0;
  S.name=d.name||"";
  purgePlaintextLocalData();
  encryptionReady=true;
  saveLocalOnly();
}
async function cloudSaveNow(){
  if(!cloudUser||!cloudReady||!encryptionReady||!activeDataKey)return;
  if(!navigator.onLine){setCloudSyncState("offline");return;}
  if(cloudConflict){setCloudSyncState("conflict");return;}
  if(cloudBusy){cloudSaveQueued=true;return;}
  cloudBusy=true;
  const saveVersion=localEditVersion,userId=cloudUser.id;
  try{
    setCloudSyncState("syncing");
    if(lastCloudUpdatedAt){
      const {data:current,error:checkError}=await cloudClient.from("cc_tracker_data").select("updated_at").eq("user_id",userId).maybeSingle();
      if(checkError)throw checkError;
      if(current?.updated_at&&Date.parse(current.updated_at)>Date.parse(lastCloudUpdatedAt)){
        cloudConflict=true;S.storageError="Another device has newer cloud changes. Your local edits have been preserved.";
        setCloudSyncState("conflict");return;
      }
    }
    const encrypted=await encryptObject(trackerPayload(),activeDataKey);
    const envelope={__ccEncrypted:true,version:ENCRYPTION_VERSION,keyMode:"device",kdf:"AES-256-GCM",salt:activeEnvelopeSalt,iv:encrypted.iv,ciphertext:encrypted.ciphertext};
    const {data:written,error}=await cloudClient.from("cc_tracker_data").upsert({user_id:userId,data:envelope},{onConflict:"user_id"}).select("updated_at").single();
    if(error)throw error;
    if(written?.updated_at)lastCloudUpdatedAt=written.updated_at;
    lastSyncedEditVersion=Math.max(lastSyncedEditVersion,saveVersion);
    localStorage.setItem(KEY+".syncmeta",JSON.stringify({baseUpdatedAt:lastCloudUpdatedAt,editVersion:localEditVersion,syncedVersion:lastSyncedEditVersion,dirty:localEditVersion>lastSyncedEditVersion}));
    S.storageError=null;setCloudSyncState(localEditVersion>lastSyncedEditVersion?"pending":"synced");
  }catch(error){
    console.warn("Encrypted cloud sync failed",error);S.storageError="Cloud sync unavailable — your encrypted changes remain on this device";
    setCloudSyncState(navigator.onLine?"error":"offline");
  }finally{
    cloudBusy=false;
    if(!cloudConflict&&(cloudSaveQueued||localEditVersion>lastSyncedEditVersion)){cloudSaveQueued=false;scheduleCloudSave(false);}
  }
}
let activeEnvelopeSalt=null;
let activeRecoveryEnvelope=null;
async function persistEncryptedPayload(payload){
  const encrypted=await encryptObject(payload,activeDataKey);
  const envelope={
    __ccEncrypted:true,
    version:ENCRYPTION_VERSION,
    keyMode:"device",
    kdf:"AES-256-GCM",
    salt:activeEnvelopeSalt,
    iv:encrypted.iv,
    ciphertext:encrypted.ciphertext
  };
  const {error}=await cloudClient.from("cc_tracker_data").upsert({
    user_id:cloudUser.id,data:envelope
  },{onConflict:"user_id"});
  if(error)throw error;
}
async function loadCloudForUser(user){
  cloudUser=user;
  cloudReady=false;
  encryptionReady=false;
  activeDataKey=null;
  activeEnvelopeSalt=null;
  activeRecoveryEnvelope=null;
  setAccountStorageScope(user.id);
  authMsg("Loading your private tracker…");
  showAuth(true);
  try{
    const {data,error}=await cloudClient.from("cc_tracker_data").select("data,updated_at").eq("user_id",user.id).maybeSingle();
    if(error)throw error;
    const stored=data?.data||null;
    if(stored&&stored.__ccEncrypted){
      const deviceKey=await getRememberedDeviceKey(user.id);
      if(!deviceKey){
        // Fail closed: never replace an encrypted cloud record just because this device lacks its key.
        cloudReady=false;
        authMsg("This device needs to be securely paired with a device that already opens this tracker. No cloud data has been changed.");
        offerPairingRequest(user);
        return;
      }
      try{
        activeDataKey=deviceKey;
        activeEnvelopeSalt=stored.salt;
        activeRecoveryEnvelope=null;
        lastCloudUpdatedAt=data?.updated_at||null;
        const meta=JSON.parse(localStorage.getItem(KEY+".syncmeta")||"null")||{};
        const cachedRaw=localStorage.getItem(KEY+".encrypted");
        let payload;
        if(meta.dirty&&cachedRaw){
          const cached=JSON.parse(cachedRaw);
          payload=await decryptObject(cached,deviceKey);
          localEditVersion=Number(meta.editVersion)||1;
          lastSyncedEditVersion=Number(meta.syncedVersion)||0;
          if(localEditVersion<=lastSyncedEditVersion)localEditVersion=lastSyncedEditVersion+1;
          cloudConflict=!!(meta.baseUpdatedAt&&lastCloudUpdatedAt&&meta.baseUpdatedAt!==lastCloudUpdatedAt);
        }else{
          payload=await decryptObject(stored,deviceKey);
          localEditVersion=0;lastSyncedEditVersion=0;cloudConflict=false;
          localStorage.setItem(KEY+".syncmeta",JSON.stringify({baseUpdatedAt:lastCloudUpdatedAt,editVersion:0,syncedVersion:0,dirty:false}));
        }
        hydratePayload(payload);
        encryptionReady=true;
        cloudReady=true;
        startCloudSync();
        setCloudSyncState(cloudConflict?"conflict":localEditVersion>lastSyncedEditVersion?"pending":"synced");
        showAuth(false);
        render();
        if(!cloudConflict&&localEditVersion>lastSyncedEditVersion)setTimeout(()=>cloudSaveNow(),700);
        return;
      }catch(error){
        console.warn("This device key could not decrypt the cloud record. Cloud data was left untouched.",error);
        cloudReady=false;
        authMsg("This device has a different encryption key. Pair it with your working Mac to securely receive the shared key. No cloud data has been changed.");
        offerPairingRequest(user);
        return;
      }
    }
    if(stored){
      await createAutomaticEncryptedAccount(user,stored);
      return;
    }
    // The first device on any platform initializes the encrypted tracker.
    // Any later device without the local key must pair with this trusted device.
    resetTrackerForAccount(user);
    await createAutomaticEncryptedAccount(user,trackerPayload());
  }catch(error){
    console.warn("Cloud load failed; checking encrypted local cache.",error);
    try{
      const deviceKey=await getRememberedDeviceKey(user.id),cachedRaw=localStorage.getItem(KEY+".encrypted");
      if(!deviceKey||!cachedRaw)throw error;
      const cached=JSON.parse(cachedRaw),payload=await decryptObject(cached,deviceKey);
      const meta=JSON.parse(localStorage.getItem(KEY+".syncmeta")||"null")||{};
      activeDataKey=deviceKey;activeEnvelopeSalt=cached.salt||bytesToBase64(randomBytes(16));activeRecoveryEnvelope=null;
      lastCloudUpdatedAt=meta.baseUpdatedAt||null;localEditVersion=Number(meta.editVersion)||0;lastSyncedEditVersion=Number(meta.syncedVersion)||0;
      if(meta.dirty&&localEditVersion<=lastSyncedEditVersion)localEditVersion=lastSyncedEditVersion+1;
      encryptionReady=true;cloudReady=true;cloudConflict=false;hydratePayload(payload);startCloudSync();
      setCloudSyncState(navigator.onLine?(localEditVersion>lastSyncedEditVersion?"pending":"error"):"offline");
      showAuth(false);render();
      authNotice("Opened saved copy","Cloud is unavailable. Your encrypted local tracker is open; edits will sync when connection returns.","success");
      if(navigator.onLine&&localEditVersion>lastSyncedEditVersion)setTimeout(()=>cloudSaveNow(),1000);
      return;
    }catch(cacheError){cloudReady=false;authMsg("Cloud load failed: "+(error.message||error));}
  }
}
async function createAutomaticEncryptedAccount(user,payload){
  const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  activeDataKey=key;
  activeEnvelopeSalt=bytesToBase64(randomBytes(16));
  activeRecoveryEnvelope=null;
  hydratePayload(payload);
  await persistEncryptedPayload(payload);
  const remembered=await rememberDeviceKey(user.id,key);
  if(!remembered)throw new Error("This browser could not securely store the encryption key. Please enable IndexedDB and try again.");
  encryptionReady=true;
  cloudReady=true;
  lastCloudUpdatedAt=null;localEditVersion=0;lastSyncedEditVersion=0;cloudConflict=false;
  localStorage.setItem(KEY+".syncmeta",JSON.stringify({baseUpdatedAt:null,editVersion:0,syncedVersion:0,dirty:false}));
  startCloudSync();
  // Obsolete encryption panel was removed; finish account setup directly.
  showAuth(false);
  render();
}

async function runFreshTrackerRecovery(user,button){
  const confirmed=window.confirm("Start or finish setting up the new empty tracker for this Google account? The old encrypted cloud record may already have been replaced. Your exported CSV and encrypted backup remain separate recovery copies. Continue?");
  if(!confirmed)return;
  button.disabled=true;
  button.textContent="Verifying fresh tracker…";
  const pendingId=user.id+".pending-reset";
  try{
    let key=await getRememberedDeviceKey(pendingId);
    let payload=null;
    let salt=null;
    if(key){
      const {data:existing,error:existingError}=await cloudClient.from("cc_tracker_data").select("data").eq("user_id",user.id).single();
      if(existingError)throw existingError;
      const envelope=existing?.data;
      if(envelope?.__ccEncrypted){
        try{
          payload=await decryptObject(envelope,key);
          salt=envelope.salt;
        }catch(_){}
      }
    }
    if(!payload){
      payload={
        cards:[],buys:[],inst:[],archiveBuys:[],archiveInst:[],reconciliations:[],
        categories:DEFAULT_CATEGORIES.slice(),customCategories:[],recurringExpenses:[],
        savingsGoals:[],monthlyIncome:0,
        name:user?.user_metadata?.full_name||user?.user_metadata?.name||user?.user_metadata?.given_name||""
      };
      key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
      if(!await rememberDeviceKey(pendingId,key))throw new Error("Could not safely store the new key on this device. Cloud data was not changed.");
      salt=bytesToBase64(randomBytes(16));
      const encrypted=await encryptObject(payload,key);
      const envelope={__ccEncrypted:true,version:ENCRYPTION_VERSION,keyMode:"device",kdf:"AES-256-GCM",salt,iv:encrypted.iv,ciphertext:encrypted.ciphertext};
      const {error:writeError}=await cloudClient.from("cc_tracker_data").upsert({user_id:user.id,data:envelope},{onConflict:"user_id"});
      if(writeError)throw writeError;
    }
    const {data:check,error:readError}=await cloudClient.from("cc_tracker_data").select("data").eq("user_id",user.id).single();
    if(readError)throw readError;
    const verified=await decryptObject(check.data,key);
    if(!verified||!Array.isArray(verified.cards)||verified.cards.length!==0)throw new Error("Cloud verification did not match the new empty tracker.");
    if(!await rememberDeviceKey(user.id,key))throw new Error("Cloud record is saved and verified. The temporary local recovery key is preserved; retry setup on this Mac.");
    await forgetDeviceKey(pendingId);
    cloudUser=user;
    activeDataKey=key;
    activeEnvelopeSalt=salt;
    activeRecoveryEnvelope=null;
    setAccountStorageScope(user.id);
    hydratePayload(payload);
    encryptionReady=true;
    cloudReady=true;
    lastCloudUpdatedAt=check.updated_at||null;localEditVersion=0;lastSyncedEditVersion=0;
    startCloudSync();
    showAuth(false);
    render();
    authNotice("Fresh tracker ready","Your new empty tracker is encrypted, saved, and verified on this Mac.","success");
  }catch(error){
    console.error("Fresh tracker recovery failed",error);
    button.disabled=false;
    button.textContent="Retry fresh tracker setup";
    authMsg("Fresh tracker setup failed: "+(error.message||error));
  }
}
function offerRecoveryAction(user){
  const status=document.getElementById("auth-status");
  if(!status||document.getElementById("fresh-tracker-recovery"))return;
  const button=document.createElement("button");
  button.id="fresh-tracker-recovery";
  button.type="button";
  button.className="auth-primary";
  button.style.marginTop="12px";
  button.textContent="Start fresh with an empty tracker";
  button.onclick=()=>runFreshTrackerRecovery(user,button);
  status.insertAdjacentElement("afterend",button);
}

function scheduleCloudSave(increment=true){
  if(!cloudUser||!cloudReady)return;
  if(increment){
    localEditVersion++;
    try{localStorage.setItem(KEY+".syncmeta",JSON.stringify({baseUpdatedAt:lastCloudUpdatedAt,editVersion:localEditVersion,syncedVersion:lastSyncedEditVersion,dirty:true}));}catch(e){}
  }
  saveLocalOnly();
  if(!navigator.onLine){setCloudSyncState("offline");return;}
  setCloudSyncState("pending");clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudSaveNow,500);
}
async function pullCloudChanges(){
  if(!cloudUser||!cloudReady||!encryptionReady||!activeDataKey||cloudBusy||document.hidden||!navigator.onLine)return;
  try{
    const {data,error}=await cloudClient.from("cc_tracker_data").select("data,updated_at").eq("user_id",cloudUser.id).maybeSingle();
    if(error)throw error;
    if(!data?.data?.__ccEncrypted||!data.updated_at||data.updated_at===lastCloudUpdatedAt)return;
    if(lastCloudUpdatedAt&&Date.parse(data.updated_at)<=Date.parse(lastCloudUpdatedAt))return;
    if(localEditVersion!==lastSyncedEditVersion){
      cloudConflict=true;S.storageError="This device has unsynced edits and another device has newer cloud changes. Your local data has been kept.";
      setCloudSyncState("conflict");return;
    }
    const payload=await decryptObject(data.data,activeDataKey);
    lastCloudUpdatedAt=data.updated_at;localEditVersion=lastSyncedEditVersion=0;cloudConflict=false;
    hydratePayload(payload);
    localStorage.setItem(KEY+".syncmeta",JSON.stringify({baseUpdatedAt:lastCloudUpdatedAt,editVersion:0,syncedVersion:0,dirty:false}));
    setCloudSyncState("synced");render();
  }catch(error){console.warn("Cloud refresh failed; local data was kept.",error);setCloudSyncState("error");}
}
function startCloudSync(){
  if(cloudSyncTimer)clearInterval(cloudSyncTimer);
  if(cloudSyncChannel){cloudClient.removeChannel(cloudSyncChannel);cloudSyncChannel=null;}
  if(!cloudUser||!cloudReady)return;
  cloudSyncTimer=setInterval(()=>{if(localEditVersion>lastSyncedEditVersion&&!cloudConflict)cloudSaveNow();else pullCloudChanges();},4000);
  document.addEventListener("visibilitychange",handleCloudVisibility);
  window.addEventListener("focus",handleCloudVisibility);
  window.addEventListener("online",handleCloudOnline);
  window.addEventListener("offline",handleCloudOffline);
  updateSyncStatus();
  try{
    cloudSyncChannel=cloudClient.channel("cc-tracker-"+cloudUser.id)
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"cc_tracker_data",filter:"user_id=eq."+cloudUser.id},()=>pullCloudChanges())
      .subscribe();
  }catch(error){console.warn("Realtime unavailable; polling remains active.",error);}
}
function handleCloudVisibility(){if(!document.hidden)handleCloudOnline();}
function handleCloudOnline(){if(!cloudUser||!cloudReady)return;if(cloudConflict){setCloudSyncState("conflict");return;}if(localEditVersion>lastSyncedEditVersion)cloudSaveNow();else pullCloudChanges();}
function handleCloudOffline(){setCloudSyncState("offline");}
function stopCloudSync(){
  if(cloudSyncTimer){clearInterval(cloudSyncTimer);cloudSyncTimer=null;}
  if(cloudSyncChannel){cloudClient.removeChannel(cloudSyncChannel);cloudSyncChannel=null;}
  clearTimeout(cloudTimer);
  document.removeEventListener("visibilitychange",handleCloudVisibility);
  window.removeEventListener("focus",handleCloudVisibility);
  window.removeEventListener("online",handleCloudOnline);
  window.removeEventListener("offline",handleCloudOffline);
}
async function initCloudSession(){
  showAuth(true);
  authMsg('Checking session…');
  try{
    const{
      data,
      error
    }
    =await cloudClient.auth.getSession();
    if(error)throw error;
    if(data.session)await loadCloudForUser(data.session.user);
    else authMsg('')
  }
  catch(e){
    authMsg('Connection error: '+(e.message||e))
  }
}
// ─────────────────────────────────────────────────────────────
// CARD DEFAULTS AND SHARED UTILITIES
// ─────────────────────────────────────────────────────────────
const COLORS=['#007aff','#34c759','#ff9500','#ff3b30','#af52de','#5ac8fa','#ff2d55','#8e8e93'];
const DEFAULT_CATEGORIES=['Food & Dining','Shopping','Transportation','Bills & Utilities','Electronics','Health','Lifestyle','Travel','Installment','Others'];
const SEED=[  {
  id:'rcbc',
  name:'RCBC CC',
  cut:3,
  due:1,
  dueMode:'after_statement',
  dueDays:25,
  color:'#007aff',
  note:''
}
,  {
  id:'maya',
  name:'Maya Black CC',
  cut:16,
  due:7,
  color:'#34c759',
  note:''
}
,  {
  id:'mari',
  name:'MariBank CC',
  cut:15,
  due:7,
  color:'#af52de',
  note:''
}
,  {
  id:'ub',
  name:'UnionBank CC',
  cut:7,
  due:23,
  color:'#ff9500',
  note:'Cutoff around 6th–7th, not yet verified'
}
,  {
  id:'spay',
  name:'Shopee SPayLater',
  cut:24,
  due:5,
  color:'#ff3b30',
  note:'Billing cycle 25th–24th'
}
];
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}
[c]));
const dim=(y,m)=>new Date(y,m+1,0).getDate();
const mk=(y,m,d)=>new Date(y,m,Math.min(d,dim(y,m)));
const fd=d=>d.getDate()+' '+MO[d.getMonth()];
const diff=(a,b)=>Math.round((a-b)/864e5);
const ord=n=>n+((n%100>10&&n%100<14)?'th':({
  1:'st',2:'nd',3:'rd'
}
[n%10]||'th'));
const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
// ─────────────────────────────────────────────────────────────
// LOCAL STORAGE AND DATA PERSISTENCE
// ─────────────────────────────────────────────────────────────
function load(){
  try{
    const r=JSON.parse(localStorage.getItem(KEY));
    if(Array.isArray(r))return r
  }
  catch(e){
  }
  return (FRESH_MODE?[]:SEED).map(c=>({
    ...c
  }
  ))
}
function loadB(){
  try{
    const r=JSON.parse(localStorage.getItem(KEY+'.buys'));
    if(Array.isArray(r))return r
  }
  catch(e){
  }
  return[]
}
function loadI(){
  try{
    const r=JSON.parse(localStorage.getItem(KEY+'.inst'));
    if(Array.isArray(r))return r
  }
  catch(e){
  }
  return[]
}
function loadArchive(k){
  try{
    const r=JSON.parse(localStorage.getItem(KEY+'.'+k));
    if(Array.isArray(r))return r
  }
  catch(e){
  }
  return[]
}
function loadExtra(k, fallback){
  try{
    const r=JSON.parse(localStorage.getItem(KEY+'.'+k));
    return r??fallback
  }
  catch(e){
    return fallback
  }
}
function save(){
  saveLocalOnly();
  if(!cloudUser){
    try{
      const snaps=loadExtra('autosnapshots',[]);
      snaps.push({
        at:new Date().toISOString(),data:trackerPayload()
      }
      );
      localStorage.setItem(KEY+'.autosnapshots',JSON.stringify(snaps.slice(-5)))
    }
    catch(e){
    }
  }
  scheduleCloudSave();
}
// ─────────────────────────────────────────────────────────────
// DATE, CURRENCY, AND CARD HELPERS
// ─────────────────────────────────────────────────────────────
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pd=s=>{
  const[y,
  m,
  d]=s.split('-').map(Number);
  return new Date(y,m-1,d)
}
;
const money=n=>'₱'+Number(n).toLocaleString('en-PH',{
  maximumFractionDigits:2
}
);
const cardOf=id=>S.cards.find(c=>c.id===id);
// ─────────────────────────────────────────────────────────────
// CALENDAR AND PAYMENT VIEW BUILDERS
// ─────────────────────────────────────────────────────────────
const buyRow=b=>{
  const c=cardOf(b.card);
  if(!c)return'';
  const{
    due
  }
  =stmt(c,pd(b.date));
  return `<div class="item ${b.paid?'paid-row':''}" data-a="pedit" data-v="${b.id}" role="button" tabindex="0">
    <i class="dot" style="background:${c.color};width:14px;height:14px">
    </i>
    <div class="t">
    <b class="${b.paid?'paid-text':''}">${esc(b.note||c.name)}</b>
    <i>${esc(c.name)} · ${esc(b.category||'Others')} · ${fd(pd(b.date))}${b.paid?' · Paid':''}</i>
    </div>
    <div class="r">
    <b>${b.amt!==''&&b.amt!=null?money(b.amt):'Pay '+fd(due)}</b>
    <i>${b.amt!==''&&b.amt!=null?'Pay '+fd(due):''}</i>
    </div>
    <button class="paid-toggle ${b.paid?'':'unpaid'}" data-a="togglePaid" data-v="${b.id}" aria-label="${b.paid?'Mark unpaid':'Mark paid'}">${b.paid?'Paid ✓':'Mark paid'}</button>${b.paid?`<button class="ib archive-icon" style="width:32px;height:32px" data-a="archiveBuy" data-v="${b.id}" title="Archive completed payment" aria-label="Archive completed payment"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 12c0-.466 0-.699.076-.883.102-.245.297-.44.541-.541C9.801 10.5 10.034 10.5 10.5 10.5h3c.466 0 .699 0 .883.076.245.102.44.297.541.541C15 11.301 15 11.534 15 12s0 .699-.076.883c-.102.245-.297.44-.541.541C14.199 13.5 13.966 13.5 13.5 13.5h-3c-.466 0-.699 0-.883-.076-.245-.102-.44-.297-.541-.541C9 12.699 9 12.466 9 12Z" stroke="currentColor" stroke-width="1.5"/><path d="M20.5 7V13c0 3.771 0 5.657-1.172 6.828C18.157 21 16.271 21 12.5 21h-1c-3.771 0-5.657 0-6.828-1.172C3.5 18.657 3.5 16.771 3.5 13V7M2 5c0-.943 0-1.414.293-1.707C2.586 3 3.057 3 4 3h16c.943 0 1.414 0 1.707.293C22 3.586 22 4.057 22 5s0 1.414-.293 1.707C21.414 7 20.943 7 20 7H4c-.943 0-1.414 0-1.707-.293C2 6.414 2 5.943 2 5Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>`:''}</div>`
}
;
// ─────────────────────────────────────────────────────────────
// APPLICATION STATE AND INITIALIZATION
// ─────────────────────────────────────────────────────────────
const S={
  cards:load(),
  tab:'cal',
  m:new Date(today.getFullYear(),today.getMonth(),1),
  sel:today,
  f:'all',
  edit:null,
  pe:null,
  buys:loadB(),
  inst:loadI(),
  name:(()=>{
    try{
      return localStorage.getItem(KEY+'.name')||''
    }
    catch(e){
      return''
    }
  }
  )(),
  moreCards:false,
  monthExpanded:false,
  upcomingPaymentsExpanded:false,
  upcomingPaymentsMonths:{},
  upcomingPaymentsCards:{},
  categoryFilter:"all",
  categorySheetOpen:false,
  categorySearch:"",
  paymentGroups:{},
  analyticsSection:"overview",
  cardCarouselIndex:0,
  cardDesignOpen:false,
  cardAdvancedOpen:false,
  cardPreview:null,

  search:'',
  instExpanded:{
  }
  ,
  archiveBuys:loadArchive('archiveBuys'),
  archiveInst:loadArchive('archiveInst'),
  archiveOpen:false,
  archiveFilter:'all',
  confirmAction:null,
  reconciliations:loadExtra('reconciliations',[]),categories:loadExtra('categories',DEFAULT_CATEGORIES),customCategories:loadExtra('customCategories',[]),analyticsMonth:iso(today).slice(0,7),recurringExpenses:loadExtra('recurringExpenses',[]),savingsGoals:loadExtra('savingsGoals',[]),monthlyIncome:loadExtra('monthlyIncome',0),recurringEdit:null,savingsEdit:null,
  reconCard:null,
  reconDate:'',
  reconTotal:'',
  reconOpen:false,
  reconCsv:[],
  reconChecks:{
  }
  ,
  forecastMonths:3,
  backupLast:loadExtra('backupLast',null),
  storageError:null
}
;
// PERSONAL FINANCE FEATURES — RECURRING, SAVINGS, HEALTH, CASH FLOW & REPORTS
// ─────────────────────────────────────────────────────────────────────────────

function addMonthsToDate(dateString, months) {
  const date = pd(dateString);
  const day = date.getDate();
  const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
  return iso(new Date(next.getFullYear(), next.getMonth(), Math.min(day, dim(next.getFullYear(), next.getMonth()))));
}

function recurringMonthlyAmount(item) {
  const amount = Number(item.amount) || 0;
  if (item.frequency === 'weekly') return amount * 52 / 12;
  if (item.frequency === 'quarterly') return amount / 3;
  if (item.frequency === 'yearly') return amount / 12;
  return amount;
}

function advanceRecurringDate(item) {
  if (item.frequency === 'weekly') {
    const next = pd(item.nextDate);
    next.setDate(next.getDate() + 7);
    item.nextDate = iso(next);
    return;
  }

  const monthStep = item.frequency === 'quarterly' ? 3 : item.frequency === 'yearly' ? 12 : 1;
  item.nextDate = addMonthsToDate(item.nextDate, monthStep);
}

function recurringDueItems(daysAhead = 30) {
  const end = new Date(today);
  end.setDate(end.getDate() + daysAhead);

  return S.recurringExpenses
    .filter(item => item.active !== false && item.nextDate)
    .filter(item => {
      const due = pd(item.nextDate);
      return due >= today && due <= end;
    })
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
}


function recurringReminderText(item) {
  const daysUntilDue = diff(pd(item.nextDate), today);
  const reminderDays = Number(item.reminderDays) || 0;

  if (daysUntilDue < 0) return 'Overdue';
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue <= reminderDays) return 'Reminder window · due in ' + daysUntilDue + ' day(s)';
  return 'Reminder in ' + Math.max(0, daysUntilDue - reminderDays) + ' day(s)';
}

function recurringView() {
  const active = S.recurringExpenses.filter(item => item.active !== false);
  const monthlyTotal = active.reduce((sum, item) => sum + recurringMonthlyAmount(item), 0);
  const dueWeek = recurringDueItems(7);
  const dueMonth = recurringDueItems(30);

  const rows = dueMonth.map(item => {
    const card = cardOf(item.card);
    return `
      <div class="item recurring-item">
        <div class="t">
          <b>${esc(item.name)}</b>
          <i>${fd(pd(item.nextDate))} · ${esc(item.frequency)} · ${esc(item.category || 'General')}</i>
          <i>${recurringReminderText(item)}</i>
          <i>${card ? esc(card.name) : 'Cash / bank'} · ${item.reminderDays || 3}-day reminder</i>
        </div>
        <div class="r">
          <b>${money(item.amount)}</b>
          <button class="paid-toggle" data-a="recurringPaid" data-v="${item.id}">Mark paid</button>
          <button class="paid-toggle unpaid" data-a="recurringEdit" data-v="${item.id}">Edit</button>
        </div>
      </div>
    `;
  }).join('');

  const allRows = S.recurringExpenses.map(item => `
    <div class="recurring-manage-row">
      <div class="t">
        <b>${esc(item.name)}</b>
        <i>${money(item.amount)} · ${esc(item.frequency)} · Next ${item.nextDate ? fd(pd(item.nextDate)) : 'Not scheduled'}</i>
      </div>
      <div class="recurring-actions">
        <button class="paid-toggle unpaid" data-a="recurringToggle" data-v="${item.id}">${item.active === false ? 'Resume' : 'Pause'}</button>
        <button class="paid-toggle unpaid" data-a="recurringEdit" data-v="${item.id}">Edit</button>
        <button class="paid-toggle unpaid" data-a="recurringDelete" data-v="${item.id}">Delete</button>
      </div>
    </div>
  `).join('');

  return `
    <section class="glass pad col">
      <div class="row">
        <div class="col" style="gap:3px">
          <b style="font-size:18px">Recurring expenses</b>
          <span class="sub">Scheduled charges are only logged when you mark them paid.</span>
        </div>
        <button class="ib" data-a="recurringNew" aria-label="Add recurring expense">+</button>
      </div>
      <div class="feature-grid">
        <div class="feature-stat"><small>Monthly commitment</small><b>${money(monthlyTotal)}</b></div>
        <div class="feature-stat"><small>Due this week</small><b>${dueWeek.length}</b></div>
        <div class="feature-stat"><small>Due in 30 days</small><b>${dueMonth.length}</b></div>
        <div class="feature-stat"><small>Active schedules</small><b>${active.length}</b></div>
      </div>
      <b>Upcoming charges</b>
      ${rows || '<div class="empty">No recurring charges due in the next 30 days.</div>'}
      ${allRows ? `<div class="col recurring-manage-list"><b>Manage schedules</b>${allRows}</div>` : '<div class="empty">Add your first recurring expense.</div>'}
    </section>
  `;
}

function recurringEditor() {
  const item = S.recurringEdit || {};
  const editing = Boolean(item.id);
  return `
    <div class="scrim" data-a="recurringClose">
      <div class="sheet">
        <b style="font-size:20px">${editing ? 'Edit recurring expense' : 'New recurring expense'}</b>
        <label class="fld">Expense name
          <input id="rec-name" maxlength="70" value="${esc(item.name || '')}" placeholder="e.g. Internet bill">
        </label>
        <div class="two">
          <label class="fld">Amount (₱)
            <input id="rec-amount" type="number" min="0.01" step="0.01" value="${item.amount ?? ''}" placeholder="0.00">
          </label>
          <label class="fld">Frequency
            <select id="rec-frequency">
              ${['weekly','monthly','quarterly','yearly'].map(value => `<option value="${value}" ${(item.frequency || 'monthly') === value ? 'selected' : ''}>${value[0].toUpperCase() + value.slice(1)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="two">
          <label class="fld">Next charge date
            <input id="rec-date" type="date" value="${item.nextDate || iso(today)}">
          </label>
          <label class="fld">Reminder lead time
            <select id="rec-reminder">
              ${[0,1,3,5,7].map(days => `<option value="${days}" ${Number(item.reminderDays ?? 3) === days ? 'selected' : ''}>${days} days before</option>`).join('')}
            </select>
          </label>
        </div>
        <label class="fld">Category
          <input id="rec-category" maxlength="40" value="${esc(item.category || '')}" placeholder="e.g. Utilities, Subscription">
        </label>
        <label class="fld">Payment card (optional)
          <select id="rec-card">
            <option value="">Cash / bank / other</option>
            ${S.cards.map(card => `<option value="${card.id}" ${item.card === card.id ? 'selected' : ''}>${esc(card.name)}</option>`).join('')}
          </select>
        </label>
        <div class="col">
          <button class="btn" data-a="recurringSave">Save schedule</button>
          <button class="btn g" data-a="recurringClose">Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function saveRecurringExpense() {
  const name = document.getElementById('rec-name').value.trim();
  const amount = Number(document.getElementById('rec-amount').value);
  const nextDate = document.getElementById('rec-date').value;

  if (!name || !(amount > 0) || !nextDate) {
    alert('Enter an expense name, a valid amount and the next charge date.');
    return false;
  }

  const existing = S.recurringEdit || {};
  const updated = {
    ...existing,
    id: existing.id || 'rec-' + Date.now(),
    name,
    amount,
    frequency: document.getElementById('rec-frequency').value,
    nextDate,
    reminderDays: Number(document.getElementById('rec-reminder').value),
    category: document.getElementById('rec-category').value.trim() || 'General',
    card: document.getElementById('rec-card').value || null,
    active: existing.active !== false,
    history: Array.isArray(existing.history) ? existing.history : []
  };

  if (existing.id) {
    S.recurringExpenses = S.recurringExpenses.map(item => item.id === existing.id ? updated : item);
  } else {
    S.recurringExpenses.push(updated);
  }

  S.recurringEdit = null;
  save();
  return true;
}

function markRecurringPaid(id) {
  const item = S.recurringExpenses.find(entry => entry.id === id);
  if (!item || item.active === false) return;

  const occurrence = item.nextDate;
  const alreadyLogged = S.buys.some(buy =>
    buy.recurringId === id && buy.recurringOccurrence === occurrence
  );

  if (!alreadyLogged) {
    S.buys.push({
      id: 'b' + Date.now(),
      card: item.card || null,
      amt: item.amount,
      date: occurrence,
      note: item.name,
      paid: true,
      category: item.category || 'Recurring',
      recurringId: id,
      recurringOccurrence: occurrence
    });
  }

  item.history.push({
    date: occurrence,
    status: 'paid',
    recordedAt: new Date().toISOString()
  });
  advanceRecurringDate(item);
  save();
}

function recurringPaymentCalendar() {
  const events = [];

  S.cards.forEach(card => {
    const current = stmt(card, today);
    const previous = prevStmt(card, current.s);
    [previous, current].forEach(statement => {
      if (statement.due >= today) {
        events.push({
          date: iso(statement.due),
          title: card.name,
          detail: 'Card payment',
          amount: S.buys
            .filter(buy => buy.card === card.id && +stmt(card, pd(buy.date)).s === +statement.s)
            .reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0)
        });
      }
    });
  });

  S.inst.forEach(plan => {
    const start = pd(plan.date);
    const paidMonths = Array.isArray(plan.paidMonths) ? plan.paidMonths : [];
    for (let index = 0; index < Number(plan.term); index += 1) {
      if (paidMonths[index]) continue;
      const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
      if (date >= today) {
        events.push({
          date: iso(date),
          title: plan.note || 'Installment',
          detail: 'Installment payment',
          amount: Number(plan.monthly) || 0
        });
      }
    }
  });

  recurringDueItems(30).forEach(item => {
    events.push({
      date: item.nextDate,
      title: item.name,
      detail: 'Recurring expense',
      amount: Number(item.amount) || 0
    });
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

function paymentCalendarView() {
  const events = recurringPaymentCalendar();
  return `
    <section class="glass pad col">
      <b style="font-size:18px">Payment calendar · next 30 days</b>
      ${events.length ? events.map(event => `
        <div class="item">
          <div class="t">
            <b>${esc(event.title)}</b>
            <i>${fd(pd(event.date))} · ${esc(event.detail)}</i>
          </div>
          <div class="r"><b>${money(event.amount)}</b></div>
        </div>
      `).join('') : '<div class="empty">No scheduled payment events in the next 30 days.</div>'}
    </section>
  `;
}

function savingsGoalsView() {
  const totalSaved = S.savingsGoals.reduce((sum, goal) => sum + (Number(goal.current) || 0), 0);
  const totalTarget = S.savingsGoals.reduce((sum, goal) => sum + (Number(goal.target) || 0), 0);
  const rows = S.savingsGoals.map(goal => {
    const current = Number(goal.current) || 0;
    const target = Number(goal.target) || 0;
    const progress = target > 0 ? Math.min(100, current / target * 100) : 0;
    return `
      <div class="savings-goal">
        <div class="row">
          <div class="t"><b>${esc(goal.name)}</b><i>${money(current)} saved of ${money(target)}</i></div>
          <button class="paid-toggle unpaid" data-a="goalEdit" data-v="${goal.id}">Edit</button>
        </div>
        <div class="goal-track"><div class="goal-fill" style="width:${progress.toFixed(1)}%"></div></div>
        <div class="row"><span class="sub">${progress.toFixed(0)}% complete</span><span class="sub">${money(Math.max(0, target - current))} remaining</span></div>
      </div>
    `;
  }).join('');

  return `
    <section class="glass pad col">
      <div class="row">
        <div class="col" style="gap:3px">
          <b style="font-size:18px">Savings goals</b>
          <span class="sub">Track balances and targets you enter.</span>
        </div>
        <button class="ib" data-a="goalNew" aria-label="Add savings goal">+</button>
      </div>
      <div class="feature-grid">
        <div class="feature-stat"><small>Total saved</small><b>${money(totalSaved)}</b></div>
        <div class="feature-stat"><small>Combined targets</small><b>${money(totalTarget)}</b></div>
      </div>
      ${rows || '<div class="empty">No savings goals yet.</div>'}
    </section>
  `;
}

function goalEditor() {
  const goal = S.savingsEdit || {};
  return `
    <div class="scrim" data-a="goalClose">
      <div class="sheet">
        <b style="font-size:20px">${goal.id ? 'Edit savings goal' : 'New savings goal'}</b>
        <label class="fld">Goal name<input id="goal-name" maxlength="60" value="${esc(goal.name || '')}" placeholder="Emergency fund"></label>
        <div class="two">
          <label class="fld">Current saved (₱)<input id="goal-current" type="number" min="0" step="0.01" value="${goal.current ?? 0}"></label>
          <label class="fld">Target (₱)<input id="goal-target" type="number" min="1" step="0.01" value="${goal.target ?? ''}"></label>
        </div>
        <div class="col">
          <button class="btn" data-a="goalSave">Save goal</button>
          ${goal.id ? '<button class="btn d" data-a="goalDelete">Delete goal</button>' : ''}
          <button class="btn g" data-a="goalClose">Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function saveSavingsGoal() {
  const name = document.getElementById('goal-name').value.trim();
  const current = Number(document.getElementById('goal-current').value);
  const target = Number(document.getElementById('goal-target').value);

  if (!name || current < 0 || !(target > 0)) {
    alert('Enter a goal name, a valid current balance and a target above zero.');
    return false;
  }

  const existing = S.savingsEdit || {};
  const goal = {
    ...existing,
    id: existing.id || 'goal-' + Date.now(),
    name,
    current,
    target
  };

  if (existing.id) {
    S.savingsGoals = S.savingsGoals.map(item => item.id === existing.id ? goal : item);
  } else {
    S.savingsGoals.push(goal);
  }

  S.savingsEdit = null;
  save();
  return true;
}


function creditUtilizationView() {
  const cards = S.cards.filter(card => Number(card.limit) > 0);
  const totals = cards.map(card => {
    const purchaseBalance = S.buys
      .filter(buy => buy.card === card.id && !buy.paid)
      .reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0);
    const installmentBalance = S.inst
      .filter(plan => plan.card === card.id)
      .reduce((sum, plan) => {
        const paidCount = (plan.paidMonths || []).filter(Boolean).length;
        const remaining = Math.max(0, Number(plan.term) - paidCount);
        return sum + remaining * (Number(plan.monthly) || 0);
      }, 0);
    const balance = purchaseBalance + installmentBalance;
    return {
      card,
      balance,
      utilization: Math.min(100, balance / Number(card.limit) * 100)
    };
  });

  const totalLimit = totals.reduce((sum, item) => sum + Number(item.card.limit), 0);
  const totalBalance = totals.reduce((sum, item) => sum + item.balance, 0);
  const overall = totalLimit > 0 ? totalBalance / totalLimit * 100 : null;

  return `
    <section class="glass pad col">
      <b style="font-size:18px">Credit utilization overview</b>
      <span class="sub">Uses the credit limits you enter and unpaid balances tracked in this app. Bank balances may differ.</span>
      <div class="feature-grid">
        <div class="feature-stat"><small>Tracked balance</small><b>${money(totalBalance)}</b></div>
        <div class="feature-stat"><small>Total available limits</small><b>${money(totalLimit)}</b></div>
        <div class="feature-stat"><small>Overall utilization</small><b>${overall === null ? '—' : overall.toFixed(1) + '%'}</b></div>
        <div class="feature-stat"><small>Cards with limits</small><b>${cards.length}</b></div>
      </div>
      ${totals.map(item => `
        <div class="utilization-row">
          <div class="row">
            <div class="t"><b>${esc(item.card.name)}</b><i>${money(item.balance)} of ${money(item.card.limit)}</i></div>
            <b>${item.utilization.toFixed(1)}%</b>
          </div>
          <div class="goal-track"><div class="goal-fill" style="width:${item.utilization.toFixed(1)}%"></div></div>
        </div>
      `).join('') || '<div class="empty">Add a credit limit to your card details to see utilization.</div>'}
    </section>
  `;
}

function financialHealthView() {
  const goals = S.savingsGoals;
  const goalTarget = goals.reduce((sum, goal) => sum + (Number(goal.target) || 0), 0);
  const goalSaved = goals.reduce((sum, goal) => sum + (Number(goal.current) || 0), 0);
  const savingsProgress = goalTarget > 0 ? Math.min(100, goalSaved / goalTarget * 100) : null;
  const monthlyObligations = S.inst.reduce((sum, plan) => {
    const unpaid = (plan.paidMonths || []).filter(Boolean).length;
    return sum + Math.max(0, Number(plan.term) - unpaid) * (Number(plan.monthly) || 0);
  }, 0);
  const recurringMonthly = S.recurringExpenses
    .filter(item => item.active !== false)
    .reduce((sum, item) => sum + recurringMonthlyAmount(item), 0);
  const income = Number(S.monthlyIncome) || 0;
  const monthlyCommitments = recurringMonthly + S.inst
    .filter(plan => (plan.paidMonths || []).filter(Boolean).length < Number(plan.term))
    .reduce((sum, plan) => sum + (Number(plan.monthly) || 0), 0);
  const commitmentRatio = income > 0 ? monthlyCommitments / income * 100 : null;
  const score = income > 0 && savingsProgress !== null
    ? Math.max(0, Math.min(100, Math.round(
        (savingsProgress * 0.55) +
        (Math.max(0, 100 - commitmentRatio) * 0.45)
      )))
    : null;

  return `
    <section class="glass pad col">
      <b style="font-size:18px">Financial health snapshot</b>
      <span class="sub">An estimate based only on the income, savings goals and recurring commitments you enter. It is not a credit score or a bank assessment.</span>
      <div class="health-score">
        <strong>${score === null ? '—' : score}</strong>
        <span>${score === null ? 'Add income and a savings goal to calculate' : 'out of 100 · estimated snapshot'}</span>
      </div>
      <label class="fld">Monthly take-home income (₱)
        <input id="monthly-income" type="number" min="0" step="0.01" value="${income || ''}" placeholder="Enter monthly income">
      </label>
      <div class="feature-grid">
        <div class="feature-stat"><small>Savings goal progress</small><b>${savingsProgress === null ? 'Not set' : savingsProgress.toFixed(0) + '%'}</b></div>
        <div class="feature-stat"><small>Recurring commitments</small><b>${money(recurringMonthly)}</b></div>
        <div class="feature-stat"><small>Installment monthly total</small><b>${money(S.inst.reduce((sum, plan) => sum + (Number(plan.monthly) || 0), 0))}</b></div>
        <div class="feature-stat"><small>Unpaid installment balance</small><b>${money(monthlyObligations)}</b></div>
      </div>
      <span class="sub">Commitment ratio: ${commitmentRatio === null ? 'Add monthly income' : commitmentRatio.toFixed(1) + '% of take-home income'}.</span>
    </section>
  `;
}

function reportView() {
  const monthKey = S.reportMonth || iso(today).slice(0, 7);
  const monthPurchases = S.buys.filter(buy => buy.date.startsWith(monthKey));
  const spending = monthPurchases.reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0);
  const paidCount = monthPurchases.filter(buy => buy.paid).length;
  const categoryTotals = {};
  monthPurchases.forEach(buy => {
    const category = buy.category || 'Uncategorised';
    categoryTotals[category] = (categoryTotals[category] || 0) + (Number(buy.amt) || 0);
  });
  const categories = Object.entries(categoryTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => `
      <div class="row report-category">
        <span>${esc(category)}</span>
        <b>${money(amount)}</b>
      </div>
    `).join('');

  const [selectedYear, selectedMonth] = monthKey.split('-').map(Number);
  const previous = new Date(selectedYear, selectedMonth - 2, 1);
  const previousKey = iso(previous).slice(0, 7);
  const previousSpending = S.buys
    .filter(buy => buy.date.startsWith(previousKey))
    .reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0);
  const change = previousSpending > 0 ? (spending - previousSpending) / previousSpending * 100 : null;
  const trend = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - (5 - index), 1);
    const key = iso(date).slice(0, 7);
    const amount = S.buys
      .filter(buy => buy.date.startsWith(key))
      .reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0);
    return { label: date.toLocaleDateString('en-PH', { month: 'short' }), amount };
  });
  const maxTrend = Math.max(1, ...trend.map(item => item.amount));

  return `
    <section class="glass pad col">
      <div class="row">
        <div class="col" style="gap:3px">
          <b style="font-size:18px">Reports & insights</b>
          <span class="sub">${new Date(selectedYear, selectedMonth - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</span>
        </div>
        <button class="paid-toggle unpaid" data-a="reportExport">Export CSV</button>
      </div>
      <label class="fld">Report month
        <input id="report-month" type="month" value="${monthKey}">
      </label>
      <div class="feature-grid">
        <div class="feature-stat"><small>Tracked spending</small><b>${money(spending)}</b></div>
        <div class="feature-stat"><small>Change vs last month</small><b>${change === null ? '—' : (change > 0 ? '+' : '') + change.toFixed(1) + '%'}</b></div>
        <div class="feature-stat"><small>Transactions</small><b>${monthPurchases.length}</b></div>
        <div class="feature-stat"><small>Marked paid</small><b>${paidCount}</b></div>
      </div>
      <b>Six-month spending trend</b>
      <div class="spending-trend">
        ${trend.map(item => `
          <div class="trend-column">
            <span>${money(item.amount)}</span>
            <div class="trend-track"><div class="trend-fill" style="height:${Math.max(3, item.amount / maxTrend * 100)}%"></div></div>
            <small>${item.label}</small>
          </div>
        `).join('')}
      </div>
      <b>Spending by category</b>
      ${categories || '<div class="empty">No categorised spending for this month yet.</div>'}
      <span class="sub">Reports use transactions recorded in this tracker. They do not include unlogged cash expenses or bank activity.</span>
    </section>
  `;
}

function exportMonthlyReport() {
  const rows = [['Date', 'Description', 'Card', 'Category', 'Amount PHP', 'Paid']];
  S.buys
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach(buy => {
      rows.push([
        buy.date,
        buy.note || '',
        cardOf(buy.card)?.name || 'Cash / bank',
        buy.category || '',
        Number(buy.amt) || 0,
        buy.paid ? 'Yes' : 'No'
      ]);
    });

  const csv = rows.map(row => row.map(value =>
    '"' + String(value).replace(/"/g, '""') + '"'
  ).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cc-tracker-transactions-' + iso(today) + '.csv';
  link.click();
  URL.revokeObjectURL(url);
}



/* A purchase on or before cutoff lands on that statement; after it, the next one. */
function dueForStatement(c,s){
  if(c.dueMode==='after_statement'){
    const due=new Date(s.getFullYear(),s.getMonth(),s.getDate()+Math.max(0,Number(c.dueDays)||0));
    return due;
  }
  return mk(s.getFullYear(),s.getMonth()+(Number(c.due)>Number(c.cut)?0:1),Number(c.due));
}
function stmt(c,d){
  let s=mk(d.getFullYear(),d.getMonth(),c.cut);
  if(s<d)s=mk(d.getFullYear(),d.getMonth()+1,c.cut);
  return {s,due:dueForStatement(c,s)};
}
const prevStmt=(c,s)=>stmt(c,new Date(s.getFullYear(),s.getMonth(),0));
const ICON={
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  pay:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  plus:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5l0 14"/><path d="M5 12l14 0"/></svg>',
  prof:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.6 3.9-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/></svg>',
  cards:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/></svg>',analytics:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h17M8 15v-4M13 15V7M18 15V3"/></svg>'
}
;
function searchSuggestions(query){
  const q=query.trim().toLowerCase();
  const pages=[{label:'Calendar',detail:'Cutoff dates and payment schedule',tab:'cal'},{label:'Analytics',detail:'Monthly spending and credit utilization',tab:'analytics'},{label:'Payments',detail:'Upcoming bills and installments',tab:'pay'},{label:'Cards',detail:'Manage your credit cards',tab:'cards'},{label:'Profile',detail:'Account, backup and settings',tab:'prof'}];
  const pageMatches=pages.filter(p=>!q||p.label.toLowerCase().includes(q)||p.detail.toLowerCase().includes(q));
  const cardMatches=S.cards.filter(c=>q&&c.name.toLowerCase().includes(q)).slice(0,4);
  const transactionMatches=S.buys.filter(b=>{const c=cardOf(b.card);return q&&c&&(String(b.note||'').toLowerCase().includes(q)||c.name.toLowerCase().includes(q)||String(b.date).includes(q));}).slice(-4).reverse();
  const results=[];
  pageMatches.slice(0,4).forEach(p=>results.push('<button class="search-result" data-a="searchNav" data-v="'+p.tab+'"><span class="search-result-icon">↗</span><span><b>'+p.label+'</b><small>'+p.detail+'</small></span></button>'));
  cardMatches.forEach(c=>results.push('<button class="search-result" data-a="searchCard" data-v="'+c.id+'"><i class="dot" style="background:'+c.color+'"></i><span><b>'+esc(c.name)+'</b><small>Open this card calendar</small></span></button>'));
  transactionMatches.forEach(b=>{const c=cardOf(b.card);results.push('<button class="search-result" data-a="searchNav" data-v="pay"><span class="search-result-icon">₱</span><span><b>'+esc(b.note||c.name)+'</b><small>'+esc(c.name)+' · '+esc(b.date)+' · '+money(+b.amt||0)+'</small></span></button>');});
  if(!q)return '';
  return results.length?results.join(''):'<div class="search-empty">No matching pages, cards, or transactions.</div>';
}

function statementCyclePurchasesView(selectedCard, selectedDate) {
  const cards = selectedCard ? [selectedCard] : S.cards;
  const allPurchases = [...S.buys, ...S.archiveBuys];

  const groups = cards.map(card => {
    const statement = stmt(card, selectedDate);
    const previousCutoff = mk(
      statement.s.getFullYear(),
      statement.s.getMonth() - 1,
      card.cut
    );
    const cycleStart = new Date(
      previousCutoff.getFullYear(),
      previousCutoff.getMonth(),
      previousCutoff.getDate() + 1
    );

    const purchases = allPurchases
      .filter(buy => {
        const date = pd(buy.date);
        return buy.card === card.id && date >= cycleStart && date <= statement.s;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    return {
      card,
      cycleStart,
      statementDate: statement.s,
      dueDate: statement.due,
      purchases,
      total: purchases.reduce((sum, buy) => sum + (Number(buy.amt) || 0), 0)
    };
  });

  const visibleGroups = selectedCard
    ? groups
    : groups.filter(group => group.purchases.length > 0);

  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const count = groups.reduce((sum, group) => sum + group.purchases.length, 0);

  const groupMarkup = visibleGroups.map(group => {
    const rows = group.purchases.map(buy => {
      const archived = S.archiveBuys.some(item => item.id === buy.id);
      const description = buy.note || group.card.name;

      return `
        <div
          class="cycle-purchase-row ${archived ? 'archived' : ''}"
          ${archived ? '' : `data-a="pedit" data-v="${buy.id}" role="button" tabindex="0"`}
        >
          <span class="dot" style="background:${group.card.color}"></span>
          <div class="cycle-purchase-copy">
            <b>${esc(description)}</b>
            <span>${fd(pd(buy.date))} · ${esc(buy.category || 'Others')}${buy.paid ? ' · Paid' : ''}${archived ? ' · Archived' : ''}</span>
          </div>
          <strong>${money(buy.amt || 0)}</strong>
        </div>
      `;
    }).join('');

    return `
      <div class="cycle-card-group">
        <div class="cycle-card-heading">
          <span class="dot" style="background:${group.card.color}"></span>
          <div class="cycle-card-copy">
            <b>${esc(group.card.name)}</b>
            <span>${fd(group.cycleStart)} – ${fd(group.statementDate)} · Due ${fd(group.dueDate)}</span>
          </div>
          <strong>${money(group.total)}</strong>
        </div>
        ${rows || '<div class="cycle-empty">No purchases logged in this statement cycle.</div>'}
      </div>
    `;
  }).join('');

  const scopeLabel=selectedCard?esc(selectedCard.name):'All cards';
  const breakdownLabel=count?`View ${count} purchase${count===1?'':'s'} across ${groups.length} card${groups.length===1?'':'s'}`:'View statement-cycle breakdown';
  return `
    <section class="glass pad col cycle-purchases-card">
      <div class="cycle-purchases-title">
        <div>
          <b>Statement Cycle Purchases</b>
          <span>${scopeLabel} · Current billing cycles</span>
        </div>
        <strong>${money(total)}</strong>
      </div>
      <details class="cycle-purchases-details">
        <summary><span>${breakdownLabel}</span><i aria-hidden="true">⌄</i></summary>
        <div class="cycle-purchases-breakdown">
          ${groupMarkup || '<div class="cycle-empty">No purchases logged in the selected statement cycles yet.</div>'}
        </div>
      </details>
    </section>
  `;
}

function selectedDateOutcomeView(selectedCard, selectedDate, loggedPurchases, purchases = []) {
  const purchaseTotal=purchases.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
  const purchaseSummary=purchases.length
    ? `<div class="selected-date-purchase-summary"><div><b>Purchases on this date</b><span>${purchases.length} purchase${purchases.length===1?'':'s'} recorded</span></div><strong>${money(purchaseTotal)}</strong></div>`
    : '<div class="selected-date-empty">No purchases recorded on this date. Tap another date to explore its activity.</div>';
  const heading=`<div class="selected-date-heading"><div><b>${WD[selectedDate.getDay()]}, ${fd(selectedDate)}</b><span class="sub">Activity for the selected date</span></div><span class="selected-date-count">${purchases.length} item${purchases.length===1?'':'s'}</span></div>`;
  const outcomeForCard=card=>{
    const outcome=stmt(card,selectedDate);
    return `<div class="item"><i class="dot" style="background:${card.color};width:12px;height:12px"></i><div class="t"><b>${esc(card.name)}</b><i>Statement closes ${fd(outcome.s)}</i></div><div class="r"><b>Pay ${fd(outcome.due)}</b><i>${diff(outcome.due,selectedDate)} days after this date</i></div></div>`;
  };
  const outcomes=selectedCard?outcomeForCard(selectedCard):S.cards.map(outcomeForCard).join('');
  const purchaseListMarkup=loggedPurchases?'<div class="selected-date-purchase-list">'+loggedPurchases+'</div>':'';
  return `<section class="glass pad col selected-date-outcome">${heading}${purchaseSummary}${purchaseListMarkup}<details class="selected-date-billing"><summary><span>Billing dates for this day</span><i aria-hidden="true">⌄</i></summary><div class="selected-date-billing-list">${outcomes||'<div class="cycle-empty">Add a card to see its billing dates.</div>'}</div></details></section>`;
}

function upcomingPaymentsData(selectedCard) {
  // Upcoming obligations only include active, unpaid purchases.
  const purchases = S.buys.filter(buy => !buy.paid);
  const cards = selectedCard ? [selectedCard] : S.cards;

  return cards.flatMap(card => {
    const entries = [];
    // Keep unpaid purchases visible under the due date of the statement
    // cycle each purchase actually belongs to, including previous cycles.
    const purchaseGroups = new Map();
    purchases.filter(buy => buy.card === card.id).forEach(buy => {
      const date = pd(buy.date);
      if (!(date instanceof Date) || Number.isNaN(+date)) return;
      const dueDate = stmt(card, date).due;
      const key = [dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()].join("-");
      if (!purchaseGroups.has(key)) purchaseGroups.set(key, { dueDate, details: [] });
      purchaseGroups.get(key).details.push({
        kind: "purchase",
        title: buy.note || "Purchase",
        subtitle: [fd(date), buy.category || "Others"].join(" · "),
        amount: Number(buy.amt) || 0,
        date
      });
    });
    purchaseGroups.forEach(group => {
      entries.push({
        card,
        amount: group.details.reduce((sum, item) => sum + item.amount, 0),
        dueDate: group.dueDate,
        purchaseCount: group.details.length,
        installmentCount: 0,
        details: group.details,
        type: "purchase"
      });
    });

    S.inst.filter(plan => plan.card === card.id).forEach(plan => {
      const schedule = installmentMonths(plan);
      const paid = Array.isArray(plan.paidMonths) ? plan.paidMonths : [];
      const nextIndex = schedule.findIndex((date, index) => !paid[index]);
      if (nextIndex < 0) return;

      const monthly = Number(plan.monthly) || (Number(plan.totalPayable) || Number(plan.total)) / Math.max(1, Number(plan.term));
      if (!(monthly > 0)) return;

      const installmentDate = schedule[nextIndex];
      const installmentDue = stmt(card, installmentDate).due;
      const detail = {
        kind: "installment",
        title: plan.note || "Installment plan",
        subtitle: (installmentDate.toLocaleDateString("en-PH", { month: "short", year: "numeric" })) + " · Monthly installment",
        amount: monthly,
        date: installmentDate
      };
      const existing = entries.find(entry => +entry.dueDate === +installmentDue);
      if (existing) {
        existing.amount += monthly;
        existing.installmentCount += 1;
        existing.details.push(detail);
      } else {
        entries.push({
          card,
          amount: monthly,
          dueDate: installmentDue,
          purchaseCount: 0,
          installmentCount: 1,
          details: [detail],
          type: "installment"
        });
      }
    });

    return entries;
  }).sort((a, b) => a.dueDate - b.dueDate);
}
function upcomingPaymentsMonthRange(offset) {
  const start = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const end = new Date(today.getFullYear(), today.getMonth() + offset + 1, 1);
  return { start, end };
}
function upcomingPaymentsForMonth(entries, offset) {
  const range = upcomingPaymentsMonthRange(offset);
  return entries.filter(item => item.dueDate >= range.start && item.dueDate < range.end);
}
function upcomingPaymentsTotal(selectedCard) {
  return upcomingPaymentsForMonth(upcomingPaymentsData(selectedCard), 0).reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );
}
function upcomingPaymentsCurrentMonthCount(selectedCard) {
  return new Set(upcomingPaymentsForMonth(upcomingPaymentsData(selectedCard), 0).map(item => item.card.id)).size;
}
function upcomingPaymentsView(selectedCard) {
  const entries = upcomingPaymentsData(selectedCard);
  const currentEntries = upcomingPaymentsForMonth(entries, 0);
  const nextEntries = upcomingPaymentsForMonth(entries, 1);
  const visibleEntries = [...currentEntries, ...nextEntries];
  const expanded = S.upcomingPaymentsExpanded;
  const next = visibleEntries[0];
  const cardCount = new Set(visibleEntries.map(item => item.card.id)).size;

  const monthInfo = offset => {
    const date = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
    const title = date.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
    return { key, title, label: title + (offset === 0 ? " · This month" : " · Next month") };
  };

  const renderDetails = item => (item.details || []).map(detail => `
    <div class="upcoming-payment-detail">
      <div class="upcoming-payment-detail-copy">
        <b>${esc(detail.title)}</b>
        <span>${esc(detail.subtitle)}</span>
      </div>
      <strong>${money(detail.amount)}</strong>
    </div>
  `).join("");

  const renderRows = items => items.map(item => {
    const detailsLabel = [
      item.purchaseCount ? item.purchaseCount + " purchase" + (item.purchaseCount === 1 ? "" : "s") : "",
      item.installmentCount ? item.installmentCount + " installment" + (item.installmentCount === 1 ? "" : "s") : ""
    ].filter(Boolean).join(" + ");
    const key = item.card.id + "_" + item.dueDate.getFullYear() + "_" + item.dueDate.getMonth() + "_" + item.dueDate.getDate();
    const isOpen = !!S.upcomingPaymentsCards[key];

    return `
      <div class="upcoming-payment-card-group ${isOpen ? "is-open" : ""}">
        <button class="upcoming-payment-card-toggle" type="button" data-a="upcomingCardToggle" data-v="${key}" aria-expanded="${isOpen ? "true" : "false"}">
          <span class="dot" style="background:${item.card.color}"></span>
          <span class="upcoming-payment-card-copy">
            <b>${esc(item.card.name)}</b>
            <span>Due ${fd(item.dueDate)} · ${detailsLabel}</span>
          </span>
          <strong>${money(item.amount)}</strong>
          <svg class="upcoming-chevron ${isOpen ? "is-open" : ""}" width="10" height="5" viewBox="0 0 10 5" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M0.75 0.750008L3.80719 3.8072C4.32789 4.3279 5.17211 4.3279 5.69281 3.8072L8.75 0.750008" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
        ${isOpen ? `<div class="upcoming-payment-details">${renderDetails(item)}</div>` : ""}
      </div>
    `;
  }).join("");

  const renderMonth = (items, offset) => {
    const month = monthInfo(offset);
    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
    const isOpen = !!S.upcomingPaymentsMonths[month.key];

    return `
      <div class="upcoming-payment-month ${isOpen ? "is-open" : ""}">
        <button class="upcoming-payment-month-toggle" type="button" data-a="upcomingMonthToggle" data-v="${month.key}" aria-expanded="${isOpen ? "true" : "false"}">
          <span>${month.label}</span>
          <strong>${money(subtotal)}</strong>
          <svg class="upcoming-chevron ${isOpen ? "is-open" : ""}" width="10" height="5" viewBox="0 0 10 5" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M0.75 0.750008L3.80719 3.8072C4.32789 4.3279 5.17211 3.8072 5.69281 3.8072L8.75 0.750008" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
        ${isOpen ? `
          <div class="upcoming-payment-month-content">
            ${items.length ? renderRows(items) : '<div class="upcoming-payments-empty">No payments due this month.</div>'}
          </div>
        ` : ""}
      </div>
    `;
  };

  return `
    <section class="upcoming-payments">
      <div class="upcoming-payments-header">
        <div class="upcoming-payments-heading">
          <b>Upcoming Payments</b>
          <button class="upcoming-payments-toggle" type="button" data-a="upcomingToggle" aria-label="${expanded ? "Collapse" : "Expand"} upcoming payments" aria-expanded="${expanded ? "true" : "false"}">
            <svg class="upcoming-chevron ${expanded ? "is-open" : ""}" width="10" height="5" viewBox="0 0 10 5" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M0.75 0.750008L3.80719 3.8072C4.32789 4.3279 5.17211 4.3279 5.69281 3.8072L8.75 0.750008" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
        <div class="upcoming-payments-subtitle">
          <span>${cardCount} card${cardCount === 1 ? "" : "s"} with payments this month or next</span>
        </div>
        <div class="upcoming-payments-next">
          <span>Next payment</span>
          <strong>${next ? esc(next.card.name) + " · " + fd(next.dueDate) + " · " + money(next.amount) : "No payments scheduled"}</strong>
        </div>
      </div>
      ${expanded ? `
        <div class="upcoming-payments-list">
          ${renderMonth(currentEntries, 0)}
          ${renderMonth(nextEntries, 1)}
          <span class="upcoming-payments-note">Includes statement-cycle purchases and the next unpaid installment due in each month.</span>
        </div>
      ` : ""}
    </section>
  `;
}

function calView(){
  const y=S.m.getFullYear(),
  mo=S.m.getMonth(),
  lead=new Date(y,mo,1).getDay(),
  n=dim(y,mo);
  const fc=S.cards.find(c=>c.id===S.f);
  let cells='',
  g=-1,
  last=null;
  for(let i=0;i<lead;i++)cells+='<span></span>';
  for(let d=1;d<=n;d++){
    const dt=new Date(y,mo,d);
    let inner='',sty='',eventLabels=[];
    if(fc){
      const {s}=stmt(fc,dt);
      const cutDay=s.getDate();
      const prev=mk(s.getFullYear(),s.getMonth()-1,fc.cut);
      const inWindow=dt>=new Date(prev.getFullYear(),prev.getMonth(),prev.getDate()+1)&&dt<=s;
      if(inWindow)sty=`background:${fc.color}18`;
      if(d===cutDay){inner+=`<i class="ring" style="border-color:${fc.color}" aria-hidden="true"></i>`;eventLabels.push(`Statement closes for ${fc.name}`);}
      const dueToday=[-2,-1,0].some(offset=>{const statement=mk(y,mo+offset,fc.cut);return +dueForStatement(fc,statement)===+dt;});
      if(dueToday){inner+=`<i class="sq" style="background:${fc.color}" aria-hidden="true"></i>`;eventLabels.push(`Payment due for ${fc.name}`);}
    }else{
      const markers=S.cards.map(c=>{
        const parts=[];
        if(c.cut===d){parts.push(`<i class="ring" style="border-color:${c.color}" aria-hidden="true"></i>`);eventLabels.push(`Statement cutoff for ${c.name}`);}
        const dueToday=[-2,-1,0].some(offset=>{const statement=mk(y,mo+offset,c.cut);return +dueForStatement(c,statement)===+dt;});
        if(dueToday){parts.push(`<i class="sq" style="background:${c.color}" aria-hidden="true"></i>`);eventLabels.push(`Payment due for ${c.name}`);}
        return parts.join('');
      }).join('');
      inner=markers?`<div class="mk">${markers}</div>`:'';
    }
    const dayPurchases=S.buys.filter(b=>b.date===iso(dt)&&cardOf(b.card)&&(!fc||b.card===fc.id));
    const pm=dayPurchases.map(b=>`<i class="dm" style="background:${cardOf(b.card).color}" aria-hidden="true"></i>`).join('');
    if(pm){inner+=`<div class="mk">${pm}</div>`;eventLabels.push(`${dayPurchases.length} purchase${dayPurchases.length===1?'':'s'} logged`);}
    const cls='day'+(+dt===+today?' today':'')+(+dt===+S.sel?' sel':'');
    const accessibleDate=dt.toLocaleDateString('en-PH',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
    const accessibleLabel=eventLabels.length?`${accessibleDate}. ${eventLabels.join('. ')}.`:accessibleDate;
    cells+=`<button class="${cls}" style="${sty}" data-a="sel" data-v="${y},${mo},${d}" aria-label="${esc(accessibleLabel)}" title="${esc(accessibleLabel)}"><span>${d}</span>${inner}</button>`
  }
  const monthKey=iso(new Date(y,mo,1)).slice(0,7);
  const ranked=[...S.cards].sort((a,b)=>S.buys.filter(x=>x.card===b.id&&x.date.startsWith(monthKey)).reduce((t,x)=>t+(+x.amt||0),0)-S.buys.filter(x=>x.card===a.id&&x.date.startsWith(monthKey)).reduce((t,x)=>t+(+x.amt||0),0));
  const top=ranked.slice(0,2),
  other=ranked.slice(2);
  const chipFor=c=>`<button class="chip ${S.f===c.id?'on':''}" data-a="f" data-v="${c.id}">
    <i class="dot" style="background:${c.color}">
    </i>${esc(c.name)}</button>`;
  const chips=`<button class="chip ${S.f==='all'?'on':''}" data-a="f" data-v="all">All cards</button>`+top.map(chipFor).join('')+(other.length?`<button class="chip more-chip" data-a="more" aria-expanded="${S.moreCards}" aria-label="Show other cards">${S.moreCards?'Hide other cards':'Other cards ('+other.length+')'}</button>${S.moreCards?`<div class="more-menu">${
    other.map(chipFor).join('')
  }
  </div>`:''}`:'');
  const db=S.buys.filter(b=>b.date===iso(S.sel)&&cardOf(b.card)&&(!fc||b.card===fc.id));
  const dbl=db.map(buyRow).join('');
  // Calendar-month purchases only. Installment payments are tracked separately
  // in the Installments section so they are not mixed into purchase spending.
  const calendarPurchases=[...S.buys,...S.archiveBuys].filter(buy=>
    buy.date.startsWith(monthKey)&&cardOf(buy.card)&&(!fc||buy.card===fc.id)
  );
  const calendarMonthTotal=calendarPurchases.reduce(
    (sum,buy)=>sum+(+buy.amt||0),
    0
  );

  // Statement-cycle spending uses each card's active cycle as of today,
  // independent of the calendar month currently being viewed.
  const cardsInScope=fc?[fc]:S.cards;
  const activeCyclePurchases=cardsInScope.flatMap(card=>{
    const statement=stmt(card,today).s;
    const previousCutoff=mk(statement.getFullYear(),statement.getMonth()-1,card.cut);
    const cycleStart=new Date(previousCutoff.getFullYear(),previousCutoff.getMonth(),previousCutoff.getDate()+1);
    return [...S.buys,...S.archiveBuys].filter(buy=>
      buy.card===card.id&&pd(buy.date)>=cycleStart&&pd(buy.date)<=statement
    );
  });
  const statementCycleTotal=activeCyclePurchases.reduce((sum,buy)=>sum+(+buy.amt||0),0);
  const statementCycleCount=activeCyclePurchases.length;
  const monthLabel=MO[mo]+' '+y;
  const greeting=now.getHours()<12?'Good morning':now.getHours()<18?'Good afternoon':'Good evening';
  const firstName=(S.name.trim()||cloudUser?.user_metadata?.full_name||cloudUser?.email?.split('@')[0]||'').trim().split(/\s+/)[0];
  let hero='';
  if(fc){
    const selected=stmt(fc,S.sel),
    prev=mk(selected.s.getFullYear(),selected.s.getMonth()-1,fc.cut),
    start=new Date(prev.getFullYear(),prev.getMonth(),prev.getDate()+1),
    cut=selected.s;
    const span=Math.max(1,diff(cut,start)+1),
    elapsed=Math.max(0,Math.min(span,diff(S.sel,start)+1)),
    pct=Math.round(elapsed/span*100);
    const buyingOn=selected.s,
    daysToCut=diff(cut,S.sel);
    const status=S.sel<=cut?'This purchase falls before/at the cutoff.':'This date falls after the cutoff.';
    hero=`<div class="glass pad col cycle-hero">
    <div class="col" style="gap:4px">
    <b style="font-size:18px">${esc(fc.name)} · purchase timing</b>
    <span class="sub">${status} A purchase on ${fd(S.sel)} is assigned to the statement closing ${fd(selected.s)} and due ${fd(selected.due)}.</span>
    </div>
    <div class="cycle-track">
    <div class="cycle-fill" style="width:${pct}%">
    </div>
    </div>
    <div class="milestones">
    <div class="mile">
    <b>Purchase window</b>
    <span>${fd(start)} – ${fd(cut)}</span>
    </div>
    <div class="mile">
    <b>Statement / cutoff</b>
    <span>${fd(cut)}</span>
    </div>
    <div class="mile">
    <b>Payment due</b>
    <span>${fd(selected.due)}</span>
    </div>
    </div>
    <div class="eventline">
    <span>
    <i class="ring" style="border-color:${fc.color}">
    </i> Cutoff/statement</span>
    <span>
    <i class="sq" style="background:${fc.color}">
    </i> Payment due</span>
    <span>
    <i class="dm" style="background:${fc.color}">
    </i> Logged purchase</span>
    </div>
    <span class="sub">${daysToCut>=0?daysToCut+' days until cutoff':'Cutoff passed for this statement'}. Select another date to see its payment outcome.</span>
    </div>`;
  }
  return `<section class="home-top">
    <div class="home-greeting"><div class="home-greeting-copy"><span class="sub">${greeting},</span><h1>${esc(firstName||'Welcome')} <span aria-hidden="true">👋</span></h1></div>
      <div class="home-greeting-actions">${syncIndicatorMarkup()}<button class="profile-shortcut" data-a="searchNav" data-v="prof" aria-label="Open profile">${ICON.prof}</button></div></div>
    <div class="home-search"><span class="home-search-icon" aria-hidden="true">⌕</span>
      <input id="home-search-input" type="search" value="${esc(S.search)}" placeholder="Search cards, transactions, or pages..." autocomplete="off" aria-label="Search cards, transactions, or pages">
      <kbd>⌘ K</kbd><div class="search-results" id="home-search-results" role="listbox">${searchSuggestions(S.search)}</div></div>
  </section>
  <section class="spending-hero bills-summary">
    <div class="spending-hero-top">
      <span>${fc ? esc(fc.name) + ' · ' : ''}${new Date(today.getFullYear(), today.getMonth(), 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</span>
      <span class="spending-live-dot"></span>
    </div>
    <span class="spending-label">Due this month</span>
    <strong class="spending-total">${money(upcomingPaymentsTotal(fc))}</strong>
    <div class="spending-meta">
      <span class="spending-meta-pill">${upcomingPaymentsCurrentMonthCount(fc)} card${upcomingPaymentsCurrentMonthCount(fc) === 1 ? '' : 's'} due this month</span>
      <span>Due dates vary by card</span>
    </div>
    <button class="bills-summary-manage" type="button" data-a="searchNav" data-v="pay">
      <span><b>Manage bills</b><small>View statements and mark purchases paid</small></span>
      <span class="bills-summary-manage-link">View payments <span aria-hidden="true">→</span></span>
    </button>
  </section>
 ${upcomingPaymentsView(fc)}
 <div class="chips">${chips}</div>
 ${hero}
 <div class="glass pad col">
  <div class="nav">
    <button class="ib" data-a="mo" data-v="-1" aria-label="Previous month">‹</button>
    <button class="month-title ${S.monthExpanded?'open':''}" data-a="monthExpand" aria-expanded="${S.monthExpanded}">${['January','February','March','April','May','June','July','August','September','October','November','December'][mo]} ${y}<span class="chev">⌄</span>
    </button>
    <button class="ib" data-a="mo" data-v="1" aria-label="Next month">›</button>
    </div>${S.monthExpanded?`<div class="col" style="gap:8px"><div class="row" style="justify-content:center"><button class="ib" data-a="yr" data-v="-1">‹</button><b style="font-size:18px">${
    y
  }
  </b><button class="ib" data-a="yr" data-v="1">›</button></div><div class="month-overview">${
    MO.map((mn,i)=>`<button class="month-tile ${i===mo?'on':''}" data-a="pickMonth" data-v="${i}">${mn}</button>`).join('')
  }
  </div></div>`:''}
  <div class="grid calendar-touch" id="calendarGrid">${WD.map(w=>`<div class="wd">${
    w[0]
  }
  </div>`).join('')}${cells}</div>
  <details class="calendar-guide">
    <summary><span>How to read this calendar</span><span class="calendar-guide-hint">3 event types <i aria-hidden="true">⌄</i></span></summary>
    <div class="calendar-guide-list">
      <div><i class="ring" aria-hidden="true"></i><span><b>Statement date</b><small>Your card billing cycle closes.</small></span></div>
      <div><i class="sq" aria-hidden="true"></i><span><b>Payment due</b><small>The date your card payment is due.</small></span></div>
      <div><i class="dm" aria-hidden="true"></i><span><b>Purchase activity</b><small>A purchase you recorded on that day.</small></span></div>
    </div>
    <p>Marker colors match your card colors. Tap any date to see its activity.</p>
  </details>
 ${selectedDateOutcomeView(fc, S.sel, dbl, db)}
 ${statementCyclePurchasesView(fc, S.sel)}
 </div>`
}
function installmentMonths(i){
  const start=pd(i.date);
  const out=[];
  for(let n=0;n<+i.term;n++){
    out.push(new Date(start.getFullYear(),start.getMonth()+n,1));
  }
  return out;
}
function installmentView(){
  const active=S.inst.filter(i=>cardOf(i.card));
  if(!active.length)return '<div class="empty">No installment purchases yet. Add one from + Log purchase.</div>';
  return active.map(i=>{
    const c=cardOf(i.card),m=+i.term,monthly=+i.monthly||(+i.totalPayable||+i.total)/m,rate=+i.rate||0,paid=Array.isArray(i.paidMonths)?i.paidMonths:[],end=new Date(pd(i.date).getFullYear(),pd(i.date).getMonth()+m-1,1),paidCount=paid.filter(Boolean).length,remaining=m-paidCount,expanded=!!S.instExpanded[i.id];const months=installmentMonths(i).map((dt,n)=>`<div class="item" style="padding:7px 0">
    <div class="t">
    <b>${n+1}/${m} · ${MO[dt.getMonth()]} ${dt.getFullYear()}</b>
    <i>${money(monthly)}</i>
    </div>
    <button class="paid-toggle ${paid[n]?'':'unpaid'}" data-a="instPaid" data-v="${i.id}" data-n="${n}">${paid[n]?'Paid ✓':'Mark paid'}</button>
    </div>`).join('');return `<div class="col" style="gap:8px;border-top:1px solid var(--line);padding:12px 0">
    <div class="row" style="align-items:flex-start">
    <i class="dot" style="background:${c.color};width:14px;height:14px;margin-top:5px">
    </i>
    <div class="t">
    <b>${esc(i.note||'Installment purchase')}</b>
    <i>
    <br>${esc(c.name)} · ${money(i.total)} principal · ${m}-month installment · ${rate}% flat annual rate</i>
    <i>Total payable ${money(i.totalPayable||monthly*m)} · ${paidCount}/${m} paid · ${remaining} remaining · Ends ${MO[end.getMonth()]} ${end.getFullYear()}</i>
    </div>
    <div class="r">
    <b>${money(monthly)}/mo</b>
    <i>${money(monthly*remaining)} unpaid</i>
    </div>
    </div>
    <button class="paid-toggle unpaid" style="align-self:flex-start" data-a="instExpand" data-v="${i.id}">${expanded?'Hide monthly payments ▲':'Show monthly payments ▼'}</button>${expanded?`<div class="col" style="gap:0">${
      months
    }
    </div>`:''}${remaining===0?`<button class="btn g archive-action" style="padding:8px 10px;display:flex;align-items:center;gap:8px" data-a="archiveInst" data-v="${i.id}" title="Archive completed installment" aria-label="Archive completed installment"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 12c0-.466 0-.699.076-.883.102-.245.297-.44.541-.541C9.801 10.5 10.034 10.5 10.5 10.5h3c.466 0 .699 0 .883.076.245.102.44.297.541.541C15 11.301 15 11.534 15 12s0 .699-.076.883c-.102.245-.297.44-.541.541C14.199 13.5 13.966 13.5 13.5 13.5h-3c-.466 0-.699 0-.883-.076-.245-.102-.44-.297-.541-.541C9 12.699 9 12.466 9 12Z" stroke="currentColor" stroke-width="1.5"/><path d="M20.5 7V13c0 3.771 0 5.657-1.172 6.828C18.157 21 16.271 21 12.5 21h-1c-3.771 0-5.657 0-6.828-1.172C3.5 18.657 3.5 16.771 3.5 13V7M2 5c0-.943 0-1.414.293-1.707C2.586 3 3.057 3 4 3h16c.943 0 1.414 0 1.707.293C22 3.586 22 4.057 22 5s0 1.414-.293 1.707C21.414 7 20.943 7 20 7H4c-.943 0-1.414 0-1.707-.293C2 6.414 2 5.943 2 5Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg> <span>Archive completed plan</span></button>`:''}<button class="btn d" style="padding:8px 10px" data-a="idel" data-v="${i.id}">Delete installment</button>
    </div>`
  }
  ).join('');
}
function analyticsView(){
 const month=S.analyticsMonth||iso(today).slice(0,7),[yy,mm]=month.split('-').map(Number),prevKey=iso(new Date(yy,mm-2,1)).slice(0,7);
 const purchases=[...S.buys,...S.archiveBuys].filter(b=>b.date?.startsWith(month)&&cardOf(b.card)),paid=[...S.inst,...S.archiveInst].flatMap(i=>{if(!cardOf(i.card))return[];const m=+i.monthly||(+i.totalPayable||+i.total)/Math.max(1,+i.term);return installmentMonths(i).flatMap((d,n)=>i.paidMonths?.[n]&&iso(d).slice(0,7)===month?[{amount:m,category:'Installment'}]:[])}),entries=[...purchases.map(b=>({amount:+b.amt||0,category:b.category||'Others'})),...paid],total=entries.reduce((s,x)=>s+x.amount,0);
 const prev=[...S.buys,...S.archiveBuys].filter(b=>b.date?.startsWith(prevKey)&&cardOf(b.card)).reduce((s,b)=>s+(+b.amt||0),0)+[...S.inst,...S.archiveInst].flatMap(i=>installmentMonths(i).map((d,n)=>({d,i,n}))).filter(x=>x.i.paidMonths?.[x.n]&&iso(x.d).slice(0,7)===prevKey).reduce((s,x)=>s+(+x.i.monthly||(+x.i.totalPayable||+x.i.total)/Math.max(1,+x.i.term)),0);
 const change=prev?(total-prev)/prev*100:null,cats=[...new Set([...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[]),'Installment'])].map(name=>({name,total:entries.filter(x=>x.category===name).reduce((s,x)=>s+x.amount,0)})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total),palette=['#007aff','#34c759','#ff9500','#af52de','#ff3b30','#5ac8fa','#ff2d55','#8e8e93'];
 const trend=Array.from({length:6},(_,n)=>{const d=new Date(yy,mm-1-5+n,1),k=iso(d).slice(0,7),p=[...S.buys,...S.archiveBuys].filter(b=>b.date?.startsWith(k)&&cardOf(b.card)).reduce((s,b)=>s+(+b.amt||0),0),i=[...S.inst,...S.archiveInst].flatMap(x=>installmentMonths(x).map((dt,j)=>({dt,x,j}))).filter(x=>x.x.paidMonths?.[x.j]&&iso(x.dt).slice(0,7)===k).reduce((s,x)=>s+(+x.x.monthly||(+x.x.totalPayable||+x.x.total)/Math.max(1,+x.x.term)),0);return{label:MO[d.getMonth()],value:p+i}});
 const maxTrend=Math.max(1,...trend.map(x=>x.value)),latest=S.cards.map(c=>({c,r:S.reconciliations.filter(x=>x.card===c.id).sort((a,b)=>new Date(b.date)-new Date(a.date))[0]})),known=latest.filter(x=>x.r&&+x.c.limit>0),limit=known.reduce((s,x)=>s+(+x.c.limit||0),0),balance=known.reduce((s,x)=>s+(+x.r.actual||0),0),util=limit?balance/limit*100:0,plans=S.inst.filter(i=>cardOf(i.card)),remaining=plans.reduce((s,i)=>s+(+i.monthly||(+i.totalPayable||+i.total)/Math.max(1,+i.term))*Math.max(0,+i.term-(i.paidMonths||[]).filter(Boolean).length),0),commit=plans.reduce((s,i)=>s+(+i.monthly||(+i.totalPayable||+i.total)/Math.max(1,+i.term)),0);
 const section=S.analyticsSection||"overview";
 const spendingMarkup=`
 <div class="glass pad col">
  <div class="row" style="justify-content:space-between"><b style="font-size:18px">Monthly spending</b><input id="analyticsMonth" type="month" value="${esc(month)}" style="max-width:155px;padding:8px;border-radius:10px;background:rgba(120,120,128,.12)"></div>
  <div class="col" style="gap:4px"><span class="sub">TOTAL SPENDING</span><strong style="font-size:32px;font-variant-numeric:tabular-nums">${money(total)}</strong><span class="sub">${entries.length} entries · ${change===null?'No previous-month comparison':(change>0?'+':'')+change.toFixed(1)+'% vs previous month'}</span></div>
  <div class="analytics-bars">${trend.map(x=>`<div class="analytics-bar-col"><div class="analytics-bar" style="height:${Math.max(3,x.value/maxTrend*100)}%" title="${money(x.value)}"></div><small>${x.label}</small></div>`).join('')}</div>
  <b>Category breakdown</b>${cats.length?cats.map((x,n)=>`<div class="col" style="gap:5px"><div class="row" style="justify-content:space-between"><span>${esc(x.name)}</span><b>${money(x.total)}</b></div><div class="analytics-track"><span style="width:${total?x.total/total*100:0}%;background:${palette[n%palette.length]}"></span></div></div>`).join(''):'<div class="empty">No categorized spending for this month.</div>'}
  <span class="sub">Purchases count on purchase date. Installments count only when marked paid, preventing duplicate purchase totals.</span>
 </div>`;
 const creditMarkup=`
 <div class="glass pad col"><div class="row" style="justify-content:space-between"><b style="font-size:18px">Credit utilization</b><button class="btn g" style="padding:7px 10px" data-a="searchNav" data-v="prof">Reconcile</button></div>
 ${known.length?`<div class="util-ring" style="--util:${Math.min(100,util)}%"><div><b>${util.toFixed(1)}%</b><small>UTILIZED</small></div></div><div class="feature-grid"><div class="feature-stat"><small>Reconciled limits</small><b>${money(limit)}</b></div><div class="feature-stat"><small>Outstanding</small><b>${money(balance)}</b></div><div class="feature-stat"><small>Available</small><b>${money(Math.max(0,limit-balance))}</b></div><div class="feature-stat"><small>Cards reconciled</small><b>${known.length}/${S.cards.length}</b></div></div>${latest.map(x=>{const p=x.r&&+x.c.limit>0?+x.r.actual/+x.c.limit*100:null;return`<div class="col" style="gap:5px"><div class="row" style="justify-content:space-between"><b>${esc(x.c.name)}</b><span class="sub">${p===null?'No balance':p.toFixed(1)+'%'}</span></div><div class="analytics-track"><span style="width:${Math.min(100,p||0)}%;background:${p>=70?'#ff3b30':p>=35?'#ff9500':'#34c759'}"></span></div><span class="sub">${x.r?money(x.r.actual)+' · limit '+money(x.c.limit)+' · updated '+new Date(x.r.date).toLocaleDateString('en-PH'):'Add limit and reconcile this card'}</span></div>`}).join('')}`:'<div class="empty">Add each card’s credit limit, then save a statement reconciliation in Profile to establish its outstanding balance.</div>'}
 <span class="sub">Only cards with both a credit limit and a saved reconciliation are included. These are manually reconciled statement balances, not live bank balances.</span></div>`;
 const installmentsMarkup=`
 <div class="glass pad col"><div class="row" style="justify-content:space-between"><b style="font-size:18px">Installments</b><span class="badge">${plans.length} active</span></div>
 <div class="feature-grid"><div class="feature-stat"><small>Remaining scheduled payments</small><b>${money(remaining)}</b></div><div class="feature-stat"><small>Monthly commitment</small><b>${money(commit)}</b></div></div>
 ${plans.length?plans.map(i=>{const pc=(i.paidMonths||[]).filter(Boolean).length,t=+i.term,m=+i.monthly||(+i.totalPayable||+i.total)/Math.max(1,t),left=Math.max(0,t-pc),open=!!S.instExpanded[i.id],c=cardOf(i.card);return`<div class="installment-compact"><button class="installment-summary" data-a="instExpand" data-v="${i.id}"><span class="dot" style="background:${c.color}"></span><span class="t"><b>${esc(i.note||'Installment plan')}</b><i>${esc(c.name)} · ${pc}/${t} paid</i></span><span class="r"><b>${money(m)}/mo</b><i>${left} left</i></span><span>${open?'⌃':'⌄'}</span></button><div class="analytics-track"><span style="width:${pc/Math.max(1,t)*100}%"></span></div>${open?`<div class="col" style="gap:6px;padding:8px 4px">${installmentMonths(i).map((d,n)=>`<div class="row" style="justify-content:space-between"><span class="sub">${n+1}/${t} · ${MO[d.getMonth()]} ${d.getFullYear()}</span><button class="paid-toggle ${i.paidMonths?.[n]?'':'unpaid'}" data-a="instPaid" data-v="${i.id}" data-n="${n}">${i.paidMonths?.[n]?'Paid ✓':'Mark paid'}</button></div>`).join('')}</div>`:''}</div>`}).join(''):'<div class="empty">No active installment plans.</div>'}
 <button class="btn g" data-a="searchNav" data-v="pay">Open payments and full installment list</button></div>`;
 const overviewMarkup=`
 <div class="analytics-quick-stats">
  <div class="feature-stat"><small>Credit utilization</small><b>${known.length?util.toFixed(1)+'%':'Not reconciled'}</b></div>
  <div class="feature-stat"><small>Monthly installment commitment</small><b>${money(commit)}</b></div>
 </div>
 ${spendingMarkup}`;
 const planningMarkup=`
 ${recurringView()}
 ${savingsGoalsView()}
 ${financialHealthView()}
 ${forecastView()}`;
 const sections=[["overview","Overview"],["credit","Credit"],["planning","Planning"]];
 return `
 <div class="head"><div class="col" style="gap:4px"><h1>Analytics</h1><span class="sub">Spending, credit and financial planning</span></div></div>
 <div class="analytics-section-nav" role="tablist" aria-label="Analytics sections">
  ${sections.map(([id,label])=>`<button type="button" role="tab" aria-selected="${section===id}" class="analytics-section-tab ${section===id?'active':''}" data-a="analyticsSection" data-v="${id}">${label}</button>`).join('')}
 </div>
 <div class="analytics-section-content">
  ${section==="overview"?overviewMarkup:section==="credit"?creditMarkup+installmentsMarkup:planningMarkup}
 </div>`;
}

function paymentBillsView(){
  const category=S.categoryFilter||"all";
  const purchases=S.buys.filter(buy=>!buy.paid&&cardOf(buy.card));
  const groups=new Map();
  purchases.forEach(buy=>{
    const card=cardOf(buy.card),statement=stmt(card,pd(buy.date)),due=statement.due;
    const key=card.id+"_"+iso(due);
    if(!groups.has(key))groups.set(key,{key,card,due,purchases:[]});
    groups.get(key).purchases.push(buy);
  });
  const allGroups=[...groups.values()].sort((x,y)=>x.due-y.due);
  const visibleGroups=allGroups.map(group=>({...group,purchases:group.purchases.filter(buy=>category==="all"||(buy.category||"Others")===category)})).filter(group=>group.purchases.length);
  const unpaidAll=purchases.filter(buy=>!buy.paid);
  const nextUnpaid=[...unpaidAll].sort((x,y)=>stmt(cardOf(x.card),pd(x.date)).due-stmt(cardOf(y.card),pd(y.date)).due);
  const next=nextUnpaid[0],nextCard=next?cardOf(next.card):null,nextDue=next?stmt(nextCard,pd(next.date)).due:null;
  const totalUnpaid=unpaidAll.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
  const categories=[...new Set([...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[]),"Others"])];
  const rows=visibleGroups.map(group=>{
    const key=group.key,isOpen=!!S.paymentGroups?.[key];
    const total=group.purchases.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
    const unpaid=group.purchases.filter(buy=>!buy.paid).reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
    const pendingCount=group.purchases.filter(buy=>!buy.paid).length;
    const overdue=group.due<today&&pendingCount>0;
    const details=group.purchases.slice().sort((x,y)=>x.date.localeCompare(y.date)).map(buy=>`
      <div class="payment-purchase-row ${buy.paid?"is-paid":""}">
        <span class="dot" style="background:${group.card.color}"></span>
        <div class="payment-purchase-copy">
          <b>${esc(buy.note||"Purchase")}</b>
          <span>${fd(pd(buy.date))} · ${esc(buy.category||"Others")}</span>
        </div>
        <strong>${money(buy.amt||0)}</strong>
        <button class="paid-toggle ${buy.paid?"":"unpaid"} payment-mark-button" data-a="togglePaid" data-v="${buy.id}">${buy.paid?"Paid ✓":"Mark paid"}</button>
      </div>
    `).join("");
    return `
      <section class="payment-bill-group ${isOpen?"is-open":""}">
        <button class="payment-bill-toggle" type="button" data-a="paymentGroupToggle" data-v="${key}" aria-expanded="${isOpen}">
          <span class="dot" style="background:${group.card.color}"></span>
          <span class="payment-bill-copy">
            <b>${esc(group.card.name)}</b>
            <span>Due ${fd(group.due)} · ${pendingCount?pendingCount+" unpaid":"Fully paid"} · ${group.purchases.length} purchase${group.purchases.length===1?"":"s"}</span>
          </span>
          <span class="payment-bill-total">
            <strong>${money(unpaid)}</strong>
            ${overdue?'<small class="payment-overdue">Overdue</small>':pendingCount?'<small>Remaining</small>':'<small class="payment-paid-label">Paid</small>'}
          </span>
          <span class="payment-bill-chevron">${isOpen?"−":"+"}</span>
        </button>
        ${isOpen?`<div class="payment-bill-details">${details}<div class="payment-bill-footer"><span>${pendingCount} unpaid · ${money(total)} total purchases</span>${pendingCount?'<span>Mark purchases individually</span>':'<span class="payment-paid-label">Statement purchases settled</span>'}</div></div>`:""}
      </section>
    `;
  }).join("");
  return `
    <section class="glass pad col payment-bills-section">
      <div class="payment-bills-heading"><div><b>Bills by card</b><span>Sorted by closest due date</span></div><strong>${money(totalUnpaid)}<small>Total unpaid</small></strong></div>
      <button type="button" class="payment-category-trigger" data-a="categorySheetOpen" aria-haspopup="dialog" aria-expanded="${!!S.categorySheetOpen}">
        <span><i class="fa-solid fa-sliders" aria-hidden="true"></i> ${category==="all"?"All categories":esc(category)}</span>
        <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
      </button>
      ${S.categorySheetOpen?`<div class="scrim payment-category-scrim" data-a="categorySheetClose">
        <section class="sheet payment-category-sheet" role="dialog" aria-modal="true" aria-label="Filter bills by category">
          <div class="row" style="justify-content:space-between;align-items:center"><div class="col" style="gap:3px"><b style="font-size:18px">Filter by category</b><span class="sub">Choose which purchases to show</span></div><button class="ib" type="button" data-a="categorySheetClose" aria-label="Close">×</button></div>
          <label class="payment-category-search"><i class="fa-solid fa-search" aria-hidden="true"></i><input id="payment-category-search" type="search" value="${esc(S.categorySearch||"")}" placeholder="Search categories..." autocomplete="off"></label>
          <div class="payment-category-options">
            ${["all",...categories].filter(name=>!S.categorySearch||((name==="all"?"All categories":name).toLowerCase().includes(S.categorySearch.toLowerCase()))).map(name=>`<button type="button" class="payment-category-option ${category===name?"selected":""}" data-a="categoryFilter" data-v="${esc(name)}"><span>${name==="all"?"All categories":esc(name)}</span>${category===name?'<i class="fa-solid fa-circle-check" aria-hidden="true"></i>':'<span class="payment-category-empty-check"></span>'}</button>`).join("")||'<div class="empty">No matching categories.</div>'}
          </div>
          <button type="button" class="btn" data-a="categorySheetClose">Done</button>
        </section>
      </div>`:""}
      ${rows||'<div class="empty">No purchases found for this category.</div>'}
      <span class="sub payment-bills-note">Mark each purchase paid after you've settled it. The remaining amount updates automatically.</span>
    </section>
  `;
}
function statementCollectionView(){
  const all=[...(S.buys||[]).map(item=>({...item,_paid:false})),...(S.archiveBuys||[]).map(item=>({...item,_paid:true}))],groups=new Map();
  all.forEach(item=>{const card=cardOf(item.card),date=pd(item.date);if(!card||!date||Number.isNaN(+date))return;const cycle=stmt(card,date),key=card.id+'_'+iso(cycle.s);if(!groups.has(key))groups.set(key,{key,card,statement:cycle.s,due:cycle.due,purchases:[]});groups.get(key).purchases.push(item);});
  const sorted=[...groups.values()].sort((a,b)=>b.statement-a.statement||a.card.name.localeCompare(b.card.name)),months=new Map();
  sorted.forEach(group=>{const key=iso(group.statement).slice(0,7);if(!months.has(key))months.set(key,[]);months.get(key).push(group);});
  const label=key=>{const [year,month]=key.split('-').map(Number);return new Date(year,month-1,1).toLocaleDateString('en-PH',{month:'long',year:'numeric'});};
  return `<section class="glass pad col statement-collection"><div class="statement-collection-heading"><div><b>Statement Cycle Collection</b><span class="sub">Every recorded purchase, grouped by its card statement cycle</span></div><span class="statement-collection-count">${sorted.length} cycles</span></div>
  ${months.size?[...months.entries()].map(([month,items])=>`<section class="statement-month-group"><h2>${label(month)}</h2>${items.map(group=>{const amount=group.purchases.reduce((sum,item)=>sum+(Number(item.amt)||0),0),paid=group.purchases.filter(item=>item._paid).length,unpaid=group.purchases.length-paid;return `<details class="statement-cycle-card"><summary><i class="dot" style="background:${group.card.color}"></i><span class="statement-cycle-copy"><b>${esc(group.card.name)}</b><small>Statement ${fd(group.statement)} · Due ${fd(group.due)}</small><small>${group.purchases.length} purchases · ${paid} paid · ${unpaid} unpaid</small></span><strong>${money(amount)}</strong><i class="statement-cycle-chevron">⌄</i></summary><div class="statement-cycle-purchases">${group.purchases.sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(item=>`<div class="statement-purchase-row"><span><b>${esc(item.note||'Purchase')}</b><small>${esc(item.date)} · ${esc(item.category||'Others')}</small></span><strong>${money(item.amt)}</strong><em class="${item._paid?'is-paid':'is-unpaid'}">${item._paid?'Paid':'Unpaid'}</em></div>`).join('')}</div></details>`}).join('')}</section>`).join(''):`<div class="empty">No card purchases have been recorded yet.</div>`}
  <small class="sub">Totals are calculated from purchases saved in the tracker, not imported bank statement balances. Paid purchases remain visible here.</small></section>`;
}
function payView(){
  const unpaid=S.buys.filter(buy=>!buy.paid&&cardOf(buy.card));
  const total=unpaid.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
  const next=unpaid.slice().sort((x,y)=>stmt(cardOf(x.card),pd(x.date)).due-stmt(cardOf(y.card),pd(y.date)).due)[0];
  const nextCard=next?cardOf(next.card):null;
  const nextDue=next?stmt(nextCard,pd(next.date)).due:null;
  const nextBillTotal=next?unpaid.filter(buy=>buy.card===next.card&&+stmt(nextCard,pd(buy.date)).due===+nextDue).reduce((sum,buy)=>sum+(Number(buy.amt)||0),0):0;
  return `
    <div class="head"><div class="col" style="gap:4px"><h1>Payments</h1><span class="sub">Your bills, sorted by payment due date</span></div></div>
    <section class="payment-summary glass">
      <span>Next unpaid bill</span>
      <strong>${next?money(nextBillTotal):money(0)}</strong>
      <b>${next?esc(nextCard.name):"You're all caught up"}</b>
      <small>${next?"Next due "+fd(nextDue):"No unpaid purchases recorded"}</small>
    </section>
    ${paymentBillsView()}
    ${statementCollectionView()}
    <div class="glass pad col" style="gap:0"><b style="font-size:18px;padding-bottom:6px">Installments</b>${installmentView()}</div>
    ${S.archiveOpen?archiveView():`<button class="btn g" data-a="archiveOpen">View paid history & archive</button>`}
  `;
}
const CARD_TEMPLATES=[7,8,9,10,11];
const cardTemplateSrc=n=>"assets/images/Custom%20Cards/Custom%20Cards%20Design%20"+n+".svg";
function cardholderName(c){return c.cardholder||S.name||"Cardholder";}
function cardFace(c,extraClass=""){
  const template=c.template||"7",blank=template==="blank",placeholder=!!c.__placeholder;
  const artwork=placeholder?`<div class="card-art-blank card-art-placeholder"></div>`:blank?`<div class="card-art-blank" style="--card-custom-color:${esc(c.customColor||c.color||"#4f46e5")}"></div>`:`<img class="card-art-svg" src="${cardTemplateSrc(template)}" alt="" draggable="false">`;
  return `<div class="portrait-card ${extraClass}" style="${blank&&!placeholder?"--card-custom-color:"+esc(c.customColor||c.color||"#4f46e5"):""}">
    ${artwork}<div class="card-bank-overlay">${esc(placeholder?"Add your first card":c.name||"Bank name")}</div>
    <div class="card-details-overlay"><b>${esc(placeholder?"Cardholder":cardholderName(c))}</b><span>Cutoff ${placeholder?"—":ord(+c.cut)} · ${placeholder?"Due —":c.dueMode==="after_statement"?"Due "+(c.dueDays||25)+" days after statement":"Due "+ord(+c.due)} · Buy from ${placeholder?"—":ord(+c.cut>=31?1:+c.cut+1)}</span></div>
  </div>`;
}
function cardsView(){
  const cards=S.cards.length?S.cards:[{id:"__empty-card-placeholder",name:"",cardholder:"",cut:0,due:0,template:"blank",customColor:"#dfe3ec",__placeholder:true}];
  const active=Math.min(Math.max(0,S.cardCarouselIndex||0),cards.length-1);
  const deck=cards.map((card,i)=>{
    const offset=i-active,depth=Math.abs(offset),side=offset>0?1:-1;
    const x=offset===0?0:side*(22+Math.max(0,depth-1)*13),scale=offset===0?1:Math.max(.88,1-depth*.035),y=depth*3,opacity=depth>2?0:depth===2?.72:depth===1?.9:1;
    return `<div class="card-deck-item ${offset===0?"is-active":""}" style="--deck-x:${x}px;--deck-y:${y}px;--deck-scale:${scale};--deck-opacity:${opacity};--deck-z:${cards.length-depth}" data-card-index="${i}">
      <button class="card-preview-trigger" type="button" data-a="edit" data-v="${card.__placeholder?"new":card.id}" aria-label="${card.__placeholder?"Add your first card":"Edit "+esc(card.name)}">${cardFace(card)}</button>
    </div>`;
  }).join("");
  const selected=cards[active],hasRealCard=!selected.__placeholder;
  const unpaid=S.buys.filter(buy=>!buy.paid&&buy.card===selected.id);
  const balance=unpaid.reduce((sum,buy)=>sum+(Number(buy.amt)||0),0);
  const limit=Math.max(0,Number(selected.limit)||0);
  const available=limit>0?Math.max(0,limit-balance):null;
  const utilization=limit>0?Math.min(100,balance/limit*100):0;
  const nextPayment=hasRealCard?upcomingPaymentsData(selected)[0]:null;
  const archivedIds=new Set((S.archiveBuys||[]).map(item=>item.id));
  const activityItems=hasRealCard?[...(S.buys||[]).filter(item=>item.card===selected.id),...(S.archiveBuys||[]).filter(item=>item.card===selected.id)].map(item=>({...item,_date:pd(item.date),_paid:!!item.paid||archivedIds.has(item.id)})).filter(item=>item._date&&!Number.isNaN(+item._date)).sort((a,b)=>b._date-a._date):[];
  const recentItems=activityItems.slice(0,5);
  const activityMarkup=recentItems.length?recentItems.map(item=>`
    <div class="card-activity-row">
      <span class="card-activity-icon" aria-label="${item._paid?"Paid":"Unpaid"}">${item._paid?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7" /></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.75h12v16.5l-2.5-1.7-3.5 1.7-3.5-1.7L6 20.25V3.75Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>'}</span>
      <span class="card-activity-copy"><b>${esc(item.note||"Purchase")}</b><small>${fd(item._date)} · ${esc(item.category||"Others")} · <em class="${item._paid?"paid":"unpaid"}">${item._paid?"Paid":"Unpaid"}</em></small></span>
      <strong>${money(Number(item.amt)||0)}</strong>
    </div>`).join(""):`<div class="card-insights-empty">No purchases recorded for this card yet.</div>`;
  const monthKeys=Array.from({length:6},(_,index)=>new Date(today.getFullYear(),today.getMonth()-(5-index),1));
  const monthTotals=monthKeys.map(date=>({label:date.toLocaleDateString("en-PH",{month:"short"}),amount:activityItems.filter(item=>item._date.getFullYear()===date.getFullYear()&&item._date.getMonth()===date.getMonth()).reduce((sum,item)=>sum+(Number(item.amt)||0),0)}));
  const maxMonth=Math.max(1,...monthTotals.map(item=>item.amount));
  const trendMarkup=monthTotals.map(item=>`<div class="card-trend-item"><div class="card-trend-track"><span style="height:${item.amount>0?Math.max(5,item.amount/maxMonth*100):0}%"></span></div><b>${money(item.amount)}</b><small>${item.label}</small></div>`).join("");
  const currentMonthItems=activityItems.filter(item=>item._date.getFullYear()===today.getFullYear()&&item._date.getMonth()===today.getMonth());
  const categoryTotals=Object.entries(currentMonthItems.reduce((totals,item)=>{const category=item.category||"Others";totals[category]=(totals[category]||0)+(Number(item.amt)||0);return totals;},{})).sort((a,b)=>b[1]-a[1]);
  const monthSpend=currentMonthItems.reduce((sum,item)=>sum+(Number(item.amt)||0),0);
  const previousDate=new Date(today.getFullYear(),today.getMonth()-1,1);
  const previousSpend=activityItems.filter(item=>item._date.getFullYear()===previousDate.getFullYear()&&item._date.getMonth()===previousDate.getMonth()).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
  const paidTotal=activityItems.filter(item=>item._paid).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
  const unpaidTotal=activityItems.filter(item=>!item._paid).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
  const categoryMarkup=categoryTotals.length?categoryTotals.slice(0,6).map(([category,amount])=>`<div class="card-category-row"><span>${esc(category)}</span><b>${money(amount)}</b></div>`).join(""):`<div class="card-insights-empty">No spending recorded this month.</div>`;
  const comparison=previousSpend>0?(monthSpend-previousSpend)/previousSpend*100:null;
  const insightsMarkup=`
    <div class="card-insights-metrics">
      <div><small>This month</small><b>${money(monthSpend)}</b></div><div><small>Previous month</small><b>${money(previousSpend)}</b></div>
      <div><small>Paid purchases</small><b>${money(paidTotal)}</b></div><div><small>Unpaid purchases</small><b>${money(unpaidTotal)}</b></div>
    </div>
    <div class="card-insights-comparison">${comparison===null?"No previous-month spending to compare.":(comparison>0?"+":"")+comparison.toFixed(1)+"% "+(comparison>0?"higher":comparison<0?"lower":"unchanged")+" than last month"}</div>
    <div class="card-insights-subsection"><b>Spending trend</b><div class="card-trend-chart">${trendMarkup}</div></div>
    <div class="card-insights-subsection"><b>Categories · This month</b><div class="card-category-list">${categoryMarkup}</div></div>`;
  const summary=hasRealCard?`<section class="card-financial-summary glass">
    <div class="row card-summary-heading"><div class="col" style="gap:3px"><b>${esc(selected.name||"Card")}</b><span class="sub">Your card overview</span></div><span class="card-summary-status"><i class="dot" style="background:#34c759"></i> Active</span></div>
    <div class="card-summary-balance"><span class="sub">Unpaid purchases</span><strong>${money(balance)}</strong></div>
    <div class="card-summary-credit"><div class="card-summary-credit-item"><span class="sub">${limit>0?"Available credit":"Credit limit"}</span><b>${limit>0?money(available):"Not set"}</b></div><div class="card-summary-credit-item"><span class="sub">${limit>0?"Credit limit":"Add a limit in Edit card"}</span><b>${limit>0?money(limit):"Optional"}</b></div></div>
    ${limit>0?`<div class="card-summary-util"><div class="row"><span class="sub">Tracked usage</span><b>${utilization.toFixed(1)}%</b></div><div class="card-summary-track"><span style="width:${utilization}%"></span></div></div>`:""}
    <div class="card-summary-next"><div class="col" style="gap:4px"><span class="sub">NEXT PAYMENT</span><b>${nextPayment?fd(nextPayment.dueDate):"No upcoming payments"}</b><span class="sub">${nextPayment?money(nextPayment.amount)+" due":"You're all caught up"}</span></div><i class="fa-regular fa-calendar-days" aria-hidden="true"></i></div>
    <button type="button" class="card-summary-link" data-a="cardViewPayments" data-v="${selected.id}">View card payments <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
    <div class="card-insights-stack">
      <details class="card-insight-collapse"><summary><span><b>Card activity</b><small>Latest ${Math.min(5,activityItems.length)} transactions</small></span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div class="card-insight-content"><div class="card-activity-list">${activityMarkup}</div></div></details>
      <details class="card-insight-collapse"><summary><span><b>Spending insights</b><small>Monthly trends and category breakdown</small></span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div class="card-insight-content">${insightsMarkup}</div></details>
    </div>
    <p class="card-insights-footnote">Insights are based on purchases recorded in this tracker, including completed payments.</p>
  </section>`:`<div class="card-summary-empty"><span>Add your first card to see its balance, available credit and next payment here.</span></div>`;
  return `<section class="cards-screen"><div class="head cards-screen-head"><div class="col" style="gap:4px"><span class="sub">Good ${now.getHours()<12?"morning":now.getHours()<18?"afternoon":"evening"},</span><h1>Cards 👋</h1></div><button class="ib cards-add-button" data-a="edit" data-v="new" aria-label="Add card">${ICON.plus}</button></div>
    <div class="card-deck" id="cardCarousel" data-active-index="${active}">${deck}</div>
    <div class="card-pagination" id="cardPagination" aria-label="Card position" style="--page-progress:0"><span class="card-page-side ${active>0?"available":""}"></span><span class="card-page-current" aria-current="true"></span><span class="card-page-side ${active<cards.length-1?"available":""}"></span></div>
    ${summary}</section>`;
}
function pv(){
  const p=S.pe,
  c=cardOf(p.card);
  if(!c||!p.date)return'<span class="sub">Pick a card and a date.</span>';
  const d=pd(p.date),
  {
    s,
    due
  }
  =stmt(c,d),
  t=diff(due,today);
  return `<b style="font-size:17px">Pay ${WD[due.getDay()]}, ${fd(due)} ${due.getFullYear()}</b>
    <span class="sub">Statement closes ${fd(s)} · ${diff(due,d)} days after purchase · ${t>0?t+' days from today':t===0?'due today':'due date passed'}</span>`
}
function buySheet(){
  const p=S.pe;
  return `<div class="scrim" data-a="close">
    <div class="sheet">
  <b style="font-size:20px">${p.id?'Edit purchase':'Log purchase'}</b>
  <div class="cw">${S.cards.map(c=>`<button class="chip ${p.card===c.id?'on':''}" data-a="pc" data-v="${c.id}"><i class="dot" style="background:${c.color}"></i>${
    esc(c.name)
  }
  </button>`).join('')}</div>
  <div class="two">
    <label class="fld">Amount (₱)<input id="p-amt" type="number" inputmode="decimal" min="0" step="any" value="${p.amt}" placeholder="Optional">
    </label>
  <label class="fld">Date<input id="p-date" type="date" value="${p.date}">
    </label>
    </div>
  <label class="fld">What was it<input id="p-note" value="${esc(p.note||'')}" placeholder="Optional">
    </label>
  <label class="fld">Category<select id="p-category">${[...new Set([...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[])])].map(x=>`<option value="${esc(x)}" ${(p.category||'Others')===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
  <label class="row" style="padding:8px 0">
    <input id="p-install" type="checkbox" ${p.install?'checked':''} style="width:22px;height:22px">
    <b>Installment purchase</b>
    </label>
  ${p.install?`<div class="two"><label class="fld">Total amount (₱)<input id="p-total" type="number" min="0" value="${p.total||p.amt||''}"></label><label class="fld">Duration<select id="p-term" style="background:rgba(120,120,128,.12);border-radius:12px;padding:12px;font:inherit">${
    [3,
    6,
    12,
    24,
    48].map(n=>`<option value="${n}" ${+p.term===n?'selected':''}>${n} months</option>`).join('')
  }
  </select></label></div><label class="fld">Flat annual interest rate (%)<input id="p-rate" type="number" min="0" step="0.01" value="${p.rate??0}" placeholder="0 for interest-free"></label><div class="glass pad" id="inst-preview">${
    p.total&&p.term?`Monthly: ${money((+p.total*(1+(+(p.rate||0))* (+p.term)/1200))/(+p.term))} · Total repayment: ${money(+p.total*(1+(+(p.rate||0))* (+p.term)/1200))}`:'Enter amount, term and rate'
  }
  </div>`:''}
  <div class="glass pad col" style="gap:4px" id="pv">${pv()}</div>
  <div class="col" style="gap:10px">
    <button class="btn" data-a="psave">Save purchase</button>${p.id?'<button class="btn d" data-a="pdel">Delete purchase</button>':''}<button class="btn g" data-a="close">Cancel</button>
    </div>
 </div>
    </div>`
}
function readBuy(){
  const g=i=>document.getElementById(i);
  if(!g('p-amt'))return;
  S.pe.amt=g('p-amt').value;
  S.pe.date=g('p-date').value;
  S.pe.note=g('p-note').value;S.pe.category=g('p-category')?.value||'Others';
  S.pe.install=!!g('p-install')?.checked;
  if(g('p-total'))S.pe.total=g('p-total').value;
  if(g('p-term'))S.pe.term=g('p-term').value;
  if(g('p-rate'))S.pe.rate=g('p-rate').value
}
function archiveView(){
  const items=[...S.archiveBuys.map(x=>({...x,kind:'purchase'})),...S.archiveInst.map(x=>({...x,kind:'installment'}))];
  return `<div class="glass pad col">
    <div class="row"><b style="font-size:18px">Completed payments archive</b><button class="ib archive-close" data-a="archiveClose" aria-label="Close archive">×</button></div>
    <div class="chips">
      <button class="chip ${S.archiveFilter==='all'?'on':''}" data-a="archiveFilter" data-v="all">All</button>
      <button class="chip ${S.archiveFilter==='purchase'?'on':''}" data-a="archiveFilter" data-v="purchase">Purchases</button>
      <button class="chip ${S.archiveFilter==='installment'?'on':''}" data-a="archiveFilter" data-v="installment">Installments</button>
    </div>
    ${items.filter(x=>S.archiveFilter==='all'||x.kind===S.archiveFilter).map(x=>`<div class="item"><div class="t"><b>${esc(x.note||(x.kind==='purchase'?'Purchase':'Installment plan'))}</b><i>${x.kind==='purchase'?`${esc(cardOf(x.card)?.name||'Card')} · ${x.date} · Paid`:`${esc(cardOf(x.card)?.name||'Card')} · ${x.term} months · ${x.term}/${x.term} paid`}</i></div><div class="archive-actions">${x.kind==='purchase'?'<button class="btn g" style="padding:7px 10px" data-a="archiveRestore" data-v="'+x.id+'">Restore</button>':''}<button class="btn d" style="padding:7px 10px" data-a="archiveDelete" data-v="${x.id}" data-kind="${x.kind}">Delete</button></div></div>`).join('')||'<div class="empty">Nothing archived in this filter.</div>'}
  </div>`;
}
function forecastView(){
  const months=Math.max(1,Math.min(12,+S.forecastMonths||3));
  const buckets=[];
  for(let n=0;n<months;n++){
    const dt=new Date(today.getFullYear(),today.getMonth()+n,1),
    key=iso(dt).slice(0,7),
    label=dt.toLocaleDateString('en-PH',{
      month:'long',year:'numeric'
    }
    );
    let total=0,
    detail=[];
    S.buys.filter(b=>!b.paid&&cardOf(b.card)).forEach(b=>{
      const due=stmt(cardOf(b.card),pd(b.date)).due;if(iso(due).slice(0,7)===key){
        total+=+b.amt||0;detail.push({
          name:b.note||cardOf(b.card).name,card:cardOf(b.card).name,amount:+b.amt||0,source:'Purchase'
        }
        )
      }
    }
    );
    S.inst.filter(i=>cardOf(i.card)).forEach(i=>{
      const start=pd(i.date),idx=(dt.getFullYear()-start.getFullYear())*12+dt.getMonth()-start.getMonth();if(idx>=0&&idx<+i.term&&!(i.paidMonths||[])[idx]){
        const monthly=+i.monthly||(+i.totalPayable||+i.total)/+i.term;total+=monthly;detail.push({
          name:i.note||'Installment',card:cardOf(i.card).name,amount:monthly,source:'Installment'
        }
        )
      }
    }
    );
    S.recurringExpenses.filter(item=>item.active!==false).forEach(item=>{const amount=recurringMonthlyAmount(item);total+=amount;detail.push({name:item.name,card:cardOf(item.card)?.name||'Cash / bank',amount,source:'Recurring expense (monthly equivalent)'});});
    buckets.push({
      key,label,total,detail
    }
    );
  }
  const all=buckets.reduce((a,x)=>a+x.total,0);
  return `<div class="glass pad col">
    <div class="row" style="justify-content:space-between">
    <b style="font-size:18px">Obligations forecast</b>
    <select id="forecastMonths" style="padding:8px;border-radius:12px;background:rgba(120,120,128,.12)">
    <option value="3" ${months===3?'selected':''}>3 months</option>
    <option value="6" ${months===6?'selected':''}>6 months</option>
    <option value="12" ${months===12?'selected':''}>12 months</option>
    </select>
    </div>
    <div class="feature-grid">
    <div class="feature-stat">
    <small>Projected unpaid total</small>
    <b>${money(all)}</b>
    </div>
    <div class="feature-stat">
    <small>Horizon</small>
    <b>${months} months</b>
    </div>
    </div>${buckets.map(x=>`<div class="forecast-month"><div class="forecast-row"><b>${
    esc(x.label)
  }
  </b><b>${
    money(x.total)
  }
  </b></div>${
    x.detail.length?x.detail.map(d=>`<div class="forecast-row" style="padding:6px 0">
    <div class="t">
    <b style="font-size:14px">${esc(d.name)}</b>
    <i>${esc(d.card)} · ${d.source}</i>
    </div>
    <b>${money(d.amount)}</b>
    </div>`).join(''):'<span class="sub">No tracked unpaid obligations.</span>'
  }
  </div>`).join('')}</div>`;
}
function reconView(){
  const card=S.reconCard,
  cy=S.reconDate,
  total=S.reconTotal;
  if(!card||!cy||total==='')return `<div class="glass pad col">
    <b style="font-size:18px">Statement reconciliation</b>
    <span class="sub">Compare your actual statement balance against logged transactions for a card and statement month.</span>
    <div class="two">
    <label class="fld">Card<select id="reconCard" style="padding:12px;border-radius:12px;background:rgba(120,120,128,.12)">${S.cards.map(c=>`<option value="${c.id}" ${
    c.id===card?'selected':''
  }
  >${
    esc(c.name)
  }
  </option>`).join('')}</select>
    </label>
    <label class="fld">Statement month<input id="reconMonth" type="month" value="${cy||iso(today).slice(0,7)}">
    </label>
    </div>
    <label class="fld">Actual statement balance (₱)<input id="reconTotal" type="number" min="0" step="0.01" value="${esc(total||'')}" placeholder="Enter statement total">
    </label>
    <button class="btn" data-a="reconStart">Compare statement</button>
    <span class="sub">This is a balance comparison based on tracked purchase cycle dates. Adjustments, fees, refunds or cash advances may create a difference.</span>
    </div>`;
  const c=cardOf(card);
  const candidates=S.buys.filter(b=>b.card===card&&iso(stmt(c,pd(b.date)).s).slice(0,7)===cy).sort((a,b)=>a.date.localeCompare(b.date));
  const logged=candidates.reduce((sum,b)=>sum+(+b.amt||0),0),
  gap=+total-logged;
  return `<div class="glass pad col">
    <div class="row" style="justify-content:space-between">
    <b style="font-size:18px">Reconciliation · ${esc(c?.name||'Card')}</b>
    <button class="ib" data-a="reconReset">×</button>
    </div>
    <span class="sub">Statement month ${esc(cy)}</span>
    <div class="feature-grid">
    <div class="feature-stat">
    <small>Actual statement</small>
    <b>${money(+total)}</b>
    </div>
    <div class="feature-stat">
    <small>Logged transactions</small>
    <b>${money(logged)}</b>
    </div>
    <div class="feature-stat">
    <small>Difference</small>
    <b>${money(gap)}</b>
    <small>${gap===0?'Exact match':gap>0?'Statement higher':'Tracker higher'}</small>
    </div>
    <div class="feature-stat">
    <small>Transactions</small>
    <b>${candidates.length}</b>
    </div>
    </div>
    <div class="col" style="gap:4px">
    <b>Tracked transactions</b>
    <span class="sub">Review the list and check entries you've verified on your statement.</span>
    </div>${candidates.map(b=>`<label class="recon-item"><input type="checkbox" data-v="${b.id}" ${
    S.reconChecks[b.id]?'checked':''
  }
  ><div class="t"><b>${
    esc(b.note||'Purchase')
  }
  </b><i>${
    fd(pd(b.date))
  }
  · ${
    money(+b.amt||0)
  }
  </i></div></label>`).join('')||'<div class="empty">No logged transactions in this statement cycle.</div>'}<div class="col">
    <button class="btn" data-a="reconSave">Save reconciliation</button>
    <button class="btn g" data-a="reconReset">Start another</button>
    </div>
    </div>`;
}
function profView(){
  let nx=null;
  S.cards.forEach(c=>{const cur=stmt(c,today),pv=prevStmt(c,cur.s),d=pv.due>=today?pv.due:cur.due;if(!nx||d<nx.d)nx={c,d};});
  const m=iso(today).slice(0,7),tot=S.buys.filter(b=>b.date.startsWith(m)).reduce((a,b)=>a+(+b.amt||0),0);
  const row=(symbol,label,content)=>`<details class="profile-setting-item"><summary><span class="profile-setting-icon">${symbol}</span><span class="profile-setting-label">${label}</span><span class="profile-setting-chevron">›</span></summary><div class="profile-setting-content">${content}</div></details>`;
  return `<div class="head"><div class="col" style="gap:4px"><h1>Profile</h1><span class="sub">Manage your account and tracker settings</span></div></div>
  ${cloudUser?`<div class="profile-account-header"><div class="profile-account-row"><div class="av profile-avatar">${esc((S.name||cloudUser.email||'A').trim().charAt(0).toUpperCase())}</div><div class="profile-account-identity"><b>${esc(S.name||'My account')}</b><span class="sub">${esc(cloudUser.email||'Signed in')}</span><span class="badge">Cloud sync active</span></div><span class="profile-account-shield">✓</span></div></div>`:''}
  <section class="profile-settings-category"><h2>General</h2>
   ${row('▥','Tracker summary',`<div class="stat"><div><span class="sub">Cards</span><b>${S.cards.length}</b></div><div><span class="sub">Purchases logged</span><b>${S.buys.length}</b></div><div><span class="sub">Logged this month</span><b>${money(tot)}</b></div><div><span class="sub">Next payment</span><b style="font-size:17px">${nx?fd(nx.d):'None'}</b>${nx?`<span class="sub">${esc(nx.c.name)}</span>`:''}</div></div>`)}
   ${row('◷','Payment forecast',forecastView())}
   ${row('▤','Completed payments archive',S.archiveOpen?archiveView():`<p class="sub">Review purchases and installment plans you have already completed.</p><span class="sub">${S.archiveBuys.length} archived purchases · ${S.archiveInst.length} completed plans</span><button class="text-arrow-link" data-a="archiveOpen">Open payment archive <span>→</span></button>`)}
  </section>
  <section class="profile-settings-category"><h2>Account Settings</h2>
   ${row('✎','Edit name',`<div class="profile-v14-account-row"><div><small class="sub">Display name</small><b>${esc(S.name||'Add your name')}</b></div><button class="profile-edit-name" data-a="editProfileName">Edit name</button></div><div class="profile-v14-account-row"><div><small class="sub">Email</small><b>${esc(cloudUser?.email||'Not signed in')}</b></div></div><div class="profile-v14-account-row"><div><small class="sub">Sync status</small></div>${syncIndicatorMarkup()||'<span class="badge">Local mode</span>'}</div>`)}
  </section>
  <section class="profile-settings-category"><h2>App Settings</h2>
   ${row('▯','Device & security',cloudUser?'<button class="btn g" id="pair-device">Pair another device (show QR)</button>':'<span class="sub">Sign in to pair another device.</span>')}
   ${row('▣','Statement reconciliation',`<p class="sub">Compare your actual statement balance against tracked purchases for a card and statement month.</p><button class="text-arrow-link" data-a="reconOpen">Start reconciliation <span>→</span></button>${S.reconciliations.length?`<div class="col" style="gap:6px"><b>Saved reconciliations</b>${S.reconciliations.slice().reverse().map(x=>`<div class="item"><div class="t"><b>${esc(x.cardName)} · ${esc(x.month)}</b><i>Actual ${money(x.actual)} · tracked ${money(x.logged)} · difference ${money(x.difference)}</i></div></div>`).join('')}</div>`:''}`)}
   ${row('⇩','Data backup & recovery',`${S.backupLast?`<span class="sub">Last downloaded backup: ${esc(new Date(S.backupLast).toLocaleString())}</span>`:'<span class="sub">Keep an encrypted copy of your tracker data for recovery.</span>'}<button class="btn g profile-backup-action" data-a="exp">Download encrypted backup</button><button class="btn g profile-backup-action" data-a="imp">Restore backup</button><button class="btn g profile-backup-action" data-a="snapRestore">Recover recent autosave</button><span class="sub">Autosaves keep up to 5 recent snapshots on this browser. Download a JSON backup to keep it elsewhere.</span>${S.storageError?`<span class="sub">${esc(S.storageError)}</span>`:''}`)}
   ${row('⚙','Data management',`<p class="sub">Reset all cards, purchases, installments and saved settings. This cannot be undone.</p><button class="btn d" data-a="reset">Reset all data</button>`)}
   ${row('↗','Share a fresh copy',`<p class="sub">Share a clean version of this app. Friends get their own blank cards and purchases, stored separately from your data.</p><button class="text-arrow-link" data-a="shareFresh">Copy fresh app link <span>→</span></button>`)}
  </section>
  <section class="profile-settings-category"><h2>Support</h2>
   ${row('ⓘ','Help & FAQ',`<div class="profile-help-item"><b>How do I sync another device?</b><span class="sub">Open Device & Security, start pairing on the trusted device, then scan its one-time QR code on the new device.</span></div><div class="profile-help-item"><b>How do I protect my tracker data?</b><span class="sub">Download an encrypted backup regularly and keep it somewhere secure. Restoring replaces the current tracker data.</span></div><div class="profile-help-item"><b>What does reconciliation compare?</b><span class="sub">It compares the actual statement balance you enter with purchases recorded for the selected card and statement month.</span></div>`)}
   <a class="profile-support-link" href="terms.html"><span class="profile-setting-icon">ⓘ</span><span class="profile-setting-label">Terms & Privacy Policy</span><span class="profile-setting-chevron">›</span></a>
   <div class="profile-about-row"><span>Card Calendar</span><span>Version 1.0.0</span></div>
  </section>
  ${cloudUser?'<button class="btn d profile-signout" id="cloud-logout" data-a="cloudLogout">⇥ &nbsp; Sign out</button>':''}`;
}
function sheet(){
  if(S.recurringEdit)return recurringEditor();
  if(S.savingsEdit)return goalEditor();
  if(S.confirmAction)return `<div class="scrim" data-a="confirmCancel">
    <div class="sheet" style="max-width:420px">
    <b style="font-size:20px">${esc(S.confirmAction.title)}</b>
    <p>${esc(S.confirmAction.message)}</p>
    <div class="col">
    <button class="btn d" data-a="confirmAction">${esc(S.confirmAction.ok||'Confirm')}</button>
    <button class="btn g" data-a="confirmCancel">Cancel</button>
    </div>
    </div>
    </div>`;
  if(S.confirmInst)return `<div class="scrim" data-a="cancelInstDel">
    <div class="sheet" style="max-width:420px">
    <b style="font-size:20px">Delete installment?</b>
    <p>Delete this installment plan and its paid-month history? This cannot be undone.</p>
    <div class="col" style="gap:10px">
    <button class="btn d" data-a="confirmInstDel">Delete installment</button>
    <button class="btn g" data-a="cancelInstDel">Cancel</button>
    </div>
    </div>
    </div>`;
  if(S.confirmDelete)return `<div class="scrim" data-a="cancelDel">
    <div class="sheet" style="max-width:420px">
    <b style="font-size:20px">Delete card?</b>
    <p>Delete <b>${esc(S.confirmDelete.name)}</b> and its logged purchases? This cannot be undone.</p>
    <div class="col" style="gap:10px">
    <button class="btn d" data-a="confirmDel">Delete card and purchases</button>
    <button class="btn g" data-a="cancelDel">Cancel</button>
    </div>
    </div>
    </div>`;
  if(S.cardPreview){
    const c=S.cards.find(x=>x.id===S.cardPreview);
    if(c)return `<div class="card-preview-scrim" data-a="cardPreviewClose">
      <div class="card-preview-modal" role="dialog" aria-modal="true" aria-label="Card preview" data-stop-close="true">
        <button class="card-preview-close" type="button" data-a="cardPreviewClose" aria-label="Close preview">×</button>
        ${cardFace(c,"card-preview-large")}
        <button class="btn card-preview-edit" type="button" data-a="cardPreviewEdit" data-v="${c.id}">Edit card design</button>
      </div></div>`;
  }
  if(S.pe)return buySheet();
  if(!S.edit)return '';
  const c=S.edit;
  const selectedTemplate=c.template||"7";
  const designLabel=selectedTemplate==="blank"?"Custom color":"Design "+selectedTemplate;
  const galleryOptions=CARD_TEMPLATES.map(n=>`<button type="button" class="card-template-option ${String(selectedTemplate)===String(n)?"selected":""}" data-a="cardTemplate" data-v="${n}" aria-label="Choose card design ${n}"><img src="${cardTemplateSrc(n)}" alt="Design ${n}"><span>Design ${n}</span></button>`).join("");
  if(S.cardDesignOpen){
    return `<div class="scrim card-design-scrim" data-a="cardDesignClose">
      <div class="sheet card-design-sheet" role="dialog" aria-modal="true" aria-label="Choose card design">
        <div class="row" style="justify-content:space-between;align-items:center"><div class="col" style="gap:3px"><b style="font-size:19px">Choose your design</b><span class="sub">Select a look for your card</span></div><button class="ib" data-a="cardDesignClose" aria-label="Close design gallery">×</button></div>
        <div class="card-template-gallery">${galleryOptions}
          <button type="button" class="card-template-option blank-option ${selectedTemplate==="blank"?"selected":""}" data-a="cardTemplate" data-v="blank"><span class="blank-template-swatch" style="--card-custom-color:${esc(c.customColor||"#4f46e5")}"></span><span>Custom color</span></button>
        </div>
        ${selectedTemplate==="blank"?`<div class="card-color-controls"><label class="fld">Choose color<input id="f-card-color" type="color" value="${esc(c.customColor||c.color||"#4f46e5")}"></label><label class="fld">HEX value<input id="f-card-hex" value="${esc(c.customColor||c.color||"#4f46e5")}" maxlength="7" placeholder="#4F46E5"></label></div>`:""}
        <button class="btn" data-a="cardDesignClose">Done</button>
      </div></div>`;
  }
  return `<div class="scrim" data-a="close">
    <div class="sheet card-editor-sheet">
      <div class="row" style="justify-content:space-between;align-items:center"><div class="col" style="gap:3px"><b style="font-size:20px">${c.id?'Edit card':'Add a card'}</b><span class="sub">Enter your card details</span></div><button class="ib" data-a="close" aria-label="Close">×</button></div>
      <div class="card-editor-main">
        <b class="card-editor-section-title">Card details</b>
        <label class="fld">Bank / card name<input id="f-name" value="${esc(c.name)}" placeholder="e.g. UnionBank CC"></label>
        <label class="fld">Cardholder name<input id="f-cardholder" value="${esc(c.cardholder||S.name||"")}" placeholder="Name shown on your card"></label>
        <label class="fld">Statement cutoff day<input id="f-cut" type="number" min="1" max="31" inputmode="numeric" value="${c.cut||''}" placeholder="e.g. 7"></label>
        <label class="fld">Billing method<select id="f-due-mode"><option value="fixed" ${(c.dueMode||'fixed')==='fixed'?'selected':''}>Fixed due day</option><option value="after_statement" ${c.dueMode==='after_statement'?'selected':''}>Days after statement</option></select></label>
        ${c.dueMode==='after_statement'
          ? `<label class="fld">Payment due (days after statement)<input id="f-due-days" type="number" min="1" max="60" inputmode="numeric" value="${c.dueDays??25}" placeholder="e.g. 25"></label>`
          : `<label class="fld">Due day<input id="f-due" type="number" min="1" max="31" inputmode="numeric" value="${c.due??''}" placeholder="e.g. 23"></label>`}
        <span class="sub card-buyfrom-hint">Buy-from date is automatically calculated as the day after your cutoff.</span>
      </div>
      <button type="button" class="card-appearance-row" data-a="cardDesignOpen">
        <span class="card-appearance-thumb">${selectedTemplate==="blank"?`<span class="blank-template-swatch" style="--card-custom-color:${esc(c.customColor||"#4f46e5")}"></span>`:`<img src="${cardTemplateSrc(selectedTemplate)}" alt="">`}</span>
        <span class="col card-appearance-copy"><b>Card appearance</b><span class="sub">${designLabel} · Tap to change</span></span>
        <span class="card-appearance-action">Change</span>
        <span class="sub">›</span>
      </button>
      ${selectedTemplate==="blank"?`<div class="card-color-inline-note">Custom color: <b>${esc(c.customColor||"#4f46e5").toUpperCase()}</b></div>`:""}
      <details class="card-advanced-details" ${S.cardAdvancedOpen?"open":""}>
        <summary>Additional details <span>Optional</span></summary>
        <div class="card-advanced-fields">
          <label class="fld">Credit limit (₱)<input id="f-limit" type="number" min="0" step="0.01" value="${c.limit??''}" placeholder="Enter credit limit"></label>
          <label class="fld">Note<input id="f-note" value="${esc(c.note||'')}" placeholder="Optional note"></label>
          <div class="col" style="gap:7px"><b class="card-editor-section-title">Accent color</b><div class="sw">${COLORS.map(k=>`<button type="button" style="background:${k}" class="${c.color===k?'on':''}" data-a="col" data-v="${k}" aria-label="${k}"></button>`).join('')}</div></div>
        </div>
      </details>
      <div class="col card-editor-actions" style="gap:10px">
        <button class="btn" data-a="save">${c.id?'Save changes':'Save card'}</button>
        ${c.id?'<button class="btn d" data-a="del">Delete card</button>':''}
        <button class="btn g" data-a="close">Cancel</button>
      </div>
    </div></div>`;
}
// ─────────────────────────────────────────────────────────────
// UI RENDERING AND INTERACTION HANDLERS
// ─────────────────────────────────────────────────────────────
function render(){
  $('#app').innerHTML=S.tab==='cal'?calView():S.tab==='pay'?payView():S.tab==='analytics'?analyticsView():S.tab==='prof'?profView():cardsView();
  $('#tabs').innerHTML=[['cal',
  'Calendar'],
  ['analytics',
  'Analytics'],
  '+',
  ['cards',
  'Cards'],
  ['prof',
  'Profile']].map(t=>t==='+'?`<button class="plus" data-a="addbuy" aria-label="Log purchase">${ICON.plus}</button>`:`<button class="${S.tab===t[0]?'on':''}" data-a="tab" data-v="${t[0]}">${ICON[t[0]]}${t[1]}</button>`).join('');
  $('#modal').innerHTML=sheet();
}
// ─────────────────────────────────────────────────────────────
// FORM AND PROFILE HELPERS
// ─────────────────────────────────────────────────────────────
function readForm(){
  if(!S.edit)return;
  const g=i=>document.getElementById(i);
  if(g('f-name'))S.edit.name=g('f-name').value;
  if(g('f-cut'))S.edit.cut=+g('f-cut').value;
  if(g('f-due'))S.edit.due=+g('f-due').value;
  if(g('f-due-mode'))S.edit.dueMode=g('f-due-mode').value;
  if(g('f-due-days'))S.edit.dueDays=+g('f-due-days').value;
  if(g('f-note'))S.edit.note=g('f-note').value;
  if(g('f-limit'))S.edit.limit=Math.max(0,+g('f-limit').value||0);
  if(g('f-cardholder'))S.edit.cardholder=g('f-cardholder').value;
}
document.addEventListener('change',e=>{if(e.target?.id==='f-due-mode'&&S.edit){readForm();S.edit.dueMode=e.target.value;render();}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;  const a=b.dataset.a,v=b.dataset.v;    if(a==='recurringNew'){S.recurringEdit={name:'',amount:'',frequency:'monthly',nextDate:iso(today),reminderDays:3,category:'',card:null,active:true,history:[]};render();return;}
  else if(a==='recurringEdit'){const item=S.recurringExpenses.find(x=>x.id===v);if(item)S.recurringEdit={...item,history:[...(item.history||[])]};render();return;}
  else if(a==='recurringClose'){if(b.classList.contains('scrim')&&e.target!==b)return;S.recurringEdit=null;render();return;}
  else if(a==='recurringSave'){if(saveRecurringExpense())render();return;}
  else if(a==='recurringPaid'){markRecurringPaid(v);render();return;}
  else if(a==='recurringToggle'){const item=S.recurringExpenses.find(x=>x.id===v);if(item)item.active=item.active===false;save();render();return;}
  else if(a==='recurringDelete'){if(!confirm('Delete this recurring schedule? Previously logged transactions will remain.'))return;S.recurringExpenses=S.recurringExpenses.filter(x=>x.id!==v);save();render();return;}
  else if(a==='goalNew'){S.savingsEdit={name:'',current:0,target:''};render();return;}
  else if(a==='goalEdit'){const goal=S.savingsGoals.find(x=>x.id===v);if(goal)S.savingsEdit={...goal};render();return;}
  else if(a==='goalClose'){if(b.classList.contains('scrim')&&e.target!==b)return;S.savingsEdit=null;render();return;}
  else if(a==='goalSave'){if(saveSavingsGoal())render();return;}
  else if(a==='goalDelete'){if(!S.savingsEdit)return;S.savingsGoals=S.savingsGoals.filter(x=>x.id!==S.savingsEdit.id);S.savingsEdit=null;save();render();return;}
if(a==='tab'){
    S.tab=v
  }
  else if(a==='sel'){
    const[y,m,d]=v.split(',').map(Number);S.sel=new Date(y,m,d)
  }
  else if(a==='f'){
    S.f=v
  }
  else if(a==='categorySheetOpen'){S.categorySheetOpen=true;S.categorySearch="";render();return}
  else if(a==='categorySheetClose'){if(b.classList.contains('scrim')&&e.target!==b)return;S.categorySheetOpen=false;S.categorySearch="";render();return}
  else if(a==='categoryFilter'){S.categoryFilter=v;S.categorySheetOpen=false;S.categorySearch="";render();return}
  else if(a==='more'){
    S.moreCards=!S.moreCards
  }
  else if(a==='monthExpand'){
    S.monthExpanded=!S.monthExpanded
  }
  else if(a==='upcomingToggle'){
    S.upcomingPaymentsExpanded=!S.upcomingPaymentsExpanded
  }
  else if(a==='upcomingMonthToggle'){
    S.upcomingPaymentsMonths[v]=!S.upcomingPaymentsMonths[v]
  }
  else if(a==='upcomingCardToggle'){
    S.upcomingPaymentsCards[v]=!S.upcomingPaymentsCards[v]
  }
  else if(a==='paymentGroupToggle'){
    S.paymentGroups[v]=!S.paymentGroups[v]
  }
  else if(a==='analyticsSection'){
    S.analyticsSection=["overview","credit","planning"].includes(v)?v:"overview";render();return
  }
  else if(a==='searchNav'){
    S.search='';S.tab=v
  }
  else if(a==='searchCard'){
    S.search='';S.f=v;S.tab='cal'
  }
  else if(a==='yr'){
    S.m=new Date(S.m.getFullYear()+ +v,S.m.getMonth(),1)
  }
  else if(a==='pickMonth'){
    S.m=new Date(S.m.getFullYear(),+v,1);S.monthExpanded=false
  }
  else if(a==='mo'){
    S.m=new Date(S.m.getFullYear(),S.m.getMonth()+ +v,1)
  }
  else if(a==='edit'){
    S.cardPreview=null;S.cardDesignOpen=false;S.cardAdvancedOpen=false;
    S.edit=v==='new'?{
      name:'',cardholder:S.name||'',cut:'',due:'',dueMode:'fixed',dueDays:25,limit:'',color:COLORS[S.cards.length%COLORS.length],note:'',template:"7",customColor:"#4f46e5"
    }
    :{
      ...S.cards.find(c=>c.id===v),dueMode:S.cards.find(c=>c.id===v)?.dueMode||'fixed',dueDays:S.cards.find(c=>c.id===v)?.dueDays??25,template:S.cards.find(c=>c.id===v)?.template||"7"
    }
  }
  else if(a==='cardPreview'){
    S.cardPreview=v;
  }
  else if(a==='cardPreviewClose'){
    if(b.classList.contains('card-preview-scrim')&&e.target!==b)return;S.cardPreview=null;
  }
  else if(a==='cardPreviewEdit'){
    const c=S.cards.find(x=>x.id===v);if(c){S.cardPreview=null;S.edit={...c,dueMode:c.dueMode||'fixed',dueDays:c.dueDays??25,template:c.template||"7"};}
  }
  else if(a==='cardDesignOpen'){
    readForm();S.cardDesignOpen=true;render();return;
  }
  else if(a==='cardDesignClose'){
    if(b.classList.contains('scrim')&&e.target!==b)return;readForm();S.cardDesignOpen=false;render();return;
  }
  else if(a==='cardTemplate'){
    readForm();S.edit.template=v;S.cardDesignOpen=false;render();return;
  }
  else if(a==='cardViewPayments'){S.tab='pay';S.f=v;render();return;}
  else if(a==='cardDot'){S.cardCarouselIndex=Math.min(Math.max(0,+v),Math.max(0,S.cards.length-1));render();return;}
  else if(a==='cardPagePrev'){S.cardCarouselIndex=Math.max(0,(S.cardCarouselIndex||0)-1);render();return;}
  else if(a==='cardPageNext'){S.cardCarouselIndex=Math.min(Math.max(0,S.cards.length-1),(S.cardCarouselIndex||0)+1);render();return;}
  else if(a==='col'){
    readForm();S.edit.color=v
  }
  else if(a==='addbuy'){
    if(!S.cards.length){
      alert('Add a card first.');return
    }
    S.pe={
      card:cardOf(S.f)?S.f:S.cards[0].id,amt:'',date:iso(today),note:'',category:'Others'
    }
  }
  else if(a==='archiveOpen'){
    S.archiveOpen=true;render();return
  }
  else if(a==='archiveClose'){
    S.archiveOpen=false;render();return
  }
  else if(a==='archiveFilter'){
    S.archiveFilter=v;render();return
  }
  else if(a==='reconOpen'){
    S.reconOpen=true;S.reconCard=S.cards[0]?.id||null;S.reconDate=iso(today).slice(0,7);S.reconTotal='';S.reconChecks={
    }
    ;render();return
  }
  else if(a==='reconStart'){
    S.reconOpen=true;S.reconCard=document.getElementById('reconCard')?.value||S.reconCard;S.reconDate=document.getElementById('reconMonth')?.value||S.reconDate;S.reconTotal=document.getElementById('reconTotal')?.value||'';if(S.reconTotal===''){
      alert('Enter the actual statement balance.');return
    }
    S.reconChecks={
    }
    ;render();return
  }
  else if(a==='reconReset'){
    S.reconOpen=false;S.reconCard=null;S.reconDate='';S.reconTotal='';S.reconChecks={
    }
    ;render();return
  }
  else if(a==='reconSave'){
    const c=cardOf(S.reconCard);if(!c)return;const candidates=S.buys.filter(b=>b.card===S.reconCard&&iso(stmt(c,pd(b.date)).s).slice(0,7)===S.reconDate),logged=candidates.reduce((sum,b)=>sum+(+b.amt||0),0);S.reconciliations.push({
      id:'r'+Date.now(),card:S.reconCard,cardName:c.name,month:S.reconDate,actual:+S.reconTotal,logged,difference:+S.reconTotal-logged,verified:Object.keys(S.reconChecks).filter(k=>S.reconChecks[k]),date:new Date().toISOString()
    }
    );save();S.reconOpen=false;render();return
  }
  else if(a==='snapRestore'){
    S.confirmAction={
      type:'snapRestore',title:'Recover autosave?',message:'Restore the most recent autosnapshot stored in this browser? This replaces the current tracker data.',ok:'Restore autosave'
    }
    ;render();return
  }
  else if(a==='archiveBuy'){
    const x=S.buys.find(x=>x.id===v);if(x)S.confirmAction={
      type:'archiveBuy',id:v,title:'Archive completed payment?',message:'Move this paid purchase to the Completed Payments archive?',ok:'Archive payment'
    }
    ;render();return
  }
  else if(a==='archiveInst'){
    const x=S.inst.find(x=>x.id===v);if(x&&Array.isArray(x.paidMonths)&&x.paidMonths.filter(Boolean).length>=+x.term)S.confirmAction={
      type:'archiveInst',id:v,title:'Archive completed installment?',message:'Archive this fully paid installment plan?',ok:'Archive plan'
    }
    ;render();return
  }
  else if(a==='archiveDelete'){
    S.confirmAction={
      type:'archiveDelete',id:v,kind:b.dataset.kind,title:'Delete permanently?',message:'Permanently delete this archived record? This cannot be undone.',ok:'Delete permanently'
    }
    ;render();return
  }
  else if(a==='confirmCancel'){
    if(b.classList.contains('scrim')&&e.target!==b)return;S.confirmAction=null;render();return
  }
  else if(a==='confirmAction'){
    const q=S.confirmAction;if(!q)return;
    if(q.type==='markPurchasePaid'){
      const x=S.buys.find(x=>x.id===q.id);
      if(x){x.paid=true;x.paidAt=new Date().toISOString();x.archivedAt=x.paidAt;S.archiveBuys.push(x);S.buys=S.buys.filter(item=>item.id!==q.id);}
    }
    else if(q.type==='archiveBuy'){
      const x=S.buys.find(x=>x.id===q.id);if(x){
        S.archiveBuys.push(x);S.buys=S.buys.filter(x=>x.id!==q.id)
      }
    }
    else if(q.type==='archiveInst'){
      const x=S.inst.find(x=>x.id===q.id);if(x){
        S.archiveInst.push(x);S.inst=S.inst.filter(x=>x.id!==q.id)
      }
    }
    else if(q.type==='archiveDelete'){
      if(q.kind==='purchase')S.archiveBuys=S.archiveBuys.filter(x=>x.id!==q.id);else S.archiveInst=S.archiveInst.filter(x=>x.id!==q.id)
    }
    else if(q.type==='snapRestore'){
      const snaps=loadExtra('autosnapshots',[]),snap=snaps.at(-1)?.data;if(snap){
        S.cards=snap.cards||[];S.buys=snap.buys||[];S.inst=snap.inst||[];S.archiveBuys=snap.archiveBuys||[];S.archiveInst=snap.archiveInst||[];S.reconciliations=snap.reconciliations||[]
      }
    }
    S.confirmAction=null;save();render();return
  }
  else if(a==='togglePaid'){
    const x=S.buys.find(x=>x.id===v);if(!x)return;
    S.confirmAction={type:'markPurchasePaid',id:v,title:'Mark as paid?',message:'This purchase will be marked paid and moved to your Completed Payments archive. You can restore it later or delete it permanently.',ok:'Mark paid & archive'};
    render();return
  }
  else if(a==='archiveRestore'){
    const x=S.archiveBuys.find(x=>x.id===v);if(!x)return;
    S.archiveBuys=S.archiveBuys.filter(item=>item.id!==v);
    S.buys.push({...x,paid:false,archivedAt:null});
    save();render();return
  }
  else if(a==='pedit'){
    S.pe={
      ...S.buys.find(x=>x.id===v)
    }
  }
  else if(a==='pc'){
    readBuy();S.pe.card=v;document.querySelectorAll('.cw [data-a=pc]').forEach(ch=>ch.classList.toggle('on',ch.dataset.v===v));const preview=document.getElementById('pv');if(preview)preview.innerHTML=pv();return
  }
  else if(a==='psave'){
    readBuy();const p=S.pe;if(!p.card||!cardOf(p.card)){
      alert('Select a card.');return
    }
    if(!p.date){
      alert('Pick a date.');return
    }
    if(p.amt!=='' && (!Number.isFinite(+p.amt)||+p.amt<0)){
      alert('Enter a valid purchase amount.');return
    }
    p.amt=p.amt===''?'':+p.amt;   if(p.install){
      const total=+p.total,term=+p.term;if(!(total>0)||![3,6,12,24,48].includes(term)){
        alert('Enter a valid installment amount and term.');return
      }
      const rate=Math.max(0,+p.rate||0),totalPayable=total*(1+rate*term/1200),monthly=totalPayable/term;const item={
        id:p.id||'i'+Date.now(),card:p.card,date:p.date,note:p.note,total,term,rate,totalPayable,monthly
      }
      ;if(p.id)S.inst=S.inst.map(x=>x.id===p.id?item:x);else S.inst.push(item);S.sel=pd(p.date);S.m=new Date(S.sel.getFullYear(),S.sel.getMonth(),1);save();S.pe=null;render();return
    }
    if(p.id)S.buys=S.buys.map(x=>x.id===p.id?p:x);else{
      p.id='b'+Date.now();S.buys.push(p)
    }
    S.sel=pd(p.date);S.m=new Date(S.sel.getFullYear(),S.sel.getMonth(),1);save();S.pe=null
  }
  else if(a==='instExpand'){
    S.instExpanded[v]=!S.instExpanded[v];render();return
  }
  else if(a==='instPaid'){
    const i=S.inst.find(i=>i.id===v);if(!i)return;const n=+b.dataset.n;if(!Array.isArray(i.paidMonths))i.paidMonths=[];i.paidMonths[n]=!i.paidMonths[n];save();render();return
  }
  else if(a==='idel'){
    S.confirmInst=v;render();return
  }
  else if(a==='confirmInstDel'){
    if(!S.confirmInst){
      render();return
    }
    S.inst=S.inst.filter(i=>i.id!==S.confirmInst);S.confirmInst=null;save();render();return
  }
  else if(a==='cancelInstDel'){
    if(b.classList.contains('scrim')&&e.target!==b)return;S.confirmInst=null;render();return
  }
  else if(a==='pdel'){
    if(!confirm('Delete this purchase?'))return;S.buys=S.buys.filter(x=>x.id!==S.pe.id);save();S.pe=null
  }
  else if(a==='close'){
    if(b.classList.contains('scrim') && e.target!==b)return;S.edit=null;S.pe=null
  }
  else if(a==='save'){
    readForm();const c=S.edit;   if(!c.name.trim()||!(c.cut>=1&&c.cut<=31)||(c.dueMode==='after_statement'?!(c.dueDays>=1&&c.dueDays<=60):!(c.due>=1&&c.due<=31))){
      alert('Enter a name, a cutoff day, and valid payment timing.');return
    }
    c.name=c.name.trim();c.template=c.template||"7";if(c.template==="blank")c.customColor=c.customColor||"#4f46e5";   if(c.id)S.cards=S.cards.map(x=>x.id===c.id?c:x);else{
      c.id='c'+Date.now();S.cards.push(c)
    }
    save();S.edit=null
  }
  else if(a==='del'){
    const id=S.edit&&S.edit.id;if(!id){
      alert('Could not identify this card. Close and reopen the card editor, then try again.');return
    }
    const card=S.cards.find(x=>x.id===id);if(!card){
      alert('This card no longer exists.');S.edit=null;render();return
    }
    S.confirmDelete={
      id:card.id,name:card.name
    }
    ;render();return
  }
  else if(a==='confirmDel'){
    const id=S.confirmDelete&&S.confirmDelete.id;if(!id){
      alert('Could not identify the card to delete.');S.confirmDelete=null;render();return
    }
    S.cards=S.cards.filter(x=>x.id!==id);S.buys=S.buys.filter(b=>b.card!==id);if(S.f===id)S.f='all';S.confirmDelete=null;S.edit=null;S.pe=null;save();render();return
  }
  else if(a==='cancelDel'){
    if(b.classList.contains('scrim')&&e.target!==b)return;S.confirmDelete=null;render();return
  }
  else if(a==='editProfileName'){
    const nextName=prompt('Edit your display name:',S.name||'');if(nextName!==null){S.name=nextName.trim().slice(0,60);save();render();}return;
  }
  else if(a==='shareFresh'){
    const u=new URL(location.href);u.searchParams.set('fresh','1');const link=u.href;try{
      navigator.clipboard.writeText(link).then(()=>alert('Fresh app link copied! Share this link with friends.')).catch(()=>prompt('Copy this fresh app link:',link))
    }
    catch(x){
      prompt('Copy this fresh app link:',link)
    }
    return
  }
  else if(a==='reset'){
    if(!confirm('Reset all cards and purchases?'))return;S.cards=SEED.map(c=>({
      ...c
    }
    ));S.buys=[];S.inst=[];S.archiveBuys=[];S.archiveInst=[];S.recurringExpenses=[];S.savingsGoals=[];S.monthlyIncome=0;S.f='all';save()
  }
  else if(a==='exp'){
    if(!cloudUser||!encryptionReady||!activeDataKey){
      alert('Unlock your encrypted account before exporting a backup.');
      return;
    }
    try{
      const encrypted=await encryptObject(trackerPayload(),activeDataKey);
      const backup={
        format:'cc-tracker-encrypted-backup',
        version:ENCRYPTION_VERSION,
        exportedAt:new Date().toISOString(),
        kdf:'PBKDF2-SHA256',
        iterations:PBKDF2_ITERATIONS,
        salt:activeEnvelopeSalt,
        iv:encrypted.iv,
        ciphertext:encrypted.ciphertext,
        recovery:activeRecoveryEnvelope
      };
      const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;
      link.download='cc-tracker-encrypted-backup-'+iso(today)+'.json';
      link.click();
      URL.revokeObjectURL(url);
      S.backupLast=new Date().toISOString();
      localStorage.setItem(KEY+'.backupLast',JSON.stringify(S.backupLast));
      render();
    }catch(error){
      alert('Could not create encrypted backup: '+(error.message||error));
    }
    return;
  }
  else if(a==='imp'){
    if(!cloudUser||!encryptionReady||!activeDataKey){
      alert('Unlock your encrypted account before restoring a backup.');
      return;
    }
    const input=document.createElement('input');
    input.type='file';
    input.accept='application/json';
    input.onchange=()=>{
      if(!input.files||!input.files[0])return;
      const reader=new FileReader();
      reader.onload=async()=>{
        try{
          const backup=JSON.parse(reader.result);
          let payload;
          if(backup&&backup.version===2&&Array.isArray(backup.cards)&&Array.isArray(backup.buys)&&Array.isArray(backup.inst)){
            // Restore the older plain JSON export, then immediately re-encrypt it with this device's AES-256 key.
            payload=backup;
          }else if(backup&&backup.format==='cc-tracker-encrypted-backup'&&backup.salt&&backup.iv&&backup.ciphertext){
            if(!activeDataKey)throw new Error('Your device encryption key is unavailable. Restore this backup on the device that created it.');
            payload=await decryptObject(backup,activeDataKey);
          }else{
            throw new Error('Unsupported backup format. Select a V2 CC Tracker JSON backup or a current encrypted backup.');
          }
          if(!payload||!Array.isArray(payload.cards)||!Array.isArray(payload.buys)||!Array.isArray(payload.inst)){
            throw new Error('The backup data is incomplete or invalid.');
          }
          if(!confirm('Restore this backup? Your current tracker data will be replaced.'))return;
          hydratePayload(payload);
          await persistEncryptedPayload(payload);
          render();
          authNotice('Backup restored','Your backup has been restored and saved using this device’s encryption key.','success');
        }catch(error){
          alert('Backup could not be restored on this device. '+(error.message||''));
        }
      };
      reader.readAsText(input.files[0]);
    };
    input.click();
    return;
  }
  render();
}
);
document.addEventListener('input',e=>{
  if(e.target.id==='payment-category-search'){
    S.categorySearch=e.target.value;
    const options=document.querySelector('.payment-category-options');
    if(options){
      const cats=["all",...[...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[]),"Others"]];
      const filtered=[...new Set(cats)].filter(name=>!S.categorySearch||((name==="all"?"All categories":name).toLowerCase().includes(S.categorySearch.toLowerCase())));
      options.innerHTML=filtered.map(name=>`<button type="button" class="payment-category-option ${S.categoryFilter===name?"selected":""}" data-a="categoryFilter" data-v="${esc(name)}"><span>${name==="all"?"All categories":esc(name)}</span>${S.categoryFilter===name?'<i class="fa-solid fa-circle-check" aria-hidden="true"></i>':'<span class="payment-category-empty-check"></span>'}</button>`).join("")||'<div class="empty">No matching categories.</div>';
    }
    return;
  }
  if(e.target.id==='f-card-hex'&&S.edit){
    const value=e.target.value.trim();if(/^#[0-9a-fA-F]{6}$/.test(value)){S.edit.customColor=value;const color=document.getElementById('f-card-color');if(color)color.value=value;const swatch=document.querySelector('.blank-template-swatch');if(swatch)swatch.style.setProperty('--card-custom-color',value);const art=document.querySelector('.card-editor-preview .card-art-blank');if(art)art.style.setProperty('--card-custom-color',value);}
    return;
  }
  if(e.target.id==='monthly-income'){S.monthlyIncome=Math.max(0,Number(e.target.value)||0);save();return;}
  if(e.target.id==='home-search-input'){
    S.search=e.target.value;
    const results=document.getElementById('home-search-results');
    if(results)results.innerHTML=searchSuggestions(S.search);
    return;
  }
  if(e.target.id==='pf-name'){
    S.name=e.target.value;
    if(cloudUser&&encryptionReady)save();
    const a=document.getElementById('av');if(a)a.textContent=(S.name.trim().charAt(0).toUpperCase()||'?');return
  }
  if(S.pe&&e.target.id&&e.target.id.startsWith('p-')){
    readBuy();if($('#pv'))$('#pv').innerHTML=pv();const ip=$('#inst-preview');if(ip&&S.pe.total&&S.pe.term){
      const total=+S.pe.total,term=+S.pe.term,rate=+(S.pe.rate||0),payable=total*(1+rate*term/1200);ip.textContent='Monthly: '+money(payable/term)+' · Total repayment: '+money(payable)
    }
  }
}
);
document.addEventListener('change',e=>{
  if(e.target.id==='f-card-color'&&S.edit){
    S.edit.customColor=e.target.value;const hex=document.getElementById('f-card-hex');if(hex)hex.value=e.target.value;const art=document.querySelector('.card-editor-preview .card-art-blank');if(art)art.style.setProperty('--card-custom-color',e.target.value);const swatch=document.querySelector('.blank-template-swatch');if(swatch)swatch.style.setProperty('--card-custom-color',e.target.value);return;
  }
  if(e.target.id==='forecastMonths'){
    S.forecastMonths=+e.target.value;render()
  }
  else if(e.target.id==='analyticsMonth'){S.analyticsMonth=e.target.value||iso(today).slice(0,7);render()}
  else if(e.target.id==='reconCard'){
    S.reconCard=e.target.value
  }
  else if(e.target.id==='reconMonth'){
    S.reconDate=e.target.value
  }
  else if(e.target.id==='reconTotal'){
    S.reconTotal=e.target.value
  }
  else if(e.target.dataset.a==='reconCheck'){
    S.reconChecks[e.target.dataset.v]=e.target.checked
  }
  else if(e.target.id==='p-install'){
    readBuy();S.pe.install=e.target.checked;render();return
  }
  if(e.target.id==='monthJump'){
    S.m=new Date(S.m.getFullYear(),+e.target.value,1);render()
  }
  else if(e.target.id==='yearJump'){
    S.m=new Date(+e.target.value,S.m.getMonth(),1);render()
  }
}
);
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
    if(S.tab!=='cal'){S.tab='cal';render();}
    e.preventDefault();document.getElementById('home-search-input')?.focus();
  }
  if(e.key==='Escape'&&document.activeElement?.id==='home-search-input'){
    S.search='';const input=document.getElementById('home-search-input');if(input)input.value='';
    const results=document.getElementById('home-search-results');if(results)results.innerHTML='';input?.blur();
  }
});
// Touch swipe navigation on the calendar grid (horizontal gestures only).
let swipeX=null,swipeY=null;
document.addEventListener('touchstart',e=>{
  if(e.target.closest('#calendarGrid')){
    swipeX=e.changedTouches[0].clientX;swipeY=e.changedTouches[0].clientY
  }
}
, {
  passive:true
}
);
document.addEventListener('touchend',e=>{
  if(swipeX===null)return;const dx=e.changedTouches[0].clientX-swipeX,dy=e.changedTouches[0].clientY-swipeY;swipeX=null;swipeY=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.35){
    S.m=new Date(S.m.getFullYear(),S.m.getMonth()+(dx<0?1:-1),1);render()
  }
}
, {
  passive:true
}
);
// ─────────────────────────────────────────────────────────────
// AUTHENTICATION EVENT HANDLERS — Google sign-in is the only login option.
document.getElementById('auth-google').onclick=async()=>{
  authMsg('Redirecting to Google…');
  try{sessionStorage.setItem('cc-google-login-pending','1');}catch(_){}
  const {error}=await cloudClient.auth.signInWithOAuth({
    provider:'google',
    options:{
      redirectTo:'https://munsayacjf.github.io/cc-tracker-V14/'+(PAIR_MODE?'?pair=1':''),
      queryParams:{prompt:'select_account'}
    }
  });
  if(error){
    try{sessionStorage.removeItem('cc-google-login-pending');}catch(_){}
    authMsg(error.message);
  }
};

document.getElementById('auth-feedback-close').onclick=closeAuthNotice;
document.querySelector('[data-auth-dismiss]').onclick=closeAuthNotice;

document.addEventListener('click',async event=>{
  const clickedElement=event.target instanceof Element?event.target:null;
  const pairButton=clickedElement?.closest('#pair-device');
  if(pairButton){event.preventDefault();await startDevicePairing(pairButton);return;}
  const logoutButton=clickedElement?.closest('#cloud-logout');
  if(logoutButton){
    stopCloudSync();
    await cloudClient.auth.signOut();
    cloudUser=null;
    cloudReady=false;
    encryptionReady=false;
    activeDataKey=null;
    activeRecoveryKey=null;
    activeEnvelopeSalt=null;
    activeRecoveryEnvelope=null;
    pendingCloudRecord=null;
    pendingLegacyPayload=null;
    setAccountStorageScope(null);
    resetTrackerForAccount(null);
    setAuthStep();
    showAuth(true);
    authNotice('Signed out','You have safely signed out of your account.','success');
  }
});

cloudClient.auth.onAuthStateChange(async(event,session)=>{
  if(event==='SIGNED_OUT'){
    stopCloudSync();
    cloudUser=null;
    cloudReady=false;
    encryptionReady=false;
    activeDataKey=null;
    activeRecoveryKey=null;
    activeEnvelopeSalt=null;
    activeRecoveryEnvelope=null;
    pendingCloudRecord=null;
    pendingLegacyPayload=null;
    setAccountStorageScope(null);
    resetTrackerForAccount(null);
    setAuthStep('email');
    showAuth(true);
  }else if(session && event==='SIGNED_IN' && !cloudReady){
    await loadCloudForUser(session.user);
    // Only show the Google welcome notice after an OAuth sign-in initiated
    // in this tab. Session restoration on refresh must stay silent.
    let showGoogleWelcome=false;
    try{
      showGoogleWelcome=sessionStorage.getItem('cc-google-login-pending')==='1';
      if(showGoogleWelcome)sessionStorage.removeItem('cc-google-login-pending');
    }catch(_){}
    if(cloudReady && showGoogleWelcome){
      authNotice('Welcome back','Your Google account is connected and your cloud tracker is ready.','success');
    }
  }
});

// Start the card spread animation after the page is ready.
// The readyState check also covers cases where this script runs after DOMContentLoaded.
function startAuthCardAnimation(){
  const stack=document.getElementById('auth-card-stack');
  if(!stack)return;

  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      window.setTimeout(()=>{
        stack.classList.add('cards-scattered');
      },450);
    });
  });
}

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',startAuthCardAnimation,{once:true});
}else{
  startAuthCardAnimation();
}

initCloudSession();


let cardDeckGesture=null;
function paintCardDeckDrag(dx){
  const deck=document.getElementById("cardCarousel");if(!deck)return;
  const width=Math.max(1,deck.clientWidth),limit=width*.82,drag=Math.max(-limit,Math.min(limit,dx));
  const direction=drag<0?1:-1,progress=Math.min(1,Math.abs(drag)/width);
  deck.classList.add("is-dragging");
  deck.style.setProperty("--deck-drag",drag+"px");
  deck.style.setProperty("--deck-progress",progress);
  deck.querySelectorAll(".card-deck-item").forEach(item=>{
    const index=+item.dataset.cardIndex,active=+(deck.dataset.activeIndex||0),offset=index-active;
    let x=offset===0?drag:offset*(22+Math.max(0,Math.abs(offset)-1)*13);
    let scale=offset===0?1:Math.max(.88,1-Math.abs(offset)*.035);
    let y=Math.abs(offset)*3,opacity=Math.abs(offset)>2?0:Math.abs(offset)===2?.72:Math.abs(offset)===1?.9:1;
    if(offset===direction){
      // Keep the incoming card anchored while the active card is pulled.
      // It only lifts/scales slightly, then moves forward during the settle animation.
      x=direction*22;
      scale=.965+progress*.035;
      y=3*(1-progress);
      opacity=.9+.1*progress;
    }else if(offset===0){scale=1-progress*.025;}
    item.style.setProperty("--deck-x-live",x+"px");
    item.style.setProperty("--deck-y-live",y+"px");
    item.style.setProperty("--deck-scale-live",scale);
    item.style.setProperty("--deck-opacity-live",opacity);
  });
  const pagination=document.getElementById("cardPagination");
  if(pagination)pagination.style.setProperty("--page-drag",String(Math.min(1,progress)));
}
function finishCardDeckGesture(commit){
  const deck=document.getElementById("cardCarousel");if(!deck)return;
  deck.classList.remove("is-dragging");
  deck.style.removeProperty("--deck-drag");
  deck.style.removeProperty("--deck-progress");
  const pagination=document.getElementById("cardPagination");if(pagination)pagination.style.removeProperty("--page-drag");
  if(commit){
    const target=Math.max(0,Math.min(Math.max(0,S.cards.length-1),(S.cardCarouselIndex||0)+commit));
    if(target!==(S.cardCarouselIndex||0)){
      deck.classList.add("is-settling");
      deck.querySelectorAll(".card-deck-item").forEach(item=>{
        const index=+item.dataset.cardIndex,offset=index-target,depth=Math.abs(offset),side=offset>0?1:-1;
        const x=offset===0?0:side*(22+Math.max(0,depth-1)*13),scale=offset===0?1:Math.max(.88,1-depth*.035),y=depth*3,opacity=depth>2?0:depth===2?.72:depth===1?.9:1;
        item.style.setProperty("--deck-x-live",x+"px");
        item.style.setProperty("--deck-y-live",y+"px");
        item.style.setProperty("--deck-scale-live",scale);
        item.style.setProperty("--deck-opacity-live",opacity);
        item.style.zIndex=String(100-depth);
      });
      const dot=pagination?.querySelector(".card-page-current");
      if(dot){dot.classList.remove("page-dot-pulse");void dot.offsetWidth;dot.classList.add("page-dot-pulse");}
      window.setTimeout(()=>{S.cardCarouselIndex=target;render();},540);
      return;
    }
  }
  deck.querySelectorAll(".card-deck-item").forEach(item=>{
    ["--deck-x-live","--deck-y-live","--deck-scale-live","--deck-opacity-live"].forEach(prop=>item.style.removeProperty(prop));
  });
}
document.addEventListener("pointerdown",e=>{
  const deck=e.target.closest("#cardCarousel");if(!deck||e.button!==0)return;
  cardDeckGesture={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastTime:performance.now(),velocity:0,moved:false};
  deck.setPointerCapture?.(e.pointerId);
});
document.addEventListener("pointermove",e=>{
  if(!cardDeckGesture||e.pointerId!==cardDeckGesture.id)return;
  const dx=e.clientX-cardDeckGesture.x,dy=e.clientY-cardDeckGesture.y;
  if(Math.abs(dy)>Math.abs(dx)*1.25&&!cardDeckGesture.moved){cardDeckGesture=null;return;}
  if(Math.abs(dx)>4){cardDeckGesture.moved=true;const now=performance.now(),dt=Math.max(1,now-cardDeckGesture.lastTime);cardDeckGesture.velocity=(e.clientX-cardDeckGesture.lastX)/dt;cardDeckGesture.lastX=e.clientX;cardDeckGesture.lastTime=now;paintCardDeckDrag(dx);if(e.cancelable)e.preventDefault();}
},{passive:false});
function endCardDeckPointer(e){
  if(!cardDeckGesture||e.pointerId!==cardDeckGesture.id)return;
  const deck=document.getElementById("cardCarousel"),dx=e.clientX-cardDeckGesture.x,velocity=cardDeckGesture.velocity;
  const threshold=Math.max(42,(deck?.clientWidth||300)*.16);
  let commit=0;if(cardDeckGesture.moved&&(Math.abs(dx)>threshold||Math.abs(velocity)>.48))commit=dx<0?1:-1;
  if((commit<0&&(S.cardCarouselIndex||0)<=0)||(commit>0&&(S.cardCarouselIndex||0)>=S.cards.length-1))commit=0;
  cardDeckGesture=null;finishCardDeckGesture(commit);
}
document.addEventListener("pointerup",endCardDeckPointer);
document.addEventListener("pointercancel",e=>{if(!cardDeckGesture)return;cardDeckGesture=null;finishCardDeckGesture(0);});

