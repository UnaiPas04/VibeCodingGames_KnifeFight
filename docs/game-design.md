# Crab Stab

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
| Emote (combat) | Space: a happy face over the crab, everyone sees it | -       | -     |
| Trial (click; current: move) | Left click; WASD / arrows | -       | -     |
| Card pick      | Click; or left/right (A/D) and Enter/Space | D-pad, A | -     |
| Pause          | Esc / P                  | Start   | -     |

## Core loop

Phase A combat (20 s by default; the room admin picks 10 to 60 s) → Phase B trial → Phase C card pick → back to combat with the new effects. The match ends when one crab is left.

**Built so far:** Phase A combat and Phase B with all six trials, in online rooms (people plus bots the room admin adds); the last crab standing wins. In the room the admin picks how long each combat lasts, whether sea urchins come and which trials the match plays (all by default, remembered for the next room; none means combat only); each Phase B draws one of them, never the same one twice in a row. After each trial its ranking shows for a few seconds, then Phase C: everyone picks their cards (1 to 3, a room setting) in ranking order, and combat resumes with the new effects.

## Players

Online room of up to 10 crabs (people and bots). Everyone in the list shows as a live crab of their color: it walks on the spot and now and then turns and stabs, each at its own pace (`ROOM_CRABS` in `config.js`). Someone whose page has another version of the game than the host's (opened before an update) gets a warning in the room with a button to reload into it, and everyone sees who they are. The main menu has "Create room", "Join room" and "How to play". In the room each person types a name and picks a color; colors another person took are crossed out and cannot be picked. Bots are all grey and named "Bot N"; the admin (room creator) adds or removes them and sets the difficulty of each one or of all at once. Names show above the crabs in the match.

What travels in a match (`source/src/net/`): the host sends the combat 20 times per second in one binary message, about 0.3 KB per second for each crab. It has only what guests cannot work out: place, aim, health, ammo and state of each crab, and the hits and other events since the last one. Guests derive the rest: max health and knife size from the cards, the shape and cooldown of an attack from its charge, timers and tide from the time, and the urchins' way from the same rules the host uses (the host corrects them 4 times per second, and at once when one comes, dies, is lifted or is pushed). Pickups, trial progress and trial pointers go only when they change. Guests send their controls in 5 bytes, only when they change.

The menus and panels are deep teal, round, without borders and without red (`source/style.css`). Every trial is on deep water with weeds that fills the window (`source/src/scenes/deep-sea.js`): fishing, pairs and current on a small island with the same sand, water and foam as the arena (`source/src/scenes/island-art.js` draws both), aim with a target, simon with jellyfish that glow and hop and reflex with a clam that opens around a krill (`source/src/scenes/trials/scenery.js` and `pieces.js`). In the card pick, the ranking with each crab's health is over a map of the arena, in a column beside the cards; a click or the M key opens the map.

