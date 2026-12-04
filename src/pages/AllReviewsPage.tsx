import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import { validateReviewInput } from '../../shared/validation';
import {
  LanguageBadge,
  RatingStars,
  ReplyStatusBadge,
  RiskBadge,
  SentimentBadge,
} from '../components/Badges';

export function AllReviewsPage() {
  const {
    data,
    globalSearch,
    setGlobalSearch,
    selectedLocationId,
    addReviewInState,
    removeReviewInState,
    pushToast,
  } = useWorkspace();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [sentimentFilter, setSentimentFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('filter') === 'high_risk' ? 'high_risk' : 'all'
  );
  const [ratingFilter, setRatingFilter] = useState<string>('all');

  const [showAddModal, setShowAddModal] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [locationId, setLocationId] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return (data?.reviews || []).filter((r) => {
      if (selectedLocationId !== 'all' && r.locationId !== selectedLocationId) return false;
      if (sentimentFilter !== 'all' && r.analysis?.sentiment !== sentimentFilter) return false;
      if (languageFilter !== 'all' && r.analysis?.detectedLanguage !== languageFilter) return false;
      if (ratingFilter !== 'all' && r.rating !== Number(ratingFilter)) return false;
      if (statusFilter === 'high_risk' && r.analysis?.riskLevel !== 'high') return false;
      if (statusFilter === 'pending' && r.replyStatus === 'published') return false;
      if (statusFilter === 'published' && r.replyStatus !== 'published') return false;
      if (q) {
        const hay = `${r.reviewerName} ${r.comment} ${r.analysis?.mainComplaint || ''} ${r.locationTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    data?.reviews,
    selectedLocationId,
    sentimentFilter,
    languageFilter,
    statusFilter,
    ratingFilter,
    globalSearch,
  ]);

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const checked = validateReviewInput({ reviewerName, rating, comment });
    if (!checked.valid || !checked.data) {
      pushToast({
        type: 'error',
        title: 'Invalid Review Input',
        description: checked.error || 'Please check your review inputs.',
      });
      return;
    }
    setSaving(true);
    try {
      const res = await api.createReview({
        reviewerName: checked.data.reviewerName,
        rating: checked.data.rating,
        comment: checked.data.comment,
        locationId: locationId || data?.locations[0]?.id,
      });
      addReviewInState(res.review);
      setReviewerName('');
      setRating(5);
      setComment('');
      setShowAddModal(false);
      pushToast({
        type: 'success',
        title: 'Review Saved & Analyzed',
        description: `Detected ${res.review.analysis?.detectedLanguage || 'English'} • ${res.review.analysis?.sentiment || 'Neutral'} sentiment.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not save review',
        description: err instanceof Error ? err.message : 'Error saving review',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await api.deleteReview(id);
      removeReviewInState(id);
      pushToast({ type: 'info', title: 'Review deleted' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete review',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Add Customer Review Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg saas-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">Record Customer Review</h3>
                <p className="text-xs text-[#5A706B]">
                  Automatically runs multilingual AI analysis, risk detection, and safe reply
                  drafting.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#8E94B2] hover:text-[#0F172A]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddReview} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Customer Name
                  </label>
                  <input
                    required
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="e.g., Rohan Sharma"
                    className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Rating</label>
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(data?.locations.length || 0) > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Business Location
                  </label>
                  <select
                    value={locationId || data?.locations[0]?.id || ''}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-sm"
                  >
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
                  Review Text (English, Hindi, or Hinglish)
                </label>
                <textarea
                  required
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="e.g., Service bahut slow thi par khana achha tha..."
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="saas-btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="saas-btn-primary text-xs">
                  <Sparkles size={13} />
                  {saving ? 'Saving & Analyzing...' : 'Save & Analyze Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="saas-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 justify-between">
        <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
          <Search size={15} className="absolute left-3 top-2.5 text-[#9CA3AF]" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search reviewer, Hinglish phrase, or complaint..."
            className="w-full rounded-xl border border-[#DCECE8] bg-[#F3FAF8] py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-xs font-medium text-[#374151]"
          >
            <option value="all">All Sentiments</option>
            <option value="Positive">Positive</option>
            <option value="Neutral">Neutral</option>
            <option value="Negative">Negative</option>
          </select>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-xs font-medium text-[#374151]"
          >
            <option value="all">All Languages</option>
            <option value="Hinglish">Hinglish</option>
            <option value="Hindi">Hindi</option>
            <option value="English">English</option>
          </select>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-xs font-medium text-[#374151]"
          >
            <option value="all">All Ratings</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} Stars
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-[#DCECE8] bg-white px-3 py-2 text-xs font-medium text-[#374151]"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Needs Reply</option>
            <option value="high_risk">High Risk Only</option>
            <option value="published">Published to Google</option>
          </select>

          <button
            onClick={() => setShowAddModal(true)}
            className="saas-btn-primary text-xs px-3.5 py-2 col-span-2 sm:col-span-1 justify-center"
          >
            <Plus size={14} />
            Add Review
          </button>
        </div>
      </div>

      {/* Reviews List */}
      <div className="saas-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF6F4] flex items-center justify-between">
          <p className="text-xs font-semibold text-[#5A706B]">
            Showing {filtered.length} of {data?.reviews.length || 0} reviews
          </p>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#5A706B]">
              {(data?.reviews.length || 0) === 0
                ? 'No reviews stored yet. Click "Add Review" or connect Google Business Profile.'
                : 'No reviews match the selected filters.'}
            </p>
            {(data?.reviews.length || 0) === 0 && (
              <button
                onClick={() => setShowAddModal(true)}
                className="saas-btn-primary text-xs mx-auto"
              >
                <Plus size={14} /> Add First Customer Review
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#EEF6F4]">
            {filtered.map((rev) => (
              <div
                key={rev.id}
                onClick={() => navigate(`/app/analysis/${rev.id}`)}
                className="p-4 sm:p-5 hover:bg-[#F8FCFB] cursor-pointer transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <img
                      src={
                        rev.reviewerPhotoUrl ||
                        `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                          rev.reviewerName
                        )}`
                      }
                      alt={rev.reviewerName}
                      className="h-8 w-8 rounded-full bg-[#F3FAF8] shrink-0"
                    />
                    <div>
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {rev.reviewerName}
                      </span>
                      <span className="mx-2 text-[#CBD5E1]">•</span>
                      <span className="text-xs text-[#5A706B]">{rev.locationTitle}</span>
                    </div>
                    <RatingStars rating={rev.rating} size={13} />
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#F3FAF8] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                      <Star size={11} className="fill-[#F59E0B] text-[#F59E0B]" />
                      {rev.rating}.0
                    </span>
                  </div>

                  <p className="text-sm text-[#334155] leading-relaxed">{rev.comment}</p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <SentimentBadge sentiment={rev.analysis?.sentiment} />
                    <LanguageBadge language={rev.analysis?.detectedLanguage} />
                    <RiskBadge riskLevel={rev.analysis?.riskLevel} />
                    <ReplyStatusBadge status={rev.replyStatus} />
                    {rev.analysis?.mainComplaint && (
                      <span className="text-xs text-[#5A706B]">
                        Issue: <strong className="text-[#0F172A]">{rev.analysis.mainComplaint}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/app/analysis/${rev.id}`);
                    }}
                    className="saas-btn-primary text-xs px-3.5 py-2"
                  >
                    <Sparkles size={13} />
                    Open AI Studio
                  </button>
                  <button
                    onClick={(e) => void handleDeleteReview(e, rev.id)}
                    title="Delete review"
                    className="rounded-xl border border-[#DCECE8] bg-white p-2 text-[#64748B] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
