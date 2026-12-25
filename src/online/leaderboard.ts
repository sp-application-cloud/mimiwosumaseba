/**
 * ランキングの窓口。画面からはこの形だけを使う（接続先のサービスを変えても画面は変わらない）。
 * EXPO_PUBLIC_RANKING_URL を設定していないときは「未接続」になる。見せかけの順位は出さない。
 */
import type { ScoreSubmission } from '../game/verify';
import type { Player } from '../save/model';
import type { Board, BoardMode, Period } from './api';

/** retry：通信の問題なので後で送り直す／rejected：内容が受け付けられないので送り直さない */
export class LeaderboardError extends Error { constructor(message: string, public kind: 'retry' | 'rejected') { super(message); } }
export interface Leaderboard {
  connected: boolean;
  register(nickname: string): Promise<Player>;
  rename(p: Player, nickname: string): Promise<Player>;
  remove(p: Player): Promise<void>;
  submit(p: Player, s: ScoreSubmission): Promise<{ rank: number | null }>;
  board(p: Player | null, period: Period, mode: BoardMode): Promise<Board>;
  report(p: Player, publicId: string): Promise<void>;
}

export class HttpLeaderboard implements Leaderboard {
  connected = true;
  constructor(private url: string, private timeoutMs = 10000) {}
  private async call<T>(method: string, path: string, p: Player | null, body?: unknown): Promise<T> {
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), this.timeoutMs);
    let r: Response;
    try {
      r = await fetch(this.url.replace(/\/$/, '') + path, { method, signal: ac.signal, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(p ? { Authorization: `Bearer ${p.playerId}.${p.secret}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw new LeaderboardError('通信できませんでした。電波の良い場所でもう一度お試しください', 'retry'); } finally { clearTimeout(timer); }
    const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!r.ok) throw new LeaderboardError(j?.error ?? 'ランキングのサーバーでエラーが起きました', r.status >= 500 || r.status === 429 || r.status === 408 ? 'retry' : 'rejected');
    if (j === null) throw new LeaderboardError('サーバーの応答を読めませんでした', 'retry');
    return j;
  }
  register(nickname: string) { return this.call<Player>('POST', '/v1/players', null, { nickname }); }
  async rename(p: Player, nickname: string) { return { ...p, nickname: (await this.call<{ nickname: string }>('PUT', '/v1/players/me', p, { nickname })).nickname }; }
  async remove(p: Player) { await this.call('DELETE', '/v1/players/me', p); }
  submit(p: Player, s: ScoreSubmission) { return this.call<{ rank: number | null }>('POST', '/v1/scores', p, s); }
  board(p: Player | null, period: Period, mode: BoardMode) { return this.call<Board>('GET', `/v1/ranking?period=${period}&mode=${mode}`, p); }
  async report(p: Player, publicId: string) { await this.call('POST', '/v1/reports', p, { publicId }); }
}
const no = () => Promise.reject(new LeaderboardError('ランキングは、まだサーバーに接続されていません', 'rejected'));
export const unconnected: Leaderboard = { connected: false, register: no, rename: no, remove: no, submit: no, board: no, report: no };

const url = process.env.EXPO_PUBLIC_RANKING_URL;
export const leaderboard: Leaderboard = url ? new HttpLeaderboard(url) : unconnected;
