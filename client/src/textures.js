// Procedural textures (all drawn here, nothing downloaded): tileable noise built once from periodic value noise and cellular noise,
// and the surfaces made from it: clean painted plaster, honey-oak planks, pastel subway tiles (the wainscot), a checker of floor tiles,
// a detail sheet for props and creatures.
// Each is made the first time it's asked for and kept (a world rebuilt reuses it).
import { T, renderer } from './engine.js';

const mod = (a, n) => ((a % n) + n) % n;
const hashI = (i, j, s) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 982451653); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sm = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// periodic value noise: x, y in lattice units, the lattice repeating every px, py
function vnoise(x, y, px, py, s) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const x0 = mod(xi, px), x1 = mod(xi + 1, px), y0 = mod(yi, py), y1 = mod(yi + 1, py);
    const a = hashI(x0, y0, s), b = hashI(x1, y0, s), c = hashI(x0, y1, s), d = hashI(x1, y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// a tileable field of fractal noise, N x N, its lowest octave `base` cells across, `oct` octaves, each `gain` as strong
function field(N, base, oct, seed, gain) {
    const out = new Float32Array(N * N);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
        const f = base << o;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] += amp * vnoise(x / N * f, y / N * f, f, f, seed + o * 31);
        tot += amp; amp *= gain ?? 0.55;
    }
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < out.length; i++) { out[i] /= tot; if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
    // (stretched to the full 0..1: the octaves averaged bunch round the middle)
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo || 1);
    return out;
}
const N0 = 256;
let F = null;
// the three fields every texture here reads: fine (grain), mid (mottling), low (broad patches)
export function noiseFields() {
    if (!F) F = { fine: field(N0, 32, 3, 11, 0.6), mid: field(N0, 8, 4, 47, 0.55), low: field(N0, 3, 4, 83, 0.55) };
    return F;
}
// a field read at u, v (in tiles; wraps), smoothly between its texels (N0 a power of two: wrapped with a mask, called a million times)
export function at(f, u, v) {
    const x = u * N0, y = v * N0, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, M = N0 - 1;
    const x0 = xi & M, x1 = (xi + 1) & M, r0 = (yi & M) * N0, r1 = ((yi + 1) & M) * N0;
    const a = f[r0 + x0], b = f[r0 + x1], c = f[r1 + x0], d = f[r1 + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const ANISO = () => Math.min(8, renderer.capabilities.getMaxAnisotropy());
const dataTex = (data, N, aniso) => {
    const t = new T.DataTexture(data, N, N, T.RGBAFormat, T.UnsignedByteType);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = aniso ?? ANISO(); t.colorSpace = T.NoColorSpace; t.needsUpdate = true;
    return t;
};
const canvasTex = (cv, aniso) => {
    const t = new T.CanvasTexture(cv);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso ?? ANISO();
    return t;
};

// ----- the detail sheet (props, creatures): R stone (speckles and pits), G grime in blotches, B fibres and streaks running up and
// down, A fine grain -----
let grainT = null;
export function grainNoise() {
    if (grainT) return grainT;
    const N = 256, f = noiseFields(), d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, o = (y * N + x) * 4;
        const speck = at(f.fine, u * 2 + 0.2, v * 2 + 0.6), pit = hashI(x >> 1, y >> 1, 91);
        d[o] = Math.round(clamp01(0.2 + speck * 0.75 + at(f.mid, u, v) * 0.15 - (pit > 0.965 ? 0.5 : 0)) * 255);
        d[o + 1] = Math.round(clamp01(sm(0.3, 0.78, at(f.low, u + 0.37, v + 0.11) * 0.62 + at(f.mid, u * 2, v * 2) * 0.38)) * 255);
        d[o + 2] = Math.round(clamp01(at(f.fine, u * 6 + at(f.mid, u, v) * 0.1, v) * 0.7 + at(f.mid, u * 5, v + 0.3) * 0.3) * 255);
        d[o + 3] = Math.round(clamp01(hashI(x, y, 17) * 0.45 + at(f.fine, u * 4, v * 4) * 0.55) * 255);
    }
    grainT = dataTex(d, N);
    return grainT;
}

// ----- the surfaces (albedo, light: the wall's own colour tints them, except the tiles, which carry their own pastel). One tile of the
// plaster is 8 x 8 studs, of the planks 4 x 4 studs (a plank a stud wide), of the floor tiles 12 x 12, of the subway tiles 4 x 4 (two
// tiles across, four rows) -----
const paint = (N, fn) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), img = x.createImageData(N, N), d = img.data, out = [0, 0, 0];
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
        fn(px / N, py / N, px, py, out);
        const o = (py * N + px) * 4;
        d[o] = out[0] < 0 ? 0 : out[0] > 255 ? 255 : out[0]; d[o + 1] = out[1] < 0 ? 0 : out[1] > 255 ? 255 : out[1]; d[o + 2] = out[2] < 0 ? 0 : out[2] > 255 ? 255 : out[2]; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return [c, x];
};
const seeded = (s) => { let a = s >>> 0 || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };

