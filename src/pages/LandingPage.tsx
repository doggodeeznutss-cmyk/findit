import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '../components/ui';
import { Store, Tag, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney, discountPercent } from '../lib/format';
import { findCity } from '../shared/catalog';

type DealProduct = {
  id: string;
  name: string;
  priceCents: number | null;
  discountPriceCents: number | null;
  imageUrl: string | null;
};

type Deal = {
  store: { name: string; slug: string; city: string };
  product: DealProduct;
};

export function LandingPage() {
  const navigate = useNavigate();
  const [deal, setDeal] = useState<Deal | null>(null);

  useEffect(() => {
    let active = true;
    let url = '/api/deal-of-the-day';
    try {
      const last = localStorage.getItem('findit:lastCity');
      if (last && last !== 'all') {
        const info = findCity(last);
        if (info) {
          const qs = new URLSearchParams();
          qs.set('lat', String(info.lat));
          qs.set('lng', String(info.lng));
          url += '?' + qs.toString();
        }
      }
    } catch {}
    api<{ deal: Deal | null }>(url)
      .then((res) => {
        if (active) setDeal(res.deal ?? null);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const pct = deal ? discountPercent(deal.product.priceCents, deal.product.discountPriceCents) : null;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ink px-6 text-center">
      <div className="mb-6"><Logo /></div>
      <p className="eyebrow mb-3">YOUR LOCAL DISCOVERY NETWORK</p>
      <h1 className="text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Find what you need. Right around you.</h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-text-muted sm:text-base">Discover local businesses, services, products and opportunities. Everything you're looking for, closer than you think.</p>

      {deal && (
        <div className="deal-buildup deal-glow mt-8 w-full max-w-sm overflow-hidden rounded-2xl border border-accent/40 bg-card text-left">
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-ink/60">
            {deal.product.imageUrl ? (
              <img src={deal.product.imageUrl} alt={deal.product.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center text-text-muted"><Tag size={32} /></div>
            )}
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              <Sparkles size={11} /> Deal of the day
            </span>
            {pct !== null && (
              <span className="absolute right-3 top-3 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-ink">-{pct}%</span>
            )}
          </div>
          <div className="p-4">
            <p className="font-semibold text-text-main">{deal.product.name}</p>
            <p className="text-xs text-text-muted">{deal.store.name} · {deal.store.city}</p>
            <div className="mt-2 flex items-center gap-2">
              {deal.product.priceCents !== null && deal.product.discountPriceCents !== null && deal.product.priceCents > deal.product.discountPriceCents && (
                <span className="text-xs text-text-muted line-through">{formatMoney(deal.product.priceCents)}</span>
              )}
              {deal.product.discountPriceCents !== null && (
                <span className="text-lg font-bold text-mint">{formatMoney(deal.product.discountPriceCents)}</span>
              )}
            </div>
            <button type="button" onClick={() => navigate(`/business/${deal.store.slug}`)} className="btn-primary mt-3 w-full">
              Shop this deal
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={() => navigate('/stores')} className="btn-primary btn-lg">
          <Store size={18} /> Find stores
        </button>
        <button type="button" onClick={() => navigate('/discounts')} className="btn-secondary btn-lg">
          <Tag size={18} /> Find discounts
        </button>
      </div>
    </div>
  );
}
