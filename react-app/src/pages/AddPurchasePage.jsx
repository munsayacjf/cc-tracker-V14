import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, toISODate } from '../services/trackerModel.js';
const TERMS=[3,6,12,24,48];
const CATEGORIES=['Shopping','Food & Dining','Transportation','Bills & Utilities','Entertainment','Health','Travel','Others'];
export default function AddPurchasePage(){
 const {data,updateData}=useTracker();const navigate=useNavigate();const location=useLocation();
 const editingPurchase=(data.buys||[]).find(item=>item.id===location.state?.editPurchaseId)||null;
 const [card,setCard]=useState(editingPurchase?.card||data.cards[0]?.id||'');const [amount,setAmount]=useState(editingPurchase?.amt==null?'':String(editingPurchase.amt));const [date,setDate]=useState(editingPurchase?.date||toISODate(new Date()));const [note,setNote]=useState(editingPurchase?.note||'');const [category,setCategory]=useState(editingPurchase?.category||'Others');const [install,setInstall]=useState(false);const [total,setTotal]=useState('');const [term,setTerm]=useState(3);const [rate,setRate]=useState(0);const [error,setError]=useState('');
 const totalPayable=Number(total||amount||0)*(1+Math.max(0,Number(rate)||0)*Number(term)/1200);const monthly=totalPayable/Math.max(1,Number(term)||1);
 const close=()=>navigate(-1);
 const archivePurchase=()=>{if(!editingPurchase)return;if(!window.confirm('Move this purchase to the archive? You can restore it later from Payments.'))return;const archivedAt=new Date().toISOString();updateData(previous=>({...previous,buys:previous.buys.filter(item=>item.id!==editingPurchase.id),archiveBuys:[...(previous.archiveBuys||[]),{...editingPurchase,paid:false,archivedAt}]}));close();};
 const save=()=>{setError('');if(!card||!data.cards.some(item=>item.id===card)){setError('Select a card.');return;}if(!date){setError('Pick a date.');return;}if(amount!==''&&(!Number.isFinite(Number(amount))||Number(amount)<0)){setError('Enter a valid purchase amount.');return;}if(install&&(!(Number(total)>0)||!TERMS.includes(Number(term)))){setError('Enter a valid installment amount and term.');return;}
 if(editingPurchase){const purchase={...editingPurchase,card,date,note,category,amt:amount===''?'':Number(amount)};updateData(previous=>({...previous,buys:previous.buys.map(item=>item.id===editingPurchase.id?purchase:item)}));}
 else if(install){const plan={id:'i'+Date.now(),card,date,note,total:Number(total),term:Number(term),rate:Math.max(0,Number(rate)||0),totalPayable,monthly};updateData(previous=>({...previous,inst:[...previous.inst,plan]}));}
 else{const purchase={id:'b'+Date.now(),card,date,note,category,amt:amount===''?'':Number(amount),paid:false};updateData(previous=>({...previous,buys:[...previous.buys,purchase]}));}close();};
 return <div className="scrim react-modal-scrim purchase-sheet-scrim" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)close();}}>
 <section className="sheet purchase-sheet" role="dialog" aria-modal="true" aria-labelledby="purchase-sheet-title">
 <div className="purchase-sheet-heading"><b id="purchase-sheet-title">{editingPurchase?'Edit purchase':'Log purchase'}</b><button className="purchase-sheet-close" type="button" onClick={close} aria-label="Close"><X size={19}/></button></div>
 {!data.cards.length?<div className="purchase-empty"><p>Add a card before logging purchases.</p><button className="btn" onClick={()=>navigate('/cards')}>Add a card</button></div>:<>
 <div className="purchase-card-options" aria-label="Select card">{data.cards.map(item=><button type="button" key={item.id} className={card===item.id?'selected':''} onClick={()=>setCard(item.id)}><i className="dot" style={{background:item.color}}/>{item.name}</button>)}</div>
 <div className="purchase-form-grid"><label className="fld">Amount (₱)<input type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={e=>{setAmount(e.target.value);if(!total)setTotal(e.target.value)}} placeholder="Optional"/></label><label className="fld">Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
 <label className="fld">What was it?<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional"/></label>
 <label className="fld">Category<select value={category} onChange={e=>setCategory(e.target.value)}>{[...new Set([...(data.categories||[]),...(data.customCategories||[]),...CATEGORIES])].map(item=><option key={item} value={item}>{item}</option>)}</select></label>
 <label className="purchase-install-toggle"><input type="checkbox" checked={install} onChange={e=>setInstall(e.target.checked)}/><span><b>Installment purchase</b><small>Track the repayment schedule separately from regular purchases.</small></span></label>
 {install&&<><div className="purchase-form-grid"><label className="fld">Total amount (₱)<input type="number" min="0" value={total} onChange={e=>setTotal(e.target.value)} placeholder="Full purchase amount"/></label><label className="fld">Duration<select value={term} onChange={e=>setTerm(Number(e.target.value))}>{TERMS.map(value=><option key={value} value={value}>{value} months</option>)}</select></label></div><label className="fld">Flat annual interest rate (%)<input type="number" min="0" step="0.01" value={rate} onChange={e=>setRate(e.target.value)}/></label><div className="purchase-payment-preview"><b>Estimated monthly installment · {formatPHP(monthly)}</b><small>Total repayment: {formatPHP(totalPayable)}</small></div></>}
 {error&&<p className="login-error" role="alert">{error}</p>}
 <div className="purchase-sheet-actions"><button className="btn" type="button" onClick={save}>{editingPurchase?'Save changes':(install?'Save installment plan':'Save purchase')}</button><button className="btn g" type="button" onClick={close}>Cancel</button>{editingPurchase&&<button className="purchase-archive-action" type="button" onClick={archivePurchase}>Archive purchase</button>}</div>
 </>}
 </section></div>;
}
