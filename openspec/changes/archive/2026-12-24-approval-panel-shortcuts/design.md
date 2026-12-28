# Design — 2026-12-24-approval-panel-shortcuts

## Context

动机与范围见 proposal.md。现状要点（已从源码验证）：

- 审批卡片由 `dsh-client-ui-approval` 的 `ApprovalCard.tsx` 渲染，经 `conversation.composer` slot（priority 1）接管 composer；`ApprovalPanel.tsx` 在其 pending approval 时挂载。DOM 结构：根 `[data-approval-key]` → `.card` →（`.strip`、`.body[data-approval-scroll]`、`.actionRow`）。`.actionRow` 是 `.card` 的**最后一个子元素**，内含一个原生 `<input type=checkbox>` 与 `.actions` 的 `button`×2；按钮顺序为 `[Reject(outline), Allow(primary)]`（`buttons[0]`=Reject，`buttons[last]`=Allow）。CSS-Module 类名（`card`/`body`/`actionRow`/`actions`）是哈希 → **不得按类名选择**；`data-approval-key` 与 `data-approval-scroll` 是稳定字面属性。
- 细节按钮（若 detail slot 提供）在 `.body` 内、`.actionRow` 之前 → 不会被误选。
- DSH 自带审批键：`approval.allow`=裸 `Enter`、`approval.reject`=裸 `Escape`，均为 fixed 且**仅当卡片内焦点**有效；`ApprovalCard` 的 keydown 处理器对带任何修饰键的 Enter/Escape 直接 return（`ctrlKey||metaKey||altKey||shiftKey`）。因此裸 Enter/Esc 是"焦点内"快捷键，**不是全局的**——本 change 补齐全局（primary 修饰）层。
- 注册表：`register()` 冲突检查只看 editable 命令（`this.commands`），不看 fixed；`effectiveShortcuts()` 计算 editable 命令与 fixed 的重叠并记录冲突；main 进程原生桥把"无冲突且 issue 为 null"的有效绑定收进 `keys`，仅拦截 `keys` 内的和弦（`lib/main.js` line 25144-25145）。
- `overlappingBindings(a,b)`：`modifiers` 不同 → 不相交；同 modifiers → 同 code 相交。因此 `Cmd+Enter`（meta）与 `fixed.complementary`（Cmd+Enter，meta）**重叠**；`Cmd+Escape`（meta）与 `approval.reject`（裸 Esc，modifiers=[]）**不重叠**、与 `response.stop`（双 Esc 停止，但注册绑定为单 `{code:'Escape', modifiers:[]}`）**不重叠**、与 `fixed.complementary`（Cmd+Enter）**不同 code**。
- `fixed.complementary` = Cmd+Enter（composer "互补 Queue/Steer"）。若注册 editable 命令默认 `Cmd+Enter`：`effectiveShortcuts` 标冲突 → 参考 UI 显示冲突、原生桥**不**拦截该和弦（行为不可靠，desktop 上 resolve 不被桥调用）。
- 插件既有模式：`defaultsFor(code)`（desktop primary / web primary+alt / 省略 web:linux）、`gestureMatches`（primary 且非 shift；desktop 接受 primary 单独、web 要求 alt）、`ask-submit` 命令（默认 `KeyS`，resolve 点弹窗提交按钮）、`session-N` 数字键（resolve 里 ask 弹窗优先 → 会话回落）、desktop 捕获监听兜底、覆盖层 `findTargets()` 按"ask 弹窗开 → 选项角标；否则 → 输入框/会话/内建"。
- `keyboard.ask-submit` 已注册且默认 `Cmd+S`（冲突检查通过、无冲突）。新命令 `keyboard.approval-reject` 默认 `Cmd+Escape`：与既有 editable（无 Escape 绑定）及 fixed（裸 Esc / 双按停止的 Esc / Cmd+Enter）均**不重叠** → 冲突检查天然通过。

## Goals / Non-Goals

**Goals:**
- 审批卡片打开时，`Cmd+S`（web `Cmd+Alt+S`）点击**允许**按钮，`Cmd+Escape`（web `Cmd+Alt+Escape`）点击**拒绝**按钮，复用 DSH 自身按钮处理；卡片内的裸 Enter/Esc 焦点快捷键保持不动（互补不冲突）。
- 按住修饰键时允许/拒绝按钮显示 `S`/`Esc` 角标，与点击目标同源。
- ask 弹窗与审批卡片均关闭时，`Cmd+S`/`Cmd+Escape` 行为与改动前完全一致（零回归）；`session-1..9` 数字键行为不变。

**Non-Goals:**
- 不做裸 Enter/Esc 全局化（与打字/DSH 焦点限定键冲突，且本 change 用 primary 修饰层补齐全局）。
- 不做 `Cmd+Enter`（与 `fixed.complementary` 冲突，见 D1）。
- 不处理 ask 弹窗与审批卡片同时打开（互斥渲染，不会共存）。
- 不改 `session-1..9` 数字键行为（用户采纳 ask 底部按钮方案，数字键不再被接管）。

