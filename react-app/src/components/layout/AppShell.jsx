import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, BarChart3, CreditCard, Plus, UserRound } from 'lucide-react';
import { useTracker } from '../../context/TrackerProvider.jsx';

const items=[
 {to:'/dashboard',label:'Home',Icon:CalendarDays},
 {to:'/analytics',label:'Analytics',Icon:BarChart3},
 {to:'/dashboard',label:'Add',Icon:Plus,primary:true},
 {to:'/cards',label:'Cards',Icon:CreditCard},
 {to:'/profile',label:'Profile',Icon:UserRound},
];
export default function AppShell(){
 const {authStatus}=useTracker();
 if(authStatus==='checking'||authStatus==='loading')return <main className="app"><p role="status">Opening your encrypted tracker…</p></main>;
 if(authStatus!=='authenticated')return <Navigate to="/" replace />;
 return <>
  <Outlet />
  <nav className="tabs glass" aria-label="Main navigation">
   {items.map(({to,label,Icon,primary})=><NavLink key={label} to={to} aria-label={label} className={({isActive})=>[primary?'plus':'',isActive&&!primary?'on':''].join(' ')}><Icon size={22}/>{!primary&&<span>{label}</span>}</NavLink>)}
  </nav>
 </>;
}
