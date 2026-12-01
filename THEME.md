# Tapioca Keys: the look and the sound

Tapioca Keys is forked from Fright Keys (a horror game). The engine and the core systems stay; the course and the lobby were redesigned
on 2026-11-30 (see the README). Everything players see and hear is a bright, sweet **bubble-tea shop** whose floor is a giant keyboard.
This file is the art direction every part of the game follows.

## The feel

- Bright, sweet and cosy-fun. Kid-friendly. A sunny afternoon in a giant bubble-tea café.
- Hazards are cute-menacing: comic faces, googly eyes, wobbly bodies. Nothing scary, nothing dark (except the 4th world, which is a
  starry night, still cute).
- Our own design. The reference game (a Roblox "+1 Speed" boba keyboard game) only gave the genre and the loop. Do not copy its look: it
  uses a generic pastel candy hall with floating donuts and cupcakes and an orange brick lobby. Ours is a **tea-house café**: striped
  awnings, pastel subway-tile wainscot, honey-oak wood trim and counters, chalk menu boards, pendant lamps, shelves of pearl jars, big
  sunny windows, giant cups and straws used as pillars and arches, tapioca pearls, fruit slices, jelly cubes, ice cubes, steam swirls.
- Never Roblox characters or anything from another game.

## Rendering rules (the house rules, unchanged)

Matte Lambert and unlit materials only. No reflections, environment maps, PMREM, bloom or post-processing. Hemisphere 1.1, ambient 0.45,
sun 1.5, PCFShadowMap, NoToneMapping. "Glossy" things (pearls, jelly, syrup) fake their shine with a painted highlight in the texture or
an unlit highlight term in the shader, never a real reflection. Keep every performance trick (merged batches, instancing, one draw per
kind, Low variants, shader warm-up).

## The worlds

Internal ids stay (`hazard`, `cryo`, `biolab`, `void`): the art code keys on them. Colours are in `shared/config.js` `WORLDS`.

| id | Name | Palette | Its drink (tints the world) | Mood |
|---|---|---|---|---|
| `hazard` | **Taro Terrace** | lavender, cream, honey oak, pink accents | hot **brown-sugar syrup**: glossy caramel brown, lighter swirls, slow fat bubbles | warm sunny afternoon |
| `cryo` | **Matcha Meadow** | matcha green, cream, bamboo, rose-pink accents | **matcha latte**: green with cream froth swirls | fresh morning, leafy |
| `biolab` | **Mango Lagoon** | mango yellow/orange, turquoise, coral | **mango smoothie**: orange, thick, pulpy swirls | tropical noon, palm leaves |
| `void` | **Starlight Tea House** | deep indigo walls, glowing pastel neon (pink, cyan), stars | **butterfly-pea tea**: glowing blue-violet with sparkles | starry night, lanterns, neon signs; keycap legends glow |

The halls: cream or pastel plaster upper walls, pastel **subway-tile wainscot**, honey-oak trim, a light ceiling with white beams and
pendant lamps. Between two stages stands a pastel wall with a rounded **café doorway**.

## The course: the Boba Run

Since the redesign of 2026-11-30, every stage is one long, wide, **flat** hall, with only two hazards in it: the giant pearls and
Slurpzilla (`shared/stages.js`). Over every door hang a big STAGE N sign and a "Recommended Level X" menu board.

| kind | Name | What it looks like |
|---|---|---|
| `field` | Open Hall | an open hall of keys, with **boost chevrons** on the floor |
| `boulders` | Pearl Run | giant **tapioca pearls** (dark brown, painted shine, a sugar-glaze sheen) roll down the lanes at you |
| `crossballs` | Pearl Crossing | the same pearls rolling **across** the hall out of one wall and into the other, row after row |
| `chase` | Slurpzilla Chase | **Slurpzilla**: a giant angry boba cup (milk-tea body, dark pearls painted at its bottom, a dome lid, a fat striped straw, googly eyes, a big wobbly mouth on the cup's front, stubby arms, a waddling hop). Bursts out behind the door and chases you |
| `gauntlet` | Pearl Gauntlet | pearls and Slurpzilla at once |

**The TO GO pad** stands at the end of every hall, on the right just before the next door. It is a gold plate on the floor with turning
rays and a pulse of light, inside a low cream kerb with a paper lantern at each far corner. A soft column of light over it can be seen
from far down the hall, and a bobbing sign over it says "TO GO!" and what it pays. Stepping on it plays a golden "TO GO! +N WINS"
burst that flies into the Wins counter.

The last hall of a world ends at a portal to the next world.

## The lobby: the Tea House

An open, bright café hall (184 x 110 studs). Cream plaster over pastel subway tiles, honey-oak boards, white pilasters with pendant
lamps, big sunny windows, a carpet of giant keys. A clear aisle runs from the spawn to the course's mouth. From the spawn you look
north:
- **North wall:** the Boba Run's mouth (cup-sleeve pillars with a lantern on each), with "THE BOBA RUN" hanging low in it and the
  first door's STAGE 1 plate and Recommended Level chalkboard showing through. The four leaderboards hang on the wall either side over
  oak sideboards (TOP SPEED, TOP WINS, TOP PLAYTIME, HIGHEST STAGE).
- **Either side of the aisle:** two banks of four treadmills. Each sign hangs high on two thin cords from the ceiling (the cords
  only on the higher qualities).
- **By the side walls:** **Pip's cart** on the left and the **Rebirth Blender** (a giant blender on a pedestal) on the right.
  - Pip's cart is one booth under a striped awning with two bays: **TRAILS** on the left (a rack of ribbon spools in every trail
    colour) and **TOPPINGS** on the right. **Pip**, a friendly panda barista with an apron and a cap, stands behind the counter.
