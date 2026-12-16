## Why

本 bundle 的自定义快捷键在桌面端用 Alt 组合（`Alt+数字` / `Alt+I` / `Alt+S`），但 macOS 上 Option+数字经常是死键或被系统菜单吞掉（keydown 到不了页面），触发不可靠；且 Alt 组合与用户习惯的 `Cmd+` 不一致。另外提示角标目前只覆盖本 bundle 自己的目标（会话行 / 输入框 / ask 弹窗），DSH 内建的 `Cmd+N`（新建会话）/`Cmd+K`（搜索会话）/`Cmd+O`（添加工作区）没有角标，用户按住修饰键时无法直观发现这些内建快捷键。

## What Changes

- **桌面端快捷键改为 primary（Cmd/Ctrl）**：`defaultsFor` 对 `desktop:macos` / `desktop:windows` / `desktop:linux` 的 modifiers 由 `['alt']` 改为 `['primary']`（macOS 为 Cmd、Windows/Linux 为 Ctrl）。Web 端维持 `['primary','alt']` 不变——DSH 的 Web allow-list 只对 Slash/Comma/Backslash 等少数码放行裸 primary，`Cmd+数字`/`Cmd+I` 在 Web 注册会抛错，故 Web 必须保留双修饰键（与 DSH 自身内建在 Web 的默认一致）。
- **手势判定与角标激活键改为 primary**：`gestureMatches` 由"要求 `altKey`"改为"要求 primary 修饰键（macOS 检查 `metaKey`、Windows/Linux 检查 `ctrlKey`）"；提示覆盖层与 DOM 捕获监听按同一 primary 键激活/隐藏，保证动作与角标口径一致。
- **为 DSH 内建快捷键的目标元素叠加角标**：按住 primary 时，覆盖层在 DSH 内建 `session.new`（Cmd+N，侧边栏新建会话按钮）、`session.search`（Cmd+K，侧边栏搜索框）、`workspace.add`（Cmd+O，侧边栏添加工作区按钮）的目标元素上叠加按键角标（N / K / O）。目标元素通过 `[aria-keyshortcuts="…"]` 定位——DSH 在该按钮上注入 `aria-keyshortcuts`（如 macOS 的 `Meta+N`），与语言无关，是稳定选择器。
- **文档同步**：README 命令表与运行时说明、`locale/*.json` 描述、`CHANGELOG.md` 更新为新键位与角标行为。
- **行为不变项**：ask 弹窗的方向键 / 空格导航仍为无修饰键手势，不因本次改动变化。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `shortcut-core`：10 条命令的默认键位按 profile 区分——desktop 三平台由 `['alt']` 改为 `['primary']`，web 保持 `['primary','alt']`。
- `desktop-executor-hints`：提示覆盖层在按住 primary 时，除本 bundle 目标外，叠加 DSH 内建 `session.new` / `session.search` / `workspace.add` 三个目标元素的按键角标；手势匹配的修饰键判定由 Alt 改为 primary；激活 / 隐藏信号由 Alt 键改为 primary 键。

## Impact

- 代码：`client.js`（`defaultsFor`、`gestureMatches`、`ShortcutHints`/`findTargets`、desktop 捕获监听、ask 弹窗动作的修饰键判定、overlay 激活/隐藏）
- 文档：`README.md`、`locale/en.json`、`locale/zh.json`、`CHANGELOG.md`
- 无外部 API / 依赖变更；命令 id（`keyboard.session-1..9`、`keyboard.focus-composer`、`keyboard.ask-submit`）不变。

## caller impact 分析

- 变更点清单：**无四类变更点**。判断依据：① 命令 id 与 `ctx.shortcuts.register()` 契约不变（参数列表 / sync-async / 异常契约均不变）；② 无 Protocol / 接口方法变更；③ `shell.overlay` 装配点（`ctx.slots.inject` + `ctx.slots.register` 的 id `keyboard-shortcuts-hints`）不变；④ 无返回值 / 落库语义变更——`gestureMatches` / `findTargets` 为模块私有函数，无外部 caller。本 change 触发本节是因为**跨分系统**（受影响分系统 = 2：`shortcut-core`、`desktop-executor-hints`），而非命中四类变更点。
- 高危标记：无 ①③ 类（公共符号 / 装配点）变更点，故无高危项。
- 已知 caller：DSH `shortcuts` 注册表消费 `register()` 的 `defaults`（预判：兼容——`register` 契约未变，仅默认值由 `['alt']` 变为 `['primary']`）；用户通过 DSH 设置覆盖本 bundle 命令键位（预判：兼容——覆盖存于偏好层，缺省回落到新默认，旧的自定义覆盖继续生效）。

## 系统工程影响评估

