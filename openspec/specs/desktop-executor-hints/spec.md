# desktop-executor-hints Specification

## Purpose

在 desktop shell 内提供快捷键动作执行路径——已绑定的 primary 和弦（Cmd+I、Cmd+数字、Cmd+S）由原生键盘桥拦截并派发给命令 `resolve` 执行，捕获阶段 DOM keydown 监听作为未被桥拦截和弦（未绑定 / 重绑）的兜底——并在按住快捷键修饰键时于每个目标上叠加半透明编号提示角标、在修饰键释放或和弦完成后隐藏，同时以 shell.overlay slot 的注册作为模块成功加载的信号。

## Requirements

### Requirement: 按住修饰键时 MUST 在每个目标上显示编号角标

提示覆盖层 SHALL 在 `active` 为真时为每个目标绘制半透明编号角标——`I` 标注输入框、`1`..`9` 标注前 9 个可见会话行——角标定位在目标左上角、`pointerEvents:none`、极高 z-index；`active` 为假时 SHALL 不渲染任何角标（避免 targets 有值时角标永久残留）。在 desktop 下，覆盖层 SHALL 额外为 DSH 内建 `session.new`（角标 `N`）、`session.search`（角标 `K`）、`workspace.add`（角标 `O`）的目标元素绘制按键角标——目标元素通过 `[aria-keyshortcuts="…"]` 定位（DSH 在该元素上注入与命令绑定一致的 aria 值，如 macOS 的 `Meta+N`），语言无关；未定位到目标时 SHALL 跳过该角标不报错。

#### Scenario: 按住修饰键时显示角标

- **WHEN** 修饰键按住且手势匹配的 keydown 到达
- **THEN** 设置 targets 与 `active=true`，为输入框、前 9 个可见会话行绘制编号角标

#### Scenario: 未激活时不渲染角标

- **WHEN** `active` 为 false
- **THEN** `ShortcutHints` 返回 null，不渲染任何角标

#### Scenario: 角标与切换动作行序一致

- **WHEN** 覆盖层枚举会话行目标
- **THEN** 使用与 `openSessionAt` 相同选择器与可见性过滤并 `slice(0,9)`，保证角标编号与实际切换一致

#### Scenario: desktop 下为内建快捷键绘制角标

- **WHEN** desktop 下按住 primary，且 `session.new` / `session.search` / `workspace.add` 的 `aria-keyshortcuts` 目标存在且可见
- **THEN** 在新建会话、搜索、添加工作区目标上绘制 `N` / `K` / `O` 角标

#### Scenario: 内建目标缺失时跳过

- **WHEN** desktop 下按住 primary，但某内建命令的 `aria-keyshortcuts` 目标不存在
- **THEN** 跳过该角标，覆盖层仍正常渲染其它角标，不报错

### Requirement: 激活期间 MUST 响应滚动与缩放重算角标位置

覆盖层 SHALL 监听 `scroll`（捕获）与 `resize`，并在 `active` 为真时重算 targets 以跟随目标当前位置；这些监听 SHALL 只注册一次并通过 `activeRef` 读取当前可见性，避免每次切换重新订阅。

#### Scenario: 激活时滚动重算角标

- **WHEN** `active` 为真时 window 触发 `scroll`
- **THEN** 重新 `findTargets()` 更新角标位置

#### Scenario: 未激活时滚动不重算

- **WHEN** `activeRef.current` 为假时触发 `scroll`
- **THEN** 不重算 targets

### Requirement: overlay slot 注册 MUST 作为模块加载成功的信号

覆盖层 SHALL 通过 `ctx.slots.inject('shell.overlay', ...)` 注册，且 MUST 是 `apply()` 中第一个注册的步骤，使其在 `shell.overlay` 中的存在成为本模块已加载且 `apply()` 已运行的可信信号。

#### Scenario: overlay 先于命令注册

