# shortcut-core Specification

## Purpose

在 DSH 快捷键注册表中注册真实的全局快捷键命令（切到第 N 个侧边栏会话、聚焦输入框），并在 web 与 desktop 两种运行时之间选择正确的执行路径，使动作在两种环境下都能可靠触发且不重复执行。

## Requirements

### Requirement: MUST 向注册表注册 10 条命令

本分系统 SHALL 通过 `ctx.shortcuts.register` 注册 10 条命令——`keyboard.session-1`..`keyboard.session-9`、`keyboard.focus-composer`——每条都带双语 `label`、`aliases`、按 profile 的 `defaults`、`regions: ['page','editable']`、`modals: ['sidebar']`，使其出现在 DSH 的快捷键参考 UI 中并参与冲突检测。

#### Scenario: 注册会话切换命令

- **WHEN** `apply()` 执行注册步骤
- **THEN** 注册 `keyboard.session-1`..`keyboard.session-9` 九条命令，id 形如 `keyboard.session-<n>`，默认键位为 `Digit<n>`

#### Scenario: 注册聚焦输入框命令

- **WHEN** `apply()` 执行注册步骤
- **THEN** 注册 `keyboard.focus-composer`（默认 `KeyI`）

#### Scenario: 命令带区域与模态作用域

- **WHEN** 任一命令被注册
- **THEN** 其 `regions` 为 `['page','editable']`、`modals` 为 `['sidebar']`

#### Scenario: 单条命令冲突不阻断其余注册

- **WHEN** 某条命令因冲突或保留键位导致 `register` 抛错
- **THEN** 仅该条命令注册失败并 `console.warn`，其余命令继续注册

### Requirement: 默认键位 MUST 按 profile 区分 primary 修饰符

`defaultsFor(code)` SHALL 为每个物理键生成按 profile 区分的默认值——desktop 三平台（`desktop:macos` / `desktop:windows` / `desktop:linux`）用 `['primary']`（macOS 展开为 Cmd、Windows/Linux 展开为 Ctrl），`web:macos` 与 `web:windows` 用 `['primary','alt']`，并 SHALL 省略 `web:linux`（其允许列表只接受 Slash/Comma/Period，给 primary+Alt 默认值会让 `register` 抛错）。选择依据：desktop 用单一 primary 修饰符与 DSH 自身内建快捷键在 desktop 的默认一致，且 macOS 上 `Cmd+数字` 的 keydown 正常派发而 Alt+数字是死键；web 用 primary+Alt 因为裸 primary 在 web 被保留。

#### Scenario: desktop 平台默认值

- **WHEN** 为某键生成 desktop 默认值
- **THEN** `desktop:macos`、`desktop:windows`、`desktop:linux` 三者的 modifiers 均为 `['primary']`

#### Scenario: web 平台默认值

- **WHEN** 为某键生成 web 默认值
- **THEN** `web:macos` 与 `web:windows` 的 modifiers 均为 `['primary','alt']`

#### Scenario: web:linux 省略

- **WHEN** 查找 `web:linux` 的默认值
- **THEN** 结果为 undefined，即该 profile 不预置此键位默认值

### Requirement: Web 运行时 MUST 由注册表 resolve 直接执行动作

在 web 运行时，命令的 `resolve` SHALL 直接执行对应动作——`keyboard.session-<n>` 调 `openSessionAt(ctx, n-1)`、`keyboard.focus-composer` 调 `focusComposerEl(findComposer())`——返回 `{status:'handled', run}` 或在目标缺失/已聚焦时返回 `{status:'blocked'}` 或 `{status:'pass'}`。

#### Scenario: web 上切换到存在的会话

- **WHEN** web 环境下 `keyboard.session-<n>` 的 resolve 被调用且第 n 个可见会话存在
- **THEN** 返回 `{status:'handled', run}`，run 执行点击该会话行

#### Scenario: web 上切换到不存在的会话

