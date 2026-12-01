// The hazards bite, and only these two: standing still in a Slurpzilla chase, Slurpzilla has you; standing in a lane of a pearl stretch,
// a rolling pearl has you; standing in the way of a row of pearls crossing the hall, one has you. Each one is a knock-out: a short beat,
// then you are back just inside your stage's door with nothing lost. The chevrons give a speed boost.
// Run: node tests/hazards.mjs
import { startServer, startVite, stopAll, launch, open, shot, sleep, qa, TEST_PORT } from './lib.mjs';
import { stagePlan, wallZ, checkpoint } from '../shared/world.js';
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
let bad = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) bad++; };
const kOf = (type) => { for (let k = 0; k < 20; k++) if (stagePlan(0, k).type === type) return k; return -1; };
try {
    const page = await open(b, 'http://localhost:5803/', { w: 1280, h: 720, q: 'medium', uid: 'haz' + Date.now() });
    const deaths = () => qa(page, () => window.__qa.P.deaths || 0);
    // a knock-out has been taken and the beat is over: back at the stage start, nothing lost
    const backAt = async (k, w0, what) => {
        await page.waitForFunction(() => !window.__qa.P.knocked, { timeout: 4000 }).catch(() => {});
        await sleep(400);
        const s = await qa(page, () => window.__qa.state()), cp = checkpoint(k);
        check(Math.abs(s.z - cp.z) < 4 && s.wins >= w0, what + ': back just inside Stage ' + (k + 1) + ' (z ' + s.z + ', start ' + cp.z + '), Wins ' + w0 + ' -> ' + s.wins);
    };
    const into = async (x, z, lv) => {
        await qa(page, (a) => { const q = window.__qa; q.close(); q.auto(false); q.give({ lv: a.lv }); q.teleport(a.x, 0, a.z, Math.PI); }, { x, z, lv });
        await sleep(400);
    };
    await qa(page, () => window.__qa.noWatch(true));
    // Slurpzilla: through the door, then stand still
    const kc = kOf('chase');
    {
        const cp = checkpoint(kc), d0 = await deaths(), w0 = await qa(page, () => window.__qa.S.wins);
        await into(cp.x, cp.z, 10);
        let caught = false;
        for (let i = 0; i < 60 && !caught; i++) { await sleep(200); caught = (await deaths()) > d0; if (i === 6) console.log('  ', await shot(page, 'haz-chase')); }
        check(caught, 'Slurpzilla (stage ' + (kc + 1) + '): standing still, it has you');
        await backAt(kc, w0, 'Slurpzilla');
    }
    // a pearl stretch: stand in a lane
    const kb = kOf('boulders'), ob = stagePlan(0, kb).list.find((o) => o.kind === 'boulders');
    {
        const d0 = await deaths(), w0 = await qa(page, () => window.__qa.S.wins);
        await into(ob.lanes[0], (ob.z0 + ob.z1) / 2, 10);
        let hit = false;
        for (let i = 0; i < 150 && !hit; i++) { await sleep(200); hit = (await deaths()) > d0; if (i === 4) console.log('  ', await shot(page, 'haz-lane')); }
        check(hit, 'Pearls down the lanes (stage ' + (kb + 1) + '): standing in a lane, a rolling pearl has you');
        await backAt(kb, w0, 'a lane pearl');
    }
    // a row of pearls across the hall: stand in its way
    const kx = kOf('crossballs'), ox = stagePlan(0, kx).list.find((o) => o.kind === 'cross');
    {
        const d0 = await deaths(), w0 = await qa(page, () => window.__qa.S.wins);
        await into(0, ox.z + 1, 10);
        let hit = false;
        for (let i = 0; i < 100 && !hit; i++) { await sleep(150); hit = (await deaths()) > d0; if (i === 3) console.log('  ', await shot(page, 'haz-cross')); }
        check(hit, 'Pearls across the hall (stage ' + (kx + 1) + '): standing in the way of a row, a pearl has you');
        await backAt(kx, w0, 'a crossing pearl');
    }
    // the chevrons: running over them is faster
    {
        const kf = kOf('field'), of = stagePlan(0, kf).list.find((o) => o.kind === 'boost');
        await into(of.x, of.z + 12, 10);
        await qa(page, () => { const q = window.__qa; q.auto(false); q.key('KeyW', true); });
        let top = 0, base = await qa(page, () => window.__qa.state().walk);
        for (let i = 0; i < 30; i++) { await sleep(100); top = Math.max(top, await qa(page, () => window.__qa.state().v)); }
        await qa(page, () => window.__qa.key('KeyW', false));
        check(top > base * 1.3, 'the chevrons: a boost (' + top + ' studs/s on a walk of ' + base + ')');
    }
    check(page.errors.length === 0, 'no console errors ' + JSON.stringify(page.errors));
} catch (e) { console.error(e); bad++; }
console.log(bad ? bad + ' FAILED' : 'all good');
await b.close(); stopAll();
process.exit(bad ? 1 : 0);
