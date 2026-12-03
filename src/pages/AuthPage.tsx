import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Mail, Sparkles, User } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { getSupabaseClient, isClientSupabaseConfigured } from '../lib/supabaseClient';

export function AuthPage() {
  const navigate = useNavigate();
  const { loginAsDemo, loginWithSupabase, pushToast } = useWorkspace();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const supabaseEnabled = isClientSupabaseConfigured();
  const isUnconfirmedError = Boolean(error && /email not confirmed/i.test(error));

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
    setBusy(true);
    try {
      const sb = getSupabaseClient();
      if (!sb) {
        throw new Error(
          'Supabase credentials (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are missing in .env.'
        );
      }

      if (mode === 'signup') {
        const { data: signUpData, error: signUpErr } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: {
              full_name: name.trim() || email.split('@')[0],
              business_name: name.trim() || `${email.split('@')[0]}'s Business`,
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
            description: 'Supabase sent a verification link to your email.',
          });
          setBusy(false);
          return;
        }
        loginWithSupabase(email.trim(), name.trim() || email.split('@')[0]);
        pushToast({
          type: 'success',
          title: 'Account created in Supabase',
          description: 'Your isolated business workspace is ready.',
        });
      } else {
        const { data: signInData, error: signInErr } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        const displayName =
          (signInData.user?.user_metadata?.full_name as string) ||
          email.split('@')[0];
        loginWithSupabase(email.trim(), displayName);
        pushToast({
          type: 'success',
          title: 'Signed in with Supabase',
          description: `Loaded workspace for ${email.trim()}.`,
        });
      }
      navigate('/app/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3FAF8] flex flex-col lg:flex-row">
      {/* Left Emerald-Teal Gradient Brand Panel with Light Sweep */}
      <div className="hero-teal-surface light-sweep-card lg:w-5/12 p-8 sm:p-12 flex flex-col justify-between text-white relative overflow-hidden">
        <div className="light-sweep-beam" />
        <div className="relative z-10">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0D9488] shadow-lg transition-transform group-hover:scale-105">
              <Sparkles size={19} />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight">AI Review Manager</span>
              <span className="block text-[11px] text-white/80">Review-to-Action Platform</span>
            </div>
          </button>

          <h1 className="mt-10 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Turn every customer review into measurable business growth.
          </h1>
          <p className="mt-3 text-sm text-white/85 leading-relaxed">
            Sign in with your Supabase business account to manage verified locations, store customer
            reviews &amp; AI replies securely with Row Level Security, and export formatted Excel
            reports.
          </p>

          <div className="mt-8 space-y-3.5">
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

        <div className="relative z-10 mt-10 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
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
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md saas-card light-sweep-card p-7 sm:p-9 space-y-6 animate-fade-in-up">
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
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] py-2.5 pl-10 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  placeholder="Minimum 6 characters"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !supabaseEnabled}
              className="saas-btn-primary w-full py-3 rounded-xl text-sm"
            >
              {busy
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In with Supabase'
                  : 'Create Production Account'}
              <ArrowRight size={15} />
            </button>
          </form>

          <div className="relative flex items-center py-1">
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
