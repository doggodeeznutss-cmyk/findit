import { randomUUID } from 'node:crypto';
import { db } from '../db';
import { HttpError, nowIso, slugify } from '../utils';
import { ALL_CITIES, CATEGORY_SEEDS } from '../../src/shared/catalog';
import {
  addUsage, categoryIds, getSetting, getSettingNumber, normalizeName, normalizePhone, setSetting, todayUsage, townPriority,
  uniqueBusinessSlug, websiteKey,
} from './common';
import { GoogleAuthError, OSM_RADIUS_M, OsmBusyError, discoverGoogle, discoverOsmBatch, distanceKm, googleApiKey, type DiscoveredBusiness, type TownTarget } from './sources';
import { scanWebsite } from './websites';

const HOUR = 3_600_000;
const DAY = 86_400_000;
/** Maximum new OpenStreetMap listings added for one town in a single search. */
const MAX_NEW_OSM_PER_TOWN = 30;
/** Best listings kept for each category in the first pick, so one crowded category cannot hide the rest. */
const OSM_PER_CATEGORY = 6;

/** Higher score = more complete public details, so the best listings are added first. */
function osmRichness(record: DiscoveredBusiness): number {
  return (record.website ? 4 : 0) + (record.phone ? 3 : 0) + (record.hours ? 2 : 0) + (record.address ? 1 : 0)
    + Math.min(1, record.imageUrls.length + record.photoRefs.length) + Math.min(1, record.services.length * 0.5) + (record.email ? 0.5 : 0);
}

export type IngestProvider = 'all' | 'osm' | 'google' | 'websites';

export type RunSummary = {
  trigger: 'schedule' | 'manual';
  provider: IngestProvider;
  startedAt: string;
  finishedAt: string;
  tasksDone: number;
  tasksFailed: number;
  businessesAdded: number;
  businessesUpdated: number;
  productsAdded: number;
  productsUpdated: number;
  dealsFound: number;
  requests: number;
  errors: string[];
};

type TaskRow = {
  id: string;
  provider: string;
  city: string;
  province: string;
  category_slug: string;
  lat: number;
  lng: number;
  priority: number;
  status: string;
  attempts: number;
};

type BusinessIndex = ReturnType<typeof buildBusinessIndex>;

let cycleRunning = false;
let timer: NodeJS.Timeout | null = null;

// ---------------------------------------------------------------------------
// Queue setup
// ---------------------------------------------------------------------------

