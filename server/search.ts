import { db } from './db';
import { haversineKm, isOpenAt } from './utils';
import {
  ALL_CITIES,
  CATEGORY_SEEDS,
  CITY_ALIASES as TOWN_ALIASES,
  DEMO_QUERIES,
  findCity,
  findSuburb,
  nearestCity,
  type CitySeed,
} from '../src/shared/catalog';

export type SearchSort = 'relevance' | 'distance' | 'rating' | 'price' | 'recent';

export type SearchFilters = {
  q: string;
  category?: string | null;
  location?: string | null;
  suburb?: string | null;
  price?: number | null;
  minRating?: number | null;
  openNow?: boolean;
  verified?: boolean;
  radiusKm?: number | null;
  lat?: number | null;
  lng?: number | null;
  sort?: SearchSort;
  page?: number;
  limit?: number;
  /** When true, a city named in the query overrides the location input. Used for new searches. */
  preferIntentLocation?: boolean;
};

export type SearchContext = {
  q: string;
  location?: string | null;
  lat?: number | null;
  lng?: number | null;
  radiusKm?: number | null;
};

export type SearchIntent = {
  categorySlug: string | null;
  categoryName: string | null;
  location: string | null;
  suburb: string | null;
  keywords: string[];
  wantsCheap: boolean;
  nearMe: boolean;
};

export type BusinessCard = {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: { slug: string; name: string; icon: string; color: string };
  city: string;
  suburb: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  priceRange: number;
  verified: boolean;
  isDemo: boolean;
  featured: boolean;
  coverImage: string | null;
  logoUrl: string | null;
  lat: number | null;
  lng: number | null;
  ratingAvg: number | null;
  ratingCount: number;
  distanceKm: number | null;
  isOpenNow: boolean | null;
  createdAt: string;
};

export type SearchSuggestion = {
  type: 'search' | 'category';
  label: string;
  q?: string;
  location?: string | null;
  categorySlug?: string;
};

export type SearchResponse = {
  results: BusinessCard[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  intent: SearchIntent | null;
  mapPoints: { id: string; name: string; slug: string; lat: number; lng: number; category: string; color: string; isDemo: boolean }[];
  suggestions: SearchSuggestion[];
  appliedCategory: string | null;
  appliedLocation: string | null;
  /** Set when the chosen town has no listings for the current view, so real stores from closer or wider areas are shown. */
  nearbyFallback: { town: string; radiusKm: number | null; categoryName: string | null; scope: 'nearby' | 'province' | 'country'; province?: string | null; closest: { distanceKm: number; town: string } | null } | null;
};

type BusinessRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string | null;
  province: string;
  city: string;
  suburb: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tags: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  price_range: number;
  verified: number;
  is_demo: number;
  featured: number;
  view_count: number;
  created_at: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  rating_avg: number | null;
  rating_count: number;
  service_text: string | null;
  product_text: string | null;
};

type HourRow = { business_id: string; day_of_week: number; open_time: string | null; close_time: string | null; closed: number };

const STOPWORDS = new Set([
  'a', 'an', 'the', 'i', 'im', 'i\'m', 'me', 'my', 'we', 'our', 'you', 'your', 'it', 'is', 'are', 'am', 'be', 'been',
  'where', 'what', 'who', 'whom', 'how', 'when', 'which', 'can', 'could', 'would', 'should', 'do', 'does', 'did',
  'need', 'needs', 'want', 'looking', 'look', 'find', 'search', 'show', 'tell', 'give', 'get', 'got', 'buy', 'buying',
  'someone', 'somebody', 'anyone', 'anybody', 'something', 'anything', 'that', 'this', 'these', 'those', 'there', 'here',
  'to', 'for', 'of', 'in', 'on', 'at', 'by', 'with', 'from', 'and', 'or', 'but', 'not', 'no', 'so', 'if', 'as', 'please',
  'near', 'nearby', 'around', 'close', 'help', 'best', 'good', 'great', 'top', 'nice', 'place', 'places', 'know', 'knows',
  'have', 'has', 'had', 'about', 'some', 'any', 'all', 'also', 'just', 'really', 'local', 'locally', 'today', 'now',
]);

