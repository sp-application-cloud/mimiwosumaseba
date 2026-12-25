/** 課金の窓口。ストアの購入 SDK をつなぐまでは購入できない（README「プレミアムをつなぐ」）。 */
export interface PremiumProvider { purchase(): Promise<boolean>; restore(): Promise<boolean>; isActive(): Promise<boolean> }
export const premiumProvider: PremiumProvider | null = null;
export const PREMIUM_PLAN = [
  { title: '広告なし', body: '結果画面の広告を表示しません。' },
  { title: 'くわしい成績分析', body: '質問の種類や声ごとの得意・苦手を表示します。' },
  { title: '追加ステージパック', body: '新しい場所と会話を追加します。' },
  { title: '成績の長期保存', body: `200回より前の成績も残します。` },
  { title: '追加の音声テーマ', body: '新しい登場人物の声を追加します。' },
];
