import { CATEGORY_SEEDS } from '../shared/catalog';

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-ZA', opts);
}

export function formatDateTime(iso: string | null | undefined): string {
  return formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function priceLabel(range: number): string {
  return ['', 'R', 'RR', 'RRR'][range] ?? 'RR';
}

export function formatMoney(cents: number): string {
  return `R${(cents / 100).toFixed(2)}`;
}

export function discountPercent(priceCents: number | null, discountPriceCents: number | null): number | null {
  if (priceCents === null || discountPriceCents === null || priceCents <= 0 || discountPriceCents >= priceCents) return null;
  return Math.round((1 - discountPriceCents / priceCents) * 100);
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayOrderMondayFirst(): number[] {
  return [1, 2, 3, 4, 5, 6, 0];
}

export function avatarsColor(seed: string): string {
  const colors = ['#A855F7', '#00E5C3', '#F472B6', '#38BDF8', '#FBBF24', '#34D399'];
  let hash = 0;
  for (const c of seed) hash = (hash * 31 + c.charCodeAt(0)) % 997;
  return colors[hash % colors.length];
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function categoryIconName(slug: string): string {
  return CATEGORY_SEEDS.find((c) => c.slug === slug)?.icon ?? 'Sparkles';
}

export function daysUntil(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

export function capFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function compactNumber(n: number): string {
  return new Intl.NumberFormat('en-ZA', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function validHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : null;
}

export function formatDistanceKm(km: number): string {
  return km < 1 ? '< 1 km' : `${km.toFixed(1)} km`;
}

export function fallbackNotice(fallback: { town: string; radiusKm: number | null; categoryName?: string | null; scope?: 'nearby' | 'province' | 'country'; province?: string | null; closest?: { distanceKm: number; town: string } | null }): string {
  const what = fallback.categoryName ? `${fallback.categoryName} listings` : 'stores';
  const missing = fallback.categoryName ? `No ${what} in ${fallback.town} yet.` : `No stores are listed in ${fallback.town} yet.`;
  const closest = fallback.closest && fallback.closest.town !== fallback.town
    ? ` The closest is ${formatDistanceKm(fallback.closest.distanceKm)} away in ${fallback.closest.town}.`
    : '';
  if (fallback.scope === 'province' && fallback.province) {
    return `${missing}${closest} Showing the closest ${what} in ${fallback.province}.`;
  }
  if (fallback.scope === 'country') {
    return `${missing}${closest} Showing the closest ${what} in South Africa.`;
  }
  return `${missing}${closest} Showing ${what} within ${fallback.radiusKm} km.`;
}

export function statusLabel(status: string): string {
  return ({ open: 'Open', answered: 'Answered', resolved: 'Resolved', closed: 'Closed', pending: 'Pending review', approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended' } as Record<string, string>)[status] ?? capFirst(status);
}