// Slurpzilla (our own): a giant, angry boba cup who waddles after you down the halls. A cup of milk tea (each world tints its tea: taro lavender-milk, matcha green, mango orange, a starry indigo with sparkles),
// dark tapioca pearls painted at the bottom of it, a creamy foam band under a dome lid, a fat candy-striped straw poking out of the lid
// that wobbles as he runs, big googly eyes (the pupils slosh about inside them) under thick angry brows, and a wide wobbly mouth full of
// square teeth on the cup's front that chomps with every step (and snaps when he lunges), stubby arms with round mitts, short legs on
// squishy shoes, a waddling hop. About 10 studs tall (his lid under 10: the chase camera looks over him; only the straw pokes higher).
// Sculpted forms, all one geometry: every vertex says which part it is, where that part turns and what it's made of (aPart, aC, aMat,
// aW), so the waddle, the straw's wobble, the googly pupils, the chomping jaw and the breathing are all in the vertex shader, and the
// pearls, the foam, the painted shine and the sparkles in the fragment shader: the whole monster is one draw, its pose a few uniforms.
// Local space: his reach (where his mitts get you) at the origin on the floor, facing -z (north), his body behind (+z).
import { T } from './engine.js';
import { nearFade } from './geo.js';
import { CU } from './clock.js';
import * as FX from './fx.js';

// each world's Slurpzilla: tea (the cup), teaDk (its shaded foot), foam (the cream under the lid), pearl (the tapioca), lid, strawA / strawB
// (the candy stripes), mitt (hands), shoe, cheek (blush), mouth (inside), lip, tongue, tooth, brow, eye, spark (starry sparkles), glowK
// (how much he lights himself: the night world's)
const LOOKS = {
    hazard: { tea: 0xcbaaf2, teaDk: 0x9a78d0, foam: 0xfff3e6, pearl: 0x2c1a10, lid: 0xfbf4ff, strawA: 0xff7eb6, strawB: 0xffffff, mitt: 0xfffaf2, shoe: 0xffd0e4, cheek: 0xff8fb8, mouth: 0x5c1a2e, lip: 0xe05a7a, tongue: 0xff7a9c, tooth: 0xfffaf0, brow: 0x4a2a1c, eye: 0xffffff, spark: 0, glowK: 0.2 },
    cryo: { tea: 0xb2d98a, teaDk: 0x82b058, foam: 0xfffaf0, pearl: 0x2a1c10, lid: 0xf8fff0, strawA: 0xff8fa8, strawB: 0xffffff, mitt: 0xfffaf2, shoe: 0xffe0b8, cheek: 0xff8fa8, mouth: 0x4e2020, lip: 0xe0607a, tongue: 0xff7f94, tooth: 0xfffaf0, brow: 0x3e2a16, eye: 0xffffff, spark: 0, glowK: 0.2 },
    biolab: { tea: 0xffb84e, teaDk: 0xe08a22, foam: 0xfff6dc, pearl: 0x2c1a0e, lid: 0xfffaf0, strawA: 0x3ac8c0, strawB: 0xffffff, mitt: 0xfffaf2, shoe: 0xa8ece6, cheek: 0xff7a7a, mouth: 0x5a1a1a, lip: 0xe05a5a, tongue: 0xff8070, tooth: 0xfffaf0, brow: 0x4a2814, eye: 0xffffff, spark: 0, glowK: 0.2 },
    void: { tea: 0x6a5ac8, teaDk: 0x40338e, foam: 0xd8ccff, pearl: 0x140c24, lid: 0xe0d8ff, strawA: 0x6af0ff, strawB: 0xff8ad8, mitt: 0xf4eeff, shoe: 0xc8b4ff, cheek: 0xff8ad8, mouth: 0x2a1048, lip: 0xff6ac0, tongue: 0xff7ac8, tooth: 0xfff4ff, brow: 0x2a1850, eye: 0xffffff, spark: 1, glowK: 0.42 },
};
export const scorpionLook = (Wd) => LOOKS[Wd && Wd.id] || LOOKS.hazard;
// the parts: 0 the cup (lid and all), 1 / 2 the legs (left / right), 3 / 4 the arms, 5 the straw, 6 the lower teeth (they ride the jaw),
// 7 a pupil (aC: its eye's middle), 8 the mouth's inside (the cavity, the lower lip, the tongue: squashed about the upper lip by the
// jaw; aC.y: the upper lip there), 9 an angry brow (aC: its middle), 10 the sleeper's Zs
// what a vertex is made of (aMat): 0 the tea (pearls, foam, shine), 1 shiny pale plastic (lid), 2 plain soft, 3 an eye (dark rim), 4 sparkle-free plain
const TEA = 0, LID = 1, PLAIN = 2, EYEW = 3;

