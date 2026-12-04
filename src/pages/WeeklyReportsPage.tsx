import { useState } from 'react';
import { CheckCircle2, FileBarChart2, Printer, Sparkles, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';

export function WeeklyReportsPage() {
  const { data, refresh, removeReportInState, pushToast } = useWorkspace();
  const reports = data?.reports || [];
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id || '');
  const [generating, setGenerating] = useState(false);

  const activeReport = reports.find((r) => r.id === selectedId) || reports[0];

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.generateReport();
      await refresh();
      setSelectedId(res.report.id);
      pushToast({
        type: 'success',
        title: 'Weekly Report Generated',
        description: res.usedLiveGemini
          ? 'Generated via Gemini AI from your latest reviews.'
          : 'Generated from actual synced review metrics.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Report generation failed',
        description: err instanceof Error ? err.message : 'Unable to generate report',
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="saas-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#111827]">Automated Weekly Business Reports</h2>
          <p className="text-xs text-[#6B7280]">
            Executive summaries generated strictly from your synced Google &amp; customer reviews.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button onClick={() => window.print()} className="saas-btn-secondary text-xs flex-1 sm:flex-initial">
            <Printer size={14} />
            Print / Save PDF
          </button>
          <button
            onClick={() => void handleGenerate()}
            disabled={generating}
            className="saas-btn-primary text-xs flex-1 sm:flex-initial"
          >
            <Sparkles size={14} />
            {generating ? 'Generating Report...' : 'Generate New Weekly Report'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Report History List */}
        <div className="lg:col-span-4 saas-card p-4 space-y-2 h-fit">
          <p className="text-xs font-semibold text-[#6B7280] pb-2 border-b border-[#F3F4F6]">
            Saved Weekly Summaries ({reports.length})
          </p>
          <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0 snap-x">
          {reports.map((rep) => (
            <div
              key={rep.id}
              onClick={() => setSelectedId(rep.id)}
              className={`shrink-0 w-60 lg:w-full snap-start cursor-pointer text-left rounded-xl p-3 border transition-all ${
                activeReport?.id === rep.id
                  ? 'border-[#0D9488] bg-[#F0FDFA]'
                  : 'border-[#DCECE8] bg-white hover:bg-[#F3FAF8]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5 min-w-0 truncate">
                  <FileBarChart2 size={14} className="text-[#0D9488] shrink-0" />
                  <span className="truncate">{rep.weekLabel}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-semibold text-[#0D9488] tabular-nums">
                    {rep.avgRating}★
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void api
                        .deleteReport(rep.id)
                        .then(() => {
                          removeReportInState(rep.id);
                          pushToast({ type: 'info', title: 'Weekly report deleted' });
                        })
                        .catch((err) =>
                          pushToast({
                            type: 'error',
                            title: 'Delete failed',
                            description: err instanceof Error ? err.message : 'Unable to delete report',
                          })
                        );
                    }}
                    className="text-[#94A3B8] hover:text-rose-600 p-0.5"
                    title="Delete report"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                {rep.weekStart} → {rep.weekEnd} • {rep.totalReviews} reviews
              </p>
            </div>
          ))}
          </div>
        </div>

        {/* Active Report Detail */}
        <div className="lg:col-span-8">
          {!activeReport ? (
            <div className="saas-card p-8 text-center text-sm text-[#6B7280]">
              Click &ldquo;Generate New Weekly Report&rdquo; to create your first summary.
            </div>
          ) : (
            <div className="saas-card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3F4F6] pb-4">
                <div>
                  <span className="rounded-full bg-[#E6F6F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                    {activeReport.weekStart} to {activeReport.weekEnd}
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-[#111827]">
                    {activeReport.weekLabel}
                  </h3>
                </div>
                <div className="flex gap-3">
                  <div className="saas-well px-3.5 py-2 text-center">
                    <p className="text-[11px] text-[#6B7280]">Reviews</p>
                    <p className="text-base font-bold text-[#111827] tabular-nums">
                      {activeReport.totalReviews}
                    </p>
                  </div>
                  <div className="saas-well px-3.5 py-2 text-center">
                    <p className="text-[11px] text-[#6B7280]">Avg Rating</p>
                    <p className="text-base font-bold text-[#111827] tabular-nums">
                      {activeReport.avgRating}★
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                  Executive Summary
                </h4>
                <p className="mt-2 text-sm text-[#374151] leading-relaxed">
                  {activeReport.executiveSummary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="saas-well p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-[#111827]">Top Recurring Complaints</h4>
                  {activeReport.topComplaints.map((c, idx) => (
                    <div key={idx} className="rounded-lg bg-white border border-[#EAECEF] p-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#111827]">
                        <span>{c.topic}</span>
                        <span className="text-rose-600 tabular-nums">{c.count}x</span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#6B7280]">
                        {c.department} — {c.impact}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="saas-well p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-[#111827]">Positive Feedback Highlights</h4>
                  {activeReport.positiveHighlights.map((p, idx) => (
                    <div key={idx} className="rounded-lg bg-white border border-[#EAECEF] p-2.5">
                      <p className="text-xs font-semibold text-emerald-700">{p.theme}</p>
                      <p className="mt-1 text-[11px] text-[#4B5563] italic">&ldquo;{p.quote}&rdquo;</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-4">
                <h4 className="text-xs font-bold text-[#0F766E]">
                  Actionable Business Recommendations
                </h4>
                <ul className="mt-2 space-y-1.5">
                  {activeReport.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#334155]">
                      <CheckCircle2 size={14} className="text-[#0D9488] shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
