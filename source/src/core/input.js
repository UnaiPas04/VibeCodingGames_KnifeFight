// Input as named actions over keyboard, pointer/touch and gamepad.
// Usage: input.down('left'), input.pressed('jump'), input.released('jump').
// pressed/released stay true until a fixed update step consumes them (call endStep() after each update).

/** @typedef {Record<string, string[]>} KeyBindings  action -> KeyboardEvent.code list */
/** @typedef {Record<string, number[]>} PadBindings  action -> standard gamepad button indices */

const BLOCKED_DEFAULTS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

/**
 * @param {object} options
 * @param {KeyBindings} options.keys
 * @param {PadBindings} [options.pad]
 * @param {HTMLElement} [options.target] The game canvas; when given, pointer input is enabled (read over the whole window).
 * @param {(clientX: number, clientY: number) => {x: number, y: number}} [options.toGame]
 */
export function createInput({ keys, pad = {}, target, toGame }) {
  /** @type {Set<string>} */ const codesDown = new Set();
  /** @type {Set<string>} */ const actionsDown = new Set();
  /** @type {Set<string>} */ const pressedSet = new Set();
  /** @type {Set<string>} */ const releasedSet = new Set();
  /** @type {Set<string>} */ let padDown = new Set();
  /** @type {Set<string>} */ const padPressedSet = new Set();
  /** When each held action was pressed (a counter): the newest of two opposite directions wins. */
  /** @type {Map<string, number>} */ const pressOrder = new Map();
  let pressCount = 0;
  // down/pressed/released: primary button or touch. alt*: secondary (right) mouse button.
  // wheel: sum of the mouse wheel deltaY since the last step (> 0 down, < 0 up).
  const pointer = { x: 0, y: 0, down: false, pressed: false, released: false, altDown: false, altPressed: false, altReleased: false, wheel: 0 };
  const axisLeft = { x: 0, y: 0 };

  /** @type {Map<string, string[]>} */
  const actionsByCode = new Map();
  for (const [action, codes] of Object.entries(keys)) {
    for (const code of codes) actionsByCode.set(code, [...(actionsByCode.get(code) ?? []), action]);
  }

  /** @param {string} action */
  function isHeldBySource(action) {
    if (padDown.has(action)) return true;
    return (keys[action] ?? []).some((code) => codesDown.has(code));
  }

  /** @param {string} action */
  function refresh(action) {
    const held = isHeldBySource(action);
    if (held && !actionsDown.has(action)) {
      actionsDown.add(action);
      pressedSet.add(action);
      pressOrder.set(action, ++pressCount);
    } else if (!held && actionsDown.has(action)) {
      actionsDown.delete(action);
      releasedSet.add(action);
    }
  }

  /** @param {KeyboardEvent} e */
  function onKeyDown(e) {
    if (BLOCKED_DEFAULTS.has(e.code) && !isTypingTarget(e.target)) e.preventDefault();
    if (isTypingTarget(e.target)) return;
    // Auto-repeat events are not skipped: if the first keydown was missed (key already held when
    // the window got focus back, after blur cleared everything), the repeats bring the key back.
    if (codesDown.has(e.code)) return;
    codesDown.add(e.code);
    for (const action of actionsByCode.get(e.code) ?? []) refresh(action);
  }

  /** @param {KeyboardEvent} e */
  function onKeyUp(e) {
    codesDown.delete(e.code);
    for (const action of actionsByCode.get(e.code) ?? []) refresh(action);
  }

  function clearAll() {
    codesDown.clear();
    padDown.clear();
    for (const action of [...actionsDown]) refresh(action);
    pointer.down = false;
    pointer.altDown = false;
  }

  // Buttons are read from e.buttons on every pointer event: a second button pressed while
  // another is held only fires pointermove (not pointerdown), and releasing one of two only
  // fires pointermove too. Presses count anywhere in the window except on UI controls.
  /** @param {PointerEvent} e */
  function onPointerEvent(e) {
    if (toGame) Object.assign(pointer, toGame(e.clientX, e.clientY));
    syncPointerButtons(pointer, e.buttons, !isUiControl(e.target));
  }
  // A cancelled pointer (e.g. a touch taken over by the browser) must not fire attacks.
  function onPointerCancel() {
    pointer.down = false;
    pointer.altDown = false;
  }

  function pollGamepads() {
    const pads = navigator.getGamepads?.() ?? [];
    const gp = pads.find((p) => p && p.connected);
    const previous = padDown;
    padDown = new Set();
    axisLeft.x = 0;
    axisLeft.y = 0;
    if (gp) {
      for (const [action, buttons] of Object.entries(pad)) {
        if (buttons.some((i) => gp.buttons[i]?.pressed)) padDown.add(action);
      }
      // Radial deadzone so diagonals are not clipped.
      const x = gp.axes[0] ?? 0;
      const y = gp.axes[1] ?? 0;
      const len = Math.hypot(x, y);
      const dead = 0.2;
      if (len > dead) {
        const k = Math.min(1, (len - dead) / (1 - dead)) / len;
        axisLeft.x = x * k;
        axisLeft.y = y * k;
      }
    }
    for (const action of padDown) if (!previous.has(action)) padPressedSet.add(action);
    for (const action of new Set([...Object.keys(keys), ...Object.keys(pad)])) refresh(action);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAll);
  if (target) {
    // The whole window, so aiming and clicks also work outside the canvas.
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) window.addEventListener(type, /** @type {any} */ (onPointerEvent));
    window.addEventListener('pointercancel', onPointerCancel);
    // The right button is a game action: no context menu (except in text fields).
    window.addEventListener('contextmenu', (e) => {
      if (!isTypingTarget(e.target)) e.preventDefault();
    });
    // The wheel is a game control: no page scroll nor Ctrl+wheel zoom (needs passive: false).
    // Over a menu too long for the window it scrolls the menu instead.
    window.addEventListener(
      'wheel',
      (e) => {
        if (isTypingTarget(e.target)) return;
        if (!e.ctrlKey && isInScrollable(e.target)) return;
        e.preventDefault();
        pointer.wheel += e.deltaY;
      },
      { passive: false }
    );
    // The middle button would start the browser's autoscroll and steal the mouse.
    window.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
  }

  return {
    pointer,
    axisLeft,
    /** @param {string} action */
    down: (action) => actionsDown.has(action),
    /** @param {string} action */
    pressed: (action) => pressedSet.has(action),
    /** @param {string} action */
    released: (action) => releasedSet.has(action),
    /** Pressed on the gamepad only (used by DOM menus, where the keyboard already works natively). */
    padPressed: (/** @type {string} */ action) => padPressedSet.has(action),
    /**
     * -1, 0 or 1 from two actions, or the gamepad stick when no key is held.
     * With both held, the one pressed last wins (changing direction never stops the player).
     */
    axis(/** @type {string} */ negative, /** @type {string} */ positive, /** @type {'x'|'y'} */ stick = 'x') {
      const neg = actionsDown.has(negative);
      const pos = actionsDown.has(positive);
      if (neg && pos) return (pressOrder.get(positive) ?? 0) > (pressOrder.get(negative) ?? 0) ? 1 : -1;
      if (neg || pos) return pos ? 1 : -1;
      return axisLeft[stick];
    },
    /** Call once per fixed update, before reading input. */
    beginStep: pollGamepads,
    /** Call after each fixed update: consumes the edge flags. */
    endStep() {
      pressedSet.clear();
      releasedSet.clear();
      padPressedSet.clear();
      pointer.pressed = false;
      pointer.released = false;
      pointer.altPressed = false;
      pointer.altReleased = false;
      pointer.wheel = 0;
    },
    /** True if any action or the pointer was pressed this step. */
    anyPressed: () => pressedSet.size > 0 || pointer.pressed,
    /** Key codes the browser reports as held right now (debug: tells keyboard ghosting from game bugs). */
    heldCodes: () => [...codesDown],
    clearAll
  };
}

