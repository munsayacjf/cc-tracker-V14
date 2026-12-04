import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
export default function MonthlyOverview(){
 const [month,setMonth]=useState(new Date());
 const [showMonths,setShowMonths]=useState(false);
 const label=month.toLocaleDateString('en',{month:'long',year:'numeric'});
 const shift=n=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()+n,1));
 return <section className="glass pad col">
  <div className="row" style={{alignItems:'center',justifyContent:'space-between'}}><div className="col" style={{gap:3}}><span className="sub">Monthly overview</span><b style={{fontSize:20}}>{label}</b></div><div className="row" style={{gap:7}}><button className="ib" onClick={()=>shift(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button><button className="ib" onClick={()=>shift(1)} aria-label="Next month"><ChevronRight size={18}/></button></div></div>
  <button className="row" style={{alignItems:'center',justifyContent:'space-between',padding:'12px 0 0',textAlign:'left'}} onClick={()=>setShowMonths(v=>!v)}><span className="sub">Choose month</span><ChevronDown size={16}/></button>
  {showMonths&&<div className="month-overview">{Array.from({length:12},(_,i)=><button key={i} className={'month-tile '+(month.getMonth()===i?'on':'')} onClick={()=>{setMonth(d=>new Date(d.getFullYear(),i,1));setShowMonths(false)}}>{new Date(month.getFullYear(),i,1).toLocaleDateString('en',{month:'short'})}</button>)}</div>}
  <div className="stat"><div><span className="sub">Total spending</span><b>—</b></div><div><span className="sub">Payments due</span><b>—</b></div></div>
  <p className="sub">Your existing V14 financial totals will appear here after the data layer is migrated.</p>
 </section>
}