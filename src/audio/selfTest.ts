/**
 * 音声エンジンの自己診断。ゲームと同じつなぎ方で音を重ね、出てくる波形そのものを調べる。
 * 設定 →「音声チェック」から、実機でも実行できる。
 */
import { OfflineAudioContext } from 'react-native-audio-api';
import type { AudioLayer } from '../game/types';
import { generateRound } from '../game/generator';
import { LEVELS } from '../game/levels';
import { audio } from './engine';
import { connectMix } from './graph';

export interface Check { name: string; ok: boolean; detail: string }
/** 実際の再生と同じサンプリング周波数で調べる（runSelfTest の始めに決める） */
let RATE = 44100;

export async function render(layers: AudioLayer[], masterGain: number, durationMs: number): Promise<[Float32Array, Float32Array]> {
  const buffers = await audio.load(layers.map((l) => l.assetId));
  const ctx = new OfflineAudioContext(2, Math.ceil(((durationMs + 400) / 1000) * RATE), RATE);
  connectMix(ctx, buffers, layers, masterGain, durationMs, 0, ctx.destination);
  const out = await ctx.startRendering();
  return [out.getChannelData(0), out.getChannelData(1)];
}
const rms = (x: Float32Array, fromMs: number, toMs: number) => {
  const a = Math.floor((fromMs / 1000) * RATE), b = Math.min(x.length, Math.floor((toMs / 1000) * RATE));
  let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
const L = (assetId: string, startMs: number, volume: number, pan: number, loop = false): AudioLayer => ({ assetId, role: loop ? 'ambience' : 'target', startMs, volume, pan, loop });

export async function runSelfTest(): Promise<Check[]> {
  await audio.unlock();
  RATE = audio.info().sampleRate || 44100;
  const out: Check[] = [];
  const add = async (name: string, f: () => Promise<[boolean, string]>) => {
    try { const [ok, detail] = await f(); out.push({ name, ok, detail }); } catch (e) { out.push({ name, ok: false, detail: String(e) }); }
  };
  const a = L('cafe_red_01', 300, 1, 0), b = L('cafe_blue_01', 300, 1, 0), amb = L('amb_cafe', 0, 0.5, 0, true);
  await add('会話2つと環境音の同時再生', async () => {
    // 3つを重ねた波形が、1つずつの波形の足し算と一致するか（どれかが鳴っていなければ一致しない）
    const all = (await render([a, b, amb], 0.6, 3000))[0], one = await Promise.all([a, b, amb].map((x) => render([x], 0.6, 3000)));
    let d = 0, s = 0; for (let i = 0; i < all.length; i++) { const e = all[i] - one[0][0][i] - one[1][0][i] - one[2][0][i]; d += e * e; s += all[i] * all[i]; }
    const each = one.map((x) => rms(x[0], 400, 2500));
    return [Math.sqrt(d / s) < 0.01 && each.every((x) => x > 0.005), `ずれ ${(Math.sqrt(d / s) * 100).toFixed(2)}%／各音 ${each.map((x) => x.toFixed(3)).join('・')}`];
  });
  await add('開始時刻', async () => {
    const [x] = await render([L('snd_knock', 1000, 1, 0)], 1, 2500);
    const i = x.findIndex((v) => Math.abs(v) > 0.02); const ms = (i / RATE) * 1000;
    return [ms >= 995 && ms <= 1060, `1000ms に設定 → ${ms.toFixed(0)}ms で鳴り始め`];
  });
  await add('個別の音量', async () => {
    const [f] = await render([a], 1, 3000), [h] = await render([{ ...a, volume: 0.5 }], 1, 3000);
    const r = rms(h, 400, 2800) / rms(f, 400, 2800); return [Math.abs(r - 0.5) < 0.02, `0.5 に設定 → ${r.toFixed(3)} 倍`];
  });
  await add('左右の位置', async () => {
    const [l1, r1] = await render([{ ...a, pan: -0.9 }], 1, 3000), [l2, r2] = await render([{ ...a, pan: 0.9 }], 1, 3000);
    const x = rms(l1, 400, 2800) / rms(r1, 400, 2800), y = rms(r2, 400, 2800) / rms(l2, 400, 2800);
    return [x > 5 && y > 5, `左に設定 → 左が ${x.toFixed(1)} 倍／右に設定 → 右が ${y.toFixed(1)} 倍`];
  });
  await add('フェードイン', async () => {
    const [x] = await render([amb], 1, 2000); const s = rms(x, 0, 40), e = rms(x, 600, 1200); return [s < e * 0.35, `始まり ${s.toFixed(4)} → 通常 ${e.toFixed(4)}`];
  });
  await add('音割れなし（全7段階）', async () => {
    let peak = 0;
    for (const level of LEVELS) for (let i = 0; i < 3; i++) {
      const r = generateRound({ mode: 'listening', level, seed: `selftest-${i}`, index: i, headphones: true, assist: false, avoid: [] });
      for (const ch of await render(r.layers, r.masterGain, r.durationMs)) for (let k = 0; k < ch.length; k++) peak = Math.max(peak, Math.abs(ch[k]));
    }
    return [peak < 1 && peak > 0.2, `最大 ${(20 * Math.log10(peak)).toFixed(1)} dBFS（0未満なら音割れなし）`];
  });
  return out;
}
