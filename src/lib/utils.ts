import { APP_CONFIG } from './config';

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function normPhone(cc: string, v: string): string {
  const d = String(v).replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d;
  return cc + d.replace(/^0+/, '');
}

export function parseIdent(raw: string): { email: string } | { phone: string } {
  const v = raw.trim();
  if (isEmail(v)) return { email: v.toLowerCase() };
  const p = normPhone(APP_CONFIG.DEFAULT_COUNTRY_CODE, v);
  if (!/^\+\d{8,15}$/.test(p)) {
    throw new Error('Enter a valid email address or mobile number.');
  }
  return { phone: p };
}

export function pwCheck(p: string, c: string): void {
  if (p.length < 8 || !/\d/.test(p) || !/[A-Za-z]/.test(p)) {
    throw new Error('Password needs at least 8 characters with letters and numbers.');
  }
  if (p !== c) {
    throw new Error('Passwords do not match.');
  }
}

export function friendlyError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e || 'Something went wrong.');
  if (/invalid login/i.test(msg)) return new Error('Incorrect email/mobile or password.');
  if (/not confirmed/i.test(msg))
    return new Error('Verify your account first. Use "Forgot password" to get a new code if needed.');
  if (/expired|invalid/i.test(msg) && /token|otp|code/i.test(msg))
    return new Error('That code is wrong or has expired. Request a new one.');
  if (/already registered|already been registered/i.test(msg))
    return new Error('An account with these details already exists. Log in instead.');
  if (/rate limit|too many|seconds/i.test(msg))
    return new Error('Too many attempts. Please wait a minute and try again.');
  return new Error(msg);
}

export function timeLeftLabel(ms: number): string {
  if (ms <= 0) return 'Expired';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h >= 24
    ? `${Math.floor(h / 24)}d ${h % 24}h left`
    : h
      ? `${h}h ${m}m left`
      : `${m}m ${s % 60}s left`;
}

export function urgencyLevel(ms: number): 'gone' | 'hot' | 'soon' | 'fresh' {
  return ms <= 0 ? 'gone' : ms < 36e5 ? 'hot' : ms < 108e5 ? 'soon' : 'fresh';
}

export function haversineKm(a: number, b: number, c: number, d: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const u = r(c - a);
  const v = r(d - b);
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(Math.sin(u / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(v / 2) ** 2)
      )
    )
  );
}

export function fmtNum(n: number | string | null | undefined): string {
  return Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

export function fmtInr(n: number | string | null | undefined): string {
  return '₹' + fmtNum(n);
}

export function fmtDate(iso: string, p: 'day' | 'month' | 'year'): string {
  const d = new Date(iso);
  if (p === 'year') return String(d.getFullYear());
  if (p === 'month')
    return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function timeAgo(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  return new Date(iso).toLocaleDateString('en-IN');
}

export function googleMapsLink(loc: { lat?: number | null; lng?: number | null; address?: string | null }): string {
  if (loc.lat != null && loc.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address || '')}`;
}

export function getBrowserLocation(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error('Location is not supported on this device.'));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === 1
              ? 'Location permission denied. Type the address or pick a point on the map.'
              : 'Could not get your location. Type the address or pick a point on the map.'
          )
        ),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`
    );
    const j = await r.json();
    return j.display_name || '';
  } catch {
    return '';
  }
}

export async function forwardGeocode(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`
    );
    const j = await r.json();
    return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon) } : null;
  } catch {
    return null;
  }
}

export async function compressImage(
  file: File,
  maxDim = 1000,
  maxChars = 560000
): Promise<string> {
  if (!file) throw new Error('Choose an image file.');
  if (!/^image\//.test(file.type)) throw new Error('Choose an image file.');
  if (file.size > 15 * 1024 * 1024) throw new Error('The photo must be under 15 MB.');

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the photo.'));
    r.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('This photo could not be opened. Try a JPG or PNG.'));
    i.src = dataUrl;
  });

  const k = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * k));
  canvas.height = Math.max(1, Math.round(img.height * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process image.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  for (const q of [0.78, 0.65, 0.5, 0.38]) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= maxChars) return out;
  }
  throw new Error('The photo is too large. Try a smaller one.');
}

export function defaultBestBeforeLocal(hoursAhead = 4): string {
  const d = new Date(Date.now() + hoursAhead * 36e5 - new Date().getTimezoneOffset() * 6e4);
  return d.toISOString().slice(0, 16);
}
