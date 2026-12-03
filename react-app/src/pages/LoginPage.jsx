import { useState } from 'react';
import { signInWithGoogle } from '../services/auth.js';
import LoginHero from '../components/auth/LoginHero.jsx';
import LoginIntro from '../components/auth/LoginIntro.jsx';
import GoogleSignInButton from '../components/auth/GoogleSignInButton.jsx';
import LoginLegalFooter from '../components/auth/LoginLegalFooter.jsx';

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  async function handleGoogleSignIn() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err?.message || 'Unable to start Google sign-in. Please try again.');
      setBusy(false);
    }
  }

  return (
    <main className="login-background flex min-h-screen items-center justify-center p-4 sm:p-8">
      <section className="login-card grid w-full max-w-[1040px] overflow-hidden rounded-[30px]">
        <LoginHero />
        <div className="login-content flex flex-col justify-center px-7 py-10 sm:px-12 lg:px-16">
          <LoginIntro />
          <GoogleSignInButton busy={busy} disabled={!ready} onClick={handleGoogleSignIn} />
          {!ready && <p className="login-warning" role="status">Supabase is not configured. Check the environment variables in react-app/.env.</p>}
          {error && <p className="login-error" role="alert">{error}</p>}
          <LoginLegalFooter />
        </div>
      </section>
      <p className="login-copyright">CARD CALENDAR <span>·</span> YOUR CARDS, IN ONE PLACE</p>
    </main>
  );
}
