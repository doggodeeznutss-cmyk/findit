import type Database from 'better-sqlite3';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORY_SEEDS, findCity, findSuburb } from '../src/shared/catalog';
import { hashPassword } from './passwords';

const DAY = 86_400_000;
const MINUTE = 60_000;

function isoDaysAgo(days: number, hourOffset = 0): string {
  return new Date(Date.now() - days * DAY + hourOffset * 3_600_000).toISOString();
}

type ProductSeed = {
  name: string;
  description: string;
  /** Normal price in rand. Leave out when the price is on request. */
  price?: number;
  /** Discounted price in rand. Must be lower than price. */
  discountPrice?: number;
  /** Image under public/, shown as an illustrative photo. */
  image: string;
  /** Public page that lists the product or price. */
  sourceUrl: string;
};

type BusinessSeed = {
  name: string;
  slug: string;
  category: string;
  description: string;
  city?: string;
  suburb: string | null;
  street?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  email?: string;
  website?: string;
  /** Public page where the listing details (name, address, phone, hours) can be checked. */
  sourceUrl: string;
  sourceLabel: string;
  instagram?: string;
  facebook?: string;
  whatsapp?: string;
  priceRange: 1 | 2 | 3;
  tags: string;
  /** Opening hours from Monday to Sunday. Each entry is "HH:MM-HH:MM" or null when closed. Leave out when hours are not listed. */
  hours?: (string | null)[];
  services: string[];
  /** Products or menu items that are listed on the business's public pages. */
  products?: ProductSeed[];
  featured?: boolean;
};

