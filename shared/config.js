// Tapioca Keys: the game's data and formulas, shared by the client and the server.
// The loop: every step is +1 Speed and +1 XP, times all your boosts (your daily Streak among them: x1.1 on day 1, more every day you
// come back in a row). XP fills your Level, and your Level is how fast you can walk. Train on the treadmills in the Tea House, then run
// the Boba Run, a giant bubble-tea café whose floor is a keyboard: one long, wide, flat hall a stage, cut by café doorways, every stage's
// keys a boba flavour of its own. In the way: giant tapioca pearls rolling down the hall or across it, and Slurpzilla (a giant angry
// boba cup) bursting out behind a door and chasing you. A pearl or Slurpzilla knocks you back to the start of the stage you're in:
// nothing is lost. At the end of every stage, on the right just before the next door, stands a TO GO pad: step on it and you're paid
// its Wins and sent back to the Tea House; run on for a bigger pad further up. Wins buy upgrades, trails and toppings (Pip's cart
// restocks every 5 minutes: the toppings you carry add their Items Boost to every step), and the Wins you've earned all told open the
// faster treadmills (X2 SPEED, X3 SPEED ...). Rebirth at Level 10 (then 15, 20 ...) for a permanent multiplier; clearing the last stage
// of a world opens the next. Everything is bought with Wins or Gems, all earned in the game. There are no in-app purchases.
export const lookup = (o) => Object.assign(Object.create(null), o);

export const CFG = {
    // Pip's Topping Shop: a new stock every so many seconds, this many offers in it
    stockSecs: 300, stockN: 6,
    maxPlayers: 16,
    // moving: base walk speed (Level 1), gravity, the fastest fall, a jump's power; the fastest your Level ever makes you walk
    walk: 16, vMax: 93, lvV: 1.75, grav: 110, fallMax: 210, airDash: 46, hopV: 22, power: 58,
    // steps the server counts: this many a second, a couple of seconds' worth saved for a hiccup in the network
    stepRate: 14, stepBurst: 26,
    // on the ground a step is a stride (longer the faster you go, so a step takes at least 1/4 s: about 4 steps a second, the
    // pace the Level curve is made for)
    stride: 4.2, strideHz: 4,
    // a treadmill: steps a second by itself, and sprinting (holding DASH)
    treadRate: 3, treadSprint: 5.5,
    // a TO GO pad pays once a visit: at least this long (seconds) between two (the run to the next one takes longer anyway)
    togoGap: 1.2,
    // a door adds to your counts again only after this long (seconds)
    doorCool: 20,
    // DASH: how much faster, how long, how long before the next
    dashK: 1.65, dashSecs: 0.6, dashCool: 2.4,
    // a rewarded ad's x2 Speed: this many minutes
    adX2Mins: 10,
    // the server keeps this many bots about when it's quiet (one leaves per player who joins)
    bots: 3,
    boostP2Gems: 25, boostP2Mins: 15, boostW2Gems: 40, boostW2Mins: 10,
    spinMins: 7, spinMax: 3,
    // SKIP: the stage you're in, for Gems (you land just inside the next door; the skipped door pays nothing)
    skipGems: 8,
    // the squad boost (the Friend Bonus): every other real player in your server adds this much Speed a step, up to sqMax
    sqEach: 0.1, sqMax: 0.5,
};

// ----- jump power -> height (studs) -----
export const jumpH = (p) => Math.max(0, p) * Math.max(0, p) / 392;
export const jumpV = (p) => Math.sqrt(2 * CFG.grav * jumpH(p));

export const RARITIES = lookup({
    common: { name: 'Common', color: '#c8d0dc' }, uncommon: { name: 'Uncommon', color: '#7dff6b' }, rare: { name: 'Rare', color: '#3ab4ff' }, epic: { name: 'Epic', color: '#b45aff' },
    legendary: { name: 'Legendary', color: '#ffc42a' }, mythic: { name: 'Mythic', color: '#ff4a8a' },
});

// ----- (footwear: not part of this game; one plain entry so the profile's field and the avatar code have something to read) -----
export const SHOES = [{ id: 'none', name: 'Old Sneakers', rarity: 'common', add: 0, wins: 0, c1: 0xf4f6fa, c2: 0x8a5ad8, glow: 0, wing: 0 }];