- **WHEN** `apply()` 执行各 setup 步骤
- **THEN** `shell.overlay` 的注入注册先于快捷键命令注册与 desktop 监听

#### Scenario: overlay 存在即证明模块已加载

- **WHEN** 宿主检查 `shell.overlay` 中是否存在 `keyboard-shortcuts-hints`
- **THEN** 该条目存在即表明模块已成功加载并执行了 `apply()`

### Requirement: 覆盖层目标定位 MUST 防御缺失元素

覆盖层枚举目标时，`push` 对每个候选元素 SHALL 先做 `isVisible` 检查再入列，对 null 或不可见元素跳过，使角标只标注实际可见的目标。

#### Scenario: 跳过不可见目标

- **WHEN** 某候选元素为 null 或不可见
- **THEN** 不将其加入 targets

### Requirement: 弹窗打开时提示角标 MUST 标注当前问题选项

ask 弹窗打开且手势匹配时，提示覆盖层 SHALL 在当前问题的可见选项按钮上绘制编号角标（第 n 个选项标 `n`），而非标注会话行；弹窗未打开时 SHALL 按既有语义标注输入框与第 1-9 个会话行。角标 SHALL 与选项选中动作使用同一批目标元素与顺序，保证数字与实际选中一致。触发手势为 primary（macOS Cmd / Win·Linux Ctrl）。

#### Scenario: 弹窗打开时角标标注选项

- **WHEN** ask 弹窗打开且手势匹配的 keydown 到达
- **THEN** 覆盖层在当前问题的可见选项按钮上绘制 `1..N` 编号角标，不标注会话行

#### Scenario: 弹窗未开时角标标注会话与输入框

- **WHEN** ask 弹窗未打开且手势匹配的 keydown 到达
- **THEN** 覆盖层按既有语义为输入框标 `I`、前 9 个可见会话行标 `1..9`

#### Scenario: 角标与选项选中使用同一批目标

- **WHEN** 覆盖层枚举弹窗选项目标
- **THEN** 使用与"选中第 n 个选项"相同的选择器与可见性过滤，保证角标数字与 Cmd+数字对应同一选项

### Requirement: 弹窗打开时提示角标 MUST 标注提交主按钮

ask 弹窗打开且手势匹配时，提示覆盖层 SHALL 在主按钮（footer 内最后一个 `button`）上绘制 `S` 角标，而非标注会话行；弹窗未打开时 SHALL 按既有语义标注输入框与第 1-9 个会话行。角标 SHALL 与 Cmd+S 提交动作使用同一目标元素，保证标注与实际点击一致。

#### Scenario: 弹窗打开时角标标注主按钮

- **WHEN** ask 弹窗打开且手势匹配的 keydown 到达
- **THEN** 覆盖层在主按钮上绘制 `S` 角标，不标注会话行

#### Scenario: 弹窗未开时角标标注会话与输入框

- **WHEN** ask 弹窗未打开且手势匹配的 keydown 到达
- **THEN** 覆盖层按既有语义为输入框标 `I`、前 9 个可见会话行标 `1..9`

#### Scenario: 角标与提交动作使用同一目标

- **WHEN** 覆盖层枚举弹窗主按钮目标
- **THEN** 使用与"Cmd+S 点击主按钮"相同的选择器与可见性过滤，保证角标位置对应同一按钮

### Requirement: ask 弹窗内 ↑/↓ MUST 在选项间移动焦点

ask 弹窗打开且焦点不在输入框（textarea）且非 IME 组合时，捕获监听对 `ArrowDown`/`ArrowUp` SHALL 把焦点移到当前题的下一个/上一个可见选项按钮（纯 DOM `.focus()`，不改选中状态）。当前焦点不在任何选项上时，`ArrowDown` SHALL 落到第一个可见选项、`ArrowUp` SHALL 落到最后一个可见选项（提供初始锚点）。**弹窗的文本输入框是导航目标而非源**：从第一个选项按 `ArrowUp`（或最后一个选项按 `ArrowDown`）SHALL 把焦点移回输入框；焦点在输入框内时 `ArrowDown`/`ArrowUp` SHALL 原样放行（打字光标移动优先，不劫持）。无文本输入框（纯选择问题）时两端 SHALL 钳制不循环。弹窗未开、焦点在 textarea 或 IME 组合中时 SHALL 原样放行（不 `preventDefault`），不劫持打字。

