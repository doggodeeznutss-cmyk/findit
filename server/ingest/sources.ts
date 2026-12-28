import { findCity, nearestCity } from '../../src/shared/catalog';
import { normalizePhone, normalizeUrl } from './common';

export type DiscoveredPhoto = { ref: string; alt?: string };

/** A business found on a public online source, before it is matched or saved. */
export type DiscoveredBusiness = {
  provider: 'osm' | 'google';
  externalId: string;
  name: string;
  categorySlug: string;
  categoryLabel: string;
  description: string;
  address: string | null;
  city: string;
  suburb: string | null;
  province: string;
  postalCode: string | null;
  lat: number;
  lng: number;
  phone: string | null;
  email: string | null;
  website: string | null;
  sourceUrl: string;
  sourceLabel: string;
  priceRange: number;
  hours: (string | null)[] | null;
  tags: string;
  services: string[];
  photoRefs: DiscoveredPhoto[];
  imageUrls: string[];
};

export type TownTarget = { name: string; province: string; lat: number; lng: number };

const USER_AGENT = 'FindItBot/1.0 (South African local business directory; public business pages only)';

// ---------------------------------------------------------------------------
// OpenStreetMap (Overpass API) - free, no API key
// ---------------------------------------------------------------------------

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** OpenStreetMap's free Overpass servers ask heavy users to slow down. This error carries how long to wait. */
export class OsmBusyError extends Error {
  retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

export const OSM_RADIUS_M = 10000;

const FOOD_AMENITIES: Record<string, string> = {
  restaurant: 'Restaurant', cafe: 'Café', fast_food: 'Takeaway', food_court: 'Food court', bar: 'Bar', pub: 'Pub',
  ice_cream: 'Ice cream shop', bistro: 'Bistro',
};

const SHOP_LABELS: Record<string, string> = {
  supermarket: 'Supermarket', convenience: 'Convenience store', clothes: 'Clothing store', fashion: 'Fashion store',
  shoes: 'Shoe store', jewelry: 'Jewellery store', gift: 'Gift shop', stationery: 'Stationery shop', books: 'Bookshop',
  furniture: 'Furniture store', hardware: 'Hardware store', doityourself: 'Hardware store', electronics: 'Electronics store',
  mobile_phone: 'Mobile phone shop', computer: 'Computer shop', bicycle: 'Bicycle shop', florist: 'Florist',
  garden_centre: 'Garden centre', pet: 'Pet shop', pet_grooming: 'Pet grooming', toys: 'Toy shop', sports: 'Sports shop',
  outdoor: 'Outdoor shop', beauty: 'Beauty shop', hairdresser: 'Hair salon', massage: 'Massage parlour',
  tattoo: 'Tattoo studio', nail_salon: 'Nail salon', optician: 'Optician', medical_supply: 'Medical supply shop',
  hearing_aids: 'Hearing aid shop', chemist: 'Pharmacy', car: 'Car dealer', car_repair: 'Car repair shop',
  car_parts: 'Car parts shop', tyres: 'Tyre shop', motorcycle: 'Motorcycle shop', motorcycle_repair: 'Motorcycle repair shop',
  car_rental: 'Car rental', laundry: 'Laundromat', dry_cleaning: 'Dry cleaner', tailor: 'Tailor', fabric: 'Fabric shop',
  photo: 'Photo shop', copyshop: 'Print shop', printing: 'Print shop', funeral_directors: 'Funeral director',
  alcohol: 'Liquor store', wine: 'Liquor store', tobacco: 'Tobacco shop', music: 'Music shop',
  musical_instrument: 'Music shop', art: 'Art shop', craft: 'Craft shop', frame: 'Framing shop', antiques: 'Antiques shop',
  interior_decoration: 'Interior decoration shop', houseware: 'Houseware shop', kitchen: 'Kitchen shop',
  lighting: 'Lighting shop', paint: 'Paint shop', trade: 'Trade supplies', electrical: 'Electrical supply shop',
  bathroom_furnishing: 'Bathroom shop', watchmaker: 'Watch repair', shoe_repair: 'Shoe repair', locksmith: 'Locksmith',
  travel_agency: 'Travel agency', bakery: 'Bakery', butcher: 'Butcher', deli: 'Deli', confectionery: 'Sweet shop',
  greengrocer: 'Fruit and vegetable shop', seafood: 'Seafood shop', coffee: 'Coffee shop', beverages: 'Beverage shop',
  cheese: 'Cheese shop', pastry: 'Pastry shop', farm: 'Farm shop', variety_store: 'Variety store', general: 'General store',
  mall: 'Shopping centre', department_store: 'Department store', kiosk: 'Kiosk', bag: 'Bag shop', boutique: 'Boutique',
  camera: 'Camera shop', watches: 'Watch shop', cosmetics: 'Cosmetics shop', perfumery: 'Perfume shop',
  health_food: 'Health food shop', nutrition_supplements: 'Supplement shop', party: 'Party shop', bookmaker: 'Bookmaker',
  pawnbroker: 'Pawnbroker', money_lender: 'Money lender', insurance: 'Insurance broker', estate_agent: 'Estate agency',
  dry_cleaning_service: 'Dry cleaner', hairdresser_supply: 'Hair and beauty supplies',
};

const HOME_CRAFTS = new Set([
  'plumber', 'electrician', 'painter', 'builder', 'carpenter', 'hvac', 'tiler', 'plasterer', 'roofer', 'glaziery',
  'gardener', 'joiner', 'stonemason', 'cabinet_maker', 'floorer', 'insulation', 'window_construction', 'metal_construction',
  'handicraft', 'sawmill', 'locksmith', 'key_cutter', 'painter_decorator', 'cleaner', 'cleaning',
]);

const REPAIR_CRAFTS: Record<string, string> = {
  electronics_repair: 'Electronics repair shop', computer_repair: 'Computer repair shop', appliance_repair: 'Appliance repair shop',
  tv_repair: 'TV repair shop', phone_repair: 'Phone repair shop', camera_repair: 'Camera repair shop', upholsterer: 'Upholsterer',
};

const HOME_AMENITIES: Record<string, string> = {
  driving_school: 'Driving school',
};

const SERVICE_AMENITIES: Record<string, string> = {
  bank: 'Bank', bureau_de_change: 'Currency exchange', funeral_directors: 'Funeral director', internet_cafe: 'Internet café',
  photo: 'Photo studio', laundry: 'Laundromat', dry_cleaning: 'Dry cleaner', tailor: 'Tailor', post_office: 'Post office',
  car_wash: 'Car wash', car_repair: 'Car repair shop', fuelling_station: 'Fuel station', charging_station: 'Charging station',
};

const BEAUTY_SHOPS = new Set(['beauty', 'hairdresser', 'massage', 'tattoo', 'nail_salon', 'body_piercing', 'cosmetics', 'perfumery']);
const AUTO_SHOPS = new Set(['car', 'car_repair', 'car_parts', 'tyres', 'motorcycle', 'motorcycle_repair', 'car_rental']);
const HOME_SHOPS = new Set(['laundry', 'dry_cleaning', 'tailor', 'shoe_repair', 'watchmaker', 'locksmith']);

function titleCase(value: string): string {
  return value.replace(/[_:]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** Map OpenStreetMap tags to one of the FindIt categories. Returns null when it is not a business we list. */
export function classifyOsm(tags: Record<string, string>): { slug: string; label: string } | null {
  const amenity = tags.amenity;
  const shop = tags.shop;
  const craft = tags.craft;
  const office = tags.office;
  const tourism = tags.tourism;
  const leisure = tags.leisure;

  if (amenity && FOOD_AMENITIES[amenity]) return { slug: 'restaurants-food', label: FOOD_AMENITIES[amenity] };
  if (amenity && HOME_AMENITIES[amenity]) return { slug: 'education-tutors', label: HOME_AMENITIES[amenity] };
  if (amenity && ['pharmacy', 'clinic', 'dentist', 'doctors', 'veterinary', 'hospital'].includes(amenity)) {
    return { slug: 'health-wellness', label: amenity === 'doctors' ? 'Doctor' : amenity === 'dentist' ? 'Dentist' : amenity === 'pharmacy' ? 'Pharmacy' : amenity === 'veterinary' ? 'Veterinarian' : amenity === 'clinic' ? 'Clinic' : 'Hospital' };
  }
  if (amenity && ['car_wash', 'car_repair', 'fuelling_station', 'charging_station'].includes(amenity)) {
    return { slug: 'automotive', label: SERVICE_AMENITIES[amenity] ?? titleCase(amenity) };
  }
  // Public schools are not businesses, so only private education businesses and colleges are listed.
  if (amenity && ['college', 'language_school', 'music_school', 'kindergarten', 'childcare', 'university'].includes(amenity)) {
    return { slug: 'education-tutors', label: amenity === 'college' ? 'College' : amenity === 'university' ? 'University' : titleCase(amenity) };
  }
  if (amenity && ['cinema', 'nightclub'].includes(amenity)) {
    return { slug: 'entertainment', label: amenity === 'cinema' ? 'Cinema' : 'Nightclub' };
  }
  if (amenity && ['events_venue', 'conference_centre', 'exhibition_centre', 'community_centre'].includes(amenity)) {
    return { slug: 'events', label: amenity === 'conference_centre' ? 'Conference centre' : amenity === 'community_centre' ? 'Community centre' : 'Event venue' };
  }
  if (amenity === 'marketplace') return { slug: 'shopping', label: 'Market' };
  if (amenity === 'spa') return { slug: 'beauty-hair', label: 'Spa' };
  if (amenity && ['bank', 'bureau_de_change', 'funeral_directors', 'internet_cafe', 'photo'].includes(amenity)) {
    return { slug: 'other-services', label: SERVICE_AMENITIES[amenity] ?? titleCase(amenity) };
  }

  if (leisure && ['fitness_centre', 'gym'].includes(leisure)) return { slug: 'health-wellness', label: 'Gym' };
  if (leisure && ['spa'].includes(leisure)) return { slug: 'beauty-hair', label: 'Spa' };
  if (leisure && ['bowling_alley', 'amusement_arcade', 'escape_game', 'trampoline_park', 'water_park', 'miniature_golf', 'golf_course', 'sports_centre', 'horse_riding', 'dance', 'music_venue', 'theatre', 'arts_centre'].includes(leisure)) {
    return { slug: 'entertainment', label: titleCase(leisure.replace('_', ' ')) };
  }

  if (tourism && ['hotel', 'guest_house', 'motel', 'hostel', 'apartment', 'chalet', 'camp_site', 'bed_and_breakfast'].includes(tourism)) {
    return { slug: 'other-services', label: tourism === 'guest_house' ? 'Guest house' : tourism === 'hotel' ? 'Hotel' : tourism === 'camp_site' ? 'Campsite' : titleCase(tourism) };
  }

  if (office) {
    if (office === 'employment_agency') return { slug: 'jobs-opportunities', label: 'Recruitment agency' };
    // office=educational_institution is almost always a school classroom or school office mapped as a building, not a business.
    if (['government', 'diplomatic', 'political_party', 'religion', 'religious', 'charity', 'association', 'foundation', 'ngo', 'quango', 'union', 'coworking', 'educational_institution'].includes(office)) return null;
    const labels: Record<string, string> = {
      company: 'Company office', estate_agent: 'Estate agency', insurance: 'Insurance broker', lawyer: 'Law firm',
      accountant: 'Accounting firm', tax_advisor: 'Tax adviser', financial: 'Financial services', it: 'IT company',
      consulting: 'Consultancy', advertising_agency: 'Advertising agency', architect: 'Architect', engineer: 'Engineering firm',
      surveyor: 'Surveyor', travel_agent: 'Travel agency', telecommunication: 'Telecommunications company',
      research: 'Research company', newspaper: 'Newspaper', publisher: 'Publisher',
      graphic_design: 'Design studio', photographer: 'Photographer', security: 'Security company', notary: 'Notary',
      real_estate: 'Real estate agency', coworking: 'Coworking space', energy_supplier: 'Energy supplier', water_utility: 'Water services',
    };
    return { slug: 'other-services', label: labels[office] ?? 'Business office' };
  }

  if (craft) {
    if (craft === 'car_repair' || craft === 'electronics_repair' || craft === 'computer_repair' || craft === 'appliance_repair' || craft === 'tv_repair' || craft === 'phone_repair') {
      return { slug: 'repairs', label: REPAIR_CRAFTS[craft] ?? 'Repair shop' };
    }
    if (HOME_CRAFTS.has(craft)) return { slug: 'home-services', label: titleCase(craft.replace('_', ' ')) };
    if (['photographer', 'graphic_design', 'artist', 'tailor', 'dressmaker', 'jeweller', 'sign_maker', 'printer', 'bookbinder', 'upholsterer', 'shoemaker', 'saddler'].includes(craft)) {
      const labels: Record<string, string> = {
        photographer: 'Photographer', graphic_design: 'Graphic designer', artist: 'Artist', tailor: 'Tailor', dressmaker: 'Dressmaker',
        jeweller: 'Jeweller', sign_maker: 'Sign maker', printer: 'Printer', bookbinder: 'Bookbinder', shoemaker: 'Shoe repair', saddler: 'Saddler',
      };
      return { slug: 'other-services', label: labels[craft] ?? titleCase(craft) };
    }
    return null;
  }

  if (shop) {
    const label = SHOP_LABELS[shop] ?? titleCase(shop);
    if (BEAUTY_SHOPS.has(shop)) return { slug: 'beauty-hair', label };
    if (AUTO_SHOPS.has(shop)) return { slug: 'automotive', label };
    if (HOME_SHOPS.has(shop)) return { slug: 'home-services', label };
    if (shop === 'pet_grooming' || shop === 'pet' || shop === 'funeral_directors' || shop === 'copyshop' || shop === 'printing' || shop === 'photo' || shop === 'travel_agency') {
      return { slug: 'other-services', label };
    }
    if (shop === 'bakery' || shop === 'butcher' || shop === 'deli' || shop === 'confectionery' || shop === 'greengrocer' || shop === 'seafood' || shop === 'coffee' || shop === 'pastry' || shop === 'farm') {
      return { slug: 'restaurants-food', label };
    }
    if (shop === 'mobile_phone' && (tags.repair === 'yes' || tags['service:phone_repair'] === 'yes')) return { slug: 'repairs', label: 'Phone repair shop' };
    return { slug: 'shopping', label };
  }

  if (tags.healthcare) return { slug: 'health-wellness', label: tags.healthcare === 'physiotherapist' ? 'Physiotherapist' : tags.healthcare === 'optometrist' ? 'Optometrist' : titleCase(tags.healthcare.replace('_', ' ')) };

  return null;
}

/**
 * OpenStreetMap's image tag sometimes holds placeholder or page links instead of a picture file.
 * Keep only links that point to an actual image. Wikimedia Commons file pages are turned into direct links.
 */
export function normalizeOsmImage(raw: string | null | undefined): string | null {
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  let value = raw.trim();
  if (value.length > 500 || /[#]/.test(value) || /schema\/logo/i.test(value)) return null;
  const commons = value.match(/^https?:\/\/commons\.wikimedia\.org\/wiki\/File:(.+)$/i);
  if (commons) value = `https://commons.wikimedia.org/wiki/Special:FilePath/${commons[1]}`;
  try {
    const url = new URL(value);
    if (url.pathname === '/' || url.pathname === '') return null;
    if (!/\.(jpe?g|png|webp|gif|avif)$/i.test(url.pathname)) return null;
    return value;
  } catch {
    return null;
  }
}

/** Parse simple OpenStreetMap opening_hours values. Returns Monday..Sunday ranges, or null when unsure. */
export function parseOsmOpeningHours(raw?: string): (string | null)[] | null {
  if (!raw || raw.length > 300) return null;
  const text = raw.trim();
  if (text === '24/7') return Array(7).fill('00:00-23:59');
  if (/[()"[\]]|\|\||\[/.test(text)) return null;
  const days: Record<string, number> = { Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6, Su: 0 };
  const result: (string | null)[] = Array(7).fill(null);
  const covered = new Set<number>();
  const rules = text.split(';').map((rule) => rule.trim()).filter(Boolean);
  if (!rules.length) return null;
  for (const rule of rules) {
    const match = rule.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*(?:-|,)\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))*)\s+(.+)$/);
    if (!match) return null;
    const dayPart = match[1];
    const timePart = match[2].trim().toLowerCase();
    const list: number[] = [];
    for (const piece of dayPart.split(',')) {
      const range = piece.trim().split(/\s*-\s*/);
      if (range.length === 2) {
        const start = days[range[0]];
        const end = days[range[1]];
        if (start === undefined || end === undefined) return null;
        let cursor = start;
        for (let guard = 0; guard < 8; guard += 1) {
          list.push(cursor);
          if (cursor === end) break;
          cursor = (cursor + 1) % 7;
        }
      } else {
        const day = days[range[0]];
        if (day === undefined) return null;
        list.push(day);
      }
    }
    for (const day of list) {
      if (covered.has(day)) continue;
      covered.add(day);
      if (timePart === 'off' || timePart === 'closed') {
        result[day] = null;
        continue;
      }
      const times = timePart.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
      if (!times) return null;
      result[day] = `${times[1].padStart(5, '0')}-${times[2].padStart(5, '0')}`;
    }
  }
  if (covered.size < 7) return null;
  return result;
}

function pick(values: (string | undefined)[]): string | null {
  for (const value of values) {
    if (value && value.trim()) return value.trim();
  }
  return null;
}

export type OsmQueryTarget = { lat: number; lng: number; radiusM: number };

/** One Overpass request for one or more towns. Each town adds its own small search area. */
export function buildOsmBatchQuery(targets: OsmQueryTarget[], outLimit = 600): string {
  const amenities = 'restaurant|cafe|fast_food|food_court|bar|pub|ice_cream|bistro|pharmacy|clinic|dentist|doctors|veterinary|hospital|car_wash|car_repair|fuelling_station|charging_station|driving_school|school|college|language_school|music_school|kindergarten|childcare|university|cinema|nightclub|events_venue|conference_centre|exhibition_centre|community_centre|marketplace|spa|bank|bureau_de_change|funeral_directors|internet_cafe|photo';
  const offices = 'company|estate_agent|insurance|lawyer|accountant|tax_advisor|employment_agency|travel_agent|financial|it|consulting|advertising_agency|architect|engineer|surveyor|real_estate|research|telecommunication|newspaper|publisher|graphic_design|photographer|security|notary|energy_supplier|water_utility';
  const tourism = 'hotel|guest_house|motel|hostel|apartment|chalet|camp_site|bed_and_breakfast';
  const leisure = 'fitness_centre|gym|spa|bowling_alley|amusement_arcade|escape_game|trampoline_park|water_park|miniature_golf|golf_course|sports_centre|horse_riding|dance|music_venue|theatre|arts_centre';
  const lines: string[] = [];
  for (const target of targets) {
    const around = `(around:${target.radiusM},${target.lat.toFixed(4)},${target.lng.toFixed(4)})`;
    lines.push(`  nwr["name"]["shop"]${around};`);
    lines.push(`  nwr["name"]["amenity"~"^(${amenities})$"]${around};`);
    lines.push(`  nwr["name"]["craft"]${around};`);
    lines.push(`  nwr["name"]["office"~"^(${offices})$"]${around};`);
    lines.push(`  nwr["name"]["tourism"~"^(${tourism})$"]${around};`);
    lines.push(`  nwr["name"]["leisure"~"^(${leisure})$"]${around};`);
    lines.push(`  nwr["name"]["healthcare"]${around};`);
  }
  return `[out:json][timeout:50];\n(\n${lines.join('\n')}\n);\nout center ${outLimit};`;
}

export function buildOsmQuery(lat: number, lng: number, radiusM = OSM_RADIUS_M): string {
  return buildOsmBatchQuery([{ lat, lng, radiusM }]);
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export type OsmTownRequest = { town: TownTarget; radiusM?: number };
export type OsmTownResult = { town: TownTarget; found: DiscoveredBusiness[] };

/** Approximate distance in km between two points. Good enough to group nearby towns. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = (aLat - bLat) * 111;
  const dLng = (aLng - bLng) * 111 * Math.cos(((aLat + bLat) / 2 * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

/** Use an address town name only when its map pin is close to that town; otherwise use the town closest to the pin. */
function resolveCity(lat: number, lng: number, addrCity?: string | null): { name: string; province: string } {
  const cityMatch = addrCity ? findCity(addrCity) : undefined;
  const nearest = nearestCity(lat, lng);
  if (!cityMatch) return { name: nearest.name, province: nearest.province };
  const pinKm = distanceKm(lat, lng, cityMatch.lat, cityMatch.lng);
  const keep = pinKm <= 40 || (cityMatch.province === nearest.province && pinKm <= 60);
  return keep ? { name: cityMatch.name, province: cityMatch.province } : { name: nearest.name, province: nearest.province };
}

export async function discoverOsm(town: TownTarget, radiusM = OSM_RADIUS_M): Promise<DiscoveredBusiness[]> {
  const [result] = await discoverOsmBatch([{ town, radiusM }]);
  return result?.found ?? [];
}

/** Search several towns with one polite Overpass request. Each business goes to the closest town in the group. */
/** True when an OpenStreetMap name looks like a real business name, not a placeholder such as "(delete)" or "12". */
function isLikelyBusinessName(name: string): boolean {
  if (name.length < 2) return false;
  if (/^\d+$/.test(name)) return false;
  if (/delete/i.test(name)) return false;
  if (/^(test|testing|null|none|unknown|n\/a|na|closed|vacant|unnamed|tbd|xxx)$/i.test(name)) return false;
  return true;
}

export async function discoverOsmBatch(requests: OsmTownRequest[]): Promise<OsmTownResult[]> {
  if (!requests.length) return [];
  const targets: OsmQueryTarget[] = requests.map((item) => ({
    lat: item.town.lat, lng: item.town.lng, radiusM: item.radiusM ?? OSM_RADIUS_M,
  }));
  const query = buildOsmBatchQuery(targets, Math.min(1500, 600 * targets.length));
  let busyMessage = '';
  let busyWait = 0;
  let payload: { elements?: OverpassElement[] } | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT, Accept: 'application/json' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(50_000),
      });
      if (res.ok) {
        payload = (await res.json()) as { elements?: OverpassElement[] };
        break;
      }
      if (res.status === 429 || res.status === 504 || res.status === 502 || res.status === 503) {
        // Too many requests or the server is overloaded. Back off politely instead of hammering it.
        const wait = res.status === 429 ? 30 * 60_000 : 10 * 60_000;
        if (!busyMessage || wait > busyWait) {
          busyMessage = res.status === 429
            ? 'OpenStreetMap asked us to slow down (too many requests). The queue will continue after a short wait.'
            : `OpenStreetMap is busy right now (HTTP ${res.status}). The queue will try again shortly.`;
          busyWait = wait;
        }
        continue;
      }
      busyMessage = `OpenStreetMap returned HTTP ${res.status}.`;
      busyWait = Math.max(busyWait, 5 * 60_000);
    } catch {
      if (!busyMessage) {
        busyMessage = 'OpenStreetMap could not be reached. The queue will try again shortly.';
        busyWait = Math.max(busyWait, 3 * 60_000);
      }
    }
  }
  if (!payload) throw new OsmBusyError(busyMessage || 'OpenStreetMap could not be reached.', busyWait || 3 * 60_000);

