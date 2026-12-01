// QA helper: the halls from set places: a hall of each kind (field, boulders, crossballs, chase, gauntlet) from just inside its door and
// from further up, Slurpzilla at your back, a TO GO pad (far and close), a stage's door sign, the last stage's end portal, the draws and
// triangles with each, and any console error (exit 1 on one). The server's clock can be frozen (FREEZE=1) so the pearls are where the
// script puts them. Pictures: OUT_DIR/hall-*.png
// Run: node tests/hazard-look.mjs
//   ONLY=hall,togo,door,chase,end   pick shots;  W=0..3 the world (default 0);  Q=low the quality;  WIDTH / HEIGHT the window
import { startServer, startVite, stopAll, launch, open, shot, sleep, TEST_PORT } from './lib.mjs';
import { stagePlan, wallZ, checkpoint, togoPad, northEnd, endPortal } from '../shared/world.js';
import { recLevel, toGoWins } from '../shared/config.js';

const only = (process.env.ONLY || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
const world = +(process.env.W || 0);
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5803/', { w: +(process.env.WIDTH || 1280), h: +(process.env.HEIGHT || 720), q: process.env.Q || 'medium', uid: 'hall' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// (the pictures are of the 3D view: every screen of the page's own off)
await page.addStyleTag({ content: 'body > *:not(#app), #app > *:not(#view) { display: none !important; }' });
let bad = 0;
const stageOf = (type, nth = 0) => { let n = 0; for (let k = 0; k < 20; k++) if (stagePlan(world, k).type === type && n++ === nth) return k; return -1; };
// stand at (x, z) in the halls, the camera dist behind, yaw 0 looking north, pitch down
async function stand(x, z, pitch, dist, wait) {
    await ev((a) => { const q = window.__qa; q.close(); q.auto(false); q.teleport(a.x, 0, a.z, Math.PI); q.look(0, a.pitch, a.dist); }, { x, z, pitch, dist });
    await sleep(wait || 1100);
}
const snap = async (name) => {
    const f = await shot(page, 'hall-' + name);
    const d = await ev(() => window.__qa.diag());
    console.log(name.padEnd(22), 'draws', d.calls, 'tris', d.tris, '  ', f);
};
try {
    await sleep(800);
    await ev((w) => { const q = window.__qa; q.noWatch(true); q.give({ speed: 1e9, openWorlds: true, wins: 1e6, qi: 99 }); if (w) q.send('world', { w }); }, world);
    await sleep(world ? 3800 : 1000);
    await ev((lv) => { const q = window.__qa; q.give({ lv }); q.hud(false); }, 60);
    if (process.env.FREEZE) await ev(() => { window.__qa.net.fixedNow = Math.floor(window.__qa.net.now() / 1000) * 1000 + 321; });
    // ----- a hall of each kind -----
    if (want('hall')) {
        for (const type of ['field', 'boulders', 'crossballs', 'chase', 'gauntlet']) {
            const k = stageOf(type);
            if (k < 0) continue;
            const cp = checkpoint(k), plan = stagePlan(world, k), mid = (wallZ(k) + wallZ(k + 1)) / 2;
            await stand(cp.x, cp.z, 0.22, 24, 1300);
            await snap(type + '-' + (k + 1) + '-start');
            const pz = plan.list.find((o) => o.kind === 'cross' || o.kind === 'boulders');
            await stand(0, pz ? Math.min(mid + 60, pz.z0 !== undefined ? (pz.z0 + pz.z1) / 2 + 30 : pz.z + 40) : mid, 0.2, 22, 1300);
            await snap(type + '-' + (k + 1) + '-up');
        }
    }
    // ----- Slurpzilla at your back -----
    if (want('chase')) {
        const k = stageOf('chase'), cp = checkpoint(k);
        await ev((lv) => window.__qa.give({ lv }), recLevel(world, k));
        await stand(cp.x, cp.z, 0.2, 22, 300);
        await ev(() => window.__qa.auto(true));
        for (let i = 0; i < 6; i++) { await sleep(500); if (i === 2 || i === 5) await snap('chase-' + i); }
        await ev(() => window.__qa.auto(false));
        const c = await ev(() => window.__qa.chase());
        console.log('  chase state', JSON.stringify(c));
    }
    // ----- a TO GO pad, far and close, and what it says -----
    if (want('togo')) {
        for (const k of [0, 9, 19]) {
            const pad = togoPad(k);
            await stand(0, pad.z + 60, 0.2, 22, 1000);
            await snap('togo-' + (k + 1) + '-far');
            await stand(pad.x - 6, pad.z + 14, 0.28, 12, 1000);
            await snap('togo-' + (k + 1) + '-near');
            console.log('  pad', k + 1, 'pays', toGoWins(world, k, 0), 'Wins from the first stage');
        }
    }
    // ----- a stage's door sign, from the hall before it -----
    if (want('door')) {
        for (const k of [1, 10, 19]) {
            await stand(0, wallZ(k) + 38, 0.14, 12, 1000);
            await snap('door-' + (k + 1));
        }
    }
    // ----- the end of the world: the last pad, the portal -----
    if (want('end')) {
        await stand(0, endPortal.z + 50, 0.18, 22, 1200);
        await snap('end-far');
        await stand(0, endPortal.z + 14, 0.14, 12, 1200);
        await snap('end-near');
    }
    const e = await ev(() => window.__qa.errors());
    if (page.errors.length || e.length) { bad++; console.log('ERRORS', page.errors, e); } else console.log('no console errors');
} catch (e) { console.error(e); bad++; }
await b.close(); stopAll();
process.exit(bad ? 1 : 0);
