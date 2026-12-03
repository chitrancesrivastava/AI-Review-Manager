import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Globe, Languages, ShieldAlert, Star } from 'lucide-react';
import type { DetectedLanguage, ReplyStatus, RiskLevel, SentimentType, TaskPriority } from '../../shared/types';

export function RatingStars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={i <= rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'fill-[#E5E7EB] text-[#E5E7EB]'}
        />
      ))}
    </div>
  );
}

export function SentimentBadge({ sentiment }: { sentiment?: SentimentType }) {
  if (!sentiment) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280]">
        Unanalyzed
      </span>
    );
  }
  const styles: Record<SentimentType, string> = {
    Positive: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
    Neutral: 'bg-amber-50 text-amber-700 border border-amber-200/70',
    Negative: 'bg-rose-50 text-rose-700 border border-rose-200/70',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${styles[sentiment]}`}>
      {sentiment}
    </span>
  );
}

export function LanguageBadge({ language }: { language?: DetectedLanguage }) {
  if (!language) return null;
  const styles: Record<DetectedLanguage, string> = {
    Hinglish: 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]',
    Hindi: 'bg-sky-50 text-sky-700 border border-sky-200',
    English: 'bg-slate-50 text-slate-700 border border-slate-200',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[language]}`}>
      <Languages size={11} />
      {language}
    </span>
  );
}

export function RiskBadge({ riskLevel }: { riskLevel?: RiskLevel }) {
  if (!riskLevel || riskLevel === 'low') return null;
  if (riskLevel === 'high') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
        <ShieldAlert size={11} />
        High Risk
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
      <AlertTriangle size={11} />
      Medium Risk
    </span>
  );
}

export function ReplyStatusBadge({ status }: { status: ReplyStatus }) {
  const map: Record<ReplyStatus, { label: string; cls: string; icon: React.ReactNode }> = {
    pending: {
      label: 'Pending Reply',
      cls: 'bg-slate-100 text-slate-700',
      icon: <Clock size={11} />,
    },
    draft_ready: {
      label: 'AI Draft Ready',
      cls: 'bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4]',
      icon: <Clock size={11} />,
    },
    approved: {
      label: 'Owner Approved',
      cls: 'bg-blue-50 text-blue-700 border border-blue-200',
      icon: <CheckCircle2 size={11} />,
    },
    published: {
      label: 'Published to Google',
      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      icon: <Globe size={11} />,
    },
    failed: {
      label: 'Publish Failed',
      cls: 'bg-rose-50 text-rose-700 border border-rose-200',
      icon: <AlertTriangle size={11} />,
    },
  };
  const info = map[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${info.cls}`}>
      {info.icon}
      {info.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const map: Record<TaskPriority, string> = {
    critical: 'bg-rose-600 text-white',
    high: 'bg-rose-50 text-rose-700 border border-rose-200',
    medium: 'bg-amber-50 text-amber-700 border border-amber-200',
    low: 'bg-slate-100 text-slate-600',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${map[priority]}`}>
      {priority}
    </span>
  );
}
