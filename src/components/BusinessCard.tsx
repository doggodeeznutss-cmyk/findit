import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, MapPin, Star } from 'lucide-react';
import type { BusinessCard as BusinessCardType } from '../lib/types';
import { priceLabel } from '../lib/format';
import { CoverImage, ListingBadges, Stars } from './ui';

export function BusinessCard({
  business, layout = 'grid', footerSlot, hideDescription = false,
}: {
  business: BusinessCardType;
  layout?: 'grid' | 'list';
  footerSlot?: ReactNode;
  hideDescription?: boolean;
}) {
  const href = `/business/${business.slug}`;
  const rating = business.ratingAvg;
  const ratingCount = business.ratingCount ?? 0;
  const location = [business.suburb, business.city].filter(Boolean).join(', ');

  const image = (wrapperClass: string) => (
    <div className={`relative shrink-0 overflow-hidden ${wrapperClass}`}>
      <CoverImage src={business.coverImage} alt={`${business.name} cover`} icon={business.category.icon} label={business.category.name} className="h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/65 via-transparent to-transparent" />
      <div className="absolute left-3 top-3 flex max-w-[85%] flex-wrap gap-1.5">
        <ListingBadges isDemo={business.isDemo} verified={business.verified} featured={business.featured} />
      </div>
      <span className="absolute bottom-3 right-3 rounded-lg border border-white/10 bg-ink/80 px-2 py-1 font-mono text-[10px] font-bold tracking-wider text-lavender backdrop-blur">
        {priceLabel(business.priceRange)}
      </span>
    </div>
  );

  const ratingBlock = rating !== null && ratingCount > 0 ? (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
      <span className="inline-flex items-center gap-1.5 font-semibold text-text-main">
        <Star size={13} className="fill-amber-400 text-amber-400" />
        {(rating ?? 0).toFixed(1)}
      </span>
      <Stars value={rating ?? 0} size={12} />
      <span>({ratingCount})</span>
      {business.isDemo && <span className="font-mono text-[9px] uppercase tracking-wider text-amber-300/80">Example rating</span>}
    </div>
  ) : (
    <span className="text-xs text-text-muted">No reviews yet</span>
  );

  const openBlock = business.isOpenNow !== null && business.isOpenNow !== undefined ? (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider ${business.isOpenNow ? 'text-mint' : 'text-red-300'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${business.isOpenNow ? 'bg-mint shadow-[0_0_6px_#00E5C3]' : 'bg-red-400'}`} />
      {business.isOpenNow ? 'Open now' : 'Closed now'}
    </span>
  ) : null;

  if (layout === 'list') {
    return (
      <article className="card-hover group flex flex-col overflow-hidden sm:flex-row">
        <Link to={href} className="block sm:w-60 lg:w-64" aria-label={`View ${business.name}`} tabIndex={-1}>
          {image('h-48 w-full sm:h-full sm:min-h-[212px]')}
        </Link>
        <div className="flex min-w-0 flex-1 flex-col p-5">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: business.category.color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: business.category.color }} />
              {business.category.name}
            </span>
            {openBlock}
          </div>
          <Link to={href} className="group/title">
            <h3 className="text-lg font-bold leading-snug text-text-main transition group-hover/title:text-lavender sm:text-xl">{business.name}</h3>
          </Link>
          {!hideDescription && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-muted">{business.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-mint" /> {location}</span>
            {business.distanceKm !== null && business.distanceKm !== undefined && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-lavender">{business.distanceKm < 1 ? '< 1 km' : `${business.distanceKm.toFixed(1)} km`} away</span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4">
            {ratingBlock}
            <div className="flex items-center gap-2">
              {footerSlot}
              <Link to={href} className="inline-flex items-center gap-1 text-xs font-semibold text-lavender transition group-hover:text-white">
                View profile <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="card-hover group flex h-full flex-col overflow-hidden">
      <Link to={href} aria-label={`View ${business.name}`} tabIndex={-1} className="block">
        {image('h-44 w-full')}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: business.category.color }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: business.category.color }} />
            {business.category.name}
          </span>
          {openBlock}
        </div>
        <Link to={href} className="group/title">
          <h3 className="text-[17px] font-bold leading-snug text-text-main transition group-hover/title:text-lavender">{business.name}</h3>
        </Link>
        {!hideDescription && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-muted">{business.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
          <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-mint" /> {location}</span>
          {business.distanceKm !== null && business.distanceKm !== undefined && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-lavender">{business.distanceKm < 1 ? '< 1 km' : `${business.distanceKm.toFixed(1)} km`}</span>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/70 pt-4 [margin-top:auto]">
          <div className="pt-0">{ratingBlock}</div>
          <div className="flex items-center gap-2">
            {footerSlot}
            <Link to={href} className="inline-flex items-center gap-1 text-xs font-semibold text-lavender transition group-hover:text-white">
              View <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export function BusinessRowSkeleton() {
  return (
    <div className="card flex flex-col overflow-hidden sm:flex-row">
      <div className="h-48 w-full animate-pulse bg-white/[0.05] sm:w-60" />
      <div className="flex-1 space-y-3 p-5">
        <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
        <div className="h-6 w-2/3 animate-pulse rounded bg-white/[0.06]" />
        <div className="h-4 w-full animate-pulse rounded bg-white/[0.05]" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.05]" />
        <div className="flex gap-3 pt-2">
          <div className="h-3 w-20 animate-pulse rounded bg-white/[0.05]" />
          <div className="h-3 w-28 animate-pulse rounded bg-white/[0.05]" />
        </div>
      </div>
    </div>
  );
}

export function OpenStatus({ isOpenNow, className = '' }: { isOpenNow: boolean | null; className?: string }) {
  if (isOpenNow === null) return <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted ${className}`}><Clock size={12} /> Hours not listed</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${isOpenNow ? 'text-mint' : 'text-red-300'} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${isOpenNow ? 'bg-mint shadow-[0_0_6px_#00E5C3]' : 'bg-red-400'}`} />
      {isOpenNow ? 'Open now' : 'Closed now'}
    </span>
  );
}