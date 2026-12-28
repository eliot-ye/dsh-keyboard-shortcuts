# Tasks — 2026-12-24-approval-panel-shortcuts

> 关键链：1.1 → 1.2 → 1.2b → 1.3 → 1.4 → 2.1 → 2.2（串行，无并行分支——单文件 bundle，写入 scope 为 `client.js` 单路径，无分系统并行）。
> project buffer：关键链估时 ≈ 5h × 20%（tier-small，表 1 critical-buffer 行）≈ 1.0h，置于 2.2 之后，不可压缩。

## 1. 实施

- [x] 1.1 在 client.js 新增审批卡片定位谓词与点击助手：`APPROVAL_SELECTOR = '[data-approval-key]'` 常量、`approvalButtons()`（以 `[data-approval-scroll]` 的 `parentElement` 取 `.card`、取其末子 `.actionRow`、`querySelectorAll('button')` 得 `[Reject, Allow]`、`buttons.length < 2` 返回 null）、`clickApprovalButton('allow'|'reject')`（`disabled`/缺失返回 false，否则 `.click()` 并调 `requestHide()`）
  - 文件：client.js
  - 风险：medium
  - 验证：`node --check client.js` 通过 + `.atomcode/smoke.cjs` 新增断言（stub 审批 DOM，断言 `approvalButtons()` 定位 `[Reject, Allow]` 与 disabled 处理）
  - 覆盖 scenario：审批卡片打开时 Cmd+S 点击允许按钮 / 卡片打开时 Cmd+Escape 点击拒绝按钮 / 角标与点击动作使用同一目标
  - 分系统影响：shortcut-core、desktop-executor-hints
  - 依赖：无
  - 估时：1h
- [x] 1.2 扩展 `keyboard.ask-submit` 的 resolve 加入审批允许分支：ask 弹窗（既有 `clickSubmitPrimary`）→ 审批卡片（`clickApprovalButton('allow')`，点击失败返回 `{status:'blocked', reason}`）→ 既有行为（blocked）
  - 文件：client.js
  - 风险：medium
  - 验证：`node --check client.js` 通过 + `.atomcode/smoke.cjs` 新增断言（卡片开→Cmd+S 调 `clickApprovalButton('allow')`、disabled→blocked、弹窗优先→提交、弹窗与卡片均未开→blocked、`session-1` 仍切会话）
  - 覆盖 scenario：审批卡片打开时 Cmd+S 点击允许按钮 / 卡片打开但允许按钮 disabled 时不动作 / ask 弹窗优先于审批卡片 / 弹窗与卡片均未开时行为不变 / 审批分支与会话切换互不干扰 / web 与 desktop 行为一致
  - 分系统影响：shortcut-core
  - 依赖：1.1
  - 估时：0.5h
- [x] 1.2b 新增 `keyboard.approval-reject` 命令：`id`/`label`/`aliases`/`defaults: defaultsFor('Escape')`/`regions:['page','editable']`/`modals:['sidebar']`，`resolve` 调 `clickApprovalButton('reject')`，点击失败返回 `{status:'blocked', reason:'没有可拒绝的审批 / no approval to reject'}`
  - 文件：client.js
  - 风险：medium
  - 验证：`node --check client.js` 通过 + `.atomcode/smoke.cjs` 新增断言（卡片开→Cmd+Escape 调 `clickApprovalButton('reject')`、卡片未开→blocked 无操作、disabled→blocked）
  - 覆盖 scenario：卡片打开时 Cmd+Escape 点击拒绝按钮 / 卡片未开时 Cmd+Escape 无操作 / 卡片打开但拒绝按钮 disabled 时不动作
  - 分系统影响：shortcut-core
  - 依赖：1.1
  - 估时：0.5h
- [x] 1.3 扩展 desktop 捕获监听 `KeyS`/`Escape` 分支加入审批分支：`KeyS` 且 `gestureMatches` 且非 IME 时，ask 弹窗（既有 `clickSubmitPrimary`）→ 审批卡片（`clickApprovalButton('allow')`）；`Escape` 且 `gestureMatches` 且非 IME 时 → 审批卡片（`clickApprovalButton('reject')`），成功时 `preventDefault`+`stopPropagation`
  - 文件：client.js
  - 风险：medium
  - 验证：`node --check client.js` 通过 + `.atomcode/smoke.cjs` 新增断言（捕获监听收到 `KeyS`/`Escape`、卡片开→点击、卡片开但 disabled→不动作、卡片关→行为与改动前一致、IME→跳过）
  - 覆盖 scenario：卡片打开时 Cmd+S 点击允许按钮 / 卡片打开时 Cmd+Escape 点击拒绝按钮 / 卡片打开但按钮 disabled 时不动作 / 卡片未开时行为与改动前一致 / IME 组合中跳过
  - 分系统影响：desktop-executor-hints
  - 依赖：1.1
  - 估时：0.5h