- **WHEN** web 环境下第 n 个可见会话不存在
- **THEN** 返回 `{status:'blocked', reason}` 说明没有第 n 个会话

#### Scenario: web 上聚焦输入框

- **WHEN** web 环境下 `keyboard.focus-composer` 的 resolve 被调用且可见输入框存在
- **THEN** 返回 `{status:'handled', run}`，run 聚焦输入框；若焦点已在输入框内则返回 `{status:'pass'}`

#### Scenario: web 上聚焦输入框

- **WHEN** web 环境下 `keyboard.focus-composer` 的 resolve 被调用且可见输入框存在
- **THEN** 返回 `{status:'handled', run}`，run 聚焦输入框；若焦点已在输入框内则返回 `{status:'pass'}`

### Requirement: Desktop 运行时 MUST 由注册表 resolve 驱动已绑定 primary 和弦，DOM 监听仅兜底

在 desktop 运行时，已绑定的 primary 和弦（`Cmd+数字`、`Cmd+I`、`Cmd+S`）的 keydown 被原生键盘桥拦截、到不了 renderer DOM，只能靠原生桥回调 `resolve`；因此 `keyboard.session-<n>` 的 resolve SHALL 直接执行 `openSessionAt`、`keyboard.focus-composer` 的 resolve SHALL 直接执行 `focusComposerEl(findComposer())`、`keyboard.ask-submit` 的 resolve SHALL 直接执行 `clickSubmitPrimary()`，各动作成功后 SHALL 调用模块级 `requestHide()` 确定性隐藏角标。捕获阶段 DOM 监听仅处理未被桥拦截（未绑定 / 重绑离默认）的和弦，避免已绑定和弦的双重触发。

#### Scenario: desktop 上数字切换由 resolve 执行

- **WHEN** desktop 环境下 `keyboard.session-<n>` 的 resolve 被原生桥调用
- **THEN** resolve 直接调 `openSessionAt(ctx, n-1)` 执行切换，而非返回 pass

#### Scenario: desktop 上字母命令由 resolve 执行

- **WHEN** desktop 环境下 `keyboard.focus-composer` 的 resolve 被原生桥调用
- **THEN** resolve 直接调 `focusComposerEl(findComposer())` 聚焦输入框（而非返回 pass），成功后调用模块级 `requestHide()` 立即隐藏角标

### Requirement: 会话顺序 MUST 与侧边栏可见展示顺序一致

`sessionRowIds()` 与 `openSessionAt` SHALL 从渲染出的行（`[data-row-key^="session:"]`）按文档顺序读取会话 id，且 MUST 过滤掉不可见行，使编号与提示角标及屏幕顺序一致、绝不抓取其他/折叠 workspace 的隐藏行。

#### Scenario: 编号匹配可见行顺序

- **WHEN** 解析当前侧边栏会话列表
- **THEN** 返回的 id 列表为文档顺序中所有可见 `session:` 行的 id，跳过不可见行

#### Scenario: 提示角标与切换动作使用同一批行

- **WHEN** 提示覆盖层枚举目标行
- **THEN** 使用与 `openSessionAt` 相同的选择器与可见性过滤，保证角标数字与 Alt+数字对应同一行

### Requirement: 动作 MUST 复用 DSH 自身的交互路径

`openSessionAt` SHALL 通过 `row.click()` 打开第 N 个会话（复用侧边栏自身的 onClick→onOpen 路径，含可能的 workspace 切换），而非直接调用 service 的前置条件。

#### Scenario: 点击会话行复用侧边栏打开逻辑

- **WHEN** `openSessionAt` 在第 index 个可见行存在时被调用
- **THEN** 对该行调用 `row.click()` 并返回 true；随后触发 `requestHide()` 隐藏角标

#### Scenario: 目标位置无会话

- **WHEN** `openSessionAt` 在第 index 个可见行不存在时被调用
- **THEN** 返回 false，不执行任何点击

### Requirement: 运行时检测 MUST 防御性降级

