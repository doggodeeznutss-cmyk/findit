import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { normalizeName, normalizeUrl, websiteKey } from './common';

const USER_AGENT = 'FindItBot/1.0 (South African local business directory; public business pages only)';
const MAX_PAGE_BYTES = 1_500_000;
const MAX_PAGES = 5;

export type SiteProduct = {
  /** Stable key for this business website. Same name on the site keeps the same key across scans. */
  key: string;
  name: string;
  description: string | null;
  /** Normal price in cents when the page shows "was R229". */
  priceCents: number | null;
  /** Discount price in cents when the page shows "now R129". */
  discountPriceCents: number | null;
  imageUrl: string | null;
  sourceUrl: string;
  /** True when the page itself showed a was/now or percentage discount. */
  explicitDiscount: boolean;
};

export type WebsiteScanResult = {
  scannedUrls: string[];
  products: SiteProduct[];
  phone: string | null;
  email: string | null;
  imageUrls: string[];
  skipped: boolean;
  note: string | null;
};

// ---------------------------------------------------------------------------
// Safe fetching: only public http(s) hosts, limited size, short timeout
// ---------------------------------------------------------------------------

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (parts.some((part) => !Number.isFinite(part))) return true;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (isIP(ip) === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80') || lower.startsWith('ff')) return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return false;
  }
  return true;
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('That website address is not a public internet address.');
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('That website address is not a public internet address.');
    return;
  }
  const addresses = await lookup(host, { all: true });
  if (!addresses.length) throw new Error(`Could not find the website host ${host}.`);
  if (addresses.some((entry) => isPrivateAddress(entry.address))) throw new Error('That website address is not a public internet address.');
}

type FetchTextResult = { text: string; finalUrl: string; contentType: string };

async function safeFetchText(rawUrl: string, opts: { accept: string; maxBytes: number; timeoutMs: number; requireHtml: boolean }): Promise<FetchTextResult> {
  let current = rawUrl;
  for (let hop = 0; hop < 5; hop += 1) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      throw new Error('Invalid website address.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https website addresses can be read.');
    await assertPublicHost(url.hostname);
    const res = await fetch(url.toString(), {
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, Accept: opts.accept, 'Accept-Language': 'en-ZA,en;q=0.9' },
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error(`Website returned HTTP ${res.status}.`);
      current = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) throw new Error(`Website returned HTTP ${res.status}.`);
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (opts.requireHtml && contentType !== 'text/html' && contentType !== 'application/xhtml+xml') {
      throw new Error('The page is not an HTML web page.');
    }
    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > opts.maxBytes) throw new Error('The page is too large to read.');
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > opts.maxBytes) throw new Error('The page is too large to read.');
    return { text: buffer.toString('utf8'), finalUrl: url.toString(), contentType };
  }
  throw new Error('The website redirected too many times.');
}

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------

type RobotsRule = { allow: boolean; pattern: string };
const robotsCache = new Map<string, { rules: RobotsRule[]; at: number }>();

function parseRobots(text: string): RobotsRule[] {
  const rules: RobotsRule[] = [];
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
  let current: { agents: string[]; rules: RobotsRule[] } | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      lastWasAgent = false;
      if (current && value) current.rules.push({ allow: field === 'allow', pattern: value });
    }
  }
  for (const group of groups) {
    if (group.agents.includes('*') || group.agents.some((agent) => agent.includes('findit'))) {
      rules.push(...group.rules);
    }
  }
  return rules;
}

function ruleMatches(pattern: string, path: string): boolean {
  const cleaned = pattern.replace(/\*+/g, '*');
  const anchored = cleaned.endsWith('$');
  const body = anchored ? cleaned.slice(0, -1) : cleaned;
  const regex = new RegExp(`^${body.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`);
  return regex.test(path);
}