// Real Benoni businesses compiled from public business websites and directories (December 2026).
// These are unclaimed listings: verified stays 0 until an owner claims the listing and an admin approves it.
// No reviews, ratings, photos or demo engagement are generated for them.
const B: BusinessSeed[] = [
  // -------------------------------------------------------------------------
  // Restaurants & Food
  // -------------------------------------------------------------------------
  {
    name: 'Fahrenheit Seafood & Grill Benoni',
    slug: 'fahrenheit-seafood-grill-benoni',
    category: 'restaurants-food',
    description:
      'Seafood and grill restaurant in Farrarmere. The menu covers seafood, steaks, grills, burgers and salads. Guests can dine in, collect a takeaway or order delivery, and tables can be booked online through Dineplan.',
    suburb: 'Farrarmere',
    street: 'Cnr Sapphire & Mercury Streets',
    postalCode: '1501',
    lat: -26.1495129,
    lng: 28.2988221,
    phone: '011 425 5765',
    email: 'benoni@fgrill.co.za',
    website: 'https://fahrenheitrestaurant.co.za/benoni',
    sourceUrl: 'https://fahrenheitrestaurant.co.za/benoni',
    sourceLabel: 'Business website',
    facebook: 'https://facebook.com/FGrillBenoni',
    instagram: 'https://instagram.com/fahrenheitbenoni/',
    priceRange: 2,
    tags: 'restaurant seafood steak grill burgers dinner lunch family food eat',
    hours: ['11:00-22:00', '11:00-22:00', '11:00-22:00', '11:00-22:00', '11:00-22:00', '11:00-22:00', '11:00-22:00'],
    services: ['Dine-in', 'Takeaway', 'Delivery', 'Table bookings'],
    products: [
      {
        name: 'Steak Monday — 400g Sirloin',
        description: 'Well-aged 400g sirloin, flame grilled, with crispy chips. Mondays all day, dine-in only.',
        price: 229,
        discountPrice: 129,
        image: '/products/steak.jpg',
        sourceUrl: 'https://fahrenheitrestaurant.co.za/specials',
      },
      {
        name: 'King Prawns (6)',
        description: 'Six king prawns in the shell, spiced and grilled in lemon butter, with your choice of starch.',
        price: 325,
        image: '/products/prawns.jpg',
        sourceUrl: 'https://fahrenheitrestaurant.co.za/benoni',
      },
      {
        name: 'Baby Lobster Tails',
        description: 'Ten baby lobster tails in the shell, lightly spiced and grilled in lemon butter. Served with rice. Availability varies.',
        image: '/products/lobster.jpg',
        sourceUrl: 'https://fahrenheitrestaurant.co.za/benoni',
      },
      {
        name: 'Kiddies Beef Burger & Chips (100g)',
        description: 'A classic beef burger and chips from the kids menu.',
        price: 75,
        image: '/products/burger.jpg',
        sourceUrl: 'https://fahrenheitrestaurant.co.za/menu',
      },
    ],
  },
  {
    name: 'Café Bellini',
    slug: 'cafe-bellini',
    category: 'restaurants-food',
    description:
      'Café and restaurant on Elston Avenue in the Western Extension. It has several dining areas, fireplaces and outdoor tables under the trees. Rustic dishes are made to order, and a cake and pastry counter serves eat-in or takeaway. The venue can also be hired for functions.',
    suburb: 'Western Extension',
    street: '204 Elston Avenue',
    postalCode: '1501',
    phone: '011 568 7465',
    email: 'info@cafebellini.co.za',
    website: 'http://cafebellini.co.za',
    sourceUrl: 'http://cafebellini.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'restaurant cafe breakfast lunch cake pastries coffee functions food',
    hours: [null, '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-16:00'],
    services: ['Dine-in', 'Cake and pastry counter', 'Takeaway', 'Function hire'],
  },
  {
    name: 'O Beirão',
    slug: 'o-beirao',
    category: 'restaurants-food',
    description:
      'Portuguese restaurant on Pretoria Road in Benoni. It serves lunch and dinner from Tuesday to Saturday, and on Sundays until mid-afternoon. Tables can be booked by phone, WhatsApp or email.',
    suburb: null,
    street: '146 Pretoria Rd',
    postalCode: '1514',
    phone: '011 749 9922',
    whatsapp: '+27797778541',
    email: 'bookings@obeirao.com',
    website: 'https://obeirao.com',
    sourceUrl: 'https://obeirao.com',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'restaurant portuguese seafood chicken dinner lunch bookings food eat',
    hours: [null, '11:00-21:00', '11:00-21:00', '11:00-21:00', '11:00-21:00', '11:00-21:00', '11:00-16:00'],
    services: ['Dine-in', 'Table bookings'],
    products: [
      {
        name: 'Beef Trinchado',
        description: 'Tender rump steak in a red wine sauce.',
        price: 89,
        image: '/products/trinchado.jpg',
        sourceUrl: 'https://obeirao.com/downloads/O-Beirao-Menu-10-2024.pdf',
      },
      {
        name: 'Caldo Verde',
        description: 'Traditional Portuguese kale and chouriço soup.',
        price: 65,
        image: '/products/caldo-verde.jpg',
        sourceUrl: 'https://obeirao.com/downloads/O-Beirao-Menu-10-2024.pdf',
      },
      {
        name: 'Prawn Rissoles (each)',
        description: 'Portuguese prawn pastry.',
        price: 22,
        image: '/products/rissoles.jpg',
        sourceUrl: 'https://obeirao.com/downloads/O-Beirao-Menu-10-2024.pdf',
      },
    ],
  },
  {
    name: 'Chalk Craft Eatery',
    slug: 'chalk-craft-eatery',
    category: 'restaurants-food',
    description:
      'Café and eatery on Lakefield Avenue with breakfast, lunch and dinner menus. It also has rooms for private events and functions, including a glass patio, and takes table bookings by WhatsApp. Custom catering is available for events.',
    suburb: 'Lakefield',
    street: '41 Lakefield Ave',
    postalCode: '1501',
    phone: '067 914 3233',
    whatsapp: '+27679143233',
    website: 'https://chalkcrafteatery.co.za',
    sourceUrl: 'https://chalkcrafteatery.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'restaurant cafe eatery curry breakfast lunch dinner function venue events catering food',
    hours: ['08:00-17:00', '08:00-23:00', '08:00-23:00', '08:00-23:00', '08:00-23:00', '08:00-23:00', '08:00-17:00'],
    services: ['Dine-in', 'Table bookings via WhatsApp', 'Function rooms', 'Custom event catering'],
  },
  {
    name: "Hennie's Benoni",
    slug: 'hennies-benoni',
    category: 'restaurants-food',
    description:
      "Grill and pub restaurant at Northmead Square. It has a food menu, a drinks menu and a children's menu, and accepts bookings every day. Trading hours are listed on its website.",
    suburb: 'Northmead',
    street: 'Shop G33, Northmead Square, Fourteenth Avenue',
    postalCode: '1501',
    phone: '064 510 8838',
    email: 'benoni@therealhennies.co.za',
    website: 'https://www.therealhennies.co.za/branches/hennies-benoni',
    sourceUrl: 'https://www.therealhennies.co.za/branches/hennies-benoni',
    sourceLabel: 'Business website',
    facebook: 'https://facebook.com/HenniesBenoni/',
    priceRange: 2,
    tags: 'restaurant grill pub steak burger dinner drinks family food eat',
    services: ['Dine-in', 'Bar', 'Bookings', "Children's menu"],
  },
  {
    name: 'Tonino Cucina Griglia',
    slug: 'tonino-cucina-griglia',
    category: 'restaurants-food',
    description:
      'Italian restaurant and deli at Benoni Country Club in Morehill. It serves pizza, pasta and grilled dishes for lunch and dinner, and takes table reservations by phone, email or through its website.',
    suburb: 'Morehill',
    street: 'Benoni Country Club, Morris Ave',
    postalCode: '1501',
    lat: -26.171912,
    lng: 28.341288,
    phone: '083 486 3642',
    email: 'reservations@toninocucina.co.za',
    website: 'https://toninocucina.co.za',
    sourceUrl: 'https://toninocucina.co.za',
    sourceLabel: 'Business website',
    facebook: 'https://facebook.com/toninocg',
    priceRange: 2,
    tags: 'restaurant italian pizza pasta grill dinner lunch bookings food eat',
    hours: ['12:00-21:00', '12:00-21:00', '12:00-21:00', '12:00-21:00', '12:00-22:00', '11:15-21:30', '11:15-17:00'],
    services: ['Dine-in', 'Deli', 'Table reservations'],
  },
  {
    name: 'Family Kitchen',
    slug: 'family-kitchen',
    category: 'restaurants-food',
    description:
      "Family restaurant and takeaway at Fairleads on Pretoria Road. It serves butcher's cuts and family recipes, with sit-down meals and takeaway. Orders can be placed by WhatsApp.",
    suburb: 'Fairleads',
    street: 'Shop 13, 509 Pretoria Road',
    postalCode: '1501',
    phone: '076 856 3878',
    whatsapp: '+27768563878',
    website: 'https://familykitchenbenoni.com',
    sourceUrl: 'https://familykitchenbenoni.com',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'restaurant family takeaway food eat meat grill dinner lunch',
    hours: ['08:00-21:00', '08:00-21:00', '08:00-21:00', '08:00-21:00', '08:00-21:00', '08:00-21:00', '08:30-16:00'],
    services: ['Dine-in', 'Takeaway', 'WhatsApp orders'],
  },

  // Nigel restaurants compiled from official business pages and public listings (December 2026).
  {
    name: 'Wimpy Nigel',
    slug: 'wimpy-nigel',
    category: 'restaurants-food',
    description:
      'Family restaurant at Sasol Nigel Auto City on Springs Road in Nigel. It serves breakfast, burgers, toasted sandwiches and coffee for dine-in, takeaway or delivery.',
    city: 'Nigel',
    suburb: null,
    street: 'Sasol Nigel Auto City, 76 Springs Road',
    postalCode: '1491',
    lat: -26.4164678,
    lng: 28.4620144,
    phone: '+27 11 814 4809',
    website: 'https://locations.wimpy.co.za/restaurants-SasolNigelAutoCity-WimpyNigel',
    sourceUrl: 'https://locations.wimpy.co.za/restaurants-SasolNigelAutoCity-WimpyNigel',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'wimpy family restaurant breakfast burgers takeaway nigel gauteng',
    hours: ['08:00-18:00', '08:00-18:00', '08:00-18:00', '08:00-18:00', '08:00-19:00', '08:00-18:00', '08:00-18:00'],
    services: ['Dine-in', 'Takeaway', 'Delivery'],
  },
  {
    name: 'Steers Sasol Nigel',
    slug: 'steers-nigel',
    category: 'restaurants-food',
    description:
      'Flame-grilled burger and chicken takeaway at Sasol Nigel on Springs Road in Nigel. It serves burgers, chips, ribs and shakes for dine-in, takeaway or delivery.',
    city: 'Nigel',
    suburb: null,
    street: 'Sasol Nigel, 25 Springs Road',
    postalCode: '1490',
    lat: -26.415588,
    lng: 28.467425,
    phone: '+27 11 739 2001',
    website: 'https://locations.steers.co.za/restaurants-SasolNigel-SteersSasolNigel',
    sourceUrl: 'https://locations.steers.co.za/restaurants-SasolNigel-SteersSasolNigel',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'steers burgers chicken ribs fast food takeaway nigel gauteng',
    hours: ['10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-20:00'],
    services: ['Dine-in', 'Takeaway', 'Delivery'],
  },
  {
    name: 'Fishaways Sasol Nigel',
    slug: 'fishaways-nigel',
    category: 'restaurants-food',
    description:
      'Seafood and fish-and-chips takeaway at Sasol Nigel on Springs Road in Nigel. It serves hake and chips, grilled fish, sushi, hot pots and platters for takeaway or delivery.',
    city: 'Nigel',
    suburb: null,
    street: 'Shop 2A, Sasol Nigel, 25 Springs Road',
    postalCode: '1491',
    lat: -26.4155962,
    lng: 28.4674277,
    phone: '+27 11 739 2001',
    website: 'https://locations.fishaways.co.za/restaurants-SasolNigel-FishawaysSasolNigel',
    sourceUrl: 'https://locations.fishaways.co.za/restaurants-SasolNigel-FishawaysSasolNigel',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'fishaways seafood fish chips sushi takeaway nigel gauteng',
    hours: ['10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-21:00', '10:00-20:00'],
    services: ['Takeaway', 'Delivery'],
  },
  {
    name: 'Picanha Grill, Guest House & Events Venue',
    slug: 'picanha-grill-nigel',
    category: 'restaurants-food',
    description:
      "Steakhouse, guest house and events venue at 50 Springs Road in Nigel. It has a restaurant, bar, coffee shop and banquet hall, plus 16 en-suite rooms, a garden and a children's playground.",
    city: 'Nigel',
    suburb: null,
    street: '50 Springs Road',
    lat: -26.4165904,
    lng: 28.4649792,
    phone: '+27 11 814 7104',
    email: 'stella@picanha.co.za',
    website: 'https://picanha.co.za/',
    sourceUrl: 'https://picanha.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'picanha steakhouse grill guest house events restaurant nigel gauteng',
    hours: ['07:00-22:00', '07:00-22:00', '07:00-22:00', '07:00-22:00', '07:00-23:00', '07:00-23:00', '07:30-22:00'],
    services: ['Dine-in', 'Bar', 'Coffee shop', 'Guest house', 'Function venue', 'Table bookings'],
  },
  {
    name: 'Bossa Nigel',
    slug: 'bossa-nigel',
    category: 'restaurants-food',
    description:
      'Family restaurant and bar at The Angelo Mall in Noycedale, Nigel. It serves breakfast, wood-fired pizzas, burgers and steaks, and has indoor and outdoor play areas for children.',
    city: 'Nigel',
    suburb: 'Noycedale',
    street: 'The Angelo Mall, Cnr Rhodes & Nigel-Springs Road',
    postalCode: '1490',
    lat: -26.4224968,
    lng: 28.4587168,
    phone: '+27 11 568 9991',
    email: 'nigel@bossa.co.za',
    website: 'https://bossa.co.za/branches/nigel',
    sourceUrl: 'https://bossa.co.za/branches/nigel',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'bossa family restaurant bar pizza steak burger nigel gauteng',
    services: ['Dine-in', 'Bar', "Children's play area", 'Table bookings'],
  },
  {
    name: "Nigel's Chicken & Meat Grill House",
    slug: 'nigels-chicken-meat-grill-house',
    category: 'restaurants-food',
    description:
      'Barbecue and grill takeaway at 10 2nd Avenue in Nigel. It serves grilled chicken and meat dishes for takeaway.',
    city: 'Nigel',
    suburb: null,
    street: '10 2nd Avenue',
    postalCode: '1490',
    lat: -26.4166394,
    lng: 28.4707204,
    phone: '+27 64 516 7282',
    sourceUrl: 'https://www.google.com/maps/place?q=place_id:ChIJT8xiZWzZlB4R5_Lo2PvQMh4',
    sourceLabel: 'Google Maps place page',
    priceRange: 2,
    tags: 'chicken meat grill barbecue takeaway nigel gauteng',
    hours: ['09:00-17:30', '09:00-17:30', '09:00-17:30', '09:00-17:30', '09:00-17:30', '09:00-14:00', null],
    services: ['Takeaway'],
  },

  // -------------------------------------------------------------------------
  // Shopping
  // -------------------------------------------------------------------------
  {
    name: 'Lakeside Mall',
    slug: 'lakeside-mall',
    category: 'shopping',
    description:
      'Regional shopping centre next to Civic Lake in Benoni, with more than 130 stores and eateries. Tenants include Shoprite, Woolworths, Pick n Pay, Dischem, Game, Clicks and Mr Price.',
    suburb: null,
    street: '18b Tom Jones St',
    postalCode: '1501',
    phone: '011 427 1801',
    website: 'http://www.lakesidemall.co.za',
    sourceUrl: 'http://www.lakesidemall.co.za',
    sourceLabel: 'Business website',
    facebook: 'https://web.facebook.com/thelakesidemall/',
    instagram: 'https://instagram.com/lakesidemallbenoni/',
    priceRange: 2,
    tags: 'mall shopping centre shops clothing groceries pharmacy stores fashion',
    services: ['More than 130 stores', 'Restaurants and eateries', 'Exhibition space'],
  },
  {
    name: 'Northmead Mall',
    slug: 'northmead-mall',
    category: 'shopping',
    description:
      'Shopping centre on 1st Street in Northmead with more than 40 stores, including clothing, footwear, home, décor and furniture shops.',
    suburb: 'Northmead',
    street: '1st Street',
    email: 'info@northmeadmall.co.za',
    website: 'https://www.northmeadmall.co.za',
    sourceUrl: 'https://www.northmeadmall.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'mall shopping centre shops clothing shoes home furniture stores',
    services: ['More than 40 stores', 'Clothing and footwear', 'Home and furniture'],
  },
  {
    name: 'Northmead Square',
    slug: 'northmead-square',
    category: 'shopping',
    description:
      'Shopping centre in Northmead with convenience stores, health and beauty shops, computer and electronics stores, fashion and sports shops, and restaurants and takeaways.',
    suburb: 'Northmead',
    street: 'Fourteenth Ave',
    postalCode: '1501',
    phone: '011 894 1904',
    website: 'https://northmeadsquare.co.za',
    sourceUrl: 'https://northmeadsquare.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'mall shopping centre shops clothing restaurants groceries electronics beauty stores',
    services: ['Convenience stores', 'Health and beauty shops', 'Computer and electronics stores', 'Fashion and sport', 'Restaurants and takeaways'],
  },
  {
    name: 'Oakfields Shopping Centre',
    slug: 'oakfields-shopping-centre',
    category: 'shopping',
    description:
      'Shopping centre on Hanekam Street in Northmead, Benoni. It has a mix of shops and services and is open seven days a week.',
    suburb: 'Northmead',
    street: '63 Hanekam St',
    postalCode: '1501',
    phone: '011 677 3992',
    email: 'Oakfields@redefine.co.za',
    website: 'https://oakfieldscentre.co.za',
    sourceUrl: 'https://oakfieldscentre.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'mall shopping centre shops stores services shopping',
    hours: ['09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-14:00', '09:00-13:00'],
    services: ['Shops and services', 'Open seven days a week'],
  },
  {
    name: 'JAM Benoni',
    slug: 'jam-benoni',
    category: 'shopping',
    description: 'Clothing store at Lakeside Mall in Benoni. JAM sells clothing for the family at low prices.',
    suburb: null,
    street: 'Shop D2, Lakeside Mall, 18b Tom Jones Street',
    postalCode: '1501',
    phone: '011 864 2895',
    email: 'benoni@jamstores.co.za',
    website: 'https://jamclothing.co.za/stores/jam-benoni-benoni',
    sourceUrl: 'https://jamclothing.co.za/stores/jam-benoni-benoni',
    sourceLabel: 'Business website',
    priceRange: 1,
    tags: 'clothing shop clothes fashion store affordable cheap family shopping',
    hours: ['09:00-18:00', '09:00-18:00', '09:00-18:00', '09:00-18:00', '09:00-18:00', '09:00-17:00', '09:00-14:00'],
    services: ['Clothing for the family', 'In-store shopping'],
  },

  // -------------------------------------------------------------------------
  // Home Services
  // -------------------------------------------------------------------------
  {
    name: 'Fox Plumbing and Maintenance',
    slug: 'fox-plumbing-and-maintenance',
    category: 'home-services',
    description:
      'Plumbing and maintenance company serving Benoni and the East Rand. Services include leak detection, Cleva Cova pipe relining and plumbing maintenance. Saturday work is by appointment.',
    suburb: null,
    phone: '084 368 1879',
    email: 'admin@foxplumbingsa.co.za',
    website: 'https://foxplumbingsa.co.za',
    sourceUrl: 'https://foxplumbingsa.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'plumber plumbing leak detection maintenance pipes benoni home services',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', null, null],
    services: ['Leak detection', 'Cleva Cova pipe relining', 'Plumbing maintenance'],
  },
  {
    name: 'Arthurs Plumbers',
    slug: 'arthurs-plumbers',
    category: 'home-services',
    description: 'Plumbing company on Dingler Street in Benoni. Call the team for plumbing work and quotations.',
    suburb: null,
    street: '10 Dingler St',
    postalCode: '1501',
    phone: '011 849 1134',
    sourceUrl: 'https://www.cylex.net.za/company/arthurs-plumbers-23732288.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'plumber plumbing drains geyser pipes benoni home services',
    services: ['Plumbing', 'Quotations by phone'],
  },
  {
    name: 'Ekurhuleni Plumbing & Civils',
    slug: 'ekurhuleni-plumbing-civils',
    category: 'home-services',
    description:
      'Plumbing and civil services company in Benoni. Services include domestic and industrial drain blockages, burst and leaking pipes, bathroom installations, and geyser repairs and installation.',
    suburb: null,
    street: '4 Curtis St',
    postalCode: '1501',
    phone: '078 800 7020',
    sourceUrl: 'https://www.cylex.net.za/company/ekurhuleni-plumbing---civils-23844363.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'plumber plumbing blocked drain burst pipes geyser bathroom benoni home services',
    services: ['Drain blockages', 'Burst and leaking pipes', 'Bathroom installations', 'Geyser repairs and installation'],
  },
  {
    name: 'Truline Plumbing',
    slug: 'truline-plumbing',
    category: 'home-services',
    description:
      'Plumbing company offering heat pumps, bathroom and kitchen renovations, geyser replacement, routine maintenance and servicing, and inspections.',
    suburb: null,
    street: '11 Komga Road',
    postalCode: '1505',
    phone: '074 874 6122',
    sourceUrl: 'https://www.cylex.net.za/company/truline-plumbing-23698260.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'plumber plumbing geyser heat pump bathroom kitchen renovations benoni home services',
    services: ['Heat pumps', 'Bathroom and kitchen renovations', 'Geyser replacement', 'Maintenance, servicing and inspections'],
  },
  {
    name: 'LBT Plumbing',
    slug: 'lbt-plumbing',
    category: 'home-services',
    description:
      'Plumbing company in Actonville, Benoni. It states that it is open 24 hours a day, seven days a week.',
    suburb: 'Actonville',
    phone: '068 136 5615',
    whatsapp: '+27681365615',
    sourceUrl: 'https://www.snupit.co.za/benoni/benoni-ah/lbt-plumbing-and-electrical-maintenance/487972',
    sourceLabel: 'Snupit listing',
    priceRange: 1,
    tags: 'plumber plumbing emergency 24 hours drains actonville benoni home services',
    hours: ['00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59', '00:00-23:59'],
    services: ['Plumbing', 'Open 24 hours, 7 days a week'],
  },
  {
    name: 'Volt Current Electrical',
    slug: 'volt-current-electrical',
    category: 'home-services',
    description:
      'Electrical contractor in Morehill, Benoni. It is listed as an ECA(SA) member and can issue an electrical Certificate of Compliance (CoC).',
    suburb: 'Morehill',
    street: '27 Golden Dr',
    postalCode: '1501',
    phone: '083 423 9377',
    sourceUrl: 'https://electrician.org.za/electricians/gauteng/benoni/volt-current-electrical-pty-ltd',
    sourceLabel: 'Electrician.org.za listing',
    priceRange: 2,
    tags: 'electrician electrical coc compliance certificate contractor benoni home services',
    services: ['Electrical contracting', 'Electrical Certificate of Compliance (CoC)'],
  },
  {
    name: 'LiveWide',
    slug: 'livewide',
    category: 'home-services',
    description: 'Electrical and generator services company in Benoni. It provides electrical and generator solutions for customers.',
    suburb: null,
    street: '78 Seventh Road',
    postalCode: '1501',
    phone: '010 449 7304',
    sourceUrl: 'https://www.cylex.net.za/company/livewide-23794424.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'electrician electrical generator power contractor benoni home services',
    services: ['Electrical services', 'Generator solutions'],
  },

  // -------------------------------------------------------------------------
  // Repairs
  // -------------------------------------------------------------------------
  {
    name: 'Techy Lakefield, Benoni',
    slug: 'techy-lakefield-benoni',
    category: 'repairs',
    description:
      'Phone and computer repair shop on Lakefield Avenue in Benoni. The team repairs iPhone, Samsung and Google Pixel phones, iPads and other tablets, MacBooks, Windows laptops, and PlayStation, Xbox and Nintendo Switch consoles. It also buys back devices.',
    suburb: 'Lakefield',
    street: '106 Lakefield Ave',
    postalCode: '1501',
    phone: '+27 11 568 2568',
    website: 'https://techycompany.com/locations/techy-lakefield-sa',
    sourceUrl: 'https://techycompany.com/locations/techy-lakefield-sa',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'phone repair laptop computer tablet iphone samsung macbook console playstation xbox screen battery benoni repairs',
    hours: ['08:30-17:30', '08:30-17:30', '08:30-17:30', '08:30-17:30', '08:30-17:30', '09:00-17:00', '10:00-15:00'],
    services: ['Phone repairs (iPhone, Samsung, Google Pixel)', 'Tablet repairs', 'MacBook and Windows laptop repairs', 'Console repairs', 'Device buy-backs'],
  },
  {
    name: 'CellTech ZA',
    slug: 'celltech-za',
    category: 'repairs',
    description:
      'Repair shop in Farrarmere for iPhone, Samsung, Huawei, iPad, MacBook and Apple Watch devices. It offers screen, battery and board-level repairs, free diagnostics, a warranty on repairs and device sales.',
    suburb: 'Farrarmere',
    street: '2 Mariner Avenue',
    phone: '065 930 2182',
    email: 'info@celltechza.co.za',
    website: 'https://www.celltechza.co.za',
    sourceUrl: 'https://www.celltechza.co.za',
    sourceLabel: 'Business website',
    instagram: 'https://instagram.com/celltechza/',
    facebook: 'https://facebook.com/CellTechza/',
    priceRange: 2,
    tags: 'phone repair iphone samsung huawei ipad macbook apple watch screen battery benoni repairs',
    services: ['Screen repairs', 'Battery replacements', 'Board-level repairs', 'Free diagnostics', 'Device sales'],
    products: [
      {
        name: 'iPhone 13 Pro Max',
        description: 'Certified pre-owned smartphone. Graded, tested and backed by a warranty (see the shop page).',
        price: 13799,
        discountPrice: 10500,
        image: '/products/iphone-13-pro-max.jpg',
        sourceUrl: 'https://celltechza.co.za/product/13-pro-max/',
      },
      {
        name: 'iPhone 12 Pro',
        description: 'Certified pre-owned smartphone. Graded, tested and backed by a warranty (see the shop page).',
        price: 11999,
        discountPrice: 6999,
        image: '/products/iphone-12-pro.jpg',
        sourceUrl: 'https://celltechza.co.za/product/iphone-12-pro/',
      },
      {
        name: 'iPhone 12',
        description: 'Certified pre-owned smartphone. Graded, tested and backed by a warranty (see the shop page).',
        price: 6999,
        discountPrice: 4499,
        image: '/products/iphone-12.jpg',
        sourceUrl: 'https://celltechza.co.za/product/iphone-12/',
      },
      {
        name: 'iPhone 11',
        description: 'Certified pre-owned smartphone. Graded, tested and backed by a warranty (see the shop page).',
        price: 4999,
        discountPrice: 3499,
        image: '/products/iphone-11.jpg',
        sourceUrl: 'https://celltechza.co.za/product/iphone-11/',
      },
    ],
  },
  {
    name: 'Diaspo Networks Laptops & Computers Repair Centre',
    slug: 'diaspo-networks',
    category: 'repairs',
    description: 'Computer and laptop repair centre on the corner of Elston and Bunyan Street in Benoni.',
    suburb: null,
    street: 'Corner Elston & 100 Bunyan St',
    postalCode: '1501',
    lat: -26.1885352,
    lng: 28.3135737,
    phone: '+27 11 422 5811',
    website: 'http://diasponetworks.co.za/',
    sourceUrl: 'http://diasponetworks.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'laptop repairs computer repair pc shop electronics benoni repairs',
    hours: ['08:30-16:30', '08:30-16:00', '08:30-16:30', '08:30-16:30', '08:30-16:30', '09:00-14:00', null],
    services: ['Laptop repairs', 'Computer repairs'],
  },
  {
    name: 'Gemsys Computers',
    slug: 'gemsys-computers',
    category: 'repairs',
    description:
      'IT support and computer repair company in Farrarmere, Benoni. Services include computer and laptop repairs, software supply and installation, hardware upgrades, and on-site IT support for homes and businesses.',
    suburb: 'Farrarmere',
    street: 'Gould Street',
    phone: '+27 11 849 5353',
    email: 'contact@gemsys.co.za',
    website: 'https://gemsys.co.za',
    sourceUrl: 'https://gemsys.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'computer repair laptop repair it support software upgrades hardware benoni repairs',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', null, null],
    services: ['Computer repair and service', 'Laptop repair and upgrades', 'Software supply and installation', 'Hardware and upgrades', 'On-site IT support'],
  },
  {
    name: 'Superior Cell and Sound',
    slug: 'superior-cell-and-sound',
    category: 'repairs',
    description:
      'Shop and repair centre on Pretoria Road in Benoni. It repairs cellphones, tablets, laptops and plasma TVs, and sells new and second-hand phones, tablets and accessories.',
    suburb: 'Rynfield',
    street: '216 Pretoria Road',
    postalCode: '1514',
    phone: '+27 11 968 0103',
    website: 'https://thesuperiorsolution.com/',
    sourceUrl: 'https://thesuperiorsolution.com/',
    sourceLabel: 'Business website',
    facebook: 'https://facebook.com/pages/Superior-Cell-Sound/659454797553362',
    priceRange: 1,
    tags: 'phone repair cellphone tablet laptop tv repairs shop second hand accessories benoni repairs',
    services: ['Cellphone repairs', 'Tablet and laptop repairs', 'Plasma TV repairs', 'New and second-hand device sales', 'Accessories'],
  },
  {
    name: "Bergen's Appliance Repairs",
    slug: 'bergens-appliance-repairs',
    category: 'repairs',
    description:
      'Appliance repair company in Northmead, Benoni. It repairs household appliances from brands such as AEG, Bosch, Defy, Gaggenau and Indesit. Faulty appliances are collected, assessed and quoted before repair.',
    suburb: 'Northmead',
    street: '5 1st Street',
    postalCode: '1501',
    phone: '011 894 1842',
    website: 'https://bergens.co.za/branches/benoni',
    sourceUrl: 'https://bergens.co.za/branches/benoni',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'appliance repair fridge washing machine dishwasher stove oven microwave defy bosch benoni repairs',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '09:00-13:00', null],
    services: ['Appliance repairs', 'Collection and assessment', 'Repair quotes'],
  },
  {
    name: 'Matrix Warehouse Benoni',
    slug: 'matrix-warehouse-benoni',
    category: 'repairs',
    description:
      'Computer store and repair service in Benoni. It sells computers and related products and offers computer repairs and support.',
    suburb: null,
    street: 'No. 1 6th Ave, Off Snake Road',
    postalCode: '1501',
    lat: -26.173516,
    lng: 28.331064,
    phone: '+27 11 849 9249',
    website: 'https://matrixwarehouse.co.za/',
    sourceUrl: 'https://matrixwarehouse.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'computer shop store laptop repair computers sales benoni repairs',
    services: ['Computer sales', 'Computer repairs', 'Computer support'],
  },

  // -------------------------------------------------------------------------
  // Education & Tutors
  // -------------------------------------------------------------------------
  {
    name: 'Master Maths Benoni',
    slug: 'master-maths-benoni',
    category: 'education-tutors',
    description:
      'Maths tuition centre in Northmead, Benoni. It provides extra maths lessons for Grades 4 to 12 with trained tutors, and also offers Cambridge IGCSE maths tuition.',
    suburb: 'Northmead',
    street: 'The Falls Centre, 1st Floor, Cnr Great North Rd & Webb St',
    phone: '011 849 0660',
    whatsapp: '+27607930842',
    website: 'https://www.mastermaths.co.za/tuition-centre/benoni',
    sourceUrl: 'https://www.mastermaths.co.za/tuition-centre/benoni',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'maths mathematics tutor tutors tutoring tuition lessons school exam benoni education',
    services: ['Grade 4 to 12 maths tuition', 'Cambridge IGCSE maths', 'Exam preparation'],
  },
  {
    name: 'Ashbury College',
    slug: 'ashbury-college',
    category: 'education-tutors',
    description:
      'Independent, co-educational Christian school in Fairleads, Benoni. It offers the CAPS curriculum from pre-Grade R through to Grade 12 in small classes.',
    suburb: 'Fairleads',
    street: '69 Von Broembsen Road',
    postalCode: '1501',
    phone: '010 035 0946',
    email: 'chane.nel@ashburycollege.co.za',
    website: 'https://www.ashburycollege.co.za/',
    sourceUrl: 'https://www.ashburycollege.co.za/',
    sourceLabel: 'Business website',
    priceRange: 3,
    tags: 'school college private school education high school primary school benoni',
    services: ['Pre-Grade R to Grade 12', 'CAPS curriculum', 'Small classes'],
  },
  {
    name: 'Starr Student Tutor Centre',
    slug: 'starr-student-tutor-centre',
    category: 'education-tutors',
    description:
      'Home-schooling and distance-education tutor centre in Airfield, Benoni. It offers extra lessons and support for CAPS, IEB and Cambridge curricula.',
    suburb: 'Airfield',
    street: '3 Warwick Street',
    postalCode: '1500',
    phone: '083 448 3301',
    email: 'admissions@starrstudent.co.za',
    website: 'https://starrstudent.co.za/',
    sourceUrl: 'https://starrstudent.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'tutor tutor centre homeschooling extra lessons school benoni education',
    services: ['Home-schooling support', 'Extra lessons', 'CAPS, IEB and Cambridge curricula'],
  },
  {
    name: 'Tailored Tutoring',
    slug: 'tailored-tutoring',
    category: 'education-tutors',
    description:
      'Tutoring centre in Benoni offering the British curriculum, Impaq (CAPS) and GED preparation and examinations.',
    suburb: 'Slaterville',
    street: '7 Sports Road',
    postalCode: '1501',
    phone: '082 405 0198',
    email: 'enquiries@tailoredtutoring.co.za',
    website: 'https://tailoredtutoring.org.za',
    sourceUrl: 'https://tailoredtutoring.org.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'tutor tutoring lessons school benoni education ged impaq british curriculum',
    hours: ['08:00-13:45', '08:00-13:45', '08:00-13:45', '08:00-13:45', '08:00-13:45', null, null],
    services: ['British curriculum', 'Impaq (CAPS)', 'GED preparation'],
  },
  {
    name: 'Ekurhuleni East TVET College - Benoni Campus',
    slug: 'ekurhuleni-east-tvet-benoni-campus',
    category: 'education-tutors',
    description:
      'TVET college campus in central Benoni. It offers business studies programmes and artisan development programmes in engineering from N1 to N3.',
    suburb: null,
    street: "50 O'Reilly Merry Street",
    postalCode: '1500',
    phone: '011 730 6600',
    website: 'https://eec.edu.za/benoni-campus',
    sourceUrl: 'https://eec.edu.za/benoni-campus',
    sourceLabel: 'Business website',
    priceRange: 1,
    tags: 'college tvet education business studies engineering artisan course courses benoni',
    services: ['Business studies', 'Engineering artisan development (N1 to N3)', 'NC(V) programmes'],
  },
  {
    name: 'Blacken College - Benoni Branch',
    slug: 'blacken-college-benoni',
    category: 'education-tutors',
    description:
      'Artisan skills development college with a branch in Benoni. It offers training in boilermaking, welding, plumbing, security and electrical engineering.',
    suburb: null,
    street: '60 Harpur Avenue',
    phone: '011 420 1230',
    email: 'info@blackencollege.co.za',
    website: 'https://blackencollege.co.za/',
    sourceUrl: 'https://blackencollege.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'college training artisan skills welding boilermaking plumbing electrical engineering course benoni education',
    hours: ['08:30-16:00', '08:30-16:00', '08:30-16:00', '08:30-16:00', '08:30-16:00', null, null],
    services: ['Boilermaking', 'Welding', 'Plumbing', 'Security training', 'Electrical engineering'],
  },

  // -------------------------------------------------------------------------
  // Health & Wellness
  // -------------------------------------------------------------------------
  {
    name: 'Prime Care Dental Benoni',
    slug: 'prime-care-dental-benoni',
    category: 'health-wellness',
    description:
      'Family dental practice in the Wellness Centre on Victoria Avenue, Benoni. Services include check-ups, cleaning, fillings and dental care for children and nervous patients. The practice is open on Saturday mornings.',
    suburb: null,
    street: 'Wellness Centre, 144 Victoria Avenue',
    phone: '071 091 6779',
    whatsapp: '+27710916779',
    website: 'https://www.primecaredentalbenoni.co.za/',
    sourceUrl: 'https://www.primecaredentalbenoni.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'dentist dental check-up cleaning fillings teeth clinic benoni health',
    hours: ['09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-13:00', null],
    services: ['Dental check-ups and cleaning', 'Fillings', "Children's dentistry", 'WhatsApp bookings'],
  },
  {
    name: 'Solomon & Long Physiotherapists',
    slug: 'solomon-long-physiotherapists',
    category: 'health-wellness',
    description:
      'Physiotherapy practice in Northmead, Benoni, with more than 25 years in practice. It treats orthopaedic, neuromuscular, sports, respiratory and neurological conditions, and offers home visits on request.',
    suburb: 'Northmead',
    street: '6, 8th Avenue',
    phone: '011 849 3721',
    email: 'info@sollongphysio.co.za',
    website: 'https://sollongphysio.co.za/',
    sourceUrl: 'https://sollongphysio.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'physio physiotherapy physiotherapist sports injuries rehabilitation clinic benoni health',
    hours: ['08:00-17:45', '08:00-17:45', '08:00-17:45', '08:00-17:45', '08:00-17:00', null, null],
    services: ['Physiotherapy', 'Sports injury treatment', 'Rehabilitation', 'Home visits on request'],
  },
  {
    name: 'Benoni Health Centre',
    slug: 'benoni-health-centre',
    category: 'health-wellness',
    description:
      'Walk-in medical centre on Harpur Avenue, Benoni. It offers GP services, dental care, physiotherapy, X-rays, blood tests and other healthcare services under one roof. No appointment is needed for walk-ins.',
    suburb: null,
    street: '54 Harpur Ave',
    postalCode: '1501',
    phone: '011 845 3564',
    whatsapp: '+27844759293',
    email: 'benonihealth@gmail.com',
    website: 'https://benonihealth.co.za/',
    sourceUrl: 'https://benonihealth.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'clinic doctor gp medical walk in x-ray blood tests dentist physio benoni health',
    services: ['GP services', 'Dental care', 'Physiotherapy', 'X-rays and blood tests', 'Walk-in appointments'],
  },
  {
    name: 'Crystal Park Dental',
    slug: 'crystal-park-dental',
    category: 'health-wellness',
    description:
      'Family dental practice in Crystal Park, Benoni, established in 1999. The principal dentist is Dr Bhupesh Bhika. The practice uses digital X-rays and an intra-oral camera.',
    suburb: 'Crystal Park',
    street: '25 Concorde Crescent',
    phone: '011 968 1378',
    email: 'dentist25@gmail.com',
    website: 'https://www.benonidentist.co.za/',
    sourceUrl: 'https://www.benonidentist.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'dentist dental teeth check-up fillings x-rays clinic benoni health',
    services: ['General dentistry', 'Digital X-rays', 'Intra-oral camera'],
  },
  {
    name: 'FLEX Fitness Studio',
    slug: 'flex-fitness-studio',
    category: 'health-wellness',
    description:
      'Fitness studio in Rynfield, Benoni. It offers Pilates, barre, HIIT, stretch, rebounding and fitboxing classes for all levels, as group, private or semi-private sessions.',
    suburb: 'Rynfield',
    street: '1 Goodman Street',
    phone: '079 878 0851',
    email: 'fitnessstudioflex@gmail.com',
    website: 'https://www.flexstudio.co.za/',
    sourceUrl: 'https://www.flexstudio.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'gym fitness pilates barre hiit stretch classes studio benoni health wellness',
    services: ['Pilates', 'Barre', 'HIIT and fitboxing', 'Stretch and rebounding', 'Group, private and semi-private sessions'],
  },
  {
    name: 'Planet Fitness Benoni Lakefield',
    slug: 'planet-fitness-benoni-lakefield',
    category: 'health-wellness',
    description:
      'Planet Fitness gym at the corner of Main Road and Windermere Drive in Lakefield, Benoni. Membership options are listed on the Planet Fitness website.',
    suburb: 'Lakefield',
    street: 'Cnr Main Road and Windermere Dr',
    phone: '011 918 7424',
    email: 'cgm.benoni@planetfitness.co.za',
    website: 'https://www.planetfitness.co.za/gyms/benoni-lakefield',
    sourceUrl: 'https://www.planetfitness.co.za/gyms/benoni-lakefield',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'gym fitness training memberships benoni health wellness exercise',
    services: ['Gym access', 'Memberships'],
  },
  {
    name: 'Lukonga Physiotherapy',
    slug: 'lukonga-physiotherapy',
    category: 'health-wellness',
    description:
      'Physiotherapy practice at the corner of Wooton Avenue and Harrison Street in Benoni. It provides rehabilitation, sports injury treatment and mobility recovery.',
    suburb: null,
    street: '121 Wooton Avenue, Cnr Harrison Street',
    phone: '011 845 7027',
    email: 'info@lukongatherapy.co.za',
    website: 'https://lukongatherapy.co.za/',
    sourceUrl: 'https://lukongatherapy.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'physio physiotherapy physiotherapist rehabilitation sports injuries clinic benoni health',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-12:00', null],
    services: ['Physiotherapy', 'Rehabilitation', 'Sports injury treatment'],
  },

  // -------------------------------------------------------------------------
  // Beauty & Hair
  // -------------------------------------------------------------------------
  {
    name: 'Sorbet Salon Farrarmere',
    slug: 'sorbet-salon-farrarmere',
    category: 'beauty-hair',
    description:
      'Beauty salon at The Square at Farrarmere. Its menu includes manicures and pedicures, massages, threading, tinting and waxing, nail enhancements and lash extensions.',
    suburb: 'Farrarmere',
    street: 'Shop 42, The Square at Farrarmere',
    postalCode: '1501',
    lat: -26.162259,
    lng: 28.304118,
    phone: '061 068 9245',
    sourceUrl: 'https://stores.salonssorbet.co.za/gauteng/johannesburg/the-square-at-farrarmere-shop-42',
    sourceLabel: 'Official Sorbet Salon page',
    priceRange: 2,
    tags: 'beauty salon nails lashes waxing threading massage manicure pedicure benoni',
    services: ['Manicures and pedicures', 'Massage', 'Threading, tinting and waxing', 'Acrylic and gel nails', 'Lash extensions'],
  },
  {
    name: 'Sorbet Hairbar Farrarmere',
    slug: 'sorbet-hairbar-farrarmere',
    category: 'beauty-hair',
    description:
      'Hair salon at The Square at Farrarmere offering cuts, colour, blowouts, manicures and pedicures.',
    suburb: 'Farrarmere',
    street: 'Shop 40, The Square at Farrarmere',
    postalCode: '1501',
    phone: '076 084 9202',
    sourceUrl: 'https://stores.sorbetdrybar.co.za/gauteng/johannesburg/the-square-at-farrarmere-shop-40',
    sourceLabel: 'Official Sorbet Hairbar page',
    priceRange: 2,
    tags: 'hair salon haircut haircuts hairdresser colour blowdry blowout beauty nails benoni',
    services: ['Haircuts', 'Colour', 'Blowouts', 'Manicures and pedicures'],
  },
  {
    name: 'ShowUp Beauty & Studio',
    slug: 'showup-beauty-studio',
    category: 'beauty-hair',
    description:
      'Beauty and wellness salon in Crystal Park, Benoni. It offers nail artistry, hair styling, wig installs, skincare, waxing, and makeup for bridal or everyday looks.',
    suburb: 'Crystal Park',
    street: '23 Romsley Rd',
    postalCode: '1500',
    phone: '075 407 1774',
    sourceUrl: 'https://www.cylex.net.za/company/showup-beauty---studio-23886542.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'beauty salon nails hair styling wigs skincare waxing makeup bridal benoni',
    services: ['Nail artistry', 'Hair styling', 'Wig installs', 'Skincare and waxing', 'Bridal and everyday makeup'],
  },
  {
    name: 'Serran-Dippati Health & Beauty SPA',
    slug: 'serran-dippati-health-beauty-spa',
    category: 'beauty-hair',
    description: 'Health and beauty day spa on Dingler Street in Benoni. It offers spa and beauty treatments.',
    suburb: null,
    street: '8 Dingler Street',
    postalCode: '1514',
    lat: -26.15802,
    lng: 28.3227,
    phone: '011 849 3060',
    sourceUrl: 'https://www.cylex.net.za/company/serran-dippati-health---beauty-spa-20084144.html',
    sourceLabel: 'Cylex listing',
    priceRange: 3,
    tags: 'spa beauty salon massage facial treatments benoni health wellness',
    services: ['Day spa', 'Beauty treatments'],
  },
  {
    name: 'Beautywithin',
    slug: 'beautywithin',
    category: 'beauty-hair',
    description:
      'Beauty salon in Rynfield, Benoni, offering facials, manicures, pedicures, massage and spa treatments.',
    suburb: 'Rynfield',
    street: '44 Aerodrome Drive',
    postalCode: '1511',
    lat: -26.16374,
    lng: 28.31175,
    phone: '011 849 4478',
    sourceUrl: 'https://www.cylex.net.za/company/beautywithin-17523841.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'beauty salon spa facials manicure pedicure massage benoni',
    services: ['Facials', 'Manicures and pedicures', 'Massage', 'Spa treatments'],
  },
  {
    name: 'Lotus Beauty Salon',
    slug: 'lotus-beauty-salon',
    category: 'beauty-hair',
    description: 'Beauty and hair salon on Singh Street in Benoni. It offers beauty and hair services.',
    suburb: null,
    street: '813B Singh Street',
    postalCode: '1501',
    lat: -26.21068,
    lng: 28.30148,
    phone: '011 420 1809',
    sourceUrl: 'https://www.cylex.net.za/company/lotus-beauty-salon-23466659.html',
    sourceLabel: 'Cylex listing',
    priceRange: 1,
    tags: 'beauty salon hair hair salon nails beauty affordable benoni',
    services: ['Beauty treatments', 'Hair services'],
  },

  // -------------------------------------------------------------------------
  // Automotive
  // -------------------------------------------------------------------------
  {
    name: 'CARtime Benoni',
    slug: 'cartime-benoni-branch',
    category: 'automotive',
    description:
      'Car service and repair workshop at Alpine Industrial Park on Pretoria Road in Fairleads, Benoni. It offers vehicle servicing and repairs, and bookings can be made by phone or email.',
    suburb: 'Fairleads',
    street: 'Unit 5, Alpine Industrial Park, 507 Pretoria Road',
    phone: '010 006 6213',
    email: 'benoni@cartime.co.za',
    website: 'https://cartime.co.za/find-a-branch/benoni-branch',
    sourceUrl: 'https://cartime.co.za/find-a-branch/benoni-branch',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'car service mechanic vehicle repairs workshop benoni automotive servicing',
    hours: ['07:30-17:30', '07:30-17:30', '07:30-17:30', '07:30-17:30', '07:30-17:30', '08:00-13:00', null],
    services: ['Car servicing', 'Vehicle repairs', 'Bookings by phone or email'],
  },
  {
    name: 'Car Service City Benoni',
    slug: 'car-service-city-benoni',
    category: 'automotive',
    description:
      'Car service and repair workshop on Victoria Avenue in Benoni. It offers vehicle servicing and repairs for cars that are not covered by a motor plan.',
    suburb: null,
    street: '21 Victoria Ave',
    postalCode: '1501',
    lat: -26.1906321,
    lng: 28.3051277,
    phone: '011 314 9413',
    sourceUrl: 'https://www.cylex.net.za/company/car-service-city-23658040.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'car service mechanic vehicle repairs workshop benoni automotive servicing',
    services: ['Car servicing', 'Vehicle repairs'],
  },
  {
    name: 'On Point Motor Mechanics',
    slug: 'on-point-motor-mechanics',
    category: 'automotive',
    description: 'Motor mechanic workshop on Elston Avenue in Benoni. Call the workshop for vehicle repairs and servicing.',
    suburb: null,
    street: '50 Elston Ave',
    postalCode: '1501',
    lat: -26.1892604,
    lng: 28.3120978,
    phone: '011 420 0900',
    sourceUrl: 'https://www.cylex.net.za/company/on-point-motor-mechanics-23818243.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'mechanic car service vehicle repairs workshop benoni automotive',
    services: ['Vehicle repairs', 'Servicing'],
  },
  {
    name: 'TMC Auto Repairs & Service',
    slug: 'tmc-auto-repairs-service',
    category: 'automotive',
    description:
      'Auto repair shop on Lake Avenue in Benoni. Services include mechanical repairs, vehicle repairs and gearbox repairs.',
    suburb: null,
    street: '65 Lake Avenue',
    postalCode: '1500',
    lat: -26.1793348,
    lng: 28.2868647,
    phone: '060 613 2838',
    sourceUrl: 'https://www.cylex.net.za/company/tmc-auto-repairs---service-23776920.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'mechanic car repair vehicle gearbox repairs workshop benoni automotive',
    services: ['Mechanical repairs', 'Vehicle repairs', 'Gearbox repairs'],
  },
  {
    name: 'Protec Auto',
    slug: 'protec-auto',
    category: 'automotive',
    description:
      'Automotive workshop on Great North Road in Brentwood Park, Benoni. Services include engine repairs, suspension repairs, clutch and gearbox repairs, and auto electrical work.',
    suburb: 'Brentwood Park',
    street: '28 Great North Rd',
    postalCode: '1505',
    lat: -26.1460843,
    lng: 28.2978715,
    phone: '011 973 2906',
    sourceUrl: 'https://www.cylex.net.za/company/protec-auto-17615732.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'mechanic auto electrical engine suspension clutch gearbox repairs workshop benoni automotive',
    services: ['Engine repairs', 'Suspension repairs', 'Clutch and gearbox repairs', 'Auto electrical work'],
  },
  {
    name: 'Lake Avenue Panelbeaters & Spraypainters',
    slug: 'lake-avenue-panelbeaters',
    category: 'automotive',
    description: 'Panel beating and spray painting business on Lake Avenue in Benoni. It handles car body repairs.',
    suburb: null,
    street: '31 Lake Ave',
    postalCode: '1501',
    lat: -26.1909199,
    lng: 28.32314,
    phone: '011 421 5520',
    sourceUrl: 'https://www.cylex.net.za/company/lake-avenue-panelbeaters---spraypainters-17443440.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'panelbeater panel beating spray painting car body repairs benoni automotive',
    services: ['Panel beating', 'Spray painting', 'Car body repairs'],
  },

  // -------------------------------------------------------------------------
  // Entertainment
  // -------------------------------------------------------------------------
  {
    name: 'Benoni Monkey & Bird Park',
    slug: 'benoni-monkey-bird-park',
    category: 'entertainment',
    description:
      "Animal park in Rynfield, Benoni, with monkeys and birds. It has a tea garden, braai areas and venues for children's parties. Braai spots must be booked in advance by WhatsApp.",
    suburb: 'Rynfield',
    street: 'Corner Swallow & Barbet Road',
    phone: '082 787 3932',
    whatsapp: '072 126 1829',
    email: 'monkeybirdpark@gmail.com',
    sourceUrl: 'https://benonipark-cmzypati.manus.space/',
    sourceLabel: 'Official park website',
    priceRange: 2,
    tags: 'animal park family fun kids party tea garden braai things to do benoni entertainment',
    hours: ['09:00-16:30', '09:00-16:30', '09:00-16:30', '09:00-16:30', '09:00-16:30', '09:00-16:30', '09:00-16:30'],
    services: ['Animal park', 'Tea garden', 'Braai bookings', "Children's parties"],
  },
  {
    name: 'Timeline Airsoft & Laser Tag',
    slug: 'timeline-airsoft-laser-tag',
    category: 'entertainment',
    description:
      'Airsoft and laser tag field on Benoni Road in Jatniel. It offers laser tag, airsoft and open game sessions, with bookings available on its website.',
    suburb: 'Jatniel',
    street: 'Unit 1, No. 28 Benoni Road, Cnr Benoni Road and Estate Road',
    phone: '011 967 1168',
    website: 'https://tascenter.co.za/',
    sourceUrl: 'https://tascenter.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'laser tag airsoft gaming game family fun things to do benoni entertainment',
    hours: [null, null, null, '09:00-16:00', '09:00-16:00', '09:00-16:00', '09:00-16:00'],
    services: ['Laser tag', 'Airsoft', 'Open game sessions', 'Group bookings'],
  },
  {
    name: 'The Lake Club Benoni',
    slug: 'the-lake-club-benoni',
    category: 'entertainment',
    description:
      'Golf club in Benoni with a golf shop, restaurant, bowling, squash and event venue facilities.',
    suburb: null,
    street: 'Cnr Edward & Divot St',
    postalCode: '1501',
    lat: -26.1834257,
    lng: 28.297859,
    phone: '011 421 1341',
    website: 'http://lakeclub.co.za/',
    sourceUrl: 'http://lakeclub.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'golf club restaurant bowling squash event venue benoni entertainment things to do',
    services: ['Golf', 'Golf shop', 'Restaurant', 'Bowling', 'Squash', 'Event venue'],
  },
  {
    name: 'Walks & Waggles',
    slug: 'walks-and-waggles',
    category: 'entertainment',
    description:
      'Off-leash dog park in Benoni with a safe space for dogs to run and socialise, a doggy dam and a doggy wash. The park is open every day.',
    suburb: 'Benoni AH',
    street: 'Elm Road, opposite Ripple Creek Nursery',
    postalCode: '1513',
    phone: '074 101 7501',
    website: 'https://walksandwaggles.co.za/',
    sourceUrl: 'https://walksandwaggles.co.za/',
    sourceLabel: 'Business website',
    priceRange: 1,
    tags: 'dog park dogs off leash pet family fun things to do benoni entertainment',
    hours: ['09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00'],
    services: ['Off-leash dog park', 'Doggy dam', 'Doggy wash'],
  },
  {
    name: 'Carnival Kidz',
    slug: 'carnival-kidz',
    category: 'entertainment',
    description:
      'Children’s party and family fun venue on Glen Gory Road in Benoni. Party packages include carnival rides, an obstacle course, soft play and a waterslide in summer. Day visitors are welcome.',
    suburb: null,
    street: '71 Glen Gory Road',
    phone: '082 863 6466',
    email: 'carnivalkidz@happyland.co.za',
    sourceUrl: 'https://cylex.net.za/company/carnival-kidz-23762680.html',
    sourceLabel: 'Cylex listing',
    priceRange: 2,
    tags: 'kids party family fun children venue birthday rides soft play benoni entertainment',
    services: ["Children's party packages", 'Carnival rides', 'Soft play and obstacle course', 'Day visitors'],
  },

  // -------------------------------------------------------------------------
  // Jobs & Opportunities
  // -------------------------------------------------------------------------
  {
    name: 'Quality Connect Staffing (QCSS)',
    slug: 'quality-connect-staffing',
    category: 'jobs-opportunities',
    description:
      'Recruitment agency in Farrarmere, Benoni. It recruits staff for employers and helps candidates find work. Candidates can upload their CV through the website.',
    suburb: 'Farrarmere',
    street: '15 Browning Street',
    phone: '011 425 6150',
    email: 'careers@qcssa.co.za',
    website: 'https://www.qcssa.co.za/',
    sourceUrl: 'https://www.qcssa.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'recruitment agency jobs vacancies staffing employment recruiting careers work benoni',
    services: ['Recruitment for employers', 'Candidate placements', 'CV uploads'],
  },
  {
    name: 'Personnel Avenue',
    slug: 'personnel-avenue',
    category: 'jobs-opportunities',
    description:
      'Recruitment agency in Northmead, Benoni, established in 1994. It places permanent and temporary staff.',
    suburb: 'Northmead',
    street: '97 Fifth Avenue',
    postalCode: '1501',
    lat: -26.177489,
    lng: 28.313097,
    phone: '011 849 8818',
    email: 'info@personnelavenue.co.za',
    website: 'http://personnelavenue.co.za/',
    sourceUrl: 'http://personnelavenue.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'recruitment agency jobs vacancies staffing employment permanent temporary careers work benoni',
    services: ['Permanent placements', 'Temporary staff placements'],
  },
  {
    name: 'Fusion Recruitment',
    slug: 'fusion-recruitment',
    category: 'jobs-opportunities',
    description:
      'Recruitment agency on Lakefield Avenue in Lakefield, Benoni. It works with employers who need staff and with candidates looking for their next job.',
    suburb: 'Lakefield',
    street: '53 Lakefield Avenue',
    postalCode: '1501',
    phone: '011 746 8600',
    email: 'reception@fusionp.co.za',
    website: 'https://www.fusionrecruitment.co.za/',
    sourceUrl: 'https://www.fusionrecruitment.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'recruitment agency jobs vacancies staffing employment careers work benoni',
    services: ['Recruitment for employers', 'Candidate support'],
  },
  {
    name: 'Career Staffing Solutions',
    slug: 'career-staffing-solutions',
    category: 'jobs-opportunities',
    description:
      'Recruitment agency in Brentwood Park, Benoni, specialising in labour recruitment and full-time, flexible and general staffing.',
    suburb: 'Brentwood Park',
    street: 'No 5, cnr Road, 60 Great North Rd',
    postalCode: '1501',
    phone: '011 894 6791',
    email: 'career@global.co.za',
    website: 'https://careerstaff.co.za/css-labour/contact-us.php',
    sourceUrl: 'https://careerstaff.co.za/css-labour/contact-us.php',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'recruitment agency jobs vacancies labour staffing employment general recruitment careers work benoni',
    services: ['Labour recruitment', 'Full-time staffing', 'Flexible staffing', 'General recruitment'],
  },

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  {
    name: 'Swan Lake Signature Events',
    slug: 'swan-lake-signature-events',
    category: 'events',
    description:
      'Event venue in Benoni for weddings, celebrations, corporate events and memorials. Its venues include The Glass Swan glass hall and The Island. Venue viewings are arranged in advance.',
    suburb: 'Benoni Agricultural Holdings',
    street: '21 Gum Road',
    postalCode: '1501',
    phone: '082 803 9115',
    whatsapp: '+27828039115',
    email: 'swanlakefunctionvenue@gmail.com',
    website: 'https://swanlakesignatureevents.co.za/',
    sourceUrl: 'https://swanlakesignatureevents.co.za/',
    sourceLabel: 'Business website',
    priceRange: 3,
    tags: 'event venue wedding weddings conference corporate events celebrations memorials benoni events',
    services: ['Weddings', 'Celebrations', 'Corporate events', 'Memorials'],
  },
  {
    name: 'Iceberg Venue & Events',
    slug: 'iceberg-venue-events',
    category: 'events',
    description:
      'Event venue in a garden setting in Lilyvale, Benoni. It hosts weddings, birthdays, private celebrations, corporate functions, conferences and baby showers.',
    suburb: 'Lilyvale',
    street: '82 Grant St',
    postalCode: '1501',
    phone: '083 577 3336',
    email: 'info@icebergvenue.co.za',
    website: 'https://icebergvenue.co.za/',
    sourceUrl: 'https://icebergvenue.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'event venue weddings conference parties corporate functions benoni events',
    services: ['Weddings', 'Birthday parties', 'Corporate functions and conferences', 'Private celebrations'],
  },
  {
    name: 'aha Kopanong Hotel & Conference Centre',
    slug: 'kopanong-hotel-conference-centre',
    category: 'events',
    description:
      'Hotel and conference centre on a country estate in Benoni. It has 20 conference and event venues that can host up to 400 delegates, plus rooms for overnight stays.',
    suburb: "Norton's Home Estates",
    street: '243 Glen Gory Rd',
    postalCode: '1501',
    lat: -26.104782,
    lng: 28.320104,
    phone: '011 749 0000',
    email: 'sales@kopanong.co.za',
    website: 'https://kopanong.co.za',
    sourceUrl: 'https://kopanong.co.za',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'hotel conference centre event venue weddings conferences functions benoni events',
    services: ['Conference venues', 'Weddings and functions', 'Hotel accommodation'],
  },

  // -------------------------------------------------------------------------
  // Other Services
  // -------------------------------------------------------------------------
  {
    name: 'Minuteman Press Benoni',
    slug: 'minuteman-press-benoni',
    category: 'other-services',
    description:
      'Printing and copying shop in Northmead, Benoni. It offers graphic design and layout, high-volume copying, printing, signs and banners, and branded products for businesses.',
    suburb: 'Northmead',
    street: '19 Vosloo Street, Cnr Webb St',
    postalCode: '1501',
    phone: '011 420 0521',
    website: 'https://minuteman.com/za/locations/gauteng/benoni',
    sourceUrl: 'https://minuteman.com/za/locations/gauteng/benoni',
    sourceLabel: 'Business website',
    facebook: 'https://facebook.com/pages/Minuteman-Press-Printers-Benoni/204297796260275',
    priceRange: 1,
    tags: 'printing print copy printing shop signs banners flyers business cards design benoni other services',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', null, null],
    services: ['Graphic design and layout', 'Printing and copying', 'Signs and banners', 'Branded products'],
  },
  {
    name: 'Workspace on the Avenue',
    slug: 'workspace-on-the-avenue',
    category: 'other-services',
    description:
      'Business premises on Lakefield Avenue in Benoni offering serviced offices and communal work space on flexible agreements.',
    suburb: 'Lakefield',
    street: '37 Lakefield Avenue',
    postalCode: '1501',
    phone: '011 896 0300',
    email: 'info@workspaceontheavenue.co.za',
    website: 'https://workspaceontheavenue.co.za/',
    sourceUrl: 'https://workspaceontheavenue.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'coworking office space serviced offices meeting rooms workspace benoni other services',
    services: ['Serviced offices', 'Communal work space', 'Flexible agreements'],
  },
  {
    name: 'Canine Cut and Blow Pet Grooming',
    slug: 'canine-cut-and-blow-pet-grooming',
    category: 'other-services',
    description: 'Pet grooming service based at the Benoni Vet on Main Road in Farrarmere, Benoni.',
    suburb: 'Farrarmere',
    street: 'Benoni Vet, 2 Main Rd',
    postalCode: '1501',
    lat: -26.1781653,
    lng: 28.3096876,
    phone: '083 300 0415',
    instagram: 'https://instagram.com/caninecutandblow/',
    sourceUrl: 'https://www.google.com/maps/place?q=place_id:ChIJmfg_xqU9lR4R_tc98t_eSS8',
    sourceLabel: 'Google Maps place page',
    priceRange: 2,
    tags: 'pet grooming dog groomer dogs cats benoni other services',
    hours: ['07:30-15:00', '07:30-15:00', '07:30-15:00', '07:30-15:00', '07:30-15:00', '08:00-12:30', null],
    services: ['Dog grooming'],
  },
  {
    name: 'Dog Grooming Parlour',
    slug: 'dog-grooming-parlour',
    category: 'other-services',
    description: 'Pet grooming parlour on Rennie Road in Benoni North AH.',
    suburb: 'Benoni North AH',
    street: '74 Rennie Rd',
    postalCode: '1509',
    lat: -26.1225142,
    lng: 28.3030669,
    phone: '071 436 9117',
    sourceUrl: 'https://www.google.com/maps/place?q=place_id:ChIJcTzJ5wE_lR4RTi63fKYyQLI',
    sourceLabel: 'Google Maps place page',
    priceRange: 2,
    tags: 'pet grooming dog groomer dogs benoni other services',
    hours: ['08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-13:00', '08:00-11:00'],
    services: ['Dog grooming'],
  },
  {
    name: 'Mystical Pawprints',
    slug: 'mystical-pawprints',
    category: 'other-services',
    description:
      'Pet grooming and daycare business in Benoni, established in 2017. Appointments can be made by WhatsApp. Dogs must be sterilised and vaccinations must be up to date.',
    suburb: null,
    phone: '073 945 9155',
    whatsapp: '+27739459155',
    email: 'info@mysticalpawprints.co.za',
    website: 'https://mysticalpawprints.co.za/',
    sourceUrl: 'https://mysticalpawprints.co.za/',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'pet grooming dog groomer daycare dogs benoni other services',
    hours: [null, '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-17:00', '08:00-16:00', null],
    services: ['Pet grooming', 'Daycare', 'Paws and nails'],
  },
  {
    name: 'Wash Mafia',
    slug: 'wash-mafia',
    category: 'other-services',
    description:
      'Mobile pet grooming service that comes to homes in Benoni, Rynfield, Northmead, Lakefield, Farrarmere and Morehill. Appointments are booked by WhatsApp.',
    suburb: null,
    phone: '+27 72 425 6122',
    whatsapp: '+27724256122',
    website: 'https://washmafia.co.za/benoni',
    sourceUrl: 'https://washmafia.co.za/benoni',
    sourceLabel: 'Business website',
    priceRange: 2,
    tags: 'pet grooming mobile dog groomer dogs wash benoni other services',
    services: ['Mobile dog grooming', 'Wash and blow dry', 'Full groom'],
  },
];

