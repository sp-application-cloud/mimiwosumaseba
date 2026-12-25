/**
 * ホーム画面に出るアプリ名（日本語）を config/brand.json の homeScreenName から設定する。
 * app.json の "name" は Xcode のプロジェクト名にも使われ、日本語だとビルドに失敗するため英数字にしている。
 */
const { withInfoPlist, withStringsXml, AndroidConfig } = require('expo/config-plugins');
const { homeScreenName: name } = require('../config/brand.json');

module.exports = function withDisplayName(config) {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.CFBundleDisplayName = name;
    return cfg;
  });
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: 'app_name', translatable: 'false' }, _: name }], cfg.modResults);
    return cfg;
  });
};
