# 開発の約束（AI・人の共通）

- 仕様は `APP_SPEC.md`、進め方は `MASTER_PROMPT.md`、違いと仮決めは `SPEC_NOTES.md`。
- 会社名・個人名を、アプリ ID・コード・文書・コミットに入れない。
- 難易度と配点は `src/game/levels.ts` と `src/game/scoring.ts` に集める。ルールは `src/game/` に書き、画面には書かない。
- `src/game/` と `src/content/`（`audioFiles.ts` 以外）はサーバーも使う。React Native の部品を読み込まない。問題生成・配点・台本を変えたら `CONTENT_VERSION` を上げる。
- 音声は `src/audio/engine.ts` だけを通す。変えたら、アプリの「音声チェック」を実行する。
- 未接続の機能を動くように見せない。秘密の値を Git に入れない。
- Expo の API は版ごとに変わる。`node_modules` の型定義か https://docs.expo.dev/versions/v58.0.0/ を確認する。`android/`・`ios/` は自動生成なので編集しない。
- 終わる前に `npm run typecheck` と `npm test`。ビルド成功と実機確認は区別して報告する。