// ----- a little sculpting kit: smooth-shaded ellipsoids, tapered tubes along curves, lathed cups, flat-shaded frusta, their colour worked
// out per vertex -----
const tc = new T.Color(), tc2 = new T.Color();
const add = (a, b, k) => [a[0] + b[0] * (k ?? 1), a[1] + b[1] * (k ?? 1), a[2] + b[2] * (k ?? 1)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function frame(ez) { let ex = cross([0, 1, 0], ez); if (Math.hypot(...ex) < 1e-3) ex = [1, 0, 0]; ex = norm(ex); return [ex, norm(cross(ez, ex))]; }
const mixHex = (a, b, k) => tc2.set(a).lerp(tc.set(b), Math.max(0, Math.min(1, k))).getHex();
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// (the kit)
export class Sculpt {
    constructor(dy) { this.p = []; this.n = []; this.c = []; this.g = []; this.a = []; this.cen = []; this.m = []; this.w = []; this.dy = dy || 0; }
    vert(P, N, c, g, part, pv, mat, w) {
        // (the sleeper sits lower: everything but his legs)
        const d = part === 1 || part === 2 ? 0 : this.dy;
        this.p.push(P[0], P[1] + d, P[2]); this.n.push(N[0], N[1], N[2]); tc.set(c); this.c.push(tc.r, tc.g, tc.b); this.g.push(g || 0); this.a.push(part); this.cen.push(pv[0], pv[1] + d, pv[2]); this.m.push(mat || 0); this.w.push(w || 0);
    }
    // one triangle, wound to face the way its vertices' normals do
    tri(A, B, C, part, pv, mat) {
        const f = cross(sub(B.P, A.P), sub(C.P, A.P)), s = dot(f, add(add(A.N, B.N), C.N)) < 0;
        for (const v of s ? [A, C, B] : [A, B, C]) this.vert(v.P, v.N, v.c, v.g, part, v.pv || pv, mat, v.w);
    }
    // an ellipsoid round C with axes ex, ey, ez (unit) and radii rx, ry, rz; its cross-section scaled from tA at the -ez end to tB at
    // the +ez end (a tapered segment); nu sides round, nv rings along; col(lx, ly, lz, ny) -> colour, glow(lx, ly, lz) -> 0/1
    blob(C, ex, ey, ez, rx, ry, rz, tA, tB, nu, nv, col, glow, part, pv, mat, w) {
        const V = [];
        for (let j = 0; j <= nv; j++) {
            const th = j / nv * Math.PI, lz = -Math.cos(th), s = Math.sin(th), tp = tA + (tB - tA) * (lz + 1) / 2, row = [];
            for (let i = 0; i <= nu; i++) {
                const ph = i / nu * Math.PI * 2, lx = s * Math.cos(ph), ly = s * Math.sin(ph);
                const px = lx * rx * tp, py = ly * ry * tp, pz = lz * rz;
                const P = [C[0] + ex[0] * px + ey[0] * py + ez[0] * pz, C[1] + ex[1] * px + ey[1] * py + ez[1] * pz, C[2] + ex[2] * px + ey[2] * py + ez[2] * pz];
                const nx = lx / (rx * tp || 1), ny = ly / (ry * tp || 1), nz = lz / rz;
                const N = norm([ex[0] * nx + ey[0] * ny + ez[0] * nz, ex[1] * nx + ey[1] * ny + ez[1] * nz, ex[2] * nx + ey[2] * ny + ez[2] * nz]);
                row.push({ P, N, c: col(lx, ly, lz, N[1]), g: glow ? glow(lx, ly, lz) : 0, w });
            }
            V.push(row);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
            const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i + 1], d = V[j + 1][i];
            if (j > 0) this.tri(a, b, c, part, pv, mat);
            if (j < nv - 1) this.tri(a, c, d, part, pv, mat);
        }
    }
    // a tube along points, its radius at each, nu sides; col(f along 0..1, a round) -> colour; pv: a pivot, or a function of the ring
    tube(pts, rad, nu, col, part, pv, mat, w) {
        const n = pts.length, rings = [];
        let prevX = null;
        for (let k = 0; k < n; k++) {
            const t = norm(sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
            let [ex, ey] = frame(t);
            if (prevX) { const d = dot(prevX, t); ex = norm(add(prevX, t, -d)); ey = norm(cross(t, ex)); }
            prevX = ex;
            const f = k / (n - 1), ring = [], pk = typeof pv === 'function' ? pv(k) : pv;
            for (let i = 0; i <= nu; i++) {
                const a = i / nu * Math.PI * 2, d = add(add([0, 0, 0], ex, Math.cos(a)), ey, Math.sin(a));
                ring.push({ P: add(pts[k], d, rad[k]), N: rad[k] > 0.001 ? d : t, c: col(f, a, d), pv: pk, w: typeof w === 'function' ? w(f) : (w || 0) });
            }
            rings.push(ring);
        }
        for (let k = 0; k < n - 1; k++) for (let i = 0; i < nu; i++) {
            const a = rings[k][i], b = rings[k][i + 1], c = rings[k + 1][i + 1], d = rings[k + 1][i];
            if (rad[k] > 0.001) this.tri(a, b, c, part, pv, mat);
            if (rad[k + 1] > 0.001) this.tri(a, c, d, part, pv, mat);
        }
    }
    // a surface of revolution about the cup's axis from a profile [[r, y], ...] (bottom to top), nu sides; col(r, y, a) -> colour
    lathe(prof, nu, col, part, pv, mat) {
        const rows = [], n = prof.length;
        for (let k = 0; k < n; k++) {
            const [r, y] = prof[k], p0 = prof[Math.max(0, k - 1)], p1 = prof[Math.min(n - 1, k + 1)], l = Math.hypot(p1[1] - p0[1], p1[0] - p0[0]) || 1, nr = (p1[1] - p0[1]) / l, ny = -(p1[0] - p0[0]) / l, ring = [];
            for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); ring.push({ P: [r * s, y, CZ - r * c], N: [nr * s, ny, -nr * c], c: col(r, y, a) }); }
            rows.push(ring);
        }
        for (let k = 0; k < n - 1; k++) for (let i = 0; i < nu; i++) {
            const a = rows[k][i], b = rows[k][i + 1], c = rows[k + 1][i + 1], d = rows[k + 1][i];
            if (prof[k][0] > 1e-3) this.tri(a, b, c, part, pv, mat);
            if (prof[k + 1][0] > 1e-3) this.tri(a, c, d, part, pv, mat);
        }
    }
    // a flat quad a, b, c, d facing n (wound to suit), one colour
    quad(a, b, c, d, n, col, g, part, pv, mat) {
        const A = { P: a, N: n, c: col, g }, B = { P: b, N: n, c: col, g }, C = { P: c, N: n, c: col, g }, D = { P: d, N: n, c: col, g };
        this.tri(A, B, C, part, pv, mat); this.tri(A, C, D, part, pv, mat);
    }
    // a frustum along ez from its base (at C - ez * hz, half sizes hx across ex, hy across ey) to its top (at C + ez * hz, the sizes times
    // top): a tooth, a block. Flat-shaded
    tbox(C, ex, ey, ez, hx, hy, hz, top, col, part, pv, mat, w) {
        const P = (sx, sy, sd) => { const k = sd > 0 ? top : 1; return add(add(add(C, ex, sx * hx * k), ey, sy * hy * k), ez, sd * hz); };
        const face = (a, b, c, d) => {
            const m = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4], n0 = norm(cross(sub(b, a), sub(d, a))), o = sub(m, C);
            const n = dot(n0, o) < 0 ? [-n0[0], -n0[1], -n0[2]] : n0;
            const A = { P: a, N: n, c: col, w }, B = { P: b, N: n, c: col, w }, Cc = { P: c, N: n, c: col, w }, D = { P: d, N: n, c: col, w };
            this.tri(A, B, Cc, part, pv, mat); this.tri(A, Cc, D, part, pv, mat);
        };
        for (const s of [-1, 1]) {
            face(P(s, -1, -1), P(s, 1, -1), P(s, 1, 1), P(s, -1, 1));
            face(P(-1, s, -1), P(1, s, -1), P(1, s, 1), P(-1, s, 1));
        }
        face(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1));
        face(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1));
    }
    geometry(sc) {
        const g = new T.BufferGeometry(), k = sc || 1, sp = k === 1 ? this.p : this.p.map((v) => v * k), sc2 = k === 1 ? this.cen : this.cen.map((v) => v * k);
        g.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
        g.setAttribute('aGlow', new T.Float32BufferAttribute(this.g, 1));
        g.setAttribute('aPart', new T.Float32BufferAttribute(this.a, 1));
        g.setAttribute('aC', new T.Float32BufferAttribute(sc2, 3));
        g.setAttribute('aMat', new T.Float32BufferAttribute(this.m, 1));
        g.setAttribute('aW', new T.Float32BufferAttribute(this.w, 1));
        g.computeBoundingSphere();
        return g;
    }
}

