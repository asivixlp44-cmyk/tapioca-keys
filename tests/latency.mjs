// Far from the server: everything through a relay that adds 200 ms each way, give or take 70 ms of jitter on every chunk (a 400 ms round
// trip that wobbles), two real browser players. Running: Speed never jumps back and no step is lost; a door passed on your screen is
// counted on the server; a knock-out (judged on your screen, told to the server) puts you at the stage's start on both with no snap and
// the run on from there is accepted; a TO GO pad pays and sends you home; a run up the stages on the autopilot is never snapped back.
// Others move smoothly on the server's clock. Run: node tests/latency.mjs   (ONE_WAY=ms, JITTER=ms)
import net from 'node:net';
import { startServer, startVite, stopAll, launch, open, qa, sleep, TEST_PORT } from './lib.mjs';
import { toGoWins } from '../shared/config.js';

const ONE_WAY = Number(process.env.ONE_WAY) || 200, JITTER = Number(process.env.JITTER ?? 70), SERVER = TEST_PORT + 100;
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
// the relay: TEST_PORT (where the dev client looks) to the server on SERVER (a port of its own, clear of the other suites'), every chunk held back ONE_WAY ms plus up to JITTER
// (in order, as a connection keeps them: a chunk never overtakes the one before it)
const relay = net.createServer((a) => {
    const b = net.connect(SERVER, '127.0.0.1');
    const pipe = (from, to) => {
        let last = 0;
        const at = () => { last = Math.max(last, Date.now() + ONE_WAY + (Math.random() * 2 - 1) * JITTER); return last; };
        from.on('data', (d) => { setTimeout(() => { if (!to.destroyed) to.write(d); }, at() - Date.now()); });
        from.on('close', () => setTimeout(() => to.destroy(), at() - Date.now()));
        from.on('error', () => {});
    };
    pipe(a, b); pipe(b, a);
}).listen(TEST_PORT);

