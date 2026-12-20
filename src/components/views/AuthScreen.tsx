'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { MapPin, Navigation } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { ThemeLangTools } from '../ThemeLangTools';
import { PasswordInput } from '../PasswordInput';
import { LiveMap } from '../LiveMap';
import { APP_CONFIG } from '@/lib/config';
import { getPrivacyPolicy } from '@/lib/legal';
import {
  fmtNum,
  forwardGeocode,
  friendlyError,
  getBrowserLocation,
  isEmail,
  normPhone,
  parseIdent,
  pwCheck,
  reverseGeocode
} from '@/lib/utils';
import type { PlatformTotals, UserRole } from '@/lib/types';

type AuthMode = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';

export function AuthScreen({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const { sb, setResetting } = useAuth();
  const { toast } = useAppUI();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [totals, setTotals] = useState<PlatformTotals | null>(null);
  const [busy, setBusy] = useState(false);

  // Login / Forgot
  const [loginId, setLoginId] = useState('');
  const [loginPw, setLoginPw] = useState('');

  // Signup
  const [role, setRole] = useState<UserRole>('buyer');
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phoneOpt, setPhoneOpt] = useState('');
  const [cc, setCc] = useState('+91');
  const [phone, setPhone] = useState('');
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [agree, setAgree] = useState(false);

  // Location fields (REQUIRED for NGO signup so donors & users can find nearby NGOs!)
  const [address, setAddress] = useState('');
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locNote, setLocNote] = useState(
    'Set your base address or pin on the map so donors and users can find your NGO.'
  );
  const [locBusy, setLocBusy] = useState(false);

  // Verification / Reset flow
  const [flow, setFlow] = useState<{ kind: 'signup' | 'reset'; email?: string; phone?: string } | null>(null);
  const [code, setCode] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');

  useEffect(() => {
    if (!sb) return;
    sb.rpc('platform_totals').then(({ data }) => {
      const row = Array.isArray(data) ? data[0] : null;
      if (row) setTotals(row as PlatformTotals);
    });
  }, [sb]);

  const handleUseLiveLocation = async () => {
    setLocBusy(true);
    try {
      const coords = await getBrowserLocation();
      setLoc({ lat: coords.latitude, lng: coords.longitude });
      setLocNote('Live GPS location captured.');
      const addr = await reverseGeocode(coords.latitude, coords.longitude);
      if (addr) setAddress(addr);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not get location.', true);
    } finally {
      setLocBusy(false);
    }
  };

  const handleMapPick = async (lat: number, lng: number) => {
    setLoc({ lat, lng });
    setLocNote(`Pinned at ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    const addr = await reverseGeocode(lat, lng);
    if (addr) setAddress(addr);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      const ident = parseIdent(loginId);
      const { error } = await sb.auth.signInWithPassword({ ...ident, password: loginPw });
      if (error) throw friendlyError(error);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      if (!name.trim()) throw new Error('Enter your name.');
      pwCheck(pw1, pw2);
      if (!agree) throw new Error('Please accept the Terms of Use and Privacy Policy.');
      if (role !== 'buyer' && !org.trim()) {
        throw new Error(
          role === 'ngo'
            ? 'Enter your organisation name.'
            : 'Enter your business, stall or event name.'
        );
      }

      let finalAddress = address.trim();
      let finalLat = loc?.lat ?? null;
      let finalLng = loc?.lng ?? null;

      if (role === 'ngo') {
        if (finalAddress.length < 5 && finalLat == null) {
          throw new Error(
            'NGO accounts must enter their base location (address or map pin) so donors and users can find nearby NGOs.'
          );
        }
        if (finalLat == null && finalAddress.length >= 5) {
          const geo = await forwardGeocode(finalAddress);
          if (geo) {
            finalLat = geo.lat;
            finalLng = geo.lng;
          }
        }
        if (!finalAddress && finalLat != null && finalLng != null) {
          finalAddress = `${finalLat.toFixed(5)}, ${finalLng.toFixed(5)}`;
        }
      } else if (finalAddress.length >= 5 && finalLat == null) {
        const geo = await forwardGeocode(finalAddress);
        if (geo) {
          finalLat = geo.lat;
          finalLng = geo.lng;
        }
      }

      const meta: Record<string, string | number | null> = {
        role,
        full_name: name.trim(),
        org_name: role === 'buyer' ? '' : org.trim(),
        address: finalAddress || null,
        lat: finalLat,
        lng: finalLng
      };

      let cred: { email: string } | { phone: string };
      if (method === 'email') {
        const cleanEmail = email.trim().toLowerCase();
        if (!isEmail(cleanEmail)) throw new Error('Enter a valid email address.');
        cred = { email: cleanEmail };
        if (phoneOpt.trim()) meta.phone = normPhone(cc, phoneOpt);
      } else {
        const cleanPhone = normPhone(cc, phone);
        if (!/^\+\d{8,15}$/.test(cleanPhone)) throw new Error('Enter a valid mobile number.');
        cred = { phone: cleanPhone };
      }

      const { data, error } = await sb.auth.signUp({
        ...cred,
        password: pw1,
        options: { data: meta }
      });
      if (error) throw friendlyError(error);
      if (!data.session) {
        setFlow({ kind: 'signup', ...cred });
        setCode('');
        setMode('verify');
        toast(`Code sent. Check your ${method === 'email' ? 'email.' : 'messages.'}`);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Signup failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb || !flow) return;
    setBusy(true);
    try {
      const token = code.trim();
      const { error } = await sb.auth.verifyOtp(
        flow.email
          ? { email: flow.email, token, type: 'signup' }
          : { phone: flow.phone!, token, type: 'sms' }
      );
      if (error) throw friendlyError(error);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verification failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      const id = parseIdent(loginId);
      const { error } =
        'email' in id
          ? await sb.auth.resetPasswordForEmail(id.email)
          : await sb.auth.signInWithOtp({ phone: id.phone, options: { shouldCreateUser: false } });
      if (error && !/signups not allowed|not found/i.test(error.message)) {
        throw friendlyError(error);
      }
      setFlow({ kind: 'reset', ...id });
      setCode('');
      setMode('reset');
      toast('If the account exists, a code is on its way.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Request failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb || !flow) return;
    setBusy(true);
    setResetting(true);
    try {
      pwCheck(newPw, newPwConfirm);
      const token = code.trim();
      const { error } = await sb.auth.verifyOtp(
        flow.email
          ? { email: flow.email, token, type: 'recovery' }
          : { phone: flow.phone!, token, type: 'sms' }
      );
      if (error) throw friendlyError(error);
      const u = await sb.auth.updateUser({ password: newPw });
      if (u.error) throw u.error;
      await sb.auth.signOut();
      setFlow(null);
      setNewPw('');
      setNewPwConfirm('');
      toast('Password updated. Log in with your new password.');
      setMode('login');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Password reset failed.', true);
    } finally {
      setResetting(false);
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!sb || !flow) return;
    try {
      const res =
        flow.kind === 'reset'
          ? flow.email
            ? await sb.auth.resetPasswordForEmail(flow.email)
            : await sb.auth.signInWithOtp({ phone: flow.phone!, options: { shouldCreateUser: false } })
          : await sb.auth.resend(
              flow.email ? { type: 'signup', email: flow.email } : { type: 'sms', phone: flow.phone! }
            );
      if (res.error) throw friendlyError(res.error);
      toast('New code sent.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not resend code.', true);
    }
  };

  return (
    <div className="auth">
      <aside className="brandpanel">
        <a
          className="brand"
          href="#/login"
          onClick={(e) => {
            e.preventDefault();
            setMode('login');
          }}
        >
          <img className="logo" src="/img/logo-192.png" alt="ZeroWasteBite logo" />
          ZeroWasteBite
        </a>

        <div>
          <h1>Good food should feed people, not bins.</h1>
          <p>
            Rescue food. Reduce waste. Make food affordable. Suppliers list surplus in seconds,
            nearby NGOs collect it free, or buyers reserve it at a discount, before it spoils.
          </p>
        </div>

        <div className="demo" aria-hidden="true">
          <div className="ring">
            <svg viewBox="0 0 76 76" width="76" height="76">
              <circle className="bg" cx="38" cy="38" r="32" />
              <circle className="fg" cx="38" cy="38" r="32" />
            </svg>
            <b>Live</b>
          </div>
          <div>
            <h3>Vegetable biryani, 25 plates</h3>
            <small>Best-before countdown starts when a donor lists food</small>
          </div>
        </div>

        <div className="feature-pills" aria-hidden="true">
          <span>Voice Listing</span>
          <span>AI Vision Recognition</span>
          <span>Smart NGO Matching</span>
          <span>Live Map</span>
          <span>Natural-Language NGO Commands</span>
          <span>Auto Workflow</span>
        </div>

        {totals && (
          <div className="totals">
            <div>
              <b>{fmtNum(totals.meals)}</b>meals shared
            </div>
            <div>
              <b>{fmtNum(totals.people)}</b>people fed
            </div>
            <div>
              <b>{fmtNum(totals.kg)} kg</b>food saved
            </div>
          </div>
        )}
      </aside>

      <div className="authwrap">
        <div className="authtop">
          <ThemeLangTools />
        </div>
        <section className="authcard">
          {mode === 'login' && (
            <>
              <h2>Welcome back</h2>
              <p className="hint">Log in to list, find and track surplus food.</p>
              <form onSubmit={handleLogin} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="id">Email or mobile number</label>
                  <input
                    id="id"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="pw">Password</label>
                  <PasswordInput
                    id="pw"
                    value={loginPw}
                    onChange={(e) => setLoginPw(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <p style={{ textAlign: 'right' }}>
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() => setMode('forgot')}
                  >
                    Forgot password?
                  </button>
                </p>
                <button className="btn block" disabled={busy} aria-busy={busy}>
                  Log in
                </button>
              </form>
              <p className="switch">
                New here?{' '}
                <button type="button" className="linkbtn" onClick={() => setMode('signup')}>
                  Create an account
                </button>
              </p>
            </>
          )}

          {mode === 'signup' && (
            <>
              <h2>Create your account</h2>
              <p className="hint">Join as a supplier, NGO or buyer. It takes a minute.</p>
              <form onSubmit={handleSignup} style={{ marginTop: '1rem' }}>
                <fieldset>
                  <legend>I am joining as</legend>
                  <div className="roles">
                    <label className="role">
                      <input
                        type="radio"
                        name="role"
                        checked={role === 'supplier'}
                        onChange={() => setRole('supplier')}
                      />
                      <span>
                        <b>Food supplier</b>
                        <small>Restaurant, cafe, food vendor or event organiser</small>
                      </span>
                    </label>
                    <label className="role">
                      <input
                        type="radio"
                        name="role"
                        checked={role === 'ngo'}
                        onChange={() => setRole('ngo')}
                      />
                      <span>
                        <b>NGO or volunteer</b>
                        <small>Collect and distribute free food</small>
                      </span>
                    </label>
                    <label className="role">
                      <input
                        type="radio"
                        name="role"
                        checked={role === 'buyer'}
                        onChange={() => setRole('buyer')}
                      />
                      <span>
                        <b>Buyer</b>
                        <small>Reserve discounted meals nearby</small>
                      </span>
                    </label>
                  </div>
                </fieldset>

                <div className={role !== 'buyer' ? 'row' : ''}>
                  <div className="field">
                    <label htmlFor="sn">Full name</label>
                    <input
                      id="sn"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      maxLength={100}
                      required
                    />
                  </div>
                  {role !== 'buyer' && (
                    <div className="field">
                      <label htmlFor="so">
                        {role === 'ngo' ? 'Organisation name' : 'Business, stall or event name'}
                      </label>
                      <input
                        id="so"
                        value={org}
                        onChange={(e) => setOrg(e.target.value)}
                        maxLength={120}
                        required
                      />
                    </div>
                  )}
                </div>

                {/* NGO Location — required during account creation so donors & users can find nearby NGOs */}
                {role === 'ngo' && (
                  <div
                    className="field card"
                    style={{ padding: '.95rem', marginBottom: '1rem', borderColor: 'color-mix(in srgb,var(--primary) 35%,var(--line))' }}
                  >
                    <label htmlFor="ngo-addr" style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                      <MapPin size={16} /> NGO base location (required)
                    </label>
                    <p className="hint" style={{ marginTop: 0, marginBottom: '.55rem' }}>
                      Donors and users see this location when clicking &ldquo;Nearby NGOs&rdquo;.
                    </p>
                    <textarea
                      id="ngo-addr"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      maxLength={300}
                      placeholder="Building, street, area, city"
                      style={{ minHeight: 62 }}
                    />
                    <div className="chips" style={{ marginBottom: '.65rem' }}>
                      <button
                        type="button"
                        onClick={handleUseLiveLocation}
                        disabled={locBusy}
                      >
                        <Navigation size={14} /> {locBusy ? 'Locating…' : 'Use live location'}
                      </button>
                    </div>
                    <div className="map-shell">
                      <LiveMap
                        compact
                        pickMode
                        pickedLocation={loc}
                        onPick={handleMapPick}
                        zoom={loc ? 14 : 11}
                      />
                    </div>
                    <p className="hint">{locNote} (Tap anywhere on the map to pin exact spot.)</p>
                  </div>
                )}

                <fieldset>
                  <legend>Sign up with</legend>
                  <div className="seg">
                    <label>
                      <input
                        type="radio"
                        name="method"
                        checked={method === 'email'}
                        onChange={() => setMethod('email')}
                      />
                      <span>Email</span>
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="method"
                        checked={method === 'phone'}
                        onChange={() => setMethod('phone')}
                      />
                      <span>Mobile number</span>
                    </label>
                  </div>
                </fieldset>

                {method === 'email' ? (
                  <>
                    <div className="field">
                      <label htmlFor="se">Email address</label>
                      <input
                        id="se"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="spo">Mobile number (optional)</label>
                      <input
                        id="spo"
                        type="tel"
                        value={phoneOpt}
                        onChange={(e) => setPhoneOpt(e.target.value)}
                        autoComplete="tel"
                      />
                      <p className="hint">Shown only to the donor or NGO you are matched with.</p>
                    </div>
                  </>
                ) : (
                  <div className="field">
                    <label htmlFor="sp">Mobile number</label>
                    <div className="phone">
                      <select
                        value={cc}
                        onChange={(e) => setCc(e.target.value)}
                        aria-label="Country code"
                      >
                        <option value="+91">+91</option>
                        <option value="+880">+880</option>
                        <option value="+977">+977</option>
                        <option value="+94">+94</option>
                        <option value="+1">+1</option>
                        <option value="+44">+44</option>
                        <option value="+971">+971</option>
                      </select>
                      <input
                        id="sp"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        autoComplete="tel-national"
                      />
                    </div>
                  </div>
                )}

                <div className="row">
                  <div className="field">
                    <label htmlFor="pw1">Password</label>
                    <PasswordInput
                      id="pw1"
                      value={pw1}
                      onChange={(e) => setPw1(e.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pw2">Confirm password</label>
                    <PasswordInput
                      id="pw2"
                      value={pw2}
                      onChange={(e) => setPw2(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>

                <label className="check field">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                  />
                  <span>
                    I agree to the{' '}
                    <Link href="/terms" target="_blank">
                      Terms of Use
                    </Link>{' '}
                    and{' '}
                    <Link href="/privacy" target="_blank">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>

                <button className="btn block" disabled={busy} aria-busy={busy}>
                  Create account
                </button>
              </form>
              <p className="switch">
                Already registered?{' '}
                <button type="button" className="linkbtn" onClick={() => setMode('login')}>
                  Log in
                </button>
              </p>
            </>
          )}

          {mode === 'verify' && (
            <>
              <h2>Enter your code</h2>
              <p className="hint">
                We sent a verification code to <b>{flow?.email || flow?.phone}</b>.
              </p>
              {flow?.email && (
                <p className="hint spamnote">
                  Didn&apos;t get the OTP? Please check your Spam and Promotions folders.
                </p>
              )}
              <form onSubmit={handleVerify} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="vc">Verification code</label>
                  <input
                    id="vc"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={10}
                    required
                  />
                </div>
                <button className="btn block" disabled={busy} aria-busy={busy}>
                  Verify and continue
                </button>
              </form>
              <p className="switch">
                No code?{' '}
                <button type="button" className="linkbtn" onClick={handleResend}>
                  Send again
                </button>
              </p>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <h2>Reset your password</h2>
              <p className="hint">
                Enter the email or mobile number on your account. We will send a one-time code.
              </p>
              <form onSubmit={handleForgot} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="fid">Email or mobile number</label>
                  <input
                    id="fid"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
                <button className="btn block" disabled={busy} aria-busy={busy}>
                  Send code
                </button>
              </form>
              <p className="switch">
                <button type="button" className="linkbtn" onClick={() => setMode('login')}>
                  Back to log in
                </button>
              </p>
            </>
          )}

          {mode === 'reset' && (
            <>
              <h2>Set a new password</h2>
              <p className="hint">
                Enter the code sent to <b>{flow?.email || flow?.phone}</b> and choose a new
                password.
              </p>
              {flow?.email && (
                <p className="hint spamnote">
                  Didn&apos;t get the OTP? Please check your Spam and Promotions folders.
                </p>
              )}
              <form onSubmit={handleReset} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="rc">One-time code</label>
                  <input
                    id="rc"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={10}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="rpw1">New password</label>
                  <PasswordInput
                    id="rpw1"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="rpw2">Confirm new password</label>
                  <PasswordInput
                    id="rpw2"
                    value={newPwConfirm}
                    onChange={(e) => setNewPwConfirm(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <button className="btn block" disabled={busy} aria-busy={busy}>
                  Update password
                </button>
              </form>
              <p className="switch">
                No code?{' '}
                <button type="button" className="linkbtn" onClick={handleResend}>
                  Send again
                </button>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function ConsentGate() {
  const { sb, profile, setProfileLocal, signOut } = useAuth();
  const { toast } = useAppUI();
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);
  const policy = getPrivacyPolicy();

  if (declined) {
    return (
      <div className="center">
        <span className="brand" style={{ color: 'var(--ink)', justifyContent: 'center' }}>
          <img className="logo" src="/img/logo-192.png" alt="ZeroWasteBite logo" />
          ZeroWasteBite
        </span>
        <h1 style={{ marginTop: '1.5rem' }}>Access blocked</h1>
        <p>
          ZeroWasteBite cannot open without accepting the Privacy Policy, because your data is
          needed to match food donors and NGOs. You have been logged out.
        </p>
        <button type="button" className="btn" onClick={() => setDeclined(false)}>
          Back to log in
        </button>
      </div>
    );
  }

  return (
    <div className="consent">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <span className="brand" style={{ color: 'var(--ink)' }}>
          <img className="logo" src="/img/logo-192.png" alt="ZeroWasteBite logo" />
          ZeroWasteBite
        </span>
        <ThemeLangTools />
      </div>
      <h1>Privacy Policy</h1>
      <p className="hint">
        Please read and accept to use ZeroWasteBite. If you decline, the website will not open.
      </p>
      <div className="scroll">
        {policy.sections.map((s) => (
          <div key={s.heading}>
            <h2 style={{ marginTop: '1.2rem', fontSize: '1.1rem' }}>{s.heading}</h2>
            {s.paragraphs?.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.list && (
              <ul>
                {s.list.map((li, i) => (
                  <li key={i}>{li}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <div className="btns">
        <button
          type="button"
          className="btn"
          disabled={busy}
          aria-busy={busy}
          onClick={async () => {
            if (!sb || !profile) return;
            setBusy(true);
            try {
              const now = new Date().toISOString();
              const { error } = await sb
                .from('profiles')
                .update({ privacy_accepted_at: now, privacy_version: APP_CONFIG.POLICY_VERSION })
                .eq('id', profile.id);
              if (error) throw error;
              setProfileLocal({
                ...profile,
                privacy_accepted_at: now,
                privacy_version: APP_CONFIG.POLICY_VERSION
              });
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Could not save acceptance.', true);
            } finally {
              setBusy(false);
            }
          }}
        >
          I accept and continue
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={async () => {
            await signOut();
            setDeclined(true);
          }}
        >
          Decline
        </button>
      </div>
    </div>
  );
}

export function BannedScreen() {
  const { signOut } = useAuth();
  return (
    <div className="center">
      <span className="brand" style={{ color: 'var(--ink)', justifyContent: 'center' }}>
        <img className="logo" src="/img/logo-192.png" alt="ZeroWasteBite logo" />
        ZeroWasteBite
      </span>
      <h1 style={{ marginTop: '1.5rem' }}>Account removed</h1>
      <p>
        This ZeroWasteBite account has been removed after our admin team reviewed repeated
        violations of the platform rules. If you think this is a mistake, email{' '}
        <a href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}`}>{APP_CONFIG.SUPPORT_EMAIL}</a>.
      </p>
      <button type="button" className="btn" onClick={() => signOut()}>
        Log out
      </button>
    </div>
  );
}

export function SetupNeededScreen() {
  return (
    <div className="center">
      <span className="brand" style={{ color: 'var(--ink)', justifyContent: 'center' }}>
        <img className="logo" src="/img/logo-192.png" alt="ZeroWasteBite logo" />
        ZeroWasteBite
      </span>
      <h1 style={{ marginTop: '1.5rem' }}>Setup needed</h1>
      <p>
        Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{' '}
        in <code>.env.local</code> (or Vercel Environment Variables), run{' '}
        <code>supabase/shqema.sql</code> and <code>supabase/admin.sql</code> in Supabase SQL
        Editor, then reload.
      </p>
      <p className="hint">
        Also add <code>GROQ_API_KEY</code> to enable ZeroWasteBite AI voice listing, food image
        recognition, and conversational NGO commands.
      </p>
    </div>
  );
}
