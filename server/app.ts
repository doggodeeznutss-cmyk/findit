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
    // Behind a reverse proxy the public Host may arrive in X-Forwarded-Host while
    // req.get('host') is the internal upstream address. Accept only the matching
    // public host, the direct host, or the configured allow-list.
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
  // Category counts and the 3 closest stores follow the selected town, including the nearby-store fallback,
  // so each card matches the results page.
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
  // A "near me" request can replace the stored coordinates for this view.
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
      // Refresh (or repeat visits) while a viewer message is unread keeps one message per listing.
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

  const hoursForOpen = hours.map((h) => ({ dayOfWeek: h.day_of_week, openTime: h.open_time, closeTime: h.close_time, closed: h.closed }));
  res.json({
    business: {
      id: row.id,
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
      rejectionReason: isOwner ? row.rejection_reason : null,
      viewCount: row.view_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      autoCollected: Boolean(row.auto_ingested),
      lastSyncedAt: row.last_synced_at,
      category: { slug: row.category_slug, name: row.category_name, icon: row.category_icon, color: row.category_color },
      ownerId: isOwner ? user?.id : undefined,
      ownerName: row.owner_name,
      isOwner,
      hasOwner: Boolean(row.owner_id),
      pendingClaim,
      isOpenNow: isOpenAt(hoursForOpen),
      rating: { average: row.rating_avg, count: row.rating_count, isExample: Boolean(row.is_demo) },
      hours: hours.map((h) => ({ dayOfWeek: h.day_of_week, openTime: h.open_time, closeTime: h.close_time, closed: Boolean(h.closed) })),
      images,
      services,
      products,
      reviews,
      similar,
      favourited,
    },
  });
});

function listNotifications(userId: string) {
  const rows = db
    .prepare(
      `SELECT n.id, n.kind, n.title, n.body, n.read_at, n.created_at, b.name AS business_name, b.slug AS business_slug
       FROM notifications n JOIN businesses b ON b.id = n.business_id
       WHERE n.user_id = ? OR b.owner_id = ? ORDER BY n.created_at DESC LIMIT 40`,
    )
    .all(userId, userId) as {
    id: string;
    kind: string;
    title: string;
    body: string;
    read_at: string | null;
    created_at: string;
    business_name: string;
    business_slug: string;
  }[];
  return rows.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    readAt: n.read_at,
    createdAt: n.created_at,
    business: { name: n.business_name, slug: n.business_slug },
  }));
}

app.get('/api/notifications', requireAuth, (req, res) => {
  const user = authedUser(req);
  const notifications = listNotifications(user.id);
  res.json({ notifications, unreadCount: notifications.filter((n) => !n.readAt).length });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  const user = authedUser(req);
  db.prepare(
    `UPDATE notifications SET read_at = ? WHERE read_at IS NULL AND (user_id = ? OR business_id IN (SELECT id FROM businesses WHERE owner_id = ?))`,
  ).run(nowIso(), user.id, user.id);
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
  const user = authedUser(req);
  const row = db
    .prepare(
      `SELECT n.id, n.read_at FROM notifications n JOIN businesses b ON b.id = n.business_id WHERE n.id = ? AND (n.user_id = ? OR b.owner_id = ?)`,
    )
    .get(req.params.id, user.id, user.id) as { id: string; read_at: string | null } | undefined;
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Notification not found.');
  if (!row.read_at) db.prepare('UPDATE notifications SET read_at = ? WHERE id = ?').run(nowIso(), row.id);
  res.json({ ok: true });
});

app.post('/api/businesses/:slug/events', (req, res) => {
  const body = parseBody(z.object({ type: z.enum(['contact', 'website', 'directions']) }), req.body);
  const business = db.prepare("SELECT id FROM businesses WHERE slug = ? AND status = 'approved'").get(req.params.slug) as { id: string } | undefined;
  if (!business) throw new HttpError(404, 'NOT_FOUND', 'That listing is not available.');
  db.prepare('INSERT INTO business_events (id, business_id, event_type, created_at) VALUES (?, ?, ?, ?)').run(randomUUID(), business.id, body.type, nowIso());
  res.json({ ok: true });
});

app.post(
  '/api/businesses/:slug/reviews',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().min(10, 'Write at least 10 characters.').max(1500) }), req.body);
    const business = db.prepare('SELECT id, owner_id, is_demo, status FROM businesses WHERE slug = ?').get(req.params.slug) as
      | { id: string; owner_id: string | null; is_demo: number; status: string }
      | undefined;
    if (!business || business.status !== 'approved') throw new HttpError(404, 'NOT_FOUND', 'That listing is not available.');
    if (business.is_demo) throw new HttpError(400, 'DEMO_LISTING', 'Example listings are illustrations and cannot receive new reviews.');
    if (business.owner_id === user.id) throw new HttpError(400, 'OWN_LISTING', 'You cannot review your own business.');
    const existing = db.prepare('SELECT id FROM reviews WHERE business_id = ? AND user_id = ?').get(business.id, user.id);
    if (existing) throw new HttpError(409, 'REVIEW_EXISTS', 'You have already reviewed this business.');
    const id = randomUUID();
    const now = nowIso();
    db.prepare("INSERT INTO reviews (id, business_id, user_id, rating, body, status, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'published', 0, ?, ?)").run(
      id,
      business.id,
      user.id,
      body.rating,
      body.body,
      now,
      now,
    );
    const review = listReviews(business.id).find((r) => r.id === id);
    res.status(201).json({ review });
  }),
);

