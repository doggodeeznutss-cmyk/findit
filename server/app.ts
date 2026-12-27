import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z, ZodError, type ZodTypeAny } from 'zod';
import { db } from './db';
import {
  authedUser,
  clientIp,
  consumeSearch,
  createSession,
  destroySession,
  getAuthUser,
  getUserById,
  getUsageInfo,
  guestUsageKey,
  requireAuth,
  syncSubscription,
  type AuthUser,
} from './auth';
import { verifyPassword, hashPassword } from './passwords';
import {
  cancelSubscription,
  createWhopCheckout,
  handleWhopWebhook,
  isWhopConfigured,
  resumeSubscription,
} from './payments';
import { advancedFiltersUsed, runSearch, type SearchFilters, type SearchSort } from './search';
import { HttpError, asyncHandler, clampInt, haversineKm, isOpenAt, normalizeEmail, nowIso, optionalNumber, sastParts, slugify } from './utils';
import {
  ALL_CITIES,
  CATEGORY_SEEDS,
  DEMO_QUERIES,
  FEATURED_CITIES,
  PLAN_PRICING,
  PRICE_RANGES,
  PROVINCES,
  findCity,
  findSuburb,
  formatRand,
} from '../src/shared/catalog';
import { adminRouter } from './admin';
import { fetchGooglePhoto } from './ingest/sources';

export const app = express();
const isProd = process.env.NODE_ENV === 'production';
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'data', 'uploads'));
fs.mkdirSync(uploadDir, { recursive: true });

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'", 'data:'],
            objectSrc: ["'none'"],
            frameAncestors: ["'self'"],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

const allowedHosts = new Set<string>(['localhost:5173', '127.0.0.1:5173', 'localhost:3000', '127.0.0.1:3000']);
if (process.env.APP_URL) {
  try {
    allowedHosts.add(new URL(process.env.APP_URL).host);
  } catch {
    /* ignore bad APP_URL */
  }
}

app.use('/api', (req, _res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const host = new URL(origin).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    if (host === req.get('host') || (forwardedHost && host === forwardedHost) || allowedHosts.has(host)) return next();
  } catch {
    /* fall through */
  }
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'same-origin') return next();
  if (process.env.DEBUG_ORIGIN === 'true') {
    console.warn('[origin-block]', JSON.stringify({ origin, host: req.get('host'), xfhost: req.headers['x-forwarded-host'], xff: req.headers['x-forwarded-for'], forwarded: req.headers.forwarded, secFetchSite: req.headers['sec-fetch-site'] }));
  }
  return next(new HttpError(403, 'BAD_ORIGIN', 'This request was blocked for security reasons.'));
});

app.post('/api/payments/whop/webhook', express.raw({ type: 'application/json', limit: '1mb' }), asyncHandler(async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
  const headers = req.headers as Record<string, string>;
  const result = await handleWhopWebhook(raw, headers);
  if (!result.ok) {
    console.warn('[whop] webhook rejected:', result.message);
    res.status(400).send(result.message);
    return;
  }
  res.status(200).send('OK');
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use('/uploads', express.static(uploadDir, { maxAge: '7d', fallthrough: false, index: false }));

const rateLimitHandler = (_req: Request, res: Response) => {
  res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment and try again.' } });
};
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 900, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler });
const searchLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler });
const contentLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 80, standardHeaders: 'draft-7', legacyHeaders: false, handler: rateLimitHandler });
app.use('/api', apiLimiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, 'INVALID_FILE', 'Only JPG, PNG, WebP or GIF images are allowed.'));
  },
});

const AVATAR_COLORS = ['#A855F7', '#00E5C3', '#F472B6', '#38BDF8', '#FBBF24', '#34D399'];

function parseBody<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function publicUser(user: AuthUser) {
  return user;
}

// ---------------------------------------------------------------------------
// Health, discovery metadata and homepage data
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: nowIso() });
});

