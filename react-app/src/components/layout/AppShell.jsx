import { CalendarDays, BarChart3, CreditCard, Plus, UserRound } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

const items = [
  { to: '/dashboard', label: 'Calendar', Icon: CalendarDays },
  { to: '/analytics', label: 'Analytics', Icon: BarChart3 },
  { to: '/dashboard', label: 'Add', Icon: Plus, primary: true },
  { to: '/cards', label: 'Cards', Icon: CreditCard },
  { to: '/profile', label: 'Profile', Icon: UserRound },
];

export default function AppShell() {
  return (
    <main className="app-background min-h-screen pb-28">
      <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6"><Outlet /></div>
      <nav className="bottom-nav fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-3xl items-center justify-around rounded-[28px] p-2 shadow-xl">
        {items.map(({ to, label, Icon, primary }) => (
          <NavLink key={label} to={to} aria-label={label} className={({ isActive }) => ['nav-item', primary ? 'nav-primary' : '', isActive && !primary ? 'nav-active' : ''].join(' ')}>
            <Icon size={20} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </main>
  );
}
