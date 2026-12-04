import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { statementFor,parseDate,formatPHP } from '../../services/trackerModel.js';
export default function StatementCyclePurchases({selectedCard='all',selectedDate=new Date()}){
 const {data}=useTracker();const [expanded,setExpanded]=useState(false);
 const cards=selectedCard==='all'?data.cards:data.cards.filter(card=>card.id===selectedCard);
 const allPurchases=[...(data.buys||[]),...(data.archiveBuys||[])];
 const groups=cards.map(card=>{const statement=statementFor(card,selectedDate);const previous=new Date(statement.statement.getFullYear(),statement.statement.getMonth()-1,Number(card.cut));const cycleStart=new Date(previous.getFullYear(),previous.getMonth(),previous.getDate()+1);const rows=allPurchases.filter(item=>{const date=parseDate(item.date);return item.card===card.id&&date&&date>=cycleStart&&date<=statement.statement;}).sort((a,b)=>b.date.localeCompare(a.date));return {card,rows,statement:statement.statement,due:statement.due,total:rows.reduce((sum,item)=>sum+(Number(item.amt)||0),0)}}).filter(group=>group.rows.length);
 const total=groups.reduce((sum,group)=>sum+group.total,0),count=groups.reduce((sum,group)=>sum+group.rows.length,0);
 return <section className="glass pad col cycle-purchases-card"><div className="cycle-purchases-title"><div><b>Statement Cycle Purchases</b><span>{selectedCard==='all'?'All cards':cards[0]?.name} · Current billing cycles</span></div><strong>{formatPHP(total)}</strong></div>
 <details className="cycle-purchases-details" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary><span>{count?'View '+count+' purchases across '+groups.length+' cards':'No purchases in current cycles'}</span><ChevronDown size={16}/></summary>
 {groups.map(group=><div className="cycle-card-group" key={group.card.id}><div className="cycle-card-heading"><i className="dot" style={{background:group.card.color}}/><b>{group.card.name}</b><strong>{formatPHP(group.total)}</strong></div><small className="sub">Statement {group.statement.toLocaleDateString('en-PH',{day:'numeric',month:'short'})} · Due {group.due.toLocaleDateString('en-PH',{day:'numeric',month:'short'})}</small>{group.rows.map(item=><div className="cycle-purchase-row" key={item.id}><div className="cycle-purchase-copy"><b>{item.note||'Purchase'}</b><span>{item.date} · {item.category||'Others'}{item.paid?' · Paid':''}</span></div><strong>{formatPHP(item.amt)}</strong></div>)}</div>)}
 {!count&&<p className="cycle-empty">Purchases recorded within each card's statement cycle will appear here.</p>}</details></section>;
}
