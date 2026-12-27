import { memo } from 'react';
import { CITIES_BY_PROVINCE, FEATURED_CITIES } from '../shared/catalog';

/**
 * Option groups for the city pickers: East Rand cities first, then every town grouped by province.
 * Memoised because the list holds more than 1,500 options; parents re-render on every filter change.
 */
export const CityOptionGroups = memo(function CityOptionGroups({ includeFeatured = true, suffixProvince = false }: { includeFeatured?: boolean; suffixProvince?: boolean }) {
  const label = (name: string, province: string) => (suffixProvince ? `${name} · ${province}` : name);
  return (
    <>
      {includeFeatured && (
        <optgroup label="Greater East Rand">
          {FEATURED_CITIES.map((c) => <option key={c.name} value={c.name}>{label(c.name, c.province)}</option>)}
        </optgroup>
      )}
      {CITIES_BY_PROVINCE.map((group) => (
        <optgroup key={group.province} label={group.province}>
          {group.cities.map((c) => <option key={c.name} value={c.name}>{label(c.name, c.province)}</option>)}
        </optgroup>
      ))}
    </>
  );
});