  const buckets: OsmTownResult[] = requests.map((item) => ({ town: item.town, found: [] }));
  const seen = new Set<string>();
  for (const element of payload.elements ?? []) {
    const tags = element.tags;
    const cleanName = tags?.name?.trim() ?? '';
    if (!tags || !isLikelyBusinessName(cleanName)) continue;
    if (tags.abandoned || tags.disused || tags.end_date || tags.shop === 'vacant' || tags.shop === 'no') continue;
    // A building outline that only carries an office tag is usually a room, not a business.
    if (tags.building && tags.office && !tags.amenity && !tags.shop && !tags.craft && !tags.tourism && !tags.leisure && !tags.healthcare) continue;
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const kind = classifyOsm(tags);
    if (!kind) continue;
    const externalId = `osm:${element.type}/${element.id}`;
    if (seen.has(externalId)) continue;
    seen.add(externalId);

    // The business belongs to the town in this group whose search area is closest to its map pin.
    let bucket = buckets[0];
    let bucketDistance = Number.POSITIVE_INFINITY;
    for (const candidate of buckets) {
      const km = distanceKm(lat, lng, candidate.town.lat, candidate.town.lng);
      if (km < bucketDistance) {
        bucket = candidate;
        bucketDistance = km;
      }
    }

    // Use the town named on the business only when its map pin is close to that town; otherwise use the town closest to the pin.
    // A town with the same name in another province (for example Chatsworth in the Western Cape) must not take a business
    // that sits in KwaZulu-Natal.
    const addrCity = tags['addr:city'] || tags['addr:town'];
    const resolved = resolveCity(lat, lng, addrCity);
    const city = resolved.name;
    const province = resolved.province;
    const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim() || null;
    const website = normalizeUrl(pick([tags.website, tags['contact:website'], tags.url]));
    const phone = pick([tags.phone, tags['contact:phone'], tags['contact:mobile'], tags.mobile]);
    const email = pick([tags.email, tags['contact:email']]);
    const services: string[] = [];
    if (tags.takeaway === 'yes' || tags['takeaway'] === 'only') services.push('Takeaway');
    if (tags.delivery === 'yes') services.push('Delivery');
    if (tags['outdoor_seating'] === 'yes') services.push('Outdoor seating');
    if (tags.wheelchair === 'yes') services.push('Wheelchair accessible');
    if (tags['dogs'] === 'yes' || tags['dog'] === 'yes') services.push('Dog friendly');
    if (tags['drive_through'] === 'yes') services.push('Drive-through');
    if (tags['reservation'] === 'yes' || tags['booking'] === 'yes') services.push('Bookings');

    const keywordBits = [tags.shop, tags.amenity, tags.craft, tags.cuisine, tags.tourism, tags.leisure, tags.office, tags.healthcare]
      .filter(Boolean)
      .map((value) => value?.replace(/[_;]/g, ' '))
      .join(' ');
    const hours = parseOsmOpeningHours(tags.opening_hours);
    const image = normalizeOsmImage(pick([tags.image, tags['image:url']]));
    const imageUrls = image ? [image] : [];

    bucket.found.push({
      provider: 'osm',
      externalId,
      name: cleanName.slice(0, 120),
      categorySlug: kind.slug,
      categoryLabel: kind.label,
      description: `${kind.label} in ${city}, ${province}.`,
      address: street,
      city,
      suburb: tags['addr:suburb'] || tags['addr:place'] || null,
      province,
      postalCode: tags['addr:postcode'] || null,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      phone: phone ? phone.slice(0, 40) : null,
      email: email ? email.slice(0, 120) : null,
      website,
      sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
      sourceLabel: 'OpenStreetMap',
      priceRange: 2,
      hours,
      tags: `${cleanName} ${kind.label} ${kind.slug.replace('-', ' ')} ${city} ${province} ${keywordBits}`.toLowerCase(),
      services,
      photoRefs: [],
      imageUrls,
    });
  }
  return buckets;
}

