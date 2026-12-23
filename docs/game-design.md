# Knife Fight

<!-- Prototype brief. Keep the top part to one page; the full design follows below. -->

## Pitch

Crabs with knives fight in a circular arena. Every 20 seconds the fight pauses for a short mini-game (a "trial"); the trial ranking decides who picks first from a set of upgrade, food and punishment cards. Up to 10 players online.

## Question this prototype answers

**Step 1:** is Phase A combat (stab, slash, spin, shared cooldown, ammo) fun and readable against bots, and is a kill properly hard before upgrades?

**Step 2 (current):** does a short trial every 20 seconds break the fight in a good way (a breather with its own skill)? Which of the six trials are fun, fair and quick enough to keep (the room admin can play any mix of them)?

## Core verbs

Move, aim, stab, slash, spin. In a trial: click (current: move).

## Controls

| Action         | Keyboard / mouse         | Gamepad | Touch |
| -------------- | ------------------------ | ------- | ----- |
| Move           | WASD / arrows            | Stick   | -     |
| Aim            | Mouse position           | -       | -     |
| Stab           | Hold left button to aim, release to stab   | -       | -     |
| Slash          | Hold right button to aim, release to slash | -       | -     |
| Spin           | Keep turning the mouse wheel (its direction sets the turn) | -       | -     |
| Trial (click; current: move) | Left click; WASD / arrows | -       | -     |
| Card pick      | Click; or left/right (A/D) and Enter/Space | D-pad, A | -     |
| Pause          | Esc / P                  | Start   | -     |

## Core loop

Phase A combat (20 s) → Phase B trial → Phase C card pick → back to combat with the new effects. The match ends when one crab is left.

**Built so far:** Phase A combat and Phase B with all six trials, in online rooms (people plus bots the room admin adds); the last crab standing wins. In the room the admin picks which trials the match plays (all by default, remembered for the next room; none means combat only); each Phase B draws one of them, never the same one twice in a row. After each trial its ranking shows for a few seconds, then Phase C: everyone picks a card in ranking order, and combat resumes with the new effects.

## Players

Online room of up to 10 crabs (people and bots). The main menu has "Create room" and "Join room". In the room each person types a name and picks a color; colors another person took are crossed out and cannot be picked. Bots are all grey and named "Bot N"; the admin (room creator) adds or removes them and sets the difficulty of each one or of all at once. Names show above the crabs in the match.

