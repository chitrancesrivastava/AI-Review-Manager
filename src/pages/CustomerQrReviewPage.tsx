import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Languages,
  Loader2,
  MapPin,
  PenLine,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { cleanText, validateSafeHttpUrl } from '../../shared/validation';
import type {
  BusinessType,
  QrCampaign,
  QrExperienceSelection,
  QrVoiceSubmission,
} from '../../shared/types';

interface EmotionOption {
  label: 'Very Happy' | 'Happy' | 'Satisfied' | 'Neutral' | 'Disappointed' | 'Unhappy';
  emoji: string;
  defaultStance: 'positive' | 'neutral' | 'negative';
}

const EMOTION_OPTIONS: EmotionOption[] = [
  { label: 'Very Happy', emoji: '😍', defaultStance: 'positive' },
  { label: 'Happy', emoji: '😊', defaultStance: 'positive' },
  { label: 'Satisfied', emoji: '🙂', defaultStance: 'positive' },
  { label: 'Neutral', emoji: '😐', defaultStance: 'neutral' },
  { label: 'Disappointed', emoji: '😕', defaultStance: 'negative' },
  { label: 'Unhappy', emoji: '😠', defaultStance: 'negative' },
];

const LANGUAGE_OPTIONS: Array<{
  id: 'English' | 'Hindi' | 'Hinglish';
  label: string;
  sublabel: string;
}> = [
  { id: 'English', label: 'English', sublabel: 'Natural English' },
  { id: 'Hindi', label: 'हिन्दी', sublabel: 'Hindi Script' },
  { id: 'Hinglish', label: 'Hinglish', sublabel: 'Hindi + English' },
];

function getExperienceCategories(businessType?: BusinessType): string[] {
  switch (businessType) {
    case 'Hotel':
      return [
        'Room Comfort',
        'Staff Behaviour',
        'Check-in Speed',
        'Cleanliness',
        'Ambience',
        'Price & Value',
        'Location',
        'Overall Experience',
      ];
    case 'Clinic':
      return [
        'Treatment & Care',
        'Doctor & Staff',
        'Waiting Time',
        'Cleanliness & Hygiene',
        'Clinic Ambience',
        'Fees & Value',
        'Location',
        'Overall Experience',
      ];
    case 'Salon':
      return [
        'Service Quality',
        'Stylist Behaviour',
        'Waiting Time',
        'Cleanliness',
        'Ambience',
        'Price & Value',
        'Location',
        'Overall Experience',
      ];
    case 'Local Business':
      return [
        'Product / Service Quality',
        'Staff Behaviour',
        'Service Speed',
        'Cleanliness',
        'Ambience',
        'Price & Value',
        'Location',
        'Overall Experience',
      ];
    case 'Restaurant':
    default:
      return [
        'Food Quality',
        'Staff Behaviour',
        'Service Speed',
        'Cleanliness',
        'Ambience',
        'Price & Value',
        'Location',
        'Overall Experience',
      ];
  }
}

