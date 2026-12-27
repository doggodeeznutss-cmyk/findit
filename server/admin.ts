import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from './db';
import { authedUser, requireAdmin, requireSuperAdmin, syncSubscription } from './auth';
import { grantPremiumManually, revokePremium } from './payments';
import { HttpError, nowIso, sastParts } from './utils';
import { PLAN_PRICING, PROVINCES } from '../src/shared/catalog';
import { ingestRouter } from './ingest/routes';

export const adminRouter = Router();
adminRouter.use(requireAdmin);
adminRouter.use('/ingest', ingestRouter);

const ALLOWED_ICONS = [
  'UtensilsCrossed', 'ShoppingBag', 'Wrench', 'Smartphone', 'GraduationCap', 'HeartPulse', 'Scissors', 'Car',
  'Gamepad2', 'BriefcaseBusiness', 'CalendarDays', 'Sparkles', 'Tag', 'Store', 'MapPin', 'Clock',
];

function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}

function dayKey(iso: string): string {
  return sastParts(new Date(iso)).dateKey;
}

function monthKey(iso: string): string {
  return dayKey(iso).slice(0, 7);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function dayLabel(key: string): string {
  const date = new Date(`${key}T12:00:00.000Z`);
  return date.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function monthLabel(key: string): string {
  const date = new Date(`${key}-01T12:00:00.000Z`);
  return date.toLocaleDateString('en-ZA', { month: 'short', timeZone: 'UTC' });
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, '');
}

// ---------------------------------------------------------------------------
// Overview statistics
// ---------------------------------------------------------------------------

adminRouter.get('/stats', (_req, res) => {
  const { dateKey: todayKey } = sastParts();
  const now = new Date();

  const userCounts = db
    .prepare("SELECT COALESCE(SUM(CASE WHEN is_demo = 0 THEN 1 ELSE 0 END), 0) AS real_users, COALESCE(SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END), 0) AS demo_users FROM users")
    .get() as { real_users: number; demo_users: number };
  const planRows = db
    .prepare(
      `SELECT u.is_demo, s.plan, s.billing_cycle, s.provider, s.current_period_end, s.cancel_at_period_end
       FROM subscriptions s JOIN users u ON u.id = s.user_id`,
    )
    .all() as { is_demo: number; plan: string; billing_cycle: string | null; provider: string | null; current_period_end: string | null; cancel_at_period_end: number }[];
  let realPremium = 0;
  let estMrrCents = 0;
  for (const row of planRows) {
    if (row.is_demo) continue;
    const active = row.plan === 'premium' && !(row.current_period_end && Date.parse(row.current_period_end) <= Date.now());
    if (active) {
      realPremium += 1;
      if (row.provider === 'whop' || row.provider === 'payfast') {
        estMrrCents += PLAN_PRICING.premium.monthly;
      }
    }
  }

  const searchCounts = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN is_demo = 0 THEN 1 ELSE 0 END), 0) AS real_total,
              COALESCE(SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END), 0) AS demo_total,
              COALESCE(SUM(CASE WHEN is_demo = 0 AND substr(datetime(created_at, '+2 hours'), 1, 10) = ? THEN 1 ELSE 0 END), 0) AS real_today
       FROM search_history`,
    )
    .get(todayKey) as { real_total: number; demo_total: number; real_today: number };

  const listingCounts = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
              COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected,
              COALESCE(SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END), 0) AS suspended,
              COALESCE(SUM(CASE WHEN status = 'approved' AND is_demo = 0 THEN 1 ELSE 0 END), 0) AS approved_real,
              COALESCE(SUM(CASE WHEN status = 'approved' AND is_demo = 1 THEN 1 ELSE 0 END), 0) AS approved_demo
       FROM businesses`,
    )
    .get() as { total: number; approved: number; pending: number; rejected: number; suspended: number; approved_real: number; approved_demo: number };

  const revenueCents = (
    db.prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM subscription_payments WHERE status = 'complete'").get() as { total: number }
  ).total;

  const openReports = (db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").get() as { c: number }).c;
  const pendingClaims = (db.prepare("SELECT COUNT(*) AS c FROM business_claims WHERE status = 'pending'").get() as { c: number }).c;
  const openRequests = (db.prepare("SELECT COUNT(*) AS c FROM community_requests WHERE status IN ('open','answered')").get() as { c: number }).c;

  // User growth: last 8 weeks, including demo accounts (clearly split).
  const userRows = db.prepare('SELECT created_at, is_demo FROM users').all() as { created_at: string; is_demo: number }[];
  const growth = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(now, -(7 - i) * 7);
    return { label: start.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'UTC' }), start, end: addDays(start, 7), real: 0, demo: 0 };
  });
  const firstGrowthStart = growth[0].start.getTime();
  for (const row of userRows) {
    const t = Date.parse(row.created_at);
    if (t < firstGrowthStart || t > now.getTime() + 60_000) continue;
    const bucket = growth.find((b) => t >= b.start.getTime() && t < b.end.getTime()) ?? growth[growth.length - 1];
    if (row.is_demo) bucket.demo += 1;
    else bucket.real += 1;
  }
  const userGrowth = growth.map((b) => ({ label: b.label, real: b.real, demo: b.demo }));

  // Search activity: last 14 days, real vs demo.
  const searchRows = db
    .prepare("SELECT created_at, is_demo FROM search_history WHERE created_at >= ?")
    .all(addDays(now, -16).toISOString()) as { created_at: string; is_demo: number }[];
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(now, -(13 - i));
    const key = sastParts(date).dateKey;
    return { key, label: dayLabel(key), real: 0, demo: 0 };
  });
  const dayMap = new Map(days.map((d) => [d.key, d]));
  for (const row of searchRows) {
    const bucket = dayMap.get(dayKey(row.created_at));
    if (!bucket) continue;
    if (row.is_demo) bucket.demo += 1;
    else bucket.real += 1;
  }
  const searchActivity = days.map((d) => ({ label: d.label, real: d.real, demo: d.demo }));

  // Popular categories by search interest (real + demo split).
  const categoryRows = db
    .prepare(
      `SELECT c.name, c.color, c.slug, COUNT(sh.id) AS total, COALESCE(SUM(sh.is_demo), 0) AS demo
       FROM search_history sh JOIN categories c ON c.id = sh.category_id
       GROUP BY c.id ORDER BY total DESC LIMIT 7`,
    )
    .all() as { name: string; color: string; slug: string; total: number; demo: number }[];
  const popularCategories = categoryRows.map((c) => ({ name: c.name, color: c.color, slug: c.slug, total: c.total, demo: c.demo }));

  // Revenue by month (last 6 months) from completed Whop payments only.
  const monthKeys = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1, 12));
    return d.toISOString().slice(0, 7);
  });
  const paymentRows = db
    .prepare("SELECT amount_cents, completed_at, created_at FROM subscription_payments WHERE status = 'complete'")
    .all() as { amount_cents: number; completed_at: string | null; created_at: string }[];
  const revenueMonths = monthKeys.map((key) => ({ key, label: monthLabel(key), cents: 0, count: 0 }));
  for (const row of paymentRows) {
    const key = monthKey(row.completed_at || row.created_at);
    const bucket = revenueMonths.find((m) => m.key === key);
    if (bucket) {
      bucket.cents += row.amount_cents;
      bucket.count += 1;
    }
  }
  const revenueByMonth = revenueMonths.map((m) => ({ label: m.label, rands: Math.round(m.cents / 100), payments: m.count }));

  // Business registrations by month (last 6 months, real vs demo).
  const businessRows = db.prepare('SELECT created_at, is_demo FROM businesses').all() as { created_at: string; is_demo: number }[];
  const registrationMonths = monthKeys.map((key) => ({ key, label: monthLabel(key), real: 0, demo: 0 }));
  for (const row of businessRows) {
    const bucket = registrationMonths.find((m) => m.key === monthKey(row.created_at));
    if (!bucket) continue;
    if (row.is_demo) bucket.demo += 1;
    else bucket.real += 1;
  }
  const businessRegistrations = registrationMonths.map((m) => ({ label: m.label, real: m.real, demo: m.demo }));

  const popularSearchRows = db
    .prepare(
      `SELECT normalized_query, MAX(query) AS query, COUNT(*) AS total, COALESCE(SUM(is_demo), 0) AS demo
       FROM search_history GROUP BY normalized_query ORDER BY total DESC LIMIT 8`,
    )
    .all() as { normalized_query: string; query: string; total: number; demo: number }[];
  const popularSearches = popularSearchRows.map((row) => ({ query: row.query, total: row.total, demo: row.demo, real: row.total - row.demo }));

  res.json({
    totals: {
      realUsers: userCounts.real_users,
      demoUsers: userCounts.demo_users,
      freeUsers: Math.max(0, userCounts.real_users - realPremium),
      premiumUsers: realPremium,
      realSearches: searchCounts.real_total,
      demoSearches: searchCounts.demo_total,
      searchesToday: searchCounts.real_today,
      listingsTotal: listingCounts.total,
      listingsApproved: listingCounts.approved,
      listingsApprovedReal: listingCounts.approved_real,
      listingsApprovedDemo: listingCounts.approved_demo,
      listingsPending: listingCounts.pending,
      listingsRejected: listingCounts.rejected,
      listingsSuspended: listingCounts.suspended,
      revenueCents,
      estMrrCents,
      openReports,
      pendingClaims,
      openRequests,
    },
    charts: { userGrowth, searchActivity, popularCategories, revenueByMonth, businessRegistrations },
    popularSearches,
    dataNotes: {
      demoAccounts: userCounts.demo_users,
      demoListings: listingCounts.approved_demo,
      demoSearchRows: searchCounts.demo_total,
      chartNote: 'Charts include clearly marked demo records. Totals for users, searches and listings exclude demo data unless stated.',
    },
  });
});