/** Fill the task queue with every South African town, then every town × category for Google Maps. */
export function seedTownTasks(): number {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO ingestion_tasks (id, provider, city, province, category_slug, lat, lng, priority, next_run_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const now = nowIso();
  let created = 0;
  db.transaction(() => {
    for (const town of ALL_CITIES) {
      const priority = townPriority(town.name);
      created += insert.run(randomUUID(), 'osm', town.name, town.province, '*', town.lat, town.lng, priority, now).changes;
      for (const category of CATEGORY_SEEDS) {
        created += insert.run(randomUUID(), 'google', town.name, town.province, category.slug, town.lat, town.lng, priority, now).changes;
      }
    }
  })();
  return created;
}

export function ensureWebsiteScans(): void {
  db.prepare(
    `INSERT OR IGNORE INTO website_scans (business_id, next_scan_at)
     SELECT id, ? FROM businesses WHERE website IS NOT NULL AND website <> '' AND is_demo = 0 AND status = 'approved'`,
  ).run(nowIso());
}

export function ensureIngestionSetup(): void {
  db.prepare("UPDATE ingestion_tasks SET status = 'pending' WHERE status = 'running'").run();
  // Old town names (renamed or merged into another town) are no longer in the list. Drop their tasks so they stop using update requests.
  const townNames = new Set(ALL_CITIES.map((town) => town.name));
  const taskRows = db.prepare('SELECT id, city FROM ingestion_tasks').all() as { id: string; city: string }[];
  const removeTask = db.prepare('DELETE FROM ingestion_tasks WHERE id = ?');
  db.transaction(() => {
    for (const row of taskRows) if (!townNames.has(row.city)) removeTask.run(row.id);
  })();
  seedTownTasks();
  ensureWebsiteScans();
}

// ---------------------------------------------------------------------------
// Matching and saving discovered businesses
// ---------------------------------------------------------------------------

const GENERIC_NAME_WORDS = new Set(['the', 'and', 'shop', 'store', 'restaurant', 'cafe', 'café', 'services', 'service', 'group', 'pty', 'ltd', 'inc', 'co', 'sa', 'south', 'africa', 'benoni']);

function nameTokens(raw: string): string[] {
  return normalizeName(raw).split(' ').filter((token) => token.length >= 3 && !GENERIC_NAME_WORDS.has(token));
}

function namesRelated(a: string, b: string): boolean {
  const left = new Set(nameTokens(a));
  if (!left.size) return false;
  return nameTokens(b).some((token) => left.has(token));
}

function buildBusinessIndex() {
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.city, b.phone, b.website, b.owner_id, b.is_demo, b.cover_image_url, b.source_url,
              b.lat, b.lng, b.address, b.suburb, b.postal_code, b.email, b.phone AS phone_raw
       FROM businesses b WHERE b.is_demo = 0`,
    )
    .all() as {
    id: string;
    name: string;
    city: string;
    phone: string | null;
    phone_raw: string | null;
    website: string | null;
    owner_id: string | null;
    is_demo: number;
    cover_image_url: string | null;
    source_url: string | null;
    lat: number | null;
    lng: number | null;
    address: string | null;
    suburb: string | null;
    postal_code: string | null;
    email: string | null;
  }[];
  const phoneMap = new Map<string, string>();
  const nameCityMap = new Map<string, string>();
  const websiteMap = new Map<string, string>();
  for (const row of rows) {
    const phone = normalizePhone(row.phone_raw);
    if (phone && !phoneMap.has(phone)) phoneMap.set(phone, row.id);
    nameCityMap.set(`${normalizeName(row.name)}|${row.city.toLowerCase()}`, row.id);
    const site = websiteKey(row.website);
    if (site && !websiteMap.has(site)) websiteMap.set(site, row.id);
  }
  return { rows, phoneMap, nameCityMap, websiteMap };
}

function writeHoursIfNone(businessId: string, hours: (string | null)[] | null): boolean {
  if (!hours) return false;
  const existing = (db.prepare('SELECT COUNT(*) AS count FROM business_hours WHERE business_id = ?').get(businessId) as { count: number }).count;
  if (existing > 0) return false;
  if (hours.filter(Boolean).length < 3) return false;
  const insert = db.prepare('INSERT OR IGNORE INTO business_hours (id, business_id, day_of_week, open_time, close_time, closed) VALUES (?, ?, ?, ?, ?, ?)');
  hours.forEach((range, indexInWeek) => {
    // Input runs Monday (index 0) to Sunday (index 6). day_of_week: 0 = Sunday, 1 = Monday ...
    const dayOfWeek = (indexInWeek + 1) % 7;
    if (!range) {
      insert.run(randomUUID(), businessId, dayOfWeek, null, null, 1);
      return;
    }
    const [open, close] = range.split('-');
    insert.run(randomUUID(), businessId, dayOfWeek, open, close, 0);
  });
  return true;
}

/** Cache of image links that were already checked, so a link is tested once. */
const imageCheckCache = new Map<string, boolean>();

/** True when a link really returns a picture (not a 404 page, a login wall or a placeholder). */
async function isServableImage(rawUrl: string): Promise<boolean> {
  const cached = imageCheckCache.get(rawUrl);
  if (cached !== undefined) return cached;
  let ok = false;
  if (/^https?:\/\//i.test(rawUrl) && rawUrl.length <= 500 && !/[#]/.test(rawUrl)) {
    for (const method of ['HEAD', 'GET'] as const) {
      try {
        const res = await fetch(rawUrl, {
          method,
          redirect: 'follow',
          headers: {
            'User-Agent': 'FindItBot/1.0 (image check)',
            Accept: 'image/avif,image/webp,image/*,*/*;q=0.5',
            ...(method === 'GET' ? { Range: 'bytes=0-2047' } : {}),
          },
          signal: AbortSignal.timeout(8_000),
        });
        const type = res.headers.get('content-type') ?? '';
        if ((res.status === 200 || res.status === 206) && /^image\//i.test(type)) {
          ok = true;
          break;
        }
        // Only retry with GET when the server refuses the HEAD request.
        if (method === 'GET' || ![403, 405, 501].includes(res.status)) break;
      } catch {
        // network hiccup: try the next method, then give up
      }
    }
  }
  if (imageCheckCache.size > 5_000) imageCheckCache.clear();
  imageCheckCache.set(rawUrl, ok);
  return ok;
}

async function addAutoImagesIfNone(businessId: string, rec: DiscoveredBusiness): Promise<boolean> {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM business_images WHERE business_id = ?').get(businessId) as { count: number };
  if (existing.count > 0) return false;
  const insert = db.prepare(
    'INSERT INTO business_images (id, business_id, url, alt, sort_order, created_at, source_ref, auto_ingested) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
  );
  const now = nowIso();
  let order = 0;
  let cover: string | null = null;
  for (const photo of rec.photoRefs) {
    const imageId = randomUUID();
    const url = `/api/auto-photo/${imageId}`;
    insert.run(imageId, businessId, url, photo.alt ?? null, order, now, photo.ref);
    if (!cover) cover = url;
    order += 1;
  }
  for (const imageUrl of rec.imageUrls) {
    if (!(await isServableImage(imageUrl))) continue;
    insert.run(randomUUID(), businessId, imageUrl, null, order, now, null);
    if (!cover) cover = imageUrl;
    order += 1;
  }
  if (cover) {
    db.prepare('UPDATE businesses SET cover_image_url = COALESCE(cover_image_url, ?) WHERE id = ?').run(cover, businessId);
    return true;
  }
  return false;
}

function registerSource(businessId: string, rec: DiscoveredBusiness): void {
  const payload = { ...rec, photoRefs: rec.photoRefs.map((photo) => ({ ref: photo.ref })) };
  db.prepare(
    `INSERT INTO business_sources (id, business_id, provider, external_id, source_url, payload_json, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider, external_id) DO UPDATE SET
       business_id = excluded.business_id, source_url = excluded.source_url, payload_json = excluded.payload_json, last_seen_at = excluded.last_seen_at`,
  ).run(randomUUID(), businessId, rec.provider, rec.externalId, rec.sourceUrl, JSON.stringify(payload).slice(0, 20_000), nowIso());
}

async function insertDiscoveredBusiness(rec: DiscoveredBusiness, categories: Map<string, string>): Promise<string> {
  const now = nowIso();
  const categoryId = categories.get(rec.categorySlug) ?? categories.get('other-services');
  if (!categoryId) throw new Error('No categories exist, so listings cannot be saved.');
  const slugBase = slugify(rec.name) || 'business';
  const exists = (slug: string) => Boolean(db.prepare('SELECT 1 FROM businesses WHERE slug = ?').get(slug));
  const slug = uniqueBusinessSlug(slugBase, rec.city, exists);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO businesses (
       id, owner_id, name, slug, category_id, description, tags, address, province, city, suburb, postal_code, lat, lng,
       phone, email, website, source_url, source_label, logo_url, cover_image_url, price_range, verified, is_demo, featured,
       status, view_count, auto_ingested, last_synced_at, created_at, updated_at, approved_at
     ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0, 0, 0, 'approved', 0, 1, ?, ?, ?, ?)`,
  ).run(
    id, rec.name, slug, categoryId, rec.description, rec.tags, rec.address, rec.province, rec.city, rec.suburb, rec.postalCode,
    rec.lat, rec.lng, rec.phone, rec.email, rec.website, rec.sourceUrl, rec.sourceLabel, rec.priceRange, now, now, now, now,
  );
  writeHoursIfNone(id, rec.hours);
  rec.services.slice(0, 8).forEach((service, index) => {
    db.prepare('INSERT INTO business_services (id, business_id, name, description, sort_order) VALUES (?, ?, ?, NULL, ?)').run(randomUUID(), id, service, index);
  });
  await addAutoImagesIfNone(id, rec);
  registerSource(id, rec);
  if (rec.website) {
    db.prepare('INSERT OR IGNORE INTO website_scans (business_id, next_scan_at) VALUES (?, ?)').run(id, new Date(Date.now() + 2 * 60_000).toISOString());
  }
  return id;
}

