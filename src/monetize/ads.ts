/**
 * 広告の窓口。広告会社の SDK は AdProvider を実装して差し込む（README「広告をつなぐ」）。
 * いまは未接続。provider が null の間、広告もリワード広告のボタンも画面に出ない。
 */
export interface AdProvider { showInterstitial(): Promise<boolean>; showRewarded(): Promise<boolean> }
export const adProvider: AdProvider | null = null;

/** 広告の出しすぎを防ぐ設定 */
export const AD_POLICY = { /** 何プレイに1回まで */ everyPlays: 3, /** 前の広告からあける時間 */ minIntervalMs: 180_000, /** 遊び始めの数プレイは出さない */ freePlays: 3 } as const;
export interface AdState { plays: number; playsSinceAd: number; lastAdAt: number; premium: boolean }
export type AdPlacement = 'result' | 'listening' | 'answering';
/** 結果画面だけで、間隔をあけて出す。音声の再生中・回答中は必ず出さない */
export function canShowInterstitial(where: AdPlacement, s: AdState, now: number): boolean {
  return where === 'result' && !s.premium && s.plays > AD_POLICY.freePlays && s.playsSinceAd >= AD_POLICY.everyPlays && now - s.lastAdAt >= AD_POLICY.minIntervalMs;
}
const state: AdState = { plays: 0, playsSinceAd: 0, lastAdAt: 0, premium: false };
/** 結果画面から次へ進むときに呼ぶ */
export async function onPlayFinished(now = Date.now(), provider: AdProvider | null = adProvider): Promise<boolean> {
  state.plays++; state.playsSinceAd++;
  if (!provider || !canShowInterstitial('result', state, now)) return false;
  try { const shown = await provider.showInterstitial(); if (shown) { state.playsSinceAd = 0; state.lastAdAt = now; } return shown; } catch { return false; }
}
