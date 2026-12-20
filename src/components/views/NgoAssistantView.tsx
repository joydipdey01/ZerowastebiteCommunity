'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useAppUI } from '../ToastContext';
import { haversineKm } from '@/lib/utils';
import type { Donation } from '@/lib/types';

interface ChatMsg {
  id: number;
  role: 'user' | 'bot';
  text: string;
}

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

export function NgoAssistantView({
  onNavigate
}: {
  onNavigate: (v: 'feed' | 'pickups') => void;
}) {
  const { sb, profile, myLoc, dataVersion, bumpDataVersion } = useAuth();
  const { toast, popup, lang } = useAppUI();
  const [available, setAvailable] = useState<Donation[]>([]);
  const [pickups, setPickups] = useState<Donation[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 1,
      role: 'bot',
      text: 'Hello! I am your ZeroWasteBite NGO Coordinator. Try saying or typing: "Accept the nearest food donation", "Show cooked meals within 5 km", or "Mark my latest pickup as distributed to 25 people".'
    }
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  const loadContext = useCallback(async () => {
    if (!sb || !profile) return;
    const loc = myLoc();
    const [aRes, pRes] = await Promise.all([
      sb
        .from('donations')
        .select('*')
        .eq('status', 'available')
        .eq('kind', 'free')
        .gt('best_before', new Date().toISOString())
        .order('best_before')
        .limit(30),
      sb
        .from('donations')
        .select('*')
        .eq('accepted_by', profile.id)
        .in('status', ['accepted'])
        .order('accepted_at', { ascending: false })
        .limit(20)
    ]);

    const av = ((aRes.data as Donation[]) || []).map((d) => ({
      ...d,
      _km: loc && d.lat != null && d.lng != null ? haversineKm(loc.lat, loc.lng, d.lat, d.lng) : null
    }));
    if (loc) av.sort((x, y) => (x._km ?? 1e9) - (y._km ?? 1e9));
    setAvailable(av);
    setPickups((pRes.data as Donation[]) || []);
  }, [sb, profile, myLoc]);

  useEffect(() => {
    loadContext();
  }, [loadContext, dataVersion]);

  const appendMsg = (role: 'user' | 'bot', text: string) => {
    setMessages((prev) => [...prev, { id: Date.now() + Math.floor(Math.random() * 1000), role, text }]);
  };

  const runCommand = async (rawCommand: string) => {
    const cmd = rawCommand.trim();
    if (!cmd || !sb) return;
    appendMsg('user', cmd);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/ai/ngo-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          command: cmd,
          available: available.map((d, i) => ({
            id: d.id,
            index: i + 1,
            title: d.title,
            category: d.category,
            servings: d.servings,
            address: d.address,
            best_before: d.best_before,
            dist_km: d._km != null ? Number(d._km.toFixed(1)) : null,
            status: d.status
          })),
          pickups: pickups.map((p, i) => ({
            id: p.id,
            index: i + 1,
            title: p.title,
            servings: p.servings,
            status: p.status,
            workflow_stage: p.workflow_stage,
            pickup_code: p.pickup_code,
            address: p.address
          }))
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Command failed.');
      const action = data.result;

      if (action.action === 'accept_donation') {
        const target = available.find((d) => d.id === action.donation_id);
        const { data: rpcRes, error } = await sb.rpc('accept_donation', { p_id: action.donation_id });
        if (error) throw error;
        const code = (rpcRes as { pickup_code?: string } | null)?.pickup_code;
        appendMsg(
          'bot',
          `✓ Accepted "${target?.title || 'donation'}"!${code ? ` Auto-generated pickup code: ${code}.` : ''} The supplier has been notified automatically.`
        );
        popup({
          kind: 'thanks',
          title: 'Pickup accepted by AI command!',
          body: `You accepted "${target?.title || 'donation'}".${code ? ` Pickup verification code: ${code}.` : ''} Check My pickups to coordinate collection.`,
          cta: 'View pickup'
        });
        bumpDataVersion();
        await loadContext();
      } else if (action.action === 'mark_collected') {
        const { error } = await sb.rpc('mark_collected', {
          p_id: action.donation_id,
          p_code: action.pickup_code || null
        });
        if (error) throw error;
        appendMsg('bot', `✓ ${action.reply || 'Marked as collected!'}`);
        bumpDataVersion();
        await loadContext();
      } else if (action.action === 'complete_donation') {
        const { error } = await sb.rpc('complete_donation', {
          p_id: action.donation_id,
          p_people: Number(action.people_served || 1)
        });
        if (error) throw error;
        appendMsg('bot', `✓ ${action.reply || 'Distribution recorded! Impact updated.'}`);
        toast('Impact dashboard updated.');
        bumpDataVersion();
        await loadContext();
      } else if (action.action === 'filter_available') {
        const filtered = available.filter((d) => {
          const okCat = !action.category || d.category === action.category;
          const okDist = !action.max_km || d._km == null || d._km <= action.max_km;
          return okCat && okDist;
        });
        const summary = filtered.length
          ? filtered
              .slice(0, 6)
              .map(
                (d, i) =>
                  `${i + 1}. ${d.title} (${d.servings} servings${d._km != null ? `, ${d._km.toFixed(1)} km` : ''})`
              )
              .join('\n')
          : 'No matching live donations right now.';
        appendMsg('bot', `${action.reply}\n${summary}`);
      } else if (action.action === 'show_pickups') {
        const summary = pickups.length
          ? pickups
              .map(
                (p, i) =>
                  `${i + 1}. ${p.title} — ${p.workflow_stage}${p.pickup_code ? ` (Code: ${p.pickup_code})` : ''}`
              )
              .join('\n')
          : 'You have no active pickups right now.';
        appendMsg('bot', `${action.reply}\n${summary}`);
      } else {
        appendMsg('bot', action.reply || 'Done.');
      }
    } catch (err) {
      appendMsg('bot', err instanceof Error ? err.message : 'Something went wrong.');
      toast(err instanceof Error ? err.message : 'Command failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runCommand(input);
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
      toast('Voice input is not supported in this browser. Type your command below.', true);
      return;
    }
    const rec = new SR();
    rec.lang = lang === 'hi' ? 'hi-IN' : lang === 'bn' ? 'bn-IN' : 'en-IN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript || '';
      if (text) setInput(text);
    };
    rec.onerror = () => setRecording(false);
    rec.onend = () => setRecording(false);
    recRef.current = rec;
    setRecording(true);
    rec.start();
  };

  return (
    <div>
      <div className="page-h">
        <div>
          <h1>AI Coordinator Assistant</h1>
          <p>Accept donations and coordinate pickups using natural-language commands.</p>
        </div>
        <div className="page-actions">
          <span className="model-badge" data-no-translate>
            <Sparkles size={12} style={{ verticalAlign: '-1px' }} /> ZeroWasteBite AI
          </span>
          <button type="button" className="btn ghost sm" onClick={() => onNavigate('feed')}>
            Available food ({available.length})
          </button>
          <button type="button" className="btn ghost sm" onClick={() => onNavigate('pickups')}>
            My pickups ({pickups.length})
          </button>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <div className="chips" style={{ marginTop: 0, marginBottom: '.85rem' }}>
          {[
            'Show available donations',
            'Accept the nearest food donation',
            'Show my active pickups'
          ].map((q) => (
            <button key={q} type="button" onClick={() => runCommand(q)} disabled={busy}>
              <Sparkles size={13} /> {q}
            </button>
          ))}
        </div>

        <div className="chat-box">
          {messages.map((m) => (
            <div key={m.id} className={`chat-msg ${m.role}`} style={{ whiteSpace: 'pre-line' }}>
              {m.text}
            </div>
          ))}
        </div>

        <form className="chat-input" onSubmit={handleSubmit}>
          <button
            type="button"
            className={`btn ghost sm mic-btn${recording ? ' recording' : ''}`}
            onClick={toggleVoice}
            aria-label="Speak command"
          >
            {recording ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='e.g. "Accept the nearest biryani donation"'
            disabled={busy}
          />
          <button className="btn sm" disabled={busy || !input.trim()} aria-busy={busy}>
            <Send size={15} /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