## Decisions

### D1 — 键位取舍：`Cmd+S`=允许（复用 ask-submit）、`Cmd+Escape`=拒绝（新命令）

候选与结论：

| 方案 | 结论 |
|---|---|
| `Cmd+Enter`/`Cmd+Escape` | **否决（Enter 侧）**。`Cmd+Enter` 与 `fixed.complementary`（meta 同码）重叠 → `effectiveShortcuts` 记冲突 → 参考 UI 显冲突、原生桥不拦截 → desktop 上 resolve 不被桥调用，行为不可靠。 |
| `Cmd+Shift+Enter`/`Cmd+Shift+Escape` | **否决**。冲突检查通过，但 `gestureMatches` 要求 `shiftKey===false` → 需给这两个命令特判手势（含 shift），且 desktop 用 primary+shift、web 必须 primary+alt（web 允许列表只收 primary+alt 或 ≥3 修饰符）→ 两运行时修饰符集不一致、改动面更大。 |
| 数字键 `Cmd+1`/`Cmd+2` | **初版采纳后由用户否决**（用户指示"参考 ask 的底部按钮"）。数字键虽零冲突，但用户希望审批按钮沿用 ask 弹窗底部（footer）按钮的快捷键语义——ask 弹窗底部提交按钮即 `Cmd+S`。 |
| `Cmd+S`（允许，复用 `ask-submit`）+ `Cmd+Escape`（拒绝，新命令） | **采纳**。`Cmd+S` 是 ask 弹窗底部提交按钮的既有快捷键（`keyboard.ask-submit`），审批面板底部主按钮复用同语义（"确认 composer 卡片"）；`Cmd+Escape` 冲突检查天然通过（与 fixed 的裸 Esc/Esc/Esc、Cmd+Enter 均不重叠），无需改 `gestureMatches`。 |

**采纳 D1**：`Cmd+S`=允许（复用 `keyboard.ask-submit`，弹窗未开但卡片开时点允许）、`Cmd+Escape`=拒绝（新命令 `keyboard.approval-reject`）。理由：与 ask 弹窗底部按钮语义一致（用户方向）、零冲突、无需手势特判、与卡片内裸 Enter/Esc 互补（修饰键层 vs 焦点层）。

### D2 — 映射方向：`S`=允许（主按钮）、`Esc`=拒绝

按钮 DOM 顺序为 `[Reject, Allow]`，但快捷键语义按"用户视角的肯定动作"：`Cmd+S` → **Allow**（primary，`buttons[last]`）、`Cmd+Escape` → **Reject**（`buttons[0]`）。角标 `S` 标在允许按钮、`Esc` 标在拒绝按钮，与点击目标同源。

理由：`S` 作为"确认/提交"与 ask 弹窗底部提交按钮的 `Cmd+S` 一致；`Esc` 作为"取消/拒绝"与卡片内裸 `Esc`=拒绝、DSH 全局取消心智一致。

### D3 — `approvalButtons()` 谓词：一个函数定"卡片是否打开 + 点击目标"

与 `askPopupTargets()`/`submitPrimaryButton()` 同构，被三处共用（registry resolve、desktop 捕获监听、覆盖层 `findTargets`），使"卡片是否打开"判定与点击目标三处一致。

```js
const APPROVAL_SELECTOR = '[data-approval-key]';
function approvalButtons() {
  const root = document.querySelector(APPROVAL_SELECTOR);
  if (!root) return null;
  const body = root.querySelector('[data-approval-scroll]');
  const card = body ? body.parentElement : null;           // .card（哈希类，不按类选）
  const actionRow = card ? card.lastElementChild : null;    // .actionRow（恒为末子）
  if (!actionRow) return null;
  const buttons = Array.from(actionRow.querySelectorAll('button'));
  if (buttons.length < 2) return null;
  return { reject: buttons[0], allow: buttons[buttons.length - 1] };
}
```

定位依据（已从 ApprovalCard.tsx 源码验证）：`.card` 由 `body.parentElement` 取（body 有稳定属性 `data-approval-scroll`）；`.actionRow` 是 `.card` 末子；`.actionRow` 内只有 `<input type=checkbox>`（非 button）与两个 `button` → `querySelectorAll('button')` 恰为 `[Reject, Allow]`。细节按钮在 `.body` 内 → 不会混入。`button.disabled` 在点击时检查（角标仍标 disabled 按钮，同 ask 弹窗 `submitPrimaryButton` 先例）。

### D4 — 优先级链：ask-submit 弹窗→审批允许；approval-reject 仅审批；session-N 不变

