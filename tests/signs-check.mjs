// Every floating sign of a scene against every other, in the world and as it is drawn:
//  1. in the world: two signs that stand closer together than their own sizes are over each other from wherever you look (a sign always
//     faces the camera), and a sign whose top is over the ceiling is in it;
//  2. on the screen (the Tea House, the stage halls): the camera the game really uses, at the spawn and at every spot you walk up to
//     (each treadmill, Pip's two bays, the Rebirth Blender, the x2 WINS pad, the FREE GIFT bag, the Worlds portal, the course's mouth),
//     on a desktop (1366x768), a portrait phone (390x844) and a landscape phone (844x390) the same way a player gets it. Every sign's
//     text (its ink, as painted), every leaderboard's face, every door's plate, and your own name tag over your head, projected the way
//     the shader draws them (a sign fades with its distance: one you can't see is not counted): none may lie over another.
//     In a stage hall it is the door's plates against the TO GO pad's sign, running up the hall.
// Prints each pair and each sign in the ceiling; exits 1 when there are any. Run: node tests/signs-check.mjs [world]
//   ALL=1 prints every sign too; GRID=1 also walks a grid of places over the whole Tea House (looking north, as a phone does); QUICK=1
//   leaves the desktop out. TEST_PORT / VITE_PORT as for every browser test.
import { startServer, startVite, stopAll, launch, open, sleep, qa, TEST_PORT } from './lib.mjs';
import { ROOM, W, wallZ, postSpot, trailsSpot, toppingSpot, blenderSpot, giftSpot, w2Spot, worldsPortal, boothAt, togoPad } from '../shared/world.js';
import { POSTS } from '../shared/config.js';
const w = +(process.argv[2] || 0);
await startServer(TEST_PORT, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
let bad = 0;

// ----- in the page: every sign's ink (where its letters are inside its quad), then, for the camera as it is now, the screen rectangles -----
const INK = () => {
    const sg = window.__qa.view().signs, cx = sg.c.getContext('2d');
    return sg.list.map((s) => {
        const x0 = (s.i % sg.cols) * sg.CW, y0 = Math.floor(s.i / sg.cols) * sg.CH, h = Math.max(1, s.h);
        const d = cx.getImageData(x0, y0, sg.CW, h).data;
        let a = sg.CW, e = -1, c = h, f = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < sg.CW; x++) if (d[(y * sg.CW + x) * 4 + 3] > 24) { if (x < a) a = x; if (x > e) e = x; if (y < c) c = y; if (y > f) f = y; }
        return e < 0 ? [0, 1, 0, 1] : [a / sg.CW, (e + 1) / sg.CW, c / h, (f + 1) / h];
    });
};
const FRAME = (items, inks, o) => {
    const q = window.__qa, cam = q.camera, M = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, VW = innerWidth, VH = innerHeight;
    const view = (x, y, z) => [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], -(M[2] * x + M[6] * y + M[10] * z + M[14])];
    const cp = cam.position, solids = q.WD.hubFor(0).solids.filter((s) => s.max[1] - s.min[1] > 2.5 && s.max[0] - s.min[0] > 1);
    // is the way from the camera to this point cut by something solid? (a booth's roof between you and a sign behind it)
    const blocked = (x, y, z) => {
        const o = [cp.x, cp.y, cp.z], d = [x - cp.x, y - cp.y, z - cp.z];
        for (const s of solids) {
            let t0 = 0, t1 = 0.985, miss = false;
            for (let a = 0; a < 3; a++) {
                if (Math.abs(d[a]) < 1e-9) { if (o[a] < s.min[a] || o[a] > s.max[a]) { miss = true; break; } continue; }
                let ta = (s.min[a] - o[a]) / d[a], tb = (s.max[a] - o[a]) / d[a];
                if (ta > tb) { const t = ta; ta = tb; tb = t; }
                t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
                if (t0 > t1) { miss = true; break; }
            }
            if (!miss) return true;
        }
        return false;
    };
    // the walls between the halls and the Tea House's north wall: a thing behind one is hidden unless it is seen through the opening
    // (the mouth: 26.5 either side; a doorway: its opening, 14 either side and 20 up)
    const WZ = q.WD.W.plaza.z0, planes = [{ z: WZ, hw: q.WD.W.halfW + 0.5, h: 99 }];
    for (const z of new Set(Array.from({ length: 30 }, (_, k) => q.WD.wallZ(k)))) planes.push({ z, hw: q.WD.W.doorHW, h: 20 });
    const walled = (x, y, z) => {
        for (const p of planes) {
            if (!((cp.z - p.z) * (z - p.z) < 0 && Math.abs(z - p.z) > 0.3)) continue;
            const t = (p.z - cp.z) / (z - cp.z), xc = cp.x + t * (x - cp.x), yc = cp.y + t * (y - cp.y);
            if (Math.abs(xc) > p.hw || yc > p.h) return true;
        }
        return false;
    };
    const sm = (a, b2, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b2 - a))); return t * t * (3 - 2 * t); };
    const out = [];
    const rect = (name, kind, x0, x1, y0, y1, alpha) => {
        // (too small to read, or not on the screen, or faded out: not there)
        if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1 || alpha < 0.2 || (y1 - y0) * VH / 2 < 6) return;
        out.push({ name, kind, x0: x0 * VW / 2, x1: x1 * VW / 2, y0: y0 * VH / 2, y1: y1 * VH / 2, alpha });
    };
    items.forEach((s, i) => {
        if (!s.on || s.w <= 0) return;
        const [vx, vy, d] = view(s.x, s.y, s.z);
        if (d < 1) return;
        if (s.kind === 'sign') {
            const hw = s.w / 2, hh = s.h / 2 + (s.bob ? 0.4 : 0), L = Math.hypot(hw, hh), alpha = sm(14 + (s.near || 0) + L, 20 + (s.near || 0) + 1.2 * L, d) * (1 - sm(s.far * 0.78, s.far, d));
            // (past 160 studs a sign is a smudge on the horizon: the stage 1 TO GO sign seen up the hall from the Tea House)
            if (d > 160 || blocked(s.x, s.y, s.z) || walled(s.x, s.y, s.z)) return;
            const ink = inks[s.si] || [0, 1, 0, 1];
            // (the quad's own corners, the letters' share of it)
            const ux0 = vx - hw + ink[0] * s.w, ux1 = vx - hw + ink[1] * s.w, uy1 = vy + hh - ink[2] * 2 * hh, uy0 = vy + hh - ink[3] * 2 * hh;
            rect(s.t.split(' / ')[0] + ' [sign ' + [s.x, s.y, s.z] + ']', 'sign', ux0 * P[0] / d, ux1 * P[0] / d, uy0 * P[5] / d, uy1 * P[5] / d, alpha);
        } else {
            // a board or a door's plate: a quad that faces +z or -z, seen from the side it faces
            if (s.face > 0 ? cp.z < s.z : cp.z > s.z) return;
            if (walled(s.x, s.y, s.z) || d > 150) return;
            const xs = [], ys = [];
            for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, py, pd] = view(s.x + dx * s.w / 2, s.y + dy * s.h / 2, s.z); if (pd < 1) return; xs.push(px * P[0] / pd); ys.push(py * P[5] / pd); }
            rect(s.t.split(' / ')[0] + ' [' + s.kind + ' ' + [s.x, s.y, s.z] + ']', s.kind, Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), 1);
        }
    });
    // your own name over your head
    const me = q.me && q.me();
    if (me && me.label && me.root.visible && !(o && o.tag === false)) {
        const wp = me.label.getWorldPosition(new cp.constructor()), [vx, vy, d] = view(wp.x, wp.y, wp.z), hw = me.label.scale.x / 2, hh = me.label.scale.y / 2;
        if (d > 1) rect('YOUR NAME TAG', 'tag', (vx - hw) * P[0] / d, (vx + hw) * P[0] / d, (vy - hh) * P[5] / d, (vy + hh) * P[5] / d, 1);
    }
    return out;
};

