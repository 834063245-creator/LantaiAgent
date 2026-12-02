# docs/plans — 计划与现状入口（人类优先）

> 这一页回答三个问题：**现在在哪 / 还剩什么没做 / 想深入去哪读**。
> 时间轴与施工史在 [`HISTORY.md`](HISTORY.md)；**已竣工的计划全文在 `docs/archive/`**——本页只活在办项 + 一句指针。
> 状态词：In progress（干着）/ Proposed·Draft（立项未开工）/ 搁置（等条件）。
> 维护纪律：**竣工即归档**（CONVENTIONS §4）——`npm run doc-check` 的 archive 查已上牙：plans/ 下挂竣工横幅 = 门禁红。

## 一句话现状（2026-10-28）

**兰台（Lantai）= 纸壳（注疏案卷工作台）为唯一主界面的桌面 Agent 软件**；HoloGram 图谱引擎是随包配套的
独立进程（应用内默认关），不再是应用内的主叙事。

**十月收口（全部竣工、门禁绿）**：动效法·纸感档（10-15/16，规则与批次流水在
[`../design/lantai-design-spec.md`](../design/lantai-design-spec.md) §15，守护 `tests/motion-contract.test.ts`）·
目次带 v4.1 两栏/编号/纸捻（10-20，§13）· **创作坞精修 P0/P1/P2**（10-21/22：硬缺陷五条 + 视觉系统 +
信息架构，`compose-dock` 产物）· 模型级自定义推理等级（10-22，对齐 DSH `reasoningEfforts`）·
**goal 目标域**（10-27 `6c1da811`，会话内持久目标 + `goal` 域工具 + 空闲自动续行）· 版本推到 **1.0.10**（10-31，前版 1.0.9 = 10-28）。

**验收口径（2026-10-28 用户定调，逐字）**：「**验收默认全过，有问题我自然会主动修的**，然后 exe 我已经是
重建过的了，不需要重建」——⇒ 累计 24 组「代码完成、待实机勾销」的验收项**一律视为通过**，不再占在办行
（判据转登记册，见下「真机验收登记册」）；exe 已重建完毕，本页不再出现「须重建 exe」类待办。

**当前真正的在办**：① 三件已立项待排期的代码（见「待执行但已立项」）；② 文档面重构收尾（P0-P4 全落，余归档）；
③ 画布支 Stage-6。已竣工线的权威叙事全在 [`docs/archive/`](../archive/README.md)；**跨文档数字一律看
[`docs/facts.generated.md`](../facts.generated.md)，本页不复述**。

## 活跃线（在办）