async function mergeDiscovered(rec: DiscoveredBusiness, index: BusinessIndex, categories: Map<string, string>): Promise<'added' | 'updated' | 'unchanged'> {
  const external = db.prepare('SELECT business_id FROM business_sources WHERE provider = ? AND external_id = ?').get(rec.provider, rec.externalId) as { business_id: string } | undefined;
  let existingId: string | undefined = external?.business_id;
  if (!existingId) {
    const key = `${normalizeName(rec.name)}|${rec.city.toLowerCase()}`;
    const byName = index.nameCityMap.get(key);
    if (byName) existingId = byName;
  }
  if (!existingId && rec.phone) {
    const phone = normalizePhone(rec.phone);
    const byPhone = phone ? index.phoneMap.get(phone) : undefined;
    if (byPhone) {
      const row = index.rows.find((item) => item.id === byPhone);
      if (row && namesRelated(row.name, rec.name)) existingId = byPhone;
    }
  }
  if (!existingId && rec.website) {
    const site = websiteKey(rec.website);
    const bySite = site ? index.websiteMap.get(site) : undefined;
    if (bySite) {
      const row = index.rows.find((item) => item.id === bySite);
      if (row && (namesRelated(row.name, rec.name) || row.city.toLowerCase() === rec.city.toLowerCase())) existingId = bySite;
    }
  }

  if (!existingId) {
    const id = await insertDiscoveredBusiness(rec, categories);
    const row = db
      .prepare('SELECT id, name, city, phone, website, owner_id, is_demo, cover_image_url, source_url, lat, lng, address, suburb, postal_code, email FROM businesses WHERE id = ?')
      .get(id) as BusinessIndex['rows'][number];
    index.rows.push(row);
    const phone = normalizePhone(row.phone);
    if (phone) index.phoneMap.set(phone, id);
    index.nameCityMap.set(`${normalizeName(row.name)}|${row.city.toLowerCase()}`, id);
    const site = websiteKey(row.website);
    if (site) index.websiteMap.set(site, id);
    return 'added';
  }

  const row = index.rows.find((item) => item.id === existingId);
  if (!row) {
    // The linked business was deleted. Register against the current record's own row if possible, otherwise add fresh.
    return 'unchanged';
  }
  const now = nowIso();
  db.prepare('UPDATE businesses SET last_synced_at = ? WHERE id = ?').run(now, row.id);
  registerSource(row.id, rec);
  if (rec.website) {
    db.prepare('INSERT OR IGNORE INTO website_scans (business_id, next_scan_at) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM businesses WHERE id = ?)').run(row.id, now, row.id);
  }
  // Listings with an owner are controlled by that owner. Only the public source record is refreshed.
  if (row.owner_id) return 'unchanged';

  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const fill = (column: string, value: string | number | null | undefined, current: unknown) => {
    if (value !== null && value !== undefined && value !== '' && (current === null || current === undefined || current === '')) {
      sets.push(`${column} = ?`);
      values.push(value);
    }
  };
  fill('phone', rec.phone, row.phone);
  fill('email', rec.email, row.email);
  fill('website', rec.website, row.website);
  fill('address', rec.address, row.address);
  fill('suburb', rec.suburb, row.suburb);
  fill('postal_code', rec.postalCode, row.postal_code);
  fill('lat', rec.lat, row.lat);
  fill('lng', rec.lng, row.lng);
  let changed = false;
  if (sets.length) {
    db.prepare(`UPDATE businesses SET ${sets.join(', ')} WHERE id = ?`).run(...values, row.id);
    changed = true;
    if (rec.phone && !row.phone) { const p = normalizePhone(rec.phone); if (p) index.phoneMap.set(p, row.id); }
    if (rec.website && !row.website) { const s = websiteKey(rec.website); if (s) index.websiteMap.set(s, row.id); }
  }
  if (writeHoursIfNone(row.id, rec.hours)) changed = true;
  if (await addAutoImagesIfNone(row.id, rec)) changed = true;
  return changed ? 'updated' : 'unchanged';
}

// ---------------------------------------------------------------------------
// Website product and discount updates
// ---------------------------------------------------------------------------

type ExistingProduct = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number | null;
  discount_price_cents: number | null;
  image_url: string | null;
  source_url: string | null;
  external_key: string | null;
  auto_ingested: number;
  sort_order: number;
};

const NAME_NOISE = new Set(['the', 'and', 'with', 'for', 'only', 'special', 'large', 'small', 'regular', 'single', 'each', 'from', 'per', 'our', 'new']);

function comparableTokens(name: string): Set<string> {
  return new Set(normalizeName(name).split(' ').filter((token) => token.length > 1 && !NAME_NOISE.has(token)));
}

/** True when two product names describe the same item, for example "King Prawns" and "King Prawns (6)". */
function similarProductName(a: string, b: string): boolean {
  const left = comparableTokens(a);
  const right = comparableTokens(b);
  if (!left.size || !right.size) return false;
  let common = 0;
  for (const token of left) if (right.has(token)) common += 1;
  const smaller = Math.min(left.size, right.size);
  return common >= Math.min(2, smaller) && common / smaller >= 0.8;
}

