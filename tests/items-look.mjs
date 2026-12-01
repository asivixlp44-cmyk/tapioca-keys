// Looks at the haunted items floating round their owner (client/src/pals.js): your character carrying a few of them in the Foyer and in a hall, then
// every item laid out in front of the camera (window.__pals.showcase: a QA hook in pals.js), a close-up of each row, the draw calls for a full
// server's worth of items, and the music's state (window.__qa.audio()). Run: TEST_PORT=3278 VITE_PORT=5799 OUT_DIR=<dir> node tests/items-look.mjs (W, H, Q)
import { startServer, startVite, stopAll, launch, open, shot, sleep, TEST_PORT } from './lib.mjs';
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5803/', { w: +(process.env.W || 1280), h: +(process.env.H || 720), q: process.env.Q || 'medium', uid: 'items' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const log = async (name, extra) => { const f = await shot(page, name); const d = await ev(() => window.__qa.diag()); console.log(name, JSON.stringify({ ...d, ...(extra || {}) })); return f; };
await sleep(800);
const spawn = await ev(() => window.__qa.state());
await ev(() => { const q = window.__qa; q.close(); q.give({ speed: 1e12, ups: { den: 3 } }); });
await sleep(400);
// every item, then the six we carry
await ev(() => window.__qa.send('qa', { allPals: true }));
await sleep(400);
const carry = async (ids) => {
    await ev(() => window.__qa.send('teamBest'));
    await sleep(300);
    const cur = await ev(() => { const s = window.__qa.S; return [...(s.team || [])]; });
    for (const id of cur) { await ev((i) => window.__qa.send('team', { id: i, on: false }), id); await sleep(60); }
    for (const id of ids) { await ev((i) => window.__qa.send('team', { id: i }), id); await sleep(60); }
    await sleep(500);
    return ev(() => [...window.__qa.S.team]);
};
const SHEETS_ONLY = !!process.env.SHEETS_ONLY;
if (!SHEETS_ONLY) {
await ev(() => window.__qa.close());
console.log('team', JSON.stringify(await carry(['milktea', 'cat', 'popping', 'galaxy', 'pcrown', 'wish'])));
await sleep(600);
// the Foyer: standing, close up, then running
await ev((sx, sz) => { const q = window.__qa; q.close(); q.teleport(sx, 0, sz, Math.PI); q.look(0, 0.22, 20); }, spawn.x, spawn.z);
await sleep(1500);
await log('a0_foyer_default_camera');
await ev(() => { window.__qa.look(0, 0.22, 9); });
await sleep(600);
await log('a_foyer_stand', { pals: await ev(() => window.__pals.stats()) });
await ev(() => { window.__qa.look(2.4, 0.18, 8); });
await sleep(800);
await log('a2_foyer_front');
await ev(() => { window.__qa.look(0.9, 0.3, 8); });
await sleep(500);
await log('a3_foyer_side');
await ev(() => { window.__qa.look(0, 0.2, 9); window.__qa.key('KeyW', true); });
await sleep(1100);
await log('a4_foyer_run');
await ev(() => window.__qa.key('KeyW', false));
// a hall (the first gate's hall)
console.log('team', JSON.stringify(await carry(['straw', 'berry', 'cupcake', 'onigiri', 'rainbow', 'moon'])));
await ev(() => { const q = window.__qa; q.close(); q.teleport(0, 0, q.checkpoint(1).z + 36, Math.PI); q.look(0, 0.18, 20); });
await sleep(1600);
await log('b0_hall_default_camera');
await ev(() => { window.__qa.look(0, 0.18, 9); });
await sleep(500);
await log('b_hall_stand', { pals: await ev(() => window.__pals.stats()) });
await ev(() => { window.__qa.look(2.6, 0.15, 8); });
await sleep(700);
await log('b2_hall_front');
}
// the whole collection, in front of the camera in the open Foyer (no player in the way): four rows of eight, then a close-up of each row
console.log('team', JSON.stringify(await carry([])));
await ev((sx, sz) => { const q = window.__qa; q.close(); q.hud(false); q.teleport(sx, 0, sz, Math.PI); q.look(0, 0.0, 0.5); }, spawn.x, spawn.z);
await sleep(600);
await ev(() => window.__pals.showcase({ cols: 8, gap: 3.0, dist: 15, backdrop: 0x1a1428 }));
await sleep(900);
await log('c_all_items');
const ids = await ev(() => window.__pals.ids);
for (let r = 0; r < 4; r++) {
    await ev((list) => window.__pals.showcase({ ids: list, cols: 4, gap: 4.6, dist: 9, backdrop: 0x1a1428 }), ids.slice(r * 8, r * 8 + 8));
    await sleep(700);
    await log('d_row' + r);
}
// one item at a time, big, from the front and from behind (every shape's plainest and richest item): a contact sheet
const shapes = await ev(() => window.__pals.shapes);
const first = {}, last = {};
const info = await ev(() => window.__pals.info);
for (const id of ids) { const sh = info[id].shape; if (!first[sh]) first[sh] = id; last[sh] = id; }
for (let i = 0; i < shapes.length; i += 6) {
    const list = [];
    for (const sh of shapes.slice(i, i + 6)) list.push(first[sh]);
    for (const sh of shapes.slice(i, i + 6)) list.push(last[sh]);
    await ev((l) => window.__pals.showcase({ ids: l, cols: 6, gap: 3.5, dist: 9.5, yaw: 0.5, backdrop: 0x1a1428 }), list);
    await sleep(600);
    await log('f_shapes' + (i / 6));
}
// a few big, from the front and from behind
for (const [name, list] of [['g_close_a', ['pearl', 'mochi', 'taiyaki', 'teapot', 'crystal', 'gpearl']], ['g_close_b', ['lychee', 'macaron', 'dango', 'cone', 'sakura', 'cloud']]]) {
    await ev((l) => window.__pals.showcase({ ids: l, cols: 3, gap: 4.2, dist: 7.5, yaw: 0.3, backdrop: 0x1a1428 }), list);
    await sleep(600);
    await log(name);
}
await ev(() => window.__pals.showcase(false));
// draw calls for a full server: 16 players with 6 each, from everything there is
const base = await ev(() => window.__qa.diag().calls);
const many = [];
for (let i = 0; i < 96; i++) many.push(ids[(i * 7) % ids.length]);
await ev((list) => window.__pals.showcase({ ids: list, cols: 12, gap: 3, dist: 40 }), many);
await sleep(700);
const withAll = await ev(() => ({ d: window.__qa.diag(), p: window.__pals.stats() }));
console.log('draw calls', JSON.stringify({ without: base, with96items: withAll.d.calls, addedByItems: withAll.d.calls - base, stats: withAll.p, tris: withAll.d.tris }));
await log('e_96_items');
await ev(() => window.__pals.showcase(false));
// the music and the sounds: the Foyer's lullaby, then the course (the wind comes in, the song changes at the next bar), the peak level of the
// master meter over a few seconds in each, then every effect and ASMR sound asked for once (one that makes no voice is silent: a name missing)
const peakOver = (secs) => ev(async (sec) => { let m = 0; const t0 = performance.now(); while (performance.now() - t0 < sec * 1000) { m = Math.max(m, window.__qa.audio().peak); await new Promise((r) => setTimeout(r, 30)); } return m; }, secs);
const snap = async () => { const d = await ev(() => window.__qa.audio()); return { song: d.song, player: d.player, state: d.state, intensity: d.intensity, ambient: d.ambient, fk: d.fk, voices: d.voices }; };
await ev((sx, sz) => { const q = window.__qa; q.close(); q.hud(true); q.teleport(sx, 0, sz, Math.PI); q.look(0, 0.2, 20); }, spawn.x, spawn.z);
await sleep(6000);
console.log('music foyer', JSON.stringify(await snap()), 'peak', await peakOver(4));
await ev(() => { const q = window.__qa; q.teleport(0, 0, q.checkpoint(1).z + 36, Math.PI); });
await sleep(9000);
console.log('music course', JSON.stringify(await snap()), 'peak', await peakOver(4));
const loopStats = await ev(() => window.__qa.audio().loopStats);
console.log('loops', JSON.stringify(loopStats.map((l) => ({ song: l.song, k: l.k, secs: l.secs, wall: l.wall, render: l.render, rms: l.rms, peak: l.peak }))), 'total ms', loopStats.reduce((t, l) => t + l.wall, 0));
const silent = await ev(async () => {
    const A = await import('/src/audio.js'), out = { fx: [], asmr: [], peaks: {} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const names = ['click', 'whoosh', 'reward', 'equip', 'denied', 'win', 'task', 'go', 'found', 'close', 'caught', 'zap', 'trophy', 'tick', 'tick3', 'shake', 'revive', 'respawn', 'rankup', 'queue', 'open', 'lucky', 'levelup', 'gem', 'crack', 'buy'];
    for (const n of names) { const v0 = A.audioDebug().voices.fx; A.sfx(n); const v = A.audioDebug().voices.fx; if (v <= v0) out.fx.push(n); let m = 0; for (let i = 0; i < 12; i++) { m = Math.max(m, A.audioDebug().peak); await wait(30); } out.peaks[n] = m; await wait(500); }
    const keys = [['thud', 0.65, 0.5], ['smash', 0.65, 1], ['jump', 0.55, 0.8], ['splash', 0.6, 0.9], ['roar', 0.8, 0.85], ['crunch', 0.65, 0.5], ['crunch', 0.34, 1], ['boost', 0.5, 1], ['belt', 0.4, 1], ['whoosh', 0.5, 1.1], ['tick', 0.5, 1], ['step', 0.42, 1], ['space', 0.3, 1], ['land', 0.5, 0.9], ['bonk', 0.7, 1]];
    for (const [k, g, r] of keys) { const v0 = A.audioDebug().voices.asmr; A.playAsmr(k, g, r); const v = A.audioDebug().voices.asmr; if (v <= v0) out.asmr.push(k); let m = 0; for (let i = 0; i < 12; i++) { m = Math.max(m, A.audioDebug().peak); await wait(30); } out.peaks['asmr:' + k + '@' + r] = m; await wait(400); }
    return out;
});
console.log('silent sfx', JSON.stringify(silent.fx), 'silent asmr', JSON.stringify(silent.asmr));
console.log('effect peaks (master meter)', JSON.stringify(silent.peaks));
console.log('shapes', shapes.length);
console.log('errors', JSON.stringify(page.errors));
await b.close(); stopAll();
process.exit(page.errors.length ? 1 : 0);
