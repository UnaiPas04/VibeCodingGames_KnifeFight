// Installs online play into the game: lobby, match hint and results screens, the "Create room"
// and "Join room" buttons, the lobby/online/results scenes, their UI actions and #room=CODE links.
// Optional module: see .claude/templates/game-2d/MODULES.md.

import { createLobbyScene } from './lobby.js';
import { createOnlinePlayScene } from './online-play.js';
import { createOnlineResultsScene } from './online-results.js';
import { leaveRoom } from './session.js';

const NET_HTML = `
<div class="hud hud-net" data-net-hud hidden>
  <span class="hint" data-i18n="net.leave-hint"></span>
</div>
<section class="screen screen-wide" data-screen="lobby" hidden>
  <h2 data-i18n="net.title"></h2>
  <div class="stack" data-lobby-join>
    <label><span data-i18n="net.room-code"></span> <input data-field="code" autocapitalize="characters" autocomplete="off" spellcheck="false" /></label>
    <button data-action="room-join" data-i18n="net.join-room"></button>
    <button data-action="menu" data-i18n="net.back"></button>
  </div>
  <div class="stack waiting" data-lobby-wait hidden>
    <div class="spinner" aria-hidden="true"></div>
    <p data-bind="lobby-wait"></p>
    <button data-action="menu" data-i18n="net.back"></button>
  </div>
  <div class="stack lobby-room" data-lobby-room hidden>
    <div class="stack lobby-settings">
      <p class="room-line">
        <span data-i18n="net.room"></span> <b class="code" data-bind="room-code"></b>
        <button class="small" data-action="room-copy-code" data-i18n="net.copy-code"></button>
        <button class="small" data-action="room-copy" data-i18n="net.copy-link"></button>
      </p>
      <div class="version-warning" data-version-warning role="alert" hidden>
        <p data-bind="version-warning"></p>
        <button class="small" data-action="room-reload" data-i18n="lobby.version.reload"></button>
      </div>
      <div class="row name-row">
        <input data-field="name" autocomplete="off" data-i18n-attr="aria-label:net.your-name" />
        <button class="color-toggle" data-action="color-toggle" aria-expanded="false"><span class="swatch" data-my-color></span><span data-i18n="lobby.change-color"></span></button>
      </div>
      <div class="palette" data-palette hidden></div>
      <ul class="players lineup" data-lineup></ul>
      <div class="row" data-host-tools>
        <button data-action="bot-add" data-i18n="lobby.add-bot"></button>
        <label class="inline"><span data-i18n="lobby.all-bots"></span> <select data-field="all-levels"></select></label>
      </div>
      <div class="trial-picks">
        <span class="hint" data-i18n="lobby.trials"></span>
        <div class="row" data-trial-picks></div>
        <p class="hint" data-bind="trials-note"></p>
        <label class="inline"><span data-i18n="lobby.combat-time"></span> <select data-field="combat-time"></select></label>
        <div class="setting-pair">
          <label class="inline"><span data-i18n="lobby.urchins"></span> <button class="small trial-pick" data-action="urchins-toggle"></button></label>
          <label class="inline"><span data-i18n="lobby.urchin-round"></span> <select data-field="urchin-round"></select></label>
        </div>
        <label class="inline"><span data-i18n="lobby.cards-per-player"></span> <select data-field="cards-per-player"></select></label>
      </div>
    </div>
    <div class="row">
      <button data-action="room-ready" aria-pressed="false" data-i18n="net.ready"></button>
      <button data-action="room-start" data-i18n="net.start"></button>
      <button data-action="room-leave" data-i18n="net.leave-room"></button>
    </div>
  </div>
  <p class="hint" role="status" data-bind="lobby-status"></p>
</section>
<section class="screen screen-wide" data-screen="results" hidden>
  <h2 data-bind="results-title"></h2>
  <div class="match-stats-slot" data-match-stats></div>
  <button data-action="room-back" data-first-focus data-i18n="net.back-to-lobby"></button>
  <button data-action="menu" data-i18n="menu.main-menu"></button>
</section>`;

/** @param {import('../main.js').Game} game */
export function installMultiplayer(game) {
  const root = /** @type {HTMLElement} */ (document.getElementById('ui'));
  root.insertAdjacentHTML('beforeend', NET_HTML);

  // "Create room" and "Join room" on the title screen: a block of their own, after the tutorial's.
  root
    .querySelector('[data-screen="title"] [data-menu-tutorial]')
    ?.insertAdjacentHTML('afterend', '<div class="stack menu-block"><button data-action="room-create" data-i18n="lobby.create-room"></button><button data-action="room-open-join" data-i18n="lobby.join-room"></button></div>');
  game.i18n.apply(root); // translate the HTML just inserted

  const lobby = createLobbyScene(game);
  game.sceneList.lobby = lobby;
  game.sceneList.online = createOnlinePlayScene(game);
  game.sceneList.results = createOnlineResultsScene(game);

  const goToMenu = game.actions.menu;
  Object.assign(game.actions, lobby.actions, {
    'room-create': () => game.scenes.switch(lobby, { create: true }),
    'room-open-join': () => game.scenes.switch(lobby),
    'room-back': () => game.scenes.switch(lobby),
    // Going back to the main menu always leaves the room.
    menu: (/** @type {HTMLElement} */ button) => {
      leaveRoom();
      goToMenu(button);
    }
  });

  // Invite links: index.html#room=CODE opens the lobby and joins directly.
  const code = new URLSearchParams(location.hash.slice(1)).get('room');
  if (code) {
    history.replaceState(null, '', location.pathname + location.search);
    queueMicrotask(() => game.scenes.switch(lobby, { join: code }));
  }
}
