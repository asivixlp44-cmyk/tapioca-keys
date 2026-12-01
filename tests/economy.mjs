// A simulated typical first session on the real formulas (shared/config.js) and the real stages (shared/world.js): runs the Boba Run
// from the Tea House, stage after stage, every step +1 Speed and +1 XP; a pearl or Slurpzilla knocks it back to the start of the stage it's
// in (more often in a stage laid out for a higher Level than its own: Slurpzilla's pace is sized to that Level's walk speed); it
// cashes in at a TO GO pad (what the old runs paid for the doors up to it), trains on its best treadmill when it's stuck; follows the
// quests (rebirths, trains when one asks; rebirths too when it's been stuck a long while), buys what helps. It isn't a person, but it
// tells when things come. It plays one session out loud (seed 1), then the same over many seeds and prints the pacing table (medians,
// and the 10%..90% spread).
// node tests/economy.mjs [minutes]   (env: RATE treadmill steps/s, SKILL 0..1 how well it plays, SEEDS how many runs, TELE=0: always
// from the Tea House, never TO STAGE)
import {
    CFG, WORLDS, WALLS_N, POSTS, UPGRADES, upgradeCost, PALS, teamMax, teamMult, stepGain, xpGain, xpNeed, toGoPay, maxWalk, rebirthLv, rebirthMult, postOpen,
    worldOpen, TRAILS, fmt, clock, recLevel, strideOf, QUESTS, GIFTS, rewardSpeed, stageV, postXp, SPIN, spinPrize,
} from '../shared/config.js';
import { W, wallZ, stageLen, stagePlan } from '../shared/world.js';
import { itemById, stockFor, stockSlot, stockTier } from '../shared/config.js';

const MINS = Number(process.argv[2] || 30), TREAD = Number(process.env.RATE || (CFG.treadRate + CFG.treadSprint) / 2), SKILL = Number(process.env.SKILL ?? 0.5), SEEDS = Number(process.env.SEEDS || 25), TELE = process.env.TELE !== '0';

// ----- how likely a try at a stage is to end in a knock-out, by kind (more further in, less for a better player). Slurpzilla's pace is
// sized to the stage's Recommended Level (a DASH gives the margin): a runner under ~97% of that walk speed gets caught, one at 85% or
// less nearly always. The pearls need steering, not speed -----
const RISK = { field: 0.01, boulders: 0.08, crossballs: 0.07, chase: 0.05, gauntlet: 0.2 };
const CHASED = new Set(['chase', 'gauntlet']);

