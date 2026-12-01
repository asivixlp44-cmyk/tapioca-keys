// The whole loop and its guards, headless: starts its own server (QA=1, a temporary data folder) and plays it over the
// network as real clients do. Run: npm --prefix tests run server
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { CFG, X20, EVENT, SPEED_PACKS, squadOf, WALLS_N, WORLDS, SHOES, TRAILS, AURAS, POSTS, UPGRADES, upgradeCost, xpNeed, xpGain, maxWalk, rebirthLv, rebirthMult, padWins, toGoWins, toGoPay, stepGain, CODES, QUESTS, GIFTS, DAILY, strideOf, streakMult, recLevel } from '../shared/config.js';
import { W, wallZ, postSpot, checkpoint, stagePlan, togoPad, stageAt } from '../shared/world.js';
import { ITEMS, itemById, stockFor, stockSlot, stockTier } from '../shared/config.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.TEST_PORT || 3282), URL_ = 'http://localhost:' + PORT;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-test-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// a plain step's Speed: +1 times your Streak (a new player is on day 1: x1.1)
const PER = X20 * EVENT * streakMult(1);
let pass = 0, fail = 0;
function ok(cond, what) { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('FAIL  ' + what); } }

class Bot {
    constructor(name) { this.name = name; this.msgs = {}; this.p = {}; this.x = 0; this.z = W.spawn.z; this.y = 0; this.seq = 0; this.snaps = 0; }
    async join(extra) {
        const c = new Client(URL_);
        this.room = await c.joinOrCreate('run', { uid: 'test_' + this.name, name: this.name, ...(extra || {}) });
        const R = this.room;
        for (const t of ['hello', 'pong', 'sq', 'toast', 'broke', 'code', 'boards', 'reward', 'levelup', 'doorok', 'togook', 'warped', 'reborn', 'warp', 'spun', 'bought', 'taskdone', 'questdone', 'hatched', 'died', 'revived', 'caught', 'escaped', 'claimed', 'lost', 'mQueue', 'authed', 'emote', 'chat', 'saved', 'adfail', 'battleEnd', 'round']) R.onMessage(t, (m) => { (this.msgs[t] = this.msgs[t] || []).push(m); });
        R.onMessage('profile', (m) => { Object.assign(this.p, m); this.profiles = (this.profiles || 0) + 1; });
        R.onMessage('lite', (m) => { Object.assign(this.p, m); });
        R.onMessage('snap', (m) => { this.snaps++; this.x = m.x; this.y = m.y; this.z = m.z; });
        await this.wait(() => this.p.now);
        const me = R.state.players.get(R.sessionId);
        this.x = me.x; this.z = me.z;
        return this;
    }
    send(t, m) { this.room.send(t, m || {}); }
    async wait(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms ?? 5000)) { const v = fn(); if (v) return v; await sleep(15); } return null; }
    got(t) { return (this.msgs[t] || []).length; }
    last(t) { const l = this.msgs[t]; return l && l[l.length - 1]; }
    clear(t) { this.msgs[t] = []; }
    move(x, y, z, ts, a, post, v) { this.x = x; this.y = y; this.z = z; this.send('move', { x, y, z, ry: 0, a: a ?? 1, ts: ts ?? Date.now(), post, v }); }
    // a QA teleport: next move is checked from there (and a new life starts there)
    async tp(x, y, z) { this.send('qa', { tp: [x, y, z] }); this.x = x; this.z = z; this.y = y; await sleep(60); this.move(x, y, z); await sleep(60); }
    // run in a straight line to (x, z) at v studs a second, a move every 100 ms
    async run(x, z, v, extra) {
        const sx = this.x, sz = this.z, d = Math.hypot(x - sx, z - sz), n = Math.max(1, Math.ceil(d / ((v || 30) * 0.1)));
        for (let i = 1; i <= n; i++) { this.move(sx + (x - sx) * i / n, 0, sz + (z - sz) * i / n, undefined, 1, undefined, extra); await sleep(100); }
    }
    step(n, post) { this.send('step', { n, post: post ?? -1, s: ++this.seq }); }
    // n steps on a treadmill at a rate the bucket allows
    async tread(n, post) { for (let i = 0; i < n; i += 3) { this.step(Math.min(3, n - i), post); await sleep(330); } await sleep(300); }
    me() { return this.room.state.players.get(this.room.sessionId); }
    leave() { return this.room.leave(); }
}

