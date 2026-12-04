import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Mail, Sparkles, User } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { getSupabaseClient, isClientSupabaseConfigured } from '../lib/supabaseClient';
import { cleanText, isValidEmail, validatePasswordStrength } from '../../shared/validation';

export function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'signup' }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { authUser, loginAsDemo, loginWithSupabase, pushToast } = useWorkspace();
  const [mode, setMode] = useState<'login' | 'signup'>(
    searchParams.get('mode') === 'signup' ? 'signup' : initialMode
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const supabaseEnabled = isClientSupabaseConfigured();
  const isUnconfirmedError = Boolean(error && /email not confirmed/i.test(error));

  const LOGIN_RATE_KEY = 'arm_login_rate_v1';
  const [lockRemainingSec, setLockRemainingSec] = useState<number>(() => {
    try {
      const raw = sessionStorage.getItem(LOGIN_RATE_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { lockedUntil?: number };
      return parsed.lockedUntil && parsed.lockedUntil > Date.now()
        ? Math.ceil((parsed.lockedUntil - Date.now()) / 1000)
        : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (lockRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setLockRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockRemainingSec]);

  const recordFailedAttempt = () => {
    try {
      const raw = sessionStorage.getItem(LOGIN_RATE_KEY);
      const prev = raw ? (JSON.parse(raw) as { count?: number }) : {};
      const nextCount = (prev.count || 0) + 1;
      if (nextCount >= 5) {
        const multiplier = Math.min(4, nextCount - 4);
        const cooldownMs = 30_000 * multiplier;
        const lockedUntil = Date.now() + cooldownMs;
        sessionStorage.setItem(LOGIN_RATE_KEY, JSON.stringify({ count: nextCount, lockedUntil }));
        setLockRemainingSec(Math.ceil(cooldownMs / 1000));
      } else {
        sessionStorage.setItem(LOGIN_RATE_KEY, JSON.stringify({ count: nextCount }));
      }
    } catch {
      // Ignore storage errors
    }
  };

  const clearLoginRateLimit = () => {
    try {
      sessionStorage.removeItem(LOGIN_RATE_KEY);
    } catch {
      // Ignore storage errors
    }
    setLockRemainingSec(0);
  };

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'signup' || paramMode === 'login') {
      setMode(paramMode);
    } else {
      setMode(initialMode);
    }
  }, [initialMode, searchParams]);

  useEffect(() => {
    if (authUser?.mode === 'supabase') {
      navigate('/app/dashboard', { replace: true });
    }
  }, [authUser, navigate]);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthErr =
      search.get('error_description') ||
      hash.get('error_description') ||
      search.get('error') ||
      hash.get('error');
    if (oauthErr) {
      setError(decodeURIComponent(oauthErr.replace(/\+/g, ' ')));
    }
  }, []);

  const handleGoogleAuth = async () => {
    setError(null);
    setInfoMsg(null);
    const sb = getSupabaseClient();
    if (!sb) {
      setError(
        'Supabase credentials (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are missing in .env.'
      );
      return;
    }

    setGoogleBusy(true);
    try {
      const { error: oauthErr } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/app/dashboard`,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Google sign-in failed';
      setError(
        /provider is not enabled|unsupported provider/i.test(raw)
          ? 'Google sign-in is not enabled yet in Supabase. Enable Google under Supabase Dashboard → Authentication → Providers → Google.'
          : raw
      );
      setGoogleBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    const sb = getSupabaseClient();
    if (!sb || !email.trim()) return;
    setResending(true);
    try {
      const { error: resendErr } = await sb.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth`,
        },
      });
      if (resendErr) throw resendErr;
      setInfoMsg(`Confirmation email re-sent to ${email.trim()}. Check Inbox & Spam.`);
      setError(null);
      pushToast({
        type: 'success',
        title: 'Confirmation email sent',
        description: 'Check your inbox (and spam folder) or confirm the user in Supabase Auth.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend confirmation email');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (lockRemainingSec > 0) {
      setError(`Too many failed attempts. Please wait ${lockRemainingSec}s before trying again.`);
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid work email address.');
      return;
    }

    if (mode === 'signup') {
      const cleanedName = cleanText(name, 120);
      if (cleanedName.length < 2) {
        setError('Please enter an owner or business name (at least 2 characters).');
        return;
      }
      const pwCheck = validatePasswordStrength(password);
      if (!pwCheck.valid) {
        setError(pwCheck.error || 'Password does not meet security requirements.');
        return;
      }
    }

    setBusy(true);
    try {
      const sb = getSupabaseClient();
      if (!sb) {
        throw new Error(
          'Authentication service is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
        );
      }

      if (mode === 'signup') {
        const safeName = cleanText(name, 120) || trimmedEmail.split('@')[0];
        const { data: signUpData, error: signUpErr } = await sb.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: {
              full_name: safeName,
              business_name: safeName,
            },
          },
        });
        if (signUpErr) throw signUpErr;
        if (!signUpData.session) {
          setInfoMsg(
            'Account created! Please check your email inbox and click the confirmation link before logging in.'
          );
          pushToast({
            type: 'info',
            title: 'Confirm your email',
            description: 'A verification link has been sent to your email.',
          });
          setBusy(false);
          return;
        }
        clearLoginRateLimit();
        loginWithSupabase(trimmedEmail, safeName);
        pushToast({
          type: 'success',
          title: 'Account created in Supabase',
          description: 'Your isolated business workspace is ready.',
        });
      } else {
        const { data: signInData, error: signInErr } = await sb.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInErr) {
          recordFailedAttempt();
          throw signInErr;
        }
        clearLoginRateLimit();
        const displayName =
          (signInData.user?.user_metadata?.full_name as string) ||
          trimmedEmail.split('@')[0];
        loginWithSupabase(trimmedEmail, displayName);
        pushToast({
          type: 'success',
          title: 'Signed in with Supabase',
          description: `Loaded workspace for ${trimmedEmail}.`,
        });
      }
      navigate('/app/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setError(/invalid login credentials/i.test(msg) ? 'Invalid email or password.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3FAF8] flex flex-col lg:flex-row">
      {/* Left Emerald-Teal Gradient Brand Panel with Light Sweep */}
      <div className="hero-teal-surface light-sweep-card lg:w-5/12 p-5 sm:p-8 lg:p-12 flex flex-col justify-between text-white relative overflow-hidden">
        <div className="light-sweep-beam" />
        <div className="relative z-10">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-white text-[#0D9488] shadow-lg transition-transform group-hover:scale-105">
              <Sparkles size={19} />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight">AI Review Manager</span>
              <span className="block text-[11px] text-white/80">Review-to-Action Platform</span>
            </div>
          </button>

          <h1 className="mt-4 lg:mt-10 text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
            Turn every customer review into measurable business growth.
          </h1>
          <p className="hidden lg:block mt-3 text-sm text-white/85 leading-relaxed">
            Sign in with your Supabase business account to manage verified locations, store customer
            reviews &amp; AI replies securely with Row Level Security, and export formatted Excel
            reports.
          </p>

          <div className="hidden lg:block mt-8 space-y-3.5">
            {[
              'Row-Level Security: each business owner sees only their own data',
              'Automatic persistence for reviews, AI analysis, replies & tasks',
              'Mandatory owner approval gate for food safety, medical, or legal risks',
              'Multi-sheet Excel (.xlsx) export with date-range filtering',
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white/95 backdrop-blur-sm"
              >
                <CheckCircle2 size={16} className="text-emerald-300 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:block relative z-10 mt-10 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
            {supabaseEnabled ? 'Supabase Production Ready' : 'Supabase Credentials Needed'}
          </p>
          <p className="mt-1 text-xs text-white/90">
            {supabaseEnabled
              ? 'Production accounts authenticate via Supabase Auth and isolate every record per owner.'
              : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env to enable production login.'}
          </p>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md saas-card light-sweep-card p-5 sm:p-9 space-y-5 sm:space-y-6 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-[#0F172A]">
                {mode === 'login' ? 'Sign in to Workspace' : 'Create Business Account'}
              </h2>
              <p className="mt-1 text-xs text-[#5A706B]">
                {supabaseEnabled
                  ? 'Production Mode · Powered by Supabase Auth'
                  : 'Supabase client env vars not configured'}
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#EEF6F4] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  mode === 'login' ? 'bg-white text-[#0D9488] shadow-sm' : 'text-[#475569]'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  mode === 'signup' ? 'bg-white text-[#0D9488] shadow-sm' : 'text-[#475569]'
                }`}
              >
                Sign Up
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 space-y-2">
              <p>{error}</p>
              {isUnconfirmedError && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-rose-200/70">
                  <span className="text-[11px] text-rose-800">
                    Check Spam or confirm this user in Supabase Dashboard → Authentication → Users.
                  </span>
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendConfirmation()}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {resending ? 'Sending...' : 'Resend Confirmation Email'}
                  </button>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-[#2E324D] mb-1.5">
                  Owner / Business Name
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3.5 top-3 text-[#8E94B2]" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] py-2.5 pl-10 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
                    placeholder="e.g., Spice Garden Restaurant"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-3 text-[#8E94B2]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] py-2.5 pl-10 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  placeholder="owner@yourbusiness.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-3 text-[#8E94B2]" />
                <input
                  type="password"
                  required
                  minLength={mode === 'signup' ? 8 : 6}
                  maxLength={128}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] py-2.5 pl-10 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  placeholder={
                    mode === 'signup'
                      ? 'Min 8 chars with A-Z, a-z, and 0-9'
                      : 'Enter your password'
                  }
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || googleBusy || !supabaseEnabled || lockRemainingSec > 0}
              className="saas-btn-primary w-full py-3 rounded-xl text-sm"
            >
              {lockRemainingSec > 0
                ? `Locked (${lockRemainingSec}s)`
                : busy
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? 'Sign In with Supabase'
                    : 'Create Production Account'}
              <ArrowRight size={15} />
            </button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#DCECE8]" />
            <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              {mode === 'signup' ? 'Or sign up with' : 'Or sign in with'}
            </span>
            <div className="flex-grow border-t border-[#DCECE8]" />
          </div>

          <button
            type="button"
            disabled={busy || googleBusy || !supabaseEnabled}
            onClick={() => void handleGoogleAuth()}
            className="saas-btn-secondary w-full py-2.5 rounded-xl text-sm font-semibold text-[#0F172A] border-[#DCECE8] hover:border-[#0D9488]"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {googleBusy
              ? 'Redirecting to Google...'
              : mode === 'signup'
                ? 'Sign up with Google'
                : 'Sign in with Google'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#DCECE8]" />
            <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Separate Offline Preview
            </span>
            <div className="flex-grow border-t border-[#DCECE8]" />
          </div>

          <button
            type="button"
            onClick={() => {
              loginAsDemo('aarav.mehta@spicegarden.in', 'Aarav Mehta');
              navigate('/app/dashboard');
            }}
            className="w-full rounded-xl border border-dashed border-[#B7DBD2] py-2.5 text-xs font-semibold text-[#0D9488] hover:bg-[#F3FAF8] transition-colors"
          >
            Try Demo Mode (Sample Data Only — Not Saved to Supabase) →
          </button>
        </div>
      </div>
    </div>
  );
}
