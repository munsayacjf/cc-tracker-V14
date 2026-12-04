import { useMemo, useState } from 'react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, installmentSchedule, installmentMonthlyAmount, toISODate } from '../services/trackerModel.js';

const validCard=(data,id)=>(data.cards||[]).some(card=>card.id===id);
export default function AnalyticsPage(){
 const {data,updateData}=useTracker();
 const [month,setMonth]=useState(toISODate(new Date()).slice(0,7));
 const [section,setSection]=useState('overview');
 const [expanded,setExpanded]=useState({});
 const [editingGoal,setEditingGoal]=useState(false);
 const [goalName,setGoalName]=useState('');const [goalTarget,setGoalTarget]=useState('');
 const [goalCurrent,setGoalCurrent]=useState('');
 const [editingRecurring,setEditingRecurring]=useState(false);
 const [recurringName,setRecurringName]=useState('');const [recurringAmount,setRecurringAmount]=useState('');
 const calculations=useMemo(()=>{
  const [year,monthNumber]=month.split('-').map(Number),monthIndex=monthNumber-1;
  const prevKey=toISODate(new Date(year,monthIndex-1,1)).slice(0,7);
  const allPurchases=[...(data.buys||[]),...(data.archiveBuys||[])];
  const purchases=allPurchases.filter(item=>item.date?.startsWith(month)&&validCard(data,item.card));
  const paidInstallments=[...(data.inst||[]),...(data.archiveInst||[])].flatMap(plan=>{
   if(!validCard(data,plan.card))return[];
   const amount=installmentMonthlyAmount(plan);
   return installmentSchedule(plan).flatMap((date,index)=>plan.paidMonths?.[index]&&toISODate(date).slice(0,7)===month?[{amount,category:'Installment'}]:[]);
  });
  const entries=[...purchases.map(item=>({amount:Number(item.amt)||0,category:item.category||'Others'})),...paidInstallments];
  const total=entries.reduce((sum,item)=>sum+item.amount,0);
  const previousPurchases=allPurchases.filter(item=>item.date?.startsWith(prevKey)&&validCard(data,item.card)).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
  const previousInstallments=[...(data.inst||[]),...(data.archiveInst||[])].flatMap(plan=>installmentSchedule(plan).map((date,index)=>({date,plan,index}))).filter(row=>row.plan.paidMonths?.[row.index]&&toISODate(row.date).slice(0,7)===prevKey).reduce((sum,row)=>sum+installmentMonthlyAmount(row.plan),0);
  const previous=previousPurchases+previousInstallments;
  const categories=[...new Set([...(data.categories||[]),...(data.customCategories||[]),'Installment'])].map(name=>({name,total:entries.filter(item=>item.category===name).reduce((sum,item)=>sum+item.amount,0)})).filter(item=>item.total>0).sort((a,b)=>b.total-a.total);
  const trend=Array.from({length:6},(_,index)=>{
   const date=new Date(year,monthIndex-5+index,1),key=toISODate(date).slice(0,7);
   const p=allPurchases.filter(item=>item.date?.startsWith(key)&&validCard(data,item.card)).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
   const i=[...(data.inst||[]),...(data.archiveInst||[])].flatMap(plan=>installmentSchedule(plan).map((dt,n)=>({dt,plan,n}))).filter(row=>row.plan.paidMonths?.[row.n]&&toISODate(row.dt).slice(0,7)===key).reduce((sum,row)=>sum+installmentMonthlyAmount(row.plan),0);
   return {label:date.toLocaleDateString('en-PH',{month:'short'}),value:p+i};
  });
  const latest=(data.cards||[]).map(card=>({card,reconciliation:(data.reconciliations||[]).filter(item=>item.card===card.id).sort((a,b)=>new Date(b.date)-new Date(a.date))[0]}));
  const known=latest.filter(item=>item.reconciliation&&Number(item.card.limit)>0);
  const limit=known.reduce((sum,item)=>sum+(Number(item.card.limit)||0),0);
  const balance=known.reduce((sum,item)=>sum+(Number(item.reconciliation.actual)||0),0);
  const plans=(data.inst||[]).filter(plan=>validCard(data,plan.card));
  const remaining=plans.reduce((sum,plan)=>sum+installmentMonthlyAmount(plan)*Math.max(0,Number(plan.term)-(plan.paidMonths||[]).filter(Boolean).length),0);
  const commitment=plans.reduce((sum,plan)=>sum+installmentMonthlyAmount(plan),0);
  return {entries,total,previous,categories,trend,latest,known,limit,balance,utilization:limit?balance/limit*100:0,plans,remaining,commitment};
 },[data,month]);
 const saveGoal=()=>{
  if(!goalName.trim()||!(Number(goalTarget)>0))return;
  updateData(prev=>({...prev,savingsGoals:[...(prev.savingsGoals||[]),{id:'g'+Date.now(),name:goalName.trim(),target:Number(goalTarget),current:Math.max(0,Number(goalCurrent)||0)}]}));
  setEditingGoal(false);setGoalName('');setGoalTarget('');setGoalCurrent('');
 };
 const saveRecurring=()=>{
  if(!recurringName.trim()||!(Number(recurringAmount)>0))return;
  updateData(prev=>({...prev,recurringExpenses:[...(prev.recurringExpenses||[]),{id:'r'+Date.now(),name:recurringName.trim(),amount:Number(recurringAmount),frequency:'monthly',nextDate:toISODate(new Date()),active:true,history:[]}]}));
  setEditingRecurring(false);setRecurringName('');setRecurringAmount('');
 };
 const markInstallment=(planId,index)=>{
  updateData(prev=>({...prev,inst:prev.inst.map(plan=>{if(plan.id!==planId)return plan;const paidMonths=[...(plan.paidMonths||[])];paidMonths[index]=!paidMonths[index];return {...plan,paidMonths};})}));
 };
 const maxTrend=Math.max(1,...calculations.trend.map(item=>item.value));
 return <main className="app analytics-page">
  <header className="head"><div className="col" style={{gap:4}}><h1>Analytics</h1><span className="sub">Spending, credit and financial planning</span></div></header>
  <div className="analytics-section-nav" role="tablist">{[['overview','Overview'],['credit','Credit'],['planning','Planning']].map(([id,label])=><button key={id} role="tab" aria-selected={section===id} className={'analytics-section-tab '+(section===id?'active':'')} onClick={()=>setSection(id)}>{label}</button>)}</div>
  {section==='overview'&&<section className="glass pad col">
   <div className="row" style={{justifyContent:'space-between',alignItems:'center'}}><b>Monthly spending</b><input aria-label="Analytics month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>
   <div className="col" style={{gap:4}}><span className="sub">TOTAL SPENDING</span><strong className="analytics-total">{formatPHP(calculations.total)}</strong><span className="sub">{calculations.entries.length} entries · {calculations.previous?(calculations.total-calculations.previous>0?'+':'')+((calculations.total-calculations.previous)/calculations.previous*100).toFixed(1)+'% vs previous month':'No previous-month comparison'}</span></div>
   <div className="analytics-trend">{calculations.trend.map((item,index)=><div className="analytics-trend-col" key={index}><div className="analytics-trend-track"><span style={{height:Math.max(3,item.value/maxTrend*100)+'%'}}/></div><small>{item.label}</small><b>{formatPHP(item.value)}</b></div>)}</div>
   <b>Category breakdown</b>{calculations.categories.length?calculations.categories.map((item,index)=><div className="analytics-category" key={item.name}><div className="row" style={{justifyContent:'space-between'}}><span>{item.name}</span><b>{formatPHP(item.total)}</b></div><div className="analytics-track"><span style={{width:(calculations.total?item.total/calculations.total*100:0)+'%',background:['#007aff','#34c759','#ff9500','#af52de','#ff3b30','#5ac8fa','#ff2d55','#8e8e93'][index%8]}}/></div></div>):<div className="empty">No categorized spending for this month.</div>}
   <small className="sub">Purchases count on purchase date. Installments count only when marked paid, preventing duplicate purchase totals.</small>
  </section>}
  {section==='credit'&&<div className="col">
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Credit utilization</b><span className="badge">{calculations.known.length} reconciled</span></div>
    {calculations.known.length?<><div className="analytics-util-ring" style={{'--util':Math.min(100,calculations.utilization)+'%'}}><div><b>{calculations.utilization.toFixed(1)}%</b><small>UTILIZED</small></div></div><div className="feature-grid"><div className="feature-stat"><small>Reconciled limits</small><b>{formatPHP(calculations.limit)}</b></div><div className="feature-stat"><small>Outstanding</small><b>{formatPHP(calculations.balance)}</b></div><div className="feature-stat"><small>Available</small><b>{formatPHP(Math.max(0,calculations.limit-calculations.balance))}</b></div><div className="feature-stat"><small>Cards reconciled</small><b>{calculations.known.length}/{data.cards.length}</b></div></div></>:<div className="empty">Add each card's credit limit and save a statement reconciliation in Profile to establish its outstanding balance.</div>}
    {calculations.latest.map(({card,reconciliation})=>{const pct=reconciliation&&Number(card.limit)>0?Number(reconciliation.actual)/Number(card.limit)*100:null;return <div className="analytics-category" key={card.id}><div className="row" style={{justifyContent:'space-between'}}><b>{card.name}</b><span className="sub">{pct===null?'No balance':pct.toFixed(1)+'%'}</span></div><div className="analytics-track"><span style={{width:Math.min(100,pct||0)+'%',background:pct>=70?'#ff3b30':pct>=35?'#ff9500':'#34c759'}}/></div><small className="sub">{reconciliation?formatPHP(reconciliation.actual)+' · limit '+formatPHP(card.limit)+' · updated '+new Date(reconciliation.date).toLocaleDateString('en-PH'):'Add limit and reconcile this card'}</small></div>})}
    <small className="sub">Only cards with both a credit limit and a saved reconciliation are included. These are manually reconciled statement balances, not live bank balances.</small>
   </section>
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Installments</b><span className="badge">{calculations.plans.length} active</span></div><div className="feature-grid"><div className="feature-stat"><small>Remaining scheduled payments</small><b>{formatPHP(calculations.remaining)}</b></div><div className="feature-stat"><small>Monthly commitment</small><b>{formatPHP(calculations.commitment)}</b></div></div>
    {calculations.plans.map(plan=>{const paid=(plan.paidMonths||[]).filter(Boolean).length,term=Number(plan.term)||1,months=installmentSchedule(plan),open=!!expanded[plan.id];return <div className="analytics-installment" key={plan.id}><button className="analytics-installment-toggle" onClick={()=>setExpanded(current=>({...current,[plan.id]:!current[plan.id]}))}><span><b>{plan.note||'Installment plan'}</b><small>{data.cards.find(card=>card.id===plan.card)?.name} · {paid}/{term} paid</small></span><span><b>{formatPHP(installmentMonthlyAmount(plan))}/mo</b><small>{term-paid} left</small></span></button><div className="analytics-track"><span style={{width:paid/term*100+'%'}}/></div>{open&&months.map((date,index)=><div className="analytics-installment-month" key={index}><span>{index+1}/{term} · {date.toLocaleDateString('en-PH',{month:'short',year:'numeric'})}</span><button className={'paid-toggle '+(plan.paidMonths?.[index]?'':'unpaid')} onClick={()=>markInstallment(plan.id,index)}>{plan.paidMonths?.[index]?'Paid ✓':'Mark paid'}</button></div>)}</div>})}
    {!calculations.plans.length&&<div className="empty">No active installment plans.</div>}
   </section>
  </div>}
  {section==='planning'&&<div className="col">
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Savings goals</b><button className="btn g" onClick={()=>setEditingGoal(true)}>Add goal</button></div>
    {(data.savingsGoals||[]).map(goal=><div className="analytics-category" key={goal.id}><div className="row" style={{justifyContent:'space-between'}}><b>{goal.name}</b><span>{formatPHP(goal.current)} / {formatPHP(goal.target)}</span></div><div className="analytics-track"><span style={{width:Math.min(100,Number(goal.current)/Math.max(1,Number(goal.target))*100)+'%'}}/></div></div>)}
    {!(data.savingsGoals||[]).length&&<div className="empty">No savings goals yet.</div>}
   </section>
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Recurring expenses</b><button className="btn g" onClick={()=>setEditingRecurring(true)}>Add schedule</button></div>
    {(data.recurringExpenses||[]).map(item=><div className="analytics-category" key={item.id}><div className="row" style={{justifyContent:'space-between'}}><span>{item.name}</span><b>{formatPHP(item.amount)}</b></div><small className="sub">{item.frequency||'monthly'} · Next {item.nextDate||'Not scheduled'} · {item.active===false?'Paused':'Active'}</small></div>)}
    {!(data.recurringExpenses||[]).length&&<div className="empty">No recurring expenses scheduled.</div>}
   </section>
  </div>}
  {editingGoal&&<div className="scrim react-modal-scrim"><section className="sheet"><b>Add savings goal</b><label className="fld">Goal name<input value={goalName} onChange={e=>setGoalName(e.target.value)}/></label><label className="fld">Target amount<input type="number" value={goalTarget} onChange={e=>setGoalTarget(e.target.value)}/></label><label className="fld">Current savings<input type="number" value={goalCurrent} onChange={e=>setGoalCurrent(e.target.value)}/></label><button className="btn" onClick={saveGoal}>Save goal</button><button className="btn g" onClick={()=>setEditingGoal(false)}>Cancel</button></section></div>}
  {editingRecurring&&<div className="scrim react-modal-scrim"><section className="sheet"><b>Add recurring expense</b><label className="fld">Expense name<input value={recurringName} onChange={e=>setRecurringName(e.target.value)}/></label><label className="fld">Amount<input type="number" value={recurringAmount} onChange={e=>setRecurringAmount(e.target.value)}/></label><button className="btn" onClick={saveRecurring}>Save schedule</button><button className="btn g" onClick={()=>setEditingRecurring(false)}>Cancel</button></section></div>}
 </main>;
}