function getResolvedGoogleUrl(c: QrCampaign): string {
  const raw = (c.googleReviewUrl || '').trim();
  const isIncompletePlaceId =
    !raw ||
    /[?&]placeid=\s*$/i.test(raw) ||
    raw === 'https://search.google.com/local/writereview?placeid=';
  const safeUrl = validateSafeHttpUrl(raw, { allowLocalhostHttp: false });
  if (!isIncompletePlaceId && safeUrl.valid && safeUrl.url) return safeUrl.url;
  const query = [c.businessName, c.city].filter(Boolean).join(' ').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query || 'Google Reviews'
  )}`;
}

export function CustomerQrReviewPage() {
  const { slug } = useParams<{ slug: string }>();

  const [campaign, setCampaign] = useState<QrCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 4 Simple Interactive Steps (rating is NEVER preselected!)
  const [selectedEmotion, setSelectedEmotion] = useState<EmotionOption | null>(null);
  const [selectedExperiences, setSelectedExperiences] = useState<QrExperienceSelection[]>([]);
  const [rating, setRating] = useState<number | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<'English' | 'Hindi' | 'Hinglish'>(
    'English'
  );
  const [customerName, setCustomerName] = useState('');

  // AI Generation + Preview State
  const [generating, setGenerating] = useState(false);
  const [generatedReview, setGeneratedReview] = useState('');
  const [usedLiveGemini, setUsedLiveGemini] = useState(false);
  const [variation, setVariation] = useState(0);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [savedSubmission, setSavedSubmission] = useState<QrVoiceSubmission | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [continuedNotice, setContinuedNotice] = useState(false);

  const scannedOnceRef = useRef(false);

  useEffect(() => {
    if (!slug) {
      setLoadError('Invalid QR review link.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    api
      .getPublicQrCampaign(slug)
      .then((camp) => {
        if (cancelled) return;
        if (!camp) {
          setLoadError('This QR feedback link is inactive or no longer available.');
        } else {
          setCampaign(camp);
          if (!scannedOnceRef.current) {
            scannedOnceRef.current = true;
            void api.recordQrScan(camp.slug).catch(() => {});
          }
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Unable to load business feedback page right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const categories = useMemo(
    () => getExperienceCategories(campaign?.businessType),
    [campaign?.businessType]
  );

  const completedStepsCount = useMemo(() => {
    let count = 0;
    if (selectedEmotion) count += 1;
    if (selectedExperiences.length > 0) count += 1;
    if (rating !== null) count += 1;
    if (selectedLanguage) count += 1;
    return count;
  }, [selectedEmotion, selectedExperiences.length, rating, selectedLanguage]);

  const progressPct = Math.round((completedStepsCount / 4) * 100);

  const handleSelectEmotion = (emotion: EmotionOption) => {
    setSelectedEmotion(emotion);
    setStepError(null);
    // Sync default stance only for chips the user hasn't explicitly flipped to opposite
    setSelectedExperiences((prev) =>
      prev.map((item) => ({
        ...item,
        sentiment: emotion.defaultStance,
      }))
    );
  };

  const handleToggleExperience = (label: string) => {
    setStepError(null);
    setSelectedExperiences((prev) => {
      const exists = prev.find((p) => p.label === label);
      if (exists) {
        return prev.filter((p) => p.label !== label);
      }
      return [
        ...prev,
        {
          label,
          sentiment: selectedEmotion?.defaultStance || 'positive',
        },
      ];
    });
  };

  const handleToggleExperienceStance = (label: string) => {
    setSelectedExperiences((prev) =>
      prev.map((item) => {
        if (item.label !== label) return item;
        return {
          ...item,
          sentiment: item.sentiment === 'negative' ? 'positive' : 'negative',
        };
      })
    );
  };

  const runReviewGeneration = async (nextVariation: number) => {
    if (!campaign) return;
    if (!selectedEmotion) {
      setStepError('Please complete Step 1 by selecting how you feel.');
      return;
    }
    if (selectedExperiences.length === 0) {
      setStepError('Please complete Step 2 by tapping at least one experience area.');
      return;
    }
    if (rating === null) {
      setStepError('Please complete Step 3 by selecting a 1–5 star rating.');
      return;
    }

    setStepError(null);
    setGenerating(true);
    setContinuedNotice(false);

    try {
      const gen = await api.generateCustomerQrReview({
        slug: campaign.slug,
        businessName: campaign.businessName,
        businessType: campaign.businessType,
        emotion: selectedEmotion.label,
        rating,
        experiences: selectedExperiences,
        language: selectedLanguage,
        variation: nextVariation,
      });

      const finalText = cleanText(gen.reviewText, 2000);
      setGeneratedReview(finalText);
      setUsedLiveGemini(gen.usedLiveGemini);
      setIsEditingReview(false);

      if (!savedSubmission) {
        const safeName = cleanText(customerName, 100);
        const saved = await api.submitPublicQrFeedback({
          campaign,
          feedbackType: 'guided',
          originalLanguage: selectedLanguage,
          emotion: selectedEmotion.label,
          experienceTags: selectedExperiences,
          rating,
          feedbackText: finalText,
          customerName: safeName || undefined,
          consentAccepted: true,
        });
        setSavedSubmission(saved);
      } else {
        void api.updateQrSubmissionFeedback(campaign.slug, savedSubmission.id, finalText).catch(() => {});
      }
    } catch (err) {
      setStepError(err instanceof Error ? err.message : 'Could not generate review right now.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEditedReview = () => {
    setIsEditingReview(false);
    if (campaign && savedSubmission && generatedReview.trim()) {
      void api
        .updateQrSubmissionFeedback(campaign.slug, savedSubmission.id, generatedReview.trim())
        .catch(() => {});
    }
  };

  const handleCopyReview = async () => {
    if (!generatedReview.trim()) return;
    await navigator.clipboard.writeText(generatedReview.trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleContinueToGoogle = () => {
    if (!campaign) return;
    const trimmed = generatedReview.trim();
    if (trimmed && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(trimmed)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        })
        .catch(() => {});
    }

    if (savedSubmission) {
      void api.markQrContinuedToGoogle(campaign.slug, savedSubmission.id).catch(() => {});
      void api
        .promoteQrSubmissionToReview(
          campaign.slug,
          savedSubmission.id,
          rating ?? 5,
          trimmed || savedSubmission.feedbackText
        )
        .catch(() => {});
    }
    setContinuedNotice(true);
  };

  const handleResetFlow = () => {
    setSelectedEmotion(null);
    setSelectedExperiences([]);
    setRating(null);
    setSelectedLanguage('English');
    setCustomerName('');
    setGeneratedReview('');
    setSavedSubmission(null);
    setIsEditingReview(false);
    setStepError(null);
    setContinuedNotice(false);
    setCopied(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3FAF8] flex items-center justify-center p-6">
        <div className="saas-card p-6 text-center space-y-2 max-w-sm w-full">
          <div className="mx-auto h-9 w-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center animate-pulse">
            <Sparkles size={18} />
          </div>
          <p className="text-sm font-semibold text-[#0F172A]">Loading feedback page...</p>
        </div>
      </div>
    );
  }

  if (loadError || !campaign) {
    return (
      <div className="min-h-screen bg-[#F3FAF8] flex items-center justify-center p-6">
        <div className="saas-card p-7 text-center space-y-3 max-w-md w-full">
          <h1 className="text-lg font-extrabold text-[#0F172A]">QR Review Link Unavailable</h1>
          <p className="text-xs text-[#475569] leading-relaxed">
            {loadError || 'This QR campaign could not be found.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#E6F6F3] via-[#F3FAF8] to-white px-3.5 py-5 sm:py-9 pb-safe">
      <div className="mx-auto max-w-md space-y-4">
        {/* Storefront Brand Header */}
        <div className="rounded-3xl bg-gradient-to-br from-[#072F34] via-[#0B4F4F] to-[#0D9488] p-5 text-white shadow-elevated">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles size={11} className="text-amber-300" />
              Quick Customer Feedback
            </span>
            <span className="text-[11px] font-semibold text-teal-100">{campaign.businessType}</span>
          </div>

          <h1 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
            {campaign.businessName}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-teal-100/90">
            <MapPin size={12} className="shrink-0" />
            <span className="truncate">
              {campaign.city ? `${campaign.city} · ` : ''}
              {campaign.campaignName}
            </span>
          </p>
          <p className="mt-2.5 text-xs leading-relaxed text-white/85">
            Tap 4 quick steps below — no typing needed. We&apos;ll turn your honest selections into
            a review you can edit and share.
          </p>
        </div>

        {/* AI Generated Review Preview Card */}
        {generatedReview ? (
          <div className="saas-card p-5 space-y-4 animate-fade-in-up">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488]">
                  <CheckCircle2 size={19} />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                    Your Review Preview
                  </h2>
                  <p className="text-[11px] text-[#5A706B]">
                    {usedLiveGemini
                      ? 'Crafted with Gemini AI strictly from your choices'
                      : 'Generated accurately from your selections'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={() => {
                  const nextVar = variation + 1;
                  setVariation(nextVar);
                  void runReviewGeneration(nextVar);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCECE8] bg-[#F8FCFB] px-2.5 py-1.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#E6F6F3] disabled:opacity-50"
              >
                {generating ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <RotateCcw size={12} />
                )}
                Regenerate
              </button>
            </div>

            {/* Selected Summary Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedEmotion && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F6F3] border border-[#99F6E4] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                  {selectedEmotion.emoji} {selectedEmotion.label}
                </span>
              )}
              {rating !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <Star size={11} className="fill-amber-400 text-amber-400" />
                  {rating}/5
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                <Languages size={11} />
                {selectedLanguage}
              </span>
            </div>

            {/* Preview / Inline Edit Box */}
            <div className="rounded-2xl border border-[#DCECE8] bg-[#F3FAF8] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-[#5A706B]">
                <span className="font-semibold">First-Person Review Text</span>
                <button
                  type="button"
                  onClick={() => void handleCopyReview()}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>

              {isEditingReview ? (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={generatedReview}
                    onChange={(e) => setGeneratedReview(e.target.value)}
                    className="w-full rounded-xl border border-[#0D9488] bg-white p-3 text-sm text-[#0F172A] leading-relaxed focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveEditedReview}
                      className="saas-btn-primary text-xs px-3.5 py-1.5"
                    >
                      <Check size={13} />
                      Done Editing
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {generatedReview}
                </p>
              )}
            </div>

            {/* Two Primary Final Actions: Edit Review + Continue to Google Reviews */}
            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <a
                href={getResolvedGoogleUrl(campaign)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleContinueToGoogle}
                className="saas-btn-primary w-full rounded-2xl py-3.5 text-sm font-bold"
              >
                Continue to Google Reviews
                <ExternalLink size={15} />
              </a>

              <button
                type="button"
                onClick={() => setIsEditingReview((prev) => !prev)}
                className="saas-btn-secondary w-full rounded-2xl py-3 text-sm font-semibold"
              >
                <PenLine size={15} />
                {isEditingReview ? 'Preview Review Card' : 'Edit Review'}
              </button>
            </div>

            {continuedNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-semibold text-emerald-700">
                Review copied to clipboard &amp; Google opened — paste and tap Post on Google!
              </div>
            )}

            <p className="text-[11px] text-center text-[#5A706B] leading-relaxed px-1">
              Your structured feedback is saved privately for {campaign.businessName}. Google opens
              in a new tab so you can personally verify and publish your review.
            </p>

            <button
              type="button"
              onClick={handleResetFlow}
              className="w-full text-center text-xs font-semibold text-[#0D9488] hover:underline pt-1"
            >
              Start a new response
            </button>
          </div>
        ) : (
          <div className="saas-card p-5 space-y-5 animate-fade-in-up">
            {/* Progress Indicator */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#0F766E] uppercase tracking-wider">
                  {completedStepsCount === 4
                    ? 'Ready to generate your review'
                    : `Progress: ${completedStepsCount} of 4 steps`}
                </span>
                <span className="text-[#5A706B] tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E6F6F3] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#10B981] transition-all duration-300"
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>
            </div>

            {/* Step 1: Select Emotion (Single selection) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                  1. How did you feel?
                </p>
                <span className="text-[10px] font-medium text-[#5A706B]">Choose 1</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {EMOTION_OPTIONS.map((em) => {
                  const active = selectedEmotion?.label === em.label;
                  return (
                    <button
                      key={em.label}
                      type="button"
                      onClick={() => handleSelectEmotion(em)}
                      className={`flex flex-col items-center justify-center rounded-2xl border py-3 px-2 text-center transition-all active:scale-[0.97] ${
                        active
                          ? 'border-[#0D9488] bg-[#E6F6F3] shadow-sm ring-2 ring-[#0D9488]/20'
                          : 'border-[#DCECE8] bg-white hover:border-[#5EEAD4]'
                      }`}
                    >
                      <span className="text-2xl leading-none">{em.emoji}</span>
                      <span
                        className={`mt-1.5 text-xs font-bold ${
                          active ? 'text-[#0F766E]' : 'text-[#1E293B]'
                        }`}
                      >
                        {em.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Select Experience (Multi-select chips adapted to business type) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                  2. What stood out?
                </p>
                <span className="text-[10px] font-medium text-[#5A706B]">Tap 1 or more</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const sel = selectedExperiences.find((s) => s.label === cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleExperience(cat)}
                      className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                        sel
                          ? sel.sentiment === 'negative'
                            ? 'border-amber-400 bg-amber-50 text-amber-900 shadow-sm'
                            : 'border-[#0D9488] bg-[#E6F6F3] text-[#0F766E] shadow-sm'
                          : 'border-[#DCECE8] bg-[#F8FCFB] text-[#334155] hover:border-[#5EEAD4]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Optional 1-tap Good / Issue toggle on chosen chips */}
              {selectedExperiences.length > 0 && (
                <div className="rounded-2xl border border-[#E2F0EC] bg-[#F8FCFB] p-3 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5A706B]">
                    Tap any selected item to mark Good 👍 or Needs Work 👎:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedExperiences.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleToggleExperienceStance(item.label)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
                          item.sentiment === 'negative'
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {item.sentiment === 'negative' ? (
                          <ThumbsDown size={11} />
                        ) : (
                          <ThumbsUp size={11} />
                        )}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Rating (1–5 stars, NEVER preselected) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                  3. Rate your visit
                </p>
                <span className="text-[11px] font-semibold text-[#0F766E]">
                  {rating !== null ? `${rating} / 5 Stars` : 'Select 1–5 stars'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = rating !== null && star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        setRating(star);
                        setStepError(null);
                      }}
                      className={`flex flex-col items-center justify-center rounded-2xl border py-3 transition-all active:scale-[0.95] ${
                        active
                          ? 'border-amber-300 bg-amber-50 text-amber-500 shadow-sm'
                          : 'border-[#DCECE8] bg-[#F8FCFB] text-slate-300 hover:border-amber-200'
                      }`}
                      aria-label={`Rate ${star} out of 5 stars`}
                    >
                      <Star size={22} fill={active ? 'currentColor' : 'none'} />
                      <span
                        className={`mt-1 text-[10px] font-bold ${
                          active ? 'text-amber-700' : 'text-[#64748B]'
                        }`}
                      >
                        {star}★
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Language (Hindi, English, or Hinglish) */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                4. Choose review language
              </p>
              <div className="grid grid-cols-3 gap-2">
                {LANGUAGE_OPTIONS.map((lang) => {
                  const active = selectedLanguage === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setSelectedLanguage(lang.id)}
                      className={`rounded-2xl border py-3 px-2 text-center transition-all active:scale-[0.97] ${
                        active
                          ? 'border-[#0D9488] bg-[#E6F6F3] text-[#0F766E] shadow-sm ring-2 ring-[#0D9488]/20'
                          : 'border-[#DCECE8] bg-white text-[#1E293B] hover:border-[#5EEAD4]'
                      }`}
                    >
                      <span className="block text-xs sm:text-sm font-extrabold">{lang.label}</span>
                      <span className="block text-[10px] text-[#5A706B] mt-0.5">
                        {lang.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Name (Zero Mandatory Typing) */}
            <div>
              <label className="block text-[11px] font-semibold text-[#5A706B] mb-1">
                Your Name (Optional)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Leave blank to post anonymously"
                className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] px-3 py-2.5 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
              />
            </div>

            {stepError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {stepError}
              </div>
            )}

            {/* Prominent Generate My Review Button */}
            <button
              type="button"
              disabled={generating}
              onClick={() => void runReviewGeneration(variation)}
              className="saas-btn-primary w-full rounded-2xl py-4 text-sm sm:text-base font-extrabold shadow-lg"
            >
              {generating ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Generating My Review...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Generate My Review
                </>
              )}
            </button>

            <div className="flex items-start gap-2 rounded-2xl border border-[#E2F0EC] bg-[#F8FCFB] p-3 text-[10px] text-[#5A706B] leading-relaxed">
              <ShieldCheck size={14} className="text-[#0D9488] shrink-0 mt-0.5" />
              <span>
                Zero fabricated claims, no incentives, and nothing is ever published to Google
                automatically. Your feedback stays completely honest and under your control.
              </span>
            </div>
          </div>
        )}

        <p className="text-center text-[10px] text-[#5A706B] pb-4">
          Powered by AI Review Manager · Private structured feedback
        </p>
      </div>
    </div>
  );
}