// ----- a step: +1 Speed and +1 XP, times all your boosts -----
export const STEP = 1;
// (no x5 event in this game: the daily Streak takes its place. Kept at 1 for callers that still multiply by it)
export const EVENT = 1;
// (the name the tests and older callers know it by)
export const X20 = STEP;
// the Streak: the days in a row you've played (1 today if you missed a day). Day 1 is x1.1 Speed, every day after +0.1, up to x1.7
// on day 7 and after
export const STREAK_MAX = 7;
export const streakMult = (n) => Math.round((1 + 0.1 * Math.max(1, Math.min(STREAK_MAX, (n | 0) || 1))) * 100) / 100;
export const upLevel = (p, id) => (p && p.ups && p.ups[id]) || 0;
export const rebirthMult = (r) => 1 + 0.5 * (r || 0);
// ----- Level: XP fills it (no cap; XP carries over). Your Level is your top walking speed -----
// the XP a Level wants: 20 at Level 1, then 15% more each Level (23, 26, 30 ... 70 at Level 10, 285 at Level 20); past Level 20,
// through the Levels the last stages are laid out for, 6% more again on top each Level (the climb to the end of a world takes a
// treadmill, pets and a rebirth or two)
export const xpNeed = (lv) => { const L = Math.max(1, Math.min(400, lv | 0)) - 1; return Math.max(1, Math.round(20 * Math.pow(1.15, L) * Math.pow(1.06, Math.max(0, L - 19)))); };
// what every Level adds to the XP of a step (a hundredth each)
export const levelK = (lv) => 1 + 0.01 * (Math.max(1, lv | 0) - 1);
// XP a step (before a treadmill's multiplier): rebirths, Recipe Books (+10% each), your Level
export const xpGain = (p) => STEP * EVENT * rebirthMult(p.rebirths) * (1 + 0.1 * upLevel(p, 'scholar')) * levelK(p.lv);
// your top walking speed (studs/s): +1.75 a Level (Long Strides add Levels' worth, up to the cap), Turbo Syrup +2% each on top
export const maxWalk = (p) => Math.min(CFG.vMax, CFG.walk + CFG.lvV * (Math.max(1, (p && p.lv) | 0) - 1 + upLevel(p, 'reach'))) * (1 + 0.02 * upLevel(p, 'feet'));
// rebirth: Level 10 the first time, 5 more each time after, never more than Level 45; how far you are (0..100). It costs nothing
export const rebirthLv = (r) => Math.min(45, 10 + 5 * (r || 0));
export const rebirthPct = (p) => Math.min(100, Math.floor(((p.lv | 0) || 1) / rebirthLv(p.rebirths) * 100));
// the Upgrades, for Wins (kept when you rebirth), at the Upgrade bench. feet: +2% top walk speed each (goes past the cap); reach: a
// Level's worth of walk speed each (+2.2, up to the cap: the early stages' friend); scholar: +10% XP a step; den: one more item carried
export const UPGRADES = [
    { id: 'soles', name: 'Bubble Sneakers', icon: '👟', text: 'More Speed from every step', base: 6, grow: 2.3, max: 18, stat: (n) => '+' + n * 15 + '% Speed a step' },
    { id: 'feet', name: 'Turbo Syrup', icon: '🍯', text: 'Walk faster', base: 40, grow: 3.4, max: 10, stat: (n) => '+' + n * 2 + '% walk speed' },
    { id: 'scholar', name: 'Recipe Book', icon: '📖', text: 'More XP from every step', base: 12, grow: 2.5, max: 10, stat: (n) => '+' + n * 10 + '% XP a step' },
    { id: 'spring', name: 'Jelly Boots', icon: '🦘', text: 'You jump higher and further', base: 18, grow: 2.6, max: 6, stat: (n) => '+' + n * 5 + '% jump' },
    { id: 'reach', name: 'Long Legs', icon: '🦵', text: 'Walk faster: a Level\'s worth each', base: 50, grow: 3.5, max: 6, stat: (n) => '+' + (Math.round(n * 22) / 10) + ' walk speed' },
    { id: 'luck', name: 'Lucky Pearl', icon: '🍀', text: 'More Wins from every TO GO pad', base: 25, grow: 2.6, max: 12, stat: (n) => '+' + n * 10 + '% Wins' },
    { id: 'den', name: 'Topping Bag', icon: '👜', text: 'Carry one more item', base: 120, grow: 8, max: 3, stat: (n) => (3 + n) + ' items carried' },
];
export const upgradeById = lookup(Object.fromEntries(UPGRADES.map((u) => [u.id, u])));
export const upgradeCost = (u, n) => Math.round(u.base * Math.pow(u.grow, n));
export const jumpPowerOf = (p) => CFG.power * Math.sqrt(1 + 0.05 * upLevel(p, 'spring'));
export const teamMax = (p) => 3 + upLevel(p, 'den');

// ----- trails and auras: what you wear, and what it's worth. Trails for Wins, auras for Gems. Both more Speed -----
export const TRAILS = [
    { id: 'none', name: 'No Trail', rarity: 'common', wins: 0, gems: 0, c1: 0xffffff, mult: 1 },
    { id: 'dust', name: 'Sugar Dust', rarity: 'common', wins: 15, gems: 0, c1: 0xfff4e8, mult: 1.1 },
    { id: 'ion', name: 'Bubble Pop', rarity: 'uncommon', wins: 90, gems: 0, c1: 0x9ae8ff, mult: 1.25 },
    { id: 'comet', name: 'Matcha Swirl', rarity: 'uncommon', wins: 450, gems: 0, c1: 0x8cd85a, mult: 1.5 },
    { id: 'solar', name: 'Mango Glow', rarity: 'rare', wins: 2500, gems: 0, c1: 0xffb42a, mult: 2 },
    { id: 'plasma', name: 'Strawberry Streak', rarity: 'epic', wins: 15000, gems: 0, c1: 0xff6a8a, mult: 3 },
    { id: 'nebula', name: 'Taro Mist', rarity: 'epic', wins: 1e5, gems: 0, c1: 0xb894ff, mult: 5 },
    { id: 'nova', name: 'Galaxy Sparkle', rarity: 'legendary', wins: 8e5, gems: 0, c1: 0xff8ad8, mult: 9 },
    { id: 'rainbow', name: 'Rainbow Pearls', rarity: 'mythic', wins: 1e7, gems: 0, c1: 0xffffff, rainbow: 1, mult: 16 },
];
export const AURAS = [
    { id: 'none', name: 'No Aura', rarity: 'common', wins: 0, gems: 0, c1: 0xffffff, mult: 1 },
    { id: 'ice', name: 'Steam Halo', rarity: 'uncommon', wins: 0, gems: 20, c1: 0xf4f8ff, mult: 1.25 },
    { id: 'corona', name: 'Sprinkle Ring', rarity: 'rare', wins: 0, gems: 60, c1: 0xff9ad8, mult: 1.6 },
    { id: 'aurora', name: 'Jelly Shield', rarity: 'epic', wins: 0, gems: 150, c1: 0x7af0c8, mult: 2.2 },
    { id: 'pulsar', name: 'Starlight Core', rarity: 'legendary', wins: 0, gems: 350, c1: 0xb48aff, mult: 3.2 },
    { id: 'rainbow', name: 'Rainbow Brew', rarity: 'mythic', wins: 0, gems: 800, c1: 0xffffff, rainbow: 1, mult: 5 },
];

