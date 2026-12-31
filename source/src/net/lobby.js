// Room lobby: create or join a room, pick your name and color (the color list opens from the
// "Change color" button; colors other people took are crossed out), mark ready; the host (admin) adds and removes bots, sets their difficulty (one by
// one or all at once), picks which trials (Phase B) the match plays, how long each combat lasts, whether sea urchins come and since which round, and how many cards everyone gets, and starts it. Bots are grey
// with a fixed name.
// Lineup rules (unique colors, the 10-crab limit) live in systems/lineup.js; this file is the UI.
// The room stays open between matches; it is left only through leaveRoom().

import { BOT_LEVELS, CARDS, CRAB, CRAB_COLORS, MATCH, ROUNDS, URCHINS } from '../config.js';
import { BOT_LEVEL_NAMES } from '../systems/bot.js';
import { cleanCardsPerPlayer } from '../systems/cards.js';
import { cleanCombatTime } from '../systems/match.js';
import { TRIAL_KINDS, cleanTrialKinds, toggleTrialKind } from '../systems/trial.js';
import {
  addBot,
  buildLineup,
  canPickColor,
  cleanName,
  fixBots,
  freeName,
  humanColorFix,
  humanNameFix,
  removeBot,
  setAllBotLevels,
  setBotLevel,
  startProblem,
  takenColors
} from '../systems/lineup.js';
import { cleanUrchinRound, cleanUrchinsOn } from '../systems/urchins.js';
import { createCrabAvatars } from '../ui/crab-avatars.js';
import { createRoom, joinRoom, normalizeCode } from './room.js';
import { APP_ID, NET, leaveRoom, session } from './session.js';
import { VERSION, commitOf, compareVersions, reloadFresh } from './version.js';

/** Error codes with a translated message (key: net.error.<code>). */
const KNOWN_ERRORS = ['room-full', 'room-not-found', 'host-left', 'load-failed', 'relay-failed', 'peer-connect-failed'];

/** @typedef {import('../systems/lineup.js').Bot} Bot */

/**
 * The one-value settings of the match: the host's choice is remembered and sent under `name`.
 * `clean` turns anything (from the network or storage, null if nothing) into a valid value.
 * @type {{key: 'combatTime' | 'cardsPerPlayer' | 'urchinsOn' | 'urchinRound', name: string, clean: (value: unknown) => number | boolean}[]}
 */
const SETTINGS = [
  { key: 'combatTime', name: 'combat-time', clean: cleanCombatTime },
  { key: 'cardsPerPlayer', name: 'cards-per-player', clean: cleanCardsPerPlayer },
  { key: 'urchinsOn', name: 'urchins', clean: cleanUrchinsOn },
  { key: 'urchinRound', name: 'urchin-round', clean: cleanUrchinRound }
];
/** The settings as they go in the start message. */
const settingValues = () => Object.fromEntries(SETTINGS.map(({ key }) => [key, session[key]]));

