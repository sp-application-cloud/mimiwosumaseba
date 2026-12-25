import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { audio } from './src/audio/engine';
import { APP } from './src/config/appInfo';
import { NavContext, type Nav, type Route } from './src/nav';
import { log } from './src/save/log';
import { SaveProvider, useSave } from './src/save/SaveContext';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { PlayScreen } from './src/screens/PlayScreen';
import { RankingScreen } from './src/screens/RankingScreen';
import { ResultScreen } from './src/screens/ResultScreen';
import { LevelsScreen, ModesScreen, PrepScreen } from './src/screens/SelectScreens';
import { AudioCheckScreen, LegalScreen, PremiumScreen, SettingsScreen } from './src/screens/SettingsScreens';
import { TutorialScreen } from './src/screens/TutorialScreen';
import { color } from './src/ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Router() {
  const { save } = useSave();
  const [stack, setStack] = useState<{ route: Route; key: number }[]>(() => [{ route: { name: 'home' }, key: 0 }, ...(save.tutorialDone ? [] : [{ route: { name: 'tutorial' } as Route, key: 1 }])]);
  useEffect(() => { void SplashScreen.hideAsync().catch(() => {}); }, []);
  const nav = useMemo<Nav>(() => {
    const key = () => Date.now() + Math.random();
    const move = (f: (s: typeof stack) => typeof stack) => { audio.stopAll(); setStack(f); };
    return {
      go: (route) => move((s) => [...s, { route, key: key() }]), replace: (route) => move((s) => [...s.slice(0, -1), { route, key: key() }]),
      back: () => move((s) => (s.length > 1 ? s.slice(0, -1) : s)), home: () => move((s) => [s[0]]),
    };
  }, []);
  const { route, key } = stack[stack.length - 1];
  const onBack = useCallback(() => { if (route.name === 'play') return true; if (stack.length > 1) { nav.back(); return true; } return false; }, [nav, route.name, stack.length]);
  useEffect(() => { if (Platform.OS !== 'android') return; const h = BackHandler.addEventListener('hardwareBackPress', onBack); return () => h.remove(); }, [onBack]);
  const screen = () => {
    switch (route.name) {
      case 'home': return <HomeScreen />; case 'tutorial': return <TutorialScreen />; case 'modes': return <ModesScreen />;
      case 'levels': return <LevelsScreen mode={route.mode} />; case 'prep': return <PrepScreen mode={route.mode} level={route.level} daily={route.daily} />;
      case 'play': return <PlayScreen session={route.session} />; case 'result': return <ResultScreen session={route.session} finishedAt={route.finishedAt} aborted={route.aborted} />;
      case 'ranking': return <RankingScreen />; case 'history': return <HistoryScreen />; case 'settings': return <SettingsScreen />;
      case 'audioCheck': return <AudioCheckScreen />; case 'premium': return <PremiumScreen />; case 'legal': return <LegalScreen page={route.page} />;
    }
  };
  return <NavContext.Provider value={nav}><View key={key} style={{ flex: 1 }}>{screen()}</View></NavContext.Provider>;
}
/** 予想外のエラーでも、画面が真っ白のままにならないようにする */
class Guard extends Component<{ children: ReactNode }, { failed: boolean; n: number }> {
  state = { failed: false, n: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { log('app', '画面でエラーが起きました', e); void SplashScreen.hideAsync().catch(() => {}); }
  render() {
    if (!this.state.failed) return <View key={this.state.n} style={{ flex: 1 }}>{this.props.children}</View>;
    return <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: 'center', padding: 32, gap: 16 }}><Text style={{ color: color.text, fontSize: 22, fontWeight: '700' }}>うまく表示できませんでした</Text><Text style={{ color: color.sub, fontSize: 15, lineHeight: 24 }}>記録は端末に残っています。ホームに戻って、もう一度お試しください。</Text><Pressable accessibilityRole="button" onPress={() => this.setState((s) => ({ failed: false, n: s.n + 1 }))} style={{ backgroundColor: color.sound, borderRadius: 14, padding: 16 }}><Text style={{ color: color.soundInk, fontWeight: '700', textAlign: 'center', fontSize: 17 }}>ホームに戻る</Text></Pressable></View>;
  }
}
/** 起動画面（保存データを読む間） */
const Boot = () => <View style={{ flex: 1, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: color.text, fontSize: 24, fontWeight: '700' }}>{APP.title}</Text></View>;
export default function App() {
  useEffect(() => { if (Platform.OS === 'web') document.title = APP.title; }, []);
  return <SafeAreaProvider style={{ backgroundColor: color.bg }}><StatusBar style="light" /><Guard><SaveProvider fallback={<Boot />}><Router /></SaveProvider></Guard></SafeAreaProvider>;
}
