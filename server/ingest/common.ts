import { db } from '../db';
import { sastParts } from '../utils';
import { FEATURED_CITIES } from '../../src/shared/catalog';

/** Settings that control automatic data collection. Stored in app_settings. */
export const DEFAULT_SETTINGS = {
  auto_enabled: '1',
  daily_cap_osm: '1000',
  daily_cap_google: '150',
  daily_cap_websites: '150',
  rescan_osm_days: '7',
  rescan_google_days: '14',
  rescan_websites_hours: '24',
  google_cost_per_1000_usd: '35',
  google_paused: '0',
  google_last_error: '',
  osm_pause_until: '',
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;

export function getSetting(key: SettingKey): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : DEFAULT_SETTINGS[key];
}

export function getSettingNumber(key: SettingKey): number {
  const value = Number(getSetting(key));
  return Number.isFinite(value) ? value : Number(DEFAULT_SETTINGS[key]);
}

export function setSetting(key: SettingKey, value: string | number | boolean): void {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, String(value), new Date().toISOString());
}

/** Busier towns are searched first. 0 = featured East Rand towns, 1 = major cities, 2 = other towns. */
const MAJOR_CITIES = new Set([
  'Cape Town', 'Durban', 'Johannesburg', 'Pretoria', 'Gqeberha', 'Bloemfontein', 'Polokwane', 'Mbombela',
  'Pietermaritzburg', 'East London', 'Rustenburg', 'Kimberley', 'Nigel', 'Soweto', 'Tembisa', 'Midrand', 'Centurion',
]);

export function townPriority(name: string): number {
  if (FEATURED_CITIES.some((city) => city.name === name)) return 0;
  if (MAJOR_CITIES.has(name)) return 1;
  return 2;
}

export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0027')) digits = digits.slice(2);
  if (digits.startsWith('27') && digits.length >= 11) digits = `0${digits.slice(2)}`;
  if (digits.length === 9) digits = `0${digits}`;
  return digits.length >= 9 ? digits : null;
}

export function normalizeName(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(pty|pvt|ltd|limited|cc|inc|incorporated|t\/a|ta)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Add https:// when missing and reject anything that is not a normal web link. */
export function normalizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value || value.length > 500) return null;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

/** Host and path without www or trailing slash, used to compare website links. */
export function websiteKey(raw?: string | null): string | null {
  const value = normalizeUrl(raw);
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const path = url.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${path}`;
  } catch {
    return null;
  }
}

export function todayUsage(provider: string): number {
  const { dateKey } = sastParts();
  const row = db.prepare('SELECT requests FROM ingest_usage WHERE provider = ? AND usage_date = ?').get(provider, dateKey) as { requests: number } | undefined;
  return row?.requests ?? 0;
}

export function addUsage(provider: string, amount = 1): void {
  const { dateKey } = sastParts();
  db.prepare(
    `INSERT INTO ingest_usage (provider, usage_date, requests) VALUES (?, ?, ?)
     ON CONFLICT(provider, usage_date) DO UPDATE SET requests = requests + excluded.requests`,
  ).run(provider, dateKey, amount);
}

export function categoryIds(): Map<string, string> {
  const rows = db.prepare('SELECT id, slug FROM categories').all() as { id: string; slug: string }[];
  return new Map(rows.map((row) => [row.slug, row.id]));
}

export const PROVIDER_LABELS: Record<string, string> = {
  osm: 'OpenStreetMap',
  google: 'Google Maps',
  websites: 'Business website',
};

/** Build a unique slug for an automatically added business. */
export function uniqueBusinessSlug(base: string, city: string, exists: (slug: string) => boolean): string {
  const root = (base || 'business').slice(0, 70).replace(/-+$/g, '') || 'business';
  if (!exists(root)) return root;
  const withCity = `${root.slice(0, 55)}-${city.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
  if (withCity !== root && !exists(withCity)) return withCity;
  for (let n = 2; n < 200; n += 1) {
    const candidate = `${withCity.slice(0, 70)}-${n}`;
    if (!exists(candidate)) return candidate;
  }
  return `${withCity.slice(0, 60)}-${Date.now().toString(36)}`;
}
