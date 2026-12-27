import { useEffect, useState } from 'react';
import { Link, useLocation as useRouterLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, ChevronLeft, ChevronRight, Compass, MapPin, MessageCircleQuestion, Sparkles } from 'lucide-react';
import { CATEGORY_SEEDS } from '../shared/catalog';
import { CityOptionGroups } from '../components/CityOptions';
import { api, errorMessage, qs } from '../lib/api';
import { fallbackNotice } from '../lib/format';
import type { BusinessCard as BusinessCardType, Category, SearchResponse } from '../lib/types';
import { useLocation } from '../context/AppContext';
import { SearchBar } from '../components/SearchBar';
import { BusinessCard } from '../components/BusinessCard';
import { CategoryIcon, EmptyState, Notice, PageLoader, SectionHeading } from '../components/ui';

type ExploreData = {
  categories: Category[];
  newest: BusinessCardType[];
  topRated: BusinessCardType[];
  cityCounts: { name: string; province: string; count: number; featured: boolean }[];
  openRequests: number;
};

export function ExplorePage() {
  const { city } = useLocation();
  const [data, setData] = useState<ExploreData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<ExploreData>('/api/explore')
      .then((res) => { if (active) { setData(res); setError(''); } })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <PageLoader label="Loading discovery" />;
  if (error || !data) return <div className="container-x py-16"><EmptyState tone="error" title="Explore could not load" action={<button className="btn-secondary" onClick={() => window.location.reload()}>Try again</button>}>{error}</EmptyState></div>;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="absolute left-1/2 top-[-20rem] -z-10 h-[34rem] w-[56rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="container-x relative pb-12 pt-14 sm:pb-16 sm:pt-18">
          <p className="eyebrow mb-4"><Compass size={13} /> Explore</p>
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Explore {city === 'all' ? 'South Africa' : city} and <span className="text-gradient">beyond.</span></h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">Start with a city, follow a category, or see what was added most recently. No account needed to browse.</p>
          <div className="mt-7 max-w-3xl"><SearchBar size="compact" /></div>
          <div className="mt-6 flex flex-wrap gap-2">
            {data.categories.map((category) => (
              <Link key={category.slug} to={`/search${qs({ category: category.slug, location: city })}`} className="chip">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: category.color }} /> {category.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-x py-12 sm:py-16">
        <SectionHeading eyebrow="Choose your area" title="Browse by city" description="We are live across the East Rand and growing into more South African cities." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.cityCounts.slice(0, 12).map((c) => (
            <Link key={c.name} to={`/search${qs({ location: c.name })}`} className="card-hover group flex flex-col justify-between p-5">
              <div className="mb-6 flex items-start justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-mint/25 bg-mint/[0.07] text-mint"><MapPin size={18} /></span>
                <ArrowUpRight size={16} className="text-text-muted/50 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-lavender" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white group-hover:text-lavender">{c.name}</h3>
                <p className="mt-0.5 text-xs text-text-muted">{c.province}</p>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-text-muted"><span className="text-lavender">{c.count}</span> listing{c.count === 1 ? '' : 's'}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {data.topRated.some((b) => (b.ratingCount ?? 0) > 0) && (
        <section className="border-y border-white/[0.06] bg-panel/40 py-14">
          <div className="container-x">
            <SectionHeading eyebrow="Top rated" title="Places people rate highly" description="The highest-rated listings from FindIt users." action={<Link to={`/businesses${qs({ location: city })}`} className="btn-secondary">Full directory <ArrowRight size={15} /></Link>} />
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.topRated.slice(0, 6).map((b) => <BusinessCard key={b.id} business={b} />)}
            </div>
          </div>
        </section>
      )}

      <section className="container-x py-14">
        <SectionHeading eyebrow="Fresh on FindIt" title="Recently added" description="The newest approved listings on the network." />
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {data.newest.slice(0, 8).map((b) => <BusinessCard key={b.id} business={b} />)}
        </div>
      </section>

      <section className="container-x pb-16 sm:pb-20">
        <div className="relative overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-r from-accent/20 via-card to-card p-7 sm:p-9">
          <div className="absolute inset-0 bg-grid-fine opacity-40" />
          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <span className="mb-4 inline-grid h-11 w-11 place-items-center rounded-xl border border-accent/40 bg-accent/15 text-lavender"><MessageCircleQuestion size={20} /></span>
              <h2 className="text-2xl font-bold text-white">{data.openRequests} open request{data.openRequests === 1 ? '' : 's'} from the community</h2>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">Can't find what you need? Post a request and let local people and businesses point you in the right direction.</p>
            </div>
            <div className="flex flex-wrap gap-2.5"><Link to="/requests" className="btn-secondary">View request board</Link><Link to="/requests/new" className="btn-primary">Post a request <ArrowRight size={15} /></Link></div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function CategoriesPage() {
  const { city } = useLocation();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ categories: Category[] }>('/api/categories').then((res) => setCategories(res.categories)).catch((err) => setError(errorMessage(err)));
  }, []);
  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="container-x py-14 sm:py-18">
          <p className="eyebrow mb-4"><Sparkles size={13} /> Categories</p>
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Find the right corner of the network.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">Twelve categories cover everyday local needs. Pick one to browse listings in your area without using a search.</p>
        </div>
      </section>
      <section className="container-x py-12 sm:py-16">
        {error ? <EmptyState tone="error" title="Categories could not load">{error}</EmptyState> : !categories ? <PageLoader /> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div key={category.slug} className="card group flex flex-col p-6 transition hover:border-accent/40 hover:shadow-glow">
                <div className="mb-5 flex items-start justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-xl border" style={{ color: category.color, borderColor: `${category.color}35`, backgroundColor: `${category.color}12` }}><CategoryIcon name={category.icon} size={23} /></span>
                  <span className="rounded-lg border border-line bg-ink/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-lavender">{String(category.listingCount ?? 0).padStart(2, '0')} listings</span>
                </div>
                <h2 className="text-xl font-bold text-white">{category.name}</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text-muted">{category.description}</p>
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
                  <Link to={`/search${qs({ category: category.slug, location: city })}`} className="btn-secondary btn-sm">Browse in {city === 'all' ? 'South Africa' : city} <ArrowRight size={13} /></Link>
                  <Link to={`/businesses${qs({ category: category.slug, location: city })}`} className="btn-ghost btn-sm">Directory</Link>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-8 rounded-2xl border border-line bg-panel/60 p-5 text-center text-sm text-text-muted">
          Not sure where your need fits? <Link to="/requests/new" className="btn-primary">Post a request</Link> and describe it in your own words.
        </div>
      </section>
    </div>
  );
}

