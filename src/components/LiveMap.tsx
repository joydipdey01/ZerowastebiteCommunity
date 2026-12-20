'use client';

import dynamic from 'next/dynamic';
import type { LiveMapProps } from './LiveMapInner';

export type { MapMarkerItem, LiveMapProps } from './LiveMapInner';

export const LiveMap = dynamic<LiveMapProps>(() => import('./LiveMapInner'), {
  ssr: false,
  loading: () => (
    <div
      className="card empty"
      style={{ height: 320, display: 'grid', placeItems: 'center' }}
    >
      <p className="meta">Loading live map…</p>
    </div>
  )
});
