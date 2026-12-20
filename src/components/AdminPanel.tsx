'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from './AuthContext';
import { useAppUI } from './ToastContext';
import { PasswordInput } from './PasswordInput';
import { timeAgo } from '@/lib/utils';
import type { AdminOverview, AdminReport, AdminUser } from '@/lib/types';

type AdminTab = 'overview' | 'reports' | 'users' | 'data' | 'notify';

const TABLES = [
  'profiles',
  'donations',
  'orders',
  'workflow_events',
  'reports',
  'ratings',
  'notifications'
] as const;

const COLS: Record<string, string[]> = {
  profiles: ['full_name', 'org_name', 'role', 'email', 'address', 'banned'],
  donations: ['title', 'status', 'workflow_stage', 'kind', 'pickup_code', 'donor_name'],
  orders: ['status', 'qty', 'total', 'buyer_name'],
  workflow_events: ['stage', 'message', 'donation_id', 'created_at'],
  reports: ['status', 'reason', 'reporter_name'],
  ratings: ['stars', 'rater_name', 'supplier_id'],
  notifications: ['title', 'kind', 'read', 'user_id']
};

const TEMPLATES = [
  [
    'Greeting',
    'greeting',
    'Warm greetings from ZeroWasteBite',
    'Hello {name}, thank you for being part of ZeroWasteBite. Together we are saving good food and feeding people in need. Have a wonderful day!'
  ],
  [
    'Thank you',
    'thanks',
    'Thank you for your support',
    'Dear {name}, thank you for helping us rescue food and reduce waste. Every meal you save makes a real difference.'
  ],
  [
    'Festival',
    'greeting',
    'Happy festive season!',
    'Dear {name}, wishing you and your family joy and good food this festive season. Please share your surplus and spread the happiness.'
  ],
  [
    'Safety reminder',
    'info',
    'Food safety reminder',
    'Hello {name}, please check the best-before time and keep food safe and clean before pickup. Fresh, safe food keeps everyone happy.'
  ]
] as const;

const BAD_SELECTOR =
  'a,button,input,select,textarea,label,form,table,svg,img,.card,.modal-bg,#adminroot,.toast,.cookiebar,nav,footer,header,fieldset,h1,h2,h3,p,li,small,b,span,ol,ul,code';

function isEmptyTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  if (el.closest(BAD_SELECTOR)) return false;
  return Array.from(el.childNodes).every(
    (n) => n.nodeType !== Node.TEXT_NODE || !n.textContent?.trim()
  );
}

/**
 * Hidden admin panel.
 * Press and hold an empty area of any page for 2 seconds to open the login modal.
 * Admin ID, key and password are NEVER stored in the website code — they are verified inside Supabase via bcrypt (see supabase/admin.sql).
 */
