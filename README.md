# updraft-atlas-flight-game

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/wufeifan128-cloud/updraft-atlas-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/wufeifan128-cloud/updraft-atlas-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Updraft Atlas** — a complete, original flight game in the browser. You pilot a lantern glider in chase view over a dawn canyon: a winding river, pine banks, rock spires and storm cells below, the glider in frame with wingtip lanterns lit. Thread each golden **target ring** ahead (dead-centre hits build a combo), ride golden **thermal updrafts** to climb for free and refill lantern oil, gather stardust, and mind the lit instrument HUD — altitude and airspeed tapes, heading compass, artificial horizon, hull and oil gauges. Three charts (Dawn Canyon, Ember Narrows, The Storm Atlas) tighten the rings and harden the weather; after the last gate you must come in low over the lantern-lit **runway** and land for your grade. Keyboard (arrows/WASD, Shift throttle, Space brake, P pause, R restart, M mute, H help), mouse and touch steering, synthesized WebAudio wind and chimes, zero network requests: `game/index.html` is plain static files.

## Run it

```sh
node main.ts
```

That hands the entry in (copies `game/` and `screenshots/` to `/output`, or to `MAKEFUN_OUTPUT_DIR` when set, and writes `dossier.json`). To play, serve the `game/` folder with any static file server and open it in a desktop browser, e.g. `python3 -m http.server -d game 8080`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
