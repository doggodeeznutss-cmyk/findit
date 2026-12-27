export type Subscription = {
  plan: 'free' | 'premium';
  billingCycle: 'monthly' | 'yearly' | null;
  status: 'active' | 'pending' | 'cancelled' | 'expired';
  provider: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

export type Usage = {
  date: string;
  count: number;
  limit: number | null;
  remaining: number | null;
  unlimited: boolean;
  resetsAt: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  city: string | null;
  suburb: string | null;
  avatarColor: string;
  role: 'super_admin' | 'admin' | 'moderator' | null;
  createdAt: string;
  subscription: Subscription;
  usage: Usage;
};

export type Category = {
  id?: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  listingCount?: number;
  /** Up to 3 closest stores in this category for the chosen town. */
  topStores?: { name: string; slug: string; city: string; distanceKm: number | null }[];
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
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  priceRange: number;
  verified: boolean;
  isDemo: boolean;
  featured: boolean;
  coverImage: string | null;
  logoUrl: string | null;
  lat?: number | null;
  lng?: number | null;
  ratingAvg?: number | null;
  ratingCount?: number;
  distanceKm?: number | null;
  isOpenNow?: boolean | null;
  bestDiscountCents?: number | null;
  createdAt?: string;
  savedAt?: string;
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

export type SearchSuggestion = {
  type: 'search' | 'category';
  label: string;
  q?: string;
  location?: string | null;
  categorySlug?: string;
};

export type MapPoint = {
  id: string;
  name: string;
  slug: string;
  lat: number;
  lng: number;
  category: string;
  color: string;
  isDemo: boolean;
};

export type SearchResponse = {
  results: BusinessCard[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  intent: SearchIntent | null;
  mapPoints: MapPoint[];
  suggestions: SearchSuggestion[];
  appliedCategory: string | null;
  appliedLocation: string | null;
  /** Set when the chosen town has no listings for the current view, so real stores from closer or wider areas are shown. */
  nearbyFallback?: { town: string; radiusKm: number | null; categoryName?: string | null; scope?: 'nearby' | 'province' | 'country'; province?: string | null; closest?: { distanceKm: number; town: string } | null } | null;
  searchId?: string | null;
  usage?: Usage;
  context?: { lat: number | null; lng: number | null; radiusKm: number | null; location?: string | null };
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  ownerResponse: string | null;
  ownerResponseAt: string | null;
  isExample: boolean;
  createdAt: string;
  author: { name: string; color: string };
};

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  business: { name: string; slug: string };
};

export type BusinessDetail = {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string | null;
  province: string;
  city: string;
  suburb: string | null;
  postalCode: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  instagram: string | null;
  facebook: string | null;
  whatsapp: string | null;
  logoUrl: string | null;
  coverImage: string | null;
  priceRange: number;
  verified: boolean;
  isDemo: boolean;
  featured: boolean;
  status: string;
  rejectionReason: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  autoCollected: boolean;
  lastSyncedAt: string | null;
  category: { slug: string; name: string; icon: string; color: string };
  ownerName: string | null;
  isOwner: boolean;
  hasOwner: boolean;
  pendingClaim: boolean;
  isOpenNow: boolean | null;
  rating: { average: number | null; count: number; isExample: boolean };
  hours: { dayOfWeek: number; openTime: string | null; closeTime: string | null; closed: boolean }[];
  images: { id: string; url: string; alt: string | null }[];
  services: { id: string; name: string; description: string | null }[];
  products: {
    id: string;
    name: string;
    description: string | null;
    priceCents: number | null;
    discountPriceCents: number | null;
    imageUrl: string | null;
    sourceUrl: string | null;
    imageIllustrative: boolean;
    autoCollected: boolean;
    lastCheckedAt: string | null;
  }[];
  reviews: Review[];
  similar: BusinessCard[];
  favourited: boolean;
};

export type RequestSummary = {
  id: string;
  title: string;
  description: string;
  city: string;
  suburb: string | null;
  status: 'open' | 'answered' | 'resolved' | 'closed';
  isExample: boolean;
  createdAt: string;
  updatedAt: string;
  author: { name: string; color: string };
  isOwner: boolean;
  category: { slug: string; name: string; icon: string; color: string } | null;
  responseCount: number;
};

export type RequestResponseItem = {
  id: string;
  body: string;
  createdAt: string;
  isExample: boolean;
  author: { name: string; color: string };
  business: { name: string | null; slug: string } | null;
  isMine: boolean;
};

export type RequestDetail = Omit<RequestSummary, 'responseCount'> & {
  canRespond: boolean;
  responses: RequestResponseItem[];
};