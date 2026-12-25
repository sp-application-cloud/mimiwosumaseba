# 耳をすませば（仮）

いくつもの声や音の中から、指定された音だけを聞きとって答えるゲームです。Android・iPhone・ブラウザ（PWA）を、1つのコードから出力します。

- 仕様：[`APP_SPEC.md`](APP_SPEC.md)／進め方：[`MASTER_PROMPT.md`](MASTER_PROMPT.md)
- 仕様との違い・仮決め・未完了の一覧：[`SPEC_NOTES.md`](SPEC_NOTES.md)
- 音声素材とライセンス：[`docs/AUDIO_ASSETS.md`](docs/AUDIO_ASSETS.md)
- ランキングのサーバー：[`server/README.md`](server/README.md)

## GitHub に上げる（最初の1回）

1. GitHub で空のリポジトリを作ります（例：`kikiwake`。README などは追加しない）。
2. このフォルダで実行します（コミット履歴は作成済みです）。
   ```bash
   git remote add origin https://github.com/<ユーザー名>/kikiwake.git
   git push -u origin main
   ```
3. **Settings → Pages → Source** を「GitHub Actions」にします。
4. 設定前に動いた「Deploy PWA」は失敗していることがあります。**Actions** タブで「Re-run」してください。

## 出力されるもの

| 出力先 | ワークフロー | いつ動く | できるもの |
|---|---|---|---|
| PWA | `deploy-pwa.yml` | main に push | `https://<ユーザー名>.github.io/kikiwake/` で公開 |
| Android | `build-android.yml` | main に push／タグ | APK（実機確認用）と AAB（Google Play 用） |
| iPhone | `build-ios.yml` | 手動実行／タグ | シミュレーター用アプリ。署名を登録すると IPA と TestFlight への送信 |

APK などは、Actions の実行結果ページの下にある **Artifacts** からダウンロードします（30日間）。

> **Expo Go では動きません。** 音を重ねる部品（`react-native-audio-api`）が Expo Go に入っていないためです。スマホでは APK かブラウザ版で確認してください。

## 手元で動かす

Node.js 22 以上が必要です。

```bash
npm install
npm run web         # ブラウザで動かす
npm run typecheck   # 型チェック
npm test            # 自動テスト
npm run build:pwa   # PWA を dist/ に書き出す
npm run server      # ランキングサーバーを手元で動かす
npm run android     # Android Studio がある場合（npm run ios は Mac と Xcode）
```

## アプリ名を変える

`config/brand.json` を直すと、画面・ホーム画面の名前・PWA のすべてに反映されます。アプリ ID（`com.kikiwake.app`）は仮のタイトルを含めていないので、名前を変えてもそのまま使えます。**アプリ ID はストアに公開したあとは変えられません。** 変える場合は公開前に `app.json` の2か所を直してください。

## Android の署名鍵

登録しなくても APK は試せます（デバッグ鍵で署名）。Google Play に出すときに必要です。

```bash
keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=app"
base64 -w0 upload.jks   # Mac は base64 -i upload.jks
```

GitHub の **Settings → Secrets and variables → Actions** に登録します：`ANDROID_KEYSTORE_BASE64`（上の出力）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`（`upload`）、`ANDROID_KEY_PASSWORD`。鍵のファイルとパスワードは、なくさないよう保管してください。

## iPhone 版の署名

実機と TestFlight には、Apple Developer Program（有料）への登録が必要です。Secrets に次を登録します。

- `IOS_CERTIFICATE_P12_BASE64`・`IOS_CERTIFICATE_PASSWORD`：Apple Distribution 証明書
- `IOS_PROVISIONING_PROFILE_BASE64`：`com.kikiwake.app` の App Store 用プロファイル
- `IOS_TEAM_ID`：チーム ID
- （任意・TestFlight へ自動送信）`APPSTORE_API_KEY_ID`・`APPSTORE_API_ISSUER_ID`・`APPSTORE_API_KEY_P8_BASE64`

## 外部サービスをつなぐ

| 機能 | いまの状態 | つなぎ方 |
|---|---|---|
| ランキング | 未接続（アプリにもそう表示） | `server/README.md` の手順でサーバーを公開し、GitHub の Variables に `EXPO_PUBLIC_RANKING_URL` を登録 |
| 広告 | 未接続（広告もボタンも出ない） | 広告 SDK で `src/monetize/ads.ts` の `AdProvider` を実装し、`adProvider` に入れる。表示間隔は `AD_POLICY`。開発中はテスト広告を使う |
| プレミアム | 未接続（準備中と表示） | 購入 SDK で `src/monetize/premium.ts` の `PremiumProvider` を実装する。開発中はサンドボックスを使う |
| 規約の連絡先 | 準備中と表示 | Variables に `EXPO_PUBLIC_CONTACT` を登録 |

## フォルダ構成

```
config/brand.json     アプリ名・説明（ここだけ直す）
src/content/          台本（lines.json）・人物・音・音声の一覧
src/game/             ゲームのルール。画面に依存しない（問題生成・採点・段階・検証）
  levels.ts           難易度の設定値 ※バランス調整はここ
src/audio/            音声エンジン（重ね合わせ・一時停止・割り込み）と自己診断
src/save/             端末への保存
src/online/           ランキングの通信・未送信スコアの再送
src/monetize/         広告・課金の差し込み口
src/screens/ src/ui/  画面と部品
server/               ランキングサーバー（Cloudflare Workers ＋ D1）
tools/                音声とアイコンを作るプログラム
__tests__/            自動テスト
```
