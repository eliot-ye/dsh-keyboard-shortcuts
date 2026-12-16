## Context

本 change 在既有 `dsh-keyboard-shortcuts` bundle（`client.js`，688 行，plain JS 无构建/测试）上做两处改动，均落在两个既有分系统内：

- `shortcut-core`：`defaultsFor(code)` 的 per-profile 默认键位。
- `desktop-executor-hints`：提示覆盖层的激活/隐藏信号、`findTargets` 的目标枚举与手势匹配的修饰键判定。

既有关键事实（见 proposal.md - Why 与探索发现）：

- DSH 的 `primary` 修饰符在 macOS 展开为 `meta`、Windows/Linux 为 `control`（`binding.ts normalizeBinding`）。
- `isWebBindingAllowed`（`binding.ts:96-112`）在 web 只对 `Slash/Comma/Backslash`+`primary`、`Backquote`+`control` 等放行单修饰键；裸 `primary`+数字/字母在 web 注册会抛 `Unsupported Web shortcut`。→ web 必须保留 `['primary','alt']`。
- DSH 内建命令在 desktop 用裸 `['primary']`（`session.new`=Cmd+N、`session.search`=Cmd+K、`workspace.add`=Cmd+O、`browser.new`=Cmd+T 等），web 用 `['primary','alt']`——与本 change 的桌面/Web 口径一致。
- DSH 在按钮上注入 `aria-keyshortcuts`（如 macOS 的 `Meta+N`），值即该命令当前绑定的 `aria`；`ctx.shortcuts.catalog.getSnapshot()` 返回每条活跃命令 `{ id, label, aliases, keys, aria, binding, modified, conflicts, issue }`。这是定位内建目标元素的稳定、语言无关锚点。
- 当前 bundle 的 desktop 路径：字母（`KeyI`）由 DOM 捕获监听执行；数字（`Digit1..9`）在 macOS 上 keydown 不达渲染进程（原生桥吞掉），由注册表 `resolve` 经原生桥执行。桥要么吞掉和弦（→ resolve 执行）、要么放行（→ DOM 监听执行），两者对同一次 keydown 不会同时触发。

## Goals / Non-Goals

**Goals：**

- 桌面端把本 bundle 自定义快捷键的修饰键从 Alt 改为 `primary`（macOS Cmd / Win·Linux Ctrl），与 DSH 内建 desktop 快捷键一致。
- 按住 `primary` 时，提示覆盖层除本 bundle 目标（会话行 1..9、输入框 I、ask 弹窗选项 1..N + S）外，额外在 DSH 内建 `session.new` / `session.search` / `workspace.add` 目标上绘制 N / K / O 角标。
- 手势判定、覆盖层激活/隐藏信号、desktop 捕获监听统一使用 primary 键，保证动作与角标口径一致。

**Non-Goals：**

- 不改 Web 端键位（维持 `['primary','alt']`，DSH allow-list 约束）。
- 不给 `session.rename` / `session.fork` / `session.archive` / `session.toggleRead` 等 Cmd+Alt / Cmd+Shift 内建加角标（用户已拍板只选裸 Cmd 的三个；其余延后）。
- 不给快捷键参考面板加角标（用户已拍板选"目标元素上叠角标"）。
- 不引入测试框架（bundle 无测试设施；tier-small 简单优先）。
- 不改变 ask 弹窗的方向键 / 空格无修饰键导航（既有行为）。

## Decisions

### D1：修饰键常量 `ALT_ONLY` → `PRIMARY_ONLY`

`const ALT_ONLY = ['alt']` 改为 `const PRIMARY_ONLY = ['primary']`，`PRIMARY_ALT` 保留；`defaultsFor` 的 desktop 三平台改用 `PRIMARY_ONLY`。

- 理由：`primary` 是 DSH 的标准抽象，自动映射 macOS Cmd / Win·Linux Ctrl；与 DSH 内建 desktop 快捷键同口径。
- 备选：`['meta']`（硬编码 macOS）—— 被否，Win/Linux 上会是 `meta`（无此键），跨平台错。