// ---------------------------------------------------------------------------
// Businesses
// ---------------------------------------------------------------------------

adminRouter.get('/businesses', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const q = typeof req.query.q === 'string' ? escapeLike(req.query.q.trim()) : '';
  const where: string[] = [];
  const params: unknown[] = [];
  if (['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
    where.push('b.status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(b.name LIKE ? OR b.city LIKE ? OR u.email LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.slug, b.city, b.suburb, b.status, b.rejection_reason, b.verified, b.is_demo, b.featured,
              b.created_at, b.updated_at, b.approved_at, b.cover_image_url, c.name AS category_name, c.color AS category_color,
              u.name AS owner_name, u.email AS owner_email
       FROM businesses b JOIN categories c ON c.id = b.category_id LEFT JOIN users u ON u.id = b.owner_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE b.status WHEN 'pending' THEN 0 ELSE 1 END, b.created_at DESC LIMIT 200`,
    )
    .all(...params) as {
    id: string;
    name: string;
    slug: string;
    city: string;
    suburb: string | null;
    status: string;
    rejection_reason: string | null;
    verified: number;
    is_demo: number;
    featured: number;
    created_at: string;
    updated_at: string;
    approved_at: string | null;
    cover_image_url: string | null;
    category_name: string;
    category_color: string;
    owner_name: string | null;
    owner_email: string | null;
  }[];
  const counts = db.prepare('SELECT status, COUNT(*) AS count FROM businesses GROUP BY status').all() as { status: string; count: number }[];
  res.json({
    businesses: rows.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      city: b.city,
      suburb: b.suburb,
      status: b.status,
      rejectionReason: b.rejection_reason,
      verified: Boolean(b.verified),
      isDemo: Boolean(b.is_demo),
      featured: Boolean(b.featured),
      createdAt: b.created_at,
      updatedAt: b.updated_at,
      approvedAt: b.approved_at,
      coverImage: b.cover_image_url,
      category: { name: b.category_name, color: b.category_color },
      owner: b.owner_name ? { name: b.owner_name, email: b.owner_email } : null,
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c.count])),
  });
});

adminRouter.patch('/businesses/:id', (req, res) => {
  const actor = authedUser(req);
  const body = parse(z.object({ action: z.enum(['approve', 'reject', 'suspend', 'restore', 'verify', 'unverify', 'feature', 'unfeature', 'reason']), reason: z.string().trim().max(500).optional() }), req.body);
  const business = db.prepare('SELECT id, name, status, verified, featured FROM businesses WHERE id = ?').get(req.params.id) as
    | { id: string; name: string; status: string; verified: number; featured: number }
    | undefined;
  if (!business) throw new HttpError(404, 'NOT_FOUND', 'Business not found.');
  const now = nowIso();
  switch (body.action) {
    case 'approve':
      db.prepare("UPDATE businesses SET status = 'approved', rejection_reason = NULL, approved_at = COALESCE(approved_at, ?), updated_at = ? WHERE id = ?").run(now, now, business.id);
      break;
    case 'reject': {
      const reason = (body.reason || '').trim();
      if (reason.length < 3) throw new HttpError(400, 'VALIDATION_ERROR', 'Add a short reason so the owner knows what to fix.');
      db.prepare("UPDATE businesses SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE id = ?").run(reason, now, business.id);
      break;
    }
    case 'suspend':
      db.prepare("UPDATE businesses SET status = 'suspended', rejection_reason = ?, updated_at = ? WHERE id = ?").run(body.reason || 'Listing suspended by moderation.', now, business.id);
      break;
    case 'restore':
      db.prepare("UPDATE businesses SET status = 'approved', rejection_reason = NULL, updated_at = ? WHERE id = ?").run(now, business.id);
      break;
    case 'verify':
      db.prepare('UPDATE businesses SET verified = 1, updated_at = ? WHERE id = ?').run(now, business.id);
      break;
    case 'unverify':
      db.prepare('UPDATE businesses SET verified = 0, updated_at = ? WHERE id = ?').run(now, business.id);
      break;
    case 'feature':
      db.prepare('UPDATE businesses SET featured = 1, updated_at = ? WHERE id = ?').run(now, business.id);
      break;
    case 'unfeature':
      db.prepare('UPDATE businesses SET featured = 0, updated_at = ? WHERE id = ?').run(now, business.id);
      break;
    case 'reason':
      db.prepare('UPDATE businesses SET rejection_reason = ?, updated_at = ? WHERE id = ?').run(body.reason || null, now, business.id);
      break;
  }
  if (actor.role === 'moderator' && ['approve', 'reject', 'suspend', 'restore', 'verify', 'unverify'].includes(body.action)) {
    // Moderators may moderate content; this block simply keeps the actor reference meaningful.
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Users and subscriptions
// ---------------------------------------------------------------------------

adminRouter.get('/users', (req, res) => {
  const q = typeof req.query.q === 'string' ? escapeLike(req.query.q.trim()) : '';
  const { dateKey } = sastParts();
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.city, u.suburb, u.is_demo, u.is_suspended, u.created_at,
              ar.role, COALESCE(s.plan, 'free') AS plan, s.billing_cycle, s.status AS subscription_status,
              s.current_period_end, s.cancel_at_period_end, s.provider,
              (SELECT COUNT(*) FROM favourites f WHERE f.user_id = u.id) AS favourite_count,
              (SELECT COUNT(*) FROM businesses b WHERE b.owner_id = u.id) AS business_count,
              (SELECT COALESCE(su.count, 0) FROM search_usage su WHERE su.user_id = u.id AND su.usage_date = ?) AS searches_today
       FROM users u LEFT JOIN admin_roles ar ON ar.user_id = u.id LEFT JOIN subscriptions s ON s.user_id = u.id
       ${q ? 'WHERE u.name LIKE ? OR u.email LIKE ?' : ''}
       ORDER BY u.is_demo ASC, u.created_at DESC LIMIT 200`,
    )
    .all(dateKey, ...(q ? [`%${q}%`, `%${q}%`] : [])) as {
    id: string;
    name: string;
    email: string;
    city: string | null;
    suburb: string | null;
    is_demo: number;
    is_suspended: number;
    created_at: string;
    role: string | null;
    plan: string;
    billing_cycle: string | null;
    subscription_status: string | null;
    current_period_end: string | null;
    cancel_at_period_end: number | null;
    provider: string | null;
    favourite_count: number;
    business_count: number;
    searches_today: number;
  }[];
  res.json({
    users: rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      city: u.city,
      suburb: u.suburb,
      isDemo: Boolean(u.is_demo),
      isSuspended: Boolean(u.is_suspended),
      createdAt: u.created_at,
      role: u.role,
      plan: u.plan,
      billingCycle: u.billing_cycle,
      subscriptionStatus: u.subscription_status,
      currentPeriodEnd: u.current_period_end,
      cancelAtPeriodEnd: Boolean(u.cancel_at_period_end),
      provider: u.provider,
      favouriteCount: u.favourite_count,
      businessCount: u.business_count,
      searchesToday: u.searches_today,
    })),
  });
});

