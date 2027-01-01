# AeRifvX 审核中心

此包使用 `com.aerifvx.admin.cloud`，可与旧调试版共存。首次使用需重新登录。商家和开发商页面与商城使用同一份 React 组件和 980 像素视口。审核数据始终由服务器提供。

## 发布管理页面

1. 在 `admin-android/version.json` 中提高 `webVersion`，更新页面版本名。只在页面需要新版原生接口时才提高 `minShell`。
2. 运行 `npm ci`、`npm test` 和 `npm run build:admin-apk`，验证独立的管理页面。
3. 将环境变量 `ADMIN_WEB_SIGNING_KEY` 指向仓库外的发布私钥。运行 `python3 admin-android/pack.py /tmp/admin-release/stage --publish`。打包程序会用应用内置的公钥验证签名。
4. 将生成的 `public/updates/admin/stable.json` 和以 SHA-256 命名的 ZIP 与源码一起发布，保留上线期间仍在下载的旧资源。核对正式站相应文件的校验值。

启动时先载入本地版本，再检查云端。也可以点管理中心的“检查更新”。更新在下次启动时生效，手动检查可以选择立即重开。若新页面未能正常启动，应用会回到上次可用版本。单独发布普通商城页面不会替换审核中心的资源。

## 构建 Android 安装包

需要 Android SDK 35、构建工具 35.0.0、JDK 21、Node.js 22、Python 3 和 zip。先构建管理页面，再把 `ADMIN_KEYSTORE` 指向包含别名 `admin` 的 PKCS#12 文件，`ADMIN_PASS_FILE` 指向口令文件。执行 `bash admin-android/build.sh`，输出目录默认为 `dist-admin-native`。

新安装包应提高 AndroidManifest.xml 中的版本号，并继续使用原签名。涉及原生能力、公钥或更新地址的变更需要重新安装 APK。妥善保管两种私钥和口令，禁止提交到仓库或放入网站目录。
