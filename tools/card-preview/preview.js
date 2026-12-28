// Card preview (development tool, never shipped with the game): every card there is, or a random
// deal, drawn with the game's own card view, styles and rules, and a panel with the odds of each card
// (odds-panel.js). Opened with `npm run cards`; it reloads when a file of the game changes, and keeps
// its settings and the odds not saved yet.

import { CARDS, CRAB_COLORS, MATCH } from '/src/config.js';
import { createRng } from '/src/core/rng.js';
import { LANGUAGES, createI18n } from '/src/i18n/i18n.js';
import { CARD_KINDS, cardGroup, dealCards } from '/src/systems/cards.js';
import { createCardView } from '/src/ui/card-view.js';
import { createOddsPanel } from './odds-panel.js';

const KEY = 'card-preview';
const settings = { language: 'en', locked: [], open: [], draft: null, perPlayer: CARDS.perPlayer, players: MATCH.maxCrabs, seed: 1, taken: false, view: 'all', zoom: 1.5, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
const $ = (id) => document.getElementById(id);
const i18n = await createI18n({ storage: { get: (key, fallback) => settings[key] ?? fallback, set: (key, value) => void (settings[key] = value) } });

const panel = createOddsPanel($('odds'), {
  t: i18n.t,
  draft: settings.draft,
  locked: settings.locked,
  open: settings.open,
  onChange: () => (Object.assign(settings, panel.state()), render())
});

/** @param {import('/src/systems/cards.js').Card[]} cards @param {string} [className] */
function row(cards, className = '') {
  const el = document.createElement('div');
  el.className = `card-picker ${className}`;
  el.append(...cards.map((card, i) => createCardView(i18n.t, card, settings.taken ? { place: i + 1, color: CRAB_COLORS[i % CRAB_COLORS.length] } : null)));
  return el;
}

/** Every number of items a kind can show. */
const cardsOf = (kind) => {
  const { min, max } = CARDS.kinds[kind];
  return Array.from({ length: max - min + 1 }, (_, i) => ({ kind, count: min + i }));
};

function render() {
  localStorage.setItem(KEY, JSON.stringify(settings));
  const deal = settings.view === 'deal';
  const count = settings.players * settings.perPlayer;
  $('again').hidden = !deal;
  $('count').textContent = `${count} cards`;
  panel.setCards(count);
  $('players-value').textContent = settings.players;
  $('zoom-value').textContent = `${settings.zoom}x`;
  $('cards').style.zoom = settings.zoom;
  if (deal) {
    $('cards').replaceChildren(document.createElement('h2'), row(dealCards(count, createRng(settings.seed), panel.odds()), 'deal'));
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
$('again').addEventListener('click', () => (settings.seed++, render()));
panel.build();
render();
