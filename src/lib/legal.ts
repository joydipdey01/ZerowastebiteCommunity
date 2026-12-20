import { APP_CONFIG, serviceFeePercentLabel } from './config';

export interface LegalDoc {
  title: string;
  updated: string;
  sections: Array<{ heading: string; paragraphs?: string[]; list?: string[] }>;
}

export function getPrivacyPolicy(): LegalDoc {
  return {
    title: 'Privacy Policy',
    updated: '20 December 2026',
    sections: [
      {
        heading: '1. Who we are',
        paragraphs: [
          'ZeroWasteBite connects food suppliers (restaurants, hotels, cafes, bakeries, caterers and event venues), NGOs and volunteers, and buyers, so surplus food is donated or sold at a discount instead of being thrown away. It is operated by Joydip Dey ("we", "us").'
        ]
      },
      {
        heading: '2. What we collect',
        list: [
          'Account details: your name, role (supplier, NGO or buyer), email address and/or mobile number, and an encrypted password.',
          'Business & NGO details: the business, stall, event or organisation name of suppliers and NGOs, plus NGO base location so nearby users and donors can discover them.',
          'Food listings: food name, quantity, best-before time, pickup address, notes, optional food photo, AI-assisted food recognition metadata, and the original and sale price of discounted food.',
          'Orders & workflows: portions reserved, amounts, pickup verification codes, workflow history events, and statuses.',
          'Location: the address you type, map pin you place, or live coordinates when you press "Use live location" and grant permission. We never track you in the background.',
          'Voice & AI inputs: when you use voice-based listing, food image recognition, or the NGO conversational assistant, only the audio transcript/text command or selected photo is sent through our server to ZeroWasteBite AI, which runs on a third-party AI processing service, to extract structured listing or command data.',
          'Ratings and reports: star ratings, and for a food report, the reason and photo you upload.'
        ]
      },
      {
        heading: '3. Why we use it',
        list: [
          'To create your account, verify you with a one-time code, and keep you signed in.',
          'To automatically match free food listings with the nearest suitable NGOs and display Nearby NGOs to donors and users.',
          'To power the live map, voice-based listing, AI food recognition, natural-language NGO commands, and automatic collection workflow.',
          'To calculate your impact dashboard and keep the platform safe via reviews, ratings, and admin moderation.'
        ]
      },
      {
        heading: '4. Who can see what',
        list: [
          'NGOs see available free listings, locations, supplier names, and ratings.',
          'Suppliers and buyers can see the Nearby NGOs directory (organisation name, address, map location, and completed pickup count). NGO emails and private phone numbers are never publicly listed.',
          'Supplier and NGO phone numbers are shared only after a pickup is accepted or an order is reserved.',
          'Food report photos are private to the reporter and ZeroWasteBite administrators.',
          'We do not sell your data or show advertising.'
        ]
      },
      {
        heading: '5. Services we rely on',
        paragraphs: [
          'Your data is stored and processed by Supabase (database, authentication, realtime, OTP). The site is designed for Vercel hosting. Maps use OpenStreetMap / Leaflet and Nominatim geocoding. Optional ZeroWasteBite AI features run through server-side API routes that use a third-party AI processing service.'
        ]
      },
      {
        heading: '6. Payments',
        paragraphs: [
          'Discounted food is paid for directly between the buyer and the supplier at pickup. We do not collect or store card or bank details.'
        ]
      },
      {
        heading: '7. Cookies and local storage',
        paragraphs: [
          'We use only essential browser storage (sign-in session, theme preference, language selection, and cookie notice dismissal).'
        ]
      },
      {
        heading: '8. Retention and your rights',
        paragraphs: [
          'We keep your data while your account exists. You can edit your details on the Profile page and permanently delete your account, listings, and orders there at any time.'
        ]
      },
      {
        heading: '9. Security',
        paragraphs: [
          'Data is encrypted in transit, passwords are hashed, admin credentials are stored only as bcrypt hashes in the database, API keys remain server-side in environment variables, and Row Level Security ensures users only access authorized data.'
        ]
      },
      {
        heading: '10. Children',
        paragraphs: ['ZeroWasteBite is for people aged 18 and over.']
      },
      {
        heading: '11. Changes and contact',
        paragraphs: [
          `If this policy changes in a meaningful way we will ask for your consent again. Questions: ${APP_CONFIG.SUPPORT_EMAIL}.`
        ]
      }
    ]
  };
}

export function getTermsDoc(): LegalDoc {
  return {
    title: 'Terms of Use',
    updated: '20 December 2026',
    sections: [
      {
        heading: '1. Purpose',
        paragraphs: [
          'ZeroWasteBite connects suppliers, NGOs and buyers to rescue surplus food. We do not prepare, inspect, store, sell, transport or deliver food, and we are not a party to any donation or sale.'
        ]
      },
      {
        heading: '2. Food safety',
        paragraphs: [
          'Suppliers must list only food that is safe to eat, accurately described, and within its best-before time. AI food recognition and voice parsing are assistive tools — suppliers must always verify every field before publishing. NGOs and buyers must inspect food on collection.'
        ]
      },
      {
        heading: '3. Accounts and NGO location',
        paragraphs: [
          'Provide accurate details and keep your password private. Suppliers must give their business, stall or event name. NGOs must provide their organisation name and accurate base location so donors and users can discover nearby NGOs and smart matching can coordinate pickups.'
        ]
      },
      {
        heading: '4. Free donations',
        paragraphs: [
          'Donations are always free for NGOs. NGOs must distribute donated food free of charge and must not resell it.'
        ]
      },
      {
        heading: '5. Discounted sales and fees',
        paragraphs: [
          `Suppliers set the original and sale price. Payment is made directly at pickup. ZeroWasteBite charges the supplier a service fee on each completed sale (currently ${serviceFeePercentLabel()}% of the sale value).`
        ]
      },
      {
        heading: '6. Future roadmap',
        paragraphs: [
          'Home delivery and automated AI listing verification checks are planned for the future and are not active yet.'
        ]
      },
      {
        heading: '7. Reports, ratings and warnings',
        paragraphs: [
          'After accepting or buying food you can rate it and report spoiled food with a photo and reason. Admin decisions on spoiled food or fake reports are final and may lead to warnings or permanent removal.'
        ]
      },
      {
        heading: '8. Liability',
        paragraphs: [
          'The service is provided "as is". To the extent allowed by law, we are not liable for the quality of donated or sold food or arrangements between users.'
        ]
      }
    ]
  };
}

export function getCookiesDoc(): LegalDoc {
  return {
    title: 'Cookie Policy',
    updated: '20 December 2026',
    sections: [
      {
        heading: '1. What this covers',
        paragraphs: [
          'Cookies and similar browser storage are small pieces of data saved on your device. ZeroWasteBite uses only essential ones needed to run the site.'
        ]
      },
      {
        heading: '2. What we store',
        list: [
          'Sign-in session (set by Supabase): keeps you logged in.',
          'zwb-theme: remembers your light or dark mode.',
          'zwb-lang: remembers your language choice (English, Hindi, Bengali).',
          'zwb-cookies: remembers that you closed the cookie notice.'
        ]
      },
      {
        heading: '3. What we do not use',
        paragraphs: ['We do not use advertising, analytics or tracking cookies.']
      },
      {
        heading: '4. Contact',
        paragraphs: [`Questions: ${APP_CONFIG.SUPPORT_EMAIL}.`]
      }
    ]
  };
}