app.post(
  '/api/reviews/:id/respond',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ body: z.string().trim().min(5, 'Write a short response.').max(1000) }), req.body);
    const review = db
      .prepare(
        `SELECT r.id, r.business_id, b.owner_id FROM reviews r JOIN businesses b ON b.id = r.business_id WHERE r.id = ? AND r.status = 'published'`,
      )
      .get(req.params.id) as { id: string; business_id: string; owner_id: string | null } | undefined;
    if (!review) throw new HttpError(404, 'NOT_FOUND', 'Review not found.');
    if (review.owner_id !== user.id) throw new HttpError(403, 'NOT_OWNER', 'Only the business owner can respond to this review.');
    const now = nowIso();
    db.prepare('UPDATE reviews SET owner_response = ?, owner_response_at = ?, updated_at = ? WHERE id = ?').run(body.body, now, now, review.id);
    res.json({ review: listReviews(review.business_id).find((r) => r.id === review.id) });
  }),
);

app.post(
  '/api/businesses/:slug/claim',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ evidence: z.string().trim().min(10, 'Tell us how you can prove ownership.').max(1000) }), req.body);
    const business = db.prepare("SELECT id, owner_id, name FROM businesses WHERE slug = ? AND status = 'approved'").get(req.params.slug) as
      | { id: string; owner_id: string | null; name: string }
      | undefined;
    if (!business) throw new HttpError(404, 'NOT_FOUND', 'That listing is not available.');
    if (business.owner_id) throw new HttpError(409, 'ALREADY_OWNED', 'This listing is already managed by a verified owner.');
    const pending = db
      .prepare("SELECT id FROM business_claims WHERE business_id = ? AND user_id = ? AND status = 'pending'")
      .get(business.id, user.id);
    if (pending) throw new HttpError(409, 'CLAIM_PENDING', 'You already have an ownership claim waiting for review.');
    const id = randomUUID();
    db.prepare("INSERT INTO business_claims (id, business_id, user_id, evidence, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)").run(
      id,
      business.id,
      user.id,
      body.evidence,
      nowIso(),
    );
    res.status(201).json({ claim: { id, status: 'pending' } });
  }),
);

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

const REPORT_TYPES = ['business', 'review', 'request', 'request_response'] as const;

app.post(
  '/api/reports',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(
      z.object({
        targetType: z.enum(REPORT_TYPES),
        targetId: z.string().min(1).max(80),
        reason: z.string().trim().min(3).max(100),
        details: z.string().trim().max(1000).optional().default(''),
      }),
      req.body,
    );
    const table = { business: 'businesses', review: 'reviews', request: 'community_requests', request_response: 'request_responses' }[body.targetType];
    const target = db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(body.targetId);
    if (!target) throw new HttpError(404, 'NOT_FOUND', 'The item you reported no longer exists.');
    const duplicate = db
      .prepare("SELECT id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'")
      .get(user.id, body.targetType, body.targetId);
    if (duplicate) throw new HttpError(409, 'REPORT_EXISTS', 'You already reported this item. Our moderators will review it.');
    db.prepare('INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      randomUUID(),
      user.id,
      body.targetType,
      body.targetId,
      body.reason,
      body.details || null,
      'open',
      nowIso(),
    );
    res.status(201).json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Community request board
// ---------------------------------------------------------------------------

function requestStatusFilter(value: unknown): string[] {
  if (value === 'closed') return ['closed', 'resolved'];
  if (value === 'all') return ['open', 'answered', 'resolved', 'closed'];
  return ['open', 'answered'];
}

app.get('/api/requests', (req, res) => {
  const user = getAuthUser(req);
  const page = clampInt(req.query.page, 1, 500, 1);
  const limit = clampInt(req.query.limit, 1, 24, 9);
  const statusFilter = requestStatusFilter(req.query.status);
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const where: string[] = [`r.status IN (${statusFilter.map(() => '?').join(',')})`];
  const params: unknown[] = [...statusFilter];
  if (category) {
    where.push('c.slug = ?');
    params.push(category);
  }
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM community_requests r LEFT JOIN categories c ON c.id = r.category_id WHERE ${where.join(' AND ')}`)
      .get(...params) as { c: number }
  ).c;
  const rows = db
    .prepare(
      `SELECT r.id, r.title, r.description, r.city, r.suburb, r.status, r.is_demo, r.created_at, r.updated_at, r.user_id,
              u.name AS author_name, u.avatar_color AS author_color, c.name AS category_name, c.slug AS category_slug,
              c.icon AS category_icon, c.color AS category_color,
              (SELECT COUNT(*) FROM request_responses rr WHERE rr.request_id = r.id AND rr.status = 'published') AS response_count
       FROM community_requests r JOIN users u ON u.id = r.user_id LEFT JOIN categories c ON c.id = r.category_id
       WHERE ${where.join(' AND ')} ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END, r.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, (page - 1) * limit) as {
    id: string;
    title: string;
    description: string;
    city: string;
    suburb: string | null;
    status: string;
    is_demo: number;
    created_at: string;
    updated_at: string;
    user_id: string;
    author_name: string;
    author_color: string;
    category_name: string | null;
    category_slug: string | null;
    category_icon: string | null;
    category_color: string | null;
    response_count: number;
  }[];
  res.json({
    requests: rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      city: r.city,
      suburb: r.suburb,
      status: r.status,
      isExample: Boolean(r.is_demo),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      author: { name: r.author_name, color: r.author_color },
      isOwner: Boolean(user && user.id === r.user_id),
      category: r.category_slug ? { slug: r.category_slug, name: r.category_name, icon: r.category_icon, color: r.category_color } : null,
      responseCount: r.response_count,
    })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
});

