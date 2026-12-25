/**
 * 音声エンジン。複数の音声ファイルを端末内で重ねて同時に再生する。
 * 画面からはこのファイルだけを使う（react-native-audio-api を直接使わない）。
 */
import { AudioContext, AudioManager, type AudioBuffer, type GainNode } from 'react-native-audio-api';
import { Asset } from 'expo-asset';
import { AppState, Platform } from 'react-native';
import { AUDIO_FILES } from '../content/audioFiles';
import { ASSET_BY_ID } from '../content/catalog';
import type { AudioLayer } from '../game/types';
import { log } from '../save/log';
import { connectMix, FADE_OUT_S, type MixGraph } from './graph';

export class AudioLoadError extends Error { constructor(public assetIds: string[]) { super(`音声を読み込めません: ${assetIds.join(', ')}`); } }
export interface Playback {
  /** 再生位置（ミリ秒）。一時停止中は進まない */
  positionMs(): number;
  pause(): Promise<void>; resume(): Promise<void>; stop(): void;
}
/** 端末に展開しておく音声の数（多いとメモリを使う） */
const CACHE_LIMIT = 30;
/** 予約してから鳴り始めるまでの余裕 */
const START_DELAY_S = 0.08;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private mixBus!: GainNode;
  private seBus!: GainNode;
  private cache = new Map<string, AudioBuffer>();
  private volume = { master: 0.8, se: 0.6, muted: false };
  private current: { stop: () => void } | null = null;
  private interruptListeners = new Set<() => void>();
  private paused = false;

  private context(): AudioContext {
    if (this.ctx) return this.ctx;
    if (Platform.OS !== 'web') {
      // マナーモードでもゲームの音が鳴るようにする（音が出ないと遊べないため）。他のアプリの音は止める
      AudioManager.setSystemOptions({ ios: { category: 'playback', mode: 'default', notifyOthersOnDeactivation: true } });
      AudioManager.observeAudioInterruptions('gain');
      AudioManager.addSystemEventListener('interruption', (e) => { if (e.type === 'began') this.notifyInterrupted(); });
      // イヤホンが抜けたときに、突然スピーカーから鳴らさない
      AudioManager.addSystemEventListener('routeChange', (e) => { if (e.reason === 'OldDeviceUnavailable') this.notifyInterrupted(); });
    }
    const ctx = new AudioContext();
    this.mixBus = ctx.createGain(); this.seBus = ctx.createGain();
    this.mixBus.connect(ctx.destination); this.seBus.connect(ctx.destination);
    this.ctx = ctx;
    this.applyVolume();
    return ctx;
  }
  private notifyInterrupted() { this.interruptListeners.forEach((f) => f()); }
  /** 着信・ほかのアプリの音声・イヤホンが抜けた・アプリの切り替えを受け取る */
  onInterrupted(f: () => void): () => void {
    this.interruptListeners.add(f);
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') f(); });
    return () => { this.interruptListeners.delete(f); sub.remove(); };
  }

  setVolume(v: { master: number; se: number; muted: boolean }) { this.volume = v; if (this.ctx) this.applyVolume(); }
  private applyVolume() {
    const m = this.volume.muted ? 0 : curve(this.volume.master);
    const t = this.ctx!.currentTime;
    for (const [bus, g] of [[this.mixBus, m], [this.seBus, m * curve(this.volume.se)]] as const) {
      bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(g, t, 0.03);
    }
  }

  /** ブラウザは、画面を押した直後でないと音を出せない。ボタンを押すたびに呼ぶ */
  async unlock(): Promise<void> {
    try { const c = this.context(); if (!this.paused && c.state !== 'running') await c.resume(); } catch (e) { log('audio', '音声を開始できません', e); }
  }

  private async decode(id: string): Promise<AudioBuffer> {
    const hit = this.cache.get(id);
    if (hit) { this.cache.delete(id); this.cache.set(id, hit); return hit; }
    const mod = AUDIO_FILES[id];
    if (mod === undefined) throw new Error('同梱されていません');
    const ctx = this.context();
    let buf: AudioBuffer;
    try {
      buf = Platform.OS === 'web' ? await ctx.decodeAudioData(await fetchAudio(Asset.fromModule(mod as number).uri)) : await ctx.decodeAudioData(mod as number);
    } catch (first) {
      // 1回だけ、別の読み方で再試行する
      log('audio', `読み込みを再試行: ${id}`, first);
      const a = Asset.fromModule(mod as number); await a.downloadAsync();
      buf = Platform.OS === 'web' ? await ctx.decodeAudioData(await fetchAudio(a.uri)) : await ctx.decodeAudioData(a.localUri ?? a.uri);
    }
    this.cache.set(id, buf);
    while (this.cache.size > CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value!);
    return buf;
  }
  /** 再生に使う音声をすべて読み込む。1つでも読めなければ AudioLoadError */
  async load(ids: string[]): Promise<Map<string, AudioBuffer>> {
    const uniq = [...new Set(ids)];
    const res = await Promise.allSettled(uniq.map((i) => this.decode(i)));
    const bad = uniq.filter((_, i) => res[i].status === 'rejected');
    if (bad.length) { res.forEach((r, i) => { if (r.status === 'rejected') log('audio', `読み込み失敗: ${uniq[i]}`, r.reason); }); throw new AudioLoadError(bad); }
    return new Map(uniq.map((id, i) => [id, (res[i] as PromiseFulfilledResult<AudioBuffer>).value]));
  }

  /** 複数の音声を重ねて再生する。最後まで再生したら onEnded を1回だけ呼ぶ */
  async play(mix: { layers: AudioLayer[]; masterGain: number; durationMs: number }, onEnded: () => void): Promise<Playback> {
    const buffers = await this.load(mix.layers.map((l) => l.assetId));
    this.stopAll();
    const ctx = this.context();
    this.paused = false;
    if (ctx.state !== 'running') await ctx.resume();
    const t0 = ctx.currentTime + START_DELAY_S;
    const graph = connectMix(ctx, buffers, mix.layers, mix.masterGain, mix.durationMs, t0, this.mixBus);
    let done = false;
    const pos = () => Math.max(0, (ctx.currentTime - t0) * 1000);
    // 終了は音声の時計で判定する。一時停止中は時計も止まるので、ずれない
    const timer = setInterval(() => { if (!done && pos() >= mix.durationMs) { finish(FADE_OUT_S + 0.1); onEnded(); } }, 50);
    const finish = (after: number) => { done = true; clearInterval(timer); if (this.current === handle) this.current = null; setTimeout(() => release(graph), after * 1000); };
    const handle: Playback = {
      positionMs: () => Math.min(pos(), mix.durationMs),
      pause: async () => { if (!done) { this.paused = true; await ctx.suspend(); } },
      resume: async () => { if (!done) { this.paused = false; await ctx.resume(); } },
      stop: () => {
        if (done) return;
        if (this.paused) { this.paused = false; graph.output.gain.cancelScheduledValues(0); graph.output.gain.value = 0; finish(0); void ctx.resume().catch(() => {}); return; }
        const t = ctx.currentTime;
        graph.output.gain.cancelScheduledValues(t); graph.output.gain.setTargetAtTime(0, t, 0.03);
        finish(0.2);
      },
    };
    this.current = handle;
    return handle;
  }
  /** 1つの音だけを鳴らす（声の見本、音の確認） */
  async playOne(assetId: string, pan = 0): Promise<void> {
    const durationMs = (ASSET_BY_ID[assetId]?.durationMs ?? 1000) + 300;
    await this.play({ layers: [{ assetId, role: 'target', startMs: 260, volume: 1, pan }], masterGain: 1, durationMs }, () => {});
  }
  /** 操作音。失敗してもゲームは止めない */
  se(name: 'tap' | 'correct' | 'wrong' | 'timeup' | 'count' | 'go' | 'clear' | 'unlock'): void {
    if (this.paused || this.volume.muted) return;
    this.decode(`ui_${name}`).then((b) => {
      const ctx = this.context(); const s = ctx.createBufferSource();
      s.buffer = b; s.connect(this.seBus); s.start(ctx.currentTime);
    }).catch((e) => log('audio', `操作音を鳴らせません: ${name}`, e));
  }
  stopAll() { this.current?.stop(); this.current = null; }
  /** 音量を0〜1で返す（音声チェック画面用） */
  info() { return { state: this.ctx?.state ?? 'closed', sampleRate: this.ctx?.sampleRate ?? 0, cached: this.cache.size }; }
}
/** つまみの位置と聞こえ方を近づける */
const curve = (v: number) => Math.pow(Math.max(0, Math.min(1, v)), 1.6);
function release(g: MixGraph) {
  for (const s of g.sources) { try { s.stop(); } catch { /* すでに終わっている */ } try { s.disconnect(); } catch { /* 同上 */ } }
  try { g.output.disconnect(); } catch { /* 同上 */ }
}
async function fetchAudio(uri: string): Promise<ArrayBuffer> {
  const r = await fetch(uri);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}
export const audio = new AudioEngine();
