/**
 * 難易度とモードの設定値。バランス調整はこのファイルだけで行う。
 */
export type ModeId = 'listening' | 'search' | 'memory' | 'survival';
export type LevelNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const LEVELS: LevelNo[] = [1, 2, 3, 4, 5, 6, 7];
export const MODE_IDS: ModeId[] = ['listening', 'search', 'memory', 'survival'];

export const MODES: Record<ModeId, { id: ModeId; label: string; summary: string; how: string }> = {
  listening: { id: 'listening', label: '聞き分けチャレンジ', summary: '指定された人の話だけを聞きとる', how: '何人もの声が同時に流れます。指定された人の話だけに集中して、質問に答えてください。' },
  search: { id: 'search', label: '音源探索', summary: '音の種類・回数・順番・方向を当てる', how: 'いろいろな音が重なって鳴ります。鳴った音の種類や回数、順番を聞きとってください。' },
  memory: { id: 'memory', label: '記憶力チャレンジ', summary: '全員の会話を覚えて答える', how: '全員の話を覚えてください。何を聞かれるかは、聞き終わるまでわかりません。' },
  survival: { id: 'survival', label: '集中力サバイバル', summary: 'ライフ3つ。聞く相手が次々に変わる', how: '1問ごとに、聞く相手や音が変わります。まちがいか時間切れでライフが1つ減ります。' },
};

export interface LevelConfig {
  level: LevelNo; name: string; summary: string;
  /** 会話の人数 */
  voices: number;
  /** 環境音の大きさ（ターゲットとの差、dB）。null は環境音なし */
  ambienceDb: number | null;
  /** 前の人の話にどれだけ重ねるか（0＝重ならない、1＝ほぼ同時） */
  overlap: number;
  /** 妨害する声の大きさ（ターゲットとの差、dB） */
  distractorDb: number;
  /** ターゲットが妨害音に埋もれないための下限（重なっている音の合計との差、dB） */
  minSnrDb: number;
  /** 同時に注目する人数 */
  targets: 1 | 2;
  /** 聞き分け：1回の再生で出す質問数 */
  listeningQuestions: 1 | 2;
  /** 音源探索：鳴る音の種類の数 */
  soundKinds: number;
  /** 音源探索：数える音の回数の上限 */
  maxCount: number;
  /** 記憶力：1回の再生で出す質問数 */
  memoryQuestions: 1 | 2 | 3;
  answerMs: number;
  /** 難易度ボーナス（最大10点） */
  bonus: number;
  /** 似た声の人を同時に出すか */
  allowSimilar: boolean;
  /** 開始前に対象を見せておく時間（サバイバルの自動開始） */
  briefingMs: number;
}
export const LEVEL: Record<LevelNo, LevelConfig> = {
  1: { level: 1, name: 'Beginner', summary: '2人の短い会話', voices: 2, ambienceDb: null, overlap: 0.45, distractorDb: -8, minSnrDb: 7, targets: 1, listeningQuestions: 1, soundKinds: 3, maxCount: 3, memoryQuestions: 1, answerMs: 15000, bonus: 1, allowSimilar: false, briefingMs: 5000 },
  2: { level: 2, name: 'Easy', summary: '2人の会話と、軽い環境音', voices: 2, ambienceDb: -14, overlap: 0.6, distractorDb: -6, minSnrDb: 5, targets: 1, listeningQuestions: 1, soundKinds: 3, maxCount: 4, memoryQuestions: 1, answerMs: 15000, bonus: 3, allowSimilar: false, briefingMs: 5000 },
  3: { level: 3, name: 'Normal', summary: '3人の会話が重なる', voices: 3, ambienceDb: null, overlap: 0.7, distractorDb: -4, minSnrDb: 3, targets: 1, listeningQuestions: 1, soundKinds: 4, maxCount: 4, memoryQuestions: 2, answerMs: 13000, bonus: 4, allowSimilar: false, briefingMs: 4500 },
  4: { level: 4, name: 'Advanced', summary: '3人の会話と環境音', voices: 3, ambienceDb: -12, overlap: 0.8, distractorDb: -3, minSnrDb: 1.5, targets: 1, listeningQuestions: 1, soundKinds: 4, maxCount: 5, memoryQuestions: 2, answerMs: 12000, bonus: 6, allowSimilar: true, briefingMs: 4000 },
  5: { level: 5, name: 'Hard', summary: '4人の会話と環境音。回答時間が短い', voices: 4, ambienceDb: -11, overlap: 0.85, distractorDb: -2, minSnrDb: 0, targets: 1, listeningQuestions: 1, soundKinds: 5, maxCount: 5, memoryQuestions: 3, answerMs: 9000, bonus: 7, allowSimilar: true, briefingMs: 3500 },
  6: { level: 6, name: 'Expert', summary: '5人の会話。注目する人が2人', voices: 5, ambienceDb: -10, overlap: 0.88, distractorDb: -2, minSnrDb: -1.5, targets: 2, listeningQuestions: 1, soundKinds: 6, maxCount: 6, memoryQuestions: 3, answerMs: 9000, bonus: 9, allowSimilar: true, briefingMs: 3500 },
  7: { level: 7, name: 'Master', summary: '6人の会話。2人分をまとめて質問', voices: 6, ambienceDb: -10, overlap: 0.9, distractorDb: -1, minSnrDb: -3, targets: 2, listeningQuestions: 2, soundKinds: 6, maxCount: 6, memoryQuestions: 3, answerMs: 8000, bonus: 10, allowSimilar: true, briefingMs: 3000 },
};

/** 1ステージの質問数と、クリアに必要な正解数 */
export const STAGE = { questions: 6, passCorrect: 4 } as const;
export const SURVIVAL = { rounds: 12, passCorrect: 9, lives: 3, answerMsScale: 0.85 } as const;
/** 同じ段階で続けて失敗したら、やさしい設定を提案する回数 */
export const ASSIST_AFTER_FAILURES = 3;
/** やさしい設定：妨害音を小さく、回答時間を長くする（難易度ボーナスはなし、ランキング対象外） */
export const ASSIST = { distractorDb: -5, answerScale: 1.5 } as const;
/** 直近のプレイで出した問題を避けるために覚えておく数 */
export const RECENT_LIMIT = 60;
/** 今日のチャレンジの設定 */
export const DAILY = { mode: 'listening' as ModeId, level: 3 as LevelNo };

export function questionsPerRound(mode: ModeId, level: LevelNo): number {
  return mode === 'listening' ? LEVEL[level].listeningQuestions : mode === 'memory' ? LEVEL[level].memoryQuestions : 1;
}
export function totalRounds(mode: ModeId, level: LevelNo): number {
  return mode === 'survival' ? SURVIVAL.rounds : STAGE.questions / questionsPerRound(mode, level);
}
export function passCorrect(mode: ModeId): number { return mode === 'survival' ? SURVIVAL.passCorrect : STAGE.passCorrect; }
