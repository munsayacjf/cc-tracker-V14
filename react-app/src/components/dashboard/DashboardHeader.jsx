import { useState } from 'react';
import { Search, UserCircle } from 'lucide-react';
export default function DashboardHeader(){
 const [query,setQuery]=useState('');
 const hour=new Date().getHours();
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 return <section className="home-top">
  <div className="home-greeting"><div className="home-greeting-copy"><span className="sub">{greeting},</span><h1>Welcome <span aria-hidden="true">👋</span></h1></div><div className="home-greeting-actions"><span className="sync-indicator synced"><span className="sync-indicator-icon">✓</span><span className="sync-indicator-label">Local preview</span></span><button className="profile-shortcut" type="button" aria-label="Profile"><UserCircle size={23}/></button></div></div>
  <label className="home-search"><span className="home-search-icon" aria-hidden="true"><Search size={18}/></span><input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Search cards, transactions, or pages..." aria-label="Search cards, transactions, or pages"/></label>
 </section>
}