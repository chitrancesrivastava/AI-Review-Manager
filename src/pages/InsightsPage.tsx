import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Languages, Sparkles, ThumbsUp } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { RiskBadge } from '../components/Badges';

export function InsightsPage() {
  const { data } = useWorkspace();
  const summary = data?.summary;
  const reviews = data?.reviews || [];

  const languageChart = useMemo(() => {
    if (!summary) return [];
    return [
      { name: 'English', count: summary.languageCounts.English, color: '#0D9488' },
      { name: 'Hinglish', count: summary.languageCounts.Hinglish, color: '#2DD4BF' },
      { name: 'Hindi', count: summary.languageCounts.Hindi, color: '#99F6E4' },
    ];
  }, [summary]);

  const positiveQuotes = useMemo(
    () => reviews.filter((r) => r.rating >= 4).slice(0, 4),
    [reviews]
  );

  return (
    <div className="space-y-5">
      {/* Top KPI Insights Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 saas-card p-5">
          <h2 className="text-base font-bold text-[#111827]">
            Sentiment &amp; Rating Trajectory
          </h2>
          <p className="text-xs text-[#6B7280] mb-4">
            Positive vs negative review volume across recent months
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summary?.monthlyTrend || []} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF0F4" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9CA3AF', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #EAECEF', fontSize: 12 }} />
                <Line type="monotone" dataKey="positive" name="Positive" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="negative" name="Negative" stroke="#EF4444" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 saas-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#111827]">Customer Language Mix</h2>
              <p className="text-xs text-[#6B7280]">English, Hinglish &amp; Hindi detection</p>
            </div>
            <Languages size={18} className="text-[#0D9488]" />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={languageChart} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF0F4" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9CA3AF', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #EAECEF', fontSize: 12 }} />
                <Bar dataKey="count" name="Reviews" radius={[8, 8, 8, 8]} maxBarSize={52}>
                  {languageChart.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recurring Complaints & Positive Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 saas-card p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-600" />
              <h2 className="text-base font-bold text-[#111827]">
                Frequently Reported Problems
              </h2>
            </div>
            <span className="text-xs text-[#6B7280]">Extracted by AI</span>
          </div>

          <div className="mt-3 divide-y divide-[#F3F4F6]">
            {(summary?.recurringComplaints || []).map((c, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111827]">{c.issue}</p>
                  <p className="text-xs text-[#6B7280]">Owner Dept: {c.department}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <RiskBadge riskLevel={c.riskLevel} />
                  <span className="rounded-full bg-[#E6F6F3] px-2.5 py-0.5 text-xs font-bold text-[#0F766E] tabular-nums">
                    {c.count} report{c.count > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 saas-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#F3F4F6]">
            <ThumbsUp size={16} className="text-emerald-600" />
            <h2 className="text-base font-bold text-[#111827]">Positive Feedback Highlights</h2>
          </div>

          <div className="space-y-2.5">
            {(summary?.positiveThemes || []).map((t) => (
              <div
                key={t.theme}
                className="flex items-center justify-between rounded-xl bg-emerald-50/60 border border-emerald-100 px-3.5 py-2.5 text-xs"
              >
                <span className="font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-600" />
                  {t.theme}
                </span>
                <span className="font-bold text-emerald-700 tabular-nums">{t.count}x praised</span>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[#6B7280]">Recent 4–5★ Customer Quotes</p>
            {positiveQuotes.map((r) => (
              <div key={r.id} className="saas-well p-3 text-xs text-[#374151]">
                &ldquo;{r.comment}&rdquo;
                <span className="block mt-1 font-semibold text-[#111827]">
                  — {r.reviewerName} ({r.rating}★)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Data-Backed Improvement Banner */}
      <div className="saas-card p-5">
        <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
          <Sparkles size={16} className="text-[#0D9488]" />
          Recommended Operational Improvements (Grounded in Synced Reviews)
        </h3>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {[
            {
              title: 'Peak-Hour Kitchen Expeditor',
              detail:
                'Multiple Hinglish reviews report 30–45 minute weekend starter delays. Adding a pass-checker cuts cold-dish complaints.',
            },
            {
              title: 'Zero-Tolerance Hygiene & Chiller Log',
              detail:
                'High-risk complaint flagged around paneer freshness & washbasin cleanliness. Enforce hourly QA sign-offs.',
            },
            {
              title: 'POS Table Bill Double-Check',
              detail:
                'Eliminate accidental extra-item billing and duplicate UPI reconciliation gaps with captain verification.',
            },
          ].map((rec) => (
            <div key={rec.title} className="saas-well p-4">
              <p className="text-xs font-bold text-[#111827]">{rec.title}</p>
              <p className="mt-1.5 text-xs text-[#4B5563] leading-relaxed">{rec.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
