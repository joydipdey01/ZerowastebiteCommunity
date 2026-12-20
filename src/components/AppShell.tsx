'use client';

import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from './AuthContext';
import { ThemeLangTools } from './ThemeLangTools';
import type { UserRole } from '@/lib/types';

export type AppView =
  | 'dashboard'
  | 'list'
  | 'mine'
  | 'orders'
  | 'alerts'
  | 'feed'
  | 'pickups'
  | 'shop'
  | 'nearby'
  | 'map'
  | 'assistant'
  | 'profile'
  | 'plans';

const NAV_BY_ROLE: Record<UserRole, Array<[AppView, string]>> = {
  supplier: [
    ['dashboard', 'Impact'],
    ['list', 'List food'],
    ['mine', 'My listings'],
    ['orders', 'Orders'],
    ['nearby', 'Nearby NGOs'],
    ['map', 'Live map']
  ],
  ngo: [
    ['feed', 'Available food'],
    ['pickups', 'My pickups'],
    ['assistant', 'AI Assistant'],
    ['map', 'Live map'],
    ['dashboard', 'Impact']
  ],
  buyer: [
    ['shop', 'Food near you'],
    ['orders', 'My orders'],
    ['nearby', 'Nearby NGOs'],
    ['map', 'Live map'],
    ['dashboard', 'Impact']
  ]
};

export function AppShell({
  active,
  onNavigate,
  children
}: {
  active: AppView;
  onNavigate: (v: AppView) => void;
  children: React.ReactNode;
}) {
  const { profile, unreadCount } = useAuth();
  const [ringing, setRinging] = useState(false);
  const [prevUnread, setPrevUnread] = useState(unreadCount);

  useEffect(() => {
    if (unreadCount > prevUnread) {
      setRinging(true);
      const t = window.setTimeout(() => setRinging(false), 1400);
      setPrevUnread(unreadCount);
      return () => window.clearTimeout(t);
    }
    setPrevUnread(unreadCount);
  }, [unreadCount, prevUnread]);

  if (!profile) return null;
  const displayName = profile.org_name || profile.full_name || 'Me';
  const navItems = NAV_BY_ROLE[profile.role];

  return (
    <>
      <header className="top">
        <div className="top-in">
          <a
            className="brand"
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(navItems[0][0]);
            }}
          >
            <img className="logo" src="/img/logo-128.png" alt="ZeroWasteBite logo" />
            <span>ZeroWasteBite</span>
          </a>
          <nav className="nav" aria-label="Main">
            {navItems.map(([key, label]) => (
              <a
                key={key}
                href={`#/${key}`}
                aria-current={key === active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(key);
                }}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="tools">
            <a
              className={`iconbtn${ringing ? ' bellring' : ''}`}
              href="#/alerts"
              aria-label="Alerts"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('alerts');
              }}
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span className="dot">{unreadCount > 9 ? '9+' : unreadCount}</span>
              )}
            </a>
            <ThemeLangTools />
            <a
              className="iconbtn"
              href="#/profile"
              aria-label="Profile"
              title={displayName}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('profile');
              }}
            >
              {displayName[0]?.toUpperCase() || 'U'}
            </a>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
