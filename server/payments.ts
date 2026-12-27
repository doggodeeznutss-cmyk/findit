import { randomUUID } from 'node:crypto';
import { db } from './db';
import { HttpError, nowIso } from './utils';
import { PLAN_PRICING } from '../src/shared/catalog';
import type { AuthUser } from './auth';
import { unwrapWebhook } from '@whop/sdk/helpers';

function appUrl(): string {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
}

export function isWhopConfigured(): boolean {
  return Boolean(process.env.WHOP_CHECKOUT_URL || (process.env.WHOP_API_KEY && process.env.WHOP_ACCOUNT_ID && process.env.WHOP_VARIANT_ID));
}

export async function createWhopCheckout(user: AuthUser): Promise<{ checkoutUrl: string; checkoutId: string }> {
  if (!isWhopConfigured()) {
    throw new HttpError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not connected yet. Whop checkout URL or keys are needed before checkout can work.');
  }
  if (process.env.WHOP_CHECKOUT_URL) {
    return { checkoutUrl: process.env.WHOP_CHECKOUT_URL, checkoutId: `whop:${user.id}` };
  }
  const base = appUrl();
  const res = await fetch('https://api.whop.com/api/v1/checkout_configurations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHOP_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      account_id: process.env.WHOP_ACCOUNT_ID,
      variant_id: process.env.WHOP_VARIANT_ID,
      mode: 'payment',
      metadata: { user_id: user.id, email: user.email },
      redirect_url: `${base}/billing/return`,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new HttpError(502, 'CHECKOUT_FAILED', `Could not create checkout: ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as { id: string; purchase_url: string };
  return { checkoutUrl: data.purchase_url, checkoutId: data.id };
}

function addPeriod(baseIso: string | null, cycle: 'monthly' | 'yearly'): { start: string; end: string } {
  const now = new Date();
  const existingEnd = baseIso ? new Date(baseIso) : null;
  const start = existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
  const end = new Date(start);
  if (cycle === 'yearly') end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function handleWhopWebhook(rawBody: string, headers: Record<string, string>): Promise<{ ok: boolean; message: string }> {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (!secret) return { ok: false, message: 'Webhook secret is not configured.' };
  let event: any;
  try {
    event = unwrapWebhook(rawBody, { headers, key: secret });
  } catch {
    return { ok: false, message: 'Invalid signature.' };
  }
  const type = String(event?.type || '');
  const data = (event?.data || {}) as any;
  const eventId = String(event?.id || headers['webhook-id'] || '');
  try {
    if (type === 'membership.activated') {
      const membershipId = String(data.id || '');
      const userId = String(data.metadata?.user_id || data.metadata?.userId || '');
      if (!userId) return { ok: true, message: 'No user mapping.' };
      const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId) as { id: string } | undefined;
      if (!user) return { ok: true, message: 'Unknown user.' };
      const periodStart = data.current_period_start ? new Date(data.current_period_start).toISOString() : nowIso();
      const periodEnd = data.current_period_end ? new Date(data.current_period_end).toISOString() : null;
      const existing = db.prepare('SELECT id FROM subscription_payments WHERE provider = ? AND provider_ref = ?').get('whop', membershipId);
      if (!existing) {
        const amountCents = Math.round(Number(data.renewal_price?.amount || data.initial_price?.amount || 0) * 100) || PLAN_PRICING.premium.monthly;
        db.prepare(
          `INSERT INTO subscription_payments (id, user_id, provider, provider_ref, plan, billing_cycle, amount_cents, status, raw_payload, created_at, completed_at)
           VALUES (?, ?, 'whop', ?, 'premium', 'monthly', ?, 'complete', ?, ?, ?)`,
        ).run(randomUUID(), userId, membershipId, amountCents, JSON.stringify(event).slice(0, 20_000), nowIso(), nowIso());
      }
      const now = nowIso();
      db.prepare(
        `UPDATE subscriptions SET plan = 'premium', billing_cycle = 'monthly', status = 'active', provider = 'whop',
         provider_ref = ?, current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, updated_at = ?
         WHERE user_id = ?`,
      ).run(membershipId, periodStart, periodEnd, now, userId);
    } else if (type === 'membership.updated') {
      const membershipId = String(data.id || '');
      const status = String(data.status || '');
      const sub = db.prepare('SELECT user_id FROM subscriptions WHERE provider = ? AND provider_ref = ?').get('whop', membershipId) as { user_id: string } | undefined;
      if (sub) {
        const periodEnd = data.current_period_end ? new Date(data.current_period_end).toISOString() : null;
        const now = nowIso();
        if (status === 'active' || status === 'trialing' || status === 'past_due') {
          db.prepare('UPDATE subscriptions SET current_period_end = COALESCE(?, current_period_end), status = ?, updated_at = ? WHERE user_id = ?').run(
            periodEnd,
            'active',
            now,
            sub.user_id,
          );
        } else if (status === 'canceled' || status === 'expired') {
          db.prepare('UPDATE subscriptions SET cancel_at_period_end = 1, updated_at = ? WHERE user_id = ?').run(now, sub.user_id);
        }
      }
    } else if (type === 'payment.succeeded') {
      const paymentId = String(data.id || '');
      let userId = String(data.metadata?.user_id || data.metadata?.userId || '');
      if (!userId) {
        const email = String(data.user?.email || data.member?.email || data.email || '').toLowerCase().trim();
        if (email) {
          const row = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email) as { id: string } | undefined;
          if (row) userId = row.id;
        }
      }
      if (userId && paymentId) {
        const existing = db.prepare('SELECT id FROM subscription_payments WHERE provider = ? AND provider_ref = ?').get('whop', paymentId);
        if (!existing) {
          const amountCents = Math.round(Number(data.amount || 0) * 100) || PLAN_PRICING.premium.monthly;
          db.prepare(
            `INSERT INTO subscription_payments (id, user_id, provider, provider_ref, plan, billing_cycle, amount_cents, status, raw_payload, created_at, completed_at)
             VALUES (?, ?, 'whop', ?, 'premium', 'monthly', ?, 'complete', ?, ?, ?)`,
          ).run(randomUUID(), userId, paymentId, amountCents, JSON.stringify(event).slice(0, 20_000), nowIso(), nowIso());
          // When the Whop product page is used (no checkout metadata), grant Premium here.
          if (!data.metadata?.user_id && !data.metadata?.userId) {
            const now = nowIso();
            const current = db.prepare('SELECT plan, current_period_end FROM subscriptions WHERE user_id = ?').get(userId) as { plan: string; current_period_end: string | null } | undefined;
            const baseEnd = current?.plan === 'premium' ? current.current_period_end : null;
            const period = addPeriod(baseEnd, 'monthly');
            db.prepare(
              `UPDATE subscriptions SET plan = 'premium', billing_cycle = 'monthly', status = 'active', provider = 'whop',
               provider_ref = ?, current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, updated_at = ?
               WHERE user_id = ?`,
            ).run(paymentId, period.start, period.end, now, userId);
          }
        }
      }
    }
    return { ok: true, message: 'Processed.' };
  } catch (err) {
    console.error('[whop] webhook error', err);
    return { ok: false, message: 'Processing failed.' };
  }
}

/** Used by admin manual subscription management. Never called from payment callbacks. */
export function grantPremiumManually(userId: string, cycle: 'monthly' | 'yearly', actorId: string): void {
  const now = nowIso();
  const current = db
    .prepare('SELECT plan, current_period_end FROM subscriptions WHERE user_id = ?')
    .get(userId) as { plan: string; current_period_end: string | null } | undefined;
  const baseEnd = current?.plan === 'premium' ? current.current_period_end : null;
  const period = addPeriod(baseEnd, cycle);
  db.prepare(
    `UPDATE subscriptions SET plan = 'premium', billing_cycle = ?, status = 'active', provider = 'admin',
     provider_ref = ?, current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, updated_at = ?
     WHERE user_id = ?`,
  ).run(cycle, `admin:${actorId}`, period.start, period.end, now, userId);
}

export function revokePremium(userId: string): void {
  db.prepare(
    `UPDATE subscriptions SET plan = 'free', billing_cycle = NULL, status = 'cancelled', cancel_at_period_end = 0, updated_at = ?
     WHERE user_id = ?`,
  ).run(nowIso(), userId);
}

export function cancelSubscription(userId: string): void {
  const sub = db.prepare('SELECT plan, status FROM subscriptions WHERE user_id = ?').get(userId) as { plan: string; status: string } | undefined;
  if (!sub || sub.plan !== 'premium' || sub.status !== 'active') {
    throw new HttpError(400, 'NO_ACTIVE_SUBSCRIPTION', 'You do not have an active Premium subscription.');
  }
  db.prepare('UPDATE subscriptions SET cancel_at_period_end = 1, updated_at = ? WHERE user_id = ?').run(nowIso(), userId);
}

export function resumeSubscription(userId: string): void {
  const sub = db.prepare('SELECT plan, status FROM subscriptions WHERE user_id = ?').get(userId) as { plan: string; status: string } | undefined;
  if (!sub || sub.plan !== 'premium' || sub.status !== 'active') {
    throw new HttpError(400, 'NO_ACTIVE_SUBSCRIPTION', 'You do not have an active Premium subscription.');
  }
  db.prepare('UPDATE subscriptions SET cancel_at_period_end = 0, updated_at = ? WHERE user_id = ?').run(nowIso(), userId);
}
