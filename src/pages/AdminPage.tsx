import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation as useRouterLocation, useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, ArrowLeft, BadgeCheck, Building2, Check, CheckCircle2, Crown, Eye, Flag, FolderTree, LayoutDashboard, LockKeyhole,
  Pencil, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck, Star, Trash2, TrendingUp, UserCog, Users, X, XCircle,
} from 'lucide-react';
import AdminAutoUpdate from './AdminAutoUpdate';
import { formatRand } from '../shared/catalog';
import { api, errorMessage } from '../lib/api';
import type { Category, User } from '../lib/types';
import { formatDate, formatDateTime, timeAgo } from '../lib/format';
import { useAuth, useToast } from '../context/AppContext';
import { Avatar, CategoryIcon, EmptyState, Modal, Notice, PageLoader, Spinner, StatusPill } from '../components/ui';

type AdminStats = {
  totals: {
    realUsers: number; demoUsers: number; freeUsers: number; premiumUsers: number; realSearches: number; demoSearches: number; searchesToday: number;
    listingsTotal: number; listingsApproved: number; listingsApprovedReal: number; listingsApprovedDemo: number; listingsPending: number; listingsRejected: number;
    listingsSuspended: number; revenueCents: number; estMrrCents: number; openReports: number; pendingClaims: number; openRequests: number;
  };
  charts: {
    userGrowth: { label: string; real: number; demo: number }[];
    searchActivity: { label: string; real: number; demo: number }[];
    popularCategories: { name: string; color: string; slug: string; total: number; demo: number }[];
    revenueByMonth: { label: string; rands: number; payments: number }[];
    businessRegistrations: { label: string; real: number; demo: number }[];
  };
  popularSearches: { query: string; total: number; demo: number; real: number }[];
  dataNotes: { demoAccounts: number; demoListings: number; demoSearchRows: number; chartNote: string };
};

type AdminBusiness = {
  id: string; name: string; slug: string; city: string; suburb: string | null; status: string; rejectionReason: string | null; verified: boolean; isDemo: boolean;
  featured: boolean; createdAt: string; updatedAt: string; approvedAt: string | null; coverImage: string | null;
  category: { name: string; color: string }; owner: { name: string; email: string | null } | null;
};

type AdminUser = {
  id: string; name: string; email: string; city: string | null; suburb: string | null; isDemo: boolean; isSuspended: boolean; createdAt: string; role: string | null;
  plan: string; billingCycle: string | null; subscriptionStatus: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; provider: string | null;
  favouriteCount: number; businessCount: number; searchesToday: number;
};

type AdminReport = {
  id: string; targetType: string; targetId: string; target: Record<string, unknown> | null; reason: string; details: string | null; status: string;
  adminNotes: string | null; createdAt: string; resolvedAt: string | null; reporter: { name: string; email: string | null } | null; resolverName: string | null;
};

type AdminClaim = {
  id: string; evidence: string; status: string; adminNotes: string | null; createdAt: string; reviewedAt: string | null;
  business: { id: string; name: string; slug: string; isDemo: boolean; hasOwner: boolean }; claimant: { id: string; name: string; email: string };
};

type AdminCategory = Category & { id: string; sortOrder: number; isActive: boolean; businessCount: number };

const CHART_COLORS = { real: '#A855F7', demo: '#3f5f66', mint: '#00E5C3', grid: '#2a2345', tick: '#A7A0B9' };
const tooltipStyle = { background: '#19152A', border: '1px solid #342C52', borderRadius: '12px', color: '#F5F3FF', fontSize: 12 };
const axisProps = { stroke: CHART_COLORS.grid, tick: { fill: CHART_COLORS.tick, fontSize: 10 }, tickLine: false, axisLine: false };