app.post(
  '/api/requests',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(
      z.object({
        title: z.string().trim().min(8, 'Use at least 8 characters in the title.').max(120),
        description: z.string().trim().min(20, 'Add a little more detail (at least 20 characters).').max(2000),
        category: z.string().trim().max(80).optional().default(''),
        city: z.string().trim().min(2, 'Choose a city.').max(80),
        suburb: z.string().trim().max(80).optional().default(''),
      }),
      req.body,
    );
    const recent = db
      .prepare("SELECT COUNT(*) AS c FROM community_requests WHERE user_id = ? AND created_at > datetime('now', '-1 day')")
      .get(user.id) as { c: number };
    if (recent.c >= 5) throw new HttpError(429, 'REQUEST_LIMIT', 'You can post up to 5 requests per day. Please try again tomorrow.');
    const duplicate = db
      .prepare("SELECT id FROM community_requests WHERE user_id = ? AND lower(title) = lower(?) AND created_at > datetime('now', '-7 days')")
      .get(user.id, body.title);
    if (duplicate) throw new HttpError(409, 'DUPLICATE_REQUEST', 'You already posted a request with this title recently.');
    let categoryId: string | null = null;
    if (body.category) {
      const cat = db.prepare('SELECT id FROM categories WHERE slug = ?').get(body.category) as { id: string } | undefined;
      if (!cat) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a valid category.');
      categoryId = cat.id;
    }
    const id = randomUUID();
    const now = nowIso();
    db.prepare(
      "INSERT INTO community_requests (id, user_id, title, description, category_id, city, suburb, status, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 0, ?, ?)",
    ).run(id, user.id, body.title, body.description, categoryId, body.city, body.suburb || null, now, now);
    res.status(201).json({ id });
  }),
);

app.get('/api/requests/:id', (req, res) => {
  const user = getAuthUser(req);
  const row = db
    .prepare(
      `SELECT r.id, r.title, r.description, r.city, r.suburb, r.status, r.is_demo, r.created_at, r.updated_at, r.user_id,
              u.name AS author_name, u.avatar_color AS author_color, c.name AS category_name, c.slug AS category_slug,
              c.icon AS category_icon, c.color AS category_color
       FROM community_requests r JOIN users u ON u.id = r.user_id LEFT JOIN categories c ON c.id = r.category_id WHERE r.id = ?`,
    )
    .get(req.params.id) as
    | {
        id: string;
        title: string;
        description: string;
        city: string;
        suburb: string | null;
        status: string;
        is_demo: number;
        created_at: string;
        updated_at: string;
        user_id: string;
        author_name: string;
        author_color: string;
        category_name: string | null;
        category_slug: string | null;
        category_icon: string | null;
        category_color: string | null;
      }
    | undefined;
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'That request could not be found.');
  const responses = db
    .prepare(
      `SELECT rr.id, rr.body, rr.created_at, rr.user_id, rr.business_id, u.name AS author_name, u.avatar_color AS author_color,
              b.name AS business_name, b.slug AS business_slug
       FROM request_responses rr JOIN users u ON u.id = rr.user_id LEFT JOIN businesses b ON b.id = rr.business_id
       WHERE rr.request_id = ? AND rr.status = 'published' ORDER BY rr.created_at ASC`,
    )
    .all(row.id) as {
    id: string;
    body: string;
    created_at: string;
    user_id: string;
    business_id: string | null;
    author_name: string;
    author_color: string;
    business_name: string | null;
    business_slug: string | null;
  }[];
  const isOwner = Boolean(user && user.id === row.user_id);
  res.json({
    request: {
      id: row.id,
      title: row.title,
      description: row.description,
      city: row.city,
      suburb: row.suburb,
      status: row.status,
      isExample: Boolean(row.is_demo),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      author: { name: row.author_name, color: row.author_color },
      isOwner,
      canRespond: Boolean(user && !isOwner && !row.is_demo && !['closed', 'resolved'].includes(row.status)),
      category: row.category_slug ? { slug: row.category_slug, name: row.category_name, icon: row.category_icon, color: row.category_color } : null,
      responses: responses.map((rr) => ({
        id: rr.id,
        body: rr.body,
        createdAt: rr.created_at,
        isExample: Boolean(row.is_demo),
        author: { name: rr.author_name, color: rr.author_color },
        business: rr.business_slug ? { name: rr.business_name, slug: rr.business_slug } : null,
        isMine: Boolean(user && user.id === rr.user_id),
      })),
    },
  });
});

