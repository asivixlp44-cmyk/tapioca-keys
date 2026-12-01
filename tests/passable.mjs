// Every stage of every world, passable: the autopilot starts at a stage's start (its checkpoint, just inside its door) at the stage's
// Recommended Level (that Level's walk speed, no upgrades) and has to pass the stage's end door, counted by the server (the door raises
// Highest Stage). A pearl or Slurpzilla knocks it out (a short beat, then it is put back just inside the door and goes again, its Level
// put back to the Recommended one). The knock-outs it took on each stage are printed: they say which stages are too hard.
// Run: node tests/passable.mjs [world]    (ONLY=k,k to pick stages, counted from 0; TRIES=n knock-outs before a stage counts as not passed, default 10)
import { startServer, startVite, stopAll, launch, open, shot, sleep, TEST_PORT } from './lib.mjs';
import { WORLDS, WALLS_N, QUESTS, recLevel, maxWalk } from '../shared/config.js';
import { stagePlan } from '../shared/world.js';
const worlds = process.argv[2] !== undefined ? [+process.argv[2]] : [0, 1, 2, 3];
const only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const TRIES = +(process.env.TRIES || 10), SECS = 150;
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'pass' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
let fails = 0;
const table = [];
await sleep(800);
await ev((qn) => { const q = window.__qa; q.close(); q.noWatch(true); q.give({ openWorlds: true, qi: qn }); }, QUESTS.length);
for (const w of worlds) {
    await ev((ww) => { const q = window.__qa; q.auto(false); q.close(); q.give({ openWorlds: true }); q.send('world', { w: ww }); }, w);
    await sleep(3500);
    const row = [];
    for (let k = 0; k < WALLS_N; k++) {
        if (only && !only.includes(k)) continue;
        // the Recommended Level; rebirths enough that the autopilot never rebirths at the spawn (that would start it at Level 1)
        const lv = recLevel(w, k), reb = Math.max(0, Math.ceil((lv + 8 - 10) / 5)), type = stagePlan(w, k).type;
        const set = { lv, rebirths: reb, best: k, gems: 1e5, ups: { feet: 0, reach: 0, spring: 0 } };
        // (a knock-out's beat from the last stage: let it land first, or its word to the server comes after the move below)
        for (let i = 0; i < 40; i++) { await ev(() => window.__qa.auto(false)); if (!(await ev(() => window.__qa.state().knocked))) break; await sleep(100); }
        await sleep(400);
        await ev((s) => { const q = window.__qa; q.auto(false); q.close(); q.give(s); }, set);
        await sleep(500);
        await ev((kk) => { const q = window.__qa, cp = q.checkpoint(kk); q.teleport(cp.x, 0, cp.z, Math.PI); q.look(0, 0.2, 22); q.togoAt(-1); }, k);
        await sleep(700);
        const s0 = await ev(() => window.__qa.state());
        const t0 = Date.now();
        await ev(() => window.__qa.auto(true));
        let ok = false, paid = false, deaths = 0, lastDeaths = s0.deaths, why = '', top = 0;
        while (Date.now() - t0 < SECS * 1000) {
            await sleep(300);
            // (a panel or a question would stop the autopilot's feet: it says no thanks)
            const s = await ev(() => { const q = window.__qa; q.close(); return q.state(); });
            top = Math.max(top, s.walk);
            if (s.deaths > lastDeaths) {
                deaths += s.deaths - lastDeaths; lastDeaths = s.deaths;
                // back to the Recommended Level for the next go (the steps of the last one levelled it up a little)
                await ev((st) => window.__qa.give({ lv: st.lv }), set);
                if (deaths > TRIES) { why = 'more than ' + TRIES + ' knock-outs'; break; }
            }
            // (through: a door more passed, by the server's count)
            if (!s.knocked && s.stage > k && s.stage <= k + 2) { ok = true; paid = s.cleared > s0.cleared; break; }
        }
        // (the server's word on it: a moment behind)
        if (ok && !paid) for (let i = 0; i < 12 && !paid; i++) { await sleep(200); paid = await ev((c0) => window.__qa.state().cleared > c0, s0.cleared); }
        await ev(() => window.__qa.auto(false));
        if (!ok && !why) why = 'not through in ' + SECS + ' s';
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        const good = ok && paid;
        console.log((good ? '  ok  ' : 'FAIL  ') + WORLDS[w].name + ' stage ' + (k + 1) + ' ' + type + ' (Level ' + lv + ', walk ' + maxWalk({ lv }).toFixed(1) + '): ' + (ok ? 'through in ' + secs + ' s' + (paid ? '' : ' but the server never counted the door') : why) + ', ' + deaths + ' knock-out' + (deaths === 1 ? '' : 's') + (top > maxWalk({ lv }) + 0.5 ? ' (up to ' + top + ' studs/s)' : ''));
        row.push({ k, type, deaths, ok: good });
        if (!good) { fails++; await shot(page, 'pass-w' + w + '-k' + k + '-' + type); }
    }
    table.push({ w, row });
}
console.log('\nknock-outs per stage (x: not passed)');
for (const { w, row } of table) console.log('  ' + WORLDS[w].name.padEnd(16) + row.map((r) => (r.ok ? String(r.deaths) : 'x' + r.deaths).padStart(4)).join(''));
const all = table.flatMap((t) => t.row.map((r) => ({ ...r, w: t.w }))).sort((a, b) => b.deaths - a.deaths).slice(0, 6).filter((r) => r.deaths > 0);
if (all.length) console.log('hardest: ' + all.map((r) => WORLDS[r.w].name + ' ' + (r.k + 1) + ' ' + r.type + ' ' + r.deaths).join(', '));
console.log('errors', page.errors);
console.log(fails ? fails + ' stages not passed' : 'every stage passed');
await b.close(); stopAll();
process.exit(fails ? 1 : 0);
