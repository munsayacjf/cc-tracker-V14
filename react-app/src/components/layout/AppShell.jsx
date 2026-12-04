import { NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, BarChart3, CreditCard, Plus, UserRound } from 'lucide-react';

const items=[
 {to:'/dashboard',label:'Home',Icon:CalendarDays},
 {to:'/analytics',label:'Analytics',Icon:BarChart3},
 {to:'/dashboard',label:'Add',Icon:Plus,primary:true},
 {to:'/cards',label:'Cards',Icon:CreditCard},
 {to:'/profile',label:'Profile',Icon:UserRound},
];
export default function AppShell(){
 return <>
  <Outlet />
  <nav className="tabs glass" aria-label="Main navigation">
   {items.map(({to,label,Icon,primary})=><NavLink key={label} to={to} aria-label={label} className={({isActive})=>[primary?'plus':'',isActive&&!primary?'on':''].join(' ')}><Icon size={22}/>{!primary&&<span>{label}</span>}</NavLink>)}
  </nav>
 </>;
}
