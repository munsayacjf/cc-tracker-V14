import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
export default function UpcomingPayments(){
 const [expanded,setExpanded]=useState(false);
 return <section className="upcoming-payments">
  <div className="upcoming-payments-summary"><div><b>Upcoming Payments</b><span>Next payment · Your upcoming card bills</span></div><button className="upcoming-payments-toggle" type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}><span>{expanded?'Hide details':'View details'}</span><ChevronDown className={expanded?'is-open':''} size={17}/></button></div>
  <div className="upcoming-payments-empty">Payment details will populate from your V14 card and installment records.</div>
  {expanded&&<div className="upcoming-payments-list"><p className="sub">The original due-date calculations and payment breakdown are scheduled for the data migration phase.</p></div>}
 </section>
}