const DIRECTORY_SORTS = [
  { value: 'relevance', label: 'Featured first' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'price', label: 'Lowest price' },
  { value: 'recent', label: 'Recently added' },
];

export function BusinessesPage() {
  const [params, setParams] = useSearchParams();
  const routerLocation = useRouterLocation();
  const { city } = useLocation();
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const category = params.get('category') || 'all';
  const location = params.get('location') || (city === 'all' ? 'all' : city);
  const sort = DIRECTORY_SORTS.some((s) => s.value === params.get('sort')) ? (params.get('sort') as string) : 'relevance';
  const page = Math.max(1, Number(params.get('page') || 1) || 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<SearchResponse>(`/api/discover${qs({ category, location, sort: sort === 'relevance' ? undefined : sort, page, limit: 9 })}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [category, location, sort, page, routerLocation.search]);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => {
      if (key !== 'page' && patch.page === undefined) next.delete('page');
      if (value) next.set(key, value); else next.delete(key);
    });
    setParams(next, { replace: true });
  };

  const clear = () => setParams({ location: city === 'all' ? 'all' : city }, { replace: true });

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06] bg-panel/40">
        <div className="absolute inset-0 -z-10 bg-grid opacity-50" />
        <div className="container-x py-12 sm:py-14">
          <p className="eyebrow mb-3"><Building2 size={13} /> Business directory</p>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Every approved listing, one directory.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">Browse by category, city and sort order. Use the main search bar when you want natural-language search, maps and advanced filters.</p>
          <div className="mt-6 max-w-3xl"><SearchBar size="compact" /></div>
        </div>
      </section>

      <section className="container-x py-8 sm:py-10">
        <div className="card mb-7 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
          <div>
            <label className="label" htmlFor="directory-category">Category</label>
            <select id="directory-category" className="input input-sm" value={category} onChange={(e) => update({ category: e.target.value === 'all' ? '' : e.target.value })}>
              <option value="all">All categories</option>
              {CATEGORY_SEEDS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="directory-location">City</label>
            <select id="directory-location" className="input input-sm" value={location} onChange={(e) => update({ location: e.target.value })}>
              <option value="all">All South Africa</option>
              <CityOptionGroups />
            </select>
          </div>
          <div>
            <label className="label" htmlFor="directory-sort">Sort by</label>
            <select id="directory-sort" className="input input-sm" value={sort} onChange={(e) => update({ sort: e.target.value === 'relevance' ? '' : e.target.value })}>
              {DIRECTORY_SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="flex items-end"><button type="button" onClick={clear} className="btn-secondary w-full sm:w-auto">Reset</button></div>
        </div>

        {error ? <EmptyState tone="error" title="Directory could not load" action={<button className="btn-secondary" onClick={() => window.location.reload()}>Try again</button>}>{error}</EmptyState> : loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="card h-80 animate-pulse" />)}</div>
        ) : !data || data.total === 0 ? (
          <EmptyState title="No listings match these filters" action={<><button className="btn-secondary" onClick={clear}>Clear filters</button><Link to="/owner/new" className="btn-primary">List your business</Link></>}>
            Try another category or city. New businesses are approved regularly.
          </EmptyState>
        ) : (
          <>
            {data.nearbyFallback && (
              <Notice tone="info" className="mb-4">
                {fallbackNotice(data.nearbyFallback)}
              </Notice>
            )}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-text-muted"><strong className="text-text-main">{data.total}</strong> approved listing{data.total === 1 ? '' : 's'}</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Page {data.page} of {data.totalPages}</p>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.results.map((b) => <BusinessCard key={b.id} business={b} />)}
            </div>
            {data.totalPages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Directory pages">
                <button type="button" className="btn-secondary btn-sm" disabled={data.page <= 1} onClick={() => update({ page: String(page - 1) })}><ChevronLeft size={14} /> Previous</button>
                <span className="px-3 font-mono text-xs text-text-muted">{data.page} / {data.totalPages}</span>
                <button type="button" className="btn-secondary btn-sm" disabled={data.page >= data.totalPages} onClick={() => update({ page: String(page + 1) })}>Next <ChevronRight size={14} /></button>
              </nav>
            )}
            <p className="mt-6 text-center text-xs text-text-muted">Business details come from publicly available listings. Confirm hours and prices with the business.</p>
          </>
        )}
      </section>
    </div>
  );
}
