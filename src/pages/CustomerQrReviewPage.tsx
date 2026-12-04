import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Languages,
  MapPin,
  Mic,
  MicOff,
  PenLine,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
} from 'lucide-react';
import { api } from '../lib/api';
import { cleanText, validateSafeHttpUrl } from '../../shared/validation';
import type { QrCampaign, QrFeedbackType, QrVoiceSubmission } from '../../shared/types';

interface LanguageOption {
  label: string;
  nativeLabel: string;
  speechLang: string;
}

const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { label: 'Hinglish', nativeLabel: 'Hinglish (Hindi + Eng)', speechLang: 'en-IN' },
  { label: 'English', nativeLabel: 'English', speechLang: 'en-IN' },
  { label: 'Hindi', nativeLabel: 'हिन्दी (Hindi)', speechLang: 'hi-IN' },
  { label: 'Tamil', nativeLabel: 'தமிழ் (Tamil)', speechLang: 'ta-IN' },
  { label: 'Telugu', nativeLabel: 'తెలుగు (Telugu)', speechLang: 'te-IN' },
  { label: 'Kannada', nativeLabel: 'ಕನ್ನಡ (Kannada)', speechLang: 'kn-IN' },
  { label: 'Marathi', nativeLabel: 'मराठी (Marathi)', speechLang: 'mr-IN' },
  { label: 'Bengali', nativeLabel: 'বাংলা (Bengali)', speechLang: 'bn-IN' },
  { label: 'Gujarati', nativeLabel: 'ગુજરાતી (Gujarati)', speechLang: 'gu-IN' },
  { label: 'Spanish', nativeLabel: 'Español', speechLang: 'es-ES' },
  { label: 'Arabic', nativeLabel: 'العربية', speechLang: 'ar-SA' },
];

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [idx: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function CustomerQrReviewPage() {
  const { slug } = useParams<{ slug: string }>();

  const [campaign, setCampaign] = useState<QrCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [inputMode, setInputMode] = useState<QrFeedbackType | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageOption>(SUPPORTED_LANGUAGES[0]);
  const [customerName, setCustomerName] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [rawTranscription, setRawTranscription] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micStatus, setMicStatus] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedSubmission, setConfirmedSubmission] = useState<QrVoiceSubmission | null>(null);
  const [copied, setCopied] = useState(false);
  const [uploadedToBusiness, setUploadedToBusiness] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const timerRef = useRef<number | null>(null);
  const scannedOnceRef = useRef(false);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    let active = true;
    async function load() {
      if (!slug) {
        setLoadError('Invalid QR review link.');
        setLoading(false);
        return;
      }
      try {
        const found = await api.getPublicQrCampaign(slug);
        if (!active) return;
        if (!found) {
          setLoadError('This QR review link is inactive or does not exist.');
        } else {
          setCampaign(found);
          if (!scannedOnceRef.current) {
            scannedOnceRef.current = true;
            void api.recordQrScan(slug).catch(() => {});
          }
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load review page.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const stopRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setInterimText('');
  };

  const startRecording = async () => {
    setMicError(null);
    setMicStatus(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        'Live browser speech-to-text requires Chrome, Edge, or Safari on mobile/desktop. You can type your review below using "Write Your Review".'
      );
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      setMicError(
        'Microphone access was denied. Please enable microphone permission in your browser settings or switch to "Write Your Review".'
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = selectedLanguage.speechLang;

      recognition.onresult = (event) => {
        let finalChunk = '';
        let liveChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += piece;
          } else {
            liveChunk += piece;
          }
        }

        if (finalChunk.trim()) {
          setRawTranscription((prev) => `${prev ? `${prev.trim()} ` : ''}${finalChunk.trim()}`);
          setFeedbackText((prev) => `${prev ? `${prev.trim()} ` : ''}${finalChunk.trim()}`);
        }
        setInterimText(liveChunk);
      };

      recognition.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicError('Microphone permission blocked. Allow mic access or type your review.');
        } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setMicError(`Voice capture paused (${ev.error}). You can edit or type your text below.`);
        }
        stopRecording();
      };

      recognition.onend = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
        setInterimText('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      setMicStatus(`Listening in ${selectedLanguage.nativeLabel}... Speak naturally.`);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError('Could not start speech recognition. Please type your review below.');
      stopRecording();
    }
  };

  const handleRerecord = () => {
    stopRecording();
    setRawTranscription('');
    setFeedbackText('');
    setInterimText('');
    setMicStatus('Cleared previous recording. Tap the microphone whenever you are ready.');
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign || !inputMode) return;
    if (isRecording) stopRecording();

    const finalText = cleanText(feedbackText, 2000);
    if (finalText.length < 3) {
      setSubmitError('Please speak or write at least a few words before confirming.');
      return;
    }
    if (!consentAccepted) {
      setSubmitError('Please accept the recording & privacy consent checkbox to continue.');
      return;
    }

    const safeCustomerName = cleanText(customerName, 100);
    const safeTranscript = cleanText(rawTranscription, 2500);

    setSubmitError(null);
    setSubmitting(true);
    try {
      const saved = await api.submitPublicQrFeedback({
        campaign,
        feedbackType: inputMode,
        originalLanguage: selectedLanguage.label,
        transcription: inputMode === 'voice' ? safeTranscript || finalText : undefined,
        feedbackText: finalText,
        customerName: safeCustomerName || undefined,
        consentAccepted: true,
      });
      setConfirmedSubmission(saved);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save your feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const getResolvedGoogleUrl = (c: QrCampaign): string => {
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
  };

  const handleCopyText = async () => {
    if (!confirmedSubmission?.feedbackText) return;
    await navigator.clipboard.writeText(confirmedSubmission.feedbackText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmitYourReviews = () => {
    if (!campaign || !confirmedSubmission) return;
    if (confirmedSubmission.feedbackText && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(confirmedSubmission.feedbackText)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        })
        .catch(() => {});
    }
    void api.markQrContinuedToGoogle(campaign.slug, confirmedSubmission.id).catch(() => {});
    void api
      .promoteQrSubmissionToReview(campaign.slug, confirmedSubmission.id, rating)
      .then(() => {
        setUploadedToBusiness(true);
      })
      .catch(() => {});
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
    <div className="min-h-screen bg-gradient-to-b from-[#E6F6F3] via-[#F3FAF8] to-white px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-md space-y-4">
        {/* Storefront Header Card */}
        <div className="rounded-3xl bg-gradient-to-br from-[#072F34] via-[#0B4F4F] to-[#0D9488] p-5 sm:p-6 text-white shadow-elevated">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles size={11} className="text-amber-300" />
              QR Voice &amp; Text Feedback
            </span>
            <span className="text-[11px] font-medium text-teal-100">{campaign.businessType}</span>
          </div>

          <h1 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
            {campaign.businessName}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-teal-100/90">
            <MapPin size={12} />
            {campaign.city ? `${campaign.city} · ` : ''}
            {campaign.campaignName}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-white/85">
            Share your honest experience in your own words — by voice or text, in the language you
            feel most comfortable with.
          </p>
        </div>

        {/* Confirmed State -> Continue to Google Reviews */}
        {confirmedSubmission ? (
          <div className="saas-card p-6 space-y-5 animate-fade-in-up">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={22} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Thank you! Your feedback is saved.
                </h2>
                <p className="mt-1 text-xs text-[#475569]">
                  Your exact words have been shared privately with {campaign.businessName}. Nothing
                  was changed or posted automatically.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCECE8] bg-[#F3FAF8] p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#5A706B]">
                <span className="font-semibold">
                  Your Confirmed Feedback ({confirmedSubmission.originalLanguage})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied!' : 'Copy Text'}
                </button>
              </div>
              <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {confirmedSubmission.feedbackText}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <a
                href={getResolvedGoogleUrl(campaign)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleSubmitYourReviews}
                className="saas-btn-primary w-full rounded-2xl py-3.5 text-sm font-bold"
              >
                Submit Your Reviews
                <ExternalLink size={15} />
              </a>

              {uploadedToBusiness && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-semibold text-emerald-700">
                  Uploaded to {campaign.businessName}&apos;s Business Reviews &amp; copied to
                  clipboard!
                </div>
              )}

              <p className="text-[11px] text-center text-[#5A706B] leading-relaxed px-2">
                Directly adds your confirmed review to {campaign.businessName}&apos;s Business
                Reviews page, copies your text, and opens Google in a new tab if you also wish to
                post it publicly using your own Google account.
              </p>

              <button
                type="button"
                onClick={() => {
                  setConfirmedSubmission(null);
                  setInputMode(null);
                  setFeedbackText('');
                  setRawTranscription('');
                  setRating(5);
                  setUploadedToBusiness(false);
                  setConsentAccepted(false);
                }}
                className="w-full text-center text-xs font-semibold text-[#0D9488] hover:underline pt-1"
              >
                Share another piece of feedback
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmSubmit} className="saas-card p-5 sm:p-6 space-y-5">
            {/* Step 1: Choose Voice or Written */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5A706B]">
                1. Choose how to share your review
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('voice');
                    setSubmitError(null);
                  }}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    inputMode === 'voice'
                      ? 'border-[#0D9488] bg-[#E6F6F3] shadow-sm'
                      : 'border-[#DCECE8] bg-white hover:border-[#5EEAD4]'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      inputMode === 'voice'
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-[#E6F6F3] text-[#0D9488]'
                    }`}
                  >
                    <Mic size={19} />
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#0F172A]">Speak Your Review</p>
                  <p className="mt-0.5 text-[11px] text-[#5A706B]">
                    Voice-to-text in Hindi, English &amp; more
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopRecording();
                    setInputMode('written');
                    setSubmitError(null);
                  }}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    inputMode === 'written'
                      ? 'border-[#0D9488] bg-[#E6F6F3] shadow-sm'
                      : 'border-[#DCECE8] bg-white hover:border-[#5EEAD4]'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      inputMode === 'written'
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-[#E6F6F3] text-[#0D9488]'
                    }`}
                  >
                    <PenLine size={19} />
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#0F172A]">Write Your Review</p>
                  <p className="mt-0.5 text-[11px] text-[#5A706B]">
                    Type your honest feedback directly
                  </p>
                </button>
              </div>
            </div>

            {inputMode && (
              <>
                {/* Language Selector */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                    <Languages size={14} className="text-[#0D9488]" />
                    2. Select Your Language
                  </label>
                  <select
                    value={selectedLanguage.label}
                    onChange={(e) => {
                      const next =
                        SUPPORTED_LANGUAGES.find((l) => l.label === e.target.value) ||
                        SUPPORTED_LANGUAGES[0];
                      setSelectedLanguage(next);
                      if (isRecording) stopRecording();
                    }}
                    className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] px-3 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.label} value={lang.label}>
                        {lang.nativeLabel}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Voice Recorder Panel */}
                {inputMode === 'voice' && (
                  <div className="rounded-2xl border border-[#BEE5DC] bg-[#F3FAF8] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          Multilingual Speech-to-Text
                        </p>
                        <p className="text-[11px] text-[#5A706B]">
                          Your exact spoken words appear below without rewriting.
                        </p>
                      </div>
                      {isRecording && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 tabular-nums">
                          <span className="h-2 w-2 rounded-full bg-rose-600 animate-ping" />
                          {Math.floor(recordingSeconds / 60)}:
                          {String(recordingSeconds % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isRecording ? (
                        <button
                          type="button"
                          onClick={() => void startRecording()}
                          className="saas-btn-primary flex-1 rounded-xl py-2.5 text-xs sm:text-sm"
                        >
                          <Mic size={16} />
                          {feedbackText ? 'Continue Speaking' : 'Tap to Speak'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-rose-700 transition-colors"
                        >
                          <Square size={14} className="fill-white" />
                          Stop Recording
                        </button>
                      )}

                      {(feedbackText || rawTranscription) && (
                        <button
                          type="button"
                          onClick={handleRerecord}
                          className="saas-btn-secondary rounded-xl px-3 py-2.5 text-xs"
                        >
                          <RotateCcw size={14} />
                          Re-record
                        </button>
                      )}
                    </div>

                    {!speechSupported && !micError && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                        <MicOff size={14} className="shrink-0 mt-0.5" />
                        <span>
                          Speech-to-text is unavailable in this browser. You can type your feedback
                          directly below.
                        </span>
                      </div>
                    )}

                    {micStatus && !micError && (
                      <p className="text-[11px] font-medium text-[#0F766E]">{micStatus}</p>
                    )}

                    {micError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-700">
                        {micError}
                      </div>
                    )}

                    {interimText && (
                      <p className="rounded-xl bg-white/80 border border-[#DCECE8] px-3 py-2 text-xs italic text-[#5A706B]">
                        Listening: {interimText}...
                      </p>
                    )}
                  </div>
                )}

                {/* Editable Review Text */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F172A]">
                    3. Review &amp; Edit Your Feedback
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder={
                      inputMode === 'voice'
                        ? 'Your transcribed words will appear here. You can edit any word freely...'
                        : `Write your honest feedback in ${selectedLanguage.label}...`
                    }
                    className="w-full rounded-2xl border border-[#DCECE8] bg-[#F8FCFB] p-3.5 text-sm text-[#0F172A] leading-relaxed focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  />
                  <p className="text-[11px] text-[#5A706B]">
                    We preserve your exact opinions without inventing or rewriting your message.
                  </p>
                </div>

                {/* Star Rating */}
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Your Experience Rating
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                          star <= rating
                            ? 'border-amber-300 bg-amber-50 text-amber-500'
                            : 'border-[#DCECE8] bg-[#F8FCFB] text-slate-300'
                        }`}
                        aria-label={`Rate ${star} out of 5 stars`}
                      >
                        <Star size={16} fill={star <= rating ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-semibold text-[#5A706B]">{rating} / 5</span>
                  </div>
                </div>

                {/* Optional Name */}
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Your Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Leave blank to stay anonymous"
                    className="w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] px-3 py-2 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Clear Mic Permission, Consent & Privacy Notice */}
                <label className="flex items-start gap-2.5 rounded-2xl border border-[#DCECE8] bg-[#F3FAF8] p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#0D9488] shrink-0"
                  />
                  <span className="text-[11px] text-[#334155] leading-relaxed">
                    <strong className="text-[#0F172A] inline-flex items-center gap-1">
                      <ShieldCheck size={12} className="text-[#0D9488]" /> Privacy &amp; Voice
                      Consent:
                    </strong>{' '}
                    I consent to my microphone speech-to-text transcription and feedback being saved
                    privately for this business. No audio files are stored, no incentives are
                    offered, and posting publicly on Google afterwards is completely optional.
                  </span>
                </label>

                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="saas-btn-primary w-full rounded-2xl py-3.5 text-sm font-bold"
                >
                  {submitting ? 'Saving Your Feedback...' : 'Confirm & Continue'}
                </button>
              </>
            )}
          </form>
        )}

        <p className="text-center text-[10px] text-[#5A706B] pb-4">
          Powered by AI Review Manager · Private feedback is separate from public Google reviews
        </p>
      </div>
    </div>
  );
}