// ----- the treadmills in the Tea House, four either side of the Worlds portal. Run on one and every step counts xN (its sign: "X2 SPEED"
// is twice a plain step, times all your boosts): mult for Speed, xp for XP (less: a treadmill is the steady way up, not a shortcut
// past the Levels). need: the Wins you've earned all told (never spent down) that open it; reb: the rebirths it wants as well; gems:
// its price instead -----
export const POSTS = [
    { id: 'moon', name: 'Plain Treadmill', mult: 1, xp: 1, need: 0, gems: 0, c: 0xc8b8a8, c2: 0xfff8f0 },
    { id: 'mars', name: 'Taro Treadmill', mult: 2, xp: 1.25, need: 10, gems: 0, c: 0xa47ad8, c2: 0xf6f0ff },
    { id: 'venus', name: 'Matcha Treadmill', mult: 3, xp: 1.5, need: 60, gems: 0, c: 0x7ab04a, c2: 0xf4fbe8 },
    { id: 'jupiter', name: 'Mango Treadmill', mult: 5, xp: 1.75, need: 300, gems: 0, c: 0xffa82a, c2: 0x5a2e0a },
    { id: 'saturn', name: 'Strawberry Treadmill', mult: 8, xp: 2, need: 1500, reb: 1, gems: 0, c: 0xff6a8a, c2: 0xfff0f4 },
    { id: 'neptune', name: 'Brown Sugar Treadmill', mult: 12, xp: 2.4, need: 25000, reb: 2, gems: 0, c: 0xb8743a, c2: 0xfff0dc },
    { id: 'nebula', name: 'Golden Treadmill', mult: 35, xp: 3.2, need: 0, gems: 120, c: 0xffc82a, c2: 0x6a4a0a },
    { id: 'quasar', name: 'Galaxy Treadmill', mult: 60, xp: 3.6, need: 0, gems: 400, c: 0x5a3ad8, c2: 0xff8ad8 },
];
// what a treadmill's sign says: "X2 SPEED"
export const postLabel = (c) => 'X' + c.mult + ' SPEED';
// what it still wants (its sign's second line), or '' when it's open
export function postWant(p, i) {
    const c = POSTS[i];
    if (!c || postOpen(p, i)) return '';
    if (c.gems) return c.gems + ' GEMS';
    if ((p.totalWins || 0) < c.need) return 'NEEDS ' + fmtComma(c.need) + ' WINS';
    return 'NEEDS ' + c.reb + (c.reb > 1 ? ' REBIRTHS' : ' REBIRTH');
}
export const postXp = (i) => (POSTS[i] && POSTS[i].xp) || 1;
export const postOpen = (p, i) => { const c = POSTS[i]; return !!c && (c.gems ? !!(p.posts && p.posts[c.id]) : (p.totalWins || 0) >= c.need && (p.rebirths || 0) >= (c.reb || 0)); };

