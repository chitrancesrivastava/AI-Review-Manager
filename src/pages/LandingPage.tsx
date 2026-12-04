import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CheckCircle2,
  CheckSquare,
  CloudDownload,
  Globe,
  Languages,
  MapPin,
  Menu,
  MessageSquareHeart,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  Reveal,
  ScrollProgressBar,
} from '../components/Motion';

const HERO_TAGLINES = [
  'Turn Feedback Into Business Growth.',
  'Turn Hinglish Reviews Into Team Action.',
  'Turn 1★ Complaints Into 5★ Loyalty.',
];

const HERO_INDUSTRIES = [
  {
    id: 'restaurant',
    label: 'Restaurants',
    avgRating: '4.8',
    reviewsCount: '1,247',
    locationsCount: '3',
    rows: [
      {
        initials: 'RS',
        avatarBg: 'bg-teal-600',
        name: 'Rohan Sharma',
        stars: 2,
        text: 'Weekend pe service bahut slow thi, starter thanda aaya...',
        badge: 'Hinglish · Draft Ready',
        badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
      },
      {
        initials: 'AN',
        avatarBg: 'bg-rose-500',
        name: 'Ananya Nair',
        stars: 1,
        text: 'Suspected food poisoning after paneer tikka platter...',
        badge: 'High Risk Gate',
        badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
      },
      {
        initials: 'VR',
        avatarBg: 'bg-emerald-500',
        name: 'Vikramaditya R.',
        stars: 5,
        text: 'Best Dal Makhani in town! Captain Suresh was super attentive.',
        badge: 'Published',
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      },
    ],
    floatingAlert: {
      badge: 'New Hinglish Review Analyzed!',
      stars: 2,
      quote: '"45 mins wait & extra bottle billed" → Safe Hinglish reply + Kitchen task created.',
      meta: 'Spice Garden · Indiranagar',
    },
  },
  {
    id: 'clinic',
    label: 'Clinics',
    avgRating: '4.9',
    reviewsCount: '842',
    locationsCount: '4',
    rows: [
      {
        initials: 'PK',
        avatarBg: 'bg-teal-600',
        name: 'Pooja Kulkarni',
        stars: 5,
        text: 'Dr. Mehta explained the root canal step by step, painless!',
        badge: 'Published',
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      },
      {
        initials: 'AM',
        avatarBg: 'bg-amber-600',
        name: 'Arvind Menon',
        stars: 2,
        text: 'Appointment 4 PM ka tha par 50 mins wait karwaya reception pe.',
        badge: 'Hinglish · Task Created',
        badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
      },
      {
        initials: 'NK',
        avatarBg: 'bg-rose-500',
        name: 'Neha Kapoor',
        stars: 1,
        text: 'Billing mismatch and post-visit swelling concern raised...',
        badge: 'Medical Risk Gate',
        badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
      },
    ],
    floatingAlert: {
      badge: 'Medical Risk Guardrail Active!',
      stars: 1,
      quote: 'Auto-publish blocked until Clinic Director reviews & approves safe reply.',
      meta: 'Apex Dental · Koramangala',
    },
  },
  {
    id: 'hotel',
    label: 'Hotels',
    avgRating: '4.7',
    reviewsCount: '2,190',
    locationsCount: '5',
    rows: [
      {
        initials: 'SG',
        avatarBg: 'bg-teal-600',
        name: 'Siddharth Gupta',
        stars: 3,
        text: 'Room achha tha par AC thanda nahi kar raha tha raat ko.',
        badge: 'Hinglish · HVAC Task',
        badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
      },
      {
        initials: 'EL',
        avatarBg: 'bg-emerald-500',
        name: 'Elena Laurent',
        stars: 5,
        text: 'Warm concierge team and spotless breakfast buffet!',
        badge: 'Published',
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      },
      {
        initials: 'RD',
        avatarBg: 'bg-rose-500',
        name: 'Ritesh Desai',
        stars: 1,
        text: 'Double security deposit charged on card, refund pending.',
        badge: 'Refund Risk Gate',
        badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
      },
    ],
    floatingAlert: {
      badge: 'Housekeeping Task Assigned!',
      stars: 3,
      quote: 'AC maintenance ticket routed to Facilities Dept with 24h deadline.',
      meta: 'Grand Meridian · MG Road',
    },
  },
  {
    id: 'salon',
    label: 'Salons',
    avgRating: '4.8',
    reviewsCount: '615',
    locationsCount: '2',
    rows: [
      {
        initials: 'MK',
        avatarBg: 'bg-emerald-500',
        name: 'Mehek Khanna',
        stars: 5,
        text: 'Hair spa aur balayage ekdum natural look aaya, loved it!',
        badge: 'Hinglish · Published',
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      },
      {
        initials: 'TS',
        avatarBg: 'bg-amber-500',
        name: 'Tanvi Sethi',
        stars: 2,
        text: 'Booking ke baad bhi 35 mins wait karna pada weekend pe.',
        badge: 'Front Desk Task',
        badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
      },
      {
        initials: 'RJ',
        avatarBg: 'bg-rose-500',
        name: 'Rhea Jain',
        stars: 1,
        text: 'Skin redness after facial treatment — need urgent check.',
        badge: 'Safety Risk Gate',
        badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
      },
    ],
    floatingAlert: {
      badge: 'Language-Matched Reply Ready!',
      stars: 5,
      quote: 'Warm Hinglish thank-you drafted in 2 seconds — zero manual typing.',
      meta: 'Aura Luxe Salon · Bandra',
    },
  },
];