const DEMO_REVIEWERS = [
  { name: 'Thandi M.', color: '#00E5C3' },
  { name: 'Sipho K.', color: '#A855F7' },
  { name: 'Lerato N.', color: '#F472B6' },
  { name: 'Michael v.d. M.', color: '#38BDF8' },
  { name: 'Ayesha P.', color: '#FBBF24' },
  { name: 'Daniel O.', color: '#34D399' },
];

const DEMO_SEARCHES: { query: string; location: string; category: string; weight: number }[] = [
  { query: 'Phone repair near me', location: 'Benoni', category: 'repairs', weight: 9 },
  { query: 'Plumber Benoni', location: 'Benoni', category: 'home-services', weight: 9 },
  { query: 'Restaurants nearby', location: 'Benoni', category: 'restaurants-food', weight: 8 },
  { query: 'Maths tutors', location: 'Benoni', category: 'education-tutors', weight: 7 },
  { query: 'Dentist Benoni', location: 'Benoni', category: 'health-wellness', weight: 7 },
  { query: 'Laptop repair Benoni', location: 'Benoni', category: 'repairs', weight: 6 },
  { query: 'Hair salon Benoni', location: 'Benoni', category: 'beauty-hair', weight: 6 },
  { query: 'Car service Benoni', location: 'Benoni', category: 'automotive', weight: 5 },
  { query: 'Gym Benoni', location: 'Benoni', category: 'health-wellness', weight: 4 },
  { query: 'Printing shop Benoni', location: 'Benoni', category: 'other-services', weight: 4 },
  { query: 'Recruitment agency Benoni', location: 'Benoni', category: 'jobs-opportunities', weight: 3 },
  { query: 'Conference venue Benoni', location: 'Benoni', category: 'events', weight: 3 },
  { query: 'Dog grooming Benoni', location: 'Benoni', category: 'other-services', weight: 3 },
  { query: 'Physio Benoni', location: 'Benoni', category: 'health-wellness', weight: 2 },
];