function mergeSiteProducts(businessId: string, products: Awaited<ReturnType<typeof scanWebsite>>['products'], scannedUrls: string[]): { added: number; updated: number; deals: number } {
  const now = nowIso();
  const existing = db
    .prepare('SELECT id, name, description, price_cents, discount_price_cents, image_url, source_url, external_key, auto_ingested, sort_order FROM business_products WHERE business_id = ?')
    .all(businessId) as ExistingProduct[];
  const manualNames = existing.filter((row) => !row.auto_ingested).map((row) => row.name);
  const autoNames = existing.filter((row) => row.auto_ingested).map((row) => ({ key: row.external_key, name: row.name }));
  const byKey = new Map(existing.filter((row) => row.auto_ingested && row.external_key).map((row) => [row.external_key as string, row]));
  let maxOrder = existing.reduce((max, row) => Math.max(max, row.sort_order), -1);
  const seen = new Set<string>();
  let added = 0;
  let updated = 0;
  let deals = 0;

  for (const product of products) {
    seen.add(product.key);
    // Hand-written or owner products win. Skip site items that clearly describe the same thing.
    if (manualNames.some((name) => similarProductName(product.name, name))) continue;
    const cur = byKey.get(product.key);
    if (cur) {
      let regular = cur.price_cents;
      let discount = cur.discount_price_cents;
      if (product.explicitDiscount && product.priceCents !== null && product.discountPriceCents !== null && product.discountPriceCents < product.priceCents) {
        regular = product.priceCents;
        discount = product.discountPriceCents;
      } else if (product.priceCents !== null) {
        if (regular !== null && product.priceCents < regular) {
          // The page shows a lower price than the old normal price: treat it as a discount.
          discount = product.priceCents;
        } else if (regular !== null && discount !== null && product.priceCents >= regular) {
          // Back to the old normal price: the discount ended.
          regular = product.priceCents;
          discount = null;
        } else if (regular === null) {
          regular = product.priceCents;
        } else if (discount === null && product.priceCents !== regular) {
          regular = product.priceCents;
        } else if (discount !== null && product.priceCents !== discount && product.priceCents >= regular) {
          discount = null;
        }
      }
      if (discount !== null && regular !== null && discount >= regular) discount = null;
      const description = product.description ?? cur.description;
      const image = product.imageUrl ?? cur.image_url;
      const changed = regular !== cur.price_cents || discount !== cur.discount_price_cents || description !== cur.description || image !== cur.image_url
        || product.name !== cur.name || product.sourceUrl !== cur.source_url;
      db.prepare(
        'UPDATE business_products SET name = ?, description = ?, price_cents = ?, discount_price_cents = ?, image_url = ?, source_url = ?, last_seen_at = ? WHERE id = ?',
      ).run(product.name, description, regular, discount, image, product.sourceUrl, now, cur.id);
      if (changed) updated += 1;
      if (discount !== null && regular !== null && discount < regular) deals += 1;
    } else {
      // Do not add a second copy of an item that is already listed automatically under a slightly different name.
      if (autoNames.some((row) => row.key !== product.key && similarProductName(product.name, row.name))) continue;
      const regular = product.priceCents ?? product.discountPriceCents;
      const discount = product.explicitDiscount && product.priceCents !== null && product.discountPriceCents !== null && product.discountPriceCents < product.priceCents ? product.discountPriceCents : null;
      if (regular === null && !product.description && !product.imageUrl) continue;
      maxOrder += 1;
      db.prepare(
        `INSERT INTO business_products (id, business_id, name, description, price_cents, discount_price_cents, image_url, source_url, image_illustrative, sort_order, auto_ingested, external_key, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?)`,
      ).run(randomUUID(), businessId, product.name, product.description, regular, discount, product.imageUrl, product.sourceUrl, maxOrder, product.key, now);
      autoNames.push({ key: product.key, name: product.name });
      added += 1;
      if (discount !== null) deals += 1;
    }
  }

  // Remove auto-collected products that are no longer on pages we could read this time.
  if (scannedUrls.length) {
    const pages = new Set(scannedUrls);
    for (const row of existing) {
      if (!row.auto_ingested || !row.external_key || seen.has(row.external_key)) continue;
      if (row.source_url && pages.has(row.source_url)) db.prepare('DELETE FROM business_products WHERE id = ?').run(row.id);
    }
  }
  return { added, updated, deals };
}

// ---------------------------------------------------------------------------
// Cycles
// ---------------------------------------------------------------------------

/** OpenStreetMap's free servers are shared. Wait at least this long between requests. */
const OSM_GAP_MS = 7_000;
/** Small towns searched together in one request. One request covers up to this many towns. */
const OSM_BATCH_SIZE = 4;
/** Smaller search circle for small towns, so a grouped request costs the free server less. */
const OSM_SMALL_RADIUS_M = 7_000;
/** Only towns this close to each other share a request. */
const OSM_NEAR_KM = 60;
let lastOsmRequestAt = 0;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Names already seen automatically in other towns are usually chains. Give local businesses priority. */
function chainNameCounts(): Map<string, number> {
  const rows = db
    .prepare('SELECT name AS key, COUNT(DISTINCT city) AS towns FROM businesses WHERE auto_ingested = 1 GROUP BY LOWER(TRIM(name))')
    .all() as { key: string; towns: number }[];
  return new Map(rows.map((row) => [normalizeName(row.key), row.towns]));
}

function osmSortScore(record: DiscoveredBusiness, chains: Map<string, number>): number {
  const chain = (chains.get(normalizeName(record.name)) ?? 0) >= 1;
  return osmRichness(record) - (chain ? 6 : 0);
}

/**
 * Pick the listings to add for one town: a few best places from every category first (round by round, food first),
 * then the rest by score. Without this, shops with many map tags filled all 30 slots and towns lost their restaurants.
 */
function selectOsmRecords(records: DiscoveredBusiness[], chains: Map<string, number>): DiscoveredBusiness[] {
  const scored = records.map((record) => ({ record, score: osmSortScore(record, chains) }));
  const groups = new Map<string, typeof scored>();
  for (const item of scored) {
    const list = groups.get(item.record.categorySlug) ?? [];
    list.push(item);
    groups.set(item.record.categorySlug, list);
  }
  for (const list of groups.values()) list.sort((a, b) => b.score - a.score || a.record.name.localeCompare(b.record.name));
  const order = ['restaurants-food', ...[...groups.keys()].filter((slug) => slug !== 'restaurants-food').sort()];
  const picked: DiscoveredBusiness[] = [];
  const taken = new Set<DiscoveredBusiness>();
  for (let round = 0; round < OSM_PER_CATEGORY; round += 1) {
    for (const slug of order) {
      const item = groups.get(slug)?.[round];
      if (!item) continue;
      picked.push(item.record);
      taken.add(item.record);
    }
  }
  for (const item of [...scored].sort((a, b) => b.score - a.score || a.record.name.localeCompare(b.record.name))) {
    if (!taken.has(item.record)) picked.push(item.record);
  }
  return picked;
}

