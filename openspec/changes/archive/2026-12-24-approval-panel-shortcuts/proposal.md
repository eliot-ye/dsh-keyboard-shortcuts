# 2026-12-24-approval-panel-shortcuts

> 本 change 不适用 tier-large 总体设计文档（tier-small 无需）。caller impact 分析节适用（触发条件命中跨分系统支，见下节）。

## Why

权限审核面板（DSH `conversation.approval.card`，标题"操作审批界面/等待审批"）的两个按钮——**允许（Allow，primary）**与**拒绝（Reject，outline）**——没有**全局**快捷键：用户必须点击按钮，或先聚焦卡片本体才能用 DSH 自带的裸 `Enter`/`Escape`（`ApprovalCard` 的 keydown 挂在卡片元素上、且明确忽略带修饰键的 Enter/Escape，故仅焦点在内时生效，非全局）。本插件已给 ask 弹窗加了全局快捷键（Cmd+S、Cmd+数字）与按住修饰键时叠加的角标；审批面板作为同类的 composer 接管卡片，理应获得同样的全局快捷键与角标，让用户在卡片弹出后无需挪动鼠标即可放行/拒绝。

## What Changes

- **审批面板打开时快捷键作用于面板按钮**：当 DOM 中存在审批卡片容器（`[data-approval-key]`）时，`Cmd+S`（macOS/Windows/Linux 的 primary+S；web 为 `Cmd+Alt+S`）点击**允许**按钮——复用既有 `keyboard.ask-submit` 命令（ask 弹窗底部提交按钮即 Cmd+S，语义一致"确认 composer 卡片的肯定动作"）；`Cmd+Escape`（web `Cmd+Alt+Escape`）点击**拒绝**按钮——新增命令 `keyboard.approval-reject`。卡片内的裸 Enter/Esc（焦点层）保持不变，与全局修饰键层互补。
- **角标**：审批卡片打开且按住修饰键时，提示覆盖层在允许/拒绝按钮上绘制 `S`/`Esc` 角标（优先于输入框/会话行角标），与点击目标同源。
- **优先级链**：`keyboard.ask-submit`：ask 弹窗打开（既有，互斥）→ 审批卡片打开（新：允许）；`keyboard.approval-reject`：仅审批卡片打开（新：拒绝）；`session-1..9` 数字键**完全不变**（卡片打开时仍切会话）。
- **元数据**：`README.md`（命令表 + 运行时说明）、`locale/en.json`/`locale/zh.json`（描述，含新命令）、`CHANGELOG.md`（v1.3.0）、`package.json`（版本 1.2.0 → 1.3.0 + description）。
- 无行为变更的面：`session-1..9` 数字键、聚焦输入框（Cmd+I）、内建角标、ask 弹窗快捷键（弹窗打开时行为不变）——均不变。`Cmd+S`/`Cmd+Escape` 在弹窗与卡片均关闭时行为与改动前一致（零回归）。

## Capabilities

### New Capabilities

- `shortcut-core`: 新命令 `keyboard.approval-reject`（默认 primary+`Escape`，desktop `Cmd+Escape` / web `Cmd+Alt+Escape`）——审批卡片打开时点击拒绝按钮；卡片未开/不可用时无操作（blocked）。

### Modified Capabilities

- `shortcut-core`: `keyboard.ask-submit` 的 `resolve`（web 与 desktop）在 ask 弹窗未打开时新增"审批卡片打开 → 点击允许按钮"分支，弹窗与卡片均未开时保持既有行为（blocked）。
- `desktop-executor-hints`: desktop 捕获监听 `KeyS`/`Escape` 分支新增同一审批谓词分支；提示覆盖层在审批卡片打开时把角标标注到允许/拒绝按钮（`S`/`Esc`），而非输入框/会话行。

## Impact