const PT = ['common', 'rare', 'epic', 'legendary'], PM = [0.12, 0.25, 0.5, 1.1], PK = [1, 4, 15, 60];
export const ITEM_SETS = [
    { id: 'starter', name: 'Starter Sips', wins: 5, list: [['pearl', 'Tapioca Pearl', 'pearl', 0x3a2418, 0x8a5a3a, 0xffe0b0], ['ice', 'Ice Cube', 'cube', 0xd8f2ff, 0x8ac8f0, 0xffffff], ['straw', 'Paper Straw', 'straw', 0xff8aa8, 0xffffff, 0xffd0dc], ['milktea', 'Milk Tea', 'cup', 0xe8c8a0, 0x3a2418, 0xfff0d8]] },
    { id: 'fruit', name: 'Fruit Jelly', wins: 40, list: [['lychee', 'Lychee Jelly', 'jelly', 0xfff0f4, 0xffb8cc, 0xffffff], ['berry', 'Strawberry', 'berry', 0xff4a5e, 0x5ac83a, 0xffe0e4], ['mango', 'Mango Slice', 'mango', 0xffb42a, 0xffe08a, 0xfff4c0], ['popping', 'Popping Boba', 'pop', 0xff7ab8, 0xffd23a, 0xffd8f0]] },
    { id: 'bakery', name: 'Bakery', wins: 260, list: [['tart', 'Egg Tart', 'tart', 0xffd84a, 0xd8904a, 0xfff4b0], ['macaron', 'Macaron', 'macaron', 0xb8a4ff, 0xfff4e8, 0xe8e0ff], ['donut', 'Mini Donut', 'donut', 0xff9ad0, 0xd89a5a, 0xffffff], ['cookie', 'Choco Cookie', 'cookie', 0xd8a05a, 0x4a2818, 0xffe8c0]] },
    { id: 'mochi', name: 'Mochi Market', wins: 1700, list: [['mochi', 'Mochi', 'mochi', 0xffe0ea, 0xff9ab8, 0xffffff], ['dango', 'Dango', 'dango', 0xffb8cc, 0x9ad87a, 0xfff8f0], ['taiyaki', 'Taiyaki', 'fish', 0xe8a04a, 0x8a4a1e, 0xfff0c0], ['onigiri', 'Onigiri', 'onigiri', 0xfffaf2, 0x1e3a2a, 0xffffff]] },
    { id: 'sweets', name: 'Sweet Treats', wins: 11000, list: [['lolly', 'Lollipop', 'lolly', 0xff5ab8, 0x5ad8ff, 0xffd0f0], ['cupcake', 'Cupcake', 'cupcake', 0xff9ad8, 0xffc85a, 0xfff0f8], ['cone', 'Ice Cream', 'cone', 0xb8f0d8, 0xe8a85a, 0xffffff], ['candy', 'Wrapped Candy', 'candy', 0xffd23a, 0xff4a8a, 0xfff8c0]] },
    { id: 'teatime', name: 'Tea Time', wins: 75000, list: [['teapot', 'Teapot', 'teapot', 0xa8e0d8, 0xffffff, 0xe0fff8], ['cat', 'Lucky Cat', 'cat', 0xfffaf4, 0xff4a4a, 0xffd23a], ['fortune', 'Fortune Cookie', 'fortune', 0xf0b860, 0xfff4e0, 0xfff0c0], ['sakura', 'Sakura', 'flower', 0xffc0d8, 0xff6a9a, 0xfff0f6]] },
    { id: 'dream', name: 'Dreamland', wins: 500000, list: [['cloud', 'Cloud', 'cloud', 0xffffff, 0xb8d8ff, 0xffffff], ['rainbow', 'Rainbow', 'rainbow', 0xff6a8a, 0x6ab4ff, 0xffffff], ['moon', 'Crescent Moon', 'moon', 0xfff4b0, 0xc8a84a, 0xfff8d8], ['wish', 'Wish Star', 'star', 0xffe04a, 0xff9ad8, 0xffffff]] },
    { id: 'brew', name: 'Legendary Brew', wins: 3500000, list: [['gpearl', 'Golden Pearl', 'pearl', 0xffc82a, 0xfff07a, 0xfff8c0], ['crystal', 'Crystal Cup', 'cup', 0xd8f4ff, 0x9ad8ff, 0xffffff], ['pcrown', 'Pearl Crown', 'crown', 0xffd23a, 0x3a2418, 0xfff4b0], ['galaxy', 'Galaxy Boba', 'galaxy', 0x3a2a8a, 0xff8ad8, 0x9af0ff]] },
];
export const PALS = [];
ITEM_SETS.forEach((S, j) => S.list.forEach(([id, name, shape, c1, c2, glow], i) => {
    const k = Math.pow(2.3, j), rarity = j === ITEM_SETS.length - 1 && i === 3 ? 'mythic' : PT[i];
    PALS.push({ id, name, shape, c1, c2, glow, jb: j, tier: i, rarity, mult: Math.round((1 + PM[i] * k) * 100) / 100, wins: Math.round(S.wins * PK[i]) });
}));
export const ITEMS = PALS;
export const palById = lookup(Object.fromEntries(PALS.map((a) => [a.id, a])));
export const itemById = palById;
// what the items you carry add, together (x1.35: "Items Boost +35%")
export function teamMult(team) {
    let m = 1;
    for (const id of team || []) { const a = palById[id]; if (a) m += a.mult - 1; }
    return Math.round(m * 100) / 100;
}
export const itemBoostPct = (team) => Math.round((teamMult(team) - 1) * 100);
// what an item adds on its own, as the shop shows it ("+12%")
export const itemPct = (a) => Math.round(((a && a.mult) || 1) * 100 - 100);
// ----- the Items Shop's stock: a new one every CFG.stockSecs, the same for everyone at the same stage of the game (the set you can
// afford, tier: the last set whose price is within the Wins you've earned all told). Six offers: a cheap one from the set below,
// the set's common, rare and (sometimes) epic, the next set's common, and a lucky slot (sometimes the set's legendary). qty: how
// many of it each player can buy from this stock -----
export const stockSlot = (ms) => Math.floor(ms / (CFG.stockSecs * 1000));
export const stockLeft = (ms) => CFG.stockSecs - Math.floor(ms / 1000) % CFG.stockSecs;
export function stockTier(p) {
    const tw = Math.max(5, (p && p.totalWins) || 0);
    let t = 0;
    for (let j = 0; j < ITEM_SETS.length; j++) if (ITEM_SETS[j].wins <= tw) t = j;
    return t;
}
export function stockFor(slot, tier) {
    const t = Math.max(0, Math.min(ITEM_SETS.length - 1, tier | 0)), r = rngFrom(((slot | 0) * 7919 + t * 104729 + 17) >>> 0);
    const N = ITEM_SETS.length, at = (j, i) => ITEM_SETS[j].list[i][0], seen = new Set();
    const lo = Math.max(0, t - 1), hi = Math.min(N - 1, t + 1);
    // the first of prefs (item places in set j) not already in the stock; else anything not in it from the sets round j
    const pick = (j, prefs) => {
        for (const i of prefs) { const id = at(j, i); if (!seen.has(id)) { seen.add(id); return id; } }
        for (const jj of [j, j + 1, j - 1, j + 2, j - 2]) { if (jj < 0 || jj >= N) continue; for (let i = 0; i < 4; i++) { const id = at(jj, i); if (!seen.has(id)) { seen.add(id); return id; } } }
        return at(j, prefs[0]);
    };
    const out = [];
    out.push({ id: pick(lo, r() < 0.5 ? [0, 1] : [1, 0]), qty: 3 });
    out.push({ id: pick(t, [0, 1]), qty: 3 });
    out.push({ id: pick(t, [1, 0, 2]), qty: 2 });
    out.push({ id: pick(t, r() < 0.6 ? [2, 1] : [1, 2]), qty: 1 });
    out.push({ id: pick(hi, [0, 1]), qty: 2 });
    const lucky = r() < 0.25, mix = r() < 0.5;
    out.push({ id: pick(lucky ? t : hi, lucky ? [3, 2] : mix ? [1, 0, 2] : [0, 1, 2]), qty: 1 });
    return out;
}

// ----- the Speed a step gives (before a treadmill's xN): +1, times your Streak, rebirths, items, trail, aura, Ghost Sneakers, the
// world, x2, and the squad boost (the Friend Bonus; sq: 0..sqMax, from the other players in your server; the server says how much) -----
export function stepGain(p, x2, w, sq) {
    const world = WORLDS[w === undefined ? (p.world || 0) : w] || WORLDS[0];
    return STEP * streakMult(p.streak) * rebirthMult(p.rebirths) * teamMult(p.team) * (TRAILS[p.trail | 0] || TRAILS[0]).mult * (AURAS[p.aura | 0] || AURAS[0]).mult * (1 + 0.15 * upLevel(p, 'soles')) * world.pow * (x2 ? 2 : 1) * (1 + Math.max(0, Math.min(CFG.sqMax, sq || 0)));
}
// "All Your Boosts: x1.35 Speed": everything that multiplies a step's Speed together
export const allBoosts = (p, x2, w, sq) => stepGain(p, x2, w, sq) / STEP;
// the squad boost for this many other real players in the server
export const squadOf = (others) => Math.min(CFG.sqMax, Math.max(0, others | 0) * CFG.sqEach);
// ----- Speed packs for Gems (the +SPEED buttons): sp is in reward units (100: a whole Level's XP at your Level; it comes with as
// much XP), so a pack is always worth the same few Levels -----
export const SPEED_PACKS = [{ id: 's1', gems: 5, sp: 250 }, { id: 's2', gems: 15, sp: 900 }, { id: 's3', gems: 40, sp: 3000 }];
// ----- the TO GO pads: at the end of every stage, on the right just before the next door. Stepping on one pays what the old runs paid
// for the stages up to it (every door's own Wins added up: toGoWins, the number on its sign), times your Lucky Pearls and x2 WINS, and
// sends you back to the Tea House. A run that began further in (a TO STAGE or a SKIP: from, the stage it began in) only adds up the
// doors it ran, as the old runs did. Passing a door pays nothing itself -----
export const toGoWins = (w, k, from) => { let n = 0; for (let j = Math.max(0, from | 0); j <= Math.max(0, Math.min(WALLS_N - 1, k | 0)); j++) n += padWins(w, j); return n; };
export const toGoPay = (p, w, k, w2, from) => Math.max(1, Math.round(toGoWins(w, k, from) * (1 + 0.1 * upLevel(p, 'luck')) * (w2 ? 2 : 1)));

