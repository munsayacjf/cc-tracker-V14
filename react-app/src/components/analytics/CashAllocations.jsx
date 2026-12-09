import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, X } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { formatPHP } from '../../services/trackerModel.js';

const todayISO=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const makeId=()=> 'alloc-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);

export default function CashAllocations(){
 const {data,updateData}=useTracker();
 const [month,setMonth]=useState(todayISO().slice(0,7));
 const [entry,setEntry]=useState(null);
 const [targetCategory,setTargetCategory]=useState(null);
 const [targetAmount,setTargetAmount]=useState('');
 const [form,setForm]=useState({category:'',amount:'',date:todayISO(),note:''});
 const [targetDraft,setTargetDraft]=useState('');
 const categories=useMemo(()=>[...new Set([...(data.categories||[]),...(data.customCategories||[]),...(data.cashAllocations||[]).map(item=>item.category).filter(Boolean)])],[data.categories,data.customCategories,data.cashAllocations]);
 const entries=useMemo(()=>(data.cashAllocations||[]).filter(item=>item.date?.slice(0,7)===month).sort((a,b)=>b.date.localeCompare(a.date)),[data.cashAllocations,month]);
 const targets=(data.monthlyAllocationTargets||{})[month]||{};
 const totals=useMemo(()=>entries.reduce((acc,item)=>{const key=item.category||'Others';acc[key]=(acc[key]||0)+(Number(item.amount)||0);return acc;},{}),[entries]);
 const planned=Object.values(targets).reduce((sum,value)=>sum+Math.max(0,Number(value)||0),0);
 const contributed=entries.reduce((sum,item)=>sum+(Number(item.amount)||0),0);
 const monthLabel=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString('en-PH',{month:'long',year:'numeric'});
 const moveMonth=step=>{const d=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1+step,1);setMonth(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'));};
 const openEntry=item=>{setEntry(item?.id||'new');setForm(item?{category:item.category,amount:String(item.amount),date:item.date,note:item.note||''}:{category:categories[0]||'',amount:'',date:todayISO(),note:''});};
 const saveEntry=()=>{
  if(!form.category||!(Number(form.amount)>0)||!form.date)return;
  const record={id:entry==='new'?makeId():entry,category:form.category,amount:Number(form.amount),date:form.date,note:form.note.trim()};
  updateData(prev=>({...prev,cashAllocations:entry==='new'?[...(prev.cashAllocations||[]),record]:(prev.cashAllocations||[]).map(item=>item.id===entry?record:item)}));
  setEntry(null);
 };
 const removeEntry=id=>{if(!window.confirm('Delete this allocation record?'))return;updateData(prev=>({...prev,cashAllocations:(prev.cashAllocations||[]).filter(item=>item.id!==id)}));};
 const openTarget=category=>{setTargetCategory(category);setTargetAmount(targets[category]?String(targets[category]):'');};
 const saveTarget=()=>{
  if(!targetCategory||Number(targetAmount)<0||targetAmount==='')return;
  updateData(prev=>({...prev,monthlyAllocationTargets:{...(prev.monthlyAllocationTargets||{}),[month]:{...((prev.monthlyAllocationTargets||{})[month]||{}),[targetCategory]:Number(targetAmount)}}}));
  setTargetCategory(null);
 };
 const clearTarget=()=>{updateData(prev=>{const all={...(prev.monthlyAllocationTargets||{})},next={...(all[month]||{})};delete next[targetCategory];if(Object.keys(next).length)all[month]=next;else delete all[month];return {...prev,monthlyAllocationTargets:all};});setTargetCategory(null);};
 const rows=categories.map(category=>({category,target:Number(targets[category])||0,actual:totals[category]||0})).filter(row=>row.target||row.actual);
 return <section className="glass pad col cash-allocation-card">
  <div className="cash-allocation-heading"><div><b>Cash allocations</b><small>Track money you set aside for savings, buffer, and other goals.</small></div><button className="btn" type="button" onClick={()=>openEntry(null)}><Plus size={16}/> Record allocation</button></div>
  <div className="category-budget-month"><button type="button" onClick={()=>moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button><b>{monthLabel}</b><button type="button" onClick={()=>moveMonth(1)} disabled={month>=todayISO().slice(0,7)} aria-label="Next month"><ChevronRight size={18}/></button></div>
  <div className="cash-allocation-summary"><div><small>Planned targets</small><b>{formatPHP(planned)}</b></div><div><small>Actually allocated</small><b>{formatPHP(contributed)}</b></div><div><small>Still to allocate</small><b>{formatPHP(Math.max(0,planned-contributed))}</b></div></div>
  <div className="cash-allocation-list">
   {rows.map(row=>{const pct=row.target?row.actual/row.target*100:0;return <div className="cash-allocation-category" key={row.category}><div className="cash-allocation-category-top"><div><b>{row.category}</b><small>{row.target?formatPHP(Math.max(0,row.target-row.actual))+' remaining to target':'No monthly target'}</small></div><div><strong>{formatPHP(row.actual)}</strong><button type="button" onClick={()=>openTarget(row.category)} aria-label={'Edit '+row.category+' target'}><Pencil size={15}/></button></div></div>{row.target>0&&<div className="cash-allocation-track"><i style={{width:Math.min(100,pct)+'%'}}/></div>}</div>;})}
   {!rows.length&&<div className="empty">No allocations yet. Set a monthly target or record your first contribution.</div>}
  </div>
  <div className="cash-allocation-history-heading"><b>Allocation history</b><small>{entries.length} {entries.length===1?'record':'records'}</small></div>
  {entries.length?entries.map(item=><div className="cash-allocation-entry" key={item.id}><div><b>{item.category}</b><small>{item.date}{item.note?' · '+item.note:''}</small></div><strong>{formatPHP(item.amount)}</strong><span><button type="button" onClick={()=>openEntry(item)} aria-label="Edit allocation"><Pencil size={14}/></button><button type="button" onClick={()=>removeEntry(item.id)} aria-label="Delete allocation"><Trash2 size={14}/></button></span></div>):<small className="sub">Contributions you record for this month will appear here. They are kept separate from card purchases and spending totals.</small>}
  {entry&&<div className="scrim react-modal-scrim" onMouseDown={e=>{if(e.target===e.currentTarget)setEntry(null);}}><section className="sheet cash-allocation-sheet" role="dialog" aria-modal="true" aria-labelledby="cash-allocation-form-title"><div className="row" style={{justifyContent:'space-between'}}><b id="cash-allocation-form-title">{entry==='new'?'Record cash allocation':'Edit allocation'}</b><button className="ib" type="button" onClick={()=>setEntry(null)} aria-label="Close"><X size={19}/></button></div><p className="sub">Record money transferred or set aside. This will not be counted as a card purchase.</p><label className="fld">Category<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>{categories.map(category=><option key={category} value={category}>{category}</option>)}</select></label><label className="fld">Amount (₱)<input autoFocus type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm(v=>({...v,amount:e.target.value}))} placeholder="e.g. 3000"/></label><label className="fld">Date<input type="date" value={form.date} onChange={e=>setForm(v=>({...v,date:e.target.value}))}/></label><label className="fld">Note (optional)<input value={form.note} onChange={e=>setForm(v=>({...v,note:e.target.value}))} placeholder="e.g. Transferred to Maya Savings"/></label><button className="btn" type="button" disabled={!form.category||!(Number(form.amount)>0)||!form.date} onClick={saveEntry}>Save allocation</button><button className="btn g" type="button" onClick={()=>setEntry(null)}>Cancel</button></section></div>}
  {targetCategory&&<div className="scrim react-modal-scrim" onMouseDown={e=>{if(e.target===e.currentTarget)setTargetCategory(null);}}><section className="sheet cash-allocation-sheet" role="dialog" aria-modal="true" aria-labelledby="cash-target-title"><div className="row" style={{justifyContent:'space-between'}}><b id="cash-target-title">{targets[targetCategory]?'Edit':'Set'} {targetCategory} target</b><button className="ib" type="button" onClick={()=>setTargetCategory(null)} aria-label="Close"><X size={19}/></button></div><p className="sub">Set how much you plan to allocate to {targetCategory} in {monthLabel}.</p><label className="fld">Monthly target (₱)<input autoFocus type="number" min="0" step="0.01" value={targetAmount} onChange={e=>setTargetAmount(e.target.value)} placeholder="Enter target amount"/></label><button className="btn" type="button" disabled={targetAmount===''||Number(targetAmount)<0} onClick={saveTarget}>Save target</button>{targets[targetCategory]!==undefined&&<button className="btn d" type="button" onClick={clearTarget}>Remove target</button>}<button className="btn g" type="button" onClick={()=>setTargetCategory(null)}>Cancel</button></section></div>}
 </section>;
}
