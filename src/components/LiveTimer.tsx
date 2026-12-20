'use client';

import { useEffect, useState } from 'react';
import { timeLeftLabel, urgencyLevel } from '@/lib/utils';

export function LiveTimer({ bestBefore }: { bestBefore: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ms = new Date(bestBefore).getTime() - now;
  return (
    <span className="timer" data-u={urgencyLevel(ms)}>
      {timeLeftLabel(ms)}
    </span>
  );
}