- **East wall:** the WORLDS portal (a round portal of swirling tea ringed by a giant straw).
- **Either side of the spawn:** the FREE GIFT box (a takeaway bag with a bow) and the x2 WINS trophy pad.
- No sign covers another, from anywhere you stand.

## The HUD

The HUD is laid out the way games of this kind usually are (counters and menu tiles on the left, boosts on the right, the quest at the
top, Speed and Level at the bottom), drawn in our own style. It uses chunky rounded tiles in the café palette (taro purple, strawberry
pink, mango orange, matcha green, sky blue), thick dark outlines and one hard drop shadow. The fonts are Lilita One for the big words
and Fredoka for the rest. There is no blur and no glass.

## Items (the Toppings, at Pip's cart and in the Shop)

8 sets x 4 (common, rare, epic, legendary; the last set's legendary is mythic). Shapes the client must build (`client/src/pals.js`) and
draw as icons (`client/src/icons.js` `palSvg`):

| Set | Items (shape) |
|---|---|
| Starter Sips | Tapioca Pearl (`pearl`), Ice Cube (`cube`), Paper Straw (`straw`), Milk Tea (`cup`) |
| Fruit Jelly | Lychee Jelly (`jelly`), Strawberry (`berry`), Mango Slice (`mango`), Popping Boba (`pop`) |
| Bakery | Egg Tart (`tart`), Macaron (`macaron`), Mini Donut (`donut`), Choco Cookie (`cookie`) |
| Mochi Market | Mochi (`mochi`), Dango (`dango`), Taiyaki (`fish`), Onigiri (`onigiri`) |
| Sweet Treats | Lollipop (`lolly`), Cupcake (`cupcake`), Ice Cream (`cone`), Wrapped Candy (`candy`) |
| Tea Time | Teapot (`teapot`), Lucky Cat (`cat`), Fortune Cookie (`fortune`), Sakura (`flower`) |
| Dreamland | Cloud (`cloud`), Rainbow (`rainbow`), Crescent Moon (`moon`), Wish Star (`star`) |
| Legendary Brew | Golden Pearl (`pearl`), Crystal Cup (`cup`), Pearl Crown (`crown`), Galaxy Boba (`galaxy`: a cup of glowing galaxy tea) |

## Sound

- Lobby song **"Pip's Tea Time"**: a cosy, bouncy café tune (major key, ~96 BPM, a little swing): electric piano, marimba or kalimba,
  pizzicato, soft round bass, brushed drums, bubbly plucks.
- Course song **"Boba Rush"**: upbeat pop-chiptune (~128 BPM): bright synth plucks, claps, punchy bass, a glockenspiel lead. Chase
  intensity: double-time drums, faster arps, a riser.
- Effects: bubble pops for Wins, a big comic slurp and burble for Slurpzilla (and when it catches you), a soft smash when a pearl
  bowls you over, ice clinks, a soft whoosh, sweet chimes. The course's ambient bed: gentle bubbling and distant ice clinks (no wind,
  creaks or whispers).

## Words on screen

Lobby: "the Tea House". Course: "the Boba Run". The pad: "TO GO!". Knocked out: "SPLAT!" (a pearl) or "SLURP!" (Slurpzilla), then
straight back to the stage's start (no card, no revive). Quests in short words: "Hop on a treadmill!", "Train your Speed (18/30)",
"Earn 3 Wins (0/3)". Never "Robux" (say Gems; "Bux" only where the platform's currency is meant).