The color palette is data (`source/assets/data/palette.json`, HSV with one decimal). Edit it with `npm run palette` (HSV or RGB sliders) (http://127.0.0.1:5182/); it needs at least one color per crab of a full room, all different.

## Bots

Bots fill matches so one person can playtest. They are meant to be simple, not smart.

- **Combat:** chase the nearest crab, circle around it, stab or slash in reach, spin now and then, go for heals when hurt.
- **Difficulty:** easy, normal or hard, set per bot in the room. Two practice levels have no knife: **static** (stays put) and **unarmed** (walks around, never attacks) (`BOT_LEVELS` in `config.js`: reaction time, aim error, attack and spin chances).
- **Trials:** bots act at random with a fixed success chance per trial and difficulty (`TRIALS.<trial>` in `config.js`), e.g. in the aim trial a bot throws 0.3-0.9 s after its knife comes back and hits 30% (easy), 40% (normal) or 55% (hard) of the time. Solo bot finish times (sim, normal): fishing ~6 s, aim ~9 s, reflex ~9 s, pairs ~11 s, current ~13 s, simon ~14 s. Card pick: a random card, 0.7-1.6 s after their turn starts.

## Signals

- **Keep if:** the three attacks feel distinct, spinning is a real choice (speed vs. no attacks), and fights last long enough for upgrades to matter.
- **Kill if:** spinning dominates every other option after retuning, or fights are an unreadable blur.
- **Timebox:** one session per step.

## Cut list (for now)

Bombs, art, sound for gameplay.

## Tuning

Every value is in `source/src/config.js`: `ARENA`, `CRAB`, `KNIFE`, `ATTACKS`, `AMMO`, `PICKUPS`, `BOT`, `MATCH`, `ROUNDS` (combat and ranking times), `TRIALS` (each trial, its bots and its look).

---

# Full design

## Phase A: Combat

- Each person controls a crab of a different color, chosen in the lobby. Lobby of at most 10 people, 14 colors to choose from.
- Circular map: a sand island in a ring of water, with waves and foam on the shore. Heals and furies drop in the center. Being in the water (the outer ring) gives +70% of base speed (was +50%, then +100%). The tide makes the island grow and shrink (shore from 70% to 90% of the radius, every 18 s of combat), so the fast water gets wider and narrower.
- **Heal:** green shrimp/krill, restores 15% of health (was 10% in the original brief).
- **Fury:** red crab claw, +100% ammo reload for 3 seconds.
- Two bars above each player: health in green and ammo in red (the same colors as the items).
- Move with WASD (with two opposite keys held, the last one pressed wins). The crab aims at the mouse.
- An attack released up to 0.25 s before it is allowed (cooldown, attack under way, spin) still fires as soon as it is.
- Mouse attacks are aimed: holding a button shows where the attack will land (dimmed if releasing would do nothing), releasing it attacks.
- Temporary speed bonuses (spin, slash hit, outer ring) add up as shares of the base speed.
- **Stab (left click):** straight line forward. Costs ammo. You cannot move while the knife travels. The enemy that is hit is lifted off the ground and cannot move nor attack until it lands (0.3 s). Aiming longer charges it: the reach grows evenly up to +75% after 2 s of holding the button (the preview grows with it).
- **Slash (right click):** an arc, less reach and damage than the stab. Costs ammo. Hitting a rival gives +50% speed and a cyan bubble shield (50% less damage, does not stack with the shield card: the stronger one counts) for 0.3 s. Aiming longer charges it like the stab: up to +50% reach, +50% cone (120 to 180 degrees) and twice the time of the speed bonus and shield (0.6 s) after 2 s.
- Both mouse attacks share a cooldown of about 0.8 s.
- **Spin (keep turning the mouse wheel; Space and Shift were dropped because of keyboard ghosting):** +100% speed and no mouse attacks while held. The crab spins fast with the knife straight forward, hitting everyone the knife touches (the knife turns with the crab). Every full turn (0.1 s for now) costs some ammo. With no ammo, the wheel does nothing until enough ammo has been reloaded (the ammo bar blinks meanwhile). A stun or a mouse attack only pauses the spin: it resumes while the wheel keeps turning.
- Health is much larger than damage: killing someone should be hard until upgrades stack up.
- **Knife contact rule:** whenever your body touches another player's knife you take damage once; the same knife hurts you again only after the contact ends and starts again. A knife hurts even when it is not attacking (walking into a claw); attacking moves the knife, so hitting is easier.
- **Knife size:** the stab travel distance is proportional to the knife size.

## Phase B: Trial

- Starts every 20 seconds of combat and pauses it (only the living crabs play; dead people watch).
- Everyone plays the same trial at the same time; players enter a ranking table as they finish.
- A 1.5 s countdown first; the trial ends when every player but one finished (the last one is last anyway), or after 30 s. Players who did not finish rank by score, then by who scored first.
- A panel on the right shows the trial, how to play and everyone's progress; then the final ranking for 3.5 s, then combat resumes.
- Online: each person plays their own trial locally (it answers at once) and sends each action with its trial time; the host replays it with the same rules and timing, runs the bots and sends everyone's progress. Boards, sequences, waits, urchins and swimming krill come from a seed the host draws for each trial, so every machine sees the same. Fishing is shared: only the host decides catches (a guest's click that lands first on a krill the host already gave to someone else still misses). Current: each machine moves its own crab and reports crossings; the host ignores impossibly fast ones.
- Local shortcut for checks: `?scene=play&trials=pairs,simon` plays only those trials.

## Phase C: Upgrade / punishment pick (built)

- As many cards as players appear, random and with no duplicates (two cards are alike when they have the same kind and the same number of items).
- Players pick one each, in the order of the last trial's ranking. The last one gets what nobody wanted.
- Card odds: 40% upgrade, 30% food, 30% punishment (per card; a group with no cards left gives its chance to the others).
- 10 s per turn; then a random card is picked for that player (also for someone who left). The picked cards stay on screen 2.5 s, then combat resumes.
- The cards show over the dimmed arena: group, a picture with one item per item on the card, name and effect; the panel on the right shows whose turn it is, its time and who took what. Each pick sounds by group (upgrade, food, punishment).
- Online: the host deals and sends the cards; guests send the card they want, the host checks it (their turn, a free card) and sends every pick to everyone, who apply the same effects. Health comes with the snapshots; chains show on every machine.
- In combat, a chained crab has a grey ring of links (it can still aim) and the bubble card a thin cyan ring.

## Annex: Trials

