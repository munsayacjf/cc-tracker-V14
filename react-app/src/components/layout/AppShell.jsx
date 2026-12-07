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
 const {authStatus}=useTracker();
 const location=useLocation();
 if(authStatus==='checking'||authStatus==='loading')return <main className="app"><p role="status">Opening your encrypted tracker…</p></main>;
 if(authStatus!=='authenticated')return <Navigate to="/" replace />;
 return <>
  <Outlet />
  <nav className="tabs glass" aria-label="Main navigation">
   {items.map(({to,label,Icon,primary})=><NavLink key={label} to={to} state={primary?{backgroundLocation:location}:undefined} aria-label={label} className={({isActive})=>[primary?'plus':'',isActive&&!primary?'on':''].join(' ')}><Icon size={22}/>{!primary&&<span>{label}</span>}</NavLink>)}
  </nav>
 </>;
}