function categoryList() {
  return db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.description, c.icon, c.color, c.sort_order, c.is_active,
              (SELECT COUNT(*) FROM businesses b WHERE b.category_id = c.id AND b.status = 'approved') AS listing_count
       FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.name`,
    )
    .all() as { id: string; slug: string; name: string; description: string; icon: string; color: string; sort_order: number; is_active: number; listing_count: number }[];
}

function mapCategories() {
  return categoryList().map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    color: c.color,
    listingCount: c.listing_count,
  }));
}

function popularSearches(limit = 8) {
  const rows = db
    .prepare(
      `SELECT sh.normalized_query, MAX(sh.query) AS query, COUNT(*) AS total, COALESCE(SUM(sh.is_demo), 0) AS demo_count,
              c.slug AS category_slug
       FROM search_history sh LEFT JOIN categories c ON c.id = sh.category_id
       GROUP BY sh.normalized_query ORDER BY total DESC, query ASC LIMIT ?`,
    )
    .all(limit) as { normalized_query: string; query: string; total: number; demo_count: number; category_slug: string | null }[];
  return rows.map((row) => ({
    query: row.query,
    count: row.total,
    includesDemo: row.demo_count > 0,
    isExampleOnly: row.demo_count === row.total,
    categorySlug: row.category_slug,
  }));
}

app.get('/api/home', (req, res) => {
  const requestedLocation = typeof req.query.location === 'string' && req.query.location !== 'all' ? req.query.location : null;
  const trending = runSearch({ q: '', location: requestedLocation, limit: 6 }).results;
  const listings = (db.prepare("SELECT COUNT(*) AS c FROM businesses WHERE status = 'approved'").get() as { c: number }).c;
  const realUsers = (db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_demo = 0').get() as { c: number }).c;
  const realSearches = (db.prepare('SELECT COUNT(*) AS c FROM search_history WHERE is_demo = 0').get() as { c: number }).c;
  const cityCounts = db
    .prepare("SELECT city, COUNT(*) AS count FROM businesses WHERE status = 'approved' GROUP BY city")
    .all() as { city: string; count: number }[];
  const cityMap = new Map(cityCounts.map((c) => [c.city.toLowerCase(), c.count]));
  const categories = mapCategories().map((category) => {
    const result = runSearch({ q: '', category: category.slug, location: requestedLocation, limit: 3 });
    return {
      ...category,
      listingCount: result.total,
      topStores: result.results.slice(0, 3).map((b) => ({ name: b.name, slug: b.slug, city: b.city, distanceKm: b.distanceKm })),
    };
  });
  res.json({
    categories,
    trending,
    popularSearches: popularSearches(8),
    locations: FEATURED_CITIES.map((city) => ({ name: city.name, province: city.province, count: cityMap.get(city.name.toLowerCase()) ?? 0 })),
    stats: {
      listings,
      categories: CATEGORY_SEEDS.length,
      cities: cityCounts.length,
      realUsers,
      realSearches,
      demoQueries: DEMO_QUERIES,
    },
  });
});

app.get('/api/categories', (_req, res) => {
  res.json({ categories: mapCategories() });
});

app.get('/api/explore', (_req, res) => {
  const newest = runSearch({ q: '', limit: 8, sort: 'recent' }).results;
  const topRated = runSearch({ q: '', limit: 6, sort: 'rating' }).results;
  const cityRows = db
    .prepare("SELECT city, COUNT(*) AS count FROM businesses WHERE status = 'approved' GROUP BY city ORDER BY count DESC")
    .all() as { city: string; count: number }[];
  const cityMap = new Map(cityRows.map((c) => [c.city.toLowerCase(), c.count]));
  const openRequests = (db.prepare("SELECT COUNT(*) AS c FROM community_requests WHERE status IN ('open','answered')").get() as { c: number }).c;
  res.json({
    categories: mapCategories(),
    newest,
    topRated,
    cityCounts: ALL_CITIES.map((city) => ({
      name: city.name,
      province: city.province,
      count: cityMap.get(city.name.toLowerCase()) ?? 0,
      featured: FEATURED_CITIES.some((f) => f.name === city.name),
    })).filter((c) => c.count > 0 || c.featured),
    openRequests,
  });
});

app.get('/api/discounts', (req, res) => {
  const user = getAuthUser(req);
  const isPremium = Boolean(user && user.subscription && user.subscription.plan === 'premium');
  const location = typeof req.query.location === 'string' && req.query.location !== 'all' ? req.query.location : null;
  const originLat = optionalNumber(req.query.lat);
  const originLng = optionalNumber(req.query.lng);
  const origin = originLat !== null && originLng !== null ? { lat: originLat, lng: originLng } : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'distance';
  const price = typeof req.query.price === 'string' ? req.query.price : 'all';

  const rows = db
    .prepare(
      `SELECT b.id, b.slug, b.name, b.description, b.city, b.suburb, b.address, b.phone, b.email, b.website,
              b.price_range, b.verified, b.is_demo, b.featured, b.cover_image_url, b.logo_url, b.lat, b.lng,
              b.created_at,
              c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
              (SELECT MIN(p.discount_price_cents) FROM business_products p WHERE p.business_id = b.id AND p.discount_price_cents IS NOT NULL) AS best_discount
       FROM businesses b
       JOIN categories c ON c.id = b.category_id
       WHERE b.status = 'approved'
         AND EXISTS (SELECT 1 FROM business_products p WHERE p.business_id = b.id AND p.discount_price_cents IS NOT NULL)`,
    )
    .all() as any[];

  let items = rows.map((r) => {
    const products = db
      .prepare(
        'SELECT id, name, description, price_cents, discount_price_cents, image_url FROM business_products WHERE business_id = ? AND discount_price_cents IS NOT NULL ORDER BY discount_price_cents ASC',
      )
      .all(r.id) as { id: string; name: string; description: string | null; price_cents: number | null; discount_price_cents: number | null; image_url: string | null }[];
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      category: { slug: r.category_slug, name: r.category_name, icon: r.category_icon, color: r.category_color },
      city: r.city,
      suburb: r.suburb,
      address: r.address,
      phone: r.phone,
      email: r.email,
      website: r.website,
      priceRange: r.price_range,
      verified: Boolean(r.verified),
      isDemo: Boolean(r.is_demo),
      featured: Boolean(r.featured),
      coverImage: r.cover_image_url,
      logoUrl: r.logo_url,
      lat: r.lat,
      lng: r.lng,
      ratingAvg: null,
      ratingCount: 0,
      distanceKm: r.lat !== null && r.lng !== null && origin ? haversineKm(origin, { lat: r.lat, lng: r.lng }) : null,
      createdAt: r.created_at,
      bestDiscountCents: r.best_discount,
      discountedProducts: products.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        priceCents: p.price_cents,
        discountPriceCents: p.discount_price_cents,
        imageUrl: p.image_url,
      })),
    };
  });

  if (location) {
    items = items.filter((b) => b.city.toLowerCase() === location.toLowerCase());
  }

  if (q) {
    items = items.filter((b) =>
      b.name.toLowerCase().includes(q) ||
      b.discountedProducts.some((p) => p.name.toLowerCase().includes(q)),
    );
  }

  if (price !== 'all') {
    items = items
      .map((b) => {
        const filtered = b.discountedProducts.filter((p) => priceMatches(p.discountPriceCents, price));
        if (!filtered.length) return null;
        const best = Math.min(...filtered.map((p) => p.discountPriceCents ?? Number.POSITIVE_INFINITY));
        return { ...b, discountedProducts: filtered, bestDiscountCents: best };
      })
      .filter((b): b is NonNullable<typeof b> => b !== null);
  }

  if (isPremium) {
    if (sort === 'discount') {
      items.sort((a, b) => {
        const da = a.bestDiscountCents ?? Number.POSITIVE_INFINITY;
        const dbv = b.bestDiscountCents ?? Number.POSITIVE_INFINITY;
        if (da !== dbv) return da - dbv;
        return a.name.localeCompare(b.name);
      });
    } else {
      items.sort((a, b) => {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const dbv = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== dbv) return da - dbv;
        return (a.bestDiscountCents ?? Number.POSITIVE_INFINITY) - (b.bestDiscountCents ?? Number.POSITIVE_INFINITY);
      });
    }
  } else {
    items.sort((a, b) => a.name.localeCompare(b.name));
  }

  res.json({ results: items, total: items.length, isPremium });
});

app.get('/api/deal-of-the-day', (req, res) => {
  const originLat = optionalNumber(req.query.lat);
  const originLng = optionalNumber(req.query.lng);
  const origin = originLat !== null && originLng !== null ? { lat: originLat, lng: originLng } : null;

  const rows = db
    .prepare(
      `SELECT p.id AS product_id, p.name AS product_name, p.price_cents, p.discount_price_cents, p.image_url,
              b.name AS store_name, b.slug AS store_slug, b.city AS store_city, b.lat, b.lng
       FROM business_products p
       JOIN businesses b ON b.id = p.business_id
       WHERE b.status = 'approved' AND p.discount_price_cents IS NOT NULL`,
    )
    .all() as {
    product_id: string;
    product_name: string;
    price_cents: number | null;
    discount_price_cents: number;
    image_url: string | null;
    store_name: string;
    store_slug: string;
    store_city: string;
    lat: number | null;
    lng: number | null;
  }[];

  const ranked = rows
    .map((r) => {
      const distanceKm = origin && r.lat !== null && r.lng !== null ? haversineKm(origin, { lat: r.lat, lng: r.lng }) : Number.POSITIVE_INFINITY;
      return { r, distanceKm, discountCents: r.discount_price_cents ?? Number.POSITIVE_INFINITY };
    })
    .sort((a, b) => {
      if (origin && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.discountCents - b.discountCents;
    });

  const best = ranked[0];
  res.json({
    deal: best
      ? {
          store: { name: best.r.store_name, slug: best.r.store_slug, city: best.r.store_city },
          product: {
            id: best.r.product_id,
            name: best.r.product_name,
            priceCents: best.r.price_cents,
            discountPriceCents: best.r.discount_price_cents,
            imageUrl: best.r.image_url,
          },
          distanceKm: Number.isFinite(best.distanceKm) ? best.distanceKm : null,
        }
      : null,
  });
});

function priceMatches(cents: number | null, range: string): boolean {
  if (cents === null) return false;
  if (range === 'under500') return cents < 50000;
  if (range === '500to2000') return cents >= 50000 && cents <= 200000;
  if (range === 'over2000') return cents > 200000;
  return true;
}

// ---------------------------------------------------------------------------
// Authentication and account
// ---------------------------------------------------------------------------

const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(100, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(60),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  password: passwordSchema,
});

app.post(
  '/api/auth/register',
  registerLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(registerSchema, req.body);
    const email = normalizeEmail(body.email);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new HttpError(409, 'EMAIL_IN_USE', 'An account with this email already exists. Try signing in.');
    const id = randomUUID();
    const now = nowIso();
    db.transaction(() => {
      db.prepare(
        'INSERT INTO users (id, email, password_hash, name, avatar_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(id, email, hashPassword(body.password), body.name, AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)], now, now);
      db.prepare("INSERT INTO subscriptions (id, user_id, plan, status) VALUES (?, ?, 'free', 'active')").run(randomUUID(), id);
    })();
    createSession(res, id, req);
    res.status(201).json({ user: getUserById(id) });
  }),
);

app.post(
  '/api/auth/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(z.object({ email: z.string().trim().email(), password: z.string().min(1).max(200) }), req.body);
    const email = normalizeEmail(body.email);
    const row = db
      .prepare('SELECT id, password_hash, is_suspended FROM users WHERE email = ?')
      .get(email) as { id: string; password_hash: string; is_suspended: number } | undefined;
    if (!row || !verifyPassword(body.password, row.password_hash)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    if (row.is_suspended) throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended. Contact support for help.');
    createSession(res, row.id, req);
    res.json({ user: getUserById(row.id) });
  }),
);

app.post('/api/auth/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: getAuthUser(req) });
});

app.patch(
  '/api/account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(
      z.object({
        name: z.string().trim().min(2, 'Enter your name.').max(60),
        phone: z.string().trim().max(30).optional().default(''),
        city: z.string().trim().max(80).optional().default(''),
        suburb: z.string().trim().max(80).optional().default(''),
      }),
      req.body,
    );
    if (body.phone && !/^[0-9+()\s-]{7,30}$/.test(body.phone)) throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid phone number.');
    db.prepare('UPDATE users SET name = ?, phone = ?, city = ?, suburb = ?, updated_at = ? WHERE id = ?').run(
      body.name,
      body.phone || null,
      body.city || null,
      body.suburb || null,
      nowIso(),
      user.id,
    );
    res.json({ user: getAuthUser(req) });
  }),
);

app.post(
  '/api/account/password',
  requireAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(
      z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }),
      req.body,
    );
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(body.currentPassword, row.password_hash)) {
      throw new HttpError(400, 'INVALID_PASSWORD', 'Your current password is incorrect.');
    }
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(body.newPassword), nowIso(), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    createSession(res, user.id, req);
    res.json({ ok: true });
  }),
);

app.delete(
  '/api/account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    if (user.role) throw new HttpError(403, 'ADMIN_ACCOUNT', 'Administrator accounts cannot be deleted here.');
    const body = parseBody(z.object({ password: z.string().min(1) }), req.body);
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(body.password, row.password_hash)) throw new HttpError(400, 'INVALID_PASSWORD', 'Your password is incorrect.');
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    destroySession(req, res);
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Search and discovery
// ---------------------------------------------------------------------------

const SORTS: SearchSort[] = ['relevance', 'distance', 'rating', 'price', 'recent'];

function parseSearchQuery(req: Request, q: string): SearchFilters {
  const get = (key: string): string | undefined => (typeof req.query[key] === 'string' ? (req.query[key] as string) : undefined);
  const categoryRaw = get('category');
  const locationRaw = get('location');
  const priceRaw = get('price');
  const price = priceRaw ? clampInt(priceRaw, 1, 3, 0) : 0;
  const minRatingRaw = optionalNumber(get('minRating'));
  const radiusRaw = optionalNumber(get('radiusKm'));
  const hasRadiusParam = Object.prototype.hasOwnProperty.call(req.query, 'radiusKm');
  return {
    q,
    category: categoryRaw === 'all' ? 'all' : categoryRaw || null,
    location: locationRaw === 'all' ? 'all' : locationRaw || null,
    suburb: get('suburb') ?? undefined,
    price: price >= 1 ? price : null,
    minRating: minRatingRaw && minRatingRaw > 0 ? Math.min(5, minRatingRaw) : null,
    openNow: get('openNow') === 'true',
    verified: get('verified') === 'true',
    radiusKm: hasRadiusParam ? (radiusRaw && radiusRaw > 0 ? Math.min(100, radiusRaw) : null) : undefined,
    sort: oneOf(get('sort'), SORTS, 'relevance'),
    page: clampInt(get('page'), 1, 500, 1),
    limit: clampInt(get('limit'), 1, 24, 8),
  };
}

function assertPremiumFilters(user: AuthUser | null, filters: Pick<SearchFilters, 'minRating' | 'openNow' | 'verified'>) {
  if (advancedFiltersUsed(filters) && user?.subscription.plan !== 'premium') {
    throw new HttpError(403, 'PREMIUM_REQUIRED', 'Rating, open-now and verified-only filters are part of FindIt Premium.', {
      upgradeUrl: '/pricing',
    });
  }
}

app.get('/api/discover', (req, res) => {
  const user = getAuthUser(req);
  const filters = parseSearchQuery(req, '');
  assertPremiumFilters(user, filters);
  const lat = optionalNumber(req.query.lat);
  const lng = optionalNumber(req.query.lng);
  if (lat !== null && lng !== null) {
    filters.lat = lat;
    filters.lng = lng;
  }
  const result = runSearch(filters);
  const usageKey = user ? `u:${user.id}` : guestUsageKey(req);
  res.json({
    ...result,
    searchId: null,
    usage: getUsageInfo(user?.id ?? null, usageKey, user?.subscription.plan ?? 'free'),
    context: { lat: filters.lat ?? null, lng: filters.lng ?? null, radiusKm: filters.radiusKm ?? null, location: filters.location ?? null },
  });
});

const searchBodySchema = z.object({
  q: z.string().trim().min(1, 'Enter something to search for.').max(160, 'Search text is too long.'),
  location: z.string().trim().max(80).optional().nullable(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().finite().min(1).max(100).optional().nullable(),
  sort: z.enum(SORTS as [SearchSort, ...SearchSort[]]).optional().default('relevance'),
});

app.post(
  '/api/search',
  searchLimiter,
  asyncHandler(async (req, res) => {
    const body = parseBody(searchBodySchema, req.body);
    const user = getAuthUser(req);
    const { usage, usageKey } = consumeSearch(req, user);
    const locationInput = body.location && body.location !== 'all' ? body.location : null;
    const context = {
      q: body.q,
      location: locationInput,
      lat: body.lat ?? null,
      lng: body.lng ?? null,
      radiusKm: body.radiusKm ?? null,
    };
    const result = runSearch({
      q: body.q,
      location: locationInput ?? 'all',
      lat: context.lat,
      lng: context.lng,
      radiusKm: context.radiusKm,
      limit: 8,
      sort: body.sort,
      preferIntentLocation: true,
    });
    const id = randomUUID();
    const categoryId = result.intent?.categorySlug
      ? ((db.prepare('SELECT id FROM categories WHERE slug = ?').get(result.intent.categorySlug) as { id: string } | undefined)?.id ?? null)
      : null;
    db.prepare(
      `INSERT INTO search_history (id, user_id, usage_key, query, normalized_query, detected_location, category_id, results_count, context_json, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(
      id,
      user?.id ?? null,
      usageKey,
      body.q,
      body.q.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(),
      result.intent?.location ?? null,
      categoryId,
      result.total,
      JSON.stringify(context),
      nowIso(),
    );
    res.json({ ...result, searchId: id, usage, context });
  }),
);