The color palette is data (`source/assets/data/palette.json`, HSV with one decimal). Edit it with `npm run palette` (HSV or RGB sliders) (http://127.0.0.1:5182/), which shows every color on a crab as the game draws it, on sand or water, with any one-round card or combat state on; it needs at least one color per crab of a full room, all different.

The crab's look is shape art (`source/assets/art/crab.json`): simple shapes (circle, ellipse, box, polygon, line) with a fill, outline width and texture each, made with the shape editor (`npm run art`, http://127.0.0.1:5183/), which also works for other props. Ctrl+click selects several shapes to move, rotate, duplicate or edit them together. A shape's offset moves it along its own axes, which turn with it, away from the point it rotates around. Fills set to "crab color" take each crab's palette color. Key frames (any number, blended with smooth, linear or step easing) animate shapes such as the legs. Parts and anchors the game uses: part `pincer` (drawn at the end of the stretchy arm when holding the knife), part `claw-right` (hidden while holding it), part `arm` (a box stretched from anchor `arm` to `wrist`, so its fill, outline and texture repeat along the stretchy arm; a plain line without it), anchors `arm` (where the arm leaves the body), `wrist` (where it joins the pincer) and `grip` (where the pincer holds the knife). The match draws every crab from it (bots in grey); the legs play the key frames while a crab moves, faster when it runs (up to CRAB.legsMaxRate), and hold still when it stops.

Props are shape art too (`source/assets/art/`, drawn by `scenes/prop-art.js`): `knife.json` (combat, trials and knife cards; anchors `base` and `tip`, stretched to the knife length; tint shapes take the player color, the card color on cards), `krill.json` (trial prizes, fishing and pairs krill, krill cards, the heal krill in the arena; tint = the krill color), `claw.json` (claw cards and the fury claw in the arena; tint = the card or pickup color) `chain-ring.json` (the ring around a chained crab in combat; the design's radius is the crab's body, key frames loop; tint = the chains card color) and the card icons `chains.json`, `bubble.json` (also around a shielded crab), `anchor.json` (also over an anchored crab) and `target.json` (also over a crab with the target) (art units are card pixels; tint = the card color). Opening one in the shape editor shows it as the game draws it.

## How to play

The tutorial (`source/src/tutorial/`) teaches only what the player does on purpose, one step at a time: a short video and one sentence. The videos are scripted scenes played with the real game (`tutorial/demos.js`: held keys, pointer and buttons over time go through the real controls; bots, trials and drawing are the match's own), so they follow every rule change by themselves. Timings and colors: `TUTORIAL` in `config.js`. Before the trials, one step says what they all share: win 4 krill as fast as possible to rank higher and pick a card sooner (a race between three crabs that ends in the ranking).

## Results

The results show everyone in final order with their damage dealt, damage taken and kills in the whole match; a button changes the table for a chart by rounds (`source/src/ui/match-stats.js`). Damage is what really came off the health (after shields). Under the players there is a line for each kind of enemy that came in the match (for now, the sea urchins, all together), with its picture and its own damage and kills; `source/src/systems/enemies.js` says how to add another enemy. The host counts (`source/src/systems/stats.js`) and sends it to the guests with the final ranking.

## Menu background

Behind the title, tutorial, room and results menus there is an animated sea in dark blues: rays of light, krill in different blues crossing and nodding (the game's own art), swaying weeds and bubbles. It fills the whole window on its own canvas (`scenes/menu-sea.js`; what moves, `scenes/sea-life.js`), and `MENU_SEA` in `config.js` sets its colors, amounts and speeds. A scene shows it with `sea: true`. Pause and result menus keep the frozen arena, dimmed in blue. Around the arena, the combat has the same sea stopped and without krill or bubbles (`scenes/still-sea.js`): a picture painted once, so it takes no time from the combat.

## Sea urchins (combat)

The room admin can turn them off or pick the combat round they start coming in (on from round 1 by default, remembered for the next room; offline `?urchins=0`, or `?urchins=5` for a round). In a match without trials a round is still one combat time long. The current trial keeps its own.

They keep late duels moving, since healing upgrades can make them very long. They come out from behind the arena's wall, every point around it as likely, and swim after the nearest crab: at 75% of a base crab's speed plus the water's 70% (the same bonus as the crabs). On the sand they do not chase: they crawl to the center of the arena at 5% of their base speed, until the tide covers them again. A slash pushes them and a stab lifts them, but nothing hurts them. Touching a crab they die: it loses 20% of the base health and is lifted 0.3 s (then 0.7 s safe from others). One in the air, or still coming out of the wall (0.15 s), stings nobody. Bots steer away from them.

Average wait with C cards (of all the living crabs together): 20 / (1 + 0.2 C) s, each one +-50% at random; at most 20 at once (`URCHINS` in `config.js`). In a 20 s combat that is 1 urchin with no cards, 2 with 5, 3 with 10 and 5 with 20.

## Bots

Bots fill matches so one person can playtest. They are meant to be simple, not smart.

- **Combat:** chase the nearest crab, circle around it, stab or slash in reach, spin now and then, go for heals when hurt.
- **Difficulty:** easy, normal or hard, set per bot in the room. Two practice levels have no knife: **static** (stays put) and **unarmed** (walks around, never attacks) (`BOT_LEVELS` in `config.js`: reaction time, aim error, attack and spin chances).
- **Trials:** bots act at random with a fixed success chance per trial and difficulty (`TRIALS.<trial>` in `config.js`), e.g. in the aim trial a bot throws 0.3-0.9 s after its knife comes back and hits 30% (easy), 40% (normal) or 55% (hard) of the time. Solo bot finish times (sim, normal): fishing ~6 s, aim ~9 s, reflex ~9 s, pairs ~8 s, simon ~14 s, current ~15 s. Card pick: a random card that is not a punishment (one of those only if nothing else is left), 0.7-1.6 s after their turn starts.

## Signals

- **Keep if:** the three attacks feel distinct, spinning is a real choice (speed vs. no attacks), and fights last long enough for upgrades to matter.
- **Kill if:** spinning dominates every other option after retuning, or fights are an unreadable blur.
- **Timebox:** one session per step.

## Cut list (for now)

Bombs, art, sound for gameplay.

## Tuning

Every value is in `source/src/config.js`: `ARENA`, `CRAB`, `KNIFE`, `ATTACKS`, `AMMO`, `PICKUPS`, `URCHINS`, `BOT`, `MATCH`, `ROUNDS` (combat and ranking times), `TRIALS` (each trial, its bots and its look).

---

# Full design

## Phase A: Combat

- Each person controls a crab of a different color, chosen in the lobby. Lobby of at most 10 people, 14 colors to choose from.
- Circular map: a sand island in a ring of water, with waves and foam on the shore. Heals and furies drop anywhere inside 80% of the island's radius at that moment (the area follows the tide); the ones the water reaches are lost. Being in the water (the outer ring) gives +70% of base speed (was +50%, then +100%). The tide moves the shore over combat time, in a loop: it is data (`source/assets/data/tide.json`) made with `npm run tide` (http://127.0.0.1:5185/), a timeline of points with straight or bezier stretches. To start with: low tide, half way in twice, and the third time down to a small island (18 s each).
- **Heal:** green shrimp/krill, restores 15% of health (was 10% in the original brief).
- **Fury:** red crab claw, +100% ammo reload for 3 seconds.
- Two bars above each player: health in green and ammo in red (the same colors as the items).
- Move with WASD (with two opposite keys held, the last one pressed wins). The crab aims at the mouse.
- An attack released up to 0.25 s before it is allowed (cooldown, attack under way, spin) still fires as soon as it is.
- Mouse attacks are aimed: holding a button shows where the attack will land (dimmed if releasing would do nothing), releasing it attacks.
- Temporary speed bonuses (spin, slash hit, outer ring) add up as shares of the base speed.
- **Stab (left click):** straight line forward. Costs ammo. You cannot move while the knife travels. The enemy that is hit is lifted off the ground and cannot move nor attack until it lands (0.3 s). Aiming longer charges it: the reach grows evenly up to +75% after 2 s of holding the button (the preview grows with it).
- **Slash (right click):** an arc, less reach and damage than the stab. Costs ammo. Hitting a rival gives +50% speed and the bubble shield (the bubble card's, 50% less damage: whoever has the card on already has it) for 0.3 s. Aiming longer charges it like the stab: up to +50% reach, +50% cone (120 to 180 degrees) and twice the time of the speed bonus and shield (0.6 s) after 1.2 s (faster than the stab). A hit also pushes the rival along the ground, away from where the attacker started the slash: 12 units, up to 36 fully charged, in 0.2 s. While pushed it cannot walk, but it aims, attacks and spins. One slash hurts each rival once at most.
- Both mouse attacks share a cooldown of about 0.8 s.
- **Spin (keep turning the mouse wheel; Space and Shift were dropped because of keyboard ghosting):** +100% speed and no mouse attacks while held. The crab spins fast with the knife straight forward, hitting everyone the knife touches (the knife turns with the crab). Every full turn (0.1 s for now) costs some ammo. With no ammo, the wheel does nothing until enough ammo has been reloaded (the ammo bar blinks meanwhile). A stun or a mouse attack only pauses the spin: it resumes while the wheel keeps turning.
- Health is much larger than damage: killing someone should be hard until upgrades stack up.
- **Knife contact rule:** whenever your body touches another player's knife you take damage once; the same knife hurts you again only after the contact ends and starts again. A knife hurts even when it is not attacking (walking into a claw); attacking moves the knife, so hitting is easier.
- **Knife size:** the stab travel distance is proportional to the knife size.

## Phase B: Trial

- Starts every 20 seconds of combat and pauses it (only the living crabs play; dead people watch).
- Everyone plays the same trial at the same time; players enter a ranking table as they finish.
- A 1.5 s countdown first; the trial ends when every player but one finished (the last one is last anyway), or after 30 s. Players who did not finish rank by score, then by who scored first.
- A panel on the right shows the trial, how to play and everyone's progress; then the final ranking for 3.5 s, then the card pick (Phase C).
- Online: each person plays their own trial locally (it answers at once) and sends each action with its trial time; the host replays it with the same rules and timing, runs the bots and sends everyone's progress. Boards, sequences, waits, urchins and swimming krill come from a seed the host draws for each trial, so every machine sees the same. Fishing is shared: only the host decides catches (a guest's click that lands first on a krill the host already gave to someone else still misses). Current: each machine moves its own crab and reports crossings; the host ignores impossibly fast ones.
- Local shortcut for checks: `?scene=play&trials=pairs,simon` plays only those trials.

## Phase C: Upgrade / punishment pick (built)

- 1, 2 or 3 cards per player appear (the room admin picks; 1 by default), random. The same card can come more than once.
- Players pick one at a time, in the order of the last trial's ranking, as many rounds as cards each. The last pick is what nobody wanted.
- The cards come from three piles, one per group (food, punishment, upgrade), each with some copies of every card (3 red knives and 4 red knives are different cards). Each card dealt comes from the top of a pile picked at random by its chance, and is gone from it: the piles last the whole match, and one that runs out is filled and shuffled again. The chances and the copies are data (`source/assets/data/cards.json`), edited with `npm run cards` (http://127.0.0.1:5184/).
- 10 s per turn; then a random card is picked for that player (also for someone who left). On your turn a time bar shows above the cards; in the last 3 s it turns orange and blinks, with a big 3, 2, 1. The picked cards stay on screen 2.5 s, then combat resumes.
- Each card is a picture with one item per item on the card (placed like the dots of a die), then its effect and how long it lasts (instant, permanent or 1 round), without its name; every card has the same size, 1.6 times as tall as wide, a border in its group's color and the group at the top; a taken card turns see-through in its place and gets a ring and a badge with the place of who took it, in their color. Cards shrink when they do not all fit. Face down, they are dark with scales, and the border and "?" have their group's color. The panel on the left shows the ranking with everyone's crab, an arrow at who picks now, the time left and who took what (same look as the tutorial video). `npm run cards` shows every card, to judge their design. Each pick sounds by group (upgrade, food, punishment).
- Online: the host deals and sends the cards; guests send the card they want, the host checks it (their turn, a free card) and sends every pick to everyone, who apply the same effects. Health comes with the snapshots; chains show on every machine.
- In combat, a chained crab has a grey ring of links (it can still aim and attack; its look is `chain-ring.json`, edited with `npm run art`) and the bubble card the same bubble as a slash hit (the card's own picture, `bubble.json`, around the crab). The anchor card is a bright cyan anchor with a halo over the crab, on top of the bubble, so both show; the target card is a target in the same place, and with both cards the two pictures go like the 2 of a die, smaller (the anchor at the bottom). Both have a half see-through black edge around the whole picture.

## Annex: Trials

1. **Fishing (built):** golden krill move fast along the sides of a circle (5 at once, each at its own speed and way; a caught one is replaced 0.9 s later). The first to click one takes it (a knife in that player's color sticks into it). Catch 4 to enter the ranking. Every player sees the other players' knives floating where their mouse is; a click makes the knife shrink or play an animation of going into the water (ripples). Clicks have a cooldown (0.45 s).
2. **Aim (built):** a target with a golden krill on a red center ring. Each player's knife swings across the target, edge to edge, fast at first and slower over time (1.3 down to 0.45 swings per second); a click throws it. Hitting the krill (18% of the radius around the center) scores one and the next knife comes after 0.4 s; a miss leaves the knife stuck in the target (red) and you cannot throw for half a second. Each new knife starts from the right edge. 4 hits to enter the ranking.
3. **Pairs (built):** each player has a different random board of 8 cards: 4 krill colors, two of each. Flip two; equal pairs disappear and give a golden krill, which flies from between them to the krill row; otherwise they flip back after 0.7 s (or at once on the next flip). The 4 pairs of the only board are the 4 krill to enter the ranking. No flip cooldown.

### Trial ideas to evaluate (built, to playtest)

4. **Current:** a stream pushes each crab sideways while it crosses a strip of blue sea floor (WASD) and touches the golden krill in the middle of the far side (reaching the far edge elsewhere does not count); touching a sea urchin sends you back to the start of that crossing. Each crossing goes the other way, past the same urchins (the same for every crossing and everyone, so the race is fair and the other crabs dodge what you see); the stream turns over time and each row of sea floor turns a bit later. Everyone sees the other crabs see-through, each in its color, on their own crossing (bots show where their attempt would be). 4 crossings to rank.
5. **Simon:** a sequence of colored shells lights up; repeat it with clicks. Each correct sequence gives a golden krill and the next one is longer (2, 3, 4 and 5 shells; the same for everyone); a wrong click shows the same sequence again. 4 to rank.
6. **Reflex:** "Wait..." (grey) until a random moment (0.7-2 s, the same waits for everyone), then "Click!" (golden); the first click after it shows scores and shows your reaction time, a click before it is a penalty (1 s lockout, then a new wait). 4 to rank.

## Annex: Cards

### Punishments (grey border)

- **2-5 rotten krill (grey):** lose 6% of max health per krill on the card. Instant. Never kills: at least 1 health is left.
- **Grey chains:** cannot move (it still aims, attacks and spins on the spot) during the first 5 s of the next round. Lasts one round.
- **Target (grey):** take 25% more damage from everything that hits (knives and sea urchins), after the bubble shield (with both: 0.5 x 1.25 = 62.5% of the damage). Lasts one round.

### Food (green border)

- **2-5 green krill:** heal 10% of max health per krill on the card. Instant.

### Upgrades (gold border)

- **Golden krill:** +30% max health (of the base 200: +60), which also comes filled. Permanent.
- **Bubble shield (cyan):** take 50% less damage. It is the same shield a slash hit gives for a moment: same value and look, never two at once. Lasts one round.
- **Anchor (cyan):** cannot be pushed (slashes) nor stunned (stabs, sea urchins); the damage is the same, and the chains card still holds it. Lasts one round.
- **2-5 red knives:** +6% damage each. Permanent.
- **2-5 red crab claws:** +4.2% reload speed each. Permanent.
- **2-5 cyan knives:** +9% knife size each. Permanent. Increases the reach of every attack (mouse and spin).
- **2-5 golden crab claws:** +4.2% move speed each. Permanent.
- **2-5 green knives:** heal 3% of the damage you deal, per knife. Permanent.

Upgrades of the same kind add up (two cards of 2 red knives: +24% damage; the cards show whole percentages). Every value is in `CARDS` in `config.js`; the effects are in `systems/cards.js`.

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
| 2026-12-24 | Current trial: one field of urchins for the whole trial (it was new urchins each crossing), the same for everyone, so the race is fair and the other crabs make sense on screen | - |
| 2026-12-24 | Shape editor (npm run art): crab art from simple shapes with textures, outline widths, key frames with easing, anchors for the arm, wrist and pincer grip; starter crab.json with 2-frame legs (not in the game yet) | to try: draw the crab, then wire it into the match |
| 2026-12-24 | Shape editor: attack preview (stab, slash, spin, uncharged, slow motion); "Animated" per shape (animated shapes keep each frame apart, Alt moves all frames); circle, ellipse and box switch type; textured arm part | - |
| 2026-12-24 | The match draws the crabs from crab.json (legs animate while moving, textured stretchy arm with the body texture, pincer at the knife grip); the old circle crab and its ARM.root/pincer/mouth settings are gone | to playtest: is the crab readable at game size, with the legs and arm texture |
| 2026-12-24 | Current trial: bots move their crab with the player rules (crab speed, stream, urchins) along a path that weaves between the urchins (A* on a grid, then straightened), pausing now and then when ahead of their planned time; a failing attempt runs into an urchin. Bots finish about 1 s later than before (hard: median 12.2 s) | to playtest: do the bots look like players |
| 2026-12-24 | Current trial: bot routes start where the crab stands; shorter, more frequent pauses (0.04-0.12 s), planned 1.8-2.4 s per crossing, fewer urchin hits (hard 6%, normal 14%, easy 25%): average finish hard 9.9 s, normal 10.3 s, easy 11.1 s (about 9.5 s is the floor at crab speed). The trial draws the crab design (walking legs, facing up or down) with the white ring on your own crab | to playtest: bot pace and the crabs at trial size |
| 2026-12-24 | Room setting: combat per round (10, 15, 20, 30, 45 or 60 s; remembered by the admin; ?combat=N offline). Simon shells closer (spread 68 -> 42; a click picks the nearest). Fishing krill slower (0.8-1.5 rad/s, was 1.2-2.3). Aim: each knife swings along a line at a random angle; the others' knives show where they land for 1.2 s (see-through), never while they aim | to playtest: aim with angled lines, fishing speed |
| 2026-12-24 | "How to play" screen (under "Join room"): 8 steps, each a short looping video played with the real rules (scripted keys and mouse through the real controls, real bots and trials) and one sentence; only what the player does: goal, move and aim, stab, slash, spin, items, trials (a hard bot plays each one, with its help text), cards. No mechanics details (cooldowns, contact rules) | to playtest: do new players get it without reading |
| 2026-12-24 | Tutorial reviewed as a newcomer who will not read: key phrases only (one per step, one per trial instead of its full help); words on the video at the moment they happen ("Hold...", "Release!", "Turn the wheel!", "Click!"); "You" over your crab; the trials video shows the bot's clicks or keys; card groups named under the cards; starts focused on Next, no Previous on step 1, the last step's button is "Let's play!"; title hint is now "First time? Press How to play" | to playtest: watch a newcomer go through it |
| 2026-12-24 | Tutorial: one step per trial (13 steps: basics, 6 trials, cards), each trial video loops its own trial; the cards video shows the trial ranking and the pick order (you first, then each bot, the last gets what is left); progress dots (current one long and golden, gaps between basics, trials and cards; a click jumps to a step) instead of "3 / 8" | - |
| 2026-12-24 | Tutorial pairs video: scripted instead of a bot (whose lucky first pair looked like cards vanishing by themselves): one card at a time, 0.5 s apart; red-blue (wrong), the other blue and a green (wrong), the two blues, then it flips unseen cards and pairs them with the ones it saw until the board is clear; played through the real rules like an online player's flips | - |
| 2026-12-24 | Props as shape art: knife (combat, trials, knife cards), krill and the claw, chains and bubble card icons, each its own file editable with npm run art (starter designs copy the old greybox look); knife cards use the combat knife | to try: redesign the props in the editor |
| 2026-12-24 | Arena pickups use the prop designs (heal krill: krill.json, fury claw: claw.json). Slash charge time 2 -> 1.2 s (the stab keeps 2 s) | to playtest: charged slash timing |
| 2026-12-24 | Aim: the krill at the center is red and 20% smaller (drawn at 0.64 of the hit zone, was 0.8); the hit zone is unchanged | - |
| 2026-12-24 | Aim: the krill is golden again; the target rings swap colors so the center ring is red and the krill stands out (the krill stays 20% smaller) | - |
| 2026-12-24 | Current: blue sea floor; you must touch the krill (not just reach the far line), bots route to it. Every trial: a won krill flies from where it was won to the krill row, which fills when it lands, with "+1" / "+2" next to it. Pairs: one pair is golden (replaces purple); found, it leaves its two krill blinking on the table, and they fly to the row when the board is cleared | to playtest: flight timing, touching the krill against the stream |
| 2026-12-24 | Pairs: a pair just found stays face up 0.5 s with a green border before it goes; a cleared board's next one comes after its last pair has shown (no flips meanwhile). Aim bots no longer force their outcome (a bot knife stuck off the krill used to score in real matches too): they decide hit or miss, then throw when the knife is there, judged like a person. Tutorial: the aim video misses once, then hits four times (krill only for the hits); in the pairs video the golden pair is the next to last found | - |
| 2026-12-24 | Tutorial simon and reflex videos: scripted (like pairs and aim) and with the pointer shown. Simon: it clicks each shell of the sequence and waits in the middle, off the shells, while the sequence lights. Reflex: the pointer rests on the button under its text and clicks a short, varied reaction after "Click!" | - |
| 2026-12-26 | Chains card: only stops moving, attacks and the spin still work. Card pick looks like the tutorial video: ranking with crabs on the left, ring and place badge on taken cards. Rotten krill says it leaves at least 1 health. New tutorial step: you move faster in the water | to playtest: whether the chains are still a real punishment |
| 2026-12-26 | Current trial: the stream drags the bots off their route (they only counter it fully next to an urchin, and drift while paused) and they take about 50% longer: average finish hard 14.4 s, normal 15.0 s, easy 16.2 s (was 9.7, 10.1 and 11.0) | to playtest: bot pace |
| 2026-12-26 | Current trial: the stream pushes 30% less (60 -> 42), for everyone; bots pause more often so they keep their pace (hard 14.5 s, normal 15.1 s, easy 16.3 s) | to playtest: stream strength |
| 2026-12-26 | Cards: never two of the same kind in a deal (2 and 3 red knives counted as different), so at most one food card (there is one food kind) and a full room of 10 always sees all 10 kinds; no name on the card, items placed like the dots of a die, bigger pictures; preview tool (npm run cards) | to playtest: whether cards read well without their name |
| 2026-12-26 | Cards all the same size (1:2), picture on the top half and effect below, and they say how long they last; the tutorial cards show it too | - |
| 2026-12-26 | The ring of a chained crab is shape art too (`chain-ring.json`, same look to start with), editable with npm run art: the editor shows the crab under it and previews it as in combat | - |
| 2026-12-26 | Slash hits push the rival away from where the attacker started the slash (12 to 36 units by charge, 0.2 s, no lift): it cannot walk meanwhile but can aim and attack | to playtest: push distance, and whether slashes still chain |
| 2026-12-26 | Shape editor: select several shapes (Ctrl+click, Ctrl+A) to move, rotate, duplicate, mirror, reorder or delete them together; the panel edits their common settings at once ("_" where they differ) | - |
| 2026-12-26 | Cards of 1-3 items now show 2-5, each item worth 0.6 of what it was (the best card is worth the same: 5 red knives = +30%); a halo around every card picture; the group above the card | to playtest: card balance |
| 2026-12-26 | Shape art: every shape can have an offset along its own axes (they turn with its rotation), posed per frame like its position | - |
| 2026-12-26 | Cards: the group inside the card, shorter cards (1:1.6 instead of 1:2) with smaller pictures, shorter rotten krill text | - |
| 2026-12-26 | Punishment cards: a 15% lighter grey (#b1b8c5), the same for the border, the chains and the rotten krill (was greenish); the halo of a card picture goes around the whole picture, not around each shape | - |
| 2026-12-26 | Tutorial: a "race" step before the trials (15 steps): three crabs fill their 4 krill, get their place and slide into the ranking. Chosen over a line on every trial (repeated, nobody reads it), a sign before each video (slow) and telling it in the cards step (too late). The "between fights" note moved there from every trial | to playtest: whether a newcomer gets that speed matters |
| 2026-12-26 | Tutorial trial videos: no arena behind the trial (it distracted); matches still show it dimmed | - |
| 2026-12-26 | Pairs: new card back: sea blue with a diamond pattern, a frame and a "?" on a disc (was plain with a faint shell line) | - |
| 2026-12-26 | Prize cards share the pairs card back; the pick starts with them face down and they turn over fast, one after another (0.1 s apart; also in the tutorial), and the first turn starts after that. The card under the pointer grows 12% (prize cards and pairs). Pairs fronts look like prize cards: dark, framed in their krill color; found and wrong pairs get a ring outside the frame (red and green are krill colors too) | to playtest: flip speed |
| 2026-12-26 | Arena: center circle lighter than the sand (was darker) and 15% larger (0.345 of the radius). Tide in rounds of 3 cycles of 18 s: half way in, half way in, up to the center circle; it starts at low tide | to playtest: the full tide comes at 45 s of combat (3rd round with 20 s combats): too late or too much fast water? |
| 2026-12-26 | Tutorial: the stab and slash steps say what a hit does, in a line and in words on the video as it happens ("Stunned!", "Pushed!", "Shield and speed!"); the spin step also says it makes you faster | to playtest: whether it is too much to read |
| 2026-12-26 | Tutorial stab and slash videos: a short hold first, then a long one that hits from further ("Hold longer..."), walking while aiming; the second slash no longer misses | - |
| 2026-12-26 | Tutorial stab and slash videos end with quick clicks (3 stabs, 4 slashes, "Click!"), so it shows that holding is optional; the texts say "Left click · hold to reach further" | - |
| 2026-12-26 | Tide editor (npm run tide): the tide is a looping timeline saved as data; the tutorial's scripted videos have a still shore, so a new tide never changes them | - |
| 2026-12-26 | No center circle any more: items drop inside 80% of the island, whatever its size now, and disappear when the water reaches them (they fade a bit just before) | to playtest: whether bots and people still meet, with items spread over more sand |
| 2026-12-26 | Items drop 25% more often: every 2.8 s (was 3.5); still 3 at most on the sand | to playtest: whether the cap of 3 hides the change |
| 2026-12-26 | Card pick: on your turn, a time bar over the cards, red and blinking in the last 3 s with a big 3, 2, 1. The trial ranking says "Card pick in N" (it said "Back to the fight") | - |
| 2026-12-26 | Prize cards have their own back again: dark, scales, border and "?" in their group's color, so the group shows before they turn over (pairs keeps the sea blue one). Taken cards turn see-through and slide to the end | - |
| 2026-12-26 | Room setting: 1, 2 or 3 cards per player (remembered by the admin; ?cards=N offline), picked in rounds in ranking order | to playtest: how long the pick gets with 3 cards and many people |
| 2026-12-26 | A crab with full health does not take heals: they stay on the sand | to playtest: whether waiting heals fill the item cap and furies get rare |
| 2026-12-26 | Menus and cards are always animated, even when the system asks for reduced motion (Windows with animations off hid the card flip) | - |
| 2026-12-26 | At most 5 items on the sand (was 3), since heals can now stay there | to playtest: too many items at once |
| 2026-12-26 | Sea urchins in the combat, more often with more cards (0.2 of the base rate per card) | to playtest: whether they are noticed early, and whether duels with +100% lifesteal end |
| 2026-12-26 | Sea urchins walk on the sand too (base crab speed; twice that in the water, was 34 and still on the sand), sting for 20% (was 10%) and come in all around alike | to playtest: whether they can still be dodged |
| 2026-12-26 | Sea urchins come by the cards of all living crabs together, not their average: more players, more urchins | to playtest: full rooms with 3 cards per round |
| 2026-12-26 | Tutorial: a "Watch out for the urchins" step after the items: one stings the player, the next is kept away with slashes | - |
| 2026-12-26 | Sea urchins come out from behind the wall instead of growing in | - |
| 2026-12-26 | Sea urchins 30% slower on the sand (41.65 units/s, was 59.5); the same in the water | to playtest: whether they can be outrun on the sand |
| 2026-12-27 | Sea urchins at 75% of the base crab speed (44.6 units/s, was 41.65); the same water bonus as the crabs, +70% (75.9 units/s in the water, was 119) | to playtest: whether they are still a threat in the water |
| 2026-12-27 | Sea urchins only chase in the water; on the sand they crawl to the center at 5% of their base speed (2.2 units/s), tried first in the urchin lab (`npm run urchins`); how often they come is the same | to playtest: whether they gather at the center in long combats |
| 2026-12-27 | Tutorial, urchins video, in two clips: one urchin chases the player through the water and stings it; then a person's fight against a bot, recorded with `npm run record`, in the middle of the island with 20 urchins around | - |
| 2026-12-27 | Sea urchins are shape art too (`sea-urchin.json`, editable with npm run art), with two eyes that look the way they move; in the current trial, where they stay still, each one looks its own random way | - |
| 2026-12-27 | Lighter online messages: guests work out what they can by themselves (see the online section); measured with bots, the host sends 86% less with 10 crabs (19.5 -> 2.6 KB/s to each guest) and a guest's controls 96% less (4 -> 0.14 KB/s) | to playtest on a real network |
| 2026-12-27 | The urchin art file is `sea-urchin.json`: ad blockers block `/urchin.js` (an old Google Analytics script), which also matches `urchin.json`, and the game did not start | - |
| 2026-12-27 | Smoother with many crabs: their textures, the sea urchins and the paused arena behind the trials, the ranking and the card pick are kept pictures instead of being redrawn every frame (same look) | - |
| 2026-12-27 | Room setting: sea urchins in the combat on or off, and since which round (on from round 1 by default, remembered by the admin; ?urchins=N offline, 0 for none) | to playtest: whether late duels drag on without them |
| 2026-12-28 | Two one-round cards, 12 kinds now: anchor (upgrade: no pushes nor stuns; a glowing cyan anchor over the crab) and target (punishment: +25% damage taken; a target over the crab, in diagonal with the anchor with both) | to playtest: how strong the anchor is against stabs |
| 2026-12-28 | One bubble shield: the card's and the slash hit's are the same (50%, one value and one look, never two at once); the card had a thin ring of its own | - |
| 2026-12-28 | Target and bubble shield add up instead of multiplying: with both, 75% of the damage (was 62.5%), as the cards read; black edge around the anchor and the target in combat | - |
| 2026-12-28 | Target and bubble shield multiply again (62.5% with both). Only the cards with a single item (one-round ones and the golden krill) are limited to one per deal; the rest may repeat, so there can be several food cards | to playtest: whether deals feel varied enough |
| 2026-12-28 | Pairs: its card back follows the prize cards' (dark, scales, border and "?" in one color), in blue; the sea blue one with diamonds is gone | - |
| 2026-12-28 | New krill, picked among ten designs: realistic, curled, without outlines, with two-tone plates, legs and a tail fan (was a plain arc with lines) | - |
| 2026-12-28 | Card odds are data, with a panel in the card preview: chance per group and per card, and a maximum per deal for each card (same odds as before to start with) | to playtest: how much food comes |
| 2026-12-28 | Card odds: each number of items of a card can have its own maximum per deal (green krill x3 once at most), besides the card's | - |
| 2026-12-28 | Cards come from three shuffled piles, one per group, that last the whole match and are filled again when they run out; copies of each card instead of chances inside the group and maximums per deal | to playtest: whether players notice what is left in the piles |
| 2026-12-28 | Room list: a live crab for each player (walking, turning, stabbing now and then, each on its own) instead of a dot of color | - |
| 2026-12-28 | Rooms warn when your page has another version of the game (its last commit) than the host's, with a button that reloads the newest one and comes back to the room | - |
| 2026-12-29 | Three looks for the trials, menus and panels next to the first one (tide pool, shipwreck, abyss) | Kept from them: the tide pool's colors, water, shore and golden krill row, the abyss's jellyfish, the krill in a shell. Dropped: detailed textures, other targets and cards |
| 2026-12-29 | Four looks with what was kept (shore, lagoon, seabed, panorama); simon's jellyfish hop when they light up | Kept: the classic main menu, the classic and seabed rooms, the lagoon's shore, shore and lagoon under the pairs cards, panorama's full-screen water for every trial, the clam. Dropped: lines in the fishing water, grounds under the target, full-screen beaches, the scallop |
| 2026-12-29 | Four looks from that (kelp, cove, tide, drift); the arena stays visible in the card pick | Kept: the teal water, drift's room and panels without the golden edge (room code in yellow), kelp's trials, the cards where the classic look has them. Dropped: the blue water, black edges on the sand, rings that copy the shore, the dark red inside the clam |
| 2026-12-29 | Four looks from that (dunes, layers, beach, bank): four kinds of sand without outlines, rings with their own moving edges, and four ways to see the arena (map or health) in the card pick | Kept: the room, now also for the main menu; map and health bars together (beach), but around the middle and not in the corners; the target, the jellyfish and the dark inside of the clam (dunes). Dropped: every one of those sands and pools, red titles, the thick edge of the krill row |
| 2026-12-29 | Four looks from that (arena, atoll, shore, basin): the trials use the sand and the water of the match, put together in four ways, and four places for the ranking and the map in the card pick | Kept: shore, now the only look of the game. Dropped: the other three, the first look, the way to change looks and the gallery to compare them |
| 2026-12-29 | Taken cards stay in their places, see-through, instead of sliding to the end: a pick during a slide cut it and the cards jumped. The menus' sea, stopped, around the arena in combat instead of black | - |
| 2026-12-29 | Bots leave the punishment cards for last, and take 50% longer in pairs (hard 6.3 s, normal 8.3 s, easy 12.1 s; were 4.2, 5.6 and 8.0) | to playtest: bot pace in pairs |
| 2026-12-29 | Pairs: one board instead of two, a krill per pair; no golden pair blinking on the table | to playtest: whether the trial is long enough |
| 2026-12-31 | Results: a table with everyone's damage dealt, damage taken and kills in the whole match, and a button that changes it for a chart by rounds (a row of bars per player, all on the same scale; one of the three at a time) | to playtest: whether players look at the chart |
| 2026-12-31 | Room codes are 5 letters (were 4 digits); lowercase works too | - |
| 2026-12-31 | Results: a line for the sea urchins too (and for any enemy added later), under the players | - |
| 2026-12-31 | Emote: Space shows a happy face in a bubble over your crab for 1.8 s in combat; it changes nothing else. Every press makes it hop (0.4 of its size), so pressing again and again keeps it hopping | - |
| 2026-12-31 | Shape editor: the fill and the outline of a shape have an opacity each (older designs still open: their single opacity goes to both) | - |
| 2026-12-31 | Arena wall: a line with low waves and a fainter one outside, instead of a plain grey one, in the same color and thickness as the shoreline (`ARENA.lineColor`, `ARENA.lineWidth`) (only the drawing moves, not the wall) | - |
| 2026-12-31 | The arena is drawn at 95% of its size in combat (`ARENA.view`; the rules do not change), so the name of a crab at the top fits in the canvas (it was cut off) | - |
