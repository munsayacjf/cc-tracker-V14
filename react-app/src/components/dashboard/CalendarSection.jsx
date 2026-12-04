import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export default function CalendarSection(){
 const [month,setMonth]=useState(new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [selected,setSelected]=useState(new Date().toISOString().slice(0,10));
 const [guide,setGuide]=useState(false);
 const year=month.getFullYear(),m=month.getMonth(),offset=new Date(year,m,1).getDay(),days=new Date(year,m+1,0).getDate();
 const cells=[...Array(offset).fill(null),...Array.from({length:days},(_,i)=>i+1)];
 const key=month.toLocaleDateString('en',{month:'long',year:'numeric'});
 const selectDay=d=>setSelected(new Date(year,m,d).toISOString().slice(0,10));
 return <section className="glass pad col">
  <div className="row" style={{alignItems:'center',justifyContent:'space-between'}}><b style={{fontSize:17}}>Calendar</b><div className="row" style={{alignItems:'center',gap:8}}><button className="ib" onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()-1,1))} aria-label="Previous month"><ChevronLeft size={18}/></button><strong style={{fontSize:13}}>{key}</strong><button className="ib" onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()+1,1))} aria-label="Next month"><ChevronRight size={18}/></button></div></div>
  <div className="calendar-grid">{weekdays.map(d=><span className="calendar-weekday" key={d}>{d}</span>)}{cells.map((d,i)=>d?<button key={i} className={'day '+(selected===new Date(year,m,d).toISOString().slice(0,10)?'selected':'')} onClick={()=>selectDay(d)}>{d}</button>:<span key={i} className="day empty"/>)}</div>
  <details className="calendar-guide" open={guide} onToggle={e=>setGuide(e.currentTarget.open)}><summary><span>How to read this calendar</span><span className="calendar-guide-hint">3 event types <i>⌄</i></span></summary><div className="calendar-guide-list"><div><i className="ring"/><span><b>Statement date</b><small>Your card billing cycle closes.</small></span></div><div><i className="sq"/><span><b>Payment due</b><small>The date your card payment is due.</small></span></div><div><i className="dm"/><span><b>Purchase activity</b><small>A purchase you recorded on that day.</small></span></div></div></details>
  <div className="selected-date-empty"><b>{new Date(selected+'T12:00:00').toLocaleDateString('en',{month:'long',day:'numeric',year:'numeric'})}</b><p>No purchases or billing events are connected yet.</p></div>
 </section>
}