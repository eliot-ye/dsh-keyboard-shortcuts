/**
 * Global UI keyboard shortcuts for DSH.
 *
 * Two cooperating mechanisms, because DSH dispatches the shortcut registry
 * differently per runtime:
 *
 *  - Web: the registry's DOM adapter dispatches (`installKeyboard` runs with
 *    `native = false`), so commands registered via `ctx.shortcuts` fire directly.
 *  - Desktop (macOS/Windows): that same adapter is created with `native = true`
 *    and returns *before* `shortcuts.dispatch` (`if (native) return;`). Instead
 *    the native keyboard bridge intercepts ANY registered *bound* chord at the
 *    `before-input-event` level, calls `preventDefault()` (so the keydown AND
 *    keyup never reach the renderer DOM), and forwards it over IPC to
 *    `registry.dispatch` -> the command's `resolve`. A modifier key alone is
 *    returned early and DOES reach the DOM.
 *
 * Therefore on Desktop a bound chord is executed by the command `resolve` (the
 * native bridge's dispatch path), while the capture-phase DOM listener is the
 * fallback for chords the bridge does NOT intercept (a built-in rebound away,
 * or an unbound key): those keydowns reach the DOM and the listener runs the
 * same action. On Web the registry path is the sole executor. Commands are
 * registered on both so they appear in DSH's shortcut reference UI and get
 * conflict detection.
 *
 * Key choice: Desktop uses the primary modifier alone (Cmd on macOS / Ctrl on
 * Windows+Linux) — Cmd+digit's keydown dispatches normally, unlike Alt+digit
 * (a dead key, which the bridge skips via its `composing` early-return and so
 * never intercepts). Web uses primary+Alt, because a bare primary is reserved.
 *
 * Commands
 *   keyboard.session-1 .. keyboard.session-9  open the Nth sidebar session
 *   keyboard.focus-composer                   focus the message composer
 *
 * Session order is read from the rendered rows (`[data-row-key^="session:"]`,
 * document order): exactly the current workspace's unarchived sessions as DSH
 * displays them after its grouping / recency / pin filter.
 *
 * Digit switching / composer focus / ask-submit on Desktop are all driven by
 * the command `resolve`: the native keyboard bridge intercepts a *bound* chord
 * before it reaches the renderer DOM, so Cmd+digit / Cmd+I / Cmd+S never become
 * a DOM keydown there — but the bridge still dispatches them to the registered
 * command, whose resolve does the work. (The capture listener only handles
 * chords that reach the DOM, i.e. ones the bridge did not intercept.)
 *
 * The composer is a Lexical `contenteditable` exposed by `[data-composer-input]`
 * (NOT a textarea). While the shortcut modifier is held, a numbered hint badge
 * is drawn on each target and hidden on release / chord completion.
 */

