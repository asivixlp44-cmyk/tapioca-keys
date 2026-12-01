// QA helper: the Tea House as a player gets it. At the spawn (the view on joining: you look north up the aisle), then walking up to each
// thing (a treadmill in each bank, Pip's two bays, the Rebirth Blender, the x2 WINS pad, the FREE GIFT bag, the Worlds portal), the aisle
// and the course's mouth, then a high overview of the whole hall (the camera lifted over it; the ceiling is not drawn from above). On a
// desktop (1366x768), a portrait phone (390x844) and a landscape phone (844x390). Each walk-up also checks that what stands there answers
// (its prompt up, or its panel open), and a walk east into the portal opens the Worlds. The pictures go to OUT_DIR (the system's temp
// folder, tpk-shots, when it is not set). Run: node tests/lobby-look.mjs   (SIZES=desk|port|land for one size)
import { startServer, startVite, stopAll, launch, open, shot, sleep, qa, TEST_PORT } from './lib.mjs';
import { W, postSpot, trailsSpot, toppingSpot, blenderSpot, giftSpot, w2Spot, worldsPortal, boothAt } from '../shared/world.js';
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const ALL = [['desk', 'desktop 1366x768', 1366, 768, 1, false, 'high'], ['port', 'portrait phone 390x844', 390, 844, 2, true, 'low'], ['land', 'landscape phone 844x390', 844, 390, 2, true, 'low']];
const sizes = process.env.SIZES ? ALL.filter((s) => process.env.SIZES.split(',').includes(s[0])) : ALL;
const pa = boothAt(worldsPortal, 0, 7);
// [name, x, z, yaw, what it should answer with: a prompt's words, or 'panel' (walking up to a bay opens it)]
const VIEWS = [
    ['tread-first', postSpot(0).x, postSpot(0).z + 1, 0], ['tread-bank2', postSpot(4).x, postSpot(4).z + 1, 0], ['tread-last', postSpot(7).x, postSpot(7).z + 1, 0],
    ['trails', trailsSpot.x, trailsSpot.z, 0, 'panel'], ['toppings', toppingSpot.x, toppingSpot.z, 0, 'panel'], ['blender', blenderSpot.x, blenderSpot.z, 0, /Blender/],
    ['x2', w2Spot.x, w2Spot.z + 1, 0, /x2 Wins/], ['gift', giftSpot.x, giftSpot.z + 1, 0, /Gift/],
    ['portal-north', pa.x, pa.z, 0, /Worlds/], ['portal-east', pa.x, pa.z, -Math.PI / 2, /Worlds/],
    ['aisle', 0, 84, 0], ['mouth', 0, 50, 0],
];
const modalUp = (page) => page.evaluate(() => !!document.querySelector('#modal') && !document.querySelector('#modal').hidden);
try {
    console.log('the Tea House: ' + (W.plaza.x1 - W.plaza.x0) + ' x ' + (W.plaza.z1 - W.plaza.z0) + ' studs (' + (W.plaza.x1 - W.plaza.x0) * (W.plaza.z1 - W.plaza.z0) + ' of floor; it was 150 x 88, 13200), the spawn at ' + W.spawn.x + ', ' + W.spawn.z);
    for (const [name, label, w, h, dpr, touch, q] of sizes) {
        console.log('--- ' + label);
        const page = await open(b, 'http://localhost:5803/', { w, h, dpr, touch, q, uid: 'lobby' + name + Date.now() });
        await qa(page, () => { window.__qa.close(); window.__noFloat = true; });
        await sleep(1800);
        // (as they join: no turning of the camera)
        console.log('  ' + await shot(page, 'lobby-' + name + '-spawn'));
        const d = await qa(page, () => window.__qa.diag());
        console.log('  at the spawn: ' + d.calls + ' draw calls, ' + d.tris + ' triangles');
        for (const [vname, x, z, yaw, want] of VIEWS) {
            await qa(page, (a) => { const q = window.__qa; q.close(); q.teleport(a.x, 0, a.z, Math.PI); q.look(a.yaw, 0.2, window.innerWidth < 500 ? 22 : 20); }, { x, z, yaw });
            await sleep(1100);
            if (want === 'panel') {
                check(await modalUp(page), vname + ': walking up to the bay opens its panel');
                await qa(page, () => window.__qa.close());
                await sleep(400);
            } else if (want) {
                const p = (await qa(page, () => window.__qa.state())).prompt || '';
                check(want.test(p), vname + ': its prompt is up (' + p + ')');
            }
            console.log('  ' + await shot(page, 'lobby-' + name + '-' + vname));
        }
        // the Worlds portal: a walk east into it
        await qa(page, (a) => { const q = window.__qa; q.close(); q.teleport(a.x, 0, a.z, Math.PI); q.look(-Math.PI / 2, 0.2, 20); q.key('KeyW', true); }, { x: worldsPortal.x - 12, z: worldsPortal.z });
        await sleep(2200);
        await qa(page, () => window.__qa.key('KeyW', false));
        check(await modalUp(page), 'walking east into the Worlds portal opens the Worlds');
        await qa(page, () => window.__qa.close());
        // the whole hall from above: the camera high over its middle looking straight down
        await qa(page, (a) => { const q = window.__qa; q.close(); q.camFree(true); q.hud(false); q.teleport(a.x, 0, a.z, Math.PI); q.look(0, 1.5, 190); }, { x: 0, z: (W.plaza.z0 + W.plaza.z1) / 2 });
        await sleep(2500);
        console.log('  ' + await shot(page, 'lobby-' + name + '-overview'));
        await qa(page, () => { window.__qa.camFree(false); window.__qa.hud(true); });
        check(!page.errors.length, 'no errors in the page' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
        await page.close();
    }
} catch (e) { console.error(e); fails++; }
await b.close(); stopAll();
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
