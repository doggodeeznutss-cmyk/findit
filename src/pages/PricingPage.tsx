import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Check, Crown, Minus, ShieldCheck, Sparkles, X } from 'lucide-react';
import { PLAN_PRICING, formatRand } from '../shared/catalog';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AppContext';
import { BillingModal } from '../components/BillingModal';
import { Notice, Spinner } from '../components/ui';

type Config = { configured: boolean; provider: string; sandbox: boolean };

const FREE_FEATURES = [
  '10 searches per day',
  'Natural-language search results',
  'Standard category browsing',
  'Basic filters: category, location, price',
  'View full business profiles',
  'Save up to 5 favourites',
  'Access to community listings',
];

const PREMIUM_FEATURES = [
  'Unlimited searches, every day',
  'Advanced filters: rating, open now, verified',
  'Unlimited saved favourites',
  'Full search history',
  'Custom search preferences',
  'Premium badge on your account',
  'Ad-free experience',
  'Priority access to new search features',
];

const COMPARISON: { section: string; rows: { label: string; hint?: string; free: string | boolean; premium: string | boolean }[] }[] = [
  {
    section: 'Discovery',
    rows: [
      { label: 'Searches per day', free: '10', premium: 'Unlimited' },
      { label: 'Natural-language search', hint: 'Ask questions the way you normally speak.', free: true, premium: true },
      { label: 'Standard results and category browsing', free: true, premium: true },
      { label: 'Full business profiles and maps', free: true, premium: true },
      { label: 'Community request board', free: true, premium: true },
    ],
  },
  {
    section: 'Filters and saving',
    rows: [
      { label: 'Basic filters', hint: 'Category, location and price range.', free: true, premium: true },
      { label: 'Advanced filters', hint: 'Minimum rating, open now and verified listings only.', free: false, premium: true },
      { label: 'Saved favourites', free: 'Up to 5', premium: 'Unlimited' },
      { label: 'Search history', hint: 'See your past searches and run them again.', free: false, premium: true },
      { label: 'Custom search preferences', hint: 'Set your default area, radius and sort order.', free: false, premium: true },
    ],
  },
  {
    section: 'Account and extras',
    rows: [
      { label: 'Premium account badge', free: false, premium: true },
      { label: 'Ad-free experience', free: false, premium: true },
      { label: 'New search features', free: 'Standard access', premium: 'Priority access' },
      { label: 'Search limit reset', free: 'Midnight SAST', premium: 'Not applicable' },
    ],
  },
  {
    section: 'Price',
    rows: [
      { label: 'Monthly', free: 'R0', premium: 'R49.99' },
    ],
  },
];

function Cell({ value, premium = false }: { value: string | boolean; premium?: boolean }) {
  if (value === true) return <span className={`inline-grid h-6 w-6 place-items-center rounded-lg ${premium ? 'bg-mint/10 text-mint' : 'bg-white/[0.05] text-lavender'}`}><Check size={14} strokeWidth={2.5} /></span>;
  if (value === false) return <span className="inline-grid h-6 w-6 place-items-center rounded-lg bg-white/[0.03] text-text-muted/50"><Minus size={14} /></span>;
  return <span className={`text-sm font-medium ${premium ? 'text-lavender' : 'text-text-main'}`}>{value}</span>;
}

