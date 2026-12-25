import manifest from './audio-manifest.json';
import linesJson from './lines.json';
import type { SceneId, SpeakerId } from './speakers';

/** 問題の素材（台本・音声の一覧）が変わったら上げる。ランキングの検証で、同じ版どうしを比べるために使う。 */
export const CONTENT_VERSION = 1;

export type FactCategory = 'drink' | 'food' | 'item' | 'place' | 'number' | 'time' | 'day';
export const CATEGORY_LABEL: Record<FactCategory, string> = {
  drink: '飲み物', food: '食べ物', item: '品物', place: '場所', number: '数字', time: '時刻', day: '曜日',
};
export interface Fact { category: FactCategory; value: string }
export interface Line { id: string; scene: SceneId; speaker: SpeakerId; text: string; facts: Fact[] }
export interface AudioAsset {
  assetId: string; filePath: string; category: string; speakerId: string | null; sceneTags: string[];
  durationMs: number; language: string | null; licenseSource: string; commercialUseAllowed: boolean;
  attributionRequired: boolean; rms: number;
  /** 40msごとの最大振幅（1文字64段階）。端末で重い計算をせずに、重ねたときの音割れを防ぐために使う */
  peaks: string;
}

export const LINES = linesJson as Line[];
export const LINE_BY_ID: Record<string, Line> = Object.fromEntries(LINES.map((l) => [l.id, l]));
export const ENVELOPE_MS = manifest.envelopeMs;
export const ASSETS = manifest.assets as AudioAsset[];
export const ASSET_BY_ID: Record<string, AudioAsset> = Object.fromEntries(ASSETS.map((a) => [a.assetId, a]));

/** 分類ごとの答えの候補（誤答の選択肢に使う） */
export const VALUES: Record<FactCategory, string[]> = (() => {
  const out = {} as Record<FactCategory, string[]>;
  for (const c of Object.keys(CATEGORY_LABEL) as FactCategory[]) {
    out[c] = [...new Set(LINES.flatMap((l) => l.facts.filter((f) => f.category === c).map((f) => f.value)))];
  }
  return out;
})();
