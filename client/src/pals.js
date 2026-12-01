// The toppings and treats floating round everyone: the items bought in Pip's Topping Shop (a tapioca pearl, an ice cube, a paper straw, a
// boba cup, lychee jelly, a strawberry, a mango slice, popping boba, an egg tart, a macaron, a donut, a cookie, a mochi, dango, a
// taiyaki, an onigiri, a lollipop, a cupcake, an ice cream, a wrapped candy, a teapot, a lucky cat, a fortune cookie, a sakura, a
// cloud, a rainbow, a crescent moon, a wish star, a pearl crown and a cup of galaxy tea). Each shape is a small model built once
// from primitives (boxes, cylinders, balls, rings, lathes and extrusions) into ONE geometry, and every shape is ONE InstancedMesh,
// drawn only while someone is carrying it: a whole server of players costs a handful of draws (one a shape in use, and one more for
// the halos). Nothing is allocated in a frame.
//
// Every vertex knows what it is made of (its ROLE): the item's main colour, its trim, a fixed colour, a darker or lighter shade of
// those, or GLOW (painted shine, glints, glowing things: drawn unlit and a touch bright, no bloom: that is how "glossy" pearls and
// jelly get their shine, never a real reflection). Parts of a richer item carry a TAG and show only on items rich enough (rarer
// items and later sets get more sprinkles, charms, sparkles and toppings: see richOf); a few parts move (jelly wobbles, steam
// drifts, a lucky cat waves, sparkles circle) in the vertex shader. Legendary and Mythic items also get a soft additive halo (a
// sparkle for the Mythic ones): one more instanced billboard mesh for all of them.
//
// A Team is one player's items: they float round the owner (about 3.8 studs up), trailing behind in a loose arc, bobbing and swaying,
// spinning slowly (the ones with a face swing round to show it).
import { T, scene, selfLit, camera } from './engine.js';
import { CU } from './clock.js';
import { PALS, palById } from '../../shared/config.js';
import { getQuality } from './fx.js';

const PI = Math.PI, TAU = PI * 2;
// ----- roles -----
const C1 = 0, C2 = 1, GL = 2, FX = 3, DK = 4, LT = 5, D2 = 6, HT = 7, FL = 8, GD = 9, L2 = 10, FG = 11;
// what a vertex does (the shader): 1 steam / a flame's drift, 2 a paw waving, 3 wobbling (jelly, a mochi), 4 circling the item's middle
const FLAME = 1, FLAP = 2, WIGGLE = 3, ORBIT = 4;
// fixed colours the faces and the toppings use
const INK = 0x3a2230, BLUSH = 0xff8aa4, WHT = 0xffffff, CHERRY = 0xe8284a, LEAFG = 0x6ad06a, TAN = 0xe8b878;

// ----- a model's builder: primitives written straight into one set of vertex arrays -----
const QQ = new T.Quaternion(), EE = new T.Euler(), V3 = new T.Vector3(), UPV = new T.Vector3(0, 1, 0), M4 = new T.Matrix4();
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// weights for a part's motion, from where each vertex ends up in the model
const wUp = (y0, y1) => (x, y) => clamp01((y - y0) / (y1 - y0));
const wAcross = (x0, x1) => (x) => clamp01((Math.abs(x) - x0) / (x1 - x0));
const wOut = (r0, r1) => (x, y, z) => clamp01((Math.hypot(x, z) - r0) / (r1 - r0));
// smooth the normals of a flat-shaded (non-indexed) geometry across the creases gentler than `crease` (radians): a bevelled
// extrusion then reads as a soft, rounded thing, while its big flat faces stay flat
function smoothNormals(g, crease) {
    const p = g.attributes.position, n = g.attributes.normal, c = p.count, cosC = Math.cos(crease), bucket = new Map(), key = new Array(c);
    for (let i = 0; i < c; i++) { const k = Math.round(p.getX(i) * 300) + ',' + Math.round(p.getY(i) * 300) + ',' + Math.round(p.getZ(i) * 300); key[i] = k; const a = bucket.get(k); if (a) a.push(i); else bucket.set(k, [i]); }
    const out = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) {
        let x = 0, y = 0, z = 0; const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        for (const j of bucket.get(key[i])) { const mx = n.getX(j), my = n.getY(j), mz = n.getZ(j); if (nx * mx + ny * my + nz * mz >= cosC) { x += mx; y += my; z += mz; } }
        const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
    g.setAttribute('normal', new T.BufferAttribute(out, 3));
}
class Builder {
    constructor(low) { this.low = low; this.P = []; this.N = []; this.R = []; this.T = []; this.F = []; this.A = []; this.tag = 0; this.tilt = null; }
    // g: a geometry in the part's own space; role; o: at, rot (euler, order ord), sc, tag (the richness it needs), col (a fixed colour), an (motion), w (its weight: a number or a function of x, y, z), sm (smooth creases under this angle)
    put(g, role, o) {
        o = o || {};
        const tag = o.tag ?? this.tag;
        if (this.low && tag > 1) { g.dispose(); return this; }
        if (g.index) { const ng = g.toNonIndexed(); g.dispose(); g = ng; }
        if (o.sm) smoothNormals(g, o.sm);
        if (o.sc) g.scale(o.sc[0], o.sc[1], o.sc[2]);
        if (o.rot) g.applyQuaternion(QQ.setFromEuler(EE.set(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0, o.ord || 'XYZ')));
        if (o.at) g.translate(o.at[0], o.at[1], o.at[2]);
        const p = g.attributes.position, n = g.attributes.normal, c = p.count, wf = typeof o.w === 'function' ? o.w : null;
        const col = new T.Color(o.col ?? 0xffffff);
        for (let i = 0; i < c; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            this.P.push(x, y, z); this.N.push(n.getX(i), n.getY(i), n.getZ(i));
            this.R.push(role); this.T.push(tag); this.F.push(col.r, col.g, col.b);
            this.A.push(o.an || 0, wf ? wf(x, y, z) : (o.w ?? 1));
        }
        g.dispose();
        return this;
    }
    // detail: segments, fewer on Low
    s(n) { return this.low ? Math.max(5, Math.round(n * 0.6)) : n; }
    box(w, h, d, role, o) { return this.put(new T.BoxGeometry(w, h, d), role, o); }
    cyl(rt, rb, h, role, o) { return this.put(new T.CylinderGeometry(rt, rb, h, (o && o.seg) || this.s(10), 1), role, o); }
    cone(r, h, role, o) { return this.put(new T.ConeGeometry(r, h, (o && o.seg) || this.s(8), 1), role, o); }
    // a ball (a small one, a spark or an eye, gets fewer sides; o.hi: a fine one for the big round bodies; o.seg/o.rings set it)
    sph(rx, ry, rz, role, o) {
        const sm = Math.max(rx, ry, rz) < 0.16, hi = o && o.hi;
        const sg = o && o.seg ? (this.low ? Math.max(4, Math.round(o.seg * 0.7)) : o.seg) : hi ? this.s(18) : sm ? (this.low ? 5 : 7) : this.s(12);
        const rg = o && o.rings ? (this.low ? Math.max(3, Math.round(o.rings * 0.75)) : o.rings) : hi ? this.s(12) : sm ? (this.low ? 4 : 5) : this.s(8);
        return this.put(new T.SphereGeometry(1, sg, rg).scale(rx, ry, rz), role, o);
    }
    // a ring facing front (axis z); rot it to lay it flat
    tor(R, r, role, o) { return this.put(new T.TorusGeometry(R, r, (o && o.rs) || this.s(5), (o && o.seg) || this.s(14)), role, o); }
    // a bit of a ring (ang radians, from the +x axis round): a smile, a closed eye, a handle
    arc(R, r, ang, role, o) { return this.put(new T.TorusGeometry(R, r, this.low ? 3 : 4, (o && o.seg) || (this.low ? 6 : 10), ang), role, o); }
    lathe(pts, role, o) { return this.put(new T.LatheGeometry(pts.map((q) => new T.Vector2(q[0], q[1])), (o && o.seg) || this.s(12)), role, o); }
    // a flat shape (points [x, y]) of thickness d (centred on z), a little bevel when bev (bs: its segments, round when 2)
    ext(pts, d, role, o) {
        const sh = new T.Shape(pts.map((q) => new T.Vector2(q[0], q[1])));
        const bev = o && o.bev;
        const g = new T.ExtrudeGeometry(sh, bev ? { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: (o && o.bs) || 1, curveSegments: 4 } : { depth: d, bevelEnabled: false, curveSegments: 4 });
        g.translate(0, 0, -d / 2);
        return this.put(g, role, o);
    }
    // a rod from a to b (r0 thick at a, r1 at b)
    limb(a, bb, r0, r1, role, o) {
        const d = V3.set(bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]), h = d.length();
        const g = new T.CylinderGeometry(r1, r0, h, (o && o.seg) || this.s(6), 1);
        g.translate(0, h / 2, 0).applyQuaternion(QQ.setFromUnitVectors(UPV, d.normalize())).translate(a[0], a[1], a[2]);
        return this.put(g, role, o);
    }
    // n boxes round the y axis (a band): radius r, h high, t thick
    ring(r, h, t, n, role, o) {
        n = this.low ? Math.max(6, n - 3) : n;
        const w = TAU * r / n * 1.06, at = (o && o.at) || [0, 0, 0];
        for (let i = 0; i < n; i++) {
            const a = i / n * TAU;
            this.box(w, h, t, role, { ...o, at: [at[0] + Math.sin(a) * r, at[1], at[2] + Math.cos(a) * r], rot: [0, a, 0] });
        }
        return this;
    }
    // a cone or cylinder with n pleats round it (a cupcake's paper, a candy's twisted end): amp is how deep they are
    pleated(rt, rb, h, n, amp, role, o) {
        const g = new T.CylinderGeometry(rt, rb, h, n * (this.low ? 2 : 3), 1), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + amp * Math.cos(n * Math.atan2(z, x)); p.setX(i, x * k); p.setZ(i, z * k); }
        g.computeVertexNormals();
        return this.put(g, role, o);
    }
    // n stripes twisting round a cylinder of radius r from y0 to y1 (turns turns), each a fraction `fill` of its share of the way round
    spiral(r, y0, y1, n, turns, steps, role, o) {
        const fill = (o && o.fill) || 0.5, P = [], N = [], I = [], cols = this.low ? 3 : 4;
        steps = this.low ? Math.ceil(steps / 2) : steps;
        for (let k = 0; k < n; k++) {
            const base = P.length / 3;
            for (let m = 0; m <= steps; m++) {
                const y = y0 + (y1 - y0) * m / steps, a = k / n * TAU + turns * TAU * m / steps;
                for (let c = 0; c <= cols; c++) { const q = a + TAU / n * fill * c / cols; P.push(Math.cos(q) * r, y, Math.sin(q) * r); N.push(Math.cos(q), 0, Math.sin(q)); }
            }
            for (let m = 0; m < steps; m++) for (let c = 0; c < cols; c++) {
                const i0 = base + m * (cols + 1) + c, i1 = i0 + 1, j0 = i0 + cols + 1, j1 = j0 + 1;
                I.push(i0, j0, i1, i1, j0, j1);
            }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I);
        return this.put(g, role, o);
    }
    geometry() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3));
        g.setAttribute('aRole', new T.Float32BufferAttribute(this.R, 1));
        g.setAttribute('aTag', new T.Float32BufferAttribute(this.T, 1));
        g.setAttribute('aFix', new T.Float32BufferAttribute(this.F, 3));
        g.setAttribute('aAn', new T.Float32BufferAttribute(this.A, 2));
        return g;
    }
}
// ----- outlines -----
// the points of a regular star (n points), outer radius ro, inner ri
const starPts = (n, ro, ri) => { const o = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + PI / 2, r = i % 2 ? ri : ro; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; };
// a heart's outline (the classic curve), width about 2s
const heartPts = (s) => { const o = []; for (let i = 0; i < 28; i++) { const t = i / 28 * TAU, x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); o.push([x / 17 * s, y / 17 * s + s * 0.06]); } return o; };
// a crescent: inside the circle (0, 0, R), outside the circle (cx, cy, r)
function crescentPts(R, cx, cy, r) {
    const d = Math.hypot(cx, cy), a = (R * R - r * r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, R * R - a * a)), ux = cx / d, uy = cy / d;
    const P1 = [a * ux - h * uy, a * uy + h * ux], P2 = [a * ux + h * uy, a * uy - h * ux];
    const A1 = Math.atan2(P1[1], P1[0]), A2 = Math.atan2(P2[1], P2[0]), o = [];
    // the outer arc the long way round from P1 to P2 (anticlockwise), then the inner circle back from P2 to P1
    let e = A2; while (e <= A1) e += TAU;
    for (let i = 0; i <= 14; i++) { const t = A1 + (e - A1) * i / 14; o.push([Math.cos(t) * R, Math.sin(t) * R]); }
    const B1 = Math.atan2(P2[1] - cy, P2[0] - cx), B2 = Math.atan2(P1[1] - cy, P1[0] - cx);
    let f = B2; while (f >= B1) f -= TAU;
    for (let i = 1; i < 14; i++) { const t = B1 + (f - B1) * i / 14; o.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); }
    return o;
}
// a rounded rectangle, w x h, corners of radius r
const rrect = (w, h, r, k) => {
    k = k || 4; const o = [], hw = w / 2, hh = h / 2;
    for (const [cx, cy, a0] of [[hw - r, hh - r, 0], [-hw + r, hh - r, PI / 2], [-hw + r, -hh + r, PI], [hw - r, -hh + r, PI * 1.5]]) for (let i = 0; i <= k; i++) { const a = a0 + i / k * PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return o;
};
// a convex polygon (anticlockwise) with its corners rounded: the outline offset outward by r
function roundPoly(P, r, k) {
    k = k || 5; const o = [], n = P.length;
    for (let i = 0; i < n; i++) {
        const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n];
        const a0 = Math.atan2(-(p1[0] - p0[0]), p1[1] - p0[1]), a1 = Math.atan2(-(p2[0] - p1[0]), p2[1] - p1[1]);
        let d = a1 - a0; while (d < 0) d += TAU; while (d > TAU) d -= TAU;
        for (let j = 0; j <= k; j++) { const a = a0 + d * j / k; o.push([p1[0] + Math.cos(a) * r, p1[1] + Math.sin(a) * r]); }
    }
    return o;
}
// a smooth closed outline through some points
const smoothClosed = (pts, n) => new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(q[0], q[1], 0)), true, 'centripetal').getPoints(n).slice(0, n).map((v) => [v.x, v.y]);
const scalePts = (pts, sx, sy) => pts.map((q) => [q[0] * sx, q[1] * (sy ?? sx)]);
// a petal / leaf pointing up from the origin
const LEAF = [[0, 0], [0.1, 0.08], [0.16, 0.24], [0.1, 0.42], [0, 0.5], [-0.1, 0.42], [-0.16, 0.24], [-0.1, 0.08]];
const PETAL = smoothClosed([[0, 0.02], [-0.22, 0.2], [-0.35, 0.46], [-0.3, 0.78], [-0.15, 0.92], [0, 0.78], [0.15, 0.92], [0.3, 0.78], [0.35, 0.46], [0.22, 0.2]], 15);
// the radius of a lathe profile (going up) at height y
function latR(P, y) { for (let i = 1; i < P.length; i++) if (y <= P[i][1] || i === P.length - 1) { const a = P[i - 1], b = P[i], t = b[1] === a[1] ? 0 : clamp01((y - a[1]) / (b[1] - a[1])); return a[0] + (b[0] - a[0]) * t; } return 0; }

