import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { supabase } from '../lib/supabase';
import { recordSignupToGoogleSheet } from '../lib/googleSheets';
import { useTroupe } from '../context/TroupeContext';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signInDemo, joinTripByCode, createTrip, showToast } = useTroupe();
  const [step, setStep] = useState<1 | 2>(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [isLoginMode, setIsLoginMode] = useState(() => searchParams.get('mode') === 'login');
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const finishAuthSuccess = async (verifiedEmail: string, fullName?: string) => {
    signInDemo(verifiedEmail, fullName || undefined);
    const pendingTripRaw = sessionStorage.getItem('troupe_pending_trip');
    if (pendingTripRaw) {
      sessionStorage.removeItem('troupe_pending_trip');
      try {
        const pendingTrip = JSON.parse(pendingTripRaw) as {
          title: string;
          destination: string;
          startDate: string;
          endDate: string;
          totalExpected: number;
        };
        if (pendingTrip.title) {
          createTrip(pendingTrip);
          navigate('/invite');
          return;
        }
      } catch {
        // ignore invalid draft
      }
    }
    const inviteFromQuery = searchParams.get('invite');
    const pendingInvite = inviteFromQuery || sessionStorage.getItem('troupe_pending_invite');
    if (pendingInvite) {
      sessionStorage.removeItem('troupe_pending_invite');
      const joined = await joinTripByCode(pendingInvite);
      if (joined) {
        showToast(`Joined ${joined.title}`);
        navigate('/trip');
        return;
      }
    }
    const nextRoute = searchParams.get('next');
    navigate(nextRoute || '/trips');
  };

  const sendVercelOtp = async (trimmedEmail: string): Promise<'sent' | 'unavailable' | 'error'> => {
    try {
      const res = await fetch('/api/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          email: trimmedEmail,
          firstName: firstName.trim(),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return 'unavailable';
      }
      const data = (await res.json()) as { ok?: boolean; challengeToken?: string; error?: string };
      if (!res.ok || !data.ok || !data.challengeToken) {
        if (res.status === 404) return 'unavailable';
        setErrorMsg(data.error || 'Could not send verification code.');
        return 'error';
      }
      setChallengeToken(data.challengeToken);
      return 'sent';
    } catch {
      return 'unavailable';
    }
  };

  const resendSignupCode = async () => {
    setErrorMsg(null);
    const trimmed = contact.trim();
    setLoading(true);
    const otpStatus = await sendVercelOtp(trimmed);
    if (otpStatus === 'sent') {
      setLoading(false);
      setResendCooldown(60);
      showToast(`Verification code resent to ${trimmed}`);
      return;
    }
    if (otpStatus === 'error') {
      setLoading(false);
      return;
    }
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: trimmed,
    });
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setResendCooldown(60);
    showToast(`Verification code resent to ${trimmed}`);
  };

  const handleStepOneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = contact.trim();

    if (!isLoginMode && (!firstName.trim() || !lastName.trim())) {
      setErrorMsg('Please enter your first and last name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    if (isForgotMode) {
      setLoading(true);
      const otpStatus = await sendVercelOtp(trimmedEmail);
      setLoading(false);
      if (otpStatus === 'sent') {
        showToast(`Reset code sent to ${trimmedEmail}`);
        setStep(2);
        setResendCooldown(60);
      } else if (otpStatus === 'unavailable') {
        setErrorMsg('Password reset is available on the live site (troupe-mocha.vercel.app).');
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (supabase) {
      setLoading(true);
      if (isLoginMode) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        setLoading(false);
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            await supabase.auth.resend({ type: 'signup', email: trimmedEmail });
            setStep(2);
            setResendCooldown(60);
            showToast(`Please verify your email. Code sent to ${trimmedEmail}`);
            return;
          }
          setErrorMsg(error.message);
          return;
        }
        const meta = data.user?.user_metadata as Record<string, unknown> | undefined;
        const metaFirst = typeof meta?.first_name === 'string' ? meta.first_name : '';
        const metaLast = typeof meta?.last_name === 'string' ? meta.last_name : '';
        const fullName = `${metaFirst} ${metaLast}`.trim();
        showToast('Welcome back!');
        await finishAuthSuccess(data.user?.email ?? trimmedEmail, fullName || undefined);
        return;
      }

      // Sign up: send 6-digit verification code via Vercel /api/otp first
      const otpStatus = await sendVercelOtp(trimmedEmail);
      if (otpStatus === 'sent') {
        setLoading(false);
        showToast(`Verification code sent to ${trimmedEmail}`);
        setStep(2);
        setResendCooldown(60);
        return;
      }
      if (otpStatus === 'error') {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
          },
        },
      });
      setLoading(false);
      if (error) {
        setErrorMsg(error.message);
        return;
      }

      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      if (data.session) {
        void recordSignupToGoogleSheet({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: trimmedEmail,
        });
        showToast('Account created!');
        await finishAuthSuccess(data.user?.email ?? trimmedEmail, fullName);
        return;
      }

      showToast(`Verification code sent to ${trimmedEmail}`);
      setStep(2);
      setResendCooldown(60);
      return;
    }

    if (isLoginMode) {
      await finishAuthSuccess(trimmedEmail);
    } else {
      setStep(2);
      setResendCooldown(60);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedContact = contact.trim();
    const trimmedCode = code.trim();

    if (isForgotMode) {
      if (trimmedCode.length < 6) {
        setErrorMsg('Please enter the 6-digit verification code from your email.');
        return;
      }
      if (newPassword.length < 6) {
        setErrorMsg('New password must be at least 6 characters.');
        return;
      }
      setLoading(true);
      try {
        const res = await fetch('/api/otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'reset',
            email: trimmedContact,
            code: trimmedCode,
            challengeToken,
            newPassword,
          }),
        });
        const resetData = (await res.json()) as { ok?: boolean; error?: string };
        setLoading(false);
        if (!res.ok || !resetData.ok) {
          setErrorMsg(resetData.error || 'Could not reset password.');
          return;
        }
        showToast('Password updated! You can now log in.');
        setIsForgotMode(false);
        setIsLoginMode(true);
        setStep(1);
        setCode('');
        setNewPassword('');
        setPassword('');
        setChallengeToken(null);
      } catch {
        setLoading(false);
        setErrorMsg('Could not reset password. Please try again.');
      }
      return;
    }

    if (challengeToken) {
      if (trimmedCode.length < 6) {
        setErrorMsg('Please enter the 6-digit verification code from your email.');
        return;
      }
      setLoading(true);
      try {
        const res = await fetch('/api/otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'verify',
            email: trimmedContact,
            code: trimmedCode,
            challengeToken,
          }),
        });
        const verifyData = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !verifyData.ok) {
          setLoading(false);
          setErrorMsg(verifyData.error || 'Invalid or expired verification code.');
          return;
        }
      } catch {
        setLoading(false);
        setErrorMsg('Could not verify code. Please try again.');
        return;
      }

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedContact,
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
            },
          },
        });
        if (error) {
          setLoading(false);
          setErrorMsg(error.message);
          return;
        }
        const verifiedEmail = data.user?.email ?? trimmedContact;
        const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
        void recordSignupToGoogleSheet({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: verifiedEmail,
        });
        setLoading(false);
        showToast('Email verified!');
        await finishAuthSuccess(verifiedEmail, fullName || undefined);
        return;
      }

      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      void recordSignupToGoogleSheet({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: trimmedContact,
      });
      setLoading(false);
      showToast('Email verified!');
      await finishAuthSuccess(trimmedContact, fullName || undefined);
      return;
    }

    if (supabase) {
      if (trimmedCode.length < 6) {
        setErrorMsg('Please enter the verification code from your email.');
        return;
      }
      setLoading(true);
      const { data, error } = await supabase.auth.verifyOtp({
        email: trimmedContact,
        token: trimmedCode,
        type: 'signup',
      });
      setLoading(false);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      const verifiedEmail = data.user?.email ?? trimmedContact;
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      if (firstName.trim() || lastName.trim()) {
        void recordSignupToGoogleSheet({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: verifiedEmail,
        });
      }
      showToast('Email verified!');
      await finishAuthSuccess(verifiedEmail, fullName || undefined);
      return;
    }

    if (trimmedContact) {
      void recordSignupToGoogleSheet({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: trimmedContact,
      });
    }
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    await finishAuthSuccess(trimmedContact || 'maya@troupe.app', fullName || undefined);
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
            <button
              type="button"
              onClick={() => {
                if (step === 2) {
                  setErrorMsg(null);
                  setStep(1);
                } else if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate('/welcome');
                }
              }}
              aria-label="Go back"
              className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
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
          {!isLoginMode && (
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              Step {step} of 2
            </span>
          )}
        </header>

        {/* Centered Auth Card */}
        <main className="flex-1 flex flex-col justify-center py-2xl">
          <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-xl">
            <div className="flex flex-col gap-sm">
              <div
                role="tablist"
                aria-label="Account mode"
                className="grid grid-cols-2 gap-xs p-xs rounded-md bg-surface-container-low border border-outline-variant"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isLoginMode}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep(1);
                    setIsForgotMode(false);
                    setIsLoginMode(false);
                  }}
                  className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                    !isLoginMode && !isForgotMode
                      ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Sign up
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isLoginMode || isForgotMode}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep(1);
                    setIsForgotMode(false);
                    setIsLoginMode(true);
                  }}
                  className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                    isLoginMode || isForgotMode
                      ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Log in
                </button>
              </div>
              <h1 className="font-headline text-display-lg-mobile text-on-surface text-balance pt-xs">
                {isForgotMode ? 'Reset password' : isLoginMode ? 'Welcome back' : 'Join your trip'}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                {isForgotMode
                  ? 'Enter your email and we will send a 6-digit code to set a new password.'
                  : 'Plan together, track who has paid, and keep every travel detail in one place.'}
              </p>
            </div>

            {step === 1 ? (
              <form onSubmit={handleStepOneSubmit} className="flex flex-col gap-lg">
                {!isLoginMode && (
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label
                        htmlFor="first-name-input"
                        className="font-label text-label-lg text-on-surface"
                      >
                        First name
                      </label>
                      <input
                        id="first-name-input"
                        type="text"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Maya"
                        className="w-full min-h-[48px] px-md py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label
                        htmlFor="last-name-input"
                        className="font-label text-label-lg text-on-surface"
                      >
                        Last name
                      </label>
                      <input
                        id="last-name-input"
                        type="text"
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Lin"
                        className="w-full min-h-[48px] px-md py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-sm">
                  <label
                    htmlFor="contact-input"
                    className="font-label text-label-lg text-on-surface"
                  >
                    Email address
                  </label>
                  <input
                    id="contact-input"
                    type="email"
                    autoComplete="email"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                {!isForgotMode && (
                <div className="flex flex-col gap-sm">
                  <div className="flex items-center justify-between gap-sm">
                    <label
                      htmlFor="password-input"
                      className="font-label text-label-lg text-on-surface"
                    >
                      {isLoginMode ? 'Password' : 'Create password'}
                    </label>
                    {isLoginMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setStep(1);
                          setIsForgotMode(true);
                        }}
                        className="font-label text-label-sm text-primary hover:underline underline-offset-4"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full min-h-[48px] px-lg py-md pr-12 rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-sm flex items-center justify-center text-on-surface-variant hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
                )}

                {errorMsg && (
                  <p role="alert" className="font-body text-body-sm text-error bg-error/10 border border-error/20 rounded-md px-md py-sm">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] disabled:opacity-60 transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <span className="text-label-lg">
                    {loading
                      ? isForgotMode
                        ? 'Sending code...'
                        : isLoginMode
                          ? 'Signing in...'
                          : 'Creating account...'
                      : isForgotMode
                        ? 'Send reset code'
                        : isLoginMode
                          ? 'Log in'
                          : 'Create account'}
                  </span>
                </button>

                {isForgotMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setIsForgotMode(false);
                      setIsLoginMode(true);
                    }}
                    className="w-full inline-flex items-center justify-center min-h-[40px] font-label text-label-md text-primary hover:underline underline-offset-4"
                  >
                    Back to Log in
                  </button>
                )}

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
                    maxLength={8}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums tracking-widest placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                  <p className="font-body text-body-sm text-on-surface-variant">
                    We sent a verification code to {contact.trim() || 'your email'}.
                  </p>
                </div>

                {isForgotMode && (
                  <div className="flex flex-col gap-sm">
                    <label
                      htmlFor="new-password-input"
                      className="font-label text-label-lg text-on-surface"
                    >
                      New password
                    </label>
                    <input
                      id="new-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="font-body text-body-sm text-error bg-error/10 border border-error/20 rounded-md px-md py-sm">
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-col gap-sm">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] disabled:opacity-60 transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">
                      {loading
                        ? isForgotMode
                          ? 'Updating password...'
                          : 'Verifying...'
                        : isForgotMode
                          ? 'Reset password'
                          : 'Verify & continue'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => void resendSignupCode()}
                    className="w-full inline-flex items-center justify-center min-h-[44px] px-xl py-sm rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label hover:bg-surface-container-low disabled:opacity-60 transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">
                      {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setCode('');
                      setStep(1);
                    }}
                    className="w-full inline-flex items-center justify-center min-h-[44px] px-xl py-sm rounded-md bg-surface-container-lowest text-primary border border-outline-variant font-label hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">Use a different email</span>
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
              onClick={() => {
                setErrorMsg(null);
                setStep(1);
                setIsLoginMode((v) => !v);
              }}
              className="font-label text-primary underline underline-offset-4"
            >
              {isLoginMode ? 'Sign up' : 'Log in'}
            </button>
          </p>
        </footer>
      </div>
    </div>
  );
};
