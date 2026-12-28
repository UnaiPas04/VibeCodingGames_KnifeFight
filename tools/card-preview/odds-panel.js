// The odds panel of the card preview: the chance of each group, of each card inside its group, and
// how many times a card may come in a deal, in all and with each number of items. It edits a copy: nothing changes in the game until saved.

import { CARDS, MATCH } from '/src/config.js';
import { rebalance } from '/src/core/percentages.js';
import { createRng } from '/src/core/rng.js';
import { CARD_ODDS, countsOf, formatCardOdds, mostOf, normalizeCardOdds } from '/src/systems/card-odds.js';
import { CARD_KINDS, cardGroup, dealCards } from '/src/systems/cards.js';

const DEALS = 2000; // tried to work out the averages
const LARGEST_DEAL = MATCH.maxCrabs * Math.max(...CARDS.perPlayerOptions);

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

/** How many times each card comes in a deal, on average, in all ('red-knife') and with each number of items ('red-knife:3'). The maximums make it differ from the chances. */
function averages(odds, cards) {
  const rng = createRng(1);
  const seen = Object.fromEntries(CARD_KINDS.flatMap((kind) => [kind, ...countsOf(kind).map((n) => `${kind}:${n}`)]).map((id) => [id, 0]));
  for (let i = 0; i < DEALS; i++) {
    for (const { kind, count } of dealCards(cards, rng, odds)) for (const id of [kind, `${kind}:${count}`]) seen[id] += 1 / DEALS;
  }
  return seen;
}

/**
 * @param {HTMLElement} el
 * @param {{t: (key: string) => string, draft: unknown, locked: string[], open: string[], onChange: () => void}} options
 *   draft: unsaved odds from before the page reloaded, if any. open: cards unfolded.
 *   onChange: something to keep changed (see state).
 */
