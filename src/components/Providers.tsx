'use client';

import type { ReactNode } from 'react';
import { AppUIProvider } from './ToastContext';
import { AuthProvider } from './AuthContext';
import { AdminPanel } from './AdminPanel';
import { CookieBar } from './CookieBar';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AppUIProvider>
      <AuthProvider>
        <div id="app">{children}</div>
        <AdminPanel />
        <CookieBar />
      </AuthProvider>
    </AppUIProvider>
  );
}