// the cup: its axis (x 0, z CZ), its profile [r, y] from the base up to its rim (the shader paints on it by these numbers too), the lid
const CZ = 4.6;
const CUP = [[0, 1.7], [1.9, 1.75], [2.5, 1.95], [2.78, 2.35], [2.95, 3.0], [3.15, 4.1], [3.4, 5.3], [3.62, 6.4], [3.69, 6.86], [3.7, 6.94], [3.85, 7.7]];
const LIDP = [[3.85, 7.7], [4.12, 7.74], [4.24, 8.05], [4.1, 8.32], [3.86, 8.42], [3.7, 8.75], [3.3, 9.2], [2.65, 9.55], [1.75, 9.8], [0.9, 9.92], [0, 9.97]];
const cupR = (y) => { for (let k = 1; k < CUP.length; k++) if (y <= CUP[k][1]) { const a = CUP[k - 1], b = CUP[k]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return CUP[CUP.length - 1][0]; };
// a point on the cup's front at the angle th (0: dead ahead, -z) and height y, off studs outside the wall; its outward normal
const wrapP = (th, y, off) => { const r = cupR(y) + (off || 0); return [r * Math.sin(th), y, CZ - r * Math.cos(th)]; };
const wrapN = (th, y) => { const dr = (cupR(y + 0.1) - cupR(y - 0.1)) / 0.2, l = Math.hypot(1, dr); return [Math.sin(th) / l, -dr / l, -Math.cos(th) / l]; };
// the face: where the eyes, the brows and the mouth are on the cup's front
const EYE_TH = 0.46, EYE_Y = 5.75, EYE_R = 0.95, MOUTH_Y = 4.55, MOUTH_W = 0.66, MOUTH_D = 2.5;
const lipY = (th) => MOUTH_Y + 0.3 * (th / MOUTH_W) * (th / MOUTH_W);
const lensK = (th) => Math.pow(Math.max(0, 1 - (th / MOUTH_W) * (th / MOUTH_W)), 0.55);

// the two poses: 0 awake and running (the shader's bind pose), 1 asleep (sitting, eyes shut, arms down, the straw drooping, a few Zs)
// build Slurpzilla (pose 0 awake and running, 1 asleep); L: his colours; low: fewer facets (far away, Low quality)
export function scorpionGeo(L, low, pose) {
    const sleep = pose === 1, S = new Sculpt(sleep ? -1.35 : 0), Q = low ? 0.58 : 1, nU = (n) => Math.max(6, Math.round(n * Q)), nV = (n) => Math.max(3, Math.round(n * Q));
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], origin = [0, 0, CZ], strawBase = [0.5, 9.75, CZ - 0.1];
    // ----- the cup: tea shading down it (the pearls, the foam and the shine are painted in the fragment shader), the flange, the lid -----
    // (the sleeper is baked into a Kit by the Tea House: vertex colours only, so his foam is coloured here and his pearls are real)
    S.lathe(CUP, nU(30), (r, y) => (sleep && y > 6.9 ? L.foam : mixHex(L.teaDk, L.tea, sm(1.7, 5.2, y))), 0, origin, TEA);
    if (sleep) for (const [y, off] of [[2.45, 0], [3.2, 0.5]]) {
        const n = low ? 12 : 16;
        for (let i = 0; i < n; i++) {
            const a = (i + off) / n * Math.PI * 2, r = cupR(y) + 0.12, C = [r * Math.sin(a), y, CZ - r * Math.cos(a)];
            S.blob(C, X, Y, Z, 0.52, 0.5, 0.52, 1, 1, low ? 6 : 7, low ? 4 : 5, (lx, ly, lz) => (lx < -0.2 && ly > 0.25 && lz < -0.1 ? 0x9a7a60 : mixHex(L.pearl, 0x6a4a34, 0.35 * Math.max(0, ly))), null, 0, origin, PLAIN);
        }
    }
    S.lathe(LIDP, nU(30), (r, y) => (y < 8.5 ? mixHex(L.lid, L.tea, 0.5) : mixHex(L.lid, L.tea, 0.2)), 0, origin, LID);
    // a sip-hole dimple round the straw, and a little ring of cream where it goes in
    S.blob([strawBase[0], 9.9, strawBase[2]], X, Y, Z, 0.95, 0.12, 0.95, 1, 1, nU(12), 3, () => mixHex(L.lid, L.tea, 0.25), null, 0, origin, LID);
    // ----- the straw: fat, candy-striped, bending over at the top (a bendy straw's ridged elbow), wobbling in the shader -----
    {
        const pts = sleep
            ? [[0.5, 9.75, 4.5], [0.7, 10.7, 4.5], [1.5, 11.5, 4.5], [2.6, 11.7, 4.5], [3.6, 11.2, 4.5], [4.35, 10.3, 4.5], [4.7, 9.3, 4.5]]
            : [[0.5, 9.75, 4.5], [0.55, 10.75, 4.55], [0.62, 11.75, 4.65], [0.7, 12.65, 4.8], [0.85, 13.2, 5.05], [1.3, 13.6, 5.5], [2.0, 13.85, 6.15], [2.85, 13.9, 6.9]];
        const n = pts.length * (low ? 2 : 3) - (low ? 2 : 3) + 1, P = [], R = [];
        for (let k = 0; k < n; k++) {
            const f = k / (n - 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
            // (a smooth curve through the points: a Catmull-Rom)
            const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], t2 = t * t, t3 = t2 * t;
            P.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
            const ridge = !sleep && f > 3.6 && f < 5.4 ? (k % 2 ? 0.14 : -0.04) : 0;
            R.push(0.56 + ridge + (k === n - 1 ? -0.0 : 0));
        }
        const nu = low ? 8 : 10, rings = [];
        for (let k = 0; k < n; k++) {
            const t = norm(sub(P[Math.min(n - 1, k + 1)], P[Math.max(0, k - 1)])), [ex0, ey0] = frame(t);
            let ex = ex0, ey = ey0;
            if (k) { const d = dot(rings[k - 1].ex, t); ex = norm(add(rings[k - 1].ex, t, -d)); ey = norm(cross(t, ex)); }
            const ring = [];
            for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, d = add(add([0, 0, 0], ex, Math.cos(a)), ey, Math.sin(a)); ring.push({ P: add(P[k], d, R[k]), N: d }); }
            rings.push({ ring, ex });
        }
        for (let k = 0; k < n - 1; k++) for (let i = 0; i < nu; i++) {
            // (a stripe spiralling round it, cut flat per facet)
            const col = ((Math.floor((k + i * 0.5) / 2)) & 1) ? L.strawB : L.strawA, a = rings[k].ring[i], b = rings[k].ring[i + 1], c = rings[k + 1].ring[i + 1], d = rings[k + 1].ring[i];
            for (const v of [a, b, c, d]) v.c = col;
            S.tri(a, b, c, 5, strawBase, PLAIN); S.tri(a, c, d, 5, strawBase, PLAIN);
        }
        // the cut end: an open mouth of the straw, dark inside
        const e = rings[n - 1], mid = P[n - 1], tt = norm(sub(P[n - 1], P[n - 2]));
        for (let i = 0; i < nu; i++) S.tri({ P: e.ring[i].P, N: tt, c: 0x7a5a6a }, { P: e.ring[i + 1].P, N: tt, c: 0x7a5a6a }, { P: add(mid, tt, 0.01), N: tt, c: 0x4a2a3a }, 5, strawBase, PLAIN);
    }
    // ----- the face: cheeks of blush, the eyes (googly, or shut), the brows, the mouth -----
    for (const s of [-1, 1]) {
        // blush: a flat pink patch on the cup under each eye
        const th = s * 0.86, y = 4.55, C = wrapP(th, y, 0.06), N = wrapN(th, y), tx = [Math.cos(th), 0, Math.sin(th)];
        S.blob(C, tx, Y, N, 0.62, 0.36, 0.05, 1, 1, nU(12), 4, () => L.cheek, null, 0, origin, PLAIN);
    }
    const eyes = [-1, 1].map((s) => { const th = s * EYE_TH, C = wrapP(th, EYE_Y, 0.25), N = wrapN(th, EYE_Y); return { s, th, C, N, tx: [Math.cos(th), 0, Math.sin(th)] }; });
    for (const E of eyes) {
        const ez = norm(add(E.N, [E.s * 0.1, -0.02, 0])), [ex0, ey0] = frame(ez), ex = ex0, ey = ey0;
        if (sleep) {
            // a shut eye: a happy closed arc, with a lash
            const pts = [], rad = [];
            for (let k = 0; k <= 8; k++) { const t = k / 8 * 2 - 1, th = E.th + t * 0.19; pts.push(wrapP(th, EYE_Y - 0.1 * (1 - t * t) - 0.02, 0.12)); rad.push(0.11 * (1 - 0.45 * t * t)); }
            S.tube(pts, rad, 6, () => L.brow, 0, origin, PLAIN);
        } else {
            // the eyeball: white, its rim darkened in the shader
            S.blob(E.C, ex, ey, ez, EYE_R, EYE_R, EYE_R, 1, 1, nU(16), nV(10), () => L.eye, null, 0, origin, EYEW);
            // the pupil: a dark disc sitting on the eyeball's front, sloshing about on it (googly), its glint
            const pc = add(E.C, ez, EYE_R * 0.86);
            S.blob(pc, ex, ey, ez, 0.5, 0.5, 0.2, 1, 1, nU(12), nV(6), () => 0x1c1220, null, 7, E.C, PLAIN);
            S.blob(add(add(add(pc, ez, 0.15), ex, -0.14), ey, 0.17), ex, ey, ez, 0.14, 0.14, 0.06, 1, 1, nU(8), 3, () => 0xffffff, null, 7, E.C, PLAIN);
        }
        // the brow: thick, deep brown, angry (its inner end low), turning a little with his mood in the shader
        const pts = [], rad = [], bm = wrapP(E.th, 7.1, 0.3);
        for (let k = 0; k <= 7; k++) {
            const t = k / 7, th = E.s * (0.12 + t * 0.66), y = (sleep ? 7.0 + 0.35 * t - 0.2 * t * t : 6.85 + 0.62 * t - 0.12 * t * t);
            pts.push(wrapP(th, y, 0.28)); rad.push(0.3 * (0.75 + 0.5 * Math.sin(t * Math.PI)) * (k === 0 || k === 7 ? 0.8 : 1));
        }
        S.tube(pts, rad, nU(7), () => L.brow, 9, bm, PLAIN);
    }
    // the mouth: a wide lens on the cup's front. Built wide open; the shader squashes the lower half up about the upper lip as it shuts.
    if (sleep) {
        const pts = [], rad = [];
        for (let k = 0; k <= 10; k++) { const t = k / 10 * 2 - 1, th = t * 0.26; pts.push(wrapP(th, MOUTH_Y + 0.05 + 0.2 * t * t - 0.14 * (1 - t * t), 0.1)); rad.push(0.1 * (1 - 0.3 * t * t)); }
        S.tube(pts, rad, 6, () => L.lip, 0, origin, PLAIN);
    } else {
        const nu = low ? 12 : 22, nv = low ? 3 : 4;
        // the cavity: dark inside, a touch lighter at the lip
        const pv = [0, 0, 0], rows = [];
        for (let j = 0; j <= nv; j++) {
            const row = [];
            for (let i = 0; i <= nu; i++) {
                const th = (i / nu * 2 - 1) * MOUTH_W, v = j / nv, top = lipY(th), y = top - MOUTH_D * lensK(th) * v, off = 0.04 - 0.22 * Math.sin(v * Math.PI) * lensK(th);
                row.push({ P: wrapP(th, y, off), N: wrapN(th, y), c: mixHex(L.mouth, 0x000000, 0.28 * Math.sin(v * Math.PI)), pv: [0, top, 0], w: 0 });
            }
            rows.push(row);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i]; S.tri(a, b, c, 8, pv, PLAIN); S.tri(a, c, d, 8, pv, PLAIN); }
        // the lips: a fat roll round the upper edge (still), and round the lower edge (squashed up with the jaw)
        for (const lower of [false, true]) {
            const pts = [], rad = [], m = low ? 10 : 20;
            for (let k = 0; k <= m; k++) { const th = (k / m * 2 - 1) * MOUTH_W, top = lipY(th); pts.push(wrapP(th, top - (lower ? MOUTH_D * lensK(th) : 0), 0.1)); rad.push(0.2 * (0.35 + 0.65 * Math.sin(Math.min(1, 0.04 + k / m) * Math.PI) ** 0.5)); }
            S.tube(pts, rad, nU(7), () => L.lip, lower ? 8 : 0, lower ? ((k) => [0, lipY((k / m * 2 - 1) * MOUTH_W), 0]) : origin, PLAIN);
        }
        // the tongue: a pink slab on the bottom of the cavity
        S.blob(wrapP(0, MOUTH_Y - MOUTH_D + 0.55, -0.15), X, Y, Z, 0.95, 0.4, 0.6, 1, 1, nU(12), nV(6), (lx, ly, lz) => mixHex(L.tongue, 0xffffff, 0.2 * Math.max(0, ly)), null, 8, [0, lipY(0), 0], PLAIN);
        // the teeth: big square ones hanging from the upper lip, a row on the lower jaw between them (they meet like a zip when it shuts)
        const tooth = (th, lowerRow) => {
            const top = lipY(th), d = MOUTH_D * lensK(th), tx = [Math.cos(th), 0, Math.sin(th)], hh = lowerRow ? 0.4 : 0.46, w = 0.24;
            const base = wrapP(th, lowerRow ? top - d + 0.05 : top - 0.03, 0.07), dir = lowerRow ? Y : [0, -1, 0], C = add(base, dir, hh * 0.9);
            S.blob(C, tx, norm(cross(dir, tx)), dir, w, 0.19, hh, 0.9, 1, nU(10), nV(6), (lx, ly, lz) => mixHex(L.tooth, 0xe8dccf, 0.2 * Math.max(0, -lz)), null, lowerRow ? 6 : 0, lowerRow ? [0, top, 0] : origin, PLAIN, lowerRow ? MOUTH_D * lensK(th) : 0);
        };
        for (const th of [-0.5, -0.25, 0, 0.25, 0.5]) tooth(th, false);
        for (const th of [-0.375, -0.125, 0.125, 0.375]) tooth(th, true);
    }
    // ----- the legs: short, stubby, in squishy shoes -----
    for (let s = 0; s < 2; s++) {
        const side = s ? 1 : -1, hip = sleep ? [side * 1.6, 2.0, 3.6] : [side * 1.5, 2.1, 4.9], ank = sleep ? [side * 1.6, 0.85, 2.2] : [side * 1.5, 0.95, 4.7], part = 1 + s;
        const ez = norm(sub(ank, hip)), [ex, ey] = frame(ez);
        S.blob(lerp3(hip, ank, 0.5), ex, ey, ez, 0.95, 0.95, Math.hypot(...sub(ank, hip)) / 2 + 0.25, 1, 0.92, nU(10), nV(5), (lx, ly, lz, ny) => mixHex(L.teaDk, L.tea, 0.4 + 0.3 * ny), null, part, hip, PLAIN);
        // the shoe: a fat, rounded one, a pale sole under it, a little toe cap
        const foot = sleep ? [side * 1.6, 0.6, 1.3] : [side * 1.5, 0.55, 3.9];
        S.blob(foot, X, Y, Z, 1.25, 0.62, 1.75, 1, 1, nU(12), nV(7), (lx, ly, lz, ny) => (ny < -0.55 ? mixHex(L.shoe, 0x000000, 0.12) : mixHex(L.shoe, 0xffffff, 0.15 * Math.max(0, ny))), null, part, hip, PLAIN);
        S.blob(add(foot, [0, 0.05, -1.05]), X, Y, Z, 0.95, 0.5, 0.7, 1, 1, nU(10), nV(5), (lx, ly, lz, ny) => mixHex(L.mitt, L.shoe, 0.25 + 0.2 * ny), null, part, hip, PLAIN);
    }
    // ----- the arms: stubby, a fat mitt on each, reaching forward to get you (hanging by his sides when he sleeps) -----
    for (let s = 0; s < 2; s++) {
        const side = s ? 1 : -1, part = 3 + s, sh = [side * 3.45, 5.0, 4.4];
        const el = sleep ? [side * 4.65, 3.3, 4.3] : [side * 4.7, 4.5, 3.3], wr = sleep ? [side * 4.85, 2.2, 3.9] : [side * 4.55, 4.1, 1.95], hd = sleep ? [side * 4.85, 1.45, 3.7] : [side * 4.45, 4.0, 1.15];
        const tea = (lx, ly, lz, ny) => mixHex(L.teaDk, L.tea, 0.55 + 0.35 * ny);
        for (const [A, B, rA, rB] of [[sh, el, 0.85, 0.72], [el, wr, 0.72, 0.62]]) { const ez = norm(sub(B, A)), [ex, ey] = frame(ez); S.blob(lerp3(A, B, 0.5), ex, ey, ez, Math.max(rA, rB), Math.max(rA, rB), Math.hypot(...sub(B, A)) / 2 + 0.32, rA / Math.max(rA, rB), rB / Math.max(rA, rB), nU(10), nV(5), tea, null, part, sh, PLAIN); }
        // the mitt: a round one, a thumb, two stubby knuckles
        const mi = (lx, ly, lz, ny) => mixHex(L.mitt, L.shoe, 0.12 * (1 - ny) / 2 + 0.1 * Math.max(0, -ny));
        S.blob(hd, X, Y, Z, 1.05, 0.95, 1.05, 1, 1, nU(12), nV(7), mi, null, part, sh, PLAIN);
        S.blob(add(hd, [-side * 0.8, 0.3, -0.25]), X, Y, Z, 0.45, 0.4, 0.5, 1, 1, nU(8), 4, mi, null, part, sh, PLAIN);
        if (!low) for (const o of [-0.3, 0.3]) S.blob(add(hd, [o, -0.1, -0.85]), X, Y, Z, 0.34, 0.34, 0.34, 1, 1, 8, 4, mi, null, part, sh, PLAIN);
    }
    // ----- the sleeper's Zs, floating in front of his lid -----
    if (sleep) for (const [x, y, z, k, c] of [[1.9, 9.0, 0.5, 0.6, 0xffffff], [3.2, 10.1, 1.0, 0.8, 0xeaf6ff]]) {
        const a = [x - k, y + k, z], b = [x + k, y + k, z], cc = [x + k, y - k, z], d = [x - k, y - k, z], pv = [x, y, z], w = k * 0.34, N = [0, 0, -1];
        S.quad([a[0], a[1], z], [b[0], b[1], z], [b[0], b[1] - w, z], [a[0], a[1] - w, z], N, c, 0, 10, pv, PLAIN);
        S.quad([d[0], d[1], z], [cc[0], cc[1], z], [cc[0], cc[1] + w, z], [d[0], d[1] + w, z], N, c, 0, 10, pv, PLAIN);
        S.quad([b[0] - w * 1.4, b[1] - w, z], [b[0], b[1] - w, z], [d[0] + w * 1.4, d[1] + w, z], [d[0], d[1] + w, z], N, c, 0, 10, pv, PLAIN);
    }
    return S.geometry(sleep ? 0.82 : 1);
}

