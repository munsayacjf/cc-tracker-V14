import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
export default function StatementCyclePurchases(){
 const [expanded,setExpanded]=useState(false);
 return <section className="glass pad col cycle-purchases-card">
  <div className="cycle-purchases-title"><div><b>Statement Cycle Purchases</b><span>All cards · Current billing cycles</span></div><strong>—</strong></div>
  <details className="cycle-purchases-details" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary><span>{expanded?'Hide statement-cycle breakdown':'View statement-cycle breakdown'}</span><ChevronDown size={16}/></summary><p className="cycle-empty">Your V14 purchase grouping and totals will be connected in the data migration.</p></details>
 </section>
}