// ----- small things every model uses -----
const QA = new T.Quaternion(), QB = new T.Quaternion(), ZV = new T.Vector3(0, 0, 1), DV = new T.Vector3(), EA = new T.Euler();
// a flat painted shine lying on a ball's skin: the ball's middle c and radius R, the direction d it sits in, w x h across, rolled by roll
function gloss(b, c, R, d, w, h, roll, o) {
    DV.set(d[0], d[1], d[2]).normalize();
    QA.setFromUnitVectors(ZV, DV).multiply(QB.setFromAxisAngle(ZV, roll || 0));
    EA.setFromQuaternion(QA, 'XYZ');
    const e = 0.012;
    b.sph(w, h, 0.02, HT, { seg: 6, rings: 4, ...(o || {}), at: [c[0] + DV.x * (R + e), c[1] + DV.y * (R + e), c[2] + DV.z * (R + e)], rot: [EA.x, EA.y, EA.z] });
}
// a glint that shows from every side (three crossed slivers)
function spark(b, x, y, z, s, o) {
    for (const [a, c, d] of [[1, 0.2, 0.2], [0.2, 1, 0.2], [0.2, 0.2, 1]]) b.sph(s * a, s * c, s * d, HT, { seg: 5, rings: 3, ...(o || {}), at: [x, y, z] });
}
// a flat sprinkle-like speck
const speck = (b, x, y, z, w, h, d, rot, col, o) => b.box(w, h, d, FX, { at: [x, y, z], rot, col, ...(o || {}) });
// the surface of an ellipsoid e (middle ox oy oz, radii rx ry rz) in front of the point (x, y)
const onFront = (e, x, y) => e.oz + e.rz * Math.sqrt(Math.max(0.04, 1 - ((x - e.ox) / e.rx) ** 2 - ((y - e.oy) / e.ry) ** 2));
// a smile (a bit of a ring, curved up at the ends)
const smile = (b, x, y, z, R, r, ang, o) => b.arc(R, r, ang, FX, { at: [x, y, z], rot: [0, 0, -PI / 2 - ang / 2], col: INK, ...(o || {}) });
// a kawaii face on the front of the ellipsoid e (or flat at o.z): eyes (dark with a glint, white ones on a dark body when o.white, or
// happy closed ones when o.closed), blushing cheeks and a little smile. s: its size, gap: how far apart the eyes, ey: their height
// from the middle, mv: motion options for every part
function face(b, e, o) {
    o = o || {};
    const s = o.s || 1, gx = o.gap || 0.26, ey = o.ey || 0, mv = o.mv || {};
    const zf = (x, y) => (o.z !== undefined ? o.z : onFront(e, x, y));
    for (const sx of [-1, 1]) {
        const x = e.ox + sx * gx, y = e.oy + ey, z = zf(x, y);
        if (o.closed) b.arc(0.07 * s, 0.02 * s, 2.6, FX, { at: [x, y, z + 0.005], rot: [0, 0, PI / 2 - 1.3], col: INK, ...mv });
        else if (o.white) {
            b.sph(0.11 * s, 0.13 * s, 0.05 * s, FG, { at: [x, y, z - 0.01], col: WHT, seg: 8, rings: 6, ...mv });
            b.sph(0.065 * s, 0.085 * s, 0.04 * s, FX, { at: [x + sx * 0.01 * s, y - 0.01 * s, z + 0.03 * s], col: INK, seg: 7, rings: 5, ...mv });
            b.sph(0.025 * s, 0.025 * s, 0.02 * s, FG, { at: [x - 0.012 * s, y + 0.03 * s, z + 0.06 * s], col: WHT, seg: 4, rings: 3, ...mv });
        } else {
            b.sph(0.08 * s, 0.1 * s, 0.045 * s, FX, { at: [x, y, z - 0.01], col: INK, seg: 7, rings: 5, ...mv });
            b.sph(0.03 * s, 0.034 * s, 0.03 * s, FG, { at: [x - 0.02 * s, y + 0.035 * s, z + 0.025 * s], col: WHT, seg: 4, rings: 3, ...mv });
        }
        if (o.blush !== false) { const bx = x + sx * 0.16 * s, by = y - 0.11 * s; b.sph(0.1 * s, 0.058 * s, 0.035 * s, FX, { at: [bx, by, zf(bx, by) - 0.005], col: BLUSH, seg: 6, rings: 4, ...mv }); }
    }
    if (o.mouth !== false) { const my = e.oy + ey - (o.my ?? 0.15) * s; smile(b, e.ox, my + 0.03 * s, zf(e.ox, my) + 0.005, 0.065 * s, 0.018 * s, 2.5, { seg: 8, ...mv }); }
}

