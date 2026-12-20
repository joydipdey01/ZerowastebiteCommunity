'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Mic, MicOff, Navigation, Sparkles, Wand2 } from 'lucide-react';
import { translatePhrase } from '@/lib/i18n-engine';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { LiveMap } from '../LiveMap';
import { APP_CONFIG, serviceFeePercentLabel } from '@/lib/config';
import {
  compressImage,
  defaultBestBeforeLocal,
  forwardGeocode,
  getBrowserLocation,
  normPhone,
  reverseGeocode
} from '@/lib/utils';
import type { AiFoodSummary, FoodCategory, ListingKind } from '@/lib/types';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function dietClass(d?: string): string {
  const t = (d || '').toLowerCase();
  if (/non[\s_-]?veg/.test(t)) return 'nonveg';
  if (/vegan|veg/.test(t)) return 'veg';
  return 'warn';
}

export function ListFoodView({ onPublished }: { onPublished: () => void }) {
  const { sb, profile, bumpDataVersion } = useAuth();
  const { toast, lang } = useAppUI();
  const tr = (text: string) => translatePhrase(text, lang) ?? text;

  const [kind, setKind] = useState<ListingKind>('free');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FoodCategory>('cooked');
  const [servings, setServings] = useState('');
  const [weight, setWeight] = useState('');
  const [origPrice, setOrigPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [bestBefore, setBestBefore] = useState(() => defaultBestBeforeLocal(4));
  const [address, setAddress] = useState(profile?.address || '');
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(
    profile?.lat != null && profile?.lng != null ? { lat: profile.lat, lng: profile.lng } : null
  );
  const [locNote, setLocNote] = useState(
    profile?.lat != null ? 'Using your saved location (tap map to adjust).' : 'Type the exact address, pin on the map, or use live location.'
  );
  const [geoQuery, setGeoQuery] = useState(''); // English search text for an address filled by voice
  const [phone, setPhone] = useState(profile?.phone || '');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  // Voice-based food listing state
  const [recording, setRecording] = useState(false);
  const SPEECH_FOR_LANG = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' } as const;
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN' | 'bn-IN'>(SPEECH_FOR_LANG[lang]);
  const [transcript, setTranscript] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceSummary, setVoiceSummary] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  // AI food recognition (vision) state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [visionBusy, setVisionBusy] = useState(false);
  const [aiSummary, setAiSummary] = useState<AiFoodSummary | null>(null);
  const [photoName, setPhotoName] = useState('');

  // Fields that were written by the AI (not typed by the user) are re-translated when the app language changes.
  const titleAi = useRef(false);
  const notesAi = useRef(false);
  const addressAi = useRef(false);
  const prevLang = useRef(lang);
  const translateReq = useRef(0);
  const [translating, setTranslating] = useState(false);

  // The speech / AI language follows the app language (English by default); it can still be changed in the dropdown.
  useEffect(() => {
    setVoiceLang(SPEECH_FOR_LANG[lang]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // When the app language changes, translate everything the AI wrote so the whole page switches language.
  useEffect(() => {
    if (prevLang.current === lang) return;
    prevLang.current = lang;

    const items: Record<string, string> = {};
    if (aiSummary?.title) items.ai_title = aiSummary.title;
    if (aiSummary?.freshness_note) items.ai_fresh = aiSummary.freshness_note;
    if (aiSummary?.safety_notes) items.ai_safety = aiSummary.safety_notes;
    if (voiceSummary) items.voice_summary = voiceSummary;
    if (titleAi.current && title) items.title = title;
    if (notesAi.current && notes) items.notes = notes;
    if (addressAi.current && address) items.address = address;
    if (!Object.keys(items).length) return;

    const id = ++translateReq.current;
    setTranslating(true);
    fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: lang, items })
    })
      .then((r) => r.json())
      .then((d) => {
        if (id !== translateReq.current || !d?.items) return;
        const t = d.items as Record<string, string>;
        setAiSummary((prev) =>
          prev
            ? {
                ...prev,
                title: t.ai_title ?? prev.title,
                freshness_note: t.ai_fresh ?? prev.freshness_note,
                safety_notes: t.ai_safety ?? prev.safety_notes
              }
            : prev
        );
        if (t.voice_summary) setVoiceSummary(t.voice_summary);
        if (t.title && titleAi.current) setTitle(t.title);
        if (t.notes && notesAi.current) setNotes(t.notes);
        if (t.address && addressAi.current) setAddress(t.address);
      })
      .catch(() => {})
      .finally(() => {
        if (id === translateReq.current) setTranslating(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  if (!profile) return null;

  const setQuickHours = (hours: number) => {
    setBestBefore(defaultBestBeforeLocal(hours));
  };

  const toggleVoice = () => {
    if (recording) {
      recRef.current?.stop();
      setRecording(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      toast('Live microphone dictation is not supported in this browser. Type your description below and tap Auto-fill listing from voice.', true);
      return;
    }
    const rec = new SR();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let text = '';
      for (let i = 0; i < ev.results.length; i++) {
        text += ev.results[i][0].transcript + ' ';
      }
      setTranscript(text.trim());
    };
    rec.onerror = (ev) => {
      setRecording(false);
      toast(`Microphone error: ${ev.error}`, true);
    };
    rec.onend = () => setRecording(false);
    recRef.current = rec;
    setRecording(true);
    rec.start();
  };

  const parseVoiceTranscript = async () => {
    if (transcript.trim().length < 3) {
      toast('Speak or type a short food description first.', true);
      return;
    }
    setVoiceBusy(true);
    try {
      const res = await fetch('/api/ai/voice-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          language: voiceLang,
          nowLocal: defaultBestBeforeLocal(0),
          weekday: new Date().toLocaleDateString('en-US', { weekday: 'long' })
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice parsing failed.');
      const r = data.result;
      if (r.title) {
        setTitle(r.title);
        titleAi.current = true;
      }
      if (r.category) setCategory(r.category);
      if (r.servings != null) setServings(String(r.servings));
      if (r.weight_kg != null) setWeight(String(r.weight_kg));
      if (r.kind) setKind(r.kind);
      if (r.orig_price != null) setOrigPrice(String(r.orig_price));
      if (r.price != null) setSalePrice(String(r.price));
      if (r.best_before_local) setBestBefore(r.best_before_local);
      else if (r.hours_valid != null) setQuickHours(Number(r.hours_valid));
      if (r.notes) {
        setNotes(r.notes);
        notesAi.current = true;
      }
      if (r.contact_phone) setPhone(r.contact_phone);
      if (r.pickup_address) {
        setAddress(r.pickup_address);
        addressAi.current = true;
        setGeoQuery(r.pickup_address_en || r.pickup_address);
        setLoc(null); // do not keep an old saved pin for a newly spoken address
        setLocNote('Address added from your voice note. Finding it on the map…');
        const g = await forwardGeocode(r.pickup_address_en || r.pickup_address);
        if (g) {
          setLoc({ lat: g.lat, lng: g.lng });
          setLocNote('Address added from your voice note and pinned on the map. Tap the map to adjust.');
        } else {
          setLocNote('Address added from your voice note. Tap the map to pin the exact spot.');
        }
      }
      setVoiceSummary(r.summary || null);
      toast('Listing form auto-filled from your voice note!');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not parse voice note.', true);
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleFoodImage = async (file?: File | null) => {
    if (!file) return;
    setVisionBusy(true);
    try {
      const dataUrl = await compressImage(file, 900, 380000);
      setPhotoPreview(dataUrl);

      const res = await fetch('/api/ai/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl, language: lang })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI vision failed.');

      const r = data.result as AiFoodSummary;
      setAiSummary(r);
      if (r.title) {
        setTitle(r.title);
        titleAi.current = true;
      }
      if (r.category) setCategory(r.category);
      if (r.estimated_servings && !servings) setServings(String(r.estimated_servings));
      if (r.estimated_weight_kg && !weight) setWeight(String(r.estimated_weight_kg));
      const extraNote = [r.dietary ? tr(r.dietary) : '', r.safety_notes].filter(Boolean).join(' · ');
      if (extraNote && !notes) {
        setNotes(extraNote.slice(0, 500));
        notesAi.current = true;
      }
      toast('Food identified! Please verify details before publishing.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'AI food recognition failed.', true);
    } finally {
      setVisionBusy(false);
    }
  };

  const handleUseLocation = async () => {
    try {
      const c = await getBrowserLocation();
      setLoc({ lat: c.latitude, lng: c.longitude });
      setGeoQuery('');
      setLocNote('Live location added.');
      const a = await reverseGeocode(c.latitude, c.longitude);
      if (a) {
        setAddress(a);
        addressAi.current = false;
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not get location.', true);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      const best = new Date(bestBefore);
      if (!(best > new Date())) throw new Error('Best-before time must be in the future.');
      const srv = parseInt(servings, 10);
      if (!(srv >= 1)) throw new Error('Enter the number of servings.');
      if (address.trim().length < 5) throw new Error('Enter the pickup address.');
      if (phone.trim().length < 8) throw new Error('Enter a contact number.');
      const orig = Number(origPrice);
      const sp = Number(salePrice);
      if (kind === 'discount' && !(orig > 0 && sp > 0 && sp < orig)) {
        throw new Error('Enter an original price and a lower sale price.');
      }

      let lat = loc?.lat ?? null;
      let lng = loc?.lng ?? null;
      if (lat == null) {
        const g = (geoQuery && (await forwardGeocode(geoQuery))) || (await forwardGeocode(address.trim()));
        if (g) {
          lat = g.lat;
          lng = g.lng;
        }
      }

      const { data, error } = await sb
        .from('donations')
        .insert({
          donor_id: profile.id,
          title: title.trim(),
          category,
          servings: srv,
          weight_kg: weight ? Number(weight) : null,
          notes: notes.trim() || null,
          address: address.trim(),
          lat,
          lng,
          best_before: best.toISOString(),
          kind,
          orig_price: kind === 'discount' ? orig : null,
          price: kind === 'discount' ? sp : null,
          ai_food_summary: aiSummary || null,
          photo_thumb: photoPreview || null
        })
        .select('id, matched_ngo_ids')
        .single();
      if (error) throw error;

      await sb.from('donation_contacts').insert({
        donation_id: data.id,
        phone: normPhone(APP_CONFIG.DEFAULT_COUNTRY_CODE, phone).slice(0, 20)
      });

      bumpDataVersion();
      toast(
        kind === 'free'
          ? 'Listing published! Smart matching alerted nearby NGOs automatically.'
          : 'Listing published. Nearby buyers can now reserve it.'
      );
      onPublished();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not publish listing.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>List surplus food</h1>
          <p>Speak, snap a photo, or fill manually — nearby NGOs are matched automatically.</p>
        </div>
      </div>

      {/* Voice + AI Vision Assist Grid */}
      {translating && (
        <p className="hint" role="status">
          Translating AI results…
        </p>
      )}
      <div className="ai-grid">
        <section className="ai-panel">
          <div className="ai-head">
            <h3>
              <Mic size={18} /> Voice-based food listing
            </h3>
            <span className="model-badge" data-no-translate>
              <Sparkles size={12} style={{ verticalAlign: '-1px' }} /> ZeroWasteBite AI
            </span>
          </div>
          <p className="hint" style={{ marginTop: 0 }}>
            Speak in English, Hindi or Bengali. Say the food, servings, pickup time and pickup
            place — e.g. “30 plates veg biryani free, pickup before 9 PM at Main Road, Kharagpur.”
          </p>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn sm mic-btn${recording ? ' recording' : ''}`}
              onClick={toggleVoice}
            >
              {recording ? <MicOff size={15} /> : <Mic size={15} />}
              {recording ? 'Stop recording' : 'Start speaking'}
            </button>
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'hi-IN' | 'bn-IN')}
              style={{ width: 'auto', padding: '.48rem .7rem', fontSize: '.86rem' }}
              aria-label="Speech language"
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="bn-IN">বাংলা</option>
            </select>
          </div>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Your spoken text appears here (you can also edit or type it)..."
            style={{ minHeight: 68 }}
          />
          <button
            type="button"
            className="btn ghost sm"
            onClick={parseVoiceTranscript}
            disabled={voiceBusy}
            aria-busy={voiceBusy}
          >
            <Wand2 size={15} /> Auto-fill listing from voice
          </button>
          {voiceSummary && <div className="ai-result">{voiceSummary}</div>}
        </section>

        <section className="ai-panel">
          <div className="ai-head">
            <h3>
              <Camera size={18} /> AI food recognition
            </h3>
            <span className="model-badge" data-no-translate>
              <Sparkles size={12} style={{ verticalAlign: '-1px' }} /> ZeroWasteBite AI
            </span>
          </div>
          <p className="hint" style={{ marginTop: 0 }}>
            Upload or take a photo of the surplus food. AI helps identify the dish, category,
            servings, and handling notes.
          </p>
          <div className="file-row">
            <label className="btn ghost sm file-btn" aria-busy={visionBusy}>
              <Camera size={15} /> Choose photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="file-hidden"
                onChange={(e) => {
                  setPhotoName(e.target.files?.[0]?.name || '');
                  handleFoodImage(e.target.files?.[0]);
                }}
                disabled={visionBusy}
                aria-label="Upload food photo for AI recognition"
              />
            </label>
            <span className="hint" style={{ margin: 0 }}>
              {photoName || 'No photo chosen'}
            </span>
          </div>
          {photoPreview && (
            <img src={photoPreview} alt="Uploaded food preview" className="ai-preview" />
          )}
          {visionBusy && <p className="hint">Analyzing photo…</p>}
          {aiSummary && (
            <div className="ai-result">
              <strong>
                <Sparkles size={14} style={{ verticalAlign: 'text-bottom' }} /> {aiSummary.title}
              </strong>{' '}
              <span className={`chip ${dietClass(aiSummary.dietary)}`}>
                {aiSummary.dietary ? tr(aiSummary.dietary) : aiSummary.category}
              </span>
              <div style={{ marginTop: '.3rem' }}>
                {`${tr('Est.')} ${aiSummary.estimated_servings} ${tr('servings')} · ${aiSummary.estimated_weight_kg} kg · ${tr('Confidence')}: ${tr(String(aiSummary.confidence || ''))}`}
              </div>
              {aiSummary.freshness_note && (
                <div className="hint" style={{ marginTop: '.25rem' }}>
                  {aiSummary.freshness_note}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <form className="card formcard" onSubmit={handleSubmit}>
        <fieldset>
          <legend>Listing type</legend>
          <div className="seg">
            <label>
              <input
                type="radio"
                name="kind"
                checked={kind === 'free'}
                onChange={() => setKind('free')}
              />
              <span>Free donation</span>
            </label>
            <label>
              <input
                type="radio"
                name="kind"
                checked={kind === 'discount'}
                onChange={() => setKind('discount')}
              />
              <span>Discounted sale</span>
            </label>
          </div>
          {kind === 'free' ? (
            <p className="hint">
              Free listings automatically run Smart NGO Matching and alert nearby NGOs.
            </p>
          ) : (
            <p className="hint">
              Discounted listings appear to nearby buyers. {serviceFeePercentLabel()}% service fee
              on each sale.
            </p>
          )}
        </fieldset>

        <div className="field">
          <label htmlFor="lt">Food name</label>
          <input
            id="lt"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              titleAi.current = false;
            }}
            maxLength={120}
            placeholder="e.g. Vegetable biryani"
            required
          />
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="lc">Category</label>
            <select
              id="lc"
              value={category}
              onChange={(e) => setCategory(e.target.value as FoodCategory)}
            >
              <option value="cooked">Cooked meals</option>
              <option value="packaged">Packaged food</option>
              <option value="bakery">Bakery</option>
              <option value="produce">Fruit and vegetables</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="ls">Servings (plates)</label>
            <input
              id="ls"
              type="number"
              min={1}
              max={10000}
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="lw">Weight in kg (optional)</label>
          <input
            id="lw"
            type="number"
            min="0.1"
            step="0.1"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
          <p className="hint">Leave blank and we estimate {APP_CONFIG.KG_PER_SERVING} kg per serving.</p>
        </div>

        {kind === 'discount' && (
          <div className="row">
            <div className="field">
              <label htmlFor="lop">Original price per portion (₹)</label>
              <input
                id="lop"
                type="number"
                min={1}
                step={1}
                value={origPrice}
                onChange={(e) => setOrigPrice(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lsp">Sale price per portion (₹)</label>
              <input
                id="lsp"
                type="number"
                min={1}
                step={1}
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="lb">Best before</label>
          <input
            id="lb"
            type="datetime-local"
            value={bestBefore}
            onChange={(e) => setBestBefore(e.target.value)}
            required
          />
          <div className="chips" role="group" aria-label="Quick best-before">
            {[1, 2, 4, 6, 12].map((h) => (
              <button key={h} type="button" onClick={() => setQuickHours(h)}>
                {h} hour{h > 1 ? 's' : ''}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="la">Pickup address</label>
          <textarea
            id="la"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              addressAi.current = false;
              setGeoQuery('');
            }}
            maxLength={300}
            placeholder="Building, street, area, city"
            required
          />
          <div className="chips" style={{ marginBottom: '.6rem' }}>
            <button type="button" onClick={handleUseLocation}>
              <Navigation size={14} /> Use live location
            </button>
          </div>
          <div className="map-shell">
            <LiveMap
              compact
              pickMode
              pickedLocation={loc}
              onPick={async (lat, lng) => {
                setLoc({ lat, lng });
                setGeoQuery('');
                setLocNote(`Pinned at ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
                const a = await reverseGeocode(lat, lng);
                if (a) {
        setAddress(a);
        addressAi.current = false;
      }
              }}
            />
          </div>
          <p className="hint">{locNote}</p>
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="lph">Contact number</label>
            <input
              id="lph"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <p className="hint">Shared only with the NGO that accepts or buyer who reserves.</p>
          </div>
          <div className="field">
            <label htmlFor="lnt">Notes (optional)</label>
            <input
              id="lnt"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                notesAi.current = false;
              }}
              maxLength={500}
              placeholder="Veg only, bring containers"
            />
          </div>
        </div>

        <button className="btn" disabled={busy} aria-busy={busy}>
          Publish listing
        </button>
      </form>
    </div>
  );
}