`keyboard.ask-submit` resolve 与 desktop 捕获监听 `KeyS` 分支共用同一条链：

```
if (clickSubmitPrimary()) return handled     // ask 弹窗开 → 提交（既有）
if (clickApprovalButton('allow')) return handled  // 审批卡片开 → 允许（新）
return blocked                                // 均未开 → 既有行为（blocked）
```

`keyboard.approval-reject` resolve 与 desktop 捕获监听 `Escape` 分支：

```
if (clickApprovalButton('reject')) return handled  // 审批卡片开 → 拒绝（新）
return blocked                                     // 卡片未开/不可用 → 无操作
```

- ask 弹窗与审批卡片经同一 `conversation.composer` slot 互斥渲染，DOM 不会同时出现两者 → 链序无歧义。
- `session-1..9` resolve **完全不变**（数字键卡片打开时仍切会话，不再被接管）。
- 卡片打开但 `approvalButtons()` 返回 null（异常 DOM）或按钮 `disabled` → 返回 blocked（不回落为其它动作；`Cmd+S`/`Cmd+Escape` 在卡片上下文里是"确认/拒绝"语义，回落会做错事）。

### D5 — 角标与点击目标同源

覆盖层 `findTargets()` 在 ask 弹窗分支后加审批分支：

```
popup → 选项角标 + 提交 'S'（既有）
approval = approvalButtons();       // 卡片开 → 允许/拒绝角标（新）
if (approval) { push(allow,'S'); push(reject,'Esc'); return }
composer 'I' + 会话 1..9 + 内建（既有）
```

角标 `S`/`Esc` 用默认键标（`Cmd+S` 提交在 ask 弹窗已标 `S`，审批允许沿用；`Esc` 用键名 `Esc`）。已知局限：若用户把 `keyboard.ask-submit`/`keyboard.approval-reject` 重绑到其它键，角标仍显 `S`/`Esc`（动作经重绑和弦仍生效，仅角标标签与实际键不一致）——与 ask 弹窗选项角标同款既有局限，未在本 change 扩大（见 R1）。

### D6 — 点击与角标隐藏

`clickApprovalButton('allow'|'reject')`：取 `approvalButtons()` 对应按钮，`disabled` 或缺失返回 false；否则 `button.click()` 复用 DSH 自身处理，成功后调模块级 `requestHide()` 确定性隐藏角标（同 `openSessionAt`/`pick` 先例——desktop 上 Cmd+数字 keyup 被桥吞，靠此隐藏）。

### D7 — 元数据

`package.json` version 1.2.0→1.3.0、description 提及审批快捷键；`CHANGELOG.md` 顶部 v1.3.0；`README.md` 命令表加"审批面板：Cmd+S 允许 / Cmd+Escape 拒绝"与运行时说明；`locale/{en,zh}.json` 相应描述（含新命令 `keyboard.approval-reject`）。`cordis.patch.yml`、`icon.svg`、`index.js` 不变。

## Risks / Trade-offs

- **[`Cmd+S` 在卡片打开时接管为"允许"（不再仅对弹窗提交）]** → 有意的语义扩展，与 ask 弹窗底部提交一致；弹窗未开且卡片未开时行为不变（blocked）；弹窗开时仍优先提交。已在 proposal 明示，用户可否决。
- **[`Cmd+Escape` 在卡片未开时为无操作]** → 新命令仅作用于审批卡片；其它时刻 blocked（该和弦此前未被 DSH 使用，被命令消费无副作用）。零回归。
- **[角标标签在 `ask-submit`/`approval-reject` 被重绑后失真]** → 与 ask 弹窗选项角标同款既有局限，未扩大；动作仍经重绑和弦生效。R1 记录，不阻塞。
- **[DOM 结构脆弱性]**（`.actionRow`=`.card` 末子、按钮序 `[Reject,Allow]`）→ 以稳定属性 `data-approval-key`/`data-approval-scroll` 定位，`querySelectorAll('button')` 按序取，已从源码验证；若 DSH 改结构，谓词返回 null → 审批分支返回 blocked（不误动作），卡片内裸 Enter/Esc 焦点层仍可用，安全降级。
- **[无测试框架]** → 语法门 `node --check client.js`、契约门 `openspec validate`、扩展本地 scratch smoke harness（`.atomcode/smoke.cjs`，gitignored）作行为验证；无 shipped 测试面（既有状态，未扩大）。

## Migration Plan

- 无数据迁移。替换 `client.js` 后重载插件即生效；失败时回退上一版本 `client.js` 即可（纯前端 bundle，无持久状态）。
- 步骤：改 `client.js` → `node --check client.js` → 扩展/跑 `.atomcode/smoke.cjs` → 手动验证（DSH 内审批面板按 Cmd+S/Cmd+Escape、看角标、卡片关时会话切换与提交回归）。

## Scenario→Test 覆盖账本

