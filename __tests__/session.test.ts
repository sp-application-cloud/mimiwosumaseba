import { initialProgress, applyResult, shouldOfferAssist } from '../src/game/progress';
import { LEVEL, LEVELS, MODE_IDS, SURVIVAL, type LevelNo, type ModeId } from '../src/game/levels';
import { SCORE, scoreAnswer, speedPoints, streakPoints } from '../src/game/scoring';
import { applyAnswer, createSession, currentRound, isFinished, replaceRound, restoreSession, summarize, type SessionConfig, type SessionState } from '../src/game/session';
import { verifySubmission } from '../src/game/verify';
import { dayStart, jstDate, weekStart } from '../src/game/dates';
import { CONTENT_VERSION } from '../src/content/catalog';

const cfg = (mode: ModeId = 'listening', level: LevelNo = 1, o: Partial<SessionConfig> = {}): SessionConfig => ({ sessionId: 'session-0001', seed: 'seed-0001', mode, level, headphones: true, assist: false, daily: null, avoid: [], startedAt: 0, ...o });
export function play(c: SessionConfig, pick: (i: number, correct: number) => number | null, ms = 2000): { s: SessionState; elapsed: number } {
  let s = createSession(c), i = 0, elapsed = 0;
  while (!isFinished(s)) { const r = currentRound(s), q = r.questions[s.question]; if (s.question === 0) elapsed += r.durationMs; const a = pick(i++, q.correctIndex); elapsed += a === null ? r.answerMs : ms; s = applyAnswer(s, r, a, a === null ? r.answerMs : ms); }
  return { s, elapsed };
}
const base = { correct: true, timedOut: false, responseMs: 0, limitMs: 10000, streakBefore: 0, level: 1 as LevelNo, assist: false };

describe('採点', () => {
  test('正解は60点、誤答と時間切れは0点', () => {
    expect(scoreAnswer(base).base).toBe(60);
    expect(scoreAnswer({ ...base, correct: false }).total).toBe(0);
    expect(scoreAnswer({ ...base, timedOut: true, responseMs: 10000 }).total).toBe(0);
  });
  test('速度点は0〜20点で、遅いほど下がる', () => {
    expect(speedPoints(0, 10000)).toBe(20); expect(speedPoints(10000, 10000)).toBe(0); expect(speedPoints(99999, 10000)).toBe(0); expect(speedPoints(NaN, 10000)).toBe(0);
    let prev = 21; for (let t = 0; t <= 10000; t += 250) { const p = speedPoints(t, 10000); expect(p).toBeLessThanOrEqual(prev); expect(p).toBeGreaterThanOrEqual(0); prev = p; }
  });
  test('連続正解と難易度ボーナスは最大10点', () => {
    expect([0, 1, 3, 5, 50].map(streakPoints)).toEqual([0, 2, 6, 10, 10]);
    for (const l of LEVELS) expect(LEVEL[l].bonus).toBeLessThanOrEqual(SCORE.bonusMax);
    expect(scoreAnswer({ ...base, level: 7, assist: true }).bonus).toBe(0);
  });
  test('1問の合計は100点を超えず、最高で100点になる', () => {
    for (const level of LEVELS) for (const streakBefore of [0, 9]) for (const responseMs of [0, 5000, 10000]) expect(scoreAnswer({ ...base, level, streakBefore, responseMs }).total).toBeLessThanOrEqual(100);
    expect(scoreAnswer({ ...base, level: 7, streakBefore: 9 }).total).toBe(100);
  });
});

