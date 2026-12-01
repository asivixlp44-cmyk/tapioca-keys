// The Tea House of Tapioca Keys, a roomy, open, bright cafe hall (shared/world.js says where everything stands; this draws it): cream
// plaster over pastel subway tiles on honey-oak boards, white pilasters with pendant lamps, a light ceiling of white beams, big sunny
// windows and a few cafe decorations (decor.js), a carpet of giant keys on the floor. From the spawn you look north up a clear aisle to
// the Boba Run's mouth in the middle of the north wall (its door's STAGE 1 plate and Recommended Level board are the one sign over it,
// THE BOBA RUN floating low in front), the four leaderboards hung on the wall either side of it (TOP SPEED, TOP WINS, TOP PLAYTIME,
// HIGHEST STAGE) with nothing in front of them, two banks of four treadmills along the aisle's sides with a sign over each, Pip's cart (a
// panda barista behind a striped awning: TRAILS on its left, TOPPINGS on its right) and the Rebirth Blender out by the side walls, the
// Worlds portal in the east wall, the FREE GIFT bag and the x2 WINS trophy pad either side of the spawn. All of it merged into the
// world's batches (world.js has the kits); its lamps' glows, the sun at its windows and what lies in shade go into the world's lamp
// glows, baked light and contact shadows (E.ctx).
import { V3 } from './engine.js';
import { big, GOLD, LIME, RED, AQUA, PINK } from './signs.js';
import { stack, lump, decal, decalUp, halo, portalDecal, mixC, shade, trophy, giftCrate, palm, XIN, wallQ, ceilQ } from './world.js';
import { keyRows } from './keycaps.js';
import * as SW from '../../shared/world.js';
import * as CF from '../../shared/config.js';

const { W, ROOM, boards, BOARD, cart, blender, worldsPortal, postSpot, BELT, giftSpot, w2Spot, boothAt, boothRy } = SW;
const { POSTS } = CF;
const one = () => 0.5;
const PL = W.plaza;
const COCOA = '#4a2a3a';

// ----- a frame: a thing built in its own coordinates (its front towards +z, x to its right-hand side... as three.js's rotation.y turns it)
// and set down at (x, z) turned ry: a booth's, a board's. box / quad / stack as the Kit's, in the frame's own x, y, z -----
export class Fr {
    constructor(K, x, z, ry) { this.K = K; this.x = x; this.z = z; this.ry = ry || 0; this.c = Math.cos(this.ry); this.s = Math.sin(this.ry); }
    at(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
    // a direction in the frame (a unit vector in x, z), in the world
    n(lx, lz) { return [lx * this.c + lz * this.s, -lx * this.s + lz * this.c]; }
    p(a) { const [x, z] = this.at(a[0], a[2]); return [x, a[1], z]; }
    box(lx, y, lz, sx, sy, sz, c, o) {
        const [x, z] = this.at(lx, lz);
        if (o && (o.rx || o.rz)) return this.K.box(x, y, z, sx, sy, sz, c, { ...o, ry: this.ry, order: 'YXZ' });
        return this.K.box(x, y, z, sx, sy, sz, c, { ...(o || {}), ry: this.ry + ((o && o.ry) || 0) });
    }
    quad(a, b, c, d, col, o) { return this.K.quad(this.p(a), this.p(b), this.p(c), this.p(d), col, o); }
    faceTo(a, b, c, d, want, col, o) { const w = this.n(want[0], want[2]); return this.K.faceTo(this.p(a), this.p(b), this.p(c), this.p(d), [w[0], want[1], w[1]], col, o); }
    stack(lx, lz, rings, sides, R, sq, glow) { const [x, z] = this.at(lx, lz); stack(this.K, x, z, rings, sides, R || one, sq, glow); }
    on(K) { return new Fr(K, this.x, this.z, this.ry); }
}

// a round thing (an ellipsoid) in a frame: its middle at (lx, y, lz), radii rx (across) and ry (up); glow: the Kit's glow number
function ball(F, lx, y, lz, rx, ry, c, o) {
    o = o || {};
    F.stack(lx, lz, [[rx * 0.45, y - ry * 0.92, shade(c, 0.86)], [rx * 0.88, y - ry * 0.55, shade(c, 0.95)], [rx, y, c], [rx * 0.88, y + ry * 0.55, shade(c, 1.03)], [rx * 0.5, y + ry * 0.92, shade(c, 1.05)], [rx * 0.12, y + ry, c]], o.sd || 10, one, o.sq || 1, o.glow || 0);
}
// a takeaway boba cup standing on kit K at (x, y, z): tea body (tapered), a cream lid, a straw, pearls showing at its foot
function bobaCup(K, x, y, z, s, tea, straw, o) {
    o = o || {};
    const sd = o.sd || 7, g = o.glow || 0;
    stack(K, x, z, [[0.62 * s, y, shade(tea, 0.8)], [0.98 * s, y + 1.9 * s, shade(tea, 1.04)], [1.0 * s, y + 2.0 * s, shade(tea, 1.04)]], sd, one, 1, g);
    stack(K, x, z, [[0.63 * s, y + 0.02, 0x4a2c1c], [0.72 * s, y + 0.5 * s, 0x4a2c1c]], sd, one, 1, g);
    stack(K, x, z, [[1.08 * s, y + 2.0 * s, 0xfff2e4], [1.08 * s, y + 2.25 * s, 0xfff2e4], [0.5 * s, y + 2.6 * s, 0xfffaf2]], sd, one, 1, g);
    K.box(x + 0.22 * s, y + 3.35 * s, z, 0.2 * s, 1.5 * s, 0.2 * s, straw, { rz: -0.14, glow: g });
}

// what stands about the hall (where no key goes): lamp posts along the aisle's edges and a few plants in pots by the walls
export const LAMPS = [[-19, 58], [19, 58], [-19, 80], [19, 80]];
// (Low keeps the nearer pair)
const lampsFor = (low) => (low ? LAMPS.slice(2) : LAMPS);
const PLANTS = [[-87, 90], [87, 90], [-87, 138], [87, 138]];
// where no key goes in the Tea House: circles [x, z, r] and boxes [x0, x1, z0, z1]
function keyless(low) {
    const noC = [[W.spawn.x, W.spawn.z, 11.5], [giftSpot.x, giftSpot.z, 5.2], ...lampsFor(low).map(([x, z]) => [x, z, 1.8]), ...PLANTS.map(([x, z]) => [x, z, 3.4]), [w2Spot.x, w2Spot.z, 4.6]];
    const noB = [];
    for (let i = 0; i < POSTS.length; i++) { const s = postSpot(i); noB.push([s.x - BELT.w / 2 - 1.6, s.x + BELT.w / 2 + 1.6, s.z - BELT.l / 2 - 3.2, s.z + BELT.l / 2 + 1]); }
    for (const q of [cart, blender]) {
        const pts = [[-13.6, -10.2], [13.6, -10.2], [13.6, 8.4], [-13.6, 8.4]].map(([lx, lz]) => boothAt(q, lx, lz));
        noB.push([Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.z)), Math.max(...pts.map((p) => p.z))]);
    }
    for (const b of boards) noB.push([b.x - BOARD.w / 2 - 2, b.x + BOARD.w / 2 + 2, b.z - 2, b.z + 6]);
    const pp = boothAt(worldsPortal, 0, 0);
    noB.push([pp.x - 14, pp.x + 4, pp.z - 12, pp.z + 12]);
    return { noC, noB };
}

