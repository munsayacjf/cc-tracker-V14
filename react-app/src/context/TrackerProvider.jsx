import { createContext,useContext,useMemo,useState } from 'react';
import { loadLegacyGuestData } from '../services/trackerStorage.js';
import { normalizeTracker } from '../services/trackerModel.js';
import { openTransferPackage } from '../services/migrationCrypto.js';
const TrackerContext=createContext(null);
export function TrackerProvider({children}){
 const [loaded]=useState(()=>loadLegacyGuestData());
 const [data,setData]=useState(loaded.data);
 const [source,setSource]=useState(loaded.source);
 const [warning,setWarning]=useState(loaded.warning);
 const importTransfer=async(file,password)=>{
  const text=await file.text();
  const pkg=JSON.parse(text);
  const payload=await openTransferPackage(pkg,password);
  const next=normalizeTracker(payload);
  setData(next);setSource('imported-transfer');
  setWarning('Encrypted transfer decrypted successfully and loaded into this React session only. No V14 storage or Supabase records were changed.');
  return next;
 };
 const importBackup=file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>{try{const next=normalizeTracker(JSON.parse(String(reader.result)));setData(next);setSource('imported-backup');setWarning('Backup loaded into this React session only. Nothing has been written to V14 storage or Supabase.');resolve(next)}catch(error){reject(error)}};
  reader.onerror=()=>reject(new Error('Could not read the selected backup file.'));
  reader.readAsText(file);
 });
 const value=useMemo(()=>({data,source,warning,importBackup,importTransfer}),[data,source,warning]);
 return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}
export function useTracker(){const value=useContext(TrackerContext);if(!value)throw new Error('useTracker must be used inside TrackerProvider');return value;}
