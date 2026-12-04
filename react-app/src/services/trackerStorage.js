import { DEFAULT_CARDS, emptyTracker, normalizeTracker } from './trackerModel.js';

const STORAGE_BASE='cardcalendar.v1';
const GUEST_KEY=STORAGE_BASE+'.guest';
const KEYS={cards:GUEST_KEY,buys:GUEST_KEY+'.buys',inst:GUEST_KEY+'.inst',archiveBuys:GUEST_KEY+'.archiveBuys',archiveInst:GUEST_KEY+'.archiveInst',reconciliations:GUEST_KEY+'.reconciliations',categories:GUEST_KEY+'.categories',customCategories:GUEST_KEY+'.customCategories',recurringExpenses:GUEST_KEY+'.recurringExpenses',savingsGoals:GUEST_KEY+'.savingsGoals',monthlyIncome:GUEST_KEY+'.monthlyIncome',name:GUEST_KEY+'.name'};
function readJSON(key,fallback){try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw)}catch{return fallback}}
export function loadLegacyGuestData(){
 const hasPlaintext=Object.values(KEYS).some(key=>localStorage.getItem(key)!==null);
 if(!hasPlaintext)return {data:{...emptyTracker(),cards:DEFAULT_CARDS.map(card=>({...card}))},source:'guest-defaults',warning:null};
 const data={
  cards:readJSON(KEYS.cards,null),buys:readJSON(KEYS.buys,[]),inst:readJSON(KEYS.inst,[]),
  archiveBuys:readJSON(KEYS.archiveBuys,[]),archiveInst:readJSON(KEYS.archiveInst,[]),
  reconciliations:readJSON(KEYS.reconciliations,[]),categories:readJSON(KEYS.categories,undefined),
  customCategories:readJSON(KEYS.customCategories,[]),recurringExpenses:readJSON(KEYS.recurringExpenses,[]),
  savingsGoals:readJSON(KEYS.savingsGoals,[]),monthlyIncome:readJSON(KEYS.monthlyIncome,0),name:readJSON(KEYS.name,''),
 };
 return {data:normalizeTracker(data),source:'legacy-guest-plaintext',warning:'Loaded existing unencrypted guest data from the V14-compatible browser storage keys. This adapter is read-only; it does not modify or delete V14 records.'};
}
export function parseTrackerBackup(input){
 const raw=typeof input==='string'?JSON.parse(input):input;
 const payload=raw?.data&&typeof raw.data==='object'?raw.data:raw;
 if(!payload||typeof payload!=='object'||!Array.isArray(payload.cards))throw new Error('This file does not look like a Card Calendar tracker backup.');
 return normalizeTracker(payload);
}
