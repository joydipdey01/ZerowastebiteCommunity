'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase';
import { isSupabaseConfigured } from '@/lib/config';
import type { Profile } from '@/lib/types';
import { useAppUI } from './ToastContext';

interface AuthContextValue {
  sb: SupabaseClient | null;
  configured: boolean;
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  unreadCount: number;
  liveLoc: { lat: number; lng: number } | null;
  setLiveLoc: (loc: { lat: number; lng: number } | null) => void;
  refreshProfile: () => Promise<Profile | null>;
  refreshBadge: () => Promise<void>;
  setProfileLocal: (p: Profile | null) => void;
  setResetting: (v: boolean) => void;
  myLoc: () => { lat: number; lng: number } | null;
  signOut: () => Promise<void>;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast, popup } = useAppUI();
  const configured = isSupabaseConfigured();
  const sb = configured ? getSupabase() : null;

  const [ready, setReady] = useState(!configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveLoc, setLiveLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const uidRef = useRef<string | null>(null);
  const resettingRef = useRef(false);
  const popupShownRef = useRef(false);

  const bumpDataVersion = useCallback(() => setDataVersion((v) => v + 1), []);
  const setResetting = useCallback((v: boolean) => {
    resettingRef.current = v;
  }, []);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!sb || !uidRef.current) return null;
    const { data } = await sb.from('profiles').select('*').eq('id', uidRef.current).maybeSingle();
    const p = (data as Profile | null) || null;
    setProfile(p);
    return p;
  }, [sb]);

  const refreshBadge = useCallback(async () => {
    if (!sb || !uidRef.current) {
      setUnreadCount(0);
      return;
    }
    const { count } = await sb
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false);
    setUnreadCount(count || 0);
  }, [sb]);

  useEffect(() => {
    if (!sb) {
      setReady(true);
      return;
    }
    let mounted = true;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (!mounted) return;
      const s = data.session;
      uidRef.current = s?.user.id ?? null;
      setSession(s);
      if (s?.user.id) {
        await refreshProfile();
        await refreshBadge();
      }
      setReady(true);
    })();

    const { data: sub } = sb.auth.onAuthStateChange((_ev, s) => {
      const nu = s?.user.id ?? null;
      if (nu === uidRef.current) {
        setSession(s);
        return;
      }
      uidRef.current = nu;
      setSession(s);
      if (!nu) {
        setProfile(null);
        setUnreadCount(0);
        popupShownRef.current = false;
      } else if (!resettingRef.current) {
        window.setTimeout(() => {
          refreshProfile();
          refreshBadge();
        }, 0);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [sb, refreshProfile, refreshBadge]);

  // Realtime notifications + donations + orders + workflow events
  useEffect(() => {
    if (!sb || !session?.user.id || !profile || profile.banned) return;
    const uid = session.user.id;

    if (!popupShownRef.current) {
      popupShownRef.current = true;
      sb.from('notifications')
        .select('id,title,body,kind')
        .eq('read', false)
        .in('kind', ['warning', 'greeting', 'thanks'])
        .order('created_at', { ascending: false })
        .limit(1)
        .then(({ data }) => {
          const n = data?.[0];
          if (!n) return;
          popup({
            kind: n.kind as 'warning' | 'greeting' | 'thanks',
            title: n.title,
            body: n.body || '',
            cta: 'OK'
          });
          sb.from('notifications').update({ read: true }).eq('id', n.id).then(() => refreshBadge());
        });
    }

    const channel = sb
      .channel(`zwb-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        (payload) => {
          const n = payload.new as { kind: string; title: string; body?: string };
          if (['warning', 'greeting', 'thanks'].includes(n.kind)) {
            popup({
              kind: n.kind as 'warning' | 'greeting' | 'thanks',
              title: n.title,
              body: n.body || '',
              cta: 'OK'
            });
          } else {
            toast(`${n.title}${n.body ? '. ' + n.body : ''}`);
          }
          refreshBadge();
          bumpDataVersion();
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donations' }, () => {
        bumpDataVersion();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        bumpDataVersion();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'workflow_events' }, () => {
        bumpDataVersion();
      })
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [sb, session?.user.id, profile?.id, profile?.banned, popup, toast, refreshBadge, bumpDataVersion]);

  const myLoc = useCallback(() => {
    if (liveLoc) return liveLoc;
    if (profile && profile.lat != null && profile.lng != null) {
      return { lat: profile.lat, lng: profile.lng };
    }
    return null;
  }, [liveLoc, profile]);

  const signOut = useCallback(async () => {
    if (!sb) return;
    await sb.auth.signOut();
  }, [sb]);

  return (
    <AuthContext.Provider
      value={{
        sb,
        configured,
        ready,
        session,
        profile,
        unreadCount,
        liveLoc,
        setLiveLoc,
        refreshProfile,
        refreshBadge,
        setProfileLocal: setProfile,
        setResetting,
        myLoc,
        signOut,
        dataVersion,
        bumpDataVersion
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