// ---------------------------------------------------------------------------
// Google Maps Platform (Places API - New) - paid, needs GOOGLE_PLACES_API_KEY
// ---------------------------------------------------------------------------

export const GOOGLE_CATEGORY_QUERIES: Record<string, string> = {
  'restaurants-food': 'restaurants and takeaways',
  shopping: 'shops and stores',
  'home-services': 'plumbers electricians and home services',
  repairs: 'phone and laptop repair shops',
  'education-tutors': 'schools colleges and tutors',
  'health-wellness': 'clinics dentists pharmacies and gyms',
  'beauty-hair': 'hair salons barbers and beauty salons',
  automotive: 'car repair shops and car washes',
  entertainment: 'entertainment venues and cinemas',
  'jobs-opportunities': 'recruitment agencies',
  events: 'event venues and conference centres',
  'other-services': 'hotels guest houses and other services',
};

export function googleApiKey(): string {
  return (process.env.GOOGLE_PLACES_API_KEY || '').trim();
}

export class GoogleAuthError extends Error {}

const GOOGLE_FIELD_MASK = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.primaryTypeDisplayName',
  'places.types', 'places.nationalPhoneNumber', 'places.websiteUri', 'places.regularOpeningHours', 'places.priceLevel',
  'places.photos', 'places.googleMapsUri', 'places.businessStatus', 'places.addressComponents', 'nextPageToken',
].join(',');

