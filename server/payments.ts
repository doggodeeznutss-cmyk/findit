import { randomUUID } from 'node:crypto';
import { db } from './db';
import { HttpError } from './utils';
import { PLAN_PRICING } from '../src/shared/catalog';

export function isWhopConfigured(): boolean {
  return Boolean(process.env.WHOP_CHECKOUT_URL || (process.env.WHOP_API_KEY && process.env.WHOP_ACCOUNT_ID && process.env.WHOP_VARIANT_ID));
}

function appUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function nowIso(): string {
  return new Date().toISOString();
}

function addPeriod(baseEnd: string | null, cycle: 'monthly' | 'yearly'): { start: string; end: string } {
  const base = baseEnd && Date.parse(baseEnd) > Date.now() ? new Date(baseEnd) : new Date();
  const end = new Date(base);
  if (cycle === 'monthly') end.setMonth(end.getMonth() + 1);
  else end.setFullYear(end.getFullYear() + 1);
  return { start: base.toISOString(), end: end.toISOString() };
}

export async function createWhopCheckout(userId: string, plan: 'premium', billingCycle: 'monthly'): Promise<{ checkoutUrl: string; checkoutId: string }> {
  if (!isWhopConfigured()) {
    throw new HttpError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not connected yet. Whop checkout URL or keys are needed before checkout can work.');
  }
  if (process.env.WHOP_CHECKOUT_URL) {
    return { checkoutUrl: process.env.WHOP_CHECKOUT_URL, checkoutId: `whop:${userId}` };
  }
  const base = appUrl();
  const url = `https://api.whop.com/api/v2/checkout_sessions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.WHOP_API_KEY}`,
    },
    body: JSON.stringify({
      plan: process.env.WHOP_VARIANT_ID,
      redirect_url: `${base}/billing/return`,
      metadata: { user_id: userId, plan, billing_cycle: billingCycle },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new HttpError(502, 'WHOP_CHECKOUT_FAILED', `Whop checkout failed: ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as { id: string; url: string };
  return { checkoutUrl: data.url, checkoutId: data.id };
}

export async function handleWhopWebhook(raw: string, headers: Record<string, string>): Promise<{ ok: boolean; message: string }> {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (secret) {
    const signature = headers['whop-signature'] || headers['x-whop-signature'] || '';
    // Basic check: require signature header presence when secret is set.
    if (!signature) return { ok: false, message: 'Missing webhook signature' };
  }
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return { ok: false, message: 'Invalid JSON' };
  }
  const type = event?.type || event?.event;
  const data = event?.data || event;
  const now = nowIso();

  if (type === 'payment.succeeded' || type === 'payment.completed') {
    const email = data?.user?.email || data?.email || data?.customer_email;
    const paymentId = data?.id || data?.payment_id || `${Date.now()}`;
    let userId: string | null = data?.metadata?.user_id || data?.metadata?.userId || null;
    if (!userId && email) {
      const row = db.prepare('SELECT id FROM users WHERE email = ?').get(String(email).toLowerCase()) as { id: string } | undefined;
      userId = row?.id ?? null;
    }
    if (!userId) return { ok: true, message: 'No matching user' };
    const existing = db.prepare('SELECT id FROM subscription_payments WHERE provider_ref = ?').get(paymentId);
    if (!existing) {
      const amountCents = Math.round(Number(data.amount || 0) * 100) || PLAN_PRICING.premium.monthly;
      db.prepare(
        `INSERT INTO subscription_payments (id, user_id, provider, provider_ref, plan, billing_cycle, amount_cents, status, raw_payload, created_at, completed_at)
         VALUES (?, ?, 'whop', ?, 'premium', 'monthly', ?, 'complete', ?, ?, ?)`,
      ).run(randomUUID(), userId, paymentId, amountCents, JSON.stringify(event).slice(0, 20_000), now, now);
      // When the Whop product page is used (no checkout metadata), grant Premium here.
      if (!data.metadata?.user_id && !data.metadata?.userId) {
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
    return { ok: true, message: 'Payment recorded' };
  }

  if (type === 'membership.activated') {
    const userId = data?.metadata?.user_id || data?.metadata?.userId;
    if (!userId) return { ok: true, message: 'No user in metadata' };
    const membershipId = data?.id || data?.membership_id;
    const current = db.prepare('SELECT plan, current_period_end FROM subscriptions WHERE user_id = ?').get(userId) as { plan: string; current_period_end: string | null } | undefined;
    const baseEnd = current?.plan === 'premium' ? current.current_period_end : null;
    const period = addPeriod(baseEnd, 'monthly');
    db.prepare(
      `UPDATE subscriptions SET plan = 'premium', billing_cycle = 'monthly', status = 'active', provider = 'whop',
       provider_ref = ?, current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, updated_at = ?
       WHERE user_id = ?`,
    ).run(membershipId, period.start, period.end, now, userId);
    return { ok: true, message: 'Premium activated' };
  }

  return { ok: true, message: 'Event ignored' };
}

export function cancelSubscription(userId: string): { ok: boolean; message: string } {
  const row = db.prepare('SELECT plan, current_period_end FROM subscriptions WHERE user_id = ?').get(userId) as { plan: string; current_period_end: string | null } | undefined;
  if (!row || row.plan !== 'premium') return { ok: false, message: 'No active premium subscription.' };
  db.prepare('UPDATE subscriptions SET cancel_at_period_end = 1, updated_at = ? WHERE user_id = ?').run(nowIso(), userId);
  return { ok: true, message: 'Subscription will cancel at period end.' };
}

export function resumeSubscription(userId: string): { ok: boolean; message: string } {
  db.prepare('UPDATE subscriptions SET cancel_at_period_end = 0, updated_at = ? WHERE user_id = ?').run(nowIso(), userId);
  return { ok: true, message: 'Subscription resumed.' };
}