function ChartCard({ title, caption, children, note }: { title: string; caption?: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4">
        <h2 className="text-base font-bold text-white sm:text-lg">{title}</h2>
        {caption && <p className="mt-1 text-xs text-text-muted">{caption}</p>}
      </div>
      <div className="h-[250px] w-full">{children}</div>
      {note && <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-text-muted">{note}</p>}
    </section>
  );
}

function ChartLegendNote() {
  return (
    <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-text-muted">
      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-accent" /> Real</span>
      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm" style={{ background: CHART_COLORS.demo }} /> Demo</span>
    </div>
  );
}

function AdminOverview({ stats, reloadStats }: { stats: AdminStats | null; reloadStats: () => Promise<void> }) {
  if (!stats) return <PageLoader label="Loading platform statistics" />;
  const t = stats.totals;
  const cards = [
    { label: 'Registered users', value: t.realUsers.toLocaleString('en-ZA'), sub: `${t.demoUsers} demo accounts excluded`, Icon: Users, tone: 'text-lavender' },
    { label: 'Premium subscribers', value: t.premiumUsers.toLocaleString('en-ZA'), sub: `${t.freeUsers} on Free plan`, Icon: Crown, tone: 'text-mint' },
    { label: 'Total searches', value: t.realSearches.toLocaleString('en-ZA'), sub: `${t.searchesToday} real searches today`, Icon: Search, tone: 'text-lavender' },
    { label: 'Approved listings', value: t.listingsApproved.toLocaleString('en-ZA'), sub: `${t.listingsApprovedReal} real · ${t.listingsApprovedDemo} demo`, Icon: Building2, tone: 'text-mint' },
    { label: 'Pending approvals', value: t.listingsPending.toLocaleString('en-ZA'), sub: 'Listings waiting for review', Icon: AlertTriangle, tone: t.listingsPending > 0 ? 'text-amber-300' : 'text-text-muted' },
    { label: 'Open reports', value: t.openReports.toLocaleString('en-ZA'), sub: 'Content moderation queue', Icon: Flag, tone: t.openReports > 0 ? 'text-amber-300' : 'text-text-muted' },
    { label: 'Pending claims', value: t.pendingClaims.toLocaleString('en-ZA'), sub: 'Ownership verification queue', Icon: BadgeCheck, tone: t.pendingClaims > 0 ? 'text-amber-300' : 'text-text-muted' },
    { label: 'Subscription revenue', value: formatRand(t.revenueCents), sub: `Est. MRR from paid plans: ${formatRand(t.estMrrCents)}`, Icon: TrendingUp, tone: 'text-mint' },
  ];
  const revenueTotal = stats.charts.revenueByMonth.reduce((sum, m) => sum + m.rands, 0);
  const maxCategory = Math.max(1, ...stats.charts.popularCategories.map((c) => c.total));
  return (
    <div className="space-y-5">
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, sub, Icon, tone }) => (
          <div key={label} className="card p-5">
            <div className="flex items-center justify-between gap-2"><p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-text-muted">{label}</p><Icon size={16} className={tone} /></div>
            <p className="mt-2 font-display text-2xl font-bold text-white">{value}</p>
            <p className="mt-1 text-[11px] leading-snug text-text-muted">{sub}</p>
          </div>
        ))}
      </div>

      <Notice tone="warn">
        <strong className="font-semibold">Demo data note.</strong> {stats.dataNotes.chartNote} User growth, search activity and business registration charts show demo records as a separate colour. Revenue and totals never include demo records. {stats.dataNotes.demoSearchRows} demo search rows, {stats.dataNotes.demoListings} demo listings and {stats.dataNotes.demoAccounts} demo accounts are in the seed data.
      </Notice>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="User growth" caption="New accounts per week over the last 8 weeks." note="Demo accounts are clearly split. Real accounts exclude seeded demo reviewers.">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.charts.userGrowth} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="gradRealUsers" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS.real} stopOpacity={0.5} /><stop offset="100%" stopColor={CHART_COLORS.real} stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gradDemoUsers" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS.demo} stopOpacity={0.5} /><stop offset="100%" stopColor={CHART_COLORS.demo} stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: '#342C52' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area type="monotone" dataKey="real" name="Real accounts" stroke={CHART_COLORS.real} fill="url(#gradRealUsers)" strokeWidth={2} />
              <Area type="monotone" dataKey="demo" name="Demo accounts" stroke={CHART_COLORS.demo} fill="url(#gradDemoUsers)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Search activity" caption="Genuine searches per day over the last 14 days." note="Counts come from the search_history table. Demo trend rows are included only in the demo series.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.charts.searchActivity} margin={{ top: 6, right: 8, left: -22, bottom: 0 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" /><YAxis allowDecimals={false} {...axisProps} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(168,85,247,.06)' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="real" name="Real searches" fill={CHART_COLORS.real} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="demo" name="Demo searches" fill={CHART_COLORS.demo} radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Most popular categories" caption="Search interest by category, all recorded searches." note="Purple bar length = total searches. The demo share of each total is printed after the count.">
          {stats.charts.popularCategories.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-text-muted">No category search data yet.</div> : (
            <div className="flex h-full flex-col justify-center space-y-3.5">
              {stats.charts.popularCategories.slice(0, 6).map((c) => (
                <div key={c.slug}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-xs"><span className="inline-flex items-center gap-2 font-medium text-text-main"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />{c.name}</span><span className="font-mono text-[10px] text-text-muted">{c.total} <span className="text-text-muted/60">({c.demo} demo)</span></span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]"><div className="h-full rounded-full bg-accent" style={{ width: `${(c.total / maxCategory) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </ChartCard>

        <ChartCard title="Subscription revenue" caption="Completed Whop payments per month, in rand." note={revenueTotal === 0 ? 'No paid subscriptions yet. Revenue is recorded only when Whop confirms a payment by webhook; manual admin grants are not revenue.' : 'Reflects completed Whop payments only. Admin grants and demo records are excluded.'}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.charts.revenueByMonth} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} tickFormatter={(v: number) => `R${v}`} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,229,195,.05)' }} />
              <Bar dataKey="rands" name="Revenue (R)" fill={CHART_COLORS.mint} radius={[5, 5, 0, 0]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Business registrations" caption="Listings added per month over the last 6 months." note="Real and demo listings are shown separately. Registrations count all statuses, not only approved listings.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.charts.businessRegistrations} margin={{ top: 6, right: 8, left: -22, bottom: 0 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(168,85,247,.06)' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="real" name="Real listings" fill={CHART_COLORS.real} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="demo" name="Demo listings" fill={CHART_COLORS.demo} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-base font-bold text-white sm:text-lg">Popular search terms</h2><p className="mt-1 text-xs text-text-muted">Top terms across all searches, with demo rows listed separately.</p></div><button type="button" onClick={() => void reloadStats()} className="btn-secondary btn-sm">Refresh</button></div>
          {stats.popularSearches.length === 0 ? <p className="py-8 text-center text-sm text-text-muted">No searches recorded yet.</p> : (
            <ol className="divide-y divide-line/70">
              {stats.popularSearches.map((item, index) => (
                <li key={item.query} className="flex items-center gap-3 py-2.5">
                  <span className="w-6 font-mono text-[10px] font-bold text-text-muted/60">{String(index + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-text-main">{item.query}</span>
                  <span className="font-mono text-[10px] text-text-muted">{item.real} real</span>
                  <span className="font-mono text-[10px] text-amber-300/70">{item.demo} demo</span>
                  <span className="w-8 text-right font-display text-sm font-bold text-lavender">{item.total}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function AdminBusinesses({ reloadStats }: { reloadStats: () => Promise<void> }) {
  const { push } = useToast();
  const [status, setStatus] = useState('pending');
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ businesses: AdminBusiness[]; counts: Record<string, number> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ business: AdminBusiness; action: 'reject' | 'suspend' } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ businesses: AdminBusiness[]; counts: Record<string, number> }>(`/api/admin/businesses?status=${status}&q=${encodeURIComponent(q)}`);
      setData(res); setError('');
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }, [status, q]);
  useEffect(() => { void load(); }, [load]);

  const act = async (business: AdminBusiness, action: string, extra?: string) => {
    setBusyId(business.id);
    try {
      await api(`/api/admin/businesses/${business.id}`, { method: 'PATCH', body: { action, reason: extra } });
      push(`Listing ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'suspend' ? 'suspended' : action === 'restore' ? 'restored' : action === 'verify' ? 'marked as verified' : action === 'unverify' ? 'marked as unverified' : action === 'feature' ? 'featured' : 'unfeatured'}.`);
      setModal(null);
      setReason('');
      await load();
      await reloadStats();
    } catch (err) { push(errorMessage(err), 'error'); } finally { setBusyId(null); }
  };

  const tabs = [{ key: 'pending', label: 'Pending' }, { key: 'approved', label: 'Approved' }, { key: 'rejected', label: 'Rejected' }, { key: 'suspended', label: 'Suspended' }, { key: 'all', label: 'All' }];
  const totalAll = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-panel/70 p-1">
          {tabs.map((tab) => (
            <button key={tab.key} type="button" onClick={() => setStatus(tab.key)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${status === tab.key ? 'bg-accent text-white' : 'text-text-muted hover:text-white'}`}>
              {tab.label} <span className={`font-mono text-[10px] ${status === tab.key ? 'text-white/70' : 'text-text-muted/60'}`}>{tab.key === 'all' ? totalAll : data?.counts[tab.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setQ(searchInput.trim()); }} className="flex gap-2">
          <label htmlFor="admin-biz-search" className="sr-only">Search listings</label>
          <input id="admin-biz-search" className="input input-sm w-full sm:w-64" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name, city or owner email" />
          <button type="submit" className="btn-secondary btn-sm"><Search size={14} /> Search</button>
        </form>
      </div>
      {error ? <EmptyState tone="error" title="Listings could not load" action={<button className="btn-secondary" onClick={() => void load()}>Try again</button>}>{error}</EmptyState> : loading || !data ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-card" />)}</div>
      ) : data.businesses.length === 0 ? (
        <EmptyState icon={<Building2 size={22} />} title={status === 'pending' ? 'No listings waiting for approval' : 'No listings match this view'}>New business submissions appear here for review before they go live.</EmptyState>
      ) : (
        <div className="space-y-3">
          {data.businesses.map((b) => (
            <article key={b.id} className="card flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-ink/50 sm:h-20 sm:w-20">
                  {b.coverImage ? <img src={b.coverImage} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center bg-accent/10 text-lavender"><Building2 size={22} /></div>}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={b.status} />
                    {b.isDemo && <span className="badge-amber">Example listing</span>}
                    {b.verified && <span className="badge-mint"><ShieldCheck size={10} /> Verified</span>}
                    {b.featured && <span className="badge-purple">Featured</span>}
                  </div>
                  <Link to={`/business/${b.slug}`} className="mt-1.5 block truncate text-base font-bold text-white hover:text-lavender sm:text-lg">{b.name}</Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                    <span style={{ color: b.category.color }}>{b.category.name}</span><span>·</span><span>{[b.suburb, b.city].filter(Boolean).join(', ')}</span>
                    <span>·</span><span>Added {formatDate(b.createdAt)}</span>
                  </p>
                  <p className="mt-1 text-xs text-text-muted">Owner: {b.owner ? <>{b.owner.name} <span className="text-text-muted/70">({b.owner.email})</span></> : 'No owner yet'}</p>
                  {b.rejectionReason && <p className="mt-1.5 text-xs text-red-300/90">Note: {b.rejectionReason}</p>}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-[330px] lg:justify-end">
                <Link to={`/business/${b.slug}`} className="btn-secondary btn-sm"><Eye size={13} /> View</Link>
                {b.status === 'pending' && <button type="button" className="btn-mint btn-sm" disabled={busyId === b.id} onClick={() => void act(b, 'approve')}>{busyId === b.id ? <Spinner size={13} /> : <Check size={13} />} Approve</button>}
                {b.status === 'pending' && <button type="button" className="btn-danger btn-sm" onClick={() => { setReason(''); setModal({ business: b, action: 'reject' }); }}><X size={13} /> Reject</button>}
                {b.status === 'rejected' && <button type="button" className="btn-mint btn-sm" disabled={busyId === b.id} onClick={() => void act(b, 'approve')}>Approve</button>}
                {b.status === 'approved' && (
                  <>
                    <button type="button" className="btn-secondary btn-sm" disabled={busyId === b.id} onClick={() => void act(b, b.verified ? 'unverify' : 'verify')}>{b.verified ? 'Unverify' : 'Verify'}</button>
                    <button type="button" className="btn-secondary btn-sm" disabled={busyId === b.id} onClick={() => void act(b, b.featured ? 'unfeature' : 'feature')}>{b.featured ? 'Unfeature' : 'Feature'}</button>
                    <button type="button" className="btn-danger btn-sm" onClick={() => { setReason(''); setModal({ business: b, action: 'suspend' }); }}>Suspend</button>
                  </>
                )}
                {b.status === 'suspended' && <button type="button" className="btn-secondary btn-sm" disabled={busyId === b.id} onClick={() => void act(b, 'restore')}>Restore</button>}
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal open={Boolean(modal)} onClose={() => { if (!busyId) setModal(null); }} title={modal?.action === 'reject' ? 'Reject listing' : 'Suspend listing'} size="sm">
        {modal && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">Listing: <strong className="text-text-main">{modal.business.name}</strong></p>
            <div><label className="label" htmlFor="moderation-reason">{modal.action === 'reject' ? 'Reason for the owner' : 'Reason (shown to the owner)'}</label><textarea id="moderation-reason" className="input min-h-[100px] resize-y" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={modal.action === 'reject' ? 'Explain what the owner must fix before resubmitting.' : 'Explain why the listing is being suspended.'} required={modal.action === 'reject'} /></div>
            {modal.action === 'reject' && <Notice tone="info">The owner sees this note in their dashboard and can edit the listing to resubmit it for review.</Notice>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal(null)} disabled={Boolean(busyId)}>Cancel</button><button type="button" className="btn-danger" disabled={Boolean(busyId) || (modal.action === 'reject' && reason.trim().length < 3)} onClick={() => void act(modal.business, modal.action, reason)}>{busyId ? <Spinner /> : null} {modal.action === 'reject' ? 'Reject listing' : 'Suspend listing'}</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AdminUsers({ reloadStats, actorRole }: { reloadStats: () => Promise<void>; actorRole: string | null }) {
  const { push } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ user: AdminUser; action: 'grant_premium' | 'cancel_premium' | 'suspend' | 'unsuspend' | 'set_role'; cycle?: 'monthly' | 'yearly'; role?: 'admin' | 'moderator' | 'none' } | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { const res = await api<{ users: AdminUser[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`); setUsers(res.users); setError(''); } catch (err) { setError(errorMessage(err)); }
  }, [q]);
  useEffect(() => { void load(); }, [load]);

  const confirm = async () => {
    if (!modal) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${modal.user.id}`, { method: 'PATCH', body: { action: modal.action, cycle: modal.cycle ?? cycle, role: modal.role } });
      push('User account updated.');
      setModal(null);
      await load();
      await reloadStats();
    } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  const modalCopy = () => {
    if (!modal) return { title: '', text: '' };
    switch (modal.action) {
      case 'grant_premium': return { title: 'Grant Premium manually', text: `Give ${modal.user.name} Premium access for ${cycle === 'yearly' ? 'one year' : 'one month'}. This is a manual administrator grant. No payment is taken and no revenue is recorded.` };
      case 'cancel_premium': return { title: 'Revoke Premium', text: `Remove Premium from ${modal.user.name} immediately and return the account to the Free plan. This does not create a refund.` };
      case 'suspend': return { title: 'Suspend user account', text: `Suspend ${modal.user.name}. Their sessions are ended and they cannot sign in until unsuspended.` };
      case 'unsuspend': return { title: 'Unsuspend user account', text: `Restore access for ${modal.user.name}.` };
      case 'set_role': return { title: 'Change administrator role', text: `Set ${modal.user.name}'s admin role to ${modal.role === 'none' ? 'no admin access' : modal.role}. Only super administrators can do this.` };
    }
  };
  const copy = modalCopy();

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text-muted"><strong className="text-text-main">{users?.length ?? 0}</strong> account{users?.length === 1 ? '' : 's'} shown · demo accounts are listed separately and cannot be changed</p>
        <form onSubmit={(e) => { e.preventDefault(); setQ(searchInput.trim()); }} className="flex gap-2"><label htmlFor="admin-user-search" className="sr-only">Search users</label><input id="admin-user-search" className="input input-sm w-full sm:w-64" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name or email" /><button type="submit" className="btn-secondary btn-sm"><Search size={14} /> Search</button></form>
      </div>
      {error ? <EmptyState tone="error" title="Users could not load">{error}</EmptyState> : users === null ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-card" />)}</div>
      ) : users.length === 0 ? <EmptyState icon={<Users size={22} />} title="No users match this search" /> : (
        <div className="space-y-3">
          {users.map((u) => {
            const premiumActive = u.plan === 'premium' && !(u.currentPeriodEnd && Date.parse(u.currentPeriodEnd) <= Date.now());
            const isSuper = u.role === 'super_admin';
            return (
              <article key={u.id} className={`card p-4 sm:p-5 ${u.isSuspended ? 'border-red-400/30' : ''}`}>
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <Avatar name={u.name} size="md" color={u.isDemo ? '#5b5273' : '#A855F7'} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate font-semibold text-white">{u.name}</p>
                        {u.isDemo && <span className="badge-amber">Demo account</span>}
                        {premiumActive ? <span className="badge-mint"><Crown size={10} /> Premium</span> : <span className="badge-neutral">Free</span>}
                        {u.cancelAtPeriodEnd && premiumActive && <span className="badge-amber">Cancels at period end</span>}
                        {u.isSuspended && <span className="badge-red">Suspended</span>}
                        {u.role && <span className="badge-purple"><ShieldCheck size={10} /> {u.role.replace('_', ' ')}</span>}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-text-muted">{u.email}</p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                        <span>Joined {formatDate(u.createdAt)}</span><span>· {u.searchesToday} searches today</span><span>· {u.favouriteCount} favourites</span><span>· {u.businessCount} listings</span>
                        {premiumActive && u.currentPeriodEnd && <span>· Premium until {formatDate(u.currentPeriodEnd)}{u.provider === 'admin' ? ' (admin grant)' : u.provider === 'whop' ? ' (Whop)' : u.provider === 'payfast' ? ' (PayFast)' : ''}</span>}
                      </p>
                    </div>
                  </div>
                  {!u.isDemo && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2 xl:max-w-[430px] xl:justify-end">
                      {!premiumActive && <button type="button" className="btn-mint btn-sm" onClick={() => { setCycle('monthly'); setModal({ user: u, action: 'grant_premium' }); }}><Crown size={13} /> Grant Premium</button>}
                      {premiumActive && u.role !== 'super_admin' && <button type="button" className="btn-secondary btn-sm" onClick={() => setModal({ user: u, action: 'cancel_premium' })}>Revoke Premium</button>}
                      {u.role !== 'super_admin' && <button type="button" className={u.isSuspended ? 'btn-secondary btn-sm' : 'btn-danger btn-sm'} onClick={() => setModal({ user: u, action: u.isSuspended ? 'unsuspend' : 'suspend' })}>{u.isSuspended ? 'Unsuspend' : 'Suspend'}</button>}
                      {actorRole === 'super_admin' && !isSuper && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-text-muted"><span className="sr-only">Admin role for {u.name}</span><select className="input input-sm w-auto py-1.5 text-xs" value={u.role ?? 'none'} onChange={(e) => setModal({ user: u, action: 'set_role', role: e.target.value as 'admin' | 'moderator' | 'none' })}><option value="none">No admin role</option><option value="moderator">Moderator</option><option value="admin">Admin</option></select></label>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Modal open={Boolean(modal)} onClose={() => { if (!busy) setModal(null); }} title={copy.title} size="sm">
        {modal && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-text-muted">{copy.text}</p>
            {modal.action === 'grant_premium' && (
              <div className="grid grid-cols-2 gap-2">
                {(['monthly', 'yearly'] as const).map((c) => <button key={c} type="button" onClick={() => setCycle(c)} className={`rounded-xl border px-3 py-3 text-left transition ${cycle === c ? 'border-accent/60 bg-accent/15' : 'border-line bg-ink/40 hover:border-accent/40'}`}><span className="block text-sm font-semibold text-white">{c === 'monthly' ? '1 month' : '1 year'}</span><span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-text-muted">{c === 'monthly' ? 'R49 value' : 'R399 value'} · no charge</span></button>)}
              </div>
            )}
            <Notice tone="warn">Admin actions take effect immediately. {modal.action === 'grant_premium' ? 'No Whop payment record is created.' : 'This cannot be undone by the user.'}</Notice>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal(null)} disabled={busy}>Cancel</button><button type="button" className={modal.action === 'unsuspend' || modal.action === 'grant_premium' ? 'btn-mint' : 'btn-danger'} onClick={() => void confirm()} disabled={busy}>{busy ? <Spinner /> : null} Confirm</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AdminReports({ reloadStats }: { reloadStats: () => Promise<void> }) {
  const { push } = useToast();
  const [status, setStatus] = useState('open');
  const [data, setData] = useState<{ reports: AdminReport[]; counts: Record<string, number> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ report: AdminReport; action: 'resolve' | 'dismiss' } | null>(null);
  const [notes, setNotes] = useState('');
  const [removeContent, setRemoveContent] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const res = await api<{ reports: AdminReport[]; counts: Record<string, number> }>(`/api/admin/reports?status=${status}`); setData(res); setError(''); } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!modal) return;
    setBusy(true);
    try {
      await api(`/api/admin/reports/${modal.report.id}`, { method: 'PATCH', body: { action: modal.action, adminNotes: notes, removeContent: modal.action === 'resolve' ? removeContent : false } });
      push(modal.action === 'resolve' ? (removeContent ? 'Report resolved and content removed or hidden.' : 'Report resolved.') : 'Report dismissed.', 'info');
      setModal(null); setNotes('');
      await load(); await reloadStats();
    } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  const targetLabel: Record<string, string> = { business: 'Listing', review: 'Review', request: 'Request', request_response: 'Reply' };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-xl border border-line bg-panel/70 p-1">
          {[{ k: 'open', l: 'Open' }, { k: 'resolved', l: 'Resolved' }, { k: 'dismissed', l: 'Dismissed' }].map((tab) => <button key={tab.k} type="button" onClick={() => setStatus(tab.k)} className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${status === tab.k ? 'bg-accent text-white' : 'text-text-muted hover:text-white'}`}>{tab.l} <span className="ml-1 font-mono text-[10px] opacity-70">{data?.counts[tab.k] ?? 0}</span></button>)}
        </div>
        <p className="text-xs text-text-muted">Reports come from the Report Listing and Report buttons on public pages.</p>
      </div>
      {error ? <EmptyState tone="error" title="Reports could not load">{error}</EmptyState> : loading || !data ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-card" />)}</div>
      ) : data.reports.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={22} />} title={status === 'open' ? 'No open reports' : 'No reports in this view'}>Nothing needs moderation right now. New reports appear here for review.</EmptyState>
      ) : (
        <div className="space-y-4">
          {data.reports.map((report) => (
            <article key={report.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-purple"><Flag size={10} /> {targetLabel[report.targetType] ?? report.targetType}</span>
                  <span className="text-sm font-semibold text-white">{report.reason}</span>
                  <StatusPill status={report.status === 'dismissed' ? 'closed' : report.status} />
                </div>
                <span className="text-[11px] text-text-muted">{formatDateTime(report.createdAt)}</span>
              </div>
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-line bg-ink/35 p-3.5">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">Reported content</p>
                  {report.target ? (
                    <>
                      <p className="mt-1.5 text-sm font-medium text-text-main">{String(report.target.label ?? 'Reported item')}</p>
                      {typeof report.target.body === 'string' && <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-text-muted">“{report.target.body}”</p>}
                      {report.target.slug && typeof report.target.slug === 'string' && <Link to={`/business/${report.target.slug}`} className="link mt-2 inline-block text-xs">Open listing →</Link>}
                      {typeof report.target.requestId === 'string' && <Link to={`/requests/${report.target.requestId}`} className="link mt-2 inline-block text-xs">Open request →</Link>}
                    </>
                  ) : <p className="mt-1.5 text-xs text-text-muted">The reported item no longer exists.</p>}
                </div>
                <div className="rounded-xl border border-line bg-ink/35 p-3.5">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">Reporter details</p>
                  <p className="mt-1.5 text-sm font-medium text-text-main">{report.reporter?.name ?? 'Deleted account'}</p>
                  {report.reporter?.email && <p className="text-xs text-text-muted">{report.reporter.email}</p>}
                  {report.details && <p className="mt-2 text-xs leading-relaxed text-text-muted">“{report.details}”</p>}
                </div>
              </div>
              {report.status === 'open' ? (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => { setNotes(''); setRemoveContent(false); setModal({ report, action: 'dismiss' }); }}>Dismiss report</button>
                  <button type="button" className="btn-danger btn-sm" onClick={() => { setNotes(''); setRemoveContent(Boolean(report.target)); setModal({ report, action: 'resolve' }); }}><ShieldAlert size={14} /> Resolve & moderate</button>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-text-muted"><span>Handled by {report.resolverName ?? 'moderator'} {report.resolvedAt ? `on ${formatDateTime(report.resolvedAt)}` : ''}</span>{report.adminNotes && <span>Note: {report.adminNotes}</span>}</div>
              )}
            </article>
          ))}
        </div>
      )}
      <Modal open={Boolean(modal)} onClose={() => { if (!busy) setModal(null); }} title={modal?.action === 'resolve' ? 'Resolve report' : 'Dismiss report'} size="sm">
        {modal && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-text-muted">Report: <strong className="text-text-main">{modal.report.reason}</strong> on {targetLabel[modal.report.targetType]?.toLowerCase() ?? 'content'}.</p>
            {modal.action === 'resolve' && modal.report.target && (
              <label className="flex items-start gap-2.5 rounded-xl border border-line bg-ink/35 p-3.5 text-sm text-text-main"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#A855F7]" checked={removeContent} onChange={(e) => setRemoveContent(e.target.checked)} /><span>Remove or hide the reported content <span className="block text-xs text-text-muted">{modal.report.targetType === 'business' ? 'The listing is suspended and hidden from the public.' : modal.report.targetType === 'review' ? 'The review is hidden from the profile.' : modal.report.targetType === 'request' ? 'The request is closed.' : 'The reply is hidden from the request.'}</span></span></label>
            )}
            <div><label className="label" htmlFor="report-admin-notes">Moderator note (optional)</label><textarea id="report-admin-notes" className="input min-h-[80px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Internal note about this decision." /></div>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal(null)} disabled={busy}>Cancel</button><button type="button" className={modal.action === 'resolve' ? 'btn-danger' : 'btn-secondary'} onClick={() => void submit()} disabled={busy}>{busy ? <Spinner /> : null} {modal.action === 'resolve' ? 'Resolve report' : 'Dismiss report'}</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

const ICON_CHOICES = ['UtensilsCrossed', 'ShoppingBag', 'Wrench', 'Smartphone', 'GraduationCap', 'HeartPulse', 'Scissors', 'Car', 'Gamepad2', 'BriefcaseBusiness', 'CalendarDays', 'Sparkles', 'Tag', 'Store', 'MapPin', 'Clock'];

function AdminCategories({ actorRole }: { actorRole: string | null }) {
  const { push } = useToast();
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ mode: 'new' | 'edit'; category?: AdminCategory } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCategory | null>(null);
  const [name, setName] = useState(''); const [slug, setSlug] = useState(''); const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Sparkles'); const [color, setColor] = useState('#A855F7'); const [sortOrder, setSortOrder] = useState(''); const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const canEdit = actorRole === 'super_admin';

  const load = useCallback(async () => {
    try { const res = await api<{ categories: AdminCategory[] }>('/api/admin/categories'); setCategories(res.categories); setError(''); } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openNew = () => { setName(''); setSlug(''); setDescription(''); setIcon('Sparkles'); setColor('#A855F7'); setSortOrder(''); setIsActive(true); setModal({ mode: 'new' }); };
  const openEdit = (c: AdminCategory) => { setName(c.name); setSlug(c.slug); setDescription(c.description); setIcon(c.icon); setColor(c.color); setSortOrder(String(c.sortOrder)); setIsActive(c.isActive); setModal({ mode: 'edit', category: c }); };

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { name, slug, description, icon, color, sortOrder: sortOrder === '' ? undefined : Number(sortOrder), isActive };
      if (modal?.mode === 'edit' && modal.category) await api(`/api/admin/categories/${modal.category.id}`, { method: 'PATCH', body });
      else await api('/api/admin/categories', { method: 'POST', body });
      push(modal?.mode === 'edit' ? 'Category updated.' : 'Category created.');
      setModal(null); await load();
    } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  const toggleActive = async (c: AdminCategory) => {
    setBusy(true);
    try { await api(`/api/admin/categories/${c.id}`, { method: 'PATCH', body: { isActive: !c.isActive } }); push(c.isActive ? 'Category hidden from public browsing.' : 'Category is active again.', 'info'); await load(); } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!deleteTarget) return; setBusy(true);
    try { await api(`/api/admin/categories/${deleteTarget.id}`, { method: 'DELETE' }); push('Category deleted.'); setDeleteTarget(null); await load(); } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text-muted">Manage the categories shown in browsing and filters. Hiding a category removes it from public search without deleting its listings.</p>
        {canEdit ? <button type="button" className="btn-primary btn-sm shrink-0" onClick={openNew}><Plus size={14} /> Add category</button> : <span className="badge-amber">Only a super admin can edit categories</span>}
      </div>
      {error ? <EmptyState tone="error" title="Categories could not load">{error}</EmptyState> : categories === null ? <PageLoader /> : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {categories.map((c) => (
            <article key={c.id} className={`card p-5 ${!c.isActive ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border" style={{ color: c.color, borderColor: `${c.color}35`, backgroundColor: `${c.color}12` }}><CategoryIcon name={c.icon} size={20} /></span>
                  <div className="min-w-0"><h2 className="truncate text-base font-bold text-white">{c.name}</h2><p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">/{c.slug} · order {String(c.sortOrder).padStart(2, '0')}</p></div>
                </div>
                <span className={c.isActive ? 'badge-mint' : 'badge-neutral'}>{c.isActive ? 'Active' : 'Hidden'}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-text-muted">{c.description}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted"><span className="text-lavender">{c.businessCount}</span> listing{c.businessCount === 1 ? '' : 's'} (all statuses)</span>
                {canEdit && <div className="flex flex-wrap gap-1.5"><button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(c)}><Pencil size={12} /> Edit</button><button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void toggleActive(c)}>{c.isActive ? 'Hide' : 'Show'}</button>{c.businessCount === 0 && <button type="button" className="btn-ghost btn-sm text-red-300" onClick={() => setDeleteTarget(c)}><Trash2 size={12} /></button>}</div>}
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal open={Boolean(modal)} onClose={() => { if (!busy) setModal(null); }} title={modal?.mode === 'edit' ? 'Edit category' : 'Add category'}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="cat-name">Name *</label><input id="cat-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required /></div>
            <div><label className="label" htmlFor="cat-slug">Slug {modal?.mode === 'edit' ? '(fixed)' : '(optional)'}</label><input id="cat-slug" className="input font-mono text-xs disabled:opacity-50" value={slug} onChange={(e) => setSlug(e.target.value)} disabled={modal?.mode === 'edit'} placeholder="auto from name" maxLength={60} /></div>
          </div>
          <div><label className="label" htmlFor="cat-description">Description *</label><textarea id="cat-description" className="input min-h-[80px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} minLength={10} maxLength={240} required /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label" htmlFor="cat-icon">Icon</label><select id="cat-icon" className="input input-sm" value={icon} onChange={(e) => setIcon(e.target.value)}>{ICON_CHOICES.map((i) => <option key={i}>{i}</option>)}</select></div>
            <div><label className="label" htmlFor="cat-color">Colour</label><div className="flex gap-2"><input id="cat-color" type="color" className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-ink/60 p-1" value={color} onChange={(e) => setColor(e.target.value)} /><input className="input input-sm font-mono" value={color} onChange={(e) => setColor(e.target.value)} pattern="^#[0-9a-fA-F]{6}$" aria-label="Hex colour" /></div></div>
            <div><label className="label" htmlFor="cat-order">Sort order</label><input id="cat-order" type="number" className="input input-sm" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} min={0} max={999} placeholder="Auto" /></div>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-text-main"><input type="checkbox" className="h-4 w-4 accent-[#A855F7]" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Show this category in public browsing and filters</label>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal(null)} disabled={busy}>Cancel</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? <Spinner /> : null} {modal?.mode === 'edit' ? 'Save changes' : 'Create category'}</button></div>
        </form>
      </Modal>
      <Modal open={Boolean(deleteTarget)} onClose={() => { if (!busy) setDeleteTarget(null); }} title="Delete category" size="sm">
        <div className="space-y-4"><p className="text-sm leading-relaxed text-text-muted">Delete empty category <strong className="text-text-main">{deleteTarget?.name}</strong>? This cannot be undone. Categories with listings must be hidden instead.</p><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setDeleteTarget(null)} disabled={busy}>Cancel</button><button type="button" className="btn-danger" onClick={() => void remove()} disabled={busy}>{busy ? <Spinner /> : <Trash2 size={14} />} Delete</button></div></div>
      </Modal>
    </div>
  );
}

function AdminClaims({ reloadStats }: { reloadStats: () => Promise<void> }) {
  const { push } = useToast();
  const [status, setStatus] = useState('pending');
  const [claims, setClaims] = useState<AdminClaim[] | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ claim: AdminClaim; action: 'approve' | 'reject' } | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { const res = await api<{ claims: AdminClaim[] }>(`/api/admin/claims?status=${status}`); setClaims(res.claims); setError(''); } catch (err) { setError(errorMessage(err)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!modal) return; setBusy(true);
    try {
      const res = await api<{ ok: boolean; status: string; needsEdit?: boolean }>(`/api/admin/claims/${modal.claim.id}`, { method: 'PATCH', body: { action: modal.action, adminNotes: notes } });
      push(modal.action === 'approve' ? (res.needsEdit ? 'Claim approved. Example content removed; the owner must add real details and resubmit.' : 'Claim approved. Ownership verified.') : 'Claim rejected.', modal.action === 'approve' ? 'success' : 'info');
      setModal(null); setNotes(''); await load(); await reloadStats();
    } catch (err) { push(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5 rounded-xl border border-line bg-panel/70 p-1">
          {['pending', 'approved', 'rejected', 'all'].map((s) => <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize transition ${status === s ? 'bg-accent text-white' : 'text-text-muted hover:text-white'}`}>{s}</button>)}
        </div>
        <p className="text-xs text-text-muted">Verify ownership evidence before approving. Claimants are told not to send passwords.</p>
      </div>
      {error ? <EmptyState tone="error" title="Claims could not load">{error}</EmptyState> : claims === null ? <PageLoader /> : claims.length === 0 ? (
        <EmptyState icon={<BadgeCheck size={22} />} title={status === 'pending' ? 'No claims waiting for review' : 'No claims in this view'}>When a business owner clicks “Claim this listing”, the claim appears here for verification.</EmptyState>
      ) : (
        <div className="space-y-4">
          {claims.map((c) => (
            <article key={c.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5"><StatusPill status={c.status} />{c.business.isDemo && <span className="badge-amber">Example listing</span>}{c.business.hasOwner && <span className="badge-neutral">Already has owner</span>}</div>
                  <Link to={`/business/${c.business.slug}`} className="mt-2 block text-lg font-bold text-white hover:text-lavender">{c.business.name}</Link>
                  <p className="mt-1 text-xs text-text-muted">Claimed by <strong className="font-medium text-text-main">{c.claimant.name}</strong> · {c.claimant.email} · {formatDate(c.createdAt)}</p>
                </div>
                {c.status === 'pending' && (
                  <div className="flex gap-2">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => { setNotes(''); setModal({ claim: c, action: 'reject' }); }}>Reject</button>
                    <button type="button" className="btn-mint btn-sm" disabled={c.business.hasOwner} onClick={() => { setNotes(''); setModal({ claim: c, action: 'approve' }); }}><Check size={13} /> Approve claim</button>
                  </div>
                )}
              </div>
              <div className="mt-4 rounded-xl border border-line bg-ink/35 p-4">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">Ownership evidence</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-text-muted">{c.evidence}</p>
              </div>
              {c.business.isDemo && c.status === 'pending' && <Notice tone="warn" className="mt-3">Approving removes the example reviews and photos, clears the cover and sends the listing back to pending review. The owner then adds real details before it goes live.</Notice>}
              {c.adminNotes && <p className="mt-3 text-xs text-text-muted">Reviewer note: {c.adminNotes} {c.reviewedAt ? `· ${formatDate(c.reviewedAt)}` : ''}</p>}
            </article>
          ))}
        </div>
      )}
      <Modal open={Boolean(modal)} onClose={() => { if (!busy) setModal(null); }} title={modal?.action === 'approve' ? 'Approve ownership claim' : 'Reject ownership claim'} size="sm">
        {modal && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-text-muted">{modal.action === 'approve' ? <>Verify that <strong className="text-text-main">{modal.claim.claimant.name}</strong> is authorised to manage <strong className="text-text-main">{modal.claim.business.name}</strong>. The account becomes the owner and the listing is marked verified.{modal.claim.business.isDemo ? ' Example reviews and photos will be removed, and the listing returns to pending review.' : ''}</> : <>Reject the claim from <strong className="text-text-main">{modal.claim.claimant.name}</strong>. The listing stays unowned. Add a short reason for the claimant.</>}</p>
            <div><label className="label" htmlFor="claim-notes">Reviewer note {modal.action === 'reject' ? '(recommended)' : '(optional)'}</label><textarea id="claim-notes" className="input min-h-[80px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={modal.action === 'reject' ? 'What else is needed to verify ownership?' : 'Internal verification note.'} /></div>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal(null)} disabled={busy}>Cancel</button><button type="button" className={modal.action === 'approve' ? 'btn-mint' : 'btn-danger'} onClick={() => void submit()} disabled={busy}>{busy ? <Spinner /> : null} {modal.action === 'approve' ? 'Approve claim' : 'Reject claim'}</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AdminPage() {
  const routerLocation = useRouterLocation();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const section = routerLocation.pathname.split('/')[2] || 'overview';

  const loadStats = useCallback(async () => {
    if (!user?.role) return;
    try { const res = await api<AdminStats>('/api/admin/stats'); setStats(res); setStatsError(''); } catch (err) { setStatsError(errorMessage(err)); }
  }, [user?.role]);

  useEffect(() => { void loadStats(); }, [loadStats]);

  if (loading) return <PageLoader />;
  if (!user) {
    return (
      <div className="container-x py-16">
        <div className="card mx-auto max-w-lg p-8 text-center">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-red-400/25 bg-red-400/10 text-red-300"><LockKeyhole size={25} /></span>
          <p className="eyebrow mb-2 justify-center text-red-300">Restricted area</p>
          <h1 className="text-2xl font-bold text-white">Administrator sign in required</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">This console is only available to authorised FindIt administrators. Sign in with an administrator account to continue.</p>
          <Link to="/login?next=/admin" className="btn-primary mt-6">Sign in</Link>
        </div>
      </div>
    );
  }
  if (!user.role) {
    return (
      <div className="container-x py-16">
        <div className="card mx-auto max-w-lg p-8 text-center">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-red-400/25 bg-red-400/10 text-red-300"><ShieldAlert size={25} /></span>
          <p className="eyebrow mb-2 justify-center text-red-300">Access denied</p>
          <h1 className="text-2xl font-bold text-white">You do not have administrator access</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">Your account is signed in, but it is not an administrator account. If you believe this is a mistake, contact the FindIt team.</p>
          <div className="mt-6 flex justify-center gap-2"><Link to="/dashboard" className="btn-primary">Go to my dashboard</Link><button type="button" onClick={() => navigate(-1)} className="btn-secondary">Go back</button></div>
        </div>
      </div>
    );
  }

  const nav = [
    { key: 'overview', to: '/admin', label: 'Overview', Icon: LayoutDashboard },
    { key: 'businesses', to: '/admin/businesses', label: 'Listings', Icon: Building2, badge: stats?.totals.listingsPending },
    { key: 'users', to: '/admin/users', label: 'Users & plans', Icon: Users },
    { key: 'reports', to: '/admin/reports', label: 'Reports', Icon: Flag, badge: stats?.totals.openReports },
    { key: 'claims', to: '/admin/claims', label: 'Claims', Icon: BadgeCheck, badge: stats?.totals.pendingClaims },
    { key: 'categories', to: '/admin/categories', label: 'Categories', Icon: FolderTree },
    { key: 'auto', to: '/admin/auto', label: 'Auto-update', Icon: RefreshCw },
  ];
  const titles: Record<string, { title: string; desc: string }> = {
    overview: { title: 'Platform overview', desc: 'Live platform totals and clearly labelled growth charts.' },
    businesses: { title: 'Business listings', desc: 'Approve, reject, verify, feature and moderate business submissions.' },
    users: { title: 'Users & subscriptions', desc: 'Manage accounts, Premium access and administrator roles.' },
    reports: { title: 'Reports & moderation', desc: 'Review reported listings, reviews, requests and replies.' },
    claims: { title: 'Ownership claims', desc: 'Verify that a claimant is authorised to manage a listing.' },
    categories: { title: 'Categories', desc: 'Organise how people browse FindIt.' },
    auto: { title: 'Automatic updates', desc: 'FindIt finds new businesses, products and discounts online by itself. Check progress, limits and sources here.' },
  };
  const head = titles[section] ?? titles.overview;

  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-6 flex flex-col gap-3 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2"><ShieldCheck size={13} /> Admin console</p>
          <h1 className="text-3xl font-bold text-white sm:text-[34px]">{head.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-text-muted">{head.desc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-purple"><UserCog size={11} /> {user.role.replace('_', ' ')}</span>
          <Link to="/" className="btn-secondary btn-sm"><ArrowLeft size={13} /> Back to site</Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-card p-2 no-scrollbar lg:grid" aria-label="Admin sections">
            {nav.map(({ key, to, label, Icon, badge }) => (
              <NavLink key={key} to={to} end={key === 'overview'} className={`inline-flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${section === key ? 'bg-accent/15 text-lavender' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}>
                <span className="inline-flex items-center gap-2.5"><Icon size={15} /> {label}</span>
                {badge ? <span className="grid h-5 min-w-5 place-items-center rounded-md bg-amber-400/15 px-1.5 font-mono text-[9px] font-bold text-amber-300">{badge}</span> : null}
              </NavLink>
            ))}
          </nav>
          {statsError && <Notice tone="error" className="mt-3">{statsError}</Notice>}
        </aside>
        <div className="min-w-0">
          {section === 'businesses' ? <AdminBusinesses reloadStats={loadStats} /> : section === 'users' ? <AdminUsers reloadStats={loadStats} actorRole={user.role} /> : section === 'reports' ? <AdminReports reloadStats={loadStats} /> : section === 'claims' ? <AdminClaims reloadStats={loadStats} /> : section === 'categories' ? <AdminCategories actorRole={user.role} /> : section === 'auto' ? <AdminAutoUpdate /> : <AdminOverview stats={stats} reloadStats={loadStats} />}
        </div>
      </div>
    </div>
  );
}