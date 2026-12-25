# ランキングサーバー

アプリから送られた回答をもとに問題を作り直し、サーバー側で採点します。申告された点数と合わないもの、速すぎるものは登録しません。

## 手元で試す

```bash
npm run server                                                    # 端末1
EXPO_PUBLIC_RANKING_URL=http://localhost:8787 npm run web         # 端末2
```

## 公開する（Cloudflare）

料金と無料枠は変わることがあるので、始める前に Cloudflare の公式ページで確認してください。

```bash
cd server
npx wrangler login
npx wrangler d1 create kikiwake-ranking      # 表示された ID を wrangler.toml に入れる
npx wrangler d1 execute kikiwake-ranking --remote --file=schema.sql
npx wrangler deploy
```

表示された URL を、GitHub の **Settings → Secrets and variables → Actions → Variables** に `EXPO_PUBLIC_RANKING_URL` として登録し、アプリをビルドし直します。

## 運用

- 通報の確認：`SELECT p.nickname, p.public_id, COUNT(*) FROM reports r JOIN players p ON p.public_id = r.target_public_id GROUP BY 1, 2;`
- 名前を非表示にする：`UPDATE players SET hidden = 1 WHERE public_id = '…';`
- 拒否した送信の確認：`SELECT * FROM rejections ORDER BY id DESC LIMIT 50;`
- アクセス回数の制限は入れていません。公開時に Cloudflare の Rate Limiting を設定してください。
- 問題を選ぶ「シード」はアプリ側で決めるため、有利な問題を選んで送る不正までは防げません。必要になったら、サーバーがシードを発行する形に変えます。
