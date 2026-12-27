import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, Clock, ExternalLink, Globe2, Image as ImageIcon, KeyRound, Pause, Play, RefreshCw, RotateCcw, Save, Store, Tag,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { formatDateTime, timeAgo } from '../lib/format';
import { useToast } from '../context/AppContext';
import { CityOptionGroups } from '../components/CityOptions';
import { Notice, PageLoader, Spinner } from '../components/ui';

type ProviderStatus = {
  id: string; name: string; configured: boolean; paused: boolean; mode: string; description: string;
  usageToday: number; dailyCap: number; perDay: number; estimatedCostTodayUsd: number;
  total: number; done: number; pending: number; error: number; townsDone: number;
  envVar?: string; lastError?: string | null; skipped?: number; pausedUntil?: string | null;
};

type RunSummary = {
  tasksDone: number; tasksFailed: number; businessesAdded: number; businessesUpdated: number;
  productsAdded: number; productsUpdated: number; dealsFound: number; requests: number; errors: string[];
};

type IngestStatus = {
  enabled: boolean;
  running: boolean;
  settings: { dailyCapOsm: number; dailyCapGoogle: number; dailyCapWebsites: number; rescanOsmDays: number; rescanGoogleDays: number; rescanWebsitesHours: number; googleCostPer1000Usd: number };
  townCount: number;
  categoryCount: number;
  providers: ProviderStatus[];
  totals: { autoBusinesses: number; autoProducts: number; autoDeals: number; autoImages: number; sourceRecords: number };
  recentRuns: {
    id: string; trigger: string; provider: string; status: string; startedAt: string; finishedAt: string | null; tasksDone: number; tasksFailed: number;
    businessesAdded: number; businessesUpdated: number; productsAdded: number; productsUpdated: number; dealsFound: number; requests: number; errors: string[];
  }[];
  recentBusinesses: {
    name: string; slug: string; city: string; province: string; category: string; createdAt: string; lastSyncedAt: string | null;
    coverImage: string | null; provider: string | null; sourceUrl: string | null;
  }[];
  errors: { provider: string; city: string; category: string; error: string; attempts: number; at: string }[];
};

type SettingsForm = {
  dailyCapOsm: string; dailyCapGoogle: string; dailyCapWebsites: string;
  rescanOsmDays: string; rescanGoogleDays: string; rescanWebsitesHours: string;
};

const PROVIDER_NAMES: Record<string, string> = { osm: 'OpenStreetMap', google: 'Google Maps', websites: 'Business websites', all: 'All sources' };

function toForm(status: IngestStatus): SettingsForm {
  return {
    dailyCapOsm: String(status.settings.dailyCapOsm), dailyCapGoogle: String(status.settings.dailyCapGoogle), dailyCapWebsites: String(status.settings.dailyCapWebsites),
    rescanOsmDays: String(status.settings.rescanOsmDays), rescanGoogleDays: String(status.settings.rescanGoogleDays), rescanWebsitesHours: String(status.settings.rescanWebsitesHours),
  };
}

