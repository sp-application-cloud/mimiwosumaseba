/** 採点。1問100点満点：正解60＋速度20＋連続正解10＋難易度10 */
import { LEVEL, type LevelNo } from './levels';

export const SCORE = { correct: 60, speedMax: 20, streakMax: 10, streakStep: 2, bonusMax: 10, /** この時間までに答えれば速度点は満点 */ fullSpeedMs: 1500 } as const;

export interface ScoreInput { correct: boolean; timedOut: boolean; responseMs: number; limitMs: number; /** この問題の前までの連続正解数 */ streakBefore: number; level: LevelNo; assist: boolean }
export interface ScoreBreakdown { base: number; speed: number; streak: number; bonus: number; total: number }

export function speedPoints(responseMs: number, limitMs: number): number {
  if (!(responseMs >= 0) || responseMs >= limitMs) return 0;
  if (responseMs <= SCORE.fullSpeedMs) return SCORE.speedMax;
  const rest = (limitMs - responseMs) / (limitMs - SCORE.fullSpeedMs);
  return Math.max(0, Math.min(SCORE.speedMax, Math.round(SCORE.speedMax * rest)));
}
export function streakPoints(streakBefore: number): number {
  return Math.max(0, Math.min(SCORE.streakMax, Math.floor(streakBefore) * SCORE.streakStep));
}
export function scoreAnswer(i: ScoreInput): ScoreBreakdown {
  if (!i.correct || i.timedOut || i.responseMs > i.limitMs) return { base: 0, speed: 0, streak: 0, bonus: 0, total: 0 };
  const base = SCORE.correct, speed = speedPoints(i.responseMs, i.limitMs), streak = streakPoints(i.streakBefore);
  const bonus = i.assist ? 0 : Math.min(SCORE.bonusMax, LEVEL[i.level].bonus);
  return { base, speed, streak, bonus, total: base + speed + streak + bonus };
}