// ----- the shapes -----
// Each is a function(b) building the model about the origin (about 1.8 across), front to +z; sc: its size, face: it swings round to
// show its front (the rest spin), rot: the whole model tipped (b.tilt, radians: turned about y, then z, then x)
const SHAPES = {
    // a tapioca pearl: a fat, glossy ball with a sleepy-happy face (the Golden Pearl is the same, in gold, with glints circling it)
    pearl(b) {
        const e = { ox: 0, oy: -0.04, oz: 0, rx: 0.78, ry: 0.74, rz: 0.76 };
        b.sph(e.rx, e.ry, e.rz, C1, { hi: 1 });
        gloss(b, [0, 0, 0], 0.77, [-0.5, 0.62, 0.6], 0.2, 0.1, 0.62);
        gloss(b, [0, 0, 0], 0.77, [-0.1, 0.84, 0.5], 0.05, 0.045, 0);
        face(b, e, { white: true, gap: 0.27, ey: 0.07, s: 1.15, my: 0.16 });
        b.tag = 1;
        spark(b, 0.95, 0.2, 0, 0.17, { an: ORBIT, w: 1.1 }); spark(b, -0.9, 0.62, 0, 0.12, { an: ORBIT, w: 1.1 });
    },
    // an ice cube: a rounded block, frosted frames front and back, glints; tipped to show its top
    cube(b) {
        const bv = 0.15, h = 0.57;
        b.ext(rrect(0.84, 0.84, 0.16), 0.84, L2, { bev: bv, bs: 2, sm: 1.0 });
        // glints and little bubbles on every face (it turns), a lighter top
        b.box(0.62, 0.02, 0.62, FX, { at: [0, h + 0.002, 0], col: 0xeaf8ff });
        for (const sz of [1, -1]) {
            b.box(0.1, 0.34, 0.03, HT, { at: [-0.16 * sz, 0.08, sz * (h + 0.01)], rot: [0, 0, 0.7 * sz] });
            b.box(0.05, 0.12, 0.03, HT, { at: [-0.02 * sz, -0.2, sz * (h + 0.01)], rot: [0, 0, 0.7 * sz] });
            b.sph(0.07, 0.07, 0.03, C2, { at: [0.2 * sz, 0.16, sz * (h + 0.005)], seg: 6, rings: 4 }); b.sph(0.045, 0.045, 0.03, C2, { at: [0.3 * sz, 0.02, sz * (h + 0.005)], seg: 5, rings: 3 });
            b.box(0.03, 0.34, 0.1, HT, { at: [sz * (h + 0.01), 0.08, 0.16 * sz], rot: [0.7 * sz, 0, 0] });
            b.sph(0.03, 0.07, 0.07, C2, { at: [sz * (h + 0.005), -0.14, -0.2 * sz], seg: 6, rings: 4 });
        }
        b.box(0.34, 0.03, 0.09, HT, { at: [-0.1, h + 0.012, 0.12], rot: [0, 0.5, 0] });
        b.tag = 1;
        spark(b, 0.95, 0.55, 0, 0.15, { an: ORBIT, w: 1.0 }); spark(b, -0.9, -0.3, 0, 0.11, { an: ORBIT, w: 1.0 });
        b.tilt = [0.62, 0.785, 0];
    },
    // a fat paper straw on a slant: white with twisting pink stripes
    straw(b) {
        const L = 1.9;
        b.cyl(0.27, 0.27, L, C2, { seg: b.s(12) });
        b.spiral(0.29, -L / 2, L / 2, 2, 2.4, 12, C1, { fill: 0.55 });
        b.cyl(0.215, 0.215, 0.02, FX, { at: [0, L / 2 + 0.004, 0], col: 0xb04a62, seg: b.s(12) });
        b.tor(0.245, 0.04, C2, { at: [0, L / 2, 0], rot: [PI / 2, 0, 0], seg: b.s(12) });
        b.tag = 1;
        b.cyl(0.2, 0.2, 1.4, C2, { at: [0.62, -0.1, 0.16], rot: [0.25, 0, -0.75], seg: b.s(10) });
        b.spiral(0.222, -0.7, 0.7, 2, 2, 10, FX, { at: [0.62, -0.1, 0.16], rot: [0.25, 0, -0.75], col: 0x6ad8c0, fill: 0.55 });
        b.tag = 2;
        b.sph(0.12, 0.12, 0.12, C1, { at: [0.1, -0.1, 0.34] });
        for (const sx of [-1, 1]) b.ext([[0, 0], [sx * 0.34, 0.2], [sx * 0.34, -0.2]], 0.06, C1, { at: [0.1 + sx * 0.08, -0.1, 0.34], bev: 0.02 });
        spark(b, 0.9, 0.7, 0.2, 0.13, { an: ORBIT, w: 1.0 });
        b.tilt = [0, 0, 0.5];
    },
    // a boba cup: a dome lid, a striped straw, pearls at the bottom and a little face
    cup(b) {
        const rc = (y) => 0.36 + (y + 0.86) * 0.158;
        b.lathe([[0, -0.86], [0.3, -0.86], [0.352, -0.82], [rc(0.5), 0.5]], C1, { seg: b.s(18) });
        b.lathe([[0.6, 0.47], [0.62, 0.52], [0.6, 0.58], [0.5, 0.74], [0.32, 0.88], [0, 0.93]], LT, { seg: b.s(18) });
        b.tor(0.6, 0.055, L2, { at: [0, 0.5, 0], rot: [PI / 2, 0, 0], seg: b.s(16) });
        // the straw: bands of pink and white
        for (let i = 0; i < 5; i++) b.limb([0.1 + i * 0.045, 0.78 + i * 0.2, 0], [0.1 + (i + 1) * 0.045, 0.78 + (i + 1) * 0.2, 0], 0.095, 0.095, i % 2 ? FG : FX, { col: i % 2 ? WHT : 0xff6a8c, seg: b.s(8) });
        // the pearls, seen through the cup's bottom
        const pearls = (y, n, r, off) => { for (let i = 0; i < n; i++) { const a = (i + off) / n * TAU, rr = rc(y) - 0.05; b.sph(r, r, r, C2, { at: [Math.sin(a) * rr, y, Math.cos(a) * rr], seg: 6, rings: 4 }); } };
        pearls(-0.68, 8, 0.13, 0); pearls(-0.44, 7, 0.115, 0.5);
        b.box(0.05, 0.7, 0.025, HT, { at: [-Math.sin(0.95) * (rc(0.1) + 0.01), 0.1, Math.cos(0.95) * (rc(0.1) + 0.01)], rot: [0, 0.95, 0.0] });
        face(b, { ox: 0, oy: 0, oz: 0, rx: rc(0.05), ry: 6, rz: rc(0.05) }, { gap: 0.2, ey: 0.08, s: 0.95, my: 0.14 });
        b.tag = 1;
        pearls(-0.2, 6, 0.1, 0.25);
        b.tag = 2;
        spark(b, 0.9, 0.5, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -0.85, -0.2, 0, 0.1, { an: ORBIT, w: 1.0 });
        b.tag = 3;
        b.tor(rc(0.3) + 0.01, 0.03, GL, { at: [0, 0.3, 0], rot: [PI / 2, 0, 0], seg: b.s(16) });
        spark(b, 0.05, 1.3, 0.2, 0.12, { an: ORBIT, w: -1.0 });
    },
    // a lychee jelly: a soft cube that wobbles, a little face, a pink gumdrop on top
    jelly(b) {
        const mv = { an: WIGGLE, w: (x, y) => 0.75 * clamp01((y + 0.5) / 1.0) };
        const e = { ox: 0, oy: -0.02, oz: 0, rx: 1, ry: 1, rz: 1 };
        b.ext(rrect(0.82, 0.62, 0.2), 0.72, C1, { bev: 0.17, bs: 2, sm: 1.0, ...mv });
        const zf = 0.36 + 0.17 + 0.005;
        face(b, e, { z: zf, gap: 0.27, ey: 0.04, s: 1.1, my: 0.14, mv });
        b.box(0.07, 0.2, 0.02, HT, { at: [-0.46, 0.12, zf + 0.01], rot: [0, 0, 0.35], ...mv });
        b.box(0.04, 0.06, 0.02, HT, { at: [-0.43, -0.06, zf + 0.01], rot: [0, 0, 0.35], ...mv });
        b.box(0.34, 0.08, 0.03, HT, { at: [-0.14, 0.488, 0.2], rot: [0, 0.3, 0], ...mv });
        b.sph(0.2, 0.17, 0.2, C2, { at: [0.02, 0.57, 0], ...mv });
        gloss(b, [0.02, 0.57, 0], 0.18, [-0.5, 0.7, 0.5], 0.07, 0.04, 0.5, mv);
        b.ext(LEAF, 0.03, FX, { at: [0.02, 0.72, 0], rot: [-0.2, 0.5, -0.6], col: LEAFG, sc: [0.5, 0.5, 1], ...mv });
    },
    // a strawberry: seeds, a leafy hat and a shine
    berry(b) {
        const P = [[0, -0.88], [0.1, -0.86], [0.3, -0.7], [0.52, -0.35], [0.66, 0.08], [0.7, 0.38], [0.6, 0.62], [0.32, 0.74], [0, 0.74]];
        b.lathe(P, C1, { seg: b.s(16) });
        const rows = [[0.5, 7], [0.26, 8], [0.02, 8], [-0.22, 7], [-0.44, 5], [-0.62, 3]];
        rows.forEach(([y, n], k) => { const r = latR(P, y); for (let i = 0; i < n; i++) { const a = (i + (k % 2) * 0.5) / n * TAU; b.sph(0.04, 0.06, 0.03, FX, { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0, a, 0], col: 0xffe27a, seg: 4, rings: 3 }); } });
        gloss(b, [0, 0.2, 0], 0.75, [-0.72, 0.25, 0.62], 0.07, 0.15, 0.2);
        for (let i = 0; i < 6; i++) b.ext(LEAF, 0.04, C2, { at: [0, 0.74, 0], rot: [PI / 2 + 0.5, i / 6 * TAU, 0], ord: 'YXZ', bev: 0.015, sc: [1.15, 1.15, 1] });
        b.cyl(0.05, 0.07, 0.28, C2, { at: [0.02, 0.9, 0], rot: [0, 0, -0.2], seg: b.s(6) });
        b.tag = 1;
        spark(b, 0.95, 0.4, 0, 0.14, { an: ORBIT, w: 1.1 });
        b.tilt = [0.15, 0, 0.12];
    },
    // a mango slice: a cheek of fruit scored into cubes, a leaf and (on the rarer ones) a drink umbrella
    mango(b) {
        const key = [[0.5, 0.92], [0.82, 0.55], [0.86, -0.05], [0.62, -0.62], [0.15, -0.93], [-0.38, -0.88], [-0.76, -0.45], [-0.82, 0.12], [-0.55, 0.66], [-0.05, 0.95]];
        const skin = smoothClosed(key, 28);
        b.ext(skin, 0.3, C1, { bev: 0.08, bs: 2, sm: 1.0 });
        b.ext(scalePts(skin, 0.88), 0.04, LT, { at: [0, 0, 0.235] });
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
            const u = i * 0.28, v = j * 0.28, x = (u - v) * 0.7071, y = (u + v) * 0.7071;
            if ((x / 0.58) ** 2 + (y / 0.7) ** 2 > 1) continue;
            b.box(0.22, 0.22, 0.12, C2, { at: [x, y, 0.28], rot: [0, 0, PI / 4] });
        }
        b.box(0.08, 0.22, 0.02, HT, { at: [-0.3, 0.3, 0.345], rot: [0, 0, 0.7] });
        b.tag = 1;
        b.ext(LEAF, 0.05, FX, { at: [0.12, 0.92, 0.1], rot: [0.3, 0.3, -0.5], col: LEAFG, sc: [1.2, 1.2, 1], bev: 0.015 });
        b.ext(LEAF, 0.05, FX, { at: [0.12, 0.92, 0.1], rot: [0.3, -0.2, 0.5], col: LEAFG, sc: [1.0, 1.0, 1], bev: 0.015 });
        b.tag = 2;
        b.limb([0.3, -0.1, 0.4], [0.62, 0.85, 0.5], 0.03, 0.03, FX, { col: 0xf4ead0 });
        b.cone(0.42, 0.34, C1, { at: [0.62, 0.98, 0.5], rot: [0, 0, 0], seg: 8 });
        b.cone(0.3, 0.2, FG, { at: [0.62, 1.04, 0.5], seg: 8, col: WHT });
        b.sph(0.05, 0.05, 0.05, FX, { at: [0.62, 1.2, 0.5], col: 0xfff0b0 });
        b.tilt = [0, 0, 0.18];
    },
    // popping boba: a little pile of juicy balls (pink, yellow, mint, sky, lilac) with shines
    pop(b) {
        const base = [[0.5, 0, C1], [0, 0.5, C2], [-0.5, 0, FX, 0x6ae0c0], [0, -0.5, FX, 0x6ac8ff]];
        const ball = (x, y, z, r, role, col) => { b.sph(r, r, r, role, { at: [x, y, z], col, seg: b.s(10), rings: b.s(7) }); gloss(b, [x, y, z], r, [-0.45, 0.65, 0.6], r * 0.42, r * 0.24, 0.6); gloss(b, [x, y, z], r, [-0.05, 0.8, 0.6], r * 0.1, r * 0.09, 0); };
        for (const [x, z, role, col] of base) ball(x, -0.5, z, 0.4, role, col);
        ball(0.28, 0.08, 0.28, 0.37, FX, 0xc8a0ff); ball(-0.3, 0.1, -0.26, 0.37, C1);
        ball(0.0, 0.62, 0.0, 0.34, C2);
        b.tag = 1;
        for (const [x, y, c, w] of [[0.95, 0.2, 0xff7ab8, 1.1], [-0.9, 0.5, 0xffd23a, 1.1], [0.2, 1.1, 0x6ac8ff, -1.0]]) b.sph(0.08, 0.08, 0.08, FX, { at: [x, y, 0], col: c, an: ORBIT, w });
        b.tag = 2;
        spark(b, 0.8, 0.9, 0.2, 0.15, { an: ORBIT, w: 1.3 }); spark(b, -0.7, -0.1, 0.6, 0.12, { an: ORBIT, w: 1.3 });
        b.tag = 3;
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.6; b.sph(0.09, 0.09, 0.09, FX, { at: [Math.sin(a) * 0.62, 1.0 + (i % 2) * 0.12, Math.cos(a) * 0.62], col: [0xff7ab8, 0xffd23a, 0x6ac8ff, 0x6ae0c0][i], an: ORBIT, w: -0.9 }); }
    },
    // an egg tart: a fluted golden crust, a glossy custard with toasty spots; tipped to show its top
    tart(b) {
        const P = [[0, -0.42], [0.36, -0.42], [0.43, -0.38], [0.7, 0.1], [0.72, 0.18], [0.66, 0.24], [0.58, 0.2]];
        b.lathe(P, C2, { seg: b.s(18) });
        const n = b.low ? 10 : 16;
        for (let i = 0; i < n; i++) { const a = i / n * TAU; b.sph(0.09, 0.08, 0.09, L2, { at: [Math.sin(a) * 0.71, 0.14, Math.cos(a) * 0.71], seg: 6, rings: 4 }); }
        b.cyl(0.62, 0.62, 0.12, C1, { at: [0, 0.18, 0], seg: b.s(18) });
        b.sph(0.62, 0.1, 0.62, C1, { at: [0, 0.22, 0], hi: 1 });
        for (const [x, z, w, h] of [[0.2, 0.1, 0.15, 0.1], [-0.25, -0.15, 0.13, 0.09], [0.1, -0.34, 0.1, 0.07], [-0.12, 0.3, 0.09, 0.06]]) b.sph(w, 0.012, h, FX, { at: [x, 0.318, z], col: 0xc4782a, seg: 6, rings: 3 });
        b.sph(0.2, 0.012, 0.09, HT, { at: [-0.28, 0.326, 0.2], rot: [0, 0.5, 0.1], seg: 6, rings: 3 });
        b.tilt = [0.75, 0, 0];
    },
    // a macaron: two glossy shells with ruffled feet round a fat cream filling; tipped
    macaron(b) {
        const P = [[0, 0], [0.74, 0], [0.78, 0.09], [0.74, 0.24], [0.56, 0.4], [0.28, 0.49], [0, 0.52]];
        const n = b.low ? 10 : 14;
        for (const sy of [1, -1]) {
            b.lathe(P, C1, { at: [0, sy * 0.13, 0], rot: [sy < 0 ? PI : 0, 0, 0], seg: b.s(18) });
            for (let i = 0; i < n; i++) { const a = i / n * TAU; b.sph(0.08, 0.06, 0.08, LT, { at: [Math.sin(a) * 0.775, sy * 0.17, Math.cos(a) * 0.775], seg: 5, rings: 3 }); }
        }
        b.cyl(0.67, 0.67, 0.3, C2, { seg: b.s(18) });
        for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; b.sph(0.12, 0.1, 0.12, C2, { at: [Math.sin(a) * 0.68, 0, Math.cos(a) * 0.68], seg: 6, rings: 4 }); }
        b.sph(0.22, 0.012, 0.1, HT, { at: [-0.25, 0.655, 0.16], rot: [0.2, 0.5, 0.15], seg: 6, rings: 3 });
        b.tag = 1;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; b.sph(0.045, 0.045, 0.045, FG, { at: [Math.sin(a) * 0.2, 0.655, Math.cos(a) * 0.2], col: WHT, seg: 5, rings: 4 }); }
        spark(b, 0.95, 0.5, 0, 0.13, { an: ORBIT, w: 1.0 });
        b.tilt = [0.5, 0, 0.1];
    },
    // a donut: pink icing with drips and sprinkles on a golden ring; tipped to show the hole
    donut(b) {
        const R = 0.55, r = 0.3, ri = 0.325;
        b.tor(R, r, C2, { rot: [PI / 2, 0, 0], rs: b.s(9), seg: b.s(20) });
        const P = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; P.push([R + Math.cos(a) * ri, 0.03 + Math.sin(a) * ri]); }
        b.lathe(P, C1, { seg: b.s(20) });
        const nd = b.low ? 6 : 9;
        for (let i = 0; i < nd; i++) { const a = i / nd * TAU + 0.3, rr = R + ri * (i % 2 ? 0.94 : -0.94), l = 0.1 + (i % 3) * 0.04; b.sph(0.11, l, 0.11, C1, { at: [Math.sin(a) * rr, 0.0, Math.cos(a) * rr], seg: 7, rings: 5 }); }
        const cols = [0xffffff, 0xffe04a, 0x6ae0c0, 0x6ac8ff, 0xff4a6a, 0xc8a0ff];
        for (let i = 0; i < 14; i++) { const a = i * 2.4 + 0.5, f = (i % 5) / 4 * 1.4 - 0.7, rr = R + Math.sin(f) * ri * 0.95, y = 0.03 + Math.cos(f) * ri * 0.98 + 0.01; speck(b, Math.sin(a) * rr, y, Math.cos(a) * rr, 0.13, 0.04, 0.04, [0, a + i, 0], cols[i % cols.length]); }
        b.sph(0.2, 0.012, 0.07, HT, { at: [-0.5 * Math.sin(0.9) - 0.1, 0.355, 0.45 * Math.cos(0.9) + 0.15], rot: [0.3, -0.5, 0.2], seg: 6, rings: 3 });
        b.tag = 2;
        spark(b, 1.0, 0.3, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -0.95, -0.2, 0, 0.1, { an: ORBIT, w: 1.0 });
        b.tilt = [0.95, 0, 0];
    },
    // a cookie: golden, with a bite out of it, chocolate chunks on both sides
    cookie(b) {
        const out = [], N = 44, a0 = 0.5, a1 = 1.7;
        for (let i = 0; i < N; i++) {
            const a = i / N * TAU; let r = 0.8;
            if (a > a0 && a < a1) { const t = (a - a0) / (a1 - a0), u = (t * 3) % 1; r -= 0.28 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)); }
            out.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        b.ext(out, 0.26, C1, { bev: 0.09, bs: 2, sm: 1.0 });
        const chips = [[-0.38, 0.32, 0.16, 0.12], [-0.62, -0.1, 0.13, 0.12], [-0.1, -0.05, 0.17, 0.13], [0.36, -0.2, 0.15, 0.12], [-0.36, -0.46, 0.15, 0.11], [0.12, -0.55, 0.13, 0.11], [0.48, 0.2, 0.1, 0.09]];
        for (const sz of [1, -1]) for (const [x, y, w, h] of chips) b.sph(w, h, 0.07, C2, { at: [sz > 0 ? x : -x, y, sz * 0.4], rot: [0, 0, x * 3 + y * 2], seg: 6, rings: 4 });
        b.sph(0.05, 0.03, 0.02, HT, { at: [-0.12, -0.04, 0.46], seg: 4, rings: 3 });
        b.tag = 1;
        for (const [x, y] of [[-0.14, -0.34], [0.3, 0.42], [-0.7, 0.2]]) for (const sz of [1, -1]) b.sph(0.1, 0.08, 0.06, C2, { at: [sz > 0 ? x : -x, y, sz * 0.4], seg: 6, rings: 4 });
        b.tag = 2;
        for (const [x, y] of [[0.0, 0.4], [-0.5, 0.5], [0.2, -0.38]]) for (const sz of [1, -1]) b.sph(0.06, 0.05, 0.05, FX, { at: [sz > 0 ? x : -x, y, sz * 0.4], col: 0xfff0d0, seg: 5, rings: 4 });
        b.tag = 3;
        for (let i = 0; i < 4; i++) b.sph(0.06, 0.06, 0.06, C1, { at: [1.0, 0.1 * i - 0.2, 0.1 * i], an: ORBIT, w: 0.8 + i * 0.2 });
        spark(b, -0.95, 0.7, 0, 0.14, { an: ORBIT, w: 1.1 });
        b.tilt = [0.2, 0, 0.1];
    },
    // a mochi: a squishy pink rice cake on a leaf, a face, a sprout on its head
    mochi(b) {
        const mv = { an: WIGGLE, w: 0.4 };
        const e = { ox: 0, oy: -0.1, oz: 0, rx: 0.84, ry: 0.62, rz: 0.8 };
        b.sph(e.rx, e.ry, e.rz, C1, { hi: 1, at: [0, -0.1, 0], ...mv });
        b.ext(LEAF, 0.05, FX, { at: [0, -0.66, 0], rot: [PI / 2, 0, 0.4], col: 0x7ad07a, sc: [2.2, 1.9, 1], bev: 0.02, ...mv });
        b.ext(LEAF, 0.05, FX, { at: [0, -0.665, 0], rot: [PI / 2, 0, 2.6], col: 0x6ac06a, sc: [1.9, 1.7, 1], bev: 0.02, ...mv });
        face(b, e, { gap: 0.3, ey: 0.06, s: 1.25, my: 0.14, mv });
        gloss(b, [0, -0.1, 0], 0.8, [-0.55, 0.62, 0.45], 0.2, 0.09, 0.7, mv);
        b.cyl(0.03, 0.04, 0.2, FX, { at: [0, 0.6, 0], col: 0x6ac06a, seg: 5, ...mv });
        b.ext(LEAF, 0.03, FX, { at: [0, 0.68, 0], rot: [0.2, 0.2, -1.0], col: LEAFG, sc: [0.55, 0.55, 1], ...mv });
        b.ext(LEAF, 0.03, FX, { at: [0, 0.68, 0], rot: [0.2, -0.2, 1.0], col: LEAFG, sc: [0.55, 0.55, 1], ...mv });
    },
    // dango: three balls on a skewer (pink, white, green), each with a smile
    dango(b) {
        const ys = [0.66, 0, -0.66], bs = [[C1], [FX, 0xfff6ee], [C2]];
        b.cyl(0.04, 0.04, 2.6, FX, { col: 0xd8b070, seg: 5 });
        b.sph(0.06, 0.06, 0.06, FX, { at: [0, 1.3, 0], col: 0xd8b070, seg: 5 });
        ys.forEach((y, i) => {
            const e = { ox: 0, oy: y, oz: 0, rx: 0.4, ry: 0.4, rz: 0.4 };
            b.sph(0.4, 0.4, 0.4, bs[i][0], { at: [0, y, 0], col: bs[i][1], seg: 14, rings: 10 });
            gloss(b, [0, y, 0], 0.4, [-0.5, 0.62, 0.6], 0.1, 0.05, 0.6);
            face(b, e, { gap: 0.15, ey: 0.04, s: 0.62, my: 0.15, closed: i === 1 });
        });
        b.tag = 1;
        for (let i = 0; i < 3; i++) b.ext(PETAL, 0.03, C1, { at: [0.5 + i * 0.12, 1.0 - i * 0.55, 0.2], rot: [0.3 * i, 0.5, 0.8 + i], sc: [0.22, 0.22, 1], an: ORBIT, w: 0.9 + i * 0.2 });
        b.tilt = [0, 0, 0.42];
    },
    // a taiyaki: the fish-shaped waffle, scales and a fin, a happy eye, on both sides
    fish(b) {
        const key = [[0.94, 0.0], [0.72, 0.46], [0.2, 0.58], [-0.34, 0.32], [-0.56, 0.12], [-0.96, 0.52], [-0.78, 0.0], [-0.96, -0.52], [-0.56, -0.12], [-0.3, -0.34], [0.2, -0.58], [0.72, -0.46]];
        b.ext(smoothClosed(key, b.low ? 24 : 36), 0.44, C1, { bev: 0.08, bs: b.low ? 1 : 2, sm: 1.0 });
        const z = 0.22 + 0.08 + 0.005;
        for (const sz of [1, -1]) {
            const Z = sz * z;
            b.sph(0.11, 0.12, 0.05, FG, { at: [0.55, 0.14, Z], col: WHT });
            b.sph(0.065, 0.075, 0.04, FX, { at: [0.57, 0.13, Z + sz * 0.035], col: INK });
            b.sph(0.025, 0.025, 0.02, FG, { at: [0.55, 0.17, Z + sz * 0.065], col: WHT, seg: 4, rings: 3 });
            b.arc(0.07, 0.018, 2.4, FX, { at: [0.72, -0.14, Z], rot: [0, 0, -PI / 2 - 1.2], col: INK });
            b.sph(0.1, 0.055, 0.03, FX, { at: [0.5, -0.12, Z], col: BLUSH, seg: 6, rings: 4 });
            b.arc(0.36, 0.028, 2.2, C2, { at: [0.1, 0.0, Z], rot: [0, 0, -1.1], seg: 12 });
            for (const [x, y] of [[-0.1, 0.18], [-0.1, -0.18], [-0.32, 0.0], [-0.18, 0.0]]) b.arc(0.09, 0.02, 2.6, C2, { at: [x, y, Z], rot: [0, 0, PI + 0.3 - 1.3 + 0.0], seg: 8 });
            for (const a of [-0.3, 0, 0.3]) b.limb([-0.64, a * 0.15, Z], [-0.92, a * 0.8, Z], 0.025, 0.02, C2);
        }
        b.ext([[0.0, 0], [0.18, 0.2], [0.4, 0.22], [0.5, 0.05]], 0.12, C2, { at: [-0.1, 0.5, 0.0], bev: 0.02 });
        b.tag = 2;
        for (const [x, y, r] of [[1.0, 0.45, 0.1], [1.12, 0.75, 0.07], [0.95, 0.95, 0.055]]) b.sph(r, r, r, FX, { at: [x, y, 0.1], col: 0xcfeaff, an: WIGGLE, w: 0.6, seg: 6, rings: 4 });
        spark(b, -0.2, 0.95, 0.2, 0.13, { an: ORBIT, w: 0.9 });
    },
    // an onigiri: a rice triangle with a nori wrap, a smile and (on the rarer ones) a pink plum and sesame
    onigiri(b) {
        const tri = [[-0.62, -0.55], [0.62, -0.55], [0, 0.62]];
        b.ext(roundPoly(tri, 0.22, 6), 0.5, C1, { bev: 0.14, bs: 2, sm: 1.0 });
        const zf = 0.25 + 0.14;
        const nori = roundPoly([[-0.58, -0.62], [0.58, -0.62], [0.44, -0.17], [-0.44, -0.17]], 0.1, 4);
        for (const sz of [1, -1]) b.ext(nori, 0.05, C2, { at: [0, -0.05, sz * (zf + 0.01)], rot: [0, 0, 0] });
        b.box(1.3, 0.06, 0.64, C2, { at: [0, -0.77, 0] });
        face(b, { ox: 0, oy: 0.24, oz: 0, rx: 1, ry: 1, rz: 1 }, { z: zf + 0.005, gap: 0.22, ey: 0.02, s: 1.0, my: 0.14 });
        for (const [x, y, w] of [[-0.42, 0.0, 0.6], [0.46, 0.04, -0.5], [0.08, 0.5, 0.2], [-0.2, 0.48, 0.1], [0.28, -0.1, 0.3]]) b.sph(0.045, 0.03, 0.02, FX, { at: [x, y, zf + 0.0], rot: [0, 0, w], col: 0xeee6da, seg: 5, rings: 4 });
        b.tag = 1;
        b.sph(0.13, 0.12, 0.08, FX, { at: [0, 0.54, zf + 0.04], col: 0xe0587a, seg: 7, rings: 5 });
        b.tag = 2;
        for (const [x, y, w] of [[-0.3, -0.42, 0.5], [0.1, -0.4, 1.1], [0.4, -0.34, 0.1], [-0.05, -0.28, 0.8]]) b.sph(0.04, 0.025, 0.02, FX, { at: [x, y, zf + 0.04], rot: [0, 0, w], col: 0xf4ead0, seg: 5, rings: 4 });
        b.tag = 3;
        spark(b, 0.95, 0.4, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -0.9, -0.1, 0, 0.1, { an: ORBIT, w: 1.0 });
    },
    // a swirl lollipop: a big round candy, a spiral, a stick and a bow
    lolly(b) {
        const cy = 0.35, R1 = 0.6;
        const arm = (rot) => {
            const o = [], I = []; const N = b.low ? 16 : 26;
            for (let i = 0; i <= N; i++) { const t = i / N, th = t * 1.2 * TAU + rot, r = 0.12 + t * (R1 - 0.12), w = 0.055 + t * 0.02; o.push([Math.cos(th) * (r + w), Math.sin(th) * (r + w)]); I.push([Math.cos(th) * (r - w), Math.sin(th) * (r - w)]); }
            return o.concat(I.reverse());
        };
        b.cyl(0.72, 0.72, 0.2, C1, { at: [0, cy, 0], rot: [PI / 2, 0, 0], seg: b.s(22) });
        b.tor(0.72, 0.1, C1, { at: [0, cy, 0], seg: b.s(22), rs: b.s(7) });
        for (const sz of [1, -1]) { b.ext(arm(0), 0.04, C2, { at: [0, cy, sz * 0.12], rot: sz < 0 ? [0, PI, 0] : null }); b.ext(arm(PI), 0.04, C2, { at: [0, cy, sz * 0.12], rot: sz < 0 ? [0, PI, 0] : null }); b.sph(0.1, 0.1, 0.04, FG, { at: [0, cy, sz * 0.12], col: WHT, seg: 6, rings: 4 }); }
        gloss(b, [0, cy, 0], 0.72, [-0.55, 0.65, 0.5], 0.14, 0.06, 0.6);
        b.cyl(0.055, 0.055, 1.0, FX, { at: [0, -0.62, 0], col: 0xf4ead0, seg: 6 });
        b.sph(0.1, 0.1, 0.1, C2, { at: [0, -0.42, 0.0] });
        for (const sx of [-1, 1]) { b.sph(0.2, 0.12, 0.06, C2, { at: [sx * 0.2, -0.42, 0.0], rot: [0, 0, -sx * 0.25] }); b.ext([[0, 0], [sx * 0.12, -0.3], [sx * 0.24, -0.3]], 0.05, C2, { at: [sx * 0.04, -0.44, 0.02], bev: 0.015 }); }
        b.tag = 1;
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; b.sph(0.055, 0.055, 0.055, FG, { at: [Math.sin(a) * 0.78, cy + Math.cos(a) * 0.78, 0], col: WHT, seg: 5, rings: 4 }); }
        spark(b, 0.95, 0.9, 0.0, 0.14, { an: ORBIT, w: 1.0 });
        b.tilt = [0, 0, -0.22];
    },
    // a cupcake: a pleated paper, a swirl of pink frosting, a cherry and (for the rarer ones) sprinkles
    cupcake(b) {
        b.pleated(0.66, 0.44, 0.72, 12, 0.07, C2, { at: [0, -0.52, 0] });
        b.sph(0.7, 0.28, 0.7, FX, { at: [0, -0.16, 0], col: TAN, hi: 1 });
        for (const [R, r, y] of [[0.5, 0.2, 0.02], [0.36, 0.18, 0.22], [0.22, 0.16, 0.4]]) b.tor(R, r, C1, { at: [0, y, 0], rot: [PI / 2, 0, 0], rs: b.s(7), seg: b.s(16) });
        b.sph(0.17, 0.17, 0.17, C1, { at: [0, 0.5, 0] });
        b.sph(0.17, 0.17, 0.17, FX, { at: [0, 0.74, 0], col: CHERRY, seg: 9, rings: 7 });
        gloss(b, [0, 0.74, 0], 0.17, [-0.5, 0.7, 0.5], 0.06, 0.04, 0.5);
        b.limb([0, 0.88, 0], [0.12, 1.1, 0], 0.02, 0.016, FX, { col: 0x6a4a2a, seg: 4 });
        gloss(b, [0, 0.0, 0], 0.7, [-0.6, 0.5, 0.6], 0.12, 0.05, 0.6);
        b.tag = 1;
        const cols = [0xffffff, 0xffe04a, 0x6ae0c0, 0x6ac8ff, 0xc8a0ff, 0xff4a6a];
        for (let i = 0; i < 10; i++) { const a = i * 2.2, y = 0.1 + (i % 3) * 0.17, r = 0.6 - (i % 3) * 0.14 + 0.03; speck(b, Math.sin(a) * r, y + 0.1, Math.cos(a) * r, 0.11, 0.04, 0.04, [0, a + 1, 0.4], cols[i % 6]); }
        b.tag = 2;
        spark(b, 0.95, 0.5, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -0.9, 0.1, 0, 0.1, { an: ORBIT, w: 1.0 });
    },
    // an ice cream: a waffle cone, a scoop with a dripping skirt, sprinkles, a wafer and a cherry on the rarer ones
    cone(b) {
        b.cone(0.52, 1.2, C2, { at: [0, -0.42, 0], rot: [PI, 0, 0], seg: b.s(14) });
        for (const y of [0.0, -0.3, -0.6]) b.tor(0.5 * (y + 1.02) / 1.2 + 0.005, 0.022, D2, { at: [0, y, 0], rot: [PI / 2, 0, 0], rs: 4, seg: b.s(14) });
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.limb([Math.sin(a) * 0.5, 0.17, Math.cos(a) * 0.5], [0, -1.02, 0], 0.02, 0.012, D2, { seg: 4 }); }
        b.sph(0.62, 0.56, 0.62, C1, { at: [0, 0.5, 0], hi: 1 });
        const n = b.low ? 6 : 9;
        for (let i = 0; i < n; i++) { const a = i / n * TAU, l = 0.13 + (i % 3) * 0.07; b.sph(0.17, l, 0.17, C1, { at: [Math.sin(a) * 0.55, 0.2 - (l - 0.13) * 0.4, Math.cos(a) * 0.55], seg: 7, rings: 5 }); }
        gloss(b, [0, 0.5, 0], 0.6, [-0.55, 0.6, 0.55], 0.17, 0.08, 0.6);
        gloss(b, [0, 0.5, 0], 0.6, [-0.15, 0.86, 0.45], 0.05, 0.045, 0);
        b.tag = 1;
        const cols = [0xff4a6a, 0xffe04a, 0x6ac8ff, 0xffffff, 0xc8a0ff];
        for (let i = 0; i < 11; i++) { const th = i * 1.7, ph = 0.35 + (i % 4) * 0.28, r = 0.64; speck(b, Math.sin(th) * Math.sin(ph) * r, 0.5 + Math.cos(ph) * r * 0.9, Math.cos(th) * Math.sin(ph) * r, 0.11, 0.04, 0.04, [0.6, th + 1, 0.3], cols[i % 5]); }
        b.tag = 2;
        b.box(0.18, 0.9, 0.05, FX, { at: [-0.34, 0.84, -0.3], rot: [-0.2, 0.3, 0.38], col: 0xf0cc88 });
        b.tag = 3;
        b.sph(0.17, 0.17, 0.17, FX, { at: [0.0, 1.05, 0], col: CHERRY, seg: 9, rings: 7 });
        gloss(b, [0, 1.05, 0], 0.17, [-0.5, 0.7, 0.5], 0.06, 0.04, 0.5);
        b.limb([0, 1.18, 0], [0.1, 1.38, 0], 0.02, 0.016, FX, { col: 0x6a4a2a, seg: 4 });
        spark(b, 0.95, 0.9, 0.0, 0.15, { an: ORBIT, w: 1.0 });
        b.tilt = [0, 0, 0.12];
    },
    // a wrapped candy: a glossy ball, polka dots and two twisted, pleated ends
    candy(b) {
        b.sph(0.6, 0.5, 0.5, C1, { hi: 1 });
        const fan = [[0, 0.05], [0.2, 0.15], [0.42, 0.34], [0.6, 0.52], [0.66, 0.32], [0.62, 0.1], [0.66, -0.12], [0.62, -0.32], [0.66, -0.52], [0.42, -0.34], [0.2, -0.15], [0, -0.05]];
        for (const sx of [-1, 1]) {
            for (let k = 0; k < 3; k++) b.ext(fan, 0.07, C2, { at: [sx * 0.52, 0, 0], rot: [k * PI / 3, sx < 0 ? PI : 0, 0], bev: 0.02, sm: 1.0 });
            b.sph(0.1, 0.1, 0.1, D2, { at: [sx * 0.56, 0, 0] });
        }
        for (const [x, y, z] of [[0.12, 0.3, 0.38], [-0.3, -0.05, 0.42], [0.3, -0.25, 0.36], [-0.1, 0.38, -0.34], [0.32, 0.18, -0.34]]) { b.sph(0.1, 0.1, 0.04, C2, { at: [x, y, z], rot: [-y * 0.9, x * 0.9, 0], seg: 7, rings: 5 }); }
        gloss(b, [0, 0, 0], 0.5, [-0.5, 0.65, 0.55], 0.17, 0.08, 0.7);
        b.tag = 1;
        spark(b, 0.4, 0.95, 0.2, 0.14, { an: ORBIT, w: 1.1 }); spark(b, -0.5, -0.8, 0.2, 0.1, { an: ORBIT, w: 1.1 });
        b.tag = 2;
        for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; b.sph(0.045, 0.045, 0.045, FG, { at: [sx * 1.12, Math.sin(a) * 0.3, Math.cos(a) * 0.3], col: WHT, seg: 5, rings: 4 }); }
        b.tag = 3;
        b.ext(starPts(5, 0.16, 0.07), 0.05, GL, { at: [0.0, 0.0, 0.55] });
        b.tag = 4;
        spark(b, 0.1, -0.95, -0.3, 0.12, { an: ORBIT, w: -1.2 }); spark(b, 0.8, 0.6, 0.2, 0.1, { an: ORBIT, w: -1.2 });
        b.tilt = [0.25, 0, 0.3];
    },
    // a teapot: a round belly, a lid with a knob, a curved spout and a handle, painted with flowers; steam on the rarer ones
    teapot(b) {
        b.lathe([[0, -0.62], [0.42, -0.62], [0.62, -0.4], [0.74, 0.0], [0.67, 0.36], [0.46, 0.54], [0.38, 0.58]], C1, { seg: b.s(18) });
        b.lathe([[0.4, 0.55], [0.38, 0.64], [0.26, 0.77], [0, 0.82]], C2, { seg: b.s(16) });
        b.sph(0.11, 0.11, 0.11, C2, { at: [0, 0.9, 0], seg: 9, rings: 7 });
        b.tor(0.4, 0.04, C2, { at: [0, 0.57, 0], rot: [PI / 2, 0, 0], seg: b.s(16) });
        b.tor(0.72, 0.045, C2, { at: [0, 0.08, 0], rot: [PI / 2, 0, 0], seg: b.s(18) });
        // the spout: three rods curving up, a lip
        const sp = [[0.58, -0.22], [0.86, -0.12], [1.08, 0.12], [1.22, 0.42]];
        for (let i = 0; i < 3; i++) b.limb([sp[i][0], sp[i][1], 0], [sp[i + 1][0], sp[i + 1][1], 0], 0.17 - i * 0.03, 0.14 - i * 0.03, C1, { seg: b.s(8) });
        b.sph(0.11, 0.11, 0.11, C1, { at: [1.1, 0.12, 0] }); b.tor(0.085, 0.03, C2, { at: [1.23, 0.45, 0], rot: [1.2, 0, 0.3] });
        // the handle
        b.arc(0.4, 0.075, 4.2, C1, { at: [-0.78, 0.1, 0], rot: [0, 0, PI - 2.1], seg: b.s(14) });
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.sph(0.065, 0.065, 0.03, C2, { at: [Math.sin(a) * 0.71, 0.3, Math.cos(a) * 0.71], rot: [0, a, 0], seg: 6, rings: 4 }); b.sph(0.05, 0.05, 0.03, C2, { at: [Math.sin(a + 0.4) * 0.68, -0.22, Math.cos(a + 0.4) * 0.68], rot: [0, a + 0.4, 0], seg: 6, rings: 4 }); }
        gloss(b, [0, 0, 0], 0.745, [-0.5, 0.14, 0.85], 0.06, 0.14, 0.3);
        b.tag = 1;
        for (const [x, y, z, r] of [[1.3, 0.75, 0, 0.1], [1.34, 1.0, 0, 0.13], [0.0, 1.15, 0, 0.1], [-0.05, 1.4, 0, 0.13]]) b.sph(r, r, r, FX, { at: [x, y, z], col: 0xffffff, an: WIGGLE, w: 0.8, seg: 7, rings: 5 });
        b.tag = 2;
        b.tor(0.745, 0.025, GL, { at: [0, -0.35, 0], rot: [PI / 2, 0, 0], seg: b.s(18) });
        spark(b, -0.9, 0.9, 0.2, 0.13, { an: ORBIT, w: 1.0 });
        b.tilt = [0.12, 0, 0];
    },
    // a lucky cat: a white cat with a red collar and a gold bell, one paw waving, happy closed eyes
    cat(b) {
        const mv = { an: FLAP, w: (x, y) => 1.3 * clamp01((y + 0.1) / 0.9) };
        b.sph(0.6, 0.66, 0.5, C1, { at: [0, -0.46, -0.02], seg: 12, rings: 9 });
        b.sph(0.74, 0.6, 0.58, C1, { at: [0, 0.34, 0.02], seg: 14, rings: 10 });
        for (const sx of [-1, 1]) {
            b.cone(0.22, 0.42, C1, { at: [sx * 0.44, 0.86, 0.0], rot: [0, 0, -sx * 0.3], seg: b.s(8) });
            b.cone(0.13, 0.28, FX, { at: [sx * 0.43, 0.84, 0.1], rot: [0.1, 0, -sx * 0.3], col: 0xffa8b8, seg: b.s(8) });
            b.sph(0.18, 0.2, 0.17, C1, { at: [sx * 0.26, -0.9, 0.22] });
        }
        b.tor(0.5, 0.075, C2, { at: [0, -0.08, 0.02], rot: [PI / 2 - 0.15, 0, 0], seg: b.s(16) });
        b.sph(0.11, 0.11, 0.11, GL, { at: [0, -0.14, 0.52] }); b.sph(0.03, 0.04, 0.025, FX, { at: [0, -0.2, 0.62], col: 0x8a5a10, seg: 4, rings: 3 });
        face(b, { ox: 0, oy: 0.34, oz: 0.02, rx: 0.74, ry: 0.6, rz: 0.58 }, { closed: true, gap: 0.27, ey: 0.07, s: 1.2, my: 0.19 });
        b.sph(0.045, 0.035, 0.03, FX, { at: [0, 0.31, 0.58], col: 0xff7a96, seg: 5, rings: 4 });
        for (const sx of [-1, 1]) for (const dy of [-0.05, 0.04]) b.box(0.3, 0.014, 0.014, FX, { at: [sx * 0.62, 0.27 + dy, 0.5], rot: [0, -sx * 0.5, sx * dy * 2 + 0.0], col: INK, seg: 2 });
        // the waving paw
        b.limb([0.4, -0.3, 0.2], [0.72, 0.28, 0.3], 0.13, 0.12, C1, { seg: b.s(8), ...mv });
        b.sph(0.19, 0.2, 0.16, C1, { at: [0.74, 0.4, 0.32], ...mv }); b.sph(0.09, 0.09, 0.04, FX, { at: [0.74, 0.37, 0.46], col: 0xffa8b8, ...mv });
        b.limb([-0.4, -0.3, 0.2], [-0.4, -0.62, 0.42], 0.12, 0.11, C1, { seg: b.s(8) });
        b.sph(0.16, 0.16, 0.14, C1, { at: [-0.4, -0.66, 0.46] });
        b.sph(0.14, 0.14, 0.14, C1, { at: [-0.1, -0.95, -0.55] });
        b.tag = 1;
        b.ext(smoothClosed([[0, 0.2], [0.17, 0.0], [0, -0.2], [-0.17, 0.0]], 12), 0.06, GL, { at: [-0.4, -0.6, 0.62], bev: 0.02 });
        b.tag = 2;
        for (const sx of [-1, 1]) b.sph(0.12, 0.08, 0.03, C2, { at: [sx * 0.5, 0.6, 0.42], rot: [0, 0, -sx * 0.4], seg: 6, rings: 4 });
        spark(b, 0.95, 0.9, 0.2, 0.14, { an: ORBIT, w: 1.0 });
    },
    // a fortune cookie: a folded golden crescent with a paper strip peeking out
    fortune(b) {
        const g = new T.SphereGeometry(1, b.low ? 14 : 22, b.low ? 10 : 16), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            let x = p.getX(i) * 0.95, y = p.getY(i) * 0.5, z = p.getZ(i) * 0.6;
            const k = Math.min(1, Math.abs(x) / 0.95);
            y -= 0.42 * k * k; z += 0.5 * k * k * k; y -= 0.1 * Math.exp(-(x * x) / 0.05) * (y > 0 ? 1 : 0);
            p.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        b.put(g, C1, { at: [0, 0.05, -0.1] });
        b.sph(0.34, 0.12, 0.2, FX, { at: [0, -0.1, 0.45], col: 0x8a5020, seg: 8, rings: 5 });
        b.box(1.1, 0.26, 0.03, FG, { at: [0.5, -0.03, 0.55], rot: [0.0, -0.18, 0.12], col: 0xfff4e0 });
        b.box(0.8, 0.03, 0.035, FX, { at: [0.52, 0.02, 0.57], rot: [0.0, -0.18, 0.12], col: 0xe04a5a });
        b.box(0.5, 0.03, 0.035, FX, { at: [0.4, -0.08, 0.57], rot: [0.0, -0.18, 0.12], col: 0xe04a5a });
        b.sph(0.2, 0.012, 0.09, HT, { at: [-0.3, 0.46, 0.08], rot: [-0.5, 0.2, 0.2], seg: 6, rings: 3 });
        b.tag = 1;
        spark(b, 0.85, 0.7, 0.2, 0.14, { an: ORBIT, w: 1.0 });
        b.tag = 2;
        spark(b, -0.9, 0.2, 0.2, 0.11, { an: ORBIT, w: 1.0 });
        b.tag = 3;
        for (let i = 0; i < 3; i++) b.sph(0.045, 0.045, 0.045, GL, { at: [1.0 + i * 0.05, 0.3 - i * 0.25, 0], an: ORBIT, w: 1.2 + i * 0.3, seg: 5, rings: 4 });
        b.tilt = [0.25, 0, 0];
    },
    // a sakura blossom: five notched petals, a deeper heart, golden stamens
    flower(b) {
        for (let i = 0; i < 5; i++) {
            const a = i / 5 * TAU;
            b.ext(PETAL, 0.1, C1, { at: [0, 0, 0.01 * i], rot: [0.22, 0, a], ord: 'ZXY', bev: 0.035, bs: b.low ? 1 : 2, sm: 1.0 });
            b.limb([0, 0, 0.1], [-Math.sin(a) * 0.45, Math.cos(a) * 0.45, 0.2], 0.03, 0.018, C2, { seg: 4 });
        }
        b.ext(starPts(5, 0.24, 0.12), 0.08, C2, { at: [0, 0, 0.12], rot: [0, 0, 0.3], bev: 0.02 });
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; b.limb([0, 0, 0.14], [Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.32], 0.015, 0.012, FX, { col: 0xf4a0b8, seg: 3 }); b.sph(0.045, 0.045, 0.045, FX, { at: [Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.33], col: 0xffd23a, seg: 5, rings: 4 }); }
        b.sph(0.08, 0.08, 0.07, FX, { at: [0, 0, 0.16], col: 0xff4a8a, seg: 6, rings: 4 });
        b.tag = 1;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + PI / 5; b.limb([0, 0, 0.1], [-Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.2], 0.022, 0.015, C2, { seg: 4 }); }
        b.tag = 2;
        for (const [x, y, w] of [[0.95, 0.4, 1.0], [-0.9, -0.5, 1.0]]) b.ext(PETAL, 0.03, C1, { at: [x, y, 0], rot: [0.3, 0.4, 0.7], sc: [0.3, 0.3, 1], an: ORBIT, w });
        b.tag = 3;
        spark(b, 0.8, -0.8, 0.2, 0.13, { an: ORBIT, w: 1.1 }); spark(b, -0.7, 0.9, 0.2, 0.1, { an: ORBIT, w: 1.1 });
        b.tag = 4;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + PI / 5; b.ext(PETAL, 0.06, L2, { at: [0, 0, -0.02], rot: [0.1, 0, a], ord: 'ZXY', sc: [0.62, 0.62, 1], bev: 0.02 }); }
        b.tilt = [0.2, 0, 0];
    },
    // a cloud: a fluffy white puff with a bluish belly and a sleepy smile
    cloud(b) {
        const e = { ox: 0, oy: 0.1, oz: 0, rx: 0.64, ry: 0.6, rz: 0.55 };
        b.sph(0.64, 0.6, 0.55, C1, { at: [0, 0.14, 0], seg: 16, rings: 11 });
        for (const sx of [-1, 1]) {
            b.sph(0.46, 0.42, 0.42, C1, { at: [sx * 0.62, -0.1, 0.0], seg: 12, rings: 8 });
            b.sph(0.3, 0.28, 0.3, C1, { at: [sx * 0.98, -0.24, 0.0], seg: 10, rings: 7 });
            b.sph(0.4, 0.34, 0.36, C1, { at: [sx * 0.3, 0.42, -0.1], seg: 10, rings: 7 });
        }
        b.sph(0.74, 0.22, 0.34, C2, { at: [0, -0.4, 0.0], seg: 14, rings: 7 });
        face(b, e, { closed: true, gap: 0.2, ey: 0.04, s: 1.05, my: 0.15 });
        gloss(b, [0, 0.14, 0], 0.6, [-0.5, 0.7, 0.4], 0.16, 0.08, 0.8);
        b.tag = 1;
        spark(b, 1.15, 0.5, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -1.1, 0.0, 0.2, 0.1, { an: ORBIT, w: 1.0 });
    },
    // a rainbow: five bright bands in an arch, a white cloud at each end
    rainbow(b) {
        const cols = [[C1], [FX, 0xffa04a], [FX, 0xffe05a], [FX, 0x7ad87a], [C2]];
        cols.forEach(([role, col], i) => {
            const Ro = 1.0 - i * 0.16, Ri = Ro - 0.16, pts = [];
            const K = b.low ? 8 : 12;
            for (let k = 0; k <= K; k++) { const t = k / K * PI; pts.push([Math.cos(t) * Ro, Math.sin(t) * Ro]); }
            for (let k = K; k >= 0; k--) { const t = k / K * PI; pts.push([Math.cos(t) * Ri, Math.sin(t) * Ri]); }
            b.ext(pts, 0.26, role, { at: [0, -0.4, 0], col, bev: 0.06, bs: 1, sm: 1.0 });
        });
        for (const sx of [-1, 1]) {
            b.sph(0.3, 0.26, 0.3, FX, { at: [sx * 0.62, -0.34, 0.12], col: 0xffffff, seg: 11, rings: 8 });
            b.sph(0.24, 0.22, 0.24, FX, { at: [sx * 0.9, -0.36, 0.1], col: 0xffffff, seg: 9, rings: 6 });
            b.sph(0.22, 0.2, 0.22, FX, { at: [sx * 0.36, -0.37, 0.1], col: 0xe8f2ff, seg: 9, rings: 6 });
            b.sph(0.2, 0.2, 0.2, FX, { at: [sx * 0.62, -0.18, 0.0], col: 0xffffff, seg: 9, rings: 6 });
        }
        b.sph(0.04, 0.04, 0.03, FX, { at: [0.0, 0.62, 0.4], col: WHT, seg: 4, rings: 3 });
        b.tag = 1;
        spark(b, 0.0, 0.85, 0.3, 0.15, { an: ORBIT, w: 0.9 });
        b.tag = 2;
        spark(b, 0.95, 0.5, 0.3, 0.12, { an: ORBIT, w: 1.2 }); spark(b, -0.95, 0.3, 0.3, 0.1, { an: ORBIT, w: 1.2 });
    },
    // a crescent moon: a plump sleepy crescent in a little nightcap, with a star
    moon(b) {
        const cr = crescentPts(0.78, 0.38, 0.1, 0.66);
        b.ext(cr, 0.34, C1, { at: [0, -0.1, 0], bev: 0.07, bs: 2, sm: 1.0 });
        const z = 0.17 + 0.07 + 0.005;
        b.arc(0.065, 0.02, 2.6, FX, { at: [-0.46, 0.12, z], rot: [0, 0, PI / 2 - 1.3 + 0.2], col: INK });
        b.sph(0.09, 0.05, 0.03, FX, { at: [-0.54, -0.05, z - 0.005], col: BLUSH, seg: 6, rings: 4 });
        b.sph(0.03, 0.025, 0.02, FX, { at: [-0.34, -0.12, z], col: 0xe8a860, seg: 4, rings: 3 });
        b.arc(0.06, 0.018, 2.4, FX, { at: [-0.44, -0.2, z], rot: [0, 0, -PI / 2 - 1.2 + 0.2], col: INK });
        for (const [x, y, r] of [[-0.6, 0.38, 0.08], [-0.68, -0.4, 0.06]]) b.cyl(r, r, 0.03, C2, { at: [x, y, z - 0.01], rot: [PI / 2, 0, 0], seg: 8 });
        b.sph(0.2, 0.012, 0.08, HT, { at: [-0.4, 0.55, z], rot: [0, 0, 0.6], seg: 6, rings: 3 });
        b.ext(starPts(5, 0.2, 0.09), 0.07, GL, { at: [0.55, 0.4, 0.0], rot: [0, 0, 0.2], bev: 0.02 });
        b.tag = 1;
        b.cone(0.3, 0.7, FX, { at: [-0.22, 0.88, 0.0], rot: [0, 0, -0.55], col: 0xff8ac0, seg: b.s(8) });
        b.sph(0.1, 0.1, 0.1, FG, { at: [0.05, 1.12, 0.0], col: WHT, seg: 7, rings: 5 });
        b.tag = 2;
        b.limb([-0.1, -0.7, 0], [-0.1, -1.0, 0], 0.012, 0.012, FX, { col: 0xfff0b0, seg: 3 });
        b.ext(starPts(5, 0.14, 0.065), 0.05, GL, { at: [-0.1, -1.1, 0.0], bev: 0.015 });
        spark(b, 0.9, 0.0, 0.2, 0.12, { an: ORBIT, w: 1.0 });
        b.tag = 3;
        spark(b, -0.85, 0.7, 0.2, 0.1, { an: ORBIT, w: -1.1 }); spark(b, 0.4, -0.8, 0.2, 0.1, { an: ORBIT, w: -1.1 });
    },
    // a wish star: a plump yellow star with a happy face; sparkles circle the rarer ones
    star(b) {
        const bv = 0.13;
        b.ext(starPts(5, 1.0, 0.54), 0.36, C1, { bev: bv, bs: 3, sm: 1.3 });
        const z = 0.18 + bv + 0.005;
        face(b, { ox: 0, oy: -0.06, oz: 0, rx: 1, ry: 1, rz: 1 }, { z, gap: 0.2, ey: 0.06, s: 1.05, my: 0.14, closed: false });
        b.sph(0.18, 0.012, 0.07, HT, { at: [-0.32, 0.46, z + 0.01], rot: [0, 0, 0.9], seg: 6, rings: 3 });
        b.tag = 1;
        spark(b, 1.05, 0.55, 0, 0.14, { an: ORBIT, w: 1.0 }); spark(b, -1.05, -0.2, 0, 0.11, { an: ORBIT, w: 1.0 });
        b.tag = 2;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + PI / 2; b.sph(0.07, 0.07, 0.07, C2, { at: [Math.cos(a) * 0.9, Math.sin(a) * 0.9 - 0.03, z + 0.02], seg: 6, rings: 4 }); }
        b.tag = 3;
        b.tor(1.2, 0.025, GL, { at: [0, 0, 0], rot: [PI / 2 + 0.5, 0, 0], an: ORBIT, w: 0.5, seg: b.s(18), rs: 4 });
        b.tag = 4;
        spark(b, 0.7, 1.0, 0.2, 0.13, { an: ORBIT, w: -1.3 }); spark(b, -0.6, -1.0, 0.2, 0.11, { an: ORBIT, w: -1.3 });
    },
    // a pearl crown: a gold band, five points tipped with tapioca pearls, a row of pearls round it
    crown(b) {
        b.ring(0.64, 0.36, 0.1, 14, C1, { at: [0, -0.3, 0] });
        for (const y of [-0.12, -0.48]) b.tor(0.66, 0.06, LT, { at: [0, y, 0], rot: [PI / 2, 0, 0], seg: b.s(18) });
        for (let i = 0; i < 5; i++) {
            const a = i / 5 * TAU, x = Math.sin(a) * 0.64, z = Math.cos(a) * 0.64;
            b.cone(0.19, 0.62, C1, { at: [x, 0.19, z], seg: b.s(8) });
            b.sph(0.15, 0.15, 0.15, C2, { at: [x, 0.58, z], seg: 10, rings: 7 });
            gloss(b, [x, 0.58, z], 0.15, [-0.4, 0.7, 0.6], 0.055, 0.032, 0.5);
        }
        for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU; b.sph(0.09, 0.09, 0.09, C2, { at: [Math.sin(a) * 0.67, -0.3, Math.cos(a) * 0.67], seg: 6, rings: 4 }); }
        b.tag = 1;
        b.sph(0.12, 0.15, 0.08, GL, { at: [0, -0.3, 0.72] });
        b.tag = 2;
        for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU; b.box(0.13, 0.13, 0.05, FX, { at: [Math.sin(a) * 0.67, -0.04, Math.cos(a) * 0.67], rot: [0, a, PI / 4], col: 0xff8ac0 }); }
        b.tag = 3;
        spark(b, 0.95, 0.7, 0.0, 0.15, { an: ORBIT, w: -1.1 }); spark(b, -0.9, 0.2, 0.0, 0.11, { an: ORBIT, w: -1.1 });
        b.tilt = [0.4, 0, 0];
    },
    // galaxy tea: a cup of glowing indigo and pink tea, painted with stars, a moon charm, glowing pearls and a striped straw
    galaxy(b) {
        const rc = (y) => 0.36 + (y + 0.86) * 0.158;
        const prof = (y0, y1) => { const o = []; const n = 4; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; o.push([rc(y) + 0.002, y]); } return o; };
        b.lathe([[0, -0.86], [0.3, -0.86], [0.352, -0.82], [rc(-0.5) + 0.002, -0.5]], C1, { seg: b.s(18) });
        b.lathe(prof(-0.5, -0.1), FX, { col: 0x6a3ac8, seg: b.s(18) });
        b.lathe(prof(-0.1, 0.5), C2, { seg: b.s(18) });
        b.lathe([[0.6, 0.47], [0.62, 0.52], [0.6, 0.58], [0.5, 0.74], [0.32, 0.88], [0, 0.93]], GD, { seg: b.s(18) });
        b.tor(0.6, 0.055, L2, { at: [0, 0.5, 0], rot: [PI / 2, 0, 0], seg: b.s(16) });
        for (let i = 0; i < 5; i++) b.limb([0.1 + i * 0.045, 0.78 + i * 0.2, 0], [0.1 + (i + 1) * 0.045, 0.78 + (i + 1) * 0.2, 0], 0.095, 0.095, i % 2 ? FG : FX, { col: i % 2 ? WHT : 0x6ad8ff, seg: b.s(8) });
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rr = rc(-0.68) - 0.05; b.sph(0.13, 0.13, 0.13, GL, { at: [Math.sin(a) * rr, -0.68, Math.cos(a) * rr], seg: 6, rings: 4 }); }
        for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * TAU, rr = rc(-0.44) - 0.05; b.sph(0.115, 0.115, 0.115, GL, { at: [Math.sin(a) * rr, -0.44, Math.cos(a) * rr], seg: 6, rings: 4 }); }
        // stars painted on the cup
        for (const [a, y, s] of [[0.2, 0.18, 0.12], [1.2, 0.3, 0.09], [-0.7, 0.08, 0.1], [2.3, 0.2, 0.1], [3.5, 0.3, 0.12], [4.5, 0.1, 0.1], [5.4, 0.28, 0.09], [-0.2, -0.28, 0.08], [2.8, -0.3, 0.08], [4.1, -0.3, 0.09]]) {
            const rr = rc(y) + 0.015; b.ext(starPts(4, s, s * 0.35), 0.03, GL, { at: [Math.sin(a) * rr, y, Math.cos(a) * rr], rot: [0, a, 0] });
        }
        b.sph(0.04, 0.04, 0.03, FG, { at: [0.0, 0.0, 0.55], col: WHT, seg: 4, rings: 3 });
        b.box(0.05, 0.7, 0.025, HT, { at: [-Math.sin(0.95) * (rc(0.1) + 0.01), 0.1, Math.cos(0.95) * (rc(0.1) + 0.01)], rot: [0, 0.95, 0.0] });
        b.tag = 1;
        b.tor(rc(-0.1) + 0.012, 0.03, GL, { at: [0, -0.1, 0], rot: [PI / 2, 0, 0], seg: b.s(18) });
        b.tag = 2;
        spark(b, 0.95, 0.6, 0, 0.15, { an: ORBIT, w: 1.0 }); spark(b, -0.9, -0.1, 0, 0.11, { an: ORBIT, w: 1.0 });
        b.tag = 3;
        b.ext(crescentPts(0.2, 0.09, 0.03, 0.17), 0.05, GL, { at: [0.3, 1.25, 0.0], bev: 0.015 });
        b.tag = 4;
        spark(b, 0.5, -0.9, 0.3, 0.13, { an: ORBIT, w: -1.2 }); spark(b, -0.5, 0.95, 0.3, 0.12, { an: ORBIT, w: -1.2 });
        b.tor(0.95, 0.02, GL, { at: [0, 0.1, 0], rot: [PI / 2 + 0.3, 0, 0], an: ORBIT, w: 0.6, seg: b.s(20) });
    },
};
const SHAPE_NAMES = Object.keys(SHAPES);
const NSH = SHAPE_NAMES.length;
// per-shape size, and whether it swings round to show its front (the others spin)
const SIZE = { pearl: 1.0, cube: 1.0, straw: 0.9, cup: 0.95, jelly: 1.0, berry: 1.0, mango: 1.0, pop: 0.95, tart: 1.05, macaron: 1.0, donut: 1.0, cookie: 1.0, mochi: 1.05, dango: 0.95, fish: 1.0, onigiri: 1.0, lolly: 0.95, cupcake: 1.0, cone: 0.9, candy: 1.0, teapot: 0.95, cat: 0.95, fortune: 1.05, flower: 1.05, cloud: 1.05, rainbow: 1.0, moon: 1.05, star: 1.0, crown: 1.05, galaxy: 0.95 };
const FACES = new Set(['pearl', 'cup', 'jelly', 'mochi', 'dango', 'onigiri', 'cat', 'cloud', 'moon', 'star', 'fish']);
const SHAPE_ID = new Map(SHAPE_NAMES.map((n, i) => [n, i]));