function ProviderCard({ provider, townCount, busy, onResume }: { provider: ProviderStatus; townCount: number; busy: boolean; onResume: () => void }) {
  const isSites = provider.id === 'websites';
  const total = provider.total || 0;
  const done = isSites ? provider.done : provider.total - provider.pending - provider.error;
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const quotaPercent = provider.dailyCap > 0 ? Math.min(100, Math.round((provider.usageToday / provider.dailyCap) * 100)) : 0;
  const needsKey = !provider.configured;
  return (
    <article className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            {needsKey ? <KeyRound size={16} className="shrink-0 text-amber-300" /> : <Globe2 size={16} className="shrink-0 text-mint" />}
            {provider.name}
          </h3>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">{provider.mode}</p>
        </div>
        {needsKey ? (
          <span className="badge-amber shrink-0">Needs API key</span>
        ) : provider.paused ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-400/25 bg-red-400/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-red-300"><Pause size={10} /> Paused</span>
        ) : provider.error > 0 ? (
          <span className="badge-amber shrink-0">{provider.error} error{provider.error === 1 ? '' : 's'}</span>
        ) : (
          <span className="badge-mint shrink-0"><CheckCircle2 size={11} /> Active</span>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-text-muted">{provider.description}</p>

      {needsKey ? (
        <div className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/[0.06] p-3.5 text-[11px] leading-relaxed text-amber-100/90">
          Not connected yet. Add the secret <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[10px] text-amber-200">{provider.envVar}</code> to project secrets to turn this source on. The other sources keep running without it.
          <span className="mt-1.5 block text-amber-100/60">Paid Google service: about $35 per 1,000 searches after the monthly free allowance. The daily cap further down limits spending.</span>
        </div>
      ) : provider.paused ? (
        <div className="mt-4 rounded-xl border border-red-400/25 bg-red-400/[0.06] p-3.5 text-[11px] leading-relaxed text-red-200">
          {provider.lastError || 'This source stopped after an error.'}
          <button type="button" className="btn-secondary btn-sm mt-2.5 w-full" disabled={busy} onClick={onResume}><Play size={12} /> Resume Google Maps</button>
        </div>
      ) : null}

      {provider.pausedUntil && Date.parse(provider.pausedUntil) > Date.now() && (
        <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.05] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
          OpenStreetMap asked FindIt to slow down. Town searches continue after {new Date(provider.pausedUntil).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' })} (SAST).
        </p>
      )}

      <div className="mt-4 space-y-3 border-t border-line pt-4 text-xs">
        <div>
          <div className="flex items-center justify-between gap-2 text-text-muted">
            <span>{isSites ? 'Websites checked' : 'Town searches done'}</span>
            <span className="font-mono text-[11px] text-text-main">{isSites ? `${provider.done} / ${provider.total}` : `${provider.townsDone} / ${townCount} towns`}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-accent to-mint transition-all" style={{ width: `${percent}%` }} /></div>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">
            {isSites ? `${provider.pending} due now` : `${provider.done.toLocaleString('en-ZA')} done · ${provider.pending.toLocaleString('en-ZA')} queued${provider.error ? ` · ${provider.error} failed` : ''}`}
          </p>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2 text-text-muted">
            <span>Used today (SAST)</span>
            <span className="font-mono text-[11px] text-text-main">{provider.usageToday.toLocaleString('en-ZA')} / {provider.dailyCap.toLocaleString('en-ZA')}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className={`h-full rounded-full transition-all ${quotaPercent >= 100 ? 'bg-amber-400' : 'bg-mint/80'}`} style={{ width: `${quotaPercent}%` }} /></div>
          {provider.id === 'google' && provider.estimatedCostTodayUsd > 0 && (
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">Est. Google cost today: ${provider.estimatedCostTodayUsd.toFixed(2)}</p>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminAutoUpdate() {
  const { push } = useToast();
  const [status, setStatus] = useState<IngestStatus | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [running, setRunning] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [provider, setProvider] = useState<'all' | 'osm' | 'google' | 'websites'>('all');
  const [city, setCity] = useState('');
  const [limit, setLimit] = useState('3');

  const load = useCallback(async (silent = false) => {
    if (!silent && !status) setStatus(null);
    try {
      const res = await api<IngestStatus>('/api/admin/ingest/status');
      setStatus(res);
      setForm((prev) => prev ?? toForm(res));
      setError('');
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(true); }, 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  const toggleEnabled = async () => {
    if (!status) return;
    setToggling(true);
    try {
      const res = await api<IngestStatus>('/api/admin/ingest/settings', { method: 'PATCH', body: { enabled: !status.enabled } });
      setStatus(res);
      push(res.enabled ? 'Automatic updates are on.' : 'Automatic updates are paused. You can still run an update by hand.', res.enabled ? 'success' : 'info');
    } catch (err) { push(errorMessage(err), 'error'); } finally { setToggling(false); }
  };

  const saveSettings = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await api<IngestStatus>('/api/admin/ingest/settings', {
        method: 'PATCH',
        body: {
          dailyCapOsm: Number(form.dailyCapOsm), dailyCapGoogle: Number(form.dailyCapGoogle), dailyCapWebsites: Number(form.dailyCapWebsites),
          rescanOsmDays: Number(form.rescanOsmDays), rescanGoogleDays: Number(form.rescanGoogleDays), rescanWebsitesHours: Number(form.rescanWebsitesHours),
        },
      });
      setStatus(res);
      setForm(toForm(res));
      push('Update limits saved.', 'success');
    } catch (err) { push(errorMessage(err), 'error'); } finally { setSaving(false); }
  };

  const runNow = async () => {
    setRunning(true);
    try {
      const res = await api<{ summary: RunSummary; status: IngestStatus }>('/api/admin/ingest/run', {
        method: 'POST',
        body: { provider, city: city || undefined, limit: Math.max(1, Math.min(12, Number(limit) || 3)), resumeGoogle: provider === 'google' || provider === 'all' },
      });
      setStatus(res.status);
      setForm(toForm(res.status));
      const s = res.summary;
      push(
        `Update finished: ${s.tasksDone} task${s.tasksDone === 1 ? '' : 's'} done, ${s.businessesAdded} new listing${s.businessesAdded === 1 ? '' : 's'}, ${s.productsAdded} new product${s.productsAdded === 1 ? '' : 's'} and ${s.dealsFound} deal${s.dealsFound === 1 ? '' : 's'}.${s.tasksFailed ? ` ${s.tasksFailed} failed.` : ''}`,
        s.tasksFailed && !s.tasksDone ? 'error' : 'success',
      );
    } catch (err) { push(errorMessage(err), 'error'); } finally { setRunning(false); }
  };

  const retryFailed = async () => {
    setRetrying(true);
    try {
      const res = await api<{ reset: number; status: IngestStatus }>('/api/admin/ingest/retry', { method: 'POST', body: {} });
      setStatus(res.status);
      setForm(toForm(res.status));
      push(res.reset > 0 ? `${res.reset} failed search${res.reset === 1 ? '' : 'es'} will be tried again.` : 'Failed searches were cleared to try again.', 'success');
    } catch (err) { push(errorMessage(err), 'error'); } finally { setRetrying(false); }
  };

  const resumeGoogle = async () => {
    setRetrying(true);
    try {
      const res = await api<{ reset: number; status: IngestStatus }>('/api/admin/ingest/retry', { method: 'POST', body: {} });
      setStatus(res.status);
      setForm(toForm(res.status));
      push('Google Maps will try again on the next update. Check that the key is valid and has billing turned on.', 'info');
    } catch (err) { push(errorMessage(err), 'error'); } finally { setRetrying(false); }
  };

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!status || !form) return <PageLoader label="Loading automatic update status" />;

  const google = status.providers.find((p) => p.id === 'google');
  const busy = running || retrying || saving || toggling;

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow mb-2"><RefreshCw size={13} className={status.enabled ? 'text-mint' : ''} /> Automatic data updates</p>
            <h2 className="text-xl font-bold text-white sm:text-2xl">{status.enabled ? 'FindIt is updating itself in the background.' : 'Automatic updates are paused.'}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Every town in South Africa is in the queue: {status.townCount.toLocaleString('en-ZA')} towns and {status.categoryCount} business categories.
              FindIt searches public sources for businesses, then reads business websites for menus, products, prices and real discounts. New listings and deals appear on the site by themselves.
              A town is checked again after a few days and websites are re-read every day, so price changes and expired discounts are picked up.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">
              {status.providers.find((p) => p.id === 'osm')?.done.toLocaleString('en-ZA')} town searches done so far, {status.recentRuns[0] ? `last update ${timeAgo(status.recentRuns[0].startedAt)}` : 'no update has run yet'}.
              {status.running ? ' An update cycle is running now.' : ''}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button type="button" className={status.enabled ? 'btn-secondary btn-sm' : 'btn-mint btn-sm'} disabled={toggling} onClick={() => void toggleEnabled()}>
              {toggling ? <Spinner size={13} /> : status.enabled ? <Pause size={13} /> : <Play size={13} />}
              {status.enabled ? 'Pause automatic updates' : 'Turn automatic updates on'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Auto-added listings', value: status.totals.autoBusinesses, Icon: Store },
            { label: 'Auto-collected products', value: status.totals.autoProducts, Icon: Tag },
            { label: 'Live discounts', value: status.totals.autoDeals, Icon: CheckCircle2 },
            { label: 'Collected images', value: status.totals.autoImages, Icon: ImageIcon },
            { label: 'Source links stored', value: status.totals.sourceRecords, Icon: ExternalLink },
          ].map(({ label, value, Icon }) => (
            <div key={label} className="rounded-xl border border-line bg-ink/35 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2"><p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-text-muted">{label}</p><Icon size={14} className="text-lavender" /></div>
              <p className="mt-1.5 font-display text-2xl font-bold text-white">{value.toLocaleString('en-ZA')}</p>
            </div>
          ))}
        </div>
      </section>

      {google && !google.configured && (
        <Notice tone="warn">
          <strong className="font-semibold">Google Maps is not connected.</strong> OpenStreetMap and business website scanning already run automatically. To add Google Maps businesses, photos and opening hours, save a Google Places API (New) key as the project secret <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[10px]">GOOGLE_PLACES_API_KEY</code>. Google is a paid service, so set a daily cap below.
        </Notice>
      )}
      {status.running && (
        <Notice tone="info"><strong className="font-semibold">An update cycle is running.</strong> New listings and products are saved as each town finishes. This panel refreshes by itself.</Notice>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        {status.providers.map((p) => <ProviderCard key={p.id} provider={p} townCount={status.townCount} busy={busy} onResume={() => void resumeGoogle()} />)}
      </div>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-white sm:text-lg">Run an update now</h2>
        <p className="mt-1 text-xs text-text-muted">Automatic updates already run in the background. Use this to check a town right away or to test a source.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="ingest-provider">Source</label>
            <select id="ingest-provider" className="input input-sm" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
              <option value="all">All sources</option>
              <option value="websites">Business websites (products &amp; discounts)</option>
              <option value="osm">OpenStreetMap towns</option>
              <option value="google">Google Maps towns</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ingest-city">Town (optional)</label>
            <select id="ingest-city" className="input input-sm" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">Next towns in the queue</option>
              <CityOptionGroups />
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ingest-limit">How many checks</label>
            <select id="ingest-limit" className="input input-sm" value={limit} onChange={(e) => setLimit(e.target.value)}>
              {[1, 2, 3, 5, 8, 12].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="button" className="btn-primary btn-sm h-9 w-full" disabled={busy || status.running} onClick={() => void runNow()}>
              {running ? <Spinner size={13} /> : <RefreshCw size={13} />} {running ? 'Updating…' : 'Run update now'}
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-text-muted">A run can take up to about a minute. Keep this page open until it finishes. Results show in the update log below.</p>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-white sm:text-lg">Update limits</h2>
            <p className="mt-1 text-xs text-text-muted">Caps keep costs and traffic low. A “check” is one town search, one website re-read, or one Google request.</p>
          </div>
          <button type="button" className="btn-secondary btn-sm shrink-0" disabled={busy} onClick={() => void saveSettings()}><Save size={13} /> Save limits</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ['dailyCapOsm', 'OpenStreetMap checks per day', 0, 5000],
            ['dailyCapGoogle', 'Google Maps searches per day', 0, 5000],
            ['dailyCapWebsites', 'Websites re-read per day', 0, 2000],
            ['rescanOsmDays', 'Re-check a town after (days)', 1, 90],
            ['rescanGoogleDays', 'Re-check a town on Google after (days)', 1, 180],
            ['rescanWebsitesHours', 'Re-read a website after (hours)', 1, 720],
          ] as [keyof SettingsForm, string, number, number][]).map(([key, label, min, max]) => (
            <div key={key}>
              <label className="label" htmlFor={`ingest-${key}`}>{label}</label>
              <input id={`ingest-${key}`} type="number" className="input input-sm" min={min} max={max} step={1} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-text-muted">
          Google Maps costs about ${status.settings.googleCostPer1000Usd} per 1,000 searches after its monthly free allowance. The default cap of {status.settings.dailyCapGoogle} searches a day keeps Google spending near ${((status.settings.dailyCapGoogle * status.settings.googleCostPer1000Usd) / 1000).toFixed(2)} a day at most. There are {status.townCount.toLocaleString('en-ZA')} towns × {status.categoryCount} categories in the Google queue, so raise the cap only if you accept the cost.
        </p>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-bold text-white sm:text-lg">Recently added automatically</h2>
          {status.recentBusinesses.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-text-muted">No automatic listings yet. The first update cycle will add them.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {status.recentBusinesses.map((b) => (
                <li key={b.slug} className="flex items-start gap-3 py-3 first:pt-0">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-line bg-accent/10">
                    {b.coverImage ? <img src={b.coverImage} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full w-full place-items-center text-lavender"><Store size={17} /></span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link to={`/business/${b.slug}`} className="block truncate text-sm font-semibold text-white hover:text-lavender">{b.name}</Link>
                    <p className="mt-0.5 text-[11px] text-text-muted">{b.category} · {b.city}, {b.province} · added {timeAgo(b.createdAt)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {b.provider && <span className="badge-neutral">{PROVIDER_NAMES[b.provider] || b.provider}</span>}
                      {b.sourceUrl && (
                        <a href={b.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[10px] font-medium text-lavender hover:text-white"><ExternalLink size={10} /> Source</a>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white sm:text-lg">Problems to check</h2>
              <p className="mt-1 text-xs text-text-muted">Sources that failed on the last tries. They retry by themselves with a longer wait each time.</p>
            </div>
            {status.errors.length > 0 && (
              <button type="button" className="btn-secondary btn-sm shrink-0" disabled={busy} onClick={() => void retryFailed()}><RotateCcw size={12} /> Retry failed</button>
            )}
          </div>
          {status.errors.length === 0 ? (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-mint/20 bg-mint/[0.04] px-3.5 py-3 text-xs leading-relaxed text-text-muted"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-mint" /> No recent failures. Updates are running cleanly.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {status.errors.map((item, index) => (
                <li key={`${item.provider}-${item.city}-${index}`} className="rounded-xl border border-amber-300/20 bg-amber-300/[0.04] px-3.5 py-3">
                  <p className="flex items-start gap-2 text-xs font-semibold text-amber-200"><AlertTriangle size={13} className="mt-0.5 shrink-0" /> {PROVIDER_NAMES[item.provider] || item.provider} · {item.city} <span className="ml-auto shrink-0 font-normal text-text-muted">{timeAgo(item.at)}</span></p>
                  <p className="mt-1 break-words text-[11px] leading-relaxed text-text-muted">{item.error}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-line p-5 sm:p-6">
          <h2 className="text-base font-bold text-white sm:text-lg">Update log</h2>
          <p className="mt-1 text-xs text-text-muted">The last {status.recentRuns.length} update cycles, newest first. Scheduler cycles run every 20 seconds and stop at the daily caps.</p>
        </div>
        {status.recentRuns.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-text-muted sm:px-6">No update cycle has finished yet. The first one starts a few seconds after the server starts.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-line font-mono text-[10px] uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="px-5 py-3 font-bold sm:px-6">Started</th>
                  <th className="px-3 py-3 font-bold">By</th>
                  <th className="px-3 py-3 font-bold">Source</th>
                  <th className="px-3 py-3 font-bold">Checks</th>
                  <th className="px-3 py-3 font-bold">New listings</th>
                  <th className="px-3 py-3 font-bold">Products</th>
                  <th className="px-3 py-3 font-bold">Deals</th>
                  <th className="px-5 py-3 font-bold sm:px-6">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {status.recentRuns.map((run) => (
                  <tr key={run.id} className="align-top text-text-muted">
                    <td className="whitespace-nowrap px-5 py-3 sm:px-6"><span className="block text-text-main">{timeAgo(run.startedAt)}</span><span className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-text-muted"><Clock size={10} /> {formatDateTime(run.startedAt)}</span></td>
                    <td className="px-3 py-3">{run.trigger === 'manual' ? 'Admin' : 'Auto'}</td>
                    <td className="whitespace-nowrap px-3 py-3">{PROVIDER_NAMES[run.provider] || run.provider}</td>
                    <td className="whitespace-nowrap px-3 py-3">{run.tasksDone} done</td>
                    <td className="px-3 py-3"><span className={run.businessesAdded > 0 ? 'font-semibold text-mint' : ''}>+{run.businessesAdded}</span> <span className="text-[10px]">({run.businessesUpdated} updated)</span></td>
                    <td className="whitespace-nowrap px-3 py-3"><span className={run.productsAdded > 0 ? 'font-semibold text-mint' : ''}>+{run.productsAdded}</span> <span className="text-[10px]">({run.productsUpdated} updated)</span></td>
                    <td className="whitespace-nowrap px-3 py-3">{run.dealsFound}</td>
                    <td className="px-5 py-3 sm:px-6">{run.tasksFailed > 0 ? <span className="text-amber-300">{run.tasksFailed}</span> : '—'}{run.errors[0] && <span className="mt-1 block max-w-[260px] truncate text-[10px] text-text-muted" title={run.errors[0]}>{run.errors[0]}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-text-muted">
        Automatic listings stay unverified until the owner claims them and an admin approves the claim. Automatic data is never invented: each listing links to its public source, and each product links to the page it came from.
      </p>
    </div>
  );
}