| 线 | 文档 | 状态 | 一句话 |
|---|---|---|---|
| **插件文档通道（受治文档面）** | [`plugin-document-channel-plan.md`](plugin-document-channel-plan.md) | **三批全部落地 + 入口重定位（2026-11-23 · 契约 v70→v71）：会话里引用到的文件点一下开（`windows.openWith`，相对路径按工作区根解析）；余真机验收** | 让「窗」能打开并回写宿主文档：令牌化 + `app.documents` 能力声明 + 保存出改稿单——不放开 fs |
| **文卷编辑器（案头）** | [`wenjuan-editor-plan.md`](wenjuan-editor-plan.md) | **P1 主体已落地（2026-11-23 · 契约 v78 · 文卷 0.4.0 · 随包 `hologram/md-editor`）；2026-11-24 加代码文件支持（0.5.0，宿主零改动）；2026-12-02 写租约 + 活树 + 非文本出口（0.6.0 · 契约 v79）——`ws.stat`/`tree-changed` 尾项清账；余 P2 会话原生（hunk 裁决/选段问 Agent/批注/版本历史）** | 第一方旗舰（仍为插件）：工作区根只读令牌 + 树/快速打开/内容搜索/多文档/相对链接图片/本卷引用 + 随包软件产物 + Markdown/代码/文本三分类编辑 + 信任直写（写前快照）+ 图片/PDF 只读预览；DSH 侧栏是地板，会话原生是上限 |
| **goal 目标域（DSH 移植）** | [`goal-domain-dsh-port.md`](goal-domain-dsh-port.md) | **已交付（2026-10-27 `6c1da811`；验收默认通过）** | 每卷一个持久目标（会话日志 `goal/change`/`goal/round` 事件 + 严格折叠）+ `goal(get/create/update)` 域工具 + 空闲自动续行轮 + 创作坞状态条；旧 `goal-manager`/`goal-loop`/`goal_report` 整拆 |
| **文档面重构** | [`doc-surface-refactor-plan.md`](doc-surface-refactor-plan.md) | **P0-P4 全部落地（2026-09-16 起；余归档本文档）** | 四层形态 + 批序 + 豁免账见施工单；门禁 `npm run doc-check`（267 份 0 违规），真源 `scripts/doc-facts.cjs` |
| **paper-shell** | [`paper-shell/README.md`](paper-shell/README.md) | **R5 已结清（2026-08-29 全账清零）；当前 = 创作坞精修线** | R5 逐项清单 [`r5-polish-backlog.md`](paper-shell/r5-polish-backlog.md)（已清零，作历史判据）；视觉决定账本 [`taste-ledger.md`](paper-shell/taste-ledger.md)；管线史 [`HISTORY.md`](paper-shell/HISTORY.md)；走查 [`walkthrough.md`](paper-shell/walkthrough.md)；表面覆盖地图 [`v2-surface-inventory.md`](paper-shell/v2-surface-inventory.md)；访谈 [`interviews/R1-2026-08-20.md`](paper-shell/interviews/R1-2026-08-20.md) |
| **画布海拔（物理层次）** | [`paper-shell/canvas-depth-plan.md`](paper-shell/canvas-depth-plan.md) · [`paper-shell/canvas-depth-build.md`](paper-shell/canvas-depth-build.md) | **B1–B5 已落地（2026-11-22：纸/纸片件影 + 全带 z + 拿起次序 + 守护/规格）；余实机判读** | 画布上每件东西先回答「离桌面多高」：影由高度给、z 由高度带给。病灶 = 所有纸同为 z 1、钉块永远压在所有纸上、家具零投影。已落 `paper/elevation.ts` + `paper-elev.css`（一条影配方）+ 目次带/小地图 12px + 活跃纸 0/1；坞不接海拔（用户拍板） |
| **画布空间模型** | [`canvas-space/canvas-space-model-notes.md`](canvas-space/canvas-space-model-notes.md) | **Stage-6 进行中**（UI/UX 专项） | 一纸多卷 / 有界流区 / 宿主模型 / 三层导航；阶段件与返工清单见笔记「展开」段；provider+创作坞联合体检 [`canvas-space/composer-provider-audit.md`](canvas-space/composer-provider-audit.md) |
| **新卷出生面（立卷）** | [`canvas-space/new-session-ux.md`](canvas-space/new-session-ux.md) · [`multi-draft-sheets.md`](canvas-space/multi-draft-sheets.md) | **V2 落地（2026-11-15）+ 落纸即聚焦（§6.9）+ 多纸（2026-11-17）** | 新建不再直接摊开成品卷：落一张**会打字的纸** → 按发送才发号落盘、纸化成卷（260ms）。落位与聚焦同一拍。**多纸**：画布上可同时有多张，各带自己的题签与草稿，**焦点独占**——焦点在纸上时坞让位，点任一卷焦点交回、坞立刻回来，纸留在画布上 |
| **上帝文件治理** | [`god-file-governance.md`](god-file-governance.md) | **P1-P3 已落地（2026-11-06）** | 体量门禁（未登记 ≤1000 行；余账 45 条进 DEBT，**百行档位**：档内不吵、跨档才要决策；`tests/god-file-budget.test.ts`）+ `chat-session.ts` 2730→67 行公开面（实现落 `app/chat/session/*`，34 个调用方零改动）+ `PaperPanel.css` 6778→38 行入口 × 12 分片 + `PaperPanel.tsx` 1739→871（装配根/表现件分家，源码断言改读全目录） |
| **动态插件提升（promote）** | [`dynamic-plugin-promotion-plan.md`](dynamic-plugin-promotion-plan.md) | **已立项未开工（2026-11-17 立）** | 动态插件可固化成常驻磁盘插件：用户显式审批 → Rust `plugin_promote` 原子落盘（manifest + 生成导出壳的 entry.js）→ 走既有装/卸/启用/禁用/授权四通道；`inject` 由沙箱访问记账反推、`permissions` 默认空、provenance 进 manifest 并在设置页可见。卡点 = convergence baseline 变更审批（B3） |
| **agent hooks（生命周期扩展点）** | [`agent-hooks-plan.md`](agent-hooks-plan.md) | **一期/二期已竣工** | 步骤钩子家族已落（`ctx.steps`：pre-step 每步 enter/reject + turn-stopping 停止边界，含 durable/transient 注入、`create` 工厂、发现注入收编）；三期待拍（request 系列 / plan·inbox 收编 / CC 桥） |
| **架阁（卡片架）** | [`entity-shelf-plan.md`](entity-shelf-plan.md) · [`shelf-ui-iteration-plan.md`](shelf-ui-iteration-plan.md) | **底座 B1-B6 已落地；2026-11-24 UI/UX 全量迭代已落地** | 软件的门 + 卡片的家：固定册页（器物 / 卡片）——器物 = 在窗/软件/面板三段名册，卡片 = 目录 + 阅览（选中即见内容）；入阁 = 拓印进卡片库。视觉法度见设计规格 §17 |
| **卡片引用（夹签）** | [`card-quote-plan.md`](card-quote-plan.md) | **P0 + P1 已落地（11-19 / 11-20）· 余 P2 可选项** | 点/长按「引用」→ 卡片以夹签分身落进**目标卷**的夹签槽（本体不动）→ 发送时落快照 + 固定摘要进上下文 → Agent 用现成工具（`fs read` / `update_asset`）自行取用。**不给模型加卡片库工具**；槽归每卷一份（复用 `liveOwner` / `SessionDraft`） |
| **反馈密度（UI 手感）** | [`feedback-density-audit-2026-11-17.md`](feedback-density-audit-2026-11-17.md) | **体检已出（2026-11-17）；三批待排** | 全产品 412 个交互点的五时刻体检：**只会变色不会动**（几何过渡 5 处 vs 颜色 54 处）+ **次级件无按下态**（22 条 `:active`，主按钮与权限卡已做对）；缺失清单 20 条 + 三批建议见文末 |

