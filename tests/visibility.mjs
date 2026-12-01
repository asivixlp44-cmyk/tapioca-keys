// Can you see your runner? The autopilot runs each stage at its Recommended Level (and a little under it), a frame every moment; at
// each one, rays from the camera to your feet, waist and head say what's in the way (window.__qa.occl). Writes a contact sheet per
// five stages and prints how often you were hidden, and by what. Run: node tests/visibility.mjs [world] (STAGES=3,10 to pick, UNDER=1)
import fs from 'node:fs';
import path from 'node:path';
import { startServer, startVite, stopAll, launch, open, qa, sleep, OUT, TEST_PORT } from './lib.mjs';
import { recLevel } from '../shared/config.js';

const world = +(process.argv[2] || 0);
const stages = process.env.STAGES ? process.env.STAGES.split(',').map((x) => +x - 1) : Array.from({ length: 20 }, (_, i) => i);
const under = +(process.env.UNDER || 0);
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const frames = [], summary = [];
try {
    const page = await open(browser, 'http://localhost:5803/', { w: 960, h: 540, q: 'medium', uid: 'vis' + Date.now() });
    await sleep(600);
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); window.__noFloat = true; q.give({ gems: 100000, openWorlds: true }); });
    if (world) { await qa(page, (w) => window.__qa.send('world', { w }), world); await sleep(3500); }
    for (const k of stages) {
        const lv = Math.max(1, recLevel(world, k) - under);
        await qa(page, (a) => { const q = window.__qa; q.close(); q.auto(false); q.give({ lv: a.lv }); }, { lv });
        await sleep(350);
        await qa(page, (a) => { const q = window.__qa; const c = q.checkpoint(a.k); q.teleport(c.x, 0, c.z, Math.PI); q.look(0, 0.2, 20); q.auto(true); }, { k });
        const t0 = Date.now();
        let hidden = 0, n = 0;
        const by = {};
        for (let i = 0; i < 11; i++) {
            await sleep(520);
            const s = await qa(page, () => ({ st: window.__qa.state(), occ: window.__qa.occl() }));
            const f = path.join(OUT, `vis-w${world}-s${String(k + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}.jpg`);
            await page.screenshot({ path: f, type: 'jpeg', quality: 70 });
            const all = s.occ.every((o) => !!o);
            n++;
            if (all) { hidden++; for (const o of s.occ) { const name = o.split('@')[0]; by[name] = (by[name] || 0) + 1; } }
            frames.push({ k, i, f, all, occ: s.occ, dead: s.st.knocked, z: s.st.z });
            if (s.st.stage > k || s.st.knocked || Date.now() - t0 > 7000) break;
        }
        summary.push({ stage: k + 1, frames: n, hidden, by });
        console.log('stage', k + 1, 'frames', n, 'hidden', hidden, JSON.stringify(by));
    }
    // contact sheets: 5 stages a sheet, a row each
    const sheet = await browser.newPage();
    await sheet.setViewport({ width: 1760, height: 900 });
    for (let a = 0; a < stages.length; a += 5) {
        const rows = stages.slice(a, a + 5).map((k) => {
            const fr = frames.filter((x) => x.k === k);
            return `<div class="row"><b>S${k + 1}</b>` + fr.filter((_, i) => i % Math.max(1, Math.floor(fr.length / 6)) === 0).slice(0, 6).map((x) => `<figure class="${x.all ? 'bad' : ''}"><img src="data:image/jpeg;base64,${fs.readFileSync(x.f).toString('base64')}"><figcaption>${x.all ? 'HIDDEN ' : ''}${x.dead ? 'DEAD ' : ''}</figcaption></figure>`).join('') + '</div>';
        }).join('');
        await sheet.setContent(`<style>body{margin:0;background:#111;color:#fff;font:14px sans-serif}.row{display:flex;align-items:center;gap:4px;padding:2px}b{width:34px}figure{margin:0;width:282px}img{width:282px;display:block}.bad img{outline:3px solid #f33}figcaption{height:14px;font-size:12px;color:#f66}</style>${rows}`);
        await sleep(300);
        await sheet.screenshot({ path: path.join(OUT, `sheet-w${world}-${a / 5 + 1}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
    }
    console.log('errors', page.errors);
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
console.log('\nhidden frames: ' + summary.reduce((a, s) => a + s.hidden, 0) + ' of ' + summary.reduce((a, s) => a + s.frames, 0));
fs.writeFileSync(path.join(OUT, `visibility-w${world}.json`), JSON.stringify(summary, null, 1));
process.exit(0);