- 影响哪些分系统：`shortcut-core`（注册表命令的默认键位）、`desktop-executor-hints`（提示覆盖层、桌面捕获监听与手势匹配的修饰键判定）。两个分系统。
- 整体性能预期变化：无性能量化变化（按键级交互，无热路径）。行为变化：桌面端按 `Cmd+数字` 切会话、`Cmd+I` 聚焦输入框、ask 弹窗 `Cmd+数字`/`Cmd+S`；Web 端行为不变。可验证：桌面与 Web 各手测一组动作是否触发、角标是否与动作一致。
- 这是局部优化还是全局协调：**全局协调**。默认键位（shortcut-core）与手势判定 / 角标激活（desktop-executor-hints）必须用同一修饰键，否则"注册表按 Cmd 派发、DOM 手势仍等 Alt"会导致动作不触发或角标不匹配。
- 如果是局部优化，对全局失调的风险：不适用（本 change 是全局协调，非局部优化）。反例提示：若只改 `defaultsFor` 不改 `gestureMatches`，桌面端命令在注册表注册为 Cmd 但 DOM 捕获监听仍等 Alt，`Cmd+I`（字母键走 DOM 路径）不会触发——这正是"局部改一处"的失调。
- 完整形状与裁剪记录：
  - 核心路径：① 桌面 `Cmd+数字` 切会话、`Cmd+I` 聚焦输入框；② ask 弹窗桌面 `Cmd+数字` 选选项、`Cmd+S` 提交；③ 按住 Cmd 时角标显示会话行 `1..9`、输入框 `I`、ask 弹窗选项 `1..N`+`S`，另加内建 `N`/`K`/`O`；④ 松开 Cmd / 和弦完成 / 窗口失焦时全部隐藏。
  - 错误路径：目标缺失 / 弹窗无选项时回落为会话切换；`Cmd+数字` 在 ask 弹窗打开时优先选选项（既有逻辑不变，仅修饰键口径变）。
  - 边界情况：Web 端（Cmd+Alt）行为不变；`web:linux` 不预置默认（既有行为不变）。
  - 可配置面：DSH 设置里用户可覆盖本 bundle 命令的键位（既有能力，不变）。
  - 该有的测试：本 bundle 无测试基础设施（plain JS、无 `scripts`、无 test suite），故本轮以桌面 / Web 手测为验证（见"预期行为模型"）。
  - 刻意裁剪：① 只给 `session.new` / `session.search` / `workspace.add` 三个内建目标加角标（用户已拍板；`session.rename`/`fork`/`archive`/`toggleRead` 等使用 Cmd+Alt / Cmd+Shift 或需更多 DOM 知识，延后到后续 change，理由：本轮聚焦裸 Cmd 内建 + 用户已选定这三个）；② 不给快捷键参考面板加角标（用户已拍板选择"目标元素上叠角标"形态）；③ 不引入测试框架（YAGNI——bundle 无测试设施，tier-small 简单优先，理由见 `tier-small.md`）；④ 不做 Cmd+Alt / Cmd+Shift 三档手势（本轮内建只选裸 Cmd 的三个，其余延后）。
- 预期行为模型：在 macOS 桌面按住 `Cmd`（Windows/Linux 按住 `Ctrl`）→ 覆盖层显示角标：侧边栏会话行 `1..9`、输入框 `I`、侧边栏新建按钮 `N`、搜索框 `K`、添加工作区按钮 `O`；ask 弹窗打开时改为选项 `1..N`+`S`。松开 `Cmd` / 切换动作完成后 / 窗口失焦 → 全部隐藏。验证：桌面端按下并按住 `Cmd`，目测上述角标出现且与按下 `Cmd+数字` 实际切换的会话一致；`Cmd+I` 聚焦输入框；Web 端按住 `Cmd+Alt` 行为与改动前一致。这是用户视角、可测量（角标出现/隐藏、目标匹配）、可验证（手测输入→期望输出）。
- 与既有架构/风格的遵循关系：完全遵循既有分系统边界——`shortcut-core` 负责命令注册与 `defaultsFor`，`desktop-executor-hints` 负责手势判定与覆盖层；命名沿用既有常量（`ALT_ONLY` 改为语义更准的 `PRIMARY_ONLY`，`PRIMARY_ALT` 保留）；覆盖层通过既有 `shell.overlay` slot 注册，装配点不变；不引入新分系统或新模式。偏离点：无。

## 方案 review 记录

