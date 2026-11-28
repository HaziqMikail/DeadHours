# GamePix SDK v3 — Integration Guide for DEAD HOURS

Source: https://partners.gamepix.com/sdk/doc/javascript (verified against the docs on 2026-11-28).
Where a section says "Not in docs", check the GamePix Guidelines page before relying on it.

## 1. Current state of this project (what must change)

`game.js` has a `gpx*` hook block at the top, but it targets the **legacy** API and the SDK
script is **not loaded** in `index.html`, so today nothing reaches GamePix.

| Hook in game.js | Problem | v3 replacement |
|---|---|---|
| `GamePix.pause()` / `GamePix.resume()` | Not in v3. We should *receive* pause/resume, not send them | `GamePix.events.on('pause' \| 'resume', fn)` |
| `GamePix.gameOver()` | Not in v3 | `GamePix.sadMoment('game_over')` |
| `GamePix.happyMoment()` | Exists, but takes an optional type | `GamePix.happyMoment('boss_defeated')` |
| `GamePix.updateScore(n)` | Legacy, still listed | Keep (numbers only) |
| (missing) | Required in manual lifecycle | `lifecycle.loading()`, `lifecycle.loaded()`, `lifecycle.gameStart()` |

## 2. Load the SDK (index.html)

Put this **before** `three.min.js` and every game script, so storage sync works:

```html
<script>window.GamePixConfig = { lifecycle: 'manual' };</script>
<script src="https://integration.gamepix.com/sdk/v3/gamepix.sdk.js"></script>
```

`manual` lifecycle (recommended) means you must call `lifecycle.loaded()` yourself.

## 3. Lifecycle

```js
GamePix.lifecycle.loading(percent); // integer 0-100, never decreasing; ignored after loaded()
GamePix.lifecycle.loaded();         // Promise; REQUIRED in manual mode; call once
GamePix.lifecycle.gameStart();      // true the first time, false afterwards
```

Where to call them in this game:

- `loading(100)` and `loaded()`: at the end of `game.js` boot, right after `loop()` starts and the title panel is shown.
  (All assets are procedural, so there is nothing to stream. One `loading(100)` is enough.)
- `gameStart()`: in `startNewRun()` when the player presses START or RESTART.

## 4. Pause / resume (receive, don't send)

GamePix fires these around ads and Player overlays. Handlers must be **idempotent**, must
freeze gameplay **and mute audio**.

```js
GamePix.events.on('pause',  () => { /* freeze + AUD.suspend() */ });
GamePix.events.on('resume', () => { /* unfreeze + AUD.resume() */ });
```

Project note: `pauseGame()` / `resumeGame()` already freeze the game and call
`AUD.suspend()` / `AUD.resume()`. But they show the "PAUSED" panel, which is wrong for an
ad pause. Use a separate flag (e.g. `sdkPaused`) so the loop skips `update()` without
showing the panel, and so a user pause and an SDK pause don't resume each other.

## 5. Signals

All one-way, require `loaded()` first:

```js
GamePix.happyMoment('boss_defeated'); // killZombie() when z.isBoss
GamePix.happyMoment('high_score');    // gameOver()/showWinScreen() when score > hi
GamePix.happyMoment('city_cleared');  // showWinScreen()
GamePix.sadMoment('game_over');       // gameOver()
GamePix.updateScore(score);           // legacy, numbers only, call when the score changes or at run end
GamePix.updateLevel(round);           // legacy, numbers only, call at the end of each round
```

Use stable `snake_case` type names.

## 6. Ads (optional but standard)

```js
const r = await GamePix.ads.interstitial(); // { success, message? }
const r = await GamePix.ads.reward();       // grant reward ONLY if r.success === true
```

- Requires `loaded()` first. Await each ad before requesting another (a new request cancels the pending one).
- The SDK calls your pause/resume handlers automatically around ads.
- Suggested spots: interstitial on the YOU DIED screen before RESTART. Rewarded ad could be
  "revive with 50% HP" (needs a new feature). Never show an ad mid-combat.
- Ads must not be requested right at page load.

## 7. Storage

`localStorage` syncs automatically **if the SDK loads first**. This project uses `dh3_hi` and
`dh3_mute`, both read with `getItem` on a known key, which is the supported pattern.
Do not enumerate storage (`length`, `key(i)`, `Object.keys`), and do not use IndexedDB.

## 8. Language, user, login (not needed for this jam)

`GamePix.lang()` returns a 2-letter code (en, bg, de, el, fi, fr, it, nl, pl, pt). The game is
English-only, so skip it. `GamePix.user.*` is only needed for login or a backend. Skip it.

## 9. Test locally

Outside the Player (localhost, 127.0.0.1, file:) the SDK simulates it. Serve the folder, e.g.
`python -m http.server 8000`, then open:

```
http://localhost:8000/index.html?gpx_inspector=1
http://localhost:8000/index.html?gpx_inspector=1&gpx_ad=success
http://localhost:8000/index.html?gpx_ad=nofill      # ad never fills: game must keep working
http://localhost:8000/index.html?gpx_ad=error
```

`gpx_inspector=1` shows an overlay with SDK state and logs lifecycle, ad and pause/resume events.
Check that: `loaded` fires once, `gameStart` fires on START, pause freezes the game and audio.

## 10. Submit (via the Xsolla MCP `gamepix` tools)

Available tools: `get_account`, `list_jams`, `create_game`, `create_draft`, `update_draft`,
`get_build_upload_url`, `get_asset_upload_url`, `get_asset_status`, `submit_for_review`.
Rough order: `get_account` (can I publish?) -> `list_jams` -> `create_game` -> `create_draft`
-> upload build zip (`get_build_upload_url`) -> upload icon and cover (`get_asset_upload_url`,
check with `get_asset_status`) -> `update_draft` -> `submit_for_review`.

Build zip: `index.html` at the zip root, plus `core/`, `characters/`, `maps/`, `game.js`,
`palette.js`, `three.min.js`. Leave out `.git`, `home.html` (unless wanted) and this guide.
Check the exact upload format and required fields with `describe_operation` before calling.
`create_draft`, `update_draft` and `submit_for_review` change data and need your confirmation.

## 11. Pre-submit checklist

- [ ] SDK script and `GamePixConfig` come first in `index.html`
- [ ] `loaded()` called once; `gameStart()` on each run start
- [ ] `events.on('pause'/'resume')` freeze gameplay AND audio, and are idempotent
- [ ] No calls to the removed `GamePix.pause/resume/gameOver`
- [ ] Game works with `gpx_ad=nofill` and `gpx_ad=error`
- [ ] No external network calls beyond the SDK (all assets are procedural)
- [ ] Tested at several window sizes (the Player is embedded in an iframe)
- [ ] Icon, cover and description ready
- [ ] Rules/size/format limits checked in the GamePix Guidelines (Not in docs)