const srv = spawn(process.execPath, ['src/index.js'], { cwd: path.join(ROOT, 'server'), env: { ...process.env, PORT: String(PORT), QA: '1', DATA_DIR: dataDir, NO_BOTS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stdout.on('data', (d) => { if (process.env.VERBOSE) process.stdout.write(d); });
srv.stderr.on('data', (d) => { if (!/SAVE_SECRET/.test(String(d))) process.stderr.write(d); });
for (let i = 0; i < 60; i++) { try { const r = await fetch(URL_ + '/health'); if (r.ok) break; } catch (e) { /* not yet */ } await sleep(150); }

try {
    console.log('--- a new player');
    const a = await new Bot('alice').join();
    ok(a.p.lv === 1 && a.p.speed === 0 && a.p.wins === 0 && a.p.rebirths === 0 && a.p.xp === 0, 'starts at Level 1 with nothing');
    ok(a.got('boards') === 1 && ['wins', 'speed', 'play', 'stage'].every((k) => Array.isArray(a.last('boards')[k])), 'told the four leaderboards (Wins, Speed, Playtime, Highest Stage)');
    a.send('ping', { c: 123 });
    await a.wait(() => a.last('pong'));
    ok(a.last('pong').c === 123 && Math.abs(a.last('pong').s - Date.now()) < 2000, 'ping answers with the server\'s clock');
    let bots = 0;
    a.room.state.players.forEach((p) => { if (p.bot) bots++; });
    ok(bots === CFG.bots - 1, 'a bot goes home for each real player (' + bots + ' left)');

    console.log("--- the bots run the Boba Run at their Level's walk speed, step on a TO GO pad and come home");
    {
        // (every bot off to run Stage 1 and step on its pad: a stage with only chevrons in it, so they all make it)
        a.send('qa', { botsRun: 0 });
        let inRun = 0, tooFast = 0, maxRatio = 0, wentUp = new Set(), backHome = 0;
        const wins0 = new Map();
        a.room.state.players.forEach((p, id) => { if (p.bot) wins0.set(id, p.wins); });
        const t0 = Date.now();
        while (Date.now() - t0 < 40000) {
            a.room.state.players.forEach((p, id) => {
                if (!p.bot) return;
                if (p.z < wallZ(0) - 4) { inRun++; wentUp.add(id); }
                if (p.anim === 1 && p.spd > 0) { maxRatio = Math.max(maxRatio, p.spd / maxWalk({ lv: p.lv })); if (p.spd > maxWalk({ lv: p.lv }) + 0.05) tooFast++; }
                if (wentUp.has(id) && p.z > W.plaza.z0 && p.wins > (wins0.get(id) || 0)) backHome++;
            });
            if (backHome > 0 && Date.now() - t0 > 4000) break;
            await sleep(100);
        }
        ok(inRun > 0, 'they go up the course (' + inRun + ' looks at one in it)');
        ok(tooFast === 0 && maxRatio > 0.5, "never faster than their Level walks (at most x" + maxRatio.toFixed(2) + ' of it)');
        ok(backHome > 0, 'a bot that ran up steps on a TO GO pad: its Wins go up and it is home in the Tea House again');
    }

    console.log('--- steps on the ground: +1 Speed (x1.1, the Streak) and +1 XP');
    a.step(3);
    await sleep(300);
    ok(a.p.steps === 0, 'steps standing still count for nothing (' + a.p.steps + ')');
    await a.run(a.x, a.z - 30, 14);
    a.step(4);
    await a.wait(() => a.p.steps >= 4);
    await sleep(100);
    ok(a.p.steps === 4 && Math.abs(a.p.speed - 4 * PER) < 1e-6, 'steps after running 30 studs: +' + PER + ' Speed each, your Lab Streak (' + a.p.speed + ')');
    ok(a.p.streak === 1, 'a new player: day ' + a.p.streak + ' of the Lab Streak, x' + streakMult(1));
    // XP: 20 at Level 1, a little more each Level after (32 XP to Level 2, 60 to Level 3)
    { let lv = 1, xp = 0; for (let i = 0; i < 4; i++) { xp += xpGain({ lv }); while (xp >= xpNeed(lv)) { xp -= xpNeed(lv); lv++; } } ok(a.p.lv === lv && Math.abs(a.p.xp - xp) < 0.2 && (lv === 1 || a.got('levelup') >= 1), 'and +1 XP each, a little more every Level: Level ' + a.p.lv + ', ' + a.p.xp + ' / ' + a.p.need + ' XP'); }
    ok(a.p.need === xpNeed(a.p.lv) && xpNeed(1) === 20 && xpNeed(2) === 23 && xpNeed(3) === 26, 'told what the next Level needs (' + a.p.need + ')');
    ok(a.p.ack >= 2, 'the answer says which steps it has heard');
    const st0 = a.p.steps;
    a.step(30);
    await sleep(400);
    ok(a.p.steps - st0 <= Math.ceil(30 / (strideOf(CFG.walk) * 0.7)), 'no more steps than the strides run (' + (a.p.steps - st0) + ')');
    a.send('step', { n: 9999, post: -1, s: ++a.seq });
    await sleep(300);
    ok(a.p.steps < 45, 'a batch is cut down to 30 steps at most');

    console.log('--- treadmills');
    const t0 = postSpot(0), t1 = postSpot(1);
    await a.tp(t0.x, 0, t0.z + 1);
    a.move(t0.x, 0, t0.z + 1, Date.now(), 3, 0);
    await sleep(80);
    const sp0 = a.p.speed, x0 = a.p.xp, lv0 = a.p.lv, n0 = a.p.steps;
    await a.tread(9, 0);
    ok(a.p.speed - sp0 >= 8 * PER && Math.abs((a.p.speed - sp0) - (a.p.steps - n0) * PER) < 1e-6, 'on the ' + POSTS[0].name + ': +' + PER + ' Speed a step (' + (a.p.speed - sp0) + ')');
    ok(a.p.lv > lv0 || a.p.xp > x0, 'and XP (Level ' + a.p.lv + ')');
    ok(a.p.tread >= 8, 'treadmill steps counted (' + a.p.tread + ')');
    ok(a.me().post === 0 && a.me().anim === 3, 'everyone sees you on it');
    // the same steps sent again (a dropped connection can't know they got there): counted once
    { const n1 = a.p.steps, sq = ++a.seq; a.send('step', { n: 2, post: 0, s: sq }); await sleep(500); const n2 = a.p.steps; a.send('step', { n: 2, post: 0, s: sq }); await sleep(500); ok(n2 > n1 && a.p.steps === n2, 'the same step message sent twice: counted once (' + (n2 - n1) + ' steps)'); }
    const sp1 = a.p.speed;
    await a.tread(6, 1);
    ok(a.p.speed - sp1 <= PER, 'the ' + POSTS[1].name + ' is shut until you have earned its Wins (' + (a.p.speed - sp1) + ')');
    await a.tp(t1.x, 0, t1.z + 1);
    const sp2 = a.p.speed;
    await a.tread(6, 0);
    ok(a.p.speed - sp2 <= PER, 'a treadmill counts only standing on it');
    // the bucket: 60 at once is not 60
    await a.tp(t0.x, 0, t0.z + 1);
    const sp3 = a.p.steps;
    for (let i = 0; i < 6; i++) a.step(10, 0);
    await sleep(400);
    // (the bucket holds about six seconds of sprinting: what a stalled connection lets go of at once)
    ok(a.p.steps - sp3 <= 40, 'a treadmill\'s steps are capped by the clock (' + (a.p.steps - sp3) + ' of 60)');
    ok(a.got('caught') === 0 && a.got('escaped') === 0, 'nothing chases you in the Tea House');

    console.log('--- your Level is your top walk speed (the move guard)');
    a.send('qa', { lv: 1 });
    await a.wait(() => a.p.lv === 1);
    await a.tp(0, 0, W.spawn.z);
    const sn0 = a.snaps;
    await a.run(0, W.spawn.z - 200, 80, 500);
    await sleep(200);
    ok(a.snaps > sn0, 'Level 1 (walk ' + maxWalk({ lv: 1 }) + '): running at 80 studs a second is sent back, whatever speed the screen says');
    a.send('qa', { lv: 30 });
    await a.wait(() => a.p.lv === 30);
    await a.tp(0, 0, W.spawn.z);
    const sn1 = a.snaps;
    await a.run(0, W.spawn.z - 200, 80);
    await sleep(200);
    ok(a.snaps === sn1, 'Level 30 (walk ' + maxWalk({ lv: 30 }).toFixed(1) + '): the same run is fine');
    ok(maxWalk({ lv: 20 }) > maxWalk({ lv: 10 }) + 15 && Math.abs(maxWalk({ lv: 20 }) - 49.25) < 0.01, 'a Level is +1.75 walk speed (Level 20: ' + maxWalk({ lv: 20 }).toFixed(1) + ')');
    const sn2 = a.snaps;
    a.move(0, 0, a.z - 300);
    await sleep(150);
    ok(a.snaps > sn2, 'too far in one go: sent back');
    await sleep(250);
    a.move(0, 40, a.z);
    await sleep(150);
    ok(a.snaps > sn2 + 1, 'too high: sent back');
    // the course is flat: a move under the floor is sent back, one on it isn't
    {
        const zc = checkpoint(8).z - 3, sn3 = a.snaps;
        await sleep(300);
        await a.tp(0, 0, zc);
        await sleep(400);
        a.room.send('move', { x: 0, y: -45, z: zc - 1, ry: 0, a: 1, ts: Date.now() });
        await sleep(200);
        ok(a.snaps > sn3, 'the course is flat: a move under its floor is sent back');
        await sleep(400);
        const sn4 = a.snaps;
        a.room.send('move', { x: 0, y: 0, z: zc - 1.5, ry: 0, a: 1, ts: Date.now() });
        await sleep(200);
        ok(a.snaps === sn4, 'a move on it: fine');
        // the compact move (what the game sends: whole numbers, the stamp counted from the join) is judged like the plain one
        const joinNow = (a.msgs.hello || []).find((h) => h.join).now;
        const mv = (x, y, z) => a.room.send('mv', [Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), 0, 1, 20, Date.now() - joinNow]);
        const sn5 = a.snaps;
        mv(0, 0, zc - 3);
        await sleep(200);
        ok(a.snaps === sn5 && Math.abs(a.room.state.players.get(a.room.sessionId).z - (zc - 3)) < 0.02, 'the compact move: accepted, and where it says');
        // a silence of 3 s (Level 30: 66 studs a second), then thirty moves at once, 150 studs on: what a stall on a bad network holds back
        await sleep(3100);
        for (let i = 1; i <= 30; i++) mv(0, 0, zc - 3 - i * 5);
        await sleep(300);
        ok(a.snaps === sn5 && Math.abs(a.room.state.players.get(a.room.sessionId).z - (zc - 153)) < 0.02, 'a burst after a stall (150 studs in 3 s of silence): accepted, no snap');
        mv(0, 0, zc - 153 - 300);
        await sleep(200);
        ok(a.snaps > sn5, 'but a jump of 300 studs with no silence to earn it is still sent back');
        ok(stagePlan(0, 8).list.every((o) => ['boost', 'boulders', 'cross', 'chaser'].includes(o.kind)), 'only pearls, Slurpzilla and chevrons in the stages');
        await a.tp(W.spawn.x, 0, W.spawn.z);
        await sleep(300);
    }

    console.log('--- the doors: they pay nothing, but raise your Highest Stage');
    a.send('qa', { lv: 12 });
    await a.wait(() => a.p.lv === 12);
    await a.tp(0, 0, wallZ(0) + 6);
    await a.run(0, wallZ(1) + 12, 30);
    a.send('door', { k: 0 });
    await sleep(250);
    ok(a.got('doorok') === 0, 'short of the door: nothing');
    await a.run(0, wallZ(1) - 3, 30);
    const wins0 = a.p.wins;
    a.send('door', { k: 0 });
    await a.wait(() => a.got('doorok'));
    await sleep(250);
    a.send('want');
    await sleep(300);
    ok(a.last('doorok') && a.last('doorok').k === 0 && a.p.wins - wins0 <= 1, 'through it: the door pays nothing (' + (a.p.wins - wins0) + ' Wins: only the quest\'s)');
    ok(a.p.bests[0] === 1 && a.p.cleared === 1 && a.p.pads === 1 && a.p.stageBest === 1, 'Stage 1 passed: it counts for your Highest Stage' + (process.env.VERBOSE ? ' ' + JSON.stringify([a.p.bests, a.p.cleared, a.p.pads, a.p.stageBest]) : ''));
    a.send('door', { k: 0 });
    await sleep(250);
    ok(a.got('doorok') === 1, 'not again straight away (' + CFG.doorCool + ' s)');
    a.send('door', { k: 3 });
    await sleep(200);
    ok(a.got('doorok') === 1, "a door you haven't reached: nothing");
    await a.run(0, wallZ(2) - 3, 34);
    a.send('door', { k: 1 });
    await a.wait(() => a.got('doorok') === 2);
    await sleep(250);
    a.send('want');
    await sleep(300);
    ok(a.got('doorok') === 2 && a.last('doorok').k === 1 && a.p.bests[0] === 2 && a.p.stageBest === 2, 'run on through Stage 2: its door raises your Highest Stage too');
    ok(Object.keys(a.last('doorok')).join() === 'k', 'a door pays nothing: its message holds only which door it was');
    // straight to the far side of a door, never in its stage this visit
    await a.tp(0, 0, wallZ(5) - 4);
    a.send('door', { k: 4 });
    await sleep(250);
    ok(a.got('doorok') === 2, "past a door without having come through its stage: nothing");
    ok(a.p.qi >= 2, 'the door quests are done (' + a.p.qi + ' quests)');

    console.log('--- the TO GO pads: step on one at the end of a stage for its Wins, and you are home');
    {
        const d = await new Bot('dana').join();
        d.send('qa', { lv: 12 });
        await d.wait(() => d.p.lv === 12);
        const pad0 = togoPad(0), pad1 = togoPad(1), pad2 = togoPad(2);
        ok(pad0.x > 0 && Math.abs(pad0.z - (wallZ(1) + 15)) < 1e-9 && togoPad(WALLS_N - 1).z === wallZ(WALLS_N) + 15, 'a pad stands on the right, 15 studs before each stage\'s end door (the last too)');
        ok(toGoWins(0, 0) === padWins(0, 0) && toGoWins(0, 3) === padWins(0, 0) + padWins(0, 1) + padWins(0, 2) + padWins(0, 3) && toGoWins(0, WALLS_N - 1) > toGoWins(0, WALLS_N - 2), 'its Wins are every door\'s up to it added together: a bigger pad further on');
        d.send('togo', { k: 0 });
        await sleep(250);
        ok(d.got('togook') === 0 && d.p.wins === 0, 'in the Tea House: no pad pays');
        await d.tp(pad0.x, 0, wallZ(0) + 6);
        await d.run(pad0.x, pad0.z + 25, 30);
        d.send('togo', { k: 0 });
        d.send('togo', { k: 1 });
        await sleep(300);
        ok(d.got('togook') === 0, 'a pad you are not standing at (25 studs short; and the next stage\'s): nothing');
        await d.run(pad0.x, pad0.z, 30);
        const w0 = d.p.wins, tw0 = d.p.totalWins;
        d.send('togo', { k: 0 });
        await d.wait(() => d.got('togook'));
        await d.wait(() => d.p.wins > w0);
        const n0 = toGoPay(d.p, 0, 0, false), m0 = d.last('togook');
        ok(m0 && m0.k === 0 && m0.n === n0 && d.p.wins === w0 + n0 && d.p.totalWins === tw0 + n0, 'on the pad at the end of Stage 1: +' + n0 + ' Wins');
        ok(d.p.togos === 1 && d.p.togoWins === n0, 'counted: ' + d.p.togos + ' pad, ' + d.p.togoWins + ' Wins');
        await d.wait(() => Math.abs(d.me().z - W.spawn.z) < 1);
        ok(Math.abs(d.me().z - W.spawn.z) < 1 && Math.abs(m0.z - W.spawn.z) < 0.01, 'and you are home in the Tea House');
        d.send('togo', { k: 0 });
        await sleep(300);
        ok(d.got('togook') === 1, 'once a visit: the pad pays nothing again until you have run to it again');
        // a run from the Tea House to Stage 3's pad: Stages 1 to 3 added up, with x2 WINS and Lucky Pearls on top
        d.send('qa', { gems: 200, ups: { luck: 2 } });
        await d.wait(() => d.p.gems >= 200);
        d.send('w2');
        await d.wait(() => d.p.w2Until > Date.now());
        await d.tp(0, 0, wallZ(0) + 6);
        const cl = d.snaps;
        await d.run(pad2.x, pad2.z, 40);
        const w1 = d.p.wins, want = toGoPay(d.p, 0, 2, true, -1);
        d.send('togo', { k: 2 });
        await d.wait(() => d.got('togook') === 2);
        await d.wait(() => d.p.wins > w1);
        ok(d.snaps === cl && d.p.wins === w1 + want && want === Math.round(toGoWins(0, 2) * 1.2 * 2) && toGoWins(0, 2) === 4, "Stage 3's pad: " + toGoWins(0, 2) + ' Wins x1.2 (2 Lucky Pearls) x2 (x2 WINS) = +' + want);
        // a run that began at Stage 3 (TO STAGE): only the doors it ran add up (as the old runs did), so Stage 3's own Wins
        await sleep(750);
        d.send('warp', { to: 'stage', k: 2 });
        await d.wait(() => d.last('warped') && d.last('warped').k === 2);
        d.x = checkpoint(2).x; d.z = checkpoint(2).z;
        await d.run(pad2.x, pad2.z, 40);
        const w3 = d.p.wins, want2 = toGoPay(d.p, 0, 2, true, 2);
        d.send('togo', { k: 2 });
        await d.wait(() => d.got('togook') === 3);
        await d.wait(() => d.p.wins > w3);
        ok(d.p.wins === w3 + want2 && want2 === Math.round(padWins(0, 2) * 1.2 * 2) && want2 < want, "the same pad after a TO STAGE start: only Stage 3's own " + padWins(0, 2) + " Wins add up (+" + want2 + ")");
        // knocked out on the way keeps what the run adds up to
        await sleep(750);
        await d.tp(0, 0, wallZ(0) + 6);
        await d.run(pad1.x, pad1.z + 30, 40);
        d.send('knock', { k: 1, why: 'ball' });
        await sleep(400);
        d.x = checkpoint(1).x; d.z = checkpoint(1).z;
        await d.run(pad1.x, pad1.z, 40);
        const w4 = d.p.wins, want3 = toGoPay(d.p, 0, 1, true, -1);
        d.send('togo', { k: 1 });
        await d.wait(() => d.got('togook') === 4);
        await d.wait(() => d.p.wins > w4);
        ok(d.p.wins === w4 + want3 && want3 === Math.round(toGoWins(0, 1) * 1.2 * 2), 'knocked out on the way, back at the stage start: the pad still adds up the whole run (+' + want3 + ')');
        d.send('togo', { k: 5 });
        d.send('togo', { k: -1 });
        d.send('togo', { k: 1e9 });
        await sleep(250);
        ok(d.got('togook') === 4, 'a made-up pad: nothing');
        await d.leave();
    }

    console.log('--- knock-outs: back to the start of the stage you are in, nothing lost');
    const c = await new Bot('carol').join();
    c.send('qa', { lv: 12 });
    await c.wait(() => c.p.lv === 12);
    c.send('knock', { k: 3, why: 'ball' });
    await sleep(250);
    ok(c.p.deaths === 0 && Math.abs(c.me().z - W.spawn.z) < 0.5, 'in the Tea House nothing can knock you out');
    await c.tp(0, 0, wallZ(0) + 4);
    await c.run(0, wallZ(1) - 8, 30);
    const cw = c.p.wins, cg = c.p.gems, cs = c.p.speed;
    c.send('knock', { k: 9, why: 'chase' });
    await c.wait(() => c.p.deaths === 1);
    const cp1 = checkpoint(1);
    ok(c.p.deaths === 1 && Math.abs(c.me().z - cp1.z) < 0.5 && Math.abs(c.me().x - cp1.x) < 0.5, 'a knock-out is counted where you were, never further on than you got: back at the start of Stage 2 (Times Caught ' + c.p.deaths + ')');
    ok(c.got('died') === 0 && c.got('revived') === 0 && c.p.wins === cw && c.p.gems === cg, 'no death card, no revive; nothing lost');
    // the moves still on their way from where you were are dropped, no snap back; the ones from the start of the stage are fine
    const sn5 = c.snaps;
    c.x = 0; c.z = wallZ(1) - 40;
    c.move(0, 0, wallZ(1) - 40);
    await sleep(150);
    ok(c.snaps === sn5 && Math.abs(c.me().z - cp1.z) < 0.5, 'a move still in the air from before it: dropped, you are not snapped back');
    c.x = cp1.x; c.z = cp1.z;
    await c.run(0, cp1.z - 20, 30);
    await sleep(150);
    ok(c.snaps === sn5 && c.me().z < cp1.z - 15, 'and on from the start of the stage: no snap');
    c.send('knock', { k: 1, why: 'ball' });
    c.send('knock', { k: 1, why: 'ball' });
    await sleep(300);
    ok(c.p.deaths === 2, 'one knock-out at a time (' + c.p.deaths + ')');
    ok(c.p.speed === cs || c.p.speed > cs, 'the Speed you had is yours still');
    // a pearl in Stage 2 is judged on your screen: the server just takes your word for the stage, at most as far as you have been
    ok(c.got('revived') === 0 && c.got('died') === 0, 'there is no revive: no death card, no offer');
    // Boxity's Reset Character: a living player goes straight back to the Tea House
    const nw = c.got('warped');
    c.send('warp', { to: 'spawn' });
    await c.wait(() => c.got('warped') > nw);
    await sleep(200);
    ok(Math.abs(c.last('warped').z - W.spawn.z) < 1 && Math.abs(c.me().z - W.spawn.z) < 1, 'Reset Character: home in the Tea House');

    console.log('--- spending');
    a.send('shoe');
    await sleep(200);
    ok(a.p.shoe === 0, 'no footwear to buy');
    a.send('qa', { wins: 100000, gems: 2000 });
    await a.wait(() => a.p.wins >= 100000);
    ok(stepGain({ ...a.p, shoe: 6 }, false, 0) === stepGain({ ...a.p, shoe: 0 }, false, 0), 'a step\'s Speed doesn\'t look at footwear');
    for (const u of UPGRADES.slice(0, 3)) { a.send('upgrade', { id: u.id }); }
    await sleep(300);
    ok(UPGRADES.slice(0, 3).every((u) => a.p.ups[u.id] === 1), 'upgrades for Wins (' + UPGRADES.slice(0, 3).map((u) => u.name).join(', ') + ')');
    ok(maxWalk(a.p) > maxWalk({ lv: a.p.lv }) && xpGain(a.p) > xpGain({ lv: a.p.lv }), UPGRADES[1].name + ' walk faster, ' + UPGRADES[2].name + ' learn faster');
    await sleep(200);
    const g0 = a.p.gems, wt = a.p.wins;
    a.send('trail', { i: 1 }); a.send('aura', { i: 1 });
    await sleep(300);
    ok(a.p.trail === 1 && a.p.aura === 1 && a.p.gems <= g0 - AURAS[1].gems + 10 && a.p.wins <= wt - TRAILS[1].wins + 10, 'a trail for Wins, an aura for Gems');
    const gp = POSTS.findIndex((x) => x.gems);
    a.send('post', { i: gp });
    await sleep(200);
    ok(a.p.posts[POSTS[gp].id] === 1, 'the ' + POSTS[gp].name + ' for Gems');
    {
        // Mortis's Items Shop: this stock's offers for your tier; as many of one as its offer allows, carried by themselves
        // (enough Wins for all of the first offer: Wins earned all told can move the tier, so check again after each top-up)
        let stock, first, it;
        for (let i = 0; i < 4; i++) {
            stock = stockFor(stockSlot(Date.now()), stockTier(a.p)); first = stock[0]; it = itemById[first.id];
            const want = it.wins * (first.qty + 1) - a.p.wins;
            if (want <= 0) break;
            a.send('qa', { wins: Math.ceil(want) + 10 });
            await sleep(300);
        }
        const w0 = a.p.wins, nb = a.got('bought');
        a.send('item', { id: first.id });
        await a.wait(() => a.got('bought') > nb && a.p.pals[first.id] === 1);
        ok(a.p.pals[first.id] === 1 && a.p.hatched === 1 && a.p.team.includes(first.id) && Math.abs(a.p.wins - (w0 - it.wins)) < 1e-6, 'an item from the Items Shop (' + it.name + ', ' + it.wins + ' Wins): carried by itself');
        for (let i = 0; i < first.qty + 1; i++) a.send('item', { id: first.id });
        await sleep(400);
        ok(a.p.pals[first.id] === first.qty && a.p.hatched === first.qty, 'as many as the stock has of it (' + first.qty + '), no more');
        const notIn = ITEMS.find((x) => !stock.some((o) => o.id === x.id) && !stockFor(stockSlot(Date.now()) - 1, stockTier(a.p)).some((o) => o.id === x.id));
        a.send('item', { id: notIn.id }); a.send('item', { id: 'nope' });
        await sleep(200);
        ok(!a.p.pals[notIn.id] && a.p.hatched === first.qty, 'an item that isn\'t in this stock, a made-up one: nothing');
        ok(a.p.team.length <= 3, 'carried: three at most to start with (' + a.p.team.length + ')');
    }

    console.log('--- rewards');
    a.send('daily');
    await a.wait(() => a.got('reward'));
    ok(a.p.daily.streak === 1, 'the daily reward, day 1');
    a.send('daily');
    await sleep(200);
    ok(a.p.daily.streak === 1, 'once a day');
    // (this run has been going a while by now: past the first gift's 2 minutes, so the clock goes back to 0 for this check)
    a.send('qa', { playSecs: 0 });
    await sleep(100);
    a.send('gift', { i: 0 });
    await sleep(200);
    ok(!a.p.gifts[0], 'a gift before its time: nothing');
    a.send('qa', { playSecs: GIFTS[0].min * 60 });
    await sleep(100);
    a.send('gift', { i: 0 });
    await a.wait(() => a.p.gifts && a.p.gifts[0]);
    ok(a.p.gifts[0], 'a gift at ' + GIFTS[0].min + ' minutes');
    const code = Object.keys(CODES)[0];
    a.send('code', { code: code.toLowerCase() });
    await a.wait(() => a.got('code'));
    ok(a.last('code').ok, 'the code ' + code + ' works');
    a.send('code', { code });
    await a.wait(() => a.got('code') === 2);
    ok(!a.last('code').ok, 'once');
    a.send('qa', { spins: 1 });
    await sleep(100);
    a.send('spin');
    await a.wait(() => a.got('spun'));
    ok(a.got('spun') === 1 && a.p.spinsUsed === 1, 'the wheel spins');
    ok(a.p.qi >= 2 && a.got('questdone') >= 2, 'quests pay as they\'re done (' + a.p.qi + ' done)');

    console.log('--- the +SPEED packs and SKIP');
    {
        a.send('qa', { gems: 200 });
        await sleep(200);
        const g1 = a.p.gems, sp1 = a.p.speed, xp1 = a.p.xp, lv1 = a.p.lv;
        a.send('spack', { i: 0 });
        await a.wait(() => a.p.gems === g1 - SPEED_PACKS[0].gems);
        ok(a.p.gems === g1 - SPEED_PACKS[0].gems && a.p.speed > sp1 && (a.p.lv > lv1 || a.p.xp > xp1), 'a Speed pack for ' + SPEED_PACKS[0].gems + ' Gems: +' + Math.round(a.p.speed - sp1) + ' Speed, with XP');
        await sleep(450);
        a.send('spack', { i: 7 });
        await sleep(250);
        ok(a.p.gems === g1 - SPEED_PACKS[0].gems, 'a pack that isn\'t there: nothing');
        const g2 = a.p.gems;
        await a.tp(W.spawn.x, 0, W.spawn.z);
        await sleep(950);
        a.send('skip');
        await sleep(300);
        ok(a.p.gems === g2, 'SKIP at Lab HQ (not in a stage): nothing');
        await a.tp(0, 0, checkpoint(0).z - 3);
        await sleep(950);
        const nw = a.got('warped'), np = a.got('doorok');
        a.send('skip');
        await a.wait(() => a.got('warped') > nw);
        ok(a.last('warped') && a.last('warped').z === checkpoint(1).z && a.last('warped').why === 'skip' && a.p.gems === g2 - CFG.skipGems, 'SKIP in Stage 1: just inside Stage 2, for ' + CFG.skipGems + ' Gems');
        await sleep(300);
        ok(a.got('doorok') === np, 'the skipped door pays nothing');
        await a.tp(0, 0, checkpoint(WALLS_N - 1).z - 3);
        await sleep(950);
        const g3 = a.p.gems;
        a.send('skip');
        await sleep(300);
        ok(a.p.gems === g3, 'the last stage can\'t be skipped');
        await a.tp(W.spawn.x, 0, W.spawn.z);
        await sleep(200);
    }

    console.log('--- rebirth and the worlds');
    a.send('qa', { lv: rebirthLv(0) - 1 });
    await a.wait(() => a.p.lv === rebirthLv(0) - 1);
    a.send('rebirth');
    await sleep(200);
    ok(a.p.rebirths === 0, 'below Level ' + rebirthLv(0) + ': no rebirth');
    a.send('qa', { lv: rebirthLv(0), speed: 999 });
    await a.wait(() => a.p.lv === rebirthLv(0));
    const wr = a.p.wins, gr = a.p.gems;
    a.send('rebirth');
    await a.wait(() => a.got('reborn'));
    ok(a.p.rebirths === 1 && a.p.lv === 1 && a.p.speed === 0 && a.p.xp === 0 && a.p.wins === wr && a.p.gems === gr, 'rebirth at Level ' + rebirthLv(0) + ': back to Level 1 and 0 Speed, and it costs nothing');
    ok(a.last('reborn').next === rebirthLv(1), 'the next one wants Level ' + rebirthLv(1));
    ok(a.p.ups.soles === 1 && a.p.hatched > 0 && a.p.trail === 1, 'upgrades, items, trails kept');
    ok(stepGain(a.p, false, 0) > stepGain({ ...a.p, rebirths: 0 }, false, 0) && xpGain(a.p) > xpGain({ ...a.p, rebirths: 0 }), 'every step x' + rebirthMult(1) + ' Speed and XP');
    a.send('qa', { lv: rebirthLv(1) - 1 });
    await a.wait(() => a.p.lv === rebirthLv(1) - 1);
    a.send('rebirth');
    await sleep(200);
    ok(a.p.rebirths === 1, 'the second wants Level ' + rebirthLv(1));
    a.send('world', { w: 1 });
    await sleep(200);
    ok(a.p.world === 0, 'the next world is shut until the last stage is passed');
    a.send('qa', { best: WALLS_N });
    await sleep(100);
    a.send('world', { w: 1 });
    await a.wait(() => a.got('warp'));
    await sleep(150);
    ok(a.p.world === 1 && a.me().world === 1, 'then it opens: ' + WORLDS[1].name);
    a.send('world', { w: 0 });
    await a.wait(() => a.got('warp') === 2);

    console.log('--- warps');
    await a.tp(0, 0, checkpoint(3).z - 4);
    await sleep(100);
    a.send('warp', { to: 'stage', k: 9 });
    await a.wait(() => a.last('warped') && a.last('warped').k === 3);
    ok(a.last('warped').z === checkpoint(3).z, 'TO STAGE goes no further than you\'ve been this rebirth (stage 4)');
    await sleep(800);
    a.send('warp', { to: 'post' });
    await a.wait(() => a.last('warped').z > 60);
    ok(Math.abs(a.last('warped').x - postSpot(POSTS.findIndex((x) => x.gems)).x) < 1, 'TO TREADMILLS goes to your best one');

    console.log('--- someone else');
    const b = await new Bot('bob').join();
    await sleep(200);
    let seesA = false;
    b.room.state.players.forEach((p) => { if (p.name === 'alice') seesA = true; });
    ok(seesA, 'a second player sees the first');
    await a.wait(() => a.last('sq') && Math.abs(a.last('sq').sq - squadOf(2)) < 1e-9, 2000);
    ok(a.last('sq') && Math.abs(a.last('sq').sq - squadOf(2)) < 1e-9 && b.p.sq === squadOf(2), 'the squad boost: two others in the server, +' + Math.round(squadOf(2) * 100) + '% Speed a step for everyone');
    ok(stepGain(a.p, false, a.p.world, squadOf(2)) > stepGain(a.p, false, a.p.world, 0), 'and a step is worth that much more');

    console.log('--- the Streak');
    {
        a.send('qa', { streak: 4 });
        await a.wait(() => a.p.streak === 4, 1500);
        ok(a.p.streak === 4 && Math.abs(stepGain(a.p, false, 0) / stepGain({ ...a.p, streak: 1 }, false, 0) - streakMult(4) / streakMult(1)) < 1e-9, 'day 4 of the Streak: x' + streakMult(4) + ' Speed a step');
    }

    console.log('--- nonsense');
    for (const t of ['step', 'move', 'door', 'togo', 'knock', 'warp', 'team', 'world', 'upgrade', 'code', 'shoe', 'rebirth']) a.send(t, { n: 'x', x: 'NaN', k: {}, id: [1], w: 'a', code: 5, i: -1, why: 7 });
    a.send('move', { x: Infinity, y: 0, z: 0 });
    a.send('door', { k: 1e9 }); a.send('togo', { k: -5 }); a.send('knock', { k: -5 });
    await sleep(300);
    ok(a.me() && a.room.connection.isOpen, 'nonsense messages are ignored, the room carries on');

    console.log('--- saved');
    const wSaved = a.p.wins, rbSaved = a.p.rebirths, upSaved = a.p.ups.feet, hSaved = a.p.hatched;
    await a.leave();
    await sleep(400);
    const a2 = await new Bot('alice').join();
    ok(a2.p.wins === wSaved && a2.p.rebirths === rbSaved && a2.p.ups.feet === upSaved && a2.p.hatched === hSaved, 'rejoining: everything as it was' + (process.env.VERBOSE ? JSON.stringify([wSaved, a2.p.wins, rbSaved, a2.p.rebirths, upSaved, a2.p.ups, a2.p.hatched]) : ''));
    void QUESTS; void DAILY; void upgradeCost; void SHOES; void recLevel; void stageAt;
} catch (e) {
    fail++;
    console.log('FAIL  threw: ' + (e && e.stack));
}
console.log(`\n${pass} passed, ${fail} failed`);
srv.kill();
process.exit(fail ? 1 : 0);
