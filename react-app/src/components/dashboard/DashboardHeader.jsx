import { useState } from 'react';
import { Search, UserCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTracker } from '../../context/TrackerProvider.jsx';
export default function DashboardHeader(){
 const {user,syncStatus}=useTracker();const [query,setQuery]=useState('');const navigate=useNavigate();
 const hour=new Date().getHours();
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const fullName=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split('@')[0]||'Welcome';
 const firstName=fullName.trim().split(/\s+/)[0];
 const syncLabel={synced:'Synced',pending:'Saving',offline:'Offline',error:'Sync issue',conflict:'Conflict'}[syncStatus]||'Synced';
 return <section className="home-top">
  <div className="home-greeting"><div className="home-greeting-copy"><span className="sub">{greeting},</span><h1>{firstName} <span aria-hidden="true">👋</span></h1></div><div className="home-greeting-actions"><span className={'sync-indicator '+syncStatus}><span className="sync-indicator-icon">{syncStatus==='synced'?'✓':syncStatus==='offline'?'⌁':'↻'}</span><span className="sync-indicator-label">{syncLabel}</span></span><button className="profile-shortcut" type="button" aria-label="Open profile" title="Profile" onClick={()=>navigate('/profile')}><UserCircle size={22}/></button></div></div>
  <label className="home-search"><span className="home-search-icon" aria-hidden="true"><Search size={18}/></span><input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Search cards, transactions, or pages..." aria-label="Search cards, transactions, or pages"/></label>
 </section>
}
