# 音声素材

全185ファイル（約5MB）。1件ごとの出どころ・商用利用の可否・表示義務は `src/content/audio-manifest.json` に記録している。**開発用の仮素材**だが、下の条件を守ればそのまま公開にも使える。

| 分類 | 数 | 仕様の目標 | 作り方 |
|---|---|---|---|
| 男女の会話 | 56 | 40 | 合成音声 |
| 店員・案内 | 28 | 20 | 合成音声＋館内スピーカー風の加工 |
| 子ども・高齢者 | 42 | 20 | 合成音声＋声質の加工 |
| 音源探索の音 | 31 | 30＋20 | すべて計算で合成（録音なし） |
| 環境音 | 10 | （上に含む） | 同上 |
| 操作音 | 9 | （上に含む） | 同上 |
| 声の見本 | 9 | ― | 合成音声 |

## ライセンス

- **HTS Voice "Mei"**（名古屋工業大学・MMDAgent Project Team）：CC BY 3.0
- **HTS Voice "NIT ATR503 M001"**（名古屋工業大学・東京工業大学）：CC BY 3.0
- 商用利用・加工は可能。**名前の表示が必要**で、アプリの「設定 → 音声素材のクレジット」に載せている。この画面は消さないこと。
- M001 は、Debian の配布情報に「製作に HTK（独自ライセンス）を使用」という注記がある。声のデータ自体は CC BY 3.0。公開前に最終確認すること。
- 台本・効果音・環境音・人物の絵は、このアプリのためのオリジナル。

## 台詞を増やす

1. `src/content/lines.json` に1行足す。`facts` に答えになる言葉と分類（drink / food / item / place / number / time / day）を書く。1つの台詞に、同じ分類は1つまで。
2. 作り直す（Linux。`apt install htsengine hts-voice-nitech-jp-atr503-m001 ffmpeg`）。
   ```bash
   python3 -m venv .venv && . .venv/bin/activate
   pip install pyopenjtalk-plus numpy scipy soundfile pyloudnorm
   python tools/audio/build.py
   ```
3. `src/content/catalog.ts` の `CONTENT_VERSION` を1上げる（ランキングサーバーも同時に更新する）。
4. `npm test`。

## 人の声に差し替える

収録した音声を、同じファイル名の MP3（モノラル）で用意する。音量の一覧（`peaks`・`rms`・`durationMs`）も作り直す必要があるので、`tools/audio/build.py` の `say()` を、収録ファイルを読む処理に置き換えて実行する。収録者との契約で、商用利用・アプリへの同梱・加工の許可を取り、出どころを記録すること。
