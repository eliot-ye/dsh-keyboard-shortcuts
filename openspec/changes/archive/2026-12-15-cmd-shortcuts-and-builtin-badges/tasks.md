# 实施计划

> Scenario→Test 覆盖账本：tier-small 且本 bundle 无测试基础设施（无 `scripts`、无 test runner、无 `tests/` 目录）——`applyRequires` 虽含 `specs` 但无**可执行测试面**，按 `scenario-test-map-template.md` tier 分层跳过账本。scenario 侧闭合改由 tasks 的 `覆盖 scenario` 字段与 apply 后 `openspec validate` 承担；断言强度由手动 UI 验证（desktop + web）承担，无法机械判定的部分按 task `验证` 字段的「无可自动等价校验」规则显式记录。

## 1. 核心实现（client.js）

- [x] 1.1 修改 client.js 的修饰键常量与 `defaultsFor`：`const ALT_ONLY = ['alt']` 改为 `const PRIMARY_ONLY = ['primary']`（`PRIMARY_ALT` 保留）；`defaultsFor` 的 `desktop:macos` / `desktop:windows` / `desktop:linux` 改用 `PRIMARY_ONLY`；同步更新文件头注释、`defaultsFor` 上方的键位选择注释块。
  - 文件：`client.js`
  - 风险：high（跨 `shortcut-core` + `desktop-executor-hints` 两分系统）
  - 验证：`node --check client.js` 通过；`openspec validate cmd-shortcuts-and-builtin-badges --type change --json` 通过
  - 覆盖 scenario：desktop 平台默认值 / web 平台默认值 / web:linux 省略 / 弹窗打开时 Cmd+S 点击主按钮
  - 分系统影响：`shortcut-core`
  - 依赖：无
  - 估时：15m
  - **证据**：`PRIMARY_ONLY = ['primary']` 已落地（client.js:50），三个 desktop profile 均为 `modifiers: PRIMARY_ONLY`（client.js:102-104），`web:linux` 仍省略。smoke 双模验证：11 条命令的 desktop 三平台全为 `primary`、web 两平台全为 `primary,alt`、均无 `web:linux`。

- [x] 1.2 修改 `gestureMatches` 与新增 primary 判定：新增 `isMacPlatform(ctx)`（读 `ctx.shortcuts.platform`，回退 `dataset.platform`）与 `primaryHeld(ctx, event)`（macOS 用 `metaKey`、其余用 `ctrlKey`）；`gestureMatches` 改为「primary 为真且 `shiftKey` 为假；desktop 接受 primary 单独，web 额外要求 `altKey`」。
  - 文件：`client.js`
  - 风险：high
  - 验证：`node --check client.js`；`openspec validate ... --json` 通过；对照既有注释（lines 122-132）确认语义一致
  - 覆盖 scenario：desktop 下 primary 组合匹配 / web 下要求 primary+Alt / Shift 参与的组合不匹配 / Cmd+I 触发聚焦输入框 / Cmd+数字触发会话切换 / 手势不匹配的按键被忽略 / 弹窗打开时 Cmd+数字选中选项 / 弹窗未开时 Cmd+数字触发会话切换 / IME 组合中跳过 / 弹窗打开时 Cmd+S 提交主按钮 / 弹窗未开或主按钮 disabled 时不动作 / 弹窗打开时角标标注选项 / 弹窗未开时角标标注会话与输入框 / 角标与选项选中使用同一批目标 / 弹窗打开时角标标注主按钮 / 角标与提交动作使用同一目标
  - 分系统影响：`desktop-executor-hints`
  - 依赖：1.1
  - 估时：10m
  - **证据**：`isMacPlatform` / `primaryHeld` / 新 `gestureMatches` 落地（client.js:136-163）。smoke 双模验证：desktop 下 Meta 单独键下**激活**、Ctrl 在 macOS **不激活**（primary=meta）；web 下 bare primary **不激活**、primary+Alt **激活**。

