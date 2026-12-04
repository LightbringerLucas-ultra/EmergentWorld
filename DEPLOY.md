# 文明涌现 2.0 的构建与部署

## 玩游戏

桌面电脑解压试玩包，双击「文明涌现-2.0.html」。如果文件被预览程序当作文字显示，右键打开方式选桌面浏览器。此文件包括游戏脚本、Worker、CSS 和许可声明，可以断网运行。无需开服务器。试玩详情见 [README.md](README.md)。

## 从源码重建

本机测试使用 Node.js 24 和 npm。解压源码包，在含 package-lock.json 的目录运行。

```sh
npm ci
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

Windows PowerShell 可将 npm 改用 npm.cmd。依赖首次安装需联网，完整缓存可用 `npm ci --offline`。打开终端显示的本机地址，按 Ctrl+C 停止预览。构建中的大脚本提示与合并的游戏引擎和旧版模拟规则有关。不要删除冻结规则来缩小脚本，否则会丧失旧版回放。

## 静态站点

本轮没有部署到公网。网页版构建包可直接解压到静态站点的页面目录。根目录应含 index.html、assets 和 NOTICES.txt，保留其相对位置。原始构建目录 dist 还含单文件试玩版，部署网站时可以省略该副本。不需要后端、环境变量、账号或任何密钥。

1. 本机验证可在解压目录运行下列命令，然后打开浏览器访问 `http://127.0.0.1:8080/`。双击网页构建的 index.html 可能受到本地脚本加载限制，双击场景请用离线单文件。
2. 有意公开部署时使用 HTTPS。为 .html、.js、.css 分别返回 UTF-8 HTML、JavaScript、CSS 内容类型。入口文件应检查更新，带内容指纹的 assets 可以长期缓存。保留版权说明，避免把本人的备份或其他私人文件放入站点目录。
3. 页面可放在站点的子目录下，目录地址以斜杠结尾。若配置内容安全策略，需要允许同源脚本、由 Blob 启动的 Worker、内嵌样式和生成的图片。正式站点应使用分文件的网页构建，并自行验证站点策略和浏览器。
4. 部署后生成默认世界，点「下次渡海」，保存并刷新。读取存档，再推进一季，确认队伍位置和粮食变化。也可导出 JSON 再导入。不同站点、浏览器和本机文件路径的存储相互独立。

```sh
python -m http.server 8080 --bind 127.0.0.1
```

## 素材与自动化

地图、居民、船、建筑和动物由源码中的绘图规则生成。素材包另提供透明 PNG、精灵表、坐标与离线图鉴。图鉴只导出代表帧，全部可变组合和行走动画逻辑见 src/map，音效见 src/Ambience.tsx，界面图标来源见 [许可证核查](LICENSES.md)。无需将素材包另放进网站。

```sh
node export-sprites.mjs ./sprites
npm run e2e
npx tsx scenario.ts
npx tsx balance.ts
npm run bench
```

导图与回归测试在 Windows 默认使用本机 Edge。浏览器回归可设置 BROWSER_CHANNEL=chrome。Firefox 测试先运行 `npx playwright install firefox`，再设 BROWSER_CHANNEL=firefox。自动化临时占用本机 4191 端口。scenario.ts 可选传入一个已存在的输出目录，生成 17 个真实检查点。附加 --index 会更新内嵌场景，发布前需对照已有摘要。游戏本体不依赖任何测试工具。

## 版本迁移

升级前导出 JSON，保留原游戏和备份。2.0 使用独立的本机存档库，支持导入 1.1、1.2、1.3 和 2.0 的 JSON。接续时不会改写旧档或为旧版分裂补造选票。长期保存宜备份游戏、对应源码包及存档。重建或部署时不得随意更换依赖、随机数算法或结算顺序。项目原创部分尚未选定对外分发许可证。
