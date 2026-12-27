import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, Building2, Check, Clock, ExternalLink, Facebook, Flag, Globe, Heart, Instagram,
  Info, Mail, MapPin, MessageCircle, Navigation, Pencil, Phone, ShieldCheck, Star, Tag, X,
} from 'lucide-react';
import { api, ApiError, errorMessage } from '../lib/api';
import type { BusinessDetail, MapPoint, Review } from '../lib/types';
import { DAY_NAMES, dayOrderMondayFirst, formatDate, priceLabel, timeAgo } from '../lib/format';
import { useAuth, useToast } from '../context/AppContext';
import { BusinessCard } from '../components/BusinessCard';
import { MapView } from '../components/MapView';
import { Avatar, CoverImage, EmptyState, ListingBadges, Modal, Notice, PageLoader, Spinner, StarPicker, Stars } from '../components/ui';
import { OpenStatus } from '../components/BusinessCard';

type ReportTarget = { type: 'business' | 'review'; id: string; label: string };

const REPORT_REASONS = ['Incorrect information', 'Spam or scam', 'Offensive content', 'Fake review', 'Business has closed', 'Other'];

function formatCents(cents: number) {
  return `R${(cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export default function BusinessPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const [business, setBusiness] = useState<BusinessDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [responseBody, setResponseBody] = useState('');
  const [responseSubmitting, setResponseSubmitting] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimEvidence, setClaimEvidence] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'details' | 'products'>('details');
  const [discountOnly, setDiscountOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ business: BusinessDetail }>(`/api/businesses/${slug}`);
      setBusiness(res.business);
      setSaved(res.business.favourited);
      document.title = `${res.business.name} — FindIt`;
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { void load(); return () => { document.title = "FindIt — Whatever you're looking for, FindIt."; }; }, [load]);
  useEffect(() => { setDetailTab('details'); setDiscountOnly(false); }, [slug]);

  const loginLink = `/login?next=${encodeURIComponent(`/business/${slug}`)}`;

  const track = (type: 'contact' | 'website' | 'directions') => {
    void api(`/api/businesses/${slug}/events`, { method: 'POST', body: { type } }).catch(() => undefined);
  };

  const toggleSave = async () => {
    if (!business) return;
    if (!user) { navigate(loginLink); return; }
    setSaving(true);
    try {
      if (saved) {
        await api(`/api/favourites/${business.id}`, { method: 'DELETE' });
        setSaved(false);
        push('Removed from your favourites.', 'info');
      } else {
        await api(`/api/favourites/${business.id}`, { method: 'POST' });
        setSaved(true);
        push('Saved to your favourites.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FAVOURITE_LIMIT') setUpgradeOpen(true);
      else push(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setReviewSubmitting(true);
    try {
      const res = await api<{ review: Review }>(`/api/businesses/${business.slug}/reviews`, { method: 'POST', body: { rating: reviewRating, body: reviewBody } });
      setBusiness((prev) => {
        if (!prev) return prev;
        const reviews = [res.review, ...prev.reviews];
        const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        return { ...prev, reviews, rating: { average, count: reviews.length, isExample: false } };
      });
      setReviewBody('');
      setReviewRating(5);
      push('Your review is live.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const submitResponse = async (reviewId: string) => {
    setResponseSubmitting(true);
    try {
      const res = await api<{ review: Review }>(`/api/reviews/${reviewId}/respond`, { method: 'POST', body: { body: responseBody } });
      setBusiness((prev) => prev ? { ...prev, reviews: prev.reviews.map((r) => (r.id === reviewId ? res.review : r)) } : prev);
      setRespondingId(null);
      setResponseBody('');
      push('Your response was published.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setResponseSubmitting(false);
    }
  };

  const submitClaim = async (e: FormEvent) => {
    e.preventDefault();
    setClaimSubmitting(true);
    try {
      await api(`/api/businesses/${slug}/claim`, { method: 'POST', body: { evidence: claimEvidence } });
      setBusiness((prev) => prev ? { ...prev, pendingClaim: true } : prev);
      setClaimOpen(false);
      setClaimEvidence('');
      push('Ownership claim submitted for review.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setClaimSubmitting(false);
    }
  };

  const submitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportSubmitting(true);
    try {
      await api('/api/reports', { method: 'POST', body: { targetType: reportTarget.type, targetId: reportTarget.id, reason: reportReason, details: reportDetails } });
      setReportTarget(null);
      setReportDetails('');
      setReportReason(REPORT_REASONS[0]);
      push('Report sent to the moderation team.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  const openReport = (target: ReportTarget) => {
    if (!user) { navigate(loginLink); return; }
    setReportTarget(target);
  };

  const todaySast = new Date(Date.now() + 2 * 3_600_000).getUTCDay();
  const reviewStats = useMemo(() => {
    const reviews = business?.reviews ?? [];
    const counts = [0, 0, 0, 0, 0];
    reviews.forEach((r) => { counts[r.rating - 1] += 1; });
    return counts;
  }, [business?.reviews]);
  const myReview = business?.reviews.find((r) => false);
  const hasOwnerResponsePending = (r: Review) => Boolean(business?.isOwner && !r.ownerResponse);
  void myReview;

  if (loading) return <PageLoader label="Loading listing" />;
  if (error || !business) {
    return (
      <div className="container-x py-16">
        <EmptyState tone="error" title="We couldn't load this listing" action={<><Link to="/businesses" className="btn-primary">Browse businesses</Link><button className="btn-secondary" onClick={() => void load()}>Try again</button></>}>
          {error || 'The listing may have been removed or is awaiting approval.'}
        </EmptyState>
      </div>
    );
  }

  const b = business;
  const canContact = !b.isDemo && Boolean(b.phone || b.email);
  const contactHref = b.phone ? `tel:${b.phone.replace(/\s+/g, '')}` : b.email ? `mailto:${b.email}` : undefined;
  const canWebsite = !b.isDemo && Boolean(b.website);
  const canDirections = !b.isDemo && (b.lat !== null && b.lng !== null ? true : Boolean(b.address));
  const directionsUrl = b.lat !== null && b.lng !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([b.address, b.city].filter(Boolean).join(', '))}`;
  const mapPoints: MapPoint[] = b.lat !== null && b.lng !== null ? [{ id: b.id, name: b.name, slug: b.slug, lat: b.lat, lng: b.lng, category: b.category.name, color: b.category.color, isDemo: b.isDemo }] : [];
  const socials = [
    { label: 'Instagram', href: b.instagram, Icon: Instagram },
    { label: 'Facebook', href: b.facebook, Icon: Facebook },
    { label: 'WhatsApp', href: b.whatsapp, Icon: MessageCircle },
  ].filter((s) => Boolean(s.href));
  const discountedProducts = b.products.filter((p) => p.discountPriceCents !== null && p.priceCents !== null && p.discountPriceCents < p.priceCents);
  const menuProducts = discountOnly ? discountedProducts : b.products;

  return (
    <div>
      <div className="container-x pt-5">
        <Link to="/businesses" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition hover:text-lavender"><ArrowLeft size={14} /> All businesses</Link>
      </div>

      {b.status !== 'approved' && (
        <div className="container-x mt-4">
          <Notice tone={b.status === 'rejected' || b.status === 'suspended' ? 'error' : 'warn'}>
            <strong className="font-semibold">This listing is {b.status === 'pending' ? 'waiting for approval' : b.status}.</strong>{' '}
            {b.status === 'pending' ? 'Only you can see it right now. It becomes public after an administrator approves it.' : ''}
            {b.rejectionReason ? ` Reason: ${b.rejectionReason}` : ''}
          </Notice>
        </div>
      )}

      <div className="container-x mt-5">
        <div className="relative h-56 overflow-hidden rounded-2xl border border-white/[0.07] sm:h-72 lg:h-80">
          <CoverImage src={b.coverImage} alt={`${b.name} cover`} icon={b.category.icon} label={b.category.name} className="h-full w-full" eager />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-transparent" />
          <div className="absolute left-4 top-4 flex flex-wrap gap-1.5 sm:left-5 sm:top-5">
            <ListingBadges isDemo={b.isDemo} verified={b.verified} featured={b.featured} />
            {b.isOwner && <span className="badge-purple"><Pencil size={10} /> Your listing</span>}
          </div>
        </div>

        <div className="relative z-10 -mt-14 px-1 sm:-mt-16">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-end gap-4">
              <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-panel bg-gradient-to-br from-accent to-accent-deep shadow-glow sm:h-24 sm:w-24">
                {b.logoUrl ? <img src={b.logoUrl} alt={`${b.name} logo`} loading="lazy" className="h-full w-full object-cover" /> : <span className="font-display text-3xl font-bold text-white">{b.name.charAt(0)}</span>}
              </div>
              <div className="min-w-0 pb-1">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em]" style={{ color: b.category.color }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: b.category.color }} /> {b.category.name}
                </span>
                <h1 className="text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl">{b.name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-muted">
                  <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-mint" /> {[b.suburb, b.city, b.province].filter(Boolean).join(', ')}</span>
                  {b.rating.average !== null && b.rating.count > 0 && (
                    <span className="inline-flex items-center gap-1.5"><Star size={13} className="fill-amber-400 text-amber-400" /><strong className="text-text-main">{b.rating.average.toFixed(1)}</strong> ({b.rating.count}) {b.rating.isExample ? <em className="font-mono text-[9px] not-italic uppercase tracking-wider text-amber-300/80">Example rating</em> : null}</span>
                  )}
                  <OpenStatus isOpenNow={b.isOpenNow} />
                  <span className="font-mono text-[10px] uppercase tracking-wider text-lavender">{priceLabel(b.priceRange)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {b.isOwner && <Link to={`/owner/${b.id}/edit`} className="btn-secondary"><Pencil size={15} /> Manage listing</Link>}
              <button type="button" onClick={() => void toggleSave()} disabled={saving} className={`btn ${saved ? 'border border-accent/50 bg-accent/15 text-lavender' : 'btn-secondary'}`}>
                {saving ? <Spinner size={15} /> : <Heart size={15} className={saved ? 'fill-lavender' : ''} />} {saved ? 'Saved' : 'Save to Favourites'}
              </button>
              <button type="button" onClick={() => openReport({ type: 'business', id: b.id, label: b.name })} className="btn-ghost px-3 py-2.5 text-xs"><Flag size={14} /> Report Listing</button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-x grid gap-7 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_350px]">
        <div className="min-w-0 space-y-6">
          {b.isDemo && (
            <Notice tone="warn">
              <strong className="font-semibold">Example listing.</strong> This is demonstration data, not a real business. The name, address, photos, rating and reviews are illustrative and contact buttons are disabled. You can claim it to replace these details with your real business.
            </Notice>
          )}

          {b.products.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-panel/70 p-1.5" role="tablist" aria-label="Business sections">
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'details'}
                onClick={() => setDetailTab('details')}
                className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${detailTab === 'details' ? 'bg-accent/20 text-white' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}
              >
                Listing details
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'products'}
                onClick={() => setDetailTab('products')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${detailTab === 'products' ? 'bg-accent/20 text-white' : 'text-text-muted hover:bg-white/5 hover:text-white'}`}
              >
                <Tag size={14} /> Products &amp; discounts
                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${detailTab === 'products' ? 'bg-mint text-ink' : 'bg-white/[0.07] text-text-muted'}`}>{b.products.length}</span>
              </button>
            </div>
          )}

          {detailTab === 'details' ? (
            <>
          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">About {b.name}</h2>
            <p className="mt-4 whitespace-pre-line text-sm leading-7 text-text-muted sm:text-[15px]">{b.description}</p>
            {b.address && (
              <p className="mt-5 flex items-start gap-2 border-t border-line pt-5 text-sm text-text-muted"><MapPin size={16} className="mt-0.5 shrink-0 text-mint" /><span>{[b.address, b.suburb, b.city].filter(Boolean).join(', ')}{b.postalCode ? `, ${b.postalCode}` : ''}{b.isDemo ? <em className="ml-1 font-mono text-[10px] not-italic uppercase tracking-wider text-amber-300/80">(example address)</em> : null}</span></p>
            )}
            {!b.isDemo && b.sourceUrl && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-ink/35 px-3.5 py-3 text-[11px] leading-relaxed text-text-muted">
                <ExternalLink size={14} className="mt-0.5 shrink-0 text-lavender" />
                <span>
                  Public source:{' '}
                  <a href={b.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-medium text-lavender underline decoration-lavender/40 underline-offset-2 hover:text-white">
                    {b.sourceLabel || 'View source page'}
                  </a>
                  . Check the source page for the name, address, phone and hours used in this listing.
                </span>
              </p>
            )}
            {!b.isDemo && b.autoCollected && (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-ink/35 px-3.5 py-3 text-[11px] leading-relaxed text-text-muted">
                <ExternalLink size={14} className="mt-0.5 shrink-0 text-mint" />
                <span>
                  This listing was collected automatically from {b.sourceLabel || 'a public source'}{b.lastSyncedAt ? ` and last checked on ${formatDate(b.lastSyncedAt)}` : ''}. Details can change. If you own this business, claim the listing to correct or add details.
                </span>
              </p>
            )}
            {!b.isDemo && !b.hasOwner && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-ink/35 px-3.5 py-3 text-[11px] leading-relaxed text-text-muted">
                <Info size={14} className="mt-0.5 shrink-0 text-lavender" />
                <span>This listing uses publicly available business details and has not been claimed by its owner yet. Confirm hours, prices and services directly with the business.</span>
              </p>
            )}
          </section>

          {b.services.length > 0 && (
            <section className="card p-5 sm:p-7">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">Services offered</h2>
                <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">{String(b.services.length).padStart(2, '0')} services</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {b.services.map((service) => (
                  <div key={service.id} className="flex items-start gap-2.5 rounded-xl border border-line/80 bg-ink/35 px-3.5 py-3 text-sm text-text-main">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-mint/10 text-mint"><Check size={12} /></span>
                    {service.name}
                  </div>
                ))}
              </div>
            </section>
          )}

          {b.images.length > 0 && (
            <section className="card p-5 sm:p-7">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">Photos</h2>
                {b.isDemo && <span className="badge-amber">Example photos</span>}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {b.images.slice(0, 6).map((image) => (
                  <button key={image.id} type="button" onClick={() => setLightbox(image.url)} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line">
                    <CoverImage src={image.url} alt={image.alt || `${b.name} photo`} className="h-full w-full transition duration-500 group-hover:scale-105" icon={b.category.icon} />
                    <span className="absolute inset-0 bg-ink/0 transition group-hover:bg-ink/20" />
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="card p-5 sm:p-7" id="reviews">
            <div className="flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Customer reviews</h2>
                {b.rating.average !== null && b.rating.count > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2.5">
                    <span className="font-display text-3xl font-bold text-white">{b.rating.average.toFixed(1)}</span>
                    <div>
                      <Stars value={b.rating.average} size={15} />
                      <p className="mt-0.5 text-[11px] text-text-muted">{b.rating.count} review{b.rating.count === 1 ? '' : 's'} · {b.rating.isExample ? 'Example rating from illustrative reviews' : 'From FindIt users'}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-text-muted">No reviews yet. Be the first to share your experience.</p>
                )}
              </div>
              {b.reviews.length > 0 && (
                <div className="w-full max-w-[210px] space-y-1.5">
                  {[5, 4, 3, 2, 1].map((stars) => {
                    const count = reviewStats[stars - 1] ?? 0;
                    const pct = b.reviews.length ? Math.round((count / b.reviews.length) * 100) : 0;
                    return (
                      <div key={stars} className="flex items-center gap-2 font-mono text-[10px] text-text-muted">
                        <span className="w-3">{stars}</span><Star size={9} className="fill-amber-400 text-amber-400" />
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></span>
                        <span className="w-3 text-right">{count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {b.isDemo ? (
              <Notice tone="info" className="mt-6">Example listings are illustrations and cannot receive new reviews. Reviews shown above are clearly marked examples.</Notice>
            ) : b.isOwner ? (
              <Notice tone="info" className="mt-6">You manage this listing. You can respond to reviews, but you cannot review your own business.</Notice>
            ) : !user ? (
              <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-line bg-ink/35 p-4 sm:flex-row sm:items-center">
                <p className="text-sm text-text-muted">Share your experience with {b.name}.</p>
                <Link to={loginLink} className="btn-secondary btn-sm">Sign in to write a review</Link>
              </div>
            ) : (
              <form onSubmit={submitReview} className="mt-6 rounded-xl border border-line bg-ink/35 p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-white">Write a review</h3>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <StarPicker value={reviewRating} onChange={setReviewRating} disabled={reviewSubmitting} />
                  <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">{reviewRating} / 5</span>
                </div>
                <label htmlFor="review-body" className="sr-only">Your review</label>
                <textarea id="review-body" className="input mt-3 min-h-[96px] resize-y" value={reviewBody} onChange={(e) => setReviewBody(e.target.value)} placeholder="What was it like? Share helpful details for other locals." minLength={10} maxLength={1500} required disabled={reviewSubmitting} />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-text-muted">One review per person. Reviews are public and may be moderated.</span>
                  <button type="submit" className="btn-primary" disabled={reviewSubmitting || reviewBody.trim().length < 10}>{reviewSubmitting ? <Spinner /> : null} Publish review</button>
                </div>
              </form>
            )}

            <div className="mt-7 space-y-5">
              {b.reviews.map((review) => (
                <article key={review.id} className="border-b border-line/70 pb-5 last:border-b-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={review.author.name} color={review.author.color} />
                      <div>
                        <p className="text-sm font-semibold text-text-main">{review.author.name} {review.isExample && <span className="badge-amber ml-1">Example review</span>}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2"><Stars value={review.rating} size={12} /><span className="text-[11px] text-text-muted">{formatDate(review.createdAt)}</span></div>
                      </div>
                    </div>
                    {!review.isExample && !b.isDemo && (
                      <div className="flex items-center gap-1">
                        {hasOwnerResponsePending(review) && (
                          <button type="button" onClick={() => { setRespondingId(respondingId === review.id ? null : review.id); setResponseBody(''); }} className="btn-ghost btn-sm px-2 text-[11px]">Respond</button>
                        )}
                        {!b.isOwner && <button type="button" onClick={() => openReport({ type: 'review', id: review.id, label: `${b.name} review` })} className="rounded-lg p-1.5 text-text-muted hover:bg-white/5 hover:text-red-300" aria-label="Report review" title="Report this review"><Flag size={13} /></button>}
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-text-muted">{review.body}</p>
                  {review.ownerResponse && (
                    <div className="mt-3 rounded-xl border border-mint/20 bg-mint/[0.05] p-3.5">
                      <p className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-mint"><BadgeCheck size={12} /> Response from the owner {review.ownerResponseAt ? `· ${formatDate(review.ownerResponseAt)}` : ''}</p>
                      <p className="text-sm leading-relaxed text-text-main/90">{review.ownerResponse}</p>
                    </div>
                  )}
                  {respondingId === review.id && (
                    <div className="mt-3 rounded-xl border border-line bg-ink/40 p-3.5">
                      <label htmlFor={`response-${review.id}`} className="label">Your public response</label>
                      <textarea id={`response-${review.id}`} className="input min-h-[80px] resize-y" value={responseBody} onChange={(e) => setResponseBody(e.target.value)} maxLength={1000} minLength={5} placeholder="Thank the reviewer or explain how you resolved the issue." />
                      <div className="mt-2 flex justify-end gap-2">
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setRespondingId(null)}>Cancel</button>
                        <button type="button" className="btn-primary btn-sm" disabled={responseSubmitting || responseBody.trim().length < 5} onClick={() => void submitResponse(review.id)}>{responseSubmitting ? <Spinner size={13} /> : null} Publish response</button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
              {b.reviews.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-text-muted">No reviews yet.</p>}
            </div>
          </section>
            </>
          ) : (
            <section className="card p-5 sm:p-7" id="products" role="tabpanel" aria-label="Products and discounts">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="eyebrow mb-1.5">Menu</p>
                  <h2 className="text-xl font-bold text-white">Products &amp; discounts</h2>
                  <p className="mt-1.5 text-xs text-text-muted">{b.products.length} item{b.products.length === 1 ? '' : 's'} · {discountedProducts.length} on discount</p>
                </div>
                {discountedProducts.length > 0 && (
                  <button type="button" onClick={() => setDiscountOnly((v) => !v)} className={`btn btn-sm ${discountOnly ? 'btn-primary' : 'btn-secondary'}`}>
                    <Tag size={13} /> {discountOnly ? 'Show all items' : `Show discounts only (${discountedProducts.length})`}
                  </button>
                )}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {menuProducts.map((product) => {
                  const hasDiscount = product.discountPriceCents !== null && product.priceCents !== null && product.discountPriceCents < product.priceCents;
                  const percent = hasDiscount && product.priceCents ? Math.round((1 - (product.discountPriceCents as number) / product.priceCents) * 100) : 0;
                  return (
                    <article key={product.id} className="group flex flex-col overflow-hidden rounded-2xl border border-line/80 bg-ink/35">
                      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-accent/25 via-ink to-mint/10">
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt={product.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                        ) : (
                          <span className="grid h-full place-items-center font-mono text-[10px] uppercase tracking-wider text-text-muted">No image</span>
                        )}
                        {hasDiscount && (
                          <span className="absolute left-3 top-3 rounded-full bg-mint px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink shadow-sm">Save {percent}%</span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-base font-semibold leading-snug text-white">{product.name}</h3>
                          <div className="shrink-0 text-right">
                            {product.priceCents !== null ? (
                              hasDiscount ? (
                                <>
                                  <span className="block font-display text-lg font-bold text-mint">{formatCents(product.discountPriceCents as number)}</span>
                                  <span className="block font-mono text-[11px] text-text-muted line-through">{formatCents(product.priceCents)}</span>
                                </>
                              ) : (
                                <span className="font-display text-base font-bold text-lavender">{formatCents(product.priceCents)}</span>
                              )
                            ) : (
                              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Price on request</span>
                            )}
                          </div>
                        </div>
                        {product.description && <p className="mt-2 text-xs leading-relaxed text-text-muted">{product.description}</p>}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {product.imageIllustrative && <span className="rounded-md border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-amber-200/90">Illustrative image</span>}
                          {product.autoCollected && <span className="rounded-md border border-mint/25 bg-mint/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-mint">Auto-collected{product.lastCheckedAt ? ` · checked ${formatDate(product.lastCheckedAt)}` : ''}</span>}
                          {product.sourceUrl && (
                            <a href={product.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[10px] font-medium text-lavender underline-offset-2 hover:text-white hover:underline">
                              <ExternalLink size={11} /> Source
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {menuProducts.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-text-muted">No discounted items right now.</p>}

              <p className="mt-5 flex items-start gap-2 rounded-xl border border-line bg-ink/35 px-3.5 py-3 text-[11px] leading-relaxed text-text-muted">
                <Info size={14} className="mt-0.5 shrink-0 text-lavender" />
                <span>
                  {b.products.some((p) => p.autoCollected)
                    ? 'Menu items, prices and discounts marked Auto-collected are read from the business’s public website pages and are updated automatically. Check the source link for the current price before you buy.'
                    : 'Menu items, prices and discounts come from public business pages and can change. Images are illustrative, not owner photos. Confirm the price with the business before you buy.'}
                  {b.products.some((p) => p.autoCollected) && b.products.some((p) => p.imageIllustrative) ? ' Items marked Illustrative image use example photos, not owner photos.' : ''}
                </span>
              </p>
            </section>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-base font-bold text-white">Contact business</h2>
            <div className="space-y-2.5">
              {canContact ? (
                <a href={contactHref} onClick={() => track('contact')} className="btn-primary w-full"><Phone size={15} /> Contact Business</a>
              ) : (
                <button type="button" disabled className="btn-primary w-full cursor-not-allowed opacity-40" title={b.isDemo ? 'Contact details are disabled for example listings' : 'No contact details provided'}><Phone size={15} /> Contact Business</button>
              )}
              {canWebsite ? (
                <a href={b.website as string} target="_blank" rel="noreferrer noopener" onClick={() => track('website')} className="btn-secondary w-full"><Globe size={15} /> Visit Website <ExternalLink size={13} className="text-text-muted" /></a>
              ) : (
                <button type="button" disabled className="btn-secondary w-full cursor-not-allowed opacity-40" title={b.isDemo ? 'Website is disabled for example listings' : 'No website provided'}><Globe size={15} /> Visit Website</button>
              )}
              {canDirections ? (
                <a href={directionsUrl} target="_blank" rel="noreferrer noopener" onClick={() => track('directions')} className="btn-secondary w-full"><Navigation size={15} /> Get Directions <ExternalLink size={13} className="text-text-muted" /></a>
              ) : (
                <button type="button" disabled className="btn-secondary w-full cursor-not-allowed opacity-40" title="Directions are disabled for example listings"><Navigation size={15} /> Get Directions</button>
              )}
            </div>
            {b.isDemo && <p className="mt-3 text-[11px] leading-relaxed text-text-muted">Example listing: contact and directions buttons are disabled so the sample data is not mistaken for a real business.</p>}

            <div className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
              {b.phone && <p className="flex items-center gap-2.5 text-text-muted"><Phone size={14} className="shrink-0 text-mint" /><span className="break-all text-text-main">{b.phone}</span></p>}
              {b.email && <p className="flex items-center gap-2.5 text-text-muted"><Mail size={14} className="shrink-0 text-mint" /><a href={`mailto:${b.email}`} className="break-all text-text-main hover:text-lavender">{b.email}</a></p>}
              {b.website && <p className="flex items-center gap-2.5 text-text-muted"><Globe size={14} className="shrink-0 text-mint" /><a href={b.website} target="_blank" rel="noreferrer noopener" className="break-all text-text-main hover:text-lavender">{b.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></p>}
              {socials.map(({ label, href, Icon }) => (
                <p key={label} className="flex items-center gap-2.5 text-text-muted"><Icon size={14} className="shrink-0 text-mint" /><a href={href as string} target="_blank" rel="noreferrer noopener" className="break-all text-text-main hover:text-lavender">{label}</a></p>
              ))}
              {!b.phone && !b.email && !b.website && socials.length === 0 && <p className="text-sm text-text-muted">No contact details have been provided.</p>}
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Opening hours</h2>
              {b.isDemo ? <span className="badge-amber">Example hours</span> : null}
            </div>
            <OpenStatus isOpenNow={b.isOpenNow} className="mb-3" />
            {b.hours.length === 0 ? (
              <p className="text-sm leading-relaxed text-text-muted">Opening hours are not listed. Contact the business to confirm its hours.</p>
            ) : (
              <dl className="space-y-2 text-sm">
                {dayOrderMondayFirst().map((day) => {
                  const entry = b.hours.find((h) => h.dayOfWeek === day);
                  const isToday = day === todaySast;
                  return (
                    <div key={day} className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 ${isToday ? 'bg-accent/10 text-text-main' : 'text-text-muted'}`}>
                      <dt className={isToday ? 'font-semibold text-lavender' : ''}>{DAY_NAMES[day]}</dt>
                      <dd className="font-mono text-[11px]">{!entry || entry.closed ? 'Closed' : `${entry.openTime} – ${entry.closeTime}`}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </section>

          {(b.lat !== null || b.address) && (
            <section className="card p-5">
              <h2 className="mb-3 text-base font-bold text-white">Location</h2>
              {mapPoints.length > 0 && <MapView points={mapPoints} height={200} single />}
              {b.address && <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-text-muted"><MapPin size={15} className="mt-0.5 shrink-0 text-mint" /> {[b.address, b.suburb, b.city, b.province].filter(Boolean).join(', ')}{b.postalCode ? `, ${b.postalCode}` : ''}</p>}
              <p className="mt-2 font-mono text-[9px] uppercase tracking-wider text-text-muted/70">Map position is approximate to the area.</p>
            </section>
          )}

          <section className="card p-5">
            {b.hasOwner ? (
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint"><ShieldCheck size={19} /></span>
                <div>
                  <h2 className="text-sm font-semibold text-white">Managed listing</h2>
                  <p className="mt-1 text-xs leading-relaxed text-text-muted">This listing is managed by its verified owner on FindIt.</p>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-lavender"><Building2 size={19} /></span>
                  <div>
                    <h2 className="text-sm font-semibold text-white">Is this your business?</h2>
                    <p className="mt-1 text-xs leading-relaxed text-text-muted">Claim this listing to manage details, photos and reviews. An administrator verifies every claim.</p>
                  </div>
                </div>
                {b.pendingClaim ? (
                  <Notice tone="info" className="mt-4">Your ownership claim is waiting for review.</Notice>
                ) : (
                  <button type="button" onClick={() => { if (!user) navigate(loginLink); else setClaimOpen(true); }} className="btn-secondary mt-4 w-full">Claim this listing</button>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>

      {b.similar.length > 0 && (
        <section className="border-t border-white/[0.06] bg-panel/40 py-12">
          <div className="container-x">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="eyebrow mb-2">Keep exploring</p>
                <h2 className="text-2xl font-bold text-white">Similar nearby</h2>
              </div>
              <Link to={`/search?category=${b.category.slug}&location=${encodeURIComponent(b.city)}`} className="btn-secondary btn-sm hidden sm:inline-flex">More in {b.category.name} <ArrowUpRight size={14} /></Link>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {b.similar.map((item) => <BusinessCard key={item.id} business={{ ...item, ratingAvg: item.ratingAvg ?? null, ratingCount: item.ratingCount ?? 0 }} />)}
            </div>
          </div>
        </section>
      )}

      <Modal open={claimOpen} onClose={() => setClaimOpen(false)} title="Claim this listing">
        <form onSubmit={submitClaim} className="space-y-4">
          {b.isDemo && <Notice tone="warn">This is an example listing. If your claim is approved, the example reviews and photos are removed and the listing goes back to review. You then add your real details and photos before it goes live.</Notice>}
          <div>
            <label className="label" htmlFor="claim-evidence">How can we verify ownership?</label>
            <textarea id="claim-evidence" className="input min-h-[120px] resize-y" value={claimEvidence} onChange={(e) => setClaimEvidence(e.target.value)} placeholder="Share a business registration number, official email domain, trading licence reference or another way we can verify you." minLength={10} maxLength={1000} required />
            <p className="mt-1.5 text-[11px] leading-relaxed text-text-muted">Do not share passwords or sensitive documents here. An administrator may contact you for proof.</p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setClaimOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={claimSubmitting || claimEvidence.trim().length < 10}>{claimSubmitting ? <Spinner /> : null} Submit claim</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title="Report listing" size="sm">
        <form onSubmit={submitReport} className="space-y-4">
          <p className="text-sm text-text-muted">You are reporting: <strong className="text-text-main">{reportTarget?.label}</strong></p>
          <div>
            <label className="label" htmlFor="report-reason">Reason</label>
            <select id="report-reason" className="input input-sm" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              {REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="report-details">Details (optional)</label>
            <textarea id="report-details" className="input min-h-[90px] resize-y" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} maxLength={1000} placeholder="Tell our moderators what is wrong." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setReportTarget(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={reportSubmitting}>{reportSubmitting ? <Spinner /> : <Flag size={15} />} Send report</button>
          </div>
        </form>
      </Modal>

      <Modal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} title="Favourite limit reached" size="sm">
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-accent/30 bg-accent/15 text-lavender"><Heart size={22} /></div>
          <h3 className="text-lg font-bold text-white">You've saved 5 favourites</h3>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">Free accounts can save up to 5 favourites. Upgrade to FindIt Premium to save as many local spots as you like.</p>
          <div className="mt-5 flex flex-col gap-2">
            <Link to="/pricing" className="btn-primary" onClick={() => setUpgradeOpen(false)}>Upgrade to Premium</Link>
            <button type="button" className="btn-secondary" onClick={() => setUpgradeOpen(false)}>Not now</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(lightbox)} onClose={() => setLightbox(null)} title={`${b.name} photo`} size="lg">
        {lightbox && <img src={lightbox} alt={`${b.name} photo`} className="max-h-[65vh] w-full rounded-xl object-contain" />}
        {b.isDemo && <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-amber-300/80">Example photo · not the real business</p>}
      </Modal>
    </div>
  );
}