// ----- the worlds: 20 stages each, every one laid out for a higher Level and paying more than the last. Clearing the last opens the
// next -----
export const WALLS_N = 20;
// keys: the Tea House's keycap colourway (each stage has its own: keywayOf); floor/floor2/path/rim: tiles, guide lines and edges where
// there are no keys; wall/wall2: the halls' walls, light and a shade darker; trim: the tiled wainscot along the walls; moss: what caps
// the tops of things (whipped cream); hazard/hazard2: the world's drink (brown-sugar syrup, matcha latte, mango smoothie,
// butterfly-pea tea: the Rebirth Blender's); sea/sea2: the world's two accent colours (the menus' cards use sea); glow: portals and lamps; banner: the accent
// colour (signs, stripes, arrows). (id: the look's key in the art code: Taro Terrace draws with the 'hazard' set, Matcha Meadow 'cryo',
// Mango Lagoon 'biolab', the Starlight Tea House 'void'. Players only ever see the name)
export const WORLDS = [
    {
        id: 'hazard', name: 'Taro Terrace', rank: 'I', icon: '🧋', pow: 1, wins: 1, mood: 'hazard',
        floor: 0xe8dcf4, floor2: 0xdccdee, path: 0xa47ad8, rim: 0x6a4a8a, wall: 0xfff4e6, wall2: 0xf0e0d0, trim: 0xa98ae0, moss: 0xffffff, hazard: 0xb8641e, hazard2: 0xf0b060, sea: 0xa47ad8, sea2: 0xff9ec8, glow: 0xffd9a0,
        keys: [0xfbf6ff, 0xb894e8, 0x6a48a8], legend: 0x3a2458, legendGlow: 0, rgb: 0, banner: 0xff7eb6,
        stages: ['Welcome Keys', 'Pearl Alley', "Slurpzilla's Kitchen", 'Pearl Crossing', 'Pearl Rush', 'Sip Street', 'Thirsty Hall', 'Rolling Rows', 'Tapioca Run', 'Slurp Chase', 'Taro Lounge', 'Pearl Crossfire', 'Boba Boulevard', "Slurpzilla's Pantry", 'Pearl Panic', 'Pearl Storm', 'Crossing Rush', 'Slurpzilla Strikes', 'The Long Slurp', 'The Last Sip'],
    },
    {
        id: 'cryo', name: 'Matcha Meadow', rank: 'II', icon: '🍵', pow: 40, wins: 120, mood: 'cryo',
        floor: 0xe6f0d8, floor2: 0xd8e6c8, path: 0x7ab04a, rim: 0x3e6a2a, wall: 0xf8f6e8, wall2: 0xe8e8d0, trim: 0x8cbf62, moss: 0xffffff, hazard: 0x6aa83a, hazard2: 0xd8eeb0, sea: 0x7ab04a, sea2: 0xff9eae, glow: 0xfff0b0,
        keys: [0xf6fbee, 0x8cc05a, 0x3e6e2a], legend: 0x1e3a12, legendGlow: 0, rgb: 0, banner: 0xff8aa8,
        stages: ['Matcha Gate', 'Rolling Pearls', 'Leaf Crossing', 'Matcha Chase', 'Bamboo Run', 'Fern Lounge', 'Meadow Rows', 'Hungry Meadow', 'Pearl Ridge', 'Latte Crossing', 'Clover Corner', 'Slurp in the Grass', 'Pearl Hill', 'Whisk Crossfire', 'Pearl Gale', 'Sprout Chase', 'Bamboo Boulders', 'Meadow Mayhem', 'Pearl Rapids', 'The Last Leaf'],
    },
    {
        id: 'biolab', name: 'Mango Lagoon', rank: 'III', icon: '🥭', pow: 1600, wins: 14000, mood: 'biolab',
        floor: 0xfff0d0, floor2: 0xffe6b8, path: 0xffa82a, rim: 0xb86a12, wall: 0xfff8ec, wall2: 0xffe8cc, trim: 0x3ac8c0, moss: 0xffffff, hazard: 0xff9a1e, hazard2: 0xffd86a, sea: 0xffa82a, sea2: 0x3ac8c0, glow: 0xfff0a0,
        keys: [0xfffaf0, 0xffb43a, 0xc8641a], legend: 0x4a2408, legendGlow: 0, rgb: 0, banner: 0xff6a6a,
        stages: ['Lagoon Gate', 'Tide Crossing', 'Coconut Run', 'Mango Chase', 'Palm Lounge', 'Smoothie Rows', 'Coconut Hill', 'Beach Chase', 'Reef Crossing', 'Shell Lounge', 'Pearl Beach', 'Lagoon Slurp', 'Tidal Rows', 'Coconut Storm', 'Mango Mayhem', 'Smoothie Chase', 'The Long Pier', 'Wave of Pearls', 'Coconut Cove', 'The Last Wave'],
    },
    {
        id: 'void', name: 'Starlight Tea House', rank: 'IV', icon: '🌙', pow: 64000, wins: 1.7e6, mood: 'void',
        floor: 0x2a2654, floor2: 0x242048, path: 0x4a3a8a, rim: 0x14102e, wall: 0x2a2458, wall2: 0x1c1840, trim: 0xff8ad8, moss: 0xe8e0ff, hazard: 0x6a6aff, hazard2: 0xb8a0ff, sea: 0x9a7aff, sea2: 0x6af0ff, glow: 0xffb8f0,
        keys: [0x2a2658, 0x3e3a7a, 0xff8ad8], legend: 0xffc8f4, legendGlow: 1, rgb: 1, banner: 0x6af0ff,
        stages: ['Starlight Gate', 'Midnight Slurp', 'Comet Crossing', 'Galaxy Run', 'Moon Lounge', 'Nebula Chase', 'Star Boulders', 'Meteor Rows', 'Cosmic Slurp', 'Neon Lounge', 'Orbit Crossing', 'Stardust Run', 'Eclipse Chase', 'Comet Crossfire', 'Galaxy Gauntlet', 'Meteor Run', 'Deep Space Slurp', 'Supernova', 'Falling Stars', 'The Final Sip'],
    },
];
// ----- every stage's keys a boba flavour of its own (like a custom keyboard): keys [light, main, dark], legend: the letters, glow 1:
// the legends glow (the Starlight Tea House's) -----
export const KEYWAYS = lookup({
    taro: { keys: [0xfbf6ff, 0xb894e8, 0x6a48a8], legend: 0x3a2458 },
    honeydew: { keys: [0xf2fff6, 0x7ae0b0, 0x2a8a6a], legend: 0x0e3a2a },
    strawberry: { keys: [0xfff4f6, 0xff8aa8, 0xb8405e], legend: 0x5a1428 },
    matcha: { keys: [0xf6fbee, 0x8cc05a, 0x3e6e2a], legend: 0x1e3a12 },
    brownsugar: { keys: [0xfff4e4, 0xc8925a, 0x6a3e1e], legend: 0x3a1e0a },
    blueberry: { keys: [0xf2f6ff, 0x7aa4f0, 0x3a5aa8], legend: 0x14244a },
    lychee: { keys: [0xffffff, 0xffd0de, 0xc88aa0], legend: 0x5a2a3a },
    mango: { keys: [0xfffaf0, 0xffb43a, 0xc8641a], legend: 0x4a2408 },
    galaxy: { keys: [0x2a2658, 0x3e3a7a, 0xff8ad8], legend: 0xffc8f4, glow: 1 },
});
const KEY_ORDER = [
    ['taro', 'honeydew', 'strawberry', 'matcha', 'brownsugar', 'blueberry', 'strawberry', 'honeydew', 'brownsugar', 'blueberry', 'taro', 'lychee', 'mango', 'honeydew', 'matcha', 'strawberry', 'blueberry', 'brownsugar', 'taro', 'lychee'],
    ['matcha', 'lychee', 'brownsugar', 'matcha', 'mango', 'honeydew', 'matcha', 'taro', 'lychee', 'brownsugar', 'blueberry', 'matcha', 'strawberry', 'mango', 'honeydew', 'lychee', 'matcha', 'brownsugar', 'taro', 'matcha'],
    ['mango', 'honeydew', 'mango', 'strawberry', 'blueberry', 'mango', 'lychee', 'honeydew', 'taro', 'mango', 'brownsugar', 'strawberry', 'mango', 'honeydew', 'brownsugar', 'blueberry', 'mango', 'lychee', 'honeydew', 'mango'],
    ['galaxy', 'taro', 'galaxy', 'blueberry', 'galaxy', 'honeydew', 'galaxy', 'strawberry', 'galaxy', 'taro', 'galaxy', 'matcha', 'galaxy', 'blueberry', 'galaxy', 'mango', 'galaxy', 'taro', 'galaxy', 'galaxy'],
];
// stage k of world w's keys (k < 0: the Tea House's, the world's own)
export const keywayOf = (w, k) => (k < 0 ? { keys: (WORLDS[w] || WORLDS[0]).keys, legend: (WORLDS[w] || WORLDS[0]).legend, glow: (WORLDS[w] || WORLDS[0]).legendGlow } : KEYWAYS[KEY_ORDER[(w | 0) % KEY_ORDER.length][Math.max(0, Math.min(WALLS_N - 1, k | 0))] || 'taro']);
// how hard a stage is, for its sign (1..5 pearls): the Recommended Level's share of the world's last
export const stageSkulls = (k) => Math.max(1, Math.min(5, 1 + Math.floor((k | 0) / 4)));
// the Level a stage is laid out for (its "Recommended Level" sign): every sector the same curve (later ones also want the sector open)
const REC = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 27, 30, 33, 36, 38, 40, 42];
export const recLevel = (w, k) => REC[Math.max(0, Math.min(WALLS_N - 1, k | 0))];
// what passing a stage's gate pays (x the sector's Wins)
const STAGE_WINS = [1, 1, 2, 3, 4, 6, 8, 10, 13, 17, 22, 28, 35, 44, 55, 68, 82, 96, 110, 125];
export const stageName = (w, k) => WORLDS[w].stages[k];
export const padWins = (w, k) => STAGE_WINS[k] * WORLDS[w].wins;
// a sector opens when the last gate of the one before is passed and you've been reborn enough times (worldReb)
const WORLD_REB = [0, 1, 4, 8];
export const worldReb = (w) => WORLD_REB[w] || 0;
export const worldOpen = (p, w) => w === 0 || (((p.bests && p.bests[w - 1]) || 0) >= WALLS_N && (p.rebirths || 0) >= worldReb(w));
// how fast you run, studs a second: your top walking speed (the screen's Custom Speed may ask for less: min(custom, this))
export const runSpeed = (p) => maxWalk(p || {});
// a step on the ground: a stride, longer the faster you go
export const strideOf = (v) => Math.max(CFG.stride, v / CFG.strideHz);
// how fast the stage is meant to be run (its gaps and layout are sized for this): the top walk speed at its Recommended Level
export const stageV = (k) => Math.min(CFG.vMax, CFG.walk + CFG.lvV * (recLevel(0, k) - 1));