export function createOddsPanel(el, { t, draft, locked, open, onChange }) {
  let saved = CARD_ODDS;
  let odds = structuredClone(saved);
  let message = '';
  if (draft) {
    try {
      odds = normalizeCardOdds(draft);
    } catch (err) {
      message = `Unsaved changes dropped: ${err.message}`; // the cards of the game changed since
    }
  }
  const locks = new Set(locked);
  const unfolded = new Set(open);
  let cards = MATCH.maxCrabs; // in the deal the averages are for
  /** @type {(() => void)[]} Bring each control up to date. */
  let syncs = [];
  /** The percentages when a drag starts: the others keep their proportions all along it. */
  let base = null;

  const isDirty = () => formatCardOdds(odds) !== formatCardOdds(saved);
  const kindsOf = (group) => CARD_KINDS.filter((kind) => cardGroup(kind) === group);
  const chances = (group) => Object.fromEntries(kindsOf(group).map((kind) => [kind, odds.cards[kind].chance]));

  /** One percentage: lock, slider and number. */
  function percentage(id, name, siblings, get, setAll) {
    const lock = make('input', { type: 'checkbox', checked: locks.has(id), title: `Lock ${name}: it does not move when another one changes`, ariaLabel: `Lock ${name}` });
    const range = make('input', { type: 'range', min: 0, max: 100, step: 0.5, ariaLabel: `${name}, %` });
    const number = make('input', { type: 'number', min: 0, max: 100, step: 0.1, ariaLabel: `${name}, %` });
    const set = (value) => {
      base ??= get();
      setAll(rebalance(base, id, value, siblings.filter((s) => locks.has(s))));
      changed();
    };
    lock.addEventListener('change', () => {
      if (lock.checked) locks.add(id);
      else locks.delete(id);
      changed();
    });
    range.addEventListener('input', () => set(range.valueAsNumber));
    range.addEventListener('change', () => ((base = null), changed()));
    number.addEventListener('change', () => (set(number.valueAsNumber), (base = null), changed()));
    syncs.push(() => {
      const free = siblings.some((s) => s !== id && !locks.has(s));
      lock.disabled = siblings.length === 1;
      range.disabled = number.disabled = locks.has(id) || !free;
      range.value = number.value = String(get()[id]);
    });
    return [lock, range, number];
  }

  function groupRows(group) {
    const name = t(`card.group.${group}`);
    const average = make('output');
    const setGroups = (values) => (odds.groups = values);
    const head = make('div', { className: 'odds-row group' }, make('strong', { textContent: name }), ...percentage(group, name, Object.keys(CARDS.groups), () => odds.groups, setGroups), make('span'), average);
    head.style.color = CARDS.groups[group].border;
    const kinds = kindsOf(group);
    syncs.push(() => (average.textContent = sum(kinds.map((k) => perDeal[k])).toFixed(2)));
    const setCards = (values) => Object.entries(values).forEach(([kind, chance]) => (odds.cards[kind].chance = chance));
    return [head, ...kinds.flatMap((kind) => cardRows(kind, percentage(kind, t(`card.${kind}.name`), kinds, () => chances(group), setCards)))];
  }

  /** A maximum (empty: no limit) and the average it gives. @param {string} id In the averages. */
  function maximum(id, name, get, set) {
    const max = make('input', { type: 'number', min: 1, step: 1, placeholder: '∞', ariaLabel: `${name}, most times in a deal`, title: `${name}: most times in one deal. Empty: no limit` });
    const average = make('output');
    max.addEventListener('change', () => {
      set(max.value === '' ? null : Math.max(1, Math.round(max.valueAsNumber) || 1));
      changed();
    });
    syncs.push(() => {
      max.value = get() ?? '';
      average.textContent = perDeal[id].toFixed(2);
    });
    return [max, average];
  }

  /** A card and, folded under it, each number of items it can have. */
  function cardRows(kind, controls) {
    const name = t(`card.${kind}.name`);
    const total = maximum(kind, name, () => odds.cards[kind].max, (max) => (odds.cards[kind].max = max));
    const counts = countsOf(kind);
    if (counts.length === 1) return [make('div', { className: 'odds-row' }, make('span', { textContent: name }), ...controls, ...total)];
    const fold = make('button', { className: 'fold', title: 'A maximum for each number of items' });
    const rows = counts.map((n) => {
      const setMax = (max) => {
        const { [n]: _, ...others } = odds.cards[kind].maxByCount;
        odds.cards[kind].maxByCount = max === null ? others : { ...others, [n]: max };
      };
      return make('div', { className: 'odds-row count' }, make('span', { textContent: `with ${n}` }), ...maximum(`${kind}:${n}`, `${name} with ${n}`, () => odds.cards[kind].maxByCount[n], setMax));
    });
    fold.addEventListener('click', () => {
      if (!unfolded.delete(kind)) unfolded.add(kind);
      sync();
      onChange();
    });
    syncs.push(() => {
      const isOpen = unfolded.has(kind);
      const limits = Object.keys(odds.cards[kind].maxByCount).length;
      fold.textContent = `${isOpen ? '▾' : '▸'} ${name}${limits && !isOpen ? ' *' : ''}`; // *: there are limits inside
      fold.ariaExpanded = String(isOpen);
      for (const row of rows) row.hidden = !isOpen;
    });
    return [make('div', { className: 'odds-row' }, fold, ...controls, ...total), ...rows];
  }

  const sum = (list) => list.reduce((total, v) => total + v, 0);
  /** @type {Record<string, number>} */
  let perDeal = {};
  const note = make('p', { className: 'hint' });
  const status = make('span', { className: 'hint' });
  status.setAttribute('role', 'status');
  const save = make('button', { className: 'small', textContent: 'Save to the game' });
  const undo = make('button', { className: 'small', textContent: 'Undo changes' });

  /** Bring the panel up to date with the odds. */
  function sync() {
    perDeal = averages(odds, cards);
    for (const update of syncs) update();
    // The cards that can come and how many the maximums allow.
    const allowed = sum(CARD_KINDS.filter((k) => odds.cards[k].chance > 0 && odds.groups[cardGroup(k)] > 0).map((k) => mostOf(odds, k)));
    note.textContent = allowed < LARGEST_DEAL ? `The maximums allow ${allowed} cards, and a deal can have up to ${LARGEST_DEAL}: past ${allowed}, they start again.` : '';
    const dirty = isDirty();
    save.disabled = undo.disabled = !dirty;
    status.textContent = message || (dirty ? 'Unsaved changes' : 'Saved: the game has these odds');
  }

  function changed() {
    message = '';
    sync();
    onChange();
  }

  save.addEventListener('click', async () => {
    const sent = structuredClone(odds);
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
    odds = structuredClone(saved);
    changed();
  });

  /** Build the rows (again when the language changes). */
  function build() {
    syncs = [];
    const titles = ['Card', '🔒', 'Chance in its group', '%', 'Max', 'Average'].map((textContent) => make('span', { textContent }));
    el.replaceChildren(
      make('div', { className: 'odds-row titles' }, ...titles),
      ...Object.keys(CARDS.groups).flatMap(groupRows),
      make('p', { className: 'hint', textContent: 'Moving a percentage shares the rest out among the others that are not locked. Max: most times a card comes in one deal, whatever its number of items (empty: no limit); unfold a card (▸) for a maximum with each number, both count (*: it has some). Average: how many come in a deal of this size, with everything counted.' }),
      note,
      make('div', { className: 'odds-actions' }, save, undo, status)
    );
    sync();
  }

  return {
    build,
    /** The odds being edited. */
    odds: () => odds,
    /** What to keep if the page reloads: the odds not saved yet (null: none), the locks and the cards unfolded. */
    state: () => ({ draft: isDirty() ? odds : null, locked: [...locks], open: [...unfolded] }),
    /** @param {number} n Cards in the deal the averages are for. */
    setCards(n) {
      if (n === cards) return;
      cards = n;
      sync();
    }
  };
}