| Requirement | Scenario | 测试文件路径 | 测试名 | 实现 task | 状态 |
|---|---|---|---|---|---|
| 审批卡片打开时 Cmd+S MUST 点击允许按钮（复用 ask-submit） | 审批卡片打开时 Cmd+S 点击允许按钮 | .atomcode/smoke.cjs | askSubmitClicksAllow | 1.1 / 1.2 | 🟢 |
| 审批卡片打开时 Cmd+S MUST 点击允许按钮（复用 ask-submit） | 卡片打开但允许按钮 disabled 时不动作 | .atomcode/smoke.cjs | askSubmitDisabledBlocked | 1.2 | 🟢 |
| 审批卡片打开时 Cmd+S MUST 点击允许按钮（复用 ask-submit） | ask 弹窗优先于审批卡片 | .atomcode/smoke.cjs | askPopupWinsOverApproval | 1.2 | 🟢 |
| 审批卡片打开时 Cmd+S MUST 点击允许按钮（复用 ask-submit） | 弹窗与卡片均未开时行为不变 | .atomcode/smoke.cjs | noPopupNoApprovalBlocked | 1.2 | 🟢 |
| 审批卡片打开时 Cmd+Escape MUST 点击拒绝按钮（新命令） | 卡片打开时 Cmd+Escape 点击拒绝按钮 | .atomcode/smoke.cjs | approvalRejectClicksReject | 1.1 / 1.2b | 🟢 |
| 审批卡片打开时 Cmd+Escape MUST 点击拒绝按钮（新命令） | 卡片未开时 Cmd+Escape 无操作 | .atomcode/smoke.cjs | approvalRejectNoCardBlocked | 1.2b | 🟢 |
| 审批卡片打开时 Cmd+Escape MUST 点击拒绝按钮（新命令） | 卡片打开但拒绝按钮 disabled 时不动作 | .atomcode/smoke.cjs | approvalRejectDisabledBlocked | 1.2b | 🟢 |
| 审批分支 MUST 在会话切换之外、ask 弹窗之后 | 审批分支与会话切换互不干扰 | .atomcode/smoke.cjs | sessionKeysUnaffected | 1.2 | 🟢 |
| 审批分支 MUST 在会话切换之外、ask 弹窗之后 | web 与 desktop 行为一致 | .atomcode/smoke.cjs | approvalConsistentAcrossRuntimes | 1.2 / 1.2b | 🟢 |
| Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作 | 卡片打开时 Cmd+S 点击允许按钮 | .atomcode/smoke.cjs | captureKeySClicksAllow | 1.1 / 1.3 | 🟢 |
| Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作 | 卡片打开时 Cmd+Escape 点击拒绝按钮 | .atomcode/smoke.cjs | captureEscapeClicksReject | 1.3 | 🟢 |
| Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作 | 卡片打开但按钮 disabled 时不动作 | .atomcode/smoke.cjs | captureDisabledNoAction | 1.3 | 🟢 |
| Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作 | 卡片未开时行为与改动前一致 | .atomcode/smoke.cjs | captureNoApprovalUnchanged | 1.3 | 🟢 |
| Desktop 捕获监听 MUST 在审批卡片打开时执行 Cmd+S/Cmd+Escape 动作 | IME 组合中跳过 | .atomcode/smoke.cjs | captureImeSkips | 1.3 | 🟢 |
| 审批卡片打开时提示角标 MUST 标注允许/拒绝按钮 | 卡片打开时角标标注允许/拒绝按钮 | .atomcode/smoke.cjs | badgesOnApprovalButtons | 1.4 | 🟢 |
| 审批卡片打开时提示角标 MUST 标注允许/拒绝按钮 | 卡片未开时角标标注会话与输入框 | .atomcode/smoke.cjs | badgesFallbackToSessions | 1.4 | 🟢 |
| 审批卡片打开时提示角标 MUST 标注允许/拒绝按钮 | 角标与点击动作使用同一目标 | .atomcode/smoke.cjs | badgeTargetsSharePredicate | 1.1 / 1.4 | 🟢 |

> 说明：`.atomcode/smoke.cjs` 是本地 scratch 验证 harness（gitignored、非 shipped 测试面），但**可执行**——它 stub DOM 并断言解析行为，故本账本强制成立。
>
> 状态列已在 td-apply 完成后回填：17 行全部 🟢（对应断言函数均已实现，`.atomcode/smoke.cjs` exit 0）。
> reviewed-by: subagent（账本审计隔离，见 `reviews/20261224-172600-closing.md`；6.1 审计结论：Layer 1 存在性 PASS 17/17、Layer 2 断言强度在加固后全通过、Layer 3 三向闭合 PASS 17/17 无孤儿）。

## Open Questions

无。键位取舍（D1）、映射（D2）、谓词结构（D3）均已在设计内定案，不留可延后决策。