app.post(
  '/api/requests/:id/responses',
  requireAuth,
  contentLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ body: z.string().trim().min(10, 'Write at least 10 characters.').max(1000) }), req.body);
    const request = db.prepare('SELECT id, user_id, status, is_demo FROM community_requests WHERE id = ?').get(req.params.id) as
          | { id: string; user_id: string; status: string; is_demo: number }
    | undefined;
    if (!request) throw new HttpError(404, 'NOT_FOUND', 'That request could not be found.');
    if (request.is_demo) throw new HttpError(400, 'DEMO_REQUEST', 'Example requests are illustrations and cannot receive new replies.');
    if (request.user_id === user.id) throw new HttpError(400, 'OWN_REQUEST', 'You cannot respond to your own request. You can close it when it is solved.');
    if (['closed', 'resolved'].includes(request.status)) throw new HttpError(400, 'REQUEST_CLOSED', 'This request is closed and no longer accepts responses.');
    const existingCount = (
      db.prepare('SELECT COUNT(*) AS c FROM request_responses WHERE request_id = ? AND user_id = ?').get(request.id, user.id) as { c: number }
    ).c;
    if (existingCount >= 5) throw new HttpError(429, 'RESPONSE_LIMIT', 'You have already replied 5 times to this request.');
    const recent = db
      .prepare("SELECT COUNT(*) AS c FROM request_responses WHERE user_id = ? AND created_at > datetime('now', '-1 hour')")
      .get(user.id) as { c: number };
    if (recent.c >= 20) throw new HttpError(429, 'RATE_LIMITED', 'You are replying too quickly. Please try again later.');
    const duplicate = db
      .prepare('SELECT id FROM request_responses WHERE request_id = ? AND user_id = ? AND lower(body) = lower(?)')
      .get(request.id, user.id, body.body);
    if (duplicate) throw new HttpError(409, 'DUPLICATE_RESPONSE', 'You already posted that response.');
    const now = nowIso();
    db.transaction(() => {
      db.prepare("INSERT INTO request_responses (id, request_id, user_id, business_id, body, status, created_at) VALUES (?, ?, ?, NULL, ?, 'published', ?)").run(
        randomUUID(),
        request.id,
        user.id,
        body.body,
        now,
      );
      if (request.status === 'open') db.prepare("UPDATE community_requests SET status = 'answered', updated_at = ? WHERE id = ?").run(now, request.id);
    })();
    res.status(201).json({ ok: true });
  }),
);

app.patch(
  '/api/requests/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ status: z.enum(['open', 'closed', 'resolved']) }), req.body);
    const request = db.prepare('SELECT id, user_id FROM community_requests WHERE id = ?').get(req.params.id) as { id: string; user_id: string } | undefined;
    if (!request) throw new HttpError(404, 'NOT_FOUND', 'That request could not be found.');
    if (request.user_id !== user.id) throw new HttpError(403, 'NOT_OWNER', 'Only the person who posted this request can change its status.');
    db.prepare('UPDATE community_requests SET status = ?, updated_at = ? WHERE id = ?').run(body.status, nowIso(), request.id);
    res.json({ ok: true, status: body.status });
  }),
);

// ---------------------------------------------------------------------------
// Business owner tools
// ---------------------------------------------------------------------------

const optionalUrlField = z
  .string()
  .trim()
  .max(300)
  .optional()
  .default('')
  .transform((value, ctx) => {
    if (!value) return '';
    let candidate = value;
    if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
    try {
      const url = new URL(candidate);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
      return url.toString();
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid web address.' });
      return z.NEVER;
    }
  });

const businessFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter the business name.').max(100),
  category: z.string().trim().min(1, 'Choose a category.'),
  description: z.string().trim().min(30, 'Write at least 30 characters about the business.').max(3000),
  address: z.string().trim().min(5, 'Enter the physical address.').max(200),
  province: z.enum(PROVINCES as [string, ...string[]]),
  city: z.string().trim().min(2, 'Choose a city.').max(80),
  suburb: z.string().trim().max(80).optional().default(''),
  postal_code: z.string().trim().max(10).optional().default(''),
  phone: z.string().trim().min(7, 'Enter a contact number.').max(30).regex(/^[0-9+()\s-]+$/, 'Enter a valid contact number.'),
  email: z.string().trim().email('Enter a valid business email.').max(160),
  website: optionalUrlField,
  instagram: optionalUrlField,
  facebook: optionalUrlField,
  whatsapp: optionalUrlField,
  price_range: z.coerce.number().int().min(1).max(3).default(2),
});

type ParsedBusinessForm = z.infer<typeof businessFormSchema> & {
  hours: { dayOfWeek: number; openTime: string | null; closeTime: string | null; closed: boolean }[];
  services: string[];
  products: {
    name: string;
    description: string;
    priceCents: number | null;
    discountPriceCents: number | null;
    imageUrl: string | null;
    sourceUrl: string | null;
  }[];
};

