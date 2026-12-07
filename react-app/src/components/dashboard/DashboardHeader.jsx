import { useMemo, useState } from 'react';
import { Search, UserCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTracker } from '../../context/TrackerProvider.jsx';
export default function DashboardHeader(){
 const {user,syncStatus,notice,data}=useTracker();const [query,setQuery]=useState('');const [focused,setFocused]=useState(false);const navigate=useNavigate();
 const hour=new Date().getHours();
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const fullName=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split('@')[0]||'Welcome';
 const firstName=fullName.trim().split(/\s+/)[0];
 const syncLabel={synced:'Synced',pending:'Saving',syncing:'Syncing',offline:'Offline',error:'Sync issue',conflict:'Conflict'}[syncStatus]||'Synced';
 const results=useMemo(()=>{
  const q=query.trim().toLowerCase();if(!q)return[];
  const pages=[['Home','/dashboard'],['Analytics','/analytics'],['Payments','/payments'],['Cards','/cards'],['Profile','/profile']];
  const pageResults=pages.filter(([label])=>label.toLowerCase().includes(q)).map(([label,to])=>({label,detail:'Open page',to,type:'Page'}));
  const cardResults=(data.cards||[]).filter(card=>card.name.toLowerCase().includes(q)).map(card=>({label:card.name,detail:'Credit card · cutoff '+card.cut+' · due '+card.due,to:'/cards',type:'Card'}));
  const purchaseResults=[...(data.buys||[]),...(data.archiveBuys||[])].filter(item=>(item.note||'Purchase').toLowerCase().includes(q)||(item.category||'').toLowerCase().includes(q)).slice(0,5).map(item=>({label:item.note||'Purchase',detail:(item.date||'')+' · '+item.category+' · ₱'+Number(item.amt||0).toLocaleString('en-PH'),to:'/payments',type:'Purchase'}));
  return [...pageResults,...cardResults,...purchaseResults].slice(0,8);
 },[query,data]);
 const choose=result=>{navigate(result.to);setQuery('');setFocused(false);};
 return <section className="home-top">
  <div className="home-greeting"><div className="home-greeting-copy"><span className="sub">{greeting},</span><h1>{firstName} <span aria-hidden="true">👋</span></h1></div><div className="home-greeting-actions"><span className={'sync-indicator '+syncStatus} role="status" aria-live="polite" title={notice||syncLabel}><span className="sync-indicator-icon">{syncStatus==='synced'?'✓':syncStatus==='offline'?'⌁':syncStatus==='error'||syncStatus==='conflict'?'!':'↻'}</span><span className="sync-indicator-label">{syncLabel}</span></span><button className="profile-shortcut" type="button" aria-label="Open profile" title="Profile" onClick={()=>navigate('/profile')}><UserCircle size={22}/></button></div></div>
  <div className="home-search-wrap"><label className="home-search"><span className="home-search-icon" aria-hidden="true"><Search size={18}/></span><input value={query} onChange={e=>setQuery(e.target.value)} onFocus={()=>setFocused(true)} onBlur={()=>window.setTimeout(()=>setFocused(false),120)} onKeyDown={e=>{if(e.key==='Enter'&&results[0])choose(results[0]);if(e.key==='Escape')setFocused(false)}} type="search" placeholder="Search cards, transactions, or pages..." aria-label="Search cards, transactions, or pages"/></label>
  {focused&&query.trim()&&<div className="search-results" role="listbox">{results.map((item,index)=><button key={item.type+'-'+index} type="button" role="option" onMouseDown={e=>e.preventDefault()} onClick={()=>choose(item)}><span><b>{item.label}</b><small>{item.detail}</small></span><i>{item.type}</i></button>)}{!results.length&&<span className="search-empty">No matching cards, transactions or pages.</span>}</div>}
  </div>
 </section>;
}