#### Scenario: 弹窗打开且焦点不在输入框时 ↓ 落到第一个选项

- **WHEN** ask 弹窗打开、`document.activeElement` 非 textarea、非 IME，捕获监听收到 `ArrowDown` 且当前焦点不在选项上
- **THEN** 焦点移到第一个可见选项按钮，`preventDefault`

#### Scenario: 连续 ↓ 逐个下移、↑ 上移

- **WHEN** 焦点已在某可见选项上，捕获监听收到 `ArrowDown`/`ArrowUp`
- **THEN** 焦点移到相邻的下一个/上一个可见选项，不改选中状态

#### Scenario: 首选项 ↑ 或末选项 ↓ 回输入框

- **WHEN** 焦点在第一个可见选项上收到 `ArrowUp`（或在最后一个选项上收到 `ArrowDown`），且弹窗存在文本输入框
- **THEN** 焦点移回输入框（textarea），不改选中状态

#### Scenario: 无输入框时两端钳制

- **WHEN** 弹窗为纯选择问题（无文本输入框），焦点在最后一个选项上收到 `ArrowDown`（或在第一个选项上收到 `ArrowUp`）
- **THEN** 焦点停在原位（钳制），不滚动页面

#### Scenario: 焦点在输入框时放行

- **WHEN** ask 弹窗打开但 `document.activeElement` 是 textarea，捕获监听收到 `ArrowDown`/`ArrowUp`
- **THEN** 不处理、不 `preventDefault`，方向键交还输入框打字

#### Scenario: 弹窗未开时放行

- **WHEN** ask 弹窗未打开，捕获监听收到 `ArrowDown`/`ArrowUp`
- **THEN** 不处理、不 `preventDefault`

### Requirement: ask 弹窗内 Space MUST 选中/取消选中当前聚焦选项

ask 弹窗打开且焦点在某个可见选项按钮上且非 IME 组合时，捕获监听对 `Space` SHALL `.click()` 该选项复用弹窗自身 `choose` 处理——单选 radio 设为选中、多选 checkbox 切换勾/取消（依 `aria-checked`）。焦点不在选项按钮上（如在 textarea 或页面别处）时 Space SHALL 原样放行；IME 组合中 SHALL 跳过。

#### Scenario: 焦点在选项上时 Space 选中/切换

- **WHEN** ask 弹窗打开、焦点在可见选项按钮上、非 IME，捕获监听收到 `Space`
- **THEN** `.click()` 该选项，单选选中、多选切换勾/取消，`preventDefault`

#### Scenario: 焦点不在选项上时 Space 放行

- **WHEN** ask 弹窗打开但焦点在 textarea 或页面别处，捕获监听收到 `Space`
- **THEN** 不处理、不 `preventDefault`，空格交还浏览器默认行为

#### Scenario: IME 组合中跳过

- **WHEN** 捕获监听收到手势匹配的 Arrow/Space keydown 但 IME 组合进行中
- **THEN** 不执行任何动作

### Requirement: Desktop 已绑定 primary 和弦经原生桥→resolve 执行，捕获监听兜底