// ----- what each item is (made once from the data) -----
// richness 0..4: the item's tier, one more for the later sets; it decides how many of a model's tagged parts show
const richOf = (a) => Math.min(4, a.tier + (a.jb >= 4 ? 1 : 0));
const tc = new T.Color();
const rgb = (h) => { tc.set(h); return [tc.r, tc.g, tc.b]; };
const INFO = new Map(PALS.map((a, k) => {
    const sh = SHAPE_ID.get(a.shape);
    return [a.id, { sh: sh === undefined ? 0 : sh, name: a.shape, c1: rgb(a.c1), c2: rgb(a.c2), gl: rgb(a.glow), rich: richOf(a), halo: a.rarity === 'mythic' ? 2 : a.rarity === 'legendary' ? 1 : 0, size: (SIZE[a.shape] || 1) * (0.94 + a.tier * 0.06 + a.jb * 0.016), face: FACES.has(a.shape), ph: (k * 2.399) % TAU }];
}));

// ----- the material -----
const CAP = 100;
function palMaterial() {
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aRole; attribute float aTag; attribute vec3 aFix; attribute vec2 aAn; attribute vec3 aC2; attribute vec3 aGl; attribute vec2 aIn;
uniform float uNow; varying vec3 vPC; varying float vGl;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
{
    float rich = aIn.x, ph = aIn.y, r = aRole, gl = 0.0;
    vec3 c = instanceColor;
    if (r < 0.5) { }
    else if (r < 1.5) c = aC2;
    else if (r < 2.5) { c = aGl; gl = 1.0; }
    else if (r < 3.5) c = aFix;
    else if (r < 4.5) c = c * 0.4;
    else if (r < 5.5) c = mix(c, vec3(1.0), 0.45);
    else if (r < 6.5) c = aC2 * 0.4;
    else if (r < 7.5) { c = mix(aGl, vec3(1.0), 0.7); gl = 1.0; }
    else if (r < 8.5) { c = aGl; gl = 1.0; }
    else if (r < 9.5) { c = aGl * 0.62; gl = 1.0; }
    else if (r < 10.5) c = mix(aC2, vec3(1.0), 0.45);
    else { c = aFix; gl = 1.0; }
    float k = aAn.x, w = aAn.y;
    if (k > 0.5) {
        if (k < 1.5) {
            // a flame: it sways and stretches, more the higher up it is
            transformed.x += sin(uNow * 11.0 + ph * 3.0 + transformed.y * 5.0) * 0.05 * w;
            transformed.z += cos(uNow * 8.0 + ph) * 0.035 * w;
            transformed.y += (sin(uNow * 17.0 + ph * 2.0) * 0.5 + sin(uNow * 7.3 + ph) * 0.5) * 0.045 * w;
        } else if (k < 2.5) {
            // wings: up and down about the body, the tips most
            float a = sin(uNow * 7.0 + ph) * 0.5 * w * sign(transformed.x), ca = cos(a), sa = sin(a);
            transformed.xy = vec2(transformed.x * ca - transformed.y * sa, transformed.x * sa + transformed.y * ca);
        } else if (k < 3.5) {
            transformed.x += sin(uNow * 2.4 + ph + transformed.y * 3.0 + transformed.z * 2.0) * 0.06 * w;
            transformed.y += sin(uNow * 4.6 + ph + transformed.x * 4.0 + transformed.z * 3.0) * 0.05 * w;
        } else {
            // circling the middle
            float a = uNow * w + ph, ca = cos(a), sa = sin(a);
            transformed.xz = vec2(transformed.x * ca - transformed.z * sa, transformed.x * sa + transformed.z * ca);
        }
    }
    if (aTag > rich + 0.5) transformed = vec3(0.0);
    vPC = c; vGl = gl;
}`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPC; varying float vGl;')
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vPC;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, vPC * 1.22, vGl); diffuseColor.rgb *= 1.0 - vGl;');
    };
    m.customProgramCacheKey = () => 'fk-pal';
    return selfLit(m);
}
// the halos: a soft glow behind a Legendary item, with a few sparkles circling a Mythic one (additive, no depth write)
function haloMaterial() {
    const m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHk; attribute float aHp; uniform float uNow; varying vec2 vHP; varying float vHk; varying float vHph;')
            .replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
gl_Position = projectionMatrix * mvPosition;
vHP = position.xy * 2.0; vHk = aHk; vHph = aHp;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNow; varying vec2 vHP; varying float vHk; varying float vHph;')
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    float r = length(vHP);
    float a = pow(max(0.0, 1.0 - r), 2.4) * (0.3 + 0.07 * sin(uNow * 2.0 + vHph));
    a += smoothstep(0.1, 0.0, abs(r - 0.6)) * 0.07;
    if (vHk > 1.5) {
        for (int i = 0; i < 4; i++) {
            float an = uNow * 0.9 + float(i) * 1.5708 + vHph, rr = 0.58 + 0.08 * sin(uNow * 1.7 + float(i) * 2.0);
            vec2 q = vHP - vec2(cos(an), sin(an)) * rr;
            float tw = 0.5 + 0.5 * sin(uNow * 6.0 + float(i) * 2.3 + vHph);
            a += tw * (exp(-abs(q.x) * 46.0 - abs(q.y) * 7.0) + exp(-abs(q.y) * 46.0 - abs(q.x) * 7.0)) * 0.55;
            a += tw * exp(-dot(q, q) * 900.0) * 0.5;
        }
    }
    diffuseColor.a = clamp(a, 0.0, 1.0);
}`);
    };
    m.customProgramCacheKey = () => 'fk-halo';
    return m;
}

