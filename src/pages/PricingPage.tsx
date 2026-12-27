import { Link } from 'react-router-dom';
import { ArrowRight, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AppContext';

const FEATURES = [
  'Ad-free browsing experience',
  'Priority support from the FindIt team',
  'Early access to new features',
  'Saved searches and alerts',
  'Premium badge on your profile',
];

export function PricingPage() {
  const { user } = useAuth();
  const isPremium = user?.plan === 'premium' && (!user.premiumUntil || new Date(user.premiumUntil) > new Date());

  return (
    <div className="container-x py-12 sm:py-16">
      <div className="mx-auto max-w-3xl text-center">
        <p className="eyebrow mb-3 justify-center"><Sparkles size={13} /> FindIt Premium</p>
        <h1 className="text-4xl font-bold text-white sm:text-5xl">One plan. One price.</h1>
        <p className="mt-4 text-base leading-relaxed text-text-muted">Premium is a personal subscription for users who want a cleaner, faster experience. It is separate from any business plan.</p>
      </div>

      <div className="mx-auto mt-10 max-w-md">
        <div className="card relative overflow-hidden p-7">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-5xl font-bold text-white">R49.99</span>
              <span className="text-sm text-text-muted">/ month</span>
            </div>
            <p className="mt-2 text-xs text-text-muted">Billed monthly. Cancel anytime.</p>
            <ul className="mt-6 space-y-2.5">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-text-main"><Check size={16} className="mt-0.5 shrink-0 text-mint" /> {f}</li>
              ))}
            </ul>
            <div className="mt-7">
              {isPremium ? (
                <div className="rounded-xl border border-mint/30 bg-mint/10 p-4 text-center">
                  <p className="font-semibold text-mint">You are already Premium.</p>
                  <p className="mt-1 text-xs text-text-muted">Manage your subscription from your dashboard.</p>
                  <Link to="/dashboard" className="btn-secondary mt-3 w-full">Go to dashboard</Link>
                </div>
              ) : user ? (
                <Link to="/billing/checkout" className="btn-primary w-full justify-center">Start Premium <ArrowRight size={15} /></Link>
              ) : (
                <Link to="/login?next=/pricing" className="btn-primary w-full justify-center">Sign in to subscribe <ArrowRight size={15} /></Link>
              )}
            </div>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-text-muted"><ShieldCheck size={12} className="text-mint" /> Secure payment via Whop. Cancel anytime.</p>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-line bg-panel/60 p-6 text-center text-xs leading-relaxed text-text-muted">
        <strong className="font-semibold text-text-main">About billing.</strong> FindIt Premium is a personal subscription. It does not include business listings, featured placements or any business plan. Business plans are not live yet and will stay separate.
      </div>
    </div>
  );
}