const cache = new Map();
// clean painted plaster: a soft roller-mottle, a fine tooth, nothing else (no paper, stains or grime)
export function plasterTexture(low) {
    const key = 'plaster' + (low ? '-l' : '');
    if (cache.has(key)) return cache.get(key);
    const N = low ? 256 : 512, f = noiseFields();
    const [cv] = paint(N, (u, v, px, py, out) => {
        const m = at(f.mid, u, v), l = at(f.low, u + 0.21, v + 0.67), g = at(f.fine, u * 3, v * 3), g2 = at(f.fine, u * 9 + 0.5, v * 9);
        const val = 243 + (m - 0.5) * 10 + (l - 0.5) * 9 + (g - 0.5) * 6 + (g2 - 0.5) * 4;
        out[0] = val; out[1] = val - 1; out[2] = val - 2;
    });
    const t = canvasTex(cv);
    cache.set(key, t);
    return t;
}
// honey-oak planks: four a tile across, each its own tone, long soft grain, a few round knots, a fine seam with a lit edge. Neutral warm:
// the vertex colour makes it oak, bamboo, driftwood or dark lacquer
export function woodTexture(low) {
    const key = 'wood' + (low ? '-l' : '');
    if (cache.has(key)) return cache.get(key);
    const N = low ? 256 : 512, f = noiseFields(), R = seeded(4129);
    const planks = [];
    for (let i = 0; i < 4; i++) planks.push({ tone: 0.93 + R() * 0.1, off: R(), knot: R() > 0.55 ? [0.3 + R() * 0.4, R()] : null, kr: 0.07 + R() * 0.04 });
    const [cv] = paint(N, (u, v, px, py, out) => {
        const pi = Math.floor(u * 4), pu = u * 4 - pi, P = planks[pi & 3];
        let wu = pu + (at(f.low, u + P.off, v) - 0.5) * 0.5 + (at(f.mid, u * 2 + P.off, v) - 0.5) * 0.12;
        let kd = 9;
        if (P.knot) {
            let dv = v - P.knot[1]; dv -= Math.round(dv);
            const dx = pu - P.knot[0], dy = dv * 4 * 0.45;
            kd = Math.hypot(dx, dy) / P.kr;
            wu += Math.sign(dx || 1) * 0.12 * Math.exp(-kd * kd * 0.35);
        }
        const rings = wu * (4 + P.off * 3) + P.off * 7, fr = rings - Math.floor(rings);
        const line = sm(0.0, 0.2, fr) * (1 - sm(0.5, 0.98, fr));
        const fib = at(f.fine, u * 22 + P.off, v);
        let val = (232 + (at(f.mid, u + P.off, v) - 0.5) * 20) * P.tone - line * 22 + (fib - 0.5) * 18;
        if (kd < 1.5) { const core = 1 - sm(0.4, 1.0, kd), ring = Math.sin(kd * 11) * 0.5 + 0.5; val -= core * 46 + (1 - sm(1, 1.5, kd)) * ring * 12; }
        // the seam between planks: a thin amber line, and a lit edge just inside the one to its right
        const edge = Math.min(pu, 1 - pu) * 128;
        if (edge < 1.5) val *= 0.72; else if (pu < 0.5 && edge < 4) val += 8 * (1 - (edge - 1.5) / 2.5);
        out[0] = val * 1.02; out[1] = val * 0.985; out[2] = val * 0.95;
    });
    const t = canvasTex(cv);
    cache.set(key, t);
    return t;
}
// pastel subway tiles, 2 across and 4 rows a tile (2 x 1 studs each), laid in running bond: a tile's face in the given colour (each a
// breath lighter or darker), a rounded bevel lit at its top left, a thin cream grout, a glossy streak painted on some (not a reflection)
export function tileTexture(low, hex) {
    const key = 'tile' + (low ? '-l' : '') + '-' + hex;
    if (cache.has(key)) return cache.get(key);
    const N = low ? 256 : 512, f = noiseFields(), c0 = new T.Color(hex), tw = N / 2, th = N / 4, gr = Math.max(1.5, N / 170);
    const base = [c0.r * 255, c0.g * 255, c0.b * 255], grout = [base[0] * 0.28 + 255 * 0.72, base[1] * 0.28 + 255 * 0.72, base[2] * 0.28 + 255 * 0.72];
    const [cv] = paint(N, (u, v, px, py, out) => {
        const row = Math.floor(py / th), off = row & 1 ? tw / 2 : 0, qx = (px + off) % tw, qy = py % th, col = Math.floor((px + off) / tw);
        const dx = Math.min(qx, tw - 1 - qx), dy = Math.min(qy, th - 1 - qy), d = Math.min(dx, dy);
        if (d < gr * 0.5) { out[0] = grout[0]; out[1] = grout[1]; out[2] = grout[2]; return; }
        const id = hashI(col, row, 3), k = 0.96 + id * 0.08 + (at(f.fine, u * 5, v * 5) - 0.5) * 0.03;
        // the bevel: lit along the top and left, shaded along the bottom and right
        const bev = 1 - sm(gr, gr * 4.5, d), lit = (qx < tw - 1 - qx && dx <= dy) || (qy < th - 1 - qy && dy < dx) ? 1 : -1;
        let kk = k * (1 + bev * lit * 0.12);
        // a glossy streak: a soft diagonal band near the top left of some tiles
        if (id > 0.45) kk += 0.1 * Math.max(0, 1 - Math.abs((qx / tw) * 0.7 - (qy / th) * 0.55 - 0.1) * 5) * (1 - sm(0.2, 0.55, qy / th));
        out[0] = base[0] * kk; out[1] = base[1] * kk; out[2] = base[2] * kk;
    });
    const t = canvasTex(cv);
    cache.set(key, t);
    return t;
}
// big soft floor tiles: 4 x 4 of them a 12-stud tile (3 studs each), a light grout, a bevel; neutral (the vertex colour is the pastel)
export function flagstoneTexture(low) {
    const key = 'flag' + (low ? '-l' : '');
    if (cache.has(key)) return cache.get(key);
    const N = low ? 256 : 512, f = noiseFields(), ts = N / 4, gr = Math.max(2, N / 120);
    const [cv] = paint(N, (u, v, px, py, out) => {
        const qx = px % ts, qy = py % ts, dx = Math.min(qx, ts - 1 - qx), dy = Math.min(qy, ts - 1 - qy), d = Math.min(dx, dy), ti = Math.floor(px / ts), tj = Math.floor(py / ts);
        if (d < gr * 0.5) { out[0] = 206; out[1] = 202; out[2] = 204; return; }
        const k = 0.97 + hashI(ti, tj, 11) * 0.05 + (at(f.fine, u * 4, v * 4) - 0.5) * 0.03 + (at(f.mid, u * 2, v * 2) - 0.5) * 0.03;
        const bev = 1 - sm(gr, gr * 5, d), lit = (qx < ts - 1 - qx && dx <= dy) || (qy < ts - 1 - qy && dy < dx) ? 1 : -1;
        const val = 246 * k * (1 + bev * lit * 0.06);
        out[0] = val; out[1] = val - 1; out[2] = val - 1;
    });
    const t = canvasTex(cv);
    cache.set(key, t);
    return t;
}
