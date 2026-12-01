// Page load on a bad connection: the production build, served by the game server from client/dist, a cold cache, Chrome's network
// throttled to "Slow 3G" (400 kbps down and up, 400 ms latency) and "Fast 3G" (1.6 Mbps down, 750 kbps up, 150 ms), the CPU throttled
// like a cheap phone (LOAD_CPU, 4x by default). Measured: when the loading screen shows (first contentful paint), when the game
// is playable (the loading screen gone, joined), what crossed the wire (bytes by host and kind), the longest the loading bar sat still.
//   node tests/load.mjs [slow3g|fast3g|none]      (LOAD_CPU=1 for none, LOAD_OUT=name, LOAD_BUILD=0 to skip the build)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { startServer, stopAll, launch, sleep, OUT, TEST_PORT, ROOT } from './lib.mjs';

const NETS = {
    slow3g: { label: 'Slow 3G (400 kbps, 400 ms)', down: 400 * 1000 / 8, up: 400 * 1000 / 8, latency: 400 },
    fast3g: { label: 'Fast 3G (1.6 Mbps, 150 ms)', down: 1600 * 1000 / 8, up: 750 * 1000 / 8, latency: 150 },
    none: { label: 'no throttle', down: -1, up: -1, latency: 0 },
};
const want = process.argv[2] ? [process.argv[2]] : ['slow3g', 'fast3g'];
const CPU = +(process.env.LOAD_CPU || 4);
if (process.env.LOAD_BUILD !== '0') execSync('npm run build', { cwd: ROOT, stdio: 'ignore' });
await startServer(TEST_PORT, {});
// (the server makes its compressed files in the first seconds; a real visitor never comes that early)
await sleep(+(process.env.LOAD_WARM || 9000));
const browser = await launch();
const out = {};
const kind = (u) => (/\/assets\/.*\.js/.test(u) ? 'game js' : /three@/.test(u) ? 'three.js (CDN)' : /legion-sdk/.test(u) ? 'Bloxity SDK' : /fonts\.(googleapis|gstatic)/.test(u) ? 'fonts' : /localhost/.test(u) && /\.html|\/$/.test(u.split('?')[0]) ? 'page' : /matchmake|resolve|v1\//.test(u) ? 'matchmaking' : 'other');
try {
    for (const key of want) {
        const N = NETS[key];
        const ctx = await browser.createBrowserContext();
        const page = await ctx.newPage();
        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const errors = [];
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
        await page.evaluateOnNewDocument(() => {
            window.__paints = []; window.__bar = [];
            try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__paints.push([e.name, Math.round(e.startTime)]); }).observe({ type: 'paint', buffered: true }); } catch (e) { /* not here */ }
            // the loading bar and its words, every change (an honest bar moves; one that sat still for seconds looks frozen)
            addEventListener('DOMContentLoaded', () => {
                const bar = document.querySelector('#loadBar'), txt = document.querySelector('#loading');
                let last = '';
                const snap = () => { const v = (bar ? bar.style.width : '') + '|' + (txt ? txt.textContent : ''); if (v !== last) { last = v; window.__bar.push([Math.round(performance.now()), v]); } };
                new MutationObserver(snap).observe(document.documentElement, { attributes: true, childList: true, subtree: true, characterData: true, attributeFilter: ['style'] });
                snap();
            });
        });
        const c = await page.createCDPSession();
        await c.send('Network.enable');
        await c.send('Network.setCacheDisabled', { cacheDisabled: true });
        await c.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: N.down, uploadThroughput: N.up, latency: N.latency });
        if (CPU > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
        const reqs = new Map(), done = [];
        c.on('Network.requestWillBeSent', (e) => reqs.set(e.requestId, { url: e.request.url, at: e.timestamp }));
        c.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) done.push({ url: r.url, bytes: e.encodedDataLength, ms: Math.round((e.timestamp - r.at) * 1000) }); });
        const t0 = Date.now();
        // (a bounded wait: the game is "playable" when its loading screen is gone)
        await page.goto('http://localhost:' + TEST_PORT + '/', { waitUntil: 'domcontentloaded', timeout: 300000 });
        const tCommit = Date.now() - t0;
        let playable = null;
        try { await page.waitForFunction(() => { const s = document.querySelector('#start'); return s && s.hidden; }, { timeout: 280000, polling: 250 }); playable = (Date.now() - t0) / 1000; } catch (e) { /* never */ }
        const paints = await page.evaluate(() => window.__paints), bar = await page.evaluate(() => window.__bar);
        const hud = await page.evaluate(() => !document.querySelector('#hud').hidden);
        // the longest the bar and its words stood still while the game was loading
        let still = 0, from = 0;
        for (let i = 1; i < bar.length; i++) { const d = bar[i][0] - bar[i - 1][0]; if (d > still) { still = d; from = bar[i - 1][0]; } }
        const by = {};
        for (const d of done) { const k = kind(d.url); by[k] = by[k] || { n: 0, bytes: 0 }; by[k].n++; by[k].bytes += d.bytes; }
        const total = done.reduce((a, d) => a + d.bytes, 0);
        const cdn = done.filter((d) => /three@/.test(d.url)).map((d) => d.url.split('/').slice(-2).join('/') + ' ' + Math.round(d.bytes / 1024) + ' KB, ' + d.ms + ' ms');
        const fcp = (paints.find((p) => p[0] === 'first-contentful-paint') || [])[1];
        out[key] = { net: N.label, cpu: CPU, commitMs: tCommit, fcpMs: fcp, playableS: playable, hud, totalKB: Math.round(total / 1024), byKind: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.n + ' files, ' + Math.round(v.bytes / 1024) + ' KB'])), longestBarStillMs: still, stillFrom: from, barSteps: bar.length, requests: done.length, errors: errors.slice(0, 4), cdn };
        console.log(key + ' (' + N.label + ', CPU ' + CPU + 'x): loading screen at ' + fcp + ' ms, playable at ' + (playable === null ? 'NEVER' : playable.toFixed(1) + ' s') + ', ' + Math.round(total / 1024) + ' KB over ' + done.length + ' requests; longest still bar ' + still + ' ms (from ' + from + ')');
        console.log('   ' + JSON.stringify(out[key].byKind));
        console.log('   three.js files: ' + cdn.join(' | '));
        if (errors.length) console.log('   errors', errors.slice(0, 3));
        await ctx.close();
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
fs.writeFileSync(path.join(OUT, (process.env.LOAD_OUT || 'load') + '.json'), JSON.stringify(out, null, 1));
process.exit(0);
