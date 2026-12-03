import { WalletCards } from 'lucide-react';

export default function LoginIntro() {
  return (
    <header className="login-intro">
      <div className="login-mobile-mark"><WalletCards size={22} /></div>
      <p className="login-kicker">WELCOME TO CARD CALENDAR</p>
      <h1>Everything in<br className="hidden sm:block" /> its right place.</h1>
      <p className="login-subtitle">Track your credit cards, purchases, installments, bills, and payment dates—all in one place.</p>
    </header>
  );
}
