import { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { signInWithGoogle } from '../services/auth.js';

export default function LoginPage() {
  const ready = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function handleGoogleSignIn() {
    setBusy(true); setError('');
    try { await signInWithGoogle(); }
    catch (err) { setError(err?.message || 'Unable to start Google sign-in.'); setBusy(false); }
  }
  return <main className="login-background flex min-h-screen items-center justify-center p-5">
    <section className="login-panel w-full max-w-md rounded-[30px] px-7 py-10 text-center shadow-xl sm:px-10">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-950 text-white shadow-lg"><CreditCard size={38} strokeWidth={1.5} /></div>
      <h1 className="mt-8 text-3xl font-bold tracking-tight text-slate-950">The Tracker for Your Digital Life</h1>
      <p className="mt-3 text-sm leading-6 text-slate-500">Track your credit cards, purchases, installments, bills, and payment dates—all in one place.</p>
      <button type="button" onClick={handleGoogleSignIn} disabled={!ready || busy} className="mt-9 flex min-h-[55px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
        <GoogleMark />{busy ? "Connecting to Google…" : "Continue with Google"}
      </button>
      <p className="mt-5 text-xs leading-5 text-slate-400">By continuing with Google, you agree to our <a className="font-semibold text-blue-600" href="/terms.html" target="_blank" rel="noreferrer">Terms &amp; Privacy Policy</a>.</p>
      {!ready && <p className="mt-4 text-xs text-amber-700">Supabase environment variables are not configured yet.</p>}
      {error && <p role="alert" className="mt-4 text-xs text-red-600">{error}</p>}
    </section>
  </main>;
}
function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#FFC107" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.9 6-15Z"/><path fill="#FF3D00" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.3A20 20 0 0 0 24 44Z"/><path fill="#4CAF50" d="M12.8 27.8a12 12 0 0 1 0-7.6v-5.3H5.9a20 20 0 0 0 0 18.2l6.9-5.3Z"/><path fill="#1976D2" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6.1 29.5 4 24 4A20 20 0 0 0 5.9 14.9l6.9 5.3c1.6-4.7 6-8.1 11.2-8.1Z"/></svg>;
}