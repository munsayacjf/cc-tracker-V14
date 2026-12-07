import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import ArchiveActionButton from '../components/ui/ArchiveActionButton.jsx';
import TextArrowLink from '../components/ui/TextArrowLink.jsx';
import { useTracker } from '../context/TrackerProvider.jsx';
import { useLocation } from 'react-router-dom';
import { statementFor,installmentSchedule,installmentMonthlyAmount,formatPHP,parseDate } from '../services/trackerModel.js';
export default function PaymentsPage(){
 const {data,updateData}=useTracker();const location=useLocation();const statementHistoryRef=useRef(null);const forecastRef=useRef(null);const archiveRef=useRef(null);const [category,setCategory]=useState('all');const [openGroups,setOpenGroups]=useState({});const [showArchive,setShowArchive]=useState(!!location.state?.openArchive);const [filter,setFilter]=useState('all');const [confirm,setConfirm]=useState(null);const [openInstallments,setOpenInstallments]=useState({});
 const purchases=(data.buys||[]).filter(item=>!item.paid&&data.cards.some(card=>card.id===item.card));
 const groups=useMemo(()=>{const map=new Map();purchases.forEach(item=>{const card=data.cards.find(c=>c.id===item.card),date=parseDate(item.date);if(!card||!date)return;const due=statementFor(card,date).due,key=card.id+'_'+due.toISOString().slice(0,10);if(!map.has(key))map.set(key,{key,card,due,purchases:[]});map.get(key).purchases.push(item)});return [...map.values()].sort((a,b)=>a.due-b.due).map(group=>({...group,purchases:group.purchases.filter(item=>category==='all'||(item.category||'Others')===category)})).filter(group=>group.purchases.length)},[data,purchases,category]);
 const [statementOpen,setStatementOpen]=useState(!!location.state?.openStatementHistory);useEffect(()=>{if(location.state?.openStatementHistory){setStatementOpen(true);requestAnimationFrame(()=>statementHistoryRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));}else if(location.state?.openArchive){setShowArchive(true);requestAnimationFrame(()=>archiveRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));}else if(location.state?.openForecast){requestAnimationFrame(()=>forecastRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));}},[location.key]);
 const [statementCard,setStatementCard]=useState('all');const [statementStatus,setStatementStatus]=useState('all');const [statementSearch,setStatementSearch]=useState('');
 const statementGroups=useMemo(()=>{const archivedIds=new Set((data.archiveBuys||[]).map(item=>item.id));const all=[...(data.buys||[]),...(data.archiveBuys||[])].filter(item=>data.cards.some(card=>card.id===item.card));const map=new Map();all.forEach(item=>{const card=data.cards.find(c=>c.id===item.card),date=parseDate(item.date);if(!card||!date)return;const cycle=statementFor(card,date),key=card.id+'_'+cycle.statement.toISOString().slice(0,10);if(!map.has(key))map.set(key,{key,card,statement:cycle.statement,due:cycle.due,purchases:[]});map.get(key).purchases.push({...item,_paid:archivedIds.has(item.id)||!!item.paid});});return [...map.values()].map(group=>({...group,purchases:group.purchases.filter(item=>(statementCard==='all'||group.card.id===statementCard)&&(statementStatus==='all'||(statementStatus==='paid'?item._paid:!item._paid))&&(!statementSearch||[item.note,item.date,item.category,group.card.name].join(' ').toLowerCase().includes(statementSearch.toLowerCase())))})).filter(group=>group.purchases.length).sort((a,b)=>b.statement-a.statement||a.card.name.localeCompare(b.card.name));},[data,statementCard,statementStatus,statementSearch]);
 const statementMonths=useMemo(()=>{const map=new Map();statementGroups.forEach(group=>{const key=group.statement.getFullYear()+'-'+String(group.statement.getMonth()+1).padStart(2,'0');if(!map.has(key))map.set(key,[]);map.get(key).push(group);});return [...map.entries()].sort((a,b)=>b[0].localeCompare(a[0]));},[statementGroups]);
 const total=purchases.reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const next=groups[0];
 const categories=[...new Set([...(data.categories||[]),...(data.customCategories||[]),'Others'])];
 const markPaid=()=>{const item=data.buys.find(p=>p.id===confirm?.id);if(!item)return;const paidAt=new Date().toISOString();updateData(previous=>({...previous,buys:previous.buys.filter(p=>p.id!==item.id),archiveBuys:[...(previous.archiveBuys||[]),{...item,paid:true,paidAt,archivedAt:paidAt}]}));setConfirm(null)};
 const toggleInstallment=(planId,index)=>updateData(previous=>({...previous,inst:previous.inst.map(plan=>{if(plan.id!==planId)return plan;const paidMonths=[...(plan.paidMonths||[])];paidMonths[index]=!paidMonths[index];return {...plan,paidMonths}})}));
 const restore=item=>updateData(previous=>({...previous,archiveBuys:previous.archiveBuys.filter(x=>x.id!==item.id),buys:[...previous.buys,{...item,paid:false,archivedAt:null}]}));
 const archivePlan=plan=>updateData(previous=>({...previous,inst:previous.inst.filter(item=>item.id!==plan.id),archiveInst:[...(previous.archiveInst||[]),plan]}));
 const deleteArchived=item=>{if(window.confirm('Permanently delete this archived record?'))updateData(previous=>item.kind==='purchase'?({...previous,archiveBuys:previous.archiveBuys.filter(x=>x.id!==item.id)}):({...previous,archiveInst:previous.archiveInst.filter(x=>x.id!==item.id)}));};
 const archiveItems=[...(data.archiveBuys||[]).map(item=>({...item,kind:'purchase'})),...(data.archiveInst||[]).map(item=>({...item,kind:'installment'}))].filter(item=>filter==='all'||item.kind===filter);
 return <main className="app payments-page"><header className="head"><div className="col" style={{gap:4}}><h1>Payments</h1><span className="sub">Your bills, sorted by payment due date</span></div></header>
  <section ref={forecastRef} className="payment-summary glass"><span>Next unpaid bill</span><strong>{next?formatPHP(next.purchases.reduce((sum,item)=>sum+(Number(item.amt)||0),0)):formatPHP(0)}</strong><b>{next?.card.name||"You're all caught up"}</b><small>{next?'Next due '+next.due.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'}):'No unpaid purchases recorded'}</small></section>
  <section className="glass pad col"><div className="payment-bills-heading"><div><b>Bills by card</b><span>Sorted by closest due date</span></div><strong>{formatPHP(total)}<small>Total unpaid</small></strong></div>
   <label className="fld">Filter category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(item=><option key={item}>{item}</option>)}</select></label>
   {groups.map(group=>{const open=!!openGroups[group.key],amount=group.purchases.reduce((sum,item)=>sum+(Number(item.amt)||0),0);return <article className="payment-bill-group" key={group.key}><button className="payment-bill-toggle" onClick={()=>setOpenGroups(v=>({...v,[group.key]:!v[group.key]}))}><i className="dot" style={{background:group.card.color}}/><span className="payment-bill-copy"><b>{group.card.name}</b><small>Due {group.due.toLocaleDateString('en-PH',{day:'numeric',month:'short'})} · {group.purchases.length} unpaid purchases</small></span><span className="payment-bill-total"><strong>{formatPHP(amount)}</strong><small>Remaining</small></span><span className="payment-bill-chevron">{open?'−':'+'}</span></button>{open&&<div className="payment-bill-details">{group.purchases.map(item=><div className="payment-purchase-row" key={item.id}><i className="dot" style={{background:group.card.color}}/><span className="payment-purchase-copy"><b>{item.note||'Purchase'}</b><small>{item.date} · {item.category||'Others'}</small></span><strong>{formatPHP(item.amt)}</strong><button className="paid-toggle unpaid payment-mark-button" onClick={()=>setConfirm(item)}>Mark paid</button></div>)}</div>}</article>})}
   {!groups.length&&<div className="empty">No unpaid purchases found for this category.</div>}
   <small className="sub">Mark a purchase paid after settling it. It will move to the completed payments archive.</small>
  </section>
  <section className="glass pad col">
   <div className="payment-installments-heading"><b>Installments</b><small className="sub">{(data.inst||[]).filter(plan=>data.cards.some(card=>card.id===plan.card)).length} active plans</small></div>
   {(data.inst||[]).filter(plan=>data.cards.some(card=>card.id===plan.card)).map(plan=>{const card=data.cards.find(item=>item.id===plan.card),months=installmentSchedule(plan),paid=(plan.paidMonths||[]).filter(Boolean).length,term=Math.max(1,Number(plan.term)||1),open=!!openInstallments[plan.id];return <article className="payment-installment" key={plan.id}>
    <button type="button" className="payment-installment-toggle" aria-expanded={open} onClick={()=>setOpenInstallments(value=>({...value,[plan.id]:!value[plan.id]}))}>
     <span className="payment-installment-heading-copy"><b>{plan.note||'Installment plan'}</b><small>{card.name} · {paid}/{plan.term} paid</small></span>
     <span className="payment-installment-amount">{formatPHP(installmentMonthlyAmount(plan))}/mo</span><ChevronDown className={'payment-installment-chevron '+(open?'is-open':'')} size={16} aria-hidden="true"/>
    </button>
    {open ? (
     <div className="payment-installment-content">
      <div className="analytics-track">
       <span style={{ width: Math.min(100, (paid / term) * 100) + '%' }} />
      </div>
      <div className="payment-installment-schedule">
       {months.map((date, index) => (
        <div className="analytics-installment-month" key={index}>
         <span>{index + 1}/{plan.term} · {date.toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })}</span>
         <button
          type="button"
          className={'paid-toggle ' + (plan.paidMonths?.[index] ? '' : 'unpaid')}
          onClick={() => toggleInstallment(plan.id, index)}
         >
          {plan.paidMonths?.[index] ? 'Paid ✓' : 'Mark paid'}
         </button>
        </div>
       ))}
      </div>
      {paid >= term && (
       <button type="button" className="btn g" onClick={() => archivePlan(plan)}>
        Archive completed plan
       </button>
      )}
     </div>
    ) : null}
   </article>})}
   {!(data.inst||[]).some(plan=>data.cards.some(card=>card.id===plan.card))&&<div className="empty">No installment purchases yet.</div>}
  </section>
  <details ref={statementHistoryRef} open={statementOpen} onToggle={event=>setStatementOpen(event.currentTarget.open)} className="glass pad col statement-collection">
   <summary className="statement-collection-summary">
    <span className="statement-collection-summary-copy"><b>Statement History</b><small>Browse monthly statements and purchase history</small></span>
    <span className="statement-collection-count">{statementGroups.length} cycles</span>
    <ChevronDown className="statement-cycle-chevron" size={17}/>
   </summary>
   <div className="statement-collection-content">
    <div className="statement-filter-row"><label className="fld">Card<select value={statementCard} onChange={e=>setStatementCard(e.target.value)}><option value="all">All cards</option>{data.cards.map(card=><option key={card.id} value={card.id}>{card.name}</option>)}</select></label><label className="fld">Status<select value={statementStatus} onChange={e=>setStatementStatus(e.target.value)}><option value="all">All purchases</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select></label></div>
    <label className="fld">Search purchases<input type="search" value={statementSearch} onChange={e=>setStatementSearch(e.target.value)} placeholder="Search name, date, or category"/></label>
    {statementMonths.length?statementMonths.map(([month,monthGroups])=>{
     const monthDate=new Date(Number(month.slice(0,4)),Number(month.slice(5))-1,1);
     const monthCount=monthGroups.reduce((sum,group)=>sum+group.purchases.length,0);
     const monthTotal=monthGroups.reduce((sum,group)=>sum+group.purchases.reduce((sub,item)=>sub+(Number(item.amt)||0),0),0);
     return <details className="statement-month-accordion" key={month}>
      <summary><span className="statement-month-copy"><b>{monthDate.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}</b><small>{monthGroups.length} cards · {monthCount} purchases</small></span><strong>{formatPHP(monthTotal)}</strong><ChevronDown className="statement-cycle-chevron" size={16}/></summary>
      <div className="statement-month-content">{monthGroups.map(group=>{
       const amount=group.purchases.reduce((sum,item)=>sum+(Number(item.amt)||0),0);
       const paid=group.purchases.filter(item=>item._paid).length,unpaid=group.purchases.length-paid;
       return <details className="statement-cycle-card" key={group.key}>
        <summary><i className="dot" style={{background:group.card.color}}/><span className="statement-cycle-copy"><b>{group.card.name}</b><small>Statement {group.statement.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'})} · Due {group.due.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'})}</small><small>{group.purchases.length} purchases · {paid} paid · {unpaid} unpaid</small></span><strong>{formatPHP(amount)}</strong><ChevronDown className="statement-cycle-chevron" size={16}/></summary>
        <div className="statement-cycle-purchases">{[...group.purchases].sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(item=><div className="statement-purchase-row" key={item.id}><span><b>{item.note||'Purchase'}</b><small>{item.date} · {item.category||'Others'}</small></span><strong>{formatPHP(item.amt)}</strong><em className={item._paid?'is-paid':'is-unpaid'}>{item._paid?'Paid':'Unpaid'}</em></div>)}</div>
       </details>;
      })}</div>
     </details>;
    }):<div className="empty">No statement purchases match these filters.</div>}
    <small className="sub">Statement totals are calculated from purchases saved in your tracker. They are not official bank statement balances.</small>
   </div>
  </details>
  <section ref={archiveRef} className="glass pad col"><div className="payments-archive-heading"><b>Completed payments archive</b><TextArrowLink as="button" label={showArchive?'Hide archive':'View archive'} onClick={()=>setShowArchive(v=>!v)}/></div>
   {showArchive&&<><div className="chips">{[['all','All'],['purchase','Purchases'],['installment','Installments']].map(([value,label])=><button className={'chip '+(filter===value?'on':'')} key={value} onClick={()=>setFilter(value)}>{label}</button>)}</div>{archiveItems.map(item=><div className="payment-archive-row" key={item.kind+'-'+item.id}><span className="payment-archive-copy"><b>{item.note|| (item.kind==='purchase'?'Purchase':'Installment plan')}</b><small>{item.kind==='purchase'?item.date+' · Paid':item.term+' months · '+item.term+'/'+item.term+' paid'}</small></span><div className="payment-archive-actions"><strong>{formatPHP(item.amt||item.totalPayable||item.total)}</strong>{item.kind==='purchase'&&<ArchiveActionButton action="restore" onClick={()=>restore(item)}/>}<ArchiveActionButton action="delete" onClick={()=>deleteArchived(item)}/></div></div>)}{!archiveItems.length&&<div className="empty">Nothing archived in this filter.</div>}</>}
  </section>
  {confirm&&<div className="scrim react-modal-scrim"><section className="sheet" role="dialog" aria-modal="true" aria-labelledby="mark-paid-title"><b id="mark-paid-title">Mark purchase paid?</b><p className="sub">This purchase will move to your Completed Payments archive. You can restore it later.</p><div className="modal-actions"><button className="btn" onClick={markPaid}>Mark paid & archive</button><button className="btn g" onClick={()=>setConfirm(null)}>Cancel</button></div></section></div>}
 </main>;
}