function parseBusinessForm(req: Request): ParsedBusinessForm {
  const base = parseBody(businessFormSchema, req.body);
  let hoursRaw: unknown;
  try {
    hoursRaw = JSON.parse(String(req.body.hours || '[]'));
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Opening hours are not valid.');
  }
  const hoursParsed = z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        openTime: z.string().nullable(),
        closeTime: z.string().nullable(),
        closed: z.boolean(),
      }),
    )
    .safeParse(hoursRaw);
  if (!hoursParsed.success || hoursParsed.data.length !== 7 || new Set(hoursParsed.data.map((h) => h.dayOfWeek)).size !== 7) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Opening hours must include all seven days.');
  }
  const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
  for (const h of hoursParsed.data) {
    if (!h.closed && (!h.openTime || !h.closeTime || !timeRe.test(h.openTime) || !timeRe.test(h.closeTime))) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Enter valid opening and closing times for each open day.');
    }
    if (!h.closed && h.openTime === h.closeTime) throw new HttpError(400, 'VALIDATION_ERROR', 'Opening and closing times cannot be the same.');
  }

  let servicesRaw: unknown;
  let productsRaw: unknown;
  try {
    servicesRaw = JSON.parse(String(req.body.services || '[]'));
    productsRaw = JSON.parse(String(req.body.products || '[]'));
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Services or products are not valid.');
  }
  const servicesParsed = z.array(z.string().trim().min(1).max(100)).min(1, 'Add at least one service.').max(20).safeParse(servicesRaw);
  if (!servicesParsed.success) throw new HttpError(400, 'VALIDATION_ERROR', servicesParsed.error.issues[0]?.message || 'Add at least one service.');
  const productsParsed = z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        description: z.string().trim().max(300).optional().default(''),
        priceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
        discountPriceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
        imageUrl: z.string().trim().max(500).optional().default(''),
        sourceUrl: z.string().trim().max(500).optional().default(''),
      }),
    )
    .max(20)
    .safeParse(productsRaw);
  if (!productsParsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Check the product list.');

  const urlField = (raw: string, label: string, allowLocal: boolean): string | null => {
    if (!raw) return null;
    if (allowLocal && raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try {
      const url = new URL(raw);
      if (['http:', 'https:'].includes(url.protocol)) return url.toString();
    } catch {
      /* handled below */
    }
    throw new HttpError(400, 'VALIDATION_ERROR', `Enter a valid ${label}.`);
  };

  const products = productsParsed.data.map((product) => {
    const price = product.priceCents ?? null;
    const discount = product.discountPriceCents ?? null;
    if (discount !== null && price === null) throw new HttpError(400, 'VALIDATION_ERROR', `Add a normal price before a discount price for “${product.name}”.`);
    if (discount !== null && price !== null && discount >= price) throw new HttpError(400, 'VALIDATION_ERROR', `The discount price for “${product.name}” must be lower than the normal price.`);
    return {
      name: product.name,
      description: product.description,
      priceCents: price,
      discountPriceCents: discount,
      imageUrl: urlField(product.imageUrl, 'product image address', true),
      sourceUrl: urlField(product.sourceUrl, 'product source link', false),
    };
  });

  return {
    ...base,
    hours: hoursParsed.data.map((h) => ({ ...h, openTime: h.closed ? null : h.openTime, closeTime: h.closed ? null : h.closeTime })).sort((a, b) => a.dayOfWeek - b.dayOfWeek),
    services: servicesParsed.data,
    products,
  };
}

function getUploadedFiles(req: Request): { logo: Express.Multer.File[]; images: Express.Multer.File[] } {
  const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
  return { logo: files.logo || [], images: files.images || [] };
}

function saveUploaded(file: Express.Multer.File): string {
  const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : file.mimetype === 'image/gif' ? 'gif' : 'jpg';
  const filename = `${randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, filename), file.buffer);
  return `/uploads/${filename}`;
}

function uniqueSlug(baseName: string, excludeId?: string): string {
  const base = slugify(baseName) || 'listing';
  let candidate = base;
  let counter = 2;
  while (true) {
    const row = db.prepare('SELECT id FROM businesses WHERE slug = ?').get(candidate) as { id: string } | undefined;
    if (!row || row.id === excludeId) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

function approximateCoords(cityName: string, suburb: string, seed: string): { lat: number | null; lng: number | null } {
  const city = findCity(cityName);
  const sub = suburb ? findSuburb(suburb) : undefined;
  if (!city && !sub) return { lat: null, lng: null };
  const base = sub?.suburb ?? city!;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  const latOffset = ((hash % 9) - 4) * 0.0007;
  const lngOffset = (((hash * 7) % 9) - 4) * 0.0007;
  return { lat: Number((base.lat + latOffset).toFixed(5)), lng: Number((base.lng + lngOffset).toFixed(5)) };
}

function writeHoursAndServices(businessId: string, data: ParsedBusinessForm) {
  db.prepare('DELETE FROM business_hours WHERE business_id = ?').run(businessId);
  const insertHour = db.prepare('INSERT INTO business_hours (id, business_id, day_of_week, open_time, close_time, closed) VALUES (?, ?, ?, ?, ?, ?)');
  for (const h of data.hours) insertHour.run(randomUUID(), businessId, h.dayOfWeek, h.openTime, h.closeTime, h.closed ? 1 : 0);

  db.prepare('DELETE FROM business_services WHERE business_id = ?').run(businessId);
  const insertService = db.prepare('INSERT INTO business_services (id, business_id, name, description, sort_order) VALUES (?, ?, ?, NULL, ?)');
  data.services.forEach((service, index) => insertService.run(randomUUID(), businessId, service, index));

  db.prepare('DELETE FROM business_products WHERE business_id = ?').run(businessId);
  const insertProduct = db.prepare(
    `INSERT INTO business_products (id, business_id, name, description, price_cents, discount_price_cents, image_url, source_url, image_illustrative, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  );
  data.products.forEach((product, index) =>
    insertProduct.run(
      randomUUID(),
      businessId,
      product.name,
      product.description || null,
      product.priceCents,
      product.discountPriceCents,
      product.imageUrl,
      product.sourceUrl,
      index,
    ),
  );
}

function ownerBusinesses(userId: string) {
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.slug, b.description, b.city, b.suburb, b.address, b.cover_image_url, b.logo_url, b.price_range,
              b.verified, b.is_demo, b.featured, b.status, b.rejection_reason, b.view_count, b.created_at, b.updated_at,
              c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
              (SELECT AVG(r.rating) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_avg,
              (SELECT COUNT(*) FROM reviews r WHERE r.business_id = b.id AND r.status = 'published') AS rating_count,
              (SELECT COUNT(*) FROM favourites f WHERE f.business_id = b.id) AS favourite_count,
              (SELECT COUNT(*) FROM business_events e WHERE e.business_id = b.id AND e.event_type = 'contact') AS contact_clicks,
              (SELECT COUNT(*) FROM business_events e WHERE e.business_id = b.id AND e.event_type = 'website') AS website_clicks,
              (SELECT COUNT(*) FROM business_events e WHERE e.business_id = b.id AND e.event_type = 'directions') AS direction_clicks
       FROM businesses b JOIN categories c ON c.id = b.category_id WHERE b.owner_id = ? ORDER BY b.created_at DESC`,
    )
    .all(userId) as {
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
    status: string;
    rejection_reason: string | null;
    view_count: number;
    created_at: string;
    updated_at: string;
    category_slug: string;
    category_name: string;
    category_icon: string;
    category_color: string;
    rating_avg: number | null;
    rating_count: number;
    favourite_count: number;
    contact_clicks: number;
    website_clicks: number;
    direction_clicks: number;
  }[];
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    description: b.description,
    category: { slug: b.category_slug, name: b.category_name, icon: b.category_icon, color: b.category_color },
    city: b.city,
    suburb: b.suburb,
    address: b.address,
    coverImage: b.cover_image_url,
    logoUrl: b.logo_url,
    priceRange: b.price_range,
    verified: Boolean(b.verified),
    isDemo: Boolean(b.is_demo),
    featured: Boolean(b.featured),
    status: b.status,
    rejectionReason: b.rejection_reason,
    viewCount: Math.max(b.view_count, 0),
    createdAt: b.created_at,
    updatedAt: b.updated_at,
    rating: { average: b.rating_avg, count: b.rating_count },
    stats: { favourites: b.favourite_count, contactClicks: b.contact_clicks, websiteClicks: b.website_clicks, directionClicks: b.direction_clicks },
  }));
}

app.get('/api/owner/dashboard', requireAuth, (req, res) => {
  const user = authedUser(req);
  const businesses = ownerBusinesses(user.id);
  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.body, r.owner_response, r.owner_response_at, r.created_at, r.is_demo,
              u.name AS author_name, u.avatar_color AS author_color, b.name AS business_name, b.slug AS business_slug
       FROM reviews r JOIN businesses b ON b.id = r.business_id JOIN users u ON u.id = r.user_id
       WHERE b.owner_id = ? AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 6`,
    )
    .all(user.id) as {
    id: string;
    rating: number;
    body: string;
    owner_response: string | null;
    owner_response_at: string | null;
    created_at: string;
    is_demo: number;
    author_name: string;
    author_color: string;
    business_name: string;
    business_slug: string;
  }[];
  const claims = db
    .prepare(
      `SELECT cl.id, cl.status, cl.evidence, cl.created_at, cl.admin_notes, b.name AS business_name, b.slug AS business_slug
       FROM business_claims cl JOIN businesses b ON b.id = cl.business_id WHERE cl.user_id = ? ORDER BY cl.created_at DESC`,
    )
    .all(user.id) as { id: string; status: string; evidence: string; created_at: string; admin_notes: string | null; business_name: string; business_slug: string }[];
  res.json({
    businesses,
    recentReviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      ownerResponse: r.owner_response,
      ownerResponseAt: r.owner_response_at,
      createdAt: r.created_at,
      isExample: Boolean(r.is_demo),
      author: { name: r.author_name, color: r.author_color },
      business: { name: r.business_name, slug: r.business_slug },
    })),
    claims: claims.map((c) => ({
      id: c.id,
      status: c.status,
      evidence: c.evidence,
      createdAt: c.created_at,
      adminNotes: c.admin_notes,
      business: { name: c.business_name, slug: c.business_slug },
    })),
  });
});