- [x] 1.4 扩展覆盖层 `findTargets()` 加审批角标分支：ask 弹窗（既有）→ 审批卡片（`approvalButtons`，`push(allow,'S')`/`push(reject,'Esc')`，命中即 return）→ 输入框/会话/内建（既有）
  - 文件：client.js
  - 风险：medium
  - 验证：`node --check client.js` 通过 + `.atomcode/smoke.cjs` 新增断言（卡片开→角标目标为允许/拒绝按钮且标 `S`/`Esc`、卡片关→既有目标）
  - 覆盖 scenario：卡片打开时角标标注允许/拒绝按钮 / 卡片未开时角标标注会话与输入框 / 角标与点击动作使用同一目标
  - 分系统影响：desktop-executor-hints
  - 依赖：1.1
  - 估时：1h

## 2. 元数据与验证

- [x] 2.1 更新元数据：README.md（命令表加"审批面板：Cmd+S 允许 / Cmd+Escape 拒绝"+运行时说明）、locale/en.json + locale/zh.json（描述，含新命令 `keyboard.approval-reject`）、CHANGELOG.md（v1.3.0 条目）、package.json（version 1.2.0→1.3.0 + description 提及审批快捷键）
  - 文件：README.md、locale/en.json、locale/zh.json、CHANGELOG.md、package.json
  - 风险：low
  - 验证：`openspec validate --type change` 通过 + grep 断言（CHANGELOG 含 `1.3.0`、package.json version `1.3.0`、locale 描述含"审批"/"approval"）
  - 覆盖 scenario：N/A — 纯文档/版本元数据改动，无 spec scenario 承载（行为变更已在 1.1–1.4 覆盖）
  - 分系统影响：bundle-manifest
  - 依赖：1.4
  - 估时：0.5h
