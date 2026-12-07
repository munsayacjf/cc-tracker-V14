import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, BarChart3, CreditCard, Plus, UserRound } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const items=[
 {to:'/dashboard',label:'Calendar',Icon:CalendarDays},
 {to:'/analytics',label:'Analytics',Icon:BarChart3},
 {to:'/add',label:'Add',Icon:Plus,primary:true},
 {to:'/cards',label:'Cards',Icon:CreditCard},
 {to:'/profile',label:'Profile',Icon:UserRound},
];
export default function AppShell(){
 const {authStatus,syncStatus,notice,recoverFromCloud,isRecovering}=useTracker();
 const location=useLocation();
 if(authStatus==='checking'||authStatus==='loading')return <main className="app"><p role="status">Opening your encrypted tracker…</p></main>;
 if(authStatus!=='authenticated')return <Navigate to="/" replace />;
 return <>
  <Outlet />
  {(syncStatus === 'error' || isRecovering) && <div role="alert" style={{ position:'fixed', zIndex:120, top:'max(12px, env(safe-area-inset-top))', left:12, right:12, display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, padding:'12px 14px', borderRadius:16, background:'var(--surface, #fff)', border:'1px solid var(--border, #ddd)', boxShadow:'0 8px 28px rgba(0,0,0,.12)' }}>
    <span style={{ fontSize:13, lineHeight:1.35 }}>{isRecovering ? 'Reloading cloud…' : (notice || 'Sync issue · No phone changes? Reload the latest cloud copy.')}</span>
    <button type="button" disabled={isRecovering} onClick={recoverFromCloud} style={{ flexShrink:0, border:0, borderRadius:10, padding:'9px 12px', fontWeight:600, background:'var(--accent, #222)', color:'#fff' }}>{isRecovering ? 'Loading…' : 'Reload cloud'}</button>
  </div>}
  <nav className="tabs glass" aria-label="Main navigation">
   {items.map(({to,label,Icon,primary})=><NavLink key={label} to={to} state={primary?{backgroundLocation:location}:undefined} aria-label={label} className={({isActive})=>[primary?'plus':'',isActive&&!primary?'on':''].join(' ')}><Icon size={22}/>{!primary&&<span>{label}</span>}</NavLink>)}
  </nav>
 </>;
}
