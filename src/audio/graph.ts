/** 音声レイヤーを Web Audio の形につなぐ。スマホ（ネイティブ）とブラウザで共通。 */
import type { AudioBuffer, AudioBufferSourceNode, AudioNode, BaseAudioContext, GainNode } from 'react-native-audio-api';
import type { AudioLayer } from '../game/types';

export interface MixGraph { sources: AudioBufferSourceNode[]; output: GainNode }
export const FADE_IN_S = 0.25;
export const FADE_OUT_S = 0.3;

/**
 * 素材 → 個別の音量 → 左右の位置 → 全体の音量（音割れ防止＋フェード）→ dest
 * 全部の素材の開始を、同じ時計（context.currentTime）の時刻で予約するので、ずれずに重なる。
 */
export function connectMix(ctx: BaseAudioContext, buffers: Map<string, AudioBuffer>, layers: AudioLayer[], masterGain: number, durationMs: number, t0: number, dest: AudioNode): MixGraph {
  const output = ctx.createGain();
  const end = t0 + durationMs / 1000;
  output.gain.setValueAtTime(0, t0);
  output.gain.linearRampToValueAtTime(masterGain, t0 + FADE_IN_S);
  output.gain.setValueAtTime(masterGain, end);
  output.gain.linearRampToValueAtTime(0, end + FADE_OUT_S);
  output.connect(dest);
  const sources = layers.map((l) => {
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(l.assetId)!;
    if (l.loop) src.loop = true;
    const gain = ctx.createGain(); gain.gain.value = l.volume;
    const pan = ctx.createStereoPanner(); pan.pan.value = l.pan;
    src.connect(gain); gain.connect(pan); pan.connect(output);
    src.start(t0 + l.startMs / 1000);
    if (l.loop) src.stop(end + FADE_OUT_S);
    return src;
  });
  return { sources, output };
}
