/** ニックネームの確認。アプリとサーバーの両方で同じ決まりを使う。 */
export const NICKNAME = { min: 2, max: 10 } as const;
const BANNED = ['死ね', 'しね', '殺す', 'ころす', 'きちがい', 'キチガイ', 'ちんこ', 'まんこ', 'セックス', 'レイプ', 'fuck', 'shit', 'bitch', 'nigger', 'sex', '運営', '管理者', '公式', 'admin', 'official'];
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s・_.\-ー*]/g, '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function cleanNickname(s: string): string { return s.normalize('NFKC').replace(/[\p{C}\u200b-\u200f\u2028-\u202e]/gu, '').replace(/\s+/g, ' ').trim(); }
/** 使えないときは理由を返す */
export function nicknameError(input: string): string | null {
  const s = cleanNickname(input), n = [...s].length;
  if (n < NICKNAME.min || n > NICKNAME.max) return `${NICKNAME.min}〜${NICKNAME.max}文字で入力してください`;
  if (/\d{7,}/.test(s.replace(/[\s-]/g, '')) || /@|https?:|www\./i.test(s)) return '電話番号・メールアドレス・URLは使えません';
  if (BANNED.some((b) => norm(s).includes(norm(b)))) return 'この名前は使えません。別の名前にしてください';
  return null;
}
