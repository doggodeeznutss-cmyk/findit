import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, LockKeyhole, MapPin, MessageCircle, MessageCircleQuestion,
  Plus, Send, ShieldCheck, Sparkles, XCircle,
} from 'lucide-react';
import { ALL_CITIES, CATEGORY_SEEDS } from '../shared/catalog';
import { CityOptionGroups } from '../components/CityOptions';
import { api, errorMessage, qs } from '../lib/api';
import type { RequestDetail, RequestSummary } from '../lib/types';
import { formatDate, formatDateTime, timeAgo } from '../lib/format';
import { useAuth, useToast } from '../context/AppContext';
import { Avatar, EmptyState, Modal, Notice, PageLoader, Spinner, StatusPill } from '../components/ui';

const REPORT_REASONS = ['Spam', 'Offensive content', 'Misleading information', 'Harassment', 'Other'];

function RequestGate({ next, title = 'Sign in to post a request' }: { next: string; title?: string }) {
  return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-accent/15 text-lavender"><MessageCircleQuestion size={25} /></span>
        <p className="eyebrow mb-2 justify-center">Request board</p>
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-text-muted">Create a free FindIt account to post requests and reply to other people. Reading the board is always open to everyone.</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row"><Link to={`/login?next=${encodeURIComponent(next)}`} className="btn-primary">Sign in</Link><Link to={`/register?next=${encodeURIComponent(next)}`} className="btn-secondary">Create free account</Link></div>
        <Link to="/requests" className="link mt-5 inline-block text-xs">Back to the request board</Link>
      </div>
    </div>
  );
}