async function runWebsiteScans(summary: RunSummary, opts: { trigger: 'schedule' | 'manual'; limit?: number }, deadline: number, errors: string[]): Promise<void> {
  const cap = getSettingNumber('daily_cap_websites');
  const remaining = Math.max(0, cap - todayUsage('websites'));
  if (remaining <= 0) return;
  const limit = Math.min(opts.limit ?? (opts.trigger === 'manual' ? 3 : 4), remaining, 10);
  if (limit <= 0) return;
  const rows = db
    .prepare(
      `SELECT ws.business_id, b.name, b.website
       FROM website_scans ws JOIN businesses b ON b.id = ws.business_id
       WHERE b.status = 'approved' AND b.is_demo = 0 AND b.website IS NOT NULL AND b.website <> '' AND ws.next_scan_at <= ?
       ORDER BY ws.next_scan_at ASC LIMIT ?`,
    )
    .all(nowIso(), limit) as { business_id: string; name: string; website: string }[];
  const rescanHours = Math.max(1, getSettingNumber('rescan_websites_hours'));
  for (const row of rows) {
    if (Date.now() > deadline) break;
    addUsage('websites', 1);
    summary.requests += 1;
    try {
      const result = await scanWebsite(row.website);
      const merged = mergeSiteProducts(row.business_id, result.products, result.scannedUrls);
      summary.productsAdded += merged.added;
      summary.productsUpdated += merged.updated;
      summary.dealsFound += merged.deals;
      summary.tasksDone += 1;
      if (result.phone || result.email) {
        db.prepare('UPDATE businesses SET phone = COALESCE(phone, ?), email = COALESCE(email, ?) WHERE id = ?').run(result.phone, result.email, row.business_id);
      }
      if (result.imageUrls.length) {
        const hasImages = (db.prepare('SELECT COUNT(*) AS count FROM business_images WHERE business_id = ?').get(row.business_id) as { count: number }).count > 0;
        if (!hasImages) {
          // Only keep links that really return a picture, so no broken images end up on the site.
          const usableImages: string[] = [];
          for (const imageUrl of result.imageUrls) {
            if (await isServableImage(imageUrl)) usableImages.push(imageUrl);
          }
          const insert = db.prepare('INSERT INTO business_images (id, business_id, url, alt, sort_order, created_at, source_ref, auto_ingested) VALUES (?, ?, ?, ?, ?, ?, NULL, 1)');
          usableImages.forEach((imageUrl, index) => insert.run(randomUUID(), row.business_id, imageUrl, null, index, nowIso()));
          if (usableImages.length) db.prepare('UPDATE businesses SET cover_image_url = COALESCE(cover_image_url, ?) WHERE id = ?').run(usableImages[0], row.business_id);
        }
      }
      const nextScan = new Date(Date.now() + rescanHours * HOUR).toISOString();
      db.prepare(
        `UPDATE website_scans SET status = ?, last_scanned_at = ?, next_scan_at = ?, pages_scanned = ?, products_found = ?, deals_found = ?, last_error = ?, updated_at = ? WHERE business_id = ?`,
      ).run(result.skipped ? 'skipped' : 'done', nowIso(), nextScan, result.scannedUrls.length, result.products.length, merged.deals, result.note, nowIso(), row.business_id);
    } catch (err) {
      summary.tasksFailed += 1;
      const message = (err instanceof Error ? err.message : 'Unknown error').slice(0, 400);
      errors.push(`Website ${row.name}: ${message}`);
      db.prepare("UPDATE website_scans SET status = 'error', last_error = ?, next_scan_at = ?, updated_at = ? WHERE business_id = ?").run(
        message, new Date(Date.now() + 6 * HOUR).toISOString(), nowIso(), row.business_id,
      );
    }
  }
}

/**
 * OpenStreetMap towns, grouped into a few polite requests. Nearby small towns share one request,
 * so more towns get covered while the free server gets fewer, lighter requests.
 */
async function runOsmTasks(
  summary: RunSummary,
  maxRequests: number,
  deadline: number,
  opts: { trigger: 'schedule' | 'manual'; city?: string; limit?: number },
  errors: string[],
): Promise<void> {
  const rescanDays = Math.max(1, getSettingNumber('rescan_osm_days'));
  const now = nowIso();
  const poolLimit = opts.city ? 1 : 200;
  const pool = db
    .prepare(
      `SELECT id, provider, city, province, category_slug, lat, lng, priority, status, attempts
       FROM ingestion_tasks
       WHERE provider = 'osm' AND next_run_at <= ? AND status IN ('pending', 'done', 'error') ${opts.city ? 'AND city = ?' : ''}
       ORDER BY priority ASC, next_run_at ASC, city ASC LIMIT ?`,
    )
    .all(...(opts.city ? [now, opts.city, poolLimit] : [now, poolLimit])) as TaskRow[];
  if (!pool.length) return;

  const used = new Set<string>();
  let requests = 0;
  while (requests < maxRequests && Date.now() < deadline) {
    const seed = pool.find((task) => !used.has(task.id));
    if (!seed) break;
    used.add(seed.id);
    const batch: TaskRow[] = [seed];
    // Big cities get their own full-size request. Small towns are grouped with close neighbours.
    if (!opts.city && seed.priority > 1) {
      const neighbours = pool
        .filter((task) => !used.has(task.id) && task.priority > 1 && task.province === seed.province)
        .map((task) => ({ task, km: distanceKm(seed.lat, seed.lng, task.lat, task.lng) }))
        .filter((item) => item.km <= OSM_NEAR_KM)
        .sort((a, b) => a.km - b.km);
      for (const item of neighbours) {
        if (batch.length >= OSM_BATCH_SIZE) break;
        batch.push(item.task);
        used.add(item.task.id);
      }
    }
    requests += 1;
    const radiusM = seed.priority <= 1 ? OSM_RADIUS_M : OSM_SMALL_RADIUS_M;
    for (const task of batch) {
      db.prepare("UPDATE ingestion_tasks SET status = 'running', updated_at = ? WHERE id = ?").run(nowIso(), task.id);
    }
    addUsage('osm', 1);
    summary.requests += 1;
    try {
      const sinceLast = Date.now() - lastOsmRequestAt;
      if (sinceLast < OSM_GAP_MS) await wait(OSM_GAP_MS - sinceLast);
      lastOsmRequestAt = Date.now();
      const results = await discoverOsmBatch(batch.map((task) => ({
        town: { name: task.city, province: task.province, lat: task.lat, lng: task.lng },
        radiusM,
      })));
      const byCity = new Map(results.map((result) => [result.town.name, result.found]));
      const index = buildBusinessIndex();
      const chains = chainNameCounts();
      const freshCategories = categoryIds();
      for (const task of batch) {
        const found = byCity.get(task.city) ?? [];
        // OpenStreetMap can list hundreds of small shops and offices in a big city. Add the best-covered ones
        // from every category first (website, phone, hours, address, photos first), and let local businesses go before chains.
        const ordered = selectOsmRecords(found, chains);
        let added = 0;
        let updated = 0;
        for (const record of ordered) {
          if (added >= MAX_NEW_OSM_PER_TOWN) break;
          const outcome = await mergeDiscovered(record, index, freshCategories);
          if (outcome === 'added') {
            added += 1;
            summary.businessesAdded += 1;
          } else if (outcome === 'updated') {
            updated += 1;
            summary.businessesUpdated += 1;
          }
        }
        db.prepare(
          `UPDATE ingestion_tasks SET status = 'done', attempts = attempts + 1, found_count = ?, added_count = ?, updated_count = ?, requests_count = requests_count + 1,
           last_error = NULL, last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?`,
        ).run(found.length, added, updated, nowIso(), new Date(Date.now() + rescanDays * DAY).toISOString(), nowIso(), task.id);
        summary.tasksDone += 1;
      }
    } catch (err) {
      summary.tasksFailed += batch.length;
      const message = (err instanceof Error ? err.message : 'Unknown error').slice(0, 500);
      errors.push(`OpenStreetMap · ${batch.map((task) => task.city).join(', ')}: ${message}`);
      const until = err instanceof OsmBusyError ? Date.now() + err.retryAfterMs : 0;
      for (const task of batch) {
        const attempts = task.attempts + 1;
        const backoffMs = until ? until - Date.now() : Math.min(24, attempts * 2) * HOUR;
        db.prepare(
          "UPDATE ingestion_tasks SET status = 'error', attempts = attempts + 1, requests_count = requests_count + 1, last_error = ?, last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?",
        ).run(message, nowIso(), new Date(Date.now() + backoffMs).toISOString(), nowIso(), task.id);
      }
      if (until) {
        // Pause OpenStreetMap searches for a while so the shared public server can recover.
        setSetting('osm_pause_until', new Date(until).toISOString());
        break;
      }
    }
  }
}

