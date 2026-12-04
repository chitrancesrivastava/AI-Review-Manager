import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import { cleanText, isValidEmail, validateBusinessSettingsInput } from '../../shared/validation';

export function SettingsPage() {
  const {
    data,
    refresh,
    syncNow,
    syncing,
    isProductionMode,
    connectDemoGoogle,
    resetDemo,
    updateBusinessInState,
    pushToast,
  } = useWorkspace();

  const business = data?.business;
  const conn = data?.connectionStatus;
  const locations = data?.locations || [];
  const syncLogs = data?.syncLogs || [];

  const [businessName, setBusinessName] = useState(business?.businessName || '');
  const [businessType, setBusinessType] = useState(business?.businessType || 'Restaurant');
  const [city, setCity] = useState(business?.city || '');
  const [defaultReplyTone, setDefaultReplyTone] = useState(
    business?.defaultReplyTone || 'warm_professional'
  );
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(business?.autoSyncEnabled ?? true);
  const [autoSyncIntervalMinutes, setAutoSyncIntervalMinutes] = useState(
    business?.autoSyncIntervalMinutes ?? 15
  );
  const [saving, setSaving] = useState(false);

  const [oauthModalOpen, setOauthModalOpen] = useState(false);
  const [demoGoogleEmail, setDemoGoogleEmail] = useState('aarav.mehta@spicegarden.in');
  const [connecting, setConnecting] = useState(false);

  const [addLocOpen, setAddLocOpen] = useState(false);
  const [newLocTitle, setNewLocTitle] = useState('');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [newLocCategory, setNewLocCategory] = useState('Restaurant');

  useEffect(() => {
    if (business) {
      setBusinessName(business.businessName);
      setBusinessType(business.businessType);
      setCity(business.city);
      setDefaultReplyTone(business.defaultReplyTone);
      setAutoSyncEnabled(business.autoSyncEnabled);
      setAutoSyncIntervalMinutes(business.autoSyncIntervalMinutes);
    }
  }, [business]);

  const handleConnectGoogle = async () => {
    if (!isProductionMode) {
      setOauthModalOpen(true);
      return;
    }
    try {
      const { authUrl } = await api.startGoogleOAuth();
      window.location.href = authUrl;
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Google OAuth Server Configuration Required',
        description:
          err instanceof Error
            ? err.message
            : 'Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server .env.',
      });
    }
  };

  const handleConfirmDemoOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = demoGoogleEmail.trim();
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      pushToast({ type: 'error', title: 'Invalid email address' });
      return;
    }
    setConnecting(true);
    try {
      await connectDemoGoogle(trimmedEmail || 'aarav.mehta@spicegarden.in');
      setOauthModalOpen(false);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    await api.disconnectGoogle();
    await refresh();
    pushToast({
      type: 'info',
      title: isProductionMode ? 'Google Connection Cleared' : 'Disconnected Demo Google Profile',
    });
  };

  const handleToggleLocation = async (id: string, isSelected: boolean) => {
    try {
      await api.toggleLocation(id, isSelected);
      await refresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not update location',
        description: err instanceof Error ? err.message : 'Error updating location',
      });
    }
  };

  const handleDeleteLocation = async (id: string) => {
    try {
      await api.deleteLocation(id);
      await refresh();
      pushToast({ type: 'info', title: 'Location removed' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete location',
      });
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = cleanText(newLocTitle, 120);
    if (cleanTitle.length < 2) {
      pushToast({
        type: 'error',
        title: 'Invalid Location Name',
        description: 'Location name must be at least 2 characters.',
      });
      return;
    }
    try {
      await api.addDemoLocation({
        locationTitle: cleanTitle,
        address: cleanText(newLocAddress, 240) || `${cleanText(city, 80) || 'Bengaluru'}, India`,
        primaryCategory: cleanText(newLocCategory, 80) || businessType,
      });
      setNewLocTitle('');
      setNewLocAddress('');
      setAddLocOpen(false);
      await refresh();
      pushToast({
        type: 'success',
        title: 'Location Saved',
        description: isProductionMode
          ? 'Persisted to Supabase business_locations.'
          : 'Added to Demo workspace.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Could not add location',
        description: err instanceof Error ? err.message : 'Error creating location',
      });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const checked = validateBusinessSettingsInput({
      businessName,
      businessType,
      city,
      defaultReplyTone,
      autoSyncIntervalMinutes,
    });
    if (!checked.valid) {
      pushToast({
        type: 'error',
        title: 'Invalid Business Settings',
        description: checked.error || 'Please review your settings fields.',
      });
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateSettings({
        businessName: cleanText(businessName, 140),
        businessType,
        city: cleanText(city, 100),
        defaultReplyTone,
        autoSyncEnabled,
        autoSyncIntervalMinutes,
      });
      updateBusinessInState(res.business);
      pushToast({
        type: 'success',
        title: 'Business preferences saved',
        description: isProductionMode ? 'Updated in Supabase PostgreSQL.' : 'Saved in Demo Mode.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Could not save settings',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Demo OAuth Modal (Demo Mode only) */}
      {oauthModalOpen && !isProductionMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md saas-card light-sweep-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488] font-extrabold">
                  G
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#13162D]">
                    Google Business Profile (Demo OAuth)
                  </h3>
                  <p className="text-[11px] text-[#5A607F]">
                    Simulates OAuth 2.0 consent in Demo Mode only
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOauthModalOpen(false)}
                className="text-[#8E94B2] hover:text-[#13162D]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmDemoOAuth} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#2E324D] mb-1">
                  Select Demo Google Account
                </label>
                <input
                  type="email"
                  required
                  value={demoGoogleEmail}
                  onChange={(e) => setDemoGoogleEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOauthModalOpen(false)}
                  className="saas-btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={connecting} className="saas-btn-primary text-xs">
                  <CheckCircle2 size={14} />
                  {connecting ? 'Connecting...' : 'Authorize Demo Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Location Modal */}
      {addLocOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md saas-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">Add Business Location</h3>
              <button
                onClick={() => setAddLocOpen(false)}
                className="text-[#8E94B2] hover:text-[#0F172A]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddLocation} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#2E324D] mb-1">
                  Location Name
                </label>
                <input
                  required
                  value={newLocTitle}
                  onChange={(e) => setNewLocTitle(e.target.value)}
                  placeholder="e.g. Spice Garden — Indiranagar"
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E324D] mb-1">Address</label>
                <input
                  value={newLocAddress}
                  onChange={(e) => setNewLocAddress(e.target.value)}
                  placeholder="100 Feet Road, Indiranagar, Bengaluru"
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E324D] mb-1">Category</label>
                <input
                  value={newLocCategory}
                  onChange={(e) => setNewLocCategory(e.target.value)}
                  placeholder="Restaurant / Dental Clinic / Salon"
                  className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddLocOpen(false)}
                  className="saas-btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="saas-btn-primary text-xs">
                  Save Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Integration Status Panel */}
      <div className="saas-card light-sweep-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEDF8] pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F6F3] text-[#0D9488]">
              <Globe size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Supabase &amp; Google Business Profile Integration
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                    isProductionMode
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isProductionMode ? 'Supabase Production Mode' : 'Demo Mode (Isolated)'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                {isProductionMode
                  ? 'Authenticated via Supabase Auth with PostgreSQL Row Level Security isolating your business data.'
                  : 'Demo Mode runs locally with sample data. Sign in via Supabase Auth to persist real business data.'}
                {conn?.googleEmail ? ` Google Account: ${conn.googleEmail}.` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isProductionMode && (
              <button
                onClick={() => void resetDemo()}
                className="saas-btn-secondary text-xs"
                title="Restore initial demo reviews & tasks"
              >
                <RotateCcw size={13} />
                Reset Demo Data
              </button>
            )}

            {conn?.connected ? (
              <>
                <button
                  onClick={() => void syncNow()}
                  disabled={syncing}
                  className="saas-btn-primary text-xs"
                >
                  <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                  Sync Locations &amp; Reviews
                </button>
                <button
                  onClick={() => void handleDisconnectGoogle()}
                  className="saas-btn-secondary text-xs text-rose-600"
                >
                  <Unplug size={14} />
                  Disconnect
                </button>
              </>
            ) : (
              <button onClick={() => void handleConnectGoogle()} className="saas-btn-primary text-xs">
                <ExternalLink size={14} />
                {isProductionMode
                  ? 'Connect Google Business Profile'
                  : 'Connect Demo Google Profile'}
              </button>
            )}
          </div>
        </div>

        {/* Service Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-xl border border-[#DCECE8] bg-[#F3FAF8] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Database size={15} className="text-[#0D9488]" />
                Supabase Auth &amp; Postgres
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isProductionMode
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isProductionMode ? 'Live Connected' : 'Demo Only'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#475569]">
              {isProductionMode
                ? `Connected to project ${conn?.supabaseProjectRef || 'Supabase'} with owner RLS isolation.`
                : 'Sign in with a Supabase account on /auth to switch to Production Mode.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCECE8] bg-[#F3FAF8] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <KeyRound size={15} className="text-[#0284C7]" />
                Google OAuth 2.0 &amp; GBP API
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                {conn?.connected ? 'Connected' : 'Server Keys Needed'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#475569]">
              Requires server-side <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>,
              and <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env</code>.
            </p>
          </div>

          <div className="rounded-xl border border-[#DCECE8] bg-[#F3FAF8] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Sparkles size={15} className="text-[#059669]" />
                Gemini AI Engine
              </span>
              <span className="rounded-full bg-[#CCFBF1] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                {conn?.geminiConfigured ? 'Live Gemini' : 'Rule Analyzer Active'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#475569]">
              Add <code>GEMINI_API_KEY</code> to server <code>.env</code> for live Gemini models;
              analysis &amp; replies persist directly in Supabase.
            </p>
          </div>
        </div>

        {/* Business Locations CRUD */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Business Locations ({locations.length})
            </h3>
            <button
              onClick={() => setAddLocOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#99F6E4] bg-[#E6F6F3] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
            >
              <Plus size={13} />
              Add Location
            </button>
          </div>

          {locations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CDE2DC] p-6 text-center text-xs text-[#5A706B]">
              No locations added yet. Click &ldquo;Add Location&rdquo; to register your storefront.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#DCECE8] p-3.5 hover:border-[#5EEAD4] transition-colors"
                >
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={loc.isSelected}
                      onChange={(e) => void handleToggleLocation(loc.id, e.target.checked)}
                      className="mt-1 accent-[#0D9488]"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-[#0F172A]">{loc.locationTitle}</span>
                        {loc.isVerified && (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#5A706B]">{loc.address}</p>
                      <p className="mt-1 text-[10px] text-[#8E94B2]">
                        Status: {loc.syncStatus} • Last synced:{' '}
                        {loc.lastSyncedAt
                          ? new Date(loc.lastSyncedAt).toLocaleString('en-IN')
                          : 'Never'}
                      </p>
                    </div>
                  </label>
                  <button
                    onClick={() => void handleDeleteLocation(loc.id)}
                    className="text-[#94A3B8] hover:text-rose-600 p-1"
                    title="Delete location"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Business & Automation Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSaveSettings} className="lg:col-span-7 saas-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0F172A]">Business &amp; Sync Preferences</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1">
                Business Name
              </label>
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1">Industry</label>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as typeof businessType)}
                className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm bg-white"
              >
                <option value="Restaurant">Restaurant</option>
                <option value="Hotel">Hotel</option>
                <option value="Clinic">Clinic</option>
                <option value="Salon">Salon</option>
                <option value="Local Business">Local Business</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E324D] mb-1">
                Default AI Reply Tone
              </label>
              <select
                value={defaultReplyTone}
                onChange={(e) => setDefaultReplyTone(e.target.value as typeof defaultReplyTone)}
                className="w-full rounded-xl border border-[#DCECE8] px-3 py-2 text-sm bg-white"
              >
                <option value="warm_professional">Warm &amp; Professional</option>
                <option value="empathetic_apology">Empathetic Apology</option>
                <option value="concise_polite">Concise &amp; Polite</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F3FAF8] border border-[#DCECE8] p-3.5">
            <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={autoSyncEnabled}
                onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                className="accent-[#0D9488]"
              />
              Enable periodic automatic Google review sync
            </label>
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <span>Every</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={autoSyncIntervalMinutes}
                onChange={(e) => setAutoSyncIntervalMinutes(Number(e.target.value))}
                className="w-16 rounded-lg border border-[#DCECE8] bg-white px-2 py-1 text-center text-xs"
              />
              <span>minutes</span>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-800">
            <ShieldCheck size={16} className="shrink-0" />
            Manual owner approval is always enforced before publishing any reply to Google.
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="saas-btn-primary text-xs">
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>

        {/* Sync Audit Logs */}
        <div className="lg:col-span-5 saas-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Synchronization Logs</h3>
          {syncLogs.length === 0 ? (
            <p className="text-xs text-[#5A706B]">No sync logs recorded yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {syncLogs.map((log) => (
                <div key={log.id} className="saas-well p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0F172A] capitalize">
                      {log.triggerType.replace('_', ' ')} ({log.mode})
                    </span>
                    <span className="text-[10px] text-[#8E94B2]">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-[#475569]">{log.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