## 已竣工（近期，全文在归档区）

| 线 | 文档 | 状态 | 一句话 |
|---|---|---|---|
| **插件面减形与贡献者体验** | [`plugin-surface-slimming-plan.md`](../archive/plugin-surface-slimming-plan.md) | **已归档（2026-11-23；契约 v71 → v74）** | 受治进程三档收成 `governed: true` · `tools[].async` 退役 · `engines` 兼容声明 + 未知字段 warnings · 契约工具包（contract-card / JSON Schema / `plugin:validate` / 模板）· 插件医生 + 外部重载。宿主少管功能、多管不变量 |

## 待执行但已立项（按成本排）

| 项 | 成本 | 说明 |
|---|---|---|
| **code 模式（preset + 子调用显形）** | **批 1/2/3 ✅ 全部落地（2026-11-21）** | 会话实测：`code_execution` 占全部工具调用 21.7%，其中 47.5% 的程序只嵌 0~1 次调用、63.5% 是「读了就吐回」的纯套壳。三批收口：**批 1 判据与并发面进描述**（直调判据一句 + 绑定目录里只读动作带 `+` 前缀 = C7 并发契约进模型面，重录双轨 baseline）· **批 2 出厂 `code` 组合**（契约 v65 新增 `programOnly` patch 域：工具从直调面扣掉、留在程序内绑定集；直调被拦时给可行动引导）· **批 3 子调用显形**（程序内每笔调用落纸面：`宿主 onDispatch → onProgress 标记行 → part.calls → code 块「程序内调用」段`，渲染/测高/墨迹同一份投影，折叠行报「内调 N」；2026-11-23 补运行态两拍——起跑即落 `⋯ 在跑`，落定按 seq 原地更新，未落定收 error）。全文 [`code-mode-preset-plan.md`](code-mode-preset-plan.md) |
| **code_execution 升级** | **P1-P5 ✅ 全部落地（2026-10-30）**；一批一 commit 串行施工 | 「code mode v1」补四条回路 + 一条展示面：**绑定目录进描述**（✅ 名字 + 派生签名 + 一条示例，读活注册表——取证发现域门面是构建期快照，装配期取会晚一次收敛）· **并发面**（✅ 按动作只读 + 键控写锁 + 排他闸，修描述里的假承诺；锁键按归一化绝对路径分片）· **错误面**（✅ `code`/`hint` 可分类，码在源头定）· **输出预算**（✅ 超限从「整段作废」改为「截断 + 标记」= 唯一故意规格变更）· **结构化完成值**（✅ P5：`return {__view:'table'|'diff',…}` → 纸面真表格/差分；视图从完成值段文本投影，模型面只多一句描述）。类型检查器 / 读面批量 / 基座硬化 / 暂停等审批**挂起**（理由在文内，附业界横向对账 §11）——[`code-execution-upgrade-plan.md`](code-execution-upgrade-plan.md) |
| **pretext 排版引擎** | **全项竣工**：P1-P5 + P4c 远景三档 + P2a 对齐环 C 案（2026-11-19 拍板并落地） | 从高度计算器升级为纸面排版引擎（lift 遮罩 / rich-inline 精确测量 / 版心三族对齐（机器文本左齐、来文夹注守中轴）/ 缩远墨迹 LOD 与小地图真墨）——[`pretext-typography-plan.md`](pretext-typography-plan.md) |
| **日志可观测性（失败可见 P0）** | 批 0–4 **已落地**（批 1/2 = 2026-09-27：`06fadbe2` + `bf4c910b`；批 3/4 = 2026-10-12：级别开关 + 健康度 + 前情缓冲 + Rust 出网留痕 + **轮转/保留窗口** + **设置页「诊断」签（级别开关 UI + 诊断包导出）**）；验收默认通过（2026-10-28 口径） | 消灭「失败默认无痕」：事件门面 `agent/obs.ts`（唯一脱敏审查点）+ 用户可见失败唯一漏斗 + 五条接缝（boot / config.load / cred / llm / turn.failed）插桩 + `logger.ts` 的级别过滤（默认 info，**debug 进内存前情缓冲，失败时自动连现场落盘**——用户不必记得开开关）与丢条补偿；三份日志同规轮转（8 MiB / 保 2 代，失败不静默）；诊断包导出（单文件，带可信度段：通道可用性/断档/丢条/字段来源标签）。规格 [`../design/log-observability-spec.md`](../design/log-observability-spec.md)，计划与事故取证 [`log-observability-plan.md`](log-observability-plan.md)（触发 = 2026-09-27 用户报本地模型调不动，其 log 对该故障的可答信息 0 条） |
| **插件化欠账（总账）** | ✅ **已完成（2026-09-26；2026-09-24 立账）** | 「还有多少没拆」的唯一真值 = [`plugin-extraction-inventory.md`](plugin-extraction-inventory.md)：账①通道迁移 ✅ 全清 / **账② 物理归家 ✅ 清零**（红区 0 产物 / 0 文件 / 0 行；纯壳集 21 → 0）/ 账③ 逐项判定完毕（判内核平台/共享面者已入名册 `shared` 与白名单）；§0.1 的「30 产物源码进 bundle」守卫同批落。**用户裁定六项排期全落**（真机验收 → 9h-5 → 9c-4 → §4-6 → 9f → 批 10 + §4-9 → §4 自裁项收尾）；三色实测见总账 §5，批次表 §6 |
| **v11 分析引擎** | 草案挂起（用户拍板挂起） | 动态边 + 查询预算 + 降噪分级三篇合一——[`v11-analysis-engine-master-plan.md`](v11-analysis-engine-master-plan.md)；D 篇原件 [`docs/archive/kernel-tooling-line/dynamic-edge-detection-plan.md`](../archive/kernel-tooling-line/dynamic-edge-detection-plan.md)（superseded，以主文档为准） |
| agent-plugin **P4** 插件化全集 | 持续 | **D9 换轨：不等 DSH、自研为主**；存量拆解全清，剩 C12 dsh-compat 合法挂起 + 新能力走通道——[`agent-plugin-architecture-plan.md`](agent-plugin-architecture-plan.md) |