// two rectangles' overlap, in pixels (clipped to the screen)
const over = (a, c, VW, VH) => {
    const x0 = Math.max(a.x0, c.x0, -VW / 2), x1 = Math.min(a.x1, c.x1, VW / 2), y0 = Math.max(a.y0, c.y0, -VH / 2), y1 = Math.min(a.y1, c.y1, VH / 2);
    return x1 - x0 > 2 && y1 - y0 > 2 ? [x1 - x0, y1 - y0] : null;
};
// what is allowed to lie over what: a sign or a tag over a board's stand is not the board's face; nothing here is for a tag over a board
const BAD = (k1, k2) => { const s = [k1, k2].sort().join('+'); return s !== 'board+tag' && s !== 'board+board' && s !== 'plate+plate'; };

try {
    const CFGS = [['desktop 1366x768', 1366, 768, 1, false, 'high'], ['portrait 390x844', 390, 844, 2, true, 'low'], ['landscape 844x390', 844, 390, 2, true, 'low']].filter((c) => !(process.env.QUICK && c[4] === false));
    // ----- 1. in the world -----
    {
        const page = await open(b, 'http://localhost:5803/', { w: 1280, h: 720, q: 'high', uid: 'signs' + Date.now() });
        await sleep(1200);
        if (w) { await qa(page, (ww) => { const q = window.__qa; q.give({ openWorlds: true }); q.send('world', { w: ww }); }, w); await sleep(4000); }
        const list = (await qa(page, () => window.__qa.signs())).filter((s) => s.kind === 'sign' && s.on && s.w > 0);
        console.log(list.length + ' signs');
        if (process.env.ALL) for (const s of list) console.log('  ' + [s.x, s.y, s.z].join(', ').padEnd(24) + (s.w + ' x ' + s.h).padEnd(14) + s.t.slice(0, 70));
        // (a bobbing sign rides up and down a little: that much taller)
        const hh = (s) => s.h / 2 + (s.bob ? 0.5 : 0);
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
            const a = list[i], c = list[j], d = Math.hypot(a.x - c.x, a.z - c.z), dy = Math.abs(a.y - c.y);
            // closer side to side than half their widths together, and overlapping in height: over each other from every side
            if (d < (a.w + c.w) / 2 * 0.8 && dy < hh(a) + hh(c) - 0.15) { bad++; console.log('OVER  "' + a.t.slice(0, 44) + '" (' + [a.x, a.y, a.z] + ', ' + a.w + 'x' + a.h + ')  x  "' + c.t.slice(0, 44) + '" (' + [c.x, c.y, c.z] + ', ' + c.w + 'x' + c.h + ')  apart ' + d.toFixed(1) + ' / ' + dy.toFixed(1)); }
        }
        // in the ceiling: the Tea House's hall, a stage's hall
        for (const s of list) {
            const hall = s.z > W.plaza.z0 - 2, top = s.y + hh(s), ceil = hall ? ROOM.lobbyH : ROOM.h;
            if (top > ceil - 0.3) { bad++; console.log('CEILING  "' + s.t.slice(0, 50) + '" top ' + top.toFixed(1) + ' over ' + ceil.toFixed(1) + ' at ' + [s.x, s.y, s.z]); }
        }
        console.log('errors', page.errors);
        await page.close();
    }
    // ----- 2. on the screen -----
    const post = (i) => postSpot(i);
    const portalAt = boothAt(worldsPortal, 0, 7);
    const SPOTS = [
        ['spawn', W.spawn.x, W.spawn.z, 0],
        ...POSTS.map((c, i) => ['treadmill ' + (i + 1) + ' (' + c.name + ')', post(i).x, post(i).z + 1, 0]),
        ["Pip's Trails bay", trailsSpot.x, trailsSpot.z, 0], ["Pip's Toppings bay", toppingSpot.x, toppingSpot.z, 0],
        ['Rebirth Blender', blenderSpot.x, blenderSpot.z, 0], ['x2 WINS pad', w2Spot.x, w2Spot.z + 1, 0], ['FREE GIFT bag', giftSpot.x, giftSpot.z + 1, 0],
        ['Worlds portal (looking north)', portalAt.x, portalAt.z, 0], ['Worlds portal (looking east)', portalAt.x, portalAt.z, -Math.PI / 2],
        ['the aisle, half way up', 0, 84, 0], ['the aisle, by the mouth', 0, 56, 0], ['the mouth', 0, 46, 0],
    ];
    if (process.env.GRID) for (let z = 56; z <= 144; z += 22) for (let x = -84; x <= 84; x += 28) SPOTS.push(['grid ' + x + ', ' + z, x, z, 0, true]);
    // the stage halls: running up stage k to its TO GO pad and the door beyond it (the door's plates against the pad's sign)
    const HALL = [];
    for (const k of [0, 1, 2, 5]) { const p = togoPad(k); for (const dz of [58, 40, 28, 18]) HALL.push(['stage ' + (k + 1) + ' running up, ' + dz + ' before the pad', 0, p.z + dz, 0]); HALL.push(['stage ' + (k + 1) + ' on the pad', p.x, p.z + 6, 0]); }
    let screens = 0, worstSpots = 0, notes = 0;
    for (const [cname, vw, vh, dpr, touch, qual] of CFGS) {
        console.log('--- ' + cname);
        const page = await open(b, 'http://localhost:5803/', { w: vw, h: vh, dpr, touch, q: qual, uid: 'signs' + vw + Date.now() });
        await qa(page, () => { window.__qa.close(); window.__noFloat = true; });
        await sleep(1500);
        const list = await qa(page, () => window.__qa.signs());
        const inks = await qa(page, INK);
        let si = 0;
        for (const s of list) if (s.kind === 'sign') s.si = si++;
        for (const [name, x, z, yaw, soft] of [...SPOTS, ...HALL]) {
            // (a few frames for the camera to settle: it eases out to its distance behind you)
            await qa(page, (a) => { const q = window.__qa; q.close(); q.teleport(a.x, 0, a.z, Math.PI); q.look(a.yaw, 0.2, window.__qa.cam.dist); }, { x, z, yaw });
            await sleep(1100);
            const rects = await qa(page, FRAME, list, inks);
            screens++;
            const found = [];
            for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
                const a = rects[i], c = rects[j];
                if (!BAD(a.kind, c.kind)) continue;
                const o = over(a, c, vw, vh);
                if (o) found.push('    over  ' + a.name.slice(0, 52) + '   x   ' + c.name.slice(0, 52) + '   (' + o.map((v) => Math.round(v)).join(' x ') + ' px)');
            }
            const hall = HALL.some((hh2) => hh2[0] === name);
            // (the grid is for a look at the whole hall: where it finds something it says so, it does not fail the run)
            if (found.length) { if (!soft) { bad += found.length; worstSpots++; } else notes++; console.log('  ' + (soft ? 'note: ' : '') + name + ' (' + x + ', ' + z + '): ' + found.length + ' overlap' + (found.length > 1 ? 's' : '')); for (const f of found) console.log(f); }
            else if (process.env.ALL) console.log('  ' + name + ' (' + x + ', ' + z + '): clear, ' + rects.filter((r) => r.kind === 'sign').length + ' signs, ' + rects.filter((r) => r.kind !== 'sign').length + ' boards, plates, tags');
            void hall;
        }
        console.log('errors', page.errors);
        await page.close();
    }
    console.log(screens + ' views looked at, ' + worstSpots + ' with something over something' + (notes ? ' (and ' + notes + ' places on the grid with a note)' : ''));
} catch (e) { console.error(e); bad++; }
console.log(bad ? bad + ' problems' : 'all clear');
await b.close(); stopAll();
process.exit(bad ? 1 : 0);
