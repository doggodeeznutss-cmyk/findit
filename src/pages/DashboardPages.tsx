import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CreditCard, Heart, LogOut, Mail, ShieldCheck, Sparkles, User, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { User } from '../lib/types';
import { formatDate } from '../lib/format';
import { useAuth, useToast } from '../context/AppContext';
import { Avatar, EmptyState, Notice, PageLoader, Spinner } from '../components/ui';

export function DashboardPage() {
  const { user, loading, refresh, logout } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<User | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<{ user: User }>('/api/me');
      setProfile(res.user);
      setName(res.user.name);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => { if (user) void load(); }, [user, load]);

  if (loading) return <PageLoader />;
  if (!user) return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-2xl font-bold text-white">Sign in to continue</h1>
        <p className="mt-3 text-sm text-text-muted">Your account dashboard shows saved businesses, reviews and subscription status.</p>
        <Link to="/login?next=/dashboard" className="btn-primary mt-6">Sign in</Link>
      </div>
    </div>
  );

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/me', { method: 'PATCH', body: { name } });
      await refresh();
      setEditing(false);
      push('Profile updated.');
      void load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const doLogout = async () => {
    try { await logout(); navigate('/'); } catch { push('Could not sign out.', 'error'); }
  };

  if (error) return <div className="container-x py-10"><EmptyState tone="error" title="Dashboard could not load" action={<button className="btn-secondary" onClick={() => void load()}>Try again</button>}>{error}</EmptyState></div>;
  if (!profile) return <div className="container-x py-8"><PageLoader label="Loading your account" /></div>;

  const isPremium = profile.plan === 'premium' && (!profile.premiumUntil || new Date(profile.premiumUntil) > new Date());

  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-7 flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-3"><User size={13} /> Your account</p>
          <h1 className="text-3xl font-bold text-white sm:text-[34px]">Dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-muted">Manage your profile, saved businesses and FindIt Premium subscription.</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="card p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={profile.name} color={profile.color} size="lg" />
                <div>
                  <h2 className="text-xl font-bold text-white">{profile.name}</h2>
                  <p className="text-xs text-text-muted">{profile.email}</p>
                  <p className="mt-1 text-[11px] text-text-muted">Member since {formatDate(profile.createdAt)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setEditing((v) => !v)} className="btn-secondary btn-sm">{editing ? <X size={13} /> : <User size={13} />} {editing ? 'Cancel' : 'Edit profile'}</button>
            </div>
            {editing && (
              <form onSubmit={saveProfile} className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-end">
                <div className="flex-1"><label className="label" htmlFor="dash-name">Display name</label><input id="dash-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required /></div>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? <Spinner size={14} /> : null} Save</button>
              </form>
            )}
          </section>

          <section className="card p-5 sm:p-7">
            <div className="flex items-center gap-2"><Heart size={17} className="text-pink-400" /><h2 className="text-lg font-bold text-white">Saved businesses</h2></div>
            <p className="mt-1 text-xs text-text-muted">Businesses you have saved for later. View them anytime from here.</p>
            <div className="mt-4"><Link to="/search" className="btn-secondary btn-sm"><ArrowRight size={13} /> Browse and save businesses</Link></div>
          </section>

          <section className="card p-5 sm:p-7">
            <div className="flex items-center gap-2"><Sparkles size={17} className="text-lavender" /><h2 className="text-lg font-bold text-white">FindIt Premium</h2></div>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">Premium unlocks ad-free browsing, priority support and early access to new features. It is a personal subscription, separate from any business plan.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {isPremium ? (
                <>
                  <span className="badge-purple"><Sparkles size={11} /> Premium active</span>
                  {profile.premiumUntil && <span className="text-xs text-text-muted">Renews / expires {formatDate(profile.premiumUntil)}</span>}
                  <Link to="/billing/return" className="btn-secondary btn-sm">Manage subscription</Link>
                </>
              ) : (
                <Link to="/pricing" className="btn-primary btn-sm"><Sparkles size={13} /> See Premium plans</Link>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <h3 className="text-base font-bold text-white">Quick actions</h3>
            <div className="mt-3 space-y-2">
              <Link to="/owner" className="btn-secondary w-full justify-start"><Building2Icon /> My businesses</Link>
              <Link to="/owner/new" className="btn-secondary w-full justify-start"><PlusIcon /> List a new business</Link>
              <Link to="/search" className="btn-secondary w-full justify-start"><SearchIcon /> Search businesses</Link>
              <Link to="/pricing" className="btn-secondary w-full justify-start"><CreditCard size={15} /> Premium plans</Link>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="text-base font-bold text-white">Account security</h3>
            <p className="mt-2 text-xs text-text-muted">Keep your password private. If you suspect unauthorised access, sign out of all devices and reset your password.</p>
            <button type="button" onClick={() => void doLogout()} className="btn-ghost mt-3 w-full text-red-300 hover:text-red-200"><LogOut size={14} /> Sign out</button>
          </div>
          <div className="rounded-2xl border border-line bg-panel/60 p-5 text-xs leading-relaxed text-text-muted">
            <strong className="font-semibold text-text-main">FindIt Premium</strong> is a user subscription for personal browsing benefits. Business plans are separate and are not live yet.
          </div>
        </aside>
      </div>
    </div>
  );
}

function Building2Icon() { return <span className="inline-flex"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01" /><path d="M16 6h.01" /><path d="M8 10h.01" /><path d="M16 10h.01" /><path d="M8 14h.01" /><path d="M16 14h.01" /></svg></span>; }
function PlusIcon() { return <span className="inline-flex"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg></span>; }
function SearchIcon() { return <span className="inline-flex"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg></span>; }
