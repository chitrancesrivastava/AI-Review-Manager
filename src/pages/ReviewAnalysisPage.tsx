import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Globe,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import {
  detectReplyScriptLanguage,
  type ReplyTargetLanguage,
} from '../../shared/reviewAnalyzer';
import {
  LanguageBadge,
  RatingStars,
  ReplyStatusBadge,
  RiskBadge,
  SentimentBadge,
} from '../components/Badges';

export function ReviewAnalysisPage() {
  const { reviewId } = useParams();
  const navigate = useNavigate();
  const { data, updateReviewInState, addTaskInState, pushToast } = useWorkspace();

  const reviews = data?.reviews || [];
  const selectedReview = useMemo(
    () => reviews.find((r) => r.id === reviewId) || reviews[0] || null,
    [reviews, reviewId]
  );

  const [draftText, setDraftText] = useState('');
  const [tone, setTone] = useState<'warm_professional' | 'empathetic_apology' | 'concise_polite'>(
    'warm_professional'
  );
  const [matchCustomerLang, setMatchCustomerLang] = useState(true);
  const [replyLangOverride, setReplyLangOverride] = useState<'auto' | ReplyTargetLanguage>('auto');
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (selectedReview) {
      setDraftText(
        selectedReview.approvedReplyText ||
          selectedReview.aiDraftReply ||
          selectedReview.googleReplyText ||
          ''
      );
      setReplyLangOverride('auto');
    }
  }, [selectedReview?.id, selectedReview?.aiDraftReply, selectedReview?.approvedReplyText]);

  if (!selectedReview) {
    return (
      <div className="saas-card p-8 text-center space-y-3">
        <p className="text-sm text-[#5A706B]">
          No reviews available yet. Add a review or connect Google Business Profile in Settings.
        </p>
        <button onClick={() => navigate('/app/reviews')} className="saas-btn-primary text-xs mx-auto">
          Go to All Reviews
        </button>
      </div>
    );
  }

  const analysis = selectedReview.analysis;
  const isHighRisk = analysis?.riskLevel === 'high' || analysis?.requiresManualApproval;

  const detectedScriptLang = selectedReview
    ? detectReplyScriptLanguage(selectedReview.comment, selectedReview.analysis?.detectedLanguage)
    : 'English';

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const res = await api.analyzeReview(selectedReview.id);
      updateReviewInState(res.review);
      if (res.review.aiDraftReply) {
        setDraftText(res.review.aiDraftReply);
      }
      pushToast({
        type: 'success',
        title: res.usedLiveGemini ? 'Analyzed with Gemini AI' : 'AI Review Analysis Complete',
        description: `Detected ${res.review.analysis?.detectedLanguage} • ${res.review.analysis?.sentiment} sentiment`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Analysis failed',
        description: err instanceof Error ? err.message : 'Unable to analyze review',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateReply = async () => {
    setGenerating(true);
    try {
      const res = await api.generateReply(selectedReview.id, {
        tone,
        matchCustomerLanguage: matchCustomerLang,
        replyLanguage: replyLangOverride === 'auto' ? undefined : replyLangOverride,
      });
      updateReviewInState(res.review);
      setDraftText(res.review.aiDraftReply || '');
      const shownLang = replyLangOverride === 'auto' ? detectedScriptLang : replyLangOverride;
      pushToast({
        type: 'success',
        title: `Generated Safe ${shownLang} Reply`,
        description: res.usedLiveGemini
          ? 'Crafted safely via Gemini API (no fabricated refunds/promises).'
          : 'Drafted in customer language with zero fabricated refunds or promises.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Reply generation failed',
        description: err instanceof Error ? err.message : 'Error generating reply',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async () => {
    if (!draftText.trim()) return;
    setApproving(true);
    try {
      const res = await api.approveReply(selectedReview.id, draftText);
      updateReviewInState(res.review);
      pushToast({
        type: 'success',
        title: 'Owner Approval Recorded',
        description: 'This reply is now cleared by the owner for publishing.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Approval failed',
        description: err instanceof Error ? err.message : 'Could not approve reply',
      });
    } finally {
      setApproving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await api.publishReply(selectedReview.id);
      updateReviewInState(res.review);
      pushToast({
        type: 'success',
        title: res.demoModeNotice ? 'Published in Demo Mode' : 'Published to Google Business Profile',
        description:
          res.demoModeNotice || 'Your approved owner reply is now live on Google.',
      });
    } catch (err) {
      const e = err as Error & { requiresGoogleOAuth?: boolean };
      pushToast({
        type: e.requiresGoogleOAuth ? 'info' : 'error',
        title: e.requiresGoogleOAuth
          ? 'Approved & Saved — Connect Google OAuth to Publish Live'
          : 'Publish failed',
        description: e.message,
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleCopy = async () => {
    if (!draftText.trim()) return;
    await navigator.clipboard.writeText(draftText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleConvertTask = async (actionOverride?: {
    problemDescription: string;
    suggestedSolution: string;
    department: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
  }) => {
    try {
      const rec = actionOverride || analysis?.recommendedActions?.[0];
      const { task } = await api.createTask({
        reviewId: selectedReview.id,
        reviewerName: selectedReview.reviewerName,
        locationId: selectedReview.locationId,
        locationTitle: selectedReview.locationTitle,
        title:
          rec?.problemDescription?.slice(0, 65) ||
          analysis?.mainComplaint ||
          `Investigate ${selectedReview.reviewerName}'s feedback`,
        problemDescription:
          rec?.problemDescription || analysis?.mainComplaint || selectedReview.comment,
        suggestedSolution:
          rec?.suggestedSolution ||
          'Investigate root cause with department lead and document corrective SOP.',
        assignedDepartment: rec?.department || 'Operations',
        priority: rec?.priority || (isHighRisk ? 'critical' : 'high'),
      });
      addTaskInState(task);
      pushToast({
        type: 'success',
        title: 'Action Task Created',
        description: `Added to Action Center (${task.assignedDepartment}).`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Failed to create task',
        description: err instanceof Error ? err.message : 'Error creating task',
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Rail: Quick Review Switcher (Horizontal swipe on mobile, vertical rail on desktop) */}
      <div className="lg:col-span-4 saas-card p-4 h-fit lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
          <h2 className="text-sm font-semibold text-[#111827]">Select Review to Analyze</h2>
          <span className="text-xs text-[#6B7280] tabular-nums">{reviews.length} total</span>
        </div>
        <div className="mt-3 flex lg:flex-col gap-2.5 lg:gap-2 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 snap-x">
          {reviews.map((r) => {
            const active = r.id === selectedReview.id;
            return (
              <button
                key={r.id}
                onClick={() => navigate(`/app/analysis/${r.id}`)}
                className={`shrink-0 w-64 lg:w-full snap-start text-left rounded-xl p-3 border transition-all ${
                  active
                    ? 'border-[#0D9488] bg-[#F0FDFA]'
                    : 'border-[#DCECE8] bg-white hover:bg-[#F3FAF8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111827] truncate">
                    {r.reviewerName}
                  </span>
                  <RatingStars rating={r.rating} size={11} />
                </div>
                <p className="mt-1 text-xs text-[#4B5563] line-clamp-2">{r.comment}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <LanguageBadge language={r.analysis?.detectedLanguage} />
                  <RiskBadge riskLevel={r.analysis?.riskLevel} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Workspace: Deep AI Analysis + Safe Reply Studio */}
      <div className="lg:col-span-8 space-y-5">
        {/* Selected Customer Review */}
        <div className="saas-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={
                  selectedReview.reviewerPhotoUrl ||
                  `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                    selectedReview.reviewerName
                  )}`
                }
                alt={selectedReview.reviewerName}
                className="h-11 w-11 rounded-full bg-[#F3F4F6]"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[#111827]">
                    {selectedReview.reviewerName}
                  </h2>
                  <RatingStars rating={selectedReview.rating} size={14} />
                </div>
                <p className="text-xs text-[#6B7280]">
                  {selectedReview.locationTitle} •{' '}
                  {new Date(selectedReview.reviewCreatedAt).toLocaleString('en-IN')} • Source:{' '}
                  {selectedReview.sourceMode === 'google_api' ? 'Google Business Profile' : 'Demo'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReplyStatusBadge status={selectedReview.replyStatus} />
              <button
                onClick={() => void handleAnalyze()}
                disabled={analyzing}
                className="saas-btn-secondary text-xs px-3 py-1.5"
              >
                <RefreshCw size={13} className={analyzing ? 'animate-spin' : ''} />
                {analyzing ? 'Analyzing...' : 'Re-run AI Analysis'}
              </button>
            </div>
          </div>

          <div className="mt-4 saas-well p-4 text-sm text-[#1F2937] leading-relaxed">
            {selectedReview.comment}
          </div>

          {/* High Risk Banner */}
          {isHighRisk && (
            <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-3">
              <AlertOctagon size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-rose-900">
                  Smart Risk Detection: Manual Owner Approval Mandatory
                </p>
                <p className="mt-0.5 text-xs text-rose-700">
                  Flagged reasons: {(analysis?.riskReasons || []).join(' • ')}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* AI Breakdown Grid */}
        <div className="saas-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
              <Sparkles size={16} className="text-[#0D9488]" />
              Gemini AI Review Analysis
            </h3>
            <button
              onClick={() => void handleConvertTask()}
              className="saas-btn-secondary text-xs px-3 py-1.5 text-[#0F766E] border-[#99F6E4] bg-[#F0FDFA] hover:bg-[#CCFBF1]"
            >
              <CheckSquare size={13} />
              Convert Complaint to Action Task
            </button>
          </div>

          {analysis ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="saas-well p-3.5">
                <p className="text-[11px] font-medium text-[#6B7280]">Sentiment &amp; Language</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <SentimentBadge sentiment={analysis.sentiment} />
                  <LanguageBadge language={analysis.detectedLanguage} />
                  <RiskBadge riskLevel={analysis.riskLevel} />
                </div>
                <p className="mt-2.5 text-xs text-[#4B5563]">
                  Urgency: <strong className="text-[#111827]">{analysis.urgency}</strong>
                </p>
              </div>

              <div className="saas-well p-3.5">
                <p className="text-[11px] font-medium text-[#6B7280]">Detected Customer Emotions</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {analysis.emotions.map((em) => (
                    <span
                      key={em}
                      className="rounded-full bg-white border border-[#EAECEF] px-2.5 py-0.5 text-xs font-medium text-[#374151]"
                    >
                      {em}
                    </span>
                  ))}
                </div>
              </div>

              <div className="saas-well p-3.5 sm:col-span-2">
                <p className="text-[11px] font-medium text-[#6B7280]">
                  Main &amp; Secondary Complaints
                </p>
                <p className="mt-1 text-sm font-semibold text-[#111827]">
                  {analysis.mainComplaint || 'No operational complaint detected (positive feedback)'}
                </p>
                {analysis.secondaryComplaints.length > 0 && (
                  <ul className="mt-2 list-disc list-inside text-xs text-[#4B5563] space-y-0.5">
                    {analysis.secondaryComplaints.map((sc) => (
                      <li key={sc}>{sc}</li>
                    ))}
                  </ul>
                )}
              </div>

              {analysis.recommendedActions.length > 0 && (
                <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-3.5 sm:col-span-2">
                  <p className="text-[11px] font-semibold text-[#0F766E]">
                    Recommended Business Actions ({analysis.recommendedActions.length})
                  </p>
                  <div className="mt-2 space-y-2">
                    {analysis.recommendedActions.map((act, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 border border-[#CCFBF1] px-3 py-2 text-xs text-[#374151]"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-[#111827]">[{act.department}]</span>{' '}
                          {act.suggestedSolution}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleConvertTask(act)}
                          className="shrink-0 rounded-lg border border-[#99F6E4] bg-[#E6F6F3] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
                        >
                          + Add Task
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#6B7280]">
              Click &ldquo;Re-run AI Analysis&rdquo; to extract sentiment, emotions, language, and
              risk flags.
            </p>
          )}
        </div>

        {/* AI Reply Studio */}
        <div className="saas-card light-sweep-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111827]">AI Reply Generator</h3>
              <p className="text-xs text-[#6B7280]">
                Safety guardrail active: never invents refunds, discounts, or unapproved promises.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as typeof tone)}
                className="rounded-xl border border-[#EAECEF] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
              >
                <option value="warm_professional">Tone: Warm &amp; Professional</option>
                <option value="empathetic_apology">Tone: Empathetic Apology</option>
                <option value="concise_polite">Tone: Concise &amp; Polite</option>
              </select>

              <select
                value={replyLangOverride}
                onChange={(e) => setReplyLangOverride(e.target.value as 'auto' | ReplyTargetLanguage)}
                className="rounded-xl border border-[#EAECEF] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
                aria-label="Reply language"
              >
                <option value="auto">
                  {matchCustomerLang ? `Auto (${detectedScriptLang})` : 'English (Fixed)'}
                </option>
                <option value="English">Reply: English</option>
                <option value="Hinglish">Reply: Hinglish</option>
                <option value="Hindi">Reply: Hindi</option>
                <option value="Tamil">Reply: Tamil</option>
                <option value="Telugu">Reply: Telugu</option>
                <option value="Kannada">Reply: Kannada</option>
                <option value="Marathi">Reply: Marathi</option>
                <option value="Bengali">Reply: Bengali</option>
                <option value="Gujarati">Reply: Gujarati</option>
                <option value="Spanish">Reply: Spanish</option>
                <option value="Arabic">Reply: Arabic</option>
              </select>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECEF] bg-[#FAFAFC] px-3 py-1.5 text-xs font-medium text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={matchCustomerLang}
                  onChange={(e) => {
                    setMatchCustomerLang(e.target.checked);
                    if (!e.target.checked) setReplyLangOverride('English');
                    else setReplyLangOverride('auto');
                  }}
                  className="accent-[#0D9488]"
                />
                Match Customer Language
              </label>

              <button
                onClick={() => void handleGenerateReply()}
                disabled={generating}
                className="saas-btn-primary text-xs px-3.5 py-1.5"
              >
                <Sparkles size={13} />
                {generating ? 'Generating...' : 'Regenerate Reply'}
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Click 'Regenerate Reply' to craft an empathetic response in English, Hindi, or Hinglish..."
            className="w-full rounded-xl border border-[#DCECE8] bg-[#F3FAF8] p-3.5 text-sm text-[#0F172A] leading-relaxed focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button onClick={() => void handleCopy()} className="saas-btn-secondary text-xs">
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy Reply'}
              </button>
              <button
                onClick={() =>
                  void api.saveReplyDraft(selectedReview.id, draftText).then((r) => {
                    updateReviewInState(r.review);
                    pushToast({ type: 'info', title: 'Draft saved (re-approval required)' });
                  })
                }
                className="saas-btn-secondary text-xs"
              >
                Save Edits
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void handleApprove()}
                disabled={approving || !draftText.trim()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold border transition-colors ${
                  selectedReview.ownerApproved
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]'
                }`}
              >
                <ShieldCheck size={14} />
                {selectedReview.ownerApproved ? 'Owner Approved ✓' : 'Approve Reply'}
              </button>

              <button
                onClick={() => void handlePublish()}
                disabled={publishing || !selectedReview.ownerApproved}
                className="saas-btn-primary text-xs px-4 py-2"
                title={
                  selectedReview.ownerApproved
                    ? 'Publish approved reply directly to Google Business Profile'
                    : 'Owner approval is required before publishing'
                }
              >
                <Globe size={14} />
                {publishing ? 'Publishing...' : 'Publish to Google'}
              </button>
            </div>
          </div>

          {selectedReview.googleReplyText && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>
                Published reply recorded:{' '}
                <span className="font-medium">&ldquo;{selectedReview.googleReplyText}&rdquo;</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