`isDesktop(ctx)` SHALL 优先读 `ctx.shortcuts.runtime === 'desktop'`，不可用时降级为 `document.documentElement.dataset.platform !== undefined`，再不可用返回 false；`getService(ctx, name)` SHALL 优先用 `ctx.get(name)` 并在异常时降级为属性访问，绝不假设访问器必然存在。

#### Scenario: 通过 shortcuts.runtime 判定 desktop

- **WHEN** `ctx.shortcuts.runtime` 为字符串 `'desktop'`
- **THEN** `isDesktop` 返回 true

#### Scenario: runtime 缺失时降级

- **WHEN** `ctx.shortcuts.runtime` 不是字符串
- **THEN** `isDesktop` 改用 `documentElement.dataset.platform` 判定

#### Scenario: 服务获取防御性降级

- **WHEN** `ctx.get(name)` 不存在或抛错
- **THEN** `getService` 回退到 `ctx[name]` 属性访问

### Requirement: 注册表条目与监听器 MUST 在 dispose 时全部注销

`apply()` SHALL 把每个 `register` 返回的 off 函数与各 `ctx.effect`/slot 注销函数收进 `disposers`，并在返回的 `dispose()` 中逐个 best-effort 调用，使插件卸载时不残留命令与监听器。

#### Scenario: 卸载时注销全部条目

- **WHEN** 插件 dispose 被调用
- **THEN** 所有已注册命令的 off 函数与已注册的 effect/监听器注销函数都被调用，单个失败不阻断其余

### Requirement: 数字键 MUST 在 ask 弹窗打开时优先选中弹窗选项

当 DOM 中存在 ask 弹窗容器（`[data-question-key]`）且当前问题有可选选项时，`keyboard.session-1..9` 的 registry `resolve`（web 与 desktop）SHALL 优先执行"选中当前问题第 1..9 个选项"，而非切换会话；仅当弹窗未打开或当前问题无可选选项时，数字键 SHALL 回落为既有的会话切换行为。数字到选项的映射 SHALL 按文档顺序对应当前问题中可见的选项按钮，且 SHALL 通过点击选项按钮复用弹窗自身的选择处理（单选选中即前进、多选 toggle、末题不提交）。选项按钮 SHALL 按 ARIA role（`radio`/`checkbox`）定位——其 `className` 为 CSS Module 哈希、非字面类，不能用类名选择。本行为不改变各命令的默认修饰键（desktop `['primary']` / web `['primary','alt']`）。

#### Scenario: 弹窗打开时数字键选中选项

- **WHEN** ask 弹窗打开、当前问题有第 n 个可见选项，`keyboard.session-<n>`（n≤9）的 resolve 被触发
- **THEN** 点击第 n 个可见选项按钮（`role="radio"`/`"checkbox"`）执行选中，不调 `openSessionAt`

#### Scenario: 弹窗未打开时回落为会话切换

- **WHEN** ask 弹窗容器不存在，`keyboard.session-<n>` 的 resolve 被触发
- **THEN** 按既有语义执行 `openSessionAt`，行为与改动前一致

#### Scenario: 当前问题无可选选项时回落

- **WHEN** ask 弹窗容器存在但当前问题没有可选选项，`keyboard.session-<n>` 的 resolve 被触发
- **THEN** 回落为会话切换，不点击任何选项

#### Scenario: 单选选中即前进、末题不自动提交

- **WHEN** 当前问题为单选且 Cmd+数字选中其第 n 个选项
- **THEN** 非末题时选中并自动前进到下一题；末题时仅选中、不自动提交

#### Scenario: 多选 toggle 不跳题

- **WHEN** 当前问题为多选且 Cmd+数字选中其第 n 个选项
- **THEN** 该选项勾选状态被 toggle，弹窗停留当前题

#### Scenario: 数字匹配可见选项顺序

- **WHEN** 解析当前问题的选项按钮
- **THEN** 第 n 个映射到文档顺序中第 n 个可见选项按钮

#### Scenario: web 与 desktop 弹窗打开时行为一致