// the pose's motion in GLSL: the body's pitch and waddle-roll about the floor under the cup, the bob
const MOVE_PARS = `uniform float uNow; uniform float uPhase; uniform float uStrike; uniform float uBob; uniform float uRear; uniform float uJaw; uniform float uRoar; uniform float uSleep;
mat2 sRot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }`;
const SK = 0.82;
// (the sleeper's geometry is scaled by SK: his shader constants with it)
const VERT_MOVE = `
vec3 sP = position; float id = aPart; vec3 nN = objectNormal;
float K = mix(1.0, ${SK.toFixed(2)}, uSleep), pz = ${(CZ).toFixed(2)} * K;
float awake = 1.0 - uSleep;
if (id > 0.5 && id < 2.5) {
    // a leg: the two out of step, swinging round its hip, the foot lifting as it comes forward
    float side = id < 1.5 ? -1.0 : 1.0, ph = uPhase + (side > 0.0 ? 3.1416 : 0.0), sw = sin(ph) * 0.62 * awake;
    vec3 q = sP - aC; q.yz = sRot(sw) * q.yz; nN.yz = sRot(sw) * nN.yz; sP = aC + q;
    sP.y += max(0.0, -cos(ph)) * 0.55 * awake;
} else if (id > 2.5 && id < 4.5) {
    // an arm: swinging against the legs, flung up and forward when he lunges, wide when he roars
    float side = id < 3.5 ? -1.0 : 1.0, ph = uPhase + (side < 0.0 ? 3.1416 : 0.0);
    float sa = (-sin(ph) * 0.5 - uStrike * 1.15 - uRoar * 0.9) * awake + sin(uNow * 1.6 + side) * 0.03 * uSleep;
    vec3 q = sP - aC; q.yz = sRot(sa) * q.yz; nN.yz = sRot(sa) * nN.yz;
    float spread = ((0.08 + uStrike * 0.18 + uRoar * 0.55) * side) * awake; q.xz = sRot(-spread) * q.xz; nN.xz = sRot(-spread) * nN.xz; sP = aC + q;
} else if (id > 4.5 && id < 5.5) {
    // the straw: wobbling, more the higher it is, whipping with every footfall, lashing when he roars
    vec3 q = sP - aC; float h = max(0.0, q.y) / (3.5 * K), h2 = h * h;
    float wob = (sin(uNow * 4.3) * 0.22 + sin(uPhase * 2.0 + 1.0) * 0.3 * (0.4 + uRoar + uStrike * 0.6) + sin(uNow * 9.0) * 0.05 * uRoar) * awake + sin(uNow * 1.2) * 0.1 * uSleep;
    sP.x += wob * h2 * K; sP.z += (sin(uNow * 3.1 + 2.0) * 0.18 - uStrike * 0.35 - uRoar * 0.5) * h2 * K * awake;
    sP.y -= (abs(wob) * 0.1) * h2;
} else if (id > 5.5 && id < 6.5) {
    // the lower teeth: riding the jaw (aW: how far down its lip sits when it's wide open)
    sP.y += aW * K * (1.0 - jawK);
} else if (id > 6.5 && id < 7.5) {
    // a pupil: loose in its eye, sloshing about with the waddle and the hops
    float side = aC.x < 0.0 ? -1.0 : 1.0;
    float ax = sin(uNow * 2.3 + side * 1.7) * 0.34 + sin(uPhase + side) * 0.3 * awake, ay = (-0.3 + abs(sin(uPhase)) * 0.34 - uStrike * 0.1 + cos(uNow * 1.9 + side) * 0.18) * awake;
    vec3 q = sP - aC; q.xz = sRot(ax) * q.xz; nN.xz = sRot(ax) * nN.xz; q.yz = sRot(ay) * q.yz; nN.yz = sRot(ay) * nN.yz; sP = aC + q;
} else if (id > 7.5 && id < 8.5) {
    // the mouth's inside: the lower lip, the cavity and the tongue squashed up about the upper lip as the jaw shuts
    sP.y = aC.y + (sP.y - aC.y) * jawK;
    // (a wobbly mouth)
    sP.x += sin(uNow * 7.0 + sP.y * 4.0 + uPhase) * 0.045 * awake; sP.y += sin(uNow * 5.3 + sP.x * 3.0) * 0.04 * awake;
} else if (id > 8.5 && id < 9.5) {
    // an angry brow: turning down at its inner end more when he's about to bite, twitching as he runs
    float side = aC.x < 0.0 ? -1.0 : 1.0, an = (0.1 + uStrike * 0.3 + uRoar * 0.32 + abs(sin(uPhase * 2.0)) * 0.05) * side * awake;
    vec3 q = sP - aC; q.xy = sRot(an) * q.xy; nN.xy = sRot(an) * nN.xy; sP = aC + q;
} else if (id > 9.5) {
    // the Zs: bobbing in the air
    sP.y += sin(uNow * 1.3 + aC.x * 2.0) * 0.28 * K; sP.x += sin(uNow * 0.9 + aC.y) * 0.1 * K;
}
// breathing: the cup swelling a little, the sleeper's slow
if (id < 0.5 || (id > 2.5 && id < 5.5)) sP.y *= 1.0 + (0.012 * sin(uNow * 3.1) * awake + 0.02 * sin(uNow * 1.5) * uSleep);
// the whole body: leaning back when he bursts out, rolling from side to side as he waddles, about the floor under the cup
if (id < 0.5 || id > 2.5) {
    vec3 q = sP - vec3(0.0, 0.0, pz); float ra = (-0.5 * uRear + sin(uPhase * 2.0) * 0.03) * awake;
    q.yz = sRot(ra) * q.yz; nN.yz = sRot(ra) * nN.yz;
    float rl = sin(uPhase) * 0.1 * awake; q.xy = sRot(rl) * q.xy; nN.xy = sRot(rl) * nN.xy; sP = vec3(0.0, 0.0, pz) + q;
} else {
    vec3 q = sP - vec3(0.0, 0.0, pz); float rl = sin(uPhase) * 0.1 * awake; q.xy = sRot(rl) * q.xy; nN.xy = sRot(rl) * nN.xy; sP = vec3(0.0, 0.0, pz) + q;
}
sP.y += uBob;
// feet stamp down on the floor rather than through it (not while he's still coming up out of his vent)
if (id > 0.5 && id < 2.5 && uBob > -0.5) sP.y = max(sP.y, 0.1);
objectNormal = nN;`;