const CATEGORY_RESULTS: Record<string, number> = {
  'restaurants-food': 7,
  shopping: 5,
  'home-services': 7,
  repairs: 7,
  'education-tutors': 6,
  'health-wellness': 7,
  'beauty-hair': 6,
  automotive: 6,
  entertainment: 5,
  'jobs-opportunities': 4,
  events: 3,
  'other-services': 6,
};

function ensureAdmin(database: Database.Database) {
  const email = (process.env.ADMIN_EMAIL || 'admin@findit.local').trim().toLowerCase();
  const existing = database.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
  if (existing) {
    const role = database.prepare('SELECT role FROM admin_roles WHERE user_id = ?').get(existing.id);
    if (!role) {
      database.prepare("INSERT INTO admin_roles (user_id, role) VALUES (?, 'super_admin')").run(existing.id);
    }
    return;
  }

  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    password = `Ft!${randomBytes(9).toString('base64url')}9`;
    const credentialsPath = path.join(process.cwd(), 'data', 'admin-credentials.txt');
    fs.mkdirSync(path.dirname(credentialsPath), { recursive: true });
    fs.writeFileSync(credentialsPath, `FindIt admin bootstrap account\nEmail: ${email}\nPassword: ${password}\nChange this password or set ADMIN_PASSWORD before going live.\n`, { mode: 0o600 });
    console.log(`[findit] Admin account created. Credentials saved to ${credentialsPath}`);
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  database
    .prepare('INSERT INTO users (id, email, password_hash, name, city, suburb, avatar_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, email, hashPassword(password), 'FindIt Admin', 'Benoni', 'Northmead', '#A855F7', now, now);
  database
    .prepare("INSERT INTO admin_roles (user_id, role) VALUES (?, 'super_admin')")
    .run(id);
  database
    .prepare("INSERT INTO subscriptions (id, user_id, plan, status) VALUES (?, ?, 'free', 'active')")
    .run(randomUUID(), id);
  console.log(`[findit] Bootstrap admin account ready: ${email}`);
}

function insertSeedProducts(database: Database.Database, businessId: string, products: ProductSeed[]) {
  const insert = database.prepare(
    `INSERT INTO business_products (id, business_id, name, description, price_cents, discount_price_cents, image_url, source_url, image_illustrative, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  products.forEach((product, index) => {
    if (!product.image || !product.sourceUrl) throw new Error(`Product ${product.name} must have an image and a public source link.`);
    if (product.discountPrice !== undefined && (product.price === undefined || product.discountPrice >= product.price)) {
      throw new Error(`Product ${product.name} has an invalid discount price.`);
    }
    insert.run(
      randomUUID(),
      businessId,
      product.name,
      product.description,
      product.price !== undefined ? Math.round(product.price * 100) : null,
      product.discountPrice !== undefined ? Math.round(product.discountPrice * 100) : null,
      product.image,
      product.sourceUrl,
      index,
    );
  });
}

export function seedDatabase(database: Database.Database) {
  const categoryCount = (database.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number }).count;
  if (categoryCount > 0) {
    ensureAdmin(database);
    const updateSource = database.prepare(
      "UPDATE businesses SET source_url = ?, source_label = ? WHERE slug = ? AND is_demo = 0 AND (source_url IS NULL OR source_url = '')",
    );
    for (const business of B) updateSource.run(business.sourceUrl, business.sourceLabel, business.slug);
    // Add the public product menus once. Listings that already have products or an owner are left alone.
    const findBusiness = database.prepare('SELECT id, owner_id FROM businesses WHERE slug = ? AND is_demo = 0');
    const countProducts = database.prepare('SELECT COUNT(*) AS count FROM business_products WHERE business_id = ?');
    for (const business of B) {
      if (!business.products?.length) continue;
      const row = findBusiness.get(business.slug) as { id: string; owner_id: string | null } | undefined;
      if (!row || row.owner_id) continue;
      if ((countProducts.get(row.id) as { count: number }).count > 0) continue;
      insertSeedProducts(database, row.id, business.products);
    }
    return;
  }

  const seed = database.transaction(() => {
    const now = new Date().toISOString();
    const categoryIds = new Map<string, string>();
    const insertCategory = database.prepare(
      'INSERT INTO categories (id, slug, name, description, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    CATEGORY_SEEDS.forEach((category, index) => {
      const id = randomUUID();
      categoryIds.set(category.slug, id);
      insertCategory.run(id, category.slug, category.name, category.description, category.icon, category.color, index + 1);
    });

    const insertUser = database.prepare(
      'INSERT INTO users (id, email, password_hash, name, avatar_color, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const insertSubscription = database.prepare("INSERT INTO subscriptions (id, user_id, plan, status) VALUES (?, ?, 'free', 'active')");

    const reviewerIds: string[] = [];
    const reviewerCreatedDays = [140, 121, 96, 71, 46, 31];
    DEMO_REVIEWERS.forEach((reviewer, index) => {
      const id = randomUUID();
      reviewerIds.push(id);
      const created = isoDaysAgo(reviewerCreatedDays[index] ?? 20);
      insertUser.run(id, `example-reviewer-${index + 1}@example.invalid`, '!', reviewer.name, reviewer.color, 1, created, created);
      insertSubscription.run(randomUUID(), id);
    });

    const repairBusinessId = { value: '' };
    const insertBusiness = database.prepare(`
      INSERT INTO businesses (
        id, owner_id, name, slug, category_id, description, tags, address, province, city, suburb, postal_code, lat, lng,
        phone, email, website, source_url, source_label, instagram, facebook, whatsapp, logo_url, cover_image_url, price_range, verified, is_demo,
        featured, status, view_count, created_at, updated_at, approved_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0, 0, ?, 'approved', 0, ?, ?, ?)
    `);
    const insertHours = database.prepare(
      'INSERT INTO business_hours (id, business_id, day_of_week, open_time, close_time, closed) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const insertService = database.prepare(
      'INSERT INTO business_services (id, business_id, name, description, sort_order) VALUES (?, ?, ?, NULL, ?)',
    );

    B.forEach((business, index) => {
      const categoryId = categoryIds.get(business.category);
      if (!categoryId) throw new Error(`Unknown category ${business.category}`);
      const cityName = business.city ?? 'Benoni';
      const city = findCity(cityName);
      let lat = city?.lat ?? -26.2;
      let lng = city?.lng ?? 28.3;
      if (business.lat !== undefined && business.lng !== undefined) {
        lat = business.lat;
        lng = business.lng;
      } else if (business.suburb) {
        const match = findSuburb(business.suburb);
        if (match) {
          lat = match.suburb.lat;
          lng = match.suburb.lng;
        }
        // Small deterministic offset so listings in the same suburb do not stack on the map.
        lat += ((index % 5) - 2) * 0.0016;
        lng += ((index % 3) - 1) * 0.0018;
      }

      if (business.hours && business.hours.length !== 7) {
        throw new Error(`Listing ${business.slug} must have 7 hour entries (Monday to Sunday).`);
      }
      if (!business.sourceUrl || !business.sourceLabel) {
        throw new Error(`Listing ${business.slug} must have a public source link.`);
      }

      const id = randomUUID();
      if (business.slug === 'techy-lakefield-benoni') repairBusinessId.value = id;
      // Listings are added in seed order, one minute apart, so "recently added" sorting is stable.
      const createdAt = new Date(Date.now() - index * MINUTE).toISOString();
      // Store the street line only. The profile page adds suburb, city and province for display.
      const address = business.street ?? null;
      insertBusiness.run(
        id,
        business.name,
        business.slug,
        categoryId,
        business.description,
        business.tags,
        address,
        city?.province ?? 'Gauteng',
        cityName,
        business.suburb,
        business.postalCode ?? null,
        Number(lat.toFixed(5)),
        Number(lng.toFixed(5)),
        business.phone ?? null,
        business.email ?? null,
        business.website ?? null,
        business.sourceUrl,
        business.sourceLabel,
        business.instagram ?? null,
        business.facebook ?? null,
        business.whatsapp ?? null,
        business.priceRange,
        business.featured ? 1 : 0,
        createdAt,
        createdAt,
        createdAt,
      );

      // day_of_week: 0 = Sunday, 1 = Monday ... 6 = Saturday. Seed arrays run Monday (index 0) to Sunday (index 6).
      (business.hours ?? []).forEach((range, indexInWeek) => {
        const dayOfWeek = (indexInWeek + 1) % 7;
        if (range === null) {
          insertHours.run(randomUUID(), id, dayOfWeek, null, null, 1);
          return;
        }
        const [open, close] = range.split('-');
        insertHours.run(randomUUID(), id, dayOfWeek, open, close, 0);
      });

      business.services.forEach((service, serviceIndex) => insertService.run(randomUUID(), id, service, serviceIndex));
      if (business.products?.length) insertSeedProducts(database, id, business.products);
    });

    const insertHistory = database.prepare(`
      INSERT INTO search_history (id, user_id, usage_key, query, normalized_query, detected_location, category_id, results_count, is_demo, created_at)
      VALUES (?, NULL, 'demo', ?, ?, ?, ?, ?, 1, ?)
    `);
    let historyIndex = 0;
    for (let day = 13; day >= 0; day -= 1) {
      const searchesToday = 7 + ((day * 5) % 7);
      for (let s = 0; s < searchesToday; s += 1) {
        // Pick a weighted query from the demo pool.
        const pool: number[] = [];
        DEMO_SEARCHES.forEach((item, idx) => {
          for (let w = 0; w < item.weight; w += 1) pool.push(idx);
        });
        const pick = pool[(historyIndex * 7 + day * 3 + s * 5) % pool.length];
        const item = DEMO_SEARCHES[pick];
        const created = new Date(Date.now() - day * DAY);
        created.setUTCHours(6 + (s % 12), (historyIndex * 13) % 60, 0, 0);
        insertHistory.run(
          randomUUID(),
          item.query,
          item.query.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(),
          item.location,
          categoryIds.get(item.category) ?? null,
          CATEGORY_RESULTS[item.category] ?? 2,
          created.toISOString(),
        );
        historyIndex += 1;
      }
    }

    // Clearly marked example requests so the community board has a useful starting point.
    const insertRequest = database.prepare(`
      INSERT INTO community_requests (id, user_id, title, description, category_id, city, suburb, status, is_demo, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const insertResponse = database.prepare(`
      INSERT INTO request_responses (id, request_id, user_id, business_id, body, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'published', ?)
    `);
    const requestOne = randomUUID();
    const requestTwo = randomUUID();
    insertRequest.run(
      requestOne, reviewerIds[0],
      'I\'m looking for someone who repairs gaming laptops in Benoni.',
      'My gaming laptop overheats and shuts down during games. I need a trustworthy repair shop in Benoni or nearby that can clean it, check the thermal paste and test it properly.',
      categoryIds.get('repairs'), 'Benoni', 'Northmead', 'answered', isoDaysAgo(3), isoDaysAgo(1),
    );
    insertResponse.run(
      randomUUID(), requestOne, reviewerIds[1], repairBusinessId.value || null,
      'Try Techy Lakefield at 106 Lakefield Ave in Benoni. Its listing says it repairs Windows laptops and MacBooks, as well as phones, tablets and consoles. Call +27 11 568 2568 to ask about gaming laptop repairs.',
      isoDaysAgo(2),
    );
    insertResponse.run(
      randomUUID(), requestOne, reviewerIds[2], null,
      'Good advice above. Also ask for a temperature check after the repair so you know the overheating is sorted.',
      isoDaysAgo(1),
    );
    insertRequest.run(
      requestTwo, reviewerIds[3],
      'Where can I buy affordable school stationery in Benoni?',
      'I need exercise books, pens, a scientific calculator and art supplies for two primary school learners. Looking for a local shop with back-to-school bundles.',
      categoryIds.get('shopping'), 'Benoni', 'Brentwood Park', 'open', isoDaysAgo(1), isoDaysAgo(1),
    );
  });

  seed();
  ensureAdmin(database);
  console.log('[findit] Seeded real Benoni business listings, categories and demo activity.');
}