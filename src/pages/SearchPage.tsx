import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, ChevronDown, ChevronRight, Loader2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { ALL_CITIES, CATEGORY_SEEDS } from '../shared/catalog';
import { CityOptionGroups } from '../components/CityOptions';
import { api, errorMessage } from '../lib/api';
import type { Business, PageResponse } from '../lib/types';
import { priceLabel } from '../lib/format';
import { useToast } from '../context/AppContext';
import { BusinessCard, EmptyState, PageLoader, Spinner, StatusPill } from '../components/ui';

const PAGE_SIZE = 24;

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { push } = useToast();

  const [query, setQuery] = useState(params.get('q') || '');
  const [category, setCategory] = useState(params.get('category') || '');
  const [city, setCity] = useState(params.get('city') || '');
  const [province, setProvince] = useState(params.get('province') || '');
  const [priceRange, setPriceRange] = useState(params.get('price_range') || '');
  const [sort, setSort] = useState(params.get('sort') || 'relevance');
  const [page, setPage] = useState(Number(params.get('page') || '1'));

  const [results, setResults] = useState<PageResponse<Business> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const buildQuery = useCallback(() => {
    const sp = new URLSearchParams();
    if (query) sp.set('q', query);
    if (category) sp.set('category', category);
    if (city) sp.set('city', city);
    if (province) sp.set('province', province);
    if (priceRange) sp.set('price_range', priceRange);
    if (sort && sort !== 'relevance') sp.set('sort', sort);
    if (page > 1) sp.set('page', String(page));
    sp.set('limit', String(PAGE_SIZE));
    return sp.toString();
  }, [query, category, city, province, priceRange, sort, page]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = buildQuery();
      const res = await api<PageResponse<Business>>(`/api/businesses?${qs}`);
      setResults(res);
    } catch (err) {
      setError(errorMessage(err));
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => { void runSearch(); }, [runSearch]);

  const syncUrl = () => {
    const sp = new URLSearchParams();
    if (query) sp.set('q', query);
    if (category) sp.set('category', category);
    if (city) sp.set('city', city);
    if (province) sp.set('province', province);
    if (priceRange) sp.set('price_range', priceRange);
    if (sort && sort !== 'relevance') sp.set('sort', sort);
    if (page > 1) sp.set('page', String(page));
    setParams(sp, { replace: true });
  };

  useEffect(() => { syncUrl(); }, [query, category, city, province, priceRange, sort, page]);

  const resetFilters = () => {
    setQuery(''); setCategory(''); setCity(''); setProvince(''); setPriceRange(''); setSort('relevance'); setPage(1);
  };

  const hasFilters = Boolean(query || category || city || province || priceRange || sort !== 'relevance');

  const totalPages = results ? Math.max(1, Math.ceil(results.total / PAGE_SIZE)) : 1;

  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow mb-2"><Search size={13} /> Search</p>
          <h1 className="text-3xl font-bold text-white sm:text-[34px]">Find local businesses</h1>
          <p className="mt-1.5 text-sm text-text-muted">Search by name, category, service, city or suburb. Filter by province, price range and more.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setShowFilters((v) => !v)} className="btn-secondary btn-sm"><SlidersHorizontal size={13} /> {showFilters ? 'Hide' : 'Show'} filters</button>
          {hasFilters && <button type="button" onClick={resetFilters} className="btn-ghost btn-sm"><X size={13} /> Clear all</button>}
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <form onSubmit={(e) => { e.preventDefault(); setPage(1); void runSearch(); }} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input className="input pl-10" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search businesses, services, categories…" />
          </div>
          <select className="input sm:w-44" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {CATEGORY_SEEDS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <button type="submit" className="btn-primary sm:w-28">Search</button>
        </form>

        {showFilters && (
          <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <select className="input" value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }}>
              <option value="">All cities</option>
              <CityOptionGroups />
            </select>
            <select className="input" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }}>
              <option value="">All provinces</option>
              {['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape'].map((p) => <option key={p}>{p}</option>)}
            </select>
            <select className="input" value={priceRange} onChange={(e) => { setPriceRange(e.target.value); setPage(1); }}>
              <option value="">Any price</option>
              <option value="1">R (Budget)</option>
              <option value="2">RR (Mid-range)</option>
              <option value="3">RRR (Premium)</option>
            </select>
            <select className="input" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
              <option value="relevance">Sort: Relevance</option>
              <option value="rating">Sort: Highest rated</option>
              <option value="newest">Sort: Newest</option>
              <option value="name">Sort: Name A–Z</option>
            </select>
          </div>
        )}
      </div>

      <div className="mt-6">
        {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div className="card h-48 animate-pulse" /><div className="card h-48 animate-pulse" /><div className="card h-48 animate-pulse" /></div>}
        {!loading && error && <EmptyState tone="error" title="Search failed" action={<button className="btn-secondary" onClick={() => void runSearch()}>Try again</button>}>{error}</EmptyState>}
        {!loading && !error && results && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-text-muted"><strong className="text-white">{results.total}</strong> result{results.total === 1 ? '' : 's'}{query ? ` for “${query}”` : ''}</p>
              {results.total > PAGE_SIZE && <p className="text-xs text-text-muted">Page {page} of {totalPages}</p>}
            </div>
            {results.items.length === 0 ? (
              <EmptyState icon={<Search size={20} />} title="No businesses found" action={<Link to="/" className="btn-secondary">Back to home</Link>}>
                Try a different search term, category or city. Businesses are added every day as owners submit their listings.
              </EmptyState>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.items.map((b) => <BusinessCard key={b.id} business={b} />)}
              </div>
            )}
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="btn-secondary btn-sm"><ArrowLeft size={13} /> Previous</button>
                <span className="font-mono text-xs text-text-muted">{page} / {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="btn-secondary btn-sm">Next <ArrowRight size={13} /></button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