export default function PricingPage() {
  const { user, loading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const cancelled = searchParams.get('checkout') === 'cancelled';
  const [billingOpen, setBillingOpen] = useState(false);
  const [config, setConfig] = useState<Config | null>(null);
  const [configError, setConfigError] = useState('');

  useEffect(() => {
    api<Config>('/api/billing/config').then(setConfig).catch((err) => setConfigError(errorMessage(err)));
  }, []);

  const isPremium = user?.subscription.plan === 'premium' && user.subscription.status === 'active';
  const monthly = PLAN_PRICING.premium.monthly;

  const openBilling = () => {
    if (isPremium) return;
    setBillingOpen(true);
  };

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="absolute left-1/2 top-[-18rem] -z-10 h-[34rem] w-[56rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="container-x relative pb-14 pt-16 text-center sm:pb-16 sm:pt-20">
          <p className="eyebrow mb-4 justify-center"><Crown size={13} /> Pricing</p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl lg:text-6xl">
            Simple pricing for <span className="text-gradient">smarter discovery.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
            Start free and search local for up to 10 searches a day. Go Premium when you want unlimited discovery, sharper filters and a history of everything you find.
          </p>

          {cancelled && (
            <div className="mx-auto mt-6 max-w-xl text-left">
              <Notice tone="info">
                Checkout was cancelled. You have not been charged.{' '}
                <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setSearchParams({}, { replace: true })}>Dismiss</button>
              </Notice>
            </div>
          )}
          {config && !config.configured && (
            <div className="mx-auto mt-6 max-w-2xl text-left">
              <Notice tone="warn">
                <strong className="font-semibold">Payments are not connected yet.</strong> The Whop checkout is built and ready. No charge can be made and Premium cannot be activated until Whop keys are added on the server. You can still create a free account and browse.
              </Notice>
            </div>
          )}
          {configError && <p className="mt-4 text-xs text-red-300">{configError}</p>}
        </div>
      </section>

      <section className="container-x py-12 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-2">
          {/* Free */}
          <div className="card flex flex-col p-6 sm:p-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-text-muted">Free plan</p>
                <h2 className="mt-2 text-2xl font-bold text-white">Start discovering</h2>
                <p className="mt-1.5 text-sm text-text-muted">For everyday local searches.</p>
              </div>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white/[0.03] text-lavender"><Sparkles size={20} /></span>
            </div>
            <div className="flex items-end gap-2 border-b border-line pb-6">
              <span className="font-display text-5xl font-bold tracking-tight text-white">R0</span>
              <span className="pb-1.5 text-sm text-text-muted">/ month</span>
            </div>
            <ul className="mt-6 flex-1 space-y-3">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-sm text-text-muted"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-white/[0.05] text-lavender"><Check size={12} /></span>{feature}</li>
              ))}
            </ul>
            <div className="mt-8">
              {!user ? (
                <Link to="/register" className="btn-secondary btn-lg w-full">Get started free <ArrowRight size={16} /></Link>
              ) : isPremium ? (
                <Link to="/dashboard" className="btn-secondary btn-lg w-full">Go to dashboard</Link>
              ) : (
                <Link to="/dashboard" className="btn-secondary btn-lg w-full">Current plan · Go to dashboard</Link>
              )}
              <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-text-muted">No card needed · Limit resets daily</p>
            </div>
          </div>

          {/* Premium */}
          <div className="relative rounded-2xl border border-accent/60 bg-gradient-to-b from-accent/[0.16] via-card to-card p-6 shadow-[0_0_0_1px_rgba(168,85,247,.15),0_30px_90px_-36px_rgba(124,58,237,.9)] sm:p-8">
            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-lavender/80 to-transparent" />
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-mint"><span className="h-1.5 w-1.5 animate-blink rounded-full bg-mint" /> FindIt Premium</p>
                <h2 className="mt-2 text-2xl font-bold text-white">Unlimited discovery</h2>
                <p className="mt-1.5 text-sm text-text-muted">For people who search local often.</p>
              </div>
              <span className="badge-mint absolute right-5 top-0 -translate-y-1/2 rounded-b-lg rounded-t-none px-3 py-1.5"><Crown size={12} /> Most popular</span>
            </div>
            <div className="flex flex-wrap items-end gap-x-2 gap-y-1 border-b border-accent/20 pb-6">
              <span className="font-display text-5xl font-bold tracking-tight text-white">{formatRand(monthly)}</span>
              <span className="pb-1.5 text-sm text-text-muted">/ month</span>
            </div>
            <ul className="mt-6 flex-1 space-y-3">
              {PREMIUM_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-sm text-text-main"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-mint/10 text-mint"><Check size={12} /></span>{feature}</li>
              ))}
            </ul>
            <div className="mt-8">
              {loading ? (
                <button type="button" disabled className="btn-primary btn-lg w-full opacity-60"><Spinner /> Checking your plan…</button>
              ) : isPremium ? (
                <Link to="/dashboard#billing" className="btn-secondary btn-lg w-full"><BadgeCheck size={17} className="text-mint" /> {user?.subscription.cancelAtPeriodEnd ? 'Premium ends soon · Manage' : 'Current plan · Manage subscription'}</Link>
              ) : (
                <button type="button" onClick={openBilling} className="btn-primary btn-lg w-full">
                  {user ? 'Upgrade to Premium' : 'Get FindIt Premium'} <ArrowRight size={16} />
                </button>
              )}
              <p className="mt-3 flex items-center justify-center gap-1.5 text-center font-mono text-[10px] uppercase tracking-wider text-text-muted"><ShieldCheck size={12} className="text-mint" /> Secure Whop checkout · No auto-renewal</p>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section className="border-y border-white/[0.06] bg-panel/40 py-14 sm:py-18">
        <div className="container-x">
          <div className="mb-8 max-w-2xl">
            <p className="eyebrow mb-3">Compare plans</p>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Everything in one clear view.</h2>
            <p className="mt-3 text-sm leading-relaxed text-text-muted">No hidden fees. No surprise charges. Cancel future access whenever you like.</p>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="w-[46%] px-5 py-4 text-xs font-semibold text-text-muted sm:px-6">Feature</th>
                  <th className="w-[27%] px-5 py-4 sm:px-6"><span className="font-display text-base font-bold text-white">Free</span><span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-text-muted">R0 / month</span></th>
                  <th className="w-[27%] bg-accent/[0.08] px-5 py-4 sm:px-6"><span className="font-display text-base font-bold text-lavender">Premium</span><span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-mint">R49.99 / month</span></th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((group) => (
                  <Fragment key={group.section}>
                    <tr className="border-b border-line bg-ink/35">
                      <td colSpan={3} className="px-5 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-lavender sm:px-6">{group.section}</td>
                    </tr>
                    {group.rows.map((row) => (
                      <tr key={`${group.section}-${row.label}`} className="border-b border-line/70 last:border-b-0">
                        <td className="px-5 py-3.5 sm:px-6">
                          <span className="block text-sm font-medium text-text-main">{row.label}</span>
                          {row.hint && <span className="mt-0.5 block text-[11px] leading-relaxed text-text-muted">{row.hint}</span>}
                        </td>
                        <td className="px-5 py-3.5 sm:px-6"><Cell value={row.free} /></td>
                        <td className="bg-accent/[0.05] px-5 py-3.5 sm:px-6"><Cell value={row.premium} premium /></td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-center text-xs text-text-muted">Prices in South African rand. Monthly billing is a single payment of R49.99 for 30 days.</p>
        </div>
      </section>

      {/* FAQ */}
      <section className="container-x py-14 sm:py-18">
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow mb-3">Good to know</p>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Pricing questions</h2>
            <p className="mt-3 text-sm leading-relaxed text-text-muted">Still unsure? Reach us at <a href="mailto:hello@findit.example" className="link">hello@findit.example</a>.</p>
          </div>
          <div className="space-y-3">
            {[
              { q: 'How does the free daily limit work?', a: 'A free account includes 10 genuine searches per day. Each new search counts once. Filters, sorting, pagination and reloading the results page do not use another search. The count resets automatically at midnight South African Standard Time.' },
              { q: 'What counts as a search?', a: 'A new search you start from the search bar or an example search. Browsing categories, opening business profiles, saving favourites and using filters inside an existing search do not count.' },
              { q: 'Will Premium renew automatically?', a: 'No. Whop checkout is a one-time payment for the chosen period. Your plan will not auto-renew, so you will not be charged unexpectedly. You can buy again when your period ends.' },
              { q: 'How do I cancel Premium?', a: 'Open your dashboard and choose Cancel subscription. Your Premium features stay active until the end of the period you already paid for, and future access ends after that date. You can resume before it ends.' },
              { q: 'Which payment methods can I use?', a: 'Whop supports card payments and other methods for South African customers. Available methods are shown on the secure Whop checkout page. FindIt never sees or stores your card details.' },
              { q: 'Are there ads on FindIt?', a: 'FindIt does not show third-party ads at launch. Premium accounts are marked ad-free and will stay free of advertising as the platform grows.' },
            ].map((item) => (
              <details key={item.q} className="group card p-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-text-main [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-line text-text-muted transition group-open:rotate-45 group-open:border-accent/50 group-open:text-lavender"><span className="text-base leading-none">+</span></span>
                </summary>
                <p className="border-t border-line px-5 py-4 text-sm leading-relaxed text-text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-16 sm:pb-24">
        <div className="container-x">
          <div className="relative overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-r from-accent/20 via-card to-card p-7 text-center sm:p-10">
            <div className="absolute inset-0 bg-grid-fine opacity-40" />
            <div className="relative">
              <h2 className="text-2xl font-bold text-white sm:text-3xl">Ready for unlimited local discovery?</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-text-muted">Upgrade in under a minute, or start free and see what is around you first.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                {!isPremium && <button type="button" onClick={openBilling} className="btn-primary btn-lg">Get FindIt Premium <ArrowRight size={16} /></button>}
                <Link to="/explore" className="btn-secondary btn-lg">Explore without an account</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <BillingModal open={billingOpen} onClose={() => { setBillingOpen(false); void api('/api/auth/me').catch(() => undefined); }} cycle="monthly" />
    </div>
  );
}
