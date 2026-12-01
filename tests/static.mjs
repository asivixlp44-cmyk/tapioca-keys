// How the server hands out the built client (server/src/static.js): compressed (brotli, else gzip), the hashed files in /assets/ cached for
// good, the page revalidated every time (an ETag and a 304), the fonts for a month, nothing compressed that is already. Needs client/dist
// (npm run build). Run: node tests/static.mjs
import fs from 'node:fs';
import path from 'node:path';
import { startServer, stopAll, ROOT, TEST_PORT } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const dist = path.join(ROOT, 'client', 'dist'), assets = fs.readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.js'));
const big = assets.map((f) => [f, fs.statSync(path.join(dist, 'assets', f)).size]).sort((a, b) => b[1] - a[1])[0];
await startServer(TEST_PORT, {});
const base = 'http://localhost:' + TEST_PORT;
// (fetch decodes a body by itself: the raw bytes are what's counted, so the headers and the sizes are read with the encoding left alone)
const get = async (url, enc, extra) => { const r = await fetch(base + url, { headers: { 'accept-encoding': enc, ...(extra || {}) } }); const b = Buffer.from(await r.arrayBuffer()); return { r, h: (k) => r.headers.get(k), size: +r.headers.get('content-length') || b.length, b }; };
try {
    const html = await get('/', 'br');
    check(html.r.status === 200 && html.h('content-encoding') === 'br' && /text\/html/.test(html.h('content-type')), 'the page: brotli, ' + html.h('content-length') + ' bytes (' + fs.statSync(path.join(dist, 'index.html')).size + ' raw)');
    check(html.h('cache-control') === 'no-cache' && !!html.h('etag') && /Accept-Encoding/i.test(html.h('vary')), 'the page is revalidated every time: Cache-Control ' + html.h('cache-control') + ', ETag, Vary');
    const again = await get('/', 'br', { 'if-none-match': html.h('etag') });
    check(again.r.status === 304, 'and a revisit is a 304 with no body');
    const js = await get('/assets/' + big[0], 'br');
    check(js.h('content-encoding') === 'br' && js.size < big[1] * 0.4, 'the biggest script (' + big[0] + '): brotli, ' + js.size + ' of ' + big[1] + ' bytes');
    check(/immutable/.test(js.h('cache-control')) && /max-age=31536000/.test(js.h('cache-control')), 'a hashed file is cached for good: ' + js.h('cache-control'));
    // (fetch decodes the body itself: what it hands back must be the file)
    check(js.b.equals(fs.readFileSync(path.join(dist, 'assets', big[0]))), 'and what comes back is the file');
    const gz = await get('/assets/' + big[0], 'gzip, deflate');
    check(gz.h('content-encoding') === 'gzip' && gz.b.equals(fs.readFileSync(path.join(dist, 'assets', big[0]))), 'a browser that takes only gzip gets gzip: ' + gz.size + ' bytes');
    const plain = await get('/assets/' + big[0], 'identity');
    check(!plain.h('content-encoding') && plain.size === big[1], 'one that takes nothing gets the file as it is');
    const font = await get('/fonts/fredoka-latin.woff2', 'br');
    check(font.r.status === 200 && !font.h('content-encoding') && /max-age=2592000/.test(font.h('cache-control')) && /font\/woff2/.test(font.h('content-type')), 'the fonts are served as they are (already compressed), cached for a month: ' + font.h('cache-control'));
    const all = fs.readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.js'));
    let raw = 0, comp = 0;
    for (const f of all) { raw += fs.statSync(path.join(dist, 'assets', f)).size; comp += (await get('/assets/' + f, 'br')).size; }
    check(comp < raw * 0.4, 'all ' + all.length + ' scripts: ' + Math.round(raw / 1024) + ' KB become ' + Math.round(comp / 1024) + ' KB');
    const trav = await fetch(base + '/..%2f..%2fserver%2fpackage.json', { headers: { 'accept-encoding': 'br' } });
    check(trav.status !== 200 || !/tapioca-keys-server/.test(await trav.text()), 'no way out of the folder');
    const health = await fetch(base + '/health').then((r) => r.json());
    check(health.game === 'tapioca-keys', 'the game routes still answer (/health)');
} catch (e) { console.error(e); fails++; } finally { stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
