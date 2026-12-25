/** 画面の切り替え。PWA を GitHub Pages のサブパスで動かすため、URL を使わない自前のスタックにしている。 */
import { createContext, useContext } from 'react';
import type { LevelNo, ModeId } from './game/levels';
import type { SessionState } from './game/session';
export type Route =
  | { name: 'home' } | { name: 'tutorial' } | { name: 'modes' } | { name: 'levels'; mode: ModeId }
  | { name: 'prep'; mode: ModeId; level: LevelNo; daily?: boolean }
  | { name: 'play'; session: SessionState }
  | { name: 'result'; session: SessionState; finishedAt: number; aborted: boolean }
  | { name: 'ranking' } | { name: 'history' } | { name: 'settings' } | { name: 'audioCheck' } | { name: 'premium' } | { name: 'legal'; page: 'terms' | 'privacy' | 'credits' };
export interface Nav { go(r: Route): void; replace(r: Route): void; back(): void; home(): void }
export const NavContext = createContext<Nav>(null as never);
export const useNav = () => useContext(NavContext);
