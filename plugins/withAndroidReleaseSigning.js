/**
 * Android のリリース署名を、環境変数（GitHub Actions の Secrets）から設定する。
 * android フォルダは毎回 `npx expo prebuild` で自動生成するので、手で編集せずここで書き換える。
 *
 * 使う環境変数（ビルド時だけ。リポジトリには含めない）
 *   ANDROID_KEYSTORE_PATH / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD
 * 設定がないときはデバッグ鍵で署名する（APK を実機で試すことはできるが、Google Play には出せない）。
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// kikiwake: release signing';

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (gradle.includes(MARK)) return cfg;

    const releaseConfig = `
        release {
            ${MARK}
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")
            } else {
                storeFile file('debug.keystore')
                storePassword 'android'
                keyAlias 'androiddebugkey'
                keyPassword 'android'
            }
        }`;

    // signingConfigs { debug { ... } } の後ろに release を追加
    const signingStart = gradle.indexOf('signingConfigs {');
    if (signingStart < 0) throw new Error('build.gradle に signingConfigs が見つかりません');
    const debugStart = gradle.indexOf('debug {', signingStart);
    const debugEnd = gradle.indexOf('}', debugStart);
    gradle = gradle.slice(0, debugEnd + 1) + releaseConfig + gradle.slice(debugEnd + 1);

    // buildTypes.release の署名を release に切り替える
    const buildTypes = gradle.indexOf('buildTypes {');
    const releaseType = gradle.indexOf('release {', buildTypes);
    const signingLine = gradle.indexOf('signingConfig signingConfigs.debug', releaseType);
    if (buildTypes < 0 || releaseType < 0 || signingLine < 0) {
      throw new Error('build.gradle の buildTypes.release に署名設定が見つかりません');
    }
    gradle =
      gradle.slice(0, signingLine) +
      'signingConfig signingConfigs.release' +
      gradle.slice(signingLine + 'signingConfig signingConfigs.debug'.length);

    cfg.modResults.contents = gradle;
    return cfg;
  });
};