async function runTownTasks(
  provider: 'osm' | 'google',
  summary: RunSummary,
  opts: { trigger: 'schedule' | 'manual'; provider?: IngestProvider; city?: string; limit?: number },
  deadline: number,
  errors: string[],
): Promise<void> {
  const capKey = provider === 'google' ? 'daily_cap_google' : 'daily_cap_osm';
  const remaining = Math.max(0, getSettingNumber(capKey) - todayUsage(provider));
  if (remaining <= 0) return;
  if (provider === 'google') {
    if (!googleApiKey()) return;
    if (getSetting('google_paused') === '1') {
      if (!(opts.trigger === 'manual' && opts.provider === 'google')) return;
      setSetting('google_paused', '0');
      setSetting('google_last_error', '');
    }
  }
  const wanted = opts.limit ?? (opts.trigger === 'manual' ? 3 : provider === 'osm' ? 3 : 8);
  const maxTasks = Math.min(wanted, remaining, 12);
  if (maxTasks <= 0) return;

  if (opts.city) {
    const now = nowIso();
    db.prepare('UPDATE ingestion_tasks SET next_run_at = ? WHERE provider = ? AND city = ? AND next_run_at > ? AND status <> ?').run(now, provider, opts.city, now, 'running');
  }
  if (provider === 'osm') {
    const pauseUntil = getSetting('osm_pause_until');
    if (pauseUntil && Date.parse(pauseUntil) > Date.now() - 5_000) {
      const waitMs = Date.parse(pauseUntil) - Date.now();
      // manual runs for one town still respect the wait, but only the remaining time up to 20 seconds
      if (opts.city) await wait(Math.min(20_000, Math.max(0, waitMs)));
      if (!opts.city) return;
    }
    await runOsmTasks(summary, maxTasks, deadline, opts, errors);
    return;
  }

  const tasks = db
    .prepare(
      `SELECT id, provider, city, province, category_slug, lat, lng, priority, status, attempts
       FROM ingestion_tasks
       WHERE provider = ? AND next_run_at <= ? AND status IN ('pending', 'done', 'error') ${opts.city ? 'AND city = ?' : ''}
       ORDER BY priority ASC, next_run_at ASC, city ASC LIMIT ?`,
    )
    .all(...(opts.city ? [provider, nowIso(), opts.city, maxTasks] : [provider, nowIso(), maxTasks])) as TaskRow[];

  const categories = categoryIds();
  const rescanDays = getSettingNumber('rescan_google_days');

  for (const task of tasks) {
    if (Date.now() > deadline) break;
    db.prepare("UPDATE ingestion_tasks SET status = 'running', updated_at = ? WHERE id = ?").run(nowIso(), task.id);
    addUsage(provider, 1);
    summary.requests += 1;
    try {
      const town: TownTarget = { name: task.city, province: task.province, lat: task.lat, lng: task.lng };
      const found = await discoverGoogle(town, task.category_slug);
      const index = buildBusinessIndex();
      let added = 0;
      let updated = 0;
      const freshCategories = categoryIds();
      for (const record of found) {
        const outcome = await mergeDiscovered(record, index, freshCategories.size ? freshCategories : categories);
        if (outcome === 'added') {
          added += 1;
          summary.businessesAdded += 1;
        } else if (outcome === 'updated') {
          updated += 1;
          summary.businessesUpdated += 1;
        }
      }
      db.prepare(
        `UPDATE ingestion_tasks SET status = 'done', attempts = attempts + 1, found_count = ?, added_count = ?, updated_count = ?, requests_count = requests_count + 1,
         last_error = NULL, last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?`,
      ).run(found.length, added, updated, nowIso(), new Date(Date.now() + Math.max(1, rescanDays) * DAY).toISOString(), nowIso(), task.id);
      summary.tasksDone += 1;
    } catch (err) {
      summary.tasksFailed += 1;
      const message = (err instanceof Error ? err.message : 'Unknown error').slice(0, 500);
      errors.push(`Google Maps · ${task.city}${task.category_slug !== '*' ? ` · ${task.category_slug}` : ''}: ${message}`);
      const attempts = task.attempts + 1;
      const backoffMs = Math.min(24, attempts * 2) * HOUR;
      db.prepare(
        "UPDATE ingestion_tasks SET status = 'error', attempts = attempts + 1, requests_count = requests_count + 1, last_error = ?, last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?",
      ).run(message, nowIso(), new Date(Date.now() + backoffMs).toISOString(), nowIso(), task.id);
      if (err instanceof GoogleAuthError) {
        setSetting('google_paused', '1');
        setSetting('google_last_error', message);
        break;
      }
    }
  }
}

