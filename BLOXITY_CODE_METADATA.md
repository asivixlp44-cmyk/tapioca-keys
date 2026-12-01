---
game: Tapioca Keys
slug: tapioca-keys
canDie: false
hasScore: true
multiplayer: true
hostedOnBoxity: true
roomSize: 16
gameplayAds: false
inAppPurchases: false
---

# Tapioca Keys: Boxity integration notes

Answers from the developer (2026-11-30):

- **canDie: false.** Nothing on the Boba Run (the bubble-tea keyboard course) kills the player, so the game never calls
  `Legion.SDK.deathScreen`. Two hazards can knock you back:
  - Slurpzilla, the giant boba cup that chases you;
  - the giant tapioca pearls, rolling down a lane or across the hall.

  A knock-out is a short "SPLAT!" (or "SLURP!") flash (`knockFlash` in `client/src/ui.js`), about half a second long. You are then
  back just inside the start of the stage you were in. You lose nothing: no Wins, no Speed, no stages already passed. There is no
  card, no countdown and no revive. The server counts it as "Times Caught" (`onKnock` in `server/src/RunRoom.js`).
  - Boxity's "Reset Character" (`respawn_request`) sends a living player straight back to the Tea House.
- **hasScore: true.** Four boards, declared in `shared/config.js` (`LEADERBOARDS`).
  - The client calls `leaderboard.define()` right after init.
  - The server reports scores from server-owned state (`server/src/bloxity.js` `queueScore`, `server/src/RunRoom.js`) and batches them
    every 15 s.

  | id | label | order | mode | format | reset |
  |---|---|---|---|---|---|
  | `wins` | Wins | desc | sum | compact | weekly |
  | `speed` | Top Speed | desc | best | compact | none |
  | `stage` | Highest Stage | desc | best | number | weekly |
  | `playtime` | Playtime (minutes) | desc | sum | number | weekly |

  When each one is reported:
  - `wins`: every Win as it becomes yours (a TO GO pad, rewards, quests, codes). Each stage ends with a TO GO pad. Stepping on it
    pays the Wins for every stage run this visit and sends you home to the Tea House. The server pays only for a pad it has seen you
    reach (`onTogo`).
  - `speed`: once a second, only when the player's top Speed has gone up.
  - `stage`: when a door is passed further than ever before, counted across the worlds (Stage 1 of Matcha Meadow is 21: a world has
    20 stages).
  - `playtime`: +1 for every full minute played, counted on the server's own clock (`RunRoom.tick`).

  Only `legion_` identities are reported. The in-game TOP SPEED / TOP WINS / HIGHEST STAGE boards in the Tea House show the server's
  own top 10; the Leaderboards panel's button opens Boxity's panel (`leaderboard.open('wins')`).
- **Gameplay banners: off.** The screens declared:
  - `panel`: the Shop (its Toppings, Upgrades, Boosts, Treadmills and Gems tabs), Inventory (toppings, trails, auras), Quests, Daily,
    Playtime gifts, Wheel, Rebirth, Teleport, Worlds, Leaderboards, Codes, Settings, Stats.
  - `results`: the WORLD ESCAPED card when the last door of a world is passed.
  - `gameplay`: declared with no banners.

  There is no start menu and no lobby screen: the player lands straight in the Tea House.
- **No in-app purchases.** Everything costs Wins or Gems earned in the game, so there is no Gems purchase and no webhook.
- **Rewarded ads:**
  - `skip-stage`: a FREE SKIP of the stage you're in.
  - `x2-speed`: x2 Speed for 10 minutes.

  Each is offered only while `ads.isAvailable()`. The server checks every token with `POST {BLOXITY_API_URL}/v1/ads/reward/verify`
  before granting anything (`onAdSkip`, `onAdX2`).

Where things live:

- **Client SDK wrapper:** `client/src/bloxity.js`. It holds:
  - the only `onUserChanged` subscription;
  - the environment helper `env()` (every Boxity URL is built from what Boxity tells the page; prod when nothing is told);
  - avatar slots, the character kit and custom characters;
  - chat, ads, leaderboards and settings.
- **Avatars:** `client/src/avatar.js`.
  - It draws every slot from `avatar.getAccessorySlots()`.
  - It uses the platform character kit when `character.canDress` is true.
  - It loads custom characters from `avatar.getCharacterFor`, and takes skins from `avatar.getSkinTextureUrlFor`.
- **Server:** `server/src/bloxity.js` handles:
  - identity: `POST /v1/auth/game-token/verify`, with `carriedFrom` guest progress;
  - rewarded-ad verification;
  - the leaderboards report;
  - profile stats (Highest Stage, Wins, Top Speed, Rebirths, Items Bought, Times Caught, Worlds Escaped, Playtime).

  Guest progress adoption is in `server/src/profiles.js` (`adoptGuestProgress`). Open Rooms come from
  `server/src/legion-room-reporter.js` (`installRoomReporter()` after `listen`).
- **Matchmaking:** `client/src/main.js` `serverEndpoint()` resolves a pod with `Legion.SDK.net.resolveEndpoint('tapioca-keys')` on
  every connect.
  - It builds a new Client each time and retries with a backoff for up to a minute.
  - No socket ever opens to `tapioca-keys.host.bloxity.io`.
  - A `?roomId=` joins that room through its pod's relay first (`{playUrl}/v1/dir/tapioca-keys/list`), else normal matchmaking.
- **Chat:** with Boxity chat, each player's latest line shows over their head, found by their Boxity id (`PlayerState.bx`).
- **Emotes:** `game.registerFeature('emotes')` runs right after init. `play_emote` plays on your avatar and is relayed to the room.
- **Ad breaks:** `ads.onBreakStart` stops the frame loop and suspends the audio; `onBreakEnd` resumes both.
- **Party play / CrazyGames instant join:** automatic. The SDK is loaded by script tag from `https://sdk.bloxity.io/v1/legion-sdk.min.js`
  before the game's code, every connect goes through `net.resolveEndpoint` then `joinOrCreate`, the room's `maxClients` is 16, and
  nobody is ever moved to another room. P is never bound (Boxity's pause menu on CrazyGames).
