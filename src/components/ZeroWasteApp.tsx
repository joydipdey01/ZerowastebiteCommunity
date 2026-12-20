'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { AppShell, type AppView } from './AppShell';
import { Footer } from './CookieBar';
import { LoadingScreen } from './LoadingScreen';
import {
  AuthScreen,
  BannedScreen,
  ConsentGate,
  SetupNeededScreen
} from './views/AuthScreen';
import { ListFoodView } from './views/ListFoodView';
import {
  AvailableFoodView,
  MyListingsView,
  MyPickupsView,
  OrdersView,
  ShopView
} from './views/ListingsAndOrdersViews';
import { NearbyNgosView } from './views/NearbyNgosView';
import { LiveMapView } from './views/LiveMapView';
import { NgoAssistantView } from './views/NgoAssistantView';
import {
  AlertsView,
  DashboardView,
  PlansView,
  ProfileView
} from './views/DashboardAlertsProfileViews';
import { APP_CONFIG } from '@/lib/config';
import type { UserRole } from '@/lib/types';

const VALID_VIEWS = new Set<AppView>([
  'dashboard',
  'list',
  'mine',
  'orders',
  'alerts',
  'feed',
  'pickups',
  'shop',
  'nearby',
  'map',
  'assistant',
  'profile',
  'plans'
]);

const DEFAULT_HOME: Record<UserRole, AppView> = {
  supplier: 'list',
  ngo: 'feed',
  buyer: 'shop'
};

function isAllowed(role: UserRole, view: AppView): boolean {
  if (view === 'list' || view === 'mine' || view === 'plans') return role === 'supplier';
  if (view === 'feed' || view === 'pickups' || view === 'assistant') return role === 'ngo';
  if (view === 'shop') return role === 'buyer';
  if (view === 'orders') return role === 'supplier' || role === 'buyer';
  return true;
}

export function ZeroWasteApp() {
  const { configured, ready, session, profile } = useAuth();
  const [view, setView] = useState<AppView>('dashboard');

  const syncFromHash = useCallback(
    (role?: UserRole) => {
      const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] as AppView;
      if (role) {
        if (VALID_VIEWS.has(raw) && isAllowed(role, raw)) {
          setView(raw);
        } else {
          const home = DEFAULT_HOME[role];
          setView(home);
          if (raw !== home) window.history.replaceState(null, '', `#/${home}`);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!profile) return;
    syncFromHash(profile.role);
    const onHash = () => syncFromHash(profile.role);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [profile?.id, profile?.role, syncFromHash]);

  const navigate = useCallback((next: AppView) => {
    setView(next);
    window.location.hash = `#/${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!configured) {
    return (
      <>
        <SetupNeededScreen />
        <Footer />
      </>
    );
  }

  if (!ready) {
    return (
      <LoadingScreen />
    );
  }

  if (!session) {
    return (
      <>
        <AuthScreen />
        <Footer />
      </>
    );
  }

  if (!profile) {
    return (
      <>
        <LoadingScreen compact />
        <div className="center" style={{ margin: '0 auto 2rem' }}>
          <h2>Setting up your account</h2>
          <p>Your profile is not ready yet. Refresh in a few seconds.</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Refresh
          </button>
        </div>
      </>
    );
  }

  if (profile.banned) {
    return (
      <>
        <BannedScreen />
        <Footer />
      </>
    );
  }

  if (!profile.privacy_accepted_at || profile.privacy_version !== APP_CONFIG.POLICY_VERSION) {
    return (
      <>
        <ConsentGate />
        <Footer />
      </>
    );
  }

  const currentView = isAllowed(profile.role, view) ? view : DEFAULT_HOME[profile.role];

  return (
    <>
      <AppShell active={currentView} onNavigate={navigate}>
        {currentView === 'dashboard' && <DashboardView />}
        {currentView === 'list' && <ListFoodView onPublished={() => navigate('mine')} />}
        {currentView === 'mine' && <MyListingsView onGoList={() => navigate('list')} />}
        {currentView === 'feed' && (
          <AvailableFoodView
            onAccepted={() => navigate('pickups')}
            onOpenAssistant={() => navigate('assistant')}
          />
        )}
        {currentView === 'pickups' && <MyPickupsView onGoFeed={() => navigate('feed')} />}
        {currentView === 'shop' && <ShopView onReserved={() => navigate('orders')} />}
        {currentView === 'orders' && <OrdersView onGoShop={() => navigate('shop')} />}
        {currentView === 'nearby' && <NearbyNgosView />}
        {currentView === 'map' && (
          <LiveMapView
            onNavigate={(v) => navigate(v)}
          />
        )}
        {currentView === 'assistant' && (
          <NgoAssistantView onNavigate={(v) => navigate(v)} />
        )}
        {currentView === 'alerts' && <AlertsView onJump={(v) => navigate(v)} />}
        {currentView === 'profile' && <ProfileView onGoPlans={() => navigate('plans')} />}
        {currentView === 'plans' && <PlansView />}
      </AppShell>
      <Footer />
    </>
  );
}