async function robotsAllows(rawUrl: string): Promise<boolean> {
  const url = new URL(rawUrl);
  const origin = url.origin;
  const cached = robotsCache.get(origin);
  let rules: RobotsRule[];
  if (cached && Date.now() - cached.at < 12 * 3_600_000) {
    rules = cached.rules;
  } else {
    try {
      const res = await safeFetchText(`${origin}/robots.txt`, { accept: 'text/plain,*/*', maxBytes: 120_000, timeoutMs: 8_000, requireHtml: false });
      rules = parseRobots(res.text);
    } catch {
      rules = [];
    }
    robotsCache.set(origin, { rules, at: Date.now() });
    if (robotsCache.size > 500) robotsCache.clear();
  }
  if (!rules.length) return true;
  const path = `${url.pathname}${url.search}`;
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule.pattern, path)) continue;
    if (!best || rule.pattern.length > best.length) best = { allow: rule.allow, length: rule.pattern.length };
  }
  return best ? best.allow : true;
}

// ---------------------------------------------------------------------------
// HTML helpers
// ---------------------------------------------------------------------------

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&middot;/gi, '·')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&rsquo;/gi, '’')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)).slice(0, 4))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)).slice(0, 4))
    .replace(/\u00a0/g, ' ');
}

function cleanText(value: string): string {
  return decodeEntities(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToLines(html: string): string[] {
  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(?:br|p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|header|footer|nav|main|aside|blockquote|dt|dd)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped)
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2);
}

