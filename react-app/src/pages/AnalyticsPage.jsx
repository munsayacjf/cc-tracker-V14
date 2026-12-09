import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import DashboardAnalytics from '../components/dashboard/DashboardAnalytics.jsx';
import CategoryBudgets from '../components/analytics/CategoryBudgets.jsx';
import CashAllocations from '../components/analytics/CashAllocations.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, installmentSchedule, installmentMonthlyAmount, toISODate, addMonthsToDate, recurringMonthlyAmount, recurringDueItems, statementFor, parseDate } from '../services/trackerModel.js';

const validCard=(data,id)=>(data.cards||[]).some(card=>card.id===id);
export default function AnalyticsPage(){
 const {data,updateData}=useTracker();const navigate=useNavigate();const location=useLocation();
 const [month,setMonth]=useState(toISODate(new Date()).slice(0,7));
 const [section,setSection]=useState(location.state?.analyticsSection||'overview');
 useEffect(()=>{const target=location.state?.analyticsSection;if(target==='credit'||target==='planning'){setSection(target);window.scrollTo({top:0,behavior:'smooth'});}},[location.key]);
 const [expanded,setExpanded]=useState({});
 const [goalForm,setGoalForm]=useState(null);
 const [recurringForm,setRecurringForm]=useState(null);
 const [recurringFilter,setRecurringFilter]=useState('all');
 const [pendingRecurringPaid,setPendingRecurringPaid]=useState(null);
 const [showArchivedRecurring,setShowArchivedRecurring]=useState(false);
 const [income,setIncome]=useState(String(data.monthlyIncome||''));
 const [forecastMonths,setForecastMonths]=useState(3);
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
  if(!goalForm?.name?.trim()||!(Number(goalForm.target)>0)||Number(goalForm.current)<0)return;
  const goal={...goalForm,id:goalForm.id||'goal-'+Date.now(),name:goalForm.name.trim(),target:Number(goalForm.target),current:Number(goalForm.current)||0};
  updateData(prev=>({...prev,savingsGoals:goalForm.id?(prev.savingsGoals||[]).map(item=>item.id===goal.id?goal:item):[...(prev.savingsGoals||[]),goal]}));
  setGoalForm(null);
 };
 const saveRecurring=()=>{
  if(!recurringForm?.name?.trim()||!(Number(recurringForm.amount)>0)||!recurringForm.nextDate)return;
  const existing=recurringForm.id;
  const item={...recurringForm,id:existing||'rec-'+Date.now(),amount:Number(recurringForm.amount),reminderDays:Number(recurringForm.reminderDays??3),category:recurringForm.category||'General',card:recurringForm.card||null,active:recurringForm.active!==false,history:Array.isArray(recurringForm.history)?recurringForm.history:[]};
  updateData(prev=>({...prev,recurringExpenses:existing?(prev.recurringExpenses||[]).map(x=>x.id===item.id?item:x):[...(prev.recurringExpenses||[]),item]}));
  setRecurringForm(null);
 };
 const markRecurringPaid=(item,archive=false)=>{
  const occurrence=item.nextDate;
  updateData(prev=>({...prev,
   buys:prev.buys.some(buy=>buy.recurringId===item.id&&buy.recurringOccurrence===occurrence)?prev.buys:[...prev.buys,{id:'b'+Date.now(),card:item.card||null,amt:item.amount,date:occurrence,note:item.name,paid:true,category:item.category||'Recurring',recurringId:item.id,recurringOccurrence:occurrence}],
   recurringExpenses:archive?prev.recurringExpenses.filter(entry=>entry.id!==item.id):prev.recurringExpenses.map(entry=>entry.id!==item.id?entry:{...entry,history:[...(entry.history||[]),{date:occurrence,status:'paid',recordedAt:new Date().toISOString()}],nextDate:entry.frequency==='weekly'?toISODate(new Date(parseDate(entry.nextDate).getFullYear(),parseDate(entry.nextDate).getMonth(),parseDate(entry.nextDate).getDate()+7)):addMonthsToDate(entry.nextDate,entry.frequency==='quarterly'?3:entry.frequency==='yearly'?12:1)}),
   archiveRecurringExpenses:archive?[...(prev.archiveRecurringExpenses||[]),{...item,history:[...(item.history||[]),{date:occurrence,status:'paid',recordedAt:new Date().toISOString()}],archivedAt:new Date().toISOString(),active:false}]:prev.archiveRecurringExpenses||[]
  }));
  setPendingRecurringPaid(null);
 };
 const toggleRecurring=item=>updateData(prev=>({...prev,recurringExpenses:prev.recurringExpenses.map(entry=>entry.id===item.id?{...entry,active:entry.active===false}:entry)}));
 const deleteRecurring=item=>{if(window.confirm('Delete this recurring schedule? Previously logged transactions will remain.'))updateData(prev=>({...prev,recurringExpenses:prev.recurringExpenses.filter(entry=>entry.id!==item.id)}));};
 const saveIncome=()=>updateData(prev=>({...prev,monthlyIncome:Math.max(0,Number(income)||0)}));
 const dueWeek=recurringDueItems(data,7),dueMonth=recurringDueItems(data,30);
 const todayISO=toISODate(new Date());
 const sortedRecurringExpenses=[...(data.recurringExpenses||[])].sort((a,b)=>{
  const aActive=a.active!==false,bActive=b.active!==false;
  if(aActive!==bActive)return aActive?-1:1;
  return (a.nextDate||'9999-12-31').localeCompare(b.nextDate||'9999-12-31');
 });
 const recurringTotal=(data.recurringExpenses||[]).filter(item=>item.active!==false).reduce((sum,item)=>sum+recurringMonthlyAmount(item),0);
 const goalTarget=(data.savingsGoals||[]).reduce((sum,item)=>sum+(Number(item.target)||0),0);
 const goalSaved=(data.savingsGoals||[]).reduce((sum,item)=>sum+(Number(item.current)||0),0);
 const savingsProgress=goalTarget>0?Math.min(100,goalSaved/goalTarget*100):null;
 const monthlyCommitments=recurringTotal+calculations.plans.filter(plan=>(plan.paidMonths||[]).filter(Boolean).length<Number(plan.term)).reduce((sum,plan)=>sum+(Number(plan.monthly)||0),0);
 const unpaidInstallmentBalance=calculations.plans.reduce((sum,plan)=>sum+Math.max(0,Number(plan.term)-(plan.paidMonths||[]).filter(Boolean).length)*(Number(plan.monthly)||0),0);
 const installmentMonthlyTracked=calculations.plans.reduce((sum,plan)=>sum+(Number(plan.monthly)||0),0);
 const commitmentRatio=Number(data.monthlyIncome)>0?monthlyCommitments/Number(data.monthlyIncome)*100:null;
 const healthScore=commitmentRatio!==null&&savingsProgress!==null?Math.max(0,Math.min(100,Math.round(savingsProgress*.55+Math.max(0,100-commitmentRatio)*.45))):null;
 const forecast=Array.from({length:forecastMonths},(_,index)=>{
  const date=new Date(new Date().getFullYear(),new Date().getMonth()+index,1),key=toISODate(date).slice(0,7);let total=0;const detail=[];
  data.buys.filter(buy=>!buy.paid&&validCard(data,buy.card)).forEach(buy=>{const card=data.cards.find(item=>item.id===buy.card),due=statementFor(card,parseDate(buy.date)).due;if(toISODate(due).slice(0,7)===key){const amount=Number(buy.amt)||0;total+=amount;detail.push({name:buy.note||card.name,source:'Purchase',amount});}});
  data.inst.filter(plan=>validCard(data,plan.card)).forEach(plan=>{const start=parseDate(plan.date),offset=(date.getFullYear()-start.getFullYear())*12+date.getMonth()-start.getMonth();if(offset>=0&&offset<Number(plan.term)&&!(plan.paidMonths||[])[offset]){const amount=installmentMonthlyAmount(plan);total+=amount;detail.push({name:plan.note||'Installment',source:'Installment',amount});}});
  (data.recurringExpenses||[]).filter(item=>item.active!==false).forEach(item=>{const amount=recurringMonthlyAmount(item);total+=amount;detail.push({name:item.name,source:'Recurring monthly equivalent',amount});});
  return {date,total,detail};
 });
 const markInstallment=(planId,index)=>{
  updateData(prev=>({...prev,inst:prev.inst.map(plan=>{if(plan.id!==planId)return plan;const paidMonths=[...(plan.paidMonths||[])];paidMonths[index]=!paidMonths[index];return {...plan,paidMonths};})}));
 };
 const maxTrend=Math.max(1,...calculations.trend.map(item=>item.value));
 return <main className="app analytics-page">
  <header className="head"><div className="col" style={{gap:4}}><h1>Analytics</h1><span className="sub">Spending, credit and financial planning</span></div></header>
  <div className="analytics-section-nav" role="tablist">{[['overview','Overview'],['credit','Credit'],['planning','Planning']].map(([id,label])=><button key={id} role="tab" aria-selected={section===id} className={'analytics-section-tab '+(section===id?'active':'')} onClick={()=>setSection(id)}>{label}</button>)}</div>
  {section==='overview'&&<><DashboardAnalytics/><CategoryBudgets/><CashAllocations/></>}
  {section==='credit'&&<div className="col">
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Credit utilization</b><button className="btn g" onClick={()=>navigate('/profile')}>Reconcile</button></div>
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
   <section className="glass pad col"><div className="row analytics-card-section-heading"><b>Savings goals</b><button className="ib cards-add-button" type="button" onClick={()=>setGoalForm({name:'',current:0,target:''})} aria-label="Add savings goal"><Plus size={24}/></button></div>
    <div className="feature-grid"><div className="feature-stat"><small>Total saved</small><b>{formatPHP(goalSaved)}</b></div><div className="feature-stat"><small>Combined targets</small><b>{formatPHP(goalTarget)}</b></div></div>
    {(data.savingsGoals||[]).map(goal=>{const progress=Number(goal.target)>0?Math.min(100,Number(goal.current)/Number(goal.target)*100):0;return <div className="analytics-category goal-category" key={goal.id}><div className="goal-heading"><div className="goal-copy"><b>{goal.name}</b><small>{formatPHP(goal.current)} saved of {formatPHP(goal.target)}</small></div><button className="btn g goal-edit-button" onClick={()=>setGoalForm({...goal})}>Edit</button></div><div className="analytics-track"><span style={{width:progress+'%'}}/></div><div className="goal-progress-copy"><small>{progress.toFixed(0)}% complete</small><small>{formatPHP(Math.max(0,Number(goal.target)-Number(goal.current)))} remaining</small></div></div>})}
    {!(data.savingsGoals||[]).length&&<div className="empty">No savings goals yet.</div>}
   </section>
   <section className="glass pad col">
    <div className="row analytics-card-section-heading"><div className="col" style={{gap:3}}><b>Recurring expenses</b><small className="sub">Your ongoing monthly commitments in one place</small></div><button className="ib cards-add-button" type="button" onClick={()=>setRecurringForm({name:'',amount:'',frequency:'monthly',nextDate:toISODate(new Date()),reminderDays:3,category:'',card:null,active:true,history:[]})} aria-label="Add recurring expense"><Plus size={24}/></button></div>
    <div className="commitment-summary"><div className="commitment-summary-main"><span>Monthly commitments</span><strong>{formatPHP(monthlyCommitments)}</strong><small>{(data.recurringExpenses||[]).filter(item=>item.active!==false).length+calculations.plans.filter(plan=>(plan.paidMonths||[]).filter(Boolean).length<Number(plan.term)).length} active commitments</small></div><div className="commitment-summary-breakdown"><div><span>Manual schedules</span><b>{formatPHP(recurringTotal)}</b></div><div><span>Installments</span><b>{formatPHP(installmentMonthlyTracked)}</b></div></div></div>
    <div className="analytics-section-nav recurring-filter" role="tablist" aria-label="Commitment type">{[['all','All'],['installments','Installments'],['manual','Manual']].map(([id,label])=><button key={id} role="tab" aria-selected={recurringFilter===id} className={'analytics-section-tab '+(recurringFilter===id?'active':'')} onClick={()=>setRecurringFilter(id)}>{label}</button>)}</div>
    {(recurringFilter==='all'||recurringFilter==='manual')&&<>
     <b>Manual schedules</b>
     {sortedRecurringExpenses.map(item=>{const isDue=dueMonth.some(due=>due.id===item.id),overdue=item.active!==false&&item.nextDate&&item.nextDate<todayISO,dueToday=item.active!==false&&item.nextDate===todayISO;return <div className={'recurring-expense-row '+(overdue?'is-overdue':'')} key={item.id}><div className="recurring-expense-main"><div className="recurring-expense-copy"><b>{item.name}</b><small>{overdue?'Overdue · ':dueToday?'Due today · ':''}{item.nextDate?new Date(item.nextDate+'T00:00:00').toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'}):'No next date'} · {item.frequency||'monthly'} · {item.active===false?'Paused':'Active'}</small></div><strong>{formatPHP(item.amount)}</strong></div><div className="recurring-expense-actions">{isDue&&item.active!==false&&<button className="paid-toggle" onClick={()=>setPendingRecurringPaid(item)}>Mark paid</button>}<button className="paid-toggle unpaid" onClick={()=>toggleRecurring(item)}>{item.active===false?'Resume':'Pause'}</button><button className="paid-toggle unpaid" onClick={()=>setRecurringForm({...item})}>Edit</button></div></div>})}
     {!(data.recurringExpenses||[]).length&&<div className="empty">No manual recurring expenses yet. Add rent, subscriptions, insurance or utilities here.</div>}
     {(data.archiveRecurringExpenses||[]).length>0&&<><button className="archive-recurring-toggle" type="button" onClick={()=>setShowArchivedRecurring(value=>!value)}>{showArchivedRecurring?'Hide':'Show'} archived schedules ({data.archiveRecurringExpenses.length})</button>{showArchivedRecurring&&data.archiveRecurringExpenses.map(item=><div className="profile-history-row" key={'archived-'+item.id}><span><b>{item.name}</b><small>{formatPHP(item.amount)} · Archived · {item.archivedAt?new Date(item.archivedAt).toLocaleDateString('en-PH'):''}</small></span></div>)}</>}
    </>}
    {(recurringFilter==='all'||recurringFilter==='installments')&&<>
     <b>Installment commitments</b>
     {calculations.plans.map(plan=>{const schedule=installmentSchedule(plan),paid=plan.paidMonths||[],nextIndex=schedule.findIndex((date,index)=>!paid[index]),completed=nextIndex<0,card=data.cards.find(item=>item.id===plan.card);return <div className="profile-history-row recurring-installment-row" key={'plan-'+plan.id}><span><b>{plan.note||'Installment plan'}</b><small>{card?.name||'Card unavailable'} · {paid.filter(Boolean).length}/{Number(plan.term)||0} paid · {completed?'Completed':'Next: '+schedule[nextIndex].toLocaleDateString('en-PH',{month:'short',year:'numeric'})}</small></span><div className="recurring-installment-actions"><b>{formatPHP(installmentMonthlyAmount(plan))}/mo</b><div className="recurring-installment-buttons">{!completed&&<button className="paid-toggle" onClick={()=>markInstallment(plan.id,nextIndex)}>Mark paid</button>}<button className="paid-toggle unpaid" onClick={()=>setExpanded(current=>({...current,[plan.id]:!current[plan.id]}))}>{expanded[plan.id]?'Hide schedule':'View schedule'}</button></div></div>{expanded[plan.id]&&<div className="recurring-installment-schedule">{schedule.map((date,index)=><div className="forecast-table-row" key={index}><span>{index+1}/{schedule.length} · {date.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}</span><b>{paid[index]?'Paid':formatPHP(installmentMonthlyAmount(plan))}</b></div>)}</div>}</div>})}
     {!calculations.plans.length&&<div className="empty">No active installment plans. New installment purchases will appear here automatically.</div>}
    </>}
   </section>
   <section className="glass pad col"><b>Financial health snapshot</b><p className="sub">An estimate based only on the income, savings goals and recurring commitments you enter. It is not a credit score or bank assessment.</p><div className="health-score"><strong>{healthScore===null?'—':healthScore}</strong><span>{healthScore===null?'Add income and a savings goal to calculate':'out of 100 · estimated snapshot'}</span></div><label className="fld">Monthly take-home income (₱)<input type="number" min="0" value={income} onChange={e=>setIncome(e.target.value)} onBlur={saveIncome} placeholder="Enter monthly income"/></label><div className="feature-grid"><div className="feature-stat"><small>Savings goal progress</small><b>{savingsProgress===null?'Not set':savingsProgress.toFixed(0)+'%'}</b></div><div className="feature-stat"><small>Recurring commitments</small><b>{formatPHP(recurringTotal)}</b></div><div className="feature-stat"><small>Installment monthly total</small><b>{formatPHP(installmentMonthlyTracked)}</b></div><div className="feature-stat"><small>Unpaid installment balance</small><b>{formatPHP(unpaidInstallmentBalance)}</b></div></div><small className="sub">Commitment ratio: {commitmentRatio===null?'Add monthly income':commitmentRatio.toFixed(1)+'% of take-home income'}.</small></section>
   <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>Obligations forecast</b><select value={forecastMonths} onChange={e=>setForecastMonths(Number(e.target.value))}><option value="3">3 months</option><option value="6">6 months</option><option value="12">12 months</option></select></div><div className="feature-grid"><div className="feature-stat"><small>Projected unpaid total</small><b>{formatPHP(forecast.reduce((sum,item)=>sum+item.total,0))}</b></div><div className="feature-stat"><small>Horizon</small><b>{forecastMonths} months</b></div></div>{forecast.map(item=><section className="forecast-month" key={toISODate(item.date)}>
     <div className="forecast-month-heading"><b>{item.date.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}</b><b>{formatPHP(item.total)}</b></div>
     <div className="forecast-table" role="table" aria-label={item.date.toLocaleDateString('en-PH',{month:'long',year:'numeric'})+' obligations'}>
      <div className="forecast-table-head" role="row"><span role="columnheader">Expense</span><span role="columnheader">Amount</span></div>
      {item.detail.map((detail,index)=><div className="forecast-table-row" role="row" key={index}>
       <div className="forecast-table-description" role="cell"><span>{detail.name}</span><small>{detail.source}</small></div>
       <b role="cell">{formatPHP(detail.amount)}</b>
      </div>)}
      {!item.detail.length&&<div className="forecast-table-empty">No obligations projected for this month.</div>}
     </div>
    </section>)}</section>
  </div>}
  {pendingRecurringPaid&&<div className="scrim react-modal-scrim" onMouseDown={event=>{if(event.target===event.currentTarget)setPendingRecurringPaid(null);}}><section className="sheet recurring-confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="recurring-confirm-title"><b id="recurring-confirm-title">Confirm recurring payment</b><p className="sub">You’re recording {pendingRecurringPaid.name} for {pendingRecurringPaid.nextDate} ({formatPHP(pendingRecurringPaid.amount)}).</p><button className="btn" onClick={()=>markRecurringPaid(pendingRecurringPaid,false)}>Mark as paid</button><button className="btn d" onClick={()=>markRecurringPaid(pendingRecurringPaid,true)}>Mark as paid &amp; archive</button><button className="btn g" onClick={()=>setPendingRecurringPaid(null)}>Cancel</button></section></div>}
  {goalForm&&<div className="scrim react-modal-scrim"><section className="sheet"><b>{goalForm.id?'Edit savings goal':'New savings goal'}</b><label className="fld">Goal name<input value={goalForm.name} onChange={e=>setGoalForm(v=>({...v,name:e.target.value}))}/></label><div className="two"><label className="fld">Current saved<input type="number" min="0" value={goalForm.current} onChange={e=>setGoalForm(v=>({...v,current:e.target.value}))}/></label><label className="fld">Target<input type="number" min="1" value={goalForm.target} onChange={e=>setGoalForm(v=>({...v,target:e.target.value}))}/></label></div><button className="btn" onClick={saveGoal}>Save goal</button>{goalForm.id&&<button className="btn d" onClick={()=>{updateData(prev=>({...prev,savingsGoals:prev.savingsGoals.filter(item=>item.id!==goalForm.id)}));setGoalForm(null)}}>Delete goal</button>}<button className="btn g" onClick={()=>setGoalForm(null)}>Cancel</button></section></div>}
  {recurringForm&&<div className="scrim react-modal-scrim"><section className="sheet"><b>{recurringForm.id?'Edit recurring expense':'New recurring expense'}</b><label className="fld">Expense name<input value={recurringForm.name} onChange={e=>setRecurringForm(v=>({...v,name:e.target.value}))}/></label><div className="two"><label className="fld">Amount (₱)<input type="number" min="0.01" step="0.01" value={recurringForm.amount} onChange={e=>setRecurringForm(v=>({...v,amount:e.target.value}))}/></label><label className="fld">Frequency<select value={recurringForm.frequency||'monthly'} onChange={e=>setRecurringForm(v=>({...v,frequency:e.target.value}))}>{['weekly','monthly','quarterly','yearly'].map(value=><option key={value}>{value}</option>)}</select></label></div><div className="two"><label className="fld">Next charge date<input type="date" value={recurringForm.nextDate||''} onChange={e=>setRecurringForm(v=>({...v,nextDate:e.target.value}))}/></label><label className="fld">Reminder lead time<select value={recurringForm.reminderDays??3} onChange={e=>setRecurringForm(v=>({...v,reminderDays:Number(e.target.value)}))}>{[0,1,3,5,7].map(days=><option key={days} value={days}>{days} days before</option>)}</select></label></div><label className="fld">Category<input value={recurringForm.category||''} onChange={e=>setRecurringForm(v=>({...v,category:e.target.value}))}/></label><label className="fld">Payment card (optional)<select value={recurringForm.card||''} onChange={e=>setRecurringForm(v=>({...v,card:e.target.value||null}))}><option value="">Cash / bank / other</option>{data.cards.map(card=><option key={card.id} value={card.id}>{card.name}</option>)}</select></label><button className="btn" onClick={saveRecurring}>Save schedule</button>{recurringForm.id&&<button className="btn d" onClick={()=>{deleteRecurring(recurringForm);setRecurringForm(null)}}>Delete schedule</button>}<button className="btn g" onClick={()=>setRecurringForm(null)}>Cancel</button></section></div>}
 </main>;
}
