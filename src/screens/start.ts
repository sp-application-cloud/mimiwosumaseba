import * as Crypto from 'expo-crypto';
import { DAILY, type LevelNo, type ModeId } from '../game/levels';
import { dailySeed, jstDate } from '../game/dates';
import { createSession, type SessionState } from '../game/session';
import type { SaveData } from '../save/model';
export function newSession(save: SaveData, mode: ModeId, level: LevelNo, o: { assist?: boolean; daily?: boolean } = {}): SessionState {
  const now = Date.now(), date = jstDate(now);
  return createSession({
    sessionId: Crypto.randomUUID(), seed: o.daily ? dailySeed(date) : Crypto.randomUUID(), mode: o.daily ? DAILY.mode : mode, level: o.daily ? DAILY.level : level,
    headphones: save.settings.headphones ?? false, assist: !!o.assist, daily: o.daily ? date : null,
    // 今日のチャレンジは全員同じ問題にするので、個人の履歴を使わない
    avoid: o.daily ? [] : save.recentKeys, startedAt: now,
  });
}