// a pendant lamp on kit K: from the ceiling at height cy down to the shade's rim at y0, a pastel dome, a glowing bulb under it; its glow
// and a wide soft pool of light on everything below
function lamp(E, K, x, y0, z, cy, r, col, pool) {
    const { st } = E, shd = mixC(col, 0xffffff, 0.3), top = y0 + r * 1.05;
    K.box(x, (cy + top) / 2, z, 0.28, cy - top, 0.28, st.dark);
    K.box(x, top - 0.1, z, r * 0.3, 0.7, r * 0.3, st.cap);
    stack(K, x, z, [[r, y0, shade(shd, 0.9)], [r * 0.9, y0 + r * 0.17, shd], [r * 0.52, y0 + r * 0.62, shd], [r * 0.14, y0 + r * 0.86, shade(shd, 1.05)]], 8, one);
    K.box(x, y0 - 0.02, z, r * 0.92, 0.18, r * 0.92, st.flame, { glow: 1 });
    K.box(x, y0 + r * 0.17, z, r * 0.34, r * 0.34, r * 0.34, st.flame2, { glow: 1 });
    E.ctx.candles.push([x, y0 - 0.4, z, r * 0.5, st.flame]);
    E.ctx.bake.light(x, y0 - 1, z, E.ctx.lampCol, pool || 44, 0.5);
}

// ----- the shell: walls, ceiling, pilasters, pendant lamps, windows, the course's mouth -----
function shell(E) {
    const { Wd, st, low, R, S, ctx } = E, { C: C0, Q: Q0, W: W0, T: T0, X } = S, LH = ROOM.lobbyH, NZ = PL.z0, MX = XIN, bake = ctx.bake, night = Wd.id === 'void', dec = ctx.dec;
    const rail = shade(st.wood, 0.92), base = shade(st.wood, 0.76), white = st.cap, ceilC = mixC(white, Wd.wall, 0.45);
    // the daylight's fill from high in the hall, so the upper walls are never dim
    for (const x of [-62, 0, 62]) bake.light(x, 30, 95, night ? 0x8a7aff : 0xffeedd, 62, 0.24);
    const yb = 5.2, yt = LH - 4;
    // a wall along x at z facing fz, x0..x1: plaster, a frieze, tiles up the foot, an oak rail and baseboard, a cornice; the same along z
    const wallX = (z, fz, x0, x1) => {
        const band = (a, b, K, c, tl) => { if (b > a + 0.01) K.faceTo([x0, a, z], [x1, a, z], [x1, b, z], [x0, b, z], [0, 0, fz], c, { uv: [x0 / tl, a / tl, x1 / tl, b / tl] }); };
        band(-2, yb, T0, 0xffffff, 4); band(yb, yt, C0, Wd.wall, 8); band(yt, LH, C0, Wd.wall2, 8);
        const m = (x0 + x1) / 2, l = x1 - x0;
        W0.box(m, yb - 0.1, z + fz * 0.3, l, 0.8, 0.6, rail, { tile: 4 }); W0.box(m, 0.55, z + fz * 0.22, l, 1.1, 0.44, base, { tile: 4 });
        C0.box(m, yt - 0.4, z + fz * 0.45, l, 0.9, 0.9, white, { tile: 8 });
    };
    const wallZq = (x, fx, z0, z1) => {
        wallQ(T0, x, z0, z1, -2, yb, fx, 0xffffff, { tile: 4 }); wallQ(C0, x, z0, z1, yb, yt, fx, Wd.wall); wallQ(C0, x, z0, z1, yt, LH, fx, Wd.wall2);
        const m = (z0 + z1) / 2, l = z1 - z0;
        W0.box(x + fx * 0.3, yb - 0.1, m, 0.6, 0.8, l, rail, { tile: 4 }); W0.box(x + fx * 0.22, 0.55, m, 0.44, 1.1, l, base, { tile: 4 }); C0.box(x + fx * 0.45, yt - 0.4, m, 0.9, 0.9, l, white, { tile: 8 });
    };
    wallX(PL.z1, -1, PL.x0, PL.x1); wallZq(PL.x0, 1, NZ, PL.z1); wallZq(PL.x1, -1, NZ, PL.z1);
    wallX(NZ, 1, PL.x0, -MX); wallX(NZ, 1, MX, PL.x1);
    // the mouth: a pair of cup-sleeve pillars either side of it, a lantern on each
    const sleeve = Wd.banner;
    for (const sx of [-1, 1]) {
        const cx = sx * (MX + 2.4), cz = NZ + 1.9;
        C0.box(cx, 14, cz, 3.0, 28, 3.0, 0xfff6ec, { tile: 8 });
        Q0.box(cx, 0.9, cz, 4.2, 1.8, 4.2, mixC(st.cap, Wd.trim, 0.3));
        for (let j = 0; j < 6; j++) Q0.box(cx, 3.4 + j * 4.2, cz, 3.3, 1.8, 3.3, j & 1 ? mixC(sleeve, 0xffffff, 0.3) : sleeve);
        Q0.box(cx, 28.4, cz, 3.8, 0.9, 3.8, st.cap);
        stack(Q0, cx, cz, [[0.4, 28.8, sleeve], [1.2, 29.6, mixC(sleeve, 0xffffff, 0.45)], [1.3, 30.6, mixC(sleeve, 0xffffff, 0.55)], [0.3, 31.6, st.cap]], 8, one, 1, 1);
        ctx.candles.push([cx, 30, cz, 1.6, st.flame]);
        bake.light(cx, 28, cz + 3, ctx.lampCol, 24, 0.4);
        ctx.shadows.floor(cx, 0, cz, 3.4, 3.4, 0.3);
    }
    bake.light(0, 26, NZ + 6, ctx.lampCol, 34, 0.5);
    // ----- the ceiling: light, white beams across (and a few the long way), big pendant lamps hung from the crossings -----
    ceilQ(C0, PL.x0, PL.x1, NZ, PL.z1, LH, ceilC);
    const TZ = [58, 94, 130], LX = [-62, -31, 0, 31, 62], mx = (PL.x0 + PL.x1) / 2;
    for (const z of TZ) C0.box(mx, LH - 1.5, z, PL.x1 - PL.x0, 3, 2.6, white, { tile: 8 });
    for (const x of LX) C0.box(x, LH - 0.9, (NZ + PL.z1) / 2, 1.8, 1.8, PL.z1 - NZ, shade(white, 0.97), { tile: 8 });
    // (the big pendant lamps hang clear of the middle line, so none of them is ever in front of the mouth's sign)
    let li = 0;
    for (const x of low ? [-47, 47] : [-62, -31, 31, 62]) for (const z of [76, 112]) { lamp(E, Q0, x, LH - 14, z, LH - 3, 4.4, st.bulbs[li % st.bulbs.length], low ? 56 : 52); li++; }
    // ----- pilasters along the walls, a pendant lamp by each, a big sunny window every other bay, and a few decorations between -----
    const bay = 44, avW = [], avE = [], avS = [], wy = 24, wh = 15;
    const posts = (axis, c, f, a0, a1, av) => {
        const n = Math.max(1, Math.round((a1 - a0) / bay)), sp = (a1 - a0) / n;
        for (let i = 0; i <= n; i++) {
            const a = a0 + i * sp, corner = i === 0 || i === n;
            const x = axis === 'z' ? c + f * 0.9 : a, z = axis === 'z' ? a : c + f * 0.9;
            if (!corner) {
                C0.box(x, (LH - 3.4) / 2, z, axis === 'z' ? 1.8 : 3, LH - 3.4, axis === 'z' ? 3 : 1.8, white, { tile: 8 });
                W0.box(x, 0.8, z, axis === 'z' ? 2.4 : 3.6, 1.6, axis === 'z' ? 3.6 : 2.4, base, { tile: 4 });
                W0.box(x, yb + 0.2, z, axis === 'z' ? 2.2 : 3.4, 0.6, axis === 'z' ? 3.4 : 2.2, rail, { tile: 4 });
                av.push([a - 2.4, a + 2.4]);
                const lx = axis === 'z' ? c + f * 7 : a, lz = axis === 'z' ? a : c + f * 7;
                lamp(E, Q0, lx, LH - 17, lz, LH - 3, 3.0, st.bulbs[(i + li++) % st.bulbs.length], 36);
            }
            if (i < n && i % 2 === 0) {
                const m = a + sp / 2;
                if (axis === 'z') dec.put(X, dec.windowId, c, wy, m, wh, f, 0, { lift: 0.2 }); else dec.put(X, dec.windowId, m, wy, c, wh, 0, f, { lift: 0.2 });
                bake.window(axis === 'z' ? c : m, wy, axis === 'z' ? m : c, f, { axis: axis === 'z' ? 'x' : 'z', reach: 56, drop: 0.76, strength: night ? 0.55 : 0.95, hw: 5.4, hh: 7, colour: night ? 0x8aa6ff : 0xfff0cc });
                av.push([m - 6, m + 6]);
            }
        }
    };
    posts('z', PL.x0, 1, NZ + 2, PL.z1, avW); posts('z', PL.x1, -1, NZ + 2, PL.z1, avE); posts('x', PL.z1, -1, PL.x0 + 2, PL.x1 - 2, avS);
    const rows = low ? [10, 26] : [10, 20, 30];
    const avoidW = (z, w) => avW.some((a) => z + w / 2 > a[0] && z - w / 2 < a[1]);
    const pz = boothAt(worldsPortal, 0, 0).z;
    const avoidE = (z, w, y) => avE.some((a) => z + w / 2 > a[0] && z - w / 2 < a[1]) || (y < 30 && z + w / 2 > pz - 11 && z - w / 2 < pz + 11);
    const avoidS = (x, w) => avS.some((a) => x + w / 2 > a[0] && x - w / 2 < a[1]);
    dec.wall(X, R, PL.x0, 1, NZ + 3, PL.z1 - 1, rows, avoidW, { gap: 7, dens: 0.4 });
    dec.wall(X, R, PL.x1, -1, NZ + 3, PL.z1 - 1, rows, avoidE, { gap: 7, dens: 0.4 });
    dec.wall(X, R, PL.z1, -1, PL.x0 + 3, PL.x1 - 3, rows, avoidS, { axis: 'x', gap: 7, dens: 0.4 });
    // the north wall's two stretches: the boards hang on them; a few decorations above (over a board's stand, none below its top)
    const avN = (x, w, y, h) => y < 18 || (x + w / 2 > -MX - 4 && x - w / 2 < MX + 4) || boards.some((b) => x + w / 2 > b.x - BOARD.w / 2 - 3 && x - w / 2 < b.x + BOARD.w / 2 + 3 && y - (h || 6) / 2 < BOARD.y + BOARD.h / 2 + 8);
    dec.wall(X, R, NZ, 1, PL.x0 + 3, PL.x1 - 3, [24, 33], avN, { axis: 'x', gap: 8, dens: 0.4 });
}

