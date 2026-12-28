// The piles panel of the card preview: the chance of each pile (one per group) and how many copies of
// each card it has. It edits a copy: nothing changes in the game until saved.

import { CARDS, MATCH } from '/src/config.js';
import { rebalance } from '/src/core/percentages.js';
import { CARD_PILES, countsOf, formatPiles, fullPile, normalizePiles } from '/src/systems/card-piles.js';
import { CARD_KINDS, cardGroup } from '/src/systems/cards.js';

const GROUPS = Object.keys(CARDS.groups);
const MOST_ITEMS = Math.max(...CARD_KINDS.map((kind) => CARDS.kinds[kind].max));

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

/**
 * @param {HTMLElement} el
 * @param {{t: (key: string) => string, draft: unknown, locked: string[], onChange: () => void}} options
 *   draft: unsaved piles from before the page reloaded, if any. onChange: the piles or the locks changed.
 */
export function createPilesPanel(el, { t, draft, locked, onChange }) {
  let saved = CARD_PILES;
  /** What the controls show; while it is not valid (a pile left empty), the last valid one is kept. */
  let edited = structuredClone(saved);
  let valid = saved;
  let error = '';
  if (draft) {
    try {
      valid = normalizePiles(draft);
      edited = structuredClone(valid);
    } catch (err) {
      error = `Unsaved changes dropped: ${err.message}`; // the cards of the game changed since
    }
  }
  const locks = new Set(locked.filter((id) => GROUPS.includes(id)));
  let cards = MATCH.maxCrabs; // in the deal the averages are for
  /** @type {(() => void)[]} Bring each control up to date. */
  let syncs = [];
  /** The percentages when a drag starts: the others keep their proportions all along it. */
  let base = null;

  const isDirty = () => formatPiles(edited) !== formatPiles(saved);
  const sizeOf = (group) => fullPile(edited, group).length;

  /** The chance of a pile: lock, slider and number. */
  function chance(group, name) {
    const lock = make('input', { type: 'checkbox', checked: locks.has(group), title: `Lock ${name}: it does not move when another one changes`, ariaLabel: `Lock ${name}` });
    const range = make('input', { type: 'range', min: 0, max: 100, step: 0.5, ariaLabel: `${name}, %` });
    const number = make('input', { type: 'number', min: 0, max: 100, step: 0.1, ariaLabel: `${name}, %` });
    const set = (value) => {
      base ??= edited.groups;
      edited.groups = rebalance(base, group, value, [...locks]);
      changed();
    };
    lock.addEventListener('change', () => {
      if (lock.checked) locks.add(group);
      else locks.delete(group);
      changed();
    });
    range.addEventListener('input', () => set(range.valueAsNumber));
    range.addEventListener('change', () => (base = null));
    number.addEventListener('change', () => (set(number.valueAsNumber), (base = null)));
    syncs.push(() => {
      range.disabled = number.disabled = locks.has(group) || GROUPS.every((g) => g === group || locks.has(g));
      range.value = number.value = String(edited.groups[group]);
    });
    return [lock, range, number, make('span', { textContent: '%' })];
  }

  function pileRows(group) {
    const name = t(`card.group.${group}`);
    const size = make('output');
    syncs.push(() => (size.textContent = `${sizeOf(group)} cards`));
    const head = make('div', { className: 'pile-row group' }, make('strong', { textContent: name }), ...chance(group, name), size);
    head.style.color = CARDS.groups[group].border;
    return [head, ...CARD_KINDS.filter((kind) => cardGroup(kind) === group).map((kind) => cardRow(kind, group))];
  }

  /** The copies of a card, by number of items, and what they make of its pile. */
  function cardRow(kind, group) {
    const name = t(`card.${kind}.name`);
    const cells = Array.from({ length: MOST_ITEMS }, (_, i) => {
      const count = i + 1;
      if (!countsOf(kind).includes(count)) return make('span');
      const input = make('input', { type: 'number', min: 0, max: CARDS.maxCopies, step: 1, ariaLabel: `${name} ×${count}, copies`, title: `${name} ×${count}: copies in the pile` });
      input.addEventListener('change', () => {
        edited.copies[kind][count] = Math.min(CARDS.maxCopies, Math.max(0, Math.round(input.valueAsNumber) || 0));
        changed();
      });
      syncs.push(() => {
        input.value = String(edited.copies[kind][count]);
        input.classList.toggle('none', edited.copies[kind][count] === 0);
      });
      return input;
    });
    const share = make('output');
    const average = make('output');
    syncs.push(() => {
      const copies = Object.values(edited.copies[kind]).reduce((sum, n) => sum + n, 0);
      const part = copies / (sizeOf(group) || 1);
      share.textContent = `${(part * 100).toFixed(1)}%`;
      average.textContent = ((cards * edited.groups[group] * part) / 100).toFixed(2);
    });
    return make('div', { className: 'pile-row card-copies' }, make('span', { textContent: name }), ...cells, share, average);
  }

  const status = make('span', { className: 'hint' });
  status.setAttribute('role', 'status');
  const save = make('button', { className: 'small', textContent: 'Save to the game' });
  const undo = make('button', { className: 'small', textContent: 'Undo changes' });

  /** Bring the panel up to date with the piles. */
  function sync() {
    for (const update of syncs) update();
    const dirty = isDirty();
    save.disabled = !dirty || Boolean(error);
    undo.disabled = !dirty;
    status.textContent = error || (dirty ? 'Unsaved changes' : 'Saved: the game has these piles');
    status.classList.toggle('error', Boolean(error));
  }

  function changed() {
    try {
      valid = normalizePiles(edited);
      error = '';
    } catch (err) {
      error = `Not valid: ${err.message}`;
    }
    sync();
    onChange();
  }

  save.addEventListener('click', async () => {
    const sent = valid;
    save.disabled = true;
    try {
      const res = await fetch('/__tool/save', { method: 'POST', body: JSON.stringify(sent) });
      if (!res.ok) throw new Error((await res.json()).error);
      saved = sent;
      changed();
    } catch (err) {
      sync();
      status.textContent = `Not saved: ${err.message}`;
    }
  });
  undo.addEventListener('click', () => {
    edited = structuredClone(saved);
    changed();
  });

  /** Build the rows (again when the language changes). */
  function build() {
    syncs = [];
    const titles = ['Copies with', ...Array.from({ length: MOST_ITEMS }, (_, i) => `×${i + 1}`), 'Of pile', 'Average'].map((textContent) => make('span', { textContent }));
    el.replaceChildren(
      make('div', { className: 'pile-row card-copies titles' }, ...titles),
      ...GROUPS.flatMap(pileRows),
      make('p', { className: 'hint', textContent: 'Each card dealt comes from a pile picked by its chance (tick one to lock it while you move the others), and is gone from it for the rest of the match. A pile that runs out is filled and shuffled again. ×3: a card with 3 items. Average: how many come in a deal of this size, over a long match.' }),
      make('div', { className: 'pile-actions' }, save, undo, status)
    );
    sync();
  }

  return {
    build,
    /** The piles being edited (the last valid ones). */
    piles: () => valid,
    /** What to keep if the page reloads: the piles not saved yet (null: none) and the locks. */
    state: () => ({ draft: isDirty() ? valid : null, locked: [...locks] }),
    /** @param {number} n Cards in the deal the averages are for. */
    setCards(n) {
      if (n === cards) return;
      cards = n;
      sync();
    }
  };
}
