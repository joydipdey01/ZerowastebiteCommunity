import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'ZeroWasteBite | Surplus Food Rescue Platform',
  description:
    'ZeroWasteBite connects restaurants, cafes, food vendors and event organisers with nearby NGOs and buyers so surplus food is donated or sold at a discount before it spoils.',
  authors: [{ name: 'Joydip Dey' }],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/img/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/img/favicon-48.png', sizes: '48x48', type: 'image/png' }
    ],
    apple: '/img/apple-touch-icon.png'
  }
};

export const viewport: Viewport = {
  themeColor: '#0F5C46',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('zwb-theme');if(t!=='dark'&&t!=='light'){t='light';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