function simulate(seed, say) {
    const p = { world: 0, lv: 1, xp: 0, speed: 0, totalWins: 0, rebirths: 0, trail: 0, aura: 0, ups: {}, wins: 0, gems: 0, steps: 0, team: [], pals: {}, bests: {}, togos: 0, togoWins: 0, hatched: 0, upgrades: 0, pads: 0, tread: 0, spinsUsed: 0, qi: 0 };
    let t = 0, rng = seed, deaths = 0, togos = 0, spun = 0, stuckK = -1, stuckSince = 0, at = 0;
    const R = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
    const seen = new Map(), tries = {}, gifts = new Set();
    const log = (s) => { if (say) console.log(clock(t).padStart(6), s); };
    const once = (k, s) => { if (!seen.has(k)) { seen.set(k, t); if (s) log(s); } };
    // Wins earned (spent or not, they count towards the treadmills)
    const gainWins = (n) => { p.wins += n; p.totalWins += n; for (let i = 1; i < POSTS.length; i++) if (!POSTS[i].gems && postOpen(p, i)) once('post' + i, 'the ' + POSTS[i].name + ' opens (x' + POSTS[i].mult + '): ' + fmt(p.totalWins) + ' Wins earned'); };
    const passChance = (k) => {
        const P = stagePlan(p.world, k), u = maxWalk(p), d = k / (WALLS_N - 1);
        let c = 1 - (RISK[P.type] ?? 0.1) * (1 + d * 0.8) * (1.4 - SKILL * 0.8);
        if (CHASED.has(P.type)) { const need = stageV(k) * 0.97; c *= u >= need ? 1 : u <= need * 0.88 ? 0.02 : 0.02 + 0.98 * (u - need * 0.88) / (need * 0.12); }
        // the first tries at a stage: still learning it
        return c * Math.min(1, 0.55 + 0.15 * (tries[p.world + ':' + k] || 0) + SKILL * 0.2);
    };
    const addXp = (n) => {
        p.xp += n;
        while (p.xp >= xpNeed(p.lv)) { p.xp -= xpNeed(p.lv); p.lv++; once('L' + p.lv); if (!p.rebirths && p.lv % 5 === 0) once('lv' + p.lv, 'Level ' + p.lv + ' (walk ' + maxWalk(p).toFixed(1) + ' studs/s)'); }
    };
    const step = (pm, tread, px) => { p.steps++; if (tread) p.tread++; p.speed += stepGain(p, false, p.world) * pm; addXp(xpGain(p) * (px ?? pm)); };
    const reward = (r) => { const s = rewardSpeed(r, p.lv); if (s) { p.speed += s; addXp(s); } gainWins(r.wins || 0); p.gems += r.gems || 0; };
    const questValue = (kind) => (kind === 'best' ? p.bests[0] || 0 : kind === 'spins' ? p.spinsUsed : kind === 'hatch' ? p.hatched : Math.floor(p[kind] || 0));
    const quests = () => { for (let i = 0; i < 4 && p.qi < QUESTS.length && questValue(QUESTS[p.qi].kind) >= QUESTS[p.qi].n; i++) { reward(QUESTS[p.qi]); p.qi++; } };
    const quest = () => QUESTS[p.qi] || {};
    const bestPost = () => { let b = 0; for (let i = 0; i < POSTS.length; i++) if (postOpen(p, i) && POSTS[i].mult >= POSTS[b].mult) b = i; return b; };
    const best = () => p.bests[p.world] || 0;
    const bestTeam = () => {
        const own = PALS.filter((a) => p.pals[a.id] > 0).sort((a, b) => b.mult - a.mult), team = [];
        for (const a of own) for (let c = 0; c < p.pals[a.id] && team.length < teamMax(p); c++) team.push(a.id);
        p.team = team;
    };
    // what it buys: walk speed first (it's what opens the stages), then XP, then the rest; a trail when a quest asks
    const WANT = ['reach', 'feet', 'scholar', 'luck', 'spring', 'soles', 'den'];
    const shop = () => {
        if (quest().kind === 'trail' && !p.trail && p.wins >= TRAILS[1].wins) { p.wins -= TRAILS[1].wins; p.trail = 1; once('tr1', 'trail: ' + TRAILS[1].name); }
        for (let go = true; go;) {
            go = false;
            for (const id of WANT) {
                const u = UPGRADES.find((x) => x.id === id), n = p.ups[id] || 0, c = upgradeCost(u, n);
                if (n < u.max && p.wins >= c * (id === 'reach' || id === 'feet' ? 1 : 1.6)) { p.wins -= c; p.ups[id] = n + 1; p.upgrades++; once('up' + id + n, n ? '' : 'upgrade: ' + u.name); go = true; break; }
            }
            if (go) continue;
            {
                // Mortis's Items Shop (it visits the shop when it's in the Foyer anyway): the strongest offer in this stock it can afford
                // (keeping a little back after the first), only if it beats the weakest item it carries or there's room
                const slot = stockSlot(t * 1000), stock = stockFor(slot, stockTier(p));
                if (!p.stock || p.stock.slot !== slot) p.stock = { slot, n: {} };
                const carried = p.team.map((id) => itemById[id].mult), weakest = carried.length < teamMax(p) ? 1 : Math.min(...carried);
                let pick = null;
                for (const o of stock) {
                    const a = itemById[o.id];
                    if ((p.stock.n[o.id] || 0) >= o.qty || a.mult <= weakest || p.wins < a.wins * (p.hatched ? 1.5 : 1)) continue;
                    if (!pick || a.mult > itemById[pick.id].mult) pick = o;
                }
                if (pick) {
                    const a = itemById[pick.id];
                    p.wins -= a.wins; p.hatched++; p.stock.n[pick.id] = (p.stock.n[pick.id] || 0) + 1;
                    p.pals[a.id] = (p.pals[a.id] || 0) + 1;
                    bestTeam();
                    once('it' + a.id, 'bought ' + a.name + ' (' + fmt(a.wins) + ' Wins): Items Boost +' + Math.round((teamMult(p.team) - 1) * 100) + '%');
                    go = true;
                }
            }
            if (go) continue;
            const tr = TRAILS[p.trail + 1];
            if (tr && p.wins >= tr.wins * 2.5) { p.wins -= tr.wins; p.trail++; once('tr' + p.trail, 'trail: ' + tr.name + ' x' + tr.mult); go = true; }
        }
    };
    // on its best treadmill for so long (sprinting about half the time: RATE steps a second)
    const train = (secs) => { const b = bestPost(), pm = POSTS[b].mult, px = postXp(b); for (let s = 0; s < secs * TREAD; s++) step(pm, true, px); t += secs; };
    // one go at the course, from stage `from` (0: from the Tea House). A knock-out puts it back at the start of the stage it's in (the
    // return is that stage's number: it tries again); a TO GO pad cashed in sends it home (-2); the last door (WALLS_N). It stops at the
    // pad of every stage it has passed before: on past one's pad only into a stage it hasn't been in yet, and sure enough of it
    let doors = 0;
    const runFrom = (from) => {
        const w = p.world;
        if (from === 0) t += (W.spawn.z - wallZ(0)) / maxWalk(p);
        else t += 3;
        for (let k = from; k < WALLS_N; k++) {
            const u = maxWalk(p), len = stageLen(k), key = w + ':' + k, c = passChance(k), P = stagePlan(w, k);
            tries[key] = (tries[key] || 0) + 1;
            const dies = R() > c, part = dies ? 0.25 + R() * 0.6 : 1;
            // walking it: a stride a step; a moment's wait at each row of pearls across the hall
            const waits = P.list.filter((o) => o.kind === 'cross').length * 0.5;
            t += (len * part) / u + waits * part;
            const n = Math.floor((len * part) / strideOf(u));
            for (let s = 0; s < n; s++) step(1, false);
            if (dies) { deaths++; t += 0.6; return k; }
            // at the end of stage k: its pad. On through its door into a stage not been in yet (and likely to make it), else cash in
            const explore = k + 1 > best() && k + 1 < WALLS_N && passChance(k + 1) >= 0.45;
            doors++;
            if (explore) {
                p.bests[w] = k + 1; p.pads++; p.cleared++;
                once('w' + w + 'k' + k, WORLDS[w].name + ' stage ' + (k + 1) + ' passed (Recommended Level ' + recLevel(w, k) + '): Level ' + p.lv + (p.rebirths ? ' (rebirth ' + p.rebirths + ')' : '') + ', walk ' + u.toFixed(0) + ', ' + fmt(p.speed) + ' Speed, ' + fmt(p.wins) + ' Wins, ' + tries[key] + ' tries');
                quests(); shop();
                continue;
            }
            if (k === WALLS_N - 1) { if (k + 1 > best()) p.bests[w] = k + 1; p.pads++; p.cleared++; once('w' + w + 'k' + k, WORLDS[w].name + ' stage ' + (k + 1) + ' passed (the last door)'); }
            const pay = toGoPay(p, w, k, false, from);
            gainWins(pay); p.togos++; p.togoWins += pay; togos++;
            t += 2;
            quests(); shop();
            return -2;
        }
        return WALLS_N;
    };
    const rebirth = (why) => {
        if (p.lv < rebirthLv(p.rebirths)) return false;
        const lv = p.lv;
        p.rebirths++; p.lv = 1; p.xp = 0; p.speed = 0; p.bests = {};
        once('rb' + p.rebirths, 'REBIRTH ' + p.rebirths + ' at Level ' + lv + ' (' + why + '): x' + rebirthMult(p.rebirths) + ', ' + POSTS[bestPost()].name + ' x' + POSTS[bestPost()].mult + ' Speed, x' + postXp(bestPost()) + ' XP');
        quests();
        return true;
    };
    const end = MINS * 60;
    log('start');
    while (t < end) {
        for (let i = 0; i < GIFTS.length; i++) if (!gifts.has(i) && t >= GIFTS[i].min * 60) { gifts.add(i); reward(GIFTS[i]); }
        // the free spins (one to start with, one every few minutes): the plain Speed prize
        while (spun * CFG.spinMins * 60 <= t) { spun++; p.spinsUsed++; const z = spinPrize(SPIN[0], p); p.speed += z.speed; addXp(z.speed); }
        quests(); shop();
        // the quest says rebirth: it does; says train: it does that
        const Q = quest();
        if (Q.kind === 'rebirths' && rebirth('the quest')) { at = 0; continue; }
        if (Q.kind === 'tread') { train(20); continue; }
        // stuck: the stage it is knocked out in is laid out for a much higher Level. Train (a minute or so at a time); after a long while stuck, rebirth
        const k = Math.min(WALLS_N - 1, best());
        if (best() < WALLS_N && passChance(k) < 0.3 && at === 0) {
            if (stuckK !== k) { stuckK = k; stuckSince = t; }
            if (t - stuckSince > 240 && rebirth('stuck at stage ' + (k + 1))) { stuckK = -1; continue; }
            once('stuck' + p.world + ':' + k + ':' + p.rebirths, 'stuck at stage ' + (k + 1) + ' (Recommended Level ' + recLevel(p.world, k) + ', Level ' + p.lv + '): training');
            train(45);
            continue;
        }
        const died = runFrom(at);
        // (cashed in: back at the Tea House; TO STAGE takes it to the furthest stage it has reached, or it runs it all again)
        if (died === -2) { at = TELE ? Math.min(WALLS_N - 1, best()) : 0; continue; }
        if (died >= WALLS_N) {
            at = 0;
            if (WORLDS[p.world + 1] && worldOpen(p, p.world + 1)) { p.world++; once('world' + p.world, 'on to ' + WORLDS[p.world].name); }
            // (the next world wants more rebirths: it rebirths as soon as it can, and trains for the next)
            else if (WORLDS[p.world + 1] && !rebirth('for ' + WORLDS[p.world + 1].name)) train(30);
            continue;
        }
        // knocked out in stage `died`: back at its start, no revive, nothing lost: it runs it again straight away
        at = died;
    }
    log(`end: Level ${p.lv}, rebirths ${p.rebirths}, ${WORLDS[p.world].name} stage ${best()}, ${fmt(p.speed)} Speed, ${fmt(p.wins)} Wins, ${p.gems} Gems, ${p.steps} steps, ${deaths} knock-outs, ${togos} TO GO cash-ins, team x${teamMult(p.team)}, quest ${p.qi}/${QUESTS.length}`);
    return seen;
}

