import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { DemoTourBanner } from './DemoTourBanner';
import { ExportDataMenu } from './ExportDataMenu';

const MAIN_MENU = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/reviews', label: 'All Reviews', icon: MessageSquareText },
  { to: '/app/analysis', label: 'AI Analysis', icon: Sparkles },
  { to: '/app/actions', label: 'Action Center', icon: CheckSquare },
  { to: '/app/insights', label: 'AI Insights', icon: BarChart3 },
  { to: '/app/reports', label: 'Weekly Reports', icon: FileBarChart2 },
  { to: '/app/qr-voice', label: 'QR Voice Reviews', icon: QrCode },
];

const PAGE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: '/app/dashboard', title: 'Reviews Dashboard' },
  { prefix: '/app/reviews', title: 'All Customer Reviews' },
  { prefix: '/app/analysis', title: 'AI Review Analysis & Reply Studio' },
  { prefix: '/app/actions', title: 'Action Center' },
  { prefix: '/app/insights', title: 'AI Insights & Trends' },
  { prefix: '/app/reports', title: 'Weekly Reports' },
  { prefix: '/app/qr-voice', title: 'QR Voice Reviews' },
  { prefix: '/app/settings', title: 'Settings & Google Integration' },
];

export function AppShell() {
  const {
    data,
    loading,
    syncing,
    error,
    syncNow,
    globalSearch,
    setGlobalSearch,
    selectedLocationId,
    setSelectedLocationId,
    demoTourOpen,
    setDemoTourOpen,
    isProductionMode,
    authUser,
    authInitialized,
    logout,
  } = useWorkspace();

  const location = useLocation();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (!authInitialized) {
    return (
      <div className="min-h-screen bg-[#F3FAF8] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-[#475569]">
          <RefreshCw size={18} className="animate-spin text-[#0D9488]" />
          Verifying session...
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const pageTitle =
    PAGE_TITLES.find((p) => location.pathname.startsWith(p.prefix))?.title || 'AI Review Manager';

  const highRiskReviews = (data?.reviews || []).filter(
    (r) => r.analysis?.riskLevel === 'high' && r.replyStatus !== 'published'
  );
  const pendingCount = data?.summary.pendingReplies ?? 0;
  const conn = data?.connectionStatus;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#EAECEF]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-[#F3F4F6]">
        <button
          onClick={() => navigate('/app/dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#0D9488] to-[#059669] text-white shadow-pill">
            <Sparkles size={16} />
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <span className="block text-[15px] font-extrabold tracking-tight text-[#0F172A]">
                AI Review <span className="text-[#0D9488]">Manager</span>
              </span>
              <span className="block text-[10px] font-medium text-[#5A706B]">
                Review-to-Action OS
              </span>
            </div>
          )}
        </button>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex h-6 w-6 items-center justify-center rounded-md border border-[#EAECEF] text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-[#6B7280]"
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      {/* Search bar */}
      {!collapsed && (
        <div className="px-3.5 pt-4 pb-2">
          <div className="relative flex items-center">
            <Search size={14} className="absolute left-3 text-[#9CA3AF]" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                if (!location.pathname.startsWith('/app/reviews') && e.target.value.trim()) {
                  navigate('/app/reviews');
                }
              }}
              placeholder="Search reviews..."
              className="w-full rounded-xl border border-[#DCECE8] bg-[#F3FAF8] py-2 pl-8 pr-12 text-xs text-[#0F172A] placeholder:text-[#7C938E] focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2.5 rounded-md border border-[#EAECEF] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF]">
              ⌘ K
            </span>
          </div>
        </div>
      )}

      {/* Main menu */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {!collapsed && (
          <p className="px-2.5 pb-2 text-[11px] font-medium text-[#9CA3AF]">Main Menu</p>
        )}
        <nav className="space-y-1">
          {MAIN_MENU.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] transition-all ${
                    isActive
                      ? 'bg-[#E6F6F3] border border-[#BEE5DC] font-semibold text-[#0F172A]'
                      : 'border border-transparent font-medium text-[#475569] hover:bg-[#F3FAF8] hover:text-[#0F172A]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        size={16}
                        className={isActive ? 'text-[#0D9488]' : 'text-[#64748B] group-hover:text-[#0F172A]'}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!collapsed && item.to === '/app/reviews' && pendingCount > 0 && (
                      <span className="rounded-full bg-[#CCFBF1] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] tabular-nums">
                        {pendingCount}
                      </span>
                    )}
                    {!collapsed && item.to === '/app/actions' && (data?.tasks.filter((t) => t.status !== 'completed').length ?? 0) > 0 && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums">
                        {data?.tasks.filter((t) => t.status !== 'completed').length}
                      </span>
                    )}
                    {!collapsed && item.to === '/app/qr-voice' && (data?.qrSubmissions?.length ?? 0) > 0 && (
                      <span className="rounded-full bg-[#E6F6F3] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] tabular-nums">
                        {data?.qrSubmissions.length}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom utility section */}
      <div className="border-t border-[#F3F4F6] px-3 py-3 space-y-1">
        <NavLink
          to="/app/settings"
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-all ${
              isActive
                ? 'bg-[#F7F6FC] border border-[#EAE8F5] font-semibold text-[#111827]'
                : 'border border-transparent font-medium text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]'
            }`
          }
        >
          <Settings size={16} className="text-[#6B7280]" />
          {!collapsed && <span>Settings & Google</span>}
        </NavLink>
        <NavLink
          to="/"
          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]"
        >
          <Home size={16} className="text-[#6B7280]" />
          {!collapsed && <span>Product Landing</span>}
        </NavLink>
        {authUser && !collapsed && (
          <button
            onClick={() => {
              logout();
              navigate('/auth');
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#6B7280] hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3FAF8]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/30" onClick={() => setMobileOpen(false)} />
          <div className="relative z-50 w-64 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#EAECEF]">
          <div className="flex items-center justify-between h-14 sm:h-16 px-3.5 sm:px-6">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg border border-[#EAECEF] p-2 text-[#4B5563]"
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-[#111827] truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Connection Status Pill */}
              <button
                onClick={() => navigate('/app/settings')}
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                  isProductionMode
                    ? conn?.connected
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isProductionMode
                      ? conn?.connected
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-sky-500'
                      : 'bg-amber-500'
                  }`}
                />
                {isProductionMode
                  ? conn?.connected
                    ? 'Supabase + Google Live'
                    : 'Supabase Production'
                  : 'Demo Mode (Sample Data)'}
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#EAECEF] bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                  aria-label="Alerts"
                >
                  <Bell size={16} />
                  {highRiskReviews.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                      {highRiskReviews.length}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="fixed inset-x-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-80 rounded-2xl border border-[#EAECEF] bg-white p-3 shadow-elevated z-30">
                    <div className="flex items-center justify-between pb-2 border-b border-[#F3F4F6]">
                      <span className="text-xs font-semibold text-[#111827]">
                        Smart Risk & Sync Alerts
                      </span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-[#6B7280] hover:text-[#111827]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2 space-y-2 max-h-64 overflow-y-auto">
                      {highRiskReviews.length === 0 ? (
                        <p className="text-xs text-[#6B7280] py-2">
                          No unapproved high-risk reviews pending.
                        </p>
                      ) : (
                        highRiskReviews.map((rev) => (
                          <button
                            key={rev.id}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(`/app/analysis/${rev.id}`);
                            }}
                            className="w-full text-left rounded-xl border border-rose-100 bg-rose-50/70 p-2.5 hover:bg-rose-50"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                              <AlertTriangle size={13} />
                              {rev.reviewerName} • {rev.rating}★ High Risk
                            </div>
                            <p className="mt-1 text-[11px] text-rose-700 line-clamp-2">
                              {rev.analysis?.riskReasons?.[0] || rev.comment}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Owner Avatar */}
              <button
                onClick={() => navigate('/app/settings')}
                className="flex items-center gap-2 rounded-xl border border-[#DCECE8] bg-white py-1 pl-1.5 pr-2.5 hover:bg-[#F3FAF8]"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#CCFBF1] text-xs font-bold text-[#0F766E]">
                  {(data?.business.businessName || 'SG').slice(0, 2).toUpperCase()}
                </div>
                <span className="hidden md:block text-xs font-medium text-[#111827] max-w-[130px] truncate">
                  {authUser?.name || data?.business.businessName || 'Owner'}
                </span>
                <ChevronDown size={13} className="text-[#9CA3AF]" />
              </button>
            </div>
          </div>

          {/* Sub-toolbar matching reference design */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-6 py-2.5 border-t border-[#F3F4F6] bg-[#FCFCFD]">
            <div className="flex items-center gap-2.5 w-full sm:w-auto min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCECE8] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] w-full sm:w-auto min-w-0">
                <MapPin size={13} className="text-[#0D9488] shrink-0" />
                <select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  className="bg-transparent focus:outline-none cursor-pointer w-full sm:w-auto truncate"
                  aria-label="Filter by business location"
                >
                  <option value="all">All Verified Locations ({data?.locations.length || 0})</option>
                  {(data?.locations || []).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.locationTitle}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {!isProductionMode && (
                <button
                  onClick={() => setDemoTourOpen(!demoTourOpen)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                    demoTourOpen
                      ? 'border-[#0D9488] bg-[#E6F6F3] text-[#0F766E]'
                      : 'border-[#DCECE8] bg-white text-[#1E293B] hover:border-[#0D9488]'
                  }`}
                >
                  <Play size={12} className="fill-current" />
                  <span className="sm:hidden">{demoTourOpen ? 'Hide Demo' : 'Demo'}</span>
                  <span className="hidden sm:inline">
                    {demoTourOpen ? 'Hide 2-Min Demo' : '2-Min Demo Guide'}
                  </span>
                </button>
              )}
              <ExportDataMenu />
              <button
                onClick={() => void syncNow()}
                disabled={syncing || loading}
                className="saas-btn-primary text-xs px-3 sm:px-3.5 py-2 flex-1 sm:flex-initial"
              >
                <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                <span className="sm:hidden">{syncing ? 'Syncing...' : 'Sync Reviews'}</span>
                <span className="hidden sm:inline">
                  {syncing ? 'Syncing Reviews...' : 'Sync Google Reviews'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="flex items-center gap-3 text-sm text-[#6B7280]">
                <RefreshCw size={18} className="animate-spin text-[#0D9488]" />
                Loading workspace...
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <strong>Workspace Error:</strong> {error}
                </div>
              )}
              {data?.migrationNotice && (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <strong>Database Setup Needed:</strong> {data.migrationNotice}
                </div>
              )}
              {!isProductionMode && <DemoTourBanner />}
              <Outlet />
            </>
          )}
        </main>

        {/* Mobile Bottom Tab Navigation */}
        <nav
          aria-label="Mobile workspace navigation"
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[#DCECE8] bg-white/95 backdrop-blur-lg pb-safe"
        >
          <div className="grid grid-cols-5 h-16">
            {[
              { to: '/app/dashboard', label: 'Home', icon: LayoutDashboard, badge: 0 },
              { to: '/app/reviews', label: 'Reviews', icon: MessageSquareText, badge: pendingCount },
              { to: '/app/analysis', label: 'AI Reply', icon: Sparkles, badge: 0 },
              { to: '/app/qr-voice', label: 'QR Voice', icon: QrCode, badge: 0 },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                      isActive ? 'text-[#0D9488]' : 'text-[#64748B]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div
                        className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                          isActive ? 'bg-[#E6F6F3]' : ''
                        }`}
                      >
                        <Icon size={17} />
                        {tab.badge > 0 && (
                          <span className="absolute -top-0.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0D9488] px-1 text-[9px] font-bold text-white tabular-nums">
                            {tab.badge > 99 ? '99+' : tab.badge}
                          </span>
                        )}
                      </div>
                      <span className="truncate">{tab.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                mobileOpen ? 'text-[#0D9488]' : 'text-[#64748B]'
              }`}
            >
              <div className="flex h-7 w-11 items-center justify-center rounded-full">
                <Menu size={17} />
              </div>
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
