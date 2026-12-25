/** 登場人物の絵（オリジナル）。色だけでなく、髪型・持ち物・帽子でも見分けられるようにする。 */
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { SpeakerId } from '../content/speakers';
import { Ripple, T } from './kit';
import { color, wear } from './theme';

const SKIN = '#f0c9a4', DARK = '#3b2a22', GREY = '#d9d6d0', INK = '#20302e';
export const Portrait = memo(function Portrait({ id, size }: { id: SpeakerId; size: number }) {
  const w = wear[id];
  const face = <><Circle cx="50" cy="42" r="19" fill={SKIN} /><Circle cx="43" cy="43" r="2.200" fill={INK} /><Circle cx="57" cy="43" r="2.200" fill={INK} /><Path d="M45 51q5 4 10 0" stroke={INK} strokeWidth="2" strokeLinecap="round" fill="none" /></>;
  const body = <Path d="M18 100c0-24 14-35 32-35s32 11 32 35z" fill={w} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="50" fill={color.raised} />
      <G>
        {id === 'red' && <><Path d="M27 74V40c0-34 46-34 46 0v34z" fill={DARK} />{body}{face}<Path d="M31 38c4-20 34-20 38 0-14-2-22-6-26-10-2 5-6 8-12 10z" fill={DARK} /><Path d="M40 67l10 9 10-9" stroke="#fff" strokeWidth="3" fill="none" /></>}
        {id === 'green' && <><Circle cx="50" cy="15" r="9" fill="#7b4a2e" /><Path d="M29 46c-4-36 46-36 42 0z" fill="#7b4a2e" />{body}{face}<Path d="M31 38c2-20 36-20 38 0-10-8-28-8-38 0z" fill="#7b4a2e" /><Circle cx="31.500" cy="50" r="3" fill="#ffe08a" /><Circle cx="68.500" cy="50" r="3" fill="#ffe08a" /></>}
        {id === 'blue' && <>{body}{face}<Path d="M30 40c-3-28 43-30 41-1-4-7-8-10-13-11-9 5-19 4-28 12z" fill={DARK} /><Path d="M50 68l-5 7 5 20 5-20z" fill="#24435f" /></>}
        {id === 'yellow' && <>{body}{face}<Path d="M31 38l-3-10 8 2 1-10 9 6 6-9 6 9 9-4-1 9 7 1-4 7c-8-7-28-8-38-1z" fill="#a5642d" /><Circle cx="43" cy="43" r="6.500" stroke={INK} strokeWidth="2" fill="none" /><Circle cx="57" cy="43" r="6.500" stroke={INK} strokeWidth="2" fill="none" /></>}
        {id === 'staffF' && <><Path d="M29 58V40c0-30 42-30 42 0v18z" fill={DARK} />{body}{face}<Path d="M31 38c2-18 36-18 38 0z" fill={DARK} /><Path d="M27 31q23-20 46 0l-3-13q-20-10-40 0z" fill="#2f6f73" /><Rect x="56" y="76" width="16" height="9" rx="2" fill="#2f6f73" /><Path d="M43 67l7 8 7-8" stroke="#2f6f73" strokeWidth="4" fill="none" /></>}
        {id === 'staffM' && <>{body}{face}<Path d="M30 34h40v-8q-20-16-40 0z" fill="#33485a" /><Path d="M27 36q23-7 46 0" stroke="#1d2c39" strokeWidth="5" strokeLinecap="round" fill="none" /><Circle cx="50" cy="24" r="4" fill="#edc54a" /><Path d="M50 68l-5 6 5 18 5-18z" fill="#33485a" /><Rect x="58" y="76" width="14" height="8" rx="2" fill="#33485a" /></>}
        {id === 'child' && <G transform="translate(5 12) scale(0.9)">{body}{face}<Path d="M30 40c0-8 40-8 40 0z" fill={DARK} /><Path d="M30 34q0-20 20-20t20 20z" fill="#f5d04c" /><Path d="M26 35q24-7 48 0" stroke="#d9ae22" strokeWidth="5" strokeLinecap="round" fill="none" /><Ellipse cx="38" cy="49" rx="3.500" ry="2.200" fill="#ee9d85" /><Ellipse cx="62" cy="49" rx="3.500" ry="2.200" fill="#ee9d85" /></G>}
        {id === 'grandma' && <><Circle cx="50" cy="16" r="10" fill={GREY} /><Path d="M28 46c-3-34 47-34 44 0z" fill={GREY} />{body}{face}<Path d="M31 38c3-18 35-18 38 0-10-6-28-6-38 0z" fill={GREY} /><Circle cx="43" cy="43" r="6" stroke="#8a5fa0" strokeWidth="2" fill="none" /><Circle cx="57" cy="43" r="6" stroke="#8a5fa0" strokeWidth="2" fill="none" /><Path d="M34 70q16 12 32 0" stroke="#fff" strokeWidth="4" fill="none" /></>}
        {id === 'grandpa' && <>{body}{face}<Path d="M30 44c-5-4-4-13 1-14M70 44c5-4 4-13-1-14" stroke={GREY} strokeWidth="6" strokeLinecap="round" fill="none" /><Path d="M41 50q9-5 18 0-1 5-9 4-8 1-9-4z" fill={GREY} /><Path d="M38 35h8M54 35h8" stroke={GREY} strokeWidth="3" strokeLinecap="round" /><Path d="M50 66v30" stroke="#7d6248" strokeWidth="3" /></>}
      </G>
    </Svg>
  );
});

/** 人物を左右に並べる。4人より多いときは2段にずらす */
export function Cast({ cast, targets, width, on }: { cast: { speakerId: SpeakerId; label: string }[]; targets: SpeakerId[]; width: number; on: boolean }) {
  const n = cast.length, two = n > 3;
  const cell = two ? width / Math.ceil(n / 2) : width / n;
  const p = Math.min(two ? 74 : 92, cell - 18);
  const rows = two ? [cast.filter((_, i) => i % 2 === 0), cast.filter((_, i) => i % 2 === 1)] : [cast];
  return <View style={{ gap: 6 }}>{rows.map((r, k) => (
    <View key={k} style={{ flexDirection: 'row', justifyContent: 'center', paddingLeft: two && k === 1 && r.length === rows[0].length ? cell / 3 : 0 }}>{r.map((c) => {
      const t = targets.includes(c.speakerId);
      return <View key={c.speakerId} style={{ width: two ? cell * 0.86 : cell, alignItems: 'center', gap: 4 }}>
        <View style={{ width: p + 16, height: p + 16, alignItems: 'center', justifyContent: 'center' }}><Ripple size={p + 34} on={on} c={color.text} />
          <View style={{ borderRadius: p, borderWidth: t ? 4 : 0, borderColor: color.sound }}><Portrait id={c.speakerId} size={t ? p - 4 : p - 8} /></View></View>
        {t ? <View style={{ backgroundColor: color.sound, borderRadius: 6, paddingHorizontal: 7 }}><T size="sm" bold c={color.soundInk}>聞く人</T></View> : null}
        <T size="sm" bold={t} center lines={2}>{c.label}</T></View>;
    })}</View>))}</View>;
}
