# desktop-executor-hints Delta

## ADDED Requirements

### Requirement: Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作

desktop 捕获 DOM 监听 SHALL 与 registry `resolve` 共用同一"审批卡片是否打开"谓词（`approvalButtons()`）：`KeyS` 分支在 ask 弹窗未打开但审批卡片打开且允许按钮（`buttons[last]`）可见未 disabled 时 SHALL 点击允许按钮；`Escape` 分支在审批卡片打开且拒绝按钮（`buttons[0]`）可见未 disabled 时 SHALL 点击拒绝按钮，成功则 `preventDefault()` + `stopPropagation()`。卡片打开但对应按钮 `disabled` 时 SHALL 不动作；ask 弹窗未打开且审批卡片未打开时 SHALL 按既有语义处理（`KeyS` 无动作、`Escape` 无动作），与改动前行为一致（no regression）；ask 弹窗打开时 SHALL 先走既有弹窗分支。触发手势为 primary（macOS Cmd / Win·Linux Ctrl）。已绑定的 `Cmd+S`/`Cmd+Escape` 和弦由原生键盘桥拦截并派发给 `resolve` 执行，下述捕获监听场景覆盖未被桥拦截（未绑定 / 重绑离默认）时的兜底路径。

#### Scenario: 卡片打开时 Cmd+S 点击允许按钮

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配（primary 修饰键）、非 IME 组合，且 ask 弹窗未打开、审批卡片打开、允许按钮可见未 disabled
- **THEN** 点击允许按钮，成功则 `preventDefault` + `stopPropagation`

#### Scenario: 卡片打开时 Cmd+Escape 点击拒绝按钮

- **WHEN** desktop 下捕获监听收到 `Escape`、手势匹配、非 IME 组合，且审批卡片打开、拒绝按钮可见未 disabled
- **THEN** 点击拒绝按钮，成功则 `preventDefault` + `stopPropagation`

#### Scenario: 卡片打开但按钮 disabled 时不动作

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配，但审批卡片打开且对应按钮 `disabled`
- **THEN** 不执行动作，不 `preventDefault`

#### Scenario: 卡片未开时行为与改动前一致

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配、非 IME 组合，但 ask 弹窗与审批卡片均未打开
- **THEN** 按既有语义处理（无动作），与改动前行为一致

#### Scenario: IME 组合中跳过

- **WHEN** desktop 下捕获监听收到手势匹配的 `KeyS` keydown 但 IME 组合进行中
- **THEN** 不执行任何动作

### Requirement: 审批卡片打开时提示角标 MUST 标注允许/拒绝按钮

审批卡片打开且手势匹配时，提示覆盖层 SHALL 在允许按钮上绘制 `S` 角标、在拒绝按钮上绘制 `Esc` 角标，而非标注输入框与第 1-9 个会话行；卡片未打开时 SHALL 按既有语义标注输入框与第 1-9 个会话行（ask 弹窗打开时仍按既有语义标注选项与提交按钮，互斥渲染故无冲突）。角标 SHALL 与 Cmd+S/Cmd+Escape 点击动作使用同一批目标元素与顺序，保证编号与实际点击一致。

#### Scenario: 卡片打开时角标标注允许/拒绝按钮

- **WHEN** 审批卡片打开且手势匹配的 keydown 到达
- **THEN** 覆盖层在允许按钮上绘制 `S`、在拒绝按钮上绘制 `Esc` 角标，不标注会话行

#### Scenario: 卡片未开时角标标注会话与输入框

- **WHEN** 审批卡片未打开且手势匹配的 keydown 到达
- **THEN** 覆盖层按既有语义为输入框标 `I`、前 9 个可见会话行标 `1..9`

#### Scenario: 角标与点击动作使用同一目标

- **WHEN** 覆盖层枚举审批卡片角标目标
- **THEN** 使用与"点击允许/拒绝"相同的谓词与按钮定位，保证 `S`/`Esc` 角标与 Cmd+S/Cmd+Escape 对应同一按钮
