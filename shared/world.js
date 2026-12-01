// A world indoors: the Tea House (a roomy open hall: the course's mouth in its north wall, two banks of treadmills either side of a clear
// aisle, the leaderboards, Pip's cart, the Rebirth Blender, the Worlds portal) at the south end and the Boba Run going off to the north
// (-z): twenty long, wide, FLAT halls, one a stage, with a pastel wall and a rounded cafe doorway between each two. Giant pearls and
// Slurpzilla in the halls; at the end of every hall, on the right just before the next door, a TO GO pad. Both sides build from these
// numbers: the client draws it and moves you on it, the server checks where you say you are.
import { WORLDS, WALLS_N, POSTS, stageV } from './config.js';
import { stageType, buildStage, STAGE_TYPES } from './stages.js';
import { rngFrom } from './config.js';

export const W = {
    spawn: { x: 0, z: 118 },
    plaza: { x0: -92, x1: 92, z0: 40, z1: 150 },
    halfW: 26,                    // half a hall's width (the course's)
    first: 24,                    // where the first door stands (in the course's mouth, under the STAGE 1 sign)
    archSlack: 4,                 // how far short of a door the server still counts you through it (its last word is a moment old)
    doorHW: 14,                   // half the width of a doorway between two halls (the wall either side of it out to the hall's walls)
    doorT: 3.2,                   // that wall's thickness
};
// a hall's height over its floor; the Tea House's
export const ROOM = { h: 40, lobbyH: 38 };
// how far from the middle you can be at z, by a doorway: the opening itself, and the tiled leaves of its funnel standing out at 45
// degrees on both faces (you slide along them into the opening, never into the wall)
export function doorLimit(z) {
    if (z > GZ[0] + 16) return 1e9;
    let d = 1e9;
    for (let k = Math.max(0, stageAt(z)), n = Math.min(WALLS_N, k + 1); k <= n; k++) d = Math.min(d, Math.abs(z - GZ[k]));
    // (your body is a stud either side of your middle: clear of the wall's face a stud before it)
    return W.doorHW - 1.15 + Math.max(0, d - W.doorT / 2 - 1.1);
}
// ----- the stages: each as long as it takes someone at its Recommended Level about five seconds to run, and a good bit more (room for
// what's in it, and the TO GO pad's breathing space at its end) -----
const LEN = [], GZ = [];
{
    let z = W.first;
    for (let k = 0; k <= WALLS_N; k++) { GZ.push(z); if (k < WALLS_N) { LEN.push(Math.round(90 + stageV(k) * 4.5)); z -= LEN[k]; } }
}
// the door at the start of stage k (k = WALLS_N: the end of the last stage)
export const wallZ = (k) => GZ[Math.max(0, Math.min(WALLS_N, k))];
export const stageLen = (k) => LEN[k];
// which stage a point is in (-1: the Tea House; WALLS_N: past the last)
export function stageAt(z) { if (z > GZ[0]) return -1; for (let k = 0; k < WALLS_N; k++) if (z > GZ[k + 1]) return k; return WALLS_N; }
// stage k's end door (the start of stage k + 1): passing it raises your Highest Stage
export const archZ = (k) => wallZ(k + 1);
export const passedArch = (k, z, slack) => k >= 0 && k < WALLS_N && z <= archZ(k) + (slack || 0);
// the TO GO pad at the end of stage k: on the right, just before its end door
export const togoPad = (k) => ({ x: W.halfW - 9, z: wallZ(k + 1) + 15, r: 4.2 });
// where a knock-out puts you in stage k (its checkpoint: just inside its door)
export const checkpoint = (k) => ({ x: 0, z: wallZ(Math.max(0, k)) - 6 });
export const northEnd = wallZ(WALLS_N) - 40;
// the gate at the far end: through it, the next world
export const endPortal = { x: 0, z: northEnd + 8, r: 9 };
export const inCourse = (z) => z < W.plaza.z0;

// ----- what's in the way in each stage: the same for everyone, from the stage's seed -----
const planCache = new Map();
// a stage: its kind (shared/stages.js) and what's in it (list); the same for everyone, from its seed. What's in it fills the stage from a
// little inside the door you come in by to well short of its end door (the TO GO pad stands in that quiet stretch)
export function stagePlan(w, k) {
    const key = w * 100 + k;
    if (planCache.has(key)) return planCache.get(key);
    const r = rngFrom(9001 + w * 977 + k * 131), type = stageType(w, k);
    // (d: how far into the world, 0..1; a later world's stages are that much denser from the start)
    const g = { w, k, a: wallZ(k) - 20, b: wallZ(k + 1) + 34, v: stageV(k), hw: W.halfW - 1, r, d: k === 0 ? 0 : Math.min(1, k / (WALLS_N - 1) * (1 + 0.1 * w) + 0.07 * w) };
    const plan = { w, k, type, ...buildStage(type, g) };
    planCache.set(key, plan);
    return plan;
}
export { stageType, STAGE_TYPES };

