# Version E: Counter

A 2D boxing game, and the 2D game version of seanmh.com. Read the punch, slip
or duck, then counter inside the opening and follow it with a combination. Clean counters build the multiplier,
the opponent's heat and the pressure meter; standing around drains it until the
final bell. Ten notches put an opponent down and the next one on the card
steps in. Each counter earns one notch and finishers add extra.

It is drawn as a living screen-printed fight poster. Everything on the canvas
is painted as densities of three spot inks, and a WebGL2 "press" prints those
plates every frame. There are no images, samples or game libraries: fighters,
crowd and sound are all code.

## Controls

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Slip left / right | `←` `→` or `A` `D` | slip buttons, or swipe | d-pad or stick |
| Duck | `↓` or `S` | duck button, or swipe down | d-pad or stick |
| Counter | `Space` or `J` | counter button, or tap the picture | bottom face button |
| Pause | `Esc` or `P` | pause button | start |
| Start over | `R` | on the pause card | |
| Sound | `M` | sound button | |

The bout pauses by itself when the window loses focus or the tab is hidden.

On menus, use left or right on a gamepad to move between buttons and the
bottom face button to select one.

## Training gym

Choose Training gym on the title screen to repeat a left straight, right
straight or hook. Defend and land a counter for one rep. To practice a named
combination, duck the hook, counter and follow the prompts for each punch.
The count advances only on a complete combination. Pause to change drills or
quit. Restart resets the count for the current drill.

Practice uses the same combat rules with unlimited pressure and a fixed
partner. It never saves a score, unlocks a combination, advances the ranked
bout seed or contacts the leaderboard.

## Opponents and replay

The six opponents favor different punch sequences. Pause for a scouting
tip, or watch the next opponent's introduction. When a boxer has a preferred
follow-up, it comes 75% of the time. The timing windows, heat and scoring
rules are shared across the roster.

After a bout, select Replay to watch one exchange at half speed. The last
knockdown takes priority, followed by the highest-scoring combination,
the best counter, then the last hit or final exchange. Stop playback with
Escape or the replay button, or go directly into a rematch. The highlight
stays in memory only until the next bout.

## Combinations

After a dodge, counter on gold. The opening starts at 390 ms and shrinks
to 190 ms at full heat after the warmup. The perfect band is the last
45–105 ms before the opening closes.

After the counter each button throws one fixed punch.

| Punch | Keyboard | Time |
| --- | --- | --- |
| Jab | Space or J | 125 ms |
| Body shot | ↓ or S | 175 ms |
| Right overhand | → or D | 225 ms |
| Left hook | ← or A | 250 ms |

Start before the opponent recovers (420 ms, or 160 ms in a flurry).
The whole combination has **1.05 seconds from the counter**, including
the first reaction and all punch travel. Press ahead while the previous
punch is travelling. For example, Ship It takes 825 ms of glove time, so
only 225 ms are available for the first press and any idle gaps combined.
Hit-stop pauses the fight clock. Presses 125–190 ms apart land crisp and
pay 50% extra.

Every follow-up must continue one of the sequences below. A wrong input
ends the combination without taking away punches already scored.
The gold card shows queued inputs in lighter ink and landed punches in solid ink.

| Named combination | After a counter |
| --- | --- |
| Hotfix | `←` `→` `Space` |
| Rollback | `→` `←` `↓` |
| Force Push | `↓` `↓` `Space` |
| Full Stack | `↓` `←` `→` `Space` |
| Code Freeze | `Space` `Space` `↓` `←` |
| Ship It | `Space` `→` `←` `→` |

Completing a named combination adds two notches toward the knockdown. Follow-ups are multiplied by the chain
but do not build it. The pause card lists the combinations and marks the ones
this player has landed. The list is `combos.ts`; no combination may be the start
of another.

## Difficulty

The first 30 seconds of every bout are eased: telegraphs run slow, the slip
window covers almost the whole telegraph, and the opponent's heat builds at a
fraction of its normal rate. The help fades on a curve driven only by elapsed
bout time, so every player gets the same ramp and scores stay comparable. There
is no difficulty setting. All balance lives in `src/scripts/game/tuning.ts`.

## How it is put together

All paths are under `src/scripts/game/`.

| Part | Files |
| --- | --- |
| Rules, pure and seeded | `combat.ts`, `combos.ts`, `tuning.ts`, `rng.ts`, `roster.ts` |
| Time: fixed 120 Hz steps, hit-stop, slow motion | `loop.ts` |
| Practice drills and coaching | `gym.ts` |
| Highlight selection and playback | `replay.ts` |
| Modes and wiring | `main.ts` |
| Keyboard, touch, swipes, gamepad | `input.ts` |
| The player on the title, and in the balance tests | `bot.ts` |
| Picture | `render/`: `scene.ts` sets the order, `fighters.ts` and `arena.ts` draw, `print.ts` is the press |
| Sound, all synthesised | `audio/` |
| Page: readouts, score card, leaderboard, souvenir poster | `hud.ts`, `leaderboard.ts`, `poster.ts` |

- `main.ts` writes the mode (`title`, `bout`, `paused`, `over`) to
  `body[data-mode]`, and CSS shows the matching screen.
- CSS also places `#stage`, an empty box. The picture fits itself into it, so
  layout is decided in one place.
- The first bout of a visit waits two seconds for the player to arrive, a rematch
  half a second. The bout clock starts at the bell, so neither costs anything.
- Hit-stop holds the picture, never the rules: no bout time passes, and a key
  pressed during it is judged on the first step after.
- The leaderboard is sent counters and follow-ups added together, because the
  Worker checks the score against the number of scoring punches.
- `#stage[data-cue]` names the right answer while there is one, or `combo` while he is open. CSS can light
  the matching control from it, and the end-to-end tests play by it.
- In development, `window.__counter` can stage any moment: `set()`, `mode()`,
  `freeze()`, `step()`, `event()`.

## Development

Use Node 22.23.2 (`.nvmrc`, which Cloudflare Pages builds with too).

```bash
npm install
npm test             # rules, loop, input, storage, sound, drawing
npm run check
npm run build
npm run test:e2e     # builds, then plays the result in the installed Chrome
```

The end-to-end suite plays whole bouts by keyboard, touch and gamepad against a
stand-in leaderboard, and checks accessibility, layout, script size and frame
cost on every run. It takes a few minutes because bouts run in real time.

Astro is pinned to 7.4.1, the last release that supports Node 22.23.2, which is
what this workspace pins. Newer ones need 22.23.4.

The global top ten calls `/api/score/boxing` on seanmh.com. It hides itself when
the router Worker or KV storage is unavailable, so direct Pages previews remain
fully playable with local personal and daily bests.
