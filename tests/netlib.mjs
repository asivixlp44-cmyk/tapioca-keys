// A bad network in a box, for the tests: a TCP relay between a client and the game server that can add latency and jitter (a chunk
// never overtakes the one before it, as in a real connection), cap the bandwidth, stall (no data either way for a while, then
// everything held back arrives at once), cut every connection, and refuse new ones; it counts the bytes each way per connection.
// And a headless runner (a player that runs round the Tea House, or stands on a treadmill, sending what the game's client sends).
import net from 'node:net';
import { Client } from '@colyseus/sdk';
import { W, postSpot } from '../shared/world.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// o: { port (listen), target (the server's port), oneWay (ms), jitter (ms), rate (bytes a second each way, 0: no cap) }
export function makeRelay(o) {
    const R = { oneWay: o.oneWay || 0, jitter: o.jitter || 0, rate: o.rate || 0, conns: [], blockedUntil: 0, stallUntil: { up: 0, down: 0 }, closed: false };
    const server = net.createServer((a) => {
        if (Date.now() < R.blockedUntil) { a.destroy(); return; }
        const b = net.connect(o.target, '127.0.0.1');
        const c = { a, b, bytes: { up: 0, down: 0 }, q: { up: [], down: [] }, free: { up: 0, down: 0 }, last: { up: 0, down: 0 }, timer: { up: null, down: null }, at: Date.now() };
        R.conns.push(c);
        const pump = (dir, to) => {
            clearTimeout(c.timer[dir]);
            const q = c.q[dir];
            while (q.length) {
                const e = q[0], now = Date.now();
                if (e.t > now || R.stallUntil[dir] > now) break;
                q.shift();
                if (!to.destroyed) to.write(e.d);
            }
            if (q.length) c.timer[dir] = setTimeout(() => pump(dir, to), Math.max(2, Math.max(q[0].t, R.stallUntil[dir]) - Date.now()));
        };
        const pipe = (from, to, dir) => {
            from.on('data', (d) => {
                const now = Date.now(), ser = R.rate ? d.length / R.rate * 1000 : 0;
                c.bytes[dir] += d.length;
                const depart = Math.max(now, c.free[dir], R.stallUntil[dir]) + ser;
                c.free[dir] = depart;
                const t = Math.max(c.last[dir], depart + R.oneWay + (Math.random() * 2 - 1) * R.jitter);
                c.last[dir] = t;
                c.q[dir].push({ t, d, ser });
                pump(dir, to);
            });
            const end = () => { setTimeout(() => { if (!to.destroyed) to.destroy(); }, 20 + R.oneWay); };
            from.on('close', end); from.on('error', () => {});
        };
        pipe(a, b, 'up'); pipe(b, a, 'down');
        c.pump = (dir) => pump(dir, dir === 'up' ? b : a);
    }).listen(o.port);
    R.server = server;
    // nothing moves for ms (dir: 'up', 'down' or both): what is held back arrives at once, at the cap's pace, when it's over
    R.stall = (ms, dir) => {
        const until = Date.now() + ms;
        for (const d of dir ? [dir] : ['up', 'down']) {
            R.stallUntil[d] = until;
            for (const c of R.conns) { let cur = until; for (const e of c.q[d]) { e.t = Math.max(e.t, cur); cur = e.t + e.ser; } c.free[d] = Math.max(c.free[d], until); c.last[d] = Math.max(c.last[d], cur); c.pump(d); }
        }
    };
    // every connection cut (the browser sees its sockets close); for ms no new one is let through
    R.cut = (blockMs) => { R.blockedUntil = Date.now() + (blockMs || 0); for (const c of R.conns) { c.a.destroy(); c.b.destroy(); } R.conns.length = 0; };
    R.totals = () => R.conns.reduce((s, c) => ({ up: s.up + c.bytes.up, down: s.down + c.bytes.down }), { up: 0, down: 0 });
    R.close = () => { R.closed = true; server.close(); for (const c of R.conns) { c.a.destroy(); c.b.destroy(); } };
    return R;
}

// A player without a screen: it runs round the Tea House ('run': a move every 66 ms as the game sends it today, or 100 ms and the
// compact message with mode 'new'), stands on a treadmill ('tread'), or stands about ('idle'), and takes its steps.
export async function runner(url, name, behavior, mode, extra) {
    const c = new Client(url);
    const room = await c.joinOrCreate('run', { uid: 'net_' + name, name, ...(extra || {}) });
    const me = { room, name, snaps: 0, t0: 0, stop: false, x: W.spawn.x, z: W.spawn.z, steps: 0 };
    room.onMessage('hello', (m) => { if (m.join) me.t0 = m.now; });
    room.onMessage('snap', (m) => { me.snaps++; me.x = m.x; me.z = m.z; });
    for (const t of ['pong', 'profile', 'lite', 'boards', 'sq', 'toast', 'warped', 'togook', 'doorok', 'levelup', 'questdone', 'reward', 'taskdone']) room.onMessage(t, () => {});
    await sleep(300);
    const st = room.state.players.get(room.sessionId);
    if (st) { me.x = st.x; me.z = st.z; }
    let vx = 0, vz = 0, a = 0, post;
    const spot = postSpot(0);
    if (behavior === 'tread') { me.x = spot.x; me.z = spot.z + 1; a = 3; post = 0; }
    const dtMove = mode === 'old' ? 66 : 100;
    let lastMove = 0, lastKey = '', lastStep = 0, lastPing = 0, ry = 0, dir = Math.random() * 6.28;
    const t = setInterval(() => {
        if (me.stop) return;
        const now = Date.now();
        if (behavior === 'run') {
            if (Math.random() < 0.02) dir = Math.random() * 6.28;
            vx = Math.sin(dir) * 14; vz = Math.cos(dir) * 14;
            me.x += vx * 0.033; me.z += vz * 0.033;
            if (me.x < -60 || me.x > 60) { dir = -dir; me.x = Math.max(-60, Math.min(60, me.x)); }
            if (me.z < 55 || me.z > 120) { dir = Math.PI - dir; me.z = Math.max(55, Math.min(120, me.z)); }
            ry = dir; a = 1;
        }
        const hb = behavior === 'run' ? dtMove : (mode === 'old' ? 500 : 1000);
        const key = me.x.toFixed(2) + me.z.toFixed(2) + ry.toFixed(3) + a;
        if (now - lastMove >= dtMove && (key !== lastKey || now - lastMove >= hb)) {
            lastMove = now; lastKey = key;
            if (mode === 'old') room.send('move', { x: +me.x.toFixed(2), y: 0, z: +me.z.toFixed(2), ry: +ry.toFixed(3), a, v: behavior === 'run' ? 14 : 0, ts: now, ...(post !== undefined ? { post } : {}) });
            else room.send('mv', [Math.round(me.x * 100), 0, Math.round(me.z * 100), Math.round(ry * 1000), a, behavior === 'run' ? 14 : 0, Math.max(0, now - me.t0), ...(post !== undefined ? [post] : [])]);
        }
        if (behavior !== 'idle' && now - lastStep >= 120) { lastStep = now; if (behavior === 'tread' || Math.random() < 0.5) { room.send('step', { n: 1, post: post ?? -1, s: ++me.steps }); } }
        if (now - lastPing >= 3000) { lastPing = now; room.send('ping', { c: now }); }
    }, 33);
    me.leave = () => { clearInterval(t); try { room.leave(); } catch (e) { /* gone */ } };
    return me;
}
