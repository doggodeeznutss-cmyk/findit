import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BellRing, Building2, CalendarDays, Check, Crown, Heart, History, LayoutDashboard, LockKeyhole, LogOut,
  Search, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, User as UserIcon, X,
} from 'lucide-react';
import { formatRand } from '../shared/catalog';
import { CityOptionGroups } from '../components/CityOptions';
import { api, errorMessage } from '../lib/api';
import type { BusinessCard, Usage, User } from '../lib/types';
import { formatDate, formatDateTime } from '../lib/format';
import { getSearchPrefs, saveSearchPrefs } from '../lib/prefs';
import { useAuth, useLocation, useToast } from '../context/AppContext';
import { BusinessCard as BusinessCardView } from '../components/BusinessCard';
import { Avatar, EmptyState, Modal, Notice, PageLoader, Spinner } from '../components/ui';

const PLAN_PRICES = { monthly: 4999, yearly: 39900 };

function DashboardShell({ title, description, children, active }: { title: string; description?: string; children: ReactNode; active: 'overview' | 'favourites' | 'history' | 'settings' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const nav = [
    { to: '/dashboard', label: 'Overview', Icon: LayoutDashboard, key: 'overview', end: true },
    { to: '/dashboard/favourites', label: 'Saved favourites', Icon: Heart, key: 'favourites' },
    { to: '/dashboard/history', label: 'Search history', Icon: History, key: 'history' },
    { to: '/dashboard/settings', label: 'Account settings', Icon: Settings, key: 'settings' },
  ];
  const handleLogout = async () => { await logout(); navigate('/'); };
  return (
    <div className="container-x py-8 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden p-4">
            <div className="flex items-center gap-3 border-b border-line pb-4 lg:block">
              <div className="flex items-center gap-3">
                <Avatar name={user.name} color={user.avatarColor} size="lg" />
                <div className="min-w-0 lg:mt-3">
                  <p className="truncate font-semibold text-white">{user.name}</p>
                  <p className="truncate text-xs text-text-muted">{user.email}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">{user.subscription.plan === 'premium' ? <span className="badge-mint"><Crown size={10} /> Premium</span> : <span className="badge-neutral">Free plan</span>}{user.role && <span className="badge-purple"><ShieldCheck size={10} /> {user.role.replace('_', ' ')}</span>}</div>
                </div>
              </div>
            </div>
            <nav className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar lg:grid" aria-label="Dashboard navigation">
              {nav.map(({ to, label, Icon, key, end }) => (
                <NavLink key={to} to={to} end={end} className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active === key ? 'bg-accent/15 text-lavender' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}>
                  <Icon size={16} /> {label}
                </NavLink>
              ))}
              <Link to="/pricing" className="inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-text-muted transition hover:bg-white/5 hover:text-white"><Crown size={16} /> Plans & billing</Link>
              <Link to="/owner" className="inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-text-muted transition hover:bg-white/5 hover:text-white"><Building2 size={16} /> Business dashboard</Link>
              {user.role && <Link to="/admin" className="inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-lavender transition hover:bg-white/5"><ShieldCheck size={16} /> Admin console</Link>}
              <button type="button" onClick={() => void handleLogout()} className="inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-text-muted transition hover:bg-white/5 hover:text-white"><LogOut size={16} /> Sign out</button>
            </nav>
          </div>
        </aside>
        <div className="min-w-0">
          <div className="mb-7">
            <h1 className="text-3xl font-bold text-white sm:text-[34px]">{title}</h1>
            {description && <p className="mt-2 max-w-2xl text-sm text-text-muted">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function useRequireUser() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate('/login?next=/dashboard', { replace: true });
  }, [loading, user, navigate]);
  return { user, loading };
}

function resetText(usage: Usage): string {
  return new Date(usage.resetsAt).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' });
}

