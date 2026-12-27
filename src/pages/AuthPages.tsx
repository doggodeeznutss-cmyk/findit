import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, MapPin, Search, Sparkles } from 'lucide-react';
import { api, ApiError, errorMessage } from '../lib/api';
import type { User } from '../lib/types';
import { useAuth, useToast } from '../context/AppContext';
import { Logo, Notice, Spinner } from '../components/ui';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value;
}

function AuthShell({ children, mode }: { children: React.ReactNode; mode: 'login' | 'register' }) {
  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
      <div className="absolute left-1/2 top-[-20rem] -z-10 h-[34rem] w-[52rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/15 blur-[120px]" />
      <div className="container-x py-12 sm:py-16">
        <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-white/[0.08] bg-card shadow-glow lg:grid-cols-[1.02fr_0.98fr]">
          <div className="p-6 sm:p-9 lg:p-10">{children}</div>
          <aside className="relative hidden overflow-hidden border-l border-line bg-gradient-to-br from-accent/25 via-panel to-ink p-10 lg:flex lg:flex-col lg:justify-between">
            <div className="absolute inset-0 bg-grid-fine opacity-60" />
            <div className="relative">
              <Logo />
              <p className="mt-10 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-mint">YOUR LOCAL DISCOVERY NETWORK</p>
              <h2 className="mt-4 text-3xl font-bold leading-[1.1] text-white">Whatever you're looking for, FindIt.</h2>
              <p className="mt-4 text-sm leading-relaxed text-text-muted">One free account for local businesses, services, products and opportunities around you.</p>
            </div>
            <div className="relative mt-10 space-y-4">
              {[
                { Icon: Search, title: 'Ask in your own words', text: 'Natural-language search finds the right category, service and area.' },
                { Icon: MapPin, title: 'Start local', text: 'Benoni, Boksburg, Brakpan, Kempton Park, Springs and beyond.' },
                { Icon: Sparkles, title: 'Save what matters', text: mode === 'register' ? 'Save favourites, track searches and upgrade when you need more.' : 'Your favourites and plan are waiting in your dashboard.' },
              ].map(({ Icon, title, text }) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-lavender"><Icon size={16} /></span>
                  <div><p className="text-sm font-semibold text-white">{title}</p><p className="mt-0.5 text-xs leading-relaxed text-text-muted">{text}</p></div>
                </div>
              ))}
            </div>
            <p className="relative mt-10 font-mono text-[9px] uppercase tracking-[0.16em] text-text-muted/60">Benoni · Gauteng · South Africa</p>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { push } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: { email, password } });
      setUser(res.user);
      push(`Welcome back, ${res.user.name.split(' ')[0]}.`);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell mode="login">
      <div className="mb-7">
        <p className="eyebrow mb-3">Welcome back</p>
        <h1 className="text-3xl font-bold text-white">Sign in to FindIt</h1>
        <p className="mt-2 text-sm text-text-muted">Pick up where you left off. New here? <Link to={`/register${searchParams.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="link font-medium">Create a free account</Link>.</p>
      </div>
      {error && <Notice tone="error" className="mb-5">{error}</Notice>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label className="label" htmlFor="login-email">Email address</label>
          <input id="login-email" type="email" autoComplete="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="login-password">Password</label>
          <div className="relative">
            <input id="login-password" type={show ? 'text' : 'password'} autoComplete="current-password" className="input pr-12" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-text-muted hover:bg-white/5 hover:text-white" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
        </div>
        <button type="submit" className="btn-primary btn-lg mt-2 w-full" disabled={submitting}>{submitting ? <Spinner /> : null} Sign In <ArrowRight size={16} /></button>
      </form>
      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-text-muted"><LockKeyhole size={14} className="mt-0.5 shrink-0 text-mint" /> We use secure, HTTP-only session cookies. FindIt staff will never ask for your password.</p>
      <p className="mt-4 text-center text-xs text-text-muted">Just browsing? <Link to="/explore" className="link">Explore without signing in</Link>.</p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { push } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [emailInUse, setEmailInUse] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const passwordChecks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'One letter and one number', ok: /[A-Za-z]/.test(password) && /[0-9]/.test(password) },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setEmailInUse(false);
    if (password !== confirm) { setError('The passwords do not match.'); return; }
    if (!passwordChecks.every((c) => c.ok)) { setError('Your password does not meet the requirements yet.'); return; }
    if (!agree) { setError('Please accept the Terms of Service and Privacy Policy to continue.'); return; }
    setSubmitting(true);
    try {
      const res = await api<{ user: User }>('/api/auth/register', { method: 'POST', body: { name, email, password } });
      setUser(res.user);
      push('Your FindIt account is ready.');
      navigate(next, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_IN_USE') setEmailInUse(true);
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell mode="register">
      <div className="mb-7">
        <p className="eyebrow mb-3">Get started free</p>
        <h1 className="text-3xl font-bold text-white">Create your account</h1>
        <p className="mt-2 text-sm text-text-muted">Free forever. 10 searches a day, no card needed. Already have an account? <Link to={`/login${searchParams.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="link font-medium">Sign in</Link>.</p>
      </div>
      {error && <Notice tone="error" className="mb-5">{error}{emailInUse && <> <Link to={`/login${searchParams.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold underline underline-offset-2">Sign in instead</Link></>}</Notice>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label className="label" htmlFor="register-name">Full name</label>
          <input id="register-name" type="text" autoComplete="name" className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
        </div>
        <div>
          <label className="label" htmlFor="register-email">Email address</label>
          <input id="register-email" type="email" autoComplete="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="register-password">Password</label>
            <div className="relative">
              <input id="register-password" type={show ? 'text' : 'password'} autoComplete="new-password" className="input pr-11" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-text-muted hover:bg-white/5 hover:text-white" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="register-confirm">Confirm password</label>
            <input id="register-confirm" type={show ? 'text' : 'password'} autoComplete="new-password" className="input" placeholder="Repeat password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </div>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {passwordChecks.map((check) => (
            <li key={check.label} className={`inline-flex items-center gap-1.5 text-[11px] ${check.ok ? 'text-mint' : 'text-text-muted'}`}><Check size={12} className={check.ok ? 'opacity-100' : 'opacity-40'} /> {check.label}</li>
          ))}
        </ul>
        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-text-muted">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#A855F7]" />
          <span>I agree to the <Link to="/terms" className="link">Terms of Service</Link> and <Link to="/privacy" className="link">Privacy Policy</Link>.</span>
        </label>
        <button type="submit" className="btn-primary btn-lg mt-1 w-full" disabled={submitting}>{submitting ? <Spinner /> : null} Create free account <ArrowRight size={16} /></button>
      </form>
      <p className="mt-5 text-center text-xs text-text-muted">Want to list a business too? You can add one from your dashboard after signing up.</p>
    </AuthShell>
  );
}
