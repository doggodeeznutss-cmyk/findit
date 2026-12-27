import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BarChart3, Building2, CheckCircle2, Clock, Eye, Globe, Heart, ImagePlus, Mail, MapPin, MessageSquare,
  MousePointerClick, Pencil, Phone, Plus, ShieldCheck, Star, Trash2, Upload, X,
} from 'lucide-react';
import { ALL_CITIES, CATEGORY_SEEDS, PRICE_RANGES, PROVINCES } from '../shared/catalog';
import { CityOptionGroups } from '../components/CityOptions';
import { api, ApiError, errorMessage } from '../lib/api';
import type { Review, User } from '../lib/types';
import { DAY_NAMES, formatDate, formatDateTime, priceLabel } from '../lib/format';
import { useAuth, useToast } from '../context/AppContext';
import { Avatar, CoverImage, EmptyState, Notice, PageLoader, Spinner, StarPicker, Stars, StatusPill } from '../components/ui';

type OwnerBusiness = {
  id: string; name: string; slug: string; description: string; category: { slug: string; name: string; icon: string; color: string };
  city: string; suburb: string | null; address: string | null; coverImage: string | null; logoUrl: string | null; priceRange: number;
  verified: boolean; isDemo: boolean; featured: boolean; status: string; rejectionReason: string | null; viewCount: number;
  createdAt: string; updatedAt: string; rating: { average: number | null; count: number };
  stats: { favourites: number; contactClicks: number; websiteClicks: number; directionClicks: number };
};
type OwnerReview = Review & { business: { name: string; slug: string } };
type OwnerClaim = { id: string; status: string; evidence: string; createdAt: string; adminNotes: string | null; business: { name: string; slug: string } };

function OwnerGate({ next }: { next: string }) {
  const { loading } = useAuth();
  if (loading) return <PageLoader />;
  return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint"><Building2 size={25} /></span>
        <p className="eyebrow mb-2 justify-center">For business owners</p>
        <h1 className="text-2xl font-bold text-white">Sign in to manage your business</h1>
        <p className="mt-3 text-sm leading-relaxed text-text-muted">Use your free FindIt account to submit a listing, update your details, upload photos and respond to reviews. Business tools are separate from FindIt Premium.</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link to={`/login?next=${encodeURIComponent(next)}`} className="btn-primary">Sign in</Link>
          <Link to={`/register?next=${encodeURIComponent(next)}`} className="btn-secondary">Create free account</Link>
        </div>
      </div>
    </div>
  );
}

function OwnerHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="eyebrow mb-3"><Building2 size={13} /> Business dashboard</p>
        <h1 className="text-3xl font-bold text-white sm:text-[34px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-muted">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function OwnerDashboard() {
  const { user, loading } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<{ businesses: OwnerBusiness[]; recentReviews: OwnerReview[]; claims: OwnerClaim[] } | null>(null);
  const [error, setError] = useState('');
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [responseBody, setResponseBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ businesses: OwnerBusiness[]; recentReviews: OwnerReview[]; claims: OwnerClaim[] }>('/api/owner/dashboard');
      setData(res);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => { if (user) void load(); }, [user, load]);

  if (loading) return <PageLoader />;
  if (!user) return <OwnerGate next="/owner" />;

  const respond = async (reviewId: string) => {
    setSubmitting(true);
    try {
      const res = await api<{ review: Review }>(`/api/reviews/${reviewId}/respond`, { method: 'POST', body: { body: responseBody } });
      setData((prev) => prev ? { ...prev, recentReviews: prev.recentReviews.map((r) => (r.id === reviewId ? { ...r, ...res.review } : r)) } : prev);
      setRespondingId(null);
      setResponseBody('');
      push('Response published on the listing.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (error) return <div className="container-x py-10"><EmptyState tone="error" title="Business dashboard could not load" action={<button className="btn-secondary" onClick={() => void load()}>Try again</button>}>{error}</EmptyState></div>;
  if (!data) return <div className="container-x py-8"><PageLoader label="Loading your listings" /></div>;

  const totals = data.businesses.reduce((acc, b) => ({ views: acc.views + b.viewCount, favourites: acc.favourites + b.stats.favourites, contacts: acc.contacts + b.stats.contactClicks, websites: acc.websites + b.stats.websiteClicks, directions: acc.directions + b.stats.directionClicks }), { views: 0, favourites: 0, contacts: 0, websites: 0, directions: 0 });
  const approvedCount = data.businesses.filter((b) => b.status === 'approved').length;

  return (
    <div className="container-x py-8 sm:py-10">
      <OwnerHeader
        title="Your business dashboard"
        description="Manage your listings, see how people find you and reply to customer reviews."
        action={<><Link to="/owner/new" className="btn-primary"><Plus size={15} /> Add a business</Link><Link to="/dashboard" className="btn-secondary">My account</Link></>}
      />

      {data.businesses.length === 0 ? (
        <EmptyState icon={<Building2 size={22} />} title="You haven't listed a business yet" action={<Link to="/owner/new" className="btn-primary">List your business <ArrowRight size={15} /></Link>}>
          Add your business details, hours, services and photos. An administrator reviews every new listing before it appears in public search.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Listings', value: `${approvedCount} live / ${data.businesses.length} total`, Icon: Building2 },
              { label: 'Profile views', value: String(totals.views), Icon: Eye },
              { label: 'Saves by users', value: String(totals.favourites), Icon: Heart },
              { label: 'Contact + website clicks', value: String(totals.contacts + totals.websites), Icon: MousePointerClick },
            ].map(({ label, value, Icon }) => (
              <div key={label} className="card p-5">
                <div className="flex items-center justify-between"><p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-text-muted">{label}</p><Icon size={16} className="text-lavender" /></div>
                <p className="mt-2 font-display text-xl font-bold text-white sm:text-2xl">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-7 space-y-5">
            {data.businesses.map((b) => (
              <article key={b.id} className="card overflow-hidden">
                <div className="flex flex-col sm:flex-row">
                  <div className="relative h-44 w-full shrink-0 sm:h-auto sm:w-56">
                    <CoverImage src={b.coverImage} alt={`${b.name} cover`} icon={b.category.icon} label={b.category.name} className="h-full w-full" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent sm:bg-gradient-to-r" />
                  </div>
                  <div className="min-w-0 flex-1 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: b.category.color }}>{b.category.name}</span>
                          <StatusPill status={b.status} />
                          {b.verified && <span className="badge-mint"><ShieldCheck size={10} /> Verified</span>}
                          {b.featured && <span className="badge-purple">Featured</span>}
                        </div>
                        <h2 className="text-xl font-bold text-white">{b.name}</h2>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted"><span className="inline-flex items-center gap-1"><MapPin size={12} className="text-mint" /> {[b.suburb, b.city].filter(Boolean).join(', ')}</span><span>{priceLabel(b.priceRange)}</span><span>Updated {formatDate(b.updatedAt)}</span></p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/owner/${b.id}/edit`} className="btn-secondary btn-sm"><Pencil size={13} /> Edit listing</Link>
                        <Link to={`/business/${b.slug}`} className="btn-secondary btn-sm"><Eye size={13} /> {b.status === 'approved' ? 'View public page' : 'Preview'}</Link>
                      </div>
                    </div>

                    {b.status === 'pending' && <Notice tone="warn" className="mt-3">This listing is waiting for administrator approval. Only you and admins can see it right now.</Notice>}
                    {b.status === 'rejected' && <Notice tone="error" className="mt-3"><strong className="font-semibold">Changes requested:</strong> {b.rejectionReason || 'Please review the listing and resubmit.'} Edit the listing to resubmit it.</Notice>}
                    {b.status === 'suspended' && <Notice tone="error" className="mt-3"><strong className="font-semibold">Listing suspended.</strong> {b.rejectionReason || 'Contact support for more information.'}</Notice>}

                    <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
                      {[
                        { label: 'Views', value: b.viewCount, Icon: Eye }, { label: 'Saves', value: b.stats.favourites, Icon: Heart },
                        { label: 'Contacts', value: b.stats.contactClicks, Icon: Phone }, { label: 'Website', value: b.stats.websiteClicks, Icon: Globe },
                        { label: 'Directions', value: b.stats.directionClicks, Icon: MapPin }, { label: 'Reviews', value: b.rating.count, Icon: Star },
                      ].map(({ label, value, Icon }) => (
                        <div key={label} className="rounded-lg border border-line/70 bg-ink/35 px-3 py-2.5">
                          <span className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted"><Icon size={11} /> {label}</span>
                          <span className="mt-1 block font-display text-lg font-bold text-white">{value}</span>
                        </div>
                      ))}
                    </div>
                    {b.rating.average !== null && b.rating.count > 0 && (
                      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-muted"><Stars value={b.rating.average} size={13} /><strong className="text-text-main">{b.rating.average.toFixed(1)}</strong> average from {b.rating.count} review{b.rating.count === 1 ? '' : 's'}</p>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {data.claims.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-4 text-xl font-bold text-white">Ownership claims</h2>
          <div className="space-y-3">
            {data.claims.map((claim) => (
              <div key={claim.id} className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-semibold text-white">{claim.business.name}</p><p className="mt-0.5 text-xs text-text-muted">Submitted {formatDate(claim.createdAt)}</p></div>
                  <StatusPill status={claim.status} />
                </div>
                <p className="mt-3 rounded-lg border border-line bg-ink/35 px-3 py-2 text-xs text-text-muted">“{claim.evidence}”</p>
                {claim.adminNotes && <Notice tone={claim.status === 'rejected' ? 'warn' : 'info'} className="mt-3"><strong className="font-semibold">Note from the reviewer:</strong> {claim.adminNotes}</Notice>}
                {claim.status === 'approved' && <p className="mt-3 text-xs text-mint">Ownership verified. {data.businesses.some((b) => b.slug === claim.business.slug) ? 'The listing now appears in your dashboard. If it was an example listing, edit it with your real details and photos so it can be reviewed.' : 'It will appear in your dashboard shortly.'}</p>}
                {claim.status === 'approved' && data.businesses.some((b) => b.slug === claim.business.slug) && (
                  <Link to={`/owner/${data.businesses.find((b) => b.slug === claim.business.slug)?.id}/edit`} className="btn-secondary btn-sm mt-3"><Pencil size={13} /> Edit listing</Link>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div><h2 className="text-xl font-bold text-white">Recent customer reviews</h2><p className="mt-1 text-xs text-text-muted">Respond publicly to feedback on your listings.</p></div>
        </div>
        {data.recentReviews.length === 0 ? (
          <div className="card p-7 text-center text-sm text-text-muted">No customer reviews yet. Once your approved listings receive reviews, you can respond to them here.</div>
        ) : (
          <div className="space-y-4">
            {data.recentReviews.map((review) => (
              <article key={review.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={review.author.name} color={review.author.color} />
                    <div>
                      <p className="text-sm font-semibold text-white">{review.author.name} <span className="ml-1 font-normal text-text-muted">on</span> <Link to={`/business/${review.business.slug}`} className="text-lavender hover:underline">{review.business.name}</Link></p>
                      <div className="mt-0.5 flex items-center gap-2"><Stars value={review.rating} size={12} /><span className="text-[11px] text-text-muted">{formatDate(review.createdAt)}</span></div>
                    </div>
                  </div>
                  {!review.ownerResponse && (
                    <button type="button" onClick={() => { setRespondingId(respondingId === review.id ? null : review.id); setResponseBody(''); }} className="btn-secondary btn-sm"><MessageSquare size={13} /> Respond</button>
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-text-muted">{review.body}</p>
                {review.ownerResponse ? (
                  <div className="mt-3 rounded-xl border border-mint/20 bg-mint/[0.05] p-3.5">
                    <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-mint">Your public response {review.ownerResponseAt ? `· ${formatDate(review.ownerResponseAt)}` : ''}</p>
                    <p className="text-sm leading-relaxed text-text-main/90">{review.ownerResponse}</p>
                  </div>
                ) : respondingId === review.id ? (
                  <div className="mt-3 rounded-xl border border-line bg-ink/40 p-3.5">
                    <label htmlFor={`owner-response-${review.id}`} className="label">Public response</label>
                    <textarea id={`owner-response-${review.id}`} className="input min-h-[84px] resize-y" value={responseBody} onChange={(e) => setResponseBody(e.target.value)} minLength={5} maxLength={1000} placeholder="Thank the customer or explain how you helped." />
                    <div className="mt-2 flex justify-end gap-2"><button type="button" className="btn-ghost btn-sm" onClick={() => setRespondingId(null)}>Cancel</button><button type="button" className="btn-primary btn-sm" disabled={submitting || responseBody.trim().length < 5} onClick={() => void respond(review.id)}>{submitting ? <Spinner size={13} /> : null} Publish response</button></div>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="mt-8 rounded-2xl border border-line bg-panel/60 p-5 text-xs leading-relaxed text-text-muted">
        <strong className="font-semibold text-text-main">About listing statistics.</strong> Views count profile opens; contact, website and directions count button clicks. They do not identify individual visitors. Featured status is reviewed by the FindIt team. Paid business plans are not live yet and are kept separate from FindIt Premium user subscriptions.
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Listing form
// ---------------------------------------------------------------------------

type HourDraft = { dayOfWeek: number; openTime: string; closeTime: string; closed: boolean };

const DEFAULT_HOURS: HourDraft[] = [1, 2, 3, 4, 5, 6, 0].map((day) => ({
  dayOfWeek: day,
  openTime: day === 0 ? '' : day === 6 ? '09:00' : '08:00',
  closeTime: day === 0 ? '' : day === 6 ? '13:00' : '17:00',
  closed: day === 0,
}));

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export function OwnerFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user, loading } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [loadingExisting, setLoadingExisting] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [province, setProvince] = useState('Gauteng');
  const [city, setCity] = useState('Benoni');
  const [suburb, setSuburb] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [website, setWebsite] = useState('');
  const [instagram, setInstagram] = useState('');
  const [facebook, setFacebook] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [priceRange, setPriceRange] = useState('2');
  const [hours, setHours] = useState<HourDraft[]>(DEFAULT_HOURS);
  const [servicesText, setServicesText] = useState('');
  const [productsText, setProductsText] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [existingLogo, setExistingLogo] = useState<string | null>(null);
  const [existingImages, setExistingImages] = useState<{ id: string; url: string; alt: string | null }[]>([]);
  const [existingStatus, setExistingStatus] = useState<string>('');
  const [existingRejection, setExistingRejection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState<{ id: string; slug: string } | null>(null);

  useEffect(() => {
    if (user && !editing && !email) setEmail(user.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, editing]);

  useEffect(() => {
    if (!editing || !user || !id) return;
    setLoadingExisting(true);
    api<{ business: any }>(`/api/owner/businesses/${id}`)
      .then(({ business: b }) => {
        setName(b.name); setCategory(b.category); setDescription(b.description); setAddress(b.address || ''); setProvince(b.province);
        setCity(b.city); setSuburb(b.suburb || ''); setPostalCode(b.postalCode || ''); setPhone(b.phone || ''); setEmail(b.email || '');
        setWebsite(b.website || ''); setInstagram(b.instagram || ''); setFacebook(b.facebook || ''); setWhatsapp(b.whatsapp || '');
        setPriceRange(String(b.priceRange)); setExistingLogo(b.logoUrl); setExistingImages(b.images || []); setExistingStatus(b.status); setExistingRejection(b.rejectionReason);
        const map = new Map<number, HourDraft>();
        (b.hours || []).forEach((h: any) => map.set(h.dayOfWeek, { dayOfWeek: h.dayOfWeek, openTime: h.openTime || '', closeTime: h.closeTime || '', closed: Boolean(h.closed) }));
        setHours([1, 2, 3, 4, 5, 6, 0].map((d) => map.get(d) ?? { dayOfWeek: d, openTime: '08:00', closeTime: '17:00', closed: d === 0 }));
        setServicesText((b.services || []).join('\n'));
        setProductsText((b.products || []).map((p: any) => {
          const price = p.priceCents != null ? String(p.priceCents / 100) : '';
          const discount = p.discountPriceCents != null ? String(p.discountPriceCents / 100) : '';
          const extras = [price, discount, p.imageUrl || '', p.sourceUrl || ''];
          while (extras.length && !extras[extras.length - 1]) extras.pop();
          return [p.name, p.description || '', ...extras].join(' | ');
        }).join('\n'));
        setLoadError('');
      })
      .catch((err) => setLoadError(errorMessage(err)))
      .finally(() => setLoadingExisting(false));
  }, [editing, id, user]);

  if (loading) return <PageLoader />;
  if (!user) return <OwnerGate next={editing && id ? `/owner/${id}/edit` : '/owner/new'} />;
  if (loadingExisting) return <PageLoader label="Loading listing" />;
  if (loadError) return <div className="container-x py-12"><EmptyState tone="error" title="Listing could not be loaded" action={<Link to="/owner" className="btn-primary">Back to dashboard</Link>}>{loadError}</EmptyState></div>;

  if (success) {
    return (
      <div className="container-x py-14">
        <div className="card mx-auto max-w-xl p-8 text-center">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint"><CheckCircle2 size={27} /></span>
          <p className="eyebrow mb-2 justify-center">Submitted</p>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Your listing is waiting for approval.</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">An administrator will review your business information, photos and hours. It becomes publicly visible only after approval. You can track the status in your business dashboard.</p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row"><Link to="/owner" className="btn-primary">Go to business dashboard <ArrowRight size={15} /></Link><Link to={`/business/${success.slug}`} className="btn-secondary">Preview listing</Link></div>
        </div>
      </div>
    );
  }

  const handleCityChange = (value: string) => {
    setCity(value);
    const found = ALL_CITIES.find((c) => c.name === value);
    if (found) setProvince(found.province);
  };

  const updateHour = (day: number, patch: Partial<HourDraft>) => setHours((prev) => prev.map((h) => (h.dayOfWeek === day ? { ...h, ...patch } : h)));

  const onLogoChange = (file: File | null) => {
    if (!file) { setLogoFile(null); return; }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { setFormError('Logo must be a JPG, PNG, WebP or GIF image.'); return; }
    if (file.size > MAX_IMAGE_BYTES) { setFormError('Logo must be 3 MB or smaller.'); return; }
    setFormError(''); setLogoFile(file);
  };
  const onImagesChange = (files: FileList | null) => {
    const list = Array.from(files || []);
    if (!list.length) { setImageFiles([]); return; }
    if (list.length + existingImages.length > 6) { setFormError('A listing can have up to 6 gallery photos including the cover. Remove an existing photo first.'); return; }
    for (const file of list) {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { setFormError('Photos must be JPG, PNG, WebP or GIF images.'); return; }
      if (file.size > MAX_IMAGE_BYTES) { setFormError('Each photo must be 3 MB or smaller.'); return; }
    }
    setFormError(''); setImageFiles(list);
  };

  const removeExistingImage = async (imageId: string) => {
    if (!id) return;
    if (!window.confirm('Remove this photo? The listing will go back to pending review.')) return;
    try {
      await api(`/api/owner/businesses/${id}/images/${imageId}`, { method: 'DELETE' });
      setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
      setExistingStatus('pending');
      push('Photo removed. Listing sent for review.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const services = servicesText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!services.length) { setFormError('Add at least one service offered, one per line.'); return; }
    const toCents = (raw: string): number | null | 'invalid' => {
      if (!raw) return null;
      const cleaned = raw.replace(/[Rr\s]/g, '').replace(',', '.');
      if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return 'invalid';
      return Math.round(Number(cleaned) * 100);
    };
    const products = productsText.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const [productName = '', description = '', priceRaw = '', discountRaw = '', imageRaw = '', sourceRaw = ''] = line.split('|').map((part) => part.trim());
      return { name: productName, description, priceCents: toCents(priceRaw), discountPriceCents: toCents(discountRaw), imageUrl: imageRaw, sourceUrl: sourceRaw };
    }).filter((p) => p.name);
    for (const p of products) {
      if (p.priceCents === 'invalid' || p.discountPriceCents === 'invalid') { setFormError(`Check the price for “${p.name}”. Use rand, for example 129 or 129.50.`); return; }
      if (p.discountPriceCents !== null && p.priceCents === null) { setFormError(`Add a normal price before a discount price for “${p.name}”.`); return; }
      if (p.discountPriceCents !== null && p.priceCents !== null && p.discountPriceCents >= p.priceCents) { setFormError(`The discount price for “${p.name}” must be lower than the normal price.`); return; }
    }
    for (const h of hours) {
      if (!h.closed && (!h.openTime || !h.closeTime)) { setFormError(`Add opening and closing times for ${DAY_NAMES[h.dayOfWeek]}.`); return; }
      if (!h.closed && h.openTime === h.closeTime) { setFormError(`Opening and closing times for ${DAY_NAMES[h.dayOfWeek]} cannot be the same.`); return; }
    }
    const fd = new FormData();
    fd.append('name', name); fd.append('category', category); fd.append('description', description); fd.append('address', address);
    fd.append('province', province); fd.append('city', city); fd.append('suburb', suburb); fd.append('postal_code', postalCode);
    fd.append('phone', phone); fd.append('email', email); fd.append('website', website); fd.append('instagram', instagram);
    fd.append('facebook', facebook); fd.append('whatsapp', whatsapp); fd.append('price_range', priceRange);
    fd.append('hours', JSON.stringify(hours)); fd.append('services', JSON.stringify(services)); fd.append('products', JSON.stringify(products));
    if (logoFile) fd.append('logo', logoFile);
    imageFiles.forEach((file) => fd.append('images', file));
    setSaving(true);
    try {
      if (editing && id) {
        await api(`/api/owner/businesses/${id}`, { method: 'PATCH', body: fd });
        push('Listing updated and sent for administrator review.');
        navigate('/owner');
      } else {
        const res = await api<{ id: string; slug: string; status: string }>('/api/owner/businesses', { method: 'POST', body: fd });
        setSuccess({ id: res.id, slug: res.slug });
      }
    } catch (err) {
      if (err instanceof ApiError) setFormError(err.message + (err.fields ? ` ${Object.values(err.fields).filter((v, i, a) => a.indexOf(v) === i).join(' ')}` : ''));
      else setFormError(errorMessage(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-x py-8 sm:py-10">
      <OwnerHeader
        title={editing ? 'Edit listing' : 'List your business'}
        description={editing ? 'Update your details, hours, services and photos. Changes are checked by an administrator before going live.' : 'Tell locals what you offer. Your listing is reviewed by an administrator before it becomes public.'}
        action={<Link to="/owner" className="btn-secondary"><ArrowLeft size={15} /> Back to dashboard</Link>}
      />

      {editing && (
        <Notice tone="warn" className="mb-5">
          <strong className="font-semibold">Review step:</strong> saving changes sends this listing back to “Pending review”. It will be hidden from public search until an administrator approves the update.
          {existingRejection ? ` Previous reviewer note: ${existingRejection}` : ''}
        </Notice>
      )}
      {formError && <Notice tone="error" className="mb-5">{formError}</Notice>}

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">Business basics</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="label" htmlFor="biz-name">Business name *</label><input id="biz-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Northmead Bike Workshop" minLength={2} maxLength={100} required /></div>
              <div><label className="label" htmlFor="biz-category">Category *</label><select id="biz-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)} required><option value="">Choose a category</option>{CATEGORY_SEEDS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
              <div><span className="label">Price range *</span><div className="grid grid-cols-3 gap-2">{[1, 2, 3].map((n) => <button key={n} type="button" onClick={() => setPriceRange(String(n))} className={`rounded-xl border px-2 py-3 text-center transition ${priceRange === String(n) ? 'border-accent/60 bg-accent/15' : 'border-line bg-ink/50 hover:border-accent/40'}`}><span className="block font-mono text-xs font-bold text-lavender">{priceLabel(n)}</span><span className="mt-0.5 block text-[10px] text-text-muted">{PRICE_RANGES[n - 1].description}</span></button>)}</div></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="biz-description">Description *</label><textarea id="biz-description" className="input min-h-[130px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does your business do? What makes it useful to locals? Mention your specialties and what customers can expect." minLength={30} maxLength={3000} required /><p className="mt-1.5 text-[11px] text-text-muted">At least 30 characters. Be clear and accurate.</p></div>
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">Location and contact</h2>
            <p className="mt-1 text-xs text-text-muted">Your map position is approximated from your city and suburb. Add a precise address so customers can find you.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="label" htmlFor="biz-address">Physical address *</label><input id="biz-address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street number, street name, building" minLength={5} maxLength={200} required /></div>
              <div><label className="label" htmlFor="biz-city">City *</label><select id="biz-city" className="input" value={city} onChange={(e) => handleCityChange(e.target.value)} required><CityOptionGroups suffixProvince /></select></div>
              <div><label className="label" htmlFor="biz-suburb">Suburb *</label><input id="biz-suburb" className="input" value={suburb} onChange={(e) => setSuburb(e.target.value)} placeholder="e.g. Northmead" maxLength={80} required /></div>
              <div><label className="label" htmlFor="biz-province">Province *</label><select id="biz-province" className="input" value={province} onChange={(e) => setProvince(e.target.value)} required>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div><label className="label" htmlFor="biz-postal">Postal code</label><input id="biz-postal" className="input" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Optional" maxLength={10} /></div>
              <div><label className="label" htmlFor="biz-phone">Contact number *</label><input id="biz-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+27 11 000 0000" minLength={7} maxLength={30} required /></div>
              <div><label className="label" htmlFor="biz-email">Email address *</label><input id="biz-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hello@yourbusiness.co.za" maxLength={160} required /></div>
              <div><label className="label" htmlFor="biz-website">Website</label><input id="biz-website" className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourbusiness.co.za" maxLength={300} /></div>
              <div><label className="label" htmlFor="biz-instagram">Instagram</label><input id="biz-instagram" className="input" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="instagram.com/yourbusiness" maxLength={300} /></div>
              <div><label className="label" htmlFor="biz-facebook">Facebook</label><input id="biz-facebook" className="input" value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="facebook.com/yourbusiness" maxLength={300} /></div>
              <div><label className="label" htmlFor="biz-whatsapp">WhatsApp link</label><input id="biz-whatsapp" className="input" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="wa.me/27820000000" maxLength={300} /></div>
            </div>
            <p className="mt-3 text-[11px] text-text-muted">Only add contact details and social links that are publicly provided for customers.</p>
          </section>

          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">Opening hours</h2>
            <p className="mt-1 text-xs text-text-muted">Times use South African Standard Time. Uncheck “Open” if you are closed that day.</p>
            <div className="mt-5 space-y-2.5">
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const h = hours.find((x) => x.dayOfWeek === day) as HourDraft;
                return (
                  <div key={day} className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl border border-line/80 bg-ink/35 px-3.5 py-3 sm:grid-cols-[110px_1fr_1fr_auto]">
                    <span className="text-sm font-medium text-text-main">{DAY_NAMES[day]}</span>
                    <label className="col-span-2 flex items-center gap-2 text-xs text-text-muted sm:col-span-1"><input type="checkbox" className="h-4 w-4 accent-[#A855F7]" checked={!h.closed} onChange={(e) => updateHour(day, { closed: !e.target.checked, openTime: e.target.checked && !h.openTime ? '08:00' : h.openTime, closeTime: e.target.checked && !h.closeTime ? '17:00' : h.closeTime })} /> Open this day</label>
                    <div className="col-start-2 flex items-center gap-2 sm:col-start-auto">
                      <label className="sr-only" htmlFor={`open-${day}`}>Opening time {DAY_NAMES[day]}</label>
                      <input id={`open-${day}`} type="time" className="input input-sm w-[112px] py-1.5 disabled:opacity-40" value={h.openTime} disabled={h.closed} onChange={(e) => updateHour(day, { openTime: e.target.value })} />
                      <span className="text-xs text-text-muted">to</span>
                      <label className="sr-only" htmlFor={`close-${day}`}>Closing time {DAY_NAMES[day]}</label>
                      <input id={`close-${day}`} type="time" className="input input-sm w-[112px] py-1.5 disabled:opacity-40" value={h.closeTime} disabled={h.closed} onChange={(e) => updateHour(day, { closeTime: e.target.value })} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">Services and products</h2>
            <div className="mt-5 grid gap-4">
              <div>
                <label className="label" htmlFor="biz-services">Services offered * <span className="normal-case tracking-normal text-text-muted/70">(one per line)</span></label>
                <textarea id="biz-services" className="input min-h-[120px] resize-y" value={servicesText} onChange={(e) => setServicesText(e.target.value)} placeholder={'Oil change and minor service\nBrake repairs\nBattery testing'} required />
                <p className="mt-1.5 text-[11px] text-text-muted">At least one service. Up to 20. These help people find you in search.</p>
              </div>
              <div>
                <label className="label" htmlFor="biz-products">Products and discounts <span className="normal-case tracking-normal text-text-muted/70">(optional, one per line as Name | Description | Price (R) | Discount price (R) | Image URL | Source URL)</span></label>
                <textarea id="biz-products" className="input min-h-[96px] resize-y" value={productsText} onChange={(e) => setProductsText(e.target.value)} placeholder={'Phone screen protector | Tempered glass for popular models | 199 | 149 | https://example.com/screen-protector.jpg\nBike tune-up voucher | Includes gear adjustment and safety check'} />
                <p className="mt-1.5 text-[11px] text-text-muted">Prices are in rand. Leave the price empty to show “Price on request”. A discount price needs a normal price. Products show in a separate “Products &amp; discounts” menu on your listing.</p>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-bold text-white">Logo and photos</h2>
            <p className="mt-1 text-xs text-text-muted">JPG, PNG, WebP or GIF. Up to 3 MB per image. Use your own photos that you have the right to publish.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="biz-logo">Business logo</label>
                {(existingLogo || logoFile) && (
                  <div className="mb-3 flex items-center gap-3 rounded-xl border border-line bg-ink/35 p-3">
                    <img src={logoFile ? URL.createObjectURL(logoFile) : existingLogo as string} alt="Logo preview" className="h-14 w-14 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-text-main">{logoFile ? logoFile.name : 'Current logo'}</p><p className="text-[10px] text-text-muted">{logoFile ? `${Math.round(logoFile.size / 1024)} KB` : 'Upload a new file to replace it'}</p></div>
                    {logoFile && <button type="button" onClick={() => setLogoFile(null)} className="rounded-lg p-1.5 text-text-muted hover:bg-white/5 hover:text-white" aria-label="Remove selected logo"><X size={14} /></button>}
                  </div>
                )}
                <input id="biz-logo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => onLogoChange(e.target.files?.[0] || null)} className="block w-full cursor-pointer rounded-xl border border-dashed border-line bg-ink/35 p-3 text-xs text-text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-accent/15 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-lavender" />
              </div>
              <div>
                <label className="label" htmlFor="biz-images">Gallery photos {editing ? <span className="normal-case tracking-normal text-text-muted/70">(up to 6 total)</span> : <span className="normal-case tracking-normal text-text-muted/70">(the first photo becomes your cover)</span>}</label>
                <input id="biz-images" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(e) => onImagesChange(e.target.files)} className="block w-full cursor-pointer rounded-xl border border-dashed border-line bg-ink/35 p-3 text-xs text-text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-accent/15 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-lavender" />
                {imageFiles.length > 0 && <ul className="mt-2 space-y-1">{imageFiles.map((f, i) => <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-[11px] text-text-muted"><span className="truncate"><ImagePlus size={11} className="mr-1 inline" /> {f.name}</span><span>{Math.round(f.size / 1024)} KB</span></li>)}</ul>}
              </div>
            </div>
            {existingImages.length > 0 && (
              <div className="mt-5">
                <p className="label">Current gallery</p>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {existingImages.map((img) => (
                    <div key={img.id} className="group relative aspect-square overflow-hidden rounded-xl border border-line">
                      <img src={img.url} alt={img.alt || 'Listing photo'} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      <button type="button" onClick={() => void removeExistingImage(img.id)} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-lg bg-ink/85 text-red-300 opacity-100 backdrop-blur transition hover:bg-red-500 hover:text-white sm:opacity-0 sm:group-hover:opacity-100" aria-label="Remove photo" title="Remove photo"><Trash2 size={13} /></button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-text-muted">Removing a photo takes effect immediately and sends the listing back to pending review.</p>
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <h2 className="text-base font-bold text-white">{editing ? 'Save changes' : 'Ready to submit?'}</h2>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">Check that your contact details, hours and services are accurate. Administrators review every listing for quality and safety.</p>
            <button type="submit" className="btn-primary mt-4 w-full" disabled={saving}>{saving ? <Spinner /> : <Upload size={15} />} {editing ? 'Save and send for review' : 'Submit for approval'}</button>
            <Link to="/owner" className="btn-ghost mt-2 w-full">Cancel</Link>
          </div>
          <div className="rounded-2xl border border-line bg-panel/60 p-5">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-mint">What happens next</h3>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-text-muted">
              {['An administrator checks your listing.', 'Approved listings appear in search, categories and the directory.', 'You can edit details, add photos and respond to reviews from your dashboard.', 'Edits to a live listing are reviewed again before going public.'].map((step, i) => (
                <li key={step} className="flex items-start gap-2.5"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-accent/15 font-mono text-[9px] font-bold text-lavender">{i + 1}</span>{step}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4 text-[11px] leading-relaxed text-amber-100/80">
            Listings are free during launch. Paid business plans and featured placements are not live yet and will stay separate from FindIt Premium user plans.
          </div>
        </aside>
      </form>
    </div>
  );
}
