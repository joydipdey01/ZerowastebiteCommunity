'use client';

import { useCallback, useEffect, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { LiveMap, type MapMarkerItem } from '../LiveMap';
import { getBrowserLocation, googleMapsLink } from '@/lib/utils';
import type { NearbyNgo } from '@/lib/types';

export function NearbyNgosView() {
  const { sb, myLoc, setLiveLoc, dataVersion } = useAuth();
  const { toast } = useAppUI();

  const [radiusKm, setRadiusKm] = useState(50);
  const [ngos, setNgos] = useState<NearbyNgo[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);

  const activeLoc = myLoc();

  const load = useCallback(async () => {
    if (!sb) return;
    setLoading(true);
    try {
      const { data, error } = await sb.rpc('nearby_ngos', {
        p_lat: activeLoc?.lat ?? null,
        p_lng: activeLoc?.lng ?? null,
        p_max_km: radiusKm
      });
      if (error) throw error;
      setNgos((data as NearbyNgo[]) || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load nearby NGOs.', true);
    } finally {
      setLoading(false);
    }
  }, [sb, activeLoc?.lat, activeLoc?.lng, radiusKm, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleLocate = async () => {
    setLocating(true);
    try {
      const c = await getBrowserLocation();
      setLiveLoc({ lat: c.latitude, lng: c.longitude });
      toast('Showing NGOs nearest to your live location.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Location error.', true);
    } finally {
      setLocating(false);
    }
  };

  const markers: MapMarkerItem[] = ngos
    .filter((n) => n.lat != null && n.lng != null)
    .map((n) => ({
      id: n.id,
      lat: n.lat!,
      lng: n.lng!,
      type: 'ngo',
      title: n.org_name,
      subtitle: n.address,
      meta: `${n.dist_km != null ? `${n.dist_km < 1 ? '<1' : n.dist_km.toFixed(1)} km away · ` : ''}${n.completed_pickups} rescues completed`
    }));

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Nearby NGOs</h1>
          <p>
            {activeLoc
              ? `Registered NGOs within ${radiusKm} km, sorted closest first.`
              : 'All registered NGOs. Use live location to sort by distance.'}
          </p>
        </div>
        <div className="page-actions">
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            aria-label="Search radius"
            style={{ width: 'auto' }}
          >
            <option value={5}>Within 5 km</option>
            <option value={15}>Within 15 km</option>
            <option value={30}>Within 30 km</option>
            <option value={50}>Within 50 km</option>
            <option value={150}>Within 150 km</option>
          </select>
          <button
            type="button"
            className="btn ghost"
            onClick={handleLocate}
            disabled={locating}
          >
            <Navigation size={15} /> {locating ? 'Locating…' : 'Use live location'}
          </button>
        </div>
      </div>

      <div className="map-shell" style={{ marginBottom: '1.25rem' }}>
        <div className="map-toolbar">
          <span className="meta">
            <MapPin size={15} style={{ verticalAlign: 'text-bottom' }} /> {markers.length} NGO
            location{markers.length === 1 ? '' : 's'} pinned on map
          </span>
          <span className="chip primary">NGO base location verified at signup</span>
        </div>
        <LiveMap center={activeLoc} markers={markers} />
      </div>

      {loading ? (
        <div className="card empty">
          <p>Loading nearby NGOs…</p>
        </div>
      ) : ngos.length ? (
        <div className="grid">
          {ngos.map((n) => (
            <article key={n.id} className="card don">
              <header>
                <span className="chip ok">NGO</span>
                {n.dist_km != null && (
                  <span className="chip primary">
                    {n.dist_km < 1 ? '<1' : n.dist_km.toFixed(1)} km away
                  </span>
                )}
              </header>
              <h3>{n.org_name}</h3>
              <p className="meta">{n.address}</p>
              <p className="meta">
                {n.completed_pickups} food rescue{n.completed_pickups === 1 ? '' : 's'} completed
              </p>
              <div className="act">
                <a
                  href={googleMapsLink(n)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn ghost sm"
                >
                  Open in Maps
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h3>No NGOs found within {radiusKm} km</h3>
          <p>Try expanding the search radius above or check back once local NGOs join.</p>
        </div>
      )}
    </div>
  );
}