window.__ModuleLoader__.load({
  id: 'dsh-keyboard-shortcuts',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const PRIMARY_ONLY = ['primary'];
    const PRIMARY_ALT = ['primary', 'alt'];

    const SESSION_ROW_SELECTOR = '[data-row-key^="session:"]';
    const COMPOSER_SELECTOR = '[data-composer-input]';
    const SESSION_PREFIX = 'session:';

    // Ask popup (DSH `ask_user_question`) anchors: the composer-seat card is
    // rooted at `[data-question-key]`, one question is shown at a time, and
    // each option renders as a `[data-option-row]` containing the clickable
    // option `button` (role radio/checkbox) plus a separate expand-description
    // `button`. The option button is located by its ARIA role — its `className`
    // is a CSS-Module hash (not a literal `option`), so we must not select by
    // class. See openspec specs shortcut-core / desktop-executor-hints
    // (ask-popup-digit-select delta).
    const ASK_POPUP_SELECTOR = '[data-question-key]';
    const ASK_OPTION_ROW_SELECTOR = '[data-option-row]';
    const ASK_OPTION_BUTTON_SELECTOR = 'button[role="radio"], button[role="checkbox"]';
    // The submit / next button lives in the popup card's semantic <footer>. The
    // footer and its buttons are CSS-Module hashed (`css.footer` -> `ggehTG_*`),
    // so we must not select by class; but the <footer> tag itself is literal, and
    // among its buttons the primary submit is the LAST one that has text content
    // (the pager prev/next are icon-only). Verified against
    // dsh-client-ui-user-questions built output (see design D2).
    const ASK_FOOTER_SELECTOR = '[data-question-key] footer';

    // Approval card (DSH `conversation.approval.card`) anchors: the composer-seat
    // card is rooted at `[data-approval-key]`; its scroll body carries the stable
    // `[data-approval-scroll]` and is wrapped by `.card`, whose LAST child is the
    // `.actionRow` holding the two action buttons. `.card` / `.actionRow` are
    // CSS-Module hashed, so they are reached structurally (body.parentElement /
    // lastElementChild), never by class. The action row also holds a native
    // `<input type="checkbox">` (not a button) plus `.actions > button`×2 ordered
    // [Reject(outline), Allow(primary)] → buttons[0]=Reject, buttons[last]=Allow.
    // Detail-slot buttons sit inside `.body`, before `.actionRow`, so a scoped
    // `querySelectorAll('button')` never picks them up. Verified against
    // dsh-client-ui-approval built output (see design D3).
    const APPROVAL_SELECTOR = '[data-approval-key]';
    const APPROVAL_SCROLL_SELECTOR = '[data-approval-scroll]';

    /** DSH built-in shortcuts whose targets get a hint badge while the primary
     *  modifier is held (the user's chosen subset). The target element is
     *  located via the `aria-keyshortcuts` attribute DSH injects on the actual
     *  control (value = the command's current binding, e.g. `Meta+N` on macOS),
     *  which is stable and locale-independent. */
    const BUILTIN_BADGES = [
      { id: 'session.new', label: 'N' },
      { id: 'session.search', label: 'K' },
      { id: 'workspace.add', label: 'O' }
    ];

    /** Set by the hint overlay on mount; called by the actions to hide the
     *  badges deterministically. For Cmd+digit the native bridge swallows the
     *  keyup, so "hide on primary release" never fires — hiding right after the
     *  switch action runs is the reliable signal that the chord completed. */
    let requestHide = null;

    /** Per-profile defaults for one physical key. Desktop uses the primary
     *  modifier alone (Cmd on macOS / Ctrl on Windows+Linux) to match DSH's own
     *  desktop built-ins, and because Cmd+digit's keydown dispatches normally
     *  (Alt+digit is a dead key on macOS). Web keeps primary+Alt (bare primary
     *  is reserved there), and `web:linux` is omitted: its allow-list admits
     *  only Slash/Comma/Period, so a primary+Alt default there would make
     *  `register` throw. `omit` drops profiles DSH reserves the key for (e.g.
     *  Escape is a reserved default on `desktop:linux` — `bindingIssue` lists
     *  Escape/Tab/Space/Backspace/Delete/Arrows as reserved for non-macOS/
     *  Windows desktops), so a default that is valid nowhere must not make the
     *  whole command fail `register` on every platform. */
    function defaultsFor(code, omit, modifiers) {
      omit = omit || [];
      // `modifiers` overrides the per-runtime default so a single physical key can
      // carry one binding shape on every profile (used for reject: Cmd+Shift+D).
      // With two modifiers web stays inside its allow-list (>=3 is rejected), so
      // the same shape works on desktop *and* web without the alt dance.
      const mods = (profile) => modifiers || (profile.indexOf('web:') === 0 ? PRIMARY_ALT : PRIMARY_ONLY);
      const profiles = {
        'desktop:macos': { code, modifiers: mods('desktop:macos') },
        'desktop:windows': { code, modifiers: mods('desktop:windows') },
        'desktop:linux': { code, modifiers: mods('desktop:linux') },
        'web:macos': { code, modifiers: mods('web:macos') },
        'web:windows': { code, modifiers: mods('web:windows') }
      };
      for (const key of omit) delete profiles[key];
      return profiles;
    }

    /** Defensive service lookup: never assume a property accessor exists. */
    function getService(ctx, name) {
      try {
        if (typeof ctx.get === 'function') return ctx.get(name);
      } catch (_) {
        /* fall through to property access */
      }
      return ctx[name];
    }

    /** True when running inside the Electron Desktop shell (vs a browser). */
    function isDesktop(ctx) {
      const shortcuts = getService(ctx, 'shortcuts');
      if (shortcuts && typeof shortcuts.runtime === 'string') {
        return shortcuts.runtime === 'desktop';
      }
      // Fallback mirroring the registry's own detectEnvironment().
      try {
        return document.documentElement.dataset.platform !== undefined;
      } catch (_) {
        return false;
      }
    }

    /** True on macOS (the primary modifier is Cmd/Meta there, Ctrl elsewhere).
     *  Mirrors DSH `normalizeBinding`'s `primary → meta/control` expansion. */
    function isMacPlatform(ctx) {
      const shortcuts = getService(ctx, 'shortcuts');
      if (shortcuts && typeof shortcuts.platform === 'string') {
        return /mac|darwin/i.test(shortcuts.platform);
      }
      try {
        return /mac|darwin/i.test(document.documentElement.dataset.platform || navigator.platform || '');
      } catch (_) {
        return false;
      }
    }

    /** True when the DSH primary modifier is held: Cmd/Meta on macOS, Ctrl
     *  elsewhere — the same expansion `primary` uses in the shortcut registry,
     *  so the DOM gesture and the registered binding always agree. */
    function primaryHeld(ctx, event) {
      return isMacPlatform(ctx) ? Boolean(event.metaKey) : Boolean(event.ctrlKey);
    }

    /** True when the released key IS the primary modifier itself (Meta on
     *  macOS / Control elsewhere). Chromium reports a modifier's own flag as
     *  still-true during its keyup, so `primaryHeld` alone would never clear
     *  the overlay on a bare primary press+release — this is the explicit
     *  "the primary key was just released" signal. */
    function isPrimaryKey(ctx, event) {
      return isMacPlatform(ctx) ? event.key === 'Meta' : event.key === 'Control';
    }

    /** The DOM gesture the actions respond to. Desktop: the primary modifier
     *  alone (Cmd on macOS / Ctrl on Windows+Linux) — the same chord DSH's own
     *  desktop built-ins use. Web: primary+Alt, because a bare primary is
     *  reserved there (see isWebBindingAllowed: only Slash/Comma/Backslash admit
     *  a bare primary). Shift never participates in this chord. */
    function gestureMatches(ctx, event) {
      if (!event || event.shiftKey || !primaryHeld(ctx, event)) return false;
      return isDesktop(ctx) ? true : Boolean(event.altKey);
    }

    // --- Actions (shared by the Desktop DOM path and the Web registry path) ---

    /** Ordered session ids exactly as the sidebar displays them. Rows are
     *  filtered to visible ones so the numbering matches the hint badges and the
     *  on-screen order, and so we never grab a hidden row from another /
     *  collapsed workspace (which wouldn't visibly switch). */
    function sessionRowIds() {
      return Array.from(document.querySelectorAll(SESSION_ROW_SELECTOR))
        .filter(isVisible)
        .map((el) => {
          const key = el.getAttribute('data-row-key') || '';
          return key.startsWith(SESSION_PREFIX) ? key.slice(SESSION_PREFIX.length) : '';
        })
        .filter(Boolean);
    }

    function isVisible(el) {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      const style = window.getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    }

    /** True for the modifier keys themselves (Alt/Meta/Ctrl/Shift). */
    function isModifierKey(event) {
      return event.key === 'Alt' || event.key === 'Meta' || event.key === 'Control' || event.key === 'Shift';
    }

    /** Locate the open ask popup's selectable option buttons, or return null.
     *
     * Shared by all three digit execution points (web/desktop registry resolve
     * and the desktop capture listener) and by the hint overlay, so the
     * "is the popup open" decision is made once (design D1) and the numbering
     * always matches the click targets (D2). Returns null when the popup is
     * not open, is locked (submission in flight), or has no selectable option
     * — callers then fall back to session switching.
     *
     * Only visible option rows count (the popup shows one question at a time,
     * so visible rows belong to the current question) — the same trust-the-
     * visible-DOM philosophy as `sessionRowIds`. Selecting an option is a real
     * `.click()` on its button (located by ARIA role), reusing the popup's own
     * `choose` handling (single-select auto-advances, multi-select toggles, last
     * question does not auto-submit) — this plugin never touches selection state
     * directly. */
    function askPopupTargets() {
      if (!document.querySelector(ASK_POPUP_SELECTOR)) return null;
      const buttons = Array.from(document.querySelectorAll(ASK_OPTION_ROW_SELECTOR))
        .filter(isVisible)
        .map((row) => row.querySelector(ASK_OPTION_BUTTON_SELECTOR))
        .filter((button) => button && isVisible(button) && !button.disabled);
      if (buttons.length === 0) return null;
      return {
        buttons,
        /** Click the Nth (0-based) option button. Returns false when the
         *  position is out of range or the click cannot dispatch. */
        pick(index) {
          const button = buttons[index];
          if (!button) return false;
          try {
            button.click();
          } catch (_) {
            return false;
          }
          // The Cmd+digit chord is complete and its keyup is swallowed by the
          // native bridge on desktop, so hide the badges here rather than
          // waiting for a keyup that never arrives (mirrors openSessionAt).
          if (typeof requestHide === 'function') requestHide();
          return true;
        }
      };
    }

    /** Locate the open ask popup's primary submit / next button, or null.
     *
     * Shared by the keyboard.ask-submit resolve, the desktop capture listener,
     * and the hint overlay so the "is the popup open" decision and the click
     * target are decided once. Returns null when the popup is not open or there
     * is no submit button at all (e.g. a review card). A DISABLED submit button
     * is still returned (so the S badge always marks the submit slot and callers
     * can decide) — the disabled check lives in clickSubmitPrimary, because the
     * submit button is disabled whenever nothing is answered yet, and filtering
     * on disabled here would drop it and fall through to the skip button.
     *
     * The primary button is the LAST TEXT button in the footer, identified by
     * having non-empty text content: the pager prev/next buttons are icon-only
     * (an icon child, no text — they carry an aria-label instead), while the
     * footer's text actions are [skip, submit] whose last is the primary button;
     * in a review card (no actions, pager only) the filter yields nothing, so
     * Cmd+S correctly does nothing instead of paging. We key on intrinsic
     * textContent rather than class names (CSS-Module hashed) or aria-label
     * (added by an external Button primitive we can't inspect), so the
     * discriminator is DOM-self and robust. Clicking is a real `.click()`,
     * reusing the popup's own `continueFlow` handler (next question when not
     * last, submit when last) — this plugin never drives submission state
     * directly. */
    function submitPrimaryButton() {
      const footer = document.querySelector(ASK_FOOTER_SELECTOR);
      if (!footer) return null;
      const buttons = Array.from(footer.querySelectorAll('button'))
        .filter((button) => isVisible(button) && button.textContent.trim() !== '');
      const button = buttons[buttons.length - 1];
      return button || null;
    }

    /** Click the popup's primary submit/next button. Returns false when there
     *  is no enabled primary button to click (missing, or disabled — e.g. busy
     *  submitting or nothing answered yet). */
    function clickSubmitPrimary() {
      const button = submitPrimaryButton();
      if (!button || button.disabled) return false;
      try {
        button.click();
      } catch (_) {
        return false;
      }
      // The Cmd+S chord is complete and its keyup is swallowed by the native
      // bridge on desktop, so hide the badges here rather than waiting for a
      // keyup that never arrives (mirrors openSessionAt / option pick).
      if (typeof requestHide === 'function') requestHide();
      return true;
    }

    /** Locate the approval card's action buttons, or null when the card is not
     *  open / its action row is not locatable (anomalous DOM). Mirrors the shape
     *  of `askPopupTargets()`: one predicate decides both "is the card open" and
     *  "what to click", shared by the registry resolve, the desktop capture
     *  listener and the hint overlay. Returns `{ reject, allow }` with
     *  `reject = buttons[0]` (outline) and `allow = buttons[last]` (primary). */
    function approvalButtons() {
      const root = document.querySelector(APPROVAL_SELECTOR);
      if (!root) return null;
      const body = root.querySelector(APPROVAL_SCROLL_SELECTOR);
      const card = body ? body.parentElement : null;      // .card (hashed class)
      const actionRow = card ? card.lastElementChild : null; // .actionRow (last)
      if (!actionRow) return null;
      const buttons = Array.from(actionRow.querySelectorAll('button')).filter(isVisible);
      if (buttons.length < 2) return null;
      return { reject: buttons[0], allow: buttons[buttons.length - 1] };
    }

    /** Click the approval card's Allow (`'allow'`) or Reject (`'reject'`)
     *  button, reusing DSH's own button handler. Returns false when there is no
     *  such enabled button (card closed, or missing/disabled). On success the
     *  badges are hidden deterministically via requestHide (the native bridge
     *  swallows the primary chord's keyup on desktop, mirrors clickSubmitPrimary). */
    function clickApprovalButton(which) {
      const buttons = approvalButtons();
      const button = which === 'allow' ? (buttons && buttons.allow) : (buttons && buttons.reject);
      if (!button || button.disabled) return false;
      try {
        button.click();
      } catch (_) {
        return false;
      }
      if (typeof requestHide === 'function') requestHide();
      return true;
    }

    /** Build the ask-popup option navigator, or null when the plain Arrow/Space
     *  keys must be left alone.
     *
     * Three-level guard (design D2): (1) the popup is open, (2) the focus is
     * NOT in the popup's text input — else the arrows/space belong to typing
     * and must pass through untouched, (3) IME composition (handled at the
     * listener's top gate). Returns null when any guard fails, so callers
     * leave the key to the browser. The option buttons come from the same
     * `askPopupTargets()` the Cmd+digit select uses, so the navigable set
     * always matches the numbered shortcuts (design D4).
     *
     * `move(dir)` is pure focus navigation (never changes selection): +1 is
     * the next visible option, -1 the previous. When the focus is not on any
     * option, +1 lands on the first and -1 on the last (the initial anchor).
     * The popup's text input is a navigation DESTINATION: from the first
     * option ↑ (or the last option ↓) the focus moves back into the textarea
     * — but from inside the textarea the keys are left to typing (the guard
     * above returns null), so the input is reached, not departed from, by
     * Arrow keys. Without a textarea (a pure-choice question) the ends clamp
     * instead of wrapping, so a press past the last option stays put rather
     * than scrolling the page. `toggleActive()` clicks the currently focused
     * option (if it is one) to select it (radio) or toggle it (checkbox),
     * reusing the popup's own `choose` handler — this plugin never touches
     * selection state directly. */
    function askOptionNav() {
      if (!document.querySelector(ASK_POPUP_SELECTOR)) return null;
      const active = document.activeElement;
      if (active && active.tagName === 'TEXTAREA') return null;
      const popup = askPopupTargets();
      if (!popup) return null;
      const buttons = popup.buttons;
      const textarea = document.querySelector(ASK_POPUP_SELECTOR + ' textarea');
      return {
        move(dir) {
          const index = buttons.indexOf(document.activeElement);
          if (index === -1) {
            // Focus elsewhere (page/body): anchor to an end option, never the
            // input — a stray ↓ lands on the first option, not the textarea.
            const target = dir > 0 ? buttons[0] : buttons[buttons.length - 1];
            target.focus();
            return true;
          }
          const next = index + dir;
          if (next < 0 || next >= buttons.length) {
            // End of the option run: reach back into the text input when it
            // exists (design D3 navigation ring), else clamp in place.
            if (textarea) {
              textarea.focus();
              return true;
            }
            buttons[next < 0 ? 0 : buttons.length - 1].focus();
            return true;
          }
          buttons[next].focus();
          return true;
        },
        toggleActive() {
          const target = document.activeElement;
          if (!target || buttons.indexOf(target) === -1) return false;
          try {
            target.click();
          } catch (_) {
            return false;
          }
          return true;
        }
      };
    }

    function findComposer() {
      return Array.from(document.querySelectorAll(COMPOSER_SELECTOR)).find(isVisible) || null;
    }

    function focusComposerEl(el) {
      if (!el) return false;
      el.focus();
      try {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          selection.removeAllRanges();
          selection.addRange(range);
        }
      } catch (_) {
        /* caret placement is cosmetic; focus alone is the useful part */
      }
      return true;
    }

    /** Badge targets for the DSH built-in shortcuts in BUILTIN_BADGES.
     *
     * Resolves each command through the shortcut catalog snapshot (the same
     * `aria-keyshortcuts` DSH renders on its own controls) and locates the
     * control by that aria value — locale-independent and immune to the
     * CSS-Module hash classes. Missing / hidden targets are skipped silently so
     * a missing built-in never breaks the overlay. Empty when the catalog API is
     * unavailable. */
    function findBuiltinTargets(ctx) {
      const shortcuts = getService(ctx, 'shortcuts');
      if (!shortcuts || typeof shortcuts.catalog?.getSnapshot !== 'function') return [];
      let commands = [];
      try {
        const snapshot = shortcuts.catalog.getSnapshot();
        if (Array.isArray(snapshot)) commands = snapshot;
      } catch (_) {
        return [];
      }
      const targets = [];
      for (const badge of BUILTIN_BADGES) {
        const command = commands.find((c) => c && c.id === badge.id);
        if (!command || !command.aria) continue;
        const selector = '[aria-keyshortcuts="' + String(command.aria).replace(/"/g, '\\"') + '"]';
        let el = null;
        try {
          el = document.querySelector(selector);
        } catch (_) {
          continue;
        }
        if (!el || !isVisible(el)) continue;
        // Label the badge with the ACTUAL key from the binding's ARIA
        // (e.g. "Meta+N" → "N", "Control+K" → "K") so it stays correct even if
        // the user rebinds a built-in; fall back to the default keycap only if
        // the ARIA has no key part to derive from.
        const ariaParts = String(command.aria).split('+');
        const keyCap = ariaParts.length > 0 ? ariaParts[ariaParts.length - 1] : '';
        targets.push({ label: keyCap || badge.label, rect: el.getBoundingClientRect() });
      }
      return targets;
    }

    /** Open the Nth displayed session by clicking its row, which reuses the
     *  sidebar's own `onClick → onOpen` path (including any workspace switch)
     *  rather than guessing at the preconditions of a direct service call.
     *  Returns false when there isn't a visible session at that position. */
    function openSessionAt(_ctx, index) {
      const rows = Array.from(document.querySelectorAll(SESSION_ROW_SELECTOR)).filter(isVisible);
      const row = rows[index];
      if (!row) return false;
      // The row is an interactive treeitem; a real click is the one code path
      // guaranteed to run the sidebar's own open logic (incl. workspace switch).
      try {
        row.click();
      } catch (_) {
        return false;
      }
      // The Cmd+digit chord is complete and its keyup is swallowed by the native
      // bridge, so hide the badges here rather than waiting for a keyup that
      // never arrives.
      if (typeof requestHide === 'function') requestHide();
      return true;
    }

    const badgeStyle = {
      position: 'fixed',
      minWidth: '18px',
      height: '18px',
      padding: '0 5px',
      borderRadius: '5px',
      background: 'rgba(17, 20, 26, 0.55)',
      color: '#ffffff',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '11px',
      lineHeight: '18px',
      fontWeight: '600',
      textAlign: 'center',
      pointerEvents: 'none',
      zIndex: 2147483646,
      boxShadow: '0 1px 4px rgba(0,0,0,0.35)'
    };

    function Badge(props) {
      const rect = props.rect;
      const left = Math.max(0, rect.left + 3);
      const top = Math.max(0, rect.top + 3);
      return h('div', { style: Object.assign({}, badgeStyle, { left: left + 'px', top: top + 'px' }) }, props.label);
    }

    function ShortcutHints(props) {
      // Only draw badges while the modifier is held (`active`). Without this gate
      // the badges would render forever once `targets` is populated.
      if (!props.active) return null;
      const targets = props.targets;
      const children = (targets || []).map((t, i) => h(Badge, { key: t.label + '-' + i, rect: t.rect, label: t.label }));
      return h('div', { style: { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 2147483646 } }, children);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const disposers = [];
        /** Run a setup step; a failure there must never abort the others. */
        function safely(tag, step) {
          try {
            const result = step();
            if (typeof result === 'function') disposers.push(result);
            return result;
          } catch (error) {
            console.warn('keyboard-shortcuts: ' + tag + ' failed', error);
            return undefined;
          }
        }

        const desktop = safely('isDesktop', () => isDesktop(ctx)) === true;

        // --- Hint overlay: registered FIRST so its presence in `shell.overlay`
        //     is a reliable signal that this module loaded and apply() ran. ---
        safely('overlay', () =>
          ctx.slots.inject('shell.overlay', () =>
            ctx.slots.register(
              { name: 'shell.overlay', id: 'keyboard-shortcuts-hints', order: 9999, label: 'keyboard-shortcuts' },
              function HintOverlay() {
                const activeState = React.useState(false);
                const setActive = activeState[1];
                const targetsState = React.useState([]);
                const setTargets = targetsState[1];
                // Mirror `active` into a ref so the scroll/resize listeners (which
                // are registered once) can read the current visibility without
                // re-subscribing on every toggle.
                const activeRef = React.useRef(false);
                activeRef.current = activeState[0];

                // Expose a hide() to the module-level actions. Cmd+digit swallows
                // its keyup, so the switch action calls this directly once it has
                // completed — the deterministic "chord is over" signal.
                React.useEffect(() => {
                  requestHide = () => {
                    activeRef.current = false;
                    setActive(false);
                  };
                  return () => { requestHide = null; };
                }, []);

                React.useEffect(() => {
                  function findTargets() {
                    const targets = [];
                    const push = (el, label) => {
                      if (!el || !isVisible(el)) return;
                      targets.push({ label, rect: el.getBoundingClientRect() });
                    };
                    // Ask popup open: badge the current question's option buttons
                    // with 1..N — the SAME askPopupTargets() the select action
                    // uses, so badge digit always matches Cmd+digit. Also badge
                    // the primary submit/next button with S (same predicate as
                    // the Cmd+S action).
                    const popup = askPopupTargets();
                    if (popup) {
                      popup.buttons.slice(0, 9).forEach((button, i) => push(button, String(i + 1)));
                      push(submitPrimaryButton(), 'S');
                      return targets;
                    }
                    // Approval card open: badge Allow with S and Reject with D
                    // (Cmd+Shift+D) — the SAME approvalButtons() the Cmd+S /
                    // Cmd+Shift+D actions use, so the badge label always matches
                    // the chord. The card occupies the composer seat, so the
                    // sidebar input/session badges are noise and are skipped
                    // (mirrors the popup branch).
                    const approval = approvalButtons();
                    if (approval) {
                      push(approval.allow, 'S');
                      push(approval.reject, 'D');
                      return targets;
                    }
                    push(findComposer(), 'I');
                    // Enumerate the SAME visible rows, in the SAME order, that
                    // the switch action uses, so badge digit always matches
                    // Cmd+digit.
                    Array.from(document.querySelectorAll(SESSION_ROW_SELECTOR))
                      .filter(isVisible)
                      .slice(0, 9)
                      .forEach((row, i) => push(row, String(i + 1)));
                    // Also badge DSH's own built-in shortcut targets (N/K/O)
                    // via their injected aria-keyshortcuts, so the overlay
                    // mirrors the built-in chords too. Only in the non-popup
                    // (sidebar) branch: inside the popup the user is focused on
                    // the question and sidebar built-ins are noise.
                    targets.push(...findBuiltinTargets(ctx));
                    return targets;
                  }
                  // Simplest possible model, as originally requested: show the
                  // numbered badges while the primary modifier is held, hide it
                  // when it is released. `gestureMatches` gates which keydown
                  // counts, and the primary keyup is what clears the overlay.
                  function show(event) {
                    if (!gestureMatches(ctx, event)) return;
                    setTargets(findTargets());
                    setActive(true);
                  }
                  function onKeyUp(event) {
                    // Hide when the primary modifier is released. Chromium reports
                    // a modifier's own flag as still-true during its keyup, so the
                    // release has to be recognised by the key itself (`isPrimaryKey`)
                    // as well as by "the primary is no longer held". ALSO hide when
                    // a non-modifier key is released: for Cmd+digit the switch runs
                    // through the native bridge and macOS skips the normal Cmd
                    // keyup, so the primary-release alone would leave the badge
                    // stuck. Releasing the digit means the chord is over either way.
                    if (!event || !isModifierKey(event)
                      || isPrimaryKey(ctx, event) || !primaryHeld(ctx, event)) setActive(false);
                  }
                  function hide() {
                    setActive(false);
                  }
                  window.addEventListener('keydown', show, true);
                  window.addEventListener('keyup', onKeyUp, true);
                  window.addEventListener('blur', hide);
                  window.addEventListener('scroll', () => { if (activeRef.current) setTargets(findTargets()); }, true);
                  window.addEventListener('resize', () => { if (activeRef.current) setTargets(findTargets()); });
                  return () => {
                    window.removeEventListener('keydown', show, true);
                    window.removeEventListener('keyup', onKeyUp, true);
                    window.removeEventListener('scroll', () => { if (activeRef.current) setTargets(findTargets()); }, true);
                    window.removeEventListener('resize', () => { if (activeRef.current) setTargets(findTargets()); });
                  };
                }, []);

                return h(ShortcutHints, { active: activeState[0], targets: targetsState[0] });
              }
            )
          )
        );

        // --- Register commands with DSH's shortcut registry (reference UI +
        //     conflict detection). `resolve` executes the action on BOTH
        //     runtimes: on Web via the registry's DOM dispatch, and on Desktop
        //     via the native keyboard bridge, which intercepts a bound primary
        //     chord and dispatches it to this resolve. ---
        safely('register', () => {
          const shortcuts = getService(ctx, 'shortcuts');
          if (!shortcuts || typeof shortcuts.register !== 'function') return;

          function tryRegister(command, tag) {
            try {
              const off = shortcuts.register(command);
              if (typeof off === 'function') disposers.push(off);
            } catch (error) {
              // One conflicting/reserved command must not take down the rest.
              console.warn('keyboard-shortcuts: could not register', tag, error);
            }
          }

          for (let n = 1; n <= 9; n++) {
            const index = n - 1;
            tryRegister(
              {
                id: 'keyboard.session-' + n,
                label: () => '切换到第 ' + n + ' 个会话 / Switch to session ' + n,
                aliases: ['switch session ' + n, 'goto session ' + n, '切换会话'],
                defaults: defaultsFor('Digit' + n),
                regions: ['page', 'editable'],
                modals: ['sidebar'],
                resolve: () => {
                  // Ask popup open: digits 1..9 select that question's option
                  // instead of switching sessions (the popup is what the user
                  // is deciding on right now). Falls back to session switching
                  // when the popup is closed / has no selectable option.
                  const popup = askPopupTargets();
                  if (popup) {
                    return popup.pick(index)
                      ? { status: 'handled', run: () => {} }
                      : { status: 'blocked', reason: '弹窗没有第 ' + n + ' 个选项 / no option ' + n };
                  }
                  // Desktop: EXECUTE here so the native keyboard bridge can drive
                  // the switch. The bridge intercepts a *bound* digit chord before
                  // it reaches the renderer DOM, so Cmd+digit never becomes a DOM
                  // keydown here — but the bridge still dispatches the chord to
                  // this registered command, whose resolve does the work. (This
                  // matches the file-header note; it is NOT a dead-key effect, as
                  // Cmd+digit's keydown dispatches normally on macOS.)
                  return openSessionAt(ctx, index)
                    ? { status: 'handled', run: () => {} }
                    : { status: 'blocked', reason: '没有第 ' + n + ' 个会话 / no session ' + n };
                }
              },
              'keyboard.session-' + n
            );
          }

          tryRegister(
            {
              id: 'keyboard.ask-submit',
              label: () => '提交/下一题（ask 弹窗）/ Submit or next (ask popup)',
              aliases: ['submit ask', 'ask next', '提交弹窗'],
              defaults: defaultsFor('KeyS'),
              regions: ['page', 'editable'],
              modals: ['sidebar'],
              resolve: () => {
                // Ask popup open: click its primary submit/next button. The ask
                // popup and the approval card share one composer seat (they never
                // co-render), so when the popup is closed the approval card may be
                // open instead — confirm it with the same S chord, since Allow is
                // the card's primary (bottom) action just like the popup's submit.
                if (clickSubmitPrimary()) return { status: 'handled', run: () => {} };
                if (clickApprovalButton('allow')) return { status: 'handled', run: () => {} };
                // Nothing open (or the card's button is disabled, e.g. already
                // answered): leave the S key to the browser — this shortcut owns
                // S only inside an open popup or approval card.
                return { status: 'blocked', reason: '没有可提交的 ask 弹窗或可允许的审批 / no popup to submit or approval to allow' };
              }
            },
            'keyboard.ask-submit'
          );

          tryRegister(
            {
              id: 'keyboard.approval-reject',
              label: () => '拒绝审批 / Reject approval',
              aliases: ['reject approval', 'deny approval', '拒绝审批'],
              // Cmd+Escape was unusable: DSH reserves Escape/Tab/Space/Backspace/
              // Delete/Arrows as defaults on `desktop:linux` (and `register`
              // validates every profile before committing, so one reserved
              // profile silently killed the whole command on every platform),
              // and Cmd+Escape did not dispatch on desktop. Reject instead rides
              // KeyD (D = dismiss/decline), the SAME shape as every other action
              // here: Cmd+D on desktop (a two-key chord like Cmd+S), Cmd+Alt+D on
              // web (web needs two modifiers for a regular key). KeyD is not
              // reserved on any profile and has no DSH menu accelerator, so it
              // registers and dispatches everywhere.
              defaults: defaultsFor('KeyD'),
              regions: ['page', 'editable'],
              modals: ['sidebar'],
              resolve: () => {
                // Reject the pending approval (the card's outline button). Cmd+D
                // owns D only while an approval card is open — otherwise it is a
                // no-op, so the chord has no side effect when nothing is pending.
                // DSH's own bare Escape (approval.reject) stays focus-scoped in
                // the card and is untouched.
                return clickApprovalButton('reject')
                  ? { status: 'handled', run: () => {} }
                  : { status: 'blocked', reason: '没有可拒绝的审批 / no approval to reject' };
              }
            },
            'keyboard.approval-reject'
          );

          tryRegister(
            {
              id: 'keyboard.focus-composer',
              label: () => '聚焦聊天输入框 / Focus message composer',
              aliases: ['focus composer', 'focus input', '聚焦输入框'],
              defaults: defaultsFor('KeyI'),
              regions: ['page', 'editable'],
              modals: ['sidebar'],
              resolve: (context) => {
                const composer = findComposer();
                if (!composer) return { status: 'blocked', reason: '没有可聚焦的输入框 / no composer' };
                if (context.target === composer || (context.region === 'editable' && composer.contains(context.target))) {
                  return { status: 'pass' };
                }
                return { status: 'handled', run: () => {
                  // Desktop: the native keyboard bridge intercepts a *bound*
                  // primary chord (Cmd+I) and swallows its keydown+keyup before
                  // the renderer DOM, then dispatches it to this resolve — the
                  // DOM capture listener never sees it. So the focus runs here,
                  // and (like the digit/submit actions) the badges hide
                  // deterministically via requestHide once the chord completes
                  // (the swallowed keyup would otherwise leave them visible).
                  if (focusComposerEl(composer) && typeof requestHide === 'function') requestHide();
                } };
              }
            },
            'keyboard.focus-composer'
          );
        });

        // --- Desktop fallback executor: a capture-phase DOM listener. It only
        //     sees chords the native keyboard bridge did NOT intercept (unbound
        //     or rebound-away keys) — a *bound* primary chord is swallowed by
        //     the bridge and executed by the registered command's `resolve`. ---
        if (desktop) {
          safely('desktop-listener', () =>
            ctx.effect(() => {
              function onKeyDown(event) {
                if (!event.code) return;
                // Plain Arrow/Space keys do NOT require the primary gesture —
                // they navigate/select inside an open ask popup. All other keys
                // keep the gesture gate (they only act on a primary chord). A
                // plain nav key that fails the ask-popup guard is left to the browser.
                const navKey = event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'Space';
                if (!navKey && !gestureMatches(ctx, event)) return;
                // Skip during IME composition (mirrors the popup's own guard) —
                // the composing keystroke belongs to the text field, not a chord.
                if (event.isComposing || event.keyCode === 229) return;
                let handled = false;
                // KeyI / KeyS / KeyD / digits: when a primary chord is BOUND it is
                // intercepted by the native bridge and never reaches this
                // listener (the registered command's `resolve` does the work).
                // This listener only runs for chords the bridge did NOT
                // intercept — e.g. a built-in rebound away from its default, or
                // an unbound key — and mirrors the same action here.
                if (event.code === 'KeyI') {
                  handled = focusComposerEl(findComposer());
                } else if (event.code === 'KeyS') {
                  // Inside an open ask popup it submits/advances via the same
                  // unified predicate as the registry resolve; with the popup
                  // closed but an approval card open (same composer seat), the
                  // same S chord confirms (Allow) the card.
                  handled = clickSubmitPrimary() || clickApprovalButton('allow');
                } else if (event.code === 'KeyD') {
                  // Approval card open: reject via the same unified predicate as
                  // the registry resolve. This is the DOM safety net for a Cmd+D
                  // the native bridge swallowed without dispatching (bound chords
                  // are normally executed by the resolve, not here).
                  handled = clickApprovalButton('reject');
                } else if (event.code === 'Escape') {
                  // Legacy fallback for a rebind to the (desktop-reserved)
                  // Cmd+Escape — normally the bridge rejects that default.
                  handled = clickApprovalButton('reject');
                } else if (event.code === 'ArrowDown') {
                  const nav = askOptionNav();
                  handled = nav ? nav.move(1) : false;
                } else if (event.code === 'ArrowUp') {
                  const nav = askOptionNav();
                  handled = nav ? nav.move(-1) : false;
                } else if (event.code === 'Space') {
                  const nav = askOptionNav();
                  handled = nav ? nav.toggleActive() : false;
                } else {
                  const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];
                  const digit = digits.indexOf(event.code);
                  // Ask popup open: digits 1..9 select that question's option
                  // (same unified predicate as the registry resolve), otherwise
                  // fall back to session switching.
                  if (digit >= 0) {
                    const popup = askPopupTargets();
                    handled = popup ? popup.pick(digit) : openSessionAt(ctx, digit);
                  }
                }
                if (handled) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }
              window.addEventListener('keydown', onKeyDown, true);
              return () => window.removeEventListener('keydown', onKeyDown, true);
            }, 'keyboard-shortcuts: desktop actions')
          );
        }

        return function dispose() {
          disposers.forEach((d) => {
            try {
              if (typeof d === 'function') d();
            } catch (_) {
              /* best-effort teardown */
            }
          });
        };
      }
    };
  }
});
