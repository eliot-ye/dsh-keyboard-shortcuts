# Keyboard shortcuts

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![npm version](https://img.shields.io/npm/v/dsh-keyboard-shortcuts.svg)](https://www.npmjs.com/package/dsh-keyboard-shortcuts)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](./package.json)

Global keyboard shortcuts for DeepSeek Harness (DSH): jump to a sidebar session,
focus the message composer, and confirm the ask popup or the approval panel from
the keyboard, with a numbered hint badge shown while the shortcut modifier is
held.

This bundle registers **real commands** in DSH's own shortcut registry
(`ctx.shortcuts`), so the bindings appear in DSH's shortcut reference UI, take
part in conflict detection, and can be reassigned from DSH's settings.

## Commands

| Command | Desktop (macOS/Windows/Linux) | Web (macOS/Windows) |
| --- | --- | --- |
| `keyboard.session-1` .. `keyboard.session-9` | `Cmd/Ctrl` + `1`..`9` | `Cmd/Ctrl` + `Alt` + `1`..`9` |
| `keyboard.focus-composer` | `Cmd/Ctrl` + `I` | `Cmd/Ctrl` + `Alt` + `I` |
| `keyboard.approval-reject` | `Cmd/Ctrl` + `D` | `Cmd/Ctrl` + `Alt` + `D` |

- **Session switching** opens the Nth sidebar session in the order DSH displays
  them (its grouping / recency / pin filter applied), by clicking the row — so it
  reuses the sidebar's own open logic, including any workspace switch. Only
  visible rows are numbered, so the badges always match what you see.
- **Focus composer** moves focus into the message composer. If focus is already
  inside it, the shortcut passes through.
- While the modifier is held, a semi-transparent numbered badge is drawn on each
  target (`I` for the composer, `1`..`9` for the first nine visible sessions) and
  hidden on release.
- The same overlay also badges **DSH's own built-in shortcuts** — `N` (new session),
  `K` (session search) and `O` (add workspace) — so holding the modifier shows
  every chord at once. Those targets are located via the `aria-keyshortcuts`
  attribute DSH injects on the actual button, so they stay correct across DSH
  versions and locales; a built-in whose button is absent or hidden is simply
  skipped. The badges are drawn only when no ask popup is open.

## Ask popup shortcuts

When the ask popup (`ask_user_question`) is open, additional shortcuts work so
the whole dialog can be answered from the keyboard:

| Action | Desktop (macOS/Windows/Linux) | Web (macOS/Windows) |
| --- | --- | --- |
| Select option N (single choice) | `Cmd/Ctrl` + `1`..`9` | `Cmd/Ctrl` + `Alt` + `1`..`9` |
| Submit / advance | `Cmd/Ctrl` + `S` | `Cmd/Ctrl` + `Alt` + `S` |
| Move highlight to next / previous option | `↓` / `↑` | `↓` / `↑` |
| Select / deselect the highlighted option | `Space` | `Space` |

- **Select option** picks the Nth visible option (single-choice questions set it;
  multi-choice toggles are done with `Space`). Only visible, enabled options are
  numbered, matching what you see.
- **Submit** clicks the popup's primary (submit) button to send the answers and
  advance. It stays on the submit button even while it is disabled (nothing
  answered yet), and only acts when it is enabled. When the ask popup is closed
  but the **approval panel** is open (they share the composer seat and never
  co-render), the same `Cmd/Ctrl`+`S` confirms the approval by clicking its
  primary **Allow** button.
- **Arrow navigation** moves focus between the visible options (pure focus
  movement, never changes the selection). From the first option `↑` (or the last
  option `↓`) focus moves back into the popup's text input — which remains a
  typing target, never a departure point, so the arrows inside the input still
  move the caret and `Space` still types a space.
- **Space** selects the focused option: a single-choice radio is selected, a
  multi-choice checkbox is toggled on/off. If the focus is not on an option,
  `Space` is left to the browser.
- A three-level guard keeps these keys from hijacking typing: the popup must be
  open, the focus must not be in the text input, and no IME composition may be in
  progress. Otherwise the keys pass through untouched.
- The popup's own `Enter` behavior is unchanged (it submits), so arrow navigation
  and `Space` selection never conflict with it.

## Approval panel shortcuts

When the permission review / approval panel (`conversation.approval.card`) is
open, global shortcuts act on its two buttons, so the card can be answered
without moving the mouse:

| Action | Desktop (macOS/Windows/Linux) | Web (macOS/Windows) |
| --- | --- | --- |
| Allow (primary button) | `Cmd/Ctrl` + `S` | `Cmd/Ctrl` + `Alt` + `S` |
| Reject (outline button) | `Cmd/Ctrl` + `D` | `Cmd/Ctrl` + `Alt` + `D` |

- **Allow** reuses the ask-popup `Cmd/Ctrl`+`S` chord (see above): with the
  popup closed and the approval card open, `S` clicks the card's primary **Allow**
  button, reusing DSH's own button handling (allow-once / allow).
- **Reject** is the new `keyboard.approval-reject` command, bound to
  `Cmd/Ctrl`+`D` (`Cmd/Ctrl`+`Alt`+`D` on web); it clicks the card's outline
  **Reject** button. It only acts while an approval card is open — otherwise it is
  a no-op.
- While the modifier is held, the hint overlay draws `S` on Allow and `D` on
  Reject (instead of the composer/session badges).
- DSH's own focus-scoped shortcuts stay as they are: inside the card, bare
  `Enter` allows and bare `Escape` rejects. The global chords here complement
  them — they work regardless of where focus is, and use the primary modifier so
  they never collide with typing or DSH's focus-scoped keys.
- The approval card and the ask popup never co-render (one composer seat), so
  the ask-popup shortcuts take precedence when the popup is open.

## Runtime notes

DSH dispatches shortcuts differently per runtime, so the bundle uses two
cooperating mechanisms:

- **Web**: the registry's DOM adapter dispatches, so commands registered via
  `ctx.shortcuts` fire directly.
- **Desktop (macOS/Windows)**: that adapter is created with `native = true` and
  returns before `shortcuts.dispatch`, so a bound chord only fires if the native
  preload bridge forwards it. The action is therefore executed by a thin
  capture-phase DOM listener (letters) and by the registered command's `resolve`
  (digits, which the native bridge intercepts before they reach the page).

On Desktop the primary modifier alone is used (`Cmd` on macOS / `Ctrl` on
Windows+Linux), matching DSH's own built-in chords and because `Cmd`+key's keydown
dispatches normally (unlike `Alt`+digit, which is a dead key on macOS and never
reaches the page as a plain chord). On Web `primary+Alt` is used because a bare
primary is reserved there. `web:linux` is intentionally omitted: its allow-list
admits only Slash/Comma/Period, so a `primary+Alt` default would make
registration throw.

`Cmd/Ctrl`+`D` is used because `Cmd`+`Esc` is unusable: DSH reserves `Escape` as a
default on `desktop:linux`, and `register` validates every profile before
committing, so that one reserved profile made the whole command silently fail to
register on all platforms; `Cmd`+`Esc` additionally does not dispatch on macOS
desktop. `KeyD` is reserved on no profile, has no DSH menu accelerator, and the
two-key primary chord dispatches normally — the same Desktop path the other
primary chords use.

Known cross-platform gap: the primary-only pattern is verified on macOS only (the
same as `session-N` / `focus-composer`, which is not new to this change). If
`Ctrl`+`D` proves unreliable on Windows/Linux (e.g. a desktop environment or
terminal grabs it), rebind Reject to another primary chord.

## Install

This is a local DSH bundle. From Plugin Manager, install it as a bundle pointing
at this directory (DSH links the checkout), or place it under your profile's
`node_modules`. It is enabled like any other bundle; the web client loads
immediately on page load (`dsh.client.immediately`).

## Development

This bundle is plain JavaScript (`"type": "module"`) — there is no build step,
no TypeScript, and no test suite, so `package.json` has no `scripts` section.
To try it out, install it as a local bundle (see **Install**) and reload the DSH
web client; `client.js` runs immediately on page load.

Releasing is done via npm Trusted Publishing — bump the version, push the tag,
and publish a GitHub Release. Full steps: [`.github/workflows/README.md`](.github/workflows/README.md).

Per-subsystem design details live in [`openspec/specs/`](openspec/specs/). If you
rename the package, note that the `factory` id in `client.js` and the plugin row
`name` in `cordis.patch.yml` must both equal the package name
(`dsh-keyboard-shortcuts`) — DSH resolves the client factory by that id.

## License

[MIT](./LICENSE) © Eliot. Issues and pull requests are welcome at the
[repository](https://github.com/eliot-ye/dsh-keyboard-shortcuts).
