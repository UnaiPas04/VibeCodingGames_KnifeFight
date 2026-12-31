// The kinds of enemies of the combat: creatures that fight the crabs, with a line of their own in
// the results (systems/stats.js). To add one: its kind here, its look in ui/portraits.js, its name
// in src/i18n/locales (enemy.<kind>), and these events from its own module (like systems/urchins.js):
// - { type: 'enemy-spawn', enemy }: one came.
// - any event with { enemy, crab, damage }: it hurt a crab.
// - { type: 'death', crab, by: null, enemy }: it killed a crab.
// - { type: 'enemy-hit', enemy, attacker, damage }: a crab hurt it (nothing hurts the urchins).

export const ENEMY_KINDS = /** @type {const} */ (['urchin']);

/** @typedef {typeof ENEMY_KINDS[number]} EnemyKind */