在 desktop 运行时，本分系统 SHALL 为每个命令注册 `resolve`，使已绑定的 primary 和弦（macOS Cmd / Win·Linux Ctrl，如 `Cmd+I`、`Cmd+数字`、`Cmd+S`）在到达渲染 DOM 前被原生键盘桥拦截后仍能执行——桥在 `before-input-event` 对该和弦调用 `preventDefault()`（keydown 与 keyup 均被吞，渲染 DOM 收不到），改经 IPC 派发给 `registry.dispatch` → 对应命令的 `resolve`；`resolve` SHALL 执行动作（`KeyI` 调 `focusComposerEl(findComposer())`、`Digit1..9` 调 `openSessionAt(ctx, index)`、`KeyS` 调 `clickSubmitPrimary()`）并在成功后调用模块级 `requestHide()` 确定性隐藏角标。此外本分系统 SHALL 注册一个捕获阶段（`capture: true`）的 `window` keydown 监听作为兜底：当未绑定 / 重绑离默认的 primary 和弦（桥未拦截）到达 DOM 且 `gestureMatches` 通过、`event.code` 存在时，执行与 `resolve` 相同的动作并在被处理后 `preventDefault()` + `stopPropagation()`。

#### Scenario: Cmd+I 经 resolve 触发聚焦输入框

- **WHEN** desktop 下原生键盘桥派发已绑定 `Cmd+I` 和弦到 `keyboard.focus-composer` 的 `resolve`
- **THEN** 调用 `focusComposerEl(findComposer())`，成功后调用模块级 `requestHide()` 立即隐藏角标

#### Scenario: 未绑定 Cmd+I 由捕获监听兜底

- **WHEN** desktop 下捕获监听收到未被桥拦截的 `code === 'KeyI'` 且手势匹配的 keydown（primary 修饰键按下）
- **THEN** 调用 `focusComposerEl(findComposer())`，成功则 `preventDefault` + `stopPropagation`

#### Scenario: Cmd+数字触发会话切换

- **WHEN** desktop 下捕获监听收到 `code` 为 `Digit1`..`Digit9` 且手势匹配的 keydown（primary 修饰键按下）
- **THEN** 调用 `openSessionAt(ctx, 对应索引)`，成功则 `preventDefault` + `stopPropagation`

#### Scenario: 手势不匹配的按键被忽略

- **WHEN** 捕获监听收到 `shiftKey` 为真或 primary 修饰键为假的 keydown
- **THEN** `gestureMatches` 返回 false，监听不执行任何动作

### Requirement: 手势匹配 MUST 按 primary 修饰键区分运行时组合

`gestureMatches(ctx, event)` SHALL 要求 primary 修饰键为真（macOS 为 `metaKey`、Windows/Linux 为 `ctrlKey`）且 `shiftKey` 为假；在此基础上 desktop 接受 primary 单独，web 则额外要求 `altKey` 为真。键位选择依据：desktop 用单一 primary 修饰符（macOS 为 Cmd、Windows/Linux 为 Ctrl）因为 `Cmd+数字` 的 keydown 正常派发而 Alt+数字在 macOS 是死键；web 用 primary+Alt 因为裸 primary 在 web 被保留。

#### Scenario: desktop 下 primary 组合匹配

- **WHEN** desktop 下收到 primary 为真、`shiftKey:false` 的 keydown（macOS `metaKey:true`、Windows/Linux `ctrlKey:true`）
- **THEN** `gestureMatches` 返回 true

#### Scenario: web 下要求 primary+Alt

- **WHEN** web 下收到 `altKey:false` 或 primary 为假的 keydown
- **THEN** `gestureMatches` 返回 false

#### Scenario: Shift 参与的组合不匹配

- **WHEN** 收到 `shiftKey:true` 的 keydown
- **THEN** `gestureMatches` 返回 false

### Requirement: 角标 MUST 在 primary 修饰键释放或和弦完成后隐藏

覆盖层 SHALL 在 primary 键释放时隐藏角标，并额外在非修饰键释放时也隐藏（因 `Cmd+数字` 经原生桥派发时 macOS 跳过正常 Cmd keyup，仅靠 Cmd 释放会让角标卡住）；切换动作完成后 SHALL 通过模块级 `requestHide()` 确定性隐藏；窗口 `blur` 时 SHALL 隐藏。

