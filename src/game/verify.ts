/** ランキングに送るデータと、サーバー側の検証。サーバーは問題を作り直して、自分で採点する。 */
import { CONTENT_VERSION } from '../content/catalog';
import { LEVELS, MODE_IDS, RECENT_LIMIT, totalRounds, SURVIVAL } from './levels';
import { currentRound, isFinished, restoreSession, summarize, type AnswerRecord, type SessionConfig, type SessionResult } from './session';

export interface ScoreSubmission { contentVersion: number; config: SessionConfig; answers: AnswerRecord[]; finishedAt: number; claimedScore: number }
export type VerifyResult = { ok: true; result: SessionResult } | { ok: false; reason: string };
/** 人間が問題文を読んで答えるのに、最低限かかる時間 */
export const MIN_HUMAN_MS = 150;

export function verifySubmission(x: ScoreSubmission, now: number): VerifyResult {
  const no = (reason: string): VerifyResult => ({ ok: false, reason });
  try {
    if (!x || typeof x !== 'object' || !x.config || !Array.isArray(x.answers)) return no('形式が正しくありません');
    const c = x.config;
    if (x.contentVersion !== CONTENT_VERSION) return no('アプリの版が違います。最新版に更新してください');
    if (typeof c.sessionId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(c.sessionId) || typeof c.seed !== 'string' || c.seed.length < 8 || c.seed.length > 80) return no('セッション情報が正しくありません');
    if (!MODE_IDS.includes(c.mode) || !LEVELS.includes(c.level) || typeof c.headphones !== 'boolean') return no('モードか難易度が正しくありません');
    if (c.assist || c.daily) return no('このプレイはランキングの対象外です');
    if (!Array.isArray(c.avoid) || c.avoid.length > RECENT_LIMIT || c.avoid.some((a) => typeof a !== 'string' || a.length > 400)) return no('問題の履歴が正しくありません');
    if (x.answers.length === 0 || x.answers.length > SURVIVAL.rounds) return no('回答の数が正しくありません');
    if (x.answers.some((a) => typeof a.responseMs !== 'number' || !Number.isFinite(a.responseMs) || a.responseMs < 0)) return no('回答時間が正しくありません');
    if (x.answers.some((a) => a.choice !== null && a.responseMs < MIN_HUMAN_MS)) return no('回答が速すぎます');
    const s = restoreSession(c, x.answers);
    if (!isFinished(s)) return no('最後まで終わっていないプレイです');
    if (!Number.isFinite(c.startedAt) || !Number.isFinite(x.finishedAt) || x.finishedAt > now + 5 * 60_000) return no('時刻が正しくありません');
    // 音声を聞いた時間と回答時間の合計より短い時間では終わらない
    let need = x.answers.reduce((a, b) => a + b.responseMs, 0), t = restoreSession(c, []);
    const rounds = Math.min(totalRounds(c.mode, c.level), s.round);
    for (let i = 0; i < rounds; i++) {
      const first = x.answers.find((a) => a.round === i)!;
      const r = currentRound({ ...t, round: i, attempt: first.attempt, roundKeys: s.roundKeys.slice(0, i) });
      need += r.durationMs;
    }
    if (x.finishedAt - c.startedAt < need * 0.95) return no('プレイ時間が短すぎます');
    const result = summarize(s, x.finishedAt);
    if (result.score !== x.claimedScore) return no('点数が一致しません');
    return { ok: true, result };
  } catch (e) { return no(e instanceof Error ? e.message : '検証できませんでした'); }
}