app.get('/api/owner/businesses/:id', requireAuth, (req, res) => {
  const user = authedUser(req);
  const business = ownerBusinesses(user.id).find((b) => b.id === req.params.id);
  if (!business) throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
  const row = db.prepare('SELECT * FROM businesses WHERE id = ?').get(business.id) as Record<string, unknown>;
  res.json({
    business: {
      id: row.id,
      name: row.name,
      category: business.category.slug,
      description: row.description,
      address: row.address,
      province: row.province,
      city: row.city,
      suburb: row.suburb,
      postalCode: row.postal_code,
      phone: row.phone,
      email: row.email,
      website: row.website,
      instagram: row.instagram,
      facebook: row.facebook,
      whatsapp: row.whatsapp,
      logoUrl: row.logo_url,
      coverImage: row.cover_image_url,
      priceRange: row.price_range,
      status: row.status,
      rejectionReason: row.rejection_reason,
      hours: db.prepare('SELECT day_of_week, open_time, close_time, closed FROM business_hours WHERE business_id = ? ORDER BY day_of_week').all(business.id).map((h) => {
        const hour = h as { day_of_week: number; open_time: string | null; close_time: string | null; closed: number };
        return { dayOfWeek: hour.day_of_week, openTime: hour.open_time, closeTime: hour.close_time, closed: Boolean(hour.closed) };
      }),
      services: listServices(business.id).map((s) => s.name),
      products: listProducts(business.id),
      images: db.prepare('SELECT id, url, alt FROM business_images WHERE business_id = ? ORDER BY sort_order').all(business.id),
    },
  });
});

