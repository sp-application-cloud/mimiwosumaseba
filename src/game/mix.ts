import { ASSET_BY_ID, ENVELOPE_MS } from '../content/catalog';
import type { AudioLayer } from './types';

/** 重ねたときの最大音量の上限（0dBFS＝1.0 に対して約 -1.4dB の余裕） */
export const PEAK_CEILING = 0.85;
const CODE: Record<string, number> = {};
'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { CODE[c] = i / 63; });

export const dbToGain = (db: number) => Math.pow(10, db / 20);
export const gainToDb = (g: number) => 20 * Math.log10(Math.max(g, 1e-9));

/** 左右の音量（等パワー。StereoPannerNode のモノラル入力と同じ式） */
export function panGains(pan: number): [number, number] {
  const x = ((Math.max(-1, Math.min(1, pan)) + 1) / 2) * (Math.PI / 2);
  return [Math.cos(x), Math.sin(x)];
}
export function layerEndMs(l: AudioLayer): number { return l.startMs + (ASSET_BY_ID[l.assetId]?.durationMs ?? 0); }
/** 環境音を除いた再生時間 */
export function mixDurationMs(layers: AudioLayer[]): number {
  return Math.max(0, ...layers.filter((l) => l.role !== 'ambience').map(layerEndMs));
}

/** 全部の音の波が最悪の形で重なったと考えたときの、左右それぞれの最大振幅 */
export function peakUpperBound(layers: AudioLayer[], durationMs: number): number {
  const slots = Math.ceil(durationMs / ENVELOPE_MS) + 2;
  const L = new Float64Array(slots), R = new Float64Array(slots);
  for (const l of layers) {
    const a = ASSET_BY_ID[l.assetId];
    if (!a) continue;
    const [gl, gr] = panGains(l.pan);
    const n = a.peaks.length;
    for (let s = 0; s < slots; s++) {
      // この枠にかかる素材側の枠（最大3つ）のうち、いちばん大きいもの
      const from = Math.floor((s * ENVELOPE_MS - l.startMs) / ENVELOPE_MS);
      let p = 0;
      for (let k = from; k <= from + 2; k++) {
        const i = l.loop ? ((k % n) + n) % n : k;
        if (i >= 0 && i < n) p = Math.max(p, CODE[a.peaks[i]]);
      }
      L[s] += p * l.volume * gl; R[s] += p * l.volume * gr;
    }
  }
  let m = 0;
  for (let s = 0; s < slots; s++) m = Math.max(m, L[s], R[s]);
  return m;
}
/** 音割れしない範囲で、なるべく大きい全体音量。やさしい問題と難しい問題で音量が変わりすぎないよう上限をつける */
export function safeMasterGain(layers: AudioLayer[], durationMs: number): number {
  const peak = peakUpperBound(layers, durationMs);
  return peak <= 0 ? 1 : Math.min(1.2, PEAK_CEILING / peak);
}

/** ターゲットの声と、同じ時間に鳴っている妨害音の合計との差（dB） */
export function targetSnrDb(layers: AudioLayer[], target: AudioLayer): number {
  const t = ASSET_BY_ID[target.assetId];
  const s = target.startMs, e = s + t.durationMs;
  let noise = 0;
  for (const l of layers) {
    if (l === target) continue;
    const a = ASSET_BY_ID[l.assetId];
    const ov = l.loop ? 1 : Math.max(0, Math.min(e, layerEndMs(l)) - Math.max(s, l.startMs)) / t.durationMs;
    noise += ov * Math.pow(a.rms * l.volume, 2);
  }
  return noise === 0 ? 60 : 10 * Math.log10(Math.pow(t.rms * target.volume, 2) / noise);
}