// ----- the welcome rug you spawn on: a ring of cream with a candy-striped edge, a bright ring on it -----
function dais(E) {
    const { st, S, D, low } = E, P0 = S.Q, n = low ? 12 : 20, R0 = 10.4, y1 = 0.12, cx = W.spawn.x, cz = W.spawn.z, pt = (i, r, y) => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) {
        const am = (i + 0.5) / n * Math.PI * 2;
        P0.faceTo(pt(i, R0, -0.2), pt(i + 1, R0, -0.2), pt(i + 1, R0, y1), pt(i, R0, y1), [Math.cos(am), 0, Math.sin(am)], E.Wd.banner);
        P0.faceTo(pt(i, R0, y1), pt(i + 1, R0, y1), [cx, y1, cz], [cx, y1, cz], [0, 1, 0], mixC(st.cap, E.Wd.trim, 0.18));
        P0.faceTo(pt(i, R0 - 1.0, y1 + 0.02), pt(i + 1, R0 - 1.0, y1 + 0.02), pt(i + 1, R0 - 0.45, y1 + 0.02), pt(i, R0 - 0.45, y1 + 0.02), [0, 1, 0], i % 2 ? E.Wd.banner : 0xfff6ec);
    }
    decal(D, 3, cx, y1 + 0.05, cz, 8.9, 8.9, mixC(E.Wd.trim, 0xffffff, 0.1), 0, 1, 0);
    E.ctx.shadows.floor(cx, 0, cz, 12.6, 12.6, 0.2, { box: 0, lift: 0.04 });
}

// ----- lamp posts: a slim cream post, a glowing paper-lantern ball on it -----
function lampPost(E, x, z) {
    const { st, Wd, S } = E, P0 = S.Q, h = 7.2;
    P0.box(x, 0.35, z, 1.6, 0.7, 1.6, mixC(st.cap, Wd.trim, 0.25), { soft: true });
    P0.box(x, h / 2, z, 0.36, h, 0.36, st.cap);
    for (const y of [1.6, 3.6]) P0.box(x, y, z, 0.7, 0.3, 0.7, Wd.banner);
    stack(P0, x, z, [[0.5, h + 0.2, shade(Wd.banner, 0.9)], [1.5, h + 1.1, mixC(Wd.banner, 0xffffff, 0.35)], [1.7, h + 2.3, mixC(Wd.banner, 0xffffff, 0.5)], [1.2, h + 3.3, mixC(Wd.banner, 0xffffff, 0.45)], [0.3, h + 3.6, st.cap]], 8, one, 1, 1);
    P0.box(x, h + 2.2, z, 0.8, 0.8, 0.8, st.flame2, { glow: 1 });
    E.ctx.candles.push([x, h + 2.2, z, 1.5, st.flame]);
    E.ctx.bake.light(x, h + 1.4, z, E.ctx.lampCol, 24, 0.45);
    E.ctx.shadows.floor(x, 0, z, 1.9, 1.9, 0.3);
}
// a plant in a big white pot
function plant(E, x, z) {
    const { st, Wd, R, low, S } = E;
    S.Q.box(x, 0.4, z, 3.6, 0.8, 3.6, mixC(st.cap, Wd.trim, 0.2), { soft: true });
    E.ctx.shadows.floor(x, 0, z, 3.4, 3.4, 0.3);
    palm(S.Q, x, z, 12 + (R() * 3), st, R, low, 0.5);
}