- [x] 1.3 更新覆盖层的 keyup 隐藏判定：`onKeyUp` 由 `!event.altKey` 改为「非 primary 修饰键」，保留「非修饰键释放兜底隐藏」；同步更新 `requestHide` / `openSessionAt` / `findTargets` 内注释里的 `Alt+` 措辞为 `Cmd+`。
  - 文件：`client.js`
  - 风险：medium
  - 验证：`node --check client.js`；`openspec validate ... --json` 通过；grep 断言 `client.js` 中无残留 `event.altKey` 修饰判定的隐藏分支
  - 覆盖 scenario：primary 释放隐藏角标 / 非修饰键释放兜底隐藏 / 切换动作后确定性隐藏 / 窗口失焦隐藏
  - 分系统影响：`desktop-executor-hints`
  - 依赖：1.2
  - 估时：10m
  - **证据**：`onKeyUp` 现为 `!isModifierKey(event) || !primaryHeld(ctx, event)`（client.js:565），保留非修饰键释放兜底。smoke 验证：primary（Meta）keyup 后 overlay 隐藏。**实现偏差（已在下方「回写」记录）**：未按任务原文新增 `isPrimaryKey(ctx,event)`，改用 `primaryHeld(ctx,event)` 判定「本次 keyup 后 primary 是否仍被按住」——`event.key` 判定（`isPrimaryKey`）在 macOS 上对 Meta 释放成立，但 `!event.altKey` 原语义是「修饰键是否还被按住」而非「被释放的键是谁」；`primaryHeld` 才是 `!event.altKey` 的正确对偶（原代码若被按住 Cmd+Alt，释放 Cmd 时 `event.key==='Meta'` 会误判为「非 Alt 释放」而不清 overlay 的语义即由此）。

- [x] 1.4 新增内建快捷键角标：新增 `BUILTIN_BADGES = [{id:'session.new',label:'N'},{id:'session.search',label:'K'},{id:'workspace.add',label:'O'}]` 与 `findBuiltinTargets(ctx)`（从 `ctx.shortcuts.catalog.getSnapshot()` 找 id，取 `aria`，`document.querySelector('[aria-keyshortcuts="…"]')`，可见才 push；缺失/不可见跳过）；在 `findTargets` 的**非弹窗分支**末尾追加内建角标。
  - 文件：`client.js`
  - 风险：high
  - 验证：`node --check client.js`；`openspec validate ... --json` 通过；grep 断言 `findBuiltinTargets` 与 `BUILTIN_BADGES` 存在
  - 覆盖 scenario：desktop 下为内建快捷键绘制角标 / 内建目标缺失时跳过 / 按住修饰键时显示角标 / 角标与切换动作行序一致
  - 分系统影响：`desktop-executor-hints`
  - 依赖：1.2
  - 估时：20m
  - **证据**：`BUILTIN_BADGES`（client.js:78-84）+ `findBuiltinTargets`（client.js:387-412）+ `findTargets` 非弹窗分支末尾 `targets.push(...findBuiltinTargets(ctx))`（client.js:547）。smoke 双模验证：catalog 提供 N/K/O 且 O 不可见时，角标恰为 `[N,K]`，`O` 被跳过；desktop 与 web 两条路径均如此。

## 2. 文档同步

- [x] 2.1 更新 README.md：命令表的桌面端修饰键 `Alt+` → `Cmd+`（macOS）/ `Ctrl+`（Win·Linux），Web 端保持 `Cmd/Ctrl+Alt`；补一段"按住 Cmd/Ctrl 时叠加内建 N/K/O 角标"的说明；更新运行时说明里对 Alt 的措辞。
  - 文件：`README.md`
  - 风险：low
  - 验证：grep 断言 `README.md` 无残留 `Alt+数字` / `Alt+I` / `Alt+S` 作为本 bundle 桌面默认的表述；有 `Cmd`/`Ctrl` 表述
  - 覆盖 scenario：N/A（纯文档，无对应 spec scenario）
  - 分系统影响：无（文档）
  - 依赖：1.1
  - 估时：10m
  - **证据**：桌面列均为 `Cmd/Ctrl` + 键（README:19-20,45-46）；新增内建角标说明段（README:28-35）；运行时说明更新（README:84-89）。grep 确认残留 Alt 仅 web 行与"Alt+digit 死键"事实句。

- [x] 2.2 更新 locale/en.json 与 locale/zh.json：键位描述/标签里的 `Alt` 改为 `Cmd`（web 保留 `Cmd+Alt`）。
  - 文件：`locale/en.json`、`locale/zh.json`
  - 风险：low
  - 验证：`python3 -m json.tool locale/en.json >/dev/null` 与 `locale/zh.json` 通过（JSON 合法）；grep 断言无残留错误 `Alt+` 桌面描述
  - 覆盖 scenario：N/A（纯文档/文案，无对应 spec scenario）
  - 分系统影响：无（文案）
  - 依赖：1.1
  - 估时：10m
  - **证据**：`python3 -m json.tool` 两文件均通过；文案改为 `Cmd/Ctrl+数字` / `Cmd/Ctrl+I`（桌面），web 保留 `Cmd/Ctrl+Alt`；并补充内建 N/K/O 角标描述。

## 3. 收尾

