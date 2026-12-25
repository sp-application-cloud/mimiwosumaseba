/** 端末に保存するデータの形と、壊れたデータを直しながら読む処理。 */
import { initialProgress, type Progress } from '../game/progress';
import { LEVELS, MODE_IDS, RECENT_LIMIT, type LevelNo, type ModeId } from '../game/levels';
import type { AnswerRecord, SessionConfig, SessionResult } from '../game/session';
import type { ScoreSubmission } from '../game/verify';

export const SAVE_VERSION = 1;
export const HISTORY_LIMIT = 200;
export const PENDING_LIMIT = 50;
export interface Settings { master: number; se: number; muted: boolean; /** 音を聞く機器。null はまだ選んでいない */ headphones: boolean | null; largeText: boolean; reduceMotion: boolean }
export interface Player { playerId: string; secret: string; nickname: string }
export interface SaveData {
  version: number; tutorialDone: boolean; settings: Settings; progress: Progress;
  /** モード・段階ごとの自己ベスト（キーは bestKey） */
  best: Record<string, number>;
  history: SessionResult[]; recentKeys: string[];
  pending: ScoreSubmission[]; player: Player | null;
  active: { config: SessionConfig; answers: AnswerRecord[] } | null;
  daily: { date: string; score: number } | null;
}
export const bestKey = (mode: ModeId, level: LevelNo) => `${mode}:${level}`;
export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION, tutorialDone: false,
  settings: { master: 0.8, se: 0.6, muted: false, headphones: null, largeText: false, reduceMotion: false },
  progress: initialProgress(), best: {}, history: [], recentKeys: [], pending: [], player: null, active: null, daily: null,
});

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
const arr = (x: unknown) => (Array.isArray(x) ? x : []);

/** 読めた項目だけを使い、壊れた項目は初期値にする。全体が読めないときは例外 */
export function parseSave(text: string): SaveData {
  const raw: unknown = JSON.parse(text);
  if (!isObj(raw)) throw new Error('保存データの形が正しくありません');
  const d = defaultSave();
  const s = isObj(raw.settings) ? raw.settings : {};
  const p = isObj(raw.progress) ? raw.progress : {};
  for (const m of MODE_IDS) {
    const x = p[m];
    if (!isObj(x)) continue;
    d.progress[m] = {
      unlocked: Math.round(num(x.unlocked, 1, 1, LEVELS.length)) as LevelNo,
      cleared: arr(x.cleared).filter((l): l is LevelNo => LEVELS.includes(l as LevelNo)),
      failures: isObj(x.failures) ? Object.fromEntries(Object.entries(x.failures).filter(([k, v]) => LEVELS.includes(Number(k) as LevelNo) && typeof v === 'number')) : {},
    };
  }
  const pl = raw.player, ac = raw.active, dy = raw.daily;
  return {
    version: SAVE_VERSION, tutorialDone: bool(raw.tutorialDone, false),
    settings: { master: num(s.master, 0.8, 0, 1), se: num(s.se, 0.6, 0, 1), muted: bool(s.muted, false), headphones: typeof s.headphones === 'boolean' ? s.headphones : null, largeText: bool(s.largeText, false), reduceMotion: bool(s.reduceMotion, false) },
    progress: d.progress,
    best: isObj(raw.best) ? (Object.fromEntries(Object.entries(raw.best).filter(([, v]) => typeof v === 'number')) as Record<string, number>) : {},
    history: arr(raw.history).filter((h) => isObj(h) && typeof h.score === 'number' && MODE_IDS.includes(h.mode as ModeId) && LEVELS.includes(h.level as LevelNo)).slice(0, HISTORY_LIMIT) as SessionResult[],
    recentKeys: arr(raw.recentKeys).filter((k): k is string => typeof k === 'string').slice(-RECENT_LIMIT),
    pending: arr(raw.pending).filter((x) => isObj(x) && isObj(x.config)).slice(-PENDING_LIMIT) as ScoreSubmission[],
    player: isObj(pl) && typeof pl.playerId === 'string' && typeof pl.secret === 'string' && typeof pl.nickname === 'string' ? (pl as unknown as Player) : null,
    active: isObj(ac) && isObj(ac.config) && Array.isArray(ac.answers) ? (ac as unknown as SaveData['active']) : null,
    daily: isObj(dy) && typeof dy.date === 'string' && typeof dy.score === 'number' ? { date: dy.date, score: dy.score } : null,
  };
}
