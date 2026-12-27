import { SA_TOWNS } from './saTowns';

export type CategorySeed = {
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
};

export type SuburbSeed = { name: string; lat: number; lng: number };

export type CitySeed = {
  name: string;
  province: string;
  lat: number;
  lng: number;
  suburbs: SuburbSeed[];
};

export const CATEGORY_SEEDS: CategorySeed[] = [
  {
    slug: 'restaurants-food',
    name: 'Restaurants & Food',
    description: 'Restaurants, cafés, takeaways, bakeries and caterers.',
    icon: 'UtensilsCrossed',
    color: '#FB923C',
  },
  {
    slug: 'shopping',
    name: 'Shopping',
    description: 'Local shops, boutiques, stationery, gifts and more.',
    icon: 'ShoppingBag',
    color: '#F472B6',
  },
  {
    slug: 'home-services',
    name: 'Home Services',
    description: 'Plumbers, electricians, cleaners, garden and home help.',
    icon: 'Wrench',
    color: '#38BDF8',
  },
  {
    slug: 'repairs',
    name: 'Repairs',
    description: 'Phone, laptop, appliance and electronics repair services.',
    icon: 'Smartphone',
    color: '#00E5C3',
  },
  {
    slug: 'education-tutors',
    name: 'Education & Tutors',
    description: 'Tutors, schools, skills training and learning support.',
    icon: 'GraduationCap',
    color: '#C4B5FD',
  },
  {
    slug: 'health-wellness',
    name: 'Health & Wellness',
    description: 'Clinics, therapists, gyms, yoga and wellness studios.',
    icon: 'HeartPulse',
    color: '#F87171',
  },
  {
    slug: 'beauty-hair',
    name: 'Beauty & Hair',
    description: 'Hair salons, barbers, nails, skincare and grooming.',
    icon: 'Scissors',
    color: '#E879F9',
  },
  {
    slug: 'automotive',
    name: 'Automotive',
    description: 'Mechanics, tyres, car washes, parts and auto electricians.',
    icon: 'Car',
    color: '#FACC15',
  },
  {
    slug: 'entertainment',
    name: 'Entertainment',
    description: 'Gaming, bowling, cinemas, music and family fun.',
    icon: 'Gamepad2',
    color: '#818CF8',
  },
  {
    slug: 'jobs-opportunities',
    name: 'Jobs & Opportunities',
    description: 'Recruitment, learnerships, training and local work.',
    icon: 'BriefcaseBusiness',
    color: '#34D399',
  },
  {
    slug: 'events',
    name: 'Events',
    description: 'Markets, festivals, workshops and community happenings.',
    icon: 'CalendarDays',
    color: '#FBBF24',
  },
  {
    slug: 'other-services',
    name: 'Other Services',
    description: 'Pet care, printing, coworking, logistics and more.',
    icon: 'Sparkles',
    color: '#A78BFA',
  },
];

export const FEATURED_CITIES: CitySeed[] = [
  {
    name: 'Benoni',
    province: 'Gauteng',
    lat: -26.1885,
    lng: 28.3208,
    suburbs: [
      { name: 'Northmead', lat: -26.166, lng: 28.337 },
      { name: 'Rynfield', lat: -26.157, lng: 28.345 },
      { name: 'Farrarmere', lat: -26.174, lng: 28.3 },
      { name: 'Lakefield', lat: -26.149, lng: 28.318 },
      { name: 'Crystal Park', lat: -26.174, lng: 28.365 },
      { name: 'Western Extension', lat: -26.188, lng: 28.303 },
      { name: 'Brentwood Park', lat: -26.153, lng: 28.375 },
      { name: 'Fairleads', lat: -26.131, lng: 28.352 },
      { name: 'Morehill', lat: -26.134, lng: 28.362 },
      { name: 'Benoni North AH', lat: -26.123, lng: 28.303 },
      { name: 'Lilyvale', lat: -26.156, lng: 28.321 },
    ],
  },
  {
    name: 'Boksburg',
    province: 'Gauteng',
    lat: -26.212,
    lng: 28.262,
    suburbs: [
      { name: 'Witfield', lat: -26.209, lng: 28.287 },
      { name: 'Parkrand', lat: -26.22, lng: 28.3 },
      { name: 'Sunward Park', lat: -26.246, lng: 28.27 },
      { name: 'Boksburg North', lat: -26.191, lng: 28.247 },
    ],
  },
  {
    name: 'Brakpan',
    province: 'Gauteng',
    lat: -26.236,
    lng: 28.369,
    suburbs: [
      { name: 'Dalview', lat: -26.224, lng: 28.354 },
      { name: 'Brenthurst', lat: -26.248, lng: 28.337 },
      { name: 'Vulcania', lat: -26.26, lng: 28.363 },
    ],
  },
  {
    name: 'Kempton Park',
    province: 'Gauteng',
    lat: -26.104,
    lng: 28.231,
    suburbs: [
      { name: 'Birchleigh', lat: -26.115, lng: 28.231 },
      { name: 'Edleen', lat: -26.094, lng: 28.226 },
      { name: 'Bonaero Park', lat: -26.116, lng: 28.25 },
      { name: 'Rhodesfield', lat: -26.13, lng: 28.225 },
    ],
  },
  {
    name: 'Springs',
    province: 'Gauteng',
    lat: -26.25,
    lng: 28.4,
    suburbs: [
      { name: 'Selection Park', lat: -26.236, lng: 28.421 },
      { name: 'Strubenvale', lat: -26.236, lng: 28.371 },
      { name: 'Casseldale', lat: -26.267, lng: 28.428 },
    ],
  },
  {
    name: 'Johannesburg',
    province: 'Gauteng',
    lat: -26.2041,
    lng: 28.0473,
    suburbs: [
      { name: 'Rosebank', lat: -26.146, lng: 28.043 },
      { name: 'Sandton', lat: -26.107, lng: 28.057 },
      { name: 'Melville', lat: -26.176, lng: 28.008 },
      { name: 'Johannesburg CBD', lat: -26.204, lng: 28.045 },
    ],
  },
  {
    name: 'Pretoria',
    province: 'Gauteng',
    lat: -25.7479,
    lng: 28.2293,
    suburbs: [
      { name: 'Hatfield', lat: -25.746, lng: 28.238 },
      { name: 'Centurion', lat: -25.86, lng: 28.189 },
      { name: 'Brooklyn', lat: -25.772, lng: 28.237 },
      { name: 'Menlyn', lat: -25.784, lng: 28.277 },
    ],
  },
];

