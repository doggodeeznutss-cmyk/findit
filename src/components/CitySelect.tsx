import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { FEATURED_CITIES, OTHER_CITIES } from '../shared/catalog';
import { lockPageScroll } from '../lib/scrollLock';

type CityOption = { name: string; label: string; province: string };

export function CitySelect({
  value,
  onChange,
  allowAll = true,
  includeFeatured = true,
  suffixProvince = false,
  id,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
  includeFeatured?: boolean;
  suffixProvince?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setProvinceFilter(null);
      const t = window.setTimeout(() => inputRef.current?.focus(), 50);
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
      window.addEventListener('keydown', onKey);
      const unlock = lockPageScroll();
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('keydown', onKey);
        unlock();
      };
    }
  }, [open]);

  const allCities = useMemo(() => {
    const list: { name: string; province: string }[] = [];
    if (includeFeatured) FEATURED_CITIES.forEach((c) => list.push({ name: c.name, province: c.province }));
    OTHER_CITIES.forEach((c) => list.push({ name: c.name, province: c.province }));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [includeFeatured]);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    allCities.forEach((c) => { if (c.province) set.add(c.province); });
    return Array.from(set).sort();
  }, [allCities]);

  const options = useMemo<CityOption[]>(() => {
    const q = query.trim().toLowerCase();
    const items: CityOption[] = [];
    if (allowAll && (q === '' || 'all south africa'.includes(q)) && !provinceFilter) {
      items.push({ name: 'all', label: 'All South Africa', province: '' });
    }
    let filtered = q
      ? allCities.filter((c) => c.name.toLowerCase().includes(q) || c.province.toLowerCase().includes(q))
      : allCities;
    if (provinceFilter) {
      filtered = filtered.filter((c) => c.province === provinceFilter);
    }
    filtered.slice(0, 80).forEach((c) => {
      items.push({ name: c.name, label: suffixProvince ? `${c.name} · ${c.province}` : c.name, province: c.province });
    });
    return items;
  }, [allCities, allowAll, query, suffixProvince, provinceFilter]);

  const displayLabel = value === 'all' ? 'All South Africa' : (value || 'All South Africa');

  return (
    <>
      <button
        type="button"
        id={id}
        onClick={() => setOpen(true)}
        className={`inline-flex w-full items-center gap-2 rounded-xl bg-transparent text-left outline-none cursor-pointer transition hover:bg-white/[0.05] ${className}`}
      >
        <MapPin size={16} className="shrink-0 text-mint" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{displayLabel}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-4 sm:items-center overscroll-contain" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-md overflow-hidden p-0 max-h-[85dvh] sm:max-h-[80dvh]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="font-semibold text-text-main">Choose a location</p>
              <button type="button" onClick={() => setOpen(false)} className="text-text-muted hover:text-white cursor-pointer" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="border-b border-line px-4 py-3">
              <div className="flex items-center gap-2 rounded-xl border border-line bg-ink/50 px-3">
                <Search size={16} className="shrink-0 text-lavender" aria-hidden="true" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search towns..."
                  className="w-full bg-transparent py-2.5 text-sm text-text-main outline-none placeholder:text-text-muted/60"
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="border-b border-line px-4 py-2">
              <div className="flex flex-wrap gap-1.5">
                {provinces.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setProvinceFilter((prev) => (prev === p ? null : p))}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${provinceFilter === p ? 'bg-accent/20 text-lavender' : 'bg-white/[0.04] text-text-muted hover:text-white'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <ul className="max-h-[50dvh] overflow-y-auto overscroll-contain py-2 sm:max-h-72">
              {options.length === 0 && (
                <li className="px-4 py-3 text-sm text-text-muted">No matching towns.</li>
              )}
              {options.map((opt) => (
                <li key={opt.name}>
                  <button
                    type="button"
                    onClick={() => { onChange(opt.name); setOpen(false); }}
                    className={`flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-accent/[0.07] ${opt.name === value ? 'bg-accent/15 text-lavender' : 'text-text-main'}`}
                  >
                    <span>{opt.label}</span>
                    {opt.province && <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">{opt.province}</span>}
                  </button>
                </li>
              ))}
              {query.trim() === '' && !provinceFilter && allCities.length > 80 && (
                <li className="px-4 py-2 text-xs text-text-muted">Type to search all {allCities.length} towns.</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}