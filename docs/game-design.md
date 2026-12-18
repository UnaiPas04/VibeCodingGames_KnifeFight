# Knife Fight

<!-- Prototype brief. Keep it to one page. -->

## Pitch

A knife fight game. First step: a circle the player moves around the arena.

## Question this prototype answers

Does moving the circle with WASD feel responsive and pleasant?

## Core verb

Move.

## Controls

| Action | Keyboard       | Gamepad      | Touch |
| ------ | -------------- | ------------ | ----- |
| Move   | WASD / arrows  | D-pad        | -     |
| Pause  | Esc / P        | Start        | -     |

## Core loop

Title → move the circle freely in the arena → pause or back to menu.

## Win and lose conditions

None yet.

## Players

Single-player for now (online rooms removed; can be re-added, see `.claude/templates/game-2d/MODULES.md`).

## Signals

- **Keep if:** movement feels immediate and the circle never leaves the arena.
- **Kill if:** movement feels slippery or sluggish after retuning.
- **Timebox:** one session.

## Cut list

Knives, enemies, combat, score, sound effects for gameplay, art.

## Tuning

- `PLAYER.radius`: size of the circle.
- `PLAYER.speed`: top speed (units per second).
- `PLAYER.accel`: how fast it reaches top speed and stops.

## Log

| Date       | Change or playtest              | Result (keep / kill / retune) |
| ---------- | ------------------------------- | ----------------------------- |
| 2026-12-18 | First build: circle moves with WASD | -                         |
