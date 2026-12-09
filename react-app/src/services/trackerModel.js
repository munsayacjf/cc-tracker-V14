export const DEFAULT_CATEGORIES = ['Food & Dining','Shopping','Transportation','Bills & Utilities','Electronics','Health','Lifestyle','Travel','Installment','Others'];
export const DEFAULT_ALLOCATION_CATEGORIES = ['Savings','Buffer','Emergency Fund'];
const isAllocationCategory = name => /^(savings?|buffer|emergency fund|investment(s)?|sinking fund|rainy day fund)$/i.test(String(name||'').trim());
export const DEFAULT_CARDS = [
 {id:'rcbc',name:'RCBC CC',cut:3,due:1,color:'#007aff',note:''},
 {id:'maya',name:'Maya Black CC',cut:16,due:7,color:'#34c759',note:''},
 {id:'mari',name:'MariBank CC',cut:15,due:7,color:'#af52de',note:''},
 {id:'ub',name:'UnionBank CC',cut:7,due:23,color:'#ff9500',note:'Cutoff around 6th–7th, not yet verified'},
 {id:'spay',name:'Shopee SPayLater',cut:24,due:5,color:'#ff3b30',note:'Billing cycle 25th–24th'},
];
export const emptyTracker = () => ({
 cards: [], buys:[], inst:[], archiveBuys:[], archiveInst:[],
 reconciliations:[], categories:[...DEFAULT_CATEGORIES], customCategories:[], allocationCategories:[...DEFAULT_ALLOCATION_CATEGORIES], cashAllocations:[], monthlyAllocationTargets:{},
 recurringExpenses:[], savingsGoals:[], monthlyCategoryBudgets:{}, monthlyIncome:0, name:'',
});
export function normalizeTracker(data={}) {
 const calendarPalette=['#007aff','#34c759','#ff9500','#ff3b30','#af52de','#5ac8fa','#ff2d55','#8e8e93'];
 const usedCalendarColors=new Set();
 const normalizedCards=(Array.isArray(data.cards)?data.cards:[]).map((card,index)=>{
  let color=card.color;
  if(!color||usedCalendarColors.has(String(color).toLowerCase()))color=calendarPalette.find(candidate=>!usedCalendarColors.has(candidate))||calendarPalette[index%calendarPalette.length];
  usedCalendarColors.add(String(color).toLowerCase());
  return {...card,color,template:card.template||'7',customColor:card.customColor||null,cardholder:card.cardholder||''};
 });
 const buys=Array.isArray(data.buys)?data.buys:[];
 const archiveBuys=Array.isArray(data.archiveBuys)?[...data.archiveBuys]:[];
 const archivedIds=new Set(archiveBuys.map(item=>item.id));
 const legacyPaid=buys.filter(item=>item.paid).map(item=>({...item,archivedAt:item.archivedAt||item.paidAt||new Date().toISOString()}));
 archiveBuys.push(...legacyPaid.filter(item=>!archivedIds.has(item.id)));
 return {
  cards:normalizedCards,
  buys:buys.filter(item=>!item.paid),inst:Array.isArray(data.inst)?data.inst:[],archiveBuys,
  archiveInst:Array.isArray(data.archiveInst)?data.archiveInst:[],
  reconciliations:Array.isArray(data.reconciliations)?data.reconciliations:[],
  categories:(Array.isArray(data.categories)?data.categories:DEFAULT_CATEGORIES).filter(name=>!isAllocationCategory(name)),
  customCategories:(Array.isArray(data.customCategories)?data.customCategories:[]).filter(name=>!isAllocationCategory(name)),
  allocationCategories:[...new Set([...(Array.isArray(data.allocationCategories)?data.allocationCategories:[]),...(Array.isArray(data.categories)?data.categories.filter(isAllocationCategory):[]),...(Array.isArray(data.customCategories)?data.customCategories.filter(isAllocationCategory):[]),...DEFAULT_ALLOCATION_CATEGORIES])],
  recurringExpenses:Array.isArray(data.recurringExpenses)?data.recurringExpenses:[],
  archiveRecurringExpenses:Array.isArray(data.archiveRecurringExpenses)?data.archiveRecurringExpenses:[],
  savingsGoals:Array.isArray(data.savingsGoals)?data.savingsGoals:[],
  cashAllocations:Array.isArray(data.cashAllocations)?data.cashAllocations:[],
  monthlyAllocationTargets:data.monthlyAllocationTargets&&typeof data.monthlyAllocationTargets==='object'&&!Array.isArray(data.monthlyAllocationTargets)?data.monthlyAllocationTargets:{},
  monthlyCategoryBudgets:data.monthlyCategoryBudgets&&typeof data.monthlyCategoryBudgets==='object'&&!Array.isArray(data.monthlyCategoryBudgets)?data.monthlyCategoryBudgets:{},
  monthlyIncome:Number(data.monthlyIncome)||0,name:data.name||'',
 };
}
export const parseDate = value => {
 if(value instanceof Date)return new Date(value.getFullYear(),value.getMonth(),value.getDate());
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const [y,m,d]=value.split('-').map(Number);const date=new Date(y,m-1,d);
 return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d?date:null;
};
export const toISODate = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
export const monthKey = date => toISODate(new Date(date.getFullYear(),date.getMonth(),1)).slice(0,7);
export const addMonthsClamped = (date,months,day=date.getDate()) => {
 const first=new Date(date.getFullYear(),date.getMonth()+months,1);
 return new Date(first.getFullYear(),first.getMonth(),Math.min(day,new Date(first.getFullYear(),first.getMonth()+1,0).getDate()));
};
export const dueForStatement = (card, statement) => {
 const base = new Date(statement.getFullYear(), statement.getMonth(), statement.getDate());
 if (card.dueMode === 'after_statement') {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.max(0, Number(card.dueDays) || 0));
 }
 return addMonthsClamped(base, Number(card.due)>Number(card.cut)?0:1, Number(card.due));
};
export const statementFor = (card,date) => {
 const day=new Date(date.getFullYear(),date.getMonth(),date.getDate());
 let statement=new Date(day.getFullYear(),day.getMonth(),Math.min(Number(card.cut),new Date(day.getFullYear(),day.getMonth()+1,0).getDate()));
 if(statement<day)statement=addMonthsClamped(day,1,Number(card.cut));
 return {statement,due:dueForStatement(card,statement)};
};
export const installmentSchedule = plan => {
 const start=parseDate(plan.date);if(!start)return [];
 return Array.from({length:Math.max(0,Number(plan.term)||0)},(_,index)=>new Date(start.getFullYear(),start.getMonth()+index,1));
};
export const installmentMonthlyAmount = plan => Number(plan.monthly)||((Number(plan.totalPayable)||Number(plan.total)||0)/Math.max(1,Number(plan.term)||1));
export const dashboardMetrics = (data,selectedMonth=new Date()) => {
 const key=monthKey(selectedMonth),cards=data.cards||[];
 const cardIds=new Set(cards.map(card=>card.id));
 const purchases=(data.buys||[]).filter(item=>cardIds.has(item.card)&&item.date?.slice(0,7)===key);
 const archived=(data.archiveBuys||[]).filter(item=>cardIds.has(item.card)&&item.date?.slice(0,7)===key);
 const installmentPaid=(data.inst||[]).flatMap(plan=>installmentSchedule(plan).map((date,index)=>({plan,date,index})))
  .filter(row=>row.plan.paidMonths?.[row.index]&&monthKey(row.date)===key)
  .reduce((sum,row)=>sum+installmentMonthlyAmount(row.plan),0);
 const purchaseTotal=[...purchases,...archived].reduce((sum,item)=>sum+(Number(item.amt)||0),0);
 const dueTotal=upcomingPayments(data,new Date(selectedMonth.getFullYear(),selectedMonth.getMonth(),1)).filter(item=>monthKey(item.dueDate)===key).reduce((sum,item)=>sum+item.amount,0);
 return {purchaseTotal,installmentPaid,totalSpending:purchaseTotal+installmentPaid,dueTotal,purchaseCount:purchases.length+archived.length};
};
export function upcomingPayments(data,fromDate=new Date(),selectedCard=null) {
 const activePurchases=(data.buys||[]).filter(item=>!item.paid);
 return (data.cards||[]).filter(card=>!selectedCard||card.id===selectedCard).flatMap(card=>{
  const entries=[];
  // Assign every unpaid purchase to the statement cycle containing its purchase date.
  // This preserves payments due from a previous statement even after the next cycle begins.
  const purchaseGroups=new Map();
  activePurchases.filter(item=>item.card===card.id).forEach(item=>{
   const date=parseDate(item.date);if(!date)return;
   const dueDate=statementFor(card,date).due;
   const key=toISODate(dueDate);
   if(!purchaseGroups.has(key))purchaseGroups.set(key,{dueDate,details:[]});
   purchaseGroups.get(key).details.push({kind:'purchase',title:item.note||'Purchase',subtitle:[item.date,item.category||'Others'].join(' · '),amount:Number(item.amt)||0,date});
  });
  purchaseGroups.forEach(group=>{
   entries.push({card,amount:group.details.reduce((sum,item)=>sum+item.amount,0),dueDate:group.dueDate,purchaseCount:group.details.length,installmentCount:0,details:group.details,type:'purchase'});
  });
  (data.inst||[]).filter(plan=>plan.card===card.id).forEach(plan=>{
   const schedule=installmentSchedule(plan),paid=Array.isArray(plan.paidMonths)?plan.paidMonths:[];
   const monthly=installmentMonthlyAmount(plan);if(!(monthly>0))return;
   schedule.forEach((installmentDate,index)=>{
    if(paid[index])return;
    const due=statementFor(card,installmentDate).due;
    const detail={kind:'installment',title:plan.note||'Installment plan',subtitle:installmentDate.toLocaleDateString('en-PH',{month:'short',year:'numeric'})+' · Monthly installment',amount:monthly,date:installmentDate};
    const existing=entries.find(entry=>entry.dueDate.getTime()===due.getTime());
    if(existing){existing.amount+=monthly;existing.installmentCount++;existing.details.push(detail);}
    else entries.push({card,amount:monthly,dueDate:due,purchaseCount:0,installmentCount:1,details:[detail],type:'installment'});
   });
  });
  return entries;
 }).sort((a,b)=>a.dueDate-b.dueDate);
}
export function calendarEvents(data,month) {
 const year=month.getFullYear(),m=month.getMonth(),events={};
 const add=(date,event)=>{const key=toISODate(date);events[key]??=[];events[key].push(event);};
 (data.cards||[]).forEach(card=>{
  const cut=Number(card.cut);
  for(let offset=-2;offset<=1;offset++){
   const statement=addMonthsClamped(new Date(year,m,1),offset,cut);
   if(statement.getMonth()===m)add(statement,{type:'statement',card});
   const dueDate=dueForStatement(card,statement);
   if(dueDate.getFullYear()===year&&dueDate.getMonth()===m)add(dueDate,{type:'due',card});
  }
 });
 [...(data.buys||[]),...(data.archiveBuys||[])].forEach(item=>{
  const date=parseDate(item.date);if(date&&date.getFullYear()===year&&date.getMonth()===m&&(data.cards||[]).some(card=>card.id===item.card))add(date,{type:'purchase',purchase:item,card:data.cards.find(card=>card.id===item.card)});
 });
 return events;
}
export const formatPHP = value => '₱'+Number(value||0).toLocaleString('en-PH',{maximumFractionDigits:2});

