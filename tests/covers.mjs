// The two store covers (1920x1080, 800x800), rendered from the game itself at High: a runner sprinting out of Taro Terrace's first
// hall towards you, Slurpzilla bursting out a few studs behind them, the taro keycaps and the sunny café walls, with the TAPIOCA KEYS
// title, the +1 SPEED badge, "+1" pops and the tagline over it. A posed shot (the runner runs, Slurpzilla is placed each frame), the
// frame held for the screenshot. Run: node tests/covers.mjs   (ONLY=1920 or 800 for one; TEST_PORT / VITE_PORT move it)
import fs from 'node:fs';
import path from 'node:path';
import { startServer, startVite, stopAll, launch, open, qa, sleep, ROOT, TEST_PORT } from './lib.mjs';

await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const dir = path.join(ROOT, 'covers');
fs.mkdirSync(dir, { recursive: true });

// ----- the lettering (SVG: a thick navy outline under a gradient fill, a hard drop under that) -----
const N = '#141428', F = "'Russo One', 'Arial Black', sans-serif";
let gid = 0;
// one line of words, centred: spans [{ t, c: [top, bottom] }], baseline y, outline width
const words = (spans, size, y, stroke, ls) => {
    const id = 'w' + (gid++);
    const grads = spans.map((s, i) => `<linearGradient id="${id}${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.c[0]}"/><stop offset="1" stop-color="${s.c[1]}"/></linearGradient>`).join('');
    const line = (fill, extra) => `<text x="50%" y="${y}" text-anchor="middle" font-family="${F}" font-size="${size}" letter-spacing="${ls}" ${extra}>${spans.map((s, i) => `<tspan fill="${fill || `url(#${id}${i})`}">${s.t}</tspan>`).join(' ')}</text>`;
    const out = `stroke="${N}" stroke-width="${stroke * 2}" stroke-linejoin="round"`;
    return `<defs>${grads}</defs>${line(N, out + ` transform="translate(0 ${Math.round(size * 0.075)})"`)}${line(N, out)}${line('', '')}`;
};
// a "+1" popping off the runner: the game's bolt, then the number white to gold (like the game's own step numbers)
const pop = ([px, py, size, rot, text]) => {
    const id = 'p' + (gid++), tw = size * (0.62 * text.length + 0.7), th = size * 1.3, x = size * 0.66, y = th * 0.5 + size * 0.36, b = size * 0.84;
    const num = (extra) => `<text x="${x}" y="${y}" font-family="${F}" font-size="${size}" stroke="${N}" stroke-width="${size * 0.16}" stroke-linejoin="round" ${extra}>${text}</text>`;
    return `<svg style="position:absolute;left:${px}%;top:${py}%;transform:translate(-50%,-50%) rotate(${rot}deg);overflow:visible;filter:drop-shadow(0 ${size * 0.06}px ${size * 0.08}px rgba(0,0,40,.45))" width="${tw}" height="${th}" viewBox="0 0 ${tw} ${th}">`
        + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.15" stop-color="#ffffff"/><stop offset="1" stop-color="#ffd23a"/></linearGradient></defs>`
        + `<g transform="translate(0 ${th * 0.5 - size * 0.42}) scale(${b / 100})"><path d="M58 0 L14 58 L44 58 L30 100 L82 36 L52 36 L66 0 Z" fill="#3ad8ff" stroke="${N}" stroke-width="10" stroke-linejoin="round" paint-order="stroke"/><path d="M58 6 L22 54 L36 54" fill="none" stroke="#c8f6ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`
        + num(`fill="${N}" transform="translate(0 ${size * 0.06})"`) + num(`paint-order="stroke" fill="url(#${id})"`) + '</svg>';
};
// the whole overlay for a w x h cover: pops, the title (two lines on the square), the badge over it, the tagline ribbon at the bottom
function lettering(w, h, pops) {
    const sq = w < 1000, L = sq ? { badge: 38, bh: 58, t: 80, gap: 0, top: 16, st: 7 } : { badge: 50, bh: 76, t: 150, gap: 0, top: 22, st: 10 };
    const y1 = L.bh + 6 + L.t * 0.86, H = y1 + 40;
    const SAND = ['#fff8fc', '#c8a0ff'], SUN = ['#fff0a0', '#ff7eb6'];
    // (one line on both: on the square too, so Slurpzilla behind the runner isn't under it)
    const title = words([{ t: 'TAPIOCA', c: SAND }, { t: 'KEYS', c: SUN }], L.t, y1, L.st, 3);
    const tag = sq ? 40 : 66;
    return `<div id="cover" style="position:fixed;inset:0;z-index:99;pointer-events:none;overflow:hidden">${pops.map(pop).join('')}`
        + `<svg style="position:absolute;left:0;top:${L.top}px;overflow:visible;filter:drop-shadow(0 10px 18px rgba(0,0,40,.45))" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${title}</svg>`
        + `<div style="position:absolute;left:50%;top:${L.top}px;transform:translateX(-50%) rotate(-2deg);height:${L.bh}px;box-sizing:border-box;padding:${L.badge * 0.12}px ${L.bh * 0.42}px 0;border-radius:${L.bh * 0.3}px;border:${sq ? 5 : 6}px solid ${N};background:linear-gradient(90deg,#ff6aa8 0%,#b07ae8 50%,#6ab8ff 100%);box-shadow:0 ${sq ? 6 : 8}px 0 ${N},0 12px 22px rgba(40,10,0,.4);display:flex;align-items:center;gap:${L.bh * 0.2}px;font-family:${F};font-size:${L.badge}px;line-height:1;color:#fff;white-space:nowrap;text-shadow:0 3px 0 rgba(0,40,40,.55)"><span style="color:#ffe24a">+1 SPEED</span><span>· BOBA ESCAPE</span></div>`
        + `<div style="position:absolute;left:50%;bottom:${sq ? 22 : 34}px;transform:translateX(-50%);white-space:nowrap;font-family:${F};font-size:${tag}px;line-height:1;padding:${tag * 0.26}px ${tag * 0.55}px ${tag * 0.12}px;border-radius:${tag * 0.32}px;background:linear-gradient(rgba(120,60,150,.95),rgba(76,34,104,.95));border:${sq ? 5 : 6}px solid #ffd23a;box-shadow:0 8px 0 ${N},0 14px 26px rgba(30,10,0,.5);color:#fff;letter-spacing:.02em">${sq ? '' : 'ESCAPE THE KEYS · '}<span style="color:#ff6a5a">RUN</span> FROM SLURPZILLA!</div></div>`;
}