- `client.js`（唯一源码交付物，另有下方文档与版本元数据文件）：新增 `APPROVAL_SELECTOR` 常量与 `approvalButtons()`/`clickApprovalButton()` 谓词函数；扩展 `keyboard.ask-submit` resolve、新增 `keyboard.approval-reject` 命令、扩展 desktop 捕获监听 `KeyS`/`Escape` 分支、扩展覆盖层 `findTargets()` 各一个审批分支。
- `README.md`、`locale/{en,zh}.json`、`CHANGELOG.md`、`package.json`：文档与版本元数据。
- 无 API/依赖变更（沿用 `ctx.shortcuts`、React、既有 `shell.overlay` slot）。

## 系统工程影响评估

- **影响哪些分系统**：`shortcut-core`（命令 resolve 优先级链 + 新命令 + 审批目标谓词）、`desktop-executor-hints`（捕获监听 `KeyS`/`Escape` 分支 + 覆盖层角标分支）。`bundle-manifest` 仅元数据（version/description）无行为变更。
- **整体性能预期变化**：无性能变化，无可见劣化。用户视角：按住修饰键时角标仍即时出现（与改动前一致，无可见延迟）；按下快捷键到审批面板按钮响应在同一按键事件内完成，无新增等待。新增的按键处理只在有 primary 修饰键的 keydown 上发生一次轻量 DOM 查询（内部实现，不外露为契约）；不新增监听器、不新增每帧渲染开销。
- **这是局部优化还是全局协调**：局部优化——把既有 `ask-submit` 的判定链扩一个分支并新增一个仅作用于审批卡片的命令，无跨分系统接口变更，无既有符号签名改动。
- **如果是局部优化，对全局失调的风险**：低。唯一行为偏移：审批卡片打开时 `Cmd+S` 从"无弹窗→无动作"变为"点击允许"，`Cmd+Escape` 从"未绑定→无动作"变为"点击拒绝"；这是有意的语义补齐（与 ask 弹窗底部提交同款、与卡片内裸 Esc=拒绝同义），且弹窗与卡片均关闭时两者行为不变。风险已在此明示，用户在提案关即可否决。
- **完整形状与裁剪记录**：
  - 完整形状：审批卡片打开时 Cmd+S → 允许（复用 ask-submit）、Cmd+Escape → 拒绝（新命令 approval-reject，点击按钮复用 DSH 自身处理）；按住修饰键时允许/拒绝按钮显示 `S`/`Esc` 角标；弹窗与卡片均关闭时行为不变；ask 弹窗（互斥）优先。
  - 裁剪（Non-Goal）与理由：**不做 Cmd+Enter 允许**——`Cmd+Enter` 与 DSH `fixed.complementary` 重叠会被 `effectiveShortcuts` 标冲突（参考 UI 显示冲突、原生桥据此不拦截该和弦，行为不可靠）；**不做裸 Enter/Esc 全局化**——裸 Enter/Esc 与打字/DSH 焦点限定审批键（`approval.allow`/`approval.reject`）冲突，风险高且超出"按钮加快捷键"的需求（本 change 用 primary 修饰层补齐全局，与焦点层互补）；**不改数字键**——`session-1..9` 在卡片打开时仍切会话（用户采纳 ask 底部按钮方案，数字键不再被接管）；**不处理弹窗与审批同时打开**——两者经 `conversation.composer` slot 互斥渲染，不会共存。
- **预期行为模型**：
  - 输入：审批卡片可见（`[data-approval-key]` 在 DOM）且用户按 `Cmd+S`（web `Cmd+Alt+S`）→ 预期：允许按钮被触发（复用 DSH 自身按钮处理，放行一次/允许）；按 `Cmd+Escape`（web `Cmd+Alt+Escape`）→ 拒绝按钮被触发。
  - 输入：弹窗与审批卡片均关闭 → `Cmd+S`/`Cmd+Escape` 行为与改动前一致（`Cmd+S` 无弹窗可提交→无动作；`Cmd+Escape` 无审批可拒→无动作，零回归）；`Cmd+1`..`Cmd+9` 仍切换第 1..9 个可见会话。
  - 输入：按住修饰键且审批卡片可见 → 允许/拒绝按钮上出现 `S`/`Esc` 角标；修饰键释放或点击完成后角标消失。
  - 验证：扩展本地 smoke harness（`.atomcode/smoke.cjs`，stub 审批 DOM）断言解析分支（卡片开→允许/拒绝、卡片关→无动作零回归、弹窗优先）与角标目标；再以 `node --check client.js` + `openspec validate` 做语法/契约门。