## 等外部条件（挂着不动）

| 项 | 等什么 |
|---|---|
| agent-plugin **C12 dsh-compat** | P4 全清后的唯一合法挂起：DSH peer 出非 workspace 版本即启动（外部信号依赖；p4a 调研已备好契约地图，见 [`agent-plugin-architecture-plan.md`](agent-plugin-architecture-plan.md)） |
| v4-pro-minimal AB 实验 | Linux 环境（Windows 不可用）；**且旧 harness 已删**（2026-09-16 `77ad6fe7` 后续一笔——`src-ui/tests/ab/` + `scripts/ab-test/` 是图谱时代化石，重跑需先重写 harness）——[`v4-pro-minimal-ab-test-plan.md`](v4-pro-minimal-ab-test-plan.md) |
| repo 改名 GitHub 侧执行 | 用户操作；**2026-09-22 已在现名下发布 v1.0.0** ⇒ 原先「改名前不打发布包」的约束随之作废（改名与否不再卡发版，纯 GitHub 设置面动作） |

## 真机验收登记册（**默认通过**——出问题按行回查，不构成在办）

> **口径（2026-10-28 用户定调，逐字）**：「验收默认全过，有问题我自然会主动修的，然后 exe 我已经是重建过的了，不需要重建」。
> ⇒ 2026-09-17～2026-10-27 累计 **24 组**「代码完成、待实机勾销」的验收项一律视为通过，从在办行移除；
> exe 已重建，本页不再出现「须重建 exe」类待办。用户报问题时按「主题 → 判据文档」直接回查。