- [x] 2.2 运行完整验证门并确认全绿：`node --check client.js`、`openspec validate "2026-12-24-approval-panel-shortcuts" --type change`、`.atomcode/smoke.cjs`（扩展后），三者 exit code 0
  - 文件：client.js、openspec/changes/2026-12-24-approval-panel-shortcuts/**
  - 风险：medium
  - 验证：三条命令 exit code 均为 0（`node --check client.js && openspec validate --type change && node .atomcode/smoke.cjs`）
  - 覆盖 scenario：N/A — 集成验证门（跨 1.1–1.4 实现的系统级验证，非单场景承载）
  - 分系统影响：shortcut-core、desktop-executor-hints、bundle-manifest
  - 依赖：2.1
  - 估时：0.5h

## 验证证据（apply 完成后补记）

| 任务 | 证据 |
| --- | --- |
| 1.1 | `client.js` L93-94 常量、L323-346 `approvalButtons()`/`clickApprovalButton()`；`node --check client.js` exit 0；smoke 断言 `askSubmitClicksAllow` / `askSubmitDisabledBlocked` / `captureKeySClicksAllow` / `captureDisabledNoAction` 全绿 |
| 1.2 | `client.js` L740-748 ask-submit resolve 三段链（popup → approval allow → blocked）；smoke `askPopupWinsOverApproval` / `noPopupNoApprovalBlocked` / `sessionKeysUnaffected` 全绿 |
| 1.2b | `client.js` L751-776 `keyboard.approval-reject` 命令（`defaultsFor('Escape')`，aliases，regions/modals）；smoke `approvalRejectClicksReject` / `approvalRejectNoCardBlocked` / `approvalRejectDisabledBlocked` 全绿 |
| 1.3 | `client.js` L833-849 捕获监听 `KeyS`/`Escape` 分支；smoke `captureEscapeClicksReject` / `captureNoApprovalUnchanged` / `captureImeSkips` 全绿 |
| 1.4 | `client.js` L602-616 `findTargets()` 审批角标分支；smoke `badgesOnApprovalButtons`（labels `Esc,S`）/ `badgeTargetsSharePredicate`（`S` 目标 rect === allow.rect）/ `badgesFallbackToSessions` 全绿 |
| 2.1 | `openspec validate --changes` 1 passed；CHANGELOG 含 `1.3.0` ×3；package.json `"version": "1.3.0"`；locale zh 含「审批」、en 含 `approval`；README 含 `approval-reject` ×3 |
| 2.2 | `node --check client.js` exit 0；`openspec validate --changes` Totals: 1 passed, 0 failed；`node .atomcode/smoke.cjs` 输出 `desktop [approval] OK` + `browser [approval] OK` + `SMOKE OK`，exit 0 |

> 注：openspec CLI 1.12.0 不接受 `--type change`（报 "Nothing to validate"），等价且正确的命令为 `openspec validate --changes`，已用于 2.1/2.2 证据。

## 完成判定证据（td-apply 步骤 6，6.1–6.5）

- [x] **6.1 change-level 验证**：`node --check client.js` exit 0；`openspec validate --changes` Totals 1 passed, 0 failed；`node .atomcode/smoke.cjs` exit 0（desktop [approval] OK + browser [approval] OK + SMOKE OK）。
  - 验证面命中声明：交付物为交互/逻辑面（DOM 交互 JS 模块 + 元数据）。证据模态为 stub-DOM harness（逻辑面命中：`findTargets` 目标选择 + 标签 + 点击谓词）+ `node --check` + openspec validate。**渲染面（真实 DSH 窗口内角标 DOM 绘制）与端到端往返面未在本环境验证**——本环境无运行中的 DSH 应用可驱动，属降级标注；角标渲染复用 DSH 既有 `ShortcutHints` 组件（未改动），本 change 只改其目标选择逻辑。手动在运行 DSH 实例验证为剩余步骤。
  - 账本审计隔离：`reviewed-by: subagent`（design.md §账本 说明行；结论 Layer 1 存在性 PASS 17/17、Layer 2 断言强度加固后全通过、Layer 3 三向闭合 PASS 17/17 无孤儿）。
  - 账本状态：17/17 🟢。
- [x] **6.2 系统级验证（跨分系统边界，tier-small 冒烟级）**：对照 proposal 影响评估受影响分系统逐条验证——
  - `shortcut-core`：ask-submit 三段链（popup→approval allow→blocked）+ 新命令 approval-reject + 会话切换不变。证据：`askPopupWinsOverApproval`/`askSubmitClicksAllow`/`askSubmitDisabledBlocked`/`noPopupNoApprovalBlocked`/`approvalRejectClicksReject`/`approvalRejectNoCardBlocked`/`approvalRejectDisabledBlocked`/`sessionKeysUnaffected`（含正半部：会话行被点击、卡片未动）。
  - `desktop-executor-hints`：捕获监听 KeyS/Escape + 覆盖层角标。证据：`captureKeySClicksAllow`（含 _prevented/_stopped）、`captureEscapeClicksReject`（同）、`captureDisabledNoAction`、`captureNoApprovalUnchanged`、`captureImeSkips`、`badgesOnApprovalButtons`、`badgesFallbackToSessions`（含正半部 `1,2,I,K,N`）、`badgeTargetsSharePredicate`。
  - `bundle-manifest`：元数据仅版本/描述。证据：package.json 1.3.0 + description、locale en+zh、CHANGELOG、README 命令表，grep 全过。
  - 跨分系统整合（同一 `approvalButtons()` 谓词被 resolve、捕获监听、覆盖层三方共用，防漂移）：`badgeTargetsSharePredicate`（S→allow rect、Esc→reject rect 恒等）+ resolve/捕获点击同一按钮。
  - 零回归：无弹窗无卡片时 ask-submit→blocked、捕获无 preventDefault、会话/聚焦/IME 门未动。
- [x] **6.3 change 级收尾 code review**：报告 `openspec/changes/2026-12-24-approval-panel-shortcuts/reviews/20261224-172600-closing.md`，含 `Verdict: APPROVED_WITH_CHANGES` + `reviewed-by: subagent` 锚点行。结论：**0 critical**；6 warning + 5 nit 在 review 后全部处理（见报告「Follow-up after review」节），加固后重跑全绿。review 深度按最高任务风险（medium）。
- [x] **6.4 current-change audit**：tier-small → 表 3 `current-change scope: 不要求`，不触发。
- [x] **6.5 完成 checklist**：6.1–6.4 证据如上；账本 17/17 🟢；review 报告存在且含双锚点行。