app.get('/api/search/:id/results', (req, res) => {
  const row = db
    .prepare('SELECT id, user_id, usage_key, query, context_json, is_demo FROM search_history WHERE id = ?')
    .get(req.params.id) as
    | { id: string; user_id: string | null; usage_key: string; query: string; context_json: string | null; is_demo: number }
    | undefined;
  const user = getAuthUser(req);
  const usageKey = user ? `u:${user.id}` : guestUsageKey(req);
  const allowed = row && !row.is_demo && (user ? row.user_id === user.id : row.user_id === null && row.usage_key === usageKey);
  if (!row || !allowed) throw new HttpError(404, 'SEARCH_NOT_FOUND', 'That search session has expired. Run the search again.');

  let context: { location?: string | null; lat?: number | null; lng?: number | null; radiusKm?: number | null } = {};
  try {
    context = JSON.parse(row.context_json || '{}');
  } catch {
    context = {};
  }
  const filters = parseSearchQuery(req, row.query);
  const queryLat = optionalNumber(req.query.lat);
  const queryLng = optionalNumber(req.query.lng);
  filters.lat = queryLat !== null && queryLng !== null ? queryLat : context.lat ?? null;
  filters.lng = queryLat !== null && queryLng !== null ? queryLng : context.lng ?? null;
  if (filters.radiusKm === undefined) filters.radiusKm = context.radiusKm ?? null;
  assertPremiumFilters(user, filters);
  const result = runSearch(filters);
  res.json({
    ...result,
    searchId: row.id,
    usage: getUsageInfo(user?.id ?? null, usageKey, user?.subscription.plan ?? 'free'),
    context: { lat: context.lat ?? null, lng: context.lng ?? null, radiusKm: context.radiusKm ?? null, location: context.location ?? null },
  });
});

