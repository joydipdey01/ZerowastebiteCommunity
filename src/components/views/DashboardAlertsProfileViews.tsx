'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Navigation } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { LiveMap } from '../LiveMap';
import { PasswordInput } from '../PasswordInput';
import { APP_CONFIG, serviceFeePercentLabel } from '@/lib/config';
import {
  fmtDate,
  fmtInr,
  fmtNum,
  forwardGeocode,
  friendlyError,
  getBrowserLocation,
  reverseGeocode,
  timeAgo
} from '@/lib/utils';
import type { AppNotification, ImpactRow, RatingEntry } from '@/lib/types';

/* ==================== IMPACT DASHBOARD ==================== */
export function DashboardView() {
  const { sb, profile, refreshProfile, dataVersion } = useAuth();
  const { toast } = useAppUI();
  const [period, setPeriod] = useState<'day' | 'month' | 'year'>('day');
  const [rows, setRows] = useState<ImpactRow[]>([]);
  const [ratings, setRatings] = useState<RatingEntry[]>([]);

  const load = useCallback(async () => {
    if (!sb || !profile) return;
    if (profile.role === 'supplier') await refreshProfile();
    const { data, error } = await sb.rpc('impact_series', { p_unit: period });
    if (error) return toast(error.message, true);
    setRows((data as ImpactRow[]) || []);

    if (profile.role === 'supplier') {
      const { data: rr } = await sb
        .from('ratings')
        .select('stars,rater_name,created_at,donations(title)')
        .order('created_at', { ascending: false })
        .limit(8);
      setRatings((rr as RatingEntry[]) || []);
    }
  }, [sb, profile?.id, profile?.role, period, refreshProfile, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  if (!profile) return null;
  const sum = (k: keyof ImpactRow) =>
    rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  const kg = sum('kg');
  const amt = sum('amount');
  const maxMeals = Math.max(1, ...rows.map((r) => Number(r.meals)));
  const span =
    period === 'day'
      ? 'last 30 days'
      : period === 'month'
        ? 'last 12 months'
        : 'last 5 years';

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Your impact</h1>
          <p>
            {profile.role === 'ngo'
              ? 'Food you collected and distributed.'
              : profile.role === 'buyer'
                ? 'Meals you rescued and money you saved.'
                : 'Food you saved from going to waste.'}
          </p>
        </div>
        <div className="tabs" role="group" aria-label="Period">
          {(
            [
              ['day', 'Daily'],
              ['month', 'Monthly'],
              ['year', 'Yearly']
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={period === k}
              onClick={() => setPeriod(k)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {profile.role === 'supplier' && profile.warnings > 0 && (
        <div className="warnbar" role="alert">
          <b>Warning on your account.</b> Our admin team confirmed spoiled food from your listings.
          One more confirmed case will remove your account from ZeroWasteBite for good. Please check
          food carefully before you list it.
        </div>
      )}

      <div className="stats">
        <div className="card stat">
          <b>{fmtNum(sum('meals'))}</b>
          <span>Meals shared</span>
        </div>
        <div className="card stat">
          <b>{fmtNum(sum('people'))}</b>
          <span>People fed</span>
        </div>
        <div className="card stat">
          <b>{fmtNum(kg)} kg</b>
          <span>Food saved from waste</span>
        </div>
        <div className="card stat">
          <b>{fmtNum(kg * APP_CONFIG.CO2E_PER_KG)} kg</b>
          <span>CO2e avoided (estimate)</span>
        </div>
        <div className="card stat">
          <b>{fmtNum(sum('pickups'))}</b>
          <span>Pickups completed</span>
        </div>
        {profile.role === 'supplier' && (
          <div className="card stat">
            <b>{profile.rating_count ? `★ ${Number(profile.rating_avg).toFixed(1)}` : '–'}</b>
            <span>
              {profile.rating_count
                ? `Average rating (${profile.rating_count})`
                : 'No ratings yet'}
            </span>
          </div>
        )}
        {profile.role !== 'ngo' && (
          <div className="card stat">
            <b>{fmtInr(amt)}</b>
            <span>
              {profile.role === 'supplier' ? 'Revenue recovered (after fee)' : 'Money saved'}
            </span>
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: '1.2rem' }}>
        <h3>
          Meals per {period}, {span}
        </h3>
        {rows.length ? (
          <div className="bars" role="img" aria-label={`Bar chart of meals per ${period}`}>
            {rows.map((r) => (
              <div
                key={r.bucket}
                className="bar"
                title={`${fmtDate(r.bucket, period)}: ${r.meals} meals`}
              >
                <i
                  style={
                    {
                      '--h': `${Math.round((Number(r.meals) / maxMeals) * 100)}%`
                    } as React.CSSProperties
                  }
                />
                {fmtDate(r.bucket, period)}
              </div>
            ))}
          </div>
        ) : (
          <p className="meta" style={{ marginTop: '.6rem' }}>
            Completed pickups will appear here automatically.
          </p>
        )}
      </div>

      {rows.length > 0 && (
        <div className="card tblwrap" style={{ marginBottom: '1.2rem' }}>
          <table>
            <thead>
              <tr>
                <th>{period === 'day' ? 'Date' : period === 'month' ? 'Month' : 'Year'}</th>
                <th className="n">Pickups</th>
                <th className="n">Meals</th>
                <th className="n">People</th>
                <th className="n">Food saved (kg)</th>
                <th className="n">CO2e (kg)</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.bucket}>
                  <td>{fmtDate(r.bucket, period)}</td>
                  <td className="n">{r.pickups}</td>
                  <td className="n">{r.meals}</td>
                  <td className="n">{r.people}</td>
                  <td className="n">{fmtNum(r.kg)}</td>
                  <td className="n">{fmtNum(Number(r.kg) * APP_CONFIG.CO2E_PER_KG)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {profile.role === 'supplier' && (
        <div className="card" style={{ marginBottom: '1.2rem' }}>
          <h3>Recent ratings</h3>
          {ratings.length ? (
            ratings.map((r, i) => {
              const donTitle = Array.isArray(r.donations)
                ? r.donations[0]?.title
                : r.donations?.title;
              return (
                <div key={i} className="note">
                  <div>
                    {'★'.repeat(r.stars)}
                    <span className="off">{'★'.repeat(5 - r.stars)}</span>{' '}
                    <b>{r.rater_name || 'A user'}</b>
                    <small>
                      {donTitle || 'Food'} &middot; {timeAgo(r.created_at)}
                    </small>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="meta" style={{ marginTop: '.6rem' }}>
              Ratings from NGOs and buyers will appear here.
            </p>
          )}
        </div>
      )}

      <div className="card how">
        <h3>How these numbers are calculated</h3>
        <ol>
          <li>
            <b>Meals</b> = servings listed for donations, or portions sold in completed sales.
          </li>
          <li>
            <b>Food saved</b> = the weight the donor entered, or {APP_CONFIG.KG_PER_SERVING} kg per
            serving if left blank.
          </li>
          <li>
            <b>People fed</b> = the number the NGO confirms when marking the food distributed.
          </li>
          <li>
            <b>CO2e avoided</b> = food saved &times; {APP_CONFIG.CO2E_PER_KG} kg CO2e per kg. This
            is an estimate, not a measurement.
          </li>
          <li>
            <b>Revenue recovered</b> = sale value minus the {serviceFeePercentLabel()}% service fee.{' '}
            <b>Money saved</b> = original price minus sale price, per portion.
          </li>
          <li>
            Only <b>completed</b> pickups and sales are counted. Dates use UTC.
          </li>
        </ol>
      </div>
    </div>
  );
}

/* ==================== ALERTS ==================== */
export function AlertsView({
  onJump
}: {
  onJump: (v: 'feed' | 'mine' | 'orders') => void;
}) {
  const { sb, profile, refreshBadge, dataVersion } = useAuth();
  const { toast } = useAppUI();
  const [rows, setRows] = useState<AppNotification[]>([]);

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return toast(error.message, true);
    const list = (data as AppNotification[]) || [];
    setRows(list);
    if (list.some((n) => !n.read)) {
      await sb.from('notifications').update({ read: true }).eq('read', false);
      refreshBadge();
    }
  }, [sb, refreshBadge, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const target =
    profile?.role === 'ngo' ? 'feed' : profile?.role === 'supplier' ? 'mine' : 'orders';

  const kindBadge = (k: AppNotification['kind']) => {
    if (k === 'rating') return <span className="chip">Rating</span>;
    if (k === 'report') return <span className="chip warn">Report</span>;
    if (k === 'warning') return <span className="chip warn">Warning</span>;
    if (k === 'greeting') return <span className="chip ok">Greeting</span>;
    if (k === 'thanks') return <span className="chip ok">Thank you</span>;
    if (k === 'workflow') return <span className="chip primary">Workflow</span>;
    return null;
  };

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Alerts</h1>
          <p>Real-time updates about your donations, matching, pickups and orders.</p>
        </div>
      </div>
      <div className="card">
        {rows.length ? (
          rows.map((n) => (
            <div key={n.id} className={`note${n.read ? '' : ' un'}`}>
              <div>
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 0,
                    padding: 0,
                    font: 'inherit',
                    color: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '.4rem',
                    flexWrap: 'wrap'
                  }}
                  onClick={() => onJump(target)}
                >
                  {kindBadge(n.kind)}
                  <span>{n.title}</span>
                </button>
                <small>
                  {n.body} &middot; {timeAgo(n.created_at)}
                </small>
              </div>
            </div>
          ))
        ) : (
          <div className="empty">
            <h3>No alerts yet</h3>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== PROFILE ==================== */
export function ProfileView({ onGoPlans }: { onGoPlans: () => void }) {
  const { sb, session, profile, setProfileLocal, signOut } = useAuth();
  const { toast } = useAppUI();

  const [name, setName] = useState(profile?.full_name || '');
  const [org, setOrg] = useState(profile?.org_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(
    profile?.lat != null && profile?.lng != null ? { lat: profile.lat, lng: profile.lng } : null
  );
  const [busy, setBusy] = useState(false);

  const [delOpen, setDelOpen] = useState(false);
  const [delStep, setDelStep] = useState<'pw' | 'code'>('pw');
  const [delPw, setDelPw] = useState('');
  const [delCode, setDelCode] = useState('');
  const [delBusy, setDelBusy] = useState(false);

  if (!profile) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      if (profile.role !== 'buyer' && !org.trim()) {
        throw new Error(
          profile.role === 'ngo'
            ? 'Enter your organisation name.'
            : 'Enter your business, stall or event name.'
        );
      }
      let lat = loc?.lat ?? null;
      let lng = loc?.lng ?? null;
      if (lat == null && address.trim()) {
        const g = await forwardGeocode(address.trim());
        if (g) {
          lat = g.lat;
          lng = g.lng;
        }
      }
      const upd = {
        full_name: name.trim(),
        org_name: org.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        lat,
        lng
      };
      const { error } = await sb.from('profiles').update(upd).eq('id', profile.id);
      if (error) throw error;
      setProfileLocal({ ...profile, ...upd });
      toast('Profile saved.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb || !session) return;
    setDelBusy(true);
    try {
      const u = session.user;
      const em = u.email;
      const ph = u.phone ? '+' + u.phone.replace(/^\+/, '') : '';
      if (delStep === 'code') {
        if (!delCode.trim()) throw new Error('Enter the code.');
        const { error } = await sb.auth.verifyOtp(
          em
            ? { email: em, token: delCode.trim(), type: 'email' }
            : { phone: ph, token: delCode.trim(), type: 'sms' }
        );
        if (error) throw friendlyError(error);
      } else {
        if (!delPw) throw new Error('Enter your password.');
        const { error } = await sb.auth.signInWithPassword(
          em ? { email: em, password: delPw } : { phone: ph, password: delPw }
        );
        if (error) throw new Error('Incorrect password.');
      }
      const { error } = await sb.rpc('delete_my_account');
      if (error) throw error;
      setDelOpen(false);
      await signOut();
      toast('Your account was deleted.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', true);
    } finally {
      setDelBusy(false);
    }
  };

  const sendDelCode = async () => {
    if (!sb || !session) return;
    try {
      const u = session.user;
      const id = u.email ? { email: u.email } : { phone: '+' + (u.phone || '').replace(/^\+/, '') };
      const { error } = await sb.auth.signInWithOtp({
        ...id,
        options: { shouldCreateUser: false }
      });
      if (error) throw friendlyError(error);
      setDelStep('code');
      toast('Verification code sent.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send code.', true);
    }
  };

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Profile</h1>
          <p>
            {profile.role === 'ngo'
              ? 'NGO or volunteer account'
              : profile.role === 'supplier'
                ? 'Supplier account'
                : 'Buyer account'}{' '}
            {profile.role === 'supplier' &&
              (profile.rating_count ? (
                <span className="chip ok">
                  ★ {Number(profile.rating_avg).toFixed(1)} ({profile.rating_count})
                </span>
              ) : (
                <span className="chip">No ratings yet</span>
              ))}
          </p>
        </div>
        <button type="button" className="btn ghost" onClick={() => signOut()}>
          Log out
        </button>
      </div>

      <form className="card formcard" onSubmit={handleSave}>
        <div className="row">
          <div className="field">
            <label htmlFor="pn">Full name</label>
            <input
              id="pn"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
          </div>
          <div className="field">
            <label htmlFor="po">
              {profile.role === 'supplier'
                ? 'Business, stall or event name'
                : profile.role === 'ngo'
                  ? 'Organisation name'
                  : 'Organisation (optional)'}
            </label>
            <input
              id="po"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              maxLength={120}
            />
          </div>
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="pph">Mobile number</label>
            <input
              id="pph"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={profile.email || ''} disabled />
          </div>
        </div>
        <div className="field">
          <label htmlFor="pa">
            {profile.role === 'ngo'
              ? 'Base address (shown in Nearby NGOs)'
              : profile.role === 'buyer'
                ? 'Your area'
                : 'Usual pickup address'}
          </label>
          <textarea
            id="pa"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={300}
          />
          <div className="chips" style={{ marginBottom: '.6rem' }}>
            <button
              type="button"
              onClick={async () => {
                try {
                  const c = await getBrowserLocation();
                  setLoc({ lat: c.latitude, lng: c.longitude });
                  const a = await reverseGeocode(c.latitude, c.longitude);
                  if (a) setAddress(a);
                  toast('Live location added.');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Location error.', true);
                }
              }}
            >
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
                const a = await reverseGeocode(lat, lng);
                if (a) setAddress(a);
              }}
            />
          </div>
          <p className="hint">
            {loc
              ? `Location pinned (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}).`
              : profile.role === 'ngo'
                ? 'Set this so donors and users can find your NGO nearby.'
                : 'Optional.'}
          </p>
        </div>
        <button className="btn" disabled={busy} aria-busy={busy}>
          Save changes
        </button>
      </form>

      {profile.role === 'supplier' && (
        <p className="meta" style={{ marginTop: '1rem' }}>
          <button type="button" className="linkbtn" onClick={onGoPlans}>
            View supplier plans
          </button>
        </p>
      )}

      <div className="card formcard" style={{ marginTop: '1.2rem' }}>
        <h3>Delete account</h3>
        <p className="meta">
          Permanently removes your account, listings and alerts. You will need to confirm with your
          password.
        </p>
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            setDelStep('pw');
            setDelPw('');
            setDelCode('');
            setDelOpen(true);
          }}
        >
          Delete my account
        </button>
      </div>

      {delOpen && (
        <div
          className="modal-bg"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDelOpen(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <h2>Delete account</h2>
            <p className="hint">
              {delStep === 'code'
                ? 'Enter the code we sent you to permanently delete your account.'
                : 'Enter your password to permanently delete your account.'}
            </p>
            <form onSubmit={handleDelete} style={{ marginTop: '1rem' }}>
              {delStep === 'code' ? (
                <div className="field">
                  <label htmlFor="dc">Verification code</label>
                  <input
                    id="dc"
                    value={delCode}
                    onChange={(e) => setDelCode(e.target.value)}
                    inputMode="numeric"
                    maxLength={10}
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="dpw">Password</label>
                  <PasswordInput
                    id="dpw"
                    value={delPw}
                    onChange={(e) => setDelPw(e.target.value)}
                    autoComplete="current-password"
                  />
                </div>
              )}
              <p style={{ textAlign: 'right' }}>
                <button type="button" className="linkbtn" onClick={sendDelCode}>
                  {delStep === 'code' ? 'Send again' : 'Forgot password?'}
                </button>
              </p>
              <div className="btns">
                <button className="btn danger" disabled={delBusy} aria-busy={delBusy}>
                  Delete my account
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setDelOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== SUPPLIER PLANS ==================== */
export function PlansView() {
  const plans = [
    ['Free Starter', '₹0', 'Free and discounted listings, impact dashboard and supplier rating badge.'],
    ['Growth', '₹299/mo', 'Premium surplus and impact reports.'],
    ['Business', '₹799/mo', 'Everything in Growth, for busy high-volume kitchens.'],
    ['Enterprise', 'Custom', 'Multi-branch dashboards and verified impact reports for sponsors.']
  ];
  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Supplier plans</h1>
          <p>
            Donations are always free for NGOs. A {serviceFeePercentLabel()}% service fee applies to
            discounted sales on every plan.
          </p>
        </div>
      </div>
      <div className="plans">
        {plans.map(([name, price, desc], i) => (
          <div key={name} className="card">
            <h3>{name}</h3>
            <b>{price}</b>
            <p className="meta">{desc}</p>
            {i ? (
              <a
                className="btn ghost sm"
                href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}?subject=${encodeURIComponent(`ZeroWasteBite ${name} plan waitlist`)}`}
              >
                Join waitlist
              </a>
            ) : (
              <span className="chip ok">Your plan</span>
            )}
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: '1rem' }}>
        Paid plans open after the pilot. Nobody is charged yet, and final plan features are set
        with pilot feedback.
      </p>
    </div>
  );
}