// ----- a title over your head: how far you've come (stages cleared, all told) -----
const TITLES = [[0, 'Tiny Sipper'], [3, 'Pearl Popper'], [8, 'Key Hopper'], [15, 'Key Sprinter'], [25, 'Pearl Dodger'], [40, 'Slurp Racer'], [60, 'Slurpzilla Dodger'], [100, 'Boba Legend'], [160, 'Master of Keys']];
export const titleOf = (cleared) => { let t = TITLES[0][1]; for (const [n, name] of TITLES) if ((cleared || 0) >= n) t = name; return t; };

// ----- the wheel: one spin's prizes (weights) -----
export const SPIN = [
    { w: 22, xp: 1, text: 'Speed', color: '#3ad8ff' }, { w: 18, wins: 1, text: 'Wins', color: '#ffd028' }, { w: 14, gems: 5, text: '5 Gems', color: '#b45aff' },
    { w: 12, xp: 3, text: 'Big Speed', color: '#7ae8ff' }, { w: 10, wins: 3, text: 'Big Wins', color: '#ff9a1a' }, { w: 10, x2: 10, text: 'x2 Speed', color: '#46ec50' },
    { w: 8, gems: 15, text: '15 Gems', color: '#7a4aff' }, { w: 6, wins: 10, text: 'Huge Wins', color: '#ff4a8a' },
];
// a spin's prize grows with what you've reached (its Speed comes with as much XP)
export function spinPrize(s, p) {
    const best = padWins(p.world || 0, Math.min(WALLS_N - 1, Math.max(0, ((p.bests && p.bests[p.world || 0]) || 1) - 1)));
    return { speed: s.xp ? Math.max(1, Math.round(s.xp * xpNeed(p.lv || 1) * 0.35)) : 0, wins: s.wins ? Math.round(s.wins * (1 + best)) : 0, gems: s.gems || 0, x2: s.x2 || 0 };
}