#### Scenario: primary 释放隐藏角标

- **WHEN** 收到 `key` 为 primary（macOS `Meta`、Windows/Linux `Control`）的 keyup
- **THEN** 设置 `active=false` 隐藏角标

#### Scenario: 非修饰键释放兜底隐藏

- **WHEN** 收到 `isModifierKey` 为假（如数字键）的 keyup
- **THEN** 设置 `active=false` 隐藏角标

#### Scenario: 动作完成后确定性隐藏

- **WHEN** 任一桌面动作的 `resolve` 成功完成后（`openSessionAt` 成功点击会话行，或 `focusComposerEl` 成功聚焦输入框）
- **THEN** 调用模块级 `requestHide()` 立即隐藏角标，不等待可能被吞掉的 primary keyup

#### Scenario: 窗口失焦隐藏

- **WHEN** window 触发 `blur`
- **THEN** 设置 `active=false` 隐藏角标

### Requirement: Desktop 捕获监听 MUST 在弹窗打开时优先选中弹窗选项（primary 手势）

desktop 捕获 DOM 监听对 `Digit1..9` SHALL 与 registry `resolve` 共用同一"弹窗是否打开"谓词：ask 弹窗打开且当前问题有可选选项时 SHALL 选中第 n 个选项（点击对应选项按钮，按 `role="radio"`/`"checkbox"` 定位）并 `preventDefault()` + `stopPropagation()`；弹窗未打开时 SHALL 执行 `openSessionAt(ctx, index)` 切换会话；IME 组合进行中 SHALL 跳过不执行。触发手势为 primary（macOS Cmd / Win·Linux Ctrl）。已绑定的 `Cmd+数字` 和弦由原生键盘桥拦截并派发给 `resolve` 执行，下述捕获监听场景覆盖未被桥拦截（未绑定 / 重绑离默认）时的兜底路径。

#### Scenario: 弹窗打开时 Cmd+数字选中选项

- **WHEN** desktop 下捕获监听收到 `Digit1..3`、手势匹配（primary 修饰键）、非 IME 组合，且 ask 弹窗打开、当前问题有第 n 个可见选项
- **THEN** 调用"选中第 n 个选项"（点击对应选项按钮），成功则 `preventDefault` + `stopPropagation`

#### Scenario: 弹窗未开时 Cmd+数字触发会话切换

- **WHEN** desktop 下捕获监听收到 `Digit1..3`、手势匹配（primary 修饰键）、非 IME 组合，且 ask 弹窗未打开
- **THEN** 调用 `openSessionAt(ctx, 对应索引)`，成功则 `preventDefault` + `stopPropagation`

#### Scenario: IME 组合中跳过

- **WHEN** desktop 下捕获监听收到手势匹配的 keydown 但 IME 组合进行中
- **THEN** 不执行任何动作

### Requirement: Desktop 捕获监听 MUST 在弹窗打开时执行 Cmd+S 提交主按钮

desktop 捕获 DOM 监听对 `KeyS` SHALL 与 registry `resolve` 共用同一"弹窗是否打开"谓词：ask 弹窗打开且主按钮（footer 内最后一个文本按钮）可见未 disabled 时 SHALL 点击主按钮（复用弹窗自身提交流程）并 `preventDefault()` + `stopPropagation()`；弹窗未打开、主按钮 disabled 或处于 review 状态（无提交按钮）时 SHALL 不动作；IME 组合进行中 SHALL 跳过不执行。触发手势为 primary（macOS Cmd / Win·Linux Ctrl）。已绑定的 `Cmd+S` 和弦由原生键盘桥拦截并派发给 `resolve` 执行，下述捕获监听场景覆盖未被桥拦截（未绑定 / 重绑离默认）时的兜底路径。

