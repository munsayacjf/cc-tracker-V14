import { useState } from 'react';
import { Search, UserCircle, LogOut } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
export default function DashboardHeader(){
 const {user,syncStatus,signOut}=useTracker();const [query,setQuery]=useState('');
 const hour=new Date().getHours();
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const name=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split('@')[0]||'there';
 const syncLabel={synced:'Synced',pending:'Saving',offline:'Offline',error:'Sync issue',conflict:'Conflict'}[syncStatus]||'Synced';
 return <section className="home-top">
  <div className="home-greeting"><div className="home-greeting-copy"><span className="sub">{greeting},</span><h1>{name} <span aria-hidden="true">👋</span></h1></div><div className="home-greeting-actions"><span className={'sync-indicator '+syncStatus}><span className="sync-indicator-icon">{syncStatus==='synced'?'✓':syncStatus==='offline'?'⌁':'↻'}</span><span className="sync-indicator-label">{syncLabel}</span></span><button className="profile-shortcut" type="button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={18}/></button></div></div>
  <label className="home-search"><span className="home-search-icon" aria-hidden="true"><Search size={18}/></span><input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Search cards, transactions, or pages..." aria-label="Search cards, transactions, or pages"/></label>
 </section>
}
