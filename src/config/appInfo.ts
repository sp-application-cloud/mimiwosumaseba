import brand from '../../config/brand.json';
import app from '../../app.json';
/** アプリ名は config/brand.json だけを直せば、画面・ホーム画面の名前・PWA のすべてに反映される */
export const APP = { ...brand, version: app.expo.version };
/** 公開前に決める連絡先。空の間は、規約画面に「準備中」と表示する */
export const CONTACT = process.env.EXPO_PUBLIC_CONTACT ?? '';
