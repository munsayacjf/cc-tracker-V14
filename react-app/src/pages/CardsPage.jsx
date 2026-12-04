import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, CreditCard, ChevronDown } from 'lucide-react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP,upcomingPayments } from '../services/trackerModel.js';

const COLORS=['#007aff','#34c759','#ff9500','#ff3b30','#af52de','#5ac8fa','#ff2d55','#8e8e93'];
const DESIGNS=[7,8,9,10,11];
const blankCard=()=>({name:'',cardholder:'',cut:'',due:'',limit:'',note:'',template:'7',customColor:'#4f46e5',color:'#007aff'});
function CardArtwork({card}){
 const blank=card.template==='blank';
 return <div className="react-card-art" style={blank?{'--card-custom-color':card.customColor||card.color}:{}}>
  {blank?<div className="react-card-blank"/>:<img src={`/images/Custom%20Cards/Custom%20Cards%20Design ${card.template||7}.svg`} alt="" />}
  <div className="react-card-name">{card.name}</div>
  <div className="react-card-meta">{card.cardholder||'Cardholder'} · Cutoff {card.cut} · Due {card.due}</div>
 </div>;
}
export default function CardsPage(){
 const {data,updateData}=useTracker();
 const [editing,setEditing]=useState(null);
 const [expanded,setExpanded]=useState({});
 const [confirmDelete,setConfirmDelete]=useState(null);
 const cards=data.cards||[];
 const totals=useMemo(()=>Object.fromEntries(cards.map(card=>[card.id,(data.buys||[]).filter(buy=>buy.card===card.id&&!buy.paid).reduce((sum,buy)=>sum+(Number(buy.amt)||0),0)])),[cards,data.buys]);
 const openNew=()=>setEditing({mode:'new',card:blankCard()});
 const openEdit=card=>setEditing({mode:'edit',card:{...card}});
 const save=()=>{
  const card=editing?.card;if(!card)return;
  const cut=Number(card.cut),due=Number(card.due);
  if(!card.name.trim()||!Number.isInteger(cut)||cut<1||cut>31||!Number.isInteger(due)||due<1||due>31)return;
  updateData(previous=>{
   if(editing.mode==='new')return {...previous,cards:[...previous.cards,{...card,id:'c'+Date.now(),cut,due,limit:Math.max(0,Number(card.limit)||0)}]};
   return {...previous,cards:previous.cards.map(item=>item.id===card.id?{...card,cut,due,limit:Math.max(0,Number(card.limit)||0)}:item)};
  });
  setEditing(null);
 };
 const remove=()=>{
  if(!confirmDelete)return;
  updateData(previous=>({...previous,cards:previous.cards.filter(card=>card.id!==confirmDelete.id),buys:previous.buys.filter(buy=>buy.card!==confirmDelete.id)}));
  setConfirmDelete(null);
 };
 return <main className="app cards-page">
  <header className="head"><div className="col" style={{gap:4}}><span className="sub">Manage your payment methods</span><h1>My Cards</h1></div><button className="btn" type="button" onClick={openNew}><Plus size={17}/> Add card</button></header>
  <section className="glass pad col"><div className="row" style={{justifyContent:'space-between'}}><b>{cards.length} saved cards</b><span className="sub">V14 card records</span></div>
   {!cards.length&&<div className="empty">No cards yet. Add your first credit card to start tracking billing cycles.</div>}
   {cards.map(card=><article className="react-card-item" key={card.id}>
    <button className="react-card-preview-button" type="button" onClick={()=>setExpanded(current=>({...current,[card.id]:!current[card.id]}))} aria-expanded={!!expanded[card.id]}><CardArtwork card={card}/><div className="react-card-summary"><span><b>{card.name}</b><small>Cutoff {card.cut} · Payment due {card.due}</small></span><ChevronDown size={17}/></div></button>
    <div className="react-card-metrics"><div><small>Unpaid purchases</small><b>{formatPHP(totals[card.id]||0)}</b></div><div><small>Credit limit</small><b>{Number(card.limit)>0?formatPHP(card.limit):'Not set'}</b></div><div><small>Available credit</small><b>{Number(card.limit)>0?formatPHP(Math.max(0,Number(card.limit)-(totals[card.id]||0))):'—'}</b></div></div>
    {expanded[card.id]&&<div className="react-card-expanded">
     <div className="react-card-next-payment"><small>NEXT PAYMENT</small><b>{upcomingPayments(data).find(item=>item.card.id===card.id)?upcomingPayments(data).find(item=>item.card.id===card.id).dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short',year:'numeric'}):'No upcoming payments'}</b><span>{upcomingPayments(data).find(item=>item.card.id===card.id)?formatPHP(upcomingPayments(data).find(item=>item.card.id===card.id).amount)+' due':'You are all caught up'}</span></div>
     <div className="react-card-insights"><b>Card activity</b>{[...(data.buys||[]),...(data.archiveBuys||[])].filter(item=>item.card===card.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5).map(item=><div className="react-card-activity" key={item.id}><span><b>{item.note||'Purchase'}</b><small>{item.date} · {item.category||'Others'} · {(item.paid||(data.archiveBuys||[]).some(x=>x.id===item.id))?'Paid':'Unpaid'}</small></span><strong>{formatPHP(item.amt)}</strong></div>)}{![...(data.buys||[]),...(data.archiveBuys||[])].some(item=>item.card===card.id)&&<small className="sub">No purchases recorded for this card yet.</small>}</div>
     <div className="react-card-actions"><button type="button" className="btn g" onClick={()=>openEdit(card)}><Pencil size={15}/> Edit details</button><button type="button" className="btn g" onClick={()=>setConfirmDelete(card)}><Trash2 size={15}/> Delete card</button></div>
    </div>}
   </article>)}
  </section>
  {editing&&<div className="scrim react-modal-scrim" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setEditing(null)}}><section className="sheet react-card-editor" role="dialog" aria-modal="true" aria-label="Card details">
   <div className="row" style={{justifyContent:'space-between'}}><div><b style={{fontSize:20}}>{editing.mode==='new'?'Add a card':'Edit card'}</b><p className="sub">Use the same billing details saved in V14.</p></div><button className="ib" onClick={()=>setEditing(null)} aria-label="Close">×</button></div>
   <label className="fld">Bank / card name<input value={editing.card.name} onChange={e=>setEditing(v=>({...v,card:{...v.card,name:e.target.value}}))} placeholder="e.g. UnionBank CC"/></label>
   <label className="fld">Cardholder name<input value={editing.card.cardholder||''} onChange={e=>setEditing(v=>({...v,card:{...v.card,cardholder:e.target.value}}))}/></label>
   <div className="two"><label className="fld">Cutoff day<input type="number" min="1" max="31" value={editing.card.cut} onChange={e=>setEditing(v=>({...v,card:{...v.card,cut:e.target.value}}))}/></label><label className="fld">Due day<input type="number" min="1" max="31" value={editing.card.due} onChange={e=>setEditing(v=>({...v,card:{...v.card,due:e.target.value}}))}/></label></div>
   <label className="fld">Credit limit (₱)<input type="number" min="0" value={editing.card.limit??''} onChange={e=>setEditing(v=>({...v,card:{...v.card,limit:e.target.value}}))}/></label>
   <label className="fld">Note<input value={editing.card.note||''} onChange={e=>setEditing(v=>({...v,card:{...v.card,note:e.target.value}}))}/></label>
   <div className="col"><b>Card appearance</b><div className="react-design-grid">{DESIGNS.map(design=><button key={design} type="button" className={String(editing.card.template)===String(design)?'selected':''} onClick={()=>setEditing(v=>({...v,card:{...v.card,template:String(design)}}))}><img src={`/images/Custom%20Cards/Custom%20Cards%20Design ${design}.svg`} alt={`Design ${design}`}/></button>)}<button type="button" className={editing.card.template==='blank'?'selected':''} onClick={()=>setEditing(v=>({...v,card:{...v.card,template:'blank'}}))}><span style={{background:editing.card.customColor}}/>Custom</button></div></div>
   {editing.card.template==='blank'&&<label className="fld">Custom color<input type="color" value={editing.card.customColor||'#4f46e5'} onChange={e=>setEditing(v=>({...v,card:{...v.card,customColor:e.target.value}}))}/></label>}
   <div className="col"><b>Accent color</b><div className="react-color-row">{COLORS.map(color=><button key={color} type="button" aria-label={color} style={{background:color}} className={editing.card.color===color?'selected':''} onClick={()=>setEditing(v=>({...v,card:{...v.card,color}}))}/>)}</div></div>
   <button className="btn" type="button" onClick={save}>Save card</button><button className="btn g" type="button" onClick={()=>setEditing(null)}>Cancel</button>
  </section></div>}
  {confirmDelete&&<div className="scrim react-modal-scrim"><section className="sheet"><b>Delete {confirmDelete.name}?</b><p className="sub">This also removes active purchases linked to this card. This cannot be undone.</p><button className="btn d" onClick={remove}>Delete card</button><button className="btn g" onClick={()=>setConfirmDelete(null)}>Cancel</button></section></div>}
 </main>;
}