app.get('/api/search-history', requireAuth, (req, res) => {
  const user = authedUser(req);
  if (syncSubscription(user.id).plan !== 'premium') {
    throw new HttpError(403, 'PREMIUM_REQUIRED', 'Search history is a FindIt Premium feature.');
  }
  const rows = db
    .prepare(
      `SELECT sh.id, sh.query, sh.detected_location, sh.results_count, sh.created_at, c.name AS category_name
       FROM search_history sh LEFT JOIN categories c ON c.id = sh.category_id
       WHERE sh.user_id = ? AND sh.is_demo = 0 ORDER BY sh.created_at DESC LIMIT 50`,
    )
    .all(user.id) as { id: string; query: string; detected_location: string | null; results_count: number; created_at: string; category_name: string | null }[];
  res.json({
    history: rows.map((r) => ({
      id: r.id,
      query: r.query,
      location: r.detected_location,
      resultsCount: r.results_count,
      createdAt: r.created_at,
      categoryName: r.category_name,
    })),
  });
});

// ---------------------------------------------------------------------------
// Favourites
// ---------------------------------------------------------------------------

type FavouriteRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  city: string;
  suburb: string | null;
  address: string | null;
  cover_image_url: string | null;
  logo_url: string | null;
  price_range: number;
  verified: number;
  is_demo: number;
  featured: number;
  category_slug: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  rating_avg: number | null;
  rating_count: number;
  saved_at: string;
};

