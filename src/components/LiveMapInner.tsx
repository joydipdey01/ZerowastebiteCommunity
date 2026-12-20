'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  type: 'free' | 'discount' | 'ngo';
  title: string;
  subtitle?: string;
  meta?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface LiveMapProps {
  center?: { lat: number; lng: number } | null;
  markers?: MapMarkerItem[];
  zoom?: number;
  compact?: boolean;
  pickMode?: boolean;
  pickedLocation?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
}

const DEFAULT_CENTER: [number, number] = [22.5726, 88.3639]; // Kolkata default

function makePinIcon(type: 'free' | 'discount' | 'ngo') {
  const glyph = type === 'ngo' ? 'N' : type === 'discount' ? '₹' : 'F';
  return L.divIcon({
    className: '',
    html: `<div class="zwb-pin ${type}"><span>${glyph}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28]
  });
}

function makeMeIcon() {
  return L.divIcon({
    className: '',
    html: `<div class="zwb-pin-me" title="Your location"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9]
  });
}

export default function LiveMapInner({
  center,
  markers = [],
  zoom = 12,
  compact = false,
  pickMode = false,
  pickedLocation = null,
  onPick
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = center
      ? [center.lat, center.lng]
      : pickedLocation
        ? [pickedLocation.lat, pickedLocation.lng]
        : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom,
      scrollWheelZoom: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    if (pickMode) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickRef.current?.(e.latlng.lat, e.latlng.lng);
      });
    }

    // Ensure tiles size correctly after modal/tab mounts
    window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      pickMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update center when explicitly changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center) return;
    map.setView([center.lat, center.lng], Math.max(map.getZoom(), 12), { animate: true });
  }, [center?.lat, center?.lng]);

  // Update picked marker in pickMode (NGO signup / profile / listing picker)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickMode) return;

    if (pickedLocation) {
      if (pickMarkerRef.current) {
        pickMarkerRef.current.setLatLng([pickedLocation.lat, pickedLocation.lng]);
      } else {
        pickMarkerRef.current = L.marker([pickedLocation.lat, pickedLocation.lng], {
          icon: makePinIcon('ngo'),
          draggable: true
        }).addTo(map);
        pickMarkerRef.current.on('dragend', () => {
          const ll = pickMarkerRef.current?.getLatLng();
          if (ll) onPickRef.current?.(ll.lat, ll.lng);
        });
      }
      map.setView([pickedLocation.lat, pickedLocation.lng], Math.max(map.getZoom(), 14), {
        animate: true
      });
    } else if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }
  }, [pickMode, pickedLocation?.lat, pickedLocation?.lng]);

  // Render live food & NGO markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (center) {
      L.marker([center.lat, center.lng], { icon: makeMeIcon() })
        .bindPopup('<strong>Your location</strong>')
        .addTo(group);
    }

    const bounds: Array<[number, number]> = [];
    if (center) bounds.push([center.lat, center.lng]);

    for (const m of markers) {
      if (m.lat == null || m.lng == null) continue;
      bounds.push([m.lat, m.lng]);

      const wrap = document.createElement('div');
      wrap.style.minWidth = '180px';

      const badge = document.createElement('span');
      badge.className = `chip ${m.type === 'free' ? 'ok' : m.type === 'discount' ? 'warn' : 'primary'}`;
      badge.textContent =
        m.type === 'ngo' ? 'NGO' : m.type === 'discount' ? 'For sale' : 'Free food';
      wrap.appendChild(badge);

      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.marginTop = '5px';
      title.textContent = m.title;
      wrap.appendChild(title);

      if (m.subtitle) {
        const sub = document.createElement('div');
        sub.style.fontSize = '0.84rem';
        sub.style.opacity = '0.82';
        sub.textContent = m.subtitle;
        wrap.appendChild(sub);
      }

      if (m.meta) {
        const meta = document.createElement('div');
        meta.style.fontSize = '0.78rem';
        meta.style.marginTop = '4px';
        meta.style.opacity = '0.72';
        meta.textContent = m.meta;
        wrap.appendChild(meta);
      }

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';
      actions.style.marginTop = '8px';
      actions.style.flexWrap = 'wrap';

      if (m.actionLabel && m.onAction) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn sm';
        btn.textContent = m.actionLabel;
        btn.onclick = () => m.onAction?.();
        actions.appendChild(btn);
      }

      const navLink = document.createElement('a');
      navLink.href = `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`;
      navLink.target = '_blank';
      navLink.rel = 'noopener noreferrer';
      navLink.className = 'btn ghost sm';
      navLink.textContent = 'Directions';
      actions.appendChild(navLink);

      wrap.appendChild(actions);

      L.marker([m.lat, m.lng], { icon: makePinIcon(m.type) })
        .bindPopup(wrap)
        .addTo(group);
    }

    if (!pickMode && bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [44, 44], maxZoom: 14 });
    }
  }, [markers, center?.lat, center?.lng, pickMode]);

  return <div ref={containerRef} className={`map-frame${compact ? ' sm' : ''}`} />;
}