| 主题 | 涉及项 | 判据在哪 |
|---|---|---|
| 纸壳交互手感 | 创作坞浮动化 · 顶部浮件 · 目次带 v4.1 / 加宽 · 左缘边缘滚动 · 匣脚引线 · 图版架 · 出处引导 · 退出确认 · 役册 | 设计规格 [`../design/lantai-design-spec.md`](../design/lantai-design-spec.md) §9.2–§9.4 / §12.1 / §13 / §14；视觉决定 [`paper-shell/taste-ledger.md`](paper-shell/taste-ledger.md) |
| 画布/会话 | 画布 Stage-3 / Stage-4 · 创作坞+提供方联合体检 · 会话树「枝」 · 并发会话 · 卷号治理 A+B · 卷重建丢卡 · session-ledger 三项 | [`canvas-space/stage-3.md`](canvas-space/stage-3.md) · [`canvas-space/stage-4-rework-checklist.md`](canvas-space/stage-4-rework-checklist.md) · [`canvas-space/composer-provider-audit.md`](canvas-space/composer-provider-audit.md) · [`../archive/session-line/`](../archive/session-line/README.md)（session-tree / concurrent-sessions / volume-number-governance / session-rebuild-recovery） |
| 流与渲染 | stream-rhythm 五项（含 D1 间距三档 / D2 阶段线终审） · 多模态图片线六项 | [`../archive/render-paper-line/stream-rhythm-plan.md`](../archive/render-paper-line/stream-rhythm-plan.md) §5 · [`../archive/multimodal-image-plan.md`](../archive/multimodal-image-plan.md) §5 |
| 工具链/命令面 | 内核能力口 R3+R4 四项（browser / desktop / shell cwd+bg / 编辑） · 斜杠命令面 · 技能与 MCP 生产级 · 案卷侧栏载入体感 | [`../landmine-map.md`](../landmine-map.md) S6/S8 · [`../archive/kernel-tooling-line/command-surface-rework-plan.md`](../archive/kernel-tooling-line/command-surface-rework-plan.md) · [`../archive/kernel-tooling-line/skills-mcp-production-plan.md`](../archive/kernel-tooling-line/skills-mcp-production-plan.md) |
| 系统面 | provider「刷新目录」CORS · 随包 LSP 守护（打包件） · 权限卡桥（真实 agent 写动作） · goal 目标域 | [`../landmine-map.md`](../landmine-map.md) 第十三批 · [`../archive/kernel-tooling-line/lsp-fleet-daemon-plan.md`](../archive/kernel-tooling-line/lsp-fleet-daemon-plan.md) §7 · [`goal-domain-dsh-port.md`](goal-domain-dsh-port.md) |
| 开发侧自测 | 运行看门狗真机复现（临时压阈值 + 假 provider，取 `ui.log` 两条 `log.warn`） | [`../landmine-map.md`](../landmine-map.md) L3——**唯一仍算开发侧欠账的一行**，不占用户时间 |
| Provider 页 | OAuth 真实 device-flow 授权 / 多账号 token 请求 / 登出 · `oauthAccountId` 重启生效 · watcher 文件冲突阻断 · fatal 跨重启恢复 · 凭据删除失败重试 · 新 exe 部署后多账号重启 | [`../handoff/provider-page-fix-handoff.md`](../handoff/provider-page-fix-handoff.md) §2 R8（R1–R7 代码侧已完成，只剩人工勾销） |