function favouriteCard(row: FavouriteRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: { slug: row.category_slug, name: row.category_name, icon: row.category_icon, color: row.category_color },
    city: row.city,
    suburb: row.suburb,
    address: row.address,
    priceRange: row.price_range,
    verified: Boolean(row.verified),
    isDemo: Boolean(row.is_demo),
    featured: Boolean(row.featured),
    coverImage: row.cover_image_url,
    logoUrl: row.logo_url,
    ratingAvg: row.rating_avg ?? null,
    ratingCount: row.rating_count,
    savedAt: row.saved_at,
  };
}

app.get('/api/favourites', requireAuth, (req, res) => {
  const user = authedUser(req);
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.slug, b.description, b.city, b.suburb, b.address, b.cover_image_url, b.logo_url,
              b.price_range, b.verified, b.is_demo, b.featured, c.slug AS category_slug, c.name AS category_name,
              c.icon AS category_icon, c.color AS category_color,
              (SELECT AVG(r.rating) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_avg,
              (SELECT COUNT(*) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_count,
              f.created_at AS saved_at
       FROM favourites f JOIN businesses b ON b.id = f.business_id JOIN categories c ON c.id = b.category_id
       WHERE f.user_id = ? AND b.status = 'approved' ORDER BY f.created_at DESC`,
    )
    .all(user.id) as FavouriteRow[];
  res.json({
    favourites: rows.map(favouriteCard),
    limit: user.subscription.plan === 'premium' ? null : PLAN_PRICING.free.favouriteLimit,
  });
});

app.post('/api/favourites/:businessId', requireAuth, (req, res) => {
  const user = authedUser(req);
  const business = db.prepare("SELECT id FROM businesses WHERE id = ? AND status = 'approved'").get(req.params.businessId) as { id: string } | undefined;
  if (!business) throw new HttpError(404, 'NOT_FOUND', 'That listing is not available.');
  const plan = syncSubscription(user.id).plan;
  const result = db.transaction(() => {
    const existing = db.prepare('SELECT 1 AS ok FROM favourites WHERE user_id = ? AND business_id = ?').get(user.id, business.id);
    if (existing) {
      const count = (db.prepare('SELECT COUNT(*) AS c FROM favourites WHERE user_id = ?').get(user.id) as { c: number }).c;
      return { count, created: false };
    }
    const count = (db.prepare('SELECT COUNT(*) AS c FROM favourites WHERE user_id = ?').get(user.id) as { c: number }).c;
    if (plan !== 'premium' && count >= PLAN_PRICING.free.favouriteLimit) {
      throw new HttpError(403, 'FAVOURITE_LIMIT', 'Free accounts can save up to 5 favourites. Upgrade to FindIt Premium for unlimited saves.', {
        limit: PLAN_PRICING.free.favouriteLimit,
      });
    }
    db.prepare('INSERT INTO favourites (user_id, business_id) VALUES (?, ?)').run(user.id, business.id);
    return { count: count + 1, created: true };
  })();
  res.status(result.created ? 201 : 200).json({ favourited: true, count: result.count });
});

app.delete('/api/favourites/:businessId', requireAuth, (req, res) => {
  const user = authedUser(req);
  db.prepare('DELETE FROM favourites WHERE user_id = ? AND business_id = ?').run(user.id, req.params.businessId);
  const count = (db.prepare('SELECT COUNT(*) AS c FROM favourites WHERE user_id = ?').get(user.id) as { c: number }).c;
  res.json({ favourited: false, count });
});

// ---------------------------------------------------------------------------
// Listing profiles and reviews
// ---------------------------------------------------------------------------

type BusinessDetailRow = {
  id: string;
  owner_id: string | null;
  name: string;
  slug: string;
  description: string;
  address: string | null;
  province: string;
  city: string;
  suburb: string | null;
  postal_code: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  source_url: string | null;
  source_label: string | null;
  instagram: string | null;
  facebook: string | null;
  whatsapp: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  price_range: number;
  verified: number;
  is_demo: number;
  featured: number;
  status: string;
  rejection_reason: string | null;
  view_count: number;
  created_at: string;
  updated_at: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  owner_name: string | null;
  rating_avg: number | null;
  rating_count: number;
  auto_ingested: number;
  last_synced_at: string | null;
};

function loadBusinessDetail(slug: string): BusinessDetailRow | undefined {
  return db
    .prepare(
      `SELECT b.id, b.owner_id, b.name, b.slug, b.description, b.address, b.province, b.city, b.suburb, b.postal_code,
              b.lat, b.lng, b.phone, b.email, b.website, b.source_url, b.source_label, b.instagram, b.facebook, b.whatsapp, b.logo_url, b.cover_image_url,
              b.price_range, b.verified, b.is_demo, b.featured, b.status, b.rejection_reason, b.view_count, b.created_at, b.updated_at,
              b.auto_ingested, b.last_synced_at,
              b.category_id, c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
              u.name AS owner_name,
              (SELECT AVG(r.rating) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_avg,
              (SELECT COUNT(*) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_count
       FROM businesses b JOIN categories c ON c.id = b.category_id LEFT JOIN users u ON u.id = b.owner_id
       WHERE b.slug = ?`,
    )
    .get(slug) as BusinessDetailRow | undefined;
}

function listReviews(businessId: string) {
  const rows = db
    .prepare(
      `SELECT r.id, r.rating, r.body, r.owner_response, r.owner_response_at, r.is_demo, r.created_at, r.updated_at,
              u.name AS author_name, u.avatar_color AS author_color
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.business_id = ? AND r.status = 'published' ORDER BY r.created_at DESC`,
    )
    .all(businessId) as {
    id: string;
    rating: number;
    body: string;
    owner_response: string | null;
    owner_response_at: string | null;
    is_demo: number;
    created_at: string;
    updated_at: string;
    author_name: string;
    author_color: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    body: r.body,
    ownerResponse: r.owner_response,
    ownerResponseAt: r.owner_response_at,
    isExample: Boolean(r.is_demo),
    createdAt: r.created_at,
    author: { name: r.author_name, color: r.author_color },
  }));
}

function listServices(businessId: string) {
  return db.prepare('SELECT id, name, description FROM business_services WHERE business_id = ? ORDER BY sort_order').all(businessId) as {
    id: string;
    name: string;
    description: string | null;
  }[];
}

function listProducts(businessId: string) {
  const rows = db
    .prepare(
      `SELECT id, name, description, price_cents, discount_price_cents, image_url, source_url, image_illustrative, auto_ingested, last_seen_at
       FROM business_products WHERE business_id = ? ORDER BY sort_order`,
    )
    .all(businessId) as {
    id: string;
    name: string;
    description: string | null;
    price_cents: number | null;
    discount_price_cents: number | null;
    image_url: string | null;
    source_url: string | null;
    image_illustrative: number;
    auto_ingested: number;
    last_seen_at: string | null;
  }[];
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    priceCents: p.price_cents,
    discountPriceCents: p.discount_price_cents,
    imageUrl: p.image_url,
    sourceUrl: p.source_url,
    imageIllustrative: Boolean(p.image_illustrative),
    autoCollected: Boolean(p.auto_ingested),
    lastCheckedAt: p.auto_ingested ? p.last_seen_at : null,
  }));
}

app.get('/api/businesses/:slug', (req, res) => {
  const row = loadBusinessDetail(req.params.slug);
  const user = getAuthUser(req);
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'We could not find that listing.');
  const isOwner = Boolean(user && row.owner_id === user.id);
  const isAdmin = Boolean(user?.role);
  if (row.status !== 'approved' && !isOwner && !isAdmin) {
    throw new HttpError(404, 'NOT_FOUND', 'We could not find that listing.');
  }

  if (row.status === 'approved' && (!user || !isOwner)) {
    db.prepare('UPDATE businesses SET view_count = view_count + 1 WHERE id = ?').run(row.id);
    db.prepare("INSERT INTO business_events (id, business_id, event_type, created_at) VALUES (?, ?, 'view', ?)").run(randomUUID(), row.id, nowIso());
    if (!row.is_demo) {
      const now = nowIso();
      const title = 'FindIt got you a new viewer';
      const body = `Someone opened your listing “${row.name}” on FindIt.`;
      const unread = db
        .prepare("SELECT id FROM notifications WHERE business_id = ? AND kind = 'viewer' AND read_at IS NULL ORDER BY created_at DESC LIMIT 1")
        .get(row.id) as { id: string } | undefined;
      if (unread) {
        db.prepare('UPDATE notifications SET title = ?, body = ?, created_at = ? WHERE id = ?').run(title, body, now, unread.id);
      } else {
        db.prepare(
          "INSERT INTO notifications (id, user_id, business_id, kind, title, body, created_at) VALUES (?, ?, ?, 'viewer', ?, ?, ?)",
        ).run(randomUUID(), row.owner_id, row.id, title, body, now);
      }
    }
  }

  const hours = db
    .prepare('SELECT day_of_week, open_time, close_time, closed FROM business_hours WHERE business_id = ? ORDER BY day_of_week')
    .all(row.id) as { day_of_week: number; open_time: string | null; close_time: string | null; closed: number }[];
  const images = db
    .prepare('SELECT id, url, alt FROM business_images WHERE business_id = ? ORDER BY sort_order, created_at')
    .all(row.id) as { id: string; url: string; alt: string | null }[];
  const reviews = listReviews(row.id);
  const services = listServices(row.id);
  const products = listProducts(row.id);
  const favourited = user
    ? Boolean(db.prepare('SELECT 1 AS ok FROM favourites WHERE user_id = ? AND business_id = ?').get(user.id, row.id))
    : false;
  const pendingClaim = user
    ? Boolean(db.prepare("SELECT 1 AS ok FROM business_claims WHERE business_id = ? AND user_id = ? AND status = 'pending'").get(row.id, user.id))
    : false;

  const similar = row.status === 'approved'
    ? runSearch({ q: '', category: row.category_slug, location: 'all', limit: 4, sort: 'rating' })
        .results.filter((item) => item.id !== row.id)
        .slice(0, 3)
    : [];

  const hoursForOpen = hours.map((h) => ({ dayOfWeek: h.day_of_week, openTime: h.open_time, closeTime: h.close_time, closed: Boolean(h.closed) }));
  res.json({
    business: {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      address: row.address,
      province: row.province,
      city: row.city,
      suburb: row.suburb,
      postalCode: row.postal_code,
      lat: row.lat,
      lng: row.lng,
      phone: row.phone,
      email: row.email,
      website: row.website,
      sourceUrl: row.source_url,
      sourceLabel: row.source_label,
      instagram: row.instagram,
      facebook: row.facebook,
      whatsapp: row.whatsapp,
      logoUrl: row.logo_url,
      coverImage: row.cover_image_url,
      priceRange: row.price_range,
      verified: Boolean(row.verified),
      isDemo: Boolean(row.is_demo),
      featured: Boolean(row.featured),
      status: row.status,
      rejectionReason: row.rejection_reason,
      viewCount: row.view_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      autoCollected: Boolean(row.auto_ingested),
      lastCheckedAt: row.auto_ingested ? row.last_synced_at : null,
      category: { id: row.category_id, slug: row.category_slug, name: row.category_name, icon: row.category_icon, color: row.category_color },
      ownerName: row.owner_name,
      ratingAvg: row.rating_avg,
      ratingCount: row.rating_count,
      hours: hoursForOpen,
      images: images.map((i) => ({ id: i.id, url: i.url, alt: i.alt })),
      reviews,
      services,
      products,
      isOwner,
      isAdmin,
      favourited,
      pendingClaim,
      similar,
      isOpenNow: isOpenAt(hoursForOpen),
    },
  });
});

// ---------------------------------------------------------------------------
// Billing and premium
// ---------------------------------------------------------------------------

app.get('/api/billing/config', (_req, res) => {
  res.json({ provider: 'whop', configured: isWhopConfigured() });
});

app.post(
  '/api/billing/checkout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ plan: z.enum(['premium']), billingCycle: z.enum(['monthly']) }), req.body);
    const result = await createWhopCheckout(user.id, body.plan, body.billingCycle);
    res.json(result);
  }),
);

app.post('/api/billing/cancel', requireAuth, asyncHandler(async (req, res) => {
  const user = authedUser(req);
  const result = cancelSubscription(user.id);
  res.json(result);
}));

app.post('/api/billing/resume', requireAuth, asyncHandler(async (req, res) => {
  const user = authedUser(req);
  const result = resumeSubscription(user.id);
  res.json(result);
}));

// ---------------------------------------------------------------------------
// Admin routes
// ---------------------------------------------------------------------------

app.use('/api/admin', adminRouter);

// ---------------------------------------------------------------------------
// SPA fallback
// ---------------------------------------------------------------------------

const distDir = path.join(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.extra || {}) } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.issues[0]?.message || 'Please check your input.' } });
    return;
  }
  console.error('[unhandled]', err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
});
