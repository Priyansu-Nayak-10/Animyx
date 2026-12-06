import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Compass,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../features/auth/AuthContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useUserAccount } from '../../hooks/useUserAccount';
import { animeApi, getAnimePoster, getAnimeTitle } from '../../lib/api';
import { cn } from '../../lib/cn';
import type { JikanAnime } from '../../types/anime';
import { Button, Modal } from '../ui';

const NAV_GROUPS = [
  {
    label: 'Discover',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/discover', label: 'Discover', icon: Compass },
      { to: '/seasonal', label: 'Seasonal', icon: Sparkles },
      { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'Library',
    items: [
      { to: '/watchlist', label: 'Watchlist', icon: Bookmark },
      { to: '/completed', label: 'Completed', icon: CheckCircle2 },
      { to: '/insights', label: 'Insights', icon: BarChart3 },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: User },
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/data', label: 'Data', icon: Database },
    ],
  },
];

export function AppShell() {
  const { user, signOut } = useAuth();
  const { profile, settings } = useUserAccount();
  const { items: notifications, unreadCount, markAllRead, clearAll } = useNotifications();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdResults, setCmdResults] = useState<JikanAnime[]>([]);
  const [cmdLoading, setCmdLoading] = useState(false);

  const displayName =
    profile?.name ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Otaku';

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Debounced command palette search
  useEffect(() => {
    if (!cmdOpen) return;
    const q = cmdQuery.trim();
    if (q.length < 2) {
      setCmdResults([]);
      return;
    }
    let cancelled = false;
    setCmdLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await animeApi.search({ q, limit: '6' });
        if (!cancelled) setCmdResults(res.data ?? []);
      } catch {
        if (!cancelled) setCmdResults([]);
      } finally {
        if (!cancelled) setCmdLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cmdQuery, cmdOpen]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/signin', { replace: true });
  };

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between p-3">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <Link to="/dashboard" className="font-display text-xl font-extrabold tracking-tight text-white">
            {collapsed && !isMobile ? (
              <span className="text-[var(--brand-accent)]">A</span>
            ) : (
              <>
                ANIM<span className="text-[var(--brand-accent)]">YX</span>
              </>
            )}
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/5 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/5 hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        <nav className="space-y-5" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {(!collapsed || isMobile) && (
                <p className="px-2.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--brand-primary)]/20 text-white border border-[var(--border-active)]'
                          : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-white border border-transparent',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && <span>{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {(!collapsed || isMobile) && <span>Sign Out</span>}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200',
          collapsed ? 'w-[68px]' : 'w-[240px]',
        )}
      >
        <div className="sticky top-0 h-screen overflow-y-auto">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-y-0 left-0 z-10 w-64 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              {renderNavContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 backdrop-blur-xl md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-white/5 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-9 w-56 items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-active)] sm:w-72 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                Search anime...
              </span>
              <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium">Ctrl K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition-colors hover:border-[var(--border-active)] hover:text-white cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-primary)] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => markAllRead.mutate()}
                        className="text-[11px] text-[var(--brand-accent)] hover:underline cursor-pointer"
                      >
                        Mark read
                      </button>
                      <button
                        type="button"
                        onClick={() => clearAll.mutate()}
                        className="text-[11px] text-[var(--text-muted)] hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          to={n.mal_id ? `/anime/${n.mal_id}` : '/dashboard'}
                          onClick={() => setNotifOpen(false)}
                          className={cn(
                            'block rounded-xl border p-2.5 text-xs transition-colors',
                            n.is_read
                              ? 'border-transparent bg-white/[0.02] text-[var(--text-secondary)]'
                              : 'border-[var(--border-active)] bg-violet-500/10 text-white',
                          )}
                        >
                          <p className="font-medium leading-snug">{n.message}</p>
                          <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                            {new Date(n.created_at).toLocaleString()}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--border-active)]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--brand-primary)]/30 text-[11px] font-bold text-violet-200 uppercase">
                {displayName.slice(0, 1)}
              </span>
              <span className="hidden sm:inline">{displayName}</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* Global Command Palette Modal */}
      <Modal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        title="Quick Search"
        description="Search anime titles or jump to any view"
      >
        <div className="space-y-4">
          <input
            autoFocus
            type="text"
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            placeholder="Type an anime name..."
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm text-white placeholder:text-[var(--text-muted)] focus:border-[var(--border-active)]"
          />

          {cmdLoading && <p className="text-xs text-[var(--text-muted)]">Searching...</p>}

          {cmdResults.length > 0 && (
            <div className="space-y-1.5">
              {cmdResults.map((anime) => (
                <button
                  key={anime.mal_id}
                  type="button"
                  onClick={() => {
                    setCmdOpen(false);
                    navigate(`/anime/${anime.mal_id}`);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-transparent p-2 text-left transition-colors hover:border-[var(--border-active)] hover:bg-white/[0.04] cursor-pointer"
                >
                  <img
                    src={getAnimePoster(anime, true)}
                    alt=""
                    className="h-12 w-9 rounded-lg object-cover bg-white/5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {getAnimeTitle(anime, settings?.title_lang || 'english')}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {anime.type || 'TV'} • {anime.score ? `★ ${anime.score}` : 'Unrated'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {cmdQuery.trim().length >= 2 && !cmdLoading && cmdResults.length === 0 && (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
              <span>No instant matches.</span>
              <Button
                size="sm"
                onClick={() => {
                  setCmdOpen(false);
                  navigate(`/discover?q=${encodeURIComponent(cmdQuery.trim())}`);
                }}
              >
                Open in Discover
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
