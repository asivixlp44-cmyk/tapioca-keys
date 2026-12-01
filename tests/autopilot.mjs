// Browser runs with the autopilot, on the dev client (it has the QA hooks): the whole loop (every step +1 Speed and XP, up the Boba Run
// through the doors, a door that pays nothing but raises Highest Stage, a knock-out that puts you back just inside your stage with
// nothing lost, a TO GO pad that pays and sends you home, a treadmill, your Custom Speed), then a run in each other world. Prints what
// happened; screenshots go to OUT_DIR. Run: node tests/autopilot.mjs [quick]
import { startServer, startVite, stopAll, launch, open, qa, shot, sleep, OUT, TEST_PORT } from './lib.mjs';
import { toGoWins } from '../shared/config.js';
import { W } from '../shared/world.js';

const quick = process.argv[2] === 'quick';
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const st = (page) => qa(page, () => window.__qa.state());
async function until(page, fn, secs, arg) {
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
        const v = await page.evaluate(fn, arg);
        if (v) return v;
        // (a pop-up offering the daily reward would stop the pilot's feet: it says no thanks)
        await page.evaluate(() => window.__qa.close());
        await sleep(250);
    }
    return null;
}

await startServer(TEST_PORT, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5803/', { w: 1280, h: 720, q: 'medium', uid: 'pilot' + Date.now() });
    console.log('load', page.loadSecs, 's;', await qa(page, () => window.__qa.gpu()));
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
    // ----- one press, one jump -----
    {
        await sleep(1000);
        await qa(page, () => window.__qa.close());
        const jumps = async () => page.evaluate(async () => {
            let n = 0, was = window.__qa.state().onGround, t0 = performance.now();
            while (performance.now() - t0 < 3000) {
                const g = window.__qa.state().onGround;
                if (was && !g) n++;
                was = g;
                await new Promise((r) => requestAnimationFrame(r));
            }
            return n;
        });
        const run = jumps();
        await page.keyboard.press('Space');
        const one = await run;
        check(one === 1, 'one press of SPACE, one jump: ' + one + ' in 3 s');
        const run2 = jumps();
        await page.keyboard.down('Space'); await sleep(1500); await page.keyboard.up('Space');
        const held = await run2;
        check(held >= 2 && held <= 6, 'holding it keeps jumping, and it stops when let go: ' + held + ' in 3 s (held 1.5 s)');
    }
    // ----- the loop -----
    console.log('\n--- the loop on the autopilot: steps, up the Boba Run, through the doors');
    await qa(page, () => { window.__qa.togoAt(-1); window.__qa.auto(true); });
    const t0 = Date.now();
    const secs = () => Math.round((Date.now() - t0) / 1000);
    const s0 = await st(page);
    const tr = await until(page, (n) => window.__qa.state().steps >= n + 10 && window.__qa.state(), 40, s0.steps || 0);
    check(!!tr && tr.speed - s0.speed >= 10 * 0.95, 'stepping: ' + (tr && tr.steps) + ' steps after ' + secs() + ' s, Speed ' + (tr && Math.floor(tr.speed)) + ' (about +1 a step)');
    const in1 = await until(page, () => window.__qa.state().stage >= 0 && window.__qa.state(), 60);
    check(!!in1, 'into the Boba Run after ' + secs() + ' s at ' + (in1 && in1.v) + ' studs/s (top ' + (in1 && in1.maxWalk) + ')');
    await sleep(2500);
    await shot(page, 'pilot-run');
    const arch = await until(page, () => { const z = window.__qa.state(); return z.stage >= 1 && (z.bests[0] || 0) >= 1 && z; }, 90);
    check(!!arch, 'through the Stage 1 door after ' + secs() + ' s: Highest Stage ' + JSON.stringify(arch && arch.bests) + ', ' + (arch && arch.cleared) + ' doors counted');
    await shot(page, 'pilot-arch');
    // ----- a knock-out: back just inside the stage, nothing lost -----
    console.log('\n--- a knock-out');
    {
        await qa(page, () => window.__qa.auto(false));
        await sleep(300);
        const a = await st(page), k = Math.max(0, a.stage);
        await qa(page, (kk) => window.__qa.knock(kk, 'ball'), k);
        const t1 = Date.now();
        const down = await until(page, () => window.__qa.state().knocked && window.__qa.state(), 2);
        check(!!down, 'a pearl has you: the knock-out beat starts');
        await shot(page, 'pilot-knocked');
        const back = await until(page, () => !window.__qa.state().knocked && window.__qa.state(), 3);
        const beat = Date.now() - t1;
        check(!!back && beat < 900, 'the beat is over in ' + beat + ' ms (at most 0.6 s and a frame or two)');
        const cp = await qa(page, (kk) => window.__qa.checkpoint(kk), k);
        await sleep(500);
        const b = await st(page);
        check(Math.abs(b.z - cp.z) < 3 && Math.abs(b.x - cp.x) < 3 && b.stage === k, 'put back just inside Stage ' + (k + 1) + ' (z ' + b.z + ', its start ' + cp.z + ')');
        check(b.wins >= a.wins && b.deaths === a.deaths + 1, 'nothing lost: Wins ' + a.wins + ' -> ' + b.wins + ', Times Caught ' + b.deaths);
        // (the server agrees: the next move is accepted where it put you, no snap)
        await sleep(800);
        check((await st(page)).snaps === 0, 'and no snap');
    }
    // ----- a TO GO pad: the Wins, and home -----
    console.log('\n--- a TO GO pad');
    {
        await qa(page, () => { window.__qa.close(); const cp = window.__qa.checkpoint(0); window.__qa.teleport(cp.x, 0, cp.z, Math.PI); window.__qa.togoAt(0); });
        await sleep(600);
        const a = await st(page);
        await qa(page, () => window.__qa.auto(true));
        const home = await until(page, () => { const s = window.__qa.state(); return s.togos >= 1 && s.stage < 0 && s; }, 40);
        check(!!home, 'stepped on the Stage 1 pad: ' + (home && home.togos) + ' TO GO, home in the Tea House (z ' + (home && home.z) + ') after ' + secs() + ' s');
        if (home) {
            await sleep(500);
            await shot(page, 'pilot-togo-home');
            const paid = home.wins - a.wins;
            check(paid >= toGoWins(0, 0, 0) && home.z > W.plaza.z0, 'it paid ' + paid + ' Wins (the pad says ' + toGoWins(0, 0, 0) + ', before any multiplier)');
        }
        await qa(page, () => { window.__qa.auto(false); window.__qa.togoAt(-1); });
    }
    // ----- the Treadmill button: there, onto the belt, training -----
    console.log('\n--- a treadmill, your Custom Speed');
    await qa(page, () => { window.__qa.auto(false); window.__qa.close(); window.__qa.actions.toTread(); });
    const tm = await until(page, () => window.__qa.state().tread >= 0 && window.__qa.state(), 12);
    check(!!tm, 'the Treadmill button: on a belt (' + (tm && tm.tread) + ')');
    if (tm) {
        const a = (await st(page)).steps;
        await sleep(2500);
        const b = (await st(page)).steps;
        check(b - a >= 6, 'training on it: ' + (b - a) + ' steps in 2.5 s');
        await shot(page, 'pilot-tread');
    }
    // the Custom Speed box: typed into (the runner stays put), slower than the top, then back to the top
    {
        await qa(page, () => window.__qa.teleport(0, 0, 106, Math.PI));
        await sleep(400);
        await qa(page, () => window.__qa.close());
        await sleep(150);
        const z0 = (await st(page)).z;
        await page.click('#csIn', { clickCount: 3 });
        await page.keyboard.type('10');
        await page.keyboard.down('KeyD'); await sleep(300); await page.keyboard.up('KeyD');
        await page.keyboard.press('Enter');
        await sleep(200);
        const s1 = await st(page);
        await shot(page, 'pilot-walkbox');
        check(s1.walk === 10 && Math.abs(s1.z - z0) < 0.3, 'Custom Speed 10: walking ' + s1.walk + ' (top ' + s1.maxWalk + '), typing didn\'t move the runner');
        await qa(page, () => window.__qa.key('KeyW', true));
        await sleep(700);
        const v = (await st(page)).v;
        await qa(page, () => window.__qa.key('KeyW', false));
        check(v <= 10.5 && v >= 8, 'and it walks at it: ' + v + ' studs/s');
        await page.click('#csIn', { clickCount: 3 });
        await page.keyboard.type('999');
        await page.keyboard.press('Enter');
        await sleep(200);
        const s2 = await st(page);
        check(s2.cs === 0 && s2.walk === s2.maxWalk, '999 is your top speed: ' + s2.walk);
    }
    if (!quick) {
        // further up the run on the autopilot (knock-outs, more doors)
        await qa(page, () => window.__qa.auto(true));
        const b2 = await until(page, () => (window.__qa.state().bests[0] || 0) >= 3 && window.__qa.state(), 240);
        check(!!b2, 'Stage 3 passed after ' + secs() + ' s, Level ' + (b2 && b2.lv) + ', ' + (b2 && b2.wins) + ' Wins, ' + (b2 && b2.deaths) + ' knock-outs');
        await shot(page, 'pilot-stage3');
    }
    const s1 = await st(page);
    check(s1.snaps === 0, 'no snaps on the run: ' + s1.snaps);
    // ----- each world: a run up its first stages -----
    if (!quick) {
        await qa(page, () => window.__qa.give({ openWorlds: true, rebirths: 12, lv: 40 }));
        for (const w of [1, 2, 3]) {
            console.log('\n--- World ' + w);
            // (every sector open again: the run before reset this one's best stage)
            await qa(page, () => window.__qa.give({ openWorlds: true }));
            await sleep(400);
            await qa(page, (ww) => { window.__qa.auto(false); window.__qa.close(); window.__qa.send('world', { w: ww }); }, w);
            await until(page, (ww) => window.__qa.state().world === ww, 15, w);
            await sleep(1800);
            await qa(page, () => { window.__qa.look(0, 0.2, 22); });
            await shot(page, 'world' + w + '-a');
            await qa(page, () => window.__qa.give({ best: 0 }));
            await sleep(400);
            await qa(page, () => window.__qa.auto(true));
            const s = await until(page, (ww) => { const z = window.__qa.state(); return z.world === ww && (z.bests[ww] || 0) >= 1 && z; }, 70, w);
            check(!!s, 'World ' + w + ': through a door on the run (best ' + JSON.stringify(s && s.bests) + ')');
            await shot(page, 'world' + w + '-b');
        }
        await qa(page, () => { window.__qa.auto(false); window.__qa.send('world', { w: 0 }); });
        await until(page, () => window.__qa.state().world === 0, 15);
        await sleep(1500);
    }
    const e1 = await qa(page, () => window.__qa.errors());
    const sf = await st(page);
    check(sf.snaps <= 1, 'no snaps all the way: ' + sf.snaps);
    check(page.errors.length === 0 && e1.length === 0, 'no console errors: ' + JSON.stringify(page.errors.slice(0, 5)) + JSON.stringify(e1.slice(0, 5)));
    console.log('\nfinal', JSON.stringify(sf));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good', '; shots in', OUT);
process.exit(fails ? 1 : 0);
