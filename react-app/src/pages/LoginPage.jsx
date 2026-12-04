import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { signInWithGoogle } from '../services/auth.js';
import { useTracker } from '../context/TrackerProvider.jsx';
import LoginHero from '../components/auth/LoginHero.jsx';
import LoginIntro from '../components/auth/LoginIntro.jsx';
import GoogleSignInButton from '../components/auth/GoogleSignInButton.jsx';
import LoginLegalFooter from '../components/auth/LoginLegalFooter.jsx';
import PairDevice from '../components/auth/PairDevice.jsx';

export default function LoginPage() {
  const { authStatus, notice } = useTracker();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  useEffect(() => { if (authStatus === 'signed-out') setBusy(false); }, [authStatus]);

  if (authStatus === 'checking' || authStatus === 'loading') {
    return <main className="login-page"><div className="login-content"><p role="status">Checking your secure tracker session…</p></div></main>;
  }
  if (authStatus === 'authenticated') return <Navigate to="/dashboard" replace />;
  if (authStatus === 'pairing-required') return <main className="login-page"><PairDevice /></main>;

  async function handleGoogleSignIn() {
    setBusy(true); setError('');
    try { await signInWithGoogle(); }
    catch (err) { setError(err?.message || 'Unable to start Google sign-in. Please try again.'); setBusy(false); }
  }

  return (
    <main className="login-page">
      <section className="login-layout" aria-label="Sign in to Card Calendar">
        <LoginHero />
        <div className="login-content">
          <LoginIntro />
          <div className="login-actions"><GoogleSignInButton busy={busy} disabled={!ready || busy} onClick={handleGoogleSignIn} /></div>
          {!ready && <p className="login-warning" role="status">Supabase is not configured. Check the environment variables in react-app/.env.</p>}
          {notice && <p className="login-warning" role="status">{notice}</p>}
          {error && <p className="login-error" role="alert">{error}</p>}
          <LoginLegalFooter />
        </div>
      </section>
    </main>
  );
}