type GooglePlace = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  nationalPhoneNumber?: string;
  websiteUri?: string;
  regularOpeningHours?: { periods?: { open?: { day?: number; hour?: number; minute?: number }; close?: { day?: number; hour?: number; minute?: number } }[] };
  priceLevel?: string;
  photos?: { name?: string }[];
  googleMapsUri?: string;
  businessStatus?: string;
  addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
};

function googleHours(periods?: { open?: { day?: number; hour?: number; minute?: number }; close?: { day?: number; hour?: number; minute?: number } }[]): (string | null)[] | null {
  if (!periods?.length) return null;
  const result: (string | null)[] = Array(7).fill(null);
  const fmt = (hour = 0, minute = 0) => `${String(hour % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  for (const period of periods) {
    // Google uses 0 = Sunday. Our arrays run Monday (0) to Sunday (6).
    if (period.open?.day === undefined) continue;
    const dayIndex = (period.open.day + 6) % 7;
    if (!period.close) continue;
    result[dayIndex] = `${fmt(period.open.hour, period.open.minute)}-${fmt(period.close.hour, period.close.minute)}`;
  }
  if (result.filter(Boolean).length < 3) return null;
  return result;
}

export async function discoverGoogle(town: TownTarget, categorySlug: string): Promise<DiscoveredBusiness[]> {
  const key = googleApiKey();
  if (!key) throw new GoogleAuthError('GOOGLE_PLACES_API_KEY is not set.');
  const queryPart = GOOGLE_CATEGORY_QUERIES[categorySlug] ?? 'local businesses';
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': GOOGLE_FIELD_MASK,
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({
      textQuery: `${queryPart} in ${town.name}, South Africa`,
      languageCode: 'en',
      regionCode: 'ZA',
      pageSize: 20,
      locationBias: { circle: { center: { latitude: town.lat, longitude: town.lng }, radius: 15000 } },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    let detail = '';
    try {
      const body = (await res.json()) as { error?: { message?: string; status?: string } };
      detail = body.error?.message ? `: ${body.error.message.slice(0, 200)}` : '';
    } catch {
      /* ignore */
    }
    throw new GoogleAuthError(`Google Places rejected the request (HTTP ${res.status})${detail}. Check that the key is valid, has billing enabled and has the Places API (New) turned on.`);
  }
  if (!res.ok) throw new Error(`Google Places returned HTTP ${res.status}`);
  const payload = (await res.json()) as { places?: GooglePlace[] };
  const found: DiscoveredBusiness[] = [];
  for (const place of payload.places ?? []) {
    if (!place.id || !place.displayName?.text || !place.location) continue;
    if (place.businessStatus === 'CLOSED_PERMANENTLY' || place.businessStatus === 'CLOSED_TEMPORARILY') continue;
    const lat = place.location.latitude;
    const lng = place.location.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const component = (type: string) => place.addressComponents?.find((part) => part.types?.includes(type))?.longText?.trim() || null;
    const locality = component('locality') || component('postal_town');
    const resolved = resolveCity(lat, lng, locality);
    const city = resolved.name;
    const province = resolved.province;
    const street = [component('street_number'), component('route')].filter(Boolean).join(' ').trim() || null;
    const label = (place.primaryTypeDisplayName?.text || 'Local business').replace(/\b\w/g, (ch) => ch.toUpperCase()).slice(0, 60);
    const priceRange = place.priceLevel === 'INEXPENSIVE' ? 1 : place.priceLevel === 'EXPENSIVE' || place.priceLevel === 'VERY_EXPENSIVE' ? 3 : 2;
    const photoRefs = (place.photos ?? []).filter((photo) => photo.name).slice(0, 2).map((photo) => ({ ref: photo.name as string, alt: `${place.displayName?.text} on Google Maps` }));
    found.push({
      provider: 'google',
      externalId: `google:${place.id}`,
      name: place.displayName.text.trim().slice(0, 120),
      categorySlug,
      categoryLabel: label,
      description: `${label} in ${city}, ${province}.`,
      address: street,
      city,
      suburb: component('sublocality_level_1') || component('neighborhood') || component('sublocality'),
      province,
      postalCode: component('postal_code'),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      phone: place.nationalPhoneNumber ? place.nationalPhoneNumber.slice(0, 40) : null,
      email: null,
      website: normalizeUrl(place.websiteUri),
      sourceUrl: place.googleMapsUri || `https://www.google.com/maps/place/?q=place_id:${place.id}`,
      sourceLabel: 'Google Maps',
      priceRange,
      hours: googleHours(place.regularOpeningHours?.periods),
      tags: `${place.displayName.text} ${label} ${categorySlug.replace('-', ' ')} ${city} ${province} ${(place.types ?? []).join(' ').replace(/_/g, ' ')}`.toLowerCase(),
      services: [],
      photoRefs,
      imageUrls: [],
    });
  }
  return found;
}

/** Download a Google Maps place photo. The photo reference is checked so only photo names are accepted. */
export async function fetchGooglePhoto(ref: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const key = googleApiKey();
  if (!key) return null;
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(ref)) return null;
  try {
    const res = await fetch(`https://places.googleapis.com/v1/${ref}/media?maxWidthPx=1000&maxHeightPx=1000&key=${encodeURIComponent(key)}`, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) return null;
    const length = Number(res.headers.get('content-length') || 0);
    if (length > 4_000_000) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0 || buffer.length > 4_000_000) return null;
    return { buffer, contentType };
  } catch {
    return null;
  }
}

export function osmPhoneIsValid(phone: string | null): boolean {
  return Boolean(normalizePhone(phone));
}
