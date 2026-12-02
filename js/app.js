const FRESH_MODE=new URLSearchParams(location.search).get('fresh')==='1';
const KEY='cardcalendar.v1'+(FRESH_MODE?'.fresh':'') ,MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const SUPABASE_URL='https://mmtprogptncshnvojugb.supabase.co', SUPABASE_KEY='sb_publishable_yv-2MeHVPZubGiviOnCDEw_ovPzvQnm';
const cloudClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let cloudUser=null,cloudReady=false,cloudBusy=false,cloudTimer=null;
// ─────────────────────────────────────────────────────────────
// SUPABASE AUTHENTICATION AND CLOUD SYNC
// ─────────────────────────────────────────────────────────────
let authStep='email';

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

function setAuthStep(step){
  authStep=step;
  const cover=document.getElementById('auth-cover');
  const emailStep=document.getElementById('auth-email-step');
  const passwordStep=document.getElementById('auth-password-step');
  const divider=document.getElementById('auth-divider');
  const title=document.getElementById('auth-title');
  const description=document.getElementById('auth-description');
  cover.dataset.step=step;
  emailStep.hidden=step!=='email';
  passwordStep.hidden=step!=='password';
  divider.hidden=step!=='email';
  title.textContent=step==='email'?'Welcome back':'Enter your password';
  description.textContent=step==='email'
    ?'Sign in to access your personal cloud tracker.'
    :'Enter your password to continue to your account.';
  if(step==='password'){
    document.getElementById('auth-email-chip').textContent=document.getElementById('auth-email').value.trim();
    document.getElementById('auth-password').focus();
  }else{
    document.getElementById('auth-email').focus();
  }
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
    cards:S.cards,
    buys:S.buys,
    inst:S.inst,
    archiveBuys:S.archiveBuys,
    archiveInst:S.archiveInst,
    reconciliations:S.reconciliations||[],categories:S.categories||DEFAULT_CATEGORIES,customCategories:S.customCategories||[],
    name:S.name||'',
    recurringExpenses:S.recurringExpenses||[]
  }
}
function saveLocalOnly(){
  try{
    const payload=trackerPayload();
    localStorage.setItem(KEY,JSON.stringify(S.cards));
    localStorage.setItem(KEY+'.buys',JSON.stringify(S.buys));
    localStorage.setItem(KEY+'.inst',JSON.stringify(S.inst));
    localStorage.setItem(KEY+'.archiveBuys',JSON.stringify(S.archiveBuys));
    localStorage.setItem(KEY+'.archiveInst',JSON.stringify(S.archiveInst));
    localStorage.setItem(KEY+'.reconciliations',JSON.stringify(payload.reconciliations));
    localStorage.setItem(KEY+'.categories',JSON.stringify(payload.categories));localStorage.setItem(KEY+'.customCategories',JSON.stringify(payload.customCategories));
    localStorage.setItem(KEY+'.recurringExpenses',JSON.stringify(payload.recurringExpenses));
  }
  catch(e){
    S.storageError='Browser storage error'
  }
}
function hydratePayload(d){
  S.cards=Array.isArray(d.cards)?d.cards:[];
  S.buys=Array.isArray(d.buys)?d.buys:[];
  S.inst=Array.isArray(d.inst)?d.inst:[];
  S.archiveBuys=Array.isArray(d.archiveBuys)?d.archiveBuys:[];
  S.archiveInst=Array.isArray(d.archiveInst)?d.archiveInst:[];
  S.reconciliations=Array.isArray(d.reconciliations)?d.reconciliations:[];S.categories=Array.isArray(d.categories)?d.categories:DEFAULT_CATEGORIES;S.customCategories=Array.isArray(d.customCategories)?d.customCategories:[];
  S.name=d.name||'';
  S.recurringExpenses=Array.isArray(d.recurringExpenses)?d.recurringExpenses:[];
  try{
    localStorage.setItem(KEY+'.name',S.name)
  }
  catch(e){
  }
  saveLocalOnly()
}
async function cloudSaveNow(){
  if(!cloudUser||!cloudReady||cloudBusy)return;
  cloudBusy=true;
  try{
    const payload=trackerPayload();
    const{
      error
    }
    =await cloudClient.from('cc_tracker_data').upsert({
      user_id:cloudUser.id,data:payload
    }
    ,{
      onConflict:'user_id'
    }
    );
    if(error)throw error;
  }
  catch(e){
    console.warn('Cloud sync failed',e);
    S.storageError='Cloud sync failed — data remains locally saved'
  }
  finally{
    cloudBusy=false
  }
}
function scheduleCloudSave(){
  if(!cloudUser||!cloudReady)return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(cloudSaveNow,700)
}
async function loadCloudForUser(user){
  cloudUser=user;
  authMsg('Loading your cloud data…');
  showAuth(true);
  try{
    const{
      data,
      error
    }
    =await cloudClient.from('cc_tracker_data').select('data').eq('user_id',user.id).maybeSingle();
    if(error)throw error;
    if(data&&data.data){
      hydratePayload(data.data)
    }
    else{
      S.cards=[];
      S.buys=[];
      S.inst=[];
      S.archiveBuys=[];
      S.archiveInst=[];
      S.reconciliations=[];
      S.categories=DEFAULT_CATEGORIES.slice();S.customCategories=[];
      S.name=user.user_metadata?.full_name||user.user_metadata?.name||user.user_metadata?.given_name||'';
      saveLocalOnly();
      const{
        error:upErr
      }
      =await cloudClient.from('cc_tracker_data').upsert({
        user_id:user.id,data:trackerPayload()
      }
      ,{
        onConflict:'user_id'
      }
      );
      if(upErr)throw upErr
    }
    cloudReady=true;
    showAuth(false);
    render()
  }
  catch(e){
    cloudReady=false;
    authMsg('Cloud load failed: '+(e.message||e))
  }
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
    else authMsg('Log in or create an account.')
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
  search:'',
  instExpanded:{
  }
  ,
  archiveBuys:loadArchive('archiveBuys'),
  archiveInst:loadArchive('archiveInst'),
  archiveOpen:false,
  archiveFilter:'all',
  confirmAction:null,
  reconciliations:loadExtra('reconciliations',[]),categories:loadExtra('categories',DEFAULT_CATEGORIES),customCategories:loadExtra('customCategories',[]),analyticsMonth:iso(today).slice(0,7),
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
  storageError:null,
  recurringExpenses:loadExtra('recurringExpenses',[]),
  recurringEdit:null
}
;
/* Core rule: a purchase on or before the cutoff day lands on that month's statement; after it, next month's. */ function stmt(c,d){
  let s=mk(d.getFullYear(),d.getMonth(),c.cut);
  if(s<d)s=mk(d.getFullYear(),d.getMonth()+1,c.cut);
  const due=mk(s.getFullYear(),s.getMonth()+(c.due>c.cut?0:1),c.due);
  return {
    s,
    due
  }
  ;
}
const prevStmt=(c,s)=>stmt(c,new Date(s.getFullYear(),s.getMonth(),0));
const ICON={
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  pay:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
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
    let inner='',
    sty='';
    if(fc){
      const {
        s,
        due
      }
      =stmt(fc,dt);
      const cutDay=s.getDate();
      const prev=mk(s.getFullYear(),s.getMonth()-1,fc.cut),
      startDay=prev.getDate()+1;
      const inWindow=(dt>=new Date(prev.getFullYear(),prev.getMonth(),prev.getDate()+1)&&dt<=s);
      if(inWindow)sty=`background:${fc.color}18`;
      if(d===cutDay)inner+=`<i class="ring" style="border-color:${fc.color}">
    </i>`;
      if(d===due.getDate()&&due.getMonth()===mo)inner+=`<i class="sq" style="background:${fc.color}">
    </i>`;
    }
    else{
      const m=S.cards.map(c=>(c.cut===d?`<i class="ring" style="border-color:${c.color}" title="${esc(c.name)} cutoff">
    </i>`:'')+(c.due===d?`<i class="sq" style="background:${c.color}" title="${esc(c.name)} payment due">
    </i>`:'')).join('');
      inner=m?`<div class="mk">${m}</div>`:''
    }
    const pm=S.buys.filter(b=>b.date===iso(dt)&&cardOf(b.card)&&(!fc||b.card===fc.id)).map(b=>`<i class="dm" style="background:${cardOf(b.card).color}">
    </i>`).join('');
    if(pm)inner+=`<div class="mk">${pm}</div>`;
    const cls='day'+(+dt===+today?' today':'')+(+dt===+S.sel?' sel':'');
    cells+=`<button class="${cls}" style="${sty}" data-a="sel" data-v="${y},${mo},${d}">
    <span>${d}</span>${inner}</button>`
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
  const db=S.buys.filter(b=>b.date===iso(S.sel)&&cardOf(b.card));
  const dbl=db.length?'<b style="font-size:15px;margin-top:12px">Logged this day</b>'+db.map(buyRow).join(''):'';
  // Include logged purchases (active + archived) and installment payments
  // explicitly marked paid in the displayed month.
  const purchaseSpending=[...S.buys,...S.archiveBuys].filter(b=>b.date.startsWith(monthKey)&&cardOf(b.card)&&(!fc||b.card===fc.id));
  const installmentSpending=[...S.inst,...S.archiveInst].flatMap(i=>{
    if(!cardOf(i.card)||(fc&&i.card!==fc.id))return [];
    const monthly=+i.monthly||(+i.totalPayable||+i.total)/+i.term;
    const paid=Array.isArray(i.paidMonths)?i.paidMonths:[];
    return installmentMonths(i).flatMap((dt,n)=>paid[n]&&iso(dt).slice(0,7)===monthKey?[{amount:monthly}]:[]);
  });
  const totalSpent=purchaseSpending.reduce((sum,b)=>sum+(+b.amt||0),0)+installmentSpending.reduce((sum,p)=>sum+p.amount,0);
  const spendingCount=purchaseSpending.length+installmentSpending.length;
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
      <button class="profile-shortcut" data-a="searchNav" data-v="prof" aria-label="Open profile">${ICON.prof}</button></div>
    <div class="home-search"><span class="home-search-icon" aria-hidden="true">⌕</span>
      <input id="home-search-input" type="search" value="${esc(S.search)}" placeholder="Search cards, transactions, or pages..." autocomplete="off" aria-label="Search cards, transactions, or pages">
      <kbd>⌘ K</kbd><div class="search-results" id="home-search-results" role="listbox">${searchSuggestions(S.search)}</div></div>
  </section>
  <section class="spending-hero"><div class="spending-hero-top"><span>${monthLabel}</span><span class="spending-live-dot"></span></div>
    <span class="spending-label">Total Spending</span><strong class="spending-total">${money(totalSpent)}</strong>
    <div class="spending-meta"><span class="spending-meta-pill">${spendingCount} transaction${spendingCount===1?'':'s'}</span><span>${fc?esc(fc.name):S.cards.length+' cards'} included</span></div></section>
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
  <div class="legend">
    <span>
    <i class="ring" style="border-color:#8e8e93">
    </i>Cutoff / statement</span>
    <span>
    <i class="sq" style="background:#8e8e93">
    </i>Payment due</span>
    <span>
    <i class="dm" style="background:#8e8e93">
    </i>Purchase logged</span>
    </div>
  ${fc?`<span class="cal-key">The card's purchase-window dates are lightly tinted. A ring marks its statement cutoff, and a square marks the payment due date.</span>`:`<span class="cal-key">Each card's cutoff/statement date is shown as a ring and its due date as a square. The colors match the card chips.</span>`}
 </div>
 <div class="glass pad col" style="gap:4px">
  <b style="font-size:18px">${WD[S.sel.getDay()]}, ${fd(S.sel)}</b>
    <span class="sub">${fc?'Selected card purchase outcome':'Purchase outcomes for this date'}</span>
  ${fc?`<div class="col" style="gap:0;margin-top:6px"><div class="item"><i class="dot" style="background:${fc.color};width:14px;height:14px"></i><div class="t"><b>${
    esc(fc.name)
  }
  </b><i>Statement closes ${
    fd(stmt(fc,S.sel).s)
  }
  </i></div><div class="r"><b>Pay ${
    fd(stmt(fc,S.sel).due)
  }
  </b><i>${
    diff(stmt(fc,S.sel).due,S.sel)
  }
  days after purchase</i></div></div>${
    dbl
  }
  </div>`:`<div class="col" style="gap:0;margin-top:6px">${
    S.cards.map(c=>{
      const {
        s,due
      }
      =stmt(c,S.sel);return `<div class="item">
    <i class="dot" style="background:${c.color};width:14px;height:14px">
    </i>
    <div class="t">
    <b>${esc(c.name)}</b>
    <i>Statement closes ${fd(s)}</i>
    </div>
    <div class="r">
    <b>Pay ${fd(due)}</b>
    <i>${diff(due,S.sel)} days after purchase</i>
    </div>
    </div>`
    }
    ).join('')
  }
  ${
    dbl
  }
  </div>`}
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
 return `<div class="head"><div class="col" style="gap:4px"><h1>Analytics</h1><span class="sub">Spending and credit overview</span></div></div>
 <div class="glass pad col"><div class="row" style="justify-content:space-between"><b style="font-size:18px">Monthly spending</b><input id="analyticsMonth" type="month" value="${esc(month)}" style="max-width:155px;padding:8px;border-radius:10px;background:rgba(120,120,128,.12)"></div><div class="col" style="gap:4px"><span class="sub">TOTAL SPENDING</span><strong style="font-size:32px;font-variant-numeric:tabular-nums">${money(total)}</strong><span class="sub">${entries.length} entries · ${change===null?'No previous-month comparison':(change>0?'+':'')+change.toFixed(1)+'% vs previous month'}</span></div><div class="analytics-bars">${trend.map(x=>`<div class="analytics-bar-col"><div class="analytics-bar" style="height:${Math.max(3,x.value/maxTrend*100)}%" title="${money(x.value)}"></div><small>${x.label}</small></div>`).join('')}</div><b>Category breakdown</b>${cats.length?cats.map((x,n)=>`<div class="col" style="gap:5px"><div class="row" style="justify-content:space-between"><span>${esc(x.name)}</span><b>${money(x.total)}</b></div><div class="analytics-track"><span style="width:${total?x.total/total*100:0}%;background:${palette[n%palette.length]}"></span></div></div>`).join(''):'<div class="empty">No categorized spending for this month.</div>'}<span class="sub">Purchases count on purchase date. Installments count only when marked paid, preventing duplicate purchase totals.</span></div>
 <div class="glass pad col"><div class="row" style="justify-content:space-between"><b style="font-size:18px">Credit utilization</b><button class="btn g" style="padding:7px 10px" data-a="searchNav" data-v="prof">Reconcile</button></div>${known.length?`<div class="util-ring" style="--util:${Math.min(100,util)}%"><div><b>${util.toFixed(1)}%</b><small>UTILIZED</small></div></div><div class="feature-grid"><div class="feature-stat"><small>Reconciled limits</small><b>${money(limit)}</b></div><div class="feature-stat"><small>Outstanding</small><b>${money(balance)}</b></div><div class="feature-stat"><small>Available</small><b>${money(Math.max(0,limit-balance))}</b></div><div class="feature-stat"><small>Cards reconciled</small><b>${known.length}/${S.cards.length}</b></div></div>${latest.map(x=>{const p=x.r&&+x.c.limit>0?+x.r.actual/+x.c.limit*100:null;return`<div class="col" style="gap:5px"><div class="row" style="justify-content:space-between"><b>${esc(x.c.name)}</b><span class="sub">${p===null?'No balance':p.toFixed(1)+'%'}</span></div><div class="analytics-track"><span style="width:${Math.min(100,p||0)}%;background:${p>=70?'#ff3b30':p>=35?'#ff9500':'#34c759'}"></span></div><span class="sub">${x.r?money(x.r.actual)+' · limit '+money(x.c.limit)+' · updated '+new Date(x.r.date).toLocaleDateString('en-PH'):'Add limit and reconcile this card'}</span></div>`}).join('')}`:'<div class="empty">Add each card’s credit limit, then save a statement reconciliation in Profile to establish its outstanding balance.</div>'}<span class="sub">Only cards with both a credit limit and a saved reconciliation are included. These are manually reconciled statement balances, not live bank balances.</span></div>
 <div class="glass pad col"><div class="row" style="justify-content:space-between"><b style="font-size:18px">Installments</b><span class="badge">${plans.length} active</span></div><div class="feature-grid"><div class="feature-stat"><small>Remaining scheduled payments</small><b>${money(remaining)}</b></div><div class="feature-stat"><small>Monthly commitment</small><b>${money(commit)}</b></div></div>${plans.length?plans.map(i=>{const pc=(i.paidMonths||[]).filter(Boolean).length,t=+i.term,m=+i.monthly||(+i.totalPayable||+i.total)/Math.max(1,t),left=Math.max(0,t-pc),open=!!S.instExpanded[i.id],c=cardOf(i.card);return`<div class="installment-compact"><button class="installment-summary" data-a="instExpand" data-v="${i.id}"><span class="dot" style="background:${c.color}"></span><span class="t"><b>${esc(i.note||'Installment plan')}</b><i>${esc(c.name)} · ${pc}/${t} paid</i></span><span class="r"><b>${money(m)}/mo</b><i>${left} left</i></span><span>${open?'⌃':'⌄'}</span></button><div class="analytics-track"><span style="width:${pc/Math.max(1,t)*100}%"></span></div>${open?`<div class="col" style="gap:6px;padding:8px 4px">${installmentMonths(i).map((d,n)=>`<div class="row" style="justify-content:space-between"><span class="sub">${n+1}/${t} · ${MO[d.getMonth()]} ${d.getFullYear()}</span><button class="paid-toggle ${i.paidMonths?.[n]?'':'unpaid'}" data-a="instPaid" data-v="${i.id}" data-n="${n}">${i.paidMonths?.[n]?'Paid ✓':'Mark paid'}</button></div>`).join('')}</div>`:''}</div>`}).join(''):'<div class="empty">No active installment plans.</div>'}<button class="btn g" data-a="searchNav" data-v="pay">Open payments and full installment list</button></div>${forecastView()}`;
}


