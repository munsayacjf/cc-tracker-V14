import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP, toISODate } from '../services/trackerModel.js';

const TERMS=[3,6,12,24,48];
export default function AddPurchasePage(){
 const {data,updateData}=useTracker();const navigate=useNavigate();
 const [card,setCard]=useState(data.cards[0]?.id||'');const [amount,setAmount]=useState('');const [date,setDate]=useState(toISODate(new Date()));const [note,setNote]=useState('');const [category,setCategory]=useState('Others');const [install,setInstall]=useState(false);const [total,setTotal]=useState('');const [term,setTerm]=useState(3);const [rate,setRate]=useState(0);const [error,setError]=useState('');
 const totalPayable=Number(total||amount||0)*(1+Math.max(0,Number(rate)||0)*Number(term)/1200);const monthly=totalPayable/Math.max(1,Number(term)||1);
 const save=()=>{
  setError('');
  if(!card||!data.cards.some(item=>item.id===card)){setError('Select a card.');return;}
  if(!date){setError('Pick a date.');return;}
  if(amount!==''&&(!Number.isFinite(Number(amount))||Number(amount)<0)){setError('Enter a valid purchase amount.');return;}
  if(install&&(!(Number(total)>0)||!TERMS.includes(Number(term)))){setError('Enter a valid installment amount and term.');return;}
  if(install){
   const plan={id:'i'+Date.now(),card,date,note,total:Number(total),term:Number(term),rate:Math.max(0,Number(rate)||0),totalPayable,monthly};
   updateData(previous=>({...previous,inst:[...previous.inst,plan]}));
  }else{
   const purchase={id:'b'+Date.now(),card,date,note,category,amt:amount===''?'':Number(amount),paid:false};
   updateData(previous=>({...previous,buys:[...previous.buys,purchase]}));
  }
  navigate('/dashboard');
 };
 return <main className="app add-purchase-page"><header className="head"><div className="col" style={{gap:4}}><h1>Log purchase</h1><span className="sub">Add a transaction or installment plan</span></div></header>
  {!data.cards.length?<section className="glass pad col"><p>Add a card before logging purchases.</p><button className="btn" onClick={()=>navigate('/cards')}>Add a card</button></section>:<section className="glass pad col">
   <div className="col"><b>Select card</b><div className="add-card-options">{data.cards.map(item=><button type="button" key={item.id} className={card===item.id?'selected':''} onClick={()=>setCard(item.id)}><i className="dot" style={{background:item.color}}/>{item.name}</button>)}</div></div>
   <div className="two"><label className="fld">Amount (₱)<input type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={e=>{setAmount(e.target.value);if(!total)setTotal(e.target.value)}} placeholder="Optional"/></label><label className="fld">Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
   <label className="fld">What was it?<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional description"/></label>
   <label className="fld">Category<select value={category} onChange={e=>setCategory(e.target.value)}>{[...new Set([...(data.categories||[]),...(data.customCategories||[]),'Others'])].map(item=><option key={item} value={item}>{item}</option>)}</select></label>
   <label className="add-install-toggle"><input type="checkbox" checked={install} onChange={e=>setInstall(e.target.checked)}/><span><b>Installment purchase</b><small>Track the repayment schedule separately from regular purchases.</small></span></label>
   {install&&<><div className="two"><label className="fld">Total amount (₱)<input type="number" min="0" value={total} onChange={e=>setTotal(e.target.value)} placeholder="Full purchase amount"/></label><label className="fld">Duration<select value={term} onChange={e=>setTerm(Number(e.target.value))}>{TERMS.map(value=><option key={value} value={value}>{value} months</option>)}</select></label></div><label className="fld">Flat annual interest rate (%)<input type="number" min="0" step="0.01" value={rate} onChange={e=>setRate(e.target.value)}/></label><div className="glass pad col"><span className="sub">Estimated monthly installment</span><b style={{fontSize:22}}>{formatPHP(monthly)}</b><span className="sub">Total repayment: {formatPHP(totalPayable)}</span></div></>}
   {error&&<p className="login-error" role="alert">{error}</p>}
   <button className="btn" type="button" onClick={save}>Save {install?'installment plan':'purchase'}</button><button className="btn g" type="button" onClick={()=>navigate(-1)}>Cancel</button>
  </section>}
 </main>;
}