- **WHEN** 同一 ask 弹窗状态下，web 与 desktop 分别触发 `keyboard.session-<n>`（n≤3）
- **THEN** 两者都执行选中第 n 个选项，无执行路径分叉

### Requirement: ask 弹窗打开时 Cmd+S MUST 点击提交/下一题主按钮

ask 弹窗打开时，命令 `keyboard.ask-submit`（默认 desktop `Cmd+S`、web `Cmd+Alt+S`）SHALL 点击弹窗主按钮（footer 内最后一个**文本按钮**，按 `textContent` 非空判别以排除纯图标的翻页按钮；`variant="primary"`）复用弹窗自身提交流程——非末题为"下一题"、末题为"提交"。主按钮 `disabled`（提交中 / 未作答 / 末题未满足提交条件）时 SHALL 不动作且不 `preventDefault`；弹窗处于 review 状态（footer 只有翻页按钮、无提交按钮）时 SHALL 不动作（不误翻页）；弹窗未打开时 SHALL 无任何动作（不拦截 S 键），避免污染全局。

#### Scenario: 弹窗打开时 Cmd+S 点击主按钮

- **WHEN** ask 弹窗打开、主按钮可见且未 disabled，`keyboard.ask-submit` 的 resolve 被触发
- **THEN** 点击主按钮执行提交/前进，返回 `{status:'handled'}`，不 `preventDefault` 全局 S 键

#### Scenario: 主按钮 disabled 时无动作

- **WHEN** ask 弹窗打开但主按钮 disabled（如提交中或未作答）
- **THEN** 不点击、返回未处理，不 `preventDefault`，交由用户手动处理

#### Scenario: review 状态无提交按钮时不误翻页

- **WHEN** ask 弹窗处于 review 状态，footer 内只有纯图标的翻页按钮、无文本提交按钮
- **THEN** 过滤文本按钮结果为空，Cmd+S 不动作、不误点翻页按钮

#### Scenario: 弹窗未打开时无动作

- **WHEN** ask 弹窗未打开，`keyboard.ask-submit` 的 resolve 被触发
- **THEN** 返回未处理，不 `preventDefault`，S 键交还浏览器默认行为

#### Scenario: web 与 desktop 行为一致

- **WHEN** 同一 ask 弹窗状态下，web 与 desktop 分别触发 `keyboard.ask-submit`
- **THEN** 两者都点击主按钮，无执行路径分叉

### Requirement: 审批卡片打开时 Cmd+S MUST 点击允许按钮（复用 ask-submit）

命令 `keyboard.ask-submit` 的 `resolve` SHALL 在 ask 弹窗未打开但审批卡片打开（DOM 中存在 `[data-approval-key]` 且允许按钮可定位、未 disabled）时点击卡片的**允许**按钮（primary，`.actionRow` 内最后一个 `button`），复用 DSH 自身按钮处理——而非仅对 ask 弹窗提交。按钮定位 SHALL 以稳定属性 `data-approval-key` / `data-approval-scroll` 为锚（CSS-Module 哈希类名不得用于选择），取 `.card`（`body.parentElement`）的最后一个子元素 `.actionRow` 内全部 `button`，`buttons[last]` 为允许、`buttons[0]` 为拒绝。按钮 `disabled` 时 SHALL 不点击并返回 `{status:'blocked', reason}`，不回落为其它动作（同 ask 弹窗"打开但提交不可用 → blocked"先例）；卡片打开但按钮无法定位（异常 DOM）时 SHALL 返回 `{status:'blocked'}`。ask 弹窗打开时 SHALL 优先走既有提交分支（互斥渲染故无歧义）。ask 弹窗与审批卡片均未打开时 SHALL 保持既有行为（blocked，零回归）。

#### Scenario: 审批卡片打开时 Cmd+S 点击允许按钮

- **WHEN** ask 弹窗未打开、审批卡片打开且允许按钮可见未 disabled，`keyboard.ask-submit` 的 resolve 被触发
- **THEN** 点击允许按钮（`buttons[last]`），返回 `{status:'handled'}`