## 已完成并归档（点名即可，详情勿读）

**2026-11-22 竣工**：**code 模式长任务止血**（[`code-execution-long-task-plan.md`](../archive/code-execution-long-task-plan.md)）
——三批当日全落：P0 预算穿透 / run 作用域取消 / 超时清账 · P1 完成宽限 / 待领信箱 / 通知文案 ·
P2 `timeoutMs` 参数 / 输出 256KB / 并发 128 / 审计快照。起因 = `code` 组合跑 `npx vitest run`
永远跑不完（外层 120s 墙短于 shell 300s 预算，且超时不 abort 内层 → 孤儿叠加）。模型可见面只多一个
可选参数（baseline 变更已登记）；行为契约进 `INVARIANTS.md` §18。实机验收按默认通过口径。

**2026-11-17 竣工**：**交互原语收口**（[`interaction-primitive-plan.md`](interaction-primitive-plan.md)）
——五批当日全落地：外点关闭 5 处收进 `useOutsideClose`（与 Escape 同门）· 动效三窗改听
`transitionend`/`animationend`（全库从 0 处到 3 窗）· 9 份拖拽手势收进 `useDragGesture`
（`setPointerCapture` + 失联即收 + Esc，全库 `addEventListener('mousemove'…)` 归零）·
指针所有权改模块级账（`claimPointer`）· `ModelSelector` 卸掉 4 个 react-aria 包
（808 → 777 行、30 条对抗注释归零）。守卫 `tests/interaction-primitive.test.ts`
（E1 注册点登记 / E2 外点唯一实现 / E3 超时字面量）已落地。**不引入任何动画或手势库。**

**2026-10-31 竣工**：**卷名自动命名 A/C/B**（[`volume-naming-plan.md`](../archive/volume-naming-plan.md)）——派生清洗（换行 / 排版壳 / 代理对劈半）+ 名字来源标记（内存态 `derived`/`refined`/`user`）+ 一次旁路模型概括（复用 `callSummaryLLM`，usage 不入卷账）；命名真源、两个命名时点、改名钉死语义未动。

**2026-10-28 双竣工**：卷首字节稳定性（记忆库退出卷首、改走对话尾部注入——[`prompt-prefix-stability-plan.md`](../archive/prompt-prefix-stability-plan.md)）· 嵌入缓存持久化（跨重启免去 22k 节点 13.7 分钟重算——[`embedding-cache-persistence-design.md`](../archive/kernel-tooling-line/embedding-cache-persistence-design.md)）。

**2026-10-28 双竣工**（另一批）：**LSP 舰队孤儿回收**（Windows Job Object 补齐 unix PDEATHSIG 的另一端——[`lsp-fleet-orphan-reaping-design.md`](../archive/kernel-tooling-line/lsp-fleet-orphan-reaping-design.md)；实测修前 150ms 硬杀窗口必留孤儿、修后七档全清）。

**2026-10-28 取消**：**钉住与纸条改造**（[`pin-strip-rework-plan.md`](../archive/pin-strip-rework-plan.md)）——用户裁定「不做，这一项取消」；该单剩余项不再执行，2026-09-05 已落地的交互修订照常保留。

