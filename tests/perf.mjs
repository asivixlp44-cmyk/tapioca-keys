// Measured frame rates, on a production-like build (the QA build: minified, with the test hooks, three bundled): desktop, a simulated weak
// laptop (CPU throttled 4x, 1366x768, Low), and simulated phones (touch, 390x844 and 844x390 at 2x, Low, CPU 4x and 6x), each in the Tea
// House, sprinting on a treadmill, and in one hall of every kind the Boba Run has (Open Hall, Pearl Run, Pearl Crossing, Slurpzilla Chase,
// Pearl Gauntlet), plus the first 5 s and 30 s after the load (long tasks, heap). Run with Chrome on the integrated chip:
//   LOW_GPU=1 node tests/perf.mjs [profile]          (profile: a CPU profile of the unminified dev build instead)
//   PERF_ONLY=ph6,ph4l  which profiles (ids below)   PERF_OUT=name  the json's name   PERF_DEV=1  the dev client instead of the build
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { startServer, startVite, stopAll, launch, open, qa, sleep, measure, longTasks, OUT, TEST_PORT, ROOT } from './lib.mjs';
import { runner } from './netlib.mjs';

const PROFILE = process.argv[2] === 'profile';
const ONLY = process.env.PERF_ONLY ? process.env.PERF_ONLY.split(',') : null;
const OUTNAME = process.env.PERF_OUT || 'perf';
const DEVCLIENT = PROFILE || !!process.env.PERF_DEV;
const DEV = [
    { id: 'desk', name: 'Desktop 1920x1080 High', w: 1920, h: 1080, q: 'high' },
    { id: 'lap', name: 'Weak laptop 1366x768 Low, CPU 4x', w: 1366, h: 768, q: 'low', cpu: 4 },
    { id: 'pp4', name: 'Phone 390x844 @2x Low, CPU 4x', w: 390, h: 844, dpr: 2, q: 'low', cpu: 4, touch: true },
    { id: 'pp6', name: 'Phone 390x844 @2x Low, CPU 6x', w: 390, h: 844, dpr: 2, q: 'low', cpu: 6, touch: true },
    { id: 'pl4', name: 'Phone 844x390 @2x Low, CPU 4x', w: 844, h: 390, dpr: 2, q: 'low', cpu: 4, touch: true },
    { id: 'pl6', name: 'Phone 844x390 @2x Low, CPU 6x', w: 844, h: 390, dpr: 2, q: 'low', cpu: 6, touch: true },
];
// the halls (world 0: stage index, the Level it is laid out for)
const HALLS = [['field', 5, 10], ['boulders', 8, 16], ['cross', 7, 14], ['chase', 6, 12], ['gauntlet', 14, 30]];
let base;
if (DEVCLIENT) { await startServer(TEST_PORT, { QA: '1' }); await startVite(); base = 'http://localhost:5803/'; }
else {
    const client = path.join(ROOT, 'client');
    // (PERF_DIST: a build kept from before, to measure again; else the QA build is made from the code as it is)
    if (!process.env.PERF_DIST) execSync('node node_modules/vite/bin/vite.js build --outDir dist-qa --emptyOutDir', { cwd: client, stdio: 'ignore', env: { ...process.env, VITE_QA: '1', VITE_BUNDLE_THREE: '1' } });
    await startServer(TEST_PORT, { QA: '1', CLIENT_DIST: process.env.PERF_DIST || path.join(client, 'dist-qa') });
    base = 'http://localhost:' + TEST_PORT + '/';
}
// (PERF_CROWD=15: that many other players running about the Tea House, a full room's worth: what a phone draws then)
const crowd = [];
for (let i = 0; i < (+process.env.PERF_CROWD || 0); i++) crowd.push(await runner('http://localhost:' + TEST_PORT, 'crowd' + i + Date.now(), i % 3 === 2 ? 'tread' : 'run', 'new'));
const browser = await launch();
const results = [];
const fmtM = (m) => `${m.fps} FPS${m.paced ? ' (every other refresh of ' + m.refresh + ')' : ''}, p50 ${m.p50} p95 ${m.p95} worst ${m.max} ms, ${m.over50} over 50 ms, work ${m.avgMs} ms, ${m.calls} calls, ${Math.round((m.tris || 0) / 1000)}k tris, res ${m.res}`;
const sprinting = (page, on) => qa(page, (v) => { window.__qa.P.holdDash = v; }, on);
// into a hall at its own Level, held there (back to its start when the runner nears its end), the autopilot running it
async function hall(page, k, lv) {
    await qa(page, (a) => { const q = window.__qa; q.close(); q.give({ lv: a.lv, best: a.k }); }, { k, lv });
    await sleep(500);
    // (the runner holds W up the hall, as a player does: pearls and Slurpzilla knock it back to the start, as they do a player. PERF_AUTO=1:
    // the QA autopilot instead, which works out its way between the pearls every frame, a cost of its own that no player has)
    await qa(page, (K, auto) => {
        const q = window.__qa; clearInterval(window.__hold);
        const go = () => { const c = q.checkpoint(K); q.teleport(c.x, 0, c.z, Math.PI); };
        go(); q.look(0, 0.2, 16); q.togoAt(-1); if (auto) q.auto(true); else q.key('KeyW', true);
        window.__hold = setInterval(() => { const s = q.state(); if (s.stage !== K || q.P.b.z < q.wallZ(K + 1) + 70) go(); }, 250);
    }, k, !!process.env.PERF_AUTO);
    await sleep(2500);
    const m = await measure(page, 6);
    await qa(page, () => { clearInterval(window.__hold); window.__qa.auto(false); window.__qa.key('KeyW', false); });
    return m;
}
try {
    for (const D of (PROFILE && !ONLY ? [DEV[1]] : DEV)) {
        if (ONLY && !ONLY.includes(D.id)) continue;
        console.log('\n=== ' + D.name);
        // (a page that never gets in, 100 s: once more with a fresh one)
        let page = null;
        for (let tries = 0; !page && tries < 2; tries++) { try { page = await open(browser, base, { ...D, uid: 'perf' + Date.now(), loadTimeout: 100000 }); } catch (e) { console.log('  (the page did not get in: ' + (tries ? 'giving up' : 'once more') + ')'); } }
        if (!page) continue;
        const row = { id: D.id, name: D.name, load: page.loadSecs };
        const t0 = await page.evaluate(() => performance.now());
        row.paints = await page.evaluate(() => window.__paints);
        row.longLoad = await longTasks(page, 0, t0);
        row.heapLoad = await qa(page, () => window.__qa.mem && window.__qa.mem());
        console.log('  load + join: ' + page.loadSecs + ' s; first paints ' + JSON.stringify(row.paints) + '; long tasks while loading ' + JSON.stringify(row.longLoad) + '; ' + await qa(page, () => window.__qa.gpu()));
        // the first seconds in the Tea House, as it is: nothing given yet (what a new player's phone does)
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.perf(true); });
        row.first5 = await measure(page, 5);
        console.log('  first 5 s: ' + fmtM(row.first5));
        row.spawn30 = await measure(page, 25);
        row.longPlay = await longTasks(page, t0, 0);
        console.log('  next 25 s at the spawn: ' + fmtM(row.spawn30) + '; long tasks in the first 30 s ' + JSON.stringify(row.longPlay) + '; heap ' + row.spawn30.heapMB + ' MB, ' + row.spawn30.geo + ' geometries, ' + row.spawn30.tex + ' textures');
        // a team, good shoes, some way along: what a player has after a while
        await qa(page, () => { window.__qa.close(); window.__qa.give({ wins: 2000, shoe: 5, lv: 9, best: 8, allPals: true, speed: 60000 }); });
        await sleep(1500);
        if (PROFILE) {
            // (PERF_SCENE=gauntlet|boulders|cross|chase|field: profile that hall; else the autopilot up the course)
            const hs = HALLS.find((h) => h[0] === process.env.PERF_SCENE);
            if (hs) {
                await qa(page, (a) => { const q = window.__qa; q.close(); q.give({ lv: a.lv, best: a.k }); }, { k: hs[1], lv: hs[2] });
                await sleep(500);
                await qa(page, (K) => {
                    const q = window.__qa, go = () => { const c = q.checkpoint(K); q.teleport(c.x, 0, c.z, Math.PI); };
                    go(); q.look(0, 0.2, 16); q.togoAt(-1); q.auto(true); q.perf(true);
                    window.__hold = setInterval(() => { const s = q.state(); if (s.stage !== K || q.P.b.z < q.wallZ(K + 1) + 70) go(); }, 250);
                }, hs[1]);
            } else await qa(page, () => { window.__qa.close(); window.__qa.perf(true); window.__qa.auto(true); });
            await sleep(3000);
            const c = await page.createCDPSession();
            await c.send('Profiler.enable');
            await c.send('Profiler.setSamplingInterval', { interval: 500 });
            await c.send('Profiler.start');
            await sleep(12000);
            const { profile } = await c.send('Profiler.stop');
            const self = new Map(), total = profile.samples.length;
            const byId = new Map(profile.nodes.map((n) => [n.id, n]));
            for (const s of profile.samples) { const n = byId.get(s).callFrame; const k = n.functionName + ' ' + n.url.split('/').pop().split('?')[0] + ':' + n.lineNumber; self.set(k, (self.get(k) || 0) + 1); }
            const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 26);
            console.log('  CPU profile (self time):');
            for (const [k, v] of top) console.log('   ' + (v / total * 100).toFixed(1).padStart(5) + '%  ' + k);
            const reads = [...self.entries()].filter(([k]) => /getBoundingClientRect|getComputedStyle|offsetParent|offsetWidth|offsetHeight|clientWidth/.test(k)).reduce((a, [, v]) => a + v, 0);
            const audioCalls = [...self.entries()].filter(([k]) => /createOscillator|createGain|createBiquad|createBufferSource|setValueAtTime|exponentialRamp|\bconnect\b/.test(k)).reduce((a, [, v]) => a + v, 0);
            console.log('  layout and style reads: ' + (reads / total * 100).toFixed(2) + '%, audio-node calls: ' + (audioCalls / total * 100).toFixed(2) + '%');
            fs.writeFileSync(path.join(OUT, 'cpu.cpuprofile'), JSON.stringify(profile));
            console.log('  sections:', JSON.stringify(await qa(page, () => window.__qa.sections())));
            // (its whole browser context goes with it: a page closed alone leaves its WebGL context behind, and the fourth page in one Chrome stopped loading)
        await page.browserContext().close();
            continue;
        }
        // sprinting on a treadmill
        await qa(page, () => { window.__qa.close(); window.__qa.send('warp', { to: 'spawn' }); });
        await sleep(1500);
        await qa(page, () => { window.__qa.tpPost(0); window.__qa.look(0, 0.2, 20); });
        await sleep(700);
        await sprinting(page, true);
        await sleep(800);
        row.tread = await measure(page, 6);
        console.log('  sprinting on a treadmill: ' + fmtM(row.tread));
        await sprinting(page, false);
        // every kind of hall, the runner in it
        for (const [name, k, lv] of HALLS) {
            row[name] = await hall(page, k, lv);
            row[name + 'Sec'] = await qa(page, () => window.__qa.sections());
            row[name + 'Slow'] = await qa(page, () => window.__qa.slow());
            row[name + 'Spikes'] = await qa(page, () => window.__qa.spikes());
            console.log('  ' + name + ' (stage ' + (k + 1) + '): ' + fmtM(row[name]) + '  ' + JSON.stringify(row[name + 'Sec']) + (row[name + 'Slow'].length ? '  SLOW FRAMES ' + JSON.stringify(row[name + 'Slow'].map((e) => ({ ms: e.ms, update: e.update, render: e.render }))) : ''));
        }
        // the Tea House again: what greets you
        await qa(page, () => { window.__qa.close(); window.__qa.send('warp', { to: 'spawn' }); });
        await sleep(1400);
        await qa(page, () => { window.__qa.close(); window.__qa.look(0, 0.2, 20); window.__qa.perf(true); });
        row.spawn = await measure(page, 5);
        console.log('  at the spawn: ' + fmtM(row.spawn));
        row.spikes = await qa(page, () => window.__qa.spikes());
        row.slow = await qa(page, () => window.__qa.slow());
        console.log('  spikes:', JSON.stringify(row.spikes.slice(-6)), 'slow:', JSON.stringify(row.slow.slice(-3)));
        row.heapEnd = await qa(page, () => window.__qa.mem());
        const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
        if (errs.length) console.log('  errors:', errs.slice(0, 4));
        results.push(row);
        // (its whole browser context goes with it: a page closed alone leaves its WebGL context behind, and the fourth page in one Chrome stopped loading)
        await page.browserContext().close();
    }
} catch (e) { console.error(e); } finally { for (const c of crowd) c.leave(); await browser.close(); stopAll(); }
if (!PROFILE) fs.writeFileSync(path.join(OUT, OUTNAME + '.json'), JSON.stringify(results, null, 1));
console.log('\nresults: ' + path.join(OUT, OUTNAME + '.json'));
process.exit(0);
