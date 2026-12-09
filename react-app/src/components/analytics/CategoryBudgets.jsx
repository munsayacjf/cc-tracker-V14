import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Pencil, X, Trash2, Check } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { formatPHP, installmentSchedule, installmentMonthlyAmount } from '../../services/trackerModel.js';

export default function CategoryBudgets(){
 const {data,updateData}=useTracker();
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const [editing,setEditing]=useState(null);
 const [amount,setAmount]=useState('');
 const [showAll,setShowAll]=useState(false);
 const [manageCategories,setManageCategories]=useState(false);
 const [categoryDraft,setCategoryDraft]=useState('');
 const [renaming,setRenaming]=useState(null);
 const [renameDraft,setRenameDraft]=useState('');
 const [draggedCategory,setDraggedCategory]=useState(null);
 const [year,monthNumber]=month.split('-').map(Number);
 const monthDate=new Date(year,monthNumber-1,1);
 const monthLabel=monthDate.toLocaleDateString('en-PH',{month:'long',year:'numeric'});
 const categories=useMemo(()=>{
  const names=new Set([...(data.categories||[]),...(data.customCategories||[]),'Installment']);
  [...(data.buys||[]),...(data.archiveBuys||[])].forEach(item=>{if(item.category)names.add(item.category);});
  return [...names];
 },[data.categories,data.customCategories,data.buys,data.archiveBuys]);
 const spending=useMemo(()=>{
  const totals={};
  const validCards=new Set((data.cards||[]).map(card=>card.id));
  [...(data.buys||[]),...(data.archiveBuys||[])].filter(item=>item.date?.startsWith(month)&&validCards.has(item.card)).forEach(item=>{
   const category=item.category||'Others';totals[category]=(totals[category]||0)+(Number(item.amt)||0);
  });
  [...(data.inst||[]),...(data.archiveInst||[])].forEach(plan=>{
   if(!validCards.has(plan.card))return;
   installmentSchedule(plan).forEach((date,index)=>{
    if(plan.paidMonths?.[index]&&date.getFullYear()===year&&date.getMonth()===monthNumber-1){
     totals.Installment=(totals.Installment||0)+installmentMonthlyAmount(plan);
    }
   });
  });
  return totals;
 },[data,month,year,monthNumber]);
 const budgets=data.monthlyCategoryBudgets||{};
 const rows=categories.map(name=>({name,spent:spending[name]||0,budget:Math.max(0,Number(budgets[name])||0)}));
 const totalSpent=Object.values(spending).reduce((sum,value)=>sum+value,0);
 const totalBudget=Object.values(budgets).reduce((sum,value)=>sum+Math.max(0,Number(value)||0),0);
 const budgetedRows=rows.filter(row=>row.budget>0).sort((a,b)=>(b.spent/b.budget)-(a.spent/a.budget));
 const visibleRows=showAll?rows:rows.filter(row=>row.budget>0||row.spent>0);
 const moveMonth=step=>{const next=new Date(year,monthNumber-1+step,1);setMonth(next.getFullYear()+'-'+String(next.getMonth()+1).padStart(2,'0'));};
 const openEditor=row=>{setEditing(row.name);setAmount(row.budget?String(row.budget):'');};
 const addCategory=()=>{const name=categoryDraft.trim();if(!name||categories.some(item=>item.toLowerCase()===name.toLowerCase()))return;updateData(prev=>({...prev,categories:[...(prev.categories||[]),name]}));setCategoryDraft('');};
 const reorderCategory=(from,to)=>{if(!from||!to||from===to)return;updateData(prev=>{const list=[...(prev.categories||[])];const fromIndex=list.indexOf(from);if(fromIndex<0)return prev;list.splice(fromIndex,1);const toIndex=list.indexOf(to);list.splice(toIndex<0?list.length:toIndex,0,from);return {...prev,categories:list};});};
 const startRename=name=>{setRenaming(name);setRenameDraft(name);};
 const saveRename=()=>{const next=renameDraft.trim();if(!renaming||!next||categories.some(item=>item.toLowerCase()===next.toLowerCase()&&item!==renaming))return;if(next!==renaming)updateData(prev=>{const budgets={...(prev.monthlyCategoryBudgets||{})};if(Object.prototype.hasOwnProperty.call(budgets,renaming)){budgets[next]=budgets[renaming];delete budgets[renaming];}const renameItems=items=>(items||[]).map(item=>item.category===renaming?{...item,category:next}:item);return {...prev,categories:(prev.categories||[]).map(item=>item===renaming?next:item),customCategories:(prev.customCategories||[]).map(item=>item===renaming?next:item),buys:renameItems(prev.buys),archiveBuys:renameItems(prev.archiveBuys),recurringExpenses:renameItems(prev.recurringExpenses),archiveRecurringExpenses:renameItems(prev.archiveRecurringExpenses),cashAllocations:renameItems(prev.cashAllocations),monthlyAllocationTargets:Object.fromEntries(Object.entries(prev.monthlyAllocationTargets||{}).map(([key,values])=>{const updated={...values};if(Object.prototype.hasOwnProperty.call(updated,renaming)){updated[next]=updated[renaming];delete updated[renaming];}return [key,updated];})),monthlyCategoryBudgets:budgets};});setRenaming(null);};
 const deleteCategory=name=>{if(!window.confirm('Remove "'+name+'" from your category list? Existing transactions will keep this category label.'))return;updateData(prev=>({...prev,categories:(prev.categories||[]).filter(item=>item!==name),customCategories:(prev.customCategories||[]).filter(item=>item!==name)}));};
 const save=()=>{
  if(!editing||!(Number(amount)>0))return;
  updateData(prev=>({...prev,monthlyCategoryBudgets:{...(prev.monthlyCategoryBudgets||{}),[editing]:Number(amount)}}));
  setEditing(null);
 };
 const remove=()=>{
  updateData(prev=>{const next={...(prev.monthlyCategoryBudgets||{})};delete next[editing];return {...prev,monthlyCategoryBudgets:next};});
  setEditing(null);
 };
 const overallPct=totalBudget>0?totalSpent/totalBudget*100:0;
 return <section className="glass pad col category-budgets">
  <div className="category-budgets-heading"><div><b>Monthly category budgets</b><small>Set limits and keep an eye on your spending.</small></div><span className="category-budget-month"><button type="button" onClick={()=>moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button><b>{monthLabel}</b><button type="button" onClick={()=>moveMonth(1)} disabled={month>=new Date().toISOString().slice(0,7)} aria-label="Next month"><ChevronRight size={18}/></button></span></div>
  <div className="category-budget-overview">
   <div><small>Spent this month</small><strong>{formatPHP(totalSpent)}</strong></div>
   <div><small>Combined budget</small><strong>{totalBudget?formatPHP(totalBudget):'Not set'}</strong></div>
   <div><small>{totalBudget?'Remaining':'Categories budgeted'}</small><strong>{totalBudget?formatPHP(totalBudget-totalSpent):String(budgetedRows.length)}</strong></div>
  </div>
  {totalBudget>0&&<div className="category-budget-overall"><div><span>Overall budget usage</span><b>{overallPct.toFixed(0)}%</b></div><i><span style={{width:Math.min(100,overallPct)+'%'}}/></i></div>}
  <div className="category-budget-list">
   {visibleRows.map(row=>{
    const pct=row.budget>0?row.spent/row.budget*100:0;
    const status=row.budget>0&&pct>=100?'over':row.budget>0&&pct>=80?'warning':'normal';
    return <div className="category-budget-row" key={row.name}>
     <div className="category-budget-row-top"><div><b>{row.name}</b><small>{row.budget>0?(status==='over'?'Over budget by '+formatPHP(row.spent-row.budget):formatPHP(Math.max(0,row.budget-row.spent))+' remaining'):'No limit set'}</small></div><div className="category-budget-row-value"><strong>{formatPHP(row.spent)}</strong><button type="button" onClick={()=>openEditor(row)} aria-label={(row.budget?'Edit':'Set')+' '+row.name+' budget'}><Pencil size={15}/></button></div></div>
     {row.budget>0&&<div className={'category-budget-track '+status}><i style={{width:Math.min(100,pct)+'%'}}/></div>}
     {status==='warning'&&<small className="category-budget-alert">You've used {pct.toFixed(0)}% of this category's budget.</small>}
     {status==='over'&&<small className="category-budget-alert">You've exceeded this category's budget.</small>}
    </div>;
   })}
   {!visibleRows.length&&<div className="empty">No spending recorded yet. Set a budget to start tracking a category.</div>}
  </div>
  <div className="category-budget-footer"><div className="row" style={{gap:8,flexWrap:'wrap'}}><button className="btn g" type="button" onClick={()=>setShowAll(value=>!value)}>{showAll?'Show budgeted categories':'Show all categories'}</button><button className="btn g" type="button" onClick={()=>setManageCategories(true)}>Update categories</button></div><small className="sub">Spending includes recorded purchases and installments marked as paid for the selected month.</small></div>
  {manageCategories&&<div className="scrim react-modal-scrim" onMouseDown={event=>{if(event.target===event.currentTarget)setManageCategories(false);}}><section className="sheet category-budget-sheet" role="dialog" aria-modal="true" aria-labelledby="manage-category-title"><div className="row" style={{justifyContent:'space-between'}}><b id="manage-category-title">Manage categories</b><button className="ib" type="button" onClick={()=>setManageCategories(false)} aria-label="Close"><X size={19}/></button></div><p className="sub">Add categories such as Savings, Buffer, or Personal. Renaming updates linked budgets and transaction labels.</p><div className="row" style={{gap:8}}><input className="fld" style={{flex:1,minWidth:0}} value={categoryDraft} onChange={event=>setCategoryDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addCategory();}}} placeholder="New category name"/><button className="category-add-button" type="button" aria-label="Add category" disabled={!categoryDraft.trim()||categories.some(item=>item.toLowerCase()===categoryDraft.trim().toLowerCase())} onClick={addCategory}><Plus size={21}/></button></div><div className="category-manager-list">{categories.map(name=><div className="category-manager-row" key={name} draggable={renaming!==name} onDragStart={event=>{setDraggedCategory(name);event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",name);}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();reorderCategory(draggedCategory||event.dataTransfer.getData("text/plain"),name);setDraggedCategory(null);}} onDragEnd={()=>setDraggedCategory(null)} onTouchStart={()=>setDraggedCategory(name)} onTouchMove={event=>{if(!draggedCategory)return;const touch=event.touches[0];const target=document.elementFromPoint(touch.clientX,touch.clientY)?.closest("[data-category-name]");const targetName=target?.dataset.categoryName;if(targetName&&targetName!==draggedCategory)reorderCategory(draggedCategory,targetName);}} onTouchEnd={()=>setDraggedCategory(null)} data-category-name={name} className={draggedCategory===name?"category-manager-row is-dragging":"category-manager-row"}>{renaming===name?<><input value={renameDraft} onChange={event=>setRenameDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')saveRename();}}/><button type="button" onClick={saveRename} aria-label="Save category name"><Check size={16}/></button><button type="button" onClick={()=>setRenaming(null)} aria-label="Cancel rename"><X size={16}/></button></>:<><span className="category-manager-grip" aria-hidden="true">⠿</span><b>{name}</b><span><button type="button" onClick={()=>startRename(name)} aria-label={'Rename '+name}><Pencil size={15}/></button><button type="button" onClick={()=>deleteCategory(name)} aria-label={'Remove '+name}><Trash2 size={15}/></button></span></>}</div>)}</div><button className="btn g" type="button" onClick={()=>setManageCategories(false)}>Done</button></section></div>}
  {editing&&<div className="scrim react-modal-scrim" onMouseDown={event=>{if(event.target===event.currentTarget)setEditing(null);}}><section className="sheet category-budget-sheet" role="dialog" aria-modal="true" aria-labelledby="category-budget-title"><div className="row" style={{justifyContent:'space-between'}}><b id="category-budget-title">{budgets[editing]?'Edit':'Set'} {editing} budget</b><button className="ib" type="button" onClick={()=>setEditing(null)} aria-label="Close"><X size={19}/></button></div><p className="sub">Your limit repeats every month. You can change it anytime.</p><label className="fld">Monthly limit (₱)<input autoFocus type="number" min="1" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="Enter budget amount"/></label><button className="btn" type="button" disabled={!(Number(amount)>0)} onClick={save}>Save budget</button>{budgets[editing]&&<button className="btn d" type="button" onClick={remove}>Remove budget</button>}<button className="btn g" type="button" onClick={()=>setEditing(null)}>Cancel</button></section></div>}
 </section>;
}
