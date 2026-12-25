import type { LevelNo, ModeId } from './levels';
import type { SceneId, SpeakerId } from '../content/speakers';

export interface AudioLayer {
  assetId: string;
  role: 'target' | 'distractor' | 'ambience';
  startMs: number;
  /** 音量（1.0＝素材そのまま） */
  volume: number;
  /** 左右の位置（-1＝左、0＝中央、1＝右） */
  pan: number;
  loop?: boolean;
  speakerId?: SpeakerId;
}
export type QuestionKind = 'fact' | 'who' | 'firstSpeaker' | 'lastSpeaker' | 'soundCount' | 'soundLast' | 'soundFirst' | 'soundAbsent' | 'soundSide';
export interface Question { id: string; kind: QuestionKind; prompt: string; choices: string[]; correctIndex: number }

export type Briefing =
  | { type: 'speakers'; targets: SpeakerId[] }
  | { type: 'everyone' }
  | { type: 'sound'; soundId: string; task: 'count' | 'side' }
  | { type: 'sounds'; candidates: string[]; task: 'first' | 'last' | 'absent' };

export interface Round {
  /** 問題の組み合わせを表すID（連続して同じ問題を出さないために使う） */
  key: string;
  seed: string;
  mode: ModeId;
  level: LevelNo;
  sceneId: SceneId;
  briefing: Briefing;
  /** 画面に並べる人物（会話の問題のみ。並び順は左右の位置とそろえる） */
  cast: { speakerId: SpeakerId; label: string; pan: number }[];
  layers: AudioLayer[];
  /** 音割れを防ぐための全体の音量 */
  masterGain: number;
  durationMs: number;
  questions: Question[];
  answerMs: number;
  needsHeadphones: boolean;
  /** 振り返り用の台本 */
  script: { label: string; text: string }[];
}
export interface RoundParams {
  mode: ModeId; level: LevelNo; seed: string; index: number;
  headphones: boolean; assist: boolean; avoid: readonly string[];
  /** 音声が読み込めず問題を差し替えた回数 */
  attempt?: number;
}