function resolveHttpUrl(value: unknown, base: string): string | null {
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return resolveHttpUrl(obj.url ?? obj.contentUrl ?? obj['@id'], base);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const resolved = resolveHttpUrl(item, base);
      if (resolved) return resolved;
    }
    return null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > 800 || /^data:/i.test(text)) return null;
  try {
    const url = new URL(text, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function toCents(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return null;
  const cents = Math.round(num * 100);
  if (cents < 100 || cents > 20_000_000) return null;
  return cents;
}

/** Parse "R1 299,50" / "1299.50" into cents. */
function randStringToCents(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(/^R/i, '');
  let normalised = cleaned;
  if (/^\d{1,3}([ ,]\d{3})+(\.\d{1,2})?$/.test(cleaned)) normalised = cleaned.replace(/[ ,](?=\d{3})/g, '');
  normalised = normalised.replace(',', '.');
  const num = Number(normalised);
  if (!Number.isFinite(num)) return null;
  const cents = Math.round(num * 100);
  if (cents < 100 || cents > 20_000_000) return null;
  return cents;
}

const RAND_TOKEN = String.raw`R\s?\d{1,3}(?:[ ,]\d{3})+(?:[.,]\d{2})?|R\s?\d{1,3}(?:[.,]\d{2})?|\d{1,3}(?:[ ,]\d{3})+(?:[.,]\d{2})?|\d{1,5}(?:[.,]\d{2})?`;

// ---------------------------------------------------------------------------
// JSON-LD (structured product, menu and business data)
// ---------------------------------------------------------------------------

type BusinessInfo = { phone: string | null; email: string | null; imageUrls: string[] };

type JsonLdResult = { products: SiteProduct[]; info: BusinessInfo };

function productKey(name: string): string {
  const digest = createHash('sha1').update(normalizeName(name)).digest('hex').slice(0, 16);
  return `site:${digest}`;
}

function addJsonLdProduct(products: SiteProduct[], nameRaw: unknown, descriptionRaw: unknown, imageRaw: unknown, offersRaw: unknown, pageUrl: string): void {
  if (typeof nameRaw !== 'string') return;
  const name = cleanText(nameRaw).slice(0, 120);
  if (name.length < 2 || !/[a-z]/i.test(name)) return;
  const description = typeof descriptionRaw === 'string' ? cleanText(descriptionRaw).slice(0, 400) || null : null;
  const imageUrl = resolveHttpUrl(imageRaw, pageUrl);
  const offers = Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : [];
  let priceCents: number | null = null;
  let discountPriceCents: number | null = null;
  for (const offerRaw of offers) {
    if (!offerRaw || typeof offerRaw !== 'object') continue;
    const offer = offerRaw as Record<string, unknown>;
    const currency = typeof offer.priceCurrency === 'string' ? offer.priceCurrency.toUpperCase() : 'ZAR';
    if (currency !== 'ZAR') continue;
    const direct = toCents(offer.price);
    const low = toCents(offer.lowPrice);
    const high = toCents(offer.highPrice);
    if (direct !== null) {
      if (priceCents === null) priceCents = direct;
    } else if (low !== null && high !== null && low < high) {
      priceCents = high;
      discountPriceCents = low;
    } else if (low !== null) {
      if (priceCents === null) priceCents = low;
    }
  }
  if (priceCents === null && discountPriceCents === null && !description && !imageUrl) return;
  const key = productKey(name);
  const existingIndex = products.findIndex((item) => item.key === key);
  const item: SiteProduct = {
    key,
    name,
    description,
    priceCents,
    discountPriceCents: discountPriceCents !== null && priceCents !== null && discountPriceCents < priceCents ? discountPriceCents : null,
    imageUrl,
    sourceUrl: pageUrl,
    explicitDiscount: discountPriceCents !== null && priceCents !== null && discountPriceCents < priceCents,
  };
  if (existingIndex >= 0) {
    const existing = products[existingIndex];
    products[existingIndex] = {
      ...existing,
      description: existing.description ?? item.description,
      priceCents: item.priceCents ?? existing.priceCents,
      discountPriceCents: item.discountPriceCents ?? existing.discountPriceCents,
      imageUrl: existing.imageUrl ?? item.imageUrl,
      explicitDiscount: existing.explicitDiscount || item.explicitDiscount,
    };
  } else {
    products.push(item);
  }
}

function parseJsonLd(html: string, pageUrl: string): JsonLdResult {
  const products: SiteProduct[] = [];
  const info: BusinessInfo = { phone: null, email: null, imageUrls: [] };
  const scripts = html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const visited = new Set<unknown>();

  const walk = (node: unknown, depth: number): void => {
    if (!node || depth > 8) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    const obj = node as Record<string, unknown>;
    const typesRaw = obj['@type'];
    const types = (Array.isArray(typesRaw) ? typesRaw : [typesRaw]).filter((t): t is string => typeof t === 'string').map((t) => t.toLowerCase());
    if (obj['@graph']) walk(obj['@graph'], depth + 1);

    const isProduct = types.some((t) => ['product', 'individualproduct', 'productgroup', 'menuitem', 'vehicle', 'book'].includes(t));
    if (isProduct && obj.name) {
      addJsonLdProduct(products, obj.name, obj.description, obj.image, obj.offers ?? obj, pageUrl);
    }
    const isOffer = types.some((t) => ['offer', 'aggregateoffer', 'demand'].includes(t));
    if (isOffer && obj.itemOffered) {
      const offered = obj.itemOffered as Record<string, unknown>;
      addJsonLdProduct(products, offered?.name ?? obj.name, offered?.description ?? obj.description, offered?.image ?? obj.image, obj, pageUrl);
    } else if (isOffer && obj.name && (obj.price !== undefined || obj.lowPrice !== undefined)) {
      // OfferCatalog entries (for example a restaurant specials list) put the deal name and price directly on the Offer.
      addJsonLdProduct(products, obj.name, obj.description, obj.image, obj, pageUrl);
    }
    if (obj.itemListElement) walk(obj.itemListElement, depth + 1);
    if (obj.hasOfferCatalog) walk(obj.hasOfferCatalog, depth + 1);
    if (obj.hasMenu) walk(obj.hasMenu, depth + 1);
    if (obj.hasMenuSection) walk(obj.hasMenuSection, depth + 1);
    if (obj.hasMenuItem) walk(obj.hasMenuItem, depth + 1);
    if (types.includes('listitem') && obj.item) walk(obj.item, depth + 1);

    if (types.some((t) => /(localbusiness|restaurant|store|organization|foodestablishment|cafe|bakery|bar|hotel|professionalservice|automotivebusiness|healthandbeautybusiness|medicalbusiness|homeandconstructionbusiness|entertainmentbusiness|sportsactivitylocation)$/.test(t))) {
      if (!info.phone && typeof obj.telephone === 'string') info.phone = cleanText(obj.telephone).slice(0, 40) || null;
      if (!info.email && typeof obj.email === 'string') info.email = cleanText(obj.email).replace(/^mailto:/i, '').slice(0, 120) || null;
      for (const image of (Array.isArray(obj.image) ? obj.image : [obj.image])) {
        const url = resolveHttpUrl(image, pageUrl);
        // Some sites use placeholder references like "#logo" as their image. They are not pictures.
        if (url && !/[#]/.test(url) && !info.imageUrls.includes(url) && info.imageUrls.length < 3) info.imageUrls.push(url);
      }
    }
  };

  for (const match of scripts) {
    const raw = match[1].trim();
    if (!raw || raw.length > 800_000) continue;
    try {
      walk(JSON.parse(raw), 0);
    } catch {
      /* Some sites put invalid JSON in their structured data blocks. Skip those. */
    }
  }
  return { products, info };
}

// ---------------------------------------------------------------------------
// Deals written in plain page text ("was R229 now R129", "20% off")
// ---------------------------------------------------------------------------

const NAV_WORDS = /^(home|menu|about|contact|contact us|specials?|deals?|shop|products?|cart|basket|checkout|login|log in|sign in|register|search|read more|view all|view more|order online|book now|book a table|add to cart|next|previous|back|powered by|privacy policy|terms|terms and conditions|shipping|delivery|returns|faq|faqs|gallery|our story|reviews?)$/i;

function looksLikeName(value: string): boolean {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length < 3 || text.length > 90) return false;
  if (!/[a-z]{3}/i.test(text)) return false;
  if (NAV_WORDS.test(text)) return false;
  if (/^[\d\s.,R%–—-]+$/.test(text)) return false;
  if (/(cookie|javascript|subscribe to|newsletter|all rights reserved|©|copyright)/i.test(text)) return false;
  return true;
}

function cleanProductName(raw: string): string {
  return raw
    .replace(/\b(?:special|deal|offer|promo(?:tion)?|save|sale)\b\s*[:–—-]\s*/gi, '')
    .replace(/\b(?:was|now|normally|only|from|save|off)\b.*$/i, '')
    .replace(/\s*[|–—:-]\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 100);
}

function extractTextDeals(lines: string[], pageUrl: string, specialsPage: boolean): SiteProduct[] {
  const deals: SiteProduct[] = [];
  const seen = new Set<string>();
  const onlyPrice = /^R\s?\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?$/;

  const pushDeal = (nameRaw: string, price: number, discount: number) => {
    if (!(discount > 0) || !(price > 0) || discount >= price) return;
    // Ignore implausible pairs (for example a phone number that looks like a price).
    if (price < 200 || price > 20_000_000) return;
    if (price > discount * 12) return;
    const name = cleanProductName(nameRaw);
    if (!looksLikeName(name)) return;
    // Promo slogans such as "Take 2 get 20% off" or "Take 2 save R50" are not products.
    if (/\d\s*%|%\s*off\b|\bsave\s+R\d|\btake\s+\d+\b/i.test(name)) return;
    const key = productKey(name);
    if (seen.has(key)) return;
    seen.add(key);
    deals.push({
      key,
      name,
      description: null,
      priceCents: price,
      discountPriceCents: discount,
      imageUrl: null,
      sourceUrl: pageUrl,
      explicitDiscount: true,
    });
  };

  const nameFromLine = (line: string): string => {
    const before = line.split(new RegExp(`(?:\\bwas\\b|\\bnow\\b|\\bnormally\\b|\\bsave\\b|\\bR\\s?\\d|\\(was)`, 'i'))[0] ?? '';
    if (looksLikeName(cleanProductName(before))) return before;
    return line;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.length > 240) continue;
    const next = i + 1 < lines.length ? lines[i + 1] : '';
    const prev = i - 1 >= 0 ? lines[i - 1] : '';
    if (!/R\s?\d|\d\s?%/.test(line)) continue;

    // A specials page that shows the old price and the new price on separate lines, for example "R129" then "R229".
    if (specialsPage && onlyPrice.test(line) && next && onlyPrice.test(next)) {
      const discount = randStringToCents(line);
      const price = randStringToCents(next);
      if (price !== null && discount !== null && discount < price) {
        let nameSource = '';
        for (let back = 1; back <= 5 && i - back >= 0; back += 1) {
          const candidate = lines[i - back];
          if (onlyPrice.test(candidate) || !looksLikeName(candidate)) continue;
          nameSource = candidate;
          break;
        }
        pushDeal(nameSource, price, discount);
        i += 1;
        continue;
      }
    }

    // "Was R229 now R129" on one line (or split over two lines).
    const wasNow = /(?:was|normally|usual(?:ly)?|reg(?:ular)?|before|instead of)\s*:?\s*R?\s*(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?)\D{0,30}?(?:now|for only|only|at|just|sale)\s*:?\s*R\s*(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?)/i;
    let match = line.match(wasNow);
    let source = line;
    if (!match && next && /R\s?\d/.test(next) && /(was|normally)/i.test(line) && /(now|only|sale)/i.test(next)) {
      match = `${line} ${next}`.match(wasNow);
      source = `${line} ${next}`;
    }
    if (!match && prev && /R\s?\d/.test(prev) && /(was|normally)/i.test(prev) && /(now|only|sale)/i.test(line)) {
      match = `${prev} ${line}`.match(wasNow);
      source = `${prev} ${line}`;
    }
    if (match) {
      const price = randStringToCents(match[1]);
      const discount = randStringToCents(match[2]);
      if (price !== null && discount !== null && discount < price) {
        let nameSource = nameFromLine(source);
        if (!looksLikeName(nameSource) && looksLikeName(prev)) nameSource = prev;
        pushDeal(nameSource, price, discount);
        continue;
      }
    }

    // "R129 (was R229)" / "R129, save R100" / "R129 down from R229"
    const nowWas = /R\s?(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?)\s*(?:\(|,|–|—|-)?\s*(?:was|normally|usual(?:ly)?|save|down from|instead of)\s*(?:R\s*)?(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?)/i;
    match = line.match(nowWas);
    if (match) {
      const discount = randStringToCents(match[1]);
      const price = randStringToCents(match[2]);
      if (price !== null && discount !== null && discount < price) {
        let nameSource = nameFromLine(line);
        if (!looksLikeName(nameSource) && looksLikeName(prev)) nameSource = prev;
        pushDeal(nameSource, price, discount);
        continue;
      }
    }

    // "Save 20%" / "20% off" with a price on this or the next line.
    const pctMatch = line.match(/(\d{1,2})\s*%\s*(?:off|discount)|save\s+(?:up to\s+)?(\d{1,2})\s*%/i);
    if (pctMatch) {
      const pct = Number(pctMatch[1] ?? pctMatch[2]);
      if (pct >= 5 && pct <= 80) {
        // The price must be on the same line, or on the next line when that line is only a price.
        // Never borrow a price from a neighbouring product title (that mixes up two different offers).
        const priceLine = /R\s?\d/.test(line) ? line : onlyPrice.test(next) ? next : '';
        const priceMatch = priceLine ? priceLine.match(new RegExp(`R\\s?(${RAND_TOKEN})`, 'i')) : null;
        if (priceMatch) {
          const price = randStringToCents(priceMatch[1]);
          if (price !== null) {
            const discount = Math.round(price * (1 - pct / 100));
            const nameSource = nameFromLine(line);
            pushDeal(looksLikeName(nameSource) ? nameSource : prev, price, discount);
          }
        }
      }
    }
  }
  return deals;
}

// ---------------------------------------------------------------------------
// Page discovery and the scan itself
// ---------------------------------------------------------------------------

const SPECIAL_PAGE = /(special|deal|discount|offer|promo|sale|save)/i;
const PRODUCT_PAGE = /(menu|product|shop|store|catalog|price|pricelist|order|eats|booking|services)/i;
const SKIP_LINK = /(login|log-in|signin|sign-in|register|account|cart|basket|checkout|wp-admin|wp-login|logout|privacy|terms|cookie|unsubscribe)/i;

function findCandidatePages(html: string, baseUrl: string, homeUrl: string): string[] {
  const baseKey = websiteKey(homeUrl);
  const homeHost = new URL(homeUrl).hostname.replace(/^www\./, '').toLowerCase();
  const candidates = new Map<string, { url: string; score: number }>();
  const pattern = /<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(pattern)) {
    const href = decodeEntities(match[1]).trim();
    const text = cleanText(match[2]).slice(0, 80);
    if (!href || /^(mailto:|tel:|javascript:|whatsapp:|sms:)/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, baseUrl);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    if (url.hostname.replace(/^www\./, '').toLowerCase() !== homeHost) continue;
    if (/\.(pdf|zip|rar|docx?|xlsx?|jpe?g|png|webp|gif|svg|mp4|mp3|xml|rss)$/i.test(url.pathname)) continue;
    url.hash = '';
    const key = websiteKey(url.toString());
    if (!key || key === baseKey) continue;
    const label = `${url.pathname} ${text}`;
    if (SKIP_LINK.test(label)) continue;
    const special = SPECIAL_PAGE.test(label);
    const product = PRODUCT_PAGE.test(label);
    if (!special && !product) continue;
    const score = (special ? 10 : 0) + (product ? 5 : 0) - Math.min(4, url.pathname.split('/').filter(Boolean).length);
    const existing = candidates.get(key);
    if (!existing || score > existing.score) candidates.set(key, { url: url.toString(), score });
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, MAX_PAGES - 1).map((item) => item.url);
}

export async function scanWebsite(rawUrl: string): Promise<WebsiteScanResult> {
  const website = normalizeUrl(rawUrl);
  if (!website) throw new Error('The listing does not have a usable website address.');
  const result: WebsiteScanResult = { scannedUrls: [], products: [], phone: null, email: null, imageUrls: [], skipped: false, note: null };
  if (!(await robotsAllows(website))) {
    result.skipped = true;
    result.note = 'The website robots.txt file does not allow automated reading.';
    return result;
  }
  const home = await safeFetchText(website, { accept: 'text/html,application/xhtml+xml', maxBytes: MAX_PAGE_BYTES, timeoutMs: 14_000, requireHtml: true });
  const pages: string[] = [home.finalUrl];
  pages.push(...findCandidatePages(home.text, home.finalUrl, website));

  const seenKeys = new Set<string>();
  const addProducts = (items: SiteProduct[]) => {
    for (const item of items) {
      if (seenKeys.has(item.key)) continue;
      seenKeys.add(item.key);
      result.products.push(item);
    }
  };

  let pagesRead = 0;
  for (let index = 0; index < pages.length; index += 1) {
    let html: string;
    let pageUrl: string;
    if (index === 0) {
      html = home.text;
      pageUrl = home.finalUrl;
    } else {
      try {
        if (!(await robotsAllows(pages[index]))) continue;
        const page = await safeFetchText(pages[index], { accept: 'text/html,application/xhtml+xml', maxBytes: MAX_PAGE_BYTES, timeoutMs: 12_000, requireHtml: true });
        html = page.text;
        pageUrl = page.finalUrl;
      } catch {
        continue;
      }
    }
    pagesRead += 1;
    result.scannedUrls.push(pageUrl);
    const jsonLd = parseJsonLd(html, pageUrl);
    addProducts(jsonLd.products);
    if (!result.phone && jsonLd.info.phone) result.phone = jsonLd.info.phone;
    if (!result.email && jsonLd.info.email) result.email = jsonLd.info.email;
    for (const image of jsonLd.info.imageUrls) {
      if (!result.imageUrls.includes(image) && result.imageUrls.length < 3) result.imageUrls.push(image);
    }
    const lines = htmlToLines(html);
    const pageText = lines.slice(0, 800).join(' ');
    const specialsPage = SPECIAL_PAGE.test(pageUrl) || /(hot deals|weekly specials|weekly offers|monthly specials|our specials|current specials)/i.test(pageText);
    const looksRelevant = specialsPage || /was\s+R|% off|save R/i.test(pageText);
    if (looksRelevant && jsonLd.products.length === 0) addProducts(extractTextDeals(lines, pageUrl, specialsPage));
  }
  if (pagesRead === 0) throw new Error('The website could not be read.');
  result.products = result.products.slice(0, 80);
  return result;
}