// ----- the meshes: one for each shape, made once and filled a frame at a time -----
let meshes = null, halo = null, builtLow = false, warmed = false;
const geos = new Array(NSH).fill(null), used = new Int32Array(NSH);
let hn = 0, n = 0, palMat = null, haloMat = null;
function buildGeo(i, low) {
    const b = new Builder(low);
    SHAPES[SHAPE_NAMES[i]](b);
    const g = b.geometry();
    if (b.tilt) { g.rotateY(b.tilt[1] || 0); g.rotateZ(b.tilt[2] || 0); g.rotateX(b.tilt[0] || 0); }
    g.computeBoundingSphere();
    return g;
}
function build() {
    const low = getQuality() === 'low';
    if (meshes) {
        // the quality moved (an automatic step down to Low): the models are simplified in place, one at a time as they're next needed
        if (low !== builtLow) { builtLow = low; for (let i = 0; i < NSH; i++) { if (geos[i]) { geos[i].dispose(); geos[i] = null; } meshes[i].userData.stale = true; } }
        return;
    }
    builtLow = low; palMat = palMaterial(); haloMat = haloMaterial();
    meshes = [];
    for (let i = 0; i < NSH; i++) {
        const m = new T.InstancedMesh(new T.BufferGeometry(), palMat, CAP);
        m.userData.stale = true;
        m.userData.a2 = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(T.DynamicDrawUsage);
        m.userData.ag = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(T.DynamicDrawUsage);
        m.userData.ai = new T.InstancedBufferAttribute(new Float32Array(CAP * 2), 2).setUsage(T.DynamicDrawUsage);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(T.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = 0; m.visible = false;
        scene.add(m); meshes.push(m);
    }
    const hg = new T.PlaneGeometry(1, 1);
    hg.setAttribute('aHk', new T.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(T.DynamicDrawUsage));
    hg.setAttribute('aHp', new T.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(T.DynamicDrawUsage));
    halo = new T.InstancedMesh(hg, haloMat, CAP);
    halo.instanceColor = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(T.DynamicDrawUsage);
    halo.instanceMatrix.setUsage(T.DynamicDrawUsage);
    halo.frustumCulled = false; halo.castShadow = false; halo.receiveShadow = false; halo.count = 0; halo.visible = false; halo.renderOrder = 6;
    scene.add(halo);
}
// a shape's mesh with its model made (the first time it's drawn)
function meshOf(i) {
    const m = meshes[i];
    if (m.userData.stale) {
        m.userData.stale = false;
        const g = geos[i] || (geos[i] = buildGeo(i, builtLow));
        g.setAttribute('aC2', m.userData.a2); g.setAttribute('aGl', m.userData.ag); g.setAttribute('aIn', m.userData.ai);
        if (m.geometry !== g) { m.geometry.dispose(); m.geometry = g; }
    }
    return m;
}
export function beginPals() { build(); n = 0; hn = 0; used.fill(0); }
const qT = new T.Quaternion(), eT = new T.Euler(), vT = new T.Vector3(), sT = new T.Vector3(), mT = new T.Matrix4();
// an item at (x, y, z) (its middle), facing ry, squashed s (1 is round), size k; roll and pitch: how far it's leaning
export function addPal(id, x, y, z, ry, s, k, roll, pitch) {
    const f = INFO.get(id);
    if (!f || !meshes) return;
    const m = meshOf(f.sh), i = used[f.sh];
    if (i >= CAP) return;
    used[f.sh] = i + 1;
    const sz = (k || 1) * f.size, sq = s === undefined ? 1 : s;
    qT.setFromEuler(eT.set(pitch || 0, ry || 0, roll || 0, 'YXZ'));
    mT.compose(vT.set(x, y, z), qT, sT.set(sz * (2 - sq), sz * sq, sz * (2 - sq)));
    mT.toArray(m.instanceMatrix.array, i * 16);
    const ic = m.instanceColor.array, a2 = m.userData.a2.array, ag = m.userData.ag.array, ai = m.userData.ai.array, o = i * 3;
    ic[o] = f.c1[0]; ic[o + 1] = f.c1[1]; ic[o + 2] = f.c1[2];
    a2[o] = f.c2[0]; a2[o + 1] = f.c2[1]; a2[o + 2] = f.c2[2];
    ag[o] = f.gl[0]; ag[o + 1] = f.gl[1]; ag[o + 2] = f.gl[2];
    ai[i * 2] = f.rich; ai[i * 2 + 1] = f.ph;
    if (f.halo && hn < CAP) {
        mT.compose(vT.set(x, y, z), qT.identity(), sT.set(sz * 3.5, sz * 3.5, sz * 3.5));
        mT.toArray(halo.instanceMatrix.array, hn * 16);
        const hc = halo.instanceColor.array; hc[hn * 3] = f.gl[0]; hc[hn * 3 + 1] = f.gl[1]; hc[hn * 3 + 2] = f.gl[2];
        halo.geometry.attributes.aHk.array[hn] = f.halo; halo.geometry.attributes.aHp.array[hn] = f.ph;
        hn++;
    }
}
// (only the part of a buffer in use goes to the graphics card; the range object is made once and reused, so a frame allocates nothing)
function upload(at, count) {
    const r = at.updateRanges;
    if (r.length) { r[0].start = 0; r[0].count = count * at.itemSize; } else at.addUpdateRange(0, count * at.itemSize);
    at.needsUpdate = true;
}
export function endPals() {
    if (!meshes) return;
    if (SHOW) showcaseFrame();
    for (let i = 0; i < NSH; i++) {
        const m = meshes[i], c = used[i];
        m.count = c; m.visible = c > 0;
        if (c) { upload(m.instanceMatrix, c); upload(m.instanceColor, c); upload(m.userData.a2, c); upload(m.userData.ag, c); upload(m.userData.ai, c); }
    }
    halo.count = hn; halo.visible = hn > 0;
    if (hn) { upload(halo.instanceMatrix, hn); upload(halo.instanceColor, hn); upload(halo.geometry.attributes.aHk, hn); upload(halo.geometry.attributes.aHp, hn); }
}
// the shaders (and every model's buffers) made ready: one of each shape drawn once, out of sight
let warmMs = 0;
export function palsWarm() {
    const w0 = performance.now();
    build(); n = 0;
    const ids = []; for (let i = 0; i < NSH; i++) { const a = PALS.find((p) => (SHAPE_ID.get(p.shape) === i)); if (a) ids.push(a.id); }
    beginPals();
    for (const id of ids) addPal(id, 0, -80, 0, 0, 1, 1);
    const hid = PALS.find((p) => p.rarity === 'mythic');
    if (hid) addPal(hid.id, 0, -80, 0, 0, 1, 1);
    endPals();
    warmed = true; warmMs = Math.round(performance.now() - w0);
}
export const palsStats = () => { let d = hn > 0 ? 1 : 0, items = 0; for (let i = 0; i < NSH; i++) if (used[i]) { d++; items += used[i]; } return { draws: d, items, halos: hn, shapes: NSH, warmed, warmMs, verts: geos.reduce((t, g) => t + (g ? g.attributes.position.count : 0), 0) }; };

// ----- a player's items -----
// each floats about 3.8 studs up, in a loose arc behind and to the sides (the first pair nearest, the rest further round), following with
// a little lag, bobbing and swaying, spinning slowly (or swinging round to face the player's back, the ones with a face)
const HOVER = 3.8, GROW = 1.4;
export class Team {
    constructor() { this.ids = []; this.key = ''; this.st = []; this.act = 0; }
    set(csv) {
        if (csv === this.key) return;
        this.key = csv;
        this.ids = csv ? csv.split(',').filter((id) => palById[id]).slice(0, 6) : [];
        while (this.st.length < this.ids.length) { const i = this.st.length; this.st.push({ x: 1e9, y: 0, z: 0, p: Math.random() * TAU, sp: 0.7 + (i % 3) * 0.12, rr: 0 }); }
    }
    get size() { return this.ids.length; }
    // lick (anything truthy: moving, a step landed): they bob and sway a little more
    update(dt, t, x, y, z, ry, lick) {
        const ids = this.ids, cnt = ids.length;
        if (!cnt) return;
        dt = Math.min(dt, 0.1);
        this.act += ((lick ? 1 : 0) - this.act) * Math.min(1, dt * 4);
        const act = this.act, kf = 1 - Math.exp(-dt * 9);
        for (let i = 0; i < cnt; i++) {
            const S = this.st[i], f = INFO.get(ids[i]);
            // the arc: alternately right and left of straight behind, wider for each pair
            const side = i % 2 ? -1 : 1, pair = i >> 1, ang = side * (1.42 + pair * 0.28) + Math.sin(t * 0.5 + S.p) * 0.08, rad = 3.6 + pair * 0.55 + (i % 3) * 0.2;
            const sw = Math.sin(t * 0.9 + S.p) * (0.35 + 0.2 * act);
            const tx = x + Math.sin(ry + ang) * rad + Math.cos(ry + ang) * sw, tz = z + Math.cos(ry + ang) * rad - Math.sin(ry + ang) * sw;
            const ty = y + HOVER + Math.sin(t * (1.5 + 0.4 * act) + S.p) * (0.32 + 0.12 * act) + (i % 2) * 0.28 + pair * 0.1;
            if (S.x > 1e8 || (S.x - tx) * (S.x - tx) + (S.z - tz) * (S.z - tz) > 3600) { S.x = tx; S.y = ty; S.z = tz; }
            S.x += (tx - S.x) * kf; S.z += (tz - S.z) * kf; S.y += (ty - S.y) * Math.min(1, dt * 7);
            // never too far behind: at speed they stream out, but not off the screen
            const ex = S.x - tx, ez = S.z - tz, ed = ex * ex + ez * ez;
            if (ed > 6.25) { const k = 2.5 / Math.sqrt(ed); S.x = tx + ex * k; S.z = tz + ez * k; }
            const yaw = f.face ? ry + PI + Math.sin(t * 0.8 * S.sp + S.p) * 2.1 : t * S.sp + S.p;
            addPal(ids[i], S.x, S.y, S.z, yaw, 1, GROW, Math.sin(t * 1.3 + S.p * 2) * (0.07 + 0.04 * act), Math.sin(t * 1.1 + S.p) * 0.06);
        }
    }
}

// ----- QA: every item laid out in front of the camera -----
let SHOW = null, SHOW_BG = null;
const sCam = new T.Vector3(), sR = new T.Vector3(), sU = new T.Vector3(), sF = new T.Vector3();
function showcaseFrame() {
    const o = SHOW, ids = o.ids, t = performance.now() / 1000;
    camera.matrixWorld.extractBasis(sR, sU, sF); sCam.setFromMatrixPosition(camera.matrixWorld);
    sF.negate();
    // facing the camera: front (+z) toward it
    const base = Math.atan2(-sF.x, -sF.z);
    if (o.backdrop) {
        if (!SHOW_BG) { SHOW_BG = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: o.backdrop, fog: false })); SHOW_BG.frustumCulled = false; scene.add(SHOW_BG); }
        SHOW_BG.visible = true; SHOW_BG.material.color.set(o.backdrop); SHOW_BG.position.copy(sCam).addScaledVector(sF, o.dist + 4); SHOW_BG.quaternion.copy(camera.quaternion); SHOW_BG.scale.set(160, 90, 1);
    } else if (SHOW_BG) SHOW_BG.visible = false;
    const cols = o.cols, rows = Math.ceil(ids.length / cols);
    for (let j = 0; j < ids.length; j++) {
        const cx = (j % cols - (cols - 1) / 2) * o.gap, cy = ((rows - 1) / 2 - Math.floor(j / cols)) * o.gap * 1.05;
        const f = INFO.get(ids[j]);
        for (let r = 0; r < (o.rep || 1); r++) {
            const px = sCam.x + sR.x * cx + sU.x * cy + sF.x * o.dist + (r ? r * 0.7 : 0), py = sCam.y + sR.y * cx + sU.y * cy + sF.y * o.dist, pz = sCam.z + sR.z * cx + sU.z * cy + sF.z * o.dist;
            const yaw = base + (o.yaw !== undefined ? o.yaw : (f.face ? Math.sin(t * 0.8) * 1.2 : t * 0.8));
            addPal(ids[j], px, py, pz, yaw, 1, o.k || 1, 0, o.pitch || 0);
        }
    }
}
// ids: the items to show (default all of them), cols, gap (studs), dist (in front of the camera), k (size), yaw (fixed), rep (copies of each)
export function palsShowcase(o) {
    if (SHOW_BG) SHOW_BG.visible = false;
    SHOW = o === false || o === null || o === undefined ? null : { ids: (o && o.ids) || PALS.map((p) => p.id), cols: (o && o.cols) || 8, gap: (o && o.gap) || 3.2, dist: (o && o.dist) || 26, k: (o && o.k) || 1, yaw: o && o.yaw, rep: o && o.rep, pitch: o && o.pitch, backdrop: o && o.backdrop };
}
// (QA: the triangles of each shape's model, rich and plain; low: the simplified one)
const palsTris = (low) => Object.fromEntries(SHAPE_NAMES.map((nm, i) => { const g = buildGeo(i, !!low); const t = g.attributes.position.count / 3; g.dispose(); return [nm, t]; }));
try { if (import.meta.env && (import.meta.env.DEV || import.meta.env.VITE_QA)) window.__pals = { showcase: palsShowcase, stats: palsStats, tris: palsTris, shapes: SHAPE_NAMES, ids: PALS.map((p) => p.id), info: Object.fromEntries(PALS.map((p) => [p.id, { shape: p.shape, rich: richOf(p), rarity: p.rarity }])) }; } catch (e) { /* not a browser build */ }
