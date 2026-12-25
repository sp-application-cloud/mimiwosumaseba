import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { audio } from '../audio/engine';
import { leaderboard } from '../online/leaderboard';
import { flush } from '../online/queue';
import type { SaveData, Settings } from './model';
import { loadSave, writeSave, type LoadStatus } from './storage';

interface Ctx {
  save: SaveData; status: LoadStatus; storageError: boolean;
  update(f: (s: SaveData) => SaveData): void;
  setSettings(p: Partial<Settings>): void;
  /** 未送信のスコアを送る */
  sync(): Promise<void>;
  /** 送信の結果（セッションごと） */
  sent: Record<string, { rank: number | null } | { rejected: string }>;
  syncError: string | null; syncing: boolean;
}
const C = createContext<Ctx | null>(null);
export const useSave = () => { const c = useContext(C); if (!c) throw new Error('SaveProvider がありません'); return c; };

export function SaveProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [save, setSave] = useState<SaveData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('ok');
  const [storageError, setStorageError] = useState(false);
  const [sent, setSent] = useState<Ctx['sent']>({});
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const ref = useRef<SaveData | null>(null);
  const busy = useRef(false);

  useEffect(() => { void loadSave().then((r) => { ref.current = r.data; audio.setVolume(r.data.settings); setStatus(r.status); setSave(r.data); }); }, []);
  const update = useCallback((f: (s: SaveData) => SaveData) => {
    const next = f(ref.current!);
    ref.current = next; setSave(next); audio.setVolume(next.settings);
    void writeSave(next).then((ok) => setStorageError(!ok));
  }, []);
  const setSettings = useCallback((p: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...p } })), [update]);
  const sync = useCallback(async () => {
    const s = ref.current;
    if (busy.current || !s || !s.player || !leaderboard.connected || s.pending.length === 0) return;
    busy.current = true; setSyncing(true);
    try {
      const r = await flush(leaderboard, s.player, s.pending);
      const done = new Set([...r.sent, ...r.rejected].map((x) => x.sessionId));
      if (done.size) update((d) => ({ ...d, pending: d.pending.filter((p) => !done.has(p.config.sessionId)) }));
      setSent((o) => ({ ...o, ...Object.fromEntries(r.sent.map((x) => [x.sessionId, { rank: x.rank }])), ...Object.fromEntries(r.rejected.map((x) => [x.sessionId, { rejected: x.reason }])) }));
      setSyncError(r.failed);
    } finally { busy.current = false; setSyncing(false); }
  }, [update]);

  // 起動したとき・アプリに戻ったとき・通信が戻ったときに、未送信のスコアを送り直す
  const ready = save !== null;
  useEffect(() => {
    if (!ready) return;
    void sync();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void sync(); });
    const timer = setInterval(() => void sync(), 60_000);
    const on = () => void sync();
    if (Platform.OS === 'web') window.addEventListener('online', on);
    return () => { sub.remove(); clearInterval(timer); if (Platform.OS === 'web') window.removeEventListener('online', on); };
  }, [ready, sync]);

  const value = useMemo(() => (save ? { save, status, storageError, update, setSettings, sync, sent, syncError, syncing } : null), [save, status, storageError, update, setSettings, sync, sent, syncError, syncing]);
  return value ? <C.Provider value={value}>{children}</C.Provider> : <>{fallback}</>;
}