// ----- a leaderboard's stand: the chalkboard hangs well up the wall (shared/world.js BOARD) over an oak sideboard, between two honey posts
// with paper lanterns, under a striped awning; the screen itself (its own texture) is the world's -----
function boardStand(E, bd) {
    const { st, S, Wd } = E, P0 = S.Q, W0 = S.W, F = new Fr(P0, bd.x, bd.z, bd.ry || 0), Fw = F.on(W0), Fs = F.on(S.C);
    const hw = BOARD.w / 2 + 0.9, top = BOARD.y + BOARD.h / 2, base = BOARD.base, ph = top + 3.4;
    // the sideboard: an oak cabinet on a low plinth, a pair of doors, a cream top
    Fw.box(0, 0.4, 0.3, BOARD.w + 2.4, 0.8, 2.8, shade(st.wood, 0.7), { tile: 4 });
    Fw.box(0, base / 2 + 0.2, 0.3, BOARD.w + 1.8, base - 0.8, 2.6, shade(st.wood, 0.9), { tile: 4 });
    for (const s of [-1, 1]) Fw.box(s * 6.0, base / 2 + 0.2, 1.7, 10.6, base - 1.8, 0.2, st.wood, { tile: 4 });
    Fs.box(0, base - 0.2, 0.4, BOARD.w + 3.0, 0.5, 3.4, mixC(st.cap, Wd.trim, 0.12), { tile: 8 });
    for (const s of [-1, 1]) {
        Fw.box(s * hw, ph / 2, 0, 1.4, ph, 1.6, st.wood, { tile: 4 });
        F.box(s * hw, ph + 0.4, 0, 2.0, 0.8, 2.0, st.cap);
        for (const y of [base + 1.6, base + 7.6, base + 13.6]) F.box(s * hw, y, 0, 1.7, 0.5, 1.9, Wd.banner);
        // a glowing paper lantern on each post's cap
        const [cx, cz] = F.at(s * hw, 0);
        stack(P0, cx, cz, [[0.4, ph + 0.8, Wd.banner], [1.1, ph + 1.6, mixC(Wd.banner, 0xffffff, 0.4)], [1.2, ph + 2.5, mixC(Wd.banner, 0xffffff, 0.5)], [0.3, ph + 3.4, st.cap]], 6, one, 1, 1);
        E.ctx.candles.push([cx, ph + 2.2, cz, 1.3, st.flame]);
        E.ctx.bake.light(cx, ph + 1.8, cz, E.ctx.lampCol, 22, 0.3);
    }
    F.box(0, BOARD.y, -0.2, BOARD.w + 1.4, BOARD.h + 1.4, 0.6, st.wood2, { soft: !E.low });
    Fw.box(0, top + 1.2, 0.2, BOARD.w + 2.6, 0.9, 1.5, st.wood, { tile: 4 });
    // the awning: stripes sloping out over the top edge
    const ns = 8, sw = (BOARD.w + 2.8) / ns;
    for (let k = 0; k < ns; k++) F.box(-(BOARD.w + 2.8) / 2 + (k + 0.5) * sw, top + 2.3, 1.4, sw * 0.99, 0.28, 3.0, k & 1 ? st.cloth2 : st.cloth, { rx: 0.42 });
    E.ctx.shadows.floor(bd.x, 0, bd.z, BOARD.w / 2 + 1.6, 2.8, 0.3, { ry: bd.ry || 0, box: 0.92 });
}

// ----- the x2 WINS trophy pad -----
function w2Pad(E) {
    const { st, S, signs } = E, P0 = S.Q, x = w2Spot.x, z = w2Spot.z;
    P0.box(x, 0.1, z, 7.4, 0.2, 7.4, st.cap);
    P0.box(x, 0.18, z, 6.4, 0.2, 6.4, 0xffc21e, { glow: 1 });
    P0.box(x, 0.24, z, 4.6, 0.2, 4.6, 0xfff2a0, { glow: 2 });
    trophy(P0, x, z, E.ctx, 0);
    E.ctx.shadows.floor(x, 0, z, 5.2, 5.2, 0.25, { box: 0.8 });
    signs.add([big('x2 WINS', GOLD, 112, COCOA, 'crown'), { t: 'double the Wins from every TO GO pad', c: '#ffffff', s: COCOA, px: 38 }], 8.5, new V3(x, 16, z), true, 80, 14);
}

// ----- a cafe booth in its own frame (front towards +z): the platform, the back wall (tiled to the counter, cream plaster above), side walls,
// white posts with a lamp, a striped market awning for a roof (o.gap: a hole in its middle for something tall; o.awningR: the right half
// in other colours), the counter (tiled front, an oak top) -----
function boothShell(E, q, o) {
    o = o || {};
    const { Wd, st, low, S } = E, { C: S0, Q: P0, W: W0, T: T0 } = S, F = new Fr(P0, q.x, q.z, boothRy(q)), Fs = F.on(S0), Fw = F.on(W0), Ft = F.on(T0);
    const rail = shade(st.wood, 0.92), base = shade(st.wood, 0.76), aw = o.awning || [st.cloth, st.cloth2], awR = o.awningR || aw;
    { const [bx, bz] = F.at(0, -1.4); E.ctx.shadows.floor(bx, 0, bz, 15.8, 11.2, 0.3, { ry: boothRy(q), box: 0.95 }); }
    Fw.box(0, 0.17, -1.4, 28, 0.34, 18.6, shade(st.wood, 0.9), { tile: 4 });
    // the back wall: cream plaster, tiled up its foot, an oak rail
    Fs.box(0, 5, -8, 24, 10, 3, mixC(Wd.wall, Wd.trim, 0.2), { tile: 8 });
    Ft.box(0, 2.2, -6.4, 24, 4.4, 0.3, 0xffffff, { tile: 4 });
    Fw.box(0, 4.55, -6.3, 24.4, 0.6, 0.6, rail, { tile: 4 });
    // the side walls: tiled half walls, a white post at the front with a lantern
    for (const sx of [-1, 1]) {
        Ft.box(sx * 11.7, 3.1, -3.2, 1.2, 6.2, 9.2, 0xffffff, { tile: 4 });
        Fw.box(sx * 11.7, 6.4, -3.2, 1.5, 0.5, 9.4, rail, { tile: 4 });
        Fw.box(sx * 11.7, 9.5, 5.6, 1.5, 10, 1.5, st.cap, { tile: 4 });
        for (const y of [1.2, 8.6]) F.box(sx * 11.7, y, 5.6, 1.9, 0.5, 1.9, rail);
        // a little round lantern by the post: a glowing ball on a bracket
        F.box(sx * 10.5, 8.6, 6.4, 1.6, 0.2, 0.2, st.wood);
        const [lx, lz] = F.at(sx * 10.0, 6.6);
        stack(P0, lx, lz, [[0.3, 7.2, st.cap], [0.9, 7.8, mixC(Wd.banner, 0xffffff, 0.45)], [0.95, 8.4, mixC(Wd.banner, 0xffffff, 0.55)], [0.3, 8.9, st.cap]], 8, one, 1, 1);
        E.ctx.candles.push([lx, 8.2, lz, 0.9, st.flame]);
        E.ctx.bake.light(lx, 8.0, lz, E.ctx.lampCol, 18, 0.35);
    }
    // the roof: a striped market awning, two slopes meeting at a ridge, scalloped along the eaves; a hole in the middle when asked
    const rise = 5.8, run = 7.4, ang = Math.atan2(rise, run), L = Math.hypot(rise, run) + 0.5, NS = 14, sw = 26 / NS;
    for (const s of [-1, 1]) for (let i = 0; i < NS; i++) {
        const x = -13 + (i + 0.5) * sw;
        if (o.gap && Math.abs(x) < o.gap) continue;
        const A = x > 0 ? awR : aw, c = i & 1 ? A[1] : A[0];
        Fw.box(x, 10.6 + rise / 2, -1.4 + s * run / 2, sw * 0.995, 0.5, L, c, { rx: s * ang, tile: 4 });
        if (s > 0) F.box(x, 10.35, -1.4 + run + 0.25, sw * 0.995, 0.9 + (i & 1 ? 0 : 0.5), 0.3, c);
    }
    F.box(0, 16.5, -1.4, 26.6, 0.5, 0.7, st.cap);
    // the counter: tiles on its face, an oak top, a lip
    Ft.box(0, 2.1, 5.25, 21.6, 4.2, 0.3, 0xffffff, { tile: 4 });
    Fs.box(0, 2.0, 3, 21.6, 4.0, 4.3, mixC(Wd.trim, 0xffffff, 0.45), { tile: 8 });
    Fw.box(0, 4.4, 3, 22.6, 0.45, 5.0, st.wood, { tile: 4 });
    Fw.box(0, 0.5, 5.3, 21.8, 1.0, 0.5, base, { tile: 4 });
    void low;
    return F;
}

