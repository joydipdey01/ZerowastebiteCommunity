# ZeroWasteBite

**Rescue food. Reduce waste. Make food affordable.**

ZeroWasteBite is a real-time food rescue platform built with **Next.js (App Router)**, **TypeScript**, **Supabase**, **Leaflet / OpenStreetMap**, and **ZeroWasteBite AI** (server-side AI routes). It connects food suppliers (restaurants, cafes, caterers, bakeries, food vendors, and event organisers) with nearby NGOs and budget buyers before surplus food spoils.

---

## Future Plans

- **Home delivery:** We will add home delivery in the future so buyers can receive discounted surplus meals directly at their doorstep through delivery partners.
- **Automated AI listing checks:** We will integrate AI in the future so that AI can automatically check the listings for safety, completeness, pricing accuracy, and policy compliance before they go live.

---

## Key Features Included

1. **Voice-based food listing:** Restaurant owners and suppliers can speak in English, Hindi, or Bengali to auto-fill surplus food listings.
2. **AI food recognition:** Upload or take a photo of surplus food and ZeroWasteBite AI helps identify the dish, category, estimated servings, weight, dietary label, and handling notes.
3. **Smart NGO matching:** Automatically locates and alerts the nearest suitable NGOs within 50 km whenever a free donation is published, with match scores and AI coordination briefs.
4. **Nearby NGOs directory & NGO signup location:** NGOs set their base location (address, live GPS, or interactive map pin) during account creation. Suppliers and buyers can click **Nearby NGOs** to browse and view distance-sorted NGOs on a live map.
5. **Live map interface:** Interactive real-time map displaying available free donations, discounted meals, and nearby NGO collection hubs with layer toggles and instant directions.
6. **Conversational interface (NGO natural-language commands):** NGOs can type or speak natural-language commands to search, filter, accept donations, confirm collections, and mark distributions complete.
7. **Smart workflow coordination:** Tracks every donation automatically through `Listed → Matched → Accepted → Collected → Distributed`, complete with auto-generated pickup verification codes, real-time alerts, and an audit timeline.
8. **Hidden secure admin panel:** Press and hold an empty area of any page for **2 seconds** to open the admin login modal. Admin credentials are never stored in the frontend code — they are verified inside Supabase using bcrypt hashes.
9. **Original look, dark mode & multilingual support:** Preserves the exact visual identity, typography (`Bricolage Grotesque` & `Hanken Grotesk`), emerald/amber color palette, animated circular theme switch, password eye toggle, button ripple effects, and English / Hindi / Bengali switcher.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Database, Auth & Realtime:** Supabase (`supabase/shqema.sql` and `supabase/admin.sql`)
- **Live Maps & Geocoding:** Leaflet + OpenStreetMap + Nominatim (no paid map API key needed)
- **AI (Server-Side Only):** ZeroWasteBite AI via `/api/ai/*` routes (model chosen on the server, never sent to the browser)
- **Hosting:** Ready for Vercel deployment

---

## Setup Instructions

### 1. Set up Supabase database
1. Create a new Supabase project.
2. Open **SQL Editor → New query** and run the full contents of `supabase/shqema.sql`.
3. Open a new SQL query and run `supabase/admin.sql` after replacing:
   - `CHANGE_ME_ADMIN_ID`
   - `CHANGE_ME_ADMIN_KEY`
   - `CHANGE_ME_PASSWORD`
   Only bcrypt hashes are stored in the database. Never commit real admin credentials to git.

### 2. Configure environment variables (`.env.local` and Vercel)
Copy `.env.example` to `.env.local` (or add these in **Vercel Project Settings → Environment Variables**):

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
GROQ_API_KEY=your_groq_api_key
```

> **Note on AI:** every AI request goes through `src/lib/groq.ts` on the server. The user only ever sees the name "ZeroWasteBite AI". `GROQ_API_KEY` (and the optional `GROQ_MODEL`) are only read inside the `/api/ai/*` routes and are never exposed to the browser. AI output follows the app language (English by default, Hindi or Bengali).

### 3. Run locally

```bash
npm install
npm run dev
```

### 4. Deploy to Vercel
Import the repository into Vercel, add the environment variables above, and deploy. Vercel automatically detects Next.js using `vercel.json`.

---

## Hidden Admin Panel

- Open any page of the site.
- Press and hold an **empty area** of the page (not a button, card, text, or input) for **2 seconds**.
- Enter the **Admin ID**, **Admin key**, and **Password** you configured in `supabase/admin.sql`.
- Manage platform overview, food reports with private photos, user warnings/bans/edits, raw table editor (including `workflow_events`), and broadcast messages/popups.

---

## License & Notice

&copy; Joydip Dey. All rights reserved. Suppliers are responsible for the safety and quality of the food they list.
