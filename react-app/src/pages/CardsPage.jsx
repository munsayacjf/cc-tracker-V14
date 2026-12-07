import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, CreditCard, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTracker } from '../context/TrackerProvider.jsx';
import { formatPHP,upcomingPayments,parseDate,monthKey } from '../services/trackerModel.js';

const COLORS=['#007aff','#34c759','#ff9500','#ff3b30','#af52de','#5ac8fa','#ff2d55','#8e8e93'];
const DESIGNS=[7,8,9,10,11];
const ASSET_BASE=import.meta.env.BASE_URL;
const blankCard=()=>({name:'',cardholder:'',cut:'',due:'',dueMode:'fixed',dueDays:25,limit:'',note:'',template:'7',customColor:'#4f46e5',color:'#007aff'});
function CardArtwork({card}){
 const blank=card.template==='blank';
 return <div className="react-card-art" style={blank?{'--card-custom-color':card.customColor||card.color}:{}}>
  {blank?<div className="react-card-blank"/>:<img src={`${ASSET_BASE}images/Custom%20Cards/Custom%20Cards%20Design ${card.template||7}.svg`} alt="" />}
  <div className="react-card-name">{card.name}</div>
  <div className="react-card-meta">{card.cardholder||'Cardholder'} · Cutoff {card.cut} · {card.dueMode==='after_statement'?'Due '+(card.dueDays||25)+' days after statement':'Due '+card.due}</div>
 </div>;
}
export default function CardsPage(){
 const navigate=useNavigate();
 const {data,updateData}=useTracker();
 const [editing,setEditing]=useState(null);
 const [expanded,setExpanded]=useState({});
 const [confirmDelete,setConfirmDelete]=useState(null);
 const [activeIndex,setActiveIndex]=useState(0);
 const [insightMonth,setInsightMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const deckRef=useRef(null);
 const gestureRef=useRef(null);
 const cards=data.cards||[];
 const selectedCard=cards[Math.min(activeIndex,Math.max(0,cards.length-1))];
 const cardPurchases=useMemo(()=>{
  if(!selectedCard)return [];
  const combined=[...(data.buys||[]),...(data.archiveBuys||[])];
  const seen=new Set();
  return combined.filter(item=>item.card===selectedCard.id&&!seen.has(item.id)&&seen.add(item.id))
   .map(item=>({...item,parsedDate:parseDate(item.date)})).filter(item=>item.parsedDate);
 },[selectedCard,data.buys,data.archiveBuys]);
 const insightKey=monthKey(insightMonth);
 const insightRows=cardPurchases.filter(item=>monthKey(item.parsedDate)===insightKey);
 const insightTotal=insightRows.reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const previousMonth=new Date(insightMonth.getFullYear(),insightMonth.getMonth()-1,1);
 const previousTotal=cardPurchases.filter(item=>monthKey(item.parsedDate)===monthKey(previousMonth)).reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const categoryTotals=Object.entries(insightRows.reduce((totals,item)=>{const key=item.category||'Others';totals[key]=(totals[key]||0)+(Number(item.amt)||0);return totals;},{})).map(([name,amount])=>({name,amount})).sort((a,b)=>b.amount-a.amount);
 const trendMonths=Array.from({length:6},(_,index)=>new Date(insightMonth.getFullYear(),insightMonth.getMonth()-(5-index),1));
 const trend=trendMonths.map(date=>({date,total:cardPurchases.filter(item=>monthKey(item.parsedDate)===monthKey(date)).reduce((sum,item)=>sum+(Number(item.amt)||0),0)}));
 const trendMax=Math.max(1,...trend.map(item=>item.total));
 const monthLabel=insightMonth.toLocaleDateString('en-PH',{month:'long',year:'numeric'});
 const changePercent=previousTotal>0?((insightTotal-previousTotal)/previousTotal)*100:null;
 const totals=useMemo(()=>Object.fromEntries(cards.map(card=>[card.id,(data.buys||[]).filter(buy=>buy.card===card.id&&!buy.paid).reduce((sum,buy)=>sum+(Number(buy.amt)||0),0)])),[cards,data.buys]);
 const openNew=()=>{const used=new Set(cards.map(card=>card.color).filter(Boolean).map(color=>String(color).toLowerCase()));const nextColor=COLORS.find(color=>!used.has(color))||COLORS[cards.length%COLORS.length];setEditing({mode:'new',card:{...blankCard(),color:nextColor}})};
 const openEdit=card=>setEditing({mode:'edit',card:{...card}});
 const save=()=>{
  const card=editing?.card;if(!card)return;
  const cut=Number(card.cut),due=Number(card.due),dueDays=Number(card.dueDays);
  if(!card.name.trim()||!Number.isInteger(cut)||cut<1||cut>31)return;
  if(card.dueMode==='after_statement'?!Number.isInteger(dueDays)||dueDays<1||dueDays>60:!Number.isInteger(due)||due<1||due>31)return;
  updateData(previous=>{
   if(editing.mode==='new')return {...previous,cards:[...previous.cards,{...card,id:'c'+Date.now(),cut,due,dueDays,dueMode:card.dueMode||'fixed',limit:Math.max(0,Number(card.limit)||0)}]};
   return {...previous,cards:previous.cards.map(item=>item.id===card.id?{...card,cut,due,dueDays,dueMode:card.dueMode||'fixed',limit:Math.max(0,Number(card.limit)||0)}:item)};
  });
  setEditing(null);
 };

 const active=Math.min(activeIndex,Math.max(0,cards.length-1));
 const changeCard=step=>setActiveIndex(value=>Math.max(0,Math.min(cards.length-1,value+step)));
 const pointerDown=e=>{if(e.button!==0||cards.length<2)return;gestureRef.current={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastTime:performance.now(),velocity:0,moved:false};e.currentTarget.setPointerCapture?.(e.pointerId);};
 const pointerMove=e=>{const g=gestureRef.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dy)>Math.abs(dx)*1.25&&!g.moved){gestureRef.current=null;return;}if(Math.abs(dx)>4){const now=performance.now();g.velocity=(e.clientX-g.lastX)/Math.max(1,now-g.lastTime);g.lastX=e.clientX;g.lastTime=now;g.moved=true;deckRef.current?.classList.add('is-dragging');deckRef.current?.style.setProperty('--deck-drag',dx+'px');if(e.cancelable)e.preventDefault();}};
 const pointerUp=e=>{const g=gestureRef.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,threshold=Math.max(42,(deckRef.current?.clientWidth||300)*.16);const step=g.moved&&(Math.abs(dx)>threshold||Math.abs(g.velocity)>.48)?(dx<0?1:-1):0;gestureRef.current=null;deckRef.current?.classList.remove('is-dragging');deckRef.current?.style.removeProperty('--deck-drag');if(step)changeCard(step);};
 const remove=()=>{
  if(!confirmDelete)return;
  updateData(previous=>({...previous,cards:previous.cards.filter(card=>card.id!==confirmDelete.id),buys:previous.buys.filter(buy=>buy.card!==confirmDelete.id)}));
  setConfirmDelete(null);
 };
 return <main className="app cards-page">
  <header className="head cards-page-head"><div className="col" style={{gap:4}}><h1>My Cards</h1><span className="sub">Manage your payment methods</span></div><button className="ib cards-add-button" type="button" onClick={openNew} aria-label="Add card"><Plus size={24}/></button></header>
  <div ref={deckRef} className="v14-card-deck" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
   {cards.map((card,index)=>{const offset=index-active,depth=Math.abs(offset),side=offset>0?1:-1;const x=offset===0?0:side*(22+Math.max(0,depth-1)*13);const scale=offset===0?1:Math.max(.88,1-depth*.035);const opacity=depth>2?0:depth===2?.72:depth===1?.9:1;return <div key={card.id} className={'v14-card-deck-item '+(offset===0?'is-active':'')} style={{'--deck-x':x+'px','--deck-y':(depth*3)+'px','--deck-scale':scale,'--deck-opacity':opacity,'--deck-z':cards.length-depth}}><button className="v14-card-trigger" type="button" onClick={()=>openEdit(card)} aria-label={'Edit '+card.name}><div className="v14-portrait-card" style={card.template==='blank'?{'--card-custom-color':card.customColor||card.color||'#4f46e5'}:{}}>{card.template==='blank'?<div className="v14-card-art-blank"/>:<img className="v14-card-art" src={ASSET_BASE+'images/Custom%20Cards/Custom%20Cards%20Design '+(card.template||7)+'.svg'} alt="" draggable="false"/>}<div className="v14-card-bank">{card.name}</div><div className="v14-card-overlay"><b>{card.cardholder||'Cardholder'}</b><span>Cutoff {card.cut} · {card.dueMode==='after_statement'?'Due '+(card.dueDays||25)+' days after statement':'Due '+card.due} · Buy from {Number(card.cut)>=31?1:Number(card.cut)+1}</span></div></div></button></div>})}
  </div>
  <div className="v14-card-pagination" aria-label="Card position">{cards.map((card,index)=><button key={card.id} type="button" className={index===active?'active':''} onClick={()=>setActiveIndex(index)} aria-label={'Show '+card.name}/>)}</div>
  {cards[active]&&<section className="v14-card-financial glass"><div className="row v14-card-summary-heading"><div className="col" style={{gap:3}}><b>{cards[active].name}</b><span className="sub">Your card overview</span></div><span className="v14-card-status"><i/>Active</span></div><div className="v14-card-balance"><span className="sub">Unpaid purchases</span><strong>{formatPHP(totals[cards[active].id]||0)}</strong></div><div className="v14-card-credit"><div><span className="sub">Available credit</span><b>{Number(cards[active].limit)>0?formatPHP(Math.max(0,Number(cards[active].limit)-(totals[cards[active].id]||0))):'Not set'}</b></div><div><span className="sub">Credit limit</span><b>{Number(cards[active].limit)>0?formatPHP(cards[active].limit):'Not set'}</b></div></div>{Number(cards[active].limit)>0&&<div className="v14-card-util"><div className="row"><span className="sub">Tracked usage</span><b>{Math.min(100,(totals[cards[active].id]||0)/Number(cards[active].limit)*100).toFixed(1)}%</b></div><div className="v14-card-track"><span style={{width:Math.min(100,(totals[cards[active].id]||0)/Number(cards[active].limit)*100)+'%'}}/></div></div>}<div className="v14-card-next"><div><span className="sub">NEXT PAYMENT</span><b>{upcomingPayments(data).find(item=>item.card.id===cards[active].id)?.dueDate.toLocaleDateString('en-PH',{day:'numeric',month:'short'})||'No upcoming payments'}</b><span className="sub">{upcomingPayments(data).find(item=>item.card.id===cards[active].id)?formatPHP(upcomingPayments(data).find(item=>item.card.id===cards[active].id).amount)+' due':"You're all caught up"}</span></div></div><button type="button" className="v14-card-payments-link" onClick={()=>navigate('/payments')}>View card payments <span>→</span></button><div className="v14-card-insights"><details><summary><span><b>Card activity</b><small>Latest 4 transactions</small></span><ChevronDown size={16}/></summary><div className="v14-card-insight-content">{(data.buys||[]).filter(item=>item.card===cards[active].id).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,4).map(item=><div className="v14-card-activity" key={item.id}><span><b>{item.note||'Purchase'}</b><small>{item.date} · {item.category||'Others'}</small></span><strong>{formatPHP(item.amt)}</strong></div>)}{!(data.buys||[]).some(item=>item.card===cards[active].id)&&<small className="sub">No purchases recorded for this card yet.</small>}</div></details><details><summary><span><b>Spending insights</b><small>Monthly trends and category breakdown</small></span><ChevronDown size={16}/></summary><div className="v14-card-insight-content v15-spending-insights">
    <div className="spending-insights-month"><button type="button" onClick={()=>setInsightMonth(date=>new Date(date.getFullYear(),date.getMonth()-1,1))} aria-label="Previous month"><ChevronLeft size={18}/></button><b>{monthLabel}</b><button type="button" onClick={()=>setInsightMonth(date=>new Date(date.getFullYear(),date.getMonth()+1,1))} aria-label="Next month" disabled={monthKey(insightMonth)>=monthKey(new Date(new Date().getFullYear(),new Date().getMonth()+1,1))}><ChevronRight size={18}/></button></div>
    <div className="spending-insights-summary"><div><small>Total spending</small><strong>{formatPHP(insightTotal)}</strong></div><div><small>Previous month</small><strong>{formatPHP(previousTotal)}</strong></div></div>
    <div className="spending-insights-comparison">{changePercent===null?(insightTotal>0?'No spending recorded in the previous month.':'No spending recorded for this month yet.'):(<><span className={changePercent>0?'is-up':changePercent<0?'is-down':''}>{changePercent>0?'↑':changePercent<0?'↓':'→'} {Math.abs(changePercent).toFixed(1)}%</span> {changePercent>0?'more':changePercent<0?'less':'no change'} than the previous month</>)}</div>
    <div className="spending-insights-section"><b>Spending by category</b>{categoryTotals.length?categoryTotals.slice(0,6).map(item=><div className="spending-category-row" key={item.name}><div className="spending-category-label"><span>{item.name}</span><strong>{formatPHP(item.amount)}</strong></div><div className="spending-category-track"><i style={{width:(insightTotal?item.amount/insightTotal*100:0)+'%'}}/></div></div>):<p className="sub spending-insights-empty">No purchases recorded for {monthLabel}.</p>}</div>
    <div className="spending-insights-section"><b>Monthly spending trend</b><div className="spending-trend-chart">{trend.map(item=><div className="spending-trend-column" key={monthKey(item.date)}><div className="spending-trend-bar-wrap"><i style={{height:(item.total?Math.max(4,item.total/trendMax*100):0)+'%'}} title={formatPHP(item.total)}/></div><small>{item.date.toLocaleDateString('en-PH',{month:'short'})}</small></div>)}</div></div>
    <small className="sub spending-insights-footnote">Based on recorded purchases for {selectedCard?.name||'this card'}, including archived purchases. Installment plans are not counted as separate purchases.</small>
   </div></details></div></section>}
  {editing&&<div className="scrim react-modal-scrim" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setEditing(null)}}><section className="sheet react-card-editor" role="dialog" aria-modal="true" aria-label="Card details">
   <div className="row" style={{justifyContent:'space-between'}}><div><b style={{fontSize:20}}>{editing.mode==='new'?'Add a card':'Edit card'}</b><p className="sub">Use the same billing details saved in V14.</p></div><button className="ib card-editor-close" type="button" onClick={()=>setEditing(null)} aria-label="Close">×</button></div>
   <label className="fld">Bank / card name<input value={editing.card.name} onChange={e=>setEditing(v=>({...v,card:{...v.card,name:e.target.value}}))} placeholder="e.g. UnionBank CC"/></label>
   <label className="fld">Cardholder name<input value={editing.card.cardholder||''} onChange={e=>setEditing(v=>({...v,card:{...v.card,cardholder:e.target.value}}))}/></label>
   <label className="fld">Statement cutoff day<input type="number" min="1" max="31" value={editing.card.cut} onChange={e=>setEditing(v=>({...v,card:{...v.card,cut:e.target.value}}))}/></label>
   <label className="fld">Billing method<select value={editing.card.dueMode||'fixed'} onChange={e=>setEditing(v=>({...v,card:{...v.card,dueMode:e.target.value}}))}><option value="fixed">Fixed due day</option><option value="after_statement">Days after statement</option></select></label>
   {editing.card.dueMode==='after_statement'?<label className="fld">Payment due<input type="number" min="1" max="60" value={editing.card.dueDays??25} onChange={e=>setEditing(v=>({...v,card:{...v.card,dueDays:e.target.value}}))} placeholder="e.g. 25"/><small className="sub">Days after your statement date</small></label>:<label className="fld">Due day<input type="number" min="1" max="31" value={editing.card.due??''} onChange={e=>setEditing(v=>({...v,card:{...v.card,due:e.target.value}}))}/></label>}
   <label className="fld">Credit limit (₱)<input type="number" min="0" value={editing.card.limit??''} onChange={e=>setEditing(v=>({...v,card:{...v.card,limit:e.target.value}}))}/></label>
   <label className="fld">Note<input value={editing.card.note||''} onChange={e=>setEditing(v=>({...v,card:{...v.card,note:e.target.value}}))}/></label>
   <div className="col"><b>Card appearance</b><div className="react-design-grid">{DESIGNS.map(design=><button key={design} type="button" className={String(editing.card.template)===String(design)?'selected':''} onClick={()=>setEditing(v=>({...v,card:{...v.card,template:String(design)}}))}><img src={`${ASSET_BASE}images/Custom%20Cards/Custom%20Cards%20Design ${design}.svg`} alt={`Design ${design}`}/></button>)}<button type="button" className={editing.card.template==='blank'?'selected':''} onClick={()=>setEditing(v=>({...v,card:{...v.card,template:'blank'}}))}><span style={{background:editing.card.customColor}}/>Custom</button></div></div>
   {editing.card.template==='blank'&&<label className="fld">Custom color<input type="color" value={editing.card.customColor||'#4f46e5'} onChange={e=>setEditing(v=>({...v,card:{...v.card,customColor:e.target.value}}))}/></label>}
   <button className="btn" type="button" onClick={save}>Save card</button><button className="btn g" type="button" onClick={()=>setEditing(null)}>Cancel</button>
   {editing.mode==='edit'&&<button className="btn d" type="button" onClick={()=>{const card=editing.card;setEditing(null);setConfirmDelete(card)}}>Delete card</button>}
  </section></div>}
  {confirmDelete&&<div className="scrim react-modal-scrim"><section className="sheet"><b>Delete {confirmDelete.name}?</b><p className="sub">This also removes active purchases linked to this card. This cannot be undone.</p><button className="btn d" onClick={remove}>Delete card</button><button className="btn g" onClick={()=>setConfirmDelete(null)}>Cancel</button></section></div>}
 </main>;
}
