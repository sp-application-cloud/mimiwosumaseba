/** 開発用のログ。端末の中にだけ残し、外部へは送らない。設定 →「音声チェック」で見られる。 */
export interface LogEntry { at: number; tag: string; message: string }
const entries: LogEntry[] = [];
export function log(tag: string, message: string, detail?: unknown) {
  const d = detail === undefined ? '' : ` / ${detail instanceof Error ? detail.message : String(detail)}`;
  entries.push({ at: Date.now(), tag, message: message + d });
  if (entries.length > 100) entries.shift();
  if (__DEV__) console.warn(`[${tag}] ${message}${d}`);
}
export const getLog = () => entries.slice();
