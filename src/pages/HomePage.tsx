import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, MessageCircleQuestion, Search, Sparkles, TrendingUp } from 'lucide-react';
import { api, errorMessage, qs } from '../lib/api';
import { formatDistanceKm } from '../lib/format';
import type { BusinessCard, Category } from '../lib/types';
import { useLocation } from '../context/AppContext';
import { SearchBar } from '../components/SearchBar';
import { BusinessCard as BusinessCardView } from '../components/BusinessCard';
import { CardSkeleton, CategoryIcon, EmptyState, Notice, SectionHeading } from '../components/ui';

type HomeData = {
  categories: Category[];
  trending: BusinessCard[];
  popularSearches: { query: string; count: number; includesDemo: boolean; isExampleOnly: boolean; categorySlug: string | null }[];
  locations: { name: string; province: string; count: number }[];
  stats: { listings: number; categories: number; cities: number; realUsers: number; realSearches: number; demoQueries: string[] };
};

export default function HomePage() {
  const { city } = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<HomeData>(`/api/home${qs({ location: city === 'all' ? '' : city })}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [city]);

  const browseLocation = city === 'all' ? '' : city;

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="absolute left-1/2 top-[-20rem] -z-10 h-[36rem] w-[58rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="absolute right-[8%] top-44 -z-10 h-48 w-48 rounded-full bg-mint/10 blur-[80px]" />
        <div className="pointer-events-none absolute left-[5%] top-32 hidden font-mono text-[10px] uppercase tracking-[0.2em] text-text-muted/50 xl:block">
          <span className="mb-2 block h-2 w-2 bg-accent/70 shadow-[6px_0_0_#7C3AED,12px_0_0_#C4B5FD]" />
          NODE_01 // LOCAL_DISCOVERY
        </div>
        <div className="pointer-events-none absolute right-[5%] top-32 hidden text-right font-mono text-[10px] uppercase tracking-[0.2em] text-text-muted/50 xl:block">
          <span className="mb-2 inline-flex items-center gap-1.5 text-mint/70"><i className="h-1.5 w-1.5 animate-blink rounded-full bg-mint" /> SYSTEM ONLINE</span>
          <br />EAST RAND · ZA
        </div>

        <div className="container-x relative pb-16 pt-16 text-center sm:pb-20 sm:pt-24">
          <div className="mx-auto mb-6 inline-flex items-center gap-2.5 rounded-full border border-mint/25 bg-mint/[0.06] px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-mint sm:text-[11px]">
            <span className="h-1.5 w-1.5 animate-blink rounded-full bg-mint shadow-[0_0_8px_#00E5C3]" />
            Your local discovery network
          </div>

          <h1 className="mx-auto max-w-4xl font-display text-[2.65rem] font-bold leading-[1.03] tracking-[-0.04em] text-text-main sm:text-6xl lg:text-[5rem]">
            Find what you need.
            <br />
            <span className="text-gradient">Right around you.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-relaxed text-text-muted sm:text-lg">
            Discover local businesses, services, products and opportunities. Everything you're looking for, closer than you think.
          </p>

          <div className="mx-auto mt-9 max-w-4xl">
            <SearchBar size="hero" showExamples />
          </div>

          <div className="mx-auto mt-9 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { value: loading ? '—' : String(data?.stats.listings ?? 0), label: 'Local listings' },
              { value: loading ? '—' : String(data?.stats.categories ?? 12), label: 'Categories' },
              { value: loading ? '—' : String(data?.stats.cities ?? 7), label: 'Cities covered' },
              { value: '24/7', label: 'Discovery open' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-white/[0.07] bg-panel/50 px-3 py-3 backdrop-blur-sm">
                <p className="font-display text-xl font-bold text-text-main sm:text-2xl">{stat.value}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">{stat.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.15em] text-text-muted/70">Business details come from public listings. Confirm hours and prices with the business.</p>
        </div>
      </section>

      {/* Categories */}
      <section className="section-pad">
        <div className="container-x">
          <SectionHeading
            eyebrow="Browse the network"
            title="Popular categories"
            description="From your next meal to a trusted repair bench, start with what you need."
            action={<Link to="/categories" className="btn-secondary px-4 py-2.5">All categories <ArrowRight size={15} /></Link>}
          />
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-44 animate-pulse rounded-2xl border border-white/[0.05] bg-card" />)}
            </div>
          ) : error ? (
            <EmptyState tone="error" title="Categories could not load" action={<button className="btn-secondary" onClick={() => window.location.reload()}>Try again</button>}>{error}</EmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              {data?.categories.map((category) => (
                <Link
                  key={category.slug}
                  to={`/search${qs({ category: category.slug, location: browseLocation || 'all' })}`}
                  className="card-hover group relative flex flex-col overflow-hidden p-5"
                >
                  <div className="pointer-events-none absolute right-0 top-0 h-20 w-20 rounded-bl-[3rem] opacity-0 transition duration-300 group-hover:opacity-100" style={{ background: `radial-gradient(circle at top right, ${category.color}22, transparent 70%)` }} />
                  <div className="mb-5 flex items-start justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl border" style={{ color: category.color, borderColor: `${category.color}35`, backgroundColor: `${category.color}12` }}>
                      <CategoryIcon name={category.icon} size={21} />
                    </span>
                    <ArrowUpRight size={17} className="text-text-muted/50 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-lavender" />
                  </div>
                  <h3 className="text-base font-semibold leading-snug text-text-main transition group-hover:text-lavender sm:text-[17px]">{category.name}</h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-text-muted">{category.description}</p>
                  <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted/80">
                    <span className="text-lavender">{String(category.listingCount ?? 0).padStart(2, '0')}</span> listing{category.listingCount === 1 ? '' : 's'}
                  </p>
                  {category.topStores && category.topStores.length > 0 && (
                    <div className="mt-3 border-t border-line/60 pt-2.5">
                      <p className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted/70">
                        {browseLocation ? 'Closest stores' : 'A few stores'}
                      </p>
                      <ul className="space-y-1">
                        {category.topStores.map((store) => (
                          <li key={store.slug} className="flex items-baseline justify-between gap-2 text-[11px] leading-snug">
                            <span className="truncate text-text-main/90">{store.name}</span>
                            <span className="shrink-0 text-right font-mono text-[9px] uppercase tracking-wider text-text-muted">
                              {browseLocation && store.city !== browseLocation && (
                                <span className="block text-lavender">{store.city}</span>
                              )}
                              {browseLocation && store.distanceKm != null
                                ? formatDistanceKm(store.distanceKm)
                                : store.city}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Trending */}
      <section className="relative border-y border-white/[0.06] bg-panel/40 py-16 sm:py-20">
        <div className="absolute inset-0 -z-0 bg-grid-fine opacity-40" />
        <div className="container-x relative">
          <SectionHeading
            eyebrow="Trending near you"
            title={city === 'all' ? 'Popular across South Africa' : `Popular in ${city}`}
            description="Local spots and services people are discovering right now."
            action={<Link to={`/search${qs({ location: browseLocation || 'all' })}`} className="btn-secondary px-4 py-2.5">Browse all <ArrowRight size={15} /></Link>}
          />
          {loading ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          ) : data && data.trending.length > 0 ? (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {data.trending.map((business) => <BusinessCardView key={business.id} business={business} />)}
              </div>
            </>
          ) : (
            <EmptyState
              title={city === 'all' ? 'No live listings yet' : `No live listings in ${city} yet`}
              action={<Link to="/businesses" className="btn-secondary">Browse other areas</Link>}
            >
              Local businesses are added all the time. Try another city, or post a request and let the community help.
            </EmptyState>
          )}
        </div>
      </section>

      {/* Popular searches */}
      <section className="section-pad">
        <div className="container-x grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="eyebrow mb-3">What people are looking for</p>
            <h2 className="text-3xl font-bold leading-tight text-text-main sm:text-4xl">The searches shaping local discovery.</h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-text-muted sm:text-[15px]">
              Real language, local intent. Type a question the way you would ask a neighbour, and FindIt works out the category, service and area.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {['“Where can I repair my phone?”', '“Cheap restaurants in Benoni.”', '“Find a maths tutor.”'].map((text) => (
                <span key={text} className="rounded-lg border border-line bg-white/[0.03] px-3 py-1.5 text-xs text-lavender">{text}</span>
              ))}
            </div>
            <button type="button" onClick={() => navigate(`/search${qs({ q: 'Phone repair near me', location: browseLocation || 'all' })}`)} className="btn-primary mt-7">
              <Search size={16} /> Try a natural-language search
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-accent/20 bg-card shadow-glow">
            <div className="flex items-center justify-between border-b border-line bg-ink/40 px-4 py-3">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-400/80" />
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-sm bg-mint/80" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted">TRENDING_QUERIES.LOG</span>
              <TrendingUp size={13} className="text-mint" />
            </div>
            {loading ? (
              <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-white/[0.05]" />)}</div>
            ) : data && data.popularSearches.length > 0 ? (
              <ol>
                {data.popularSearches.slice(0, 8).map((item, index) => (
                  <li key={item.query} className="border-b border-line/60 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/search${qs({ q: item.query, location: browseLocation || 'all' })}`)}
                      className="group flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-accent/[0.07] sm:px-5"
                    >
                      <span className="font-mono text-[11px] font-bold text-text-muted/60">{String(index + 1).padStart(2, '0')}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-text-main transition group-hover:text-lavender">{item.query}</span>
                        {item.includesDemo && <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-wider text-amber-300/70">Includes demo trend data</span>}
                      </span>
                      <span className="hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted sm:inline-flex">{item.count} searches</span>
                      <ArrowUpRight size={15} className="text-text-muted/60 transition group-hover:text-lavender" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="p-8 text-center text-sm text-text-muted">Searches will appear here as people use FindIt.</div>
            )}
            <div className="flex items-center justify-between border-t border-line bg-ink/30 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-text-muted/70 sm:px-5">
              <span>Click a search to run it</span>
              <span className="inline-flex items-center gap-1.5 text-mint"><span className="h-1 w-1 rounded-full bg-mint" /> Live index</span>
            </div>
          </div>
        </div>
      </section>

      {/* Community + business CTA */}
      <section className="pb-16 sm:pb-24">
        <div className="container-x grid gap-4 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/20 via-card to-card p-7 sm:p-9">
            <div className="absolute inset-0 bg-grid-fine opacity-40" />
            <div className="relative">
              <span className="mb-5 inline-grid h-11 w-11 place-items-center rounded-xl border border-accent/40 bg-accent/15 text-lavender"><MessageCircleQuestion size={21} /></span>
              <p className="eyebrow mb-2">Request what you can't find</p>
              <h3 className="max-w-md text-2xl font-bold leading-tight text-white sm:text-[28px]">Ask the community. Someone nearby may know.</h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-text-muted">Post what you need. Local people and registered businesses can reply with recommendations.</p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link to="/requests/new" className="btn-primary">Post a request <ArrowRight size={15} /></Link>
                <Link to="/requests" className="btn-secondary">Browse requests</Link>
              </div>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-mint/20 bg-gradient-to-br from-mint/[0.08] via-card to-card p-7 sm:p-9">
            <div className="absolute inset-0 bg-grid-fine opacity-40" />
            <div className="relative">
              <span className="mb-5 inline-grid h-11 w-11 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint"><Building2 size={21} /></span>
              <p className="eyebrow mb-2">For local businesses</p>
              <h3 className="max-w-md text-2xl font-bold leading-tight text-white sm:text-[28px]">Your next customer is already searching.</h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-text-muted">List your business, manage your profile, respond to reviews and see how people find you.</p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link to="/owner/new" className="btn-mint">List your business <ArrowRight size={15} /></Link>
                <Link to="/owner" className="btn-secondary">Owner dashboard</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
