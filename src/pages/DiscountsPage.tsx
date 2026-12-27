import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Tag, MapPin, Crosshair } from 'lucide-react';
import { useLocation } from '../context/AppContext';
import { findCity } from '../shared/catalog';
import { api, errorMessage } from '../lib/api';
import { formatMoney, discountPercent } from '../lib/format';
import { EmptyState } from '../components/ui';
import { CitySelect } from '../components/CitySelect';

type DiscountItem = {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: { slug: string; name: string; icon: string; color: string };
  city: string;
  suburb: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  priceRange: number;
  verified: boolean;
  isDemo: boolean;
  featured: boolean;
  coverImage: string | null;
  logoUrl: string | null;
  lat: number | null;
  lng: number | null;
  ratingAvg: number | null;
  ratingCount: number;
  distanceKm: number | null;
  bestDiscountCents: number | null;
  createdAt: string;
  discountedProducts: { id: string; name: string; description: string | null; priceCents: number | null; discountPriceCents: number | null; imageUrl: string | null }[];
};

const PRICE_RANGES = [
  { value: 'all', label: 'All prices' },
  { value: 'under500', label: 'Under R500' },
  { value: '500to2000', label: 'R500 – R2000' },
  { value: 'over2000', label: 'Over R2000' },
];

export function DiscountsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { city } = useLocation();
  const [data, setData] = useState<{ results: DiscountItem[]; total: number; isPremium: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState(params.get('q') || '');
  const [sort, setSort] = useState(params.get('sort') || 'distance');
  const [price, setPrice] = useState(params.get('price') || 'all');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState('');

  const updateParams = (patch: { q?: string; sort?: string; location?: string; price?: string }) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      const nextQ = patch.q !== undefined ? patch.q : q;
      const nextSort = patch.sort !== undefined ? patch.sort : sort;
      const nextPrice = patch.price !== undefined ? patch.price : price;
      if (nextQ.trim()) next.set('q', nextQ.trim()); else next.delete('q');
      if (nextSort) next.set('sort', nextSort); else next.delete('sort');
      if (nextPrice && nextPrice !== 'all') next.set('price', nextPrice); else next.delete('price');
      if (patch.location !== undefined) {
        if (!patch.location || patch.location === 'all') next.delete('location');
        else next.set('location', patch.location);
      }
      return next.toString() === prev.toString() ? prev : next;
    }, { replace: true });
  };

  useEffect(() => {
    updateParams({});
  }, [q, sort, price]);

  const paramQ = params.get('q') || '';
  const paramSort = params.get('sort') || 'distance';
  const paramPrice = params.get('price') || 'all';
  useEffect(() => { setQ((cur) => (cur === paramQ ? cur : paramQ)); }, [paramQ]);
  useEffect(() => { setSort((cur) => (cur === paramSort ? cur : paramSort)); }, [paramSort]);
  useEffect(() => { setPrice((cur) => (cur === paramPrice ? cur : paramPrice)); }, [paramPrice]);

  const location = params.get('location') || (city === 'all' ? 'all' : city);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams();
    if (location && location !== 'all') {
      qs.set('location', location);
      const cityInfo = findCity(location);
      if (cityInfo) {
        qs.set('lat', String(cityInfo.lat));
        qs.set('lng', String(cityInfo.lng));
      }
    }
    if (userCoords) {
      qs.set('lat', String(userCoords.lat));
      qs.set('lng', String(userCoords.lng));
    }
    if (q.trim()) qs.set('q', q.trim());
    if (sort) qs.set('sort', sort);
    if (price && price !== 'all') qs.set('price', price);
    api<{ results: DiscountItem[]; total: number; isPremium: boolean }>(`/api/discounts${qs.toString() ? '?' + qs.toString() : ''}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [location, q, sort, price, userCoords]);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Location is not available on this device.');
      return;
    }
    setGeoStatus('Getting your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        updateParams({ location: 'all' });
        setSort('distance');
        setGeoStatus('');
      },
      () => setGeoStatus('Could not get your location. Check the permission and try again.'),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06] bg-panel/40">
        <div className="absolute inset-0 -z-10 bg-grid opacity-50" />
        <div className="container-x py-12 sm:py-14">
          <p className="eyebrow mb-3"><Tag size={13} /> Discounted stores</p>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Stores with discounts right now.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
            {data?.isPremium ? 'Premium: nearest stores with the lowest discounts first.' : 'Free plan: discounts listed alphabetically.'}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-card/95 p-2.5">
              <MapPin size={16} className="shrink-0 text-mint" />
              <CitySelect value={location === 'all' ? 'all' : location} onChange={(v) => {
                      setUserCoords(null);
                      updateParams({ location: v });
                      try { localStorage.setItem('findit:lastCity', v); } catch {}
                    }} allowAll className="w-full py-2 text-sm font-medium" />
            </div>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search discounts..."
              className="input input-sm flex-1"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRICE_RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setPrice(r.value)}
                className={`btn-sm ${price === r.value ? 'btn-primary' : 'btn-secondary'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          {data?.isPremium && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setSort('distance')} className={`btn-sm ${sort === 'distance' ? 'btn-primary' : 'btn-secondary'}`}>Nearest first</button>
              <button type="button" onClick={() => setSort('discount')} className={`btn-sm ${sort === 'discount' ? 'btn-primary' : 'btn-secondary'}`}>Lowest discount</button>
              <button type="button" onClick={useMyLocation} className="btn-secondary btn-sm"><Crosshair size={14} /> Use my location</button>
            </div>
          )}
          {geoStatus && <p className="mt-2 text-xs text-text-muted">{geoStatus}</p>}
        </div>
      </section>

      <section className="container-x py-8 sm:py-10">
        {error ? (
          <EmptyState tone="error" title="Discounts could not load" action={<button className="btn-secondary" onClick={() => window.location.reload()}>Try again</button>}>{error}</EmptyState>
        ) : loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="card h-80 animate-pulse" />)}</div>
        ) : !data || data.total === 0 ? (
          <EmptyState title="No discounted stores found" action={<button className="btn-secondary" onClick={() => navigate('/stores')}>Browse stores</button>}>
            No stores have discounted products right now.
          </EmptyState>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-text-muted"><strong className="text-text-main">{data.total}</strong> store{data.total === 1 ? '' : 's'} with discounts</p>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.results.flatMap((b) =>
                b.discountedProducts.map((p) => {
                  const pct = discountPercent(p.priceCents, p.discountPriceCents);
                  return (
                    <div key={p.id} onClick={() => navigate(`/business/${b.slug}`)} className="card cursor-pointer overflow-hidden transition hover:border-accent/40">
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-ink/60">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-text-muted"><Tag size={24} /></div>
                        )}
                        {pct !== null && (
                          <span className="absolute right-3 top-3 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-ink">-{pct}%</span>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="font-semibold text-text-main">{p.name}</p>
                        <p className="text-xs text-text-muted">{b.name} · {b.city}</p>
                        <div className="mt-2 flex items-center gap-2">
                          {p.priceCents !== null && p.discountPriceCents !== null && p.priceCents > p.discountPriceCents && (
                            <span className="text-xs text-text-muted line-through">{formatMoney(p.priceCents)}</span>
                          )}
                          {p.discountPriceCents !== null && (
                            <span className="text-sm font-bold text-mint">{formatMoney(p.discountPriceCents)}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }),
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