const LOCATION_WORDS = new Set([
  'benoni', 'boksburg', 'brakpan', 'kempton', 'park', 'springs', 'johannesburg', 'joburg', 'jhb', 'pretoria', 'pta',
  'cape', 'town', 'durban', 'gqeberha', 'port', 'elizabeth', 'bloemfontein', 'polokwane', 'mbombela', 'nelspruit',
  'pietermaritzburg', 'east', 'london', 'rustenburg', 'kimberley', 'gauteng', 'northmead', 'rynfield', 'farrarmere',
  'lakefield', 'crystal', 'western', 'extension', 'brentwood', 'witfield', 'parkrand', 'sunward', 'dalview', 'brenthurst',
  'vulcania', 'birchleigh', 'edleen', 'bonaero', 'rhodesfield', 'selection', 'strubenvale', 'casseldale', 'rosebank',
  'sandton', 'melville', 'cbd', 'hatfield', 'centurion', 'brooklyn', 'menlyn', 'africa', 'south', 'sa',
  'fairleads', 'morehill', 'lilyvale', 'actonville', 'jatniel', 'airfield', 'slaterville', 'ah',
]);

const CITY_ALIASES: Record<string, string> = {
  joburg: 'Johannesburg',
  jhb: 'Johannesburg',
  jozi: 'Johannesburg',
  pta: 'Pretoria',
  nelspruit: 'Mbombela',
  'port elizabeth': 'Gqeberha',
};

const CATEGORY_TERMS: Record<string, Record<string, number>> = {
  'restaurants-food': {
    restaurant: 3, food: 3, eat: 2, eating: 2, dinner: 2, lunch: 2, breakfast: 3, pizza: 4, pasta: 4, curry: 4,
    coffee: 4, cafe: 4, takeaway: 3, takeout: 3, meal: 2, burger: 3, sushi: 4, bakery: 3, catering: 2, bunny: 4,
    breyani: 4, chicken: 2, toastie: 3, pastry: 3, pastries: 3, seafood: 3, steak: 3, grill: 2, portuguese: 4,
    italian: 4, cake: 3, pub: 3,
  },
  shopping: {
    shop: 2, shopping: 3, buy: 1, boutique: 4, stationery: 4, book: 2, books: 2, clothing: 3, clothes: 3, dress: 3,
    gift: 2, gifts: 2, store: 2, supplies: 1, school: 1, fashion: 3, handbag: 2, handbags: 2, jewellery: 3,
    jewelry: 3, shoe: 2, shoes: 2, uniform: 3, calculator: 3, fabric: 2, linen: 2,
  },
  'home-services': {
    plumber: 5, plumbing: 5, electrician: 4, electrical: 3, handyman: 4, painting: 2, painter: 3, cleaner: 2,
    cleaning: 3, drain: 4, leak: 4, geyser: 4, garden: 4, lawn: 3, mowing: 3, irrigation: 3, blocked: 3, tap: 3,
    house: 1, home: 1, unblock: 4, tiles: 2, roof: 3,
  },
  repairs: {
    repair: 2, fix: 2, broken: 2, phone: 3, smartphone: 3, cellphone: 3, laptop: 3, computer: 3, tablet: 3,
    screen: 2, battery: 2, appliance: 2, fridge: 3, washing: 3, dishwasher: 3, microwave: 3, stove: 3,
    charging: 2, data: 1, recovery: 2, technician: 2, gaming: 1,
  },
  'education-tutors': {
    tutor: 4, tutors: 4, tutoring: 4, tuition: 3, maths: 4, mathematics: 4, teacher: 2, lesson: 2, lessons: 2,
    school: 1, preschool: 4, creche: 4, aftercare: 3, education: 2, university: 2, physics: 3, learning: 1,
    homework: 2, exam: 2, kindergarten: 3, daycare: 3,
  },
  'health-wellness': {
    doctor: 4, gp: 4, clinic: 4, health: 2, wellness: 2, yoga: 4, massage: 3, gym: 4, fitness: 3, medical: 2,
    checkup: 2, vaccination: 3, immunisation: 3, therapist: 3, therapy: 2, physio: 3, dentist: 4, dietitian: 3,
  },
  'beauty-hair': {
    haircut: 4, haircuts: 4, hair: 2, barber: 5, barbershop: 5, salon: 4, nail: 3, nails: 3, beauty: 3, facial: 3,
    lashes: 3, balayage: 4, colour: 1, color: 1, blowdry: 4, trim: 1, grooming: 1, makeup: 2, wax: 2, stylist: 3,
  },
  automotive: {
    car: 3, mechanic: 5, vehicle: 3, tyre: 5, tyres: 5, wheel: 2, alignment: 3, brake: 4, brakes: 4, auto: 2,
    workshop: 2, engine: 3, service: 1, servicing: 2, exhaust: 3, suspension: 3, clutch: 3, 'car wash': 4,
  },
  entertainment: {
    gaming: 3, game: 2, games: 2, bowling: 5, arcade: 4, cinema: 5, movie: 4, movies: 4, fun: 1, entertainment: 4,
    console: 3, playstation: 4, xbox: 4, mini: 1, golf: 2, laser: 2, 'things to do': 5, activity: 2, activities: 2,
  },
  'jobs-opportunities': {
    job: 4, jobs: 4, vacancy: 4, vacancies: 4, work: 1, learnership: 5, learnerships: 5, internship: 4, career: 3,
    hiring: 3, employment: 4, recruitment: 4, cv: 3, training: 2, course: 2, courses: 2, skills: 2, 'work from home': 3,
  },
  events: {
    event: 4, events: 4, market: 4, markets: 4, festival: 4, show: 1, shows: 1, weekend: 1, screening: 3,
    concert: 4, workshop: 1, 'things to do': 3, funfair: 4, expo: 3,
  },
  'other-services': {
    pet: 4, pets: 4, dog: 4, dogs: 4, cat: 3, cats: 3, grooming: 1, printing: 4, print: 4, copy: 2, coworking: 5,
    office: 2, meeting: 2, courier: 4, delivery: 1, storage: 3, lawyer: 4, attorney: 4, accountant: 4,
    bookkeeping: 4, security: 2, 'pet grooming': 5,
  },
};