// a jar's glass: what's in it glowing dully through, deep at the foot
const jar = (F, lx, lz, y, h, w, c) => {
    F.stack(lx, lz, [[w * 0.9, y, shade(c, 0.85)], [w, y + 0.3, c], [w, y + h, mixC(c, 0xffffff, 0.2)], [w * 0.7, y + h + 0.3, 0xeaf4f8]], 7, one, 1, 1);
    F.box(lx, y + h + 0.5, lz, w * 1.1, 0.34, w * 1.1, 0xff9ac8);
};

// ----- Pip: a friendly panda barista behind the counter: a round white body, black arms and legs, a round head with black ears and eye
// patches, a little pink barista cap, an apron with a cup on its pocket; one paw waves, the other holds out a boba cup. All of him bobs a little,
// the way a keeper breathes -----
const keeperLocalZ = -3.5;
function pip(E, F) {
    const lz = keeperLocalZ, bob = 3.12, black = 0x2e2830, white = 0xfffaf2, pink = 0xff9ac4, cream = 0xfff0e0;
    // the legs and feet (mostly behind the counter)
    for (const s of [-1, 1]) { ball(F, s * 1.6, 1.6, lz, 1.4, 1.8, black, { glow: bob }); F.box(s * 1.6, 0.55, lz + 1.0, 2.0, 1.0, 2.6, black, { soft: true, glow: bob }); }
    // the round body, the apron over it (a bib with straps, a skirt, a pocket with a little cup)
    ball(F, 0, 5.2, lz, 3.4, 3.4, white, { sd: 12, glow: bob });
    F.box(0, 4.0, lz + 3.0, 4.6, 5.0, 0.3, pink, { glow: bob });
    F.box(0, 7.0, lz + 2.8, 3.0, 2.4, 0.3, pink, { glow: bob });
    for (const s of [-1, 1]) F.box(s * 1.3, 8.1, lz + 2.4, 0.4, 1.8, 0.3, pink, { rz: s * 0.12, glow: bob });
    F.box(0, 3.2, lz + 3.2, 2.6, 1.6, 0.14, cream, { glow: bob });
    F.box(0, 3.1, lz + 3.32, 0.9, 1.0, 0.1, 0xd8a070, { glow: bob });
    F.box(0, 3.75, lz + 3.32, 1.1, 0.22, 0.1, 0xfff2e4, { glow: bob });
    // the arms: ours left (-x) waves up, ours right holds out a cup
    F.box(-3.7, 7.0, lz + 0.4, 1.7, 3.6, 1.7, black, { rz: -0.7, soft: true, glow: bob });
    ball(F, -5.1, 9.0, lz + 0.6, 1.2, 1.2, black, { glow: bob });
    F.box(3.6, 6.2, lz + 1.4, 1.7, 3.4, 1.7, black, { rx: -0.9, rz: 0.2, soft: true, glow: bob });
    ball(F, 3.9, 5.2, lz + 3.5, 1.2, 1.2, black, { glow: bob });
    // (the cup in his paw: tea, a lid, a pink straw; its pearls)
    { const [cx, cz] = F.at(3.9, lz + 4.3); stack(E.S.Q, cx, cz, [[0.7, 5.2, 0xe0b080], [1.0, 7.2, 0xf0c898], [1.0, 7.5, 0xfff2e4], [0.4, 7.9, 0xfffaf2]], 8, one, 1, bob); E.S.Q.box(cx + 0.2, 8.8, cz, 0.22, 1.9, 0.22, pink, { rz: -0.14, glow: bob }); }
    // the head: round and white, black ears, black eye patches, white eyes with black pupils, a black nose, a smile, rosy cheeks
    ball(F, 0, 10.2, lz + 0.3, 3.2, 2.8, white, { sd: 12, glow: bob });
    for (const s of [-1, 1]) {
        ball(F, s * 2.6, 12.6, lz - 0.2, 1.2, 1.2, black, { glow: bob });
        F.box(s * 1.3, 10.4, lz + 3.2, 1.3, 1.7, 0.36, black, { rz: s * 0.5, soft: true, glow: bob });
        F.box(s * 1.2, 10.55, lz + 3.45, 0.56, 0.72, 0.2, white, { glow: bob });
        F.box(s * 1.2, 10.5, lz + 3.58, 0.3, 0.42, 0.14, black, { glow: bob });
        F.box(s * 2.2, 9.5, lz + 3.0, 0.9, 0.5, 0.2, 0xff9ab0, { glow: bob });
    }
    F.box(0, 9.7, lz + 3.5, 0.95, 0.6, 0.42, black, { soft: true, glow: bob });
    F.box(-0.4, 8.95, lz + 3.4, 0.5, 0.2, 0.2, black, { rz: -0.4, glow: bob }); F.box(0.4, 8.95, lz + 3.4, 0.5, 0.2, 0.2, black, { rz: 0.4, glow: bob });
    // the little barista cap
    F.stack(0, lz + 0.3, [[1.9, 12.4, pink], [1.9, 13.0, pink], [1.7, 13.5, white], [0.5, 13.8, white]], 8, one, 1, bob);
    F.box(0, 13.9, lz + 0.3, 0.8, 0.5, 0.8, pink, { glow: bob });
}