/**
 * Update the pointer's button state from a PointerEvent.buttons bit mask (1 = primary or touch,
 * 2 = secondary). Sets the pressed/released edge flags. Pure: exported for tests.
 * @param {{down: boolean, pressed: boolean, released: boolean, altDown: boolean, altPressed: boolean, altReleased: boolean}} pointer
 * @param {number} buttons
 * @param {boolean} allowPress False when the event happened on a UI control (menu button).
 */
export function syncPointerButtons(pointer, buttons, allowPress) {
  const primary = (buttons & 1) !== 0;
  const secondary = (buttons & 2) !== 0;
  if (primary && !pointer.down && allowPress) {
    pointer.down = true;
    pointer.pressed = true;
  } else if (!primary && pointer.down) {
    pointer.down = false;
    pointer.released = true;
  }
  if (secondary && !pointer.altDown && allowPress) {
    pointer.altDown = true;
    pointer.altPressed = true;
  } else if (!secondary && pointer.altDown) {
    pointer.altDown = false;
    pointer.altReleased = true;
  }
}

/** @param {EventTarget | null} target */
function isUiControl(target) {
  return target instanceof Element && target.closest('button, input, select, textarea, a, label') !== null;
}

/** True inside an element that has more content than fits and scrolls it. @param {EventTarget | null} target */
function isInScrollable(target) {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) return true;
  }
  return false;
}

/** @param {EventTarget | null} target */
function isTypingTarget(target) {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}
