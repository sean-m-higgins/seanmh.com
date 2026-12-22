# Version E: Counter

A 2D boxing game, and the 2D game version of seanmh.com. Read the punch, slip
or duck, then counter inside the opening. Clean counters build the multiplier,
the opponent's heat and the pressure meter; standing around drains it until the
final bell. Ten counters put an opponent down and the next one on the card
steps in.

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
| Rules, pure and seeded | `combat.ts`, `tuning.ts`, `rng.ts`, `roster.ts` |
| Time: fixed 120 Hz steps, hit-stop, slow motion | `loop.ts` |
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
- `#stage[data-cue]` names the right answer while there is one. CSS can light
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