const PLATFORM_FEATURES = [
  {
    icon: CloudDownload,
    iconBg: 'bg-[#E6F6F3] text-[#0D9488]',
    title: 'Google Business Profile Sync',
    desc: 'Connect via Google OAuth 2.0, pick your verified locations, and sync ratings, reviewer details, and comments automatically.',
  },
  {
    icon: Languages,
    iconBg: 'bg-[#ECFEFF] text-[#0284C7]',
    title: 'English, Hindi & Hinglish AI',
    desc: 'Detects sentiment, customer emotions, main & secondary complaints, and urgency — even in natural Hinglish like "service bahut slow thi".',
  },
  {
    icon: Bot,
    iconBg: 'bg-[#FEF3C7] text-[#D97706]',
    title: 'Safe AI Reply Studio',
    desc: 'Generates empathetic replies matching your customer’s language. Strict guardrails never invent refunds, discounts, or fake promises.',
  },
  {
    icon: ShieldAlert,
    iconBg: 'bg-[#FEE2E2] text-[#E11D48]',
    title: 'Smart Risk Detection Gate',
    desc: 'Automatically flags food poisoning, medical, legal threats, safety issues, and refund disputes — requiring owner approval before publishing.',
  },
  {
    icon: CheckSquare,
    iconBg: 'bg-[#ECFDF5] text-[#059669]',
    title: 'Complaint-to-Action Center',
    desc: 'Turns every complaint into an operational task with suggested fix, assigned department, priority, deadline, and status tracking.',
  },
  {
    icon: BarChart3,
    iconBg: 'bg-[#F0FDFA] text-[#0F766E]',
    title: 'AI Insights & Weekly Reports',
    desc: 'Spots recurring issues, highlights staff wins, tracks rating trajectory, and compiles printable weekly summaries from real feedback.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: 1,
    icon: Globe,
    iconColor: 'text-[#0D9488] bg-[#E6F6F3]',
    title: 'Connect Google Profile',
    desc: 'Link your Google Business Profile via OAuth 2.0 and pick verified locations in seconds.',
    sopNote: 'Supports multi-branch storefronts with clear sync status & token security.',
  },
  {
    step: 2,
    icon: Sparkles,
    iconColor: 'text-[#0284C7] bg-[#ECFEFF]',
    title: 'AI Reads & Detects Risk',
    desc: 'Gemini AI classifies English, Hindi & Hinglish sentiment, emotions, and high-risk complaints.',
    sopNote: 'Food safety, legal, medical & UPI disputes are locked for manual owner approval.',
  },
  {
    step: 3,
    icon: MessageSquareHeart,
    iconColor: 'text-[#D97706] bg-[#FEF3C7]',
    title: 'Approve Safe AI Reply',
    desc: 'Edit, regenerate, copy, or approve empathetic replies matched to the customer’s language.',
    sopNote: 'Zero auto-publishing on risky reviews; publish directly to Google after approval.',
  },
  {
    step: 4,
    icon: CheckCircle2,
    iconColor: 'text-[#059669] bg-[#ECFDF5]',
    title: 'Fix Issues & Grow Rating',
    desc: 'Convert complaints into team tasks and track weekly operational improvements.',
    sopNote: 'Department owners resolve root causes so your Google rating steadily climbs.',
  },
];

const SAFETY_GUARDRAIL_CARDS = [
  {
    icon: ShieldCheck,
    statusTag: 'Scanning Risk Flags...',
    title: 'Mandatory Owner Gate for High-Risk Reviews',
    desc: 'Food poisoning, medical concerns, legal threats, safety alerts, and refund disputes are automatically locked until you approve.',
  },
  {
    icon: Languages,
    statusTag: 'Detecting Hinglish & Hindi...',
    title: 'Culturally Accurate Hinglish & Hindi Replies',
    desc: 'Respond warmly in the exact language your customer used — building genuine trust with local diners and patients.',
  },
  {
    icon: Bell,
    statusTag: 'Enforcing Policy Guardrails...',
    title: 'Zero Fabricated Refunds or Promises',
    desc: 'Strict prompt guardrails keep your brand compliant: empathetic acknowledgement without unauthorized compensation.',
  },
];