// ----- Pip's cart: one booth, two bays under a striped awning: TRAILS on the left (a rack of ribbon spools in every trail colour, a
// sample of a rainbow trail on the counter) and TOPPINGS on the right (shelves of jars: pearls, jelly, popping boba, fruit, a counter
// of cups and sauces, a bell, a tip jar); Pip behind the counter between them -----
function pipsCart(E) {
    const { Wd, st, S, signs, low, ctx } = E, q = cart, { Q: P0, W: W0 } = S, F = boothShell(E, q, { awning: [Wd.banner, 0xfff6ec], awningR: [st.accent, 0xfff6ec] }), Fw = F.on(W0);
    const JC = [0x4a2c1c, 0xff9ac8, 0xffd860, 0x9ae0a0, 0x9ad8ff, 0xc8a0ff, 0xff9a60];
    // a post between the two bays, behind the counter
    Fw.box(0, 7, -6.0, 0.9, 9, 1.0, st.wood, { tile: 4 });
    // the Trails bay (left): a rack of spools on the back wall, a sample ribbon of sparkle on the counter
    for (const y of [4.6, 7.4]) Fw.box(-6.1, y, -6.1, 10.4, 0.4, 1.4, st.wood, { tile: 4 });
    const TC = CF.TRAILS.slice(1).map((t) => t.c1);
    for (let i = 0; i < (low ? 6 : 8); i++) {
        const c = TC[i % TC.length], lx = -10.4 + i * (low ? 1.9 : 1.4), y = i % 2 ? 7.6 : 4.8;
        F.stack(lx, -6.0, [[0.55, y, shade(c, 0.85)], [0.6, y + 0.3, c], [0.6, y + 1.6, mixC(c, 0xffffff, 0.2)], [0.42, y + 1.9, st.cap]], 7, one, 1, 1);
    }
    for (let i = 0; i < 5; i++) F.box(-9.6 + i * 2.1, 5.2 + Math.sin(i * 1.1) * 0.5, 3.4, 1.7, 0.22, 0.9, TC[i % TC.length], { rz: (i % 2 ? -1 : 1) * 0.22, glow: 1 });
    F.stack(-6.1, 3.6, [[1.0, 4.65, 0xffffff], [1.2, 5.3, TC[1]], [1.2, 6.6, mixC(TC[1], 0xffffff, 0.4)], [0.3, 7.0, st.cap]], 8, one, 1, 1);
    // the Toppings bay (right): shelves of jars on the back wall, cups with straws and a tip jar on the counter
    for (const y of [4.6, 6.9, 9.0]) {
        Fw.box(6.1, y, -6.1, 10.4, 0.4, 1.4, st.wood, { tile: 4 });
        if (y > 8) continue;
        for (let i = 0; i < (low ? 3 : 5); i++) jar(F, 1.9 + i * (low ? 4.0 : 2.1) + ((y * 7 + i * 3) % 2) * 0.3, -6.0, y + 0.2, 1.0 + ((i + Math.round(y)) % 3) * 0.3, 0.8, JC[(i * 3 + Math.round(y)) % JC.length]);
    }
    for (let i = 0; i < 4; i++) { const [lx, lz] = F.at(2.6 + i * 2.2, 3.8 + (i % 2) * 1.0); bobaCup(P0, lx, 4.65, lz, 0.62, JC[(i + 1) % JC.length] === 0x4a2c1c ? 0xe0b080 : mixC(JC[(i + 1) % JC.length], 0xe8c8a0, 0.5), JC[(i + 3) % JC.length]); }
    jar(F, 10.2, 3.2, 4.65, 1.3, 0.9, 0x4a2c1c);
    F.stack(7.6, 2.4, [[0.9, 4.65, 0xffd860], [0.8, 5.1, 0xffe27a], [0.2, 5.6, 0xffd860]], 8, one);
    // Pip himself, in the middle behind the counter
    pip(E, F.on(P0));
    // the signs: one over each bay, and Pip's over both
    for (const [lx, words, g, px] of [[-6.1, 'TRAILS', AQUA, 118], [6.1, 'TOPPINGS', LIME, 104]]) {
        const [sx, sz] = F.at(lx, 5.0);
        signs.add([big(words, g, px, COCOA), { t: lx < 0 ? 'rainbow ribbons behind you' : 'more Speed, for good', c: '#ffffff', s: COCOA, px: 34 }], 11, new V3(sx, 20, sz), false, 58);
    }
    { const [sx, sz] = F.at(0, 5.0); signs.add([big("PIP'S CART", GOLD, 100, COCOA)], 11, new V3(sx, 23.4, sz), false, 62); }
    ctx.bake.light(...(() => { const p = F.at(0, 2); return [p[0], 12, p[1]]; })(), ctx.lampCol, 30, 0.45);
}

// ----- the Rebirth Blender: a booth whose counter is a tiled pedestal; on it a giant blender: a cream motor base with dials and a big
// round pink button, a tall clear jug full of berry smoothie, a lid with a knob, blades at its foot; a ring of little bulbs round the
// jug; the awning leaves a gap for it -----
function altar(E) {
    const { Wd, st, S, signs, low, D } = E, q = blender, { C: S0, Q: P0 } = S, F = boothShell(E, q, { awning: [0xffe27a, 0xfff6ec], gap: 7.4 }), Fs = F.on(S0);
    // the pedestal: a tiled step, a cream plinth
    Fs.box(0, 1.8, -3.2, 12, 3.6, 8.0, mixC(Wd.trim, 0xffffff, 0.4), { tile: 8 });
    F.box(0, 3.75, -3.2, 12.8, 0.3, 8.8, st.cap);
    const jx = 0, jz = -3.2, y0 = 3.9, smoothie = 0xff6a98, smoothie2 = 0xffa8c8, jr = 4.2;
    // the motor base: a cream block with a pink button and two dials
    F.box(jx, y0 + 1.4, jz, 10.4, 2.8, 8.0, st.cap, { soft: !low });
    F.box(jx, y0 + 2.9, jz, 8.4, 0.3, 6.2, shade(st.cap, 0.92));
    F.box(jx, y0 + 1.5, jz + 4.05, 3.0, 1.6, 0.3, 0xff6a98, { glow: 1, soft: true });
    for (const s of [-1, 1]) F.box(s * 3.6, y0 + 1.5, jz + 4.05, 1.1, 1.1, 0.4, s > 0 ? 0x7ad8ff : 0xffd860);
    // the jug: clear (a faint cream glass) round the smoothie, a handle, a spout lip, a lid with a knob
    F.stack(jx, jz, [[jr * 0.62, y0 + 2.9, shade(smoothie, 0.8)], [jr * 0.86, y0 + 4.4, smoothie], [jr, y0 + 8.0, mixC(smoothie, smoothie2, 0.5)], [jr * 1.03, y0 + 11.2, smoothie2], [jr * 1.03, y0 + 14.0, mixC(smoothie2, 0xffffff, 0.5)], [jr * 1.0, y0 + 14.3, 0xfff0f6]], low ? 10 : 14, one, 1, 1);
    F.stack(jx, jz, [[jr * 1.07, y0 + 13.5, 0xfdfbff], [jr * 1.07, y0 + 14.2, 0xfdfbff]], low ? 10 : 14, one);
    F.box(jx - jr * 0.78, y0 + 8.8, jz + jr * 0.62, 0.7, 8.4, 0.5, 0xffffff, { ry: 0.5, glow: 1 });
    // (little dark pearls and a pink straw whirling in it)
    for (let i = 0; i < (low ? 6 : 11); i++) { const a = i * 2.4, rr = 0.9 + (i % 4) * 0.7; F.box(jx + Math.cos(a) * rr, y0 + 4.6 + i * 0.55, jz + Math.sin(a) * rr, 0.9, 0.9, 0.9, 0x4a2c1c, { soft: true, glow: 1 }); }
    F.box(jx + 0.4, y0 + 10.0, jz, 0.55, 5.4, 0.55, 0xff7aa8, { rz: -0.22 });
    F.box(jx + jr + 0.9, y0 + 8.4, jz, 0.7, 6.8, 1.0, st.cap, { soft: true }); F.box(jx + jr + 0.5, y0 + 11.7, jz, 1.5, 0.7, 1.0, st.cap); F.box(jx + jr + 0.5, y0 + 5.0, jz, 1.5, 0.7, 1.0, st.cap);
    F.stack(jx, jz, [[jr * 1.12, y0 + 14.3, 0xffd0e0], [jr * 1.12, y0 + 15.0, 0xffd0e0], [jr * 0.6, y0 + 15.4, 0xffe0ec], [jr * 0.2, y0 + 15.7, 0xffd0e0]], low ? 10 : 14, one);
    F.box(jx, y0 + 16.2, jz, 1.0, 0.9, 1.0, 0xff6a98, { glow: 1, soft: true });
    // the blades at the jug's foot
    for (let i = 0; i < 3; i++) F.box(jx, y0 + 3.15, jz, 3.4, 0.14, 0.7, st.steel, { ry: i * Math.PI / 3 });
    // the ring of little bulbs round the middle of the jug (a rainbow of them, glowing)
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; F.box(jx + Math.cos(a) * 6.6, y0 + 9.0 + (i % 2) * 0.3, jz + Math.sin(a) * 6.6, 0.7, 0.7, 0.7, st.bulbs[i % st.bulbs.length], { glow: 1, soft: true }); }
    const [ox, oz] = F.at(jx, jz);
    E.ctx.candles.push([ox, y0 + 9.5, oz, 4.0, 0xffa8c8]);
    E.ctx.bake.light(ox, y0 + 9.0, oz, 0xffa0c8, 26, 0.6);
    // the glow of it on the pedestal: a pink ring (the floor decal)
    { const [cx, cz] = F.at(0, 3.4); decal(D, 3, cx, 4.78, cz, 4.0, 4.0, 0xff7ac0, 0, 1, 0); }
    // two floor lamps at the dais corners
    for (const sx of [-1, 1]) { const [cx, cz] = F.at(sx * 12.6, 6.2); P0.box(cx, 3.2, cz, 0.4, 6.4, 0.4, st.cap); stack(P0, cx, cz, [[1.2, 6.2, 0xffe27a], [1.4, 7.4, 0xffeaa0], [0.9, 8.4, 0xffe27a], [0.2, 8.8, st.cap]], 8, one, 1, 1); E.ctx.candles.push([cx, 7.4, cz, 2.0, st.flame]); E.ctx.bake.light(cx, 7.4, cz, E.ctx.lampCol, 20, 0.4); E.ctx.shadows.floor(cx, 0, cz, 1.2, 1.2, 0.25); }
    { const [sx, sz] = F.at(0, 5.0); signs.add([big('REBIRTH BLENDER', PINK, 100, COCOA), { t: 'start again stronger: a bigger multiplier, for good', c: '#ffffff', s: COCOA, px: 36 }], 13, new V3(sx, 24.5, sz), false, 62); }
}

