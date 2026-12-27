import type { NextFunction, Request, Response } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { db } from './db';
import { HttpError, msUntilNextSastMidnight, nowIso, sastParts } from './utils';
import { PLAN_PRICING } from '../src/shared/catalog';

export const SESSION_COOKIE = 'findit_session';
const SESSION_DAYS = 30;

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

type UserRow = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  city: string | null;
  suburb: string | null;
  avatar_color: string;
  is_demo: number;
  is_suspended: number;
  created_at: string;
  role: AdminRole | null;
};

export type SubscriptionInfo = {
  plan: 'free' | 'premium';
  billingCycle: 'monthly' | 'yearly' | null;
  status: 'active' | 'pending' | 'cancelled' | 'expired';
  provider: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

export type UsageInfo = {
  date: string;
  count: number;
  limit: number | null;
  remaining: number | null;
  unlimited: boolean;
  resetsAt: string;
};

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  city: string | null;
  suburb: string | null;
  avatarColor: string;
  role: AdminRole | null;
  createdAt: string;
  subscription: SubscriptionInfo;
  usage: UsageInfo;
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function guestUsageKey(req: Request): string {
  const salt = process.env.USAGE_SALT || 'findit-guest-usage-v1';
  return `ip:${createHash('sha256').update(`${salt}:${clientIp(req)}`).digest('hex').slice(0, 32)}`;
}

function getSubscriptionRow(userId: string) {
  return db
    .prepare(
      `SELECT plan, billing_cycle, status, provider, current_period_start, current_period_end, cancel_at_period_end
       FROM subscriptions WHERE user_id = ?`,
    )
    .get(userId) as
    | {
        plan: 'free' | 'premium';
        billing_cycle: 'monthly' | 'yearly' | null;
        status: SubscriptionInfo['status'];
        provider: string | null;
        current_period_start: string | null;
        current_period_end: string | null;
        cancel_at_period_end: number;
      }
    | undefined;
}

/** Expire premium access when the paid period ends. Called on every authenticated read. */
export function syncSubscription(userId: string): SubscriptionInfo {
  let row = getSubscriptionRow(userId);
  if (!row) {
    db.prepare("INSERT INTO subscriptions (id, user_id, plan, status) VALUES (?, ?, 'free', 'active')").run(randomUUID(), userId);
    row = getSubscriptionRow(userId)!;
  }
  if (row.plan === 'premium') {
    const ended = row.current_period_end ? Date.parse(row.current_period_end) <= Date.now() : false;
    if (row.status !== 'active' || ended) {
      db.prepare(
        `UPDATE subscriptions SET plan = 'free', billing_cycle = NULL, status = 'expired',
         cancel_at_period_end = 0, updated_at = ? WHERE user_id = ?`,
      ).run(nowIso(), userId);
      row = getSubscriptionRow(userId)!;
    }
  }
  return {
    plan: row.plan,
    billingCycle: row.billing_cycle,
    status: row.status,
    provider: row.provider,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
  };
}

export function getUsageInfo(userId: string | null, usageKey: string, plan: 'free' | 'premium' = 'free'): UsageInfo {
  const { dateKey } = sastParts();
  const row = db
    .prepare('SELECT count FROM search_usage WHERE usage_key = ? AND usage_date = ?')
    .get(usageKey, dateKey) as { count: number } | undefined;
  const count = row?.count ?? 0;
  const unlimited = plan === 'premium';
  const limit = unlimited ? null : PLAN_PRICING.free.dailySearches;
  return {
    date: dateKey,
    count,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - count),
    unlimited,
    resetsAt: new Date(Date.now() + msUntilNextSastMidnight()).toISOString(),
  };
}

function rowToUser(row: UserRow, usageKey: string): AuthUser {
  const subscription = syncSubscription(row.id);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    city: row.city,
    suburb: row.suburb,
    avatarColor: row.avatar_color,
    role: row.role,
    createdAt: row.created_at,
    subscription,
    usage: getUsageInfo(row.id, usageKey, subscription.plan),
  };
}

/** Returns the logged-in user for a request, or null. Suspended users are treated as logged out. */
export function getAuthUser(req: Request): AuthUser | null {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== 'string') return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.phone, u.city, u.suburb, u.avatar_color, u.is_demo, u.is_suspended, u.created_at,
              ar.role AS role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN admin_roles ar ON ar.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), nowIso()) as UserRow | undefined;
  if (!row || row.is_suspended) return null;
  return rowToUser(row, `u:${row.id}`);
}

export function getUserById(userId: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.phone, u.city, u.suburb, u.avatar_color, u.is_demo, u.is_suspended, u.created_at,
              ar.role AS role
       FROM users u
       LEFT JOIN admin_roles ar ON ar.user_id = u.id
       WHERE u.id = ?`,
    )
    .get(userId) as UserRow | undefined;
  if (!row || row.is_suspended) return null;
  return rowToUser(row, `u:${row.id}`);
}

export function createSession(res: Response, userId: string, req: Request): void {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)').run(
    hashToken(token),
    userId,
    expires.toISOString(),
    clientIp(req).slice(0, 100),
    String(req.headers['user-agent'] || '').slice(0, 255),
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && (process.env.APP_URL || '').startsWith('https://'),
    maxAge: SESSION_DAYS * 86_400_000,
    path: '/',
  });
}

export function destroySession(req: Request, res: Response): void {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token && typeof token === 'string') {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const user = getAuthUser(req);
  if (!user) {
    next(new HttpError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  const user = getAuthUser(req);
  if (!user) {
    next(new HttpError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    return;
  }
  if (!user.role) {
    next(new HttpError(403, 'ADMIN_REQUIRED', 'Administrator access is required.'));
    return;
  }
  req.user = user;
  next();
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  const user = getAuthUser(req);
  if (!user) {
    next(new HttpError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    return;
  }
  if (user.role !== 'super_admin') {
    next(new HttpError(403, 'SUPER_ADMIN_REQUIRED', 'Only a super administrator can do this.'));
    return;
  }
  req.user = user;
  next();
}

export function authedUser(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, 'AUTH_REQUIRED', 'Please sign in to continue.');
  return req.user;
}

/** Atomically count one genuine search. Enforces the free daily limit on the server. */
export function consumeSearch(req: Request, user: AuthUser | null): { usage: UsageInfo; usageKey: string } {
  return db.transaction(() => {
    const usageKey = user ? `u:${user.id}` : guestUsageKey(req);
    const plan: 'free' | 'premium' = user ? syncSubscription(user.id).plan : 'free';
    const { dateKey } = sastParts();
    const row = db
      .prepare('SELECT count FROM search_usage WHERE usage_key = ? AND usage_date = ?')
      .get(usageKey, dateKey) as { count: number } | undefined;
    const used = row?.count ?? 0;
    if (plan !== 'premium' && used >= PLAN_PRICING.free.dailySearches) {
      throw new HttpError(
        429,
        'DAILY_LIMIT_REACHED',
        "You've used all 10 searches for today. Upgrade to FindIt Premium for unlimited discovery.",
        { usage: getUsageInfo(user?.id ?? null, usageKey, plan) },
      );
    }
    db.prepare(
      `INSERT INTO search_usage (id, usage_key, user_id, usage_date, count, updated_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT (usage_key, usage_date) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at`,
    ).run(randomUUID(), usageKey, user?.id ?? null, dateKey, nowIso());
    return { usage: getUsageInfo(user?.id ?? null, usageKey, plan), usageKey };
  })();
}

export function serializeUser(user: AuthUser): AuthUser {
  return user;
}