const SYNONYM_GROUPS: string[][] = [
  ['haircut', 'hair', 'cut', 'barber', 'barbershop', 'salon', 'trim', 'blowdry', 'stylist'],
  ['phone', 'smartphone', 'cellphone', 'mobile', 'tablet', 'screen', 'charging'],
  ['repair', 'fix', 'broken', 'mend', 'technician'],
  ['laptop', 'computer', 'pc', 'notebook'],
  ['plumber', 'plumbing', 'drain', 'leak', 'pipe', 'tap', 'geyser', 'blocked', 'unblock'],
  ['tutor', 'tutoring', 'tuition', 'teacher', 'lesson', 'lessons', 'maths', 'mathematics'],
  ['restaurant', 'food', 'eat', 'eating', 'meal', 'dining', 'dinner', 'lunch', 'takeaway', 'takeout'],
  ['cheap', 'affordable', 'budget', 'inexpensive', 'low'],
  ['stationery', 'book', 'books', 'pens', 'pencil', 'pencils', 'school', 'supplies', 'calculator', 'uniform'],
  ['car', 'vehicle', 'auto', 'mechanic', 'servicing', 'brake', 'tyre', 'tyres', 'wheel', 'engine', 'exhaust'],
  ['gaming', 'game', 'console', 'playstation', 'xbox', 'esports', 'arcade'],
  ['doctor', 'gp', 'clinic', 'medical', 'health'],
  ['market', 'festival', 'fete', 'fair'],
  ['job', 'learnership', 'learnerships', 'internship', 'vacancy', 'work', 'career', 'hiring', 'recruitment', 'employment'],
  ['printing', 'print', 'copy', 'flyers', 'banners', 'posters'],
  ['pet', 'pets', 'dog', 'dogs', 'cat', 'cats', 'grooming'],
  ['coffee', 'cafe', 'espresso', 'breakfast', 'brunch'],
  ['pizza', 'pasta', 'italian'],
  ['curry', 'indian', 'bunny', 'breyani'],
  ['clothing', 'clothes', 'fashion', 'boutique', 'dress', 'handbag', 'jewellery'],
  ['garden', 'lawn', 'mowing', 'gardener', 'irrigation'],
  ['yoga', 'meditation', 'wellness', 'massage'],
  ['beauty', 'nails', 'facial', 'lashes', 'makeup', 'wax'],
];

const GENERIC_TOKENS = new Set(['cheap', 'affordable', 'budget', 'inexpensive']);

