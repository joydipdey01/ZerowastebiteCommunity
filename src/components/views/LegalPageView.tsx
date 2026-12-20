'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ThemeLangTools } from '../ThemeLangTools';
import { Footer } from '../CookieBar';
import type { LegalDoc } from '@/lib/legal';

export function LegalPageView({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <div className="legal">
        <div className="legal-top">
          <Link href="/" className="btn ghost sm">
            <ChevronLeft size={16} /> Back
          </Link>
          <ThemeLangTools />
        </div>
        <h1>{doc.title}</h1>
        <p className="hint">Last updated: {doc.updated}</p>
        {doc.sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            {s.paragraphs?.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.list && (
              <ul>
                {s.list.map((li, i) => (
                  <li key={i}>{li}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <Footer />
    </>
  );
}