// ----- daily tasks -----
// (pads: doors passed from Stage 5 on; tread: steps on a treadmill; hatch: toppings bought at Pip's cart)
export const TASKS = lookup({
    wins: { text: 'Collect Wins', icon: '🏆', n: 40, gems: 6, wins: 6 },
    steps: { text: 'Take 800 steps', icon: '👟', n: 800, gems: 5, wins: 4 },
    cleared: { text: 'Pass Boba Run doors', icon: '🚪', n: 12, gems: 6, wins: 5 },
    levels: { text: 'Level Up', icon: '⭐', n: 15, gems: 6, wins: 5 },
    pads: { text: 'Pass doors from Stage 5 on', icon: '🏁', n: 5, gems: 6, wins: 6 },
    hatch: { text: "Buy items in Pip's Topping Shop", icon: '🧋', n: 3, gems: 5, wins: 4 },
    spins: { text: 'Spin the Wheel', icon: '🎡', n: 2, gems: 5, wins: 3 },
    tread: { text: 'Take 400 steps on a treadmill', icon: '🏃', n: 400, gems: 5, wins: 4 },
    rebirth: { text: 'Rebirth', icon: '🔁', n: 1, gems: 8, wins: 6 },
});
// (every day: doors to pass, and four from the rest)
const TASK_POOL = ['wins', 'steps', 'levels', 'pads', 'hatch', 'spins', 'tread', 'rebirth'];
export const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
export const dayLeft = (ms) => 86400 - Math.floor(ms / 1000) % 86400;
// how many Daily Quests a day
export const TASKS_N = 5;
export function tasksFor(day) {
    let h = 2166136261;
    for (let i = 0; i < day.length; i++) { h ^= day.charCodeAt(i); h = Math.imul(h, 16777619); }
    const r = rngFrom(h >>> 0), pool = TASK_POOL.slice(), out = ['cleared'];
    while (out.length < TASKS_N) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return out;
}

// ----- quests: always a next goal (shown at the top of the screen); they pay as soon as they're done -----
// kind: what's counted (best: stages passed in the world you're in; pads: doors passed, all told; togos: TO GO pads cashed in;
// togoWins: Wins they paid; tread: steps on a treadmill; totalWins: Wins earned all told, what opens the treadmills; hatch: toppings bought)
export const QUESTS = [
    { kind: 'speed', n: 15, text: 'Take your first steps: reach 15 Speed!', gems: 2 },
    { kind: 'best', n: 1, text: 'Run through the Stage 1 door', wins: 1 },
    { kind: 'togoWins', n: 3, text: 'Cash in 3 Wins: step on a TO GO pad!', gems: 2 },
    { kind: 'lv', n: 5, text: 'Reach Level 5: Levels make you walk faster!', gems: 2 },
    { kind: 'best', n: 2, text: 'Run on through the Stage 2 door', gems: 3 },
    { kind: 'best', n: 3, text: 'Outrun Slurpzilla: pass Stage 3', gems: 3 },
    { kind: 'upgrades', n: 1, text: 'Buy an upgrade in the shop', gems: 3 },
    { kind: 'hatch', n: 1, text: "Buy a topping at Pip's cart", wins: 2 },
    { kind: 'best', n: 4, text: 'Dodge the pearls rolling across: pass Stage 4', wins: 3 },
    { kind: 'totalWins', n: 10, text: 'Earn 10 Wins: the X2 SPEED treadmill opens!', gems: 3 },
    { kind: 'best', n: 5, text: 'Dodge the giant pearls: pass Stage 5', gems: 4 },
    { kind: 'lv', n: 10, text: 'Reach Level 10', gems: 3 },
    { kind: 'togos', n: 5, text: 'Cash in at 5 TO GO pads', gems: 4 },
    { kind: 'speed', n: 700, text: 'Reach 700 Speed', wins: 6 },
    { kind: 'totalWins', n: 60, text: 'Earn 60 Wins: the X3 SPEED treadmill opens!', gems: 4 },
    { kind: 'best', n: 7, text: 'Outrun Slurpzilla again: pass Stage 7', gems: 4 },
    { kind: 'best', n: 8, text: 'Weave through the rolling rows: pass Stage 8', wins: 12 },
    { kind: 'lv', n: 20, text: 'Reach Level 20', gems: 5 },
    { kind: 'best', n: 10, text: 'Slurpzilla is fast: pass Stage 10', gems: 6 },
    { kind: 'trail', n: 1, text: 'Get a trail at the Trails cart', wins: 8 },
    { kind: 'hatch', n: 5, text: 'Buy 5 toppings', gems: 5 },
    { kind: 'totalWins', n: 300, text: 'Earn 300 Wins: the X5 SPEED treadmill opens!', gems: 6 },
    { kind: 'lv', n: 25, text: 'Reach Level 25', wins: 40 },
    { kind: 'rebirths', n: 1, text: 'Rebirth: x1.5 Speed and XP for good', gems: 10 },
    { kind: 'tread', n: 300, text: 'Take 300 steps on a treadmill', wins: 10 },
    { kind: 'best', n: 12, text: 'Cross the pearl crossfire: pass Stage 12', gems: 12 },
    { kind: 'spins', n: 5, text: 'Spin the wheel 5 times', gems: 6 },
    { kind: 'lv', n: 30, text: 'Reach Level 30', wins: 120 },
    { kind: 'best', n: 15, text: 'Survive the first Pearl Panic: pass Stage 15', gems: 15 },
    { kind: 'hatch', n: 15, text: 'Buy 15 toppings', gems: 12 },
    { kind: 'lv', n: 40, text: 'Reach Level 40', wins: 300 },
    { kind: 'best', n: 18, text: 'Pass Stage 18', gems: 18 },
    { kind: 'best', n: 20, text: 'Escape through the last door: a new world!', gems: 40 },
    { kind: 'rebirths', n: 2, text: 'Rebirth twice', gems: 12 },
    { kind: 'totalWins', n: 1500, text: 'Earn 1,500 Wins (and rebirth once): the X8 SPEED treadmill opens!', gems: 12 },
    { kind: 'rebirths', n: 3, text: 'Rebirth 3 times', gems: 15 },
    { kind: 'steps', n: 5000, text: 'Take 5,000 steps', wins: 120 },
    { kind: 'lv', n: 45, text: 'Reach Level 45', gems: 20 },
    { kind: 'rebirths', n: 5, text: 'Rebirth 5 times', gems: 30 },
    { kind: 'hatch', n: 50, text: 'Buy 50 toppings', gems: 40 },
    { kind: 'steps', n: 50000, text: 'Take 50,000 steps', gems: 60 },
];