function recurringNextDate(date,frequency){
  const d=pd(date);
  if(frequency==='weekly')d.setDate(d.getDate()+7);
  else if(frequency==='quarterly')d.setMonth(d.getMonth()+3);
  else if(frequency==='yearly')d.setFullYear(d.getFullYear()+1);
  else d.setMonth(d.getMonth()+1);
  return iso(d);
}
function recurringView(){
  const active=S.recurringExpenses.filter(x=>x.status==='active').sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
  const monthly=active.reduce((s,x)=>s+(+x.amount||0)*(x.frequency==='weekly'?52/12:x.frequency==='quarterly'?1/3:x.frequency==='yearly'?1/12:1),0);
  const week=active.filter(x=>diff(pd(x.nextDate),today)>=0&&diff(pd(x.nextDate),today)<=7);
  const next30=active.filter(x=>diff(pd(x.nextDate),today)>=0&&diff(pd(x.nextDate),today)<=30);
  let h='<section class="glass pad col recurring-panel"><div class="row"><div class="col"><b style="font-size:18px">Recurring expenses</b><span class="sub">Manual confirmation · no automatic transactions</span></div><span class="sp"></span><button class="btn" data-a="recNew">+ Add</button></div>';
  h+='<div class="feature-grid"><div class="feature-stat"><small>Monthly commitment</small><b>'+money(monthly)+'</b></div><div class="feature-stat"><small>Due this week</small><b>'+money(week.reduce((s,x)=>s+(+x.amount||0),0))+'</b></div><div class="feature-stat"><small>Next 30 days</small><b>'+money(next30.reduce((s,x)=>s+(+x.amount||0),0))+'</b></div><div class="feature-stat"><small>Active expenses</small><b>'+active.length+'</b></div></div><b>Upcoming charges</b>';
  if(!active.length)h+='<div class="empty">No active recurring expenses. Add one to track bills and subscriptions.</div>';
  active.forEach(x=>{const days=diff(pd(x.nextDate),today);h+='<div class="recurring-row"><div class="recurring-mark">↻</div><div class="t"><b>'+esc(x.name)+'</b><i>'+esc(x.category)+' · '+esc(x.frequency)+' · '+esc(cardOf(x.card)?.name||'No card')+'</i><small>Due '+fd(pd(x.nextDate))+' · reminder '+(x.reminderDays??3)+' days before</small></div><div class="r"><b>'+money(x.amount)+'</b><span class="badge '+(days<=3?'red':days<=7?'or':'')+'">'+(days<0?'Overdue':days===0?'Today':days+' days')+'</span></div><button class="paid-toggle" data-a="recPaid" data-v="'+x.id+'">Mark paid</button><button class="ib" data-a="recEdit" data-v="'+x.id+'">✎</button><button class="ib" data-a="recSkip" data-v="'+x.id+'" title="Skip this occurrence">↷</button></div>'});
  S.recurringExpenses.filter(x=>x.status==='paused').forEach(x=>{h+='<div class="item"><div class="t"><b>'+esc(x.name)+'</b><i>Paused · '+money(x.amount)+'</i></div><button class="paid-toggle unpaid" data-a="recResume" data-v="'+x.id+'">Resume</button><button class="ib" data-a="recEdit" data-v="'+x.id+'">✎</button></div>'});
  return h+'</section>';
}

