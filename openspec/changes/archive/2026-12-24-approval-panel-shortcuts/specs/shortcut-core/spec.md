# shortcut-core Delta

## ADDED Requirements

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

### Requirement: 审批卡片打开时 Cmd+Escape MUST 点击拒绝按钮（新命令）

新增命令 `keyboard.approval-reject`（默认绑定 primary+`Escape`：desktop `Cmd+Escape`、web `Cmd+Alt+Escape`）SHALL 在审批卡片打开且拒绝按钮（outline，`buttons[0]`）可见未 disabled 时点击拒绝按钮，返回 `{status:'handled'}`；卡片未打开、按钮 `disabled` 或无法定位时 SHALL 不点击并返回 `{status:'blocked', reason}`（零回归——命令只在卡片打开时作用于卡片，其它时刻为无操作）。定位与 `Cmd+S` 允许分支共用同一谓词 `approvalButtons()`。

#### Scenario: 卡片打开时 Cmd+Escape 点击拒绝按钮

- **WHEN** 审批卡片打开且拒绝按钮可见未 disabled，`keyboard.approval-reject` 的 resolve 被触发
- **THEN** 点击拒绝按钮（`buttons[0]`），返回 `{status:'handled'}`

#### Scenario: 卡片未开时 Cmd+Escape 无操作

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
