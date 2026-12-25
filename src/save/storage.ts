/** 保存データの読み書き。1つ前のデータも残し、壊れていたらそちらから戻す。 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { log } from './log';
import { defaultSave, parseSave, type SaveData } from './model';

export const KEY = 'save.main', BACKUP = 'save.backup', BROKEN = 'save.broken';
export type LoadStatus = 'ok' | 'new' | 'restored' | 'reset';

export async function loadSave(): Promise<{ data: SaveData; status: LoadStatus }> {
  let main: string | null = null, backup: string | null = null;
  try { [main, backup] = [await AsyncStorage.getItem(KEY), await AsyncStorage.getItem(BACKUP)]; } catch (e) { log('save', '保存データを読み込めません', e); return { data: defaultSave(), status: 'reset' }; }
  if (main === null && backup === null) return { data: defaultSave(), status: 'new' };
  if (main !== null) {
    try { return { data: parseSave(main), status: 'ok' }; } catch (e) {
      log('save', '保存データが壊れています', e);
      // 記録を勝手に消さない：壊れたデータも別の場所に残しておく
      try { await AsyncStorage.setItem(BROKEN, main); } catch { /* 容量不足なら、残せなくても続ける */ }
    }
  }
  if (backup !== null) { try { return { data: parseSave(backup), status: 'restored' }; } catch (e) { log('save', '予備の保存データも壊れています', e); } }
  return { data: defaultSave(), status: 'reset' };
}

let last: string | null = null;
let queue: Promise<unknown> = Promise.resolve();
/** 書き込みは順番に行う。失敗（容量不足など）したら false を返し、前のデータはそのまま残す */
export function writeSave(d: SaveData): Promise<boolean> {
  const text = JSON.stringify(d);
  const job = queue.then(async () => {
    try {
      if (last !== null && last !== text) await AsyncStorage.setItem(BACKUP, last);
      await AsyncStorage.setItem(KEY, text); last = text; return true;
    } catch (e) { log('save', '保存できません', e); return false; }
  });
  queue = job;
  return job;
}