// ----- rewards: the 7-day daily reward, playtime gifts, codes, the Gem shop -----
export const DAILY = [
    { speed: 40 }, { spins: 2 }, { wins: 15 }, { gems: 10 }, { speed: 400 }, { x2: 30 }, { wins: 150, gems: 30 },
];
export function dailyStatus(d, now) {
    const today = dayKey(now), yest = dayKey(now - 86400000);
    if (!d || !d.last) return { can: true, day: 0, streak: 0 };
    if (d.last === today) return { can: false, day: d.streak % 7, streak: d.streak };
    const streak = d.last === yest ? d.streak : 0;
    return { can: true, day: streak % 7, streak };
}
// FREE gifts for playing (minutes into this session)
export const GIFTS = [
    { min: 2, speed: 150 }, { min: 5, wins: 12 }, { min: 9, spins: 1 }, { min: 14, gems: 8 }, { min: 20, wins: 50 }, { min: 30, x2: 15 }, { min: 45, wins: 200, gems: 10 },
    { min: 60, gems: 15 }, { min: 80, spins: 2, wins: 400 }, { min: 100, x2: 20, gems: 15 }, { min: 120, wins: 1000, gems: 25 },
];
export const CODES = lookup({
    TAPIOCAKEYS: { speed: 200 }, BOBA: { wins: 10 }, PEARLS: { wins: 10 }, MOCHI: { gems: 5 }, BLOXITY: { spins: 2 }, LEGION: { gems: 5 }, SLURP: { wins: 8, speed: 100 },
});
export const PACKS = [
    { id: 'p1', gems: 10, wins: 20 }, { id: 'p2', gems: 30, wins: 90 }, { id: 'p3', gems: 80, wins: 320 },
];
// a reward's Speed grows with your Level (what the server pays, and what the screen promises): speed 100 is a whole Level's XP.
// It comes with as much XP
export const rewardSpeed = (r, lv) => (r.speed ? Math.max(1, Math.round(r.speed * 0.01 * xpNeed(lv || 1))) : 0);
// HTML: a Win (a trophy) and Speed (a bolt) are drawn (classes "wc", "pc"), Gems are 💎
export function rewardText(r, plain) {
    return [r.speed ? fmt(r.speed) + (plain ? ' Speed' : ' <i class="pc"></i>') : '', r.wins ? fmtComma(r.wins) + (plain ? ' Wins' : ' <i class="wc"></i>') : '', r.gems ? r.gems + ' 💎' : '', r.spins ? r.spins + (r.spins > 1 ? ' spins' : ' spin') : '', r.x2 ? 'x2 Speed ' + r.x2 + ' min' : ''].filter(Boolean).join(' + ');
}

// ----- Boxity leaderboards (declared by the client right after init, reported by the server from server-owned state). The first
// declaration creates a board; later edits happen in the Boxity dashboard, so these ids and settings are permanent -----
export const LEADERBOARDS = [
    { id: 'wins', label: 'Wins', order: 'desc', mode: 'sum', format: 'compact', reset: 'weekly' },
    { id: 'speed', label: 'Top Speed', order: 'desc', mode: 'best', format: 'compact', reset: 'none' },
    { id: 'stage', label: 'Highest Stage', order: 'desc', mode: 'best', format: 'number', reset: 'weekly' },
    { id: 'playtime', label: 'Playtime (minutes)', order: 'desc', mode: 'sum', format: 'number', reset: 'weekly' },
];
// the Highest Stage board's score: stages cleared, counted across the worlds (Stage 20 of Taro Terrace is 20, Stage 1 of Matcha
// Meadow 21)
export const stageScore = (p) => { let s = 0; for (let w = 0; w < WORLDS.length; w++) { const b = ((p && p.bests && p.bests[w]) || 0) | 0; if (b > 0) s = Math.max(s, w * WALLS_N + b); } return s; };

export const BOT_NAMES = [
    'BobaBen', 'TaroTia', 'MatchaMax', 'MangoMia', 'PearlPia', 'LycheeLeo', 'MochiMo', 'JellyJay', 'SyrupSam', 'TapiTeo',
    'HoneyHana', 'SipSid', 'StrawSue', 'CreamCal', 'FizzFinn', 'DangoDee', 'KeyKai', 'TabTom', 'ShiftSky', 'EnterElla',
];

// ----- helpers -----
export function rngFrom(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export function fmt(v) {
    v = Math.floor(v || 0);
    if (v < 1000) return String(v);
    const u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
    let i = 0, x = v;
    while (x >= 1000 && i < u.length - 1) { x /= 1000; i++; }
    return (x >= 100 ? Math.floor(x) : Math.floor(x * 100) / 100) + u[i];
}
export const fmtComma = (v) => { const s = String(Math.floor(v || 0)); return s.length < 4 || /e/.test(s) ? s : s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
export function clock(s) {
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0');
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
