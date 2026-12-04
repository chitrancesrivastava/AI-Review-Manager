import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  generateAndDownloadExcel,
  type DateRangePreset,
  type ExportScope,
} from '../lib/excelExport';

export function ExportDataMenu() {
  const { data, isProductionMode, pushToast } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exportingScope, setExportingScope] = useState<ExportScope | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleExport = async (scope: ExportScope) => {
    if (!data) return;
    setInlineError(null);
    setExportingScope(scope);
    try {
      const result = await generateAndDownloadExcel(data, {
        scope,
        datePreset,
        startDate: datePreset === 'custom' ? startDate : undefined,
        endDate: datePreset === 'custom' ? endDate : undefined,
        modeLabel: isProductionMode ? 'Production (Supabase)' : 'Demo Mode',
      });
      setOpen(false);
      pushToast({
        type: 'success',
        title: `Downloaded ${result.filename}`,
        description: `Included ${result.sheetsCreated.join(', ')} (${result.rowCount} record${result.rowCount === 1 ? '' : 's'}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Excel export failed';
      setInlineError(msg);
      pushToast({
        type: 'error',
        title: 'Export could not complete',
        description: msg,
      });
    } finally {
      setExportingScope(null);
    }
  };

  const scopeOptions: Array<{ scope: ExportScope; label: string; hint: string }> = [
    {
      scope: 'all',
      label: 'Export All Business Data',
      hint: '5 sheets: Reviews, AI Responses, Action Tasks, Analytics, Weekly Reports',
    },
    {
      scope: 'reviews',
      label: 'Export Reviews Only',
      hint: 'Review ID, Date, Rating, Text, Language, Sentiment, Detected Issues',
    },
    {
      scope: 'tasks',
      label: 'Export Action Tasks Only',
      hint: 'Task Title, Description, Department, Priority, Deadline, Status',
    },
    {
      scope: 'reports',
      label: 'Export Weekly Reports',
      hint: 'Reporting Period, Summary, Key Issues, Recommendations',
    },
  ];

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setInlineError(null);
          setOpen((v) => !v);
        }}
        disabled={!data || exportingScope !== null}
        className="saas-btn-secondary text-xs sm:text-[13px] px-3.5 py-2 border-[#BEE5DC] bg-white hover:border-[#0D9488]"
      >
        {exportingScope ? (
          <Loader2 size={14} className="animate-spin text-[#0D9488]" />
        ) : (
          <FileSpreadsheet size={14} className="text-[#0D9488]" />
        )}
        <span>{exportingScope ? 'Exporting .xlsx...' : 'Export Data'}</span>
        <ChevronDown size={13} className="text-[#64748B]" />
      </button>

      {open && (
        <>
          <div
            className="sm:hidden fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 top-28 sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-[350px] max-h-[75vh] overflow-y-auto rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-elevated z-40 animate-fade-in-up space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#EEF6F4] pb-2.5">
            <div>
              <p className="text-xs font-bold text-[#0F172A]">Export Business Excel (.xlsx)</p>
              <p className="text-[11px] text-[#5A706B]">
                Formatted multi-sheet workbook · Zero secrets included
              </p>
            </div>
            <Download size={15} className="text-[#0D9488]" />
          </div>

          {/* Date Range Filter */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#334155]">
              <Calendar size={12} className="text-[#0D9488]" />
              Date Range Filter
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setInlineError(null);
                    setDatePreset(p.id);
                  }}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold border transition-colors ${
                    datePreset === p.id
                      ? 'border-[#0D9488] bg-[#E6F6F3] text-[#0F766E]'
                      : 'border-[#DCECE8] bg-[#F8FCFB] text-[#475569] hover:border-[#5EEAD4]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="block text-[10px] font-medium text-[#5A706B] mb-0.5">From</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DCECE8] px-2 py-1 text-[11px] text-[#0F172A]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-medium text-[#5A706B] mb-0.5">To</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DCECE8] px-2 py-1 text-[11px] text-[#0F172A]"
                  />
                </div>
              </div>
            )}
          </div>

          {inlineError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
              {inlineError}
            </div>
          )}

          {/* Export Scope Actions */}
          <div className="space-y-1.5">
            {scopeOptions.map((opt) => (
              <button
                key={opt.scope}
                type="button"
                disabled={exportingScope !== null}
                onClick={() => void handleExport(opt.scope)}
                className="w-full text-left rounded-xl border border-[#DCECE8] bg-[#F8FCFB] px-3 py-2.5 hover:border-[#0D9488] hover:bg-[#E6F6F3]/60 transition-colors disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F172A]">{opt.label}</span>
                  {exportingScope === opt.scope ? (
                    <Loader2 size={13} className="animate-spin text-[#0D9488]" />
                  ) : (
                    <Download size={13} className="text-[#0D9488]" />
                  )}
                </div>
                <p className="mt-0.5 text-[10px] text-[#5A706B] leading-snug">{opt.hint}</p>
              </button>
            ))}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
