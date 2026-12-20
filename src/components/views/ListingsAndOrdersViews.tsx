'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { History, Navigation, Sparkles } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { LiveTimer } from '../LiveTimer';
import { WorkflowStepper } from '../WorkflowStepper';
import {
  compressImage,
  fmtInr,
  fmtNum,
  getBrowserLocation,
  googleMapsLink,
  haversineKm,
  timeAgo
} from '@/lib/utils';
import type {
  Donation,
  FeedbackSummary,
  NearbyNgo,
  Order,
  SupplierRating,
  WorkflowEvent
} from '@/lib/types';

const REPORT_LABEL: Record<string, string> = {
  open: 'Report under review',
  upheld: 'Report confirmed by admin',
  dismissed: 'Report closed by admin'
};

function RatingChip({ r }: { r?: SupplierRating }) {
  if (r && r.cnt > 0) {
    return (
      <>
        {' '}
        &middot;{' '}
        <span className="rate-chip">
          ★ {Number(r.rating).toFixed(1)} <small>({r.cnt})</small>
        </span>
      </>
    );
  }
  return (
    <>
      {' '}
      &middot; <span className="rate-chip none">New supplier</span>
    </>
  );
}

function FeedbackBar({
  donationId,
  summary,
  onRated,
  onOpenReport
}: {
  donationId: string;
  summary?: FeedbackSummary;
  onRated: (stars: number) => void;
  onOpenReport: (donationId: string) => void;
}) {
  const s = summary || {};
  return (
    <div className="fb">
      <div>
        <small>{s.rating ? 'Your rating' : 'Rate this food'}</small>
        <span className="stars" role="group" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              className={`star${i <= (s.rating || 0) ? ' on' : ''}`}
              aria-label={`${i} star${i > 1 ? 's' : ''}`}
              onClick={() => onRated(i)}
            >
              ★
            </button>
          ))}
        </span>
      </div>
      {s.report ? (
        <span className={`chip ${s.report === 'open' ? 'warn' : ''}`}>
          {REPORT_LABEL[s.report]}
        </span>
      ) : (
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => onOpenReport(donationId)}
        >
          Report spoiled food
        </button>
      )}
    </div>
  );
}