// the live monster: one mesh, its pose in uniforms. mode: 'burst' (bursting up out of his floor vent in a cloud of dust, leaning back,
// roaring), 'run', 'bite' (the jaw snapping, the mitts reaching for you)
// the material (shared by the live monster and the sleeper): U the uniforms the vertex motion reads
function slurpMaterial(L, low, U, key) {
    const m = new T.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U); sh.uniforms.uNow = CU.uNow;
        sh.uniforms.uSpark = { value: L.spark }; sh.uniforms.uGlowK = { value: L.glowK }; sh.uniforms.uPearl = { value: new T.Color(L.pearl) }; sh.uniforms.uFoam = { value: new T.Color(L.foam) }; sh.uniforms.uTeaDk = { value: new T.Color(L.teaDk) };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute vec3 aC; attribute float aGlow; attribute float aMat; attribute float aW;
${MOVE_PARS}
varying float vMat; varying vec3 vObj; varying vec3 vNo; varying float vPart;`)
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${'float jawK = clamp(uJaw * 1.4, 0.06, 1.0);'}
${VERT_MOVE}`)
            .replace('#include <begin_vertex>', `vec3 transformed = sP;
vMat = aMat; vObj = position; vNo = normal; vPart = aPart;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNow; uniform float uSpark; uniform float uGlowK; uniform vec3 uPearl; uniform vec3 uFoam; uniform vec3 uTeaDk; uniform float uSleep;
varying float vMat; varying vec3 vObj; varying vec3 vNo; varying float vPart;
float sHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
float shine = 0.0;
if (vMat < 0.5) {
    // the tea: pearls at the bottom of the cup, a creamy foam band under the lid, a painted vertical shine
    float K = mix(1.0, ${SK.toFixed(2)}, uSleep);
    vec3 o = vObj / K;
    float ang = atan(o.x, -(o.z - ${CZ.toFixed(2)})), y = o.y + uSleep * 1.35;
    float foamY = 6.9 + 0.17 * sin(ang * 6.0 + 0.7) + 0.09 * sin(ang * 13.0) + 0.06 * sin(ang * 3.0);
    float foam = smoothstep(foamY - 0.06, foamY + 0.06, y);
    // (the sleeper's pearls and foam are geometry and vertex colours)
    foam *= 1.0 - uSleep;
    diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam);
    // a sticker on his back (the chase camera sees him from behind): a cream label with a pink heart
    {
        float bx = (ang > 0.0 ? ang - 3.14159 : ang + 3.14159) * 3.5, by = y - 4.85;
        float lab = (1.0 - smoothstep(1.5, 1.68, abs(bx))) * (1.0 - smoothstep(1.28, 1.44, abs(by))) * step(2.3, abs(ang)) * (1.0 - uSleep);
        float hx = bx / 0.92, hy = (by + 0.08) / 0.92, hv = pow(hx * hx + hy * hy - 1.0, 3.0) - hx * hx * hy * hy * hy;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoam * vec3(1.0, 0.97, 0.94), lab);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.32, 0.5), lab * (1.0 - smoothstep(-0.03, 0.03, hv)));
    }
    // pearls: a hexagonal packing round the cup, 20 to a row, painted dark with a glint
    float u = ang / 6.2832 * 20.0, v = (y - 1.75) / 0.8, row = floor(v), cu = u + mod(row, 2.0) * 0.5, cell = floor(cu);
    vec2 pc = vec2(cell + 0.5 - mod(row, 2.0) * 0.5, row + 0.5), d = vec2(u, v) - pc;
    float top = 3.15 + 0.35 * sin(ang * 5.0 + 1.0) + 0.2 * sin(ang * 11.0);
    float inLayer = (1.0 - smoothstep(top - 0.25, top + 0.05, y)) * (1.0 - uSleep);
    float pr = length(d * vec2(1.0, 1.0)), pearl = (1.0 - smoothstep(0.4, 0.46, pr)) * inLayer;
    vec3 pcol = uPearl * (0.85 + 0.9 * smoothstep(0.1, -0.35, d.y)) + vec3(0.1, 0.06, 0.03) * (1.0 - pr * 1.6);
    pcol += vec3(0.62, 0.52, 0.42) * (1.0 - smoothstep(0.0, 0.16, length(d - vec2(-0.14, 0.17)))) * 0.9;
    diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.88, 1.0, smoothstep(2.0, 3.2, y)), pcol, pearl);
    // the painted shine down the cup's left, and a little tail of it
    float hl = (1.0 - smoothstep(0.0, 0.16, abs(ang + 1.02))) * smoothstep(3.3, 3.9, y) * (1.0 - smoothstep(6.4, 6.8, y)) * (1.0 - pearl);
    shine = hl * 0.3 + (1.0 - smoothstep(0.0, 0.1, abs(ang + 1.02))) * (1.0 - smoothstep(0.0, 0.2, abs(y - 7.15))) * (1.0 - foam * 0.0) * 0.28;
    // the starry world's: sparkles in the tea
    if (uSpark > 0.5) {
        vec3 cc = floor(vObj * 2.6); float h = sHash(cc), tw = 0.5 + 0.5 * sin(uNow * (1.5 + h * 3.0) + h * 40.0);
        vec3 f = fract(vObj * 2.6) - 0.5;
        float star = step(0.82, h) * (1.0 - smoothstep(0.06, 0.2, length(f))) * tw * (1.0 - pearl);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.92, 1.0), star * 0.9);
        shine += star * 0.5;
    }
} else if (vMat < 1.5) {
    // the lid: pale, concentric sealing rings pressed into its dome (seen from above), a painted highlight
    float Kl = mix(1.0, ${SK.toFixed(2)}, uSleep), rr = length(vObj.xz - vec2(0.0, ${CZ.toFixed(2)} * Kl)) / Kl;
    float ring = max(1.0 - smoothstep(0.0, 0.09, abs(rr - 2.45)), 1.0 - smoothstep(0.0, 0.07, abs(rr - 3.3))) * step(8.6, vObj.y / Kl + uSleep * 1.35);
    diffuseColor.rgb *= 1.0 - ring * 0.16;
    shine = pow(max(0.0, dot(normalize(vNo), normalize(vec3(-0.45, 0.8, -0.4)))), 9.0) * 0.5;
    shine += (1.0 - smoothstep(0.0, 0.5, length(vNo.xz - vec2(-0.5, -0.35)))) * smoothstep(0.55, 0.85, vNo.y) * 0.25;
} else if (vMat < 2.5) {
    shine = pow(max(0.0, dot(normalize(vNo), normalize(vec3(-0.4, 0.75, -0.5)))), 6.0) * 0.16;
}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
    vec3 V = normalize(vViewPosition);
    float nv = clamp(abs(dot(normal, V)), 0.0, 1.0);
    // an eyeball: a dark outline round its edge
    if (vMat > 2.5) diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.1, 0.5, nv));
    totalEmissiveRadiance += diffuseColor.rgb * uGlowK + vec3(1.0, 0.98, 0.95) * shine;
    // (a soft rim of light along his edges so he stands out of a bright hall)
    totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - nv, 3.0) * 0.12;
}`);
    };
    m.customProgramCacheKey = () => key + (low ? '-l' : '');
    return m;
}