- change-scope：scope-medium（跨 2 分系统）→ 查 高内聚 + 低耦合 + A + B 四节。
- Verdict：**APPROVED_WITH_CHANGES**（无 critical），`reviewed-by: subagent`（隔离审查，逐字通读 proposal / design / 两个 delta spec / 两个基线 spec / tasks / package.json）。
- 审查发现的 2 个 warning 均已在本 change 内修复：
  1. **desktop-executor-hints delta 漏改 4 个弹窗上下文需求**（基线 `:127` 捕获监听弹窗选选项、`:146` 弹窗选项角标、`:165` 捕获监听弹窗提交主按钮、`:184` 弹窗主按钮角标）——已补齐：`捕获监听弹窗选选项` 与 `捕获监听弹窗提交主按钮` 用 ADDED+REMOVED 改名到 primary 手势（scenario 名同步），`弹窗选项角标` 与 `弹窗主按钮角标` 用 MODIFIED 同步正文到 primary。修复后 post-change spec 弹窗桌面路径与 primary 手势不再矛盾。
  2. **「手势匹配」分系统归属叙述矛盾**（proposal/design 误归 `shortcut-core`）——已改：手势匹配归属 `desktop-executor-hints`（与 spec 归属一致），`shortcut-core` 仅含默认键位。
- 账本：tier-small 且 bundle 无测试基础设施（无 `scripts`、无 test runner、无 `tests/` 目录）→ 无可执行测试面，按 `scenario-test-map-template.md` tier 分层跳过（理由见 tasks.md 头部）。审查确认该跳过成立。

change-scope: scope-medium

## 实际系统工程影响 vs 预期（archive 复盘）

> tier-small → 2 字段 + 补充字段（对照源：proposal「系统工程影响评估」节 + `openspec/specs/` 下 `shortcut-core` / `desktop-executor-hints` baseline）。

### 实际影响分系统（预期 vs 实际）

- 预期：`shortcut-core`（注册表命令默认键位）+ `desktop-executor-hints`（提示覆盖层、桌面捕获监听与手势匹配的修饰键判定）。两个分系统。
- 实际：**与预期一致**——`defaultsFor` 三桌面 profile 改 `PRIMARY_ONLY`（shortcut-core）；`gestureMatches` / `primaryHeld` / `isPrimaryKey` / `onKeyUp` / `findTargets` / `findBuiltinTargets`（desktop-executor-hints）。无额外分系统被触达，无新模式引入（既有 `shell.overlay` slot 装配点不变）。

### 预期行为模型验证

- 预期模型（macOS 按住 Cmd / Win·Linux 按住 Ctrl → 角标 1..9/I/N/K/O；ask 弹窗 1..N/S；松开/完成/失焦隐藏；web Cmd+Alt 不变）。
- 实际验证：`.atomcode/smoke.cjs` 双模（desktop + web）全绿——desktop 三平台默认=primary、web 两平台=primary+alt、web:linux 省略；desktop primary 单独激活、Ctrl（macOS）不激活、primary keyup（含 Chromium 修饰键自身标志仍为 true 的 keyup）隐藏；web bare primary 不激活、primary+Alt 激活、Shift 不匹配；内建角标 [N,K] 显示、隐藏的 O 跳过、重绑 `Meta+J` 标签为 "J"。`openspec validate` = 1 passed / 0 failed；`node --check client.js` = SYNTAX OK。**验证通过，符合预期模型**。真实 DSH shell 手动 UI 验证为**非编程性缺口**（无可自动等价校验项，显式记录于 tasks.md 关键链节）。

### 预期之外的副作用

- 无**新的**副作用。收尾 review 发现 2 个 warning 均已修复：① 角标标签硬编码不随重绑变化（改由 `command.aria` 派生键帽）；② 裸按 primary 释放后角标未立即隐藏（新增 `isPrimaryKey` 主路径隐藏）。两者均属实现细节的边界修正，未改变预期行为模型的对外承诺，亦未触达新分系统。已接受记录：nit（桌面手势对 primary+另一修饰键过宽匹配，与改动前结构相同、符合 spec 字面）、nit（激活期重扫 catalog，实测非性能缺陷，可选优化）。

### 覆盖账本状态

- scenario→test 覆盖账本：**无账本**——tier-small 且本 bundle 无测试基础设施（无 `scripts`、无 test runner、无 `tests/` 目录），按 `scenario-test-map-template.md` tier 分层跳过（tasks.md 头部显式记录）。scenario 闭合由 tasks `覆盖 scenario` 字段 + `openspec validate` 承担。

### 需求权衡处置

- 用户两项决策均按拍板落地：① 桌面修饰键 Alt+ → `Cmd+`（macOS）/ `Ctrl+`（Win·Linux），scope = **全部用 Cmd/Ctrl**（bundle 命令 + ask 弹窗 + 内建手势同口径）；② 内建 `session.new`（N）/ `session.search`（K）/ `workspace.add`（O）角标，scope = **两者都要**。Web 保持 `Cmd+Alt`（bare primary 在 web 被保留），`web:linux` 不预置默认（allow-list 限制，既有行为不变）。

### 原始需求陈述对齐

- 原始需求：「自定义快捷键的修饰键从 Alt+ 改为 Cmd+（桌面）」「在 DSH 内建快捷键上显示角标（N/K/O）」——两者均已实现并验证。需求原文无量化指标，无精度取舍争议。
