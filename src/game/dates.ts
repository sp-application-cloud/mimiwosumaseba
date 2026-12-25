/** 日付の区切りはすべて日本時間の 0:00。週は月曜始まり。 */
const JST = 9 * 3600_000, DAY = 86400_000;
export function jstDate(ms: number): string { return new Date(ms + JST).toISOString().slice(0, 10); }
export function dayStart(ms: number): number { return Math.floor((ms + JST) / DAY) * DAY - JST; }
export function weekStart(ms: number): number {
  const day = Math.floor((ms + JST) / DAY); // 1970-01-01 は木曜日
  return (day - ((day + 3) % 7)) * DAY - JST;
}
export const dailySeed = (date: string) => `daily-${date}`;
