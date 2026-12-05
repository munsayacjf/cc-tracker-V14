import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { formatPHP, installmentSchedule, installmentMonthlyAmount, parseDate } from '../../services/trackerModel.js';

const periodStart=(date,period)=>{
 if(period==='year')return new Date(date.getFullYear(),0,1);
 if(period==='quarter')return new Date(date.getFullYear(),Math.floor(date.getMonth()/3)*3,1);
 return new Date(date.getFullYear(),date.getMonth(),1);
};
const shiftPeriod=(date,period,step)=>new Date(date.getFullYear(),date.getMonth()+(period==='year'?12:period==='quarter'?step*3:step),1);
const periodEnd=(start,period)=>new Date(start.getFullYear(),start.getMonth()+(period==='year'?12:period==='quarter'?3:1),1);
const inRange=(date,start,end)=>date&&date>=start&&date<end;
const labelPeriod=(start,period)=>period==='year'?String(start.getFullYear()):period==='quarter'?'Q'+(Math.floor(start.getMonth()/3)+1)+' '+start.getFullYear():start.toLocaleDateString('en-PH',{month:'long',year:'numeric'});
const rangeEntries=(data,start,end)=>{
 const all=[...(data.buys||[]),...(data.archiveBuys||[])];
 const purchases=all.filter(item=>inRange(parseDate(item.date),start,end)&&(data.cards||[]).some(card=>card.id===item.card));
 const paidPurchases=purchases.filter(item=>item.paid===true).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const unpaidPurchases=purchases.filter(item=>item.paid!==true).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const paidInstallments=[...(data.inst||[]),...(data.archiveInst||[])].flatMap(plan=>installmentSchedule(plan).map((date,index)=>({plan,date,index}))).filter(row=>row.plan.paidMonths?.[row.index]&&inRange(row.date,start,end)).reduce((sum,row)=>sum+installmentMonthlyAmount(row.plan),0);
 const unpaidInstallments=(data.inst||[]).flatMap(plan=>installmentSchedule(plan).map((date,index)=>({plan,date,index}))).filter(row=>!row.plan.paidMonths?.[row.index]&&inRange(row.date,start,end)).reduce((sum,row)=>sum+installmentMonthlyAmount(row.plan),0);
 const categories={};
 purchases.forEach(item=>{const name=item.category||'Others';categories[name]=(categories[name]||0)+(Number(item.amt)||0);});
 if(paidInstallments)categories.Installment=(categories.Installment||0)+paidInstallments;
 const total=paidPurchases+unpaidPurchases+paidInstallments;
 return {total,paidPurchases,unpaidPurchases,paidInstallments,unpaidInstallments,purchaseCount:purchases.length,categories:Object.entries(categories).map(([name,amount])=>({name,amount})).sort((a,b)=>b.amount-a.amount)};
};
export default function DashboardAnalytics(){
 const {data}=useTracker();
 const [period,setPeriod]=useState('month');
 const [anchor,setAnchor]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [expanded,setExpanded]=useState(true);
 const start=periodStart(anchor,period),end=periodEnd(start,period);
 const previousStart=shiftPeriod(start,period,-1),previousEnd=periodEnd(previousStart,period);
 const metrics=useMemo(()=>rangeEntries(data,start,end),[data,start.getTime(),end.getTime()]);
 const previous=useMemo(()=>rangeEntries(data,previousStart,previousEnd),[data,previousStart.getTime(),previousEnd.getTime()]);
 const change=previous.total>0?(metrics.total-previous.total)/previous.total*100:null;
 const categories=metrics.categories;
 const topCategories=categories.slice(0,5);
 const trend=Array.from({length:6},(_,index)=>{
  const date=shiftPeriod(start,period,index-5),s=periodStart(date,period),e=periodEnd(s,period);
  return {label:period==='month'?s.toLocaleDateString('en-PH',{month:'short'}):labelPeriod(s,period),...rangeEntries(data,s,e)};
 });
 const maxTrend=Math.max(1,...trend.map(item=>item.total));
 const canAdvance=periodStart(new Date(),period).getTime()>start.getTime();
 const move=step=>setAnchor(date=>shiftPeriod(periodStart(date,period),period,step));
 return <section className="glass pad col dashboard-analytics">
  <button className="dashboard-analytics-heading" type="button" onClick={()=>setExpanded(value=>!value)} aria-expanded={expanded}>
   <span><b>Dashboard analytics</b><small>Spending overview and category insights</small></span><ChevronDown className={expanded?'is-open':''} size={19}/>
  </button>
  {expanded&&<div className="dashboard-analytics-content">
   <div className="dashboard-analytics-controls">
    <div className="dashboard-analytics-period" role="group" aria-label="Analytics date range">
     {['month','quarter','year'].map(value=><button type="button" key={value} className={period===value?'active':''} onClick={()=>{setPeriod(value);setAnchor(new Date());}}>{value==='month'?'Monthly':value==='quarter'?'Quarterly':'Yearly'}</button>)}
    </div>
    <div className="dashboard-analytics-date"><button type="button" onClick={()=>move(-1)} aria-label="Previous period"><ChevronLeft size={17}/></button><b>{labelPeriod(start,period)}</b><button type="button" onClick={()=>move(1)} disabled={!canAdvance} aria-label="Next period"><ChevronRight size={17}/></button></div>
   </div>
   <div className="dashboard-analytics-total"><small>Total spending</small><strong>{formatPHP(metrics.total)}</strong><span>{metrics.purchaseCount} recorded purchases{change===null?' · No previous-period comparison':<> · <b className={change>0?'is-up':change<0?'is-down':''}>{change>0?'↑':change<0?'↓':'→'} {Math.abs(change).toFixed(1)}%</b> vs previous period</>}</span></div>
   <div className="dashboard-analytics-paid-grid">
    <div><small>Paid</small><b>{formatPHP(metrics.paidPurchases+metrics.paidInstallments)}</b></div>
    <div><small>Unpaid + scheduled</small><b>{formatPHP(metrics.unpaidPurchases+metrics.unpaidInstallments)}</b></div>
   </div>
   <div className="dashboard-analytics-section">
    <b>Spending breakdown</b>
    {topCategories.length?topCategories.map((item,index)=><div className="dashboard-analytics-category" key={item.name}><div><span>{item.name}</span><strong>{formatPHP(item.amount)}</strong></div><i><span style={{width:(metrics.total?item.amount/metrics.total*100:0)+'%',background:['#1684f8','#34a853','#f59e0b','#af52de','#ef5350'][index%5]}}/></i></div>):<p className="sub">No spending recorded for this period.</p>}
   </div>
   <div className="dashboard-analytics-section">
    <b>Top spending categories</b>
    {topCategories.length?<div className="dashboard-analytics-top">{topCategories.slice(0,3).map((item,index)=><div key={item.name}><small>#{index+1}</small><b>{item.name}</b><strong>{formatPHP(item.amount)}</strong></div>)}</div>:<p className="sub">Category rankings will appear when purchases are recorded.</p>}
   </div>
   <div className="dashboard-analytics-section">
    <b>Spending trend · last 6 {period==='month'?'months':period==='quarter'?'quarters':'years'}</b>
    <div className="dashboard-analytics-chart">{trend.map((item,index)=><div className="dashboard-analytics-bar" key={index}><div className="dashboard-analytics-bar-track"><i style={{height:(item.total?Math.max(3,item.total/maxTrend*100):0)+'%'}} title={formatPHP(item.total)}/></div><small>{item.label}</small></div>)}</div>
   </div>
   <small className="sub dashboard-analytics-note">Purchases are grouped by purchase date. Paid and unpaid figures classify purchase records only. Total spending also includes installments marked paid; upcoming unpaid installments are not counted as spending. Archived records are included.</small>
  </div>}
 </section>;
}