- **与既有架构/风格的遵循关系**：完全遵循。新谓词 `approvalButtons()` 与既有 `askPopupTargets()`/`submitPrimaryButton()` 同构（一个谓词决定"卡片是否打开"并返回点击目标，被 resolve/捕获监听/覆盖层共用，设计 D3 同款）；新命令 `keyboard.approval-reject` 与既有 `keyboard.ask-submit` 同构（`defaultsFor`/`regions`/`modals`/`resolve` 同款）；角标复用既有 `Badge`/`ShortcutHints`；点击复用既有 `.click()` + `requestHide()` 模式。无偏离、无重构、无新架构。

change-scope: scope-medium

## caller impact 分析

- **触发条件**：跨分系统（受影响分系统 = `shortcut-core`、`desktop-executor-hints`，≥2）——`change-point-classes.md` 触发条件为析取（跨分系统 或 四类变更点任一类），本 change 命中跨分系统支。
- **变更点清单**：无四类变更点。判断依据：全部改动在 `client.js` 模块内部——新增私有谓词 `approvalButtons()`/`clickApprovalButton()`（非公共符号）、扩展既有 `ask-submit` resolve/捕获监听/覆盖层函数体内分支、新增命令 `keyboard.approval-reject`（经既有 `ctx.shortcuts.register` 装配点注册，非新增装配定义点），无公共符号签名变更（①）、无 Protocol/接口方法变更（②）、无装配点变更（③）、无返回值 shape/落库行为变更（④）。
- **高危标记**：无（无 ①③ 类变更点）。
- **已知 caller**：无高危 caller（无高危变更点，无需列出）。

## 方案 review 记录

**VERDICT（首轮）：MUST_FIX_CRITICAL** — reviewed-by: subagent（隔离，方案 review）
- Critical 1：desktop delta spec "卡片未开 → 不动作" 与基线会话切换/零回归矛盾 → 已修：spec 改为"卡片未开 → 回落会话切换（no regression）"。
- Critical 2：caller impact 触发条件（跨分系统 ≥2）已命中，proposal 原声明依据不全 → 已修：proposal 增补「caller impact 分析」节。

**VERDICT（复 review）：APPROVED_WITH_CHANGES** — reviewed-by: subagent（隔离，方案 review）
- 首轮 2 条 critical 均确认已解决；复 review 新发现（非阻塞）均已处理。

**修订（用户提案关定案）**：用户指示"参考 ask 的底部按钮"，并确认"审批面板两个按钮已有焦点内裸 Enter/Esc，但非全局"。据此把键位从数字键（Cmd+1/2）改为 **Cmd+S=允许（复用 ask-submit）、Cmd+Escape=拒绝（新命令 approval-reject）**——specs/design/tasks/proposal 全部同步重写；`session-1..9` 数字键不再被接管。此修订发生在复 review 之后，修订后需再跑 `openspec validate --type change` 确认契约仍通过。

## 实际系统工程影响 vs 预期（td-archive 步骤 3 复盘）

> tier-small → 2 字段（实际影响分系统 + 预期行为模型验证）。对照源：本 proposal「系统工程影响评估」节（主锚点）+ `openspec/specs/` 下 `shortcut-core` / `desktop-executor-hints` baseline（无独立 baseline 文件，仅 change spec delta，故 baseline 对照从主锚点 + spec delta 推断）。

### 实际影响分系统 vs 预期

