# Changelog

All notable changes to this bundle are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Changelog entries are written by hand; the release flow itself is documented in
[`​.github/workflows/README.md`](./.github/workflows/README.md).

## [1.2.0] - 2026-12-15

### Added

- Hint badges for DSH's own built-in shortcuts: while the shortcut modifier is
  held, the overlay now also badges `N` (new session), `K` (session search) and
  `O` (add workspace). Each target is located via the `aria-keyshortcuts`
  attribute DSH injects on the actual control, so it stays correct across DSH
  versions and locales; a built-in whose button is absent or hidden is skipped.
  The badges are drawn only when no ask popup is open.

### Changed

- Desktop shortcuts now use the primary modifier alone (`Cmd` on macOS / `Ctrl`
  on Windows+Linux) instead of `Alt`, for both the bundle's own commands and the
  ask-popup actions. `Alt`+key is a dead key on macOS and its keydown never
  reaches the page reliably, so the old desktop chords could not fire; the
  primary chord dispatches normally and matches DSH's own built-ins. Web is
  unchanged (`Cmd/Ctrl` + `Alt`), because a bare primary is reserved there.

### Fixed

- `Cmd+I` (desktop) now focuses the message composer again, and the hint badges
  hide as soon as the chord completes. The desktop keyboard bridge intercepts a
  bound primary chord *before* it reaches the renderer DOM and dispatches it to
  the registered command's `resolve`, so `focus-composer` must run there (it
  previously returned `pass` and the capture listener never saw the keydown —
  a leftover of the old `Alt`+key path, which is a dead key the bridge skips).
  It now also calls `requestHide()` after focusing, matching the digit/`S`
  actions, so the badges do not linger on the swallowed keyup.

## [1.0.0] - 2026-11-16

### Added

- Global keyboard shortcuts for DeepSeek Harness (DSH):
  - `keyboard.session-1` .. `keyboard.session-9` — jump to the Nth visible
    sidebar session.
  - `keyboard.focus-composer` — focus the message composer.
- Commands are registered in DSH's own shortcut registry (`ctx.shortcuts`), so
  they appear in the shortcut reference UI, take part in conflict detection, and
  can be reassigned from DSH's settings.
- Numbered hint badges drawn over each target while the shortcut modifier is
  held, hidden on release / chord completion / window blur.
- Dual execution paths so the shortcuts fire reliably on both runtimes: the
  registry on Web, and a capture-phase DOM listener plus the command `resolve`
  on Desktop.
- Web client (`client.js`) is injected immediately on page load.

## [1.1.1] - 2026-12-02

### Fixed

- Ask-popup digit selection was hardcoded to options 1..3, so `Alt` + `4`..`9`
  did nothing even when the question had more options. Digits 1..9 now all select
  the matching visible option (both the registry `resolve` path and the Desktop
  capture listener), matching the hint badges, which already numbered 1..N.
  Falls back to session switching when the popup is closed / has no option.

## [1.1.0] - 2026-11-19

### Added

- Ask popup (`ask_user_question`) shortcuts, so the dialog can be answered from
  the keyboard:
  - `keyboard.ask-submit` — submit / advance the open ask popup (`Alt` + `S`).
  - `Alt` + `1`..`3` — select the Nth visible option of the open popup.
  - `↓` / `↑` — move the highlight between the popup's visible options (and back
    into its text input from the ends), without changing the selection.
  - `Space` — select the highlighted option (single choice) or toggle it (multi
    choice).
  - A three-level guard (popup open, focus outside the text input, no IME
    composition) keeps these keys from hijacking typing.

### Changed

- Documentation: corrected the CI/release notes, which described `npm run
  typecheck` and `npm test` steps that do not exist (the bundle is plain JS with
  no `scripts` section, `tsconfig.json`, or test suite). Added this changelog.

[Unreleased]: https://github.com/eliot-ye/dsh-keyboard-shortcuts/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/eliot-ye/dsh-keyboard-shortcuts/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/eliot-ye/dsh-keyboard-shortcuts/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/eliot-ye/dsh-keyboard-shortcuts/releases/tag/v1.1.0
[1.0.0]: https://github.com/eliot-ye/dsh-keyboard-shortcuts/releases/tag/v1.0.0