- [x] 3.1 更新 CHANGELOG.md 记录本次改动，并 bump `package.json` 版本 1.1.1 → 1.2.0（新增桌面 Cmd 键位 + 内建角标）。
  - 文件：`CHANGELOG.md`、`package.json`
  - 风险：low
  - 验证：`node -e "const p=require('./package.json'); if(p.version!=='1.2.0')process.exit(1)"` 通过；grep 断言 CHANGELOG 顶部有 1.2.0 条目
  - 覆盖 scenario：N/A（纯发布记录，无对应 spec scenario）
  - 分系统影响：无（发布）
  - 依赖：2.1 / 2.2
  - 估时：5m
  - **证据**：`package.json` version = 1.2.0；CHANGELOG 顶部 `## [1.2.0] - 2026-12-15`（Added 内建 N/K/O 角标；Changed 桌面 Alt→Cmd/Ctrl、web 保持 Cmd/Ctrl+Alt）。

- [x] 3.2 清理探索期临时文件 `.atomcode/asar-tmp/`（提取脚本与 out/ 等 scratch）。
  - 文件：`.atomcode/asar-tmp/`
  - 风险：low
  - 验证：`test ! -d .atomcode/asar-tmp` 通过（目录已删除）
  - 覆盖 scenario：N/A（纯清理，无对应 spec scenario）
  - 分系统影响：无
  - 依赖：无
  - 估时：2m
  - **证据**：`.atomcode/asar-tmp/`（含 extract.cjs / all.txt / all.err）已删除，`test ! -d .atomcode/asar-tmp` 通过；该目录在 `.atomcode/.gitignore`（`*`）内、未被 git 跟踪，删除安全。

- [x] 3.3 系统级验证：`openspec validate cmd-shortcuts-and-builtin-badges --type change --json` 全绿；`node --check client.js` 通过；对改后代码做一次通读确认 gestureMatches / onKeyUp / findTargets 三处口径一致（无 Alt 残留、无双重执行路径）。
  - 文件：`client.js`
  - 风险：high
  - 验证：`openspec validate ... --json` 全绿 + `node --check client.js` 通过
  - 覆盖 scenario：全部（跨分系统整合）
  - 分系统影响：`shortcut-core` / `desktop-executor-hints`
  - 依赖：1.4 / 3.1 / 3.2
  - 估时：10m
  - **证据**：`openspec validate` summary = 1 change passed / 0 failed；`node --check client.js` = SYNTAX OK；`.atomcode/smoke.cjs` 双模（desktop + web）全绿：11 条命令默认 desktop=primary / web=primary+alt / web:linux 省略；desktop Meta 单独激活、Ctrl 在 macOS 忽略、primary keyup 隐藏；web bare primary 不激活、primary+Alt 激活；内建角标 [N,K] 显示、隐藏的 O 跳过。通读确认：`event.altKey` 仅存在于 `gestureMatches` 的 web 分支（client.js:162，刻意保留）；`onKeyUp` 用 `primaryHeld`（client.js:565）；`findTargets` 非弹窗分支追加 `findBuiltinTargets(ctx)`（client.js:547）。**双重执行路径未改动**：desktop 字母（I/S）走捕获监听、数字走注册命令 `resolve`（native bridge），focus-composer 的 resolve 在 desktop 返回 `pass`（client.js:674）保持单一执行器；ask-submit 的 resolve 与 DOM 监听 KeyS 分支共用同一 `clickSubmitPrimary()` 谓词，属既有行为、本 change 未触碰，未引入新的双重执行。

## 关键链与缓冲

- 关键链：1.1 → 1.2 → 1.3 → 1.4 → 3.3（client.js 实现 → 系统级验证）。文档任务 2.1 / 2.2 与发布任务 3.1 是喂入缓冲（feeding buffer，汇入点 3.3），3.2 并行。
- Project buffer：关键链估时 65m × 20%（tier-small，见 `field-assessment/references/strength-matrix.md` 表 1）= **13m**，并入 3.3 之后的收尾预留。
- 手动 UI 验证（desktop：按住 Cmd 看 N/K/O/1..9/I 角标出现、`Cmd+1` 切会话、`Cmd+I` 聚焦输入框、ask 弹窗 `Cmd+数字`/`Cmd+S`；web：按住 Cmd+Alt 行为不变）为**非编程性动作**，降级为 3.3 的验证补充——本 bundle 无测试基础设施，无可自动等价校验项，按 `task-template.md`「验证字段可判定性」规则显式记录该缺口。

## 收尾 review 驱动修复（td-apply 6.3 之后）

change 级收尾 review（`reviews/20261215-184248-closing.md`，`reviewed-by: subagent`，最终 Verdict = APPROVED）判出的 2 个 warning 均已修复并重跑验证：