adminRouter.patch('/users/:id', (req, res) => {
  const actor = authedUser(req);
  const body = parse(
    z.object({
      action: z.enum(['grant_premium', 'cancel_premium', 'suspend', 'unsuspend', 'set_role']),
      cycle: z.enum(['monthly', 'yearly']).optional(),
      role: z.enum(['admin', 'moderator', 'none']).optional(),
    }),
    req.body,
  );
  const target = db.prepare('SELECT u.id, u.is_demo, ar.role FROM users u LEFT JOIN admin_roles ar ON ar.user_id = u.id WHERE u.id = ?').get(req.params.id) as
    | { id: string; is_demo: number; role: string | null }
    | undefined;
  if (!target) throw new HttpError(404, 'NOT_FOUND', 'User not found.');
  if (target.id === actor.id && ['suspend', 'set_role'].includes(body.action)) {
    throw new HttpError(400, 'SELF_ACTION', 'You cannot suspend or change the role of your own account.');
  }
  if (target.is_demo) throw new HttpError(400, 'DEMO_ACCOUNT', 'Demo accounts cannot be changed.');
  if (target.role === 'super_admin' && body.action !== 'grant_premium') {
    throw new HttpError(403, 'PROTECTED_ACCOUNT', 'Super administrator accounts are protected.');
  }
  switch (body.action) {
    case 'grant_premium':
      grantPremiumManually(target.id, body.cycle ?? 'monthly', actor.id);
      break;
    case 'cancel_premium':
      revokePremium(target.id);
      break;
    case 'suspend':
      db.prepare('UPDATE users SET is_suspended = 1, updated_at = ? WHERE id = ?').run(nowIso(), target.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      break;
    case 'unsuspend':
      db.prepare('UPDATE users SET is_suspended = 0, updated_at = ? WHERE id = ?').run(nowIso(), target.id);
      break;
    case 'set_role': {
      if (actor.role !== 'super_admin') throw new HttpError(403, 'SUPER_ADMIN_REQUIRED', 'Only a super administrator can change admin roles.');
      const nextRole = body.role ?? 'none';
      if (nextRole === 'none') db.prepare('DELETE FROM admin_roles WHERE user_id = ?').run(target.id);
      else db.prepare('INSERT INTO admin_roles (user_id, role, granted_by, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, granted_by = excluded.granted_by').run(target.id, nextRole, actor.id, nowIso());
      break;
    }
  }
  const updated = db.prepare('SELECT id FROM users WHERE id = ?').get(target.id);
  void updated;
  syncSubscription(target.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

adminRouter.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.description, c.icon, c.color, c.sort_order, c.is_active, c.created_at,
              (SELECT COUNT(*) FROM businesses b WHERE b.category_id = c.id) AS business_count
       FROM categories c ORDER BY c.sort_order, c.name`,
    )
    .all() as { id: string; slug: string; name: string; description: string; icon: string; color: string; sort_order: number; is_active: number; created_at: string; business_count: number }[];
  res.json({
    categories: rows.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      icon: c.icon,
      color: c.color,
      sortOrder: c.sort_order,
      isActive: Boolean(c.is_active),
      businessCount: c.business_count,
    })),
  });
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Enter a category name.').max(60),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().min(10, 'Add a short description.').max(240),
  icon: z.enum(ALLOWED_ICONS as [string, ...string[]]),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #A855F7.'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.post('/categories', requireSuperAdmin, (req, res) => {
  const body = parse(categorySchema, req.body);
  const slug = body.slug ? body.slug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid category slug.');
  if (db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug)) throw new HttpError(409, 'SLUG_EXISTS', 'A category with this slug already exists.');
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories').get() as { m: number }).m;
  const id = randomUUID();
  db.prepare('INSERT INTO categories (id, slug, name, description, icon, color, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, slug, body.name, body.description, body.icon, body.color, body.sortOrder ?? maxOrder + 1, body.isActive === false ? 0 : 1, nowIso(),
  );
  res.status(201).json({ id, slug });
});

adminRouter.patch('/categories/:id', requireSuperAdmin, (req, res) => {
  const body = parse(categorySchema.partial(), req.body);
  const existing = db.prepare('SELECT id FROM categories WHERE id = ?').get(req.params.id);
  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Category not found.');
  const fields: string[] = [];
  const params: unknown[] = [];
  if (body.name !== undefined) { fields.push('name = ?'); params.push(body.name); }
  if (body.description !== undefined) { fields.push('description = ?'); params.push(body.description); }
  if (body.icon !== undefined) { fields.push('icon = ?'); params.push(body.icon); }
  if (body.color !== undefined) { fields.push('color = ?'); params.push(body.color); }
  if (body.sortOrder !== undefined) { fields.push('sort_order = ?'); params.push(body.sortOrder); }
  if (body.isActive !== undefined) { fields.push('is_active = ?'); params.push(body.isActive ? 1 : 0); }
  if (!fields.length) {
    res.json({ ok: true });
    return;
  }
  db.prepare(`UPDATE categories SET ${fields.join(', ')} WHERE id = ?`).run(...params, req.params.id);
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', requireSuperAdmin, (req, res) => {
  const count = (db.prepare('SELECT COUNT(*) AS c FROM businesses WHERE category_id = ?').get(req.params.id) as { c: number }).c;
  if (count > 0) throw new HttpError(409, 'CATEGORY_IN_USE', 'This category has listings. Hide it instead of deleting it.');
  const result = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'NOT_FOUND', 'Category not found.');
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Reports and content moderation
// ---------------------------------------------------------------------------

function reportTargetPreview(type: string, id: string): Record<string, unknown> | null {
  if (type === 'business') {
    const row = db.prepare('SELECT name, slug, status FROM businesses WHERE id = ?').get(id) as { name: string; slug: string; status: string } | undefined;
    return row ? { label: row.name, slug: row.slug, status: row.status } : null;
  }
  if (type === 'review') {
    const row = db
      .prepare('SELECT r.body, r.rating, r.status, b.name AS business_name, b.slug AS business_slug FROM reviews r JOIN businesses b ON b.id = r.business_id WHERE r.id = ?')
      .get(id) as { body: string; rating: number; status: string; business_name: string; business_slug: string } | undefined;
    return row ? { label: `${row.business_name} review (${row.rating}★)`, body: row.body, slug: row.business_slug, status: row.status } : null;
  }
  if (type === 'request') {
    const row = db.prepare('SELECT title, status FROM community_requests WHERE id = ?').get(id) as { title: string; status: string } | undefined;
    return row ? { label: row.title, status: row.status } : null;
  }
  if (type === 'request_response') {
    const row = db
      .prepare('SELECT rr.body, rr.status, r.title, r.id AS request_id FROM request_responses rr JOIN community_requests r ON r.id = rr.request_id WHERE rr.id = ?')
      .get(id) as { body: string; status: string; title: string; request_id: string } | undefined;
    return row ? { label: `Reply on “${row.title}”`, body: row.body, status: row.status, requestId: row.request_id } : null;
  }
  return null;
}

adminRouter.get('/reports', (req, res) => {
  const status = typeof req.query.status === 'string' && ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const rows = db
    .prepare(
      `SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.status, r.admin_notes, r.created_at, r.resolved_at,
              u.name AS reporter_name, u.email AS reporter_email, a.name AS resolver_name
       FROM reports r LEFT JOIN users u ON u.id = r.reporter_id LEFT JOIN users a ON a.id = r.resolved_by
       WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 200`,
    )
    .all(status) as {
    id: string;
    target_type: string;
    target_id: string;
    reason: string;
    details: string | null;
    status: string;
    admin_notes: string | null;
    created_at: string;
    resolved_at: string | null;
    reporter_name: string | null;
    reporter_email: string | null;
    resolver_name: string | null;
  }[];
  const countsRows = db.prepare('SELECT status, COUNT(*) AS count FROM reports GROUP BY status').all() as { status: string; count: number }[];
  res.json({
    reports: rows.map((r) => ({
      id: r.id,
      targetType: r.target_type,
      targetId: r.target_id,
      target: reportTargetPreview(r.target_type, r.target_id),
      reason: r.reason,
      details: r.details,
      status: r.status,
      adminNotes: r.admin_notes,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
      reporter: r.reporter_name ? { name: r.reporter_name, email: r.reporter_email } : null,
      resolverName: r.resolver_name,
    })),
    counts: Object.fromEntries(countsRows.map((c) => [c.status, c.count])),
  });
});

adminRouter.patch('/reports/:id', (req, res) => {
  const actor = authedUser(req);
  const body = parse(z.object({ action: z.enum(['resolve', 'dismiss']), adminNotes: z.string().trim().max(500).optional().default(''), removeContent: z.boolean().optional().default(false) }), req.body);
  const report = db.prepare('SELECT id, target_type, target_id, status FROM reports WHERE id = ?').get(req.params.id) as
    | { id: string; target_type: string; target_id: string; status: string }
    | undefined;
  if (!report) throw new HttpError(404, 'NOT_FOUND', 'Report not found.');
  if (report.status !== 'open') throw new HttpError(409, 'ALREADY_RESOLVED', 'This report was already handled.');
  const now = nowIso();
  db.transaction(() => {
    if (body.action === 'resolve' && body.removeContent) {
      if (report.target_type === 'business') db.prepare("UPDATE businesses SET status = 'suspended', rejection_reason = 'Removed by moderation.', updated_at = ? WHERE id = ?").run(now, report.target_id);
      else if (report.target_type === 'review') db.prepare("UPDATE reviews SET status = 'hidden', updated_at = ? WHERE id = ?").run(now, report.target_id);
      else if (report.target_type === 'request') db.prepare("UPDATE community_requests SET status = 'closed', updated_at = ? WHERE id = ?").run(now, report.target_id);
      else if (report.target_type === 'request_response') db.prepare("UPDATE request_responses SET status = 'hidden' WHERE id = ?").run(report.target_id);
    }
    db.prepare('UPDATE reports SET status = ?, admin_notes = ?, resolved_by = ?, resolved_at = ? WHERE id = ?').run(
      body.action === 'resolve' ? 'resolved' : 'dismissed',
      body.adminNotes || null,
      actor.id,
      now,
      report.id,
    );
  })();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Ownership claims
// ---------------------------------------------------------------------------

adminRouter.get('/claims', (req, res) => {
  const status = typeof req.query.status === 'string' && ['pending', 'approved', 'rejected', 'all'].includes(req.query.status) ? req.query.status : 'pending';
  const rows = db
    .prepare(
      `SELECT cl.id, cl.evidence, cl.status, cl.admin_notes, cl.created_at, cl.reviewed_at,
              b.id AS business_id, b.name AS business_name, b.slug AS business_slug, b.is_demo, b.owner_id,
              u.id AS user_id, u.name AS user_name, u.email AS user_email
       FROM business_claims cl JOIN businesses b ON b.id = cl.business_id JOIN users u ON u.id = cl.user_id
       ${status === 'all' ? '' : 'WHERE cl.status = ?'} ORDER BY cl.created_at DESC LIMIT 200`,
    )
    .all(...(status === 'all' ? [] : [status])) as {
    id: string;
    evidence: string;
    status: string;
    admin_notes: string | null;
    created_at: string;
    reviewed_at: string | null;
    business_id: string;
    business_name: string;
    business_slug: string;
    is_demo: number;
    owner_id: string | null;
    user_id: string;
    user_name: string;
    user_email: string;
  }[];
  res.json({
    claims: rows.map((c) => ({
      id: c.id,
      evidence: c.evidence,
      status: c.status,
      adminNotes: c.admin_notes,
      createdAt: c.created_at,
      reviewedAt: c.reviewed_at,
      business: { id: c.business_id, name: c.business_name, slug: c.business_slug, isDemo: Boolean(c.is_demo), hasOwner: Boolean(c.owner_id) },
      claimant: { id: c.user_id, name: c.user_name, email: c.user_email },
    })),
  });
});

adminRouter.patch('/claims/:id', (req, res) => {
  const actor = authedUser(req);
  const body = parse(z.object({ action: z.enum(['approve', 'reject']), adminNotes: z.string().trim().max(500).optional().default('') }), req.body);
  const claim = db
    .prepare(
      `SELECT cl.id, cl.business_id, cl.user_id, cl.status, b.name, b.is_demo, b.owner_id
       FROM business_claims cl JOIN businesses b ON b.id = cl.business_id WHERE cl.id = ?`,
    )
    .get(req.params.id) as { id: string; business_id: string; user_id: string; status: string; name: string; is_demo: number; owner_id: string | null } | undefined;
  if (!claim) throw new HttpError(404, 'NOT_FOUND', 'Claim not found.');
  if (claim.status !== 'pending') throw new HttpError(409, 'ALREADY_REVIEWED', 'This claim was already reviewed.');
  const now = nowIso();
  if (body.action === 'reject') {
    db.prepare("UPDATE business_claims SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?").run(body.adminNotes || null, actor.id, now, claim.id);
    res.json({ ok: true, status: 'rejected' });
    return;
  }
  if (claim.owner_id) throw new HttpError(409, 'ALREADY_OWNED', 'This listing already has an owner. Reject the claim instead.');
  db.transaction(() => {
    // Reject other pending claims for the same listing.
    db.prepare("UPDATE business_claims SET status = 'rejected', admin_notes = 'Another ownership claim was approved.', reviewed_by = ?, reviewed_at = ? WHERE business_id = ? AND id <> ? AND status = 'pending'").run(actor.id, now, claim.business_id, claim.id);
    db.prepare("UPDATE business_claims SET status = 'approved', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?").run(body.adminNotes || null, actor.id, now, claim.id);
    if (claim.is_demo) {
      // Example listings become a clean pending listing: remove demo reviews and stock images, then ask the owner for real details.
      db.prepare('DELETE FROM reviews WHERE business_id = ? AND is_demo = 1').run(claim.business_id);
      db.prepare('DELETE FROM business_images WHERE business_id = ?').run(claim.business_id);
      db.prepare(
        "UPDATE businesses SET owner_id = ?, is_demo = 0, verified = 1, featured = 0, logo_url = NULL, cover_image_url = NULL, status = 'pending', approved_at = NULL, rejection_reason = NULL, updated_at = ? WHERE id = ?",
      ).run(claim.user_id, now, claim.business_id);
    } else {
      db.prepare("UPDATE businesses SET owner_id = ?, verified = 1, status = 'approved', rejection_reason = NULL, updated_at = ? WHERE id = ?").run(claim.user_id, now, claim.business_id);
    }
  })();
  res.json({ ok: true, status: 'approved', needsEdit: Boolean(claim.is_demo) });
});
