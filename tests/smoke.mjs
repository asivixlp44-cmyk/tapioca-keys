// QA helper: a quick smoke run: the page loads and joins, both songs render into loops (levels, no NaNs), a few steps count
// +1.1 Speed each (day 1 of the Streak), the Speed pack and SKIP answer, a knock-out (a beat, then back inside the stage, nothing lost,
// no death card), Boxity's Reset Character, the WORLD ESCAPED card, no console errors.
// Run: node tests/smoke.mjs
import { startServer, startVite, stopAll, launch, open, shot, sleep, qa, TEST_PORT } from './lib.mjs';
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
let bad = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) bad++; };
try {
    const page = await open(b, 'http://localhost:5803/', { w: 1280, h: 720, q: 'medium', uid: 'smoke' + Date.now() });
    check(page.loadSecs > 0, 'joined a server in ' + page.loadSecs + ' s');
    await qa(page, () => { const q = window.__qa; q.close(); });
    // the songs: wait for the loops to render, then read the music's level
    await sleep(6000);
    const au = await qa(page, () => window.__qa.audio());
    check(au && au.loops !== undefined, 'music loops: ' + JSON.stringify(au && au.loops));
    const sp0 = await qa(page, () => window.__qa.S.speed);
    await qa(page, () => { const q = window.__qa; q.teleport(0, 0, 60, Math.PI); q.key('KeyW', true); });
    await sleep(2500);
    await qa(page, () => window.__qa.key('KeyW', false));
    await sleep(800);
    const st = await qa(page, () => ({ speed: window.__qa.S.speed, steps: window.__qa.S.steps }));
    check(st.steps > 0 && Math.abs((st.speed - sp0) - st.steps * 1.1) < 1e-6, st.steps + ' steps, +' + (st.speed - sp0).toFixed(2) + ' Speed (x1.1 a step: day 1 of the Streak)');
    await qa(page, () => window.__qa.give({ gems: 100 }));
    await sleep(500);
    const g0 = await qa(page, () => window.__qa.S.gems);
    await qa(page, () => window.__qa.send('spack', { i: 0 }));
    await sleep(800);
    const g1 = await qa(page, () => window.__qa.S.gems);
    check(g1 <= g0 - 5 + 4 && g1 < g0, 'a Speed pack (a quest may pay a little at the same time): ' + g0 + ' -> ' + g1 + ' Gems');
    await qa(page, () => { const q = window.__qa; q.close(); q.teleport(0, 0, q.wallZ(0) - 8, Math.PI); });
    await sleep(1200);
    await qa(page, () => window.__qa.send('skip', {}));
    await sleep(1500);
    const z = await qa(page, () => ({ z: window.__qa.P.b.z, cp: window.__qa.wallZ(1) - 6, gems: window.__qa.S.gems }));
    check(Math.abs(z.z - z.cp) < 3 && z.gems === g1 - 8, 'SKIP: in Stage 2 (z ' + z.z.toFixed(1) + ', checkpoint ' + z.cp + '), ' + z.gems + ' Gems');
    console.log('shot', await shot(page, 'smoke-stage2'));
    // knocked out: a short beat, then back just inside the stage (no death card, no revive, nothing lost)
    await sleep(3500);
    const w0 = await qa(page, () => window.__qa.S.wins);
    await qa(page, () => window.__qa.knock(1, 'chase'));
    await sleep(200);
    const k1 = await qa(page, () => ({ knocked: window.__qa.P.knocked, cards: [...document.querySelectorAll('#revive, #deathCard')].filter((e) => !e.hidden && e.offsetParent !== null).length }));
    check(k1.knocked && k1.cards === 0, 'knocked out: the beat is on, no death card');
    console.log('shot', await shot(page, 'smoke-knock'));
    await sleep(900);
    const k2 = await qa(page, () => ({ knocked: window.__qa.P.knocked, z: window.__qa.P.b.z, cp: window.__qa.wallZ(1) - 6, wins: window.__qa.S.wins, deaths: window.__qa.S.deaths }));
    check(!k2.knocked && Math.abs(k2.z - k2.cp) < 3 && k2.wins >= w0, 'back just inside Stage 2 (z ' + k2.z.toFixed(1) + ', its start ' + k2.cp + '), Wins ' + w0 + ' -> ' + k2.wins + ', Times Caught ' + k2.deaths);
    check(page.errors.length === 0, 'no console errors ' + JSON.stringify(page.errors));

    // ----- with a stand-in Boxity SDK whose death screen counts down 4..0 (as on Boxity, ads round the edges meanwhile) -----
    const STUB = `window.__log = []; const L = (x) => window.__log.push(x);
    window.Legion = { SDK: {
        init(o) { L('init:' + o.gameSlug); },
        environment() { return { env: 'prod', apiUrl: 'https://api.bloxity.io', playUrl: 'https://play.bloxity.io', portalUrl: 'https://bloxity.io', staticUrl: 'https://static.bloxity.io' }; },
        portal: { isEmbeddedInLegion() { return false; } },
        game: { loadingStep() {}, loadingEnd() { L('loadingEnd'); }, updateRoom() {}, registerFeature(f) { L('feature:' + f); }, gameplayStart() {}, gameplayEnd() {} },
        ads: { onBreakStart(cb) { window.__brk = cb; }, onBreakEnd(cb) { window.__brkEnd = cb; }, declareScreens(o) { L('screens:' + Object.keys(o).join(',') + (o.gameplay && o.gameplay.show ? ':gameplayAds' : '')); },
            screen(t) { L('screen:' + t); return { state: 'closed', onStateChange() {}, hide() {} }; }, hideScreen() {}, isAvailable() { return true; }, showRewarded() { return Promise.resolve({ status: 'skipped' }); } },
        leaderboard: { define(b) { L('boards:' + b.map((x) => x.id).join(',')); }, open() { return false; } },
        deathScreen: { show() { L('death'); let n = 4; const cbs = []; const t = setInterval(() => { n--; cbs.forEach((c) => c(n)); if (n <= 0) clearInterval(t); }, 350);
            return { onCountdown(cb) { cbs.push(cb); cb(n); return () => {}; }, respawn() { if (n > 0) { L('respawn:refused'); return false; } L('respawn:ok'); return true; }, ready: null }; }, hide() { L('deathHide'); } },
        auth: { onUserChanged(cb) { cb(null); }, getToken() { return null; } },
        settings: { listen() {}, triggerAll() {} }, player: { onEvent(cb) { window.__evt = cb; } }, avatar: {}, chat: {},
    } };`;
    const sp = await open(b, 'http://localhost:5803/', { w: 1280, h: 720, q: 'low', uid: 'smokesdk' + Date.now(), sdkStub: STUB });
    await sleep(1500);
    const lg0 = await sp.evaluate(() => window.__log.slice());
    check(lg0.includes('init:tapioca-keys') && lg0.includes('feature:emotes') && lg0.includes('boards:wins,speed,stage,playtime'), 'init with the slug, emotes registered, the four boards declared');
    check(lg0.includes('screens:panel,results,gameplay') && lg0.includes('screen:gameplay') && lg0.filter((x) => x === 'loadingEnd').length === 1, 'screens declared (no banners in play), gameplay reported, loadingEnd once');
    // a knock-out never raises Boxity's death screen; Boxity's Reset Character sends a living player home
    await qa(sp, () => { const q = window.__qa; q.close(); q.teleport(0, 0, q.wallZ(1) - 10, Math.PI); });
    await sleep(1200);
    await qa(sp, () => window.__qa.knock(1, 'ball'));
    await sleep(1200);
    const e1 = await qa(sp, () => ({ knocked: window.__qa.P.knocked, z: window.__qa.P.b.z, log: window.__log.slice() }));
    check(!e1.knocked && !e1.log.includes('death') && !e1.log.some((x) => /^respawn/.test(x)), 'knocked out: the game never asks for Boxity\'s death screen');
    await qa(sp, () => window.__evt('respawn_request', null));
    await sleep(1500);
    const e2 = await qa(sp, () => window.__qa.P.b.z);
    check(e2 > 60, 'Reset Character: straight to the Tea House (z ' + e2.toFixed(1) + ')');
    // an ad break: the frames stop and the sound goes, then both come back
    const f0 = await qa(sp, () => { window.__brk(); return window.__qa.perf(true).frames; });
    await sleep(700);
    const f1 = await qa(sp, () => window.__qa.perf().frames);
    await qa(sp, () => window.__brkEnd());
    await sleep(700);
    const f2 = await qa(sp, () => window.__qa.perf().frames);
    check(f1 <= 1 && f2 > 5, 'an ad break pauses the game (' + f1 + ' frames) and it carries on after (' + f2 + ')');
    // the last door of a world: the WORLD ESCAPED card in the middle, Boxity told it's the results screen; closed, back to playing
    await qa(sp, () => { window.__qa.close(); window.__qa.ui.escapedResults({ w: 0, wins: 125, next: 1, open: false, reb: 1 }); });
    await sleep(500);
    const r1 = await qa(sp, () => ({ open: !document.querySelector('#modal').hidden, title: (document.querySelector('#modal .panel') || {}).textContent || '', log: window.__log.slice() }));
    check(r1.open && /WORLD ESCAPED/.test(r1.title) && r1.log[r1.log.length - 1] === 'screen:results', 'the last door: the WORLD ESCAPED card, Boxity told "results"');
    await qa(sp, () => { const b = document.querySelector('#modal [data-act="shut"]'); if (b) b.click(); else window.__qa.close(); });
    await sleep(300);
    const r2 = await qa(sp, () => ({ open: !document.querySelector('#modal').hidden, log: window.__log.slice() }));
    check(!r2.open && r2.log[r2.log.length - 1] === 'screen:gameplay', 'closed: back to playing ("gameplay")');
    check(sp.errors.length === 0, 'no console errors with the stand-in SDK ' + JSON.stringify(sp.errors));
} catch (e) { console.error(e); bad++; }
console.log(bad ? bad + ' FAILED' : 'all good');
await b.close(); stopAll();
process.exit(bad ? 1 : 0);