export function RequestBoardPage() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<{ requests: RequestSummary[]; total: number; page: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const status = params.get('status') || 'open';
  const category = params.get('category') || '';
  const page = Math.max(1, Number(params.get('page') || 1) || 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<{ requests: RequestSummary[]; total: number; page: number; totalPages: number }>(`/api/requests${qs({ status, category, page, limit: 9 })}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, category, page]);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => {
      if (key !== 'page') next.delete('page');
      if (value) next.set(key, value); else next.delete(key);
    });
    setParams(next, { replace: true });
  };

  const tabs = [
    { value: 'open', label: 'Open requests' },
    { value: 'closed', label: 'Closed & resolved' },
    { value: 'all', label: 'All' },
  ];

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="absolute left-1/2 top-[-20rem] -z-10 h-[34rem] w-[56rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="container-x relative pb-12 pt-14 sm:pb-16 sm:pt-18">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow mb-4"><MessageCircleQuestion size={13} /> Request what you can't find</p>
              <h1 className="text-4xl font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-5xl">Can't find it? <span className="text-gradient">Ask the community.</span></h1>
              <p className="mt-4 text-sm leading-relaxed text-text-muted sm:text-base">Post the product, service or business you are looking for. Other locals and registered businesses can reply with recommendations.</p>
            </div>
            <Link to="/requests/new" className="btn-primary btn-lg shrink-0"><Plus size={17} /> Post a request</Link>
          </div>
        </div>
      </section>

      <section className="container-x py-8 sm:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-fit rounded-xl border border-line bg-panel/70 p-1">
            {tabs.map((tab) => (
              <button key={tab.value} type="button" onClick={() => update({ status: tab.value === 'open' ? '' : tab.value })} className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${status === tab.value ? 'bg-accent text-white shadow-glow-sm' : 'text-text-muted hover:text-white'}`}>{tab.label}</button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="request-category" className="sr-only">Filter by category</label>
            <select id="request-category" className="input input-sm w-auto" value={category} onChange={(e) => update({ category: e.target.value })}>
              <option value="">All categories</option>
              {CATEGORY_SEEDS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
        </div>

        {error ? <EmptyState tone="error" title="Request board could not load" action={<button className="btn-secondary" onClick={() => window.location.reload()}>Try again</button>}>{error}</EmptyState> : loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="card h-60 animate-pulse" />)}</div>
        ) : !data || data.requests.length === 0 ? (
          <EmptyState icon={<MessageCircleQuestion size={22} />} title={status === 'open' ? 'No open requests right now' : 'No requests match these filters'} action={<><Link to="/requests/new" className="btn-primary">Post a request <ArrowRight size={15} /></Link><button type="button" className="btn-secondary" onClick={() => setParams({}, { replace: true })}>Show all requests</button></>}>
            Looking for something specific? Be the first to ask the community.
          </EmptyState>
        ) : (
          <>
            <p className="mb-4 text-sm text-text-muted"><strong className="text-text-main">{data.total}</strong> request{data.total === 1 ? '' : 's'} · Page {data.page} of {data.totalPages}</p>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.requests.map((r) => (
                <article key={r.id} className="card-hover flex flex-col p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill status={r.status} />
                      {r.isExample && <span className="badge-amber">Example request</span>}
                    </div>
                    {r.category && <span className="font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: r.category.color }}>{r.category.name}</span>}
                  </div>
                  <Link to={`/requests/${r.id}`} className="group">
                    <h2 className="text-lg font-bold leading-snug text-white transition group-hover:text-lavender">{r.title}</h2>
                  </Link>
                  <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-text-muted">{r.description}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                    <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-mint" /> {[r.suburb, r.city].filter(Boolean).join(', ')}</span>
                    <span className="inline-flex items-center gap-1"><Clock size={12} /> {timeAgo(r.createdAt)}</span>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
                    <span className="flex min-w-0 items-center gap-2"><Avatar name={r.author.name} color={r.author.color} size="sm" /><span className="truncate text-xs text-text-muted">{r.author.name.split(' ')[0]}</span></span>
                    <Link to={`/requests/${r.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-lavender hover:text-white"><MessageCircle size={13} /> {r.responseCount} {r.responseCount === 1 ? 'reply' : 'replies'} <ArrowRight size={13} /></Link>
                  </div>
                </article>
              ))}
            </div>
            {data.totalPages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Request pages">
                <button type="button" className="btn-secondary btn-sm" disabled={data.page <= 1} onClick={() => update({ page: String(page - 1) })}><ChevronLeft size={14} /> Previous</button>
                <span className="px-3 font-mono text-xs text-text-muted">{data.page} / {data.totalPages}</span>
                <button type="button" className="btn-secondary btn-sm" disabled={data.page >= data.totalPages} onClick={() => update({ page: String(page + 1) })}>Next <ChevronRight size={14} /></button>
              </nav>
            )}
            <p className="mt-6 text-center text-xs text-text-muted">Posts marked <span className="badge-amber">Example request</span> are demonstration content, not real people asking.</p>
          </>
        )}
      </section>
    </div>
  );
}

export function RequestNewPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { push } = useToast();
  const [title, setTitle] = useState(params.get('title')?.slice(0, 120) || '');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(params.get('category') || '');
  const [city, setCity] = useState(ALL_CITIES.some((c) => c.name === params.get('city')) ? (params.get('city') as string) : (user?.city || 'Benoni'));
  const [suburb, setSuburb] = useState(user?.suburb || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageLoader />;
  if (!user) {
    const next = `/requests/new?${params.toString()}`;
    return <RequestGate next={next} />;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api<{ id: string }>('/api/requests', { method: 'POST', body: { title, description, category, city, suburb } });
      push('Your request is live on the board.');
      navigate(`/requests/${res.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-x py-8 sm:py-10">
      <Link to="/requests" className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition hover:text-lavender"><ArrowLeft size={14} /> Request board</Link>
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <p className="eyebrow mb-3"><MessageCircleQuestion size={13} /> New request</p>
          <h1 className="text-3xl font-bold text-white sm:text-4xl">What are you looking for?</h1>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">Be specific about what you need and where. Clear requests get better recommendations.</p>
          {error && <Notice tone="error" className="mt-5">{error}</Notice>}
          <form onSubmit={submit} className="card mt-6 space-y-5 p-5 sm:p-7">
            <div>
              <label className="label" htmlFor="req-title">Request title *</label>
              <input id="req-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. I'm looking for someone who repairs gaming laptops in Benoni." minLength={8} maxLength={120} required />
              <p className="mt-1.5 text-[11px] text-text-muted">8–120 characters. Start with what you need, not just “help”.</p>
            </div>
            <div>
              <label className="label" htmlFor="req-description">Details *</label>
              <textarea id="req-description" className="input min-h-[150px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the item, service or problem. Mention your budget range if relevant, timing, and anything you have already tried." minLength={20} maxLength={2000} required />
              <p className="mt-1.5 text-[11px] text-text-muted">At least 20 characters. Do not include ID numbers, passwords or private contact details.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="req-category">Category (optional)</label><select id="req-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Not sure / other</option>{CATEGORY_SEEDS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
              <div><label className="label" htmlFor="req-city">City *</label><select id="req-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} required><CityOptionGroups /></select></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="req-suburb">Suburb (optional)</label><input id="req-suburb" className="input" value={suburb} onChange={(e) => setSuburb(e.target.value)} placeholder="e.g. Northmead" maxLength={80} /></div>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end"><Link to="/requests" className="btn-secondary">Cancel</Link><button type="submit" className="btn-primary" disabled={submitting}>{submitting ? <Spinner /> : <Send size={15} />} Post request</button></div>
          </form>
        </div>
        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-mint">Good request checklist</h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-text-muted">
              {['Say exactly what you need, in plain words.', 'Add your city or suburb so replies are relevant.', 'Mention timing: urgent, this weekend, or flexible.', 'Keep personal details private. Arrange handovers in public places.'].map((tip) => <li key={tip} className="flex items-start gap-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-mint" /> {tip}</li>)}
            </ul>
          </div>
          <div className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck size={15} className="text-lavender" /> Spam protection</h2>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">Requests are public and moderated. You can post up to 5 per day, duplicate titles are blocked, and anyone can report a post or reply.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function RequestDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { push } = useToast();
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: 'request' | 'request_response'; id: string; label: string } | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ request: RequestDetail }>(`/api/requests/${id}`);
      setRequest(res.request);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const sendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    try {
      await api(`/api/requests/${id}/responses`, { method: 'POST', body: { body: reply } });
      setReply('');
      push('Your reply was posted.');
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (status: 'resolved' | 'closed' | 'open') => {
    setStatusBusy(true);
    try {
      await api(`/api/requests/${id}`, { method: 'PATCH', body: { status } });
      push(status === 'resolved' ? 'Request marked as resolved.' : status === 'closed' ? 'Request closed.' : 'Request reopened.', 'info');
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const openReport = (target: { type: 'request' | 'request_response'; id: string; label: string }) => {
    if (!user) { navigate(`/login?next=${encodeURIComponent(`/requests/${id}`)}`); return; }
    setReportTarget(target);
  };

  const submitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReporting(true);
    try {
      await api('/api/reports', { method: 'POST', body: { targetType: reportTarget.type, targetId: reportTarget.id, reason: reportReason, details: reportDetails } });
      setReportTarget(null);
      setReportDetails('');
      setReportReason(REPORT_REASONS[0]);
      push('Report sent to moderators.');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setReporting(false);
    }
  };

  if (loading) return <PageLoader label="Loading request" />;
  if (error || !request) {
    return <div className="container-x py-16"><EmptyState tone="error" title="This request could not be loaded" action={<Link to="/requests" className="btn-primary">Back to request board</Link>}>{error}</EmptyState></div>;
  }

  const r = request;
  const inactive = ['closed', 'resolved'].includes(r.status);
  const loginLink = `/login?next=${encodeURIComponent(`/requests/${id}`)}`;

  return (
    <div className="container-x py-8 sm:py-10">
      <Link to="/requests" className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition hover:text-lavender"><ArrowLeft size={14} /> Request board</Link>
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0">
          <article className="card p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill status={r.status} />
                {r.isExample && <span className="badge-amber">Example request</span>}
                {r.category && <span className="badge-purple"><Sparkles size={10} /> {r.category.name}</span>}
              </div>
              {!r.isOwner && <button type="button" onClick={() => openReport({ type: 'request', id: r.id, label: r.title })} className="btn-ghost btn-sm px-2 text-[11px]"><Flag size={12} /> Report</button>}
            </div>
            <h1 className="mt-4 text-2xl font-bold leading-tight text-white sm:text-3xl">{r.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-muted">
              <span className="inline-flex items-center gap-2"><Avatar name={r.author.name} color={r.author.color} size="sm" /> {r.author.name}</span>
              <span>Posted {formatDate(r.createdAt)}</span>
              <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-mint" /> {[r.suburb, r.city].filter(Boolean).join(', ')}</span>
            </div>
            {r.isExample && <Notice tone="warn" className="mt-5"><strong className="font-semibold">Example request.</strong> This post and its replies are demonstration content, not a real person asking. New replies are disabled.</Notice>}
            <p className="mt-5 whitespace-pre-line text-sm leading-7 text-text-muted sm:text-[15px]">{r.description}</p>
            {r.isOwner && (
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">Manage request:</span>
                {r.status !== 'resolved' && <button type="button" className="btn-secondary btn-sm" disabled={statusBusy} onClick={() => void changeStatus('resolved')}><CheckCircle2 size={13} /> Mark as resolved</button>}
                {!inactive && <button type="button" className="btn-secondary btn-sm" disabled={statusBusy} onClick={() => void changeStatus('closed')}><XCircle size={13} /> Close request</button>}
                {inactive && <button type="button" className="btn-secondary btn-sm" disabled={statusBusy} onClick={() => void changeStatus('open')}>Reopen request</button>}
              </div>
            )}
          </article>

          <section className="mt-6">
            <h2 className="mb-4 text-xl font-bold text-white">{r.responses.length} {r.responses.length === 1 ? 'reply' : 'replies'} from the community</h2>
            {r.responses.length === 0 ? (
              <div className="card p-6 text-center text-sm text-text-muted">No replies yet. {r.canRespond ? 'Be the first to help.' : ''}</div>
            ) : (
              <div className="space-y-4">
                {r.responses.map((response) => (
                  <article key={response.id} className="card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={response.author.name} color={response.author.color} />
                        <div><p className="text-sm font-semibold text-white">{response.author.name} {response.isExample && <span className="badge-amber ml-1">Example reply</span>}</p><p className="mt-0.5 text-[11px] text-text-muted">{formatDateTime(response.createdAt)}</p></div>
                      </div>
                      {!response.isExample && !response.isMine && <button type="button" onClick={() => openReport({ type: 'request_response', id: response.id, label: `Reply from ${response.author.name}` })} className="rounded-lg p-1.5 text-text-muted hover:bg-white/5 hover:text-red-300" aria-label="Report reply" title="Report reply"><Flag size={13} /></button>}
                    </div>
                    <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-muted">{response.body}</p>
                    {response.business && response.business.slug && (
                      <Link to={`/business/${response.business.slug}`} className="btn-secondary btn-sm mt-4">View recommended business: {response.business.name} <ArrowRight size={13} /></Link>
                    )}
                  </article>
                ))}
              </div>
            )}

            {r.isExample ? null : r.canRespond ? (
              <form onSubmit={sendReply} className="card mt-5 p-5">
                <label className="label" htmlFor="reply-body">Add your recommendation</label>
                <textarea id="reply-body" className="input min-h-[110px] resize-y" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Share a useful recommendation, a business name, or practical advice." minLength={10} maxLength={1000} required disabled={sending} />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-text-muted">Replies are public. Do not post spam or personal information.</span><button type="submit" className="btn-primary" disabled={sending || reply.trim().length < 10}>{sending ? <Spinner /> : <Send size={15} />} Post reply</button></div>
              </form>
            ) : r.isOwner ? (
              <div className="mt-5"><Notice tone="info">This is your request. You can reply to other people's requests, but you cannot reply to your own. Use the buttons above to mark it resolved or closed.</Notice></div>
            ) : !user ? (
              <div className="card mt-5 flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center"><p className="text-sm text-text-muted">Have a recommendation? Sign in to reply.</p><Link to={loginLink} className="btn-secondary btn-sm shrink-0">Sign in to reply</Link></div>
            ) : inactive ? (
              <div className="mt-5"><Notice tone="info">This request is {r.status}. It no longer accepts new replies.</Notice></div>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><LockKeyhole size={15} className="text-lavender" /> Request status</h2>
            <div className="mt-3"><StatusPill status={r.status} /></div>
            <p className="mt-3 text-xs leading-relaxed text-text-muted">{r.status === 'open' ? 'Open · waiting for the first helpful reply.' : r.status === 'answered' ? 'Answered · the community has replied. The asker can still mark it resolved.' : r.status === 'resolved' ? 'Resolved · the asker found what they needed.' : r.status === 'closed' ? 'Closed · this request no longer accepts replies.' : ''}</p>
            <p className="mt-3 text-[11px] text-text-muted">Last activity {timeAgo(r.updatedAt)}</p>
          </div>
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-white">How the board works</h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-text-muted">
              <li className="flex items-start gap-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-mint" /> Anyone can read requests and replies.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-mint" /> Free account needed to post or reply.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-mint" /> The person who posted can mark it resolved or close it.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-mint" /> Use the report button to flag spam or abuse.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4 text-[11px] leading-relaxed text-amber-100/80">Meet in public places and never send money before you receive goods or a service. FindIt does not process payments between users.</div>
        </aside>
      </div>

      <Modal open={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title="Report content" size="sm">
        <form onSubmit={submitReport} className="space-y-4">
          <p className="text-sm text-text-muted">Reporting: <strong className="text-text-main">{reportTarget?.label}</strong></p>
          <div><label className="label" htmlFor="request-report-reason">Reason</label><select id="request-report-reason" className="input input-sm" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>{REPORT_REASONS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className="label" htmlFor="request-report-details">Details (optional)</label><textarea id="request-report-details" className="input min-h-[90px] resize-y" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} maxLength={1000} placeholder="Tell moderators what is wrong." /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setReportTarget(null)}>Cancel</button><button type="submit" className="btn-primary" disabled={reporting}>{reporting ? <Spinner /> : <Flag size={14} />} Send report</button></div>
        </form>
      </Modal>
    </div>
  );
}