describe('セッションの進行', () => {
  test('4モード・全段階を最後まで終えられる', () => {
    for (const m of MODE_IDS) for (const l of LEVELS) {
      const { s } = play(cfg(m, l), (_, c) => c); const r = summarize(s, 1);
      expect(r.cleared).toBe(true); expect(r.correct).toBe(m === 'survival' ? 12 : 6); expect(r.maxStreak).toBe(r.total); expect(r.score).toBeLessThanOrEqual(r.total * 100);
    }
  });
  test('誤答で連続正解が切れる', () => {
    const { s } = play(cfg(), (i, c) => (i === 2 ? (c + 1) % 3 : c));
    expect(s.answers.map((a) => a.score.streak)).toEqual([0, 2, 0, 0, 2, 4]); expect(s.maxStreak).toBe(3);
  });
  test('時間切れは未回答として数え、次へ進む', () => {
    const { s } = play(cfg(), () => null); const r = summarize(s, 1);
    expect(r).toMatchObject({ total: 6, correct: 0, score: 0, cleared: false }); expect(s.answers.every((a) => a.timedOut)).toBe(true);
  });
  test('サバイバルは、ライフがなくなると終わる', () => {
    const { s } = play(cfg('survival', 2), () => null);
    expect(s.lives).toBe(0); expect(s.answers).toHaveLength(SURVIVAL.lives); expect(summarize(s, 1).roundsReached).toBe(3);
  });
  test('サバイバルは、毎回聞く対象が変わる', () => {
    let s = createSession(cfg('survival', 3)); const targets: string[] = [];
    while (!isFinished(s)) { const r = currentRound(s); targets.push(JSON.stringify(r.briefing)); s = applyAnswer(s, r, r.questions[0].correctIndex, 1000); }
    expect(new Set(targets).size).toBeGreaterThan(7);
  });
  test('終わったあとの回答は無視する（二重タップ対策）', () => {
    const { s } = play(cfg(), (_, c) => c); expect(applyAnswer(s, currentRound(createSession(cfg())), 0, 100)).toBe(s);
  });
  test('音声が読めないときは別の問題に差し替わる', () => {
    const s = createSession(cfg()); expect(currentRound(replaceRound(s)).key).not.toBe(currentRound(s).key);
  });
  test('中断したプレイを、同じ状態に復元できる', () => {
    let s = createSession(cfg('memory', 5, { avoid: ['x'] }));
    for (let i = 0; i < 4; i++) s = applyAnswer(s, currentRound(s), 1, 3000);
    expect(restoreSession(s.config, s.answers)).toEqual(s);
  });
});

describe('段階の解放', () => {
  const res = (level: LevelNo, cleared: boolean, o = {}) => ({ ...summarize(createSession(cfg('listening', level)), 1), cleared, ...o });
  test('クリアで次が解放され、失敗しても進行は減らない', () => {
    let p = initialProgress();
    let r = applyResult(p, res(1, true)); expect(r.unlockedLevel).toBe(2); p = r.progress;
    p = applyResult(p, res(2, false)).progress; expect(p.listening.unlocked).toBe(2); expect(p.search.unlocked).toBe(1);
    r = applyResult(p, res(1, true)); expect(r.unlockedLevel).toBeNull(); expect(r.progress.listening.unlocked).toBe(2);
  });
  test('3回続けて失敗すると、やさしい設定を提案する（段階は飛ばさない）', () => {
    let p = initialProgress(); for (let i = 0; i < 3; i++) { expect(shouldOfferAssist(p, 'listening', 1)).toBe(false); p = applyResult(p, res(1, false)).progress; }
    expect(shouldOfferAssist(p, 'listening', 1)).toBe(true); expect(p.listening.unlocked).toBe(1);
  });
  test('途中でやめたプレイと今日のチャレンジは、進行に影響しない', () => {
    const p = initialProgress(); expect(applyResult(p, res(1, false, { aborted: true })).progress).toBe(p); expect(applyResult(p, res(1, true, { daily: '2026-12-25' })).progress).toBe(p);
  });
});

describe('スコアの検証（サーバー側）', () => {
  const make = (c = cfg('listening', 3)) => { const { s, elapsed } = play(c, (_, k) => k); return { contentVersion: CONTENT_VERSION, config: c, answers: s.answers.map(({ round, attempt, question, questionId, choice, responseMs }) => ({ round, attempt, question, questionId, choice, responseMs })), finishedAt: elapsed + 10000, claimedScore: s.score }; };
  test('正しいスコアは、全モードで通る', () => {
    for (const m of MODE_IDS) for (const l of [1, 5, 7] as LevelNo[]) expect(verifySubmission(make(cfg(m, l)), 1e9)).toMatchObject({ ok: true });
  });
  test('書き換えたスコア・問題・順番・時間を拒否する', () => {
    const a = make(); const bad = (x: object) => expect(verifySubmission({ ...a, ...x } as never, 1e9).ok).toBe(false);
    bad({ claimedScore: a.claimedScore + 1 }); bad({ claimedScore: 99999 });
    bad({ config: { ...a.config, seed: 'another-seed' } }); bad({ config: { ...a.config, level: 7 } }); bad({ config: { ...a.config, assist: true } });
    bad({ answers: a.answers.slice(0, 3) }); bad({ answers: [...a.answers].reverse() }); bad({ answers: a.answers.map((x) => ({ ...x, responseMs: 1 })) });
    bad({ finishedAt: 5000 }); bad({ finishedAt: 1e12 }); bad({ contentVersion: 0 }); bad({ answers: null }); expect(verifySubmission(null as never, 0).ok).toBe(false);
  });
});

test('日付の区切りは日本時間、週は月曜始まり', () => {
  const t = Date.parse('2026-12-25T00:30:00+09:00'); // 金曜日
  expect(jstDate(t)).toBe('2026-12-25'); expect(dayStart(t)).toBe(Date.parse('2026-12-25T00:00:00+09:00')); expect(weekStart(t)).toBe(Date.parse('2026-12-21T00:00:00+09:00'));
});