**2026-10-08 归档大扫（第二批 · 23 份）**：把「代码已完成、只欠真机验收（或已作废）」的**过程文档**整批移出 `docs/plans/`——
**会话线 4**（[`session-line/`](../archive/session-line/README.md)）· **渲染纸面线 8**（[`render-paper-line/`](../archive/render-paper-line/README.md)）·
**内核工具平台线 11**（[`kernel-tooling-line/`](../archive/kernel-tooling-line/README.md)）。判据 = **「过程文档是否还活着」，不是「验收跑没跑完」**
（CONVENTIONS §4：「待实机 / 验收 / 欠账」不算在办标记）——**真机欠账一行未删，全在本页欠账表**。
补（同日）：**纸壳交互承接**（8/8 全销账、守护断链集 = 空）与**卷号治理 A+B**（代码已落、余真机一次）按同判据归入 `render-paper-line/` / `session-line/`。同日早些时候已归档 8 份插件化欠账施工单（[`plugin-extraction/`](../archive/plugin-extraction/README.md)）。
**同日追加（2026-10-08 深夜）**：会话线 `session-line/` +1——[`session-rebuild-recovery-plan.md`](../archive/session-line/session-rebuild-recovery-plan.md)（卷重建丢卡根治：资产/拟策块自工具回执恢复 + 开卷落盘断循环；案卷 51 真机取证立案，当日施工当日归档）。

**2026-09-16 P3 归档批**（全文在 [`docs/archive/`](../archive/README.md)，索引见 [`../archive/README.md`](../archive/README.md)）：
组合架构 S0-S6 全树（[`composition-architecture/`](../archive/composition-architecture/README.md)——S6 设计件
[`S6-per-agent-composition.md`](../archive/composition-architecture/designs/S6-per-agent-composition.md)、施工史
[`../archive/composition-architecture/HISTORY.md`](../archive/composition-architecture/HISTORY.md)）·
平台化 Phase 0-6（[`agent-platformization-plan.md`](../archive/agent-platformization-plan.md)）·
插件 bundle 退役（[`plugin-bundle-retirement-plan.md`](../archive/plugin-bundle-retirement-plan.md)）·
内置插件名册单一真源（[`builtin-plugin-roster-single-source.md`](../archive/builtin-plugin-roster-single-source.md)）·
前端浮层/a11y 修复（[`frontend-overlay-a11y-plan.md`](../archive/frontend-overlay-a11y-plan.md)）·
内核插件运行时 Phase 2 交接窗（[`handoff-p2-window.md`](../archive/handoff-p2-window.md)）。

**2026-09-16 P3b 归档批**（补批：`archive` 查只看头部 15 行横幅，这批「竣工但没写横幅」的件漏网——逐条取证后归档；
各件顶部已加归档横幅 + 现状指针；施工史见 [`HISTORY.md`](HISTORY.md)）：
[`engine-plugin-extraction.md`](../archive/engine-plugin-extraction.md)（引擎插件化 Phase 0-5）·
[`layering-rework-plan.md`](../archive/layering-rework-plan.md)（分层重构 L1-L4 + L5b crate 化）·
[`first-party-hot-reload-plan.md`](../archive/first-party-hot-reload-plan.md)（第一方热更）·
[`agent-asset-blocks.md`](../archive/agent-asset-blocks.md)（资产块协议 + 渲染跟上批）·
[`multimodal-image-plan.md`](../archive/multimodal-image-plan.md)（多模态图片链 B1-B5；**真机六项欠账仍在办**，见上表）·
[`browser-cdp-suite-review-round2.md`](../archive/browser-cdp-suite-review-round2.md)（CDP 二轮评审；E2E-1..5 已实跑结清）·
[`session-persistence-seam-wiring-plan.md`](../archive/session-persistence-seam-wiring-plan.md)（会话持久化 seam 接线；头注「待施工」已过期）·
[`paper-shell/paper-panel-split-plan.md`](../archive/paper-shell/paper-panel-split-plan.md)（PaperPanel 机械拆解；真机一项待跑）·
[`tool-ergonomics-notes.md`](../archive/tool-ergonomics-notes.md) +
[`tool-ergonomics/design-1-context-waist.md`](../archive/tool-ergonomics/design-1-context-waist.md) +
[`tool-ergonomics/design-2-session-focus.md`](../archive/tool-ergonomics/design-2-session-focus.md)（工具层人体工学 T-1/T-2）。

