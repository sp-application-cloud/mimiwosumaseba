/**
 * PWA（ブラウザ版）を dist/ に書き出す。
 *  1. expo export --platform web
 *  2. public/ の PWA 用ファイルを dist/ にコピーし、アプリ名（config/brand.json）を入れる
 *  3. オフライン用に保存するファイルの一覧と、ビルドの識別子を Service Worker に書き込む
 * 使い方：npm run build:pwa（GitHub Pages 用は EXPO_BASE_URL=/リポジトリ名 を付ける。Actions が自動で付ける）
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const brand = require('../config/brand.json');

const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), pub = path.join(root, 'public');
fs.rmSync(dist, { recursive: true, force: true });
execSync('npx expo export --platform web', { cwd: root, stdio: 'inherit', env: { ...process.env, CI: '1' } });

for (const entry of fs.readdirSync(pub, { withFileTypes: true })) {
  if (entry.name !== 'index.html') fs.cpSync(path.join(pub, entry.name), path.join(dist, entry.name), { recursive: true });
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const htmlPath = path.join(dist, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8')
  .replaceAll('__TITLE__', esc(brand.title)).replaceAll('__SHORT__', esc(brand.homeScreenName)).replaceAll('__DESCRIPTION__', esc(brand.description)).replaceAll('__BG__', brand.backgroundColor);
fs.writeFileSync(htmlPath, html);
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify({
  id: './', name: brand.title, short_name: brand.homeScreenName, description: brand.description, lang: 'ja', start_url: './', scope: './',
  display: 'standalone', orientation: 'portrait', background_color: brand.backgroundColor, theme_color: brand.backgroundColor,
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(path.join(dist, d), { withFileTypes: true })) { const f = path.posix.join(d, e.name); if (e.isDirectory()) walk(f); else files.push(f); } };
for (const d of ['_expo', 'assets', 'icons']) if (fs.existsSync(path.join(dist, d))) walk(d);
const buildId = crypto.createHash('sha256').update(html + files.join()).digest('hex').slice(0, 10);
const swPath = path.join(dist, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8').replace("const CACHE = 'kikiwake-dev';", `const CACHE = 'kikiwake-${buildId}';`).replace('const FILES = [];', `const FILES = ${JSON.stringify(files)};`);
if (!sw.includes(buildId) || !sw.includes('.mp3')) throw new Error('Service Worker にファイルの一覧を書き込めませんでした');
fs.writeFileSync(swPath, sw);
// GitHub Pages で「_」から始まるフォルダ（_expo）を配信させるため
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`PWA を dist/ に書き出しました（オフライン用 ${files.length} ファイル、識別子 ${buildId}）`);
