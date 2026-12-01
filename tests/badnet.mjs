// Playing on a very bad connection, in real browsers: every byte goes through a relay (tests/netlib.mjs) that adds 700 ms of round trip
// (350 ms each way) and +-150 ms of jitter, caps the bandwidth at 192 kbps (24 KB/s) each way, and now and then stalls (no data for 1 to 3 s,
// then everything held back at once). Eight headless runners keep the room busy (ten players, so the patches are what a real room's are).
// What must hold: your own movement stays yours (no snap back, ever), steps keep counting and Speed never goes backwards on the screen,
// a door, a TO GO pad and a knock-out all work (the pad pays once), the "Reconnecting…" sign comes up in a stall and goes when it ends,
// other players keep moving smoothly, no console errors.   Run: node tests/badnet.mjs   (ONE_WAY=ms JITTER=ms RATE=bytes/s)
import { startServer, startVite, stopAll, launch, open, qa, sleep, TEST_PORT } from './lib.mjs';
import { makeRelay, runner } from './netlib.mjs';
import { toGoWins } from '../shared/config.js';

const ONE_WAY = Number(process.env.ONE_WAY) || 350, JITTER = Number(process.env.JITTER ?? 150), RATE = Number(process.env.RATE) || 24000, SERVER = TEST_PORT + 100;
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const relay = makeRelay({ port: TEST_PORT, target: SERVER, oneWay: ONE_WAY, jitter: JITTER, rate: RATE });
await startServer(SERVER, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const crowd = [];
const st = (p) => qa(p, () => window.__qa.state());
const sign = (p) => p.$eval('#netSign', (e) => !e.hidden);
// Speed on screen, sampled every frame for a while: how often it went backwards
const watchSpeed = (page, secs) => qa(page, async (s) => {
    const q = window.__qa, out = [], t0 = performance.now();
    await new Promise((res) => { const f = () => { out.push(q.S.powerShown); if (performance.now() - t0 < s * 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    let back = 0, worst = 0;
    for (let i = 1; i < out.length; i++) { const d = out[i] - out[i - 1]; if (d < -1e-6) { back++; worst = Math.min(worst, d); } }
    return { back, worst, last: out[out.length - 1] };
}, secs);
try {
    for (let i = 0; i < 8; i++) crowd.push(await runner('http://localhost:' + SERVER, 'crowd' + i + Date.now(), i % 4 === 3 ? 'tread' : 'run', 'new'));
    const A = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'badA' + Date.now() });
    const B = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'badB' + Date.now() });
    for (const p of [A, B]) await qa(p, () => { window.__qa.noWatch(true); window.__qa.close(); });
    await sleep(6000);
    const rtt = await qa(A, () => window.__qa.net.rtt);
    check(rtt > ONE_WAY * 1.5, 'a long round trip: ' + rtt + ' ms');
    check(await qa(A, () => window.__qa.net.t0 > 1e12), 'the moves are stamped from the join (the compact move works: the server reads a time it can believe)');
    check(!(await sign(A)), 'no "Reconnecting…" sign while the connection is slow but alive');

    console.log('--- steps on a treadmill, with a stall in the middle');
    await qa(A, () => window.__qa.tpPost(0));
    await sleep(900);
    qa(A, () => { window.__qa.P.holdDash = true; });
    const sp = watchSpeed(A, 12);
    await sleep(4000);
    relay.stall(3500);
    let signedUp = false;
    for (let i = 0; i < 30; i++) { signedUp = signedUp || await sign(A); await sleep(150); }
    await sleep(500);
    const spd = await sp;
    await qa(A, () => { window.__qa.P.holdDash = false; window.__qa.key('KeyS', true); });
    await sleep(400);
    await qa(A, () => window.__qa.key('KeyS', false));
    await sleep(5000);
    check(signedUp, 'the "Reconnecting…" sign came up in the stall');
    check(!(await sign(A)), 'and went when it was over');
    check(spd.last > 40, 'sprinting through it: Speed ' + Math.floor(spd.last));
    check(spd.back === 0 || spd.worst > -spd.last * 0.02, "Speed on the screen doesn't go backwards: " + spd.back + ' dips, worst ' + spd.worst.toFixed(2));
    const srv = await qa(A, () => { const q = window.__qa; return { shown: q.S.powerShown, server: q.S.speed, pend: q.S.pendXp }; });
    check(Math.abs(srv.shown - srv.server) < 1 && !srv.pend, 'every step got there: ' + Math.floor(srv.shown) + ' on screen, ' + Math.floor(srv.server) + ' on the server');

    console.log('--- a door, a knock-out, a TO GO pad');
    await qa(A, () => { window.__qa.give({ lv: 12 }); });
    await sleep(2500);
    await qa(A, () => { const q = window.__qa; q.teleport(-12, 0, q.wallZ(1) + 16, Math.PI); });
    await sleep(2000);
    const c0 = (await st(A)).cleared;
    await qa(A, () => window.__qa.key('KeyW', true));
    await sleep(1600);
    await qa(A, () => window.__qa.key('KeyW', false));
    await sleep(3000);
    const g2 = await st(A);
    check(g2.cleared > c0 && (g2.bests[0] || 0) >= 1 && g2.snaps === 0, 'the Stage 1 door counted on the server, no snap (Highest Stage ' + JSON.stringify(g2.bests) + ')');
    await qa(A, () => { const q = window.__qa; q.teleport(0, 0, q.wallZ(0) - 40, Math.PI); });
    await sleep(2500);
    await qa(A, () => window.__qa.knock(0, 'ball'));
    await sleep(2800);
    const k1 = await st(A);
    check(!k1.knocked && k1.stage === 0 && k1.snaps === 0, 'knocked out: back inside Stage 1, no snap (z ' + Math.round(k1.z) + ')');
    await qa(A, () => window.__qa.key('KeyW', true));
    await sleep(2500);
    await qa(A, () => window.__qa.key('KeyW', false));
    await sleep(2500);
    const k2 = await qa(A, () => ({ ...window.__qa.state(), srvZ: window.__qa.net.room.state.players.get(window.__qa.net.room.sessionId).z }));
    check(k2.z < k1.z - 20 && k2.snaps === 0 && Math.abs(k2.srvZ - k2.z) < 25, 'the run on from there is accepted: z ' + Math.round(k2.z) + ' (server ' + Math.round(k2.srvZ) + ')');
    // the pad, with the connection stalled while the request is on its way: it pays once
    await qa(A, () => { const q = window.__qa; const cp = q.checkpoint(0); q.teleport(cp.x, 0, cp.z, Math.PI); q.togoAt(0); });
    await sleep(2500);
    const w0 = (await st(A)).wins, tg0 = (await st(A)).togos;
    await qa(A, () => { window.__tgOk = 0; window.__qa.net.room.onMessage('togook', () => { window.__tgOk++; }); });
    await qa(A, () => window.__qa.auto(true));
    await A.waitForFunction(() => { const q = window.__qa; return q.state().stage === 0 && q.P.b.z < q.wallZ(1) + 50; }, { timeout: 40000 }).catch(() => {});
    relay.stall(3000);
    const home = await A.waitForFunction(() => { const s = window.__qa.state(); return s.togos >= 1 && s.stage < 0; }, { timeout: 40000 }).then(() => true, () => false);
    await qa(A, () => { window.__qa.auto(false); window.__qa.togoAt(-1); });
    await sleep(4000);
    const t1 = await st(A);
    check(home && t1.wins - w0 === toGoWins(0, 0, 0) && t1.togos - tg0 === 1 && t1.snaps === 0, 'the TO GO pad paid once: +' + (t1.wins - w0) + ' Wins (it says ' + toGoWins(0, 0, 0) + '), home (z ' + Math.round(t1.z) + '), snaps ' + t1.snaps + ', pads ' + (t1.togos - tg0) + ', answers ' + await qa(A, () => window.__tgOk));

    console.log('--- up the halls through stalls and jitter');
    await qa(A, () => { const q = window.__qa; q.give({ lv: 14, best: 3, rebirths: 5 }); q.close(); });
    await sleep(2500);
    await qa(A, () => { const q = window.__qa; const cp = q.checkpoint(0); q.teleport(cp.x, 0, cp.z, Math.PI); q.togoAt(-1); q.auto(true); });
    let stalls = 0;
    const up = await (async () => {
        const t0 = Date.now();
        while (Date.now() - t0 < 100000) {
            if (((await st(A)).bests[0] || 0) >= 4) return true;
            if (stalls < 3 && Date.now() - t0 > 8000 * (stalls + 1)) { stalls++; relay.stall(1000 + stalls * 900, stalls === 2 ? 'up' : stalls === 3 ? 'down' : undefined); }
            await sleep(500);
        }
        return false;
    })();
    await qa(A, () => window.__qa.auto(false));
    await sleep(3000);
    const u1 = await st(A);
    check(up && u1.snaps === 0, 'four stages on the autopilot through ' + stalls + ' stalls: Highest Stage ' + JSON.stringify(u1.bests) + ', snaps ' + u1.snaps + ', knock-outs ' + u1.deaths);
    check(!(await sign(A)), 'the sign is gone again');

    console.log('--- others, from the other side');
    await qa(B, () => { const q = window.__qa; q.close(); q.teleport(0, 0, 100, Math.PI); q.look(0, 0.2, 20); });
    await sleep(2500);
    const smooth = await qa(B, async () => {
        const q = window.__qa, room = q.net.room;
        const ids = [...room.state.players.keys()].filter((k) => { const p = room.state.players.get(k); return k !== room.sessionId && p.anim === 1 && Math.hypot(p.x - q.P.b.x, p.z - q.P.b.z) < 100; });
        if (!ids.length) return { none: true };
        const id = ids[0], r = q.remotes().get(id), out = []; let last2 = null; const t0 = performance.now();
        if (!r) return { none: true };
        await new Promise((res) => { let tl = performance.now(); const f = (n) => { const dt = (n - tl) / 1000; tl = n; if (r.x !== undefined) { if (last2) out.push({ d: Math.hypot(r.x - last2.x, r.z - last2.z), dt }); last2 = { x: r.x, z: r.z }; } if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        const walk = out.filter((o) => o.d < 25), secs = walk.reduce((a, o) => a + o.dt, 0), dist = walk.reduce((a, o) => a + o.d, 0);
        const pop = Math.max(...walk.map((o) => o.d - 30 * o.dt)), longest = Math.max(...out.map((o) => o.dt));
        return { frames: walk.length, speed: dist / secs, pop, longest, delay: r.track.delay };
    });
    check(!smooth.none && smooth.speed > 3 && smooth.pop < 2, 'a runner seen over this connection moves smoothly: ' + (smooth.speed !== undefined ? smooth.speed.toFixed(1) + ' studs/s, biggest extra step in a frame ' + smooth.pop.toFixed(2) + ', longest frame ' + Math.round(smooth.longest * 1000) + ' ms, drawn ' + Math.round(smooth.delay) + ' ms in the past' : 'nobody in view'));
    const bytes = relay.totals();
    console.log('      (through the relay, all of it: ' + Math.round(bytes.down / 1024) + ' KB down, ' + Math.round(bytes.up / 1024) + ' KB up)');
    const errs = [...A.errors, ...B.errors, ...(await qa(A, () => window.__qa.errors())), ...(await qa(B, () => window.__qa.errors()))];
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { for (const c of crowd) c.leave(); await browser.close(); stopAll(); relay.close(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