**更早**（按线点名，施工史在 [`HISTORY.md`](HISTORY.md)）：workspace-flip · 总线归零 + ui/ 拆分 · 岛层退休 ·
cordis-migration · agent-core-convergence（baseline 冻结维护态）· 雷区地图 P0/P1 全拆 · V5 旧前端拆除 ·
session-ledger L0-L3 · workspace-ownership-root-cure（实机验收通过）。

**注意两个活的例外**：`docs/landmine-map.md`（技术债清单，P2 残留与根治级在册）与 convergence 的 baseline
change request 流程（[`../archive/agent-core-convergence/baseline-change-request.md`](../archive/agent-core-convergence/baseline-change-request.md)）
——虽在归档目录，仍是活流程入口。

**内核插件线（已拆除，但决策与能力口仍是现状）**：决策真源
[`kernel-plugin-architecture-decision.md`](kernel-plugin-architecture-decision.md)（v3：TS 策略建议层 + Rust
能力口强制层）及其衍生执行蓝本（R1 [`kernel-permission-strategy-layer-r1.md`](kernel-permission-strategy-layer-r1.md) ·
R2 [`kernel-capability-r2-search-pilot.md`](kernel-capability-r2-search-pilot.md) ·
C3 [`kernel-capability-c3-design.md`](kernel-capability-c3-design.md) ·
D4 [`kernel-capability-d4-handle-design.md`](kernel-capability-d4-handle-design.md)）；
已作废的运行时线记录留 [`docs/archive/kernel-tooling-line/kernel-plugin-runtime-plan.md`](../archive/kernel-tooling-line/kernel-plugin-runtime-plan.md) 与
[`docs/archive/kernel-tooling-line/kernel-plugin-runtime-phase2-design.md`](../archive/kernel-tooling-line/kernel-plugin-runtime-phase2-design.md)。

## 编号对照（防绕晕）

| 编号 | 含义 | 归属 |
|---|---|---|
| R1、R2 | 纸的视觉/交互访谈 | paper-shell |
| R3 | 纸的退役访谈——**作废**（V5 提前拆除，无对象） | — |
| R5 | 打磨环（A 转录段✅ / B 审美段✅ / C 产品化段✅）；另：agent-plugin 的风险编号 R5（Worker CSP spike，已毕）同名不同物 | paper-shell / agent-plugin |
| P1-P4 | agent-plugin 阶段（P1 工具文档✅ / P2 执行原语✅ / P3 cordis 收口✅ / P4 插件化全集·自研为主） | agent-plugin |
| V0-V5 | 纸的管线阶段（全部完成，V5=拆除旧前端） | paper-shell |
| C1-C14 | r5-polish-backlog 产品化项编号 | paper-shell |
| S0-S6 | 组合层阶段——**全段竣工并归档**（S7 真面板并排 ⏸ 搁置，随线归档） | [`../archive/composition-architecture/`](../archive/composition-architecture/README.md) |
| P0-P4（文档面） | 文档面重构批次（P0 立尺 / P1 注入层 / P2 现状层 / P3 归档 / P4 索引） | [`doc-surface-refactor-plan.md`](doc-surface-refactor-plan.md) |
| W1/D-W1-x、D9 | workspace-flip 访谈/设计件（已归档） | — |

> **S7 搁置件的取回方式**：真面板并排（多 core / 多面板）**重启该批时从归档取回并重新立项**——
> 施工单在 [`../archive/composition-architecture/work-orders/WO-S7-multi-core-panels.md`](../archive/composition-architecture/work-orders/WO-S7-multi-core-panels.md)
> （搁置裁定与四道拦路石见其 §0.5/§0.6；当时结论：preset 对本批零依赖，本批也买不到组合隔离）。