### D2：primary 键判定 `primaryHeld(ctx, event)`

`primaryHeld(ctx, e)` = macOS 时 `e.metaKey`、否则 `e.ctrlKey`；macOS 判定用 `ctx.shortcuts.platform`（回退 `document.documentElement.dataset.platform`），与 `isDesktop` 的 `dataset` 回退同源。

- 理由：镜像 DSH `normalizeBinding` 的 `primary → meta/control` 展开，保证动作与注册表解析的修饰键完全一致。
- 备选：仅 `e.metaKey`（错误，Win/Linux Ctrl 组合不触发）。

### D3：`gestureMatches` 改为 primary 基

```js
function gestureMatches(ctx, event) {
  if (!event || event.shiftKey || !primaryHeld(ctx, event)) return false;
  return isDesktop(ctx) ? true : Boolean(event.altKey); // web 需 primary+Alt
}
```

- 理由：desktop 接受 primary 单独（内建同口径）；web 强制 primary+Alt（allow-list）。
- 备选：web 也接受 primary 单独 —— 被否，注册会抛错。

### D4：内建目标用 `aria-keyshortcuts` 定位

`findBuiltinTargets(ctx)` 从 `catalog.getSnapshot()` 找 `session.new` / `session.search` / `workspace.add`，取各自 `aria`，`document.querySelector('[aria-keyshortcuts="<aria>"]')`；存在且可见则 push `{ label: N|K|O, rect }`。缺失/不可见 → 跳过不报错。

- 理由：`aria-keyshortcuts` 是 DSH 注入在目标按钮上的稳定属性，值与当前绑定一致（用户改了键位也会同步），且语言无关。
- 备选：① 按 `aria-label` 文本找（`actions.newSession.aria` 等）—— 被否，标签是本地化字符串，多语言/改动即失效；② 按 `data-sidebar-workspace-header` 的结构兄弟找 —— 被否，脆，依赖按钮顺序；③ CSS-module 哈希类 —— 被否，哈希不稳定。

### D5：内建角标只在非弹窗分支绘制

`findTargets` 的 ask 弹窗分支（选项 1..N + S）保持早退；内建 N/K/O 角标只在侧边栏分支追加。

- 理由：弹窗打开时用户处于弹窗上下文，侧边栏内建角标是噪音；与既有"弹窗分支优先"语义一致。

### D6：无双重执行防护（架构自选单路径）

desktop 的 native 桥对和弦要么吞掉（→ 注册表 `resolve` 执行）、要么放行（→ DOM 捕获监听执行），同一 keydown 不会两条路径都触发。`Cmd+数字` 属 primary 和弦，桥的吞/放行为与现有 `Alt+数字` 相同。

- 理由：现有代码已按此架构工作（Alt+数字走 resolve、Alt+I 走 DOM 监听）；`primary` 不改这个吞/放二选一。
- 风险与验证：见 R3；apply 的手测会专门验证不出现"一次按键切两次会话"。

## Risks / Trade-offs

- [R1: web 裸 primary 注册抛错] → 已在 D3 规避：web 保留 `['primary','alt']`，与 DSH 内建 web 默认一致；设计期已核对 `isWebBindingAllowed`。
- [R2: 内建目标元素缺 `aria-keyshortcuts` 或不可见] → D4 跳过该角标，覆盖层照常渲染其它角标，不抛错。
- [R3: `Cmd+数字` 桌面潜在双重执行] → 架构自选单路径（桥吞/放二选一）；apply 手测：连按 `Cmd+1` 断言只切到会话 1，不出现跳两档。
- [R4: `catalog.getSnapshot()` API 形状不符] → 防御式：`typeof shortcuts.catalog?.getSnapshot === 'function'` 才用，否则跳过内建角标。
- [R5: 覆盖层 keyup 判定改动漏掉 primary keyup] → `onKeyUp` 改判 primary 键（macOS `Meta` / 其余 `Control`），并保留"非修饰键释放兜底隐藏"，保证不卡角标。
