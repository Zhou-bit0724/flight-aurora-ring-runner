# Aurora Ring Runner ✦

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261219-1200/Zhou-bit0724/flight-aurora-ring-runner/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261219-1200/Zhou-bit0724/flight-aurora-ring-runner/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Chase the sunset. Thread the rings. Land under the aurora.**

Aurora Ring Runner is a chase-view arcade flight game drawn entirely in code
on one HTML canvas — no images, fonts, libraries or network requests. You fly
a large, banking jet (painted rivet by rivet in JavaScript: swept wings,
glass canopy, twin glowing engines, navigation lights, contrails) through
glowing target rings over three recognisable skies:

1. **Sunset Coast** — golden hour over a glittering bay, islands and a
   departure runway falling away behind you.
2. **Aurora Night** — green and violet ribbons over a frozen sea under a
   cratered moon, tighter rings, more hazards.
3. **Canyon Dawn** — red-rock walls squeeze the frame as you thread the
   smallest gates toward a dawn landing strip.

42 rings in all, plus collectible stars, floating rock-spire hazards, a
combo multiplier, hull and boost gauges, a live compass, a course minimap,
and a full instrument HUD showing **altitude, speed and heading** at all
times. Engine hum, ring chimes and crash thuds are synthesized with WebAudio.

## How to play

| Control | Action |
| --- | --- |
| `W A S D` / `← ↑ ↓ →` | Steer (bank, climb, dive) |
| Mouse move | Steer toward the pointer |
| `Shift` or `Space` | Boost (drains the boost gauge) |
| `Q` / `E` | Throttle down / up |
| `Enter` or click | Launch, next course, retry |
| `P` | Pause / resume |
| `R` | Restart the current course |
| `M` | Mute / unmute |

Thread each numbered ring in order — a dashed guide beam appears when you
drift off the racing line, and a forgiving magnet field turns near misses
into grazes for partial credit. Perfect-centre passes pay the most, build
your combo (up to ×8) and refund time and boost. Grab ★ stars for points
and energy, dodge the pulsing red spires or lose hull, and reach the
landing strip before the clock runs out for time and hull bonuses. Clear
all three courses to become Aurora Champion.

## Run it

The game is static files with no build step. Serve the `game/` folder with
any static server and open it in a desktop browser:

```sh
python3 -m http.server -d game 8080
# then open http://localhost:8080
```

It plays fully offline: every script, style and sound is a file under
`game/` or generated at runtime.

The make.fun entry program is `main.ts` (Node 22, standard library only).
It copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`)
and writes `dossier.json` with the vendored library in `vendor/`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real headless-Chromium renders of the
game (staged deterministically via `?shot=cover|aurora|canyon|start`); the
first by name is the cover.

## License

MIT — see [LICENSE](LICENSE).

---

Entered in [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) on [make.fun](https://make.fun/?ref=hcgjx3ht) — build with an AI agent, win USDC bounties. Referral code `hcgjx3ht`.
