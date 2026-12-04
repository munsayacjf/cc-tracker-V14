import { Link } from 'react-router-dom';
import { useTracker } from '../../context/TrackerProvider.jsx';
import { upcomingPaymentsTotal,upcomingPaymentsCurrentMonthCount,formatPHP } from '../../services/trackerModel.js';
export default function DueThisMonth({selectedCard}){
 const {data}=useTracker();const card=selectedCard==='all'?null:selectedCard;const count=upcomingPaymentsCurrentMonthCount(data,new Date(),card);const total=upcomingPaymentsTotal(data,new Date(),card);
 const month=new Date().toLocaleDateString('en-PH',{month:'long',year:'numeric'});
 return <section className="spending-hero bills-summary"><div className="spending-hero-top"><span>{card?data.cards.find(item=>item.id===card)?.name+' · ':''}{month}</span><span className="spending-live-dot"/></div><span className="spending-label">Due this month</span><strong className="spending-total">{formatPHP(total)}</strong><div className="spending-meta"><span className="spending-meta-pill">{count} card{count===1?'':'s'} due this month</span><span>Due dates vary by card</span></div><Link className="bills-summary-manage" to="/payments"><span><b>Manage bills</b><small>View statements and mark purchases paid</small></span><span className="bills-summary-manage-link">View payments →</span></Link></section>;
}