const LOCATIONS_PREVIEW = [
  {
    code: 'IN',
    badgeBg: 'bg-[#0D9488]',
    name: 'Indiranagar — 100ft Road',
    rating: '4.6',
    reviews: 312,
    statusColor: 'bg-emerald-500',
    highlight: 'Hinglish & High-Risk Guardrail Active',
  },
  {
    code: 'KO',
    badgeBg: 'bg-[#0284C7]',
    name: 'Koramangala — 4th Block',
    rating: '4.8',
    reviews: 214,
    statusColor: 'bg-emerald-500',
    highlight: 'All Replies Up To Date',
  },
  {
    code: 'WH',
    badgeBg: 'bg-[#F59E0B]',
    name: 'Whitefield — Courtyard',
    rating: '4.4',
    reviews: 168,
    statusColor: 'bg-amber-500',
    highlight: '2 Pending Replies · 1 Kitchen Task',
  },
  {
    code: 'JA',
    badgeBg: 'bg-[#059669]',
    name: 'Jayanagar — Express',
    rating: '4.7',
    reviews: 143,
    statusColor: 'bg-emerald-500',
    highlight: 'Auto-Sync Every 15 Minutes',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { authUser, loginAsDemo, setDemoTourOpen, setDemoTourStep } = useWorkspace();
  const [industryIdx, setIndustryIdx] = useState(0);
  const [taglineIdx, setTaglineIdx] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeGuardrailIdx, setActiveGuardrailIdx] = useState(0);
  const [selectedLocIdx, setSelectedLocIdx] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'features' | 'workflow' | 'plans'>('features');
  const [ctaEmail, setCtaEmail] = useState('');

  useEffect(() => {
    const stepTimer = setInterval(() => {
      setActiveStepIdx((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, 3400);
    return () => clearInterval(stepTimer);
  }, []);

  useEffect(() => {
    const tagTimer = setInterval(() => {
      setTaglineIdx((prev) => (prev + 1) % HERO_TAGLINES.length);
    }, 3200);
    return () => clearInterval(tagTimer);
  }, []);

  useEffect(() => {
    const guardTimer = setInterval(() => {
      setActiveGuardrailIdx((prev) => (prev + 1) % SAFETY_GUARDRAIL_CARDS.length);
    }, 2800);
    return () => clearInterval(guardTimer);
  }, []);

  const activeIndustry = HERO_INDUSTRIES[industryIdx];

  const handleEnterWorkspace = (startGuidedTour = false) => {
    if (authUser) {
      if (startGuidedTour) {
        setDemoTourOpen(true);
        setDemoTourStep(0);
      }
      navigate('/app/dashboard');
      return;
    }
    loginAsDemo(ctaEmail.trim() || 'aarav.mehta@spicegarden.in', 'Aarav Mehta');
    if (startGuidedTour) {
      setDemoTourOpen(true);
      setDemoTourStep(0);
    }
    navigate('/app/dashboard');
  };

  const handleCtaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleEnterWorkspace(false);
  };

  return (
    <div className="min-h-screen bg-[#F3FAF8] text-[#0F172A] overflow-x-clip w-full max-w-full">
      {/* Live Scroll Progress Line */}
      <ScrollProgressBar />

      {/* Crisp White Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[#DCECE8] bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between px-3.5 sm:px-6 gap-2">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-left group min-w-0"
          >
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0D9488] to-[#059669] text-white shadow-[0_6px_18px_-4px_rgba(13,148,136,0.45)] transition-transform duration-200 group-hover:scale-105">
              <Sparkles size={16} />
            </div>
            <div className="leading-tight min-w-0">
              <span className="text-[15px] sm:text-[17px] font-extrabold tracking-tight text-[#0F172A] truncate block">
                AI Review <span className="text-[#0D9488]">Manager</span>
              </span>
              <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-[#5A706B]">
                Review-to-Action Platform
              </span>
            </div>
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-[#475569]">
            <a href="#features" className="transition-colors hover:text-[#0D9488]">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[#0D9488]">
              How It Works
            </a>
            <a href="#trust-safety" className="transition-colors hover:text-[#0D9488]">
              Risk Guardrails
            </a>
            <a href="#locations" className="transition-colors hover:text-[#0D9488]">
              Locations
            </a>
            <a href="#pricing" className="transition-colors hover:text-[#0D9488]">
              Pricing
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            {authUser?.mode === 'supabase' ? (
              <>
                <button
                  onClick={() => navigate('/app/dashboard')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#CDE2DC] bg-[#F3FAF8] px-3.5 py-2 text-xs font-semibold text-[#0F766E] transition-all hover:border-[#0D9488]"
                  title={`Signed in as ${authUser.email}`}
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="max-w-[140px] truncate">{authUser.name}</span>
                </button>
                <button
                  onClick={() => navigate('/app/dashboard')}
                  className="saas-btn-primary rounded-full px-5 py-2 text-sm"
                >
                  Open Workspace
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => navigate('/auth')}
                  className="rounded-full border border-[#CDE2DC] bg-white px-4 py-2 text-sm font-semibold text-[#1E293B] transition-all hover:border-[#0D9488] hover:bg-[#F3FAF8]"
                >
                  Log In
                </button>
                <button
                  onClick={() => handleEnterWorkspace(false)}
                  className="saas-btn-primary rounded-full px-5 py-2 text-sm"
                >
                  {authUser ? 'Resume Workspace' : 'Launch Workspace'}
                </button>
              </>
            )}
          </div>

          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <button
              onClick={() =>
                authUser?.mode === 'supabase' ? navigate('/app/dashboard') : navigate('/auth')
              }
              className="rounded-full bg-[#0D9488] px-3 py-1.5 text-[11px] font-bold text-white shadow-sm"
            >
              {authUser?.mode === 'supabase' ? 'Workspace' : 'Log In'}
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-xl border border-[#DCECE8] p-1.5 text-[#1E293B]"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-[#DCECE8] bg-white px-4 py-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-[#475569]">
              <button
                type="button"
                onClick={() => {
                  setMobileTab('features');
                  setMobileMenuOpen(false);
                }}
                className="rounded-xl bg-[#F3FAF8] px-3 py-2 text-left"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileTab('workflow');
                  setMobileMenuOpen(false);
                }}
                className="rounded-xl bg-[#F3FAF8] px-3 py-2 text-left"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileTab('plans');
                  setMobileMenuOpen(false);
                }}
                className="rounded-xl bg-[#F3FAF8] px-3 py-2 text-left"
              >
                Plans &amp; Pricing
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/auth?mode=signup');
                }}
                className="rounded-xl bg-[#F3FAF8] px-3 py-2 text-left text-[#0D9488]"
              >
                Create Account
              </button>
            </div>
            <div className="flex gap-2 pt-2">
              {authUser?.mode === 'supabase' ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/app/dashboard');
                  }}
                  className="flex-1 saas-btn-primary rounded-full py-2 text-xs"
                >
                  Open Workspace ({authUser.name})
                </button>
              ) : (
                <>
                  <button
                    onClick={() => navigate('/auth')}
                    className="flex-1 rounded-full border border-[#CDE2DC] py-2 text-xs font-semibold"
                  >
                    Log In
                  </button>
                  <button
                    onClick={() => handleEnterWorkspace(false)}
                    className="flex-1 saas-btn-primary rounded-full py-2 text-xs"
                  >
                    {authUser ? 'Resume Workspace' : 'Launch Workspace'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ===================================================================== */}
      {/* COMPACT MOBILE-ONLY EXPERIENCE (No long vertical scroll, zero clip)   */}
      {/* ===================================================================== */}
      <div className="md:hidden">
        {/* Compact Mobile Hero */}
        <section className="hero-teal-surface px-4 pt-5 pb-6 text-white space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
            <Sparkles size={11} className="text-amber-300 shrink-0" />
            #1 AI Review-to-Action Platform
          </div>

          <div className="space-y-2">
            <h1 className="text-[26px] font-extrabold leading-[1.16] tracking-tight text-white">
              Don&apos;t Just Reply to Reviews.{' '}
              <span className="text-[#99F6E4] block mt-0.5">{HERO_TAGLINES[taglineIdx]}</span>
            </h1>
            <p className="text-[13px] leading-relaxed text-white/85">
              Sync Google reviews, analyze Hinglish, Hindi &amp; English with AI, collect QR voice
              feedback, and turn complaints into team tasks.
            </p>
          </div>

          {/* 4-column Industry Switcher */}
          <div className="grid grid-cols-4 gap-1.5">
            {HERO_INDUSTRIES.map((ind, idx) => (
              <button
                key={ind.id}
                onClick={() => setIndustryIdx(idx)}
                className={`rounded-xl py-1.5 px-1 text-[11px] font-semibold text-center transition-all truncate ${
                  industryIdx === idx
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'bg-white/15 text-white border border-white/20'
                }`}
              >
                {ind.label}
              </button>
            ))}
          </div>

          {/* Mobile Primary & Secondary CTAs */}
          <div className="space-y-2 pt-0.5">
            <button
              onClick={() => handleEnterWorkspace(false)}
              className="hero-btn-white w-full py-3 text-sm justify-center"
            >
              {authUser?.mode === 'supabase' ? 'Go to Saved Workspace' : 'Open Owner Workspace'}
              <ArrowRight size={15} />
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => navigate(authUser?.mode === 'supabase' ? '/app/qr-voice' : '/auth')}
                className="hero-btn-glass py-2.5 px-3 text-xs justify-center"
              >
                {authUser?.mode === 'supabase' ? 'QR Voice Studio' : 'Log In / Sign Up'}
              </button>
              <button
                onClick={() => handleEnterWorkspace(true)}
                className="hero-btn-glass py-2.5 px-3 text-xs justify-center"
              >
                <Play size={12} className="fill-white" />
                2-Min Demo
              </button>
            </div>
          </div>

          {/* Compact Live Preview Window (Guaranteed 100% inside mobile width) */}
          <div className="rounded-2xl bg-[#09191E]/95 border border-white/15 p-3.5 space-y-3 shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
                <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
                <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="ml-1 text-[11px] font-semibold text-white/85 truncate">
                  {activeIndustry.label} Preview
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 border border-white/10 py-2 px-1">
                <p className="text-base font-extrabold text-white tabular-nums">
                  {activeIndustry.avgRating}★
                </p>
                <p className="text-[10px] text-white/65">Rating</p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 py-2 px-1">
                <p className="text-base font-extrabold text-white tabular-nums">
                  {activeIndustry.reviewsCount}
                </p>
                <p className="text-[10px] text-white/65">Reviews</p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 py-2 px-1">
                <p className="text-base font-extrabold text-white tabular-nums">
                  {activeIndustry.locationsCount}
                </p>
                <p className="text-[10px] text-white/65">Branches</p>
              </div>
            </div>

            <div className="space-y-2">
              {activeIndustry.rows.slice(0, 2).map((row) => (
                <div
                  key={row.name}
                  className="rounded-xl bg-white/[0.05] border border-white/10 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${row.avatarBg}`}
                      >
                        {row.initials}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{row.name}</span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold ${row.badgeClass}`}
                    >
                      {row.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/75 line-clamp-1">{row.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Compact Interactive Mobile Tabbed Card (Replaces 8 long desktop sections) */}
        <section className="px-4 py-5 space-y-3.5">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#E4F1EE] p-1">
            {(
              [
                { id: 'features', label: 'Features' },
                { id: 'workflow', label: 'How It Works' },
                { id: 'plans', label: 'Plans' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobileTab(t.id)}
                className={`rounded-xl py-2 text-xs font-bold transition-all ${
                  mobileTab === t.id
                    ? 'bg-white text-[#0D9488] shadow-sm'
                    : 'text-[#475569]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {mobileTab === 'features' && (
            <div className="grid grid-cols-2 gap-2.5">
              {PLATFORM_FEATURES.slice(0, 4).map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="saas-card p-3 space-y-1.5">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl ${feat.iconBg}`}
                    >
                      <Icon size={16} />
                    </div>
                    <h3 className="text-xs font-bold text-[#0F172A] leading-snug">{feat.title}</h3>
                    <p className="text-[11px] text-[#5A706B] line-clamp-2 leading-snug">
                      {feat.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {mobileTab === 'workflow' && (
            <div className="saas-card p-3.5 space-y-2.5">
              {WORKFLOW_STEPS.map((st) => (
                <div
                  key={st.step}
                  className="flex items-start gap-2.5 rounded-xl bg-[#F8FCFB] border border-[#E6F2EF] p-2.5"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0D9488] text-[11px] font-bold text-white">
                    {st.step}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A]">{st.title}</p>
                    <p className="text-[11px] text-[#5A706B] leading-snug">{st.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mobileTab === 'plans' && (
            <div className="space-y-2">
              {[
                { name: 'Solo Owner', price: '₹999/mo', note: '1 location · Hinglish AI + Risk Gate', popular: false },
                { name: 'Business', price: '₹2,499/mo', note: '10 locations · Unlimited AI + QR + Excel', popular: true },
                { name: 'Premium', price: '₹4,999/mo', note: '50 locations · Team approvals & PDF', popular: false },
              ].map((p) => (
                <div
                  key={p.name}
                  onClick={() => handleEnterWorkspace(false)}
                  className={`saas-card p-3 flex items-center justify-between gap-3 cursor-pointer ${
                    p.popular ? 'border-[#0D9488] bg-[#F0FDFA]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#0F172A]">{p.name}</span>
                      {p.popular && (
                        <span className="rounded-full bg-[#0D9488] px-2 py-0.5 text-[9px] font-bold text-white">
                          Popular
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#5A706B] truncate">{p.note}</p>
                  </div>
                  <span className="text-xs font-extrabold text-[#0D9488] shrink-0">{p.price}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Slim Mobile Footer */}
        <footer className="bg-[#09191F] text-slate-300 px-4 py-4 text-center space-y-2">
          <div className="flex items-center justify-center gap-4 text-xs font-semibold">
            <button
              onClick={() =>
                navigate(authUser?.mode === 'supabase' ? '/app/dashboard' : '/auth')
              }
              className="text-[#5EEAD4]"
            >
              {authUser?.mode === 'supabase' ? 'Saved Workspace' : 'Owner Login / Signup'}
            </button>
            <span className="text-white/20">•</span>
            <button
              onClick={() => {
                if (!authUser) loginAsDemo();
                navigate('/app/qr-voice');
              }}
              className="text-slate-300"
            >
              QR Voice Studio
            </button>
          </div>
          <p className="text-[10px] text-slate-500">
            © {new Date().getFullYear()} AI Review Manager · Turn Feedback Into Growth
          </p>
        </footer>
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP / TABLET FULL EXPERIENCE (Preserved intact)                   */}
      {/* ===================================================================== */}
      <div className="hidden md:block">
      {/* Vibrant Emerald-Teal Hero Section with Animated Tagline */}
      <section className="hero-teal-surface relative overflow-hidden pt-12 pb-16 lg:pt-16 lg:pb-24 text-white">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-ambient-drift absolute -top-24 -left-16 h-80 w-80 rounded-full bg-teal-300/15 blur-3xl" />
          <div
            className="animate-ambient-drift absolute bottom-0 right-10 h-96 w-96 rounded-full bg-emerald-950/35 blur-3xl"
            style={{ animationDelay: '4s' }}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy with Animated Hero Tagline */}
            <div className="lg:col-span-6 min-w-0 space-y-6 animate-fade-in-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
                <Sparkles size={13} className="text-amber-300 animate-pulse" />
                #1 AI Review-to-Action Platform
              </div>

              {/* Animated Hero Tagline */}
              <div className="space-y-1">
                <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold leading-[1.1] tracking-tight">
                  <span className="block text-white">Don&apos;t Just Reply to Reviews.</span>
                  <span
                    key={taglineIdx}
                    className="mt-1 block animate-tagline-in animate-text-shimmer min-h-[2.3em] sm:min-h-[2.2em]"
                  >
                    {HERO_TAGLINES[taglineIdx]}
                  </span>
                </h1>

                {/* Subtle Animated Loading Line Under Tagline */}
                <div className="relative h-[3px] w-48 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-teal-200 to-white animate-[thinLoadingSweep_2.6s_ease-in-out_infinite]" />
                </div>
              </div>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-white/85">
                Built for busy restaurant, hotel, clinic, and salon owners. Sync Google Business
                Profile reviews, analyze English, Hindi &amp; Hinglish sentiment with AI, block
                risky replies automatically, and turn complaints into team action tasks.
              </p>

              {/* Interactive Business Type Switcher */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-100/85">
                  Preview live workflow for your business:
                </p>
                <div className="flex flex-wrap gap-2">
                  {HERO_INDUSTRIES.map((ind, idx) => (
                    <button
                      key={ind.id}
                      onClick={() => setIndustryIdx(idx)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        industryIdx === idx
                          ? 'bg-white text-[#0F766E] shadow-md'
                          : 'bg-white/12 text-white/90 border border-white/20 hover:bg-white/20'
                      }`}
                    >
                      {ind.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hero CTAs */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  onClick={() => handleEnterWorkspace(false)}
                  className="hero-btn-white group"
                >
                  Open Owner Workspace
                  <ArrowRight
                    size={16}
                    className="transition-transform duration-200 group-hover:translate-x-1"
                  />
                </button>
                <button
                  onClick={() => handleEnterWorkspace(true)}
                  className="hero-btn-glass"
                >
                  <Play size={14} className="fill-white" />
                  Run 2-Min Demo Flow
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-teal-50/90 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-300" />
                  Standalone Frontend Demo Ready
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-300" />
                  Hinglish, Hindi &amp; English AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-300" />
                  Zero Auto-Publish on High Risk
                </span>
              </div>
            </div>

            {/* Right Dark Glass Dashboard Preview Card + Light Sweep */}
            <div className="lg:col-span-6 min-w-0 relative pb-10 sm:pb-8">
              <div className="hero-window-card light-sweep-card p-5 sm:p-6">
                <div className="light-sweep-beam" />

                <div className="relative z-10 flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-xs font-semibold text-white/80">
                      AI Review Manager · {activeIndustry.label}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                    Live
                  </span>
                </div>

                <div className="relative z-10 mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                      {activeIndustry.avgRating}
                    </p>
                    <p className="text-[11px] text-white/65">Avg. Rating</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                      {activeIndustry.reviewsCount}
                    </p>
                    <p className="text-[11px] text-white/65">Synced Reviews</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                      {activeIndustry.locationsCount}
                    </p>
                    <p className="text-[11px] text-white/65">Locations</p>
                  </div>
                </div>

                <div className="relative z-10 mt-5 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/55">
                    <span>Recent Google Reviews</span>
                    <span>AI Risk &amp; Reply Status</span>
                  </div>

                  {activeIndustry.rows.map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${row.avatarBg}`}
                        >
                          {row.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white truncate">
                              {row.name}
                            </span>
                            <span className="flex items-center gap-0.5">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  size={10}
                                  className={
                                    i < row.stars
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-white/20'
                                  }
                                />
                              ))}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-white/70 truncate">{row.text}</p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${row.badgeClass}`}
                      >
                        {row.badge}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Floating Frosted Notification Card */}
              <div className="frosted-float-card animate-float-slow relative sm:absolute sm:-bottom-4 sm:right-4 mt-4 sm:mt-0 sm:max-w-[330px] rounded-2xl p-3.5 text-white z-20">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{activeIndustry.floatingAlert.badge}</span>
                  <span className="h-2 w-2 rounded-full bg-amber-300" />
                </div>
                <div className="mt-1 flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      size={11}
                      className={
                        i < activeIndustry.floatingAlert.stars
                          ? 'fill-amber-300 text-amber-300'
                          : 'text-white/25'
                      }
                    />
                  ))}
                  <span className="ml-1.5 text-[10px] text-white/75">
                    {activeIndustry.floatingAlert.meta}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-white/95">
                  {activeIndustry.floatingAlert.quote}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Crisp White Metrics Bar */}
      <section className="border-b border-[#DCECE8] bg-white py-9">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal direction="scale">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-6 items-center text-center">
              <div className="space-y-1">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488]">
                  <AnimatedNumber target={12} suffix="k+" />
                </p>
                <p className="text-xs font-medium text-[#5A706B]">Local Businesses Ready</p>
              </div>
              <div className="space-y-1 md:border-l md:border-[#E2F0EC]">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488]">
                  <AnimatedNumber target={4.8} decimals={1} suffix="M+" />
                </p>
                <p className="text-xs font-medium text-[#5A706B]">Reviews Analyzed</p>
              </div>
              <div className="space-y-1 md:border-l md:border-[#E2F0EC]">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488]">
                  <AnimatedNumber target={3} suffix=" Langs" />
                </p>
                <p className="text-xs font-medium text-[#5A706B]">EN · Hindi · Hinglish</p>
              </div>
              <div className="space-y-1 md:border-l md:border-[#E2F0EC]">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488]">
                  <AnimatedNumber target={100} suffix="%" />
                </p>
                <p className="text-xs font-medium text-[#5A706B]">High-Risk Owner Gate</p>
              </div>
              <div className="col-span-2 md:col-span-1 space-y-1 md:border-l md:border-[#E2F0EC]">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488]">
                  <AnimatedNumber target={85} suffix="%" />
                </p>
                <p className="text-xs font-medium text-[#5A706B]">Faster Reply Turnaround</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Platform Features (3x2 Grid) */}
      <section id="features" className="py-16 sm:py-24 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              <span className="h-[1.5px] w-5 bg-[#0D9488]" />
              Platform Features
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
              Everything You Need to{' '}
              <span className="text-[#0D9488]">Turn Feedback Into Growth</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#475569]">
              Designed specifically for busy owners of restaurants, clinics, hotels, and salons —
              zero technical jargon, full control over every reply.
            </p>
          </Reveal>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {PLATFORM_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <Reveal key={feat.title} delayMs={idx * 80} direction="up">
                  <div className="saas-card-interactive light-sweep-card h-full p-6 sm:p-7">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl ${feat.iconBg}`}
                    >
                      <Icon size={22} />
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#0F172A]">{feat.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">{feat.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4-Step SOP Process */}
      <section id="how-it-works" className="py-16 sm:py-24 bg-[#F3FAF8] border-y border-[#DCECE8]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              <span className="h-[1.5px] w-5 bg-[#0D9488]" />
              Simple Process
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
              Up and Running in <span className="text-[#0D9488]">Under 5 Minutes</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#475569]">
              Follow our simple 4-step Review-to-Action loop — click any step to see how it works
              for your team.
            </p>
          </Reveal>

          <div className="relative mt-14">
            <div className="hidden lg:block absolute top-6 left-[12.5%] right-[12.5%] h-[2px] bg-[#D1E7E2] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0D9488] via-[#2DD4BF] to-[#059669] animate-beam-flow transition-all duration-500"
                style={{ width: `${((activeStepIdx + 1) / WORKFLOW_STEPS.length) * 100}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {WORKFLOW_STEPS.map((item, idx) => {
                const Icon = item.icon;
                const isActive = activeStepIdx === idx;
                return (
                  <Reveal key={item.step} delayMs={idx * 90} direction="up">
                    <div className="flex flex-col items-center">
                      <button
                        onClick={() => setActiveStepIdx(idx)}
                        className={`relative z-10 mb-5 flex h-12 w-12 items-center justify-center rounded-full text-sm font-extrabold transition-all duration-300 ${
                          isActive
                            ? 'bg-[#0D9488] text-white scale-110 animate-pulse-ring'
                            : 'bg-[#E6F6F3] text-[#0D9488] border border-[#99F6E4] hover:bg-[#0D9488] hover:text-white'
                        }`}
                      >
                        {item.step}
                      </button>

                      <div
                        onClick={() => setActiveStepIdx(idx)}
                        className={`light-sweep-card w-full cursor-pointer rounded-2xl border p-6 text-center transition-all duration-300 ${
                          isActive
                            ? 'bg-white border-[#0D9488] shadow-[0_18px_40px_-14px_rgba(13,148,136,0.22)] -translate-y-1'
                            : 'bg-white border-[#DCECE8] hover:border-[#5EEAD4]'
                        }`}
                      >
                        <div
                          className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl ${item.iconColor}`}
                        >
                          <Icon size={20} />
                        </div>
                        <h3 className="mt-4 text-base font-bold text-[#0F172A]">{item.title}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#475569]">{item.desc}</p>
                        <div className="mt-4 rounded-xl bg-[#F3FAF8] border border-[#DCECE8] px-3 py-2 text-[11px] font-medium text-[#0F766E]">
                          {item.sopNote}
                        </div>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Risk Guardrails Split Section — With Thin Loading Line Animation on Cards */}
      <section id="trust-safety" className="py-16 sm:py-24 bg-[#EDF7F5]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy & 3 Guardrail Cards with Thin Loading Line Animation */}
            <Reveal direction="left" className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                <span className="h-[1.5px] w-5 bg-[#0D9488]" />
                Safety &amp; Customer Trust
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
                Safe AI Replies That{' '}
                <span className="text-[#0D9488]">Protect Your Business Reputation</span>
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
                Unlike generic auto-reply bots, AI Review Manager enforces strict owner safety gates.
                Sensitive complaints never go live without your sign-off, and replies never make up
                discounts or refunds.
              </p>

              <div className="space-y-4">
                {SAFETY_GUARDRAIL_CARDS.map((item, idx) => {
                  const Icon = item.icon;
                  const isScanning = activeGuardrailIdx === idx;
                  return (
                    <div
                      key={item.title}
                      onMouseEnter={() => setActiveGuardrailIdx(idx)}
                      className={`relative overflow-hidden rounded-2xl border bg-white p-4 sm:p-5 transition-all duration-300 ${
                        isScanning
                          ? 'border-[#0D9488] shadow-[0_14px_34px_-12px_rgba(13,148,136,0.22)] -translate-y-0.5'
                          : 'border-[#DCECE8] hover:border-[#5EEAD4]'
                      }`}
                    >
                      {/* Thin Loading Line Animation along top edge of each card */}
                      <div className="thin-loading-track">
                        <div
                          className="thin-loading-beam"
                          style={{
                            animationDelay: `${idx * 0.7}s`,
                            opacity: isScanning ? 1 : 0.45,
                          }}
                        />
                      </div>

                      <div className="flex items-start gap-4 pt-1">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            isScanning
                              ? 'bg-[#0D9488] text-white'
                              : 'bg-[#E6F6F3] text-[#0D9488]'
                          }`}
                        >
                          <Icon size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                              {item.title}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-opacity ${
                                isScanning
                                  ? 'bg-[#E6F6F3] text-[#0F766E] opacity-100'
                                  : 'bg-slate-100 text-slate-500 opacity-75'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isScanning ? 'bg-[#0D9488] animate-ping' : 'bg-slate-400'
                                }`}
                              />
                              {item.statusTag}
                            </span>
                          </div>
                          <p className="mt-1 text-xs sm:text-sm text-[#475569] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>

            {/* Right Live Reputation & Rating Breakdown Card */}
            <Reveal delayMs={120} direction="right" className="lg:col-span-6">
              <div className="saas-card light-sweep-card p-6 sm:p-8 shadow-[0_24px_60px_-20px_rgba(13,148,136,0.2)]">
                <div className="light-sweep-beam" />
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A]">
                        4.8
                      </span>
                      <span className="text-xs font-semibold text-[#5A706B]">out of 5.0</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} size={16} className="fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-[#475569]">
                      Based on 1,247 Google Business Profile reviews
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 size={14} />
                    Google Verified
                  </span>
                </div>

                <div className="relative z-10 mt-6 space-y-2.5">
                  {[
                    { stars: 5, pct: 78 },
                    { stars: 4, pct: 14 },
                    { stars: 3, pct: 5 },
                    { stars: 2, pct: 2 },
                    { stars: 1, pct: 1 },
                  ].map((row) => (
                    <div key={row.stars} className="flex items-center gap-3 text-xs">
                      <span className="w-4 font-bold text-[#0F172A] tabular-nums">{row.stars}</span>
                      <AnimatedProgressBar percent={row.pct} />
                      <span className="w-9 text-right font-semibold text-[#475569] tabular-nums">
                        {row.pct}%
                      </span>
                    </div>
                  ))}
                </div>

                <div className="relative z-10 mt-6 border-t border-[#DCECE8] pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5A706B]">
                      Latest Verified Activity
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                      <ShieldCheck size={13} />
                      Risk Gate Active
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#F3FAF8] border border-[#DCECE8] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0F172A]">Vikramaditya R.</span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} size={11} className="fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">
                      &ldquo;Best Dal Makhani and garlic naan in Indiranagar! Captain Suresh was
                      attentive.&rdquo;
                    </p>
                  </div>

                  <div className="rounded-xl bg-rose-50/75 border border-rose-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                        <AlertTriangle size={13} className="text-rose-600" />
                        Ananya N. · High-Risk Locked
                      </span>
                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        Owner Sign-Off Required
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-rose-800">
                      Flagged food safety &amp; FSSAI mention — QA task created, auto-publish
                      blocked.
                    </p>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Multi-Location Management Split Section */}
      <section id="locations" className="py-16 sm:py-24 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <Reveal direction="left" className="lg:col-span-6 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5A706B] mb-3">
                Your Connected Locations
              </p>

              {LOCATIONS_PREVIEW.map((loc, idx) => {
                const active = selectedLocIdx === idx;
                return (
                  <button
                    key={loc.name}
                    onClick={() => setSelectedLocIdx(idx)}
                    className={`w-full text-left flex items-center justify-between gap-4 rounded-2xl border p-4 transition-all duration-200 ${
                      active
                        ? 'border-[#0D9488] bg-[#F0FDFA] shadow-[0_12px_28px_-12px_rgba(13,148,136,0.28)]'
                        : 'border-[#DCECE8] bg-white hover:border-[#5EEAD4]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white ${loc.badgeBg}`}
                      >
                        {loc.code}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F172A] truncate">{loc.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                            <Star size={12} className="fill-amber-400 text-amber-400" />
                            {loc.rating}
                          </span>
                          <span>· {loc.reviews} reviews</span>
                          {active && (
                            <span className="text-[11px] font-semibold text-[#0D9488]">
                              · {loc.highlight}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${loc.statusColor}`} />
                  </button>
                );
              })}

              <button
                onClick={() => handleEnterWorkspace(false)}
                className="w-full rounded-2xl border border-dashed border-[#B7DBD2] bg-[#F8FCFB] py-3.5 text-xs font-semibold text-[#0D9488] hover:border-[#0D9488] hover:bg-[#F0FDFA] transition-colors flex items-center justify-center gap-2"
              >
                <MapPin size={14} />
                Connect Another Google Business Location
              </button>
            </Reveal>

            <Reveal delayMs={100} direction="right" className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                <span className="h-[1.5px] w-5 bg-[#0D9488]" />
                Multi-Location Management
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
                One Dashboard. <span className="text-[#0D9488]">Every Branch Under Control.</span>
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
                Whether you run one busy clinic or 30 restaurant branches, import verified Google
                locations together, route complaints to local managers, and compare performance
                without switching tabs.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    icon: CloudDownload,
                    color: 'text-[#0D9488]',
                    title: 'Bulk GMB Import',
                    desc: 'Select verified Google Business locations in one click — zero manual copying.',
                  },
                  {
                    icon: Users,
                    color: 'text-[#0284C7]',
                    title: 'Department Routing',
                    desc: 'Assign complaints to Kitchen, Front Desk, Billing, or Hygiene QA teams.',
                  },
                  {
                    icon: BarChart3,
                    color: 'text-[#D97706]',
                    title: 'Branch Comparison',
                    desc: 'Spot which branch has slow service or HVAC issues before ratings slip.',
                  },
                  {
                    icon: RefreshCw,
                    color: 'text-[#059669]',
                    title: 'Periodic Auto-Sync',
                    desc: 'Sync new customer reviews every 15 minutes and trigger AI analysis automatically.',
                  },
                ].map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <div key={cap.title} className="saas-card-interactive p-4">
                      <Icon size={18} className={cap.color} />
                      <h3 className="mt-2.5 text-sm font-bold text-[#0F172A]">{cap.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">{cap.desc}</p>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Customer Stories */}
      <section className="py-16 sm:py-24 bg-[#F3FAF8] border-y border-[#DCECE8]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              <span className="h-[1.5px] w-5 bg-[#0D9488]" />
              Customer Stories
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
              Built for <span className="text-[#0D9488]">Local Business Owners</span>
            </h2>
          </Reveal>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                quote:
                  '"Half of our Google reviews are in Hinglish. Previously we missed billing complaints until ratings dropped. Now AI flags them instantly and creates tasks for our floor captains."',
                initials: 'AM',
                avatarBg: 'bg-[#0D9488]',
                name: 'Aarav Mehta',
                role: 'Founder, Spice Garden Restaurants (3 branches)',
              },
              {
                quote:
                  '"In healthcare, one careless auto-reply can become a huge issue. Having mandatory manual owner approval on medical complaints gives our clinic complete peace of mind."',
                initials: 'KI',
                avatarBg: 'bg-[#0284C7]',
                name: 'Dr. Kavita Iyer',
                role: 'Director, SmileCare Dental Clinics (6 clinics)',
              },
              {
                quote:
                  '"Weekly AI reports show us the exact recurring problems — like AC cooling or weekend reception waits — so we fix operations instead of just apologizing online."',
                initials: 'RM',
                avatarBg: 'bg-[#F59E0B]',
                name: 'Rhea Malhotra',
                role: 'Owner, Aura Luxe Salon & Spa',
              },
            ].map((story, idx) => (
              <Reveal key={story.name} delayMs={idx * 90} direction="up">
                <div className="saas-card-interactive light-sweep-card h-full p-7 flex flex-col justify-between">
                  <div>
                    <span className="block text-4xl font-black leading-none text-[#99F6E4]">
                      &ldquo;
                    </span>
                    <p className="mt-2 text-sm leading-relaxed text-[#334155]">{story.quote}</p>
                  </div>
                  <div className="mt-6">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${story.avatarBg}`}
                      >
                        {story.initials}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{story.name}</p>
                        <p className="text-xs text-[#5A706B]">{story.role}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} size={13} className="fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section — Badges Fixed (Uncut) & Structured Like Reference 3 */}
      <section id="pricing" className="py-16 sm:py-24 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              <span className="h-[1.5px] w-5 bg-[#0D9488]" />
              Simple Pricing
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
              Plans That Grow <span className="text-[#0D9488]">With Your Business</span>
            </h2>
            <p className="mt-3 text-sm text-[#475569]">
              Every plan includes a 30-day free trial. No credit card required. Cancel anytime.
            </p>
          </Reveal>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {[
              {
                tier: 'SOLO OWNER',
                price: '₹999',
                period: '/month',
                desc: 'For single restaurants, clinics & salons',
                popular: false,
                gold: false,
                features: [
                  'Up to 1 Google location',
                  'Review sync every 24 hours',
                  'Unified review inbox',
                  '30 AI reply drafts / month',
                  'English, Hindi & Hinglish AI',
                  'Smart Risk Guardrail Gate',
                  'Email alerts',
                ],
                cta: 'Start Free Trial — No Card Needed',
              },
              {
                tier: 'BUSINESS',
                price: '₹2,499',
                period: '/month',
                desc: 'For growing multi-location local businesses',
                popular: true,
                gold: false,
                features: [
                  'Up to 10 Google locations',
                  '15-min periodic auto-sync',
                  'AI replies — unlimited',
                  'Action Center task board',
                  'Department routing & deadlines',
                  'AI insights & weekly reports',
                  'Priority risk escalation alerts',
                  '3 team members',
                ],
                cta: 'Start Free Trial — No Card Needed',
              },
              {
                tier: 'PREMIUM',
                price: '₹4,999',
                period: '/month',
                desc: 'For established chains & agencies',
                popular: false,
                gold: false,
                features: [
                  'Up to 50 Google locations',
                  'Real-time review sync',
                  'AI replies — unlimited',
                  'Branch comparison analytics',
                  'Weekly executive PDF summaries',
                  'Role-based owner approvals',
                  'Priority support',
                  '10 team members',
                ],
                cta: 'Start Free Trial — No Card Needed',
              },
              {
                tier: 'GOLDEN PREMIUM',
                price: 'Contact Us',
                period: '',
                desc: 'For large franchises & hospital groups',
                popular: false,
                gold: true,
                features: [
                  'Unlimited locations',
                  'Real-time API sync',
                  'Custom SOP & risk guardrails',
                  'CRM & POS integrations',
                  'Dedicated account manager',
                  'SLA guarantee',
                  'Custom reporting',
                  'Unlimited team members',
                ],
                cta: 'Contact Sales',
              },
            ].map((plan, idx) => (
              <Reveal key={plan.tier} delayMs={idx * 80} direction="up" className="flex">
                {/* Outer wrapper keeps overflow-visible so top pill badges are never clipped */}
                <div
                  className={`relative w-full rounded-3xl border p-6 sm:p-7 pt-8 flex flex-col justify-between transition-all duration-300 ${
                    plan.popular
                      ? 'xl:-translate-y-2 border-[#0D9488] bg-gradient-to-b from-[#ECFAF7] to-white shadow-[0_24px_50px_-14px_rgba(13,148,136,0.28)]'
                      : plan.gold
                        ? 'border-amber-300/80 bg-gradient-to-b from-[#FFFBEB] to-white shadow-[0_14px_34px_-14px_rgba(217,119,6,0.16)]'
                        : 'border-[#DCECE8] bg-white hover:border-[#5EEAD4] hover:-translate-y-1'
                  }`}
                >
                  {/* Inner clipped layer for light-sweep beam so outer badges stay untouched */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
                    {plan.popular && <div className="light-sweep-beam" />}
                  </div>

                  {/* Unclipped Floating Top Badges */}
                  {plan.popular && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#0D9488] to-[#059669] px-4 py-1 text-[11px] font-bold text-white shadow-md z-20">
                      Most Popular
                    </span>
                  )}
                  {plan.gold && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-500 px-4 py-1 text-[11px] font-bold text-white shadow-md z-20">
                      ✦ Golden Premium
                    </span>
                  )}

                  <div className="relative z-10">
                    <p
                      className={`text-xs font-extrabold tracking-wider ${
                        plan.gold
                          ? 'text-amber-600'
                          : plan.popular
                            ? 'text-[#0D9488]'
                            : 'text-[#5A706B]'
                      }`}
                    >
                      {plan.tier}
                    </p>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span
                        className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
                          plan.gold ? 'text-amber-600' : 'text-[#0F172A]'
                        }`}
                      >
                        {plan.price}
                      </span>
                      {plan.period && (
                        <span className="text-xs font-medium text-[#5A706B]">{plan.period}</span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#475569]">{plan.desc}</p>

                    <div
                      className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                        plan.gold
                          ? 'bg-amber-100/80 text-amber-800'
                          : 'bg-[#E6F6F3] text-[#0F766E]'
                      }`}
                    >
                      🎁 30-day free trial
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <CheckCircle2
                            size={14}
                            className={`shrink-0 mt-0.5 ${
                              plan.gold ? 'text-amber-500' : 'text-[#0D9488]'
                            }`}
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={() => handleEnterWorkspace(false)}
                    className={`relative z-10 mt-7 w-full rounded-full px-4 py-3 text-xs font-bold leading-snug transition-all ${
                      plan.popular
                        ? 'saas-btn-primary rounded-full'
                        : plan.gold
                          ? 'bg-amber-500 text-white hover:bg-amber-600 shadow-md'
                          : 'border border-[#CDE2DC] bg-white text-[#0F172A] hover:bg-[#F3FAF8] hover:border-[#0D9488]'
                    }`}
                  >
                    {plan.cta}
                  </button>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Trust Reassurance Strip below Pricing (like Reference 3) */}
          <Reveal delayMs={150}>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#475569]">
              {[
                '30-day free trial on all plans',
                'No credit card required',
                'Cancel anytime',
                '100% owner-approved replies',
              ].map((note) => (
                <span key={note} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#0D9488]" />
                  {note}
                </span>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Bottom Emerald-Teal CTA Banner */}
      <section className="hero-teal-surface py-16 sm:py-20 text-white text-center relative overflow-hidden">
        <div className="light-sweep-beam" />
        <Reveal className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider">
            ⚡ Ready for Your Business · No Backend Required Yet
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Ready to Turn Your Reviews into Your Biggest Growth Asset?
          </h2>
          <p className="text-sm sm:text-base text-teal-50/85">
            Explore the full interactive workspace, Hinglish AI analyzer, Smart Risk Gate, and
            Action Center right now.
          </p>

          <form
            onSubmit={handleCtaSubmit}
            className="mx-auto flex max-w-lg flex-col sm:flex-row items-center gap-3 pt-2"
          >
            <input
              type="email"
              value={ctaEmail}
              onChange={(e) => setCtaEmail(e.target.value)}
              placeholder="Enter your business email"
              className="w-full flex-1 rounded-full border border-white/30 bg-white/15 px-5 py-3 text-sm text-white placeholder:text-white/75 focus:bg-white/20 focus:outline-none"
            />
            <button type="submit" className="hero-btn-white w-full sm:w-auto shrink-0">
              Get Started Free
            </button>
          </form>

          <p className="text-xs text-teal-100/80">
            Instant Demo Workspace · Backend-ready architecture for Google OAuth, Gemini &amp;
            Supabase
          </p>
        </Reveal>
      </section>

      {/* Deep Midnight Ocean Footer */}
      <footer className="bg-[#09191F] text-slate-300 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-10 md:grid-cols-12 pb-10 border-b border-white/10">
            <div className="md:col-span-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D9488] text-white">
                  <Sparkles size={15} />
                </div>
                <span className="text-base font-extrabold text-white">
                  AI Review <span className="text-[#2DD4BF]">Manager</span>
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400 max-w-xs">
                AI-powered review-to-action platform for restaurants, hotels, clinics, salons, and
                local multi-location teams.
              </p>
            </div>

            <div className="md:col-span-2 space-y-2 text-xs">
              <p className="font-bold text-white mb-3">Platform</p>
              <a href="#features" className="block hover:text-white">
                Features
              </a>
              <a href="#how-it-works" className="block hover:text-white">
                SOP Workflow
              </a>
              <a href="#trust-safety" className="block hover:text-white">
                Risk Guardrails
              </a>
              <a href="#pricing" className="block hover:text-white">
                Pricing
              </a>
            </div>

            <div className="md:col-span-3 space-y-2 text-xs">
              <p className="font-bold text-white mb-3">Industries</p>
              <p className="text-slate-400 flex items-center gap-1.5">
                <Building2 size={13} /> Restaurants &amp; Cafes
              </p>
              <p className="text-slate-400">Dental &amp; Medical Clinics</p>
              <p className="text-slate-400">Hotels &amp; Hospitality</p>
              <p className="text-slate-400">Salons &amp; Local Services</p>
            </div>

            <div className="md:col-span-3 space-y-2 text-xs">
              <p className="font-bold text-white mb-3">Quick Launch</p>
              <button
                onClick={() => handleEnterWorkspace(true)}
                className="block text-left text-[#5EEAD4] hover:text-white font-semibold"
              >
                → Start 2-Minute Demo Tour
              </button>
              <button
                onClick={() =>
                  navigate(authUser?.mode === 'supabase' ? '/app/dashboard' : '/auth')
                }
                className="block text-left text-slate-400 hover:text-white"
              >
                {authUser?.mode === 'supabase'
                  ? `→ Open Saved Workspace (${authUser.name})`
                  : '→ Owner Login / Signup'}
              </button>
              <button
                onClick={() => {
                  if (!authUser) {
                    loginAsDemo();
                  }
                  navigate('/app/settings');
                }}
                className="block text-left text-slate-400 hover:text-white"
              >
                → Google OAuth Setup Guide
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} AI Review Manager. All rights reserved.</span>
            <span>Don&apos;t Just Reply to Reviews. Turn Feedback Into Business Growth.</span>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
