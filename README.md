# 文明涌现 · 阶段 1

## 试玩

用桌面 Edge 或 Chrome 打开单独交付的「文明涌现.html」。若聊天窗口只显示文件预览，先保存文件到本机再双击。无需联网、账号、密钥或本地服务。

默认种子 AURORA-01。点「下一季」观察一次结算，点村名后展开纪事，核对粮食与人口变化。点「十年」连续结算 40 季。滚轮缩放、拖动平移、点击地块查看地形。空格开始或暂停，右方向键单步。新世界支持输入或随机生成种子。

离开前点「保存」。重新打开默认回到初始大陆，在「存档」里读取已有进度。浏览器配置、文件位置或站点地址变化可能使原存档不可见。定期从「存档 → 导出当前」下载独立 JSON。导入后需手动保存。纪事保留全世界最新 160 条。

## 从源码运行

使用 Node.js 24 与 npm。在包含 package.json 的目录执行以下命令。首次安装需要联网。在 Windows PowerShell 如遇脚本执行限制，使用 npm.cmd。

```sh
npm ci
npm run dev
```

打开终端显示的本地地址。构建和验证：

```sh
npm test
npm run bench
npm run build
npm run e2e
```

构建生成 dist/index.html 及资源目录，同时生成可单独移动的 dist/文明涌现.html。后者内嵌 Worker、样式、图形代码和依赖许可。浏览器测试默认使用已安装的 Edge，使用 Chrome 时设置环境变量 BROWSER_CHANNEL=chrome。测试临时使用本机端口 4191。无需部署。

## 项目资料

- GDD.md 与 ROADMAP.md 记录设计基线和阶段划分。
- ARCHITECTURE.md 说明数据、结算、消息协议和存档。
- RESULTS.md 记录测试、性能与局限。
- LICENSES.md 与 NOTICES.txt 分别列出参考项目核查、运行依赖及内嵌代码声明。
- AGENTS.md 约定后续开发规则。

本工程未公开发布，原创部分的对外授权方式尚未确定。