// ----- what stands in the Tea House (184 wide, 110 deep: half as much floor again as it had). From the spawn you look north up a clear
// aisle, as wide as the course's mouth, to the mouth in the middle of the north wall; the four leaderboards hang on that wall either side
// of it (TOP SPEED, TOP WINS, TOP PLAYTIME, HIGHEST STAGE) with nothing in front of them. The treadmills stand in two banks of four
// either side of the aisle, a sign over each (on the left the four everyone starts on, X1 to X5, the plainest nearest the aisle; on the
// right the faster four), Pip's cart (TRAILS on its left, TOPPINGS on its right) and the Rebirth Blender each stand out by a side wall,
// facing south, the Worlds portal is in the east wall, and the FREE GIFT bag and the x2 WINS trophy pad stand one either side of the
// spawn. Every sign is clear of the others (tests/signs-check.mjs looks at it from the spawn and from each spot you walk up to).
// A booth (Pip's cart, the Rebirth Blender): face is where its open front looks ('e' +x, 'w' -x, 's' +z, 'n' -z). In its own frame
// (front towards +z) it is: a back wall 24 wide at z -8, a counter 21.6 wide 4.4 deep at z +3, posts at x +-11.5, a roof over it;
// boothAt(q, lx, lz) turns a point of that frame into the world (the client draws with the same turn)
// [a, b, c, d]: world x = q.x + a*lx + b*lz, world z = q.z + c*lx + d*lz: a turn about y by boothRy (three.js's rotation.y: x' =
// x cos + z sin, z' = -x sin + z cos), so the client's art (a group turned by boothRy) and these boxes agree
const FACE = { s: [1, 0, 0, 1], n: [-1, 0, 0, -1], e: [0, 1, -1, 0], w: [0, -1, 1, 0] };
export const boothAt = (q, lx, lz) => { const f = FACE[q.face || 's']; return { x: q.x + f[0] * lx + f[1] * lz, z: q.z + f[2] * lx + f[3] * lz }; };
// the angle (about y) that turns a booth's own frame (front towards +z) to its face
export const boothRy = (q) => ({ s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 })[q.face || 's'];
export const cart = { x: -78, z: 66, r: 14, face: 's' };            // Pip's cart: the Trails bay on its left, the Toppings bay on its right
export const blender = { x: 78, z: 66, r: 13, face: 's' };          // the Rebirth Blender
export const worldsPortal = { x: 88, z: 108, r: 8, face: 'w' };     // walk east into it
// where to stand at the cart's two bays (and the Blender's counter): the prompts
export const trailsSpot = boothAt(cart, -5.6, 8.8), toppingSpot = boothAt(cart, 5.6, 8.8), blenderSpot = boothAt(blender, 0, 8.8);
// the leaderboards: x, z, ry (0: its screen faces +z, into the hall from the north wall), what it shows (the board's id)
export const boards = [{ x: -75.4, z: 40.6, ry: 0, id: 'speed' }, { x: -46.6, z: 40.6, ry: 0, id: 'wins' }, { x: 46.6, z: 40.6, ry: 0, id: 'play' }, { x: 75.4, z: 40.6, ry: 0, id: 'stage' }];
// a board's screen: its width and height, the height of its middle (it hangs well up the wall: out of the way of anything that stands
// on the floor in front of it, and so seen over the treadmills' consoles from the spawn), and the height the stand under it, a sideboard, goes to
export const BOARD = { w: 24, h: 13.6, y: 13.6, base: 6.2 };
// the treadmills: two banks of four along the aisle, the left one X1 to X5 (the first, the plainest, nearest the aisle), the right one the
// faster four; each a stride and a bit from the next. A belt runs along z (BELT.l) with its console at the north end (the runner faces it
// and the course's mouth); face: the way a runner faces on it (PI is north, the way the game's angles go)
const POST_Z = 102;
const POST_SPOTS = [[-24, POST_Z], [-38, POST_Z], [-52, POST_Z], [-66, POST_Z], [24, POST_Z], [38, POST_Z], [52, POST_Z], [66, POST_Z]];
export const postSpot = (i) => ({ x: POST_SPOTS[i][0], z: POST_SPOTS[i][1] });
export const POST_R = 3.6;       // the belt: stand here and you train on it
export const BELT = { w: 6.4, l: 10, face: Math.PI };
// the treadmill whose belt you're on, or -1
export function postAt(x, z, r) { for (let i = 0; i < POSTS.length && i < POST_SPOTS.length; i++) { const s = POST_SPOTS[i]; if (Math.abs(s[0] - x) < (r ?? BELT.w / 2 + 0.3) && Math.abs(s[1] - z) < BELT.l / 2 + 0.3) return i; } return -1; }
// are you near this treadmill? (not "which is nearest": near enough to two, you're still near the one you're on)
export const nearPost = (i, x, z, r) => { const s = POST_SPOTS[i]; return !!s && (s[0] - x) ** 2 + (s[1] - z) ** 2 < r * r; };
// the FREE GIFT bag beside the spawn (on its left, a little behind it: out of the view from the spawn, a step away)
export const giftSpot = { x: -22, z: 128 };
// the x2 WINS trophy pad (on the spawn's right, the same): step up to it for the offer
export const w2Spot = { x: 22, z: 128, r: 5 };

