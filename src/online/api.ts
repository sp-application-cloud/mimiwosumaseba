/** ランキングの通信内容（アプリとサーバー共通の型） */
import type { ModeId } from '../game/levels';
export type Period = 'total' | 'day' | 'week';
export type BoardMode = ModeId | 'all';
export interface RankRow { rank: number; publicId: string; nickname: string; score: number; accuracy: number; avgResponseMs: number; me: boolean }
export interface Board { period: Period; mode: BoardMode; rows: RankRow[]; me: RankRow | null; updatedAt: number }
export const PERIOD_LABEL: Record<Period, string> = { total: '総合', day: '日間', week: '週間' };
