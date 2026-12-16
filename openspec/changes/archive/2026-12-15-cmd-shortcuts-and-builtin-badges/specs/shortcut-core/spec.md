## ADDED Requirements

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

## REMOVED Requirements

### Requirement: ask 弹窗打开时 Alt+S MUST 点击提交/下一题主按钮

**Reason**: 桌面端修饰键由 Alt 改为 primary（macOS Cmd / Win·Linux Ctrl），与 DSH 内建快捷键口径一致；Web 端为 `Cmd+Alt+S`。

**Migration**: 由新增需求「ask 弹窗打开时 Cmd+S MUST 点击提交/下一题主按钮」替代。

## MODIFIED Requirements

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