const LOCATION_CANDIDATES: { phrase: string; city: string; suburb: string | null }[] = [];
for (const city of ALL_CITIES) {
  LOCATION_CANDIDATES.push({ phrase: city.name.toLowerCase(), city: city.name, suburb: null });
  for (const suburb of city.suburbs) {
    LOCATION_CANDIDATES.push({ phrase: suburb.name.toLowerCase(), city: city.name, suburb: suburb.name });
  }
}
for (const [alias, city] of Object.entries(CITY_ALIASES)) {
  LOCATION_CANDIDATES.push({ phrase: alias, city, suburb: null });
}
for (const [alias, canonical] of Object.entries(TOWN_ALIASES)) {
  if (ALL_CITIES.some((item) => item.name === canonical)) {
    LOCATION_CANDIDATES.push({ phrase: alias.toLowerCase(), city: canonical, suburb: null });
  }
}
LOCATION_CANDIDATES.sort((a, b) => b.phrase.length - a.phrase.length);

function stemToken(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && /(ches|shes|xes|zes|ses)$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function meaningfulTokens(text: string): string[] {
  return tokenize(text)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token) && !LOCATION_WORDS.has(token))
    .map(stemToken);
}

function phraseInQuery(phrase: string, paddedQuery: string): boolean {
  if (phrase.includes(' ')) return paddedQuery.includes(phrase);
  return paddedQuery.includes(` ${phrase} `) || paddedQuery.includes(` ${stemToken(phrase)} `);
}

