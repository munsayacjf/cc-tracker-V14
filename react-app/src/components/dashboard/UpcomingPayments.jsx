import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { upcomingPayments,formatPHP } from '../../services/trackerModel.js';
export default function UpcomingPayments(){
 const {data}=useTracker();const [expanded,setExpanded]=useState(false);const entries=upcomingPayments(data);
 return <section className="upcoming-payments"><div className="upcoming-payments-summary"><div><b>Upcoming Payments</b><span>{entries.length?entries.length+' upcoming payment groups':'No upcoming payments found'}</span></div><button className="upcoming-payments-toggle" type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}><span>{expanded?'Hide details':'View details'}</span><ChevronDown className={expanded?'is-open':''} size={17}/></button></div>
 {!entries.length?<div className="upcoming-payments-empty">Add purchases or installment plans to see upcoming obligations.</div>:<div className="upcoming-payments-next"><b>{entries[0].dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'})}</b><strong>{formatPHP(entries[0].amount)} due</strong><span>{entries[0].card.name}</span></div>}
 {expanded&&<div className="upcoming-payments-list">{entries.map((entry,index)=><div className="upcoming-payment-row" key={entry.card.id+'-'+index}><div><b>{entry.card.name}</b><span>{entry.dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'})} · {entry.purchaseCount} purchases · {entry.installmentCount} installments</span>{entry.details.map((detail,i)=><small key={i}>{detail.title} · {formatPHP(detail.amount)}</small>)}</div><strong>{formatPHP(entry.amount)}</strong></div>)}</div>}</section>;
}
