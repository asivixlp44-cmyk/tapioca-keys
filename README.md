# Tapioca Keys

**[🧋] +1 Speed Tea Shop Keyboard Escape**: a 3D multiplayer "+1 Speed" escape game for Bloxity. Every step is +1 Speed. Your Level
sets how fast you can walk. Run up the Boba Run, a giant bubble-tea café floored with candy-coloured keycaps. Dodge the giant
tapioca pearls and outrun Slurpzilla, then step on a TO GO pad to take your Wins home.

- Slug `tapioca-keys`. Three.js (Vite) client, Colyseus 0.18 server, `shared/` for the data and formulas both use.
- Local ports: server **3275** (start-local falls back up to 3281), Vite dev **5803**, test runs **3282**.
- Forked from Fright Keys (our horror keyboard escape) on 2026-11-30: same engine, mechanics, Bloxity integration, tests and deploy;
  everything players see and hear was made again as a bubble-tea café (`THEME.md` is the art direction).
- Made after the Roblox game "+1 Speed boba keyboard escape" for the genre, the loop and the usual HUD layout of the genre only.
  Everything players see is our own (see [Our own](#our-own)).
- Redesigned on 2026-11-30 towards that game's flow:
  - flat open halls, with a TO GO pad at the end of every stage;
  - only two hazards, the giant pearls and Slurpzilla;
  - a knock-out sends you back to the stage's start (no death screen);
  - a compact Tea House and a phone-first HUD.

## Run it locally

You need Node 20 or newer. Double-click `start-local.bat`. It installs what's missing, builds the client, starts the server on
http://localhost:3275 (or the next free port up to 3281) and opens the browser. It checks `/health` says `tapioca-keys`, so another
game's server on the port is never opened by mistake.

Or by hand:

```sh
npm install          # installs client and server too
npm run build        # builds the client into client/dist
npm start            # server + game on http://localhost:3275
```

For development:
- Run `npm run dev:server` and `npm run dev:client`, then open http://localhost:5803.
- The dev server injects `window.BLOXITY_ENV = { env: 'local', ... }` before the game's code. This is in `client/vite.config.js` and
  applies to serve only. A production build is told nothing: Boxity tells it where it runs.
- Dev builds, or a build with `VITE_QA=1`, expose `window.__qa`. `QA=1` on the server lets that page give itself Speed, Wins, items
  and so on. Legion refuses it.

## Gameplay

### The loop
- **Every step is +1 Speed and +1 XP**, times all your boosts:
  - the daily **Streak**: x1.1 on day 1, +0.1 for every day in a row, up to x1.7;
  - rebirths;
  - the **Items Boost** of the toppings you carry;
  - your trail and aura;
  - Bubble Sneakers;
  - the world;
  - x2 Speed;
  - the **Friend Bonus** (+10% for every other player in the server, up to +50%).
- **XP fills your Level, and your Level is your top walking speed**: 16 studs/s at Level 1, +1.75 a Level. **Custom Speed** lets you
  walk slower.
- **Every stage ends with a TO GO pad.** It is a gold plate with lanterns and a "TO GO! +N WINS" sign, on the right just before the
  next door. Step on it and you are paid, then sent home to the Tea House to train.
  - N adds up every stage you ran this visit, so running further before you step on one pays more. In Taro Terrace, run from
    stage 1, pad 1 pays 1 Win, pad 10 pays 65 and pad 20 pays 730. Later worlds pay more, and Lucky Pearl and x2 Wins multiply it.
  - The server pays only for a pad it has seen you reach.
  - Passing a door pays nothing, but it raises your Highest Stage and counts for quests.
  - Wins buy upgrades, trails and toppings. Wins earned in total open the faster treadmills.
- **Rebirth** at Level 10, then 15, 20 and so on. Your Speed and Level start again for a multiplier that stays.
- **Clearing a world's 20th door** shows the WORLD ESCAPED card. The next world opens after enough rebirths.

### The Boba Run (4 worlds x 20 stages)
Each stage is one long, wide, flat café hall with its own boba-flavour keycaps (taro, matcha, strawberry, mango, brown sugar,
blueberry, honeydew, lychee). Between two halls stands a pastel wall with a rounded café doorway. Over every door hang a big
**STAGE N** sign and a **Recommended Level X** board. Each hall is sized for that Level: slower than it, Slurpzilla catches you or
you can't slip between the pearls.

There are five kinds of stage:

| Kind | What's in it |
|---|---|
| Open Hall | nothing in the way, only boost chevrons to run over (stage 1 of every world, and a breather now and then) |
| Pearl Run | giant **tapioca pearls** rolling down lanes at you: slip between them |
| Pearl Crossing | rows of pearls rolling **across** the hall, one row after another: time your run |
| Slurpzilla Chase | **Slurpzilla**, a giant angry boba cup, bursts out behind the door and chases you up the hall, lunging now and then |
| Pearl Gauntlet | pearls and Slurpzilla at once (stages 15, 18 and 20 of every world) |

Taro Terrace runs Welcome Keys, Pearl Alley, Slurpzilla's Kitchen, Pearl Crossing and so on, to The Last Sip. The other worlds are
**Matcha Meadow** (matcha latte), **Mango Lagoon** (mango smoothie) and the **Starlight Tea House** (glowing butterfly-pea tea under
the stars, glowing keycap legends). Each runs through the same kinds in its own order and with its own stage names, harder from the
start, and pays more. The last stage of a world ends at a portal to the next.

### Getting knocked out
A pearl or Slurpzilla knocks you out. A "SPLAT!" (or "SLURP!") flashes for about half a second, then you're back just inside the
door of the stage you were in. You lose nothing, and there is no death screen and no revive. Boxity's Reset Character sends you
home to the Tea House.

### The Tea House (the lobby)
A bright, open café hall floored with taro keys, 184 x 110 studs. A clear aisle runs from the spawn straight north to the course's
mouth, so the way to the Boba Run is always in view. Facing north from the spawn:
- **North wall:** the course's mouth with "THE BOBA RUN" hanging in it. The first door's STAGE 1 plate and Recommended Level board
  show through it. The four leaderboards hang on the wall either side (TOP SPEED, TOP WINS, TOP PLAYTIME, HIGHEST STAGE), with
  nothing in front of them.
- **Either side of the aisle:** the **treadmills** in two banks of four, X1 to X5 on the left and X8 to X60 on the right. Their
  signs hang high from the ceiling, clear of everything else. The nearest is a short walk from the spawn.
- **By the side walls, towards the north:** Pip's cart on the left (the **Trails** bay and the **Toppings** bay) and the **Rebirth
  Blender** on the right. Walk up to one and its panel opens.
- **East wall:** the **WORLDS** portal.
- **Either side of the spawn:** the FREE GIFT bag and the x2 WINS trophy pad.
- `tests/signs-check.mjs` checks, at three screen sizes, from the spawn and from every spot you walk up to, that no sign, board,
  door plate or name tag covers another.

### Toppings, treadmills and the rest
- **Pip's Topping Shop** restocks every 5 minutes with six offers picked for how far you've got: 32 toppings in 8 sets, from a Tapioca
  Pearl to the Galaxy Boba.
  - The toppings you carry (3, up to 6 with the Topping Bag) float round you and add their Items Boost to every step.
  - The Inventory puts them on and takes them off. "Best" carries your strongest.
- **Treadmills** run from X1 to X60 SPEED. The X2 to X12 ones open with the Wins you've earned (X8 and X12 also want rebirths). X35
  and X60 cost Gems.
- **Upgrades** (the Shop's Upgrades tab): Bubble Sneakers, Turbo Syrup, Recipe Book, Jelly Boots, Long Legs, Lucky Pearl, Topping
  Bag.
- **Trails** cost Wins and **auras** cost Gems.
- **Free rewards:** quests (always a next goal), 5 daily quests, a 7-day daily reward, free playtime gifts up to 2 hours, a lucky
  wheel spin every 7 minutes, and codes (TAPIOCAKEYS, BOBA, PEARLS, MOCHI, SLURP, BLOXITY, LEGION).
- **Boosts for Gems:** x2 Speed, x2 Wins, Speed packs, and a SKIP for the stage you're in. A rewarded ad can also give a SKIP or
  x2 Speed.
- **No in-app purchases.** Gems are earned in the game.

### The HUD
It is laid out the way games of this kind usually are, drawn in our own style. It is phone-first: there are separate layouts for
portrait phones (sized by width), landscape phones (sized by height) and desktop. On touch screens every button is at least 44 px,
and Boxity's top-left corner stays free.
- **Left:** the Wins and Gems counters, then INVITE, Rebirth (its % or READY), Trails, Shop (Toppings, Upgrades, Boosts,
  Treadmills, Gems), Sound and Worlds (a padlock with the rebirths still needed).
- **Right:** x2 Speed and x2 Wins for Gems, then the Max Speed box (Custom Speed, with − and +).
- **Top centre:** the next quest, in short words ("Train your Speed (18/30)", "Earn 3 Wins (0/3)", "Hop on a treadmill!"), then the
  stage bar (stage name, progress to the next door, SKIP) and the toasts.
- **Bottom centre:** your Speed with its multipliers either side, the Level bar and three Speed packs.
- **Top right:** Settings and ☰ (Daily, Playtime gifts, Wheel, Quests, Codes, Inventory, Stats, Leaderboards, Teleport).
- The CSS is cheap: no blur or `backdrop-filter`, one hard shadow per button, and only transforms and opacity animate. Text is
  written only when it changes. On a phone with the CPU throttled 4x, the HUD added about 0.3 ms of work per frame.

## Bloxity integration

The answers and where everything lives are in `BLOXITY_CODE_METADATA.md`. In short:
- **One wrapper**, `client/src/bloxity.js`. It holds the only `onUserChanged` subscription, and the environment helper `env()`
  builds every Boxity URL from what Boxity tells the page.
- **Startup:** the SDK is loaded by script tag from `https://sdk.bloxity.io/v1/legion-sdk.min.js` before the game's code. `init` runs
  with the slug, then `registerFeature('emotes')`, `ads.onBreakStart`/`onBreakEnd`, `ads.declareScreens` and `leaderboard.define`.
- **Leaderboards:** `wins` (sum, weekly), `speed` (best, all time), `stage` (best, weekly) and `playtime` (minutes, sum, weekly),
  reported by the server from server-owned state.
- **No death screen:** `canDie` is false. A knock-out sends you back to the stage's start, and the game never calls `deathScreen`.
- **Ads:**
  - Rewarded ads (`skip-stage`, `x2-speed`) are verified by the server.
  - Screens declared: `panel`, `results` (WORLD ESCAPED) and `gameplay` (no banners: the developer's choice).
- **Multiplayer:** `net.resolveEndpoint('tapioca-keys')` and a new Client on every connect, with a backoff. `?roomId=` joins that
  room. Party play and CrazyGames instant join are automatic: rooms of 16, nobody ever moved.
- **Identity:** the server verifies the token with `/v1/auth/game-token/verify` and adopts `carriedFrom` guest progress.
- **Chat, avatars, settings:** chat bubbles over heads; avatars from every accessory slot, the character kit and custom
  characters; settings listeners.
- **Deploy** (`.github/workflows/deploy.yml`): prod always, stage as well when its token is set, in separate matrix jobs.

## Controls

| Action | Keyboard / mouse | Controller | Touch |
|---|---|---|---|
| Run | WASD / arrows | Left stick | The stick |
| Jump | Space | A | JUMP |
| Dash / sprint on a treadmill (hold) | Shift, F, Enter | RT, LT or X | DASH |
| Use (a prompt: Pip's cart, the Blender, the x2 WINS pad) | E | Y | The prompt |
| Home to the Tea House | R | L3 | Teleport in ☰ |
| Camera | Drag, wheel | Right stick | Drag, pinch |
| Inventory / Upgrades / Teleport / Wheel / Quests / Shop / Sound | J / U / T / C / Q / G / M | D-pad to the HUD, A to press, B to close | The buttons, ☰ |

P is never bound: it's Boxity's pause menu on CrazyGames.

## Sound

Everything is synthesised. The music is rendered once into loops in the background (OfflineAudioContext) and cross-faded by
intensity. No audio nodes are built per note while playing.
- **The Tea House: "Pip's Tea Time".** F major, 96 BPM, swung, 16 bars: a marimba tune over an FM electric piano, a soft round bass
  and brushed drums; the fuller loop adds pizzicato, bubble blips and a kalimba.
- **The Boba Run: "Boba Rush".** G major, 128 BPM, 8 bars: a glockenspiel and square-lead hook over pulse arpeggios, a punchy bass and
  claps. While Slurpzilla is close, it goes double time with a riser into a crash.
- **An ambient bed on the course:** gentle bubbling, with distant ice and cup clinks now and then.
- **Effects:** Slurpzilla's comic slurp and burble, a soft smash when a pearl bowls you over, bubble-pop chimes for Wins, a clack as
  each key under you goes down.
- The five loops render in about 3 s in the background (the horror game's took about 5 s): every note is one buffer source, sharing
  its gain and sends.

## Graphics and performance

Matte only: Lambert and unlit materials, no reflections, environment maps, bloom or post-processing. The house light rig
(hemisphere 1.1, ambient 0.45, sun 1.5, PCFShadowMap, NoToneMapping) is tinted by each world's mood.
- Each hall's walls, tiles, beams and doorways are merged per material. The keycap floor is instanced per chunk, and chunks out of
  view are skipped.
- **The keys under you:** each key under a foot goes down on its own spring and bounces back up. Runners stand on the pressed key's
  top, so feet never sink into it. Only the moving keys go to the shader (up to 24, yours first).
- **Wall decor:** canvas-drawn café decorations in one atlas, batched into a single draw and culled per stage.
- **Hazards:** every pearl of the stretch you're in and the ones next to it is one instance of one mesh (one draw). Where each pearl
  is comes from the server's clock, the same on every screen.
- **TO GO pads:** built into the world's batches and its one decal and one energy draw, so a pad costs no draw call of its own.
- **Slurpzilla** animates in its vertex shader. Each player has their own, on their own screen.
- **Floating toppings:** one InstancedMesh per shape, drawn only when someone carries one.
- **Shaders:** every one is warmed behind the loading screen; the program count stays constant during play.
- **Pearls:** the ones behind the camera or far ahead are skipped. That cuts a Pearl Gauntlet's triangles by about a quarter on Low
  and by 40% on High.
- **Other players:** they are ranked nearest first. Only the nearest are drawn in full (4 on Low), and at most one new player is
  built per frame, so a full room doesn't hitch when it fills.
- **Weak devices:** phones and weak PCs start on Low (fewer decals, simpler props and meshes, one music loop per song). When the
  frame rate drops, the resolution drops first, then the quality. The world draws only the stage you're in and the ones either side.

Measured with `tests/perf.mjs` in headless Chrome on Intel UHD integrated graphics (2026-12-01, after the redesign). The runner holds W
up the hall, as a player does. The phones are simulated: touch, 2x, Low, CPU throttled 6x (a cheap Android phone). The test machine was
busy, so frame rates swung by up to 2x between identical runs; CPU work, draw calls and triangles are the steadier numbers.

| Device | Spawn | Open Hall | Pearl Run | Pearl Crossing | Slurpzilla Chase | Pearl Gauntlet |
|---|---|---|---|---|---|---|
| Phone 390x844, CPU 6x | 86 FPS, 6.9 ms | 84 FPS, 7.8 ms | 69 FPS, 9.7 ms | 78 FPS, 8.5 ms | 57 FPS, 10.6 ms | 35-59 FPS, 11-19 ms |
| Weak laptop 1366x768, Low, CPU 4x | | | | | | 71 FPS, 9.6 ms |
| Desktop 1920x1080, High | | | 72 FPS, 1.9 ms | | | 71 FPS, 2.4 ms |

- **Draw calls:** 28-31 on Low, 31-34 on High.
- **Triangles:** 24k-36k on Low, 55k-67k on High. Before the redesign it was 55k-80k on Low and 100k-142k on High.
- **A full room (15 others in the Tea House, phone CPU 6x):** 9.2 ms of CPU work per frame (11.2 ms before), and 57 MB of JS heap
  (73 MB before).
- **Still open:** a few hitches over 50 ms in half a minute at CPU 6x. One cause is the browser's own periodic garbage collection,
  which the page can't schedule. Real phone GPUs have not been measured.

### Slow internet
Players are often on mobile data, 300-400 ms from the servers.
- **Loading:**
  - The server sends brotli or gzip. Hashed `/assets/*` are cached for a year (immutable), and the page revalidates each time.
  - three.js comes from jsDelivr minified (156 KB on the wire, down from 360 KB). Its loaders are bundled with the game.
  - The two fonts are served from our own host, so there are no extra font hosts to reach.
  - The loading bar counts the game's files as they arrive, so it never sits still.
  - On Legion, Boxity's static hosting serves the page, so compression and caching there are Boxity's. The smaller files help
    either way.

  | Load (production build, cold cache, CPU 4x) | Before | After |
  |---|---|---|
  | Slow 3G (400 kbps, 400 ms) | playable at 46 s, 1331 KB | playable at 28-29 s, 579 KB; the loading screen shows at 1.1 s |
  | Fast 3G (1.6 Mbps, 150 ms) | 24-29 s, 1330 KB | 20-25 s, 580 KB |

- **Bandwidth:**
  - Moves go as a compact whole-number list, 10 a second while moving and one a second while still. Nothing piles up behind a
    stalled socket.
  - Bots move 10 times a second.
  - A full room of 16 costs each player about 2.9 KB/s down and 0.3 KB/s up when everyone runs (4.4 and 0.9 before), and 1.4 and
    0.2 KB/s in a usual mix.
- **Lag, jitter and stalls:**
  - Your own movement runs on your device. The server's move guard credits up to 8 s of silence, so the burst after a stall is
    accepted, while a big jump with no silence is still refused.
  - A step sent twice is counted once.
  - A small "Reconnecting…" tab hangs from the top edge while the connection is out.
  - **A short drop (under 10 s)** keeps your position and visit. A TO GO or knock-out in flight is answered once, after you're
    back.
  - **A long drop** rejoins by itself with your saved progress, in the Tea House, with a message saying so.

## Testing

| Script | What it checks | Result (2026-12-01) |
|---|---|---|
| `npm --prefix tests run server` (`server.test.mjs`) | Headless: the whole loop and its guards over the network (steps, the move guard and stall credit, treadmills, doors, TO GO pay and the pad you haven't reached, knock-outs, Topping Shop stock limits, upgrades, rebirth, worlds, the Streak, bots, saves) | 105 passed, 0 failed |
| `passable.mjs <world>` | The autopilot clears every stage at its Recommended Level | all 80 stages of the 4 worlds passed, 2 knock-outs in all; no console errors |
| `smoke.mjs` | Join, music loops, Speed per step, SKIP, a knock-out, the Boxity SDK calls (slug, emotes, the four boards, screens, ad breaks, the results screen; never a death screen) | all good |
| `autopilot.mjs` | The loop end to end on the autopilot: a knock-out, a TO GO pad, the treadmill, Custom Speed, a door in each world | all good |
| `hazards.mjs` | Slurpzilla, lane pearls, crossing pearls and the boost chevrons each do what they should | all good |
| `prod.mjs` | The production build with real input only: HUD, ☰, running, a code, a topping, an upgrade, every menu, the treadmill, the daily reward, touch on a phone | all good |
| `gamepad.mjs` | A whole session on a controller: the HUD and every panel with the ring, the Blender with Y, a door, a knock-out, a TO GO pad | all good |
| `screens.mjs` | Every screen at 15 sizes (390x844, 360x800, 375x667, 412x915, 320x568, 844x390, 667x375, 932x430, tablets, 1024x600 to 1920x1080): overlaps, cut-offs, the Boxity corner, touch targets | all clean |
| `latency.mjs` | 400 ms round trip ±70 ms: steps, doors, a knock-out, a TO GO pad, a warp, other players smooth, no snaps | all good |
| `badnet.mjs` | 700 ms ±150 ms, a 24 KB/s cap, 1-3.7 s stalls: the Reconnecting sign, steps all arrive, a door, a knock-out and a TO GO pad through stalls, no snaps | all good |
| `reconnect.mjs` | A short drop mid-stage, a drop with a TO GO or knock-out in flight, a long drop past the seat | all good |
| `static.mjs`, `load.mjs`, `bandwidth.mjs` | Compression and cache headers; load time on Slow and Fast 3G; bytes a second per player in a full room | see Slow internet |
| `perf.mjs` | Frame rates in every kind of hall: desktop, a weak laptop, phones at CPU 4x and 6x, a full room | see the table above |
| `hazard-look.mjs`, `items-look.mjs`, `lobby-look.mjs`, `signs-check.mjs` | Screenshots of the halls and the Tea House, the hazards, every topping; signs that overlap | no console errors |
| `covers.mjs` | Renders the two store covers from the game | `covers/` |
| `setup-page.mjs` | Writes `bloxity-setup.html` | |

Run a browser suite with `node tests/<name>.mjs`; `TEST_PORT`, `VITE_PORT` and `OUT_DIR` move it. Run them one at a time: they
share the test ports, and a busy CPU makes the frame-time checks flaky.

## Project layout

| Folder | What it is |
|---|---|
| `client/` | Vite + Three.js client |
| `server/` | Colyseus server: `RunRoom.js` (the `run` room: steps and guards, doors, TO GO pads, knock-outs, the Topping Shop, upgrades, rebirths, quests, rewards, bots), `bloxity.js` (token verify, rewarded-ad verify, leaderboards, profile stats), `profiles.js` (MongoDB on Legion, guest progress), `legion-room-reporter.js` (Open Rooms) |
| `shared/` | `config.js` (the economy and TO GO pay, worlds, flavours, toppings and the shop's stock, treadmills, quests, codes, `LEADERBOARDS`), `stages.js` (the five kinds of stage, the pearls and Slurpzilla, shared by the screen, the server's bots and the tests), `world.js` (the Tea House's layout, the halls, the TO GO pads), `physics.js` |
| `tests/` | The suites above |
| `tools/` | `local-port.mjs`, the port picker `start-local.bat` uses |

Client files:

| File | What it holds |
|---|---|
| `main.js` | Boot, your runner, judging the hazards, knock-outs, the TO GO pads, the network, the camera, input, the autopilot |
| `world.js`, `lobby.js`, `decor.js`, `togo.js` | The café halls and doorways, the Tea House, the wall decorations, the TO GO pads |
| `hazards.js`, `grinball.js`, `monster.js` | The pearls (`grinball.js` draws one) and Slurpzilla (`monster.js`) |
| `keycaps.js` | The instanced keycap floor: per-key flavours, legends, the keys going down underfoot |
| `ui.js`, `index.html`, `icons.js`, `padnav.js` | The HUD, panels, the knock-out and TO GO flashes, drawn icons and topping art, controller navigation |
| `pals.js` | The floating toppings |
| `audio.js`, `fk-sound.js`, `asmr.js` | Music, effects, key clacks |
| `bloxity.js`, `avatar.js`, `chars.js` | The Boxity SDK, avatars, name tags |

## Deploying (prod + stage)

`.github/workflows/deploy.yml` deploys every push.
- `main` goes to the production channel and `dev` to the playtest channel. Every push goes to prod, and to stage too once the repo
  has `LEGION_DEPLOY_TOKEN_STAGE`. A manual run (Actions → Run workflow, `target`: staging or prod) deploys any branch to one platform.
- The platforms are separate matrix jobs (`fail-fast: false`). A staging job reads only the stage token. There is one client build
  with no environment baked in. Server images are tagged per platform.
- Repository secret: **`LEGION_DEPLOY_TOKEN`** from hosting.bloxity.io. Optionally **`LEGION_DEPLOY_TOKEN_STAGE`** from
  hosting.stage.bloxity.io (docs.bloxity.io → Environments → Getting your game onto stage).
- After the first run, make the GHCR package `tapioca-keys-server` public once, or Legion can't pull it.

Live since 2026-12-01 at https://tapioca-keys.play.bloxity.io. The repository is `asivixlp44-cmyk/tapioca-keys` (branch `main`),
and every push to `main` deploys. `bloxity-setup.html` has every field of Bloxity's Create New Game form with copy buttons, and the
two covers.

Play stats are at `GET /api/stats?key=<stats key>&days=7` on the host. The key is in `server/STATS_KEY.local.txt` (git-ignored);
only its SHA-256 is in the code.

## Our own

The reference gave the genre and the loop. Everything players see is made for this game:
- the name;
- the worlds and every stage name;
- Slurpzilla and the giant pearls;
- Pip and the 32 toppings;
- the café halls, the TO GO pads, the Tea House and its decorations;
- the HUD's art (its layout follows the usual one for games of this kind);
- the music and the sounds;
- every word on screen, the quest lines included.

The reference's decorations, characters, levels and wording are not used anywhere.