/** @param {import('../main.js').Game} game */
export function createLobbyScene(game) {
  const { ui, t } = game;
  const root = /** @type {HTMLElement} */ (document.querySelector('[data-screen="lobby"]'));
  const $ = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (root.querySelector(sel));
  const nameInput = /** @type {HTMLInputElement} */ ($('[data-field="name"]'));
  const codeInput = /** @type {HTMLInputElement} */ ($('[data-field="code"]'));
  // Keep only the letters of the code while typing or pasting, as capitals ("kfm tq", "KFM-TQ" -> "KFMTQ").
  codeInput.addEventListener('input', () => {
    const clean = normalizeCode(codeInput.value);
    if (clean !== codeInput.value) codeInput.value = clean;
  });
  const allLevels = /** @type {HTMLSelectElement} */ ($('[data-field="all-levels"]'));
  const lineupList = $('[data-lineup]');
  const crabs = createCrabAvatars();
  const trialPicks = $('[data-trial-picks]');
  const combatTime = /** @type {HTMLSelectElement} */ ($('[data-field="combat-time"]'));
  const cardsPerPlayer = /** @type {HTMLSelectElement} */ ($('[data-field="cards-per-player"]'));
  const urchinsToggle = /** @type {HTMLButtonElement} */ ($('[data-action="urchins-toggle"]'));
  const urchinRound = /** @type {HTMLSelectElement} */ ($('[data-field="urchin-round"]'));
  const palette = $('[data-palette]');
  const colorToggle = $('[data-action="color-toggle"]');
  const statusLine = $('[data-bind="lobby-status"]');
  const readyButton = $('[data-action="room-ready"]');
  const startButton = /** @type {HTMLButtonElement} */ ($('[data-action="room-start"]'));
  /** What the waiting screen shows while a room opens: '' (not waiting), 'create' or 'join'. */
  let waiting = '';
  /** Counts connection attempts: a room that opens after its attempt was dropped is left. */
  let attempt = 0;
  /** True while the status line explains why the match cannot start (kept up to date, cleared when solved). */
  let showsStartProblem = false;

  /**
   * The line under the buttons: notices, and errors in the error color.
   * @param {string} text
   * @param {boolean} [error]
   */
  const status = (text, error = false) => {
    ui.set('lobby-status', text);
    statusLine.classList.toggle('error', error && !!text);
    showsStartProblem = false;
  };
  /**
   * Copy a text (invite link, room code) and say so; without clipboard access, show it to copy by hand.
   * @param {string} text
   * @param {string} doneKey Text key of the notice.
   */
  async function copy(text, doneKey) {
    try {
      await navigator.clipboard.writeText(text);
      status(t(doneKey));
    } catch {
      status(text); // no clipboard access (insecure page, permission denied): shown instead
    }
  }
  /** Why the host cannot start yet, as a translated text ('' when it can). */
  function startProblemText() {
    const room = session.room;
    if (!room) return '';
    const problem = startProblem(room.players, room.hostId, session.bots.length);
    if (!problem) return '';
    return problem.code === 'alone' ? t('lobby.status.need-two') : t('lobby.status.wait-ready', { names: problem.names.join(', ') });
  }
  /** Translated message for an error code, or the raw message. @param {{code?: string, message?: string}} err */
  const errorText = (err) => (err.code && KNOWN_ERRORS.includes(err.code) ? t(`net.error.${err.code}`) : err.message ?? '');
  const botName = (/** @type {number} */ n) => t('lobby.bot-name', { n });
  const humans = () => (session.room?.players ?? []).map((p) => ({ id: p.id, name: p.name, color: p.color }));

  // ---- Host: bots ----

  /** Host: set the bots (kept valid for the current people) and tell everyone. @param {Bot[]} next */
  function setBots(next) {
    const room = session.room;
    if (!room?.isHost) return;
    session.bots = fixBots(humans(), next);
    room.send('bots', session.bots);
    render();
  }

  /** Guests: accept the host's bot list, keeping only well-formed entries. @param {any} list */
  function receiveBots(list) {
    if (!Array.isArray(list)) return;
    session.bots = list
      .filter((b) => typeof b?.id === 'string' && BOT_LEVEL_NAMES.includes(b.level))
      .slice(0, MATCH.maxCrabs)
      .map((b) => ({ id: b.id, name: cleanName(b.name, '?'), level: b.level }));
    render();
  }

  // ---- Host: trials ----

  /** Host: set the trials of the next match, remember them and tell everyone. @param {string[]} next */
  function setTrials(next) {
    const room = session.room;
    if (!room?.isHost) return;
    session.trials = cleanTrialKinds(next);
    game.storage.set('trials', session.trials); // the admin's choice is kept for the next room
    room.send('trials', session.trials);
    render();
  }

  /** One toggle per trial: the admin turns them on and off; guests only see the choice. */
  function renderTrials() {
    const room = /** @type {import('./room.js').Room} */ (session.room);
    keepFocus(trialPicks, () =>
      trialPicks.replaceChildren(
        ...TRIAL_KINDS.map((kind) => {
          const button = document.createElement('button');
          button.className = 'small trial-pick';
          button.textContent = t(`trial.${kind}.name`);
          button.dataset.key = `trial-${kind}`;
          button.setAttribute('aria-pressed', String(session.trials.includes(kind)));
          button.disabled = !room.isHost;
          button.addEventListener('click', () => setTrials(toggleTrialKind(session.trials, kind)));
          return button;
        })
      )
    );
    ui.set('trials-note', session.trials.length ? '' : t('lobby.no-trials'));
  }

  // ---- Host: the other settings ----

  /** Copy a setting into the session, made valid. @param {typeof SETTINGS[number]} setting @param {unknown} value */
  const keep = ({ key, clean }, value) => void Object.assign(session, { [key]: clean(value) });

  /** Host: change a setting, remember it for the next room and tell everyone. @param {typeof SETTINGS[number]['key']} key @param {unknown} value */
  function set(key, value) {
    const room = session.room;
    const setting = SETTINGS.find((s) => s.key === key);
    if (!room?.isHost || !setting) return;
    keep(setting, value);
    game.storage.set(setting.name, session[key]);
    room.send(setting.name, session[key]);
    render();
  }

  /** The admin picks; guests only see the choice. The urchins' round is locked while they are off. */
  function renderSettings() {
    const isHost = !!session.room?.isHost;
    combatTime.value = String(session.combatTime);
    cardsPerPlayer.value = String(session.cardsPerPlayer);
    urchinRound.value = String(session.urchinRound);
    urchinsToggle.textContent = t(session.urchinsOn ? 'lobby.yes' : 'lobby.no');
    urchinsToggle.setAttribute('aria-pressed', String(session.urchinsOn));
    for (const control of [combatTime, cardsPerPlayer, urchinsToggle]) control.disabled = !isHost;
    urchinRound.disabled = !isHost || !session.urchinsOn;
    urchinRound.closest('label')?.classList.toggle('off', !session.urchinsOn);
  }

  // ---- Drawing ----

  function render() {
    const room = session.room;
    $('[data-lobby-wait]').hidden = !waiting;
    $('[data-lobby-join]').hidden = !!room || !!waiting;
    $('[data-lobby-room]').hidden = !room || !!waiting;
    if (waiting) ui.set('lobby-wait', t(waiting === 'create' ? 'lobby.creating' : 'lobby.joining'));
    if (!room || waiting) return;
    ui.set('room-code', room.code);
    renderVersionWarning();
    keepFocus(lineupList, () => lineupList.replaceChildren(...room.players.map(humanRow), ...session.bots.map(botRow)));
    renderPalette();
    renderTrials();
    renderSettings();
    $('[data-host-tools]').hidden = !room.isHost;
    const total = room.players.length + session.bots.length;
    /** @type {HTMLButtonElement} */ ($('[data-action="bot-add"]')).disabled = total >= MATCH.maxCrabs;
    // Start stays clickable: pressing it too early explains why under the buttons.
    const problem = startProblemText();
    startButton.hidden = !room.isHost;
    startButton.setAttribute('aria-disabled', String(!!problem));
    if (showsStartProblem) {
      status(problem, true);
      showsStartProblem = !!problem;
    }
    readyButton.hidden = room.isHost;
    const me = room.players.find((p) => p.id === room.selfId);
    /** @type {HTMLElement} */ ($('[data-my-color]')).style.background = me?.color ?? '';
    readyButton.setAttribute('aria-pressed', String(!!me?.ready));
    if (document.activeElement !== nameInput && me) nameInput.value = me.name;
  }

  /** The version of the game in the host's page. @param {import('./room.js').Room} room */
  const hostVersion = (room) => room.players.find((p) => p.id === room.hostId)?.version ?? '';

  /** Guests: my page has another version of the game than the host's. Reloading helps unless mine is the newer one. */
  function renderVersionWarning() {
    const room = /** @type {import('./room.js').Room} */ (session.room);
    const host = hostVersion(room);
    const result = compareVersions(VERSION, host);
    $('[data-version-warning]').hidden = result === 'same';
    if (result === 'same') return;
    const name = (/** @type {string} */ version) => commitOf(version) || t('lobby.version.unknown');
    ui.set('version-warning', t(`lobby.version.${result}`, { mine: name(VERSION), host: name(host) }));
    $('[data-action="room-reload"]').hidden = result === 'newer';
  }

  /** @param {import('./room.js').Player} p */
  function humanRow(p) {
    const room = /** @type {import('./room.js').Room} */ (session.room);
    const li = document.createElement('li');
    li.style.setProperty('--player', p.color);
    const isOther = compareVersions(p.version, hostVersion(room)) !== 'same';
    const tags = [p.id === room.hostId && t('net.tag-host'), p.id === room.selfId && t('net.tag-you'), isOther && `⚠ ${t('lobby.version.tag')}`].filter(Boolean).join(', ');
    li.append(crabs.element(p.id, p.color, true), label(`${p.name}${tags ? ` (${tags})` : ''}${p.ready || p.id === room.hostId ? ' ✓' : ''}`));
    return li;
  }

  /** Bots: grey, fixed name; the host picks the difficulty or removes them. @param {Bot} b */
  function botRow(b) {
    const room = /** @type {import('./room.js').Room} */ (session.room);
    const li = document.createElement('li');
    li.style.setProperty('--player', CRAB.botColor);
    li.append(crabs.element(b.id, CRAB.botColor, BOT_LEVELS[b.level].armed));
    if (!room.isHost) {
      li.append(label(`${b.name} (${t(`bots.${b.level}`)})`));
      return li;
    }
    const level = levelSelect(b.level);
    level.dataset.key = `level-${b.id}`;
    level.setAttribute('aria-label', `${t('menu.bot-level')}: ${b.name}`);
    level.addEventListener('change', () => setBots(setBotLevel(session.bots, b.id, /** @type {any} */ (level.value))));
    const remove = document.createElement('button');
    remove.className = 'small';
    remove.textContent = '✕';
    remove.dataset.key = `remove-${b.id}`;
    remove.setAttribute('aria-label', `${t('lobby.remove-bot')}: ${b.name}`);
    remove.addEventListener('click', () => setBots(removeBot(session.bots, b.id)));
    li.append(label(b.name), level, remove);
    return li;
  }

  /** @param {string} text */
  function label(text) {
    const el = document.createElement('span');
    el.className = 'who';
    el.textContent = text;
    return el;
  }

  /** My color: colors other people took are crossed out and cannot be picked. */
  function renderPalette() {
    const room = /** @type {import('./room.js').Room} */ (session.room);
    const people = humans();
    const taken = takenColors(people, room.selfId);
    const mine = people.find((p) => p.id === room.selfId)?.color;
    keepFocus(palette, () =>
      palette.replaceChildren(
        ...CRAB_COLORS.map((color, i) => {
          const button = document.createElement('button');
          const isTaken = taken.includes(color);
          button.className = `swatch${isTaken ? ' taken' : ''}`;
          button.style.background = color;
          button.style.setProperty('--swatch', color); // the halo of the picked color
          button.dataset.key = `color-${i}`;
          button.setAttribute('aria-label', `${t('lobby.color')} ${i + 1}${isTaken ? ` (${t('lobby.color-taken')})` : ''}`);
          button.setAttribute('aria-pressed', String(color === mine));
          button.disabled = isTaken;
          button.addEventListener('click', () => pickColor(color));
          return button;
        })
      )
    );
  }

  /** @param {string} color */
  function pickColor(color) {
    const room = session.room;
    if (!room || !canPickColor(humans(), room.selfId, color)) return;
    room.setProfile({ color });
    game.storage.set('color', color); // remembered for the next room
    showPalette(false);
    colorToggle.focus();
  }

  /** Open or close the color list. @param {boolean} open */
  function showPalette(open) {
    palette.hidden = !open;
    colorToggle.setAttribute('aria-expanded', String(open));
  }

  /** @param {string} value */
  function levelSelect(value) {
    const select = document.createElement('select');
    for (const level of BOT_LEVEL_NAMES) select.append(new Option(t(`bots.${level}`), level, false, level === value));
    return select;
  }

  // ---- Room lifecycle ----

  /** Listeners that live as long as the room. @param {import('./room.js').Room} room */
  function attach(room) {
    session.room = room;
    session.bots = [];
    session.trials = room.isHost ? cleanTrialKinds(game.storage.get('trials', TRIAL_KINDS)) : [];
    for (const setting of SETTINGS) keep(setting, room.isHost ? game.storage.get(setting.name, null) : null);
    showPalette(false);
    const onRoster = () => {
      const fix = humanColorFix(humans(), room.selfId);
      if (fix) room.setProfile({ color: fix });
      const nameFix = humanNameFix(humans(), room.selfId); // "Player" taken -> "Player 2"
      if (nameFix) room.setProfile({ name: nameFix });
      if (room.isHost) {
        const fixed = fixBots(humans(), session.bots);
        session.bots = fixed;
        room.send('bots', fixed); // also brings new guests up to date
        room.send('trials', session.trials);
        for (const { key, name } of SETTINGS) room.send(name, session[key]);
      }
      if (game.scenes.current === lobby) render();
    };
    room.onRoster(onRoster);
    room.on('bots', (list, from) => from === room.hostId && receiveBots(list));
    for (const setting of SETTINGS) {
      room.on(setting.name, (value, from) => {
        if (from !== room.hostId) return;
        keep(setting, value);
        if (game.scenes.current === lobby) render();
      });
    }
    room.on('trials', (list, from) => {
      if (from !== room.hostId) return;
      session.trials = cleanTrialKinds(list);
      if (game.scenes.current === lobby) render();
    });
    room.onClosed((reason) => {
      if (session.room === room) session.room = null;
      if (reason === 'left') return; // we left on purpose: the caller already changed the screen
      game.scenes.switch(lobby);
      status(KNOWN_ERRORS.includes(reason) ? errorText({ code: reason }) : t('net.status.room-closed', { reason }), true);
    });
    room.onError((err) => status(errorText(err), true));
    // Guests follow the host into the match from any screen (lobby or results).
    room.on('start', (data, from) => {
      if (from === room.hostId) game.scenes.switch(game.sceneList.online, data);
    });
    onRoster();
    status('');
  }

  /**
   * Open a room behind the waiting screen. Leaving the lobby meanwhile drops the attempt.
   * @param {'create' | 'join'} kind
   * @param {() => Promise<import('./room.js').Room>} open
   */
  async function connect(kind, open) {
    if (waiting) return;
    const id = ++attempt;
    waiting = kind;
    status('');
    render();
    const wait = $('[data-lobby-wait] button');
    wait.focus();
    try {
      const shown = new Promise((resolve) => setTimeout(resolve, NET.minWaitMs));
      const room = await open();
      await shown;
      if (id !== attempt) return void room.leave(); // the player went back meanwhile
      attach(room);
    } catch (err) {
      if (id === attempt) status(errorText(/** @type {{code?: string, message: string}} */ (err)), true);
    } finally {
      if (id === attempt) {
        waiting = '';
        if (game.scenes.current === lobby) {
          render();
          (session.room ? nameInput : codeInput).focus();
        }
      }
    }
  }

  const options = () => ({
    appId: APP_ID,
    name: cleanName(game.storage.get('name', ''), t('net.default-name')),
    color: game.storage.get('color', CRAB_COLORS[0]),
    version: VERSION,
    maxUsers: NET.maxUsers
  });

  nameInput.maxLength = MATCH.nameLength;
  nameInput.addEventListener('change', () => {
    const cleaned = cleanName(nameInput.value, t('net.default-name'));
    game.storage.set('name', cleaned); // remembered for the next room as typed
    const room = session.room;
    const name = room ? freeName(cleaned, humans().filter((h) => h.id !== room.selfId).map((h) => h.name)) : cleaned;
    nameInput.value = name;
    room?.setProfile({ name });
  });
  combatTime.addEventListener('change', () => set('combatTime', combatTime.value));
  cardsPerPlayer.addEventListener('change', () => set('cardsPerPlayer', cardsPerPlayer.value));
  urchinRound.addEventListener('change', () => set('urchinRound', urchinRound.value));
  allLevels.addEventListener('change', () => {
    if (allLevels.value) setBots(setAllBotLevels(session.bots, /** @type {any} */ (allLevels.value)));
    allLevels.value = '';
  });

  /** Fill the "all bots" and the settings' selects (again when the language changes). */
  function fillAllLevels() {
    allLevels.replaceChildren(new Option(t('lobby.all-bots-pick'), ''), ...BOT_LEVEL_NAMES.map((l) => new Option(t(`bots.${l}`), l)));
    combatTime.replaceChildren(...ROUNDS.combatTimes.map((s) => new Option(t('lobby.seconds', { n: s }), String(s))));
    combatTime.value = String(session.combatTime);
    cardsPerPlayer.replaceChildren(...CARDS.perPlayerOptions.map((n) => new Option(String(n))));
    cardsPerPlayer.value = String(session.cardsPerPlayer);
    urchinRound.replaceChildren(...URCHINS.fromRounds.map((n) => new Option(String(n))));
    urchinRound.value = String(session.urchinRound);
  }
  fillAllLevels();
  game.i18n.onChange(() => {
    fillAllLevels();
    if (game.scenes.current === lobby) render();
  });

  const lobby = {
    name: 'lobby',
    sea: true,
    /** @param {{join?: string, create?: boolean}} [data] */
    enter(data) {
      ui.show('lobby');
      status('');
      // Back from a match: guests must confirm again for the next one.
      const room = session.room;
      if (room && !room.isHost && room.players.find((p) => p.id === room.selfId)?.ready) room.setProfile({ ready: false });
      render();
      if (data?.create && !room) connect('create', () => createRoom(options()));
      if (data?.join && !room) {
        codeInput.value = data.join;
        connect('join', () => joinRoom(data.join ?? '', options()));
      }
      if (!session.room && !waiting) codeInput.focus();
    },
    exit() {
      // Leaving while a room opens drops that attempt (connect leaves the room when it arrives).
      if (waiting) {
        attempt++;
        waiting = '';
      }
    },
    update() {
      ui.navigate(game.input);
    },
    render() {
      crabs.draw(performance.now() / 1000);
    },
    debugState: () => ({
      room: session.room?.code ?? null,
      isHost: session.room?.isHost ?? false,
      players: session.room?.players.map((p) => ({ name: p.name, color: p.color, ready: p.ready })) ?? [],
      bots: session.bots.map((b) => ({ name: b.name, level: b.level })),
      trials: session.trials,
      ...settingValues()
    }),
    /** UI actions, merged into game.actions by install.js. */
    actions: {
      'room-join': () => {
        if (!codeInput.value.trim()) return status(t('net.status.type-code'), true);
        connect('join', () => joinRoom(codeInput.value, options()));
      },
      'room-copy': () => session.room && copy(session.room.inviteUrl, 'net.status.copied'),
      'room-copy-code': () => session.room && copy(session.room.code, 'net.status.code-copied'),
      'room-ready': () => {
        const room = session.room;
        const me = room?.players.find((p) => p.id === room.selfId);
        if (room && me) room.setProfile({ ready: !me.ready });
      },
      'room-reload': (/** @type {HTMLButtonElement} */ button) => {
        const url = session.room?.inviteUrl; // comes back to the same room
        if (!url) return;
        button.disabled = true; // the page is on its way out
        leaveRoom();
        reloadFresh(url);
      },
      'color-toggle': () => showPalette(palette.hidden),
      'urchins-toggle': () => set('urchinsOn', !session.urchinsOn),
      'bot-add': () => setBots(addBot(humans(), session.bots, botName)),
      'room-start': () => {
        const room = session.room;
        if (!room?.isHost) return;
        const problem = startProblemText();
        if (problem) {
          status(problem, true);
          showsStartProblem = true; // follows the room until solved
          return;
        }
        // The lineup fixes every crab's id on every machine.
        const data = { seed: Math.floor(Math.random() * 2 ** 31), lineup: buildLineup(humans(), session.bots), trials: session.trials, ...settingValues() };
        room.send('start', data);
        game.scenes.switch(game.sceneList.online, data);
      },
      'room-leave': () => {
        leaveRoom();
        game.scenes.switch(game.sceneList.title);
      }
    }
  };

  return lobby;
}

/**
 * Re-render a container without losing the focused control (keyboard and gamepad navigation,
 * or a half-typed bot name): controls are matched by their data-key.
 * @param {HTMLElement} container
 * @param {() => void} draw
 */
function keepFocus(container, draw) {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && container.contains(active) ? active.dataset.key : undefined;
  const typed = active instanceof HTMLInputElement ? active.value : null;
  draw();
  if (!key) return;
  const again = /** @type {HTMLElement | null} */ (container.querySelector(`[data-key="${key}"]`));
  if (!again) return;
  again.focus();
  if (again instanceof HTMLInputElement && typed !== null) again.value = typed;
}