export function buildScorpion(group, Wd, low, opt) {
    const L = scorpionLook(Wd), g = scorpionGeo(L, low, 0), SC = (opt && opt.scale) || 1;
    const U = { uPhase: { value: 0 }, uStrike: { value: 0 }, uBob: { value: 0 }, uRear: { value: 0 }, uJaw: { value: 0.3 }, uRoar: { value: 0 }, uSleep: { value: 0 } };
    const m = slurpMaterial(L, low, U, 'tpk-slurpzilla');
    // (only what's right at the lens dissolves: the chase camera looks down over him and must see him)
    nearFade(m, 'tpk-slurpzilla-f' + (low ? '-l' : ''), 3, 6.5);
    const mesh = new T.Mesh(g, m);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = !low; mesh.matrixAutoUpdate = false; mesh.visible = false;
    mesh.scale.setScalar(SC);
    group.add(mesh);
    // a soft shadow under him (he runs on keys that take no shadows)
    let blob = null;
    if (!low) {
        const bg = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        blob = new T.Mesh(bg, new T.ShaderMaterial({
            vertexShader: 'varying vec2 vP; void main() { vP = position.xz * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying vec2 vP; void main() { float r = length(vP); if (r > 1.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(0.2, 1.0, r)) * 0.4); }',
            transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
        }));
        blob.material.customProgramCacheKey = () => 'tpk-slurp-shadow';
        blob.scale.set(10 * SC, 1, 11 * SC); blob.frustumCulled = false; blob.matrixAutoUpdate = false; blob.visible = false; blob.renderOrder = 2;
        blob.raycast = () => {};
        group.add(blob);
    }
    // sugar dust (a puff of icing sugar, not grey rubble)
    const dust = new T.Color(0xfff2e4).lerp(new T.Color(Wd.floor ?? 0xe8e6de), 0.25).getHex(), tv = new T.Vector3();
    let burstAt = -1, puffAt = 0, warm = false;
    const show = (on) => { mesh.visible = on; if (blob) blob.visible = on; };
    const S = {
        mesh, blob,
        // on: shown or not; x, y, z: his reach on the floor; ry: facing (0 north); t: seconds (his clock); mode: 'burst' | 'run' | 'bite'
        set(on, x, y, z, ry, t, mode) {
            if (!on) { if (!warm) show(false); burstAt = -1; return; }
            show(true);
            if (mode === 'burst' && (burstAt < 0 || t < burstAt)) { burstAt = t; puffAt = 0; }
            if (mode !== 'burst') burstAt = -1;
            const bk = mode === 'burst' ? Math.min(1, (t - burstAt) / 0.8) : 1, rise = (1 - bk) * (1 - bk);
            const bite = mode === 'bite' ? 1 : 0;
            U.uPhase.value = t * (mode === 'burst' ? 6 : 10.5);
            // (a waddling hop: both feet land together, the cup squashing a touch)
            U.uBob.value = Math.abs(Math.sin(t * 10.5)) * 0.5 * bk - rise * 15;
            U.uStrike.value += (bite - U.uStrike.value) * 0.25;
            // he comes up leaning back, roaring, and rocks forward as he sets off
            U.uRear.value += ((mode === 'burst' ? 1 : 0) - U.uRear.value) * (mode === 'burst' ? 0.3 : 0.14);
            U.uRoar.value += ((mode === 'burst' ? 1 : 0) - U.uRoar.value) * (mode === 'burst' ? 0.3 : 0.12);
            // the jaw: wide in the roar, snapping shut and open at you when he bites, otherwise chomping with every footfall
            const run = 0.22 + 0.22 * Math.max(0, Math.sin(U.uPhase.value * 2)), snap = 0.05 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 24), 3);
            U.uJaw.value = (mode === 'burst' ? 0.75 + 0.05 * Math.sin(t * 40) : mode === 'bite' ? snap : run);
            const lunge = U.uStrike.value * 1.4, s = Math.sin(ry), c = Math.cos(ry);
            mesh.position.set(x - s * lunge, y, z - c * lunge);
            mesh.rotation.set(-0.3 * rise, ry, 0, 'YXZ');
            mesh.updateMatrix(); mesh.updateMatrixWorld();
            if (blob) { blob.position.set(x + s * 4.5, y + 0.12, z + c * 4.5); blob.rotation.set(0, ry, 0); blob.updateMatrix(); blob.updateMatrixWorld(); }
            // dust: a cloud as he breaks out of his vent, puffs from his feet as he runs
            if (mode === 'burst' && t - puffAt > 0.12 && bk < 1) { puffAt = t; for (let i = 0; i < (low ? 2 : 4); i++) { tv.set(x + (Math.random() - 0.5) * 7 * c, y + 0.5, z + 5 + (Math.random() - 0.5) * 7); FX.dust(tv, low ? 2 : 3, 2.2, dust); } }
            else if (!low && mode !== 'burst' && t - puffAt > 0.2) { puffAt = t; tv.set(x + (Math.random() - 0.5) * 5 * c, y + 0.3, z + 5 + Math.random() * 3); FX.dust(tv, 1, 1.2, dust); }
        },
        warm(on) { warm = !!on; show(warm); if (on) { mesh.position.set(0, -50, 0); mesh.updateMatrix(); mesh.updateMatrixWorld(); } },
        dispose() { group.remove(mesh); g.dispose(); m.dispose(); if (blob) { group.remove(blob); blob.geometry.dispose(); blob.material.dispose(); } },
    };
    return S;
}