app.post(
  '/api/owner/businesses',
  requireAuth,
  contentLimiter,
  upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'images', maxCount: 6 }]),
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const data = parseBusinessForm(req);
    const category = db.prepare('SELECT id FROM categories WHERE slug = ? AND is_active = 1').get(data.category) as { id: string } | undefined;
    if (!category) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a valid category.');
    const files = getUploadedFiles(req);
    const id = randomUUID();
    const slug = uniqueSlug(data.name);
    const coords = approximateCoords(data.city, data.suburb, slug);
    const now = nowIso();
    const logoUrl = files.logo[0] ? saveUploaded(files.logo[0]) : null;
    const imageUrls = files.images.map(saveUploaded);
    db.transaction(() => {
      db.prepare(
        `INSERT INTO businesses (id, owner_id, name, slug, category_id, description, address, province, city, suburb, postal_code, lat, lng,
          phone, email, website, instagram, facebook, whatsapp, logo_url, cover_image_url, price_range, verified, is_demo, featured, status, view_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'pending', 0, ?, ?)`,
      ).run(
        id, user.id, data.name, slug, category.id, data.description, data.address, data.province, data.city, data.suburb || null,
        data.postal_code || null, coords.lat, coords.lng, data.phone, data.email, data.website || null, data.instagram || null,
        data.facebook || null, data.whatsapp || null, logoUrl, imageUrls[0] ?? null, data.price_range, now, now,
      );
      writeHoursAndServices(id, data);
      imageUrls.forEach((url, index) => {
        db.prepare('INSERT INTO business_images (id, business_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
          randomUUID(), id, url, `${data.name} photo ${index + 1}`, index, now,
        );
      });
    })();
    res.status(201).json({ id, slug, status: 'pending' });
  }),
);

app.patch(
  '/api/owner/businesses/:id',
  requireAuth,
  contentLimiter,
  upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'images', maxCount: 6 }]),
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const existing = db.prepare('SELECT id, slug, name, logo_url, cover_image_url, owner_id FROM businesses WHERE id = ?').get(req.params.id) as
      | { id: string; slug: string; name: string; logo_url: string | null; cover_image_url: string | null; owner_id: string | null }
      | undefined;
    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
    if (existing.owner_id !== user.id) throw new HttpError(403, 'NOT_OWNER', 'You can only edit your own listings.');
    const data = parseBusinessForm(req);
    const category = db.prepare('SELECT id FROM categories WHERE slug = ? AND is_active = 1').get(data.category) as { id: string } | undefined;
    if (!category) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a valid category.');
    const files = getUploadedFiles(req);
    const coords = approximateCoords(data.city, data.suburb, existing.slug);
    const now = nowIso();
    const logoUrl = files.logo[0] ? saveUploaded(files.logo[0]) : existing.logo_url;
    const imageUrls = files.images.map(saveUploaded);
    const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM business_images WHERE business_id = ?').get(existing.id) as { m: number }).m;
    db.transaction(() => {
      db.prepare(
        `UPDATE businesses SET name = ?, category_id = ?, description = ?, address = ?, province = ?, city = ?, suburb = ?, postal_code = ?,
          lat = ?, lng = ?, phone = ?, email = ?, website = ?, instagram = ?, facebook = ?, whatsapp = ?, logo_url = ?,
          cover_image_url = ?, price_range = ?, status = 'pending', rejection_reason = NULL, updated_at = ? WHERE id = ?`,
      ).run(
        data.name, category.id, data.description, data.address, data.province, data.city, data.suburb || null, data.postal_code || null,
        coords.lat, coords.lng, data.phone, data.email, data.website || null, data.instagram || null, data.facebook || null,
        data.whatsapp || null, logoUrl, existing.cover_image_url ?? imageUrls[0] ?? null, data.price_range, now, existing.id,
      );
      writeHoursAndServices(existing.id, data);
      imageUrls.forEach((url, index) => {
        db.prepare('INSERT INTO business_images (id, business_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
          randomUUID(), existing.id, url, `${data.name} photo ${maxOrder + index + 1}`, maxOrder + index + 1, now,
        );
      });
    })();
    res.json({ id: existing.id, slug: existing.slug, status: 'pending' });
  }),
);

