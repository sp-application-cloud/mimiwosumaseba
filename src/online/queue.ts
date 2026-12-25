/** 未送信スコアの送信。同じセッションは二重に登録しない（サーバー側でも防ぐ）。 */
import type { ScoreSubmission } from '../game/verify';
import { PENDING_LIMIT, type Player } from '../save/model';
import { LeaderboardError, type Leaderboard } from './leaderboard';

export function enqueue(pending: ScoreSubmission[], s: ScoreSubmission): ScoreSubmission[] {
  if (pending.some((p) => p.config.sessionId === s.config.sessionId)) return pending;
  return [...pending, s].slice(-PENDING_LIMIT);
}
export interface FlushResult { sent: { sessionId: string; rank: number | null }[]; rejected: { sessionId: string; reason: string }[]; failed: string | null }
/** 古い順に送る。通信エラーなら、そこで止めて残りは次回に回す */
export async function flush(lb: Leaderboard, player: Player | null, pending: ScoreSubmission[]): Promise<FlushResult> {
  const out: FlushResult = { sent: [], rejected: [], failed: null };
  if (!lb.connected || !player) return out;
  for (const s of pending) {
    const sessionId = s.config.sessionId;
    try { out.sent.push({ sessionId, rank: (await lb.submit(player, s)).rank }); } catch (e) {
      if (e instanceof LeaderboardError && e.kind === 'rejected') out.rejected.push({ sessionId, reason: e.message });
      else { out.failed = e instanceof Error ? e.message : '送信できませんでした'; break; }
    }
  }
  return out;
}
