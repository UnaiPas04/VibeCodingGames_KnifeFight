// Card preview (development tool, never shipped with the game): every card there is, or the deals
// of a match one by one, drawn with the game's own card view, styles and rules, and a panel with the
// piles the cards come from (piles-panel.js). Opened with `npm run cards`; it reloads when a file of
// the game changes, and keeps its settings and the piles not saved yet.

import { CARDS, CRAB_COLORS, MATCH } from '/src/config.js';
import { createRng } from '/src/core/rng.js';
import { LANGUAGES, createI18n } from '/src/i18n/i18n.js';
import { fullPile } from '/src/systems/card-piles.js';
import { CARD_KINDS, cardGroup, createPiles, dealCards } from '/src/systems/cards.js';
import { createCardView, markTaken } from '/src/ui/card-view.js';
import { createPilesPanel } from './piles-panel.js';

const KEY = 'card-preview';
const settings = { language: 'en', locked: [], draft: null, perPlayer: CARDS.perPlayer, players: MATCH.maxCrabs, round: 1, seed: 1, taken: false, view: 'all', zoom: 1.5, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
const $ = (id) => document.getElementById(id);
const i18n = await createI18n({ storage: { get: (key, fallback) => settings[key] ?? fallback, set: (key, value) => void (settings[key] = value) } });

const panel = createPilesPanel($('piles'), {
  t: i18n.t,
  draft: settings.draft,
  locked: settings.locked,
  onChange: () => (Object.assign(settings, panel.state()), render())
});

/** @param {import('/src/systems/cards.js').Card[]} cards @param {string} [className] */
function row(cards, className = '') {
  const el = document.createElement('div');
  el.className = `card-picker ${className}`;
  cards.forEach((card, i) => {
    const button = createCardView(i18n.t, card);
    if (settings.taken) markTaken(button, { place: i + 1, color: CRAB_COLORS[i % CRAB_COLORS.length] });
    el.append(button);
  });
  return el;
}

/** Every number of items a kind can show. */
const cardsOf = (kind) => {
  const { min, max } = CARDS.kinds[kind];
  return Array.from({ length: max - min + 1 }, (_, i) => ({ kind, count: min + i }));
};

/** The deal of a round: the ones before it are dealt too, because they share the piles. */
function dealOf(round, count) {
  const piles = createPiles(panel.piles());
  const rng = createRng(settings.seed);
  let cards = [];
  for (let i = 0; i < round; i++) cards = dealCards(count, rng, piles);
  const title = document.createElement('h2');
  title.append(`Deal ${round} of the match. Left in the piles:`);
  for (const group of Object.keys(CARDS.groups)) {
    const pile = document.createElement('span');
    pile.className = 'left';
    pile.style.color = CARDS.groups[group].border;
    const full = fullPile(piles.setup, group).length;
    pile.textContent = `${i18n.t(`card.group.${group}`)} ${piles.left[group].length || full}/${full}`; // one that ran out is filled again
    title.append(pile);
  }
  return [title, row(cards, 'deal')];
}

function render() {
  localStorage.setItem(KEY, JSON.stringify(settings));
  const deal = settings.view === 'deal';
  const count = settings.players * settings.perPlayer;
  $('again').hidden = $('next').hidden = !deal;
  $('count').textContent = `${count} cards`;
  panel.setCards(count);
  $('players-value').textContent = settings.players;
  $('zoom-value').textContent = `${settings.zoom}x`;
  $('cards').style.zoom = settings.zoom;
  if (deal) {
    $('cards').replaceChildren(...dealOf(settings.round, count));
    return;
  }
  $('cards').replaceChildren(
    ...Object.keys(CARDS.groups).flatMap((group) => {
      const title = document.createElement('h2');
      title.textContent = i18n.t(`card.group.${group}`);
      title.style.color = CARDS.groups[group].border;
      return [title, row(CARD_KINDS.filter((kind) => cardGroup(kind) === group).flatMap(cardsOf))];
    })
  );
}

$('language').append(...LANGUAGES.map((l) => new Option(l.name, l.code)));
$('language').value = i18n.language;
$('players').max = MATCH.maxCrabs;
$('perPlayer').append(...CARDS.perPlayerOptions.map((n) => new Option(n, n)));
for (const id of ['perPlayer', 'players', 'view', 'zoom']) $(id).value = settings[id];
$('taken').checked = settings.taken;

$('language').addEventListener('change', async () => {
  await i18n.setLanguage($('language').value);
  panel.build();
  render();
});
for (const id of ['perPlayer', 'players', 'zoom']) $(id).addEventListener('input', () => ((settings[id] = Number($(id).value)), render()));
$('view').addEventListener('change', () => ((settings.view = $('view').value), render()));
$('taken').addEventListener('change', () => ((settings.taken = $('taken').checked), render()));
$('next').addEventListener('click', () => (settings.round++, render()));
$('again').addEventListener('click', () => (settings.seed++, (settings.round = 1), render()));
panel.build();
render();
