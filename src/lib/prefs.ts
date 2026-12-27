export type SearchPrefs = {
  radiusKm: string;
  sort: string;
};

const KEY = 'findit_search_prefs';

export function getSearchPrefs(): SearchPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { radiusKm: '', sort: 'relevance' };
    const parsed = JSON.parse(raw) as Partial<SearchPrefs>;
    return {
      radiusKm: ['5', '10', '15', '25', '50'].includes(String(parsed.radiusKm ?? '')) ? String(parsed.radiusKm) : '',
      sort: ['relevance', 'distance', 'rating', 'price', 'recent'].includes(String(parsed.sort ?? '')) ? String(parsed.sort) : 'relevance',
    };
  } catch {
    return { radiusKm: '', sort: 'relevance' };
  }
}

export function saveSearchPrefs(prefs: SearchPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage may be disabled */
  }
}