export function DashboardOverview() {
  const { user, loading, refresh, setUser } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [favourites, setFavourites] = useState<BusinessCard[] | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resuming, setResuming] = useState(false);

  useEffect(() => { void refresh(); api<{ favourites: BusinessCard[] }>('/api/favourites').then((res) => setFavourites(res.favourites)).catch(() => setFavourites([])); }, [refresh]);

  useEffect(() => {
    if (window.location.hash === '#billing') {
      const timer = window.setTimeout(() => document.getElementById('billing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
      return () => window.clearTimeout(timer);
    }
  }, []);

  if (loading && !user) return <PageLoader />;
  if (!user) return null;

  const sub = user.subscription;
  const premium = sub.plan === 'premium' && sub.status === 'active';
  const usage = user.usage;
  const pct = usage.limit ? Math.min(100, Math.round((usage.count / usage.limit) * 100)) : 0;

  const cancel = async () => {
    setCancelling(true);
    try {
      const res = await api<{ user: User }>('/api/billing/cancel', { method: 'POST' });
      setUser(res.user);
      setCancelOpen(false);
      push('Subscription cancelled. Premium stays active until the end of your paid period.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setCancelling(false);
    }
  };
  const resume = async () => {
    setResuming(true);
    try {
      const res = await api<{ user: User }>('/api/billing/resume', { method: 'POST' });
      setUser(res.user);
      push('Premium resumed. Your plan stays active.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setResuming(false);
    }
  };

  return (
    <DashboardShell title={`Welcome back, ${user.name.split(' ')[0]}.`} description="Your account, plan and daily discovery activity at a glance." active="overview">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">Current plan</p>
          <p className="mt-2 flex items-center gap-2 font-display text-2xl font-bold text-white">{premium ? <><Crown size={21} className="text-mint" /> Premium</> : 'Free'}</p>
          <p className="mt-1 text-xs text-text-muted">{premium ? (sub.billingCycle === 'yearly' ? 'Annual billing' : 'Monthly billing') : 'R0 / month · 10 searches a day'}</p>
        </div>
        <div className="card p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">Searches today</p>
          <p className="mt-2 font-display text-2xl font-bold text-white">{usage.count}{!usage.unlimited && <span className="text-base font-medium text-text-muted"> / {usage.limit}</span>}</p>
          <p className="mt-1 text-xs text-text-muted">{usage.unlimited ? 'Unlimited on Premium' : `${usage.remaining ?? 0} left · resets ${resetText(usage)} SAST`}</p>
        </div>
        <div className="card p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">Saved favourites</p>
          <p className="mt-2 font-display text-2xl font-bold text-white">{favourites === null ? '—' : favourites.length}{!premium && <span className="text-base font-medium text-text-muted"> / 5</span>}</p>
          <Link to="/dashboard/favourites" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-lavender hover:text-white">View saved <ArrowRight size={12} /></Link>
        </div>
        <div className="card p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">Member since</p>
          <p className="mt-2 font-display text-2xl font-bold text-white">{formatDate(user.createdAt, { month: 'short', year: 'numeric' })}</p>
          <p className="mt-1 truncate text-xs text-text-muted">{[user.suburb, user.city].filter(Boolean).join(', ') || 'No area set'}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="card p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div><p className="eyebrow mb-1.5">Daily search usage</p><h2 className="text-xl font-bold text-white">{usage.unlimited ? 'Unlimited discovery' : 'Your free searches today'}</h2></div>
            {usage.unlimited ? <span className="badge-mint"><BadgeCheck size={11} /> Unlimited</span> : <span className="badge-purple">{usage.remaining ?? 0} left</span>}
          </div>
          {!usage.unlimited && (
            <div>
              <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-text-muted"><span>{usage.count} used</span><span>{usage.limit} per day</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]"><div className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-400' : 'bg-gradient-to-r from-accent-deep to-accent'}`} style={{ width: `${pct}%` }} /></div>
              <p className="mt-3 text-xs leading-relaxed text-text-muted">Genuine new searches count once. Filters, sorting, pages and reloads inside a result set are free. Your count resets automatically at midnight SAST (in {Math.max(0, Math.ceil((new Date(usage.resetsAt).getTime() - Date.now()) / 3_600_000))}h).</p>
              {pct >= 100 || pct >= 70 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/25 bg-accent/[0.07] p-3.5">
                  <p className="text-xs text-lavender">{pct >= 100 ? "You've used all 10 searches for today." : 'Running low on searches?'} Upgrade for unlimited discovery.</p>
                  <Link to="/pricing" className="btn-primary btn-sm">Upgrade to Premium</Link>
                </div>
              ) : null}
            </div>
          )}
          {usage.unlimited && <p className="text-sm leading-relaxed text-text-muted">You have made <strong className="text-text-main">{usage.count}</strong> search{usage.count === 1 ? '' : 'es'} today. Premium has no daily cap, so keep exploring. Your advanced filters are unlocked and your search history is being saved.</p>}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Link to="/dashboard/history" className="btn-secondary w-full"><History size={15} /> Search history</Link>
            <Link to="/dashboard/favourites" className="btn-secondary w-full"><Heart size={15} /> Saved favourites</Link>
          </div>
        </section>

        <section id="billing" className="card scroll-mt-28 p-6">
          <p className="eyebrow mb-1.5">Subscription</p>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-white">{premium ? 'FindIt Premium' : 'Free plan'}</h2>
              <p className="mt-1 text-sm text-text-muted">{premium ? `${formatRand(PLAN_PRICES[sub.billingCycle === 'yearly' ? 'yearly' : 'monthly'])} / ${sub.billingCycle === 'yearly' ? 'year' : 'month'} · ${sub.provider === 'admin' ? 'Applied by an administrator' : 'Paid via Whop'}` : 'R0 / month'}</p>
            </div>
            {premium ? <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint"><Crown size={20} /></span> : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white/[0.03] text-lavender"><Sparkles size={20} /></span>}
          </div>

          {premium ? (
            <>
              <div className="mt-5 space-y-2.5 rounded-xl border border-line bg-ink/35 p-4 text-sm">
                <div className="flex justify-between gap-3"><span className="text-text-muted">Status</span><span className="font-medium text-mint">{sub.cancelAtPeriodEnd ? 'Cancels at period end' : 'Active'}</span></div>
                {sub.currentPeriodEnd && <div className="flex justify-between gap-3"><span className="text-text-muted">{sub.cancelAtPeriodEnd ? 'Access ends' : 'Current period ends'}</span><span className="font-medium text-text-main">{formatDate(sub.currentPeriodEnd, { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>}
                <div className="flex justify-between gap-3"><span className="text-text-muted">Auto-renewal</span><span className="font-medium text-text-main">Off</span></div>
              </div>
              {sub.cancelAtPeriodEnd ? (
                <>
                  <Notice tone="warn" className="mt-4">Your subscription is cancelled. Premium stays active until {formatDate(sub.currentPeriodEnd)} and will not be extended after that. You will not be charged again.</Notice>
                  <button type="button" className="btn-primary mt-4 w-full" onClick={() => void resume()} disabled={resuming}>{resuming ? <Spinner /> : null} Resume Premium</button>
                </>
              ) : (
                <>
                  <Notice tone="info" className="mt-4">This plan does not renew automatically. It ends on {formatDate(sub.currentPeriodEnd)} unless you choose to continue. You can cancel now to lock in that end date.</Notice>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button type="button" className="btn-secondary flex-1" onClick={() => setCancelOpen(true)}>Cancel subscription</button>
                    <Link to="/pricing" className="btn-ghost flex-1">Compare plans</Link>
                  </div>
                </>
              )}
              {sub.provider === 'admin' && <p className="mt-3 text-[11px] leading-relaxed text-text-muted">This Premium period was applied by a FindIt administrator. No payment was recorded for it.</p>}
            </>
          ) : (
            <>
              <p className="mt-4 text-sm leading-relaxed text-text-muted">Unlock unlimited searches, advanced filters, unlimited favourites, search history and your Premium badge for {formatRand(PLAN_PRICES.monthly)} per month.</p>
              <Link to="/pricing" className="btn-primary mt-5 w-full">Upgrade to Premium <ArrowRight size={15} /></Link>
              <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-text-muted">No auto-renewal · Secure Whop checkout</p>
            </>
          )}
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-white">Recently saved</h2><Link to="/dashboard/favourites" className="text-xs font-medium text-lavender hover:text-white">View all</Link></div>
          {favourites === null ? <div className="h-24 animate-pulse rounded-xl bg-white/[0.04]" /> : favourites.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-5 text-sm text-text-muted">No favourites yet. Tap “Save to Favourites” on any business profile to keep it here. <Link to="/explore" className="link font-medium">Explore local →</Link></div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {favourites.slice(0, 2).map((b) => <BusinessCardView key={b.id} business={b} hideDescription />)}
            </div>
          )}
        </section>
        <section className="card p-6">
          <h2 className="text-lg font-bold text-white">Account details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-text-muted">Name</dt><dd className="text-right font-medium text-text-main">{user.name}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-text-muted">Email</dt><dd className="break-all text-right font-medium text-text-main">{user.email}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-text-muted">Phone</dt><dd className="text-right font-medium text-text-main">{user.phone || 'Not set'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-text-muted">Area</dt><dd className="text-right font-medium text-text-main">{[user.suburb, user.city].filter(Boolean).join(', ') || 'Not set'}</dd></div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/dashboard/settings" className="btn-secondary btn-sm"><UserIcon size={13} /> Edit profile</Link>
            <Link to="/owner/new" className="btn-secondary btn-sm"><Building2 size={13} /> List a business</Link>
            {user.role && <Link to="/admin" className="btn-secondary btn-sm text-lavender"><ShieldCheck size={13} /> Admin console</Link>}
          </div>
        </section>
      </div>

      <Modal open={cancelOpen} onClose={() => { if (!cancelling) setCancelOpen(false); }} title="Cancel Premium subscription?" size="sm">
        <div className="space-y-4">
          <Notice tone="warn">Your Premium features remain active until {formatDate(sub.currentPeriodEnd)}. After that date your account returns to the Free plan with 10 searches a day and 5 saved favourites. You will not be charged again.</Notice>
          {sub.provider === 'payfast' && <p className="text-xs leading-relaxed text-text-muted">This does not create a refund. Whop payments are one-time payments for the period already bought. Contact support if you believe a payment was made in error.</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCancelOpen(false)} disabled={cancelling}>Keep Premium</button>
            <button type="button" className="btn-danger" onClick={() => void cancel()} disabled={cancelling}>{cancelling ? <Spinner /> : null} Cancel subscription</button>
          </div>
        </div>
      </Modal>
    </DashboardShell>
  );
}

export function FavouritesPage() {
  const { user, loading } = useAuth();
  const { push } = useToast();
  const [items, setItems] = useState<BusinessCard[] | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ favourites: BusinessCard[]; limit: number | null }>('/api/favourites').then((res) => { setItems(res.favourites); setLimit(res.limit); }).catch((err) => { push(errorMessage(err), 'error'); setItems([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login?next=/dashboard/favourites" replace />;

  const remove = async (business: BusinessCard) => {
    setRemovingId(business.id);
    try {
      await api(`/api/favourites/${business.id}`, { method: 'DELETE' });
      setItems((prev) => (prev || []).filter((b) => b.id !== business.id));
      push('Removed from your favourites.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <DashboardShell title="Saved favourites" description="Local spots and services you want to find again quickly." active="favourites">
      {limit !== null && <div className="mb-5 flex flex-col gap-2 rounded-xl border border-line bg-panel/60 px-4 py-3 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between"><span><strong className="text-text-main">{items?.length ?? 0} of {limit}</strong> saved favourites used on the Free plan.</span><Link to="/pricing" className="font-semibold text-lavender hover:text-white">Get unlimited favourites →</Link></div>}
      {items === null ? (
        <div className="grid gap-5 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="card h-80 animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Heart size={22} />} title="No favourites yet" action={<><Link to="/explore" className="btn-primary">Explore local</Link><Link to="/search?location=Benoni" className="btn-secondary">Search businesses</Link></>}>
          When you find a business you like, open its profile and choose “Save to Favourites”. It will appear here for quick access.
        </EmptyState>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {items.map((b) => (
            <BusinessCardView key={b.id} business={b} footerSlot={
              <button type="button" onClick={() => void remove(b)} disabled={removingId === b.id} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-text-muted transition hover:bg-red-500/10 hover:text-red-300" aria-label={`Remove ${b.name} from favourites`}>
                {removingId === b.id ? <Spinner size={13} /> : <Trash2 size={13} />} Remove
              </button>
            } />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}

export function SearchHistoryPage() {
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [history, setHistory] = useState<{ id: string; query: string; location: string | null; resultsCount: number; createdAt: string; categoryName: string | null }[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!user) return;
    if (user.subscription.plan !== 'premium') { setHistory([]); return; }
    api<{ history: { id: string; query: string; location: string | null; resultsCount: number; createdAt: string; categoryName: string | null }[] }>('/api/search-history')
      .then((res) => setHistory(res.history))
      .catch((err) => { setError(errorMessage(err)); setHistory([]); });
  }, [user]);

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login?next=/dashboard/history" replace />;
  const premium = user.subscription.plan === 'premium';

  return (
    <DashboardShell title="Search history" description="Your genuine searches, saved so you can pick up a search again." active="history">
      {!premium ? (
        <div className="card mx-auto max-w-xl p-8 text-center">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-accent/15 text-lavender"><LockKeyhole size={24} /></span>
          <p className="eyebrow mb-2 justify-center">Premium feature</p>
          <h2 className="text-2xl font-bold text-white">Your search history, one upgrade away.</h2>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">Premium keeps your last 50 genuine searches with the category, area, result count and time. Pick up where you left off or run a search again in one click.</p>
          <ul className="mx-auto mt-5 max-w-sm space-y-2 text-left text-sm text-text-muted">
            {['Full search history', 'One-click run again', 'Unlimited new searches', 'Advanced filters'].map((f) => <li key={f} className="flex items-center gap-2"><Check size={14} className="text-mint" /> {f}</li>)}
          </ul>
          <Link to="/pricing" className="btn-primary btn-lg mt-6">Upgrade to Premium <ArrowRight size={16} /></Link>
        </div>
      ) : error ? (
        <EmptyState tone="error" title="Search history could not load">{error}</EmptyState>
      ) : history === null ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-card" />)}</div>
      ) : history.length === 0 ? (
        <EmptyState icon={<History size={22} />} title="No searches yet" action={<Link to="/" className="btn-primary">Start searching</Link>}>
          When you run a new search, it will appear here with its category, area and result count.
        </EmptyState>
      ) : (
        <>
          <div className="space-y-3">
            {history.map((item) => (
              <div key={item.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white">“{item.query}”</p>
                    {item.categoryName && <span className="badge-purple">{item.categoryName}</span>}
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                    <span>{formatDateTime(item.createdAt)}</span>
                    {item.location && <span>· {item.location}</span>}
                    <span>· {item.resultsCount} result{item.resultsCount === 1 ? '' : 's'}</span>
                  </p>
                </div>
                <button type="button" onClick={() => navigate(`/search?q=${encodeURIComponent(item.query)}&location=${encodeURIComponent(item.location || 'all')}`)} className="btn-secondary btn-sm shrink-0"><Search size={13} /> Run again</button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-[11px] text-text-muted">“Run again” starts a new search. Premium searches are unlimited.</p>
        </>
      )}
    </DashboardShell>
  );
}

const PREF_SORTS = [
  { value: 'relevance', label: 'Nearest first' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'price', label: 'Lowest price' },
  { value: 'recent', label: 'Recently added' },
];

export function SettingsPage() {
  const { user, loading, refresh, setUser, logout } = useAuth();
  const { city, setCity } = useLocation();
  const { push } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [suburb, setSuburb] = useState(user?.suburb || '');
  const [saveCity, setSaveCity] = useState(user?.city || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const prefsInit = getSearchPrefs();
  const [prefCity, setPrefCity] = useState(city);
  const [prefRadius, setPrefRadius] = useState(prefsInit.radiusKm);
  const [prefSort, setPrefSort] = useState(prefsInit.sort);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name); setPhone(user.phone || ''); setSuburb(user.suburb || ''); setSaveCity(user.city || '');
  }, [user]);

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login?next=/dashboard/settings" replace />;
  const premium = user.subscription.plan === 'premium';

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const res = await api<{ user: User }>('/api/account', { method: 'PATCH', body: { name, phone, city: saveCity, suburb } });
      setUser(res.user);
      if (saveCity && saveCity !== 'all') setCity(saveCity);
      push('Profile updated.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) { push('The new passwords do not match.', 'error'); return; }
    setPasswordSaving(true);
    try {
      await api('/api/account/password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      push('Password updated. Other sessions were signed out.');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setPasswordSaving(false);
    }
  };

  const savePreferences = (e: FormEvent) => {
    e.preventDefault();
    saveSearchPrefs({ radiusKm: prefRadius, sort: prefSort });
    setCity(prefCity);
    push('Search preferences saved for this browser.');
  };

  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteConfirm !== 'DELETE') { push('Type DELETE to confirm.', 'error'); return; }
    setDeleting(true);
    try {
      await api('/api/account', { method: 'DELETE', body: { password: deletePassword } });
      setUser(null);
      push('Your account and personal content were deleted.', 'info');
      navigate('/');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardShell title="Account settings" description="Edit your profile, change your password and manage your data." active="settings">
      <div className="space-y-5">
        <section className="card p-6">
          <h2 className="text-lg font-bold text-white">Profile information</h2>
          <p className="mt-1 text-xs text-text-muted">This information appears on your reviews and requests as your display name.</p>
          <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="settings-name">Full name</label><input id="settings-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required /></div>
            <div><label className="label" htmlFor="settings-email">Email address</label><input id="settings-email" className="input opacity-60" value={user.email} disabled /><p className="mt-1 text-[10px] text-text-muted">Email changes are not available in this version.</p></div>
            <div><label className="label" htmlFor="settings-phone">Phone number (optional)</label><input id="settings-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+27 82 000 0000" maxLength={30} /></div>
            <div><label className="label" htmlFor="settings-city">City</label><select id="settings-city" className="input" value={saveCity} onChange={(e) => setSaveCity(e.target.value)}><option value="">Not set</option><CityOptionGroups /></select></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="settings-suburb">Suburb (optional)</label><input id="settings-suburb" className="input" value={suburb} onChange={(e) => setSuburb(e.target.value)} placeholder="e.g. Northmead" maxLength={80} /></div>
            <div className="sm:col-span-2 flex justify-end"><button type="submit" className="btn-primary" disabled={profileSaving}>{profileSaving ? <Spinner /> : null} Save profile</button></div>
          </form>
        </section>

        <section className="card p-6">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-lg font-bold text-white">Search preferences</h2><p className="mt-1 text-xs text-text-muted">Default area, radius and sort order for new searches in this browser.</p></div>
            {premium ? <span className="badge-mint"><Crown size={10} /> Premium</span> : <span className="badge-neutral"><LockKeyhole size={10} /> Premium</span>}
          </div>
          {!premium ? (
            <div className="mt-4 rounded-xl border border-line bg-ink/35 p-4">
              <p className="text-sm leading-relaxed text-text-muted">Custom search preferences are part of FindIt Premium. Your chosen city is still remembered for basic browsing. Upgrade to set a default radius and sort order.</p>
              <Link to="/pricing" className="btn-secondary btn-sm mt-3">Unlock preferences <ArrowRight size={13} /></Link>
            </div>
          ) : (
            <form onSubmit={savePreferences} className="mt-5 grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="pref-city">Preferred area</label><select id="pref-city" className="input input-sm" value={prefCity} onChange={(e) => setPrefCity(e.target.value)}><option value="all">All South Africa</option><CityOptionGroups /></select></div>
              <div><label className="label" htmlFor="pref-radius">Default radius</label><select id="pref-radius" className="input input-sm" value={prefRadius} onChange={(e) => setPrefRadius(e.target.value)}><option value="">No limit</option><option value="5">Within 5 km</option><option value="10">Within 10 km</option><option value="15">Within 15 km</option><option value="25">Within 25 km</option><option value="50">Within 50 km</option></select></div>
              <div><label className="label" htmlFor="pref-sort">Default sort</label><select id="pref-sort" className="input input-sm" value={prefSort} onChange={(e) => setPrefSort(e.target.value)}>{PREF_SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
              <div className="sm:col-span-3 flex justify-end"><button type="submit" className="btn-primary"><SlidersHorizontal size={15} /> Save search preferences</button></div>
            </form>
          )}
        </section>

        <section className="card p-6">
          <h2 className="text-lg font-bold text-white">Change password</h2>
          <p className="mt-1 text-xs text-text-muted">Use at least 8 characters with one letter and one number. Changing it signs out your other devices.</p>
          <form onSubmit={changePassword} className="mt-5 grid gap-4 sm:grid-cols-3">
            <div><label className="label" htmlFor="pw-current">Current password</label><input id="pw-current" type="password" autoComplete="current-password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></div>
            <div><label className="label" htmlFor="pw-new">New password</label><input id="pw-new" type="password" autoComplete="new-password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required /></div>
            <div><label className="label" htmlFor="pw-confirm">Confirm new password</label><input id="pw-confirm" type="password" autoComplete="new-password" className="input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} required /></div>
            <div className="sm:col-span-3 flex justify-end"><button type="submit" className="btn-secondary" disabled={passwordSaving}>{passwordSaving ? <Spinner /> : null} Update password</button></div>
          </form>
        </section>

        <section className="rounded-2xl border border-red-400/25 bg-red-500/[0.035] p-6">
          <h2 className="text-lg font-bold text-red-200">Danger zone</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-muted">Deleting your account permanently removes your profile, favourites, search history, reviews, requests, replies and ownership claims. Business listings you own stay on FindIt but become unowned. This cannot be undone.</p>
          {user.role ? <Notice tone="warn" className="mt-4">Administrator accounts cannot be deleted from this page.</Notice> : <button type="button" className="btn-danger mt-4" onClick={() => setDeleteOpen(true)}><Trash2 size={15} /> Delete my account</button>}
        </section>
      </div>

      <Modal open={deleteOpen} onClose={() => { if (!deleting) setDeleteOpen(false); }} title="Delete your FindIt account?" size="sm">
        <form onSubmit={deleteAccount} className="space-y-4">
          <Notice tone="error">This action is permanent. Your account and personal content will be deleted. Owned business listings stay, but will no longer have an owner.</Notice>
          <div><label className="label" htmlFor="delete-password">Confirm your password</label><input id="delete-password" type="password" autoComplete="current-password" className="input" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} required /></div>
          <div><label className="label" htmlFor="delete-confirm">Type DELETE to confirm</label><input id="delete-confirm" className="input font-mono" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="DELETE" autoComplete="off" required /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Cancel</button><button type="submit" className="btn-danger" disabled={deleting || deleteConfirm !== 'DELETE'}>{deleting ? <Spinner /> : <Trash2 size={14} />} Delete account</button></div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
