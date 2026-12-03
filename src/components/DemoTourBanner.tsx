import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

const DEMO_TOUR_STEPS = [
  {
    step: 1,
    title: 'Connect Google Business Profile',
    desc: 'Link your business account in Demo OAuth mode and verify locations.',
    actionLabel: 'Connect Demo GBP',
  },
  {
    step: 2,
    title: 'Sync Customer Reviews',
    desc: 'Pull latest English, Hindi & Hinglish reviews into your inbox.',
    actionLabel: 'Sync Reviews Now',
  },
  {
    step: 3,
    title: 'Open Hinglish Review',
    desc: 'Inspect Rohan Sharma’s 2★ Hinglish complaint about slow service & billing.',
    actionLabel: 'Open Hinglish Review',
  },
  {
    step: 4,
    title: 'Inspect AI Sentiment & Risk',
    desc: 'View detected Hinglish language, emotions, main complaint & urgency.',
    actionLabel: 'Re-run AI Analysis',
  },
  {
    step: 5,
    title: 'Generate Safe Hinglish Reply',
    desc: 'Draft an empathetic Hinglish reply with zero fabricated refunds/discounts.',
    actionLabel: 'Open Reply Studio',
  },
  {
    step: 6,
    title: 'Convert Complaint to Action Task',
    desc: 'Turn the complaint into a Kitchen & Billing task in Action Center.',
    actionLabel: 'View Action Center',
  },
  {
    step: 7,
    title: 'Spot Recurring Issues in Insights',
    desc: 'See recurring complaints, language mix & rating trends.',
    actionLabel: 'Open AI Insights',
  },
  {
    step: 8,
    title: 'Approve & Publish Safe Reply',
    desc: 'Owner approves the reply before publishing — high-risk stays protected.',
    actionLabel: 'Approve & Publish',
  },
];

export function DemoTourBanner() {
  const navigate = useNavigate();
  const {
    data,
    demoTourOpen,
    setDemoTourOpen,
    demoTourStep,
    setDemoTourStep,
    connectDemoGoogle,
    syncNow,
    resetDemo,
  } = useWorkspace();

  if (!demoTourOpen) return null;

  const current = DEMO_TOUR_STEPS[demoTourStep] || DEMO_TOUR_STEPS[0];
  const hinglishReview =
    data?.reviews.find((r) => r.analysis?.detectedLanguage === 'Hinglish' && r.rating <= 2) ||
    data?.reviews[0];

  const handleRunStep = async () => {
    switch (demoTourStep) {
      case 0:
        await connectDemoGoogle('aarav.mehta@spicegarden.in');
        navigate('/app/settings');
        break;
      case 1:
        await syncNow();
        navigate('/app/reviews');
        break;
      case 2:
        if (hinglishReview) navigate(`/app/analysis/${hinglishReview.id}`);
        else navigate('/app/analysis');
        break;
      case 3:
      case 4:
      case 7:
        if (hinglishReview) navigate(`/app/analysis/${hinglishReview.id}`);
        else navigate('/app/analysis');
        break;
      case 5:
        navigate('/app/actions');
        break;
      case 6:
        navigate('/app/insights');
        break;
      default:
        navigate('/app/dashboard');
    }
    if (demoTourStep < DEMO_TOUR_STEPS.length - 1) {
      setDemoTourStep(demoTourStep + 1);
    }
  };

  return (
    <div className="mb-5 rounded-2xl border border-[#99F6E4] bg-gradient-to-r from-[#F0FDFA] via-white to-[#E6F6F3] p-4 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.22)] animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-md">
            <Sparkles size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#0D9488] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                2-Min Demo Step {current.step} of {DEMO_TOUR_STEPS.length}
              </span>
              <h3 className="text-sm font-bold text-[#0F172A]">{current.title}</h3>
            </div>
            <p className="mt-0.5 text-xs text-[#475569]">{current.desc}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void handleRunStep()}
            className="saas-btn-primary text-xs px-3.5 py-2"
          >
            <Play size={12} className="fill-white" />
            {current.actionLabel}
            <ArrowRight size={13} />
          </button>
          <button
            onClick={() => void resetDemo()}
            className="saas-btn-secondary text-xs px-3 py-2"
            title="Reset demo data"
          >
            <RotateCcw size={13} />
            Reset
          </button>
          <button
            onClick={() => setDemoTourOpen(false)}
            className="rounded-xl border border-[#E2E4F0] bg-white p-2 text-[#6D7393] hover:text-[#13162D]"
            aria-label="Close guided demo"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Stepper Dots */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {DEMO_TOUR_STEPS.map((s, idx) => {
          const done = idx < demoTourStep;
          const active = idx === demoTourStep;
          return (
            <button
              key={s.step}
              onClick={() => setDemoTourStep(idx)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                active
                  ? 'bg-[#0D9488] text-white'
                  : done
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-white text-[#475569] border border-[#DCECE8] hover:border-[#0D9488]'
              }`}
            >
              {done && <CheckCircle2 size={11} />}
              {s.step}. {s.title.split(' ').slice(0, 2).join(' ')}
            </button>
          );
        })}
      </div>
    </div>
  );
}