// ----- the WORLDS portal: a round pool of swirling tea standing between two cup-sleeve pillars in the east wall, ringed by a giant
// candy-striped straw, a striped awning over it -----
function portal(E) {
    const { Wd, st, S, D, signs, low } = E, q = worldsPortal, sleeve = Wd.banner, F = new Fr(S.Q, q.x, q.z, boothRy(q)), Fs = F.on(S.C);
    for (const sx of [-1, 1]) {
        // a pillar of stacked cup sleeves: cream and the world's colour in bands, a cream cap
        const px = sx * 8.9;
        Fs.box(px, 10, 0, 2.6, 20, 2.6, 0xfff6ec, { tile: 8 });
        F.box(px, 0.9, 0, 3.8, 1.8, 3.8, mixC(st.cap, Wd.trim, 0.3));
        for (let j = 0; j < 5; j++) F.box(px, 3.2 + j * 3.6, 0, 2.9, 1.5, 2.9, j & 1 ? mixC(sleeve, 0xffffff, 0.3) : sleeve);
        F.box(px, 20.4, 0, 3.4, 0.9, 3.4, st.cap);
        // a lantern ball on top
        F.stack(px, 0, [[0.4, 20.8, sleeve], [1.1, 21.6, mixC(sleeve, 0xffffff, 0.45)], [1.2, 22.5, mixC(sleeve, 0xffffff, 0.55)], [0.3, 23.4, st.cap]], 8, one, 1, 1);
        const [cx, cz] = F.at(px, 0);
        E.ctx.candles.push([cx, 22.0, cz, 1.4, st.flame]);
        E.ctx.shadows.floor(cx, 0, cz, 3.1, 3.1, 0.3);
    }
    // the ring: a giant straw bent into a hoop (28 stripes), standing on the floor; the pool of tea in it (both faces)
    const N = low ? 24 : 32, Rr = 7.5, cy = Rr + 1.1, seg = 2 * Rr * Math.sin(Math.PI / N) + 0.35;
    for (let i = 0; i < N; i++) {
        const a = (i + 0.5) / N * Math.PI * 2;
        F.box(Math.cos(a) * Rr, cy + Math.sin(a) * Rr, 0, seg, 1.6, 1.6, i & 1 ? 0xfff6ec : st.stripeA, { rz: a + Math.PI / 2 });
    }
    const tea = mixC(Wd.hazard, 0xffffff, 0.12), milk = mixC(Wd.hazard2, 0xffffff, 0.4);
    portalDecal(D, q.x, cy - Rr * 0.97, q.z, Rr * 1.94, Rr * 1.94, tea, milk, boothRy(q));
    // the striped awning above the pillars, and the light of the pool on the floor
    for (let i = 0; i < 12; i++) F.box(-9.9 + (i + 0.5) * 1.65, 22.9, 0.2, 1.62, 0.3, 3.4, i & 1 ? st.cloth2 : st.cloth, { rx: 0.0 });
    const [sx, sz] = F.at(0, 2.6);
    signs.add([big('WORLDS', AQUA, 118, COCOA)], 13, new V3(sx, 27.6, sz), false, 70);
    const [lx, lz] = F.at(0, 3.5);
    E.ctx.bake.light(lx, 9, lz, mixC(Wd.hazard2, 0xffffff, 0.3), 24, 0.6);
    E.ctx.bake.light(...(() => { const p = F.at(0, 7); return [p[0], 3, p[1]]; })(), E.ctx.lampCol, 22, 0.3);
    void low;
}