export function AdminPanel() {
  const { sb } = useAuth();
  const { toast } = useAppUI();

  const [loginOpen, setLoginOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [busy, setBusy] = useState(false);

  const [aid, setAid] = useState('');
  const [akey, setAkey] = useState('');
  const [apass, setApass] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [reportFilter, setReportFilter] = useState<'open' | 'upheld' | 'dismissed' | 'all'>('open');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [reportPhotos, setReportPhotos] = useState<Record<string, string | null>>({});

  const [userQuery, setUserQuery] = useState('');
  const [users, setUsers] = useState<AdminUser[]>([]);

  const [dataTable, setDataTable] = useState<string>('profiles');
  const [dataQuery, setDataQuery] = useState('');
  const [dataRows, setDataRows] = useState<Array<Record<string, unknown>>>([]);

  const [editModal, setEditModal] = useState<{
    table: string;
    id: string;
    row: Record<string, unknown>;
    draft: Record<string, string>;
  } | null>(null);

  const [notifyScope, setNotifyScope] = useState<'all' | 'supplier' | 'ngo' | 'buyer' | 'user'>('all');
  const [notifyUserVal, setNotifyUserVal] = useState('');
  const [notifyKind, setNotifyKind] = useState<'info' | 'greeting' | 'thanks' | 'warning'>('info');
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');

  const holdRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0 });
  const firedRef = useRef(0);

  // Hidden trigger: hold empty area for 2 seconds
  useEffect(() => {
    const clearHold = () => {
      if (holdRef.current != null) {
        window.clearTimeout(holdRef.current);
        holdRef.current = null;
      }
    };
    const onDown = (e: PointerEvent) => {
      if (
        !e.isPrimary ||
        (e.pointerType === 'mouse' && e.button !== 0) ||
        token ||
        loginOpen ||
        document.querySelector('.modal-bg') ||
        !isEmptyTarget(e.target)
      ) {
        return;
      }
      posRef.current = { x: e.clientX, y: e.clientY };
      clearHold();
      holdRef.current = window.setTimeout(() => {
        holdRef.current = null;
        firedRef.current = Date.now();
        setLoginOpen(true);
      }, 2000);
    };
    const onMove = (e: PointerEvent) => {
      if (
        holdRef.current != null &&
        Math.hypot(e.clientX - posRef.current.x, e.clientY - posRef.current.y) > 12
      ) {
        clearHold();
      }
    };
    const onCtx = (e: MouseEvent) => {
      if (holdRef.current != null || Date.now() - firedRef.current < 1500) e.preventDefault();
    };
    const onSel = (e: Event) => {
      if (holdRef.current != null) e.preventDefault();
    };

    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', clearHold, true);
    document.addEventListener('pointercancel', clearHold, true);
    document.addEventListener('scroll', clearHold, true);
    document.addEventListener('dragstart', clearHold, true);
    document.addEventListener('contextmenu', onCtx);
    document.addEventListener('selectstart', onSel);

    return () => {
      clearHold();
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', clearHold, true);
      document.removeEventListener('pointercancel', clearHold, true);
      document.removeEventListener('scroll', clearHold, true);
      document.removeEventListener('dragstart', clearHold, true);
      document.removeEventListener('contextmenu', onCtx);
      document.removeEventListener('selectstart', onSel);
    };
  }, [token, loginOpen]);

  useEffect(() => {
    if (token) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [token]);

  const lock = (expired = false) => {
    if (sb && token) {
      sb.rpc('admin_logout', { p_token: token }).then(() => {}, () => {});
    }
    setToken(null);
    setEditModal(null);
    if (expired) toast('Admin session ended. Please log in again.', true);
  };

  const rpc = async <T,>(fn: string, args?: Record<string, unknown>): Promise<T> => {
    if (!sb) throw new Error('Supabase is not configured.');
    const { data, error } = await sb.rpc(fn, { p_token: token, ...(args || {}) });
    if (error) {
      if (/session expired/i.test(error.message)) lock(true);
      throw new Error(error.message);
    }
    return data as T;
  };

  const loadTab = async (target: AdminTab, overrides?: { rFilter?: string; uQ?: string; dTable?: string; dQ?: string }) => {
    if (!token) return;
    try {
      if (target === 'overview') {
        setOverview(await rpc<AdminOverview>('admin_overview'));
      } else if (target === 'reports') {
        setReports(
          await rpc<AdminReport[]>('admin_reports', {
            p_status: overrides?.rFilter ?? reportFilter
          })
        );
      } else if (target === 'users') {
        setUsers(await rpc<AdminUser[]>('admin_users', { p_q: overrides?.uQ ?? userQuery }));
      } else if (target === 'data') {
        setDataRows(
          await rpc<Array<Record<string, unknown>>>('admin_list', {
            p_table: overrides?.dTable ?? dataTable,
            p_q: overrides?.dQ ?? dataQuery,
            p_limit: 100
          })
        );
      }
    } catch (e) {
      if (token) toast(e instanceof Error ? e.message : 'Could not load admin data.', true);
    }
  };

  useEffect(() => {
    if (token) loadTab(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, tab]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) {
      toast('Supabase is not configured.', true);
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await sb.rpc('admin_login', {
        p_id: aid,
        p_key: akey,
        p_password: apass
      });
      if (error) throw new Error('Admin login is not available right now.');
      if (data === 'locked') throw new Error('Too many failed attempts. Try again in 15 minutes.');
      if (!data) throw new Error('Invalid admin credentials.');
      setAkey('');
      setApass('');
      setAid('');
      setLoginOpen(false);
      setTab('overview');
      setToken(String(data));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const openRowEditor = async (table: string, id: string) => {
    try {
      const rows = await rpc<Array<Record<string, unknown>>>('admin_list', {
        p_table: table,
        p_q: id,
        p_limit: 5
      });
      const r = rows.find((x) => String(x.id) === id);
      if (!r) throw new Error('Row not found.');
      const draft: Record<string, string> = {};
      for (const k of Object.keys(r)) {
        const v = r[k];
        draft[k] = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      }
      setEditModal({ table, id, row: r, draft });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not open row.', true);
    }
  };

  const saveRowEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    const changes: Record<string, unknown> = {};
    for (const k of Object.keys(editModal.draft)) {
      if (k === 'id' || k === 'created_at') continue;
      const origRaw = editModal.row[k];
      const origStr =
        origRaw == null ? '' : typeof origRaw === 'object' ? JSON.stringify(origRaw) : String(origRaw);
      if (editModal.draft[k] !== origStr) {
        changes[k] = editModal.draft[k] === '' ? null : editModal.draft[k];
      }
    }
    if (!Object.keys(changes).length) {
      setEditModal(null);
      return;
    }
    try {
      await rpc('admin_update', {
        p_table: editModal.table,
        p_id: editModal.id,
        p_changes: changes
      });
      toast('Saved.');
      setEditModal(null);
      loadTab(tab);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', true);
    }
  };

  const deleteRow = async (table: string, id: string) => {
    if (!window.confirm('Delete this row permanently?')) return;
    try {
      await rpc('admin_delete', { p_table: table, p_id: id });
      toast('Deleted.');
      setEditModal(null);
      loadTab(tab);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', true);
    }
  };

  const sendAdminNotify = async (e: FormEvent) => {
    e.preventDefault();
    const scope = notifyScope === 'all' ? 'all' : notifyScope === 'user' ? 'user' : 'role';
    const value = notifyScope === 'user' ? notifyUserVal.trim() : notifyScope === 'all' ? '' : notifyScope;
    if (notifyScope === 'user' && !value) {
      toast('Enter the user ID, email or phone.', true);
      return;
    }
    if (!notifyTitle.trim()) {
      toast('Write a title.', true);
      return;
    }
    if (
      notifyScope !== 'user' &&
      !window.confirm(`Send this message to ${notifyScope === 'all' ? 'every user' : `all ${notifyScope}s`}?`)
    ) {
      return;
    }
    try {
      const n = await rpc<number>('admin_notify', {
        p_scope: scope,
        p_value: value,
        p_kind: notifyKind,
        p_title: notifyTitle,
        p_body: notifyBody
      });
      toast(`Sent to ${n} user${n === 1 ? '' : 's'}.`);
      setNotifyTitle('');
      setNotifyBody('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to send.', true);
    }
  };

  return (
    <>
      {loginOpen && (
        <div
          className="modal-bg"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLoginOpen(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" data-no-translate>
            <h2>Admin access</h2>
            <p className="hint">Credentials are verified securely in Supabase using bcrypt hashes.</p>
            <form onSubmit={handleLogin} autoComplete="off" style={{ marginTop: '1rem' }}>
              <div className="field">
                <label htmlFor="adm-id">Admin ID</label>
                <input
                  id="adm-id"
                  value={aid}
                  onChange={(e) => setAid(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
              </div>
              <div className="field">
                <label htmlFor="adm-key">Admin key</label>
                <PasswordInput
                  id="adm-key"
                  value={akey}
                  onChange={(e) => setAkey(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="adm-pass">Password</label>
                <PasswordInput
                  id="adm-pass"
                  value={apass}
                  onChange={(e) => setApass(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div className="btns">
                <button className="btn" disabled={busy} aria-busy={busy}>
                  Log in
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setLoginOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {token && (
        <div id="adminroot" data-no-translate>
          <div className="adm-top">
            <span className="brand">
              <img className="logo" src="/img/logo-128.png" alt="ZeroWasteBite logo" />
              <span>Admin panel</span>
            </span>
            <nav className="adm-tabs" aria-label="Admin sections">
              {(
                [
                  ['overview', 'Overview'],
                  ['reports', 'Reports'],
                  ['users', 'Users'],
                  ['data', 'All data'],
                  ['notify', 'Send message']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <button type="button" className="adm-out" onClick={() => lock(false)}>
              Log out
            </button>
          </div>

          <div className="adm-body">
            {tab === 'overview' && overview && (
              <>
                <div className="page-h">
                  <div>
                    <h1>Overview</h1>
                    <p>Everything happening on ZeroWasteBite.</p>
                  </div>
                </div>
                <div className="stats">
                  {[
                    ['Users', overview.users],
                    ['Suppliers', overview.suppliers],
                    ['NGOs', overview.ngos],
                    ['Buyers', overview.buyers],
                    ['Banned accounts', overview.banned],
                    ['Live listings', overview.live],
                    ['All listings', overview.listings],
                    ['Orders', overview.orders],
                    ['Open reports', overview.open_reports],
                    ['Ratings', overview.ratings],
                    ['Workflow events', overview.workflow_events ?? 0]
                  ].map(([l, v]) => (
                    <div key={String(l)} className="card stat">
                      <b>{v}</b>
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === 'reports' && (
              <>
                <div className="page-h">
                  <div>
                    <h1>Food reports</h1>
                    <p>Check the photo and reason, then confirm or dismiss each report.</p>
                  </div>
                  <select
                    value={reportFilter}
                    onChange={(e) => {
                      const next = e.target.value as 'open' | 'upheld' | 'dismissed' | 'all';
                      setReportFilter(next);
                      loadTab('reports', { rFilter: next });
                    }}
                    style={{ maxWidth: 200 }}
                  >
                    <option value="open">Open</option>
                    <option value="upheld">Upheld</option>
                    <option value="dismissed">Dismissed</option>
                    <option value="all">All</option>
                  </select>
                </div>
                {reports.length ? (
                  <div className="grid">
                    {reports.map((r) => (
                      <article key={r.id} className="card don">
                        <header>
                          <span className="chip">{r.food}</span>
                          <span
                            className={`st st-${r.status === 'open' ? 'available' : r.status === 'upheld' ? 'completed' : 'cancelled'}`}
                          >
                            {r.status}
                          </span>
                        </header>
                        <p className="meta">
                          <b>Reported by</b> {r.reporter_name} ({r.reporter_role}), earlier fake reports:{' '}
                          {r.reporter_fakes}
                        </p>
                        <p className="meta">
                          <b>Supplier</b> {r.supplier_name}, warnings so far: {r.supplier_warnings}
                        </p>
                        <p style={{ marginTop: '.4rem' }}>{r.reason}</p>
                        <p className="meta">{timeAgo(r.created_at)}</p>
                        <div className="act">
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={async () => {
                              try {
                                const p = await rpc<string | null>('admin_report_photo', { p_id: r.id });
                                setReportPhotos((prev) => ({ ...prev, [r.id]: p || null }));
                              } catch (err) {
                                toast(err instanceof Error ? err.message : 'Failed to load photo.', true);
                              }
                            }}
                          >
                            View photo
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => {
                              setNotifyScope('user');
                              setNotifyUserVal(r.supplier_id);
                              setTab('notify');
                            }}
                          >
                            Message supplier
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => {
                              setNotifyScope('user');
                              setNotifyUserVal(r.reporter_id);
                              setTab('notify');
                            }}
                          >
                            Message reporter
                          </button>
                        </div>
                        {reportPhotos[r.id] && (
                          <img
                            className="adm-photo"
                            src={reportPhotos[r.id]!}
                            alt="Reported food"
                          />
                        )}
                        {r.status === 'open' ? (
                          <>
                            <input
                              className="adm-note"
                              placeholder="Note for the user (optional)"
                              maxLength={200}
                              value={reportNotes[r.id] || ''}
                              onChange={(e) =>
                                setReportNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                              }
                            />
                            <div className="act">
                              <button
                                type="button"
                                className="btn danger sm"
                                onClick={async () => {
                                  if (
                                    !window.confirm(
                                      'Confirm the food was spoiled? The supplier gets a warning (or is removed if this is their second).'
                                    )
                                  )
                                    return;
                                  try {
                                    await rpc('admin_resolve_report', {
                                      p_id: r.id,
                                      p_verdict: 'upheld',
                                      p_note: reportNotes[r.id] || ''
                                    });
                                    toast('Report closed and everyone was notified.');
                                    loadTab('reports');
                                  } catch (err) {
                                    toast(err instanceof Error ? err.message : 'Action failed.', true);
                                  }
                                }}
                              >
                                Food was spoiled
                              </button>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={async () => {
                                  if (
                                    !window.confirm(
                                      'Mark this report as fake? The reporter gets a warning (or is removed if this is their second).'
                                    )
                                  )
                                    return;
                                  try {
                                    await rpc('admin_resolve_report', {
                                      p_id: r.id,
                                      p_verdict: 'dismissed',
                                      p_note: reportNotes[r.id] || ''
                                    });
                                    toast('Report closed and everyone was notified.');
                                    loadTab('reports');
                                  } catch (err) {
                                    toast(err instanceof Error ? err.message : 'Action failed.', true);
                                  }
                                }}
                              >
                                Report is fake
                              </button>
                            </div>
                          </>
                        ) : (
                          r.admin_note && <p className="meta">Admin note: {r.admin_note}</p>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card empty">
                    <h3>No reports here</h3>
                  </div>
                )}
              </>
            )}

            {tab === 'users' && (
              <>
                <div className="page-h">
                  <div>
                    <h1>Users</h1>
                    <p>Warn, ban, message, edit or delete any account.</p>
                  </div>
                </div>
                <form
                  className="adm-search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadTab('users', { uQ: userQuery.trim() });
                  }}
                >
                  <input
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Search name, email, phone, address or ID"
                  />
                  <button className="btn">Search</button>
                </form>
                {users.length ? (
                  <div className="grid">
                    {users.map((u) => (
                      <article key={u.id} className="card don">
                        <header>
                          <span className="chip">{u.role}</span>
                          {u.banned && <span className="st st-cancelled">banned</span>}
                        </header>
                        <h3>{u.org_name || u.full_name || u.email || u.id.slice(0, 8)}</h3>
                        <p className="meta">
                          {u.email || ''} {u.phone || ''}
                        </p>
                        {u.address && <p className="meta">{u.address}</p>}
                        <p className="meta">
                          Warnings: {u.warnings} &middot; Fake reports: {u.fake_reports}
                          {u.rating_count ? ` · ★ ${Number(u.rating_avg).toFixed(1)} (${u.rating_count})` : ''}
                        </p>
                        <div className="act">
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => {
                              setNotifyScope('user');
                              setNotifyUserVal(u.id);
                              setTab('notify');
                            }}
                          >
                            Message
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={async () => {
                              if (!window.confirm('Send a warning to this user?')) return;
                              await rpc('admin_user_action', { p_id: u.id, p_action: 'warn' });
                              toast('Done.');
                              loadTab('users');
                            }}
                          >
                            Warn
                          </button>
                          {u.banned ? (
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={async () => {
                                if (!window.confirm('Unban this account and reset its warnings?')) return;
                                await rpc('admin_user_action', { p_id: u.id, p_action: 'unban' });
                                toast('Done.');
                                loadTab('users');
                              }}
                            >
                              Unban
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn danger sm"
                              onClick={async () => {
                                if (
                                  !window.confirm(
                                    'Ban this account forever? It will never be able to log in again.'
                                  )
                                )
                                  return;
                                await rpc('admin_user_action', { p_id: u.id, p_action: 'ban' });
                                toast('Done.');
                                loadTab('users');
                              }}
                            >
                              Ban forever
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => openRowEditor('profiles', u.id)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={async () => {
                              if (
                                !window.confirm('Permanently delete this account and all its data?')
                              )
                                return;
                              await rpc('admin_user_action', { p_id: u.id, p_action: 'delete' });
                              toast('Done.');
                              loadTab('users');
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card empty">
                    <h3>No users found</h3>
                  </div>
                )}
              </>
            )}

            {tab === 'data' && (
              <>
                <div className="page-h">
                  <div>
                    <h1>All data</h1>
                    <p>Open any row to change any field, or delete it.</p>
                  </div>
                </div>
                <form
                  className="adm-search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadTab('data', { dTable: dataTable, dQ: dataQuery.trim() });
                  }}
                >
                  <select
                    value={dataTable}
                    onChange={(e) => {
                      setDataTable(e.target.value);
                      loadTab('data', { dTable: e.target.value, dQ: dataQuery.trim() });
                    }}
                  >
                    {TABLES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    value={dataQuery}
                    onChange={(e) => setDataQuery(e.target.value)}
                    placeholder="Search this table"
                  />
                  <button className="btn">Show</button>
                </form>
                {dataRows.length ? (
                  <div className="card tblwrap">
                    <table>
                      <thead>
                        <tr>
                          {(COLS[dataTable] || ['id']).map((c) => (
                            <th key={c}>{c}</th>
                          ))}
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {dataRows.map((r) => (
                          <tr key={String(r.id)}>
                            {(COLS[dataTable] || ['id']).map((c) => (
                              <td key={c}>{String(r[c] ?? '').slice(0, 60)}</td>
                            ))}
                            <td>
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => openRowEditor(dataTable, String(r.id))}
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="card empty">
                    <h3>Nothing found</h3>
                  </div>
                )}
              </>
            )}

            {tab === 'notify' && (
              <>
                <div className="page-h">
                  <div>
                    <h1>Send a message</h1>
                    <p>
                      Appears in Alerts. Greetings, thank-yous and warnings also pop up on screen.
                      Use {'{name}'} to insert their name.
                    </p>
                  </div>
                </div>
                <form className="card formcard" onSubmit={sendAdminNotify}>
                  <div className="row">
                    <div className="field">
                      <label htmlFor="ns">Send to</label>
                      <select
                        id="ns"
                        value={notifyScope}
                        onChange={(e) =>
                          setNotifyScope(
                            e.target.value as 'all' | 'supplier' | 'ngo' | 'buyer' | 'user'
                          )
                        }
                      >
                        <option value="all">Everyone</option>
                        <option value="supplier">All suppliers</option>
                        <option value="ngo">All NGOs</option>
                        <option value="buyer">All buyers</option>
                        <option value="user">One person</option>
                      </select>
                    </div>
                    {notifyScope === 'user' && (
                      <div className="field">
                        <label htmlFor="nv">User ID, email or phone</label>
                        <input
                          id="nv"
                          value={notifyUserVal}
                          onChange={(e) => setNotifyUserVal(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="nk">Type</label>
                    <select
                      id="nk"
                      value={notifyKind}
                      onChange={(e) =>
                        setNotifyKind(
                          e.target.value as 'info' | 'greeting' | 'thanks' | 'warning'
                        )
                      }
                    >
                      <option value="info">Notice</option>
                      <option value="greeting">Greeting (popup)</option>
                      <option value="thanks">Thank you (popup)</option>
                      <option value="warning">Warning (popup)</option>
                    </select>
                  </div>
                  <div className="chips" aria-label="Templates">
                    {TEMPLATES.map((t) => (
                      <button
                        key={t[0]}
                        type="button"
                        onClick={() => {
                          setNotifyKind(t[1]);
                          setNotifyTitle(t[2]);
                          setNotifyBody(t[3]);
                        }}
                      >
                        {t[0]}
                      </button>
                    ))}
                  </div>
                  <div className="field" style={{ marginTop: '1rem' }}>
                    <label htmlFor="nt">Title</label>
                    <input
                      id="nt"
                      value={notifyTitle}
                      onChange={(e) => setNotifyTitle(e.target.value)}
                      maxLength={120}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="nb">Message</label>
                    <textarea
                      id="nb"
                      value={notifyBody}
                      onChange={(e) => setNotifyBody(e.target.value)}
                      maxLength={600}
                    />
                  </div>
                  <button className="btn">Send message</button>
                </form>
              </>
            )}
          </div>

          {editModal && (
            <div
              className="modal-bg"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setEditModal(null);
              }}
            >
              <div className="modal wide" role="dialog" aria-modal="true">
                <h2>Edit {editModal.table.replace(/s$/, '')}</h2>
                <form onSubmit={saveRowEdit} style={{ marginTop: '1rem' }}>
                  {Object.keys(editModal.draft).map((k) => {
                    const ro = k === 'id' || k === 'created_at';
                    const val = editModal.draft[k];
                    return (
                      <div key={k} className="field">
                        <label>{k}</label>
                        {val.length > 90 ? (
                          <textarea
                            readOnly={ro}
                            value={val}
                            onChange={(e) =>
                              setEditModal((prev) =>
                                prev
                                  ? { ...prev, draft: { ...prev.draft, [k]: e.target.value } }
                                  : null
                              )
                            }
                          />
                        ) : (
                          <input
                            readOnly={ro}
                            value={val}
                            onChange={(e) =>
                              setEditModal((prev) =>
                                prev
                                  ? { ...prev, draft: { ...prev.draft, [k]: e.target.value } }
                                  : null
                              )
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                  <p className="hint">
                    Leave a field empty to clear it. Only the fields you change are saved.
                  </p>
                  <div className="btns" style={{ marginTop: '1rem' }}>
                    <button className="btn">Save changes</button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => deleteRow(editModal.table, editModal.id)}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => setEditModal(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