function payView(){
  const it=[];
  S.cards.forEach(c=>{
    const cur=stmt(c,today),pv=prevStmt(c,cur.s);   if(pv.due>=today)it.push({
      c,...pv,kind:'Statement issued '+fd(pv.s)
    }
    );   it.push({
      c,...cur,kind:'Open cycle closes '+fd(cur.s)
    }
    )
  }
  );
  it.sort((a,b)=>a.due-b.due);
  const rows=it.map(r=>{
    const d=diff(r.due,today),cls=d<=3?'red':d<=7?'or':'',amt=S.buys.filter(b=>b.card===r.c.id&&+stmt(r.c,pd(b.date)).s===+r.s).reduce((a,b)=>a+(+b.amt||0),0);   return `<div class="item">
    <i class="dot" style="background:${r.c.color};width:14px;height:14px">
    </i>
    <div class="t">
    <b>${esc(r.c.name)}</b>
    <i>${r.kind}${amt?' · '+money(amt)+' logged':''}</i>
    </div>
    <div class="r">
    <b>${fd(r.due)}</b>
    <span class="badge ${cls}">${d===0?'Today':d+' days'}</span>
    </div>
    </div>`
  }
  ).join('');
  return `<div class="head">
    <div class="col" style="gap:4px">
    <h1>Payments</h1>
    <span class="sub">Soonest due first</span>
    </div>
    </div>
 <div class="glass pad col" style="gap:0">${rows||'<div class="empty">No cards yet.</div>'}</div>
 <div class="glass pad col" style="gap:0">
    <b style="font-size:18px;padding-bottom:6px">Installments</b>${installmentView()}</div>
 <div class="glass pad col" style="gap:0">
    <b style="font-size:18px;padding-bottom:6px">Purchases</b><div class="chips"><button class="chip ${S.categoryFilter==='all'?'on':''}" data-a="categoryFilter" data-v="all">All</button>${[...new Set([...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[])])].map(x=>`<button class="chip ${S.categoryFilter===x?'on':''}" data-a="categoryFilter" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>${S.buys.filter(b=>cardOf(b.card)&&(S.categoryFilter==='all'||(b.category||'Others')===S.categoryFilter)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(buyRow).join('')||'<div class="empty">No purchases in this category.</div>'}</div>
 ${recurringView()}
 <span class="sub" style="padding:0 6px">Open cycle: purchases you make now, due on the date shown. Issued statements are already billed.</span>`
}
function cardsView(){
  const rows=S.cards.map(c=>`<button class="item" data-a="edit" data-v="${c.id}">
    <i class="dot" style="background:${c.color};width:14px;height:14px">
    </i>
    <div class="t">
    <b>${esc(c.name)}</b>
    <i>Cutoff ${ord(c.cut)} · Due ${ord(c.due)} · Buy from ${ord(c.cut>=31?1:c.cut+1)}</i>${c.note?`<i>${
    esc(c.note)
  }
  </i>`:''}</div>
    <span class="sub">›</span>
    </button>`).join('');
  return `<div class="head">
    <div class="col" style="gap:4px">
    <h1>Cards</h1>
    <span class="sub">Tap a card to edit</span>
    </div>
    <button class="ib" data-a="edit" data-v="new" aria-label="Add card">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
    <path d="M12 5v14M5 12h14"/>
    </svg>
    </button>
    </div>
 <div class="glass pad col" style="gap:0">${rows||'<div class="empty">No cards yet. Tap + to add one.</div>'}</div>
 `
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
  <button class="btn g" type="button" data-a="addCategory">＋ Add custom category</button>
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
  const items=[...S.archiveBuys.map(x=>({
    ...x,kind:'purchase'
  }
  )),
  ...S.archiveInst.map(x=>({
    ...x,kind:'installment'
  }
  ))];
  return `<div class="glass pad col">
    <div class="row">
    <b style="font-size:18px">Completed payments archive</b>
    <button class="ib archive-close" data-a="archiveClose" aria-label="Close archive">×</button>
    </div>
    <div class="chips">
    <button class="chip ${S.archiveFilter==='all'?'on':''}" data-a="archiveFilter" data-v="all">All</button>
    <button class="chip ${S.archiveFilter==='purchase'?'on':''}" data-a="archiveFilter" data-v="purchase">Purchases</button>
    <button class="chip ${S.archiveFilter==='installment'?'on':''}" data-a="archiveFilter" data-v="installment">Installments</button>
    </div>${items.filter(x=>S.archiveFilter==='all'||x.kind===S.archiveFilter).map(x=>`<div class="item"><div class="t"><b>${
    esc(x.note|| (x.kind==='purchase'?'Purchase':'Installment plan'))
  }
  </b><i>${
    x.kind==='purchase'?`${esc(cardOf(x.card)?.name||'Card')} · ${x.date}`:`${esc(cardOf(x.card)?.name||'Card')} · ${x.term} months · ${x.term}/${x.term} paid`
  }
  </i></div><button class="btn d" style="padding:7px 10px" data-a="archiveDelete" data-v="${x.id}" data-kind="${x.kind}">Delete</button></div>`).join('')||'<div class="empty">Nothing archived in this filter.</div>'}</div>`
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
  S.cards.forEach(c=>{
    const cur=stmt(c,today),pv=prevStmt(c,cur.s),d=pv.due>=today?pv.due:cur.due;if(!nx||d<nx.d)nx={
      c,d
    }
  }
  );
  const m=iso(today).slice(0,7),
  tot=S.buys.filter(b=>b.date.startsWith(m)).reduce((a,b)=>a+(+b.amt||0),0);
  return `<div class="head">
    <div class="col" style="gap:4px">
    <h1>Profile</h1>
    <span class="sub">Your settings and data</span>
    </div>
    </div>

 ${cloudUser?`<div class="glass pad col"><div class="row" style="align-items:center"><div class="av" style="width:48px;height:48px;font-size:20px">${
    esc((S.name||cloudUser.email||'A').trim().charAt(0).toUpperCase())
  }
  </div><div class="col" style="gap:3px;flex:1"><b>${
    esc(S.name||'Cloud account')
  }
  </b><span class="sub">${
    esc(cloudUser.email||'Signed in')
  }
  </span><div><span class="badge">Cloud sync active</span></div></div></div><button class="btn d" id="cloud-logout" data-a="cloudLogout">Log out</button></div>`:''}
 <div class="glass pad col">
    <div class="stat">
  <div>
    <span class="sub">Cards</span>
    <b>${S.cards.length}</b>
    </div>
  <div>
    <span class="sub">Purchases logged</span>
    <b>${S.buys.length}</b>
    </div>
  <div>
    <span class="sub">Logged this month</span>
    <b>${money(tot)}</b>
    </div>
  <div>
    <span class="sub">Next payment</span>
    <b style="font-size:17px">${nx?fd(nx.d):'None'}</b>${nx?`<span class="sub">${
    esc(nx.c.name)
  }
  </span>`:''}</div>
    </div>
    </div>
 ${S.archiveOpen?archiveView():`<div class="glass pad col"><b style="font-size:18px">Completed payments archive</b><span class="sub">${
    S.archiveBuys.length
  }
  purchases · ${
    S.archiveInst.length
  }
  completed installment plans</span><button class="btn g" data-a="archiveOpen">View archive</button></div>`}
 ${forecastView()}
 ${S.reconOpen?reconView():`<div class="glass pad col"><b style="font-size:18px">Statement reconciliation</b><span class="sub">Compare tracked purchases against the statement issued by your bank.</span><button class="btn g" data-a="reconOpen">Start reconciliation</button>${
    S.reconciliations.length?`<div class="col" style="gap:6px">
    <b>Saved reconciliations</b>${S.reconciliations.slice().reverse().map(x=>`<div class="item"><div class="t"><b>${
      esc(x.cardName)
    }
    · ${
      esc(x.month)
    }
    </b><i>Actual ${
      money(x.actual)
    }
    · tracked ${
      money(x.logged)
    }
    · difference ${
      money(x.difference)
    }
    </i></div></div>`).join('')}</div>`:''
  }
  </div>`}
 <div class="glass pad col">
    <b style="font-size:18px">Data backup & recovery</b>${S.backupLast?`<span class="sub">Last downloaded backup: ${
    esc(new Date(S.backupLast).toLocaleString())
  }
  </span>`:'<span class="sub">No downloaded backup recorded on this browser yet.</span>'}<div class="row">
    <button class="btn g sp" data-a="exp">Download backup</button>
    <button class="btn g sp" data-a="imp">Restore backup</button>
    </div>
    <button class="btn g" data-a="snapRestore">Recover recent autosave</button>
    <span class="sub">Autosaves keep up to 5 recent snapshots on this browser. They help recover from accidental changes, but will not survive clearing browser storage or losing this device. Download a JSON backup to keep it elsewhere.</span>${S.storageError?`<span class="sub">${
    esc(S.storageError)
  }
  </span>`:''}</div>
 <div class="glass pad col">
    <b style="font-size:18px">Share a fresh copy</b>
    <span class="sub">Share a clean version of this app. Friends get their own blank cards and purchases, stored separately from your data.</span>
    <button class="btn" data-a="shareFresh">Copy fresh app link</button>
    </div>
 <button class="btn d" data-a="reset">Reset all data</button>`
}
function sheet(){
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

  if(S.recurringEdit){
    const r=S.recurringEdit,cats=[...new Set([...(S.categories||DEFAULT_CATEGORIES),...(S.customCategories||[])])];
    let h='<div class="scrim" data-a="recClose"><div class="sheet"><b style="font-size:20px">'+(r.id?'Edit recurring expense':'New recurring expense')+'</b>';
    h+='<label class="fld">Name<input id="re-name" value="'+esc(r.name||'')+'" placeholder="e.g. Netflix"></label><div class="two"><label class="fld">Amount (₱)<input id="re-amount" type="number" min="0" step="0.01" value="'+(r.amount??'')+'"></label><label class="fld">Frequency<select id="re-frequency">';
    ['weekly','monthly','quarterly','yearly'].forEach(f=>{h+='<option value="'+f+'" '+((r.frequency||'monthly')===f?'selected':'')+'>'+f.charAt(0).toUpperCase()+f.slice(1)+'</option>'});
    h+='</select></label></div><label class="fld">Next charge date<input id="re-date" type="date" value="'+esc(r.nextDate||iso(today))+'"></label><label class="fld">Payment card<select id="re-card">';
    S.cards.forEach(c=>{h+='<option value="'+esc(c.id)+'" '+(r.card===c.id?'selected':'')+'>'+esc(c.name)+'</option>'});
    h+='</select></label><label class="fld">Category<select id="re-category">';
    cats.forEach(c=>{h+='<option '+((r.category||'Bills & Utilities')===c?'selected':'')+'>'+esc(c)+'</option>'});
    h+='</select></label><label class="fld">Reminder (days before)<input id="re-reminder" type="number" min="0" max="30" value="'+(r.reminderDays??3)+'"></label><div class="col"><button class="btn" data-a="recSave">Save recurring expense</button>';
    if(r.id)h+='<button class="btn g" data-a="recPause">Pause / resume</button><button class="btn d" data-a="recDelete">Delete recurring expense</button>';
    return h+'<button class="btn g" data-a="recClose">Cancel</button></div></div></div>';
  }
  if(S.pe)return buySheet();
  if(!S.edit)return '';
  const c=S.edit;
  return `<div class="scrim" data-a="close">
    <div class="sheet">
  <b style="font-size:20px">${c.id?'Edit card':'New card'}</b>
  <label class="fld">Name<input id="f-name" value="${esc(c.name)}" placeholder="e.g. BDO Platinum">
    </label>
  <div class="two">
    <label class="fld">Cutoff day<input id="f-cut" type="number" min="1" max="31" inputmode="numeric" value="${c.cut||''}">
    </label>
  <label class="fld">Due day<input id="f-due" type="number" min="1" max="31" inputmode="numeric" value="${c.due||''}">
    </label>
    </div>
  <label class="fld">Note<input id="f-note" value="${esc(c.note||'')}" placeholder="Optional">
    </label>
  <label class="fld">Credit limit (₱)<input id="f-limit" type="number" min="0" step="0.01" value="${c.limit??''}" placeholder="Enter card limit"></label>
  <div class="sw">${COLORS.map(k=>`<button style="background:${k}" class="${c.color===k?'on':''}" data-a="col" data-v="${k}" aria-label="${k}"></button>`).join('')}</div>
  <span class="sub">Due day falls in the month after the cutoff when it is on or before the cutoff day, otherwise in the same month.</span>
  <div class="col" style="gap:10px">
    <button class="btn" data-a="save">Save card</button>${c.id?'<button class="btn d" data-a="del">Delete card</button>':''}<button class="btn g" data-a="close">Cancel</button>
    </div>
 </div>
    </div>`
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
  S.edit.name=g('f-name').value;
  S.edit.cut=+g('f-cut').value;
  S.edit.due=+g('f-due').value;
  S.edit.note=g('f-note').value;S.edit.limit=Math.max(0,+g('f-limit')?.value||0);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;  const a=b.dataset.a,v=b.dataset.v;  if(a==='tab'){
    S.tab=v
  }

  else if(a==='recNew'){if(!S.cards.length){alert('Add a card before creating a recurring expense.');return}S.recurringEdit={name:'',amount:'',frequency:'monthly',nextDate:iso(today),card:S.cards[0].id,category:'Bills & Utilities',reminderDays:3,status:'active',history:[]}}
  else if(a==='recEdit'){const r=S.recurringExpenses.find(x=>x.id===v);if(r)S.recurringEdit={...r}}
  else if(a==='recClose'){if(b.classList.contains('scrim')&&e.target!==b)return;S.recurringEdit=null}
  else if(a==='recSave'){const r=S.recurringEdit;if(!r)return;r.name=document.getElementById('re-name').value.trim();r.amount=+document.getElementById('re-amount').value;r.frequency=document.getElementById('re-frequency').value;r.nextDate=document.getElementById('re-date').value;r.card=document.getElementById('re-card').value;r.category=document.getElementById('re-category').value;r.reminderDays=Math.max(0,Math.min(30,+(document.getElementById('re-reminder').value||3)));if(!r.name||!(r.amount>0)||!r.nextDate||!cardOf(r.card)){alert('Complete the name, amount, date and payment card.');return}if(r.id)S.recurringExpenses=S.recurringExpenses.map(x=>x.id===r.id?r:x);else{r.id='re'+Date.now();r.status='active';r.history=[];S.recurringExpenses.push(r)}S.recurringEdit=null;save();render();return}
  else if(a==='recPaid'){const r=S.recurringExpenses.find(x=>x.id===v);if(!r||r.status!=='active')return;const date=r.nextDate,key=r.id+'_'+date;if(S.buys.some(x=>x.recurringOccurrence===key)){alert('This occurrence is already recorded.');return}const t={id:'b'+Date.now(),card:r.card,amt:+r.amount,date:date,note:r.name,category:r.category,paid:true,recurringId:r.id,recurringOccurrence:key};S.buys.push(t);r.history=r.history||[];r.history.push({date:date,status:'paid',transactionId:t.id});r.nextDate=recurringNextDate(date,r.frequency);save();render();return}
  else if(a==='recSkip'){const r=S.recurringExpenses.find(x=>x.id===v);if(!r)return;r.history=r.history||[];r.history.push({date:r.nextDate,status:'skipped'});r.nextDate=recurringNextDate(r.nextDate,r.frequency);save();render();return}
  else if(a==='recPause'){const r=S.recurringExpenses.find(x=>x.id===S.recurringEdit?.id);if(!r)return;r.status=r.status==='paused'?'active':'paused';S.recurringEdit=null;save();render();return}
  else if(a==='recResume'){const r=S.recurringExpenses.find(x=>x.id===v);if(r)r.status='active';save();render();return}
  else if(a==='recDelete'){const id=S.recurringEdit?.id;if(!id||!confirm('Delete this schedule? Existing transactions will remain.'))return;S.recurringExpenses=S.recurringExpenses.filter(x=>x.id!==id);S.recurringEdit=null;save();render();return}
  else if(a==='sel'){
    const[y,m,d]=v.split(',').map(Number);S.sel=new Date(y,m,d)
  }
  else if(a==='f'){
    S.f=v
  }
  else if(a==='categoryFilter'){S.categoryFilter=v}
  else if(a==='addCategory'){const name=prompt('Name your new category:');if(!name||!name.trim())return;const clean=name.trim().slice(0,32);if([...S.categories,...S.customCategories].some(x=>x.toLowerCase()===clean.toLowerCase())){alert('That category already exists.');return;}S.customCategories.push(clean);if(S.pe)S.pe.category=clean;save();render();return}
  else if(a==='more'){
    S.moreCards=!S.moreCards
  }
  else if(a==='monthExpand'){
    S.monthExpanded=!S.monthExpanded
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
    S.edit=v==='new'?{
      name:'',cut:'',due:'',limit:'',color:COLORS[S.cards.length%COLORS.length],note:''
    }
    :{
      ...S.cards.find(c=>c.id===v)
    }
  }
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
    const q=S.confirmAction;if(!q)return;if(q.type==='archiveBuy'){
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
    const x=S.buys.find(x=>x.id===v);if(!x)return;x.paid=!x.paid;save();render();return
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
    readForm();const c=S.edit;   if(!c.name.trim()||!(c.cut>=1&&c.cut<=31)||!(c.due>=1&&c.due<=31)){
      alert('Enter a name, a cutoff day and a due day (1–31).');return
    }
    c.name=c.name.trim();   if(c.id)S.cards=S.cards.map(x=>x.id===c.id?c:x);else{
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
    ));S.buys=[];S.inst=[];S.archiveBuys=[];S.archiveInst=[];S.recurringExpenses=[];S.f='all';save()
  }
  else if(a==='exp'){
    const backup={
      version:4,exportedAt:new Date().toISOString(),cards:S.cards,buys:S.buys,inst:S.inst,archiveBuys:S.archiveBuys,archiveInst:S.archiveInst,reconciliations:S.reconciliations,categories:S.categories,customCategories:S.customCategories,recurringExpenses:S.recurringExpenses
    }
    ;const u=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{
      type:'application/json'
    }
    )),l=document.createElement('a');l.href=u;l.download='card-calendar-backup-'+iso(today)+'.json';l.click();URL.revokeObjectURL(u);S.backupLast=new Date().toISOString();try{
      localStorage.setItem(KEY+'.backupLast',JSON.stringify(S.backupLast))
    }
    catch(e){
    }
    render();return
  }
  else if(a==='imp'){
    const i=document.createElement('input');i.type='file';i.accept='application/json';   i.onchange=()=>{
      const r=new FileReader();r.onload=()=>{
        try{
          const j=JSON.parse(r.result),d=Array.isArray(j)?j:j.cards;if(!Array.isArray(d)||!d.every(c=>c.name&&c.cut&&c.due))throw 0;const pre={
            cards:S.cards,buys:S.buys,inst:S.inst,archiveBuys:S.archiveBuys,archiveInst:S.archiveInst,reconciliations:S.reconciliations
          }
          ;const snaps=loadExtra('autosnapshots',[]);snaps.push({
            at:new Date().toISOString(),data:pre
          }
          );localStorage.setItem(KEY+'.autosnapshots',JSON.stringify(snaps.slice(-5)));if(!Array.isArray(j)){
            S.buys=Array.isArray(j.buys)?j.buys:[];S.inst=Array.isArray(j.inst)?j.inst:[];S.archiveBuys=Array.isArray(j.archiveBuys)?j.archiveBuys:[];S.archiveInst=Array.isArray(j.archiveInst)?j.archiveInst:[];S.reconciliations=Array.isArray(j.reconciliations)?j.reconciliations:[];S.categories=Array.isArray(j.categories)?j.categories:DEFAULT_CATEGORIES;S.customCategories=Array.isArray(j.customCategories)?j.customCategories:[];S.recurringExpenses=Array.isArray(j.recurringExpenses)?j.recurringExpenses:[]
          }
          S.cards=d.map(c=>({
            id:c.id||'c'+Math.random().toString(36).slice(2),name:c.name,cut:+c.cut,due:+c.due,color:c.color||COLORS[0],note:c.note||''
          }
          ));save();render()
        }
        catch(x){
          alert('That file is not a valid backup.')
        }
      }
      ;r.readAsText(i.files[0])
    }
    ;i.click();return
  }
  render();
}
);
document.addEventListener('input',e=>{
  if(e.target.id==='home-search-input'){
    S.search=e.target.value;
    const results=document.getElementById('home-search-results');
    if(results)results.innerHTML=searchSuggestions(S.search);
    return;
  }
  if(e.target.id==='pf-name'){
    S.name=e.target.value;try{
      localStorage.setItem(KEY+'.name',S.name)
    }
    catch(x){
    }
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
// AUTHENTICATION EVENT HANDLERS
// ─────────────────────────────────────────────────────────────

document.getElementById('auth-continue').onclick=()=>{
  const email=document.getElementById('auth-email').value.trim();
  if(!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    authNotice('Check your email','Enter a valid email address to continue.','error');
    return;
  }
  document.getElementById('auth-status').textContent='';
  setAuthStep('password');
};

document.getElementById('auth-back').onclick=()=>{
  document.getElementById('auth-password').value='';
  document.getElementById('auth-status').textContent='';
  setAuthStep('email');
};

document.getElementById('auth-password').addEventListener('keydown',event=>{
  if(event.key==='Enter')document.getElementById('auth-login').click();
});

document.getElementById('auth-login').onclick=async()=>{
  const email=document.getElementById('auth-email').value.trim();
  const password=document.getElementById('auth-password').value;
  if(!password){
    authNotice('Password required','Enter your password to sign in.','error');
    return;
  }

  authMsg('Signing in…');
  const {data,error}=await cloudClient.auth.signInWithPassword({email,password});
  if(error){
    authMsg(error.message);
    return;
  }

  await loadCloudForUser(data.user);
  if(cloudReady){
    authNotice('Welcome back','You have successfully signed in to your CC Tracker account.','success');
  }
};

document.getElementById('auth-signup').onclick=async()=>{
  const email=document.getElementById('auth-email').value.trim();
  const password=document.getElementById('auth-password').value;
  if(password.length<6){
    authNotice('Password too short','Your password must contain at least 6 characters.','error');
    return;
  }

  authMsg('Creating account…');
  const {data,error}=await cloudClient.auth.signUp({
    email,
    password,
    options:{emailRedirectTo:'https://munsayacjf.github.io/cc-tracker-V14/'}
  });

  if(error){
    authMsg(error.message);
    return;
  }

  if(data.session){
    await loadCloudForUser(data.user);
    if(cloudReady)authNotice('Account created','Your account is ready and your cloud tracker has been initialized.','success');
  }else{
    authNotice('Check your inbox','We sent a confirmation link to '+email+'. Confirm your email, then return here to log in.','success');
  }
};

document.getElementById('auth-reset').onclick=async()=>{
  const email=document.getElementById('auth-email').value.trim();
  if(!email){
    authNotice('Email required','Go back and enter your email address first.','error');
    return;
  }

  const {error}=await cloudClient.auth.resetPasswordForEmail(email,{
    redirectTo:'https://munsayacjf.github.io/cc-tracker-V14/'
  });
  if(error){
    authMsg(error.message);
  }else{
    authNotice('Reset email sent','Check '+email+' for a password reset link.','success');
  }
};

document.getElementById('auth-google').onclick=async()=>{
  authMsg('Redirecting to Google…');
  const {error}=await cloudClient.auth.signInWithOAuth({
    provider:'google',
    options:{
      redirectTo:'https://munsayacjf.github.io/cc-tracker-V14/',
      queryParams:{prompt:'select_account'}
    }
  });
  if(error)authMsg(error.message);
};

document.getElementById('auth-feedback-close').onclick=closeAuthNotice;
document.querySelector('[data-auth-dismiss]').onclick=closeAuthNotice;

document.addEventListener('click',async event=>{
  if(event.target.id==='cloud-logout'){
    await cloudClient.auth.signOut();
    cloudUser=null;
    cloudReady=false;
    setAuthStep('email');
    showAuth(true);
    authNotice('Signed out','You have safely signed out of your account.','success');
  }
});

cloudClient.auth.onAuthStateChange(async(event,session)=>{
  if(event==='SIGNED_OUT'){
    cloudUser=null;
    cloudReady=false;
    setAuthStep('email');
    showAuth(true);
  }else if(session && event==='SIGNED_IN' && !cloudReady){
    await loadCloudForUser(session.user);
    if(cloudReady && authStep==='email'){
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