// ----- the treadmills: a belt between two pastel rails, each in its own colours, its console at the north end (the runner faces it, and the
// course's mouth), a sign over it saying what a step on it is worth and (for a shut one) what opens it. Returns the signs' handles -----
const SIGN_Y = 22;
function treadmills(E) {
    const { st, S, D, signs, low } = E, P0 = S.Q, S0 = S.C, out = [];
    POSTS.forEach((c, i) => {
        const s = postSpot(i), bw = BELT.w, bl = BELT.l, cz = s.z - bl / 2 - 0.9;
        S0.box(s.x, 0.06, s.z, bw + 2.4, 0.12, bl + 1.2, mixC(st.cap, c.c, 0.18), { tile: 8 });
        E.ctx.shadows.floor(s.x, 0, s.z - 0.5, bw / 2 + 2.6, bl / 2 + 2.0, 0.25, { box: 0.9 });
        for (const sx of [-1, 1]) {
            P0.box(s.x + sx * (bw / 2 + 0.45), 0.32, s.z, 0.9, 0.64, bl + 0.4, c.c);
            P0.box(s.x + sx * (bw / 2 + 0.45), 0.66, s.z, 0.3, 0.06, bl - 0.6, c.c2, { glow: 1 });
            // the handrail: a bar back from the console at the runner's hip height, with its stand
            for (let j = 0; j < 4; j++) P0.box(s.x + sx * (bw / 2 + 0.3), 4.2, cz + 0.95 + j * 0.85, 0.42, 0.42, 0.86, j % 2 ? st.cap : c.c);
            P0.box(s.x + sx * (bw / 2 + 0.3), 4.2, cz + 4.15, 0.6, 0.6, 0.3, c.c2, { glow: 1 });
        }
        for (const ez of [s.z - bl / 2, s.z + bl / 2]) P0.box(s.x, 0.2, ez, bw + 0.2, 0.4, 0.6, shade(c.c, 0.85));
        // (the belt: its slats run south, under a runner facing north)
        const bIdx = decal(D, 4, s.x, 0.14, s.z, bw / 2, bl / 2, c.c, c.c2, 1, 0);
        P0.box(s.x, 0.95, cz + 0.15, bw + 1.4, 1.9, 1.9, shade(c.c, 0.92));
        P0.box(s.x, 1.5, cz + 1.12, bw + 0.2, 0.16, 0.1, c.c2, { glow: 1 });
        for (const sx of [-1, 1]) P0.box(s.x + sx * (bw / 2 + 0.2), 3.5, cz + 0.45, 0.9, 3.6, 0.9, shade(c.c, 0.96), { rx: -0.16 });
        // the console: tilted back from the runner (its top toward the north), a lit screen on its face
        const ca = 0.62, cy = 5.7, czc = cz + 0.75, ny = Math.sin(ca), nz = Math.cos(ca), uy = Math.cos(ca), uz = -Math.sin(ca);
        P0.box(s.x, cy, czc, bw + 1.8, 2.2, 0.9, c.c, { rx: -ca });
        P0.box(s.x, cy + uy * 1.15, czc + uz * 1.15, bw + 2, 0.3, 1, c.c2, { glow: 1, rx: -ca });
        P0.box(s.x, cy + uy * 1.15 + 0.3, czc + uz * 1.15 - 0.2, bw + 2.2, 0.35, 1.2, shade(c.c, 1.12));
        // a little boba cup on the console's crown
        bobaCup(P0, s.x + 2.7, cy + uy * 1.15 + 0.5, czc + uz * 1.15 - 0.3, 0.55, 0xe8c090, 0xff7aa8);
        const sw = 2.9, sh = 0.78, fyy = cy + ny * 0.47, fzz = czc + nz * 0.47;
        const sIdx = decalUp(D, 5, [s.x - sw, fyy - uy * sh, fzz - uz * sh], [s.x + sw, fyy - uy * sh, fzz - uz * sh], [s.x + sw, fyy + uy * sh, fzz + uz * sh], [s.x - sw, fyy + uy * sh, fzz + uz * sh], shade(c.c, 0.6), c.c2, 1, i);
        // (the sign hangs well up over the console, from the ceiling on two thin cords like an aisle's sign in a shop: clear of the
        // leaderboards behind it, of the door's plates, and of your own name over your head)
        if (!low) for (const sx of [-1, 1]) P0.box(s.x + sx * 4.5, (SIGN_Y + 1.5 + ROOM.lobbyH) / 2, cz, 0.22, ROOM.lobbyH - SIGN_Y - 1.5, 0.22, mixC(st.cap, c.c, 0.35));
        const sign = signs.add([big(CF.postLabel(c), i < 7 ? LIME : PINK, 76, '#3a4a2a', 'bolt'), { t: c.name, c: '#ffffff', s: COCOA, px: 36 }], 10, new V3(s.x, SIGN_Y, cz), false, 110);
        out.push({ name: sign, i, open: null, bIdx, sIdx, label: CF.postLabel(c), want: null });
    });
    return out;
}

// ----- the whole Tea House. E: { wi, Wd, st, R, low, opts, signs, D (decal quads), E (energy quads), S (its kits: C plaster, Q props, W timber, T tiles,
// F floor, X decor), ctx (the world's: bake, candles, shadows, dec, lampCol), group, hubKeys (the keycap carpet's list) }. Returns what the world needs
// of it -----
export function buildFoyer(E) {
    const { Wd, st, S, signs, low, R, hubKeys } = E, P0 = S.Q, W0 = S.W;
    const fkw = CF.keywayOf(E.wi, -1);
    shell(E);
    // the floor: honey-oak boards, big squares in two shades, under the carpet of keys
    const tile = 12;
    for (let x = PL.x0; x < PL.x1; x += tile) for (let z = PL.z0; z < PL.z1; z += tile) {
        const x1 = Math.min(PL.x1, x + tile), z1 = Math.min(PL.z1, z + tile), odd = (Math.floor(x / tile) + Math.floor(z / tile)) & 1;
        W0.quad([x, 0, z1], [x1, 0, z1], [x1, 0, z], [x, 0, z], E.Wd.id === 'void' ? (odd ? 0x4a3a8a : 0x40327c) : mixC(odd ? shade(st.wood, 1.04) : shade(st.wood, 0.94), Wd.floor, 0.12), { uv: [x / 4, z1 / 4, x1 / 4, z / 4] });
    }
    // (the floor's foundation: its top a little under the tiles, never level with them: two faces at one height flicker)
    S.C.box(0, -1.05, (PL.z0 + PL.z1) / 2 + 1.0, PL.x1 - PL.x0 + 4.8, 1.6, PL.z1 - PL.z0 + 5.2, mixC(st.wood2, Wd.wall2, 0.3), { tile: 8 });
    const { noC, noB } = keyless(low);
    const clear = (x, z, m) => noC.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < (r + m) ** 2) || noB.some(([a, b, c, d]) => x > a - m && x < b + m && z > c - m && z < d + m);
    keyRows(hubKeys, fkw.keys, R, low, PL.x0 + 1.2, PL.x1 - 1.2, PL.z0 + 0.6, PL.z1 - 1.2, (x, z) => clear(x, z, 2.2), { pitch: low ? 7.9 : 6.5, h: 0.82, lg: fkw.legend, gl: fkw.glow });
    dais(E);
    for (const [x, z] of lampsFor(low)) lampPost(E, x, z);
    // (Low keeps the two by the side walls, the ones in view from the spawn's way up the hall)
    for (const [x, z] of low ? PLANTS.slice(0, 2) : PLANTS) plant(E, x, z);
    // the FREE GIFT takeaway bag by the spawn, turned to face it, its light glowing
    const gry = giftSpot.x < 0 ? 0.95 : -0.95;
    giftCrate(P0, giftSpot.x, giftSpot.z, gry, low, Wd);
    E.ctx.shadows.floor(giftSpot.x, 0, giftSpot.z, 3.6, 3.0, 0.3, { ry: gry, box: 0.85 });
    halo(E.E, giftSpot.x, 5.2, giftSpot.z, 5, 0xffe27a, 0.6);
    E.ctx.bake.light(giftSpot.x, 5, giftSpot.z, 0xffe8a0, 18, 0.4);
    signs.add([big('FREE GIFT', GOLD, 104, COCOA)], 7.5, new V3(giftSpot.x, 16, giftSpot.z), true, 80, 14);
    w2Pad(E);
    pipsCart(E);
    altar(E);
    portal(E);
    // the course's mouth: its first door's STAGE 1 plate and its Recommended Level board, up in the hall behind it, are the one sign over
    // it (a second one floating in front of them would lie over them from the spawn); only the course's name floats here, low enough
    // to be well clear of the plates and well above your own name tag
    signs.add([big('THE BOBA RUN', PINK, 96, COCOA), { t: 'every step is +1 Speed: sip your way to the top!', c: '#ffffff', s: COCOA, px: 34 }], 18, new V3(0, 14, PL.z0 + 1.4), false, 300);
    const postSigns = treadmills(E);
    boards.forEach((bd) => boardStand(E, bd));
    void RED; void lump;
    return { postSigns };
}
