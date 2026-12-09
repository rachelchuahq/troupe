import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { useTroupe } from '../context/TroupeContext';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeTrip, signInDemo, showToast } = useTroupe();
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [step, setStep] = useState<1 | 2>(1);
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [isLoginMode, setIsLoginMode] = useState(false);

  const handleSendCode = (e: React.FormEvent) => {
    e.preventDefault();
    setStep(2);
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    signInDemo(contact || (method === 'phone' ? '+1 (555) 234-5678' : 'maya@troupe.app'));
    navigate(isLoginMode ? '/trips' : '/trips/new');
  };

  const handleGoogleSignIn = async () => {
    if (!auth) {
      signInDemo('Maya Lin');
      navigate(isLoginMode ? '/trips' : '/trips/new');
      return;
    }
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      showToast('Signed in with Google');
      navigate(isLoginMode ? '/trips' : '/trips/new');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google sign-in cancelled');
    }
  };

  return (
    <div className="min-h-screen bg-surface-container-low/60 flex justify-center">
      <div className="w-full max-w-[430px] min-h-screen bg-surface text-on-surface flex flex-col justify-between px-page-margin py-2xl border-x border-outline-variant/40">
        {/* Brand Mark */}
        <header className="flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <span className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-md bg-primary text-on-primary">
              <span
                className="material-symbols-outlined text-[22px] icon-filled"
                aria-hidden="true"
              >
                explore
              </span>
            </span>
            <span className="font-headline text-headline-md text-on-surface">Troupe</span>
          </div>
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
            Step {step} of 2
          </span>
        </header>

        {/* Centered Auth Card */}
        <main className="flex-1 flex flex-col justify-center py-2xl">
          <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-xl">
            <div className="flex flex-col gap-sm">
              <h1 className="font-headline text-display-lg-mobile text-on-surface text-balance">
                {isLoginMode ? 'Welcome back' : 'Join your trip'}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Plan together, track who has paid, and keep every travel detail in one place.
              </p>
            </div>

            {step === 1 ? (
              <form onSubmit={handleSendCode} className="flex flex-col gap-lg">
                <div
                  role="tablist"
                  aria-label="Sign up method"
                  className="grid grid-cols-2 gap-xs p-xs rounded-md bg-surface-container-low border border-outline-variant"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === 'email'}
                    onClick={() => {
                      setMethod('email');
                      setContact('');
                    }}
                    className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                      method === 'email'
                        ? 'bg-surface-container-lowest text-on-surface'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === 'phone'}
                    onClick={() => {
                      setMethod('phone');
                      setContact('');
                    }}
                    className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                      method === 'phone'
                        ? 'bg-surface-container-lowest text-on-surface'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Phone
                  </button>
                </div>

                <div className="flex flex-col gap-sm">
                  <label
                    htmlFor="contact-input"
                    className="font-label text-label-lg text-on-surface"
                  >
                    {method === 'phone' ? 'Phone number' : 'Email address'}
                  </label>
                  <input
                    id="contact-input"
                    type={method === 'phone' ? 'tel' : 'email'}
                    autoComplete={method === 'phone' ? 'tel' : 'email'}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder={
                      method === 'phone' ? '+1 (555) 234-5678' : 'you@example.com'
                    }
                    className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <span className="text-label-lg">Send sign-in code</span>
                </button>

                {isFirebaseConfigured && (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="w-full inline-flex items-center justify-center gap-sm min-h-[44px] px-xl py-sm rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
                  >
                    <span className="material-symbols-outlined text-[18px]">login</span>
                    <span className="text-label-lg">Continue with Google</span>
                  </button>
                )}
              </form>
            ) : (
              <form onSubmit={handleVerify} className="flex flex-col gap-lg">
                <div className="flex flex-col gap-sm">
                  <label
                    htmlFor="code-input"
                    className="font-label text-label-lg text-on-surface"
                  >
                    Enter 6-digit code
                  </label>
                  <input
                    id="code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums tracking-widest placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {method === 'phone'
                      ? 'We sent a 6-digit SMS code to your phone.'
                      : 'We sent a 6-digit code to your email.'}
                  </p>
                </div>

                <div className="flex flex-col gap-sm">
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">Verify &amp; continue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full inline-flex items-center justify-center min-h-[44px] px-xl py-sm rounded-md bg-surface-container-lowest text-primary border border-outline-variant font-label hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">Use a different contact</span>
                  </button>
                </div>
              </form>
            )}
          </article>
        </main>

        {/* Welcoming Footer */}
        <footer className="flex flex-col items-center gap-xs text-center">
          <p className="font-body text-body-sm text-on-surface-variant">
            {isLoginMode ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => setIsLoginMode((v) => !v)}
              className="font-label text-primary underline underline-offset-4"
            >
              {isLoginMode ? 'Sign up' : 'Log in'}
            </button>
          </p>
          <button
            type="button"
            onClick={() => {
              signInDemo('Maya Lin');
              navigate('/trip');
            }}
            className="font-body text-body-sm text-on-surface-variant hover:text-primary transition-colors"
          >
            Invited to{' '}
            <span className="underline underline-offset-4">
              {activeTrip.title} · {activeTrip.dateRange}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
};
