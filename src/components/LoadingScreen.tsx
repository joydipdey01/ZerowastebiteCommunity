'use client';

import { useEffect, useState } from 'react';

const MESSAGES = [
  'Connecting surplus food with people who need it',
  'Finding nearby NGOs and buyers',
  'Keeping every meal fresh and safe'
];

export function LoadingScreen({ title = 'ZeroWasteBite', compact = false }: { title?: string; compact?: boolean }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % MESSAGES.length), 2600);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className={`splash${compact ? ' compact' : ''}`} role="status" aria-live="polite" aria-busy="true">
      <div className="splash-logo">
        <span className="splash-track" />
        <span className="splash-ring" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/logo-192.png" alt="" width={76} height={76} />
      </div>
      <div className="splash-brand" data-no-translate>
        {title}
      </div>
      <p key={i} className="splash-msg">
        {MESSAGES[i]}
      </p>
      <div className="splash-bar" aria-hidden="true">
        <i />
      </div>
      <span className="sr-only-text">Loading…</span>
    </div>
  );
}
