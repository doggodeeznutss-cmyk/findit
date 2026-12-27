import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, CreditCard } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AppContext';
import { Notice, PageLoader, Spinner } from '../components/ui';

export default function BillingReturnPage() {
  const { user, loading, refresh } = useAuth();
  const [premium, setPremium] = useState(false);
  const [periodEnd, setPeriodEnd] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!user) { setChecking(false); return; }
    let active = true;
    let tries = 0;
    let timer: number | undefined;

    const check = async () => {
      try {
        const u = (await api<{ user: { subscription: { plan: string; status: string; currentPeriodEnd: string | null } } }>('/api/auth/me')).user;
        if (!active) return;
        if (u.subscription.plan === 'premium' && u.subscription.status === 'active') {
          await refresh();
          setPremium(true);
          setPeriodEnd(u.subscription.currentPeriodEnd);
          setChecking(false);
          return;
        }
        if (tries < 12) {
          tries += 1;
          timer = window.setTimeout(check, 2500);
        } else {
          setChecking(false);
        }
      } catch {
        if (!active) return;
        setChecking(false);
      }
    };
    setChecking(true);
    void check();
    return () => { active = false; if (timer) window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user?.id]);

  if (loading) return <PageLoader label="Checking your payment" />;

  if (!user) {
    return (
      <div className="container-x py-16">
        <div className="card mx-auto max-w-lg p-8 text-center">
          <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-accent/30 bg-accent/15 text-lavender"><CreditCard size={22} /></span>
          <h1 className="text-2xl font-bold text-white">Sign in to see your payment status</h1>
          <p className="mt-3 text-sm text-text-muted">For your privacy, payment status is only shown to the account that started the checkout.</p>
          <Link to="/login?next=/billing/return" className="btn-primary mt-6">Sign in <ArrowRight size={15} /></Link>
        </div>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="container-x py-16">
        <div className="card mx-auto max-w-xl p-8 text-center">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-accent/15 text-lavender"><Spinner size={24} /></span>
          <p className="eyebrow mb-2 justify-center">Payment pending</p>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Confirming your payment with Whop…</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">Whop confirms every payment by secure server callback. This can take a moment. Keep this page open, or check your dashboard later. Premium activates only after that confirmation arrives.</p>
          <div className="mt-6 flex justify-center gap-2"><Link to="/dashboard#billing" className="btn-secondary">Go to dashboard</Link></div>
        </div>
      </div>
    );
  }

  if (premium) {
    return (
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-grid mask-fade-b" />
        <div className="container-x py-16 sm:py-24">
          <div className="card mx-auto max-w-xl overflow-hidden p-7 text-center sm:p-10">
            <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint"><CheckCircle2 size={28} /></span>
            <p className="eyebrow mb-2 justify-center">Payment confirmed</p>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">Welcome to FindIt Premium.</h1>
            <p className="mt-3 text-sm leading-relaxed text-text-muted">Your account now has unlimited searches, advanced filters, unlimited favourites and search history.</p>
            {periodEnd && (
              <p className="mt-4 inline-block rounded-xl border border-mint/20 bg-mint/[0.06] px-4 py-2.5 text-xs text-mint">Active until {new Date(periodEnd).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            )}
            <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row"><Link to="/dashboard" className="btn-primary btn-lg">Go to dashboard <ArrowRight size={16} /></Link><Link to="/search?location=Benoni" className="btn-secondary btn-lg">Start searching</Link></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-xl p-8 text-center">
        <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/30 bg-amber-400/10 text-amber-300"><Clock size={24} /></span>
        <p className="eyebrow mb-2 justify-center">Payment processing</p>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">We are still confirming your payment.</h1>
        <p className="mt-3 text-sm leading-relaxed text-text-muted">Whop confirms payments by secure server callback. If you were charged, Premium will activate shortly. Check your dashboard in a moment.</p>
        <div className="mt-6 flex justify-center gap-2"><Link to="/dashboard#billing" className="btn-primary">Go to dashboard</Link><Link to="/dashboard#billing" className="btn-secondary">Pricing</Link></div>
      </div>
    </div>
  );
}