// ----- one session out loud, then the pacing over many -----
simulate(1, true);
const runs = Array.from({ length: SEEDS }, (_, i) => simulate(1 + i * 7919, false));
const q = (key, f) => { const v = runs.map((s) => (s.has(key) ? s.get(key) : Infinity)).sort((a, b) => a - b), x = v[Math.min(v.length - 1, Math.floor(f * v.length))]; return x === Infinity ? '  -  ' : clock(x); };
const row = (name, key) => '  ' + name.padEnd(30) + q(key, 0.5).padStart(7) + '   (' + q(key, 0.1) + ' .. ' + q(key, 0.9) + ')';
console.log('\nPACING: a brand-new player (skill ' + SKILL + ', ' + SEEDS + ' runs of ' + MINS + ' min): median   (10% .. 90%)');
for (const L of [5, 10, 15, 20, 25, 30]) console.log(row('Level ' + L + ' (first life)', 'lv' + L));
for (const r of [1, 2, 3]) console.log(row('rebirth ' + r, 'rb' + r));
for (let i = 1; i < 7; i++) console.log(row('the ' + POSTS[i].name + ' (x' + POSTS[i].mult + ')', 'post' + i));
console.log(row('a new world (' + WORLDS[1].name + ')', 'world1'));
console.log('  stage   rec Lv   Level rec first reached   stage passed            kind (stage pace)');
for (let k = 0; k < WALLS_N; k++) {
    console.log('  ' + String(k + 1).padStart(5) + String(recLevel(0, k)).padStart(8) + '   ' + (q('L' + recLevel(0, k), 0.5) + ' (' + q('L' + recLevel(0, k), 0.1) + '..' + q('L' + recLevel(0, k), 0.9) + ')').padEnd(23) +
        (q('w0k' + k, 0.5) + ' (' + q('w0k' + k, 0.1) + '..' + q('w0k' + k, 0.9) + ')').padEnd(24) + stagePlan(0, k).type.padStart(11) + ' (' + stageV(k).toFixed(0) + ')');
}