#### Scenario: 卡片打开但允许按钮 disabled 时不动作

- **WHEN** 审批卡片打开但允许按钮 `disabled`（如已处理）
- **THEN** 不点击、返回 `{status:'blocked'}`，不回落为其它动作

#### Scenario: ask 弹窗优先于审批卡片

- **WHEN** ask 弹窗打开且审批卡片也 pending，`keyboard.ask-submit` 的 resolve 被触发
- **THEN** 走既有提交分支（点击弹窗提交按钮），不进入审批允许分支

#### Scenario: 弹窗与卡片均未开时行为不变

- **WHEN** ask 弹窗与审批卡片均未打开，`keyboard.ask-submit` 的 resolve 被触发
- **THEN** 保持既有行为（返回 `{status:'blocked'}`），无回归

### Requirement: 审批卡片打开时 Cmd+D MUST 点击拒绝按钮（新命令）

新增命令 `keyboard.approval-reject`（默认绑定 `KeyD`：desktop `Cmd+D`、web `Cmd+Alt+D`——KeyD 非保留键，5 profile 全注册，桌面为二键和弦，与 `Cmd+S` 同款）SHALL 在审批卡片打开且拒绝按钮（outline，`buttons[0]`）可见未 disabled 时点击拒绝按钮，返回 `{status:'handled'}`；卡片未打开、按钮 `disabled` 或无法定位时 SHALL 不点击并返回 `{status:'blocked', reason}`（零回归——命令只在卡片打开时作用于卡片，其它时刻为无操作）。定位与 `Cmd+S` 允许分支共用同一谓词 `approvalButtons()`。

> 约束：`Cmd+Escape` 不可用——DSH 在 `desktop:linux` 把 `Escape` 列为保留默认键（`bindingIssue`），而 `register` 校验全部 profile 后一并提交，单个保留 profile 会让整条命令在**所有**平台静默注册失败；且 `Cmd+Escape` 在 macOS desktop 不派发。故默认改用非保留的 `KeyD`。

#### Scenario: 卡片打开时 Cmd+D 点击拒绝按钮

- **WHEN** 审批卡片打开且拒绝按钮可见未 disabled，`keyboard.approval-reject` 的 resolve 被触发
- **THEN** 点击拒绝按钮（`buttons[0]`），返回 `{status:'handled'}`

#### Scenario: 卡片未开时 Cmd+D 无操作

- **WHEN** 审批卡片未打开，`keyboard.approval-reject` 的 resolve 被触发
- **THEN** 返回 `{status:'blocked'}`，不作用于任何元素

#### Scenario: 卡片打开但拒绝按钮 disabled 时不动作

- **WHEN** 审批卡片打开但拒绝按钮 `disabled`
- **THEN** 不点击、返回 `{status:'blocked'}`

### Requirement: 审批分支 MUST 在会话切换之外、ask 弹窗之后

`keyboard.ask-submit` 的 resolve SHALL 按固定顺序判定：先 ask 弹窗（既有：弹窗打开 → 提交），其次审批卡片（新：卡片打开 → 允许）。`keyboard.approval-reject` 只作用于审批卡片。ask 弹窗与审批卡片经同一 composer 接管 slot 互斥渲染，DOM 不会同时出现两者，故顺序无歧义。`keyboard.session-1..9` 的 resolve 保持既有行为（卡片打开时仍切会话，不再被数字 1/2 接管）。

#### Scenario: 审批分支与会话切换互不干扰

- **WHEN** 审批卡片打开，`keyboard.session-1` 的 resolve 被触发
- **THEN** 按既有语义切换到第 1 个可见会话（不被审批接管）

#### Scenario: web 与 desktop 行为一致

- **WHEN** 同一审批卡片状态下，web 与 desktop 分别触发 `keyboard.ask-submit`
- **THEN** 两者都点击允许按钮，无执行路径分叉