export function upcomingPaymentsForMonth(entries, offset=0, fromDate=new Date()) {
 const start=new Date(fromDate.getFullYear(),fromDate.getMonth()+offset,1);
 const end=new Date(fromDate.getFullYear(),fromDate.getMonth()+offset+1,1);
 return entries.filter(item=>item.dueDate>=start&&item.dueDate<end);
}
export function upcomingPaymentsTotal(data, fromDate=new Date(), selectedCard=null) {
 return upcomingPaymentsForMonth(upcomingPayments(data,fromDate,selectedCard),0,fromDate).reduce((sum,item)=>sum+(Number(item.amount)||0),0);
}
export function upcomingPaymentsCurrentMonthCount(data, fromDate=new Date(), selectedCard=null) {
 return new Set(upcomingPaymentsForMonth(upcomingPayments(data,fromDate,selectedCard),0,fromDate).map(item=>item.card.id)).size;
}

export function addMonthsToDate(dateString, months) {
 const date=parseDate(dateString);if(!date)return dateString;
 const next=new Date(date.getFullYear(),date.getMonth()+months,1);
 return toISODate(new Date(next.getFullYear(),next.getMonth(),Math.min(date.getDate(),new Date(next.getFullYear(),next.getMonth()+1,0).getDate())));
}
export function recurringMonthlyAmount(item) {
 const amount=Number(item.amount)||0;
 if(item.frequency==='weekly')return amount*52/12;
 if(item.frequency==='quarterly')return amount/3;
 if(item.frequency==='yearly')return amount/12;
 return amount;
}
export function recurringDueItems(data,daysAhead=30,fromDate=new Date()) {
 const start=new Date(fromDate.getFullYear(),fromDate.getMonth(),fromDate.getDate());
 const end=new Date(start);end.setDate(end.getDate()+daysAhead);
 return (data.recurringExpenses||[]).filter(item=>item.active!==false&&item.nextDate)
  .filter(item=>{const due=parseDate(item.nextDate);return due&&due>=start&&due<=end;})
  .sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
}
