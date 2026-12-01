// A dropped connection, in a real browser, through a relay that can cut every socket and refuse new ones (tests/netlib.mjs).
// 1. A short drop in the middle of a stage: the game runs on on this screen under a small "Reconnecting…" sign, no error screen; when the
//    socket is back the position and the visit are kept (nobody is sent back), the steps count, and the TO GO pad at the end pays.
// 2. The drop comes as a TO GO request is on its way (the server paid, and its answer was lost): paid once, and the screen is sent home
//    when it's back. 3. The same for a knock-out: the knock-out is told again, counted once, no snap.
// 4. A long drop, past the 30 s the server keeps your seat: the game rejoins by itself with the saved profile (no reload, no error
//    screen), lands in the Tea House with a clear message, and steps count there.   Run: node tests/reconnect.mjs
import { startServer, startVite, stopAll, launch, open, qa, sleep, TEST_PORT } from './lib.mjs';
import { makeRelay } from './netlib.mjs';
import { toGoWins } from '../shared/config.js';

const SERVER = TEST_PORT + 100;
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const relay = makeRelay({ port: TEST_PORT, target: SERVER, oneWay: 80, jitter: 20 });
await startServer(SERVER, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const st = (p) => qa(p, () => window.__qa.state());
const sign = (p) => p.$eval('#netSign', (e) => !e.hidden);
const errScreen = (p) => p.evaluate(() => !document.querySelector('#start').hidden || !document.querySelector('#connectErr').hidden);
async function until(page, fn, secs, arg) { const t0 = Date.now(); while (Date.now() - t0 < secs * 1000) { const v = await page.evaluate(fn, arg); if (v) return v; await sleep(150); } return null; }
// z of the runner every 100 ms for a while (a snap back or a teleport shows as a step the wrong way), and whether the sign was ever up
async function watch(page, secs) {
    const zs = []; let signSeen = false; const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) { const [z, sg] = await Promise.all([qa(page, () => window.__qa.state().z), sign(page)]); zs.push(z); signSeen = signSeen || sg; await sleep(100); }
    let back = 0;
    // (in the course: a step the wrong way is a snap; home in the Tea House after a TO GO pad is no step at all)
    for (let i = 1; i < zs.length; i++) if (zs[i] < 60 && zs[i - 1] < 60) back = Math.max(back, zs[i] - zs[i - 1]);
    return { back, signSeen, last: zs[zs.length - 1] };
}
// a hall at its start with the autopilot running to its TO GO pad
const hallRun = (page) => qa(page, () => { const q = window.__qa, cp = q.checkpoint(0); q.close(); q.teleport(cp.x, 0, cp.z, Math.PI); q.togoAt(0); q.auto(true); });
try {
    const page = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'recon' + Date.now() });
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); window.__qa.give({ lv: 10 }); });
    await sleep(6000);
    // (the SDK only tries to come back to a room it has been in for a few seconds)
    console.log('--- a short drop in the middle of a stage');
    await sleep(1500);
    const w0 = (await st(page)).wins;
    await hallRun(page);
    await until(page, () => window.__qa.state().stage === 0 && window.__qa.P.b.z < window.__qa.checkpoint(0).z - 25, 20);
    const s0 = await st(page);
    relay.cut(2500);
    const wd = watch(page, 4.5);
    const wDrop = await wd;
    check(wDrop.signSeen, 'the small "Reconnecting…" sign was up while it was down');
    check(!(await errScreen(page)), 'no error screen');
    check(wDrop.back < 2.5, 'the game ran on on this screen: no step back on the way (' + wDrop.back.toFixed(1) + ' studs)');
    const home = await until(page, () => { const s = window.__qa.state(); return s.togos >= 1 && s.stage < 0; }, 40);
    await sleep(2000);
    const s1 = await st(page);
    check(!!home && s1.wins - w0 === toGoWins(0, 0, 0), 'the TO GO pad at the end of the stage paid after the drop: +' + (s1.wins - w0) + ' Wins (it says ' + toGoWins(0, 0, 0) + ')');
    check(s1.snaps === 0, 'the position was kept: nobody was sent back (snaps ' + s1.snaps + ')');
    check(s1.steps > s0.steps + 3, 'steps counted on the server: ' + s0.steps + ' to ' + s1.steps);
    check(!(await sign(page)), 'the sign is gone again');
    await qa(page, () => window.__qa.auto(false));

    console.log('--- the drop comes as a TO GO request is on its way');
    // (the page cuts its own socket the moment it sends the request: the server gets it and pays, its answer is lost)
    await qa(page, () => {
        const n = window.__qa.net, o = n.send.bind(n);
        window.__cut = (type) => { n.send = (t, m) => { o(t, m); if (t === type) { n.send = o; setTimeout(() => n.room.connection.transport.ws.close(), 0); } }; };
        window.__cut('togo');
    });
    const w1 = (await st(page)).wins, tg0 = (await st(page)).togos;
    await qa(page, (n) => { window.__tg0 = n; }, tg0);
    await hallRun(page);
    const home3 = await until(page, () => { const s = window.__qa.state(); return s.togos > window.__tg0 && s.stage < 0 && s.z > 60; }, 45);
    await sleep(3000);
    await qa(page, () => window.__qa.auto(false));
    const s2 = await st(page);
    check(!!home3 && s2.wins - w1 === toGoWins(0, 0, 0) && s2.togos === tg0 + 1, 'paid once and sent home when it was back: +' + (s2.wins - w1) + ' Wins, ' + (s2.togos - tg0) + ' pad (z ' + Math.round(s2.z) + ')');
    check(s2.snaps === 0 && !(await errScreen(page)), 'no snap, no error screen');

    console.log('--- the drop comes as a knock-out is on its way');
    await qa(page, () => { window.__qa.close(); window.__qa.togoAt(-1); const cp = window.__qa.checkpoint(0); window.__qa.teleport(cp.x, 0, cp.z - 90, Math.PI); });
    await sleep(2500);
    await qa(page, () => window.__cut('knock'));
    await qa(page, () => window.__qa.knock(0, 'ball'));
    await sleep(4500);
    const k1 = await st(page);
    check(!k1.knocked && k1.stage === 0 && k1.z > -10000 && k1.snaps === 0, 'back at the stage start on this screen after the drop, no snap (z ' + Math.round(k1.z) + ')');
    await qa(page, () => window.__qa.key('KeyW', true));
    await sleep(3000);
    await qa(page, () => window.__qa.key('KeyW', false));
    await sleep(2500);
    const k2 = await qa(page, () => ({ ...window.__qa.state(), srvZ: window.__qa.net.room.state.players.get(window.__qa.net.room.sessionId).z }));
    check(k2.z < k1.z - 30 && k2.snaps === 0 && Math.abs(k2.srvZ - k2.z) < 25, 'the run on from there is accepted: z ' + Math.round(k2.z) + ' (server ' + Math.round(k2.srvZ) + '), snaps ' + k2.snaps);
    check(await qa(page, () => !window.__qa.pendingKnock || window.__qa.pendingKnock() === null), 'and the knock-out was answered (nothing left to tell again)');

    console.log('--- a long drop, past the 30 s the server keeps your seat');
    await qa(page, () => { window.__qa.give({ lv: 10 }); window.__qa.close(); });
    await sleep(1500);
    const before = await st(page);
    await qa(page, () => { const cp = window.__qa.checkpoint(0); window.__qa.teleport(cp.x, 0, cp.z - 60, Math.PI); });
    await sleep(1500);
    relay.cut(36000);
    await sleep(6000);
    check(await sign(page) && !(await errScreen(page)), 'the sign is up, no error screen, 6 s in');
    await sleep(20000);
    check(!(await errScreen(page)), 'and still none 26 s in: the game runs on');
    const back = await until(page, () => { const s = window.__qa.state(); return s.z > 60 && s.stage < 0; }, 80);
    await sleep(1500);
    const a1 = await st(page);
    check(!!back && !(await errScreen(page)) && !(await sign(page)), 'rejoined by itself, in the Tea House (z ' + Math.round(a1.z) + '), no error screen, no sign');
    check(a1.lv === before.lv && a1.wins >= before.wins && a1.steps >= before.steps, 'with the saved profile: Level ' + a1.lv + ', ' + a1.wins + ' Wins, ' + a1.steps + ' steps (before: ' + before.lv + ', ' + before.wins + ', ' + before.steps + ')');
    const msg = await page.$eval('#toasts', (e) => e.textContent);
    check(/offline/i.test(msg), 'and says so: ' + JSON.stringify(msg.slice(0, 90)));
    await qa(page, () => { window.__qa.tpPost(0); });
    await sleep(900);
    const t0s = (await st(page)).steps;
    await qa(page, () => { window.__qa.P.holdDash = true; });
    await sleep(3500);
    await qa(page, () => { window.__qa.P.holdDash = false; });
    await sleep(1500);
    check((await st(page)).steps > t0s + 6, 'steps count again on the new connection: ' + t0s + ' to ' + (await st(page)).steps);
    // (a dropped socket logs its own errors: they're expected here)
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))].filter((e) => !/WebSocket|Colyseus|reconnect|ECONN|ERR_|rejoin/i.test(e));
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); relay.close(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