// Every other South African city and town (1,551 places), generated from GeoNames and OpenDB data.
// Featured East Rand cities above keep their suburbs and appear first.
export const OTHER_CITIES: CitySeed[] = SA_TOWNS.map(([name, province, lat, lng]) => ({ name, province, lat, lng, suburbs: [] }));

export const ALL_CITIES: CitySeed[] = [...FEATURED_CITIES, ...OTHER_CITIES];

export const PROVINCES = [
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

/** Non-featured cities grouped by province, for the city pickers. */
export const CITIES_BY_PROVINCE: { province: string; cities: CitySeed[] }[] = PROVINCES.map((province) => ({
  province,
  cities: OTHER_CITIES.filter((city) => city.province === province).sort((a, b) => a.name.localeCompare(b.name)),
})).filter((group) => group.cities.length > 0);

export const PRICE_RANGES = [
  { value: 1, label: 'R', description: 'Budget friendly' },
  { value: 2, label: 'RR', description: 'Mid range' },
  { value: 3, label: 'RRR', description: 'Premium' },
];

export const PLAN_PRICING = {
  free: { monthly: 0, yearly: 0, dailySearches: 10, favouriteLimit: 5 },
  premium: { monthly: 4999, yearly: 39900, dailySearches: Infinity, favouriteLimit: Infinity },
} as const;

/** Older or alternative names for towns that appear twice in public data. Key = other name, value = town shown on FindIt. */
export const CITY_ALIASES: Record<string, string> = {
  'Gqeberha (Port Elizabeth)': 'Gqeberha',
  'Port Elizabeth': 'Gqeberha',
  'Graaff Reinet': 'Graaff-Reinet',
  'King Williams Town': 'Qonce',
  'Thembisa': 'Tembisa',
  'Tokoza': 'Thokoza',
  'Ballitoville': 'Ballito',
  'Botha’s Hill': 'Bothas Hill',
  'eManzimtoti': 'Amanzimtoti',
  'eMkhomazi': 'Umkomaas',
  'Ga-Malakhe': 'Gamalakhe',
  'Stanger': 'KwaDukuza',
  'Saint Lucia': 'St Lucia',
  'Bela Bela': 'Bela-Bela',
  'Nelspruit': 'Mbombela',
  'Pilgrim’s Rest': "Pilgrim's Rest",
  'Mafikeng': 'Mahikeng',
  'Danielskuil': 'Daniëlskuil',
  'Van Wyksvlei': 'Vanwyksvlei',
  'Betty’s Bay': "Betty's Bay",
  'Elandsbaai': 'Elands Bay',
  'Lamberts Bay': "Lambert's Bay",
  'Pella WC': 'Pella',
  'Saint Helena Bay': 'St Helena Bay',
  'Touwsrivier': 'Touws River',
};

export function findCity(name?: string | null): CitySeed | undefined {
  if (!name) return undefined;
  const needle = name.trim().toLowerCase();
  const direct = ALL_CITIES.find((city) => city.name.toLowerCase() === needle);
  if (direct) return direct;
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
    if (alias.toLowerCase() === needle) return ALL_CITIES.find((city) => city.name === canonical);
  }
  return undefined;
}

export function findSuburb(name: string): { suburb: SuburbSeed; city: CitySeed } | undefined {
  const needle = name.trim().toLowerCase();
  for (const city of ALL_CITIES) {
    const suburb = city.suburbs.find((item) => item.name.toLowerCase() === needle);
    if (suburb) return { suburb, city };
  }
  return undefined;
}

export function nearestCity(lat: number, lng: number): CitySeed {
  let best = ALL_CITIES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const city of ALL_CITIES) {
    const dLat = (city.lat - lat) * 111;
    const dLng = (city.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180);
    const distance = Math.sqrt(dLat * dLat + dLng * dLng);
    if (distance < bestDistance) {
      best = city;
      bestDistance = distance;
    }
  }
  return best;
}

export function formatRand(cents: number): string {
  return `R${(cents / 100).toLocaleString('en-ZA', { maximumFractionDigits: 0 })}`;
}

export const DEMO_QUERIES = [
  'Phone repair near me',
  'Plumber Benoni',
  'Restaurants nearby',
  'Maths tutors',
  'Dentist Benoni',
];
