/** 段階の解放と、つまずいたときの提案 */
import { ASSIST_AFTER_FAILURES, LEVELS, MODE_IDS, type LevelNo, type ModeId } from './levels';
import type { SessionResult } from './session';

export interface ModeProgress { unlocked: LevelNo; cleared: LevelNo[]; failures: Partial<Record<LevelNo, number>> }
export type Progress = Record<ModeId, ModeProgress>;
export const initialProgress = (): Progress =>
  Object.fromEntries(MODE_IDS.map((m) => [m, { unlocked: 1, cleared: [], failures: {} }])) as unknown as Progress;

export function applyResult(p: Progress, r: SessionResult): { progress: Progress; unlockedLevel: LevelNo | null } {
  // 今日のチャレンジと途中でやめたプレイは、進行に影響させない
  if (r.daily || r.aborted) return { progress: p, unlockedLevel: null };
  const m = p[r.mode];
  if (!r.cleared) {
    return { progress: { ...p, [r.mode]: { ...m, failures: { ...m.failures, [r.level]: (m.failures[r.level] ?? 0) + 1 } } }, unlockedLevel: null };
  }
  const next = r.level === m.unlocked && r.level < LEVELS.length ? ((r.level + 1) as LevelNo) : null;
  return {
    progress: { ...p, [r.mode]: { unlocked: next ?? m.unlocked, cleared: m.cleared.includes(r.level) ? m.cleared : [...m.cleared, r.level].sort(), failures: { ...m.failures, [r.level]: 0 } } },
    unlockedLevel: next,
  };
}
export const shouldOfferAssist = (p: Progress, mode: ModeId, level: LevelNo) => (p[mode].failures[level] ?? 0) >= ASSIST_AFTER_FAILURES;
