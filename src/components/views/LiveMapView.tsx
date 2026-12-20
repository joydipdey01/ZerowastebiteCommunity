'use client';

import { useCallback, useEffect, useState } from 'react';
import { Navigation } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { LiveMap, type MapMarkerItem } from '../LiveMap';
import { fmtInr, getBrowserLocation, haversineKm, timeLeftLabel } from '@/lib/utils';
import type { Donation, NearbyNgo } from '@/lib/types';

export function LiveMapView({ onNavigate }: { onNavigate: (v: 'pickups' | 'shop' | 'orders') => void }) {
  const { sb, profile, myLoc, setLiveLoc, dataVersion, bumpDataVersion } = useAuth();
  const { toast, popup } = useAppUI();

  const [donations, setDonations] = useState<Donation[]>([]);
  const [ngos, setNgos] = useState<NearbyNgo[]>([]);
  const [showFood, setShowFood] = useState(true);
  const [showNgos, setShowNgos] = useState(true);
  const [locating, setLocating] = useState(false);

  const activeLoc = myLoc();

  const load = useCallback(async () => {
    if (!sb || !profile) return;
    try {
      const nowIso = new Date().toISOString();
      const [donRes, ngoRes] = await Promise.all([
        sb
          .from('donations')
          .select('*')
          .eq('status', 'available')
          .gt('best_before', nowIso)
          .limit(120),
        sb.rpc('nearby_ngos', {
          p_lat: activeLoc?.lat ?? null,
          p_lng: activeLoc?.lng ?? null,
          p_max_km: 100
        })
      ]);
      if (donRes.data) setDonations(donRes.data as Donation[]);
      if (ngoRes.data) setNgos(ngoRes.data as NearbyNgo[]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load map data.', true);
    }
  }, [sb, profile, activeLoc?.lat, activeLoc?.lng, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleAccept = async (d: Donation) => {
    if (!sb) return;
    try {
      const { error } = await sb.rpc('accept_donation', { p_id: d.id });
      if (error) throw error;
      bumpDataVersion();
      popup({
        kind: 'thanks',
        title: 'Thank you for rescuing this food!',
        body: `You accepted "${d.title}". Check My pickups for the pickup verification code and contact number.`,
        cta: 'Got it'
      });
      onNavigate('pickups');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not accept donation.', true);
    }
  };

  const markers: MapMarkerItem[] = [];

  if (showFood) {
    for (const d of donations) {
      if (d.lat == null || d.lng == null) continue;
      const dist = activeLoc ? haversineKm(activeLoc.lat, activeLoc.lng, d.lat, d.lng) : null;
      const ms = new Date(d.best_before).getTime() - Date.now();
      markers.push({
        id: `d-${d.id}`,
        lat: d.lat,
        lng: d.lng,
        type: d.kind,
        title: d.title,
        subtitle:
          d.kind === 'discount'
            ? `${fmtInr(d.price)} (was ${fmtInr(d.orig_price)}) · ${d.left_qty} left`
            : `${d.servings} servings · Free`,
        meta: `${timeLeftLabel(ms)}${dist != null ? ` · ${dist < 1 ? '<1' : dist.toFixed(1)} km away` : ''} · ${d.address}`,
        actionLabel:
          profile?.role === 'ngo' && d.kind === 'free'
            ? 'Accept pickup'
            : profile?.role === 'buyer' && d.kind === 'discount'
              ? 'View in shop'
              : undefined,
        onAction:
          profile?.role === 'ngo' && d.kind === 'free'
            ? () => handleAccept(d)
            : profile?.role === 'buyer' && d.kind === 'discount'
              ? () => onNavigate('shop')
              : undefined
      });
    }
  }

  if (showNgos) {
    for (const n of ngos) {
      if (n.lat == null || n.lng == null) continue;
      markers.push({
        id: `n-${n.id}`,
        lat: n.lat,
        lng: n.lng,
        type: 'ngo',
        title: n.org_name,
        subtitle: n.address,
        meta: `${n.dist_km != null ? `${n.dist_km < 1 ? '<1' : n.dist_km.toFixed(1)} km away · ` : ''}${n.completed_pickups} rescues completed`
      });
    }
  }

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Live map</h1>
          <p>Real-time view of available surplus food and nearby NGO collection hubs.</p>
        </div>
        <button
          type="button"
          className="btn ghost"
          disabled={locating}
          onClick={async () => {
            setLocating(true);
            try {
              const c = await getBrowserLocation();
              setLiveLoc({ lat: c.latitude, lng: c.longitude });
              toast('Map centered on your live location.');
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Location error.', true);
            } finally {
              setLocating(false);
            }
          }}
        >
          <Navigation size={15} /> {locating ? 'Locating…' : 'Use live location'}
        </button>
      </div>

      <div className="map-shell">
        <div className="map-toolbar">
          <div className="chips" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={showFood ? 'active' : ''}
              onClick={() => setShowFood((v) => !v)}
            >
              Food listings ({donations.filter((d) => d.lat != null).length})
            </button>
            <button
              type="button"
              className={showNgos ? 'active' : ''}
              onClick={() => setShowNgos((v) => !v)}
            >
              Nearby NGOs ({ngos.filter((n) => n.lat != null).length})
            </button>
          </div>
          <div style={{ display: 'flex', gap: '.45rem', flexWrap: 'wrap' }}>
            <span className="chip ok">Green: Free food</span>
            <span className="chip warn">Amber: Discounted</span>
            <span className="chip primary">Teal: NGO hub</span>
          </div>
        </div>
        <LiveMap center={activeLoc} markers={markers} />
      </div>
    </div>
  );
}
