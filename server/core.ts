/**
 * ランキングサーバーの本体。保存先は Db の形だけに依存する（Cloudflare D1 でも手元の SQLite でも動く）。
 * 点数はアプリの申告を信用せず、問題を作り直して採点した値を保存する。
 */
import { dayStart, weekStart } from '../src/game/dates';
import { MODE_IDS, type ModeId } from '../src/game/levels';
import { verifySubmission } from '../src/game/verify';
import type { Board, BoardMode, Period, RankRow } from '../src/online/api';
import { cleanNickname, nicknameError } from '../src/online/nickname';

export interface Db { run(sql: string, ...args: (string | number | null)[]): Promise<{ changes: number }>; all<T>(sql: string, ...args: (string | number | null)[]): Promise<T[]> }
const MAX_BODY = 60_000;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' };
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const fail = (error: string, status = 400) => json({ error }, status);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)).buffer as ArrayBuffer);
interface P { player_id: string; public_id: string; nickname: string }

async function auth(req: Request, db: Db): Promise<P | null> {
  const m = /^Bearer ([0-9a-f-]{36})\.([0-9a-f]{48})$/.exec(req.headers.get('Authorization') ?? '');
  if (!m) return null;
  return (await db.all<P>('SELECT player_id, public_id, nickname FROM players WHERE player_id = ? AND secret_hash = ?', m[1], await sha(m[2])))[0] ?? null;
}
async function body(req: Request): Promise<Record<string, unknown> | null> {
  const t = await req.text();
  if (t.length > MAX_BODY) return null;
  try { const x: unknown = JSON.parse(t); return typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : null; } catch { return null; }
}

export async function ranking(db: Db, period: Period, mode: BoardMode, me: string | null, now: number): Promise<Board> {
  const since = period === 'day' ? dayStart(now) : period === 'week' ? weekStart(now) : 0;
  // モードごとの自己ベストを1件ずつ選び、「すべて」ではその合計で比べる。同点は正答率、次に平均回答時間
  const rows = await db.all<{ player_id: string; public_id: string; nickname: string; score: number; acc: number; ms: number }>(
    `WITH b AS (SELECT s.*, ROW_NUMBER() OVER (PARTITION BY player_id, mode ORDER BY score DESC, 1.0 * correct / total DESC, avg_ms ASC, received_at ASC) AS n
       FROM scores s WHERE received_at >= ? AND (? = 'all' OR mode = ?))
     SELECT p.player_id, p.public_id, p.nickname, SUM(b.score) AS score, 1.0 * SUM(b.correct) / SUM(b.total) AS acc, AVG(b.avg_ms) AS ms
     FROM b JOIN players p ON p.player_id = b.player_id WHERE b.n = 1 AND p.hidden = 0
     GROUP BY p.player_id ORDER BY score DESC, acc DESC, ms ASC, MIN(b.received_at) ASC`, since, mode, mode);
  const all: RankRow[] = rows.map((r, i) => ({ rank: i + 1, publicId: r.public_id, nickname: r.nickname, score: r.score, accuracy: r.acc, avgResponseMs: Math.round(r.ms), me: r.player_id === me }));
  return { period, mode, rows: all.slice(0, 100), me: all.find((r) => r.me) ?? null, updatedAt: now };
}

export async function handle(req: Request, db: Db, now = Date.now()): Promise<Response> {
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), route = `${req.method} ${url.pathname}`;
    if (route === 'GET /v1/health') return json({ ok: true });
    const me = await auth(req, db);
    if (route === 'GET /v1/ranking') {
      const period = url.searchParams.get('period') ?? 'total', mode = url.searchParams.get('mode') ?? 'all';
      if (!['total', 'day', 'week'].includes(period) || (mode !== 'all' && !MODE_IDS.includes(mode as ModeId))) return fail('指定が正しくありません');
      return json(await ranking(db, period as Period, mode as BoardMode, me?.player_id ?? null, now));
    }
    if (route === 'POST /v1/players') {
      const nickname = String((await body(req))?.nickname ?? ''), err = nicknameError(nickname);
      if (err) return fail(err);
      const playerId = crypto.randomUUID(), secret = random(), name = cleanNickname(nickname);
      await db.run('INSERT INTO players (player_id, public_id, secret_hash, nickname, created_at) VALUES (?, ?, ?, ?, ?)', playerId, crypto.randomUUID(), await sha(secret), name, now);
      return json({ playerId, secret, nickname: name }, 201);
    }
    if (!me) return fail('ランキングの登録情報を確認できません', 401);
    if (route === 'PUT /v1/players/me') {
      const nickname = String((await body(req))?.nickname ?? ''), err = nicknameError(nickname);
      if (err) return fail(err);
      await db.run('UPDATE players SET nickname = ? WHERE player_id = ?', cleanNickname(nickname), me.player_id);
      return json({ nickname: cleanNickname(nickname) });
    }
    if (route === 'DELETE /v1/players/me') {
      for (const t of ['scores', 'players']) await db.run(`DELETE FROM ${t} WHERE player_id = ?`, me.player_id);
      await db.run('DELETE FROM reports WHERE reporter_id = ? OR target_public_id = ?', me.player_id, me.public_id);
      return json({ ok: true });
    }
    if (route === 'POST /v1/scores') {
      const b = await body(req);
      const v = verifySubmission(b as never, now);
      if (!v.ok) {
        await db.run('INSERT INTO rejections (player_id, reason, received_at) VALUES (?, ?, ?)', me.player_id, v.reason, now);
        return fail(`スコアを登録できませんでした：${v.reason}`, 422);
      }
      const r = v.result;
      // 同じセッションは1回だけ登録する。送り直しは成功として扱う（アプリが「未送信」のまま残さないように）
      await db.run('INSERT OR IGNORE INTO scores (session_id, player_id, mode, level, score, correct, total, avg_ms, max_streak, seed, finished_at, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        r.sessionId, me.player_id, r.mode, r.level, r.score, r.correct, r.total, r.avgResponseMs, r.maxStreak, (b as { config: { seed: string } }).config.seed, r.finishedAt, now);
      return json({ rank: (await ranking(db, 'total', r.mode, me.player_id, now)).me?.rank ?? null });
    }
    if (route === 'POST /v1/reports') {
      const id = String((await body(req))?.publicId ?? '');
      if (!(await db.all('SELECT 1 FROM players WHERE public_id = ?', id)).length) return fail('相手が見つかりません', 404);
      await db.run('INSERT OR IGNORE INTO reports (reporter_id, target_public_id, created_at) VALUES (?, ?, ?)', me.player_id, id, now);
      return json({ ok: true });
    }
    return fail('見つかりません', 404);
  } catch (e) { console.error(e); return fail('サーバーでエラーが起きました', 500); }
}