- **Issue 1（warning，角标标签硬编码）**：`findBuiltinTargets` 标签改由 `command.aria` 末段派生（`"Meta+N"→"N"`，重绑 `"Meta+J"→"J"`），仅当 aria 无键帽部分时回落 `badge.label`（client.js:418-424）。smoke 新增回归用例：重绑 `session.search`→`Meta+J`，断言标签为 "J"，通过。
- **Issue 2（warning，primary 释放未隐藏角标）**：新增 `isPrimaryKey(ctx, event)`（macOS `event.key==='Meta'` / 其余 `'Control'`，client.js:160-162）；`onKeyUp` 条件改为 `!event || !isModifierKey(event) || isPrimaryKey(ctx, event) || !primaryHeld(ctx, event)`（client.js:583-584）。修复后即使 Chromium 在修饰键自身 keyup 期间把该标志仍报为 true（`metaKey:true`），裸按一次 Cmd/Ctrl 释放也立即隐藏——spec「primary 释放隐藏角标」场景现由主路径满足。smoke 的 keyup 用例改为 `metaKey:true` 并断言隐藏，通过。
- nit 3（resolve 注释陈旧措辞）一并对齐：client.js:647-653 注释改为「native bridge intercepts a *bound* digit chord before it reaches the renderer DOM … NOT a dead-key effect」，与文件头一致。
- **验证重跑（修复后）**：`node --check client.js` = SYNTAX OK；`.atomcode/smoke.cjs` 全绿（desktop + web + rebind 回归）；`openspec validate cmd-shortcuts-and-builtin-badges --type change --json` = 1 passed / 0 failed。
- nit 4 / nit 5 为已接受记录（非阻塞）：nit 4 与改动前结构相同且符合 spec 字面「仅排除 Shift」，属口径接受；nit 5 实测非性能缺陷，列为可选优化。

## td-apply 6.1–6.5 完成判定

- **6.1 change-level 验证**：`openspec validate ... --json` = 1 passed / 0 failed；`node --check client.js` = SYNTAX OK；`.atomcode/smoke.cjs` 双模全绿。**验证面命中声明**：唯一交付物 `client.js` 含交互/端到端往返面（键盘手势 + 覆盖层）。证据模态 = E2E 交互证据（smoke 通过桩驱动真实 keydown/keyup 处理器，断言注册默认、手势门、激活/隐藏、内建角标），desktop + web 双模均命中；真实 DSH shell 的手动 UI 验证为**非编程性缺口**，显式记录于本文件关键链节（"手动 UI 验证…非编程性动作"）与 tasks.md:105。
- **6.2 跨分系统边界验证（tier-small → 冒烟级集成）**：受影响分系统 = `shortcut-core`（默认键位）+ `desktop-executor-hints`（手势/覆盖层/捕获监听）。smoke 在同一 harness 内注册命令（shortcut-core）并驱动覆盖层（desktop-executor-hints）整合验证：desktop 默认=primary（三平台）、web=primary+alt（两平台）、web:linux 省略；desktop primary 单独激活、web 要求 primary+Alt；内建角标 [N,K] 显示、隐藏 O 跳过。全局协调（两分系统同用 primary）达成；边界（web:linux 省略、web 行为不变）保持。**结论：跨分系统整合符合契约。**
- **6.3 change 级收尾 code review**：报告 `openspec/changes/cmd-shortcuts-and-builtin-badges/reviews/20261215-184248-closing.md`，Verdict = **APPROVED**，`reviewed-by: subagent`（subagent 报告原文已逐字回传，非编造）。无 critical；2 warning 已修复；3 nit（1 已顺带对齐，2 已接受记录）。
- **6.4 current-change audit**：**tier-small → 不要求**（按 `audit-frequency.md` 表 3）。
- **6.5 完成 checklist**：见下方逐项证据。

### 6.5 终局 checklist

- [x] 6.1 change-level 验证证据：`openspec validate ... --json` = 1 passed / 0 failed；`node --check client.js` = SYNTAX OK；`.atomcode/smoke.cjs` 双模全绿。
- [x] 6.1 验证面命中声明：唯一交付物 `client.js` 为交互/端到端往返面，证据模态 = E2E 交互证据（smoke 双模命中）；真实 shell 手动 UI 为**未命中面**，已标注「未验证（原因）：非编程性动作，无可自动等价校验项」（见 tasks.md:105）。
- [x] 6.2 跨分系统边界验证证据：`shortcut-core` + `desktop-executor-hints` 边界冒烟级集成验证全绿（见 6.2 节）。
- [x] 6.3 收尾 review 报告：`reviews/20261215-184248-closing.md` 存在，含 Verdict 锚点行（APPROVED）+ `reviewed-by: subagent` 隔离标注。
- [x] 6.4 current-change audit：tier-small → 不要求（已记录）。
- [x] scenario→test 账本：**无账本**（tier-small、无测试面，按模板跳过，tasks.md:3 显式记录）——该项 N/A。scenario 闭合由 tasks `覆盖 scenario` 字段 + `openspec validate` 承担。