export async function runIngestCycle(opts: { trigger: 'schedule' | 'manual'; provider?: IngestProvider; city?: string; limit?: number }): Promise<RunSummary> {
  if (cycleRunning) throw new HttpError(409, 'INGEST_BUSY', 'An update cycle is already running. Try again in a moment.');
  cycleRunning = true;
  ensureIngestionSetup();
  const startedAt = nowIso();
  const runId = randomUUID();
  const provider: IngestProvider = opts.provider ?? 'all';
  const summary: RunSummary = {
    trigger: opts.trigger, provider, startedAt, finishedAt: startedAt, tasksDone: 0, tasksFailed: 0, businessesAdded: 0, businessesUpdated: 0,
    productsAdded: 0, productsUpdated: 0, dealsFound: 0, requests: 0, errors: [],
  };
  db.prepare('INSERT INTO ingestion_runs (id, trigger, provider, status, started_at) VALUES (?, ?, ?, ?, ?)').run(runId, opts.trigger, provider, 'running', startedAt);
  const deadline = Date.now() + (opts.trigger === 'manual' ? 50_000 : 75_000);
  try {
    // OpenStreetMap goes first so slow website pages cannot use up its turn.
    if (provider === 'all' || provider === 'osm') await runTownTasks('osm', summary, { ...opts, provider }, deadline, summary.errors);
    if (provider === 'all' || provider === 'websites') await runWebsiteScans(summary, opts, deadline, summary.errors);
    if (provider === 'all' || provider === 'google') await runTownTasks('google', summary, { ...opts, provider }, deadline, summary.errors);
  } catch (err) {
    summary.errors.push((err instanceof Error ? err.message : 'Unknown error').slice(0, 500));
  } finally {
    summary.finishedAt = nowIso();
    db.prepare(
      `UPDATE ingestion_runs SET status = 'done', finished_at = ?, tasks_done = ?, tasks_failed = ?, businesses_added = ?, businesses_updated = ?,
       products_added = ?, products_updated = ?, deals_found = ?, requests = ?, errors = ? WHERE id = ?`,
    ).run(
      summary.finishedAt, summary.tasksDone, summary.tasksFailed, summary.businessesAdded, summary.businessesUpdated,
      summary.productsAdded, summary.productsUpdated, summary.dealsFound, summary.requests,
      summary.errors.length ? JSON.stringify(summary.errors.slice(0, 20)) : null, runId,
    );
    // Keep the run log small.
    db.prepare("DELETE FROM ingestion_runs WHERE id NOT IN (SELECT id FROM ingestion_runs ORDER BY started_at DESC LIMIT 200)").run();
    cycleRunning = false;
  }
  return summary;
}

export function retryFailed(): number {
  const now = nowIso();
  const tasks = db.prepare("UPDATE ingestion_tasks SET status = 'pending', next_run_at = ?, last_error = NULL WHERE status = 'error'").run(now).changes;
  db.prepare("UPDATE website_scans SET next_scan_at = ?, last_error = NULL WHERE status = 'error'").run(now);
  setSetting('google_paused', '0');
  setSetting('google_last_error', '');
  return tasks;
}

// ---------------------------------------------------------------------------
// Status for the admin console
// ---------------------------------------------------------------------------