#### Scenario: 弹窗打开时 Cmd+S 提交主按钮

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配（primary 修饰键）、非 IME 组合，且 ask 弹窗打开、主按钮可见未 disabled
- **THEN** 点击主按钮，成功则 `preventDefault` + `stopPropagation`

#### Scenario: 弹窗未开或主按钮 disabled 时不动作

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配（primary 修饰键），但弹窗未打开或主按钮 disabled
- **THEN** 不执行动作，不 `preventDefault`

#### Scenario: IME 组合中跳过

- **WHEN** desktop 下捕获监听收到手势匹配的 `KeyS` keydown 但 IME 组合进行中
- **THEN** 不执行任何动作

### Requirement: Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+D 动作

desktop 捕获 DOM 监听 SHALL 与 registry `resolve` 共用同一"审批卡片是否打开"谓词（`approvalButtons()`）：`KeyS` 分支在 ask 弹窗未打开但审批卡片打开且允许按钮（`buttons[last]`）可见未 disabled 时 SHALL 点击允许按钮；`KeyD` 分支在审批卡片打开且拒绝按钮（`buttons[0]`）可见未 disabled 时 SHALL 点击拒绝按钮，成功则 `preventDefault()` + `stopPropagation()`。卡片打开但对应按钮 `disabled` 时 SHALL 不动作；ask 弹窗未打开且审批卡片未打开时 SHALL 按既有语义处理（`KeyS` 无动作、`KeyD` 无动作），与改动前行为一致（no regression）；ask 弹窗打开时 SHALL 先走既有弹窗分支。触发手势为 primary（macOS Cmd / Win·Linux Ctrl）。已绑定的 `Cmd+S`/`Cmd+D` 和弦由原生键盘桥拦截并派发给 `resolve` 执行，下述捕获监听场景覆盖未被桥拦截（未绑定 / 重绑离默认）时的兜底路径。

#### Scenario: 卡片打开时 Cmd+S 点击允许按钮

- **WHEN** desktop 下捕获监听收到 `KeyS`、手势匹配（primary 修饰键）、非 IME 组合，且 ask 弹窗未打开、审批卡片打开、允许按钮可见未 disabled
- **THEN** 点击允许按钮，成功则 `preventDefault` + `stopPropagation`

#### Scenario: 卡片打开时 Cmd+D 点击拒绝按钮

- **WHEN** desktop 下捕获监听收到 `KeyD`、手势匹配、非 IME 组合，且审批卡片打开、拒绝按钮可见未 disabled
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

审批卡片打开且手势匹配时，提示覆盖层 SHALL 在允许按钮上绘制 `S` 角标、在拒绝按钮上绘制 `D` 角标，而非标注输入框与第 1-9 个会话行；卡片未打开时 SHALL 按既有语义标注输入框与第 1-9 个会话行（ask 弹窗打开时仍按既有语义标注选项与提交按钮，互斥渲染故无冲突）。角标 SHALL 与 Cmd+S/Cmd+D 点击动作使用同一批目标元素与顺序，保证编号与实际点击一致。

#### Scenario: 卡片打开时角标标注允许/拒绝按钮

- **WHEN** 审批卡片打开且手势匹配的 keydown 到达
- **THEN** 覆盖层在允许按钮上绘制 `S`、在拒绝按钮上绘制 `D` 角标，不标注会话行

#### Scenario: 卡片未开时角标标注会话与输入框

- **WHEN** 审批卡片未打开且手势匹配的 keydown 到达
- **THEN** 覆盖层按既有语义为输入框标 `I`、前 9 个可见会话行标 `1..9`

#### Scenario: 角标与点击动作使用同一目标

- **WHEN** 覆盖层枚举审批卡片角标目标
- **THEN** 使用与"点击允许/拒绝"相同的谓词与按钮定位，保证 `S`/`D` 角标与 Cmd+S/Cmd+D 对应同一按钮
