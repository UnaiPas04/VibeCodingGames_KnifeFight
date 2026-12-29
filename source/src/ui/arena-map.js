// The map of the card pick: the paused arena, small, which a click (or KEYS.map, PAD.map) opens over
// the cards and closes again. It is a button with a canvas; match-render.js draws the arena on it.
// Its places and sizes: style.css.

/** @param {import('../main.js').Game} game */
export function createArenaMap(game) {
  const root = /** @type {HTMLButtonElement} */ (document.querySelector('[data-arena-map]'));
  const canvas = /** @type {HTMLCanvasElement} */ (root.querySelector('canvas'));
  /** Shown by this picker (every match scene has its own, on the same button). */
  let shown = false;
  let open = false;

  /** @param {boolean} value */
  function setOpen(value) {
    open = value;
    root.classList.toggle('open', open);
    root.setAttribute('aria-expanded', String(open));
    game.ui.set('arena-map', game.t(open ? 'card.map.close' : 'card.map.open'));
  }

  root.addEventListener('click', () => {
    if (!shown) return;
    game.events.emit('ui:action');
    setOpen(!open);
    root.blur(); // Enter and Space are for the cards
  });

  return {
    /** Where the arena is drawn, or null: not in the card pick. */
    get canvas() {
      return shown ? canvas : null;
    },
    get open() {
      return open;
    },
    /** During the card pick, every step. */
    update() {
      if (!shown) {
        shown = true;
        root.hidden = false;
        setOpen(false);
      }
      if (game.input.pressed('map') || game.input.padPressed('map')) setOpen(!open);
    },
    hide() {
      if (!shown) return;
      shown = false;
      root.hidden = true;
      setOpen(false);
    }
  };
}
