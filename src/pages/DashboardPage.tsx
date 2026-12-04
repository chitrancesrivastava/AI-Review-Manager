import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckSquare,
  Clock,
  Filter,
  Info,
  MessageSquare,
  Mic,
  PenLine,
  QrCode,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { LanguageBadge, RatingStars, ReplyStatusBadge, RiskBadge, SentimentBadge } from '../components/Badges';
import { ExportDataMenu } from '../components/ExportDataMenu';
import { api } from '../lib/api';

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DashboardPage() {
  const { data, selectedLocationId, isProductionMode, addTaskInState, pushToast } = useWorkspace();
  const navigate = useNavigate();

  const [recentFilter, setRecentFilter] = useState<'all' | 'pending' | 'high_risk'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'lowest' | 'risk'>('newest');
  const [cardFilter, setCardFilter] = useState<'all' | 'Negative' | 'Hinglish' | 'pending'>('all');

  const locationReviews = useMemo(() => {
    const all = data?.reviews || [];
    if (selectedLocationId === 'all') return all;
    return all.filter((r) => r.locationId === selectedLocationId);
  }, [data?.reviews, selectedLocationId]);

  const metrics = useMemo(() => {
    const total = locationReviews.length;
    const avg =
      total > 0
        ? Number((locationReviews.reduce((s, r) => s + r.rating, 0) / total).toFixed(1))
        : 0;
    const pending = locationReviews.filter((r) => r.replyStatus !== 'published').length;
    const highRisk = locationReviews.filter(
      (r) => r.analysis?.riskLevel === 'high' && r.replyStatus !== 'published'
    ).length;

    const sentiment = { Positive: 0, Neutral: 0, Negative: 0 };
    const language = { English: 0, Hindi: 0, Hinglish: 0 };
    for (const r of locationReviews) {
      const s =
        r.analysis?.sentiment ||
        (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral');
      sentiment[s] += 1;
      language[r.analysis?.detectedLanguage || 'English'] += 1;
    }

    return { total, avg, pending, highRisk, sentiment, language };
  }, [locationReviews]);

  const recentTableRows = useMemo(() => {
    return locationReviews
      .filter((r) => {
        if (recentFilter === 'pending') return r.replyStatus !== 'published';
        if (recentFilter === 'high_risk') return r.analysis?.riskLevel === 'high';
        return true;
      })
      .slice(0, 5);
  }, [locationReviews, recentFilter]);

  const customerReviewCards = useMemo(() => {
    const filtered = locationReviews.filter((r) => {
      if (cardFilter === 'Negative') return r.analysis?.sentiment === 'Negative' || r.rating <= 2;
      if (cardFilter === 'Hinglish') return r.analysis?.detectedLanguage === 'Hinglish';
      if (cardFilter === 'pending') return r.replyStatus !== 'published';
      return true;
    });

    return [...filtered]
      .sort((a, b) => {
        if (sortBy === 'lowest') return a.rating - b.rating;
        if (sortBy === 'risk') {
          const score = (x: typeof a) =>
            x.analysis?.riskLevel === 'high' ? 3 : x.analysis?.riskLevel === 'medium' ? 2 : 1;
          return score(b) - score(a);
        }
        return new Date(b.reviewCreatedAt).getTime() - new Date(a.reviewCreatedAt).getTime();
      })
      .slice(0, 6);
  }, [locationReviews, cardFilter, sortBy]);

  const monthlyTrend = data?.summary.monthlyTrend || [];
  const sentimentPieData = [
    { name: 'Positive', value: metrics.sentiment.Positive, color: '#10B981' },
    { name: 'Neutral', value: metrics.sentiment.Neutral, color: '#F59E0B' },
    { name: 'Negative', value: metrics.sentiment.Negative, color: '#EF4444' },
  ].filter((d) => d.value > 0);

  const quickConvertToTask = async (reviewId: string) => {
    const rev = locationReviews.find((r) => r.id === reviewId);
    if (!rev) return;
    try {
      const rec = rev.analysis?.recommendedActions?.[0];
      const { task } = await api.createTask({
        reviewId: rev.id,
        reviewerName: rev.reviewerName,
        locationId: rev.locationId,
        locationTitle: rev.locationTitle,
        title: rec?.problemDescription?.slice(0, 64) || `Follow up on ${rev.reviewerName}'s review`,
        problemDescription: rec?.problemDescription || rev.comment,
        suggestedSolution:
          rec?.suggestedSolution || 'Review customer feedback with shift lead and log corrective action.',
        assignedDepartment: rec?.department || 'Operations',
        priority: rec?.priority || (rev.rating <= 2 ? 'high' : 'medium'),
      });
      addTaskInState(task);
      pushToast({
        type: 'success',
        title: 'Converted to Action Task',
        description: `Assigned to ${task.assignedDepartment} in Action Center.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not create task',
        description: err instanceof Error ? err.message : 'Error creating task',
      });
    }
  };

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Business Overview & Export Bar */}
      <div className="saas-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[#0F172A]">
              {data?.business.businessName || 'Business Workspace'}
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                isProductionMode
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isProductionMode ? 'Live Supabase Data' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-[#5A706B]">
            {isProductionMode
              ? 'All metrics, reviews, AI replies, and action tasks below are persisted in Supabase.'
              : 'Viewing sample dataset in Demo Mode. Sign in with Supabase Auth for your live production workspace.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportDataMenu />
          <button
            onClick={() => navigate('/app/reviews')}
            className="saas-btn-primary text-xs px-3.5 py-2"
          >
            Manage Reviews
          </button>
        </div>
      </div>

      {/* Empty Production Workspace Prompt */}
      {isProductionMode && locationReviews.length === 0 && (
        <div className="rounded-2xl border border-[#BEE5DC] bg-[#F0FDFA] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">
              Your Supabase workspace is ready — no customer reviews recorded yet.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Add a verified location &amp; customer review in All Reviews, or connect Google
              Business Profile in Settings to sync automatically.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate('/app/reviews')}
              className="saas-btn-primary text-xs"
            >
              Add First Review
            </button>
            <button
              onClick={() => navigate('/app/settings')}
              className="saas-btn-secondary text-xs"
            >
              Configure Locations
            </button>
          </div>
        </div>
      )}
      {/* Demo / Risk Banner if high-risk pending */}
      {metrics.highRisk > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
              <AlertTriangle size={17} />
            </div>
            <div>
              <p className="text-sm font-semibold text-rose-900">
                Smart Risk Alert: {metrics.highRisk} high-risk review(s) require manual owner approval
              </p>
              <p className="text-xs text-rose-700">
                Sensitive complaints (food safety, medical, legal, or refund disputes) are locked from
                auto-publishing until you approve them.
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/app/reviews?filter=high_risk')}
            className="shrink-0 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
          >
            Review Flagged Items
          </button>
        </div>
      )}

      {/* Top Row: Reference-Inspired 2-Column Bento */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Card: Reviews Overview + Bar Chart */}
        <div className="xl:col-span-6 min-w-0 saas-card p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-semibold text-[#111827]">Reviews</h2>
                <span title="Synced reviews and rating volume across selected locations">
                  <Info size={14} className="text-[#9CA3AF]" />
                </span>
              </div>
              <span className="rounded-xl border border-[#EAECEF] bg-white px-3 py-1 text-xs font-medium text-[#4B5563]">
                Past 6 Months
              </span>
            </div>

            {/* Inner KPI Wells matching reference */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="saas-well light-sweep-card p-3.5 flex items-center gap-3.5 hover:border-[#99F6E4] transition-colors">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488]">
                  <MessageSquare size={18} />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#6B7280]">Total Reviews</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
                      {metrics.total}
                    </span>
                    <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600">
                      ↑ {data?.summary.totalReviewsDeltaPct ?? 0}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="saas-well light-sweep-card p-3.5 flex items-center gap-3.5 hover:border-[#99F6E4] transition-colors">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488]">
                  <Star size={18} />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#6B7280]">Avg Rating</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
                      {metrics.avg.toFixed(1)}
                    </span>
                    <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600">
                      ↑ {data?.summary.avgRatingDeltaPct ?? 0}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Pending & High Risk strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAFAFC] border border-[#F1F2F6] px-3.5 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-[#4B5563]">
                <Clock size={13} className="text-[#0D9488]" />
                <strong className="text-[#111827] tabular-nums">{metrics.pending}</strong> pending
                replies
              </span>
              <span className="text-[#6B7280]">
                Hinglish / Hindi:{' '}
                <strong className="text-[#111827] tabular-nums">
                  {metrics.language.Hinglish + metrics.language.Hindi}
                </strong>{' '}
                reviews
              </span>
            </div>
          </div>

          {/* Rounded Lavender & Electric Violet Bar Chart */}
          <div className="mt-5 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF0F4" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7280', fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9CA3AF', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: '#F0FDFA', radius: 8 }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #DCECE8',
                    boxShadow: '0 4px 16px rgba(16,24,40,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="reviews" name="Reviews" radius={[8, 8, 8, 8]} maxBarSize={44}>
                  {monthlyTrend.map((entry, idx) => (
                    <Cell
                      key={`bar-${idx}`}
                      fill={entry.isCurrent ? '#0D9488' : '#CCFBF1'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Card: Recent Reviews Table */}
        <div className="xl:col-span-6 min-w-0 saas-card p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
            <h2 className="text-base font-semibold text-[#111827]">Recent Reviews</h2>
            <select
              value={recentFilter}
              onChange={(e) => setRecentFilter(e.target.value as typeof recentFilter)}
              className="rounded-xl border border-[#EAECEF] bg-white px-3 py-1.5 text-xs font-medium text-[#4B5563] focus:outline-none"
            >
              <option value="all">All Recent</option>
              <option value="pending">Pending Reply</option>
              <option value="high_risk">High Risk Only</option>
            </select>
          </div>

          {/* Mobile Recent Reviews Cards */}
          <div className="sm:hidden mt-2 divide-y divide-[#F3F4F6] flex-1">
            {recentTableRows.map((rev) => (
              <button
                key={rev.id}
                type="button"
                onClick={() => navigate(`/app/analysis/${rev.id}`)}
                className="w-full py-3 text-left flex items-start justify-between gap-2.5 active:bg-[#F3FAF8]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <img
                    src={
                      rev.reviewerPhotoUrl ||
                      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                        rev.reviewerName
                      )}`
                    }
                    alt={rev.reviewerName}
                    className="h-8 w-8 rounded-full bg-[#F3F4F6] object-cover shrink-0 mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-semibold text-[#111827] truncate">
                        {rev.reviewerName}
                      </p>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#111827] tabular-nums shrink-0">
                        <Star size={11} className="fill-[#F59E0B] text-[#F59E0B]" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#4B5563] line-clamp-2">{rev.comment}</p>
                  </div>
                </div>
                <div className="shrink-0">
                  {rev.analysis?.riskLevel === 'high' ? (
                    <RiskBadge riskLevel="high" />
                  ) : (
                    <SentimentBadge sentiment={rev.analysis?.sentiment} />
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="hidden sm:block mt-2 overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] font-medium text-[#9CA3AF] border-b border-[#F3F4F6]">
                  <th className="py-2.5 pr-3 font-medium">Customer info</th>
                  <th className="py-2.5 px-2 font-medium">Rating</th>
                  <th className="py-2.5 px-2 font-medium">Review</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {recentTableRows.map((rev) => (
                  <tr
                    key={rev.id}
                    onClick={() => navigate(`/app/analysis/${rev.id}`)}
                    className="group cursor-pointer hover:bg-[#FAFAFC] transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={
                            rev.reviewerPhotoUrl ||
                            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                              rev.reviewerName
                            )}`
                          }
                          alt={rev.reviewerName}
                          className="h-7 w-7 rounded-full bg-[#F3F4F6] object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#111827] truncate max-w-[115px] group-hover:text-[#6338F6]">
                            {rev.reviewerName}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] truncate max-w-[115px]">
                            {rev.analysis?.detectedLanguage || 'English'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#111827] tabular-nums">
                        <Star size={12} className="fill-[#F59E0B] text-[#F59E0B]" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <p className="text-xs text-[#4B5563] line-clamp-1 max-w-[210px]">
                        {rev.comment}
                      </p>
                    </td>
                    <td className="py-3 pl-2 text-right whitespace-nowrap">
                      {rev.analysis?.riskLevel === 'high' ? (
                        <RiskBadge riskLevel="high" />
                      ) : (
                        <SentimentBadge sentiment={rev.analysis?.sentiment} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-[#F3F4F6] flex justify-end">
            <button
              onClick={() => navigate('/app/reviews')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
            >
              Open All Reviews <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Middle Row: Sentiment Distribution & Rating Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 min-w-0 saas-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Sentiment Distribution</h2>
              <p className="text-xs text-[#6B7280]">AI-classified across synced reviews</p>
            </div>
            <button
              onClick={() => navigate('/app/insights')}
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Deep Insights
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentPieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={40}
                    outerRadius={62}
                    paddingAngle={3}
                  >
                    {sentimentPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {[
                { label: 'Positive', count: metrics.sentiment.Positive, dot: 'bg-emerald-500' },
                { label: 'Neutral', count: metrics.sentiment.Neutral, dot: 'bg-amber-500' },
                { label: 'Negative', count: metrics.sentiment.Negative, dot: 'bg-rose-500' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-xl bg-[#FAFAFC] border border-[#F1F2F6] px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-[#374151]">
                    <span className={`h-2 w-2 rounded-full ${row.dot}`} />
                    {row.label}
                  </span>
                  <span className="font-bold text-[#111827] tabular-nums">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 min-w-0 saas-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Rating Trend</h2>
              <p className="text-xs text-[#6B7280]">Average monthly customer rating (1.0 – 5.0)</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F6F3] px-2.5 py-1 text-xs font-medium text-[#0D9488]">
              <TrendingUp size={13} /> Live Trend
            </span>
          </div>

          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="ratingFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF0F4" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                <YAxis domain={[0, 5]} axisLine={false} tickLine={false} tick={{ fill: '#9CA3AF', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #DCECE8',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avgRating"
                  name="Avg Rating"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  fill="url(#ratingFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* QR Voice Reviews Summary Strip */}
      <div className="saas-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488]">
            <QrCode size={21} />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
              QR Voice Review System
            </h2>
            <p className="text-xs text-[#5A706B]">
              Private multilingual voice &amp; text feedback collected via storefront QR codes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-1.5 text-xs">
            <ScanLine size={14} className="text-[#0D9488]" />
            <strong className="text-[#0F172A] tabular-nums">
              {(data?.qrCampaigns || []).reduce((s, c) => s + (c.scanCount || 0), 0)}
            </strong>
            <span className="text-[#5A706B]">QR Scans</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <Mic size={14} className="text-sky-600" />
            <strong className="text-[#0F172A] tabular-nums">
              {(data?.qrSubmissions || []).filter((s) => s.feedbackType === 'voice').length}
            </strong>
            <span className="text-[#5A706B]">Voice</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <PenLine size={14} className="text-amber-600" />
            <strong className="text-[#0F172A] tabular-nums">
              {(data?.qrSubmissions || []).filter((s) => s.feedbackType === 'written').length}
            </strong>
            <span className="text-[#5A706B]">Written</span>
          </div>
          <button
            onClick={() => navigate('/app/qr-voice')}
            className="saas-btn-primary text-xs px-3.5 py-2"
          >
            Open QR Voice Studio
          </button>
        </div>
      </div>

      {/* Bottom Section: Customer Reviews 3-Column Card Grid (Matches Reference) */}
      <div className="saas-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-[#111827]">Customer Reviews</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECEF] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]">
              <SlidersHorizontal size={13} className="text-[#6B7280]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-transparent focus:outline-none cursor-pointer"
                aria-label="Sort reviews"
              >
                <option value="newest">Sort by: Newest</option>
                <option value="lowest">Sort by: Lowest Rating</option>
                <option value="risk">Sort by: Highest Risk</option>
              </select>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECEF] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]">
              <Filter size={13} className="text-[#6B7280]" />
              <select
                value={cardFilter}
                onChange={(e) => setCardFilter(e.target.value as typeof cardFilter)}
                className="bg-transparent focus:outline-none cursor-pointer"
                aria-label="Filter reviews"
              >
                <option value="all">Filter: All</option>
                <option value="Negative">Negative Only</option>
                <option value="Hinglish">Hinglish Only</option>
                <option value="pending">Needs Reply</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {customerReviewCards.map((rev, idx) => (
            <div
              key={rev.id}
              className={`${idx >= 3 ? 'hidden sm:flex' : 'flex'} rounded-2xl border border-[#DCECE8] bg-white p-4 flex-col justify-between hover:border-[#5EEAD4] transition-all`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={
                        rev.reviewerPhotoUrl ||
                        `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                          rev.reviewerName
                        )}`
                      }
                      alt={rev.reviewerName}
                      className="h-9 w-9 rounded-full bg-[#F3F4F6] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111827] truncate">
                        {rev.reviewerName}
                      </p>
                      <p className="text-[11px] text-[#9CA3AF]">
                        {formatShortDate(rev.reviewCreatedAt)}
                      </p>
                    </div>
                  </div>
                  <RatingStars rating={rev.rating} size={13} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <LanguageBadge language={rev.analysis?.detectedLanguage} />
                  <RiskBadge riskLevel={rev.analysis?.riskLevel} />
                  <ReplyStatusBadge status={rev.replyStatus} />
                </div>

                <p className="mt-3 text-xs sm:text-[13px] text-[#4B5563] leading-relaxed line-clamp-3">
                  {rev.comment}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2 pt-2">
                <button
                  onClick={() => navigate(`/app/analysis/${rev.id}`)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCECE8] bg-white py-2 text-xs font-semibold text-[#0F172A] hover:border-[#0D9488] hover:text-[#0D9488] transition-colors"
                >
                  <Sparkles size={13} className="text-[#0D9488]" />
                  Analyze &amp; Reply
                </button>
                <button
                  onClick={() => void quickConvertToTask(rev.id)}
                  title="Convert complaint into Action Center task"
                  className="flex h-8 w-9 items-center justify-center rounded-xl border border-[#DCECE8] bg-white text-[#64748B] hover:border-[#0D9488] hover:text-[#0D9488] transition-colors"
                >
                  <CheckSquare size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {locationReviews.length > 3 && (
          <button
            onClick={() => navigate('/app/reviews')}
            className="sm:hidden mt-3 w-full rounded-xl border border-[#DCECE8] bg-[#F8FCFB] py-2.5 text-xs font-semibold text-[#0D9488]"
          >
            View All {locationReviews.length} Reviews →
          </button>
        )}
      </div>
    </div>
  );
}
