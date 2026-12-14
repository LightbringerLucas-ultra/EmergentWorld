# 宣传片制作

成片见 [docs/trailer](../docs/trailer)，总长 2 分 21 秒，1920×1080，30 帧。发布到 GitHub Pages 时，工作流会把这个目录复制到站点的 [trailer](https://lightbringerlucas-ultra.github.io/EmergentWorld/trailer/) 页面，浏览器可以直接播放。

画面全部来自游戏实录。拍摄时让真实的模拟线程运行，不修改任何规则或存档内容，只决定从哪段存档开始、镜头放在哪里、何时推近。后期只做剪辑、调色、加遮幅和文字。配乐由 `score.py` 用 numpy/scipy 从零合成，没有使用任何采样或第三方录音。

## 覆盖的宏观事件

| 段落 | 时间 | 画面 |
| --- | --- | --- |
| 开场 | 0:00 | 种子 AURORA-01，大陆全景，镜头落到云汀 |
| 生息 | 0:15 | 建村之初、梯田四季、渔船返航、主街动工、河岸市集 |
| 百年 | 0:30 | 同一条街从第 1 年到第 101 年，帐篷长成工厂街区 |
| 拓殖 | 0:37 | 城外立棚、分批到营、二十四人到营、四艇渡海、栖霞落户、星野建村 |
| 商埠与城邦 | 0:52 | 望舒街市、四城万人领粮、鹿鸣与望舒合并 |
| 兵戈 | 1:02 | 两城动员、整队出征、野外会战、街口迎战、街坊撤离、易帜 |
| 饥馑 | 1:17 | 长旱、田渠干涸、配给短缺、疫病、海上济粮、无人领粮 |
| 工业 | 1:30 | 矿点采空、炭炉重新点火、首台机体装配、全城停摆与复工 |
| 星海 | 1:40 | 机器议会选择远航、光帆星港施工与充能、二十人启航、曙港、星矿抵港 |
| 尾声 | 1:55 | 晨星独立公投、分别表决、守城、田地复绿等八个瞬间，最后拉回整片大陆 |

## 重新制作

需要 Node、Microsoft Edge（Playwright 的 `msedge` 通道）、Python 3（numpy、scipy、Pillow）和 ffmpeg。标题字体为 Noto Serif SC 与 Noto Sans SC（SIL OFL 1.1），脚本默认从 `C:/Windows/Fonts` 读取，仓库不附带字体文件。

```sh
npm run build                                   # 生成 dist/文明涌现.html
node trailer/capture.mjs out/shots 5            # 拍摄 69 个镜头，每个镜头一个新页面
npx tsx trailer/export-eras.ts out/eras         # 由「百年云汀」重演出 23 个年代的存档
node trailer/capture-eras.mjs out/eras out/eras-shots
node trailer/export-logo.mjs out/globe.png      # 片尾用的像素地球图标
python trailer/score.py out/score.wav
python trailer/compose.py --shots out/shots --eras out/eras-shots \
  --music out/score.wav --globe out/globe.png --out out/master.mp4
python trailer/poster.py --shots out/shots --globe out/globe.png --out out/poster.jpg
```

`master.mp4` 以高码率输出，仓库里的成片由它二次压制为约 40 MB 的 1080p 文件。

拍摄时 `harness.mjs` 接管页面的 `requestAnimationFrame` 与 `performance.now`，每帧手动推进 1/30 秒，并等模拟线程回完消息再截图。因此画面不受机器快慢影响，同一镜头重拍结果一致。截图为 2560×1440，合成时再按镜头裁切推近并缩到 1080p。

`compose.py` 里的剪辑表列出每个镜头的出入点、源时间、速度和推镜起止，文字的出现时间在 `LINES` 中。改动后可用 `--stills 12.0,33.0` 先输出几张静帧检查。
