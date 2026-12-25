/** 1回のプレイ（セッション）の進行。画面に依存しない。 */
import { generateRound } from './generator';
import { passCorrect, SURVIVAL, totalRounds, type LevelNo, type ModeId } from './levels';
import { scoreAnswer, type ScoreBreakdown } from './scoring';
import type { Round } from './types';

export interface SessionConfig {
  sessionId: string; seed: string; mode: ModeId; level: LevelNo;
  headphones: boolean; assist: boolean;
  /** 今日のチャレンジなら日付（YYYY-MM-DD） */
  daily: string | null;
  /** 開始時点で避ける問題 */
  avoid: string[];
  startedAt: number;
}
export interface AnswerRecord {
  round: number; attempt: number; question: number; questionId: string;
  /** null は時間切れ */
  choice: number | null; responseMs: number;
}
export interface JudgedAnswer extends AnswerRecord {
  correct: boolean; timedOut: boolean; score: ScoreBreakdown;
  prompt: string; choices: string[]; correctIndex: number;
}
export interface SessionState {
  config: SessionConfig; round: number; attempt: number; question: number;
  answers: JudgedAnswer[]; roundKeys: string[];
  streak: number; maxStreak: number; lives: number | null; score: number;
}

export function createSession(config: SessionConfig): SessionState {
  return { config, round: 0, attempt: 0, question: 0, answers: [], roundKeys: [], streak: 0, maxStreak: 0, lives: config.mode === 'survival' ? SURVIVAL.lives : null, score: 0 };
}
export function currentRound(s: SessionState): Round {
  const c = s.config;
  return generateRound({ mode: c.mode, level: c.level, seed: c.seed, index: s.round, headphones: c.headphones, assist: c.assist, avoid: [...c.avoid, ...s.roundKeys], attempt: s.attempt });
}
/** 音声を読み込めなかった問題を、別の問題に差し替える */
export function replaceRound(s: SessionState): SessionState { return { ...s, attempt: s.attempt + 1, question: 0 }; }

export function applyAnswer(s: SessionState, round: Round, choice: number | null, responseMs: number): SessionState {
  if (isFinished(s)) return s;
  const q = round.questions[s.question];
  const ms = Math.max(0, Math.min(Math.round(responseMs), round.answerMs));
  const timedOut = choice === null;
  const correct = !timedOut && choice === q.correctIndex;
  const score = scoreAnswer({ correct, timedOut, responseMs: ms, limitMs: round.answerMs, streakBefore: s.streak, level: s.config.level, assist: s.config.assist });
  const streak = correct ? s.streak + 1 : 0;
  const answer: JudgedAnswer = {
    round: s.round, attempt: s.attempt, question: s.question, questionId: q.id, choice, responseMs: ms, correct, timedOut, score,
    prompt: q.prompt, choices: q.choices, correctIndex: q.correctIndex,
  };
  const last = s.question >= round.questions.length - 1;
  return {
    ...s, answers: [...s.answers, answer], streak, maxStreak: Math.max(s.maxStreak, streak), score: s.score + score.total,
    lives: s.lives === null ? null : s.lives - (correct ? 0 : 1),
    round: last ? s.round + 1 : s.round, question: last ? 0 : s.question + 1, attempt: last ? 0 : s.attempt,
    roundKeys: last ? [...s.roundKeys, round.key] : s.roundKeys,
  };
}
export function isFinished(s: SessionState): boolean {
  return (s.lives !== null && s.lives <= 0) || s.round >= totalRounds(s.config.mode, s.config.level);
}

export interface SessionResult {
  sessionId: string; mode: ModeId; level: LevelNo; daily: string | null; assist: boolean; aborted: boolean;
  score: number; correct: number; total: number; accuracy: number; avgResponseMs: number; maxStreak: number;
  roundsReached: number; cleared: boolean; finishedAt: number;
}
export function summarize(s: SessionState, finishedAt: number, aborted = false): SessionResult {
  const total = s.answers.length, correct = s.answers.filter((a) => a.correct).length;
  return {
    sessionId: s.config.sessionId, mode: s.config.mode, level: s.config.level, daily: s.config.daily, assist: s.config.assist, aborted,
    score: s.score, correct, total, accuracy: total ? correct / total : 0,
    avgResponseMs: total ? Math.round(s.answers.reduce((a, b) => a + b.responseMs, 0) / total) : 0,
    maxStreak: s.maxStreak, roundsReached: s.round, cleared: !aborted && isFinished(s) && correct >= passCorrect(s.config.mode), finishedAt,
  };
}
/** 中断したプレイを、保存した回答から正確に復元する */
export function restoreSession(config: SessionConfig, answers: AnswerRecord[]): SessionState {
  let s = createSession(config), round: Round | null = null, at = '';
  for (const a of answers) {
    if (isFinished(s) || a.round !== s.round || a.question !== s.question || !Number.isInteger(a.attempt) || a.attempt < 0 || a.attempt > 5) throw new Error('回答の順番が正しくありません');
    s = { ...s, attempt: a.attempt };
    const k = `${a.round}/${a.attempt}`;
    if (k !== at) { round = currentRound(s); at = k; }
    if (round!.questions[s.question].id !== a.questionId) throw new Error('問題が一致しません');
    if (a.choice !== null && !(Number.isInteger(a.choice) && a.choice >= 0 && a.choice < round!.questions[s.question].choices.length)) throw new Error('選択肢が正しくありません');
    s = applyAnswer(s, round!, a.choice, a.responseMs);
  }
  return s;
}