1. **Fishing (built):** golden krill move fast along the sides of a circle (5 at once, each at its own speed and way; a caught one is replaced 0.9 s later). The first to click one takes it (a knife in that player's color sticks into it). Catch 4 to enter the ranking. Every player sees the other players' knives floating where their mouse is; a click makes the knife shrink or play an animation of going into the water (ripples). Clicks have a cooldown (0.45 s).
2. **Aim (built):** a target with a golden krill in the center. Each player's knife swings across the target, edge to edge, fast at first and slower over time (1.3 down to 0.45 swings per second); a click throws it. Hitting the krill (18% of the radius around the center) scores one and the next knife comes after 0.4 s; a miss leaves the knife stuck in the target (red) and you cannot throw for half a second. Each new knife starts from the right edge. 4 hits to enter the ranking.
3. **Pairs (built):** each player has a different random board of 8 cards: 4 krill colors, two of each. Flip two; equal pairs disappear, otherwise they flip back after 0.7 s (or at once on the next flip). Clearing the 8 cards gives 2 golden krill and deals a new board; 4 to enter the ranking. No flip cooldown.

### Trial ideas to evaluate (built, to playtest)

4. **Current:** a stream pushes each crab sideways while it crosses a strip of sand (WASD) to grab a golden krill; touching a sea urchin sends you back to the start of that crossing. Each crossing goes the other way, with its own urchins (the same for everyone); the stream turns over time and each row of sand turns a bit later. Everyone sees the other crabs see-through, each in its color, on their own crossing (bots show where their attempt would be). 4 crossings to rank.
5. **Simon:** a sequence of colored shells lights up; repeat it with clicks. Each correct sequence gives a golden krill and the next one is longer (2, 3, 4 and 5 shells; the same for everyone); a wrong click shows the same sequence again. 4 to rank.
6. **Reflex:** "Wait..." (grey) until a random moment (0.7-2 s, the same waits for everyone), then "Click!" (golden); the first click after it shows scores and shows your reaction time, a click before it is a penalty (1 s lockout, then a new wait). 4 to rank.

## Annex: Cards

### Punishments (grey border)

- **1-3 rotten krill (grey):** lose 10% of max health per krill on the card. Instant. Never kills: at least 1 health is left.
- **Grey chains:** immobilized (no move, no attack) during the first 5 s of the next round. Lasts one round.

### Food (green border)

- **2-5 green krill:** heal 10% of max health per krill on the card. Instant.

### Upgrades (gold border)

- **Golden krill:** +30% max health (of the base 200: +60), which also comes filled. Permanent.
- **Bubble shield (cyan):** take 50% less damage (was 80%: matches the slash bubble; the two do not stack). Lasts one round.
- **1-3 red knives:** +10% damage each. Permanent.
- **1-3 red crab claws:** +7% reload speed each. Permanent.
- **1-3 cyan knives:** +15% knife size each. Permanent. Increases the reach of every attack (mouse and spin).
- **1-3 golden crab claws:** +7% move speed each. Permanent.
- **1-3 green knives:** heal 5% of the damage you deal, per knife. Permanent.

Upgrades of the same kind add up (two cards of 2 red knives: +40% damage). Every value is in `CARDS` in `config.js`; the effects are in `systems/cards.js`.

## Pending ideas

- **Bombs:** do bombs drop at random across the map, dealing area damage where they land? To decide after the combat playtest.

## Log

| Date       | Change or playtest                                   | Result (keep / kill / retune) |
| ---------- | ---------------------------------------------------- | ----------------------------- |
| 2026-12-18 | First build: circle moves with WASD                  | keep                          |
| 2026-12-23 | Phase A greybox: crabs, knives, 3 attacks, pickups, bots | retune: 4-bot sims killed in ~15 s; max health 100 -> 200 and idle knife damage 1 -> 0.5 gives ~35-55 s |
| 2026-12-23 | Bot count (1-9) and difficulty in the title menu          | -                             |
| 2026-12-23 | Playtest: controls felt buggy while moving and attacking | retune: chorded mouse buttons fixed; spin cost 6 -> 4 per turn and resumes after a stun; stun shown as a lift; outer ring is a speed zone instead of pickups |
| 2026-12-23 | Aimed attacks (hold to preview, release to attack), longer reach (stab 1.3 -> 2.2, slash 0.35 -> 0.8 knife lengths) | - |
| 2026-12-23 | Playtest: input sometimes ignored | fixed: keys held through a focus loss, opposite keys (last pressed wins), 0.25 s attack buffer, hidden menu focus, middle-click autoscroll, text selection; stab lift higher (28) and +35% size |
| 2026-12-23 | Playtest: Space fails while moving | not reproduced in the browser with any WASD combo or direction change; ?debug overlay now lists held keys and why Space does not spin, to check for keyboard ghosting |
| 2026-12-23 | Spin also on Shift and on the mouse wheel (keyboard ghosting confirmed on Space) | - |
| 2026-12-23 | Online rooms with bots; palette editor; grey bots with fixed names; taken colors crossed out; bigger names | - |
| 2026-12-23 | Room codes are 4 digits (few players expected); a new room skips a code another host already uses (listens 0.3 s local, 2.5 s online); a guest that still hears two hosts stays with the first | - |
| 2026-12-23 | Palette editor: HSV or RGB sliders; palette.json keeps one decimal so RGB picks are exact | - |
| 2026-12-23 | Stab reach +30% (extend 2.2 -> 3.37); lighter glowing pickups; fury pulses the ammo bar (smooth sine, always lighter than the normal red; items glow at half that pace); heals fill a light green part that settles 0.5 s later | 4-bot sims: deaths at 23-40 s (were 33-48 s) |
| 2026-12-23 | Calmer base: speed 85 -> 59.5 (-30%), stab and slash cost +30% (32.5, 19.5); slash cone 120 degrees, knife held out further (extend 0.8 -> 1.4); item glow +20% heal, +50% fury | 4-bot sims: deaths at 26-44 s; slash hits now outnumber stabs |
| 2026-12-23 | Heal krill +10% -> +15%; fury ammo pulse reaches almost white with a small halo | - |
| 2026-12-23 | Separate cooldowns: after any mouse attack a stab waits 0.8 s and a slash 0.48 s (0.6x); preview turns pink without ammo; a crab in the air (stunned) cannot be stunned again | 4-bot sims: deaths at 28-37 s; bots slash far more than they stab |
| 2026-12-23 | Damage per ammo: stab 0.5 (8 -> 16.25), slash 0.35 (5 -> 6.825), spin 0.2 (1 -> 0.8 per turn): stabs are harder to land, the spin is for moving. Practice bots: static and unarmed (no knife) | 4-bot sims: deaths at 15-38 s |
| 2026-12-23 | Hits show the lost health red for 0.5 s, then it drains (hits in a row join); the arena wall has no friction (only the outward speed is lost); room: color list opens from "Change color", Start explains why it cannot start (alone, who is not ready), taken colors crossed with an X, my color glows in its own color | - |
| 2026-12-23 | Spin only on the mouse wheel (Space and Shift removed) | - |
| 2026-12-23 | Slippery arena wall: pushing into it turns the whole speed along it, never slower than the controls ask; it slides the way the controls push along the wall (where friction would have dragged it) and stops where they push straight into it | - |
| 2026-12-23 | Outer ring speed bonus +50% -> +100% -> +70% (to playtest) | - |
| 2026-12-23 | Charged stab: reach up to +75% after aiming 2 s (online, the host times the aiming) | - |
| 2026-12-23 | Charged slash too: up to +50% reach and +50% cone (120 -> 180 degrees) after aiming 2 s | - |
| 2026-12-23 | Slash rework: a hit gives +50% speed (was +40%) and a bubble shield (-50% damage) for 0.3 s | - |
| 2026-12-23 | Shield card 80% -> 50%; the charge also lengthens the slash hit bonus and shield, up to 0.6 s; slash hits count along the whole line from the claw to the tip (a charged slash skipped close crabs) | - |
| 2026-12-23 | Spin damage 0.8 -> 1.4 per turn: 0.35 per ammo, like the slash (up close, the spin gives speed and the slash gives a shield) | - |
| 2026-12-23 | Phase B: a trial every 20 s of combat (aim trial), ranking panel, back to combat; online sync (guests send click times, the host judges); bots throw every 0.3-0.9 s | to playtest: bot finish times (sim) easy ~13 s, normal ~9 s, hard ~7 s |
| 2026-12-23 | All six trials (fishing, aim, pairs, current, simon, reflex); the room admin picks which ones play; trial seeds shared online; fishing shows everyone's knife; retuned so solo bots finish in ~6-14 s (current: strip 250 -> 210, speed 85 -> 95; simon: first sequence 3 -> 2 shells, faster lights) | to playtest: which trials to keep |
| 2026-12-23 | Phase C: card pick in ranking order (10 s per turn, bots pick at random), all the annex cards; reflex trial shows "Wait..." and "Click!" instead of a krill | to playtest: whether 10 s per turn is too long, and the downtime between fights (trial + 3.5 s ranking + cards) |
| 2026-12-23 | Arena look: a sand island (with specks) in a ring of water (the fast ring), waves drifting around it and foam on the shore | - |
| 2026-12-23 | Current trial: the other crabs show, see-through and in their colors (positions shared like the fishing knives, ~15 times per second online) | - |
| 2026-12-23 | Tide: the island grows and shrinks (shore 0.7-0.9 of the radius, 18 s period), changing the fast ring; waves and foam on the shore; no dashed line on the water | to playtest: whether the moving fast zone is readable and fun |
