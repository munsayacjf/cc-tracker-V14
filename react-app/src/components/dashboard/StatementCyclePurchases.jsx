import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { statementFor,parseDate,formatPHP } from '../../services/trackerModel.js';
export default function StatementCyclePurchases(){
 const {data}=useTracker();const [expanded,setExpanded]=useState(false);
 const groups=data.cards.map(card=>{const statement=statementFor(card,new Date()).statement;const previous=new Date(statement.getFullYear(),statement.getMonth()-1,Number(card.cut)+1);const rows=[...(data.buys||[]),...(data.archiveBuys||[])].filter(item=>item.card===card.id&&parseDate(item.date)>=previous&&parseDate(item.date)<=statement);return {card,rows,total:rows.reduce((sum,item)=>sum+(Number(item.amt)||0),0)}}).filter(group=>group.rows.length);
 const total=groups.reduce((sum,group)=>sum+group.total,0),count=groups.reduce((sum,group)=>sum+group.rows.length,0);
 return <section className="glass pad col cycle-purchases-card"><div className="cycle-purchases-title"><div><b>Statement Cycle Purchases</b><span>All cards · Current billing cycles</span></div><strong>{formatPHP(total)}</strong></div>
 <details className="cycle-purchases-details" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary><span>{count?'View '+count+' purchases across '+groups.length+' cards':'No purchases in current cycles'}</span><ChevronDown size={16}/></summary>
 {groups.map(group=><div className="cycle-card-group" key={group.card.id}><div className="cycle-card-heading"><i className="dot" style={{background:group.card.color}}/><b>{group.card.name}</b><strong>{formatPHP(group.total)}</strong></div>{group.rows.map(item=><div className="cycle-purchase-row" key={item.id}><div className="cycle-purchase-copy"><b>{item.note||'Purchase'}</b><span>{item.date} · {item.category||'Others'}</span></div><strong>{formatPHP(item.amt)}</strong></div>)}</div>)}
 {!count&&<p className="cycle-empty">Purchases recorded within each card's current statement cycle will appear here.</p>}</details></section>;
}
