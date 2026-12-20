'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { APP_CONFIG } from '@/lib/config';

export function CookieBar() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem('zwb-cookies')) setShow(true);
    } catch {
      // ignore
    }
  }, []);

  if (!show) return null;

  return (
    <div className="cookiebar" role="region" aria-label="Cookie notice">
      <p>
        We use only essential browser storage (sign-in, language and theme). No ads or tracking.{' '}
        <Link href="/cookies">Cookie Policy</Link>
      </p>
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          try {
            localStorage.setItem('zwb-cookies', '1');
          } catch {
            // ignore
          }
          setShow(false);
        }}
      >
        OK
      </button>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="foot-row">
        <span>&copy; {new Date().getFullYear()} Joydip Dey. All rights reserved.</span>
        <nav aria-label="Legal">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Use</Link>
          <Link href="/cookies">Cookie Policy</Link>
          <a href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}`}>Contact</a>
        </nav>
      </div>
      <small>
        ZeroWasteBite. Suppliers are responsible for the safety and quality of the food they list.
      </small>
    </footer>
  );
}