app.delete(
  '/api/owner/businesses/:businessId/images/:imageId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const business = db.prepare('SELECT id, owner_id, cover_image_url FROM businesses WHERE id = ?').get(req.params.businessId) as
      | { id: string; owner_id: string | null; cover_image_url: string | null }
      | undefined;
    if (!business) throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
    if (business.owner_id !== user.id) throw new HttpError(403, 'NOT_OWNER', 'You can only edit your own listings.');
    const image = db.prepare('SELECT id, url FROM business_images WHERE id = ? AND business_id = ?').get(req.params.imageId, business.id) as
      | { id: string; url: string }
      | undefined;
    if (!image) throw new HttpError(404, 'NOT_FOUND', 'Photo not found.');
    db.transaction(() => {
      db.prepare('DELETE FROM business_images WHERE id = ?').run(image.id);
      if (business.cover_image_url === image.url) {
        const next = db.prepare('SELECT url FROM business_images WHERE business_id = ? ORDER BY sort_order LIMIT 1').get(business.id) as { url: string } | undefined;
        db.prepare("UPDATE businesses SET cover_image_url = ?, status = 'pending', updated_at = ? WHERE id = ?").run(next?.url ?? null, nowIso(), business.id);
      } else {
        db.prepare("UPDATE businesses SET status = 'pending', updated_at = ? WHERE id = ?").run(nowIso(), business.id);
      }
    })();
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------

app.get('/api/billing/config', (_req, res) => {
  res.json({
    provider: 'whop',
    configured: isWhopConfigured(),
    sandbox: false,
    plans: {
      free: { monthly: PLAN_PRICING.free.monthly, dailySearches: PLAN_PRICING.free.dailySearches, favouriteLimit: PLAN_PRICING.free.favouriteLimit },
      premium: { monthly: PLAN_PRICING.premium.monthly },
    },
    currency: 'ZAR',
    prices: PRICE_RANGES,
  });
});

app.post(
  '/api/billing/checkout',
  requireAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const user = authedUser(req);
    const body = parseBody(z.object({ billingCycle: z.enum(['monthly']) }), req.body);
    const sub = syncSubscription(user.id);
    if (sub.plan === 'premium' && sub.status === 'active') {
      throw new HttpError(409, 'ALREADY_PREMIUM', sub.cancelAtPeriodEnd ? 'Your Premium plan is active until the end of the current period. Use Resume plan to keep it.' : 'Your FindIt Premium plan is already active.');
    }
    const { checkoutUrl, checkoutId } = await createWhopCheckout(user);
    res.json({ checkoutUrl, paymentId: checkoutId, amountCents: PLAN_PRICING.premium[body.billingCycle] });
  }),
);

app.get('/api/billing/payments/:ref', requireAuth, (req, res) => {
  const user = authedUser(req);
  const payment = db
    .prepare('SELECT provider_ref, billing_cycle, amount_cents, status, created_at, completed_at FROM subscription_payments WHERE provider_ref = ? AND user_id = ?')
    .get(req.params.ref, user.id) as
    | { provider_ref: string; billing_cycle: 'monthly' | 'yearly'; amount_cents: number; status: string; created_at: string; completed_at: string | null }
    | undefined;
  if (!payment) throw new HttpError(404, 'NOT_FOUND', 'Payment not found.');
  const sub = syncSubscription(user.id);
  res.json({
    payment: {
      ref: payment.provider_ref,
      billingCycle: payment.billing_cycle,
      amountCents: payment.amount_cents,
      status: payment.status,
      createdAt: payment.created_at,
      completedAt: payment.completed_at,
    },
    subscription: sub,
  });
});

app.post('/api/billing/cancel', requireAuth, (req, res) => {
  const user = authedUser(req);
  cancelSubscription(user.id);
  res.json({ user: getAuthUser(req) });
});

app.post('/api/billing/resume', requireAuth, (req, res) => {
  const user = authedUser(req);
  resumeSubscription(user.id);
  res.json({ user: getAuthUser(req) });
});



// Google Maps place photos are served through the server so the API key never reaches the browser.
const photoCache = new Map<string, { buffer: Buffer; contentType: string; at: number }>();
app.get(
  '/api/auto-photo/:id',
  asyncHandler(async (req, res) => {
    const row = db.prepare('SELECT id, url, source_ref FROM business_images WHERE id = ?').get(req.params.id) as
      | { id: string; url: string; source_ref: string | null }
      | undefined;
    if (!row) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
    if (!row.source_ref) {
      res.redirect(302, row.url);
      return;
    }
    const cached = photoCache.get(row.id);
    if (cached && Date.now() - cached.at < 12 * 3_600_000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buffer);
      return;
    }
    const photo = await fetchGooglePhoto(row.source_ref);
    if (!photo) throw new HttpError(404, 'NOT_FOUND', 'Image not available.');
    if (photoCache.size > 200) photoCache.clear();
    photoCache.set(row.id, { ...photo, at: Date.now() });
    res.setHeader('Content-Type', photo.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(photo.buffer);
  }),
);

// Admin API
app.use('/api/admin', adminRouter);

// API errors
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'API route not found.')));

// Production frontend
if (isProd) {
  const distDir = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) fields[issue.path.join('.') || '_'] = issue.message;
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.issues[0]?.message || 'Check the form and try again.', fields } });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.extra || {}) } });
    return;
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 3 MB or smaller.' : 'Too many files were uploaded. Use up to 6 photos and 1 logo.';
    res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
    return;
  }
  console.error('[findit] Unhandled error:', err);
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Please try again.' } });
});
