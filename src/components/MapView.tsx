import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { MapPoint } from '../lib/types';

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 13, animate: false });
  }, [map, points]);
  return null;
}

export function MapView({
  points, height = 520, className = '', single = false, onOpen,
}: {
  points: MapPoint[]; height?: number | string; className?: string; single?: boolean; onOpen?: (slug: string) => void;
}) {
  const icons = useMemo(() => {
    const cache = new Map<string, L.DivIcon>();
    return (point: MapPoint) => {
      const key = point.color;
      if (!cache.has(key)) {
        cache.set(
          key,
          L.divIcon({
            className: '',
            html: `<div class="findit-pin" style="background:${point.color}"><span>${point.category.charAt(0)}</span></div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 28],
            popupAnchor: [0, -28],
          }),
        );
      }
      return cache.get(key)!;
    };
  }, []);

  const center: [number, number] = points.length ? [points[0].lat, points[0].lng] : [-26.1885, 28.3208];

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-line bg-panel ${className}`} style={{ height }}>
      <MapContainer center={center} zoom={points.length > 1 ? 10 : 13} scrollWheelZoom={false} className="h-full w-full" attributionControl>
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
          attribution='Tiles &copy; Esri &mdash; Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, &copy; OpenStreetMap contributors, and the GIS User Community'
        />
        {points.map((point) => (
          <Marker key={point.id} position={[point.lat, point.lng]} icon={icons(point)}>
            <Popup>
              <div className="min-w-[170px]">
                <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-mint" style={{ color: '#00E5C3' }}>{point.category}</p>
                <p className="mb-1.5 font-display text-sm font-bold leading-snug text-white">{point.name}</p>
                {point.isDemo && <p className="mb-1.5 text-[10px] uppercase tracking-wider text-amber-300">Example listing</p>}
                {onOpen ? (
                  <button type="button" onClick={() => onOpen(point.slug)} className="text-xs font-semibold !text-[#C4B5FD] underline underline-offset-2">View profile</button>
                ) : (
                  <Link to={`/business/${point.slug}`} className="text-xs font-semibold !text-[#C4B5FD] underline underline-offset-2">View profile</Link>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
        <FitBounds points={points} />
      </MapContainer>
      {points.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-ink/70">
          <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-text-muted">No mappable listings for these filters.</p>
        </div>
      )}
      {!single && points.length > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-lg border border-line bg-ink/85 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted backdrop-blur">
          {points.length} location{points.length === 1 ? '' : 's'} · Esri
        </div>
      )}
    </div>
  );
}