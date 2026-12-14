# 参考项目与授权核查

本项目的原创代码、文档及由本项目生成的原创美术和音效按 [MIT 许可证](LICENSE)发布。第三方代码与图标沿用各自的许可，见 [NOTICES.txt](NOTICES.txt)。

以下六个仓库仅供设计参考。游戏独立实现逻辑和画面，未复制其中的游戏代码、地图、角色、音乐或数据。下文记录参考项目及历史核查。

核查基于下列固定提交的源码和授权文件。功能描述来自静态阅读，未运行上游项目，也未逐一核验全部素材的权利来源。“借鉴方式”是设计建议，不代表这些功能都已在本项目实现。

## 宣传片

[宣传片](docs/trailer)的画面全部录自本项目的离线网页，由 [trailer](trailer) 下的脚本拍摄与合成。配乐由 `trailer/score.py` 用 numpy 和 scipy 从零合成，未使用采样、音色库或第三方录音。片尾的像素地球取自游戏页眉的项目自绘图标。成片、配乐和脚本均适用本项目的 MIT 许可证。

片中文字用 Noto Serif SC 和 Noto Sans SC 渲染。这两款字体由 Google 与 Adobe 以 [SIL Open Font License 1.1](https://openfontlicense.org) 发布，允许在图像和视频中使用。视频里只含渲染后的字形画面，仓库与游戏都不附带字体文件，游戏本身仍使用设备字体。未引入新的运行依赖。

## 2.10 城防与学艺采运

街头避难和迎战动作、试验台、学徒携样以及野麻和药草的地块表现均由项目自己的地图代码绘制。截图和录像取自本版离线网页。沿用原有 Phaser、React、Vite 及图标依赖。

## 2.9 战场、废墟与生产设施

战旗、建筑损伤、修复动作和九种设施都由项目内的像素绘制代码生成，源文件见 [战场](src/map/fieldArt.ts) 与 [工艺设施](src/map/lineArt.ts)。两段实机录像和截图取自该版本运行画面。2.9 沿用已有运行依赖，本轮新增图形及模拟代码均适用本项目的 MIT 许可证。

## 2.1 连续地图

本次由项目代码绘制高清地貌、居民、甲板和星际居所。未引入新的软件依赖、字体或外部游戏素材。沿用 2.0 素材图鉴中的 221 帧代表图。新增细节依视口、地块和居民动态生成，源码见 src/map 和 src/StarResidents.tsx。动态绘制不一定有对应的独立 PNG。

## 2.0 的复用决定

重新核对了留存的六份根许可和上游来源清单。沿用下文固定提交，不声称已审查各仓库的最新分支。对于本轮的街区、流域、社团和星际定居，继续使用本地 TypeScript 内核、React 界面、Phaser 绘图与程序化美术，不合并其他游戏的运行时。Manyworld 的账本核对和 AI Town 的经历追查可作思路参考，代码在本项目内独立实现。

`export-sprites.mjs` 从本项目绘图代码导出 221 帧透明原图及八套精灵表。没有打包任何参考游戏的素材、音乐或字体。图鉴仅覆盖代表帧。完整变体规则、环境音生成和界面图标的依赖分别见源码与随附声明。本节描述当时的本地交付。当前公开版的授权范围见本文开头。

本轮复核六份本地 LICENSE 的 SHA-256 前 12 位。AI Town 为 9930be850173，Manyworld 为 899b17315279，MineWorld 为 94a7073c255e，Latticefolk 为 5bcf9ceb8f02，Business Tycoon 为 d1d372dec58f，Hearthmarket 为 389bddeea42a。从 1.3 到 2.0 的 package-lock.json 仅改本工程版本号，沿用 NOTICES.txt。街区、飞船、草蛾、星球和角色均由项目内的绘图代码生成，文字使用设备字体。

## 代码与素材如何区分

六个仓库的根许可证均为 MIT。对于确属 MIT 覆盖的代码，复制或分发软件及其实质部分时，应保留原版权声明和许可文本。若今后引入代码，建议把完整许可证、提交号、原文件路径和修改记录一起保存。另有许可的子目录、图片、音频、字体、数据和商标须单独检查。

## a16z-infra/ai-town

[提交 `5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d`](https://github.com/a16z-infra/ai-town/tree/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d) · [MIT 许可证](https://github.com/a16z-infra/ai-town/blob/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d/LICENSE)  
Copyright (c) 2023 a16z-infra

[角色更新](https://github.com/a16z-infra/ai-town/blob/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d/convex/aiTown/agent.ts#L49)处理交谈邀请、超时和对话结束。角色可以记住一次对话，[记忆检索](https://github.com/a16z-infra/ai-town/blob/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d/convex/agent/memory.ts#L158)结合向量相似度、重要性和最近访问时间排序。[前端与服务依赖](https://github.com/a16z-infra/ai-town/blob/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d/package.json)包括 React、PixiJS 和 Convex。

**借鉴方式**　把“谁和谁、何时、发生什么”存成事件，用对象和时间筛选相关经历。当地居民交谈和回忆可以用规则实现，无需迁移模型调用、向量检索和 Convex。

**素材**　[项目署名](https://github.com/a16z-infra/ai-town/blob/5c91ce6f83cc62e1bc5bf2e3f51732c455064b9d/README.md)另列 George Bailey、hilau 的地图图块、ansimuz 的美术和 Mounir Tohami 的界面素材。署名本身无法证明每项内容都可再分发，本项目不使用其图块、角色、界面、音乐或标识。

## alinojoumi8/manyworld

[提交 `42805ff6c2c35b7da69654bdba1138ae1d96ea52`](https://github.com/alinojoumi8/manyworld/tree/42805ff6c2c35b7da69654bdba1138ae1d96ea52) · [MIT 许可证](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/LICENSE)  
Copyright (c) 2026 Agent Economy contributors

[项目结构](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/README.md)采用 Python、FastAPI、SQLite 和 React。[账本](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/engine/ledger.py#L208)核查总余额和每个账户的分录，[劳动力市场](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/engine/labor.py#L34)处理招聘、申请与录用，[股票交易所](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/engine/exchange.py#L78)按公司撮合订单并结算。

**借鉴方式**　优先参考账本核对规则。可把每次工资或货款的收支双方绑定到同一事件，检查转账前后总额，并能从期初余额和分录重算期末余额。保留本地 TypeScript 实现，无需引入 Python 服务或股票市场。

**数据**　[NOTICE](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/NOTICE)列出 FRED、美国劳工统计局等校准数据来源及引用要求，[人格生成说明](https://github.com/alinojoumi8/manyworld/blob/42805ff6c2c35b7da69654bdba1138ae1d96ea52/agents/personas/ATTRIBUTION.md)另列研究来源。本项目不导入这些数据、角色档案或前端资源。

## yuema137/MineWorld

[提交 `61712a3e7919d27eb0aed55a78dfb507db5b4735`](https://github.com/yuema137/MineWorld/tree/61712a3e7919d27eb0aed55a78dfb507db5b4735) · [MIT 许可证](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/LICENSE)  
Copyright (c) 2026 Yue Ma

[架构](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/README.md)由 Rust 世界服务与 Godot 客户端等组成。[内核](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/kernel/src/advance.rs#L87)按计划中的时间点推进模拟，[买卖系统](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/systems/economy/src/sale.rs#L114)检查营业状态、交易双方和货物，并区分校验与结算。

**借鉴方式**　由单一模拟内核裁定交易。居民作出选择后，成交时重新核对库存和支付条件，避免多人同时购买最后一件商品。无需移植 Rust 服务、Godot 场景或模型控制器。

**例外**　[NOTICE](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/NOTICE)把 Blender 脚本列为 GPL-2.0-or-later，Noto Sans SC 字体列为 SIL OFL 1.1，并列出第三方和生成素材的来源。虽然该文件概括第三方素材为 CC0，[100STYLE 待机动画的单项声明](https://github.com/yuema137/MineWorld/blob/61712a3e7919d27eb0aed55a78dfb507db5b4735/clients/3d-spike/assets/characters/LICENSE.100style.txt)明确写明 CC BY 4.0。不能按总说明把全部动画归入 CC0。本项目不引入这些脚本、字体或素材。

## ranzevor/Latticefolk

[提交 `ef6aa1fb3bc16d45f03d65e781631a9bb366449b`](https://github.com/ranzevor/Latticefolk/tree/ef6aa1fb3bc16d45f03d65e781631a9bb366449b) · [MIT 许可证](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/LICENSE)  
Copyright (c) 2026 Latticefolk contributors

[项目结构](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/README.md)采用 TypeScript 与 Three.js。[居民调度](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/src/world/npcDecisionScheduling.ts#L15)在可用名额内优先选择最早到期的居民，[生产系统](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/src/world/production.ts#L43)按工作站标签筛选配方并检查输入材料。[世界模拟](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/src/world/coarseWorld.ts#L126)另有区块、区域与世界层级的决策。

**借鉴方式**　可以按下次决策时间轮流更新居民，限制单次更新的工作量。配方检查可独立于画面运行。二维小镇无需照搬三维资源、物理系统或分区服务。

**素材**　[资源清单](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/THIRD_PARTY_ASSETS.md)逐项列出来源、许可和修改，如 Kenney 农田与 Quaternius 家具为 CC0。其余资源需结合[第三方声明](https://github.com/ranzevor/Latticefolk/blob/ef6aa1fb3bc16d45f03d65e781631a9bb366449b/THIRD_PARTY_NOTICES.md)逐件确认。本项目未打包这些模型。

## TeamDay-AI/business-tycoon

[提交 `7da41dcb664088ba793c45d00df294915eb550aa`](https://github.com/TeamDay-AI/business-tycoon/tree/7da41dcb664088ba793c45d00df294915eb550aa) · [MIT 许可证](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/LICENSE)  
Copyright (c) 2026 TeamDay AI

[架构](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/README.md)采用浏览器 JavaScript 和等距 Canvas 2D。[经营模拟](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/src/simulation.js#L292)分别处理日结和周结，[经济模块](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/src/economy.js#L247)计算每日成本，[自动经营](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/src/ai-ceo.js#L67)按规则处理事件、设备与扩张。

**借鉴方式**　参考按日列出收入和成本的做法，让玩家能追溯经营结果。办公室经营规则服务于单家公司，小镇中的多个独立主体需分别记账。

**素材**　[播放列表](https://github.com/TeamDay-AI/business-tycoon/blob/7da41dcb664088ba793c45d00df294915eb550aa/src/audio.js#L5)引用四个 MP3。根许可证和 README 未给出逐曲来源和授权记录，未确认其单独再分发权。本项目不使用原曲、截图或标识。

## nguyenkhangph/hearthmarket

[提交 `94cc189da009eede4e0c2cc72f5c1793a462eb55`](https://github.com/nguyenkhangph/hearthmarket/tree/94cc189da009eede4e0c2cc72f5c1793a462eb55) · [MIT 许可证](https://github.com/nguyenkhangph/hearthmarket/blob/94cc189da009eede4e0c2cc72f5c1793a462eb55/LICENSE)  
Copyright (c) 2026 Pham Nguyen Khang

[项目结构](https://github.com/nguyenkhangph/hearthmarket/blob/94cc189da009eede4e0c2cc72f5c1793a462eb55/README.md)把 Vite、Phaser 客户端与 TypeScript 经济模块分开。[报价](https://github.com/nguyenkhangph/hearthmarket/blob/94cc189da009eede4e0c2cc72f5c1793a462eb55/packages/economy/src/market.ts#L10)根据库存与目标量确定中间价，再计算买卖价差和逐件成交总额。[行动检查](https://github.com/nguyenkhangph/hearthmarket/blob/94cc189da009eede4e0c2cc72f5c1793a462eb55/packages/economy/src/policy.ts#L101)校验居民操作权限与支出。

**借鉴方式**　这是技术栈最接近的参考。适合独立实现库存影响价格的规则，并向玩家显示报价依据。NEAR 链上交易、钱包与云端推理均超出本地单人版范围。

**素材**　[NOTICE](https://github.com/nguyenkhangph/hearthmarket/blob/94cc189da009eede4e0c2cc72f5c1793a462eb55/NOTICE)明确排除 Kenmi 的 Cute Fantasy RPG 像素美术包，原仓库不附带该包。按作者说明，该包可用于游戏，禁止作为资源包再分发。本项目未提取托管版素材或使用该包。
