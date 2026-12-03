import { ShieldCheck, CalendarDays, WalletCards } from 'lucide-react';

export default function LoginHero() {
  return (
    <aside className="login-hero">
      <div className="login-hero-topline"><span className="login-brand-mark"><WalletCards size={19} /></span><span>CARD CALENDAR</span></div>
      <div className="login-hero-copy">
        <p className="login-eyebrow">A clearer view of your finances</p>
        <h2>Stay ahead of<br /><span>every payment.</span></h2>
        <p className="login-hero-description">One calm space for your credit cards, billing cycles, purchases, and due dates.</p>
      </div>
      <div className="login-hero-art">
        <img src="/images/Credit%20Cards%20Hero%20Image.png" alt="Credit cards arranged together" />
      </div>
      <div className="login-hero-features">
        <span><CalendarDays size={15} /> Payment calendar</span>
        <span><ShieldCheck size={15} /> Private by design</span>
      </div>
    </aside>
  );
}
