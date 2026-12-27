import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LocateFixed, Search } from 'lucide-react';
import { nearestCity } from '../shared/catalog';
import { CitySelect } from './CitySelect';
import { useLocation, useToast } from '../context/AppContext';
import { Spinner } from './ui';

const EXAMPLES = ['Plumber Benoni', 'Phone repair near me', 'Restaurants nearby', 'Maths tutors', 'Dentist Benoni'];

type NearCoords = { lat: number; lng: number; city: string };

export function SearchBar({
  size = 'hero', initialQuery = '', showExamples = false, autoFocus = false, onNewSearch,
}: {
  size?: 'hero' | 'compact';
  initialQuery?: string;
  showExamples?: boolean;
  autoFocus?: boolean;
  onNewSearch?: (params: { q: string; location: string; lat?: number | null; lng?: number | null; radiusKm?: number | null }) => void;
}) {
  const { city, setCity } = useLocation();
  const { push } = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [near, setNear] = useState<NearCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [fieldError, setFieldError] = useState('');

  const hero = size === 'hero';

  const runSearch = (rawQuery: string, loc: string, coords: NearCoords | null) => {
    const q = rawQuery.trim();
    if (!q) {
      setFieldError('Type what you are looking for first.');
      return;
    }
    setFieldError('');
    const payload = {
      q,
      location: loc,
      lat: coords && coords.city === loc ? coords.lat : null,
      lng: coords && coords.city === loc ? coords.lng : null,
      radiusKm: coords && coords.city === loc ? 25 : null,
    };
    if (onNewSearch) {
      onNewSearch(payload);
      return;
    }
    const params = new URLSearchParams({ q: payload.q, location: payload.location });
    if (payload.lat !== null && payload.lng !== null) {
      params.set('lat', String(payload.lat));
      params.set('lng', String(payload.lng));
      params.set('radiusKm', String(payload.radiusKm));
    }
    navigate(`/search?${params.toString()}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(query, city, near);
  };

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      push('Your browser does not support location access. Choose a city from the list instead.', 'info');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const detected = nearestCity(position.coords.latitude, position.coords.longitude);
        setCity(detected.name);
        setNear({ lat: position.coords.latitude, lng: position.coords.longitude, city: detected.name });
        setLocating(false);
        push(`Using your approximate location near ${detected.name}.`, 'success');
      },
      () => {
        setLocating(false);
        push('Location permission was not granted. You can still choose a city from the list.', 'info');
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 300_000 },
    );
  };

  return (
    <div className="w-full">
      <form
        onSubmit={handleSubmit}
        className={`group relative flex flex-col gap-2 rounded-2xl border bg-card/95 transition focus-within:border-accent/70 focus-within:shadow-glow sm:flex-row sm:items-center ${
          hero ? 'border-accent/35 p-2.5 shadow-[0_0_0_1px_rgba(168,85,247,.12),0_24px_80px_-28px_rgba(124,58,237,.7)] sm:p-3' : 'border-line p-2'
        }`}
        role="search"
      >
        <label className="flex min-w-0 flex-1 items-center gap-3 px-2">
          <Search size={hero ? 21 : 18} className="shrink-0 text-lavender" aria-hidden="true" />
          <span className="sr-only">What are you looking for?</span>
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); if (fieldError) setFieldError(''); }}
            placeholder={hero ? 'What are you looking for today?' : 'Search FindIt…'}
            className={`w-full bg-transparent text-text-main outline-none placeholder:text-text-muted/60 ${hero ? 'py-3.5 text-[16px] sm:text-[17px]' : 'py-2.5 text-sm'}`}
            autoFocus={autoFocus}
            maxLength={160}
            autoComplete="off"
          />
        </label>

        <div className={`flex items-center gap-2 sm:border-l sm:border-line sm:pl-2 ${hero ? 'border-t border-line pt-2 sm:border-t-0 sm:pt-0' : ''}`}>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-ink/50 px-3 sm:w-[185px] sm:flex-none">
            <CitySelect
              id={`search-location-${size}`}
              value={city}
              onChange={(v) => { setCity(v); if (near && near.city !== v) setNear(null); }}
              allowAll
              className="w-full py-3 text-sm font-medium"
            />
          </div>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-text-muted transition hover:border-mint/50 hover:text-mint disabled:opacity-60"
            title="Use my current location"
            aria-label="Use my current location"
          >
            {locating ? <Spinner size={16} /> : <LocateFixed size={17} />}
          </button>
          <button type="submit" className={`${hero ? 'btn-primary h-12 flex-1 px-5 sm:flex-none sm:px-7' : 'btn-primary h-11 px-4'} shrink-0`}>
            <Search size={16} className="sm:hidden" />
            <span>Search</span>
          </button>
        </div>
      </form>

      {fieldError && <p className="mt-2 px-2 text-xs text-red-300">{fieldError}</p>}
      {near && near.city === city && (
        <p className="mt-2 px-2 font-mono text-[10px] uppercase tracking-wider text-mint">Using your location · searching within 25 km</p>
      )}

      {showExamples && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">Try:</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => { setQuery(example); runSearch(example, city, near); }}
              className="chip"
            >
              {example}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}