await startServer(SERVER, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const A = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'latA' + Date.now() });
    const B = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'low', uid: 'latB' + Date.now() });
    for (const p of [A, B]) await qa(p, () => { window.__qa.noWatch(true); window.__qa.close(); });
    await sleep(5000);
    const rtt = await qa(A, () => window.__qa.net.rtt);
    check(rtt > ONE_WAY * 1.4 && rtt < ONE_WAY * 3, 'the round trip measured: ' + rtt + ' ms');
    // sprinting on a treadmill with a long way to the server: Speed never goes backwards, and every step gets there
    await qa(A, () => { window.__qa.tpPost(0); });
    await sleep(900);
    const sp = await qa(A, async () => {
        const q = window.__qa, out = [], t0 = performance.now();
        q.P.holdDash = true;
        await new Promise((res) => { const f = () => { out.push(q.S.powerShown); if (performance.now() - t0 < 10000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        q.P.holdDash = false;
        let back = 0, worst = 0;
        for (let i = 1; i < out.length; i++) { const d = out[i] - out[i - 1]; if (d < -1e-6) { back++; worst = Math.min(worst, d); } }
        return { back, worst, last: out[out.length - 1] };
    });
    check(sp.last > 40, 'sprinting over a round trip that long: Speed ' + Math.floor(sp.last));
    check(sp.back === 0 || sp.worst > -sp.last * 0.05, 'Speed doesn\'t jump back: ' + sp.back + ' dips, worst ' + sp.worst.toFixed(2));
    // off the belt (it would keep running by itself), then everything sent has had its answer
    await qa(A, () => window.__qa.key('KeyS', true));
    await sleep(400);
    await qa(A, () => window.__qa.key('KeyS', false));
    await sleep(2200);
    const srv = await qa(A, () => { const q = window.__qa; return { shown: q.S.powerShown, server: q.S.speed, pend: q.S.pendXp }; });
    check(Math.abs(srv.shown - srv.server) < 1 && !srv.pend, 'every step got there: ' + Math.floor(srv.shown) + ' on screen, ' + Math.floor(srv.server) + ' on the server');
    // stage 1's end door: straight through it, the server (a moment behind) counts it, no snap
    await qa(A, () => { window.__qa.give({ lv: 10 }); });
    await sleep(1000);
    await qa(A, () => { const q = window.__qa; q.teleport(-12, 0, q.wallZ(1) + 16, Math.PI); });
    await sleep(1200);
    const c0 = (await qa(A, () => window.__qa.state())).cleared;
    await qa(A, () => window.__qa.key('KeyW', true));
    await sleep(1500);
    await qa(A, () => window.__qa.key('KeyW', false));
    await sleep(1800);
    const g2 = await qa(A, () => ({ ...window.__qa.state(), arch: window.__qa.wallZ(1) }));
    check(g2.z < g2.arch - 3 && g2.snaps === 0, 'through the Stage 1 door: no snap (z ' + g2.z + ', the door ' + g2.arch + ')');
    check(g2.cleared > c0 && (g2.bests[0] || 0) >= 1, 'the server saw it too and counted the door (Highest Stage ' + JSON.stringify(g2.bests) + ')');
    // a pearl has you: the beat on your screen, back at the stage's start on both, nothing snapped, the run on from there accepted
    await qa(A, () => { const q = window.__qa; q.teleport(0, 0, q.wallZ(0) - 40, Math.PI); });
    await sleep(1500);
    const kA = await qa(A, () => ({ ...window.__qa.state(), cp: window.__qa.checkpoint(0) }));
    await qa(A, () => window.__qa.knock(0, 'ball'));
    await sleep(1800);
    const k1 = await qa(A, () => window.__qa.state());
    check(!k1.knocked && Math.abs(k1.z - kA.cp.z) < 3 && k1.stage === 0 && k1.snaps === 0, 'knocked out: back just inside Stage 1 on your screen, no snap (z ' + Math.round(k1.z) + ', snaps ' + k1.snaps + ')');
    await qa(A, () => window.__qa.key('KeyW', true));
    await sleep(2500);
    await qa(A, () => window.__qa.key('KeyW', false));
    await sleep(1500);
    const k2 = await qa(A, () => ({ ...window.__qa.state(), srvZ: window.__qa.net.room.state.players.get(window.__qa.net.room.sessionId).z }));
    check(k2.z < k1.z - 20 && k2.snaps === 0 && Math.abs(k2.srvZ - k2.z) < 12, 'and the run on from there is accepted: z ' + Math.round(k2.z) + ' (server ' + Math.round(k2.srvZ) + '), snaps ' + k2.snaps);
    check(k2.deaths >= k1.deaths && k2.deaths >= 1, 'Times Caught counted: ' + k2.deaths);
    // a TO GO pad over the long round trip: it pays, and you are home
    await qa(A, () => { const q = window.__qa; const cp = q.checkpoint(0); q.teleport(cp.x, 0, cp.z, Math.PI); q.togoAt(0); });
    await sleep(1500);
    const w0 = (await qa(A, () => window.__qa.state())).wins;
    await qa(A, () => window.__qa.auto(true));
    const home = await A.waitForFunction(() => { const s = window.__qa.state(); return s.togos >= 1 && s.stage < 0; }, { timeout: 40000 }).then(() => true, () => false);
    await qa(A, () => { window.__qa.auto(false); window.__qa.togoAt(-1); });
    await sleep(1800);
    const t1 = await qa(A, () => window.__qa.state());
    check(home && t1.wins - w0 >= toGoWins(0, 0, 0) && t1.snaps === 0, 'the TO GO pad: +' + (t1.wins - w0) + ' Wins (it says ' + toGoWins(0, 0, 0) + '), home in the Tea House (z ' + Math.round(t1.z) + '), snaps ' + t1.snaps);
    // up the stages on the autopilot with the wobble: never snapped back
    await qa(A, () => { const q = window.__qa; q.give({ lv: 12, best: 3, rebirths: 5 }); q.close(); });
    await sleep(1200);
    await qa(A, () => { const q = window.__qa; const cp = q.checkpoint(0); q.teleport(cp.x, 0, cp.z, Math.PI); q.togoAt(-1); q.auto(true); });
    const up = await A.waitForFunction(() => (window.__qa.state().bests[0] || 0) >= 4, { timeout: 90000 }).then(() => true, () => false);
    await qa(A, () => window.__qa.auto(false));
    const u1 = await qa(A, () => window.__qa.state());
    check(up && u1.snaps === 0, 'four stages on the autopilot over the wobble: Highest Stage ' + JSON.stringify(u1.bests) + ', snaps ' + u1.snaps + ', knock-outs ' + u1.deaths);
    await qa(A, () => window.__qa.send('warp', { to: 'spawn' }));
    const wh = await A.waitForFunction(() => window.__qa.state().z > 60, { timeout: 8000 }).then(() => true, () => false);
    check(wh, 'a warp to the Tea House over the wobble: home (z ' + Math.round((await qa(A, () => window.__qa.state())).z) + ')');
    await sleep(1500);
    // others, smooth
    // (a bot on its feet, not standing on a treadmill: a few windows till one is seen moving; watched from the east side looking west
    // across the way to the course's mouth, where the bots come by on every round they make. Not from in their way: a rival right up
    // against the camera isn't drawn, and its place isn't kept while it's hidden)
    await qa(B, () => { const q = window.__qa; q.close(); q.teleport(40, 0, 70, Math.PI / 2); q.look(Math.PI / 2, 0.2, 20); });
    await sleep(900);
    // (it goes to stand behind a bot on its feet, wherever one is)
    for (let i = 0; i < 20; i++) {
        const bt = await qa(B, () => { const room = window.__qa.net.room; let best = null; room.state.players.forEach((p) => { if (p.bot && (!best || (p.anim === 1 && best.anim !== 1))) best = { x: p.x, z: p.z, anim: p.anim }; }); return best; });
        if (bt && bt.anim === 1) { await qa(B, (b) => { const q = window.__qa; q.teleport(Math.max(-20, Math.min(20, b.x)), 0, Math.min(112, b.z + 40), Math.PI); q.look(0, 0.2, 20); }, bt); break; }
        await sleep(700);
    }
    await sleep(700);
    const smooth = await qa(B, async () => {
        const q = window.__qa, room = q.net.room;
        let res1 = null;
        // (one in view: players further off than the client draws, 150 studs on Low, aren't moved on screen at all)
        for (let w = 0; w < 24; w++) {
            const all = [...room.state.players.keys()].filter((k) => room.state.players.get(k).bot);
            if (!all.length) return res1 || { none: true, players: room.state.players.size };
            const ids = all.filter((k) => { const p = room.state.players.get(k); return Math.hypot(p.x - q.P.b.x, p.z - q.P.b.z) < 110; });
            if (!ids.length) { await new Promise((res) => setTimeout(res, 700)); continue; }
            const id = ids.find((k) => room.state.players.get(k).anim === 1) || ids[0];
            const r = q.remotes().get(id), out = []; let last2 = null; const t0 = performance.now();
            if (!r) { await new Promise((res) => setTimeout(res, 500)); continue; }
            await new Promise((res) => { let tl = performance.now(); const f = (n) => { const dt = (n - tl) / 1000; tl = n; if (r.x !== undefined) { if (last2) out.push({ d: Math.hypot(r.x - last2.x, r.z - last2.z), dt }); last2 = { x: r.x, z: r.z }; } if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
            const walk = out.filter((o) => o.d < 25), step = walk.map((o) => o.d).sort((a, b) => a - b), secs = walk.reduce((a, o) => a + o.dt, 0), dist = walk.reduce((a, o) => a + o.d, 0);
            const top = Math.max(30, room.state.players.get(id) ? room.state.players.get(id).spd * 1.2 : 30);
            const pop = Math.max(...walk.map((o) => o.d - top * o.dt)), longest = Math.max(...out.map((o) => o.dt));
            res1 = { frames: walk.length, speed: dist / secs, p99: step[Math.floor(step.length * 0.99)], max: step[step.length - 1], pop, longest, delay: r.track.delay, respawns: out.length - walk.length };
            if (res1.speed > 3) break;
        }
        return res1;
    });
    if (smooth && smooth.none) console.log('      (no bot in the room: ' + smooth.players + ' players)');
    check(smooth && !smooth.none && smooth.speed > 3 && smooth.pop < 1.5, 'a bot seen from far away moves smoothly: ' + (smooth && smooth.speed !== undefined ? smooth.speed.toFixed(1) + ' studs/s, a frame\'s step p99 ' + smooth.p99.toFixed(2) + ', most ' + smooth.max.toFixed(2) + ' (longest frame ' + Math.round(smooth.longest * 1000) + ' ms), drawn ' + Math.round(smooth.delay) + ' ms in the past' + (smooth.respawns ? ', ' + smooth.respawns + ' respawn' : '') : 'no bot'));
    // the other player sees the first one, where the server says
    const seen = await qa(B, () => { const q = window.__qa, room = q.net.room; let other = null; room.state.players.forEach((p, id) => { if (id !== room.sessionId && !p.bot) other = id; }); if (!other) return null; return { z: room.state.players.get(other).z }; });
    check(seen && seen.z > 40, 'the other player is seen at the Tea House by the server: z ' + (seen && Math.round(seen.z)));
    const sA = await qa(A, () => window.__qa.state()), sB = await qa(B, () => window.__qa.state());
    check(sA.snaps === 0 && sB.snaps === 0, 'nobody snapped back all the way: ' + sA.snaps + ', ' + sB.snaps);
    const errs = [...A.errors, ...B.errors, ...(await qa(A, () => window.__qa.errors())), ...(await qa(B, () => window.__qa.errors()))];
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); relay.close(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
