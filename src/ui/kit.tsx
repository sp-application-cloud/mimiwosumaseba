/** 画面の共通部品 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { audio } from '../audio/engine';
import { useSave } from '../save/SaveContext';
import { color } from './theme';

const SIZE = { xl: 30, lg: 22, md: 17, body: 15, sm: 13 } as const;
export function T({ children, size = 'body', bold, c = color.text, center, style, testID, lines }: { children: ReactNode; size?: keyof typeof SIZE; bold?: boolean; c?: string; center?: boolean; style?: StyleProp<TextStyle>; testID?: string; lines?: number }) {
  const { save } = useSave();
  const fs = SIZE[size] * (save.settings.largeText ? 1.18 : 1);
  return <Text testID={testID} numberOfLines={lines} style={[{ color: c, fontSize: fs, lineHeight: Math.round(fs * (size === 'xl' || size === 'lg' ? 1.35 : 1.6)), fontWeight: bold ? '700' : '400', textAlign: center ? 'center' : 'left' }, style]}>{children}</Text>;
}

export type IconName = 'play' | 'pause' | 'back' | 'gear' | 'rank' | 'chart' | 'ear' | 'phones' | 'speaker' | 'mute' | 'lock' | 'check' | 'cross' | 'clock' | 'life' | 'again' | 'star' | 'home' | 'flag';
const PATHS: Record<Exclude<IconName, 'phones' | 'clock' | 'chart' | 'ear'>, { d: string; fill?: boolean }> = {
  play: { d: 'M7 4.5v15l13-7.5z', fill: true }, pause: { d: 'M7 4h4v16H7zM14 4h4v16h-4z', fill: true }, back: { d: 'M15 5l-7 7 7 7' },
  gear: { d: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5' }, rank: { d: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.5 4.5 3.5 4.5M17 6h3c0 3-1.5 4.5-3.5 4.5M12 14v4M8 20h8' },
  speaker: { d: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' }, mute: { d: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5' },
  lock: { d: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' }, check: { d: 'M5 12.5l4.5 4.5L19 7.5' }, cross: { d: 'M6 6l12 12M18 6L6 18' },
  life: { d: 'M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z', fill: true }, again: { d: 'M19 12a7 7 0 1 1-2.200-5.100M19.500 3.500v4h-4' },
  star: { d: 'M12 4l2.400 5.200 5.600.7-4.100 3.900 1.100 5.600L12 16.600 7 19.400l1.100-5.600L4 9.900l5.600-.7z', fill: true }, home: { d: 'M4 11.500L12 5l8 6.500M6.500 10v9h11v-9' }, flag: { d: 'M6 21V4h12l-3 4.500 3 4.500H6' },
};
export function Icon({ name, size = 22, c = color.text }: { name: IconName; size?: number; c?: string }) {
  const s = { stroke: c, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'phones' ? <><Path d="M4.500 15v-3a7.500 7.500 0 0 1 15 0v3" {...s} /><Rect x="3.500" y="14" width="4" height="6" rx="1.500" fill={c} /><Rect x="16.500" y="14" width="4" height="6" rx="1.500" fill={c} /></>
        : name === 'clock' ? <><Circle cx="12" cy="12" r="8" {...s} /><Path d="M12 7.500V12l3 2" {...s} /></>
        : name === 'chart' ? <Path d="M5 20V12M12 20V5M19 20v-6" {...s} strokeWidth={3} />
        : name === 'ear' ? <Path d="M7 10a5.500 5.500 0 0 1 11 0c0 4-3.500 4.500-3.500 7.500a3 3 0 0 1-5.500 1.500M10 10.500a2.500 2.500 0 0 1 5 0c0 1.500-1.500 2-2 3" {...s} />
        : PATHS[name].fill ? <Path d={PATHS[name].d} fill={c} /> : <Path d={PATHS[name].d} {...s} />}
    </Svg>
  );
}

const touch = (silent?: boolean) => { void audio.unlock(); if (!silent) audio.se('tap'); };
export function Button({ label, onPress, kind = 'main', icon, disabled, testID, sub, silent, style }: { label: string; onPress: () => void; kind?: 'main' | 'soft' | 'plain' | 'danger'; icon?: IconName; disabled?: boolean; testID?: string; sub?: string; silent?: boolean; style?: StyleProp<ViewStyle> }) {
  const ink = kind === 'main' ? color.soundInk : kind === 'danger' ? color.bad : color.text;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={sub ? `${label}、${sub}` : label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={() => { touch(silent); onPress(); }}
      style={({ pressed }) => [st.btn, kind === 'main' && { backgroundColor: color.sound }, kind === 'soft' && { backgroundColor: color.raised }, kind === 'danger' && { borderWidth: 1, borderColor: color.bad }, { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}>
      {icon && <Icon name={icon} size={22} c={ink} />}
      <View style={{ flexShrink: 1 }}><T size="md" bold c={ink} center>{label}</T>{sub ? <T size="sm" c={ink} center>{sub}</T> : null}</View>
    </Pressable>
  );
}
/** 押せる行・カード */
export function Tap({ children, onPress, style, disabled, testID, label, selected, silent }: { children: ReactNode; onPress: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean; testID?: string; label: string; selected?: boolean; silent?: boolean }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected }} disabled={disabled} onPress={() => { touch(silent); onPress(); }} style={({ pressed }) => [style, { opacity: pressed ? 0.75 : 1 }]}>{children}</Pressable>;
}
export function Screen({ title, onBack, children, footer, right, scroll = true }: { title?: string; onBack?: () => void; children: ReactNode; footer?: ReactNode; right?: ReactNode; scroll?: boolean }) {
  const i = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: i.top, alignItems: 'center' }}>
      <View style={st.col}>
        {(title || onBack || right) && (
          <View style={st.head}>
            {onBack ? <Tap testID="back" label="もどる" onPress={onBack} style={st.iconBtn}><Icon name="back" /></Tap> : <View style={{ width: 12 }} />}
            <T size="md" bold style={{ flex: 1 }} lines={1}>{title ?? ''}</T>{right}
          </View>
        )}
        {scroll ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: 28, gap: 16 }}>{children}</ScrollView> : <View style={{ flex: 1, padding: 20, paddingTop: 4 }}>{children}</View>}
        {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(16, i.bottom + 8), gap: 10 }}>{footer}</View> : <View style={{ height: i.bottom }} />}
      </View>
    </View>
  );
}
export const Card = ({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) => <View testID={testID} style={[st.card, style]}>{children}</View>;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
export function Notice({ children, tone = 'info', testID }: { children: ReactNode; tone?: 'info' | 'bad'; testID?: string }) {
  return <View testID={testID} style={{ borderRadius: 10, padding: 12, backgroundColor: color.surface, borderWidth: 1, borderColor: tone === 'bad' ? color.bad : color.line }}><T size="sm" c={tone === 'bad' ? color.bad : color.sub}>{children}</T></View>;
}
export function Segments<V extends string>({ value, items, onChange, testID }: { value: V; items: { value: V; label: string }[]; onChange: (v: V) => void; testID?: string }) {
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: color.surface, borderRadius: 12, padding: 4 }}>{items.map((x) => (
    <Tap key={x.value} testID={`${testID}-${x.value}`} label={x.label} selected={x.value === value} onPress={() => onChange(x.value)} style={{ flex: 1, minHeight: 44, justifyContent: 'center', borderRadius: 9, backgroundColor: x.value === value ? color.text : 'transparent' }}><T size="sm" bold center c={x.value === value ? color.bg : color.sub}>{x.label}</T></Tap>))}</View>;
}
/** 段階式の音量つまみ（0〜10） */
export function Steps({ label, value, onChange, testID }: { label: string; value: number; onChange: (v: number) => void; testID: string }) {
  const n = Math.round(value * 10);
  const set = (k: number) => onChange(Math.max(0, Math.min(10, k)) / 10);
  return (
    <View style={{ gap: 6 }} accessible={false}>
      <Row><T style={{ flex: 1 }}>{label}</T><T bold testID={`${testID}-value`}>{n}</T></Row>
      <Row style={{ gap: 8 }}>
        <Tap testID={`${testID}-down`} label={`${label}を下げる`} onPress={() => set(n - 1)} style={st.step}><T size="lg" bold>−</T></Tap>
        <View style={{ flex: 1, flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 30 }}>{Array.from({ length: 10 }, (_, i) => <View key={i} style={{ flex: 1, height: 8 + i * 2.4, borderRadius: 2, backgroundColor: i < n ? color.sound : color.raised }} />)}</View>
        <Tap testID={`${testID}-up`} label={`${label}を上げる`} onPress={() => set(n + 1)} style={st.step}><T size="lg" bold>＋</T></Tap>
      </Row>
    </View>
  );
}
export function Toggle({ label, sub, value, onChange, testID }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  return <Row style={{ minHeight: 48 }}><View style={{ flex: 1 }}><T>{label}</T>{sub ? <T size="sm" c={color.sub}>{sub}</T> : null}</View>
    <Switch testID={testID} accessibilityLabel={label} value={value} onValueChange={(v) => { touch(); onChange(v); }} trackColor={{ true: color.sound, false: color.line }} thumbColor={color.text} {...(Platform.OS === 'web' ? { activeThumbColor: color.text } : {})} /></Row>;
}
export function Dialog({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: color.dim, justifyContent: 'center', alignItems: 'center', padding: 24, zIndex: 10 }]}><View style={{ width: '100%', maxWidth: 380, backgroundColor: color.surface, borderRadius: 16, padding: 22, gap: 14 }}><T size="lg" bold>{title}</T>{body ? <T c={color.sub}>{body}</T> : null}{children}</View></View>;
}
/** 音の輪。誰が話しているかの手がかりにならないよう、常に同じ速さで広がる */
export function Ripple({ size, on, c = color.sound }: { size: number; on: boolean; c?: string }) {
  const { save } = useSave();
  const v = useRef(new Animated.Value(0)).current;
  const move = on && !save.settings.reduceMotion;
  useEffect(() => {
    if (!move) { v.setValue(0); return; }
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    a.start(); return () => a.stop();
  }, [move, v]);
  return <View pointerEvents="none" style={{ width: size, height: size, position: 'absolute' }}>{[0, 1, 2].map((i) => {
    const p = Animated.modulo(Animated.add(v, i / 3), 1);
    return <Animated.View key={i} style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: c, opacity: move ? p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.5, 0] }) : on ? 0.35 - i * 0.1 : 0.14, transform: [{ scale: move ? p.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) : 1 - i * 0.22 }] }} />;
  })}</View>;
}
export const st = StyleSheet.create({
  col: { flex: 1, width: '100%', maxWidth: 480 }, head: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 8, gap: 4 },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  btn: { minHeight: 54, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  card: { backgroundColor: color.surface, borderRadius: 14, padding: 16, gap: 10 }, step: { width: 48, height: 48, borderRadius: 12, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
});
