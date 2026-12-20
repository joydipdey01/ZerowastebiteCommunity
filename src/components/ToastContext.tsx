'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react';
import { AlertTriangle, Check, Heart, Star, X } from 'lucide-react';
import { LANG_KEY, LANGS, translateSubtree, type LangCode } from '@/lib/i18n-engine';

interface ToastItem {
  id: number;
  message: string;
  bad?: boolean;
}

export interface PopupOptions {
  kind?: 'info' | 'greeting' | 'thanks' | 'warning';
  title: string;
  body: string;
  cta?: string;
}

interface AppUIContextValue {
  toast: (message: string, bad?: boolean) => void;
  popup: (opts: PopupOptions) => void;
  closePopup: () => void;
  lang: LangCode;
  setLang: (l: LangCode) => void;
  toggleTheme: (triggerEl?: HTMLElement | null) => void;
}

const AppUIContext = createContext<AppUIContextValue | null>(null);

export function useAppUI(): AppUIContextValue {
  const ctx = useContext(AppUIContext);
  if (!ctx) throw new Error('useAppUI must be used inside Providers');
  return ctx;
}

export function AppUIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [popupData, setPopupData] = useState<PopupOptions | null>(null);
  const [lang, setLangState] = useState<LangCode>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as LangCode | null;
      if (saved && LANGS[saved]) {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Observe DOM mutations to keep Hindi / Bengali translations applied automatically
  useEffect(() => {
    if (lang === 'en') {
      translateSubtree(document.body, 'en');
      return;
    }
    translateSubtree(document.body, lang);
    const observer = new MutationObserver((mutations) => {
      const targets = new Set<Node>();
      for (const m of mutations) {
        if (m.target && m.target.isConnected) targets.add(m.target);
      }
      targets.forEach((n) => {
        if (n instanceof Element) translateSubtree(n, lang);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [lang]);

  // Button ripple effect identical to original ui.js
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      const b = target?.closest('.btn') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      const r = b.getBoundingClientRect();
      const s = Math.max(r.width, r.height) * 2;
      const rip = document.createElement('i');
      rip.className = 'rip';
      rip.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      b.appendChild(rip);
      rip.addEventListener('animationend', () => rip.remove());
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  const setLang = useCallback((l: LangCode) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      // ignore
    }
    document.documentElement.lang = l;
  }, []);

  const toggleTheme = useCallback((el?: HTMLElement | null) => {
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      root.dataset.theme = next;
      try {
        localStorage.setItem('zwb-theme', next);
      } catch {
        // ignore
      }
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };
    if (
      !doc.startViewTransition ||
      !el ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      apply();
      return;
    }
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    const rad = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.classList.add('vt');
    const vt = doc.startViewTransition(apply);
    vt.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
          {
            duration: 680,
            easing: 'cubic-bezier(.22,.7,.2,1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      })
      .catch(() => {});
    vt.finished.finally(() => root.classList.remove('vt'));
  }, []);

  const toast = useCallback((message: string, bad = false) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, bad }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const popup = useCallback((opts: PopupOptions) => setPopupData(opts), []);
  const closePopup = useCallback(() => setPopupData(null), []);

  useEffect(() => {
    if (!popupData) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopup();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [popupData, closePopup]);

  const popKind = popupData?.kind || 'thanks';

  return (
    <AppUIContext.Provider value={{ toast, popup, closePopup, lang, setLang, toggleTheme }}>
      {children}

      <div id="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`} role={t.bad ? 'alert' : 'status'}>
            <span className="ti">
              {t.bad ? <AlertTriangle size={16} /> : <Check size={16} />}
            </span>
            <span className="tm">{t.message}</span>
            <button
              type="button"
              className="tx"
              aria-label="Dismiss"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              <X size={16} />
            </button>
            <i className="tb" />
          </div>
        ))}
      </div>

      {popupData && (
        <div
          className="modal-bg"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePopup();
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className={`pop pop-${popKind}`}>
              <div className="pop-ic">
                {popKind === 'thanks' && <Heart size={32} fill="currentColor" />}
                {popKind === 'greeting' && <Star size={32} fill="currentColor" />}
                {popKind === 'warning' && <AlertTriangle size={32} />}
                {popKind === 'info' && <Check size={32} />}
              </div>
              <h2>{popupData.title}</h2>
              <p>{popupData.body}</p>
              <button type="button" className="btn block" onClick={closePopup}>
                {popupData.cta || 'Continue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppUIContext.Provider>
  );
}