function ReportModal({
  donationId,
  onClose,
  onSubmitted
}: {
  donationId: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const { sb } = useAuth();
  const { toast, popup } = useAppUI();
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    try {
      if (reason.trim().length < 10) {
        throw new Error('Please explain the problem in at least 10 characters.');
      }
      if (!file) throw new Error('Add a photo of the food. It is required.');
      const photo = await compressImage(file, 1000, 560000);
      const { error } = await sb.rpc('report_food', {
        p_id: donationId,
        p_reason: reason.trim(),
        p_photo: photo
      });
      if (error) throw error;
      onClose();
      popup({
        kind: 'info',
        title: 'Report received',
        body: 'Thank you for telling us. Our admin team will review your photo and reason and take action if the food was really spoiled. You will get a notification with the result.',
        cta: 'OK'
      });
      onSubmitted();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Report failed.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-bg"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true">
        <h2>Report spoiled food</h2>
        <p className="hint">
          Our admin team will review your report and act if the food is really spoiled. A fake
          report can lead to a warning and, if repeated, removal of your account.
        </p>
        <form onSubmit={handleSubmit} style={{ marginTop: '1rem' }}>
          <div className="field">
            <label htmlFor="rp">Photo of the food (required)</label>
            <input
              id="rp"
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>
          <div className="field">
            <label htmlFor="rr">Why are you reporting this food?</label>
            <textarea
              id="rr"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={600}
              placeholder="For example: smells sour, has mould, packet was already open"
            />
          </div>
          <div className="btns">
            <button className="btn" disabled={busy} aria-busy={busy}>
              Submit report
            </button>
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TimelineModal({
  donation,
  onClose
}: {
  donation: Donation;
  onClose: () => void;
}) {
  const { sb } = useAuth();
  const { lang } = useAppUI();
  const [events, setEvents] = useState<WorkflowEvent[]>([]);
  const [matches, setMatches] = useState<NearbyNgo[]>([]);
  const [aiBrief, setAiBrief] = useState<{
    recommendation: string;
    coordination_plan: string[];
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (!sb) return;
    sb.from('workflow_events')
      .select('*')
      .eq('donation_id', donation.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setEvents((data as WorkflowEvent[]) || []));

    if (donation.kind === 'free') {
      sb.rpc('match_ngos_for_donation', { p_donation_id: donation.id }).then(({ data }) =>
        setMatches((data as NearbyNgo[]) || [])
      );
    }
  }, [sb, donation.id, donation.kind]);

  const loadAiBrief = async () => {
    if (!matches.length) return;
    setAiBusy(true);
    try {
      const res = await fetch('/api/ai/match-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          donation: {
            title: donation.title,
            category: donation.category,
            servings: donation.servings,
            address: donation.address,
            best_before: donation.best_before
          },
          ngos: matches
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI match brief failed.');
      setAiBrief(data.result);
    } catch {
      setAiBrief(null);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div
      className="modal-bg"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal wide" role="dialog" aria-modal="true">
        <h2>Smart Workflow: {donation.title}</h2>
        <WorkflowStepper stage={donation.workflow_stage} pickupCode={donation.pickup_code} />

        {donation.kind === 'free' && matches.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>Smart NGO Matches ({matches.length})</h3>
              <button
                type="button"
                className="btn ghost sm"
                onClick={loadAiBrief}
                disabled={aiBusy}
                aria-busy={aiBusy}
              >
                <Sparkles size={14} /> AI Coordination Brief
              </button>
            </div>
            {aiBrief && (
              <div className="ai-result" style={{ marginTop: '.6rem' }}>
                <div style={{ fontWeight: 600 }}>{aiBrief.recommendation}</div>
                <ol style={{ margin: '.4rem 0 0', paddingLeft: '1.2rem' }}>
                  {aiBrief.coordination_plan.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
                <small className="hint" data-no-translate>
                  ZeroWasteBite AI
                </small>
              </div>
            )}
            <div style={{ display: 'grid', gap: '.45rem', marginTop: '.6rem' }}>
              {matches.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '.5rem .7rem',
                    borderRadius: 10,
                    background: 'var(--raised)',
                    fontSize: '.88rem'
                  }}
                >
                  <div>
                    <b>{m.org_name}</b>
                    <div className="hint" style={{ margin: 0 }}>
                      {m.dist_km != null ? `${m.dist_km.toFixed(1)} km away · ` : ''}
                      {m.completed_pickups} rescues
                    </div>
                  </div>
                  <span className="chip ok">Match {m.match_score ?? 80}%</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <h3 style={{ marginTop: '1.2rem' }}>Automatic coordination log</h3>
        {events.length ? (
          <div className="timeline">
            {events.map((ev) => (
              <div key={ev.id} className="tl-item">
                <b>{ev.stage.replace('_', ' ')}</b> — {ev.message}
                <small>{timeAgo(ev.created_at)}</small>
              </div>
            ))}
          </div>
        ) : (
          <p className="hint">Workflow updates appear here automatically.</p>
        )}

        <div className="btns" style={{ marginTop: '1.1rem' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== SUPPLIER: MY LISTINGS ==================== */
export function MyListingsView({ onGoList }: { onGoList: () => void }) {
  const { sb, profile, dataVersion, bumpDataVersion } = useAuth();
  const { toast } = useAppUI();
  const [rows, setRows] = useState<Donation[]>([]);
  const [timelineFor, setTimelineFor] = useState<Donation | null>(null);

  const load = useCallback(async () => {
    if (!sb || !profile) return;
    const { data, error } = await sb
      .from('donations')
      .select('*')
      .eq('donor_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return toast(error.message, true);
    setRows((data as Donation[]) || []);
  }, [sb, profile, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>My listings</h1>
          <p>Track each donation automatically from listing to distribution.</p>
        </div>
        <button type="button" className="btn" onClick={onGoList}>
          List food
        </button>
      </div>
      {rows.length ? (
        <div className="grid">
          {rows.map((d) => {
            const expired = d.status === 'available' && new Date(d.best_before).getTime() <= Date.now();
            const st = expired ? 'expired' : d.status;
            return (
              <article key={d.id} className="card don">
                {d.photo_thumb && <img className="food-thumb" src={d.photo_thumb} alt={d.title} />}
                <header>
                  <span>
                    <span className="chip">{d.category}</span>{' '}
                    {d.kind === 'discount' ? (
                      <span className="chip">For sale</span>
                    ) : (
                      <span className="chip ok">Free</span>
                    )}
                  </span>
                  {st === 'available' ? (
                    <LiveTimer bestBefore={d.best_before} />
                  ) : (
                    <span className={`st st-${st}`}>{st}</span>
                  )}
                </header>
                <h3>{d.title}</h3>
                <p className="meta">
                  {d.kind === 'discount' ? (
                    <>
                      <b>{fmtInr(d.price)}</b> <s>{fmtInr(d.orig_price)}</s> &middot; {d.left_qty}{' '}
                      of {d.servings} left
                    </>
                  ) : (
                    `${d.servings} servings`
                  )}
                  {d.weight_kg ? `, ${d.weight_kg} kg` : ''}
                </p>
                <p className="meta">
                  <a href={googleMapsLink(d)} target="_blank" rel="noopener noreferrer">
                    {d.address}
                  </a>
                </p>
                {d.kind === 'free' && (
                  <WorkflowStepper stage={d.workflow_stage} pickupCode={d.pickup_code} />
                )}
                {d.status === 'accepted' && (
                  <p className="meta">
                    <b>{d.ngo_name}</b> will collect
                    {d.ngo_phone ? (
                      <>
                        : <a href={`tel:${d.ngo_phone}`}>{d.ngo_phone}</a>
                      </>
                    ) : null}
                  </p>
                )}
                {d.status === 'completed' && (
                  <p className="meta">
                    Reached <b>{d.people_served}</b> people, {fmtNum(d.waste_kg)} kg saved
                  </p>
                )}
                <div className="act">
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setTimelineFor(d)}
                  >
                    <History size={14} /> Workflow & matches
                  </button>
                  {(d.status === 'available' || d.status === 'accepted') && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={async () => {
                        if (!sb || !window.confirm('Cancel this listing?')) return;
                        const { error } = await sb.rpc('cancel_donation', { p_id: d.id });
                        if (error) return toast(error.message, true);
                        toast('Listing cancelled.');
                        bumpDataVersion();
                        load();
                      }}
                    >
                      Cancel listing
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card empty">
          <h3>No listings yet</h3>
          <p>Post your first surplus food in under a minute using voice, photo, or form.</p>
          <button type="button" className="btn" onClick={onGoList}>
            List food
          </button>
        </div>
      )}
      {timelineFor && (
        <TimelineModal donation={timelineFor} onClose={() => setTimelineFor(null)} />
      )}
    </div>
  );
}

/* ==================== NGO: AVAILABLE FOOD ==================== */
export function AvailableFoodView({
  onAccepted,
  onOpenAssistant
}: {
  onAccepted: () => void;
  onOpenAssistant: () => void;
}) {
  const { sb, myLoc, setLiveLoc, dataVersion, bumpDataVersion } = useAuth();
  const { toast, popup } = useAppUI();
  const [rows, setRows] = useState<Donation[]>([]);

  const activeLoc = myLoc();

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb
      .from('donations')
      .select('*')
      .eq('status', 'available')
      .eq('kind', 'free')
      .gt('best_before', new Date().toISOString())
      .order('best_before')
      .limit(100);
    if (error) return toast(error.message, true);
    const list = (data as Donation[]) || [];

    const donorIds = [...new Set(list.map((d) => d.donor_id))];
    if (donorIds.length) {
      const { data: rData } = await sb.rpc('supplier_ratings', { p_ids: donorIds });
      const map = Object.fromEntries(
        ((rData as SupplierRating[]) || []).map((r) => [r.id, r])
      );
      list.forEach((d) => {
        d._r = map[d.donor_id];
      });
    }

    list.forEach((d) => {
      d._km =
        activeLoc && d.lat != null && d.lng != null
          ? haversineKm(activeLoc.lat, activeLoc.lng, d.lat, d.lng)
          : null;
    });
    if (activeLoc) list.sort((a, b) => (a._km ?? 1e9) - (b._km ?? 1e9));
    setRows(list);
  }, [sb, activeLoc?.lat, activeLoc?.lng, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Available food</h1>
          <p>
            {activeLoc
              ? 'Nearest first.'
              : 'Soonest to expire first. Set your location to see the nearest donations.'}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn ghost sm" onClick={onOpenAssistant}>
            <Sparkles size={15} /> Accept by AI command
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              try {
                const c = await getBrowserLocation();
                setLiveLoc({ lat: c.latitude, lng: c.longitude });
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Location error.', true);
              }
            }}
          >
            <Navigation size={15} /> Use live location
          </button>
        </div>
      </div>

      {rows.length ? (
        <div className="grid">
          {rows.map((d) => (
            <article key={d.id} className="card don">
              {d.photo_thumb && <img className="food-thumb" src={d.photo_thumb} alt={d.title} />}
              <header>
                <span>
                  <span className="chip">{d.category}</span>{' '}
                  <span className="chip ok">Free</span>
                </span>
                <LiveTimer bestBefore={d.best_before} />
              </header>
              <h3>{d.title}</h3>
              <p className="meta">
                {d.servings} servings{d.weight_kg ? `, ${d.weight_kg} kg` : ''}
                {d._km != null ? ` · ${d._km < 1 ? '<1' : d._km.toFixed(1)} km away` : ''}
              </p>
              <p className="meta">
                From {d.donor_name || 'Supplier'}
                <RatingChip r={d._r} />
              </p>
              <p className="meta">
                <a href={googleMapsLink(d)} target="_blank" rel="noopener noreferrer">
                  {d.address}
                </a>
              </p>
              {d.notes && <p className="meta">{d.notes}</p>}
              <div className="act">
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    if (!sb) return;
                    const { data: rpcRes, error } = await sb.rpc('accept_donation', { p_id: d.id });
                    if (error) {
                      load();
                      return toast(error.message, true);
                    }
                    const code = (rpcRes as { pickup_code?: string } | null)?.pickup_code;
                    bumpDataVersion();
                    popup({
                      kind: 'thanks',
                      title: 'Thank you for rescuing this food!',
                      body: `Thank you for rescuing this food and donating it to people in need.${code ? ` Your auto-generated pickup code is ${code}.` : ''} Please collect it before its best-before time and mark it as distributed once it reaches people.`,
                      cta: 'Got it'
                    });
                    onAccepted();
                  }}
                >
                  Accept pickup
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h3>No food available right now</h3>
          <p>You will get an alert the moment a donor posts surplus food near you.</p>
        </div>
      )}
    </div>
  );
}

/* ==================== NGO: MY PICKUPS ==================== */
export function MyPickupsView({ onGoFeed }: { onGoFeed: () => void }) {
  const { sb, profile, dataVersion, bumpDataVersion } = useAuth();
  const { toast } = useAppUI();
  const [rows, setRows] = useState<Donation[]>([]);
  const [contacts, setContacts] = useState<Record<string, string>>({});
  const [fbMap, setFbMap] = useState<Record<string, FeedbackSummary>>({});
  const [peopleInputs, setPeopleInputs] = useState<Record<string, string>>({});
  const [reportTarget, setReportTarget] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb || !profile) return;
    const { data, error } = await sb
      .from('donations')
      .select('*')
      .eq('accepted_by', profile.id)
      .in('status', ['accepted', 'completed'])
      .order('accepted_at', { ascending: false })
      .limit(50);
    if (error) return toast(error.message, true);
    const list = (data as Donation[]) || [];
    setRows(list);
    setPeopleInputs((prev) => {
      const next = { ...prev };
      list.forEach((d) => {
        if (!(d.id in next)) next[d.id] = String(d.servings);
      });
      return next;
    });

    const ids = list.map((d) => d.id);
    if (ids.length) {
      const [cs, rRes, repRes] = await Promise.all([
        sb.from('donation_contacts').select('*').in('donation_id', ids),
        sb.from('ratings').select('donation_id,stars').in('donation_id', ids),
        sb.from('reports').select('donation_id,status').in('donation_id', ids)
      ]);
      setContacts(
        Object.fromEntries(
          ((cs.data as Array<{ donation_id: string; phone: string }>) || []).map((c) => [
            c.donation_id,
            c.phone
          ])
        )
      );
      const fm: Record<string, FeedbackSummary> = {};
      ((rRes.data as Array<{ donation_id: string; stars: number }>) || []).forEach((r) => {
        fm[r.donation_id] = { ...(fm[r.donation_id] || {}), rating: r.stars };
      });
      ((repRes.data as Array<{ donation_id: string; status: 'open' | 'upheld' | 'dismissed' }>) || []).forEach(
        (r) => {
          fm[r.donation_id] = { ...(fm[r.donation_id] || {}), report: r.status };
        }
      );
      setFbMap(fm);
    }
  }, [sb, profile, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>My pickups</h1>
          <p>Collect using the pickup code, then record how many people the food reached.</p>
        </div>
      </div>

      {rows.length ? (
        <div className="grid">
          {rows.map((d) => (
            <article key={d.id} className="card don">
              <header>
                <span className="chip">{d.category}</span>
                <span className={`st st-${d.status}`}>{d.status}</span>
              </header>
              <h3>{d.title}</h3>
              <p className="meta">
                {d.servings} servings &middot;{' '}
                <a href={googleMapsLink(d)} target="_blank" rel="noopener noreferrer">
                  {d.address}
                </a>
              </p>
              <WorkflowStepper stage={d.workflow_stage} pickupCode={d.pickup_code} />

              {d.status === 'accepted' ? (
                <>
                  <p className="meta">
                    Donor contact:{' '}
                    {contacts[d.id] ? (
                      <a href={`tel:${contacts[d.id]}`}>{contacts[d.id]}</a>
                    ) : (
                      'not provided'
                    )}
                  </p>
                  <div className="act">
                    {d.workflow_stage !== 'collected' && (
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={async () => {
                          if (!sb) return;
                          const { error } = await sb.rpc('mark_collected', {
                            p_id: d.id,
                            p_code: d.pickup_code
                          });
                          if (error) return toast(error.message, true);
                          toast('Marked as collected!');
                          bumpDataVersion();
                          load();
                        }}
                      >
                        Confirm collected
                      </button>
                    )}
                    <input
                      type="number"
                      min={0}
                      value={peopleInputs[d.id] ?? String(d.servings)}
                      onChange={(e) =>
                        setPeopleInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      aria-label="People served"
                    />
                    <button
                      type="button"
                      className="btn sm"
                      onClick={async () => {
                        if (!sb) return;
                        const n = parseInt(peopleInputs[d.id] || '', 10);
                        if (!(n >= 0)) return toast('Enter how many people were served.', true);
                        const { error } = await sb.rpc('complete_donation', {
                          p_id: d.id,
                          p_people: n
                        });
                        if (error) return toast(error.message, true);
                        toast('Recorded. Your impact dashboard is updated.');
                        bumpDataVersion();
                        load();
                      }}
                    >
                      Mark distributed
                    </button>
                  </div>
                </>
              ) : (
                <p className="meta">
                  Reached <b>{d.people_served}</b> people
                </p>
              )}

              <FeedbackBar
                donationId={d.id}
                summary={fbMap[d.id]}
                onOpenReport={setReportTarget}
                onRated={async (stars) => {
                  if (!sb) return;
                  const { error } = await sb.rpc('rate_food', { p_id: d.id, p_stars: stars });
                  if (error) return toast(error.message, true);
                  toast(`Thanks! Your ${stars}-star rating was sent to the supplier.`);
                  load();
                }}
              />
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h3>No pickups yet</h3>
          <p>Accept a donation from the Available food page or via the AI Coordinator.</p>
          <button type="button" className="btn" onClick={onGoFeed}>
            See available food
          </button>
        </div>
      )}

      {reportTarget && (
        <ReportModal
          donationId={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={load}
        />
      )}
    </div>
  );
}

/* ==================== BUYER: SHOP ==================== */
export function ShopView({ onReserved }: { onReserved: () => void }) {
  const { sb, myLoc, setLiveLoc, dataVersion, bumpDataVersion } = useAuth();
  const { toast, popup } = useAppUI();
  const [rows, setRows] = useState<Donation[]>([]);
  const [qtys, setQtys] = useState<Record<string, string>>({});

  const activeLoc = myLoc();

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb
      .from('donations')
      .select('*')
      .eq('kind', 'discount')
      .eq('status', 'available')
      .gt('best_before', new Date().toISOString())
      .gt('left_qty', 0)
      .order('best_before')
      .limit(100);
    if (error) return toast(error.message, true);
    const list = (data as Donation[]) || [];

    const donorIds = [...new Set(list.map((d) => d.donor_id))];
    if (donorIds.length) {
      const { data: rData } = await sb.rpc('supplier_ratings', { p_ids: donorIds });
      const map = Object.fromEntries(
        ((rData as SupplierRating[]) || []).map((r) => [r.id, r])
      );
      list.forEach((d) => {
        d._r = map[d.donor_id];
      });
    }

    list.forEach((d) => {
      d._km =
        activeLoc && d.lat != null && d.lng != null
          ? haversineKm(activeLoc.lat, activeLoc.lng, d.lat, d.lng)
          : null;
    });
    if (activeLoc) list.sort((a, b) => (a._km ?? 1e9) - (b._km ?? 1e9));
    setRows(list);
  }, [sb, activeLoc?.lat, activeLoc?.lng, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>Food near you</h1>
          <p>
            {activeLoc
              ? 'Nearest first. Pay the supplier at pickup.'
              : 'Soonest to expire first. Set your location to see the nearest food.'}
          </p>
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={async () => {
            try {
              const c = await getBrowserLocation();
              setLiveLoc({ lat: c.latitude, lng: c.longitude });
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Location error.', true);
            }
          }}
        >
          <Navigation size={15} /> Use live location
        </button>
      </div>
      <p className="meta" style={{ marginBottom: '1rem' }}>
        <span className="chip">Home delivery coming soon</span>
      </p>

      {rows.length ? (
        <div className="grid">
          {rows.map((d) => (
            <article key={d.id} className="card don">
              {d.photo_thumb && <img className="food-thumb" src={d.photo_thumb} alt={d.title} />}
              <header>
                <span>
                  <span className="chip">{d.category}</span>{' '}
                  <span className="chip">For sale</span>
                </span>
                <LiveTimer bestBefore={d.best_before} />
              </header>
              <h3>{d.title}</h3>
              <p className="meta">
                <b>{fmtInr(d.price)}</b> <s>{fmtInr(d.orig_price)}</s> &middot; {d.left_qty} of{' '}
                {d.servings} left
                {d._km != null ? ` · ${d._km < 1 ? '<1' : d._km.toFixed(1)} km away` : ''}
              </p>
              <p className="meta">
                From {d.donor_name || 'Supplier'}
                <RatingChip r={d._r} />
              </p>
              <p className="meta">
                <a href={googleMapsLink(d)} target="_blank" rel="noopener noreferrer">
                  {d.address}
                </a>
              </p>
              {d.notes && <p className="meta">{d.notes}</p>}
              <div className="act">
                <input
                  type="number"
                  min={1}
                  max={d.left_qty || 1}
                  value={qtys[d.id] || '1'}
                  onChange={(e) => setQtys((prev) => ({ ...prev, [d.id]: e.target.value }))}
                  aria-label="Portions to reserve"
                />
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    if (!sb) return;
                    const q = parseInt(qtys[d.id] || '1', 10);
                    if (!(q >= 1)) return toast('Choose at least 1 portion.', true);
                    const { error } = await sb.rpc('reserve_donation', { p_id: d.id, p_qty: q });
                    if (error) {
                      load();
                      return toast(error.message, true);
                    }
                    bumpDataVersion();
                    popup({
                      kind: 'thanks',
                      title: 'Thank you for your order!',
                      body: 'Thank you for buying from ZeroWasteBite. Your meal is reserved! Please pay the supplier at pickup, and rate the food after you collect it.',
                      cta: 'View my order'
                    });
                    onReserved();
                  }}
                >
                  Reserve
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h3>No discounted food right now</h3>
          <p>Check back soon. New listings from nearby suppliers appear here instantly.</p>
        </div>
      )}
    </div>
  );
}

/* ==================== ORDERS (SUPPLIER & BUYER) ==================== */
export function OrdersView({ onGoShop }: { onGoShop: () => void }) {
  const { sb, profile, dataVersion, bumpDataVersion } = useAuth();
  const { toast } = useAppUI();
  const [rows, setRows] = useState<Order[]>([]);
  const [fbMap, setFbMap] = useState<Record<string, FeedbackSummary>>({});
  const [reportTarget, setReportTarget] = useState<string | null>(null);

  const isSup = profile?.role === 'supplier';

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb
      .from('orders')
      .select('*, donations(title,address,lat,lng,donor_name)')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return toast(error.message, true);
    const list = (data as Order[]) || [];
    setRows(list);

    if (!isSup && list.length) {
      const ids = list.map((o) => o.donation_id);
      const [rRes, repRes] = await Promise.all([
        sb.from('ratings').select('donation_id,stars').in('donation_id', ids),
        sb.from('reports').select('donation_id,status').in('donation_id', ids)
      ]);
      const fm: Record<string, FeedbackSummary> = {};
      ((rRes.data as Array<{ donation_id: string; stars: number }>) || []).forEach((r) => {
        fm[r.donation_id] = { ...(fm[r.donation_id] || {}), rating: r.stars };
      });
      ((repRes.data as Array<{ donation_id: string; status: 'open' | 'upheld' | 'dismissed' }>) || []).forEach(
        (r) => {
          fm[r.donation_id] = { ...(fm[r.donation_id] || {}), report: r.status };
        }
      );
      setFbMap(fm);
    }
  }, [sb, isSup, toast]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>{isSup ? 'Orders' : 'My orders'}</h1>
          <p>
            {isSup
              ? 'Reservations from buyers. Mark each one when it is picked up.'
              : 'Pay the supplier at pickup.'}
          </p>
        </div>
      </div>

      {rows.length ? (
        <div className="grid">
          {rows.map((o) => {
            const d = o.donations || { title: 'Meal', address: '', lat: null, lng: null, donor_name: 'Supplier' };
            return (
              <article key={o.id} className="card don">
                <header>
                  <span className="chip">
                    {o.qty} &times; {fmtInr(o.unit_price)}
                  </span>
                  <span className={`st st-${o.status === 'reserved' ? 'accepted' : o.status}`}>
                    {o.status}
                  </span>
                </header>
                <h3>{d.title}</h3>
                <p className="meta">
                  Total <b>{fmtInr(o.total)}</b>
                  {isSup
                    ? ` · you receive ${fmtInr(o.total - o.fee)} after a ${fmtInr(o.fee)} service fee`
                    : ' · pay at pickup'}
                </p>
                <p className="meta">
                  {isSup ? (
                    <>
                      Buyer: {o.buyer_name}{' '}
                      {o.buyer_phone ? <a href={`tel:${o.buyer_phone}`}>{o.buyer_phone}</a> : null}
                    </>
                  ) : (
                    <>
                      From {d.donor_name || 'Supplier'} &middot;{' '}
                      <a href={googleMapsLink(d)} target="_blank" rel="noopener noreferrer">
                        {d.address}
                      </a>
                    </>
                  )}
                </p>
                <p className="meta">{timeAgo(o.created_at)}</p>

                {!isSup && o.status !== 'cancelled' && (
                  <FeedbackBar
                    donationId={o.donation_id}
                    summary={fbMap[o.donation_id]}
                    onOpenReport={setReportTarget}
                    onRated={async (stars) => {
                      if (!sb) return;
                      const { error } = await sb.rpc('rate_food', {
                        p_id: o.donation_id,
                        p_stars: stars
                      });
                      if (error) return toast(error.message, true);
                      toast(`Thanks! Your ${stars}-star rating was sent to the supplier.`);
                      load();
                    }}
                  />
                )}

                {o.status === 'reserved' && (
                  <div className="act">
                    {isSup && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={async () => {
                          if (!sb) return;
                          const { error } = await sb.rpc('complete_order', { p_id: o.id });
                          if (error) return toast(error.message, true);
                          toast('Recorded. Your impact dashboard is updated.');
                          bumpDataVersion();
                          load();
                        }}
                      >
                        Mark picked up
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={async () => {
                        if (!sb || !window.confirm('Cancel this order?')) return;
                        const { error } = await sb.rpc('cancel_order', { p_id: o.id });
                        if (error) return toast(error.message, true);
                        toast('Order cancelled.');
                        bumpDataVersion();
                        load();
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card empty">
          <h3>No orders yet</h3>
          <p>
            {isSup
              ? 'Reservations for your discounted listings will appear here.'
              : 'Reserve nearby discounted food and it will appear here.'}
          </p>
          {!isSup && (
            <button type="button" className="btn" onClick={onGoShop}>
              Find food
            </button>
          )}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          donationId={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={load}
        />
      )}
    </div>
  );
}