| 分系统 | 预期 | 实际 | 判定 |
|---|---|---|---|
| `shortcut-core` | ask-submit resolve 新增审批允许分支；新命令 approval-reject；会话切换不变 | 实现同预期：resolve 三段链（popup→allow→blocked）；新命令 `keyboard.approval-reject`（defaultsFor('Escape')、aliases、regions/modals）；`session-1..9` 未触碰（smoke `sessionKeysUnaffected`：会话行被点击、卡片未动） | ✅ 一致 |
| `desktop-executor-hints` | 捕获监听 KeyS/Escape 新增审批分支；覆盖层角标改标允许/拒绝 | 实现同预期：捕获监听 KeyS→allow、Escape→reject（_prevented+_stopped）；覆盖层 `findTargets` 审批分支标 `S`/`Esc`；无卡片时回落 `I`+`1..N`+内建 | ✅ 一致 |
| `bundle-manifest` | 仅元数据（version/description），无行为变更 | package.json 1.3.0 + description、locale en+zh、CHANGELOG、README 命令表；无行为变更 | ✅ 一致 |

### 预期行为模型验证

| 预期行为 | 验证证据 | 判定 |
|---|---|---|
| 审批卡片可见 + Cmd+S → 允许按钮被触发 | smoke `askSubmitClicksAllow`（handled + allow 点击 + reject 未点）desktop+browser | ✅ 成立 |
| 审批卡片可见 + Cmd+Escape → 拒绝按钮被触发 | smoke `approvalRejectClicksReject`（handled + reject 点击 + allow 未点） | ✅ 成立 |
| 弹窗与卡片均关闭 → 行为与改动前一致（零回归） | smoke `noPopupNoApprovalBlocked`（blocked + reason）、`captureNoApprovalUnchanged`（无 preventDefault/stopPropagation）、`badgesFallbackToSessions`（回落 `1,2,I,K,N`） | ✅ 成立 |
| Cmd+1..9 仍切换第 1..9 个可见会话 | smoke `sessionKeysUnaffected`（handled + 第 1 行被点击 + 卡片未动） | ✅ 成立 |
| 卡片打开但按钮 disabled → 无动作 | smoke `askSubmitDisabledBlocked` / `approvalRejectDisabledBlocked` / `captureDisabledNoAction` | ✅ 成立 |
| 按住修饰键且卡片可见 → 允许/拒绝出现 `S`/`Esc` 角标 | smoke `badgesOnApprovalButtons`（labels `Esc,S`） | ✅ 成立 |
| 角标与点击动作使用同一目标（防漂移） | smoke `badgeTargetsSharePredicate`（S→allow rect、Esc→reject rect 恒等） | ✅ 成立 |
| ask 弹窗（互斥）优先 | smoke `askPopupWinsOverApproval`（popup 提交点击、allow 未点） | ✅ 成立 |

### 补充字段

- **预期之外的副作用**：无。唯一行为偏移（卡片开时 Cmd+S/Cmd+Escape 从无动作变为动作）已在预期行为模型明示；未发现 proposal 影响评估之外的新副作用。F5（Windows/Linux `Ctrl+Esc` 是否到达 renderer）为**未在本环境验证的已知跨平台风险**，已记录到 README「Known cross-platform gap」，不属副作用、属验证缺口，留给 `/td-system-audit` 后续输入。
- **覆盖账本状态**：design.md §Scenario→Test 覆盖账本 17/17 🟢（td-apply 后回填），三向闭合无孤儿，`reviewed-by: subagent`。
- **需求权衡处置**：键位从数字键（Cmd+1/2）改为 Cmd+S=允许 / Cmd+Escape=拒绝（用户指示"参考 ask 的底部按钮"）；不做 Cmd+Enter（与 `fixed.complementary` 冲突）与裸 Enter/Esc 全局化（与打字/DSH 焦点键冲突）均记录于裁剪（Non-Goal）。
- **原始需求陈述对齐**：用户需求"权限审核面板的按钮也应该加上快捷键"——已达成：允许/拒绝按钮有全局快捷键（Cmd+S / Cmd+Escape）+ 按住修饰键时的 `S`/`Esc` 角标；与既有 ask 弹窗底部提交（Cmd+S）同款。原始需求未提数字键，故数字键不被接管与需求一致。