export function getIngestStatus() {
  const now = nowIso();
  const categories = CATEGORY_SEEDS.length;
  const townCount = ALL_CITIES.length;
  const taskRows = db
    .prepare("SELECT provider, status, COUNT(*) AS count, COUNT(DISTINCT city) AS towns FROM ingestion_tasks GROUP BY provider, status")
    .all() as { provider: string; status: string; count: number; towns: number }[];
  const tasksFor = (provider: string) => {
    const done = taskRows.find((row) => row.provider === provider && row.status === 'done')?.count ?? 0;
    const pending = taskRows.filter((row) => row.provider === provider && ['pending', 'running'].includes(row.status)).reduce((sum, row) => sum + row.count, 0);
    const error = taskRows.find((row) => row.provider === provider && row.status === 'error')?.count ?? 0;
    const total = taskRows.filter((row) => row.provider === provider).reduce((sum, row) => sum + row.count, 0);
    const townsDone = provider === 'google'
      ? (db.prepare("SELECT COUNT(*) AS count FROM (SELECT city FROM ingestion_tasks WHERE provider = 'google' AND status = 'done' GROUP BY city HAVING COUNT(*) >= ?)").get(categories) as { count: number }).count
      : (db.prepare("SELECT COUNT(DISTINCT city) AS count FROM ingestion_tasks WHERE provider = 'osm' AND status = 'done'").get() as { count: number }).count;
    return { done, pending, error, total, townsDone };
  };

  const capOsm = getSettingNumber('daily_cap_osm');
  const capGoogle = getSettingNumber('daily_cap_google');
  const capWebsites = getSettingNumber('daily_cap_websites');
  const usageOsm = todayUsage('osm');
  const usageGoogle = todayUsage('google');
  const usageWebsites = todayUsage('websites');
  const googleConfigured = Boolean(googleApiKey());

  const scanStatusRows = db.prepare('SELECT status, COUNT(*) AS count FROM website_scans GROUP BY status').all() as { status: string; count: number }[];
  const eligibleSites = (db.prepare("SELECT COUNT(*) AS count FROM businesses WHERE status = 'approved' AND is_demo = 0 AND website IS NOT NULL AND website <> ''").get() as { count: number }).count;
  const dueSites = (db.prepare(
    `SELECT COUNT(*) AS count FROM website_scans ws JOIN businesses b ON b.id = ws.business_id
     WHERE b.status = 'approved' AND b.is_demo = 0 AND b.website IS NOT NULL AND b.website <> '' AND ws.next_scan_at <= ?`,
  ).get(now) as { count: number }).count;

  const totals = {
    autoBusinesses: (db.prepare('SELECT COUNT(*) AS count FROM businesses WHERE auto_ingested = 1').get() as { count: number }).count,
    autoProducts: (db.prepare('SELECT COUNT(*) AS count FROM business_products WHERE auto_ingested = 1').get() as { count: number }).count,
    autoDeals: (db.prepare('SELECT COUNT(*) AS count FROM business_products WHERE auto_ingested = 1 AND price_cents IS NOT NULL AND discount_price_cents IS NOT NULL AND discount_price_cents < price_cents').get() as { count: number }).count,
    autoImages: (db.prepare('SELECT COUNT(*) AS count FROM business_images WHERE auto_ingested = 1').get() as { count: number }).count,
    sourceRecords: (db.prepare('SELECT COUNT(*) AS count FROM business_sources').get() as { count: number }).count,
  };

  const recentRuns = (db.prepare('SELECT id, trigger, provider, status, started_at, finished_at, tasks_done, tasks_failed, businesses_added, businesses_updated, products_added, products_updated, deals_found, requests, errors FROM ingestion_runs ORDER BY started_at DESC LIMIT 12').all() as {
    id: string; trigger: string; provider: string; status: string; started_at: string; finished_at: string | null; tasks_done: number; tasks_failed: number;
    businesses_added: number; businesses_updated: number; products_added: number; products_updated: number; deals_found: number; requests: number; errors: string | null;
  }[]).map((run) => ({
    id: run.id, trigger: run.trigger, provider: run.provider, status: run.status, startedAt: run.started_at, finishedAt: run.finished_at,
    tasksDone: run.tasks_done, tasksFailed: run.tasks_failed, businessesAdded: run.businesses_added, businessesUpdated: run.businesses_updated,
    productsAdded: run.products_added, productsUpdated: run.products_updated, dealsFound: run.deals_found, requests: run.requests,
    errors: run.errors ? (JSON.parse(run.errors) as string[]) : [],
  }));

  const recentBusinesses = (db.prepare(
    `SELECT b.name, b.slug, b.city, b.province, b.created_at, b.last_synced_at, b.cover_image_url, c.name AS category_name,
            (SELECT bs.provider FROM business_sources bs WHERE bs.business_id = b.id ORDER BY bs.last_seen_at DESC LIMIT 1) AS provider,
            (SELECT bs.source_url FROM business_sources bs WHERE bs.business_id = b.id ORDER BY bs.last_seen_at DESC LIMIT 1) AS source_url
     FROM businesses b JOIN categories c ON c.id = b.category_id WHERE b.auto_ingested = 1 ORDER BY b.created_at DESC LIMIT 10`,
  ).all() as {
    name: string; slug: string; city: string; province: string; created_at: string; last_synced_at: string | null; cover_image_url: string | null;
    category_name: string; provider: string | null; source_url: string | null;
  }[]).map((row) => ({
    name: row.name, slug: row.slug, city: row.city, province: row.province, category: row.category_name, createdAt: row.created_at,
    lastSyncedAt: row.last_synced_at, coverImage: row.cover_image_url, provider: row.provider, sourceUrl: row.source_url,
  }));

  const townErrors = (db.prepare("SELECT provider, city, category_slug, last_error, attempts, updated_at FROM ingestion_tasks WHERE status = 'error' ORDER BY updated_at DESC LIMIT 8").all() as {
    provider: string; city: string; category_slug: string; last_error: string; attempts: number; updated_at: string;
  }[]).map((row) => ({ provider: row.provider, city: row.city, category: row.category_slug === '*' ? 'All categories' : row.category_slug, error: row.last_error, attempts: row.attempts, at: row.updated_at }));
  const siteErrors = (db.prepare(
    "SELECT b.name, ws.last_error, ws.updated_at FROM website_scans ws JOIN businesses b ON b.id = ws.business_id WHERE ws.status = 'error' ORDER BY ws.updated_at DESC LIMIT 5",
  ).all() as { name: string; last_error: string; updated_at: string }[]).map((row) => ({ provider: 'websites', city: row.name, category: 'Website scan', error: row.last_error, attempts: row.attempts, at: row.updated_at }));

  const osm = tasksFor('osm');
  const google = tasksFor('google');
  const costPer1000 = getSettingNumber('google_cost_per_1000_usd');
  const googlePaused = getSetting('google_paused') === '1';

  return {
    enabled: getSetting('auto_enabled') === '1',
    running: cycleRunning,
    serverTime: now,
    settings: {
      dailyCapOsm: capOsm, dailyCapGoogle: capGoogle, dailyCapWebsites: capWebsites,
      rescanOsmDays: getSettingNumber('rescan_osm_days'), rescanGoogleDays: getSettingNumber('rescan_google_days'),
      rescanWebsitesHours: getSettingNumber('rescan_websites_hours'), googleCostPer1000Usd: costPer1000,
    },
    townCount,
    categoryCount: categories,
    providers: [
      {
        id: 'osm', name: 'OpenStreetMap', configured: true, paused: false, mode: 'Free · no key needed',
        description: 'Free public map data. Finds businesses, addresses, phone numbers, websites, opening hours and some photos. Shared public servers, so FindIt searches gently. Nearby small towns share one request.',
        pausedUntil: getSetting('osm_pause_until') || null,
        usageToday: usageOsm, dailyCap: capOsm, ...osm,
        perDay: Math.max(1, capOsm),
        estimatedCostTodayUsd: 0,
      },
      {
        id: 'google', name: 'Google Maps', configured: googleConfigured, paused: googlePaused, mode: 'Paid · needs GOOGLE_PLACES_API_KEY',
        description: 'Google Places API (New). Adds business photos, opening hours, phone numbers and businesses that OpenStreetMap misses.',
        usageToday: usageGoogle, dailyCap: capGoogle, ...google,
        perDay: Math.max(1, capGoogle),
        estimatedCostTodayUsd: Number(((usageGoogle * costPer1000) / 1000).toFixed(2)),
        envVar: 'GOOGLE_PLACES_API_KEY',
        lastError: getSetting('google_last_error') || null,
      },
      {
        id: 'websites', name: 'Business websites', configured: true, paused: false, mode: 'Free · reads public pages',
        description: 'Reads public business websites, menus, product pages and specials pages. Adds products, prices, real discounts and images from those pages.',
        usageToday: usageWebsites, dailyCap: capWebsites,
        total: eligibleSites, done: scanStatusRows.find((row) => row.status === 'done')?.count ?? 0,
        pending: dueSites, error: scanStatusRows.find((row) => row.status === 'error')?.count ?? 0,
        townsDone: 0, perDay: Math.max(1, capWebsites), estimatedCostTodayUsd: 0,
        skipped: scanStatusRows.find((row) => row.status === 'skipped')?.count ?? 0,
      },
    ],
    totals,
    recentRuns,
    recentBusinesses,
    errors: [...siteErrors, ...townErrors].slice(0, 10),
  };
}

export type IngestStatus = ReturnType<typeof getIngestStatus>;

// ---------------------------------------------------------------------------
// Background scheduler
// ---------------------------------------------------------------------------

export function startIngestionScheduler(): void {
  if (timer) return;
  try {
    ensureIngestionSetup();
  } catch (err) {
    console.error('[findit] Could not set up automatic updates:', err);
  }
  const tick = async () => {
    try {
      if (getSetting('auto_enabled') === '1' && !cycleRunning) {
        const summary = await runIngestCycle({ trigger: 'schedule' });
        if (summary.tasksDone || summary.tasksFailed) {
          console.log(`[findit] Auto-update cycle: ${summary.tasksDone} done, ${summary.tasksFailed} failed, +${summary.businessesAdded} businesses, +${summary.productsAdded} products, ${summary.dealsFound} deals.`);
        }
      }
    } catch (err) {
      if (!(err instanceof HttpError && err.code === 'INGEST_BUSY')) console.error('[findit] Auto-update cycle failed:', err instanceof Error ? err.message : err);
    } finally {
      timer = setTimeout(() => void tick(), 20_000);
      timer.unref?.();
    }
  };
  timer = setTimeout(() => void tick(), 6_000);
  timer.unref?.();
  console.log('[findit] Automatic updates are on. OpenStreetMap and business websites run without keys. Google Maps turns on when GOOGLE_PLACES_API_KEY is set.');
}