// ----- the shots (posed: see below) -----
const SHOTS = [
    { w: 1920, h: 1080, name: 'cover-1920x1080.png', start: -36, cam: [Math.PI - 0.2, 0.15, 14.5], gap: 8.5, off: 5.2,
        pops: [[16, 52, 118, -8, '+1'], [83, 50, 96, 7, '+1'], [10, 73, 78, -5, '+1'], [90, 70, 70, 6, '+1']] },
    { w: 800, h: 800, name: 'cover-800x800.png', start: -36, cam: [Math.PI - 0.24, 0.19, 15.5], gap: 8.2, off: 4.6,
        pops: [[13, 56, 76, -9, '+1'], [87, 54, 64, 8, '+1']] },
];
try {
    for (const s of SHOTS.filter((x) => !process.env.ONLY || String(x.w) === process.env.ONLY)) {
        const page = await open(browser, 'http://localhost:5803/', { w: s.w, h: s.h, dpr: 1, q: 'high', uid: 'cover' + s.w + Date.now() });
        // a posed shot: Stage 1 (nothing there chases), the runner sprinting towards the camera, Clackjaw placed roaring behind them; the
        // daily reward claimed first so nothing pops up
        await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); window.__noFloat = true; q.give({ lv: 4, steps: 10000 }); q.send('daily', {}); });
        await sleep(2500);
        await qa(page, () => {
            const q = window.__qa; q.close(); q.close();
            const me = q.me(); if (me && me.label) me.label.visible = false;
            for (const sel of ['#hud', '#touch', '#toasts', '#bigText', '#popup', '#winPop', '#lvlUp', '#fps', '#tips', '#wallBar', '#revive', '#padHint', '#promptBtn', '#flyLayer', '#flash', '#modal', '#confirm', '#dark', '#veil', '#jaws', '#countdown', '#speedLines']) { const e = document.querySelector(sel); if (e) e.style.display = 'none'; }
            document.querySelector('#view').style.filter = 'brightness(1.04) contrast(1.05) saturate(1.12)';
        });
        const got = await page.evaluate(async (s) => {
            const q = window.__qa;
            q.camFree(true);
            q.teleport(0, 0, s.start, Math.PI);
            q.look(s.cam[0], s.cam[1], s.cam[2]);
            await new Promise((r) => setTimeout(r, 1200));
            const t0 = performance.now();
            q.key('KeyS', true);
            return await new Promise((res) => {
                const f = () => {
                    const b = q.P.b, t = performance.now() / 1000, el = performance.now() - t0, fx = q.view().hazards;
                    q.look(s.cam[0], s.cam[1], s.cam[2]);
                    fx.chaser(true, b.x + s.off, b.z + s.gap, 0, t, 'burst');
                    const m = q.me(), phase = m && m.blox && m.blox.motion ? m.blox.motion.anim.loco.phase : 0;
                    const goodStride = [0.9, 3.95].some((x) => { const d = Math.abs(phase - x); return Math.min(d, Math.PI * 2 - d) < 0.2; });
                    if ((el > 330 && goodStride) || el > 620) {
                        // hold this frame: the game's next one is kept back (and given back after the screenshot)
                        window.__raf = window.requestAnimationFrame; window.__held = [];
                        window.requestAnimationFrame = (cb) => { window.__held.push(cb); return 0; };
                        return res({ z: +b.z.toFixed(1), el: Math.round(el) });
                    }
                    requestAnimationFrame(f);
                };
                requestAnimationFrame(f);
            });
        }, s);
        await sleep(150);
        await page.evaluate((html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d.firstChild); }, lettering(s.w, s.h, s.pops));
        await page.evaluate(() => document.fonts.ready);
        await sleep(300);
        await page.screenshot({ path: path.join(dir, s.name), type: 'png' });
        console.log('wrote', s.name, JSON.stringify(got), page.errors);
        await page.evaluate(() => { if (window.__raf) window.requestAnimationFrame = window.__raf; for (const cb of window.__held || []) requestAnimationFrame(cb); window.__qa.key('KeyS', false); });
        await page.close();
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
