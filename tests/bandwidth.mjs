// What a connection costs: bytes a second down and up per client, in a room of 16 (they are all through a counting relay: the game's
// own frames, no TLS, no TCP or IP headers: add about a quarter for those). Two rooms: everyone running about the Tea House (the worst
// case), and a mix (a third running, a third on treadmills, a third standing about). MODE=old sends what the game's client sent
// before this was tightened (a move every 66 ms as plain numbers), MODE=new what it sends now (the compact move, 100 ms).
//   node tests/bandwidth.mjs [16]      (MODE=old|new, SECS=20)
import { startServer, stopAll, TEST_PORT } from './lib.mjs';
import { makeRelay, runner, sleep } from './netlib.mjs';

const N = +(process.argv[2] || 16), MODE = process.env.MODE || 'new', SECS = +(process.env.SECS || 20), SERVER = TEST_PORT + 100;
const out = {};
await startServer(SERVER, { NO_BOTS: '1' });
async function room(label, mix) {
    const relay = makeRelay({ port: TEST_PORT, target: SERVER });
    const runners = [];
    for (let i = 0; i < N; i++) runners.push(await runner('http://localhost:' + TEST_PORT, label + i, mix(i), MODE));
    await sleep(3000);
    // (the N game sockets: the biggest ones; a matchmaking request is a connection of its own, and small)
    const mine = relay.conns.slice().sort((p, q) => q.bytes.down - p.bytes.down).slice(0, N);
    const a = mine.map((c) => ({ up: c.bytes.up, down: c.bytes.down }));
    const t0 = Date.now();
    await sleep(SECS * 1000);
    const secs = (Date.now() - t0) / 1000;
    const b = mine.map((c) => ({ up: c.bytes.up, down: c.bytes.down }));
    const n = a.length;
    let up = 0, down = 0;
    for (let i = 0; i < n; i++) { up += b[i].up - a[i].up; down += b[i].down - a[i].down; }
    out[label] = { clients: n, downBps: Math.round(down / n / secs), upBps: Math.round(up / n / secs), snaps: runners.reduce((s, r) => s + r.snaps, 0) };
    console.log(`${MODE}: ${label} (${n} of ${N} clients, ${secs.toFixed(0)} s): ${(out[label].downBps / 1024).toFixed(1)} KB/s down, ${(out[label].upBps / 1024).toFixed(2)} KB/s up per client (${Math.round(out[label].downBps * 8 / 1000)} kbps down, ${Math.round(out[label].upBps * 8 / 1000)} kbps up), snaps ${out[label].snaps}`);
    for (const r of runners) r.leave();
    await sleep(800);
    relay.close();
}
try {
    await room('everyone running', () => 'run');
    await room('a mix (run, treadmill, idle)', (i) => ['run', 'tread', 'idle'][i % 3]);
} catch (e) { console.error(e); } finally { stopAll(); }
console.log(JSON.stringify(out));
process.exit(0);
