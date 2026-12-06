import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Languages,
  Mic,
  Pencil,
  PenLine,
  Plus,
  QrCode,
  ScanLine,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import { cleanText, validateGoogleReviewUrl } from '../../shared/validation';

const LANG_COLORS = ['#0D9488', '#14B8A6', '#0284C7', '#059669', '#F59E0B', '#64748B'];

export function QrVoiceReviewsPage() {
  const {
    data,
    selectedLocationId,
    refresh,
    addQrCampaignInState,
    updateQrCampaignInState,
    removeQrCampaignInState,
    removeQrSubmissionInState,
    pushToast,
  } = useWorkspace();

  const campaigns = useMemo(() => {
    const all = data?.qrCampaigns || [];
    if (selectedLocationId === 'all') return all;
    return all.filter((c) => !c.locationId || c.locationId === selectedLocationId);
  }, [data?.qrCampaigns, selectedLocationId]);

  const submissions = useMemo(() => {
    const all = data?.qrSubmissions || [];
    if (selectedLocationId === 'all') return all;
    return all.filter((s) => !s.locationId || s.locationId === selectedLocationId);
  }, [data?.qrSubmissions, selectedLocationId]);

  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(campaigns[0]?.id || '');
  const activeCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0] || null;

  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [campaignName, setCampaignName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingLink, setEditingLink] = useState(false);
  const [editGoogleUrl, setEditGoogleUrl] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'all' | 'guided' | 'voice' | 'written'>('all');
  const [langFilter, setLangFilter] = useState<string>('all');

  const publicQrUrl = activeCampaign
    ? `${window.location.origin}/qr/${activeCampaign.slug}`
    : '';

  useEffect(() => {
    if (!publicQrUrl) {
      setQrPngUrl('');
      setQrSvg('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(publicQrUrl, {
      width: 640,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then((url) => {
      if (!cancelled) setQrPngUrl(url);
    });

    void QRCode.toString(publicQrUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then((svg) => {
      if (!cancelled) setQrSvg(svg);
    });

    return () => {
      cancelled = true;
    };
  }, [publicQrUrl]);

  const metrics = useMemo(() => {
    const totalScans = campaigns.reduce((sum, c) => sum + (c.scanCount || 0), 0);
    const voiceCount = submissions.filter((s) => s.feedbackType === 'voice').length;
    const writtenCount = submissions.filter((s) => s.feedbackType === 'written').length;
    const googleHandoffs = submissions.filter((s) => s.continuedToGoogle).length;

    const langMap = new Map<string, number>();
    submissions.forEach((s) => {
      langMap.set(s.originalLanguage, (langMap.get(s.originalLanguage) || 0) + 1);
    });
    const languageChart = Array.from(langMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return { totalScans, voiceCount, writtenCount, googleHandoffs, languageChart };
  }, [campaigns, submissions]);

  const availableLanguages = useMemo(
    () => Array.from(new Set(submissions.map((s) => s.originalLanguage))),
    [submissions]
  );

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      if (typeFilter !== 'all' && s.feedbackType !== typeFilter) return false;
      if (langFilter !== 'all' && s.originalLanguage !== langFilter) return false;
      return true;
    });
  }, [submissions, typeFilter, langFilter]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = cleanText(campaignName, 120);
    if (cleanName.length < 2) {
      pushToast({
        type: 'error',
        title: 'Invalid Campaign Name',
        description: 'Campaign name must be at least 2 characters.',
      });
      return;
    }
    const urlCheck = validateGoogleReviewUrl(googleReviewUrl);
    if (!urlCheck.valid || !urlCheck.url) {
      pushToast({
        type: 'error',
        title: 'Invalid Google Review URL',
        description: urlCheck.error || 'Please enter a valid HTTPS Google Review link.',
      });
      return;
    }
    setCreating(true);
    try {
      const { campaign } = await api.createQrCampaign({
        campaignName: cleanName,
        locationId: locationId || undefined,
        googleReviewUrl: urlCheck.url,
      });
      addQrCampaignInState(campaign);
      setSelectedCampaignId(campaign.id);
      setCampaignName('');
      setGoogleReviewUrl('');
      setShowCreateModal(false);
      pushToast({
        type: 'success',
        title: 'QR Campaign Created',
        description: `Unique QR link ready: /qr/${campaign.slug}`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not create QR campaign',
        description: err instanceof Error ? err.message : 'Error creating QR campaign',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadPng = () => {
    if (!qrPngUrl || !activeCampaign) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${activeCampaign.slug}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    pushToast({ type: 'success', title: 'Downloaded QR PNG' });
  };

  const handleDownloadSvg = () => {
    if (!qrSvg || !activeCampaign) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCampaign.slug}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushToast({ type: 'success', title: 'Downloaded QR SVG' });
  };

  const handleCopyLink = async () => {
    if (!publicQrUrl) return;
    await navigator.clipboard.writeText(publicQrUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    pushToast({ type: 'info', title: 'Customer QR URL copied to clipboard' });
  };

  const handleToggleActive = async () => {
    if (!activeCampaign) return;
    try {
      const { campaign } = await api.updateQrCampaign(activeCampaign.id, {
        isActive: !activeCampaign.isActive,
      });
      updateQrCampaignInState(campaign);
      pushToast({
        type: 'info',
        title: campaign.isActive ? 'QR Campaign Activated' : 'QR Campaign Paused',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Could not update QR campaign',
      });
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      await api.deleteQrCampaign(id);
      removeQrCampaignInState(id);
      pushToast({ type: 'info', title: 'QR campaign deleted' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete QR campaign',
      });
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    try {
      await api.deleteQrSubmission(id);
      removeQrSubmissionInState(id);
      pushToast({ type: 'info', title: 'Feedback entry deleted' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete feedback',
      });
    }
  };

  const handleStartEditLink = () => {
    if (!activeCampaign) return;
    setEditGoogleUrl(activeCampaign.googleReviewUrl);
    setEditingLink(true);
  };

  const handleSaveGoogleUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign) return;
    const urlCheck = validateGoogleReviewUrl(editGoogleUrl);
    if (!urlCheck.valid || !urlCheck.url) {
      pushToast({
        type: 'error',
        title: 'Invalid Google Review Link',
        description: urlCheck.error || 'Please enter a valid HTTPS Google Review link.',
      });
      return;
    }
    setSavingLink(true);
    try {
      const { campaign } = await api.updateQrCampaign(activeCampaign.id, {
        googleReviewUrl: urlCheck.url,
      });
      updateQrCampaignInState(campaign);
      setEditingLink(false);
      pushToast({
        type: 'success',
        title: 'Google Review Link Updated',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not update link',
        description: err instanceof Error ? err.message : 'Error updating Google Review link',
      });
    } finally {
      setSavingLink(false);
    }
  };

  const handlePromoteSubmission = async (
    subId: string,
    campaignId: string,
    subRating?: number,
    feedbackText?: string
  ) => {
    const camp = campaigns.find((c) => c.id === campaignId) || activeCampaign;
    if (!camp) return;
    setPromotingId(subId);
    try {
      await api.promoteQrSubmissionToReview(camp.slug, subId, subRating ?? 5, feedbackText);
      await refresh();
      pushToast({
        type: 'success',
        title: 'Uploaded to Business Reviews',
        description: 'This review now appears in All Reviews with AI analysis ready.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not upload to Business Reviews',
        description:
          err instanceof Error
            ? err.message
            : 'Make sure the latest promote_qr_submission_to_review SQL is applied.',
      });
    } finally {
      setPromotingId(null);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Create QR Campaign Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg saas-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Create QR Voice Review Campaign
                </h3>
                <p className="text-xs text-[#5A706B]">
                  Generates a unique QR code and mobile voice/text review link for your storefront.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#8E94B2] hover:text-[#0F172A]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCampaign} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Campaign / Placement Name
                </label>
                <input
                  required
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g., Dining Table Standee, Reception Desk QR"
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>

              {(data?.locations.length || 0) > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Business Location (Optional)
                  </label>
                  <select
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">All / Main Business ({data?.business.businessName})</option>
                    {(data?.locations || []).map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.locationTitle}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Official Google Review Submission URL
                </label>
                <input
                  required
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/YOUR_ID/review or https://search.google.com/local/writereview?placeid=..."
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#5A706B]">
                  Customers click &ldquo;Submit Your Reviews&rdquo; to upload directly to your
                  Business Reviews page and optionally open Google to post publicly.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="saas-btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="saas-btn-primary text-xs">
                  <QrCode size={14} />
                  {creating ? 'Generating QR...' : 'Generate QR Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Header & Policy Notice */}
      <div className="saas-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[#0F172A]">QR Voice Review System</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F6F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
              <ShieldCheck size={12} />
              Policy-Compliant · Private Feedback
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#5A706B]">
            Generate unique scannable QR codes so customers can speak or write feedback in any
            language, then optionally continue to Google Reviews with their own account.
          </p>
        </div>

        <button onClick={() => setShowCreateModal(true)} className="saas-btn-primary text-xs">
          <Plus size={14} />
          New QR Campaign
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total QR Scans',
            value: metrics.totalScans,
            icon: ScanLine,
            tint: 'bg-[#E6F6F3] text-[#0D9488]',
          },
          {
            label: 'Voice Submissions',
            value: metrics.voiceCount,
            icon: Mic,
            tint: 'bg-sky-50 text-sky-600',
          },
          {
            label: 'Written Submissions',
            value: metrics.writtenCount,
            icon: PenLine,
            tint: 'bg-amber-50 text-amber-600',
          },
          {
            label: 'Google Review Clicks',
            value: metrics.googleHandoffs,
            icon: ExternalLink,
            tint: 'bg-emerald-50 text-emerald-600',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="saas-card p-4 flex items-center gap-3.5">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${kpi.tint}`}>
                <Icon size={19} />
              </div>
              <div>
                <p className="text-xs font-medium text-[#5A706B]">{kpi.label}</p>
                <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums">{kpi.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Split: QR Generator + Language Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Unique QR Code & Campaign Controls */}
        <div className="lg:col-span-7 saas-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF6F4]">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Business QR Code &amp; Customer Link
            </h3>
            {campaigns.length > 0 && (
              <select
                value={activeCampaign?.id || ''}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                className="rounded-xl border border-[#DCECE8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.campaignName} ({c.scanCount} scans)
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeCampaign ? (
            <div className="rounded-2xl border border-dashed border-[#CDE2DC] p-8 text-center space-y-3">
              <QrCode size={32} className="mx-auto text-[#0D9488]" />
              <p className="text-sm font-semibold text-[#0F172A]">No QR campaigns created yet</p>
              <p className="text-xs text-[#5A706B]">
                Create your first QR Voice Review link with your official Google review URL.
              </p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="saas-btn-primary text-xs mx-auto"
              >
                <Plus size={14} /> Create First QR Code
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              {/* Scannable QR Preview */}
              <div className="sm:col-span-5 flex flex-col items-center rounded-2xl border border-[#DCECE8] bg-[#F3FAF8] p-4">
                {qrPngUrl ? (
                  <img
                    src={qrPngUrl}
                    alt={`QR code for ${activeCampaign.campaignName}`}
                    className="h-44 w-44 rounded-xl bg-white p-2 shadow-sm border border-[#DCECE8]"
                  />
                ) : (
                  <div className="h-44 w-44 rounded-xl bg-white animate-pulse" />
                )}
                <p className="mt-2.5 text-xs font-bold text-[#0F172A] text-center">
                  {activeCampaign.businessName}
                </p>
                <p className="text-[11px] text-[#5A706B] text-center">
                  Scan to Speak or Write Review
                </p>
              </div>

              {/* Campaign Actions & Links */}
              <div className="sm:col-span-7 space-y-3">
                <div className="saas-well p-3 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A706B]">
                    Customer QR Landing URL
                  </p>
                  <p className="text-xs font-semibold text-[#0F766E] break-all">{publicQrUrl}</p>
                </div>

                <div className="saas-well p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A706B]">
                      Official Google Review Link
                    </p>
                    {!editingLink && (
                      <button
                        type="button"
                        onClick={handleStartEditLink}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] hover:underline"
                      >
                        <Pencil size={11} />
                        Edit Link
                      </button>
                    )}
                  </div>

                  {editingLink ? (
                    <form onSubmit={handleSaveGoogleUrl} className="space-y-2">
                      <input
                        type="url"
                        required
                        value={editGoogleUrl}
                        onChange={(e) => setEditGoogleUrl(e.target.value)}
                        placeholder="https://g.page/r/YOUR_ID/review"
                        className="w-full rounded-xl border border-[#DCECE8] bg-white px-2.5 py-1.5 text-xs focus:border-[#0D9488] focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingLink}
                          className="saas-btn-primary text-[11px] px-3 py-1"
                        >
                          {savingLink ? 'Saving...' : 'Save Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLink(false)}
                          className="saas-btn-secondary text-[11px] px-3 py-1"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="text-[11px] text-[#334155] break-all">
                        {activeCampaign.googleReviewUrl}
                      </p>
                      {/[?&]placeid=\s*$/i.test(activeCampaign.googleReviewUrl.trim()) && (
                        <p className="text-[10px] font-medium text-amber-700">
                          Place ID is empty — &ldquo;Submit Your Reviews&rdquo; will fall back to
                          Google Maps search until you paste your full Google review URL.
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button onClick={handleDownloadPng} className="saas-btn-primary text-xs">
                    <Download size={13} />
                    Download PNG
                  </button>
                  <button onClick={handleDownloadSvg} className="saas-btn-secondary text-xs">
                    <Download size={13} />
                    Download SVG
                  </button>
                  <button onClick={() => void handleCopyLink()} className="saas-btn-secondary text-xs">
                    {copiedLink ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </button>
                  <a
                    href={`/qr/${activeCampaign.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="saas-btn-secondary text-xs"
                  >
                    <ExternalLink size={13} />
                    Open Mobile Page
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EEF6F4]">
                  <button
                    onClick={() => void handleToggleActive()}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold border ${
                      activeCampaign.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {activeCampaign.isActive ? '● Active Campaign' : '○ Paused (Click to Enable)'}
                  </button>
                  <button
                    onClick={() => void handleDeleteCampaign(activeCampaign.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                  >
                    <Trash2 size={12} /> Delete Campaign
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Language Analytics Chart */}
        <div className="lg:col-span-5 saas-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Voice &amp; Text Language Mix</h3>
              <p className="text-xs text-[#5A706B]">Languages spoken or written via QR</p>
            </div>
            <Languages size={18} className="text-[#0D9488]" />
          </div>

          {metrics.languageChart.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-xl bg-[#F3FAF8] p-6 text-center text-xs text-[#5A706B]">
              Language breakdown will appear once customers submit QR voice or written feedback.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.languageChart}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2ECE9" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#475569', fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DCECE8',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Submissions" radius={[8, 8, 8, 8]} maxBarSize={44}>
                    {metrics.languageChart.map((entry, idx) => (
                      <Cell key={entry.name} fill={LANG_COLORS[idx % LANG_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Private Customer Feedback History */}
      <div className="saas-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF6F4] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Private Customer Feedback History ({filteredSubmissions.length})
            </h3>
            <p className="text-[11px] text-[#5A706B]">
              Stored privately in Supabase — strictly separate from publicly published Google
              reviews.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="rounded-xl border border-[#DCECE8] bg-white px-3 py-1.5 text-xs font-medium text-[#334155]"
            >
              <option value="all">All Types</option>
              <option value="guided">Guided AI</option>
              <option value="voice">Voice Only</option>
              <option value="written">Written Only</option>
            </select>
            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              className="rounded-xl border border-[#DCECE8] bg-white px-3 py-1.5 text-xs font-medium text-[#334155]"
            >
              <option value="all">All Languages</option>
              {availableLanguages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#5A706B]">
            No QR feedback submissions match the selected filters yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF6F4]">
            {filteredSubmissions.map((sub) => (
              <div key={sub.id} className="p-4 sm:p-5 space-y-2.5 hover:bg-[#F8FCFB] transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        sub.feedbackType === 'voice'
                          ? 'bg-sky-50 text-sky-700 border border-sky-200'
                          : sub.feedbackType === 'guided'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {sub.feedbackType === 'voice' ? (
                        <Mic size={11} />
                      ) : sub.feedbackType === 'guided' ? (
                        <Sparkles size={11} />
                      ) : (
                        <PenLine size={11} />
                      )}
                      {sub.feedbackType === 'voice'
                        ? 'Voice Review'
                        : sub.feedbackType === 'guided'
                          ? 'Guided AI Review'
                          : 'Written Review'}
                    </span>
                    <span className="rounded-full bg-[#E6F6F3] border border-[#99F6E4] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      {sub.originalLanguage}
                    </span>
                    {sub.emotion && (
                      <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                        {sub.emotion}
                      </span>
                    )}
                    {typeof sub.rating === 'number' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <Star size={10} className="fill-amber-400 text-amber-400" />
                        {sub.rating}/5
                      </span>
                    )}
                    {sub.continuedToGoogle && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Continued to Google
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {sub.customerName || 'Anonymous Customer'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
                    <button
                      type="button"
                      disabled={promotingId === sub.id}
                      onClick={() =>
                        void handlePromoteSubmission(
                          sub.id,
                          sub.campaignId,
                          sub.rating,
                          sub.feedbackText
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BCE3DC] bg-[#F3FAF8] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#E6F6F3] disabled:opacity-50"
                      title="Upload directly into Business Reviews page"
                    >
                      <Send size={11} />
                      {promotingId === sub.id ? 'Uploading...' : 'Send to All Reviews'}
                    </button>
                    <span>{new Date(sub.createdAt).toLocaleString('en-IN')}</span>
                    <button
                      onClick={() => void handleDeleteSubmission(sub.id)}
                      className="text-[#94A3B8] hover:text-rose-600 p-1"
                      title="Delete feedback"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#0F172A] leading-relaxed">{sub.feedbackText}</p>

                {Array.isArray(sub.experienceTags) && sub.experienceTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sub.experienceTags.map((tag, idx) => (
                      <span
                        key={`${tag.label}-${idx}`}
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                          tag.sentiment === 'negative'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : tag.sentiment === 'neutral'
                              ? 'border-slate-200 bg-slate-50 text-slate-600'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {tag.sentiment === 'negative' ? '👎 ' : tag.sentiment === 'positive' ? '👍 ' : ''}
                        {tag.label}
                      </span>
                    ))}
                  </div>
                )}

                {sub.transcription && sub.transcription !== sub.feedbackText && (
                  <div className="rounded-xl bg-[#F3FAF8] border border-[#DCECE8] px-3 py-2 text-[11px] text-[#475569]">
                    <span className="font-semibold text-[#0F766E]">Raw Speech Transcript: </span>
                    {sub.transcription}
                  </div>
                )}

                <p className="text-[11px] text-[#64748B]">Campaign: {sub.campaignName}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