function detectExplicitLocation(lowerQuery: string): { city: string; suburb: string | null } | null {
  const padded = ` ${lowerQuery.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  for (const candidate of LOCATION_CANDIDATES) {
    const phrase = candidate.phrase;
    if (padded.includes(` ${phrase} `)) return { city: candidate.city, suburb: candidate.suburb };
  }
  return null;
}

function categoryForTokens(tokens: string[], lowerQuery: string): string | null {
  const padded = ` ${lowerQuery.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  let best: string | null = null;
  let bestScore = 0;
  for (const category of CATEGORY_SEEDS) {
    const terms = CATEGORY_TERMS[category.slug] ?? {};
    let score = 0;
    for (const [term, weight] of Object.entries(terms)) {
      if (term.includes(' ')) {
        if (padded.includes(term)) score += weight;
      } else if (tokens.includes(stemToken(term)) || padded.includes(` ${term} `)) {
        score += weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = category.slug;
    }
  }
  return bestScore > 0 ? best : null;
}

function buildExpansions(tokens: string[]): { all: Set<string>; specific: Set<string>; specificTokens: string[] } {
  const all = new Set<string>();
  const specific = new Set<string>();
  const specificTokens = tokens.filter((token) => !GENERIC_TOKENS.has(token));
  for (const token of tokens) {
    all.add(token);
    for (const group of SYNONYM_GROUPS) {
      if (group.some((word) => stemToken(word) === token || word === token)) {
        for (const word of group) {
          all.add(word);
          if (!GENERIC_TOKENS.has(token)) specific.add(word);
        }
      }
    }
    if (!GENERIC_TOKENS.has(token)) specific.add(token);
  }
  return { all, specific, specificTokens };
}

export function interpretQuery(context: SearchContext): SearchIntent {
  const q = context.q.trim();
  const lower = q.toLowerCase();
  const rawTokens = tokenize(lower);
  const explicit = detectExplicitLocation(lower);
  const nearMe = /\bnear me\b|\bnearby\b|\baround me\b/.test(lower);
  const hasCoords = typeof context.lat === 'number' && typeof context.lng === 'number' && Number.isFinite(context.lat) && Number.isFinite(context.lng);
  const nearCity = hasCoords ? nearestCity(context.lat as number, context.lng as number).name : null;

  let cityName: string | null = explicit?.city ?? null;
  let suburb: string | null = explicit?.suburb ?? null;
  if (!cityName) {
    if (hasCoords) {
      cityName = nearCity;
    } else if (context.location && context.location !== 'all') {
      const city = findCity(context.location);
      if (city) {
        cityName = city.name;
      } else {
        const sub = findSuburb(context.location);
        if (sub) {
          cityName = sub.city.name;
          suburb = sub.suburb.name;
        }
      }
    }
  }

  const tokens = rawTokens.filter((t) => t.length > 1 && !STOPWORDS.has(t) && !LOCATION_WORDS.has(t)).map(stemToken);
  const dedupedTokens = [...new Set(tokens)];
  const categorySlug = categoryForTokens(dedupedTokens, lower);
  const categoryName = categorySlug ? CATEGORY_SEEDS.find((c) => c.slug === categorySlug)?.name ?? null : null;
  const wantsCheap = /\b(cheap|affordable|budget|inexpensive|low cost|low-cost)\b/.test(lower);

  return {
    categorySlug,
    categoryName,
    location: cityName,
    suburb: explicit?.suburb ?? null,
    keywords: dedupedTokens.slice(0, 8),
    wantsCheap,
    nearMe: nearMe || hasCoords,
  };
}

/** Row plus lower-cased text and token sets, built once per cache refresh so every search only scans these. */
type CachedRow = BusinessRow & {
  cityLower: string;
  search: {
    nameLower: string; nameTokens: Set<string>;
    tagsLower: string; tagsTokens: Set<string>;
    serviceLower: string; serviceTokens: Set<string>;
    productLower: string;
    descLower: string; descTokens: Set<string>;
    catLower: string; catTokens: Set<string>;
  };
};

function tokenSet(text: string): Set<string> {
  return new Set(tokenize(text).map(stemToken));
}

function loadApprovedBusinesses(): CachedRow[] {
  // Load the searchable rows first, then attach ratings, services and products with a few grouped queries.
  // Correlated subqueries per business get very slow once the automatic importer has added thousands of listings.
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.slug, b.description, b.address, b.province, b.city, b.suburb, b.lat, b.lng,
              b.phone, b.email, b.website, b.tags, b.logo_url, b.cover_image_url, b.price_range, b.verified,
              b.is_demo, b.featured, b.view_count, b.created_at, b.category_id,
              c.slug AS category_slug, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM businesses b
       JOIN categories c ON c.id = b.category_id
       WHERE b.status = 'approved' AND c.is_active = 1`,
    )
    .all() as Omit<BusinessRow, 'rating_avg' | 'rating_count' | 'service_text' | 'product_text'>[];
  const ratings = db
    .prepare("SELECT business_id, AVG(rating) AS avg_rating, COUNT(*) AS count_rating FROM reviews WHERE status = 'published' GROUP BY business_id")
    .all() as { business_id: string; avg_rating: number; count_rating: number }[];
  const ratingMap = new Map(ratings.map((row) => [row.business_id, row]));
  const services = db
    .prepare("SELECT business_id, GROUP_CONCAT(name, ' ') AS text FROM business_services GROUP BY business_id")
    .all() as { business_id: string; text: string }[];
  const serviceMap = new Map(services.map((row) => [row.business_id, row.text]));
  const products = db
    .prepare("SELECT business_id, GROUP_CONCAT(name || ' ' || COALESCE(description, ''), ' ') AS text FROM business_products GROUP BY business_id")
    .all() as { business_id: string; text: string }[];
  const productMap = new Map(products.map((row) => [row.business_id, row.text]));
  return rows.map((row) => {
    const rating = ratingMap.get(row.id);
    const serviceText = serviceMap.get(row.id) ?? '';
    const tagsText = (row.tags ?? '').toLowerCase();
    const descText = row.description.toLowerCase();
    const catText = row.category_name.toLowerCase();
    return {
      ...row,
      rating_avg: rating ? rating.avg_rating : null,
      rating_count: rating ? rating.count_rating : 0,
      service_text: serviceMap.get(row.id) ?? null,
      product_text: productMap.get(row.id) ?? null,
      cityLower: row.city.toLowerCase(),
      search: {
        nameLower: row.name.toLowerCase(),
        nameTokens: tokenSet(row.name),
        tagsLower: tagsText,
        tagsTokens: tokenSet(tagsText),
        serviceLower: serviceText.toLowerCase(),
        serviceTokens: tokenSet(serviceText),
        productLower: (productMap.get(row.id) ?? '').toLowerCase(),
        descLower: descText,
        descTokens: tokenSet(descText),
        catLower: catText,
        catTokens: tokenSet(catText),
      },
    };
  });
}

// Search results may be up to 20 seconds behind brand-new automatic imports. That keeps repeated searches fast.
const SEARCH_CACHE_MS = 20_000;
let searchCache: { at: number; rows: CachedRow[]; hoursMap: Map<string, HourRow[]> } | null = null;

function loadSearchData(): { rows: CachedRow[]; hoursMap: Map<string, HourRow[]> } {
  if (searchCache && Date.now() - searchCache.at < SEARCH_CACHE_MS) return searchCache;
  searchCache = { at: Date.now(), rows: loadApprovedBusinesses(), hoursMap: loadHours() };
  return searchCache;
}

function loadHours(): Map<string, HourRow[]> {
  const rows = db
    .prepare('SELECT business_id, day_of_week, open_time, close_time, closed FROM business_hours')
    .all() as HourRow[];
  const map = new Map<string, HourRow[]>();
  for (const row of rows) {
    const list = map.get(row.business_id) ?? [];
    list.push(row);
    map.set(row.business_id, list);
  }
  return map;
}

function matchPoints(field: string, expansion: string, tokens: Set<string>, exactTokens: Set<string>): number {
  if (expansion.includes(' ')) {
    return field.includes(expansion) ? 1 : 0;
  }
  const stemmed = stemToken(expansion);
  if (exactTokens.has(expansion) || exactTokens.has(stemmed) || tokens.has(stemmed)) return 1;
  if (stemmed.length >= 5 && field.includes(stemmed)) return 1;
  return 0;
}

type Scored = {
  row: BusinessRow;
  score: number;
  distanceKm: number | null;
  isOpenNow: boolean | null;
};

function sortScored(items: Scored[], sort: SearchSort, wantsCheap: boolean): Scored[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sort) {
      case 'distance': {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const dbv = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== dbv) return da - dbv;
        break;
      }
      case 'rating': {
        const diff = (b.row.rating_avg ?? 0) - (a.row.rating_avg ?? 0);
        if (Math.abs(diff) > 0.001) return diff;
        if (b.row.rating_count !== a.row.rating_count) return b.row.rating_count - a.row.rating_count;
        break;
      }
      case 'price': {
        if (a.row.price_range !== b.row.price_range) return a.row.price_range - b.row.price_range;
        break;
      }
      case 'recent': {
        const diff = Date.parse(b.row.created_at) - Date.parse(a.row.created_at);
        if (diff !== 0) return diff;
        break;
      }
      case 'relevance':
      default: {
        if (b.score !== a.score) return b.score - a.score;
        break;
      }
    }
    if (wantsCheap && a.row.price_range !== b.row.price_range) return a.row.price_range - b.row.price_range;
    if (a.row.featured !== b.row.featured) return b.row.featured - a.row.featured;
    const ratingDiff = (b.row.rating_avg ?? 0) - (a.row.rating_avg ?? 0);
    if (Math.abs(ratingDiff) > 0.001) return ratingDiff;
    if (b.row.rating_count !== a.row.rating_count) return b.row.rating_count - a.row.rating_count;
    if (b.row.verified !== a.row.verified) return b.row.verified - a.row.verified;
    return a.row.name.localeCompare(b.row.name);
  });
  return copy;
}

function makeSuggestions(filters: SearchFilters, appliedCategory: string | null): SearchSuggestion[] {
  const suggestions: SearchSuggestion[] = [];
  const normalizedQ = filters.q.trim().toLowerCase();
  const location = filters.location && filters.location !== 'all' ? filters.location : null;
  for (const query of DEMO_QUERIES) {
    if (query.toLowerCase() === normalizedQ) continue;
    suggestions.push({ type: 'search', label: query, q: query, location });
    if (suggestions.length >= 4) break;
  }
  for (const category of CATEGORY_SEEDS) {
    if (category.slug === appliedCategory) continue;
    suggestions.push({ type: 'category', label: category.name, categorySlug: category.slug });
    if (suggestions.length >= 7) break;
  }
  return suggestions;
}

export function runSearch(filters: SearchFilters): SearchResponse {
  const q = (filters.q ?? '').trim();
  const context: SearchContext = {
    q,
    location: filters.location,
    lat: filters.lat ?? null,
    lng: filters.lng ?? null,
    radiusKm: filters.radiusKm ?? null,
  };
  const intent = q ? interpretQuery(context) : null;

  const categoryFilter =
    filters.category === 'all' ? null : filters.category ?? intent?.categorySlug ?? null;
  const locationFilter = filters.preferIntentLocation
    ? intent?.location ?? null
    : filters.location === 'all'
      ? null
      : filters.location ?? intent?.location ?? null;
  let suburbFilter: string | null = null;
  if (filters.suburb !== undefined) {
    suburbFilter = filters.suburb || null;
  } else if (intent?.suburb && (!filters.location || filters.location === intent.location)) {
    suburbFilter = intent.suburb;
  }

  const locationCity = locationFilter ? findCity(locationFilter) ?? findSuburb(locationFilter)?.city ?? null : null;
  const locationSuburb = locationFilter && !locationCity ? findSuburb(locationFilter)?.suburb ?? null : null;
  const resolvedCityName = locationCity?.name ?? locationFilter;
  const resolvedSuburbName = suburbFilter ?? locationSuburb?.name ?? null;

  // Origin for distance and radius. Use real coordinates only when the selected location matches them.
  let origin: { lat: number; lng: number } | null = null;
  const hasCoords = typeof filters.lat === 'number' && typeof filters.lng === 'number' && Number.isFinite(filters.lat) && Number.isFinite(filters.lng);
  if (resolvedCityName) {
    const city = findCity(resolvedCityName);
    const suburb = resolvedSuburbName ? findSuburb(resolvedSuburbName) : undefined;
    if (suburb) {
      origin = { lat: suburb.suburb.lat, lng: suburb.suburb.lng };
    } else if (city) {
      const coordsNearCity = hasCoords && nearestCity(filters.lat as number, filters.lng as number).name === city.name;
      origin = coordsNearCity ? { lat: filters.lat as number, lng: filters.lng as number } : { lat: city.lat, lng: city.lng };
    }
  } else if (hasCoords) {
    origin = { lat: filters.lat as number, lng: filters.lng as number };
  }

  const tokens = intent ? [...new Set(meaningfulTokens(q))] : [];
  const { all: expansions, specific, specificTokens } = buildExpansions(tokens);
  const genericOnly = specificTokens.length === 0;
  const lowerQ = q.toLowerCase();
  const needsCheap = Boolean(intent?.wantsCheap);
  const radiusKm = filters.radiusKm && filters.radiusKm > 0 ? filters.radiusKm : null;
  const minRating = filters.minRating && filters.minRating > 0 ? filters.minRating : null;
  const sort: SearchSort = filters.sort ?? 'relevance';

  const { rows, hoursMap } = loadSearchData();
  const resolvedCityLower = resolvedCityName ? resolvedCityName.toLowerCase() : null;
  const queryTokens = new Set(tokens);
  // A town with no listings for the selected category still shows real stores from towns close to it.
  const townHasOwnCategory = Boolean(resolvedCityLower) && rows.some((row) => row.cityLower === resolvedCityLower && (!categoryFilter || row.category_slug === categoryFilter));
  const fallbackCategoryName = categoryFilter ? CATEGORY_SEEDS.find((c) => c.slug === categoryFilter)?.name ?? null : null;

  type TownFallback = { radiusKm: number | null; scope: 'nearby' | 'province' | 'country'; province?: string };
  const evaluate = (townFallback: TownFallback | null): Scored[] => {
    const scored: Scored[] = [];
    for (const row of rows) {
      if (categoryFilter && row.category_slug !== categoryFilter) continue;
      if (!townFallback && resolvedCityLower && row.cityLower !== resolvedCityLower) continue;
      if (resolvedSuburbName && (row.suburb ?? '').toLowerCase() !== resolvedSuburbName.toLowerCase()) continue;
      if (filters.price && row.price_range !== filters.price) continue;
      const missingCoords = row.lat === null || row.lng === null;
      if (missingCoords && (radiusKm || townFallback?.radiusKm != null)) continue;
      const distanceKm = !missingCoords && origin ? haversineKm(origin, { lat: row.lat as number, lng: row.lng as number }) : null;
      if (radiusKm && distanceKm !== null && distanceKm > radiusKm) continue;
      if (townFallback?.radiusKm != null && (distanceKm === null || distanceKm > townFallback.radiusKm)) continue;
      if (townFallback?.province && row.province.toLowerCase() !== townFallback.province.toLowerCase()) continue;
      if (minRating) {
        const explicitRating = (row.rating_count ?? 0) > 0 ? row.rating_avg ?? 0 : 0;
        if (explicitRating < minRating) continue;
      }
      if (filters.verified && !row.verified) continue;
      let isOpenNow: boolean | null = null;
      if (filters.openNow) {
        const businessHours = (hoursMap.get(row.id) ?? []).map((h) => ({
          dayOfWeek: h.day_of_week,
          openTime: h.open_time,
          closeTime: h.close_time,
          closed: h.closed,
        }));
        isOpenNow = isOpenAt(businessHours) === true;
      }

      let score = 0;
      let specificScore = 0;
      if (q) {
        const text = row.search;
        for (const expansion of expansions) {
          const points =
            matchPoints(text.nameLower, expansion, text.nameTokens, text.nameTokens) * 7 +
            matchPoints(text.tagsLower, expansion, text.tagsTokens, text.tagsTokens) * 4 +
            matchPoints(text.serviceLower, expansion, text.serviceTokens, text.serviceTokens) * 3 +
            matchPoints(text.productLower, expansion, queryTokens, queryTokens) * 2 +
            matchPoints(text.descLower, expansion, text.descTokens, text.descTokens) * 1.5 +
            matchPoints(text.catLower, expansion, text.catTokens, text.catTokens) * 2;
          score += points;
          if (specific.has(expansion)) specificScore += points;
        }
        if (score === 0) continue;
        if (!genericOnly && specificScore === 0) continue;
        if (categoryFilter && intent?.categorySlug === categoryFilter) score += 10;
        if (needsCheap) score += (3 - row.price_range) * 0.8;
        if (resolvedSuburbName && (row.suburb ?? '').toLowerCase() === resolvedSuburbName.toLowerCase()) score += 4;
      }

      scored.push({ row, score, distanceKm, isOpenNow });
    }
    return scored;
  };

  let scored = evaluate(null);
  let nearbyFallback: SearchResponse['nearbyFallback'] = null;
  if (!townHasOwnCategory && scored.length === 0 && origin && !resolvedSuburbName && !radiusKm) {
    const province = locationCity?.province ?? null;
    const steps: TownFallback[] = [
      ...[25, 50, 75, 100, 150].map((radiusKm) => ({ radiusKm, scope: 'nearby' as const })),
      ...(province ? [{ radiusKm: null, scope: 'province' as const, province }] : []),
      { radiusKm: null, scope: 'country' as const },
    ];
    for (const step of steps) {
      scored = evaluate(step);
      if (scored.length > 0) {
        let closest: { distanceKm: number; town: string } | null = null;
        for (const item of scored) {
          if (item.distanceKm === null) continue;
          if (!closest || item.distanceKm < closest.distanceKm) closest = { distanceKm: item.distanceKm, town: item.row.city };
        }
        nearbyFallback = {
          town: resolvedCityName as string,
          radiusKm: step.radiusKm,
          categoryName: fallbackCategoryName,
          scope: step.scope,
          province: step.scope === 'province' ? province : null,
          closest,
        };
        break;
      }
    }
  }

  let filtered = scored;
  if (q) {
    // Small deterministic tie-breakers: featured listings first when relevance is equal.
    filtered = scored.map((item) => ({ ...item, score: item.score + (item.row.featured ? 0.01 : 0) }));
  }
  // The default order puts the closest real store first whenever the search has a place to measure from.
  const sorted = sortScored(filtered, sort === 'relevance' && origin ? 'distance' : sort, needsCheap);

  const pageSize = Math.min(24, Math.max(1, filters.limit ?? 8));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const pageItems = sorted.slice((page - 1) * pageSize, page * pageSize);

  const results: BusinessCard[] = pageItems.map(({ row, distanceKm, isOpenNow }) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: { slug: row.category_slug, name: row.category_name, icon: row.category_icon, color: row.category_color },
    city: row.city,
    suburb: row.suburb,
    address: row.address,
    phone: row.phone,
    email: row.email,
    website: row.website,
    priceRange: row.price_range,
    verified: Boolean(row.verified),
    isDemo: Boolean(row.is_demo),
    featured: Boolean(row.featured),
    coverImage: row.cover_image_url,
    logoUrl: row.logo_url,
    lat: row.lat,
    lng: row.lng,
    ratingAvg: row.rating_avg ?? null,
    ratingCount: row.rating_count ?? 0,
    distanceKm,
    isOpenNow,
    createdAt: row.created_at,
  }));

  const mapPoints = sorted
    .filter((item) => item.row.lat !== null && item.row.lng !== null)
    .slice(0, 150)
    .map((item) => ({
      id: item.row.id,
      name: item.row.name,
      slug: item.row.slug,
      lat: item.row.lat as number,
      lng: item.row.lng as number,
      category: item.row.category_name,
      color: item.row.category_color,
      isDemo: Boolean(item.row.is_demo),
    }));

  return {
    results,
    total,
    page,
    limit: pageSize,
    totalPages,
    intent,
    mapPoints,
    suggestions: total === 0 ? makeSuggestions(filters, categoryFilter) : [],
    appliedCategory: categoryFilter,
    appliedLocation: resolvedCityName,
    nearbyFallback,
  };
}

export function advancedFiltersUsed(filters: { minRating?: number | null; openNow?: boolean; verified?: boolean }): boolean {
  return Boolean((filters.minRating && filters.minRating > 0) || filters.openNow || filters.verified);
}

export function cityCenter(name?: string | null): CitySeed | null {
  if (!name) return null;
  return findCity(name) ?? findSuburb(name)?.city ?? null;
}