// ----- a world's physics: flat ground, boxes for what stands on it, and how far the walls let you go -----
const cache = new Map();
export function hubFor(w) {
    if (cache.has(w)) return cache.get(w);
    const Wd = WORLDS[w] || WORLDS[0], solids = [];
    const box = (x, y0, y1, z, sx, sz, o) => solids.push({ min: [x - sx / 2, y0, z - sz / 2], max: [x + sx / 2, y1, z + sz / 2], ...(o || {}) });
    // a box in a booth's own frame (front towards +z), turned to its face
    const bbox = (q, lx, y0, y1, lz, sx, sz) => { const p = boothAt(q, lx, lz), side = q.face === 'e' || q.face === 'w'; box(p.x, y0, y1, p.z, side ? sz : sx, side ? sx : sz); };
    for (const q of [cart, blender]) {
        bbox(q, 0, 0, 10, -8, 24, 3);                                                     // the back
        bbox(q, 0, 0, 4.4, 3, 21.6, 4.4);                                                 // the counter
        for (const sx of [-1, 1]) { bbox(q, sx * 11.5, 0, 6, -3.2, 1.5, 9); bbox(q, sx * 11.5, 0, 10, 5.6, 1.5, 1.5); }
        bbox(q, 0, 10, 16.5, -1.4, 25, 15);                                               // the roof
    }
    // the portal's two pillars
    for (const s of [-1, 1]) { const p = boothAt(worldsPortal, s * 8.9, 0); box(p.x, 0, 20, p.z, 2.6, 2.6); }
    for (const b of boards) box(b.x, 0, BOARD.y + BOARD.h / 2 + 1, b.z, BOARD.w + 2, 1.6);
    // a treadmill: its console at the north end (its runner faces it), the rails either side (the belt itself is open)
    for (let i = 0; i < POST_SPOTS.length; i++) { const s = POST_SPOTS[i]; box(s[0], 0, 5.2, s[1] - BELT.l / 2 - 0.9, BELT.w + 1, 1.4); }
    box(w2Spot.x, 0, 3.0, w2Spot.z, 3.2, 3.2);
    // the wall either side of every doorway (the camera stays out of it; you never reach it: doorLimit slides you into the opening)
    for (let k = 0; k <= WALLS_N; k++) for (const sx of [-1, 1]) box(sx * (W.doorHW + 2.4), -3, ROOM.h, wallZ(k), 4.8, W.doorT);
    const T = { w, Wd, solids };
    T.make = () => ({ solids, floor: 0, clamp(b) { clampHub(b); } });
    T.world = T.make();
    cache.set(w, T);
    return T;
}
function clampHub(b) {
    const P = W.plaza, hw = W.halfW - 0.8;
    if (b.z >= P.z0) {
        if (b.x < P.x0 + 1) { b.x = P.x0 + 1; if (b.vx < 0) b.vx = 0; } else if (b.x > P.x1 - 1) { b.x = P.x1 - 1; if (b.vx > 0) b.vx = 0; }
        if (b.z > P.z1 - 1) { b.z = P.z1 - 1; if (b.vz > 0) b.vz = 0; }
    } else if (Math.abs(b.x) > hw) {
        // the Tea House's north edge, either side of the course's mouth; further up, the course's sides
        if (b.z > P.z0 - 3) { b.z = P.z0 + 0.01; if (b.vz < 0) b.vz = 0; } else { b.x = Math.sign(b.x) * hw; b.vx = 0; }
    }
    if (b.z < P.z0) { const lim = doorLimit(b.z); if (Math.abs(b.x) > lim) b.x = Math.sign(b.x) * lim; }
    if (b.z < northEnd + 1) { b.z = northEnd + 1; if (b.vz < 0) b.vz = 0; }
}
