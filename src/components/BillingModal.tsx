import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, CreditCard, LockKeyhole, ShieldAlert } from 'lucide-react';
import { PLAN_PRICING, formatRand } from '../shared/catalog';
import { api, ApiError, errorMessage } from '../lib/api';
import { useAuth, useToast } from '../context/AppContext';
import { Modal, Notice, Spinner } from './ui';

type BillingConfig = { provider: string; configured: boolean; sandbox: boolean; currency: string };

export function BillingModal({ open, onClose, cycle }: { open: boolean; onClose: () => void; cycle: 'monthly' | 'yearly' }) {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [config, setConfig] = useState<BillingConfig | null>(null);
  const [configError, setConfigError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const amount = PLAN_PRICING.premium[cycle];

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setConfigError('');
    setRedirecting(false);
    api<BillingConfig>('/api/billing/config')
      .then(setConfig)
      .catch((err) => setConfigError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [open]);

  const continueToPayFast = async () => {
    if (!config?.configured) return;
    setSubmitting(true);
    try {
      const res = await api<{ checkoutUrl: string; paymentId: string }>('/api/billing/checkout', {
        method: 'POST',
        body: { billingCycle: cycle },
      });
      setRedirecting(true);
      window.location.href = res.checkoutUrl;
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.code === 'ALREADY_PREMIUM') {
        await refresh();
        push(err.message, 'info');
        onClose();
        navigate('/dashboard');
        return;
      }
      push(errorMessage(err), 'error');
    }
  };

  return (
    <Modal open={open} onClose={() => { if (!submitting && !redirecting) onClose(); }} title="Confirm your upgrade" hideClose={submitting || redirecting}>
      {!user ? (
        <div className="space-y-4">
          <p className="text-sm text-text-muted">Sign in or create a free account before upgrading to FindIt Premium.</p>
          <div className="flex gap-2">
            <Link to="/login?next=/pricing" className="btn-primary flex-1">Sign in</Link>
            <Link to="/register?next=/pricing" className="btn-secondary flex-1">Create account</Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/20 via-card to-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-1.5">FindIt Premium</p>
                <p className="font-display text-lg font-bold text-white">{cycle === 'yearly' ? 'Annual plan' : 'Monthly plan'}</p>
                <p className="mt-1 text-xs text-text-muted">{cycle === 'yearly' ? 'One payment for 12 months of access.' : 'One payment for 30 days of access.'}</p>
              </div>
              <div className="text-right">
                <p className="font-display text-3xl font-bold text-white">{formatRand(amount)}</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">{cycle === 'yearly' ? 'per year' : 'per month'}</p>
              </div>
            </div>
            <ul className="mt-4 grid gap-2 text-sm text-lavender sm:grid-cols-2">
              {['Unlimited searches', 'Advanced filters', 'Unlimited favourites', 'Search history'].map((item) => (
                <li key={item} className="flex items-center gap-2"><Check size={14} className="text-mint" /> {item}</li>
              ))}
            </ul>
          </div>

          {configError && <Notice tone="error">{configError}</Notice>}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-3 text-sm text-text-muted"><Spinner /> Checking payment setup…</div>
          ) : config && !config.configured ? (
            <Notice tone="warn">
              <strong className="font-semibold">Payments are not connected yet.</strong> The Whop checkout is built, but this server does not have Whop keys.
              No charge will be made and Premium will not be activated. Once keys are added, this button will open Whop.
            </Notice>
          ) : config?.configured ? (
            <>
              <Notice tone="info">
                Whop handles your payment securely. FindIt never sees your card details. Premium activates only after Whop confirms the payment by secure callback.
              </Notice>
              <p className="text-xs leading-relaxed text-text-muted">
                By continuing you confirm that you want to pay <strong className="text-text-main">{formatRand(amount)}</strong> for FindIt Premium ({cycle === 'yearly' ? 'annual' : 'monthly'} billing).
                This is a one-time payment and does not renew automatically. You can cancel future access from your dashboard. Read our <Link to="/terms" className="link">Terms</Link>.
              </p>
            </>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={submitting || redirecting} className="btn-secondary">Not now</button>
            <button
              type="button"
              onClick={continueToPayFast}
              disabled={!config?.configured || submitting || redirecting || loading}
              className="btn-primary"
            >
              {submitting || redirecting ? <Spinner /> : <CreditCard size={16} />}
              {redirecting ? 'Opening Whop…' : `Continue to Whop · ${formatRand(amount)}`}
            </button>
          </div>

          {config && !config.configured && (
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-text-muted">
              <LockKeyhole size={13} className="mt-0.5 shrink-0" />
              Server setup needs WHOP_API_KEY, WHOP_ACCOUNT_ID, WHOP_VARIANT_ID and WHOP_WEBHOOK_SECRET. Until then, an administrator can grant Premium manually from the admin console.
            </p>
          )}
          {config && !config.configured && user?.role && (
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-lavender">
              <ShieldAlert size={13} className="mt-0.5 shrink-0" /> You are an administrator: open the Admin console → Users → Grant Premium to activate an account for testing.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
