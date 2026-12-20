'use client';

import { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown, Moon, Sun } from 'lucide-react';
import { LANGS, type LangCode } from '@/lib/i18n-engine';
import { useAppUI } from './ToastContext';

export function ThemeLangTools() {
  const { lang, setLang, toggleTheme } = useAppUI();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="tl" data-no-translate>
      <div className="lang" ref={wrapRef}>
        <button
          type="button"
          className="langbtn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Language"
          onClick={() => setOpen((o) => !o)}
        >
          <Globe size={17} />
          <span className="ln">{LANGS[lang]}</span>
          <ChevronDown size={15} className="chev" />
        </button>
        {open && (
          <ul className="langmenu" role="listbox">
            {(Object.keys(LANGS) as LangCode[]).map((code) => (
              <li key={code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={code === lang}
                  onClick={() => {
                    setLang(code);
                    setOpen(false);
                  }}
                >
                  <span>{LANGS[code]}</span>
                  {code === lang && <Check size={16} />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        className="theme"
        aria-label="Switch between day and night mode"
        onClick={(e) => toggleTheme(e.currentTarget)}
      >
        <Moon className="i-moon" size={19} />
        <Sun className="i-sun" size={19} />
      </button>
    </div>
  );
}
