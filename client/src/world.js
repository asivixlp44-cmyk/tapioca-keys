// A world of Tapioca Keys on screen (shared/world.js has where everything stands): the Tea House (lobby.js: a roomy open hall floored
// with a carpet of giant keys: a clear aisle to the course's mouth with a bank of treadmills along each side, the leaderboards hung on
// the north wall either side of the mouth, Pip's cart with its Trails and its Toppings and the Rebirth Blender out by the side walls,
// the Worlds portal, the x2 WINS trophy and the FREE GIFT bag), and through the course's mouth the Boba
// Run: twenty long, wide, flat, bright keyboard halls, one a stage, a pastel wall with a rounded cafe doorway between each two (a striped
// awning over it, a big STAGE N plate over that, a Recommended Level chalkboard between them). Every hall: cream plaster over pastel
// subway tiles, a light ceiling of white beams with pendant lamps, a few cafe decorations on the walls (decor.js), its keycaps their
// own colourway (shared/config.js keywayOf) and at its end, on the right, a TO GO pad (togo.js).
// Static things are merged per material and per stretch (the Tea House, each hall) into batches (geo.js batchKits): plaster, timber
// (a texture of honey-oak planks), tiles (pastel subway tiles), props (lit, glowing), the floor, and the wall decor (one atlas, cut
// out); only the stretch you are in and the ones next to it are drawn. Everything that glows is one draw for the whole world: the
// boost chevrons, the TO GO plates, the belts, portals (decals), the TO GO beams and lamp halos (energy). The pearls and Slurpzilla
// are hazards.js's.
import { T, V3, scene, texFrom, fitFont, prompts, setIndoors, leaveIndoors } from './engine.js';
import { Kit, glowVCMaterial, batchKits, stageWindow, rng } from './geo.js';
import { buildBlobs, releaseBlobs } from './blobs.js';
import { Signs, big, GOLD, LIME, PINK, drawSkull } from './signs.js';
import { Decor } from './decor.js';
import { buildFoyer } from './lobby.js';
import { addTogoPad } from './togo.js';
import { buildHazards } from './hazards.js';
import { CU } from './clock.js';
import { buildJelly, keyRows, setKeyLegend, KEY_TOP } from './keycaps.js';
import { LightBake, litMaterial } from './lightfield.js';
import { plasterTexture, woodTexture, flagstoneTexture, tileTexture } from './textures.js';
import { buildFlames, buildMotes, Shadows } from './atmos.js';
import * as SW from '../../shared/world.js';
import * as SG from '../../shared/stages.js';
import * as CF from '../../shared/config.js';
const { W, boards, BOARD, boothAt, worldsPortal, blender, trailsSpot, toppingSpot, blenderSpot, giftSpot, w2Spot, postSpot, POST_R, hubFor, northEnd, endPortal, wallZ, stagePlan, togoPad } = SW;
const { WORLDS, WALLS_N, POSTS, fmt } = CF;
const CROSS_R = SG.CROSS.r;

export const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
export const mixC = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();
const tc = new T.Color();
const col3 = (c) => { tc.set(c); return [tc.r, tc.g, tc.b]; };
// the Tea House's and the halls' walls stand this far out from the middle (the doorways' wall reaches the same)
export const XIN = W.halfW + 0.5;

// ----- each world's look beyond its colours (shared/config.js WORLDS has those) -----
// metal / dark: the pastel steel of posts and trims, and the cocoa of bands and outlines; lamp: lamp light; crystal: a second glow;
// accent / accent2: painted trims and panels; rock / rock2: cream stone and its shadow; glowRock: what glows on it (0 none); bulbs:
// little lights; cap: white (what tops things); flame / flame2: the lamps' bulbs, their body and their hot middle; wood / wood2: honey
// oak (bamboo, driftwood, dark lacquer) and its shadow; cloth / cloth2: the two colours of the awnings and banners; leaf / leaf2 /
// trunk / cactus: plants (palms, bamboo, sprigs); steel: bright trims; glass: windows and jars; stripeA / stripeB: the two colours of a
// painted band (a cup sleeve: the world's colour and cream)
const STYLES = {
    hazard: { metal: 0xd6c6ec, dark: 0x7c5a6e, lamp: 0xffd69a, crystal: 0xffa0d0, accent: 0xb894e8, accent2: 0xff9ec8, rock: 0xf4e8dc, rock2: 0xdcc8b8, glowRock: 0, bulbs: [0xff9ad0, 0xffe27a, 0x9affc0, 0x7ad8ff, 0xffc27a], cap: 0xfff8ee, flame: 0xffc878, flame2: 0xfff4d0, panel: 0xb894e8, wood: 0xdca560, wood2: 0xb08040, cloth: 0xff9ec8, cloth2: 0xfff4e6, leaf: 0x7ac060, leaf2: 0x58a048, trunk: 0xa87850, cactus: 0x7ac060, steel: 0xeee4f6, glass: 0xbfe4ff, stripeA: 0xb894e8, stripeB: 0xfff4e8 },
    cryo: { metal: 0xd8ecc8, dark: 0x6a7250, lamp: 0xfff0b0, crystal: 0xb0f0a0, accent: 0x7ab04a, accent2: 0xff9eae, rock: 0xeaf0de, rock2: 0xc8d8b4, glowRock: 0, bulbs: [0xffb0c0, 0xfff09a, 0xb0f0a0, 0x9ae0ff, 0xffd08a], cap: 0xfffdf2, flame: 0xffe48a, flame2: 0xfffbd8, panel: 0x7ab04a, wood: 0xd8c27c, wood2: 0xb09a52, cloth: 0x8cbf62, cloth2: 0xfff8e8, leaf: 0x5aa83a, leaf2: 0x3e8a2a, trunk: 0xb89a5c, cactus: 0x5aa83a, steel: 0xeaf4e0, glass: 0xcdf0e0, stripeA: 0x8cbf62, stripeB: 0xfff8e8 },
    biolab: { metal: 0xbaece8, dark: 0x82603e, lamp: 0xfff0a0, crystal: 0x90f0e8, accent: 0x3ac8c0, accent2: 0xff8a6a, rock: 0xfff0d8, rock2: 0xe8d0a4, glowRock: 0, bulbs: [0xff9a7a, 0xffe27a, 0x7af0e0, 0xffb0d0, 0xa0f080], cap: 0xfffaf0, flame: 0xffd466, flame2: 0xfff8d0, panel: 0x3ac8c0, wood: 0xe6b874, wood2: 0xc09050, cloth: 0x3ac8c0, cloth2: 0xfff8e8, leaf: 0x4ab850, leaf2: 0x2e9a40, trunk: 0xb88a58, cactus: 0x4ab850, steel: 0xe0fbf8, glass: 0xa8f0f0, stripeA: 0x3ac8c0, stripeB: 0xfff4e0 },
    void: { metal: 0x7a6ab8, dark: 0x1e1448, lamp: 0xffb0e8, crystal: 0x7af0ff, accent: 0xff8ad8, accent2: 0x6af0ff, rock: 0x6a5aa8, rock2: 0x34286e, glowRock: 0xff7ae8, bulbs: [0xff4ad8, 0x3af0ff, 0xb46aff, 0xffffff, 0xffe27a], cap: 0xe8e0ff, flame: 0xffb870, flame2: 0xfff0d0, panel: 0xff8ad8, wood: 0x6a4ea0, wood2: 0x3e2c78, cloth: 0xff6ac8, cloth2: 0x2e2468, leaf: 0x40b0a0, leaf2: 0x2a8a80, trunk: 0x4a3a80, cactus: 0x40b0a0, steel: 0xa898e0, glass: 0x8a7af0, stripeA: 0xff6ac8, stripeB: 0xe8e0ff },
};
export const styleOf = (Wd) => STYLES[Wd.id] || STYLES.hazard;
// a sector's colours as drawn (config.js WORLDS, with a few tuned here for the look)
const LOOK = {};
export const lookOf = (w) => { const Wd = WORLDS[w] || WORLDS[0]; return LOOK[Wd.id] ? { ...Wd, ...LOOK[Wd.id] } : Wd; };

// ----- the halls' surfaces (textures.js), lit by the baked light (lightfield.js). Plaster: every merged block of the walls (its colour in
// the vertices), clean paint; one tile 8 x 8 studs (tile: 8) -----
const surfMats = new Map();
// (the quality the last world was built at: what a caller that doesn't say gets, so a race's warm-up compiles nothing extra)
let builtLow = false;
const surface = (key, low, make) => { const k = key + (low ? '-l' : ''); let m = surfMats.get(k); if (!m) { m = make(); surfMats.set(k, m); } return m; };
// (a call that doesn't say a quality comes from outside the halls (a race's lanes): lit evenly, at the built world's quality)
const outside = (low) => (low === undefined ? { flat: true, low: builtLow } : { flat: false, low });
// how much of the room's plain light each surface keeps (base) and how much baked light it gets (gain); each world scales both (retune)
const SURF = { plaster: [0.9, 0.95], wood: [0.9, 0.95], tile: [0.9, 0.95], floor: [0.85, 0.9], prop: [0.95, 0.95] };
const WORLD_LIGHT = { hazard: [1, 1], cryo: [1, 1], biolab: [1, 1], void: [0.75, 1.1] };
export function retune(Wd) {
    const [kb, kg] = WORLD_LIGHT[Wd.id] || [1, 1];
    for (const [k, m] of surfMats) {
        const U = m.userData.lfU, kind = k.replace(/-l$/, '').replace(/-flat$/, '').split('|')[0];
        const s = SURF[kind] || SURF.prop;
        if (U) { U.uLFBase.value = s[0] * kb; U.uLFGain.value = s[1] * kg; }
    }
    for (const m of propMats.values()) { const U = m.userData.lfU; if (U) { U.uLFBase.value = SURF.prop[0] * kb; U.uLFGain.value = SURF.prop[1] * kg; } }
}
export function hullMaterial(q) {
    const { flat, low } = outside(q);
    return surface(flat ? 'plaster-flat' : 'plaster', low, () => {
        const m = new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: plasterTexture(low) });
        m.customProgramCacheKey = () => 'tpk-plaster' + (low ? '-l' : '');
        return litMaterial(m, { base: SURF.plaster[0], gain: SURF.plaster[1], self: 0.05, key: 'plaster', low, flat, noShadow: true });
    });
}
// ----- timber: the rails, the baseboards, the doors' frames and what's built of boards: honey-oak planks a stud wide; one tile 4 x 4 studs
// (tile: 4) -----
export function woodMaterial(q) {
    const { flat, low } = outside(q);
    return surface(flat ? 'wood-flat' : 'wood', low, () => {
        const m = new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: woodTexture(low) });
        m.customProgramCacheKey = () => 'tpk-wood' + (low ? '-l' : '');
        return litMaterial(m, { base: SURF.wood[0], gain: SURF.wood[1], self: 0.04, key: 'wood', low, flat, noShadow: true });
    });
}
// ----- the pastel subway tiles of the wainscot: the world's trim colour, painted into the texture (tile: 4) -----
export function tileMaterial(q, hex) {
    const { flat, low } = outside(q);
    return surface((flat ? 'tile-flat|' : 'tile|') + hex, low, () => {
        const m = new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: tileTexture(low, hex) });
        m.customProgramCacheKey = () => 'tpk-tile' + (low ? '-l' : '');
        return litMaterial(m, { base: SURF.tile[0], gain: SURF.tile[1], self: 0.04, key: 'tile', low, flat, noShadow: true });
    });
}
// ----- the floors: big soft floor tiles, laid by where they are in the world (no seams between slabs), one tile 12 studs -----
export function floorMaterial(q) {
    const { flat, low } = outside(q);
    return surface(flat ? 'floor-flat' : 'floor', low, () => {
        const m = new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: flagstoneTexture(low) });
        m.customProgramCacheKey = () => 'tpk-floor' + (low ? '-l' : '');
        litMaterial(m, { base: SURF.floor[0], gain: SURF.floor[1], self: 0.04, key: 'floor', low, flat });
        const lit = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
        m.onBeforeCompile = (sh, r) => {
            lit.call(m, sh, r);
            sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
#ifdef USE_MAP
{ vec3 an = abs(normalize(mat3(modelMatrix) * objectNormal)); vMapUv = (an.y > 0.5 ? vLW.xz : vec2(vLW.x + vLW.z, vLW.y)) / 12.0; }
#endif`);
        };
        m.customProgramCacheKey = () => key + '|world-uv';
        return m;
    });
}

// ----- custom quads: meshes whose every vertex says what it is (a decal's kind and where in it the vertex is, its colours) -----
export class Quads {
    constructor(spec) { this.spec = spec; this.d = {}; for (const [k] of spec) this.d[k] = []; this.idx = []; this.n = 0; }
    vert(v) { for (const [k, s] of this.spec) { const a = v[k], arr = this.d[k]; for (let i = 0; i < s; i++) arr.push(a ? a[i] ?? 0 : 0); } return this.n++; }
    quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
    geometry() {
        const g = new T.BufferGeometry();
        for (const [k, s] of this.spec) g.setAttribute(k, new T.Float32BufferAttribute(this.d[k], s));
        g.setIndex(this.idx);
        g.computeBoundingSphere();
        return g;
    }
}
const DECAL = [['position', 3], ['aK', 4], ['aC1', 3], ['aC2', 3], ['aOn', 1]];
const ENERGY = [['position', 3], ['aOff', 2], ['aK', 4], ['aC1', 3], ['aC2', 3], ['aOn', 1]];
export const decalQuads = () => new Quads(DECAL);
export const energyQuads = () => new Quads(ENERGY);
// a flat decal (kind) over x/z, its local corners -1..1 (north is -1)
export function decal(Q, kind, cx, y, cz, hx, hz, c1, c2, on, aux) {
    const C1 = col3(c1), C2 = col3(c2), b = Q.n;
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) Q.vert({ position: [cx + sx * hx, y, cz + sz * hz], aK: [kind, sx, sz, aux || 0], aC1: C1, aC2: C2, aOn: [on ?? 1] });
    Q.quad(b, b + 1, b + 2, b + 3);
    return b;
}
// a decal standing up: corners a (bottom left), b (bottom right), c (top right), d (top left) as seen from its front
export function decalUp(Q, kind, a, b, c, d, c1, c2, on, aux) {
    const C1 = col3(c1), C2 = col3(c2), i = Q.n;
    [[a, -1, 1], [b, 1, 1], [c, 1, -1], [d, -1, -1]].forEach(([p, u, v]) => Q.vert({ position: p, aK: [kind, u, v, aux || 0], aC1: C1, aC2: C2, aOn: [on ?? 1] }));
    Q.quad(i, i + 1, i + 2, i + 3);
    return i;
}
// energy: a standing quad facing +z (or turned by ry), local 0..1 across and up
export function energyQuad(Q, kind, cx, y0, cz, w, h, c1, c2, on, aux, ry) {
    const C1 = col3(c1), C2 = col3(c2), b = Q.n, ca = Math.cos(ry || 0), sa = Math.sin(ry || 0);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const lx = (u - 0.5) * w; Q.vert({ position: [cx + lx * ca, y0 + v * h, cz - lx * sa], aK: [kind, u, v, aux || 0], aC1: C1, aC2: C2, aOn: [on ?? 1] }); }
    Q.quad(b, b + 1, b + 2, b + 3);
    return b;
}
// a halo: a soft glow turned to the camera (in the shader), r its size
export function halo(Q, x, y, z, r, c, k) {
    const C = col3(c), b = Q.n;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q.vert({ position: [x, y, z], aOff: [u * r, v * r], aK: [4, u, v, k ?? 1], aC1: C, aC2: C, aOn: [1] });
    Q.quad(b, b + 1, b + 2, b + 3);
}
const FOG_V = '#include <fog_pars_vertex>', FOG_F = '#include <fog_pars_fragment>';
// the same lying flat: a band of hazard stripes (kind 8) at height y, hx x hz half sizes, cA / cB the two stripes' colours
export const stripeFlat = (Q, cx, y, cz, hx, hz, cA, cB) => decal(Q, 8, cx, y, cz, hx, hz, cA, cB, 1, 0);

export function decalMaterial(Wd, low) {
    return new T.ShaderMaterial({
        uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uLow: { value: low ? 1 : 0 } }, { uNow: CU.uNow }]),
        vertexShader: `attribute vec4 aK; attribute vec3 aC1; attribute vec3 aC2; attribute float aOn;
            varying vec4 vK; varying vec3 vC1; varying vec3 vC2; varying float vOn; varying vec3 vW;
            ${FOG_V}
            void main() {
                vK = aK; vC1 = aC1; vC2 = aC2; vOn = aOn;
                vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
                vec4 mvPosition = viewMatrix * wp;
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: `uniform float uNow; uniform float uLow;
            varying vec4 vK; varying vec3 vC1; varying vec3 vC2; varying float vOn; varying vec3 vW;
            ${FOG_F}
            float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            float rr(vec2 q, vec2 b, float r) { vec2 d = abs(q) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
            void main() {
                float k = vK.x, t = uNow; vec2 q = vK.yz; vec3 c = vec3(0.0);
                if (k < 0.5) {
                    discard;
                } else if (k < 1.5) {
                    // a boost pad: chevrons running north, a bright frame
                    float d = rr(q, vec2(1.0), 0.25);
                    if (d > 0.0) discard;
                    float f = fract((q.y + abs(q.x) * 0.55) * 1.4 + t * 1.8);
                    float chev = smoothstep(0.0, 0.07, f) * (1.0 - smoothstep(0.42, 0.5, f)) * step(abs(q.x), 0.78);
                    // (a bright candy plate, the chevrons running up it, a white frame round it with a cocoa edge)
                    c = mix(vC1, vC2, chev);
                    c *= 1.0 + 0.1 * sin(t * 6.0) * chev;
                    c = mix(c, vec3(1.0, 0.97, 0.94), (1.0 - smoothstep(0.0, 0.03, -d - 0.08)) * 0.9);
                    c = mix(c, vec3(0.42, 0.26, 0.3), 1.0 - smoothstep(0.03, 0.06, -d));
                } else if (k < 2.5) {
                    // a Win Pad: a gold plate, rays turning under a pulse of light, a green rim (grey while it cools down)
                    vec2 vP = q;
                    float d = rr(vP, vec2(0.92), 0.2), r = length(vP), a = atan(vP.y, vP.x);
                    if (d > 0.0) discard;
                    c = mix(vec3(1.0, 0.36, 0.01), vec3(1.0, 0.62, 0.03), smoothstep(0.1, 0.9, r));
                    c = mix(c, vec3(1.0, 0.85, 0.22), smoothstep(0.6, 0.85, sin(a * 8.0 - t * 1.3)) * 0.5 * (1.0 - smoothstep(0.2, 0.92, r)));
                    c = mix(c, vec3(1.0, 0.95, 0.55), smoothstep(0.1, 0.0, abs(fract(r - t * 0.45) - 0.5)) * 0.42);
                    c = mix(c, vec3(0.08, 0.8, 0.1), smoothstep(-0.1, -0.08, d));
                    c = mix(c, vec3(1.0), smoothstep(-0.05, -0.03, d));
                    c = mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))) * 0.62, c, vOn);
                } else if (k < 3.5) {
                    // a ring on the floor: two rings, a band of little keycaps turning between them; in the middle a compass rose (the
                    // spawn), nothing (aux + 2: a laser's danger ring, its band bold flashing dashes) or a keycap emblem (aux + 4: a chest's
                    // stand). aux & 1: the band turns the other way
                    float r = length(q);
                    if (r > 1.0) discard;
                    float vr = floor(vK.w * 0.5 + 0.01), dir = mod(vK.w, 2.0) > 0.5 ? -1.0 : 1.0;
                    float ring = smoothstep(0.035, 0.0, abs(r - 0.96)) + smoothstep(0.03, 0.0, abs(r - 0.72));
                    float ga = atan(q.y, q.x) + t * 0.15 * dir, seg = ga * 16.0 / 6.2832, f = fract(seg) - 0.5, band = step(0.75, r) * step(r, 0.93), mark;
                    if (vr > 0.5 && vr < 1.5) mark = step(0.8, r) * step(r, 0.89) * step(abs(f), 0.22) * (0.5 + 0.3 * sin(t * 6.0));
                    else { float kd = rr(vec2(f * 0.33, r - 0.84), vec2(0.105, 0.065), 0.03); mark = band * (smoothstep(0.016, 0.0, abs(kd)) + step(kd, -0.035) * 0.4); }
                    float rose = 0.0, side = 0.0, emb = 0.0;
                    if (vr < 0.5) {
                        // the compass rose: four long points (north, east, south, west), four short ones between, each lit on one side
                        for (int i = 0; i < 8; i++) {
                            float a0 = float(i) * 0.7854, L = mod(float(i), 2.0) < 0.5 ? 0.68 : 0.42;
                            vec2 d0 = vec2(cos(a0), sin(a0));
                            float u = dot(q, d0), v = dot(q, vec2(-d0.y, d0.x));
                            if (u > 0.0 && u < L && abs(v) < L * 0.2 * (1.0 - u / L) && (rose < 0.5 || L > 0.5)) { rose = 1.0; side = step(0.0, v); }
                        }
                        ring += smoothstep(0.025, 0.0, abs(r - 0.42)) * 0.7 + (1.0 - smoothstep(0.04, 0.06, r));
                    } else if (vr > 1.5) {
                        // a keycap emblem: a big rounded square, a smaller one filled inside it
                        emb = smoothstep(0.025, 0.0, abs(rr(q, vec2(0.36), 0.1))) + step(rr(q - vec2(0.0, 0.03), vec2(0.25), 0.08), 0.0) * 0.5;
                    }
                    float v = clamp(ring + mark + rose + emb, 0.0, 1.0);
                    if (v < 0.06) discard;
                    c = mix(vC1 * 0.7, mix(vC1, vec3(1.0), 0.45) * 1.2, v);
                    if (rose > 0.5) c = mix(vC1 * 0.8, mix(vC1, vec3(1.0), 0.7), side);
                    c *= 0.9 + 0.1 * sin(t * 2.0 + r * 6.0);
                    // (the dais and the chest's stand: old carvings, glowing low and worn by feet; the danger rings stay bright)
                    if (vr < 0.5 || vr > 1.5) c *= 0.92;
                } else if (k < 4.5) {
                    // a treadmill's belt: slats running back (aux > 0.5: the other way), the edges lit in its colour (a shut one: still, dark, its lights red)
                    float run = vOn, rv = vK.w > 0.5 ? -1.0 : 1.0, sl = fract(q.y * 7.0 - t * 1.6 * run * rv);
                    c = mix(vec3(0.55, 0.5, 0.62), vec3(0.78, 0.74, 0.86), smoothstep(0.0, 0.06, sl) * (1.0 - smoothstep(0.85, 0.92, sl)));
                    float side = smoothstep(0.8, 0.86, abs(q.x));
                    float dash = step(0.5, fract(q.y * 4.0 - t * 1.6 * run * rv));
                    vec3 acc = mix(vec3(0.85, 0.5, 0.5), vC2, run);
                    c = mix(c, acc * (0.7 + 0.5 * dash), side);
                    float chev = fract((q.y + abs(q.x) * 0.5) * 2.0 + t * 0.6 * run * rv);
                    c += acc * 0.22 * smoothstep(0.0, 0.05, chev) * (1.0 - smoothstep(0.18, 0.25, chev)) * step(abs(q.x), 0.5);
                    c *= mix(0.78, 1.0, run);
                } else if (k > 7.5) {
                    // hazard stripes: diagonal bands of the two colours (in the world's own units, so every band on every wall and floor lines
                    // up the same), a dark line along the long edges, a little worn here and there
                    float u = fract((vW.x + vW.y + vW.z) * 0.38);
                    float sm = 0.04;
                    c = mix(vC1, vC2, smoothstep(0.5 - sm, 0.5 + sm, u) * (1.0 - smoothstep(1.0 - sm, 1.0, u)) + (1.0 - smoothstep(0.0, sm, u)) * 0.0);
                    c = mix(c, vC1 * 0.78, smoothstep(0.86, 0.94, abs(q.y)));
                } else if (k > 5.5 && k < 6.5) {
                    // a portal of swirling tea: a round pool seen face-on, tea and milk winding into the middle in a spiral, tapioca pearls
                    // orbiting in it, a glossy streak, a bright cream rim (aux: its height over width; c1 the tea, c2 the milk)
                    vec2 d = vec2(q.x, -q.y);
                    float r = length(d);
                    if (r > 1.0) discard;
                    vec2 p = vec2(d.x, d.y * vK.w);
                    float pr = length(p), an = atan(p.y, p.x), tw = an + pr * 4.2 - t * 0.9;
                    float w = sin(tw * 2.0 + 1.1 * sin(pr * 5.0 - t * 1.2 + an));
                    float arms = smoothstep(-0.25, 0.7, w);
                    c = mix(vC1, vC2, arms * 0.85);
                    c = mix(c, vec3(1.0, 0.96, 0.9), smoothstep(0.45, 0.0, pr) * 0.5);
                    for (int i = 0; i < 6; i++) {
                        float fi = float(i), rad = 0.26 + fi * 0.12, ang = t * (0.55 + fi * 0.12) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0) + fi * 2.4;
                        vec2 pc = vec2(cos(ang), sin(ang)) * rad;
                        float dd = length(p - pc);
                        c = mix(c, vec3(0.2, 0.1, 0.07), 1.0 - smoothstep(0.05, 0.065, dd));
                        c = mix(c, vec3(1.0, 0.9, 0.85), (1.0 - smoothstep(0.012, 0.022, length(p - pc + vec2(0.018, 0.022)))) * 0.75);
                    }
                    c += vec3(1.0) * smoothstep(0.9, 1.0, sin(d.x * 3.0 - d.y * 2.0 + 0.6)) * 0.08 * smoothstep(0.75, 0.2, r);
                    c = mix(c, vec3(1.0, 0.97, 0.92), smoothstep(0.86, 0.94, r));
                    c = mix(c, vC1 * 0.75, smoothstep(0.95, 0.995, r));
                } else {
                    // a treadmill's screen: bars bouncing to a beat, a frame (shut: a red cross)
                    vec2 p = vec2(q.x, -q.y) * 0.5 + 0.5;
                    float fr = step(0.92, max(abs(q.x), abs(q.y)));
                    float col = floor(p.x * 7.0), h = 0.25 + 0.6 * abs(sin(t * (2.0 + hash(vec2(col, vK.w)) * 3.0) + col * 1.7));
                    float bar = step(p.y * 1.1, h) * step(0.15, fract(p.x * 7.0)) * step(fract(p.x * 7.0), 0.85) * step(0.12, p.y);
                    c = mix(vec3(0.16, 0.12, 0.26), vC2 * mix(0.8, 1.3, p.y), bar * vOn);
                    float x1 = smoothstep(0.1, 0.0, abs(q.x - q.y)) + smoothstep(0.1, 0.0, abs(q.x + q.y));
                    c = mix(c, vec3(1.0, 0.2, 0.15), x1 * step(abs(q.x), 0.6) * (1.0 - vOn));
                    c = mix(c, vC1, fr);
                }
                gl_FragColor = vec4(c, 1.0);
                #include <fog_fragment>
                #include <colorspace_fragment>
            }`,
        fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
}
export function energyMaterial() {
    return new T.ShaderMaterial({
        uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uNow: CU.uNow }]),
        vertexShader: `attribute vec2 aOff; attribute vec4 aK; attribute vec3 aC1; attribute vec3 aC2; attribute float aOn; uniform float uNow;
            varying vec4 vK; varying vec3 vC1; varying vec3 vC2; varying float vOn; varying float vD; varying vec3 vW;
            ${FOG_V}
            void main() {
                vK = aK; vC1 = aC1; vC2 = aC2; vOn = aOn;
                vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
                vec4 mvPosition = viewMatrix * wp;
                if (aK.x > 3.5 && aK.x < 4.5) mvPosition.xy += aOff * (1.0 + 0.1 * sin(uNow * 9.0 + wp.x * 1.7 + wp.z * 0.9) * aK.w);
                vD = -mvPosition.z;
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: `uniform float uNow;
            varying vec4 vK; varying vec3 vC1; varying vec3 vC2; varying float vOn; varying float vD; varying vec3 vW;
            ${FOG_F}
            void main() {
                float k = vK.x, t = uNow, a = 0.0; vec2 q = vK.yz; vec3 c = vC1;
                if (k < 0.5) {
                    discard;
                } else if (k < 1.5) {
                    // a beam of light up from a Win Pad (dim while it cools down)
                    a = pow(1.0 - q.y, 1.3) * (0.7 + 0.2 * sin(t * 3.0 - q.y * 22.0)) * smoothstep(10.0, 34.0, vD) * (0.2 + 0.8 * vOn);
                    c = mix(vC1, vC2, q.y);
                } else if (k < 2.5) {
                    discard;
                } else if (k < 3.5) {
                    // a portal: a swirl round a bright middle
                    // (aux: its height over its width; a wide one is a curtain of light, a tall one an oval)
                    vec2 d = (q - 0.5) * 2.0, p = vec2(d.x, d.y * vK.w);
                    float r = vK.w < 0.6 ? max(abs(d.x) * 0.92, abs(d.y)) : length(d), pr = length(p) * (vK.w < 0.6 ? 1.0 : 1.3), an = atan(p.y, p.x);
                    float sw = sin(an * 4.0 + pr * 7.0 - t * 3.5) * 0.5 + 0.5, sw2 = sin(an * 7.0 - pr * 5.0 + t * 2.1) * 0.5 + 0.5;
                    if (vK.w < 0.6) { sw = 0.5 + 0.5 * sin(d.x * 9.0 + sin(d.y * 3.0 + t) * 2.0 - t * 2.5); sw2 = 0.5 + 0.5 * sin(d.y * 6.0 - t * 3.0 + d.x * 4.0); }
                    c = mix(vC1, vC2, sw * 0.7 + sw2 * 0.3);
                    c = mix(c, vec3(1.0), smoothstep(0.4, 0.0, pr) * 0.4);
                    a = (1.0 - smoothstep(0.82, 1.0, r)) * (0.3 + 0.35 * sw + 0.25 * smoothstep(0.6, 0.95, r)) * vOn;
                } else if (k < 4.5) {
                    // a halo round a lamp
                    float r = length(q);
                    a = pow(max(0.0, 1.0 - r), 2.4) * 0.19 * (0.9 + 0.1 * sin(t * 2.0 + vW.x * 3.0)) * smoothstep(3.0, 9.0, vD);
                } else {
                    discard;
                }
                #ifdef USE_FOG
                a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
                #endif
                if (a < 0.004) discard;
                gl_FragColor = vec4(c * a, 1.0);
                #include <colorspace_fragment>
            }`,
        fog: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
}
// a portal standing up, its front facing +z turned by ry about its middle (and its back facing the other way): an oval vortex w x h, its
// bottom at y0
export function portalDecal(Q, cx, y0, cz, w, h, c1, c2, ry) {
    const ca = Math.cos(ry || 0), sa = Math.sin(ry || 0), y1 = y0 + h, P = (u, y, d) => [cx + u * ca + d * sa, y, cz - u * sa + d * ca];
    decalUp(Q, 6, P(-w / 2, y0, 0), P(w / 2, y0, 0), P(w / 2, y1, 0), P(-w / 2, y1, 0), c1, c2, 1, h / w);
    decalUp(Q, 6, P(w / 2, y0, -0.04), P(-w / 2, y0, -0.04), P(-w / 2, y1, -0.04), P(w / 2, y1, -0.04), c1, c2, 1, h / w);
}

const propMats = new Map();
// the props' material of a scene (shared by the wrecking arms' instances: the same program as the batches)
export function propMaterial(q) {
    const { flat, low } = outside(q), k = (low ? 'l' : 'm') + (flat ? '-flat' : '');
    let m = propMats.get(k);
    if (!m) { m = detailed(litMaterial(glowVCMaterial(CU.uNow), { base: SURF.prop[0], gain: SURF.prop[1], self: 0.08, key: 'prop', vertex: true, low, flat }), low); m.userData.kind = 'prop'; propMats.set(k, m); }
    return m;
}
// the props' surface (a Kit's uv.x says what each is made of: TKit below). The old grime, rust and moss are gone: everything is clean,
// matte paint and plastic, so this only keeps the program's name (and a faint tooth on the cream stone close up, nothing on Low)
function detailed(m, low) {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
    m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); };
    m.customProgramCacheKey = () => key + '|clean' + (low ? '-l' : '');
    return m;
}
// a Kit that says what each of its vertices is made of (in uv.x: 2 stone, 3 iron, 4 timber, 5 bone, 6 cloth, 7 wax; 0 anything), read
// off the colour (types: colour -> material), or o.type
export class TKit extends Kit {
    constructor(o, types) { super(o); this.types = types || new Map(); }
    stamp(from, t) { const uv = this.uv; for (let i = from; i < uv.length; i += 2) { uv[i] = t; uv[i + 1] = 0; } }
    box(x, y, z, sx, sy, sz, c, o) { const from = this.uv.length; super.box(x, y, z, sx, sy, sz, c, o); this.stamp(from, (o && o.type) ?? this.types.get(c) ?? 0); return this; }
    quad(a, b, c, d, col, o) { const from = this.uv.length; super.quad(a, b, c, d, col, o); this.stamp(from, (o && o.type) ?? this.types.get(col) ?? 0); return this; }
    addGeo(g, m4, glow) { const from = this.uv.length; super.addGeo(g, m4, glow); this.stamp(from, 0); return this; }
}
export function stack(kit, x, z, rings, sides, R, sq, glow) {
    const wob = rings.map(() => { const w = []; for (let i = 0; i < sides; i++) w.push(0.86 + R() * 0.28); return w; });
    const at = (r, i) => { const a = i / sides * Math.PI * 2 + 0.3, k = rings[r][0] * wob[r][i % sides]; return [x + Math.cos(a) * k, rings[r][1], z + Math.sin(a) * k * (sq || 1)]; };
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) kit.quad(at(r, i + 1), at(r, i), at(r + 1, i), at(r + 1, i + 1), rings[r][2], { c2: rings[r + 1][2], glow: glow || 0 });
    const t = rings.length - 1, top = [x, rings[t][1] + rings[t][0] * 0.08, z];
    for (let i = 0; i < sides; i++) kit.quad(at(t, i + 1), at(t, i), top, top, rings[t][2], { glow: glow || 0 });
}
// an asteroid: a lumpy ball (its middle at x, y, z; half sizes sx, sy, sz), lighter on top, dark under; glow: a Kit glow number
// (5.xx: it drifts up and down)
const LUMP = [-1, -0.58, -0.08, 0.46, 0.86];
export function lump(kit, x, y, z, sx, sy, sz, R, cTop, cBot, glow, sides) {
    const N = sides || 7, rings = LUMP.map((t) => { const r = Math.sqrt(1 - t * t * 0.9), w = []; for (let i = 0; i < N; i++) w.push(r * (0.76 + R() * 0.46)); return w; });
    const at = (l, i) => { const a = (i % N) / N * Math.PI * 2, r = rings[l][i % N]; return [x + Math.cos(a) * r * sx, y + LUMP[l] * sy, z + Math.sin(a) * r * sz]; };
    const cols = LUMP.map((t) => mixC(cBot, cTop, (t + 1) / 2)), L = LUMP.length - 1, g = glow || 0;
    for (let l = 0; l < L; l++) for (let i = 0; i < N; i++) kit.quad(at(l, i + 1), at(l, i), at(l + 1, i), at(l + 1, i + 1), cols[l], { c2: cols[l + 1], glow: g });
    const top = [x, y + sy, z], bot = [x, y - sy * 1.06, z];
    for (let i = 0; i < N; i++) { kit.quad(at(L, i + 1), at(L, i), top, top, cTop, { glow: g }); kit.quad(at(0, i), at(0, i + 1), bot, bot, cBot, { glow: g }); }
}
// a cluster of crystals leaning out of whatever they grow from
function pylon(kit, x, z, h, r, body, c, y0, glow) {
    const y = y0 || 0, one = () => 0.5, g = glow || 0;
    stack(kit, x, z, [[r * 1.3, y, shade(body, 0.7)], [r * 1.3, y + r * 0.5, shade(body, 0.8)], [r, y + r * 0.7, body], [r, y + h - r * 0.6, shade(body, 1.06)], [r * 1.22, y + h - r * 0.4, shade(body, 0.85)], [r * 1.22, y + h, shade(body, 0.9)]], 8, one, 1, g);
    for (const f of [0.34, 0.66]) stack(kit, x, z, [[r * 1.05, y + h * f - r * 0.2, c], [r * 1.05, y + h * f + r * 0.2, c]], 8, one, 1, g);
}
// a potted palm (the lab's office plants): a white pot with a rim of the sector's colour, a ringed trunk curving up, a crown of
// fronds arching out and drooping (they sway in the air from the vents: glow 4). y0: its foot
export function palm(P, x, z, h, st, R, low, y0) {
    const y0p = y0 || 0, a0 = R() * 6.28, lean = 0.06 + R() * 0.14, n = low ? 3 : 5, sd = low ? 5 : 6, one = () => 0.5, r0 = h * 0.05, pr = h * 0.16;
    stack(P, x, z, [[pr * 0.78, y0p, shade(st.trunk, 0.8)], [pr, y0p + pr * 1.3, st.trunk], [pr * 1.08, y0p + pr * 1.42, st.panel], [pr * 1.08, y0p + pr * 1.6, st.panel]], sd + 2, one);
    P.box(x, y0p + pr * 1.5, z, pr * 1.6, 0.1, pr * 1.6, 0x4a3424);
    const y = y0p + pr * 1.5, hh = h - pr * 1.5;
    const cx = (f) => x + Math.cos(a0) * lean * hh * f * f, cz = (f) => z + Math.sin(a0) * lean * hh * f * f;
    for (let i = 0; i < n; i++) {
        const f0 = i / n, f1 = (i + 1) / n, r = r0 * (1 - f0 * 0.35);
        stack(P, cx((f0 + f1) / 2), cz((f0 + f1) / 2), [[r * 1.14, y + f0 * hh, 0x7a5a3a], [r * 0.9, y + f1 * hh + 0.06, 0x9a7650]], sd, one);
    }
    const tx = cx(1), tz = cz(1), ty = y + hh, nf = low ? 6 : 8;
    for (let i = 0; i < nf; i++) {
        const a = i / nf * Math.PI * 2 + R() * 0.5, ca = Math.cos(a), sa = Math.sin(a), L1 = h * (0.22 + R() * 0.06), L2 = h * (0.24 + R() * 0.07);
        const p1 = 0.25 + R() * 0.3, p2 = -0.5 - R() * 0.35, c = i % 2 ? st.leaf : st.leaf2, wd = h * 0.09;
        const y1 = ty + 0.2;
        P.box(tx + ca * Math.cos(p1) * L1 / 2, y1 + Math.sin(p1) * L1 / 2, tz + sa * Math.cos(p1) * L1 / 2, L1, 0.16, wd, c, { ry: -a, rz: p1, order: 'YZX', glow: 4 });
        const ex = tx + ca * Math.cos(p1) * L1, ey = y1 + Math.sin(p1) * L1, ez = tz + sa * Math.cos(p1) * L1;
        P.box(ex + ca * Math.cos(p2) * L2 / 2, ey + Math.sin(p2) * L2 / 2, ez + sa * Math.cos(p2) * L2 / 2, L2, 0.14, wd * 0.72, shade(c, 1.1), { ry: -a, rz: p2, order: 'YZX', glow: 4 });
    }
}
// a potted cactus (somebody's desk plant, grown huge on the lab's goo): a ribbed column in a pot, an arm or two bending up. y0: its foot

// ----- leaderboards: four chalk menu boards, a texture each (512 x 512), one draw each -----
const COCOA = '#5a3340', CHALK = '#fff6e0';
const BOARD_TITLE = { speed: 'TOP SPEED', wins: 'TOP WINS', play: 'TOP PLAYTIME', stage: 'HIGHEST STAGE' };
// a board's number: Wins and Speed as the game writes them, minutes of playtime as hours and minutes, a stage as itself
const BOARD_NUM = { play: (v) => (v >= 60 ? Math.floor(v / 60) + 'h ' + String(v % 60).padStart(2, '0') + 'm' : v + 'm'), stage: (v) => 'Stage ' + v };
function boardTex() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    return { c, t: texFrom(c), key: '-' };
}
// a chalk menu board: a dark green-teal chalkboard in an oak frame, a ribbon heading in the world's colour, chalk rows with a pearl for a
// bullet and the numbers on the right in the world's colour (drawn 768 x 900 and squeezed into the texture; the board is wider than tall)
function drawBoard(A, id, rows, Wd) {
    const key = JSON.stringify(rows || []);
    if (key === A.key) return;
    A.key = key;
    const x = A.c.getContext('2d'), Wb = 768, H = 900, title = BOARD_TITLE[id] || 'TOP', num = BOARD_NUM[id] || ((v) => fmt(v));
    x.setTransform(512 / Wb, 0, 0, 512 / H, 0, 0);
    x.clearRect(0, 0, Wb, H);
    const glow = '#' + new T.Color(mixC(Wd.glow, 0xffffff, 0.2)).getHexString(), acc = '#' + new T.Color(Wd.banner).getHexString();
    const fg = x.createLinearGradient(0, 0, 0, H); fg.addColorStop(0, '#e8b068'); fg.addColorStop(1, '#c0803e');
    x.fillStyle = fg; x.beginPath(); x.roundRect(0, 0, Wb, H, 46); x.fill(); x.lineWidth = 8; x.strokeStyle = COCOA; x.stroke();
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3e5a52'); g.addColorStop(1, '#2c463f');
    x.fillStyle = g; x.beginPath(); x.roundRect(30, 30, Wb - 60, H - 60, 24); x.fill();
    // (the heading is big, so a board reads from the spawn as TOP SPEED / TOP WINS ...; its rows read from a few strides away)
    x.fillStyle = acc; x.beginPath(); x.roundRect(52, 52, Wb - 104, 156, 26); x.fill(); x.lineWidth = 6; x.strokeStyle = COCOA; x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.roundRect(64, 60, Wb - 128, 44, 18); x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    fitFont(x, title, Wb - 150, 116, 400, '"Fredoka", "Russo One", sans-serif', 0.2);
    x.lineWidth = 14; x.strokeStyle = COCOA; x.strokeText(title, Wb / 2, 134); x.fillStyle = '#ffffff'; x.fillText(title, Wb / 2, 134);
    x.fillStyle = 'rgba(255,246,224,0.6)'; for (let k = 0; k < 26; k++) { x.beginPath(); x.arc(70 + k * 24.5, 236, 3.4, 0, Math.PI * 2); x.fill(); }
    (rows || []).slice(0, 9).forEach((r, k) => {
        const y = 290 + k * 62;
        x.fillStyle = k % 2 ? 'rgba(255,246,224,0.04)' : 'rgba(255,246,224,0.1)'; x.beginPath(); x.roundRect(48, y - 27, Wb - 96, 54, 14); x.fill();
        const pc = k === 0 ? '#ffd23a' : k === 1 ? '#e8ecf4' : k === 2 ? '#ffa86a' : '#a87a5a';
        x.fillStyle = pc; x.beginPath(); x.arc(84, y, 15, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.arc(79, y - 5, 5, 0, Math.PI * 2); x.fill();
        x.textAlign = 'left';
        const name = '#' + (k + 1) + ' ' + r.n;
        fitFont(x, name, Wb - 390, 42, 700, 'Fredoka, sans-serif', 0);
        x.fillStyle = k < 3 ? pc : CHALK; x.fillText(name, 114, y + 1);
        x.textAlign = 'right'; x.font = '700 40px Fredoka, sans-serif'; x.fillStyle = glow; x.fillText(num(r.v), Wb - 70, y + 1);
    });
    if (!rows || !rows.length) { x.textAlign = 'center'; x.font = '700 50px Fredoka, sans-serif'; x.fillStyle = CHALK; x.fillText('Be the first!', Wb / 2, 400); x.fillStyle = acc; x.font = '700 120px Fredoka, sans-serif'; x.fillText('*', Wb / 2, 540); }
    x.setTransform(1, 0, 0, 1, 0, 0);
    A.t.needsUpdate = true;
}

// ===== the halls: flat. Every stage a long, wide room of the cafe (shared/world.js ROOM, doorLimit) =====
const ROOM = SW.ROOM, DOOR = { hw: W.doorHW, t: W.doorT };
// the doorways' height (the opening's, up to the arch's top)
export const GATE = { under: 20 };
// a wall along z at x, from z0 to z1 (z0 < z1), y0..y1, facing face (+1: +x, -1: -x)
export function wallQ(K, x, z0, z1, y0, y1, face, c, o) {
    const tl = (o && o.tile) || 8;
    if (face < 0) K.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], c, { uv: [z0 / tl, y0 / tl, z1 / tl, y1 / tl], ...(o || {}) });
    else K.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], c, { uv: [z1 / tl, y0 / tl, z0 / tl, y1 / tl], ...(o || {}) });
}
// a ceiling from x0 to x1, z0 to z1 at height y, facing down
export function ceilQ(K, x0, x1, z0, z1, y, c, o) { K.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, { uv: [x0 / 8, z0 / 8, x1 / 8, z1 / 8], ...(o || {}) }); }
// a box along z from z0 to z1: its foot dy over the floor, sy tall, sx wide, its middle at x
export function strip(K, x, z0, z1, dy, sx, sy, c, o) { K.box(x, dy + sy / 2, (z0 + z1) / 2, sx, sy, z1 - z0, c, o); }
// pendant lamps hang at these heights over the way (the hall's ceiling is ROOM.h)
// a pendant lamp hung from the ceiling at (x, z), its shade's rim at height y0: a cord, a cap, a pastel dome and a glowing bulb under
// it; its glow and its pool of light go in the world's
function pendant(Q, x, y0, z, ctx, col, ceilY) {
    const { st, bake, candles } = ctx, one = () => 0.5, shd = mixC(col, 0xffffff, 0.3), top = y0 + 3.0;
    Q.box(x, (ceilY + top) / 2, z, 0.2, ceilY - top, 0.2, st.dark);
    stack(Q, x, z, [[3.0, y0, shade(shd, 0.9)], [2.5, y0 + 0.8, shd], [0.4, y0 + 2.6, shade(shd, 1.05)]], ctx.low ? 6 : 8, one);
    Q.box(x, y0 - 0.02, z, 2.7, 0.14, 2.7, st.flame, { glow: 1 });
    Q.box(x, y0 + 0.5, z, 1.0, 1.0, 1.0, st.flame2, { glow: 1 });
    candles.push([x, y0 - 0.6, z, 2.0, st.flame]);
    bake.light(x, y0 - 1.5, z, ctx.lampCol, 31, 0.5);
}
// a hall from zn up to zs (zn < zs): its two walls (cream plaster over pastel subway tiles, an honey-oak chair rail and baseboard, a
// white cornice), its light ceiling of white beams, a white pilaster and a beam across every bay with a pendant lamp hung either side
// of the way, a sunny window in the bay between every other pair, and a few cafe decorations between (decor.js). S: this hall's kits
// (C plaster, Q props, W timber, T tile, X decor). o: { skip(z): no pilaster, window or decoration there (a doorway) }
const HANG = [9.4, 19.6, 29.8];
function roomShell(S, zn, zs, ctx, o) {
    o = o || {};
    if (zs - zn < 0.5) return;
    const { Wd, st, low, dec } = ctx, H = ROOM.h, X = XIN, { C, Q, W: Wk, T: Tk, X: DK } = S, R = ctx.R2 || rng(5), mid = (zn + zs) / 2, len = zs - zn;
    const rail = shade(st.wood, 0.92), base = shade(st.wood, 0.76), white = st.cap, ceilC = mixC(white, Wd.wall, 0.45);
    for (const sx of [-1, 1]) {
        const x = sx * X;
        wallQ(C, x, zn, zs, 4.8, H - 3.2, -sx, Wd.wall);
        wallQ(C, x, zn, zs, H - 3.2, H, -sx, Wd.wall2);
        wallQ(Tk, x, zn, zs, -2, 4.8, -sx, 0xffffff, { tile: 4 });
        strip(Wk, x - sx * 0.3, zn, zs, 4.6, 0.6, 0.8, rail, { tile: 4 });
        strip(Wk, x - sx * 0.22, zn, zs, 0, 0.44, 1.1, base, { tile: 4 });
        strip(C, x - sx * 0.45, zn, zs, H - 3.6, 0.9, 0.8, white, { tile: 8 });
    }
    // (a light ceiling, white beams: two the long way, a third of the way in from each wall)
    ceilQ(C, -X, X, zn, zs, H, ceilC);
    for (const sx of [-1, 1]) strip(C, sx * X * 0.52, zn, zs, H - 1.6, 1.6, 1.6, white, { tile: 8 });
    const bay = low ? 40 : 30, n = Math.max(1, Math.round(len / bay)), sp = len / n, av = [];
    const skipAt = (z) => !!(o.skip && o.skip(z));
    const night = Wd.id === 'void', wy = 21;
    for (let i = 0; i <= n; i++) {
        const z = zn + i * sp;
        if (i > 0 && i < n && !skipAt(z)) {
            C.box(0, H - 1.1, z, X * 2, 2.2, 1.8, white, { tile: 8 });
            for (const sx of [-1, 1]) {
                const x = sx * (X - 0.6);
                // the pilaster: white, a honey foot, a little cap
                C.box(x, (H - 2.2) / 2, z, 1.2, H - 2.2, 2.3, white, { tile: 8 });
                Wk.box(x - sx * 0.1, 0.6, z, 1.6, 1.2, 2.7, base, { tile: 4 });
                Wk.box(x - sx * 0.1, 5.2, z, 1.5, 0.5, 2.6, rail, { tile: 4 });
                av.push([z - 2.1, z + 2.1]);
                // a pendant lamp over each side of the way (on the long beams), the shades' colours taking turns
                pendant(Q, sx * X * 0.52, H - 10.5, z, ctx, st.bulbs[(i + (sx > 0 ? 2 : 0) + ctx.k) % st.bulbs.length], H - 2.4);
            }
        }
        if (i >= n) continue;
        // the bay from this post to the next: a sunny window in every other one
        const zm = z + sp / 2;
        if (i % 2 === 0 && sp > 18 && !skipAt(zm)) {
            for (const sx of [-1, 1]) {
                dec.put(DK, dec.windowId, sx * X, wy, zm, 12.5, -sx, 0, { lift: 0.2 });
                ctx.bake.window(sx * X, wy, zm, -sx, night ? { colour: 0x8aa6ff, strength: 0.5 } : { strength: 0.7 });
            }
            av.push([zm - 5, zm + 5]);
        }
    }
    const avoid = (z, w) => skipAt(z) || skipAt(z - w / 2) || skipAt(z + w / 2) || av.some((a) => z + w / 2 > a[0] && z - w / 2 < a[1]);
    for (const sx of [-1, 1]) dec.wall(DK, R, sx * X, -sx, zn + 0.5, zs - 0.5, low ? [HANG[0], HANG[2]] : HANG, avoid, { gap: 6, dens: 0.42 });
}
// the rounded top corner of a doorway (a quarter circle of radius r centred (sx * (hw - r), U - r)), filled with wall on both faces of a
// wall t thick at z, its soffit lined, a white moulding round it; the straight sides and the header above are the caller's
function roundTop(C, sx, z, hw, U, r, t, wall, soff, trimC, segs) {
    const cx = sx * (hw - r), cy = U - r, Rm = r + 0.45;
    for (let i = 0; i < segs; i++) {
        const a0 = i / segs * Math.PI / 2, a1 = (i + 1) / segs * Math.PI / 2, am = (a0 + a1) / 2;
        const p0 = [cx + sx * Math.cos(a0) * r, cy + Math.sin(a0) * r], p1 = [cx + sx * Math.cos(a1) * r, cy + Math.sin(a1) * r];
        for (const sz of [1, -1]) {
            const zf = z + sz * t / 2;
            C.faceTo([sx * hw, U, zf], [p0[0], p0[1], zf], [p1[0], p1[1], zf], [p1[0], p1[1], zf], [0, 0, sz], wall, { uv: [0, 0, 1, 1] });
            // the moulding: a thin white box along the arc, on this face
            const qx = cx + sx * Math.cos(am) * Rm, qy = cy + Math.sin(am) * Rm, len = 2 * Rm * Math.sin(Math.PI / 4 / segs) + 0.3;
            C.box(qx, qy, z + sz * (t / 2 + 0.22), len, 0.9, 0.44, trimC, { rz: Math.atan2(Math.cos(am), -sx * Math.sin(am)), tile: 8 });
        }
        C.faceTo([p0[0], p0[1], z - t / 2], [p1[0], p1[1], z - t / 2], [p1[0], p1[1], z + t / 2], [p0[0], p0[1], z + t / 2], [-sx * Math.cos(am), -Math.sin(am), 0], soff, { uv: [0, 0, 1, 1] });
    }
}
// the wall between two halls at z, a wide rounded cafe doorway in it: a pastel wall the full height (the world's tile colour, lightened),
// pastel tiles up its foot on both faces with an oak rail and a baseboard, the doorway's top corners rounded (a white moulding round
// it), a striped awning over it on both faces (the world's two awning colours, a scalloped fringe), over that on both faces the stage's
// big plate (STAGE N, its name and pearls) in an oak frame and, between it and the awning, the Recommended Level chalkboard, a pendant
// lamp either side, and the funnel's leaves: two angled tiled half walls either side on both faces, running out from the jambs
// (shared/world.js doorLimit: you slide along them into the opening). plate, rec: Plaques cells
function doorWall(S, z, ctx, plate, rec) {
    const { Wd, st, low } = ctx, H = ROOM.h, U = GATE.under, hw = DOOR.hw, t = DOOR.t, X = XIN + 0.4, { C: Cc, Q: P, W: Wk, T: Tk } = S;
    const wall = mixC(Wd.trim, 0xffffff, 0.62), soff = mixC(Wd.trim, 0xffffff, 0.4), white = st.cap, rail = shade(st.wood, 0.92), base = shade(st.wood, 0.76);
    const RR = 7.2, segs = low ? 3 : 5;
    for (const sx of [-1, 1]) {
        const xm = sx * (hw + X) / 2, w = X - hw;
        Cc.box(xm, H / 2 - 1, z, w, H + 2, t, wall, { tile: 8 });
        for (const sz of [1, -1]) {
            const zf = z + sz * (t / 2 + 0.15);
            Tk.box(xm, 2.4, zf, w - 0.2, 5.2, 0.3, 0xffffff, { tile: 4 });
            Wk.box(xm, 5.35, z + sz * (t / 2 + 0.32), w - 0.2, 0.7, 0.9, rail, { tile: 4 });
            Wk.box(xm, 0.55, z + sz * (t / 2 + 0.3), w - 0.2, 1.1, 0.6, base, { tile: 4 });
            // the moulding up the straight side of the opening
            Cc.box(sx * (hw + 0.45), (U - RR) / 2, z + sz * (t / 2 + 0.22), 0.9, U - RR, 0.44, white, { tile: 8 });
        }
        roundTop(Cc, sx, z, hw, U, RR, t, wall, soff, white, segs);
        ctx.shadows.floor(sx * (hw + 0.7), 0, z, 1.7, t / 2 + 1.4, 0.3);
        // the funnel: a tiled half wall on each face, from the jamb's corner out to the hall's wall at 45 degrees
        for (const sz of [1, -1]) {
            const GL = X - hw - 0.4, len = GL * Math.SQRT2, ry = Math.atan2(-sz, sx), gh = 9.5, cx = sx * (hw + GL / 2), cz = z + sz * (t / 2 + GL / 2 + 0.1);
            Tk.box(cx, gh / 2 - 0.3, cz, len, gh - 0.6, 0.9, 0xffffff, { ry, tile: 4 });
            Wk.box(cx, gh - 0.3, cz, len + 0.1, 0.8, 1.3, rail, { ry, tile: 4 });
            Wk.box(cx, 0.5, cz, len, 1.0, 1.3, base, { ry, tile: 4 });
            ctx.shadows.floor(cx, 0, cz, len / 2, 1.3, 0.3, { ry, box: 0.85 });
            for (const e of [-1, 1]) Cc.box(cx + e * sx * GL / 2, gh / 2 + 0.2, cz + e * sz * GL / 2, 1.0, gh + 0.4, 1.0, white, { tile: 8 });
        }
    }
    // over the opening: the wall above, and a white lintel
    Cc.box(0, U + (H - U) / 2 + 0.5, z, (hw - RR) * 2 + 0.02, H - U + 1, t, wall, { tile: 8 });
    for (const sz of [1, -1]) Cc.box(0, U + 0.45, z + sz * (t / 2 + 0.22), (hw - RR) * 2 + 0.4, 0.9, 0.44, white, { tile: 8 });
    // the plates, in an oak frame, over the awning; the awning (both faces); a pendant lamp each side
    const pw = 24, ph = 8, py = H - 4.9, rw = 17, rh = 5.7, ry0 = U + 7.4, ay = U + 3.4, fyy = U + 0.5, dd = 4.4, NS = 12, sw = (hw * 2 + 2.6) / NS, L = Math.hypot(dd, ay - fyy), ang = Math.atan2(ay - fyy, dd);
    for (const sz of [1, -1]) {
        const zf = z + sz * (t / 2);
        P.box(0, py, zf + sz * 0.3, pw + 1.6, ph + 1.6, 0.5, st.wood);
        ctx.PL.quad(plate, 0, py, z + sz * (t / 2 + 0.66), pw, ph, sz < 0);
        P.box(0, ry0, zf + sz * 0.3, rw + 1.0, rh + 1.0, 0.5, st.wood);
        ctx.PL.quad(rec, 0, ry0, z + sz * (t / 2 + 0.66), rw, rh, sz < 0);
        for (let i = 0; i < NS; i++) {
            const x = -(NS * sw) / 2 + (i + 0.5) * sw, c = i % 2 ? st.cloth2 : st.cloth;
            P.box(x, (ay + fyy) / 2, zf + sz * dd / 2, sw * 0.995, 0.3, L, c, { rx: sz * ang });
            if (!(i & 1)) P.box(x, fyy - 0.85, zf + sz * dd, sw * 0.995, 1.7, 0.3, c);
        }
        for (const e of [-1, 1]) {
            // (the awning's two ends, closed)
            const xe = e * NS * sw / 2;
            P.faceTo([xe, ay, zf], [xe, fyy, zf + sz * dd], [xe, fyy, zf], [xe, fyy, zf], [e, 0, 0], st.cloth2);
            const lx = e * (hw + 5.2), lz = z + sz * (t / 2 + 3.4);
            pendant(P, lx, H - 12, lz, ctx, st.bulbs[(e + 1 + (sz > 0 ? 1 : 0)) % st.bulbs.length], H - 2.4);
        }
    }
}
// ----- lettering fixed to things (the doors' STAGE N plates with their pearls, the Recommended Level chalkboards): one atlas, one draw
// (MeshBasicMaterial with a map). Each label is painted once into a cell (wide 3:1, else 3:2); its quads face +z (back: -z, still
// reading the right way round). look 0: a stage's plate (lines: [title, name], extra: { skulls: 1..5 (the pearls), col: its keycaps'
// colour }); look 1: a chalk menu board (lines: [small, big]) -----
class Plaques {
    constructor(low, frame) { this.frame = frame || '#ff9ac8'; this.k = low ? 0.75 : 1; this.cells = []; this.byKey = new Map(); this.q = []; }
    // a label: lines, wide or not, its look, what else it shows
    cell(key, lines, wide, look, extra) { let c = this.byKey.get(key); if (c === undefined) { c = this.cells.length; this.cells.push({ lines, wide, look, extra: extra || {} }); this.byKey.set(key, c); } return c; }
    // label c on a w x h quad, its middle at x, y, z, facing +z (back: -z)
    quad(c, x, y, z, w, h, back) { this.q.push([c, x, y, z, w, h, back]); }
    build(parent) {
        if (!this.q.length) return null;
        const k = this.k, CW = Math.round(384 * k), CH = Math.round(128 * k), AW = CW * 4, at = [];
        let cx = 0, cy = 0;
        for (const c of this.cells) { const w = c.wide ? CW : CW / 2; if (cx + w > AW) { cx = 0; cy += CH; } at.push([cx, cy, w]); cx += w; }
        const AH = cy + CH, cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
        const x = cv.getContext('2d'), FONT = '"Fredoka", "Russo One", "Arial Rounded MT Bold", sans-serif';
        this.cells.forEach((c, i) => {
            const [px, py, w] = at[i];
            x.save(); x.translate(px, py);
            x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineCap = 'round';
            const lw = Math.max(4, CH * 0.07), L = c.lines, inner = w - lw * 5, col = c.extra.col || this.frame;
            if (!c.look) {
                // a cream plate with a rounded border in the stage's own keycap colour, a white inner line
                x.beginPath(); x.roundRect(lw * 0.3, lw * 0.3, w - lw * 0.6, CH - lw * 0.6, CH * 0.24);
                const g = x.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#ffe8cc');
                x.fillStyle = g; x.fill(); x.lineWidth = lw * 1.5; x.strokeStyle = col; x.stroke();
                x.beginPath(); x.roundRect(lw * 1.45, lw * 1.45, w - lw * 2.9, CH - lw * 2.9, CH * 0.2); x.lineWidth = Math.max(1.5, lw * 0.28); x.strokeStyle = 'rgba(255,255,255,0.95)'; x.stroke();
                // STAGE N: big, bubblegum to peach, outlined in cocoa; its name under it in cocoa; the pearls along the foot
                const title = L[0].t, name = L[1] ? L[1].t : '';
                const tp = fitFont(x, title, inner, CH * 0.48, 400, FONT, 0.2);
                x.lineWidth = tp * 0.22; x.strokeStyle = COCOA; x.strokeText(title, w / 2, CH * 0.33);
                const tg = x.createLinearGradient(0, CH * 0.33 - tp / 2, 0, CH * 0.33 + tp / 2); tg.addColorStop(0, '#ff8ab8'); tg.addColorStop(1, '#ff9a4a');
                x.fillStyle = tg; x.fillText(title, w / 2, CH * 0.33);
                if (name) { fitFont(x, name, inner, CH * 0.19, 700, 'Fredoka, "Arial Rounded MT Bold", sans-serif', 0.2); x.fillStyle = '#7a4a52'; x.fillText(name, w / 2, CH * 0.64); }
                const ns = 5, r = CH * 0.075, gap = r * 2.5;
                for (let s = 0; s < ns; s++) {
                    const on = s < (c.extra.skulls || 1), sx = w / 2 + (s - (ns - 1) / 2) * gap, sy = CH * 0.86;
                    drawSkull(x, sx, sy, r, on ? undefined : { bone: '#ead6c6', bone2: '#f6e8dc', bone3: '#d8bca8', line: '#d0b4a0', eye: 'rgba(255,255,255,0.9)', alpha: 0.7 });
                }
            } else {
                // a chalk menu board in an oak frame: RECOMMENDED in pink chalk, LEVEL 12 in white
                x.beginPath(); x.roundRect(lw * 0.3, lw * 0.3, w - lw * 0.6, CH - lw * 0.6, CH * 0.14);
                const fg = x.createLinearGradient(0, 0, 0, CH); fg.addColorStop(0, '#e8b068'); fg.addColorStop(1, '#c0803e'); x.fillStyle = fg; x.fill(); x.lineWidth = Math.max(2, lw * 0.4); x.strokeStyle = COCOA; x.stroke();
                x.beginPath(); x.roundRect(lw * 1.6, lw * 1.6, w - lw * 3.2, CH - lw * 3.2, CH * 0.06);
                const bg = x.createLinearGradient(0, 0, 0, CH); bg.addColorStop(0, '#3e5a52'); bg.addColorStop(1, '#2e463f'); x.fillStyle = bg; x.fill();
                const small = L[0] ? L[0].t : '', big2 = L[1] ? L[1].t : '';
                const ci = w * 0.5, chalk = (t, y, col2) => { x.fillStyle = col2; x.fillText(t, ci, y); x.globalAlpha = 0.35; x.fillText(t, ci + 0.8, y + 0.6); x.globalAlpha = 1; };
                if (small) { fitFont(x, small, inner, CH * 0.24, 700, 'Fredoka, "Arial Rounded MT Bold", sans-serif', 0.2); chalk(small, CH * 0.29, '#ffc0da'); }
                if (big2) { fitFont(x, big2, inner, CH * 0.44, 400, FONT, 0.2); chalk(big2, CH * 0.67, '#fff6e0'); }
            }
            x.restore();
        });
        const tex = texFrom(cv), pos = [], uv = [], idx = [];
        for (const [c, qx, qy, qz, w, h, back] of this.q) {
            const [px, py, cw] = at[c], u0 = px / AW, u1 = (px + cw) / AW, v1 = 1 - py / AH, v0 = 1 - (py + CH) / AH, b = pos.length / 3, sx = back ? -1 : 1;
            pos.push(qx - sx * w / 2, qy - h / 2, qz, qx + sx * w / 2, qy - h / 2, qz, qx + sx * w / 2, qy + h / 2, qz, qx - sx * w / 2, qy + h / 2, qz);
            uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
            idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        g.computeBoundingSphere();
        // (a painted board, lit by the room: a touch under full white)
        const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xf6f2f8 }));
        mesh.frustumCulled = false;
        parent.add(mesh);
        this.mesh = mesh; this.tex = tex;
        return mesh;
    }
    dispose() { if (!this.mesh) return; this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); }
}
// a golden trophy over a steel plinth (the x2 WINS pad's): a cup on a stem, two handles, a gem on its front, a star over it
export function trophy(P, x, z, ctx, y0) {
    const { Wd, st, low } = ctx, G = 0xffc21e, G2 = 0xffe27a, y = (y0 || 0) + 3.0, k = 1.45, cy = (v) => y + 0.24 + (v - 0.24) * k;
    pylon(P, x, z, 3.0, 1.5, st.metal, st.stripeB, y0 || 0);
    P.box(x, y + 0.12, z, 3.3, 0.24, 3.3, st.cap, { soft: !low });
    P.box(x, cy(0.45), z, 1.8 * k, 0.42 * k, 1.8 * k, st.dark, { soft: !low });
    P.box(x, cy(0.82), z, 1.2 * k, 0.32 * k, 1.2 * k, G);
    P.box(x, cy(1.3), z, 0.46 * k, 0.9 * k, 0.46 * k, G2);
    stack(P, x, z, [[0.42 * k, cy(1.72), G], [1.0 * k, cy(2.2), G], [1.28 * k, cy(3.2), G2], [1.42 * k, cy(3.5), 0xfff2a0]], low ? 6 : 8, () => 0.5, 1, 0);
    for (const sx of [-1, 1]) {
        P.box(x + sx * 1.62 * k, cy(2.7), z, 0.3 * k, 1.2 * k, 0.32 * k, G);
        for (const hy of [2.2, 3.2]) P.box(x + sx * 1.38 * k, cy(hy), z, 0.6 * k, 0.26 * k, 0.32 * k, G);
    }
    P.box(x, cy(2.55), z + 1.15 * k, 0.62 * k, 0.62 * k, 0.16, Wd.banner, { glow: 1, rz: Math.PI / 4 });
    P.box(x, cy(3.62), z, 0.9 * k, 0.12, 0.9 * k, 0xfff6c0, { glow: 1 });
    P.box(x, cy(4.5), z, 0.85 * k, 0.85 * k, 0.24, G2, { glow: 2, rz: Math.PI / 4 }); P.box(x, cy(4.5), z, 0.24, 0.85 * k, 0.85 * k, G2, { glow: 2, rx: Math.PI / 4 });
}
// the FREE GIFT takeaway bag by the spawn (front facing ry): a pastel paper bag with white stripes, a crinkled folded top with light
// pouring out of it, two rope handles, a big bow in the world's accent colour on its front
export function giftCrate(P, x, z, ry, low, Wd) {
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry), at = (f, r, y) => [x + fx * f + rx * r, y, z + fz * f + rz * r];
    const k = 1.35, W2 = 3.0 * k, D2 = 2.0 * k, H2 = 3.2 * k, body = mixC(Wd.banner, 0xffffff, 0.5), band = 0xfff8f0, rib = Wd.banner, bx = (p, sx, sy, sz, c, o) => P.box(p[0], p[1], p[2], sx, sy, sz, c, { ry, ...(o || {}) });
    bx(at(0, 0, H2 / 2), W2, H2, D2, body, { soft: !low });
    for (const r of [-1.0, 0, 1.0]) for (const s of [-1, 1]) bx(at(s * (D2 / 2 + 0.01), r * k, H2 / 2), 0.4 * k, H2 - 0.2, 0.06, band);
    bx(at(0, 0, 0.14 * k), W2 + 0.06, 0.28 * k, D2 + 0.06, band);
    bx(at(0, 0, H2 + 0.25), W2 - 0.2, 0.5, D2 - 0.2, shade(body, 1.04), { soft: !low });
    for (const s of [-1, 1]) bx(at(s * 0.3, 0, H2 + 0.9), W2 * 0.4, 1.0, 0.14, shade(body, 0.96), { rx: s * 0.35 });
    bx(at(0, 0, H2 + 0.55), W2 - 0.9, 0.14, D2 - 0.9, 0xfff2a0, { glow: 1 });
    for (const s of [-1, 1]) { bx(at(s * 0.45, 0, H2 + 1.55), 0.12, 2.2, 0.12, 0xe8b868, { rz: s * 0.3 }); }
    bx(at(0, 0, H2 + 2.55), 1.4, 0.14, 0.14, 0xe8b868);
    const by = H2 * 0.62, bf = D2 / 2 + 0.1;
    for (const s of [-1, 1]) {
        bx(at(bf + 0.05, s * 0.7 * k, by), 0.95 * k, 0.55 * k, 0.16, rib, { rz: s * 0.5 });
        bx(at(bf + 0.02, s * 0.28 * k, by - 0.9), 0.3 * k, 1.1 * k, 0.12, shade(rib, 0.9), { rz: s * 0.28 });
    }
    bx(at(bf + 0.1, 0, by), 0.4 * k, 0.4 * k, 0.2, shade(rib, 1.1));
}
// each world's daylight (the colour baked into every room, how much of it, how much the corners darken)
const AMB = {
    hazard: { amb: 0xffe6cc, k: 0.52, occ: 0.45 },
    cryo: { amb: 0xf0ffd8, k: 0.46, occ: 0.5 },
    biolab: { amb: 0xfff0c0, k: 0.55, occ: 0.45 },
    void: { amb: 0x6a5cd0, k: 0.5, occ: 0.65 },
};
// the Tea House's keycap carpet is clear of what stands on it (lobby.js)
export function buildHub(wi, opts) {
    const Wd = lookOf(wi), st = styleOf(Wd), R = rng(wi * 97 + 11), low = !!opts.low, id = Wd.id, tileHex = mixC(Wd.trim, 0xffffff, 0.2);
    builtLow = low;
    const Tw = hubFor(wi), fkw = CF.keywayOf(wi, -1);
    setKeyLegend(fkw.legend, fkw.glow, Wd.rgb, Wd.glow);
    const group = new T.Group(), signs = low ? new Signs(6, 352, 120) : new Signs(6, 448, 152), D = decalQuads(), E = energyQuads();
    const AM = AMB[id] || AMB.hazard, domes = [], hubKeys = [], candles = [], shadows = new Shadows();
    const bake = new LightBake({ zMin: northEnd - 16, zMax: W.plaza.z0 + 8, doors: Array.from({ length: WALLS_N + 1 }, (_, k) => wallZ(k)), doorHW: W.doorHW, doorH: GATE.under, low, amb: AM.amb, ambK: AM.k, occ: AM.occ });
    // what the props are made of (their grain: TKit)
    const types = new Map([[st.metal, 3], [st.dark, 3], [st.steel, 3], [st.rock, 2], [st.rock2, 2], [st.wood, 4], [st.wood2, 4], [st.cap, 5], [st.cloth, 6], [st.cloth2, 6]]);
    const pk = () => new TKit({ glow: true }, types);
    // the wall decor (decor.js): a kit for each stretch, culled with it
    const dec = new Decor({ low, tint: mixC(0xffffff, Wd.glow, 0.08), flavor: id });
    // a kit set per stretch (the Tea House, then each hall): plaster (C), props (Q), timber (W), tiles (T), the floor (F), decor (X);
    // each is drawn only while the camera is in it or next to it (geo.js stageWindow)
    const PL = new Plaques(low, '#' + new T.Color(Wd.glow).getHexString());
    const ctx = { Wd, st, R, low, bake, candles, shadows, dec, PL, lampCol: st.lamp, k: 0, wi };
    const stretches = [];
    const kits = (far) => { const S = { C: new Kit(), Q: pk(), W: new Kit(), T: new Kit(), F: new Kit(), X: dec.kit(far), i: stretches.length }; for (const K of [S.C, S.Q, S.W, S.T, S.F, S.X]) K.stage = S.i; stretches.push(S); return S; };
    const boardTexs = {}, boardMeshes = [];
    for (const bd of boards) boardTexs[bd.id] = boardTex();
    // ----- the Tea House (lobby.js) -----
    const lobby = kits(430);
    ctx.R2 = rng(wi * 31 + 9);
    const foyer = buildFoyer({ wi, Wd, st, R, low, opts, signs, D, E, S: lobby, ctx, group, hubKeys, boardTexs, drawBoard });
    for (const bd of boards) {
        drawBoard(boardTexs[bd.id], bd.id, [], Wd);
        const g = new T.PlaneGeometry(BOARD.w, BOARD.h);
        g.translate(bd.x, BOARD.y, bd.z + 0.66);
        const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: boardTexs[bd.id].t, toneMapped: false, color: 0xf6f2f8 }));
        m.frustumCulled = false; m.matrixAutoUpdate = false; m.updateMatrix();
        group.add(m); boardMeshes.push(m);
    }
    // ----- the halls: one a stage, flat -----
    const hw = W.halfW, pads = [];
    for (let k = 0; k < WALLS_N; k++) {
        const S = kits(low ? 300 : 360), { C, Q, W: Wk, F, T: Tk } = S, plan = stagePlan(wi, k), list = plan.list, kw = CF.keywayOf(wi, k);
        const zs = wallZ(k), zn = wallZ(k + 1), ze = zn, zFar = k === WALLS_N - 1 ? northEnd - 6 : zn, zTop = k === 0 ? W.plaza.z0 : zs, pad = togoPad(k);
        Object.assign(ctx, { k, kw, R2: rng(wi * 977 + k * 131 + 5) });
        // the walls' coverings: the cream cafe doorways lie in the walls at zs (and at the finish)
        const skip = (z) => Math.abs(z - zs) < 9 || Math.abs(z - ze) < 9 || list.some((o) => o.kind === 'cross' && Math.abs(z - o.z) < 8);
        roomShell(S, zFar, zTop, ctx, { skip });
        const kwCss = '#' + new T.Color(kw.keys[1]).getHexString();
        const rl = CF.recLevel(wi, k);
        doorWall(S, zs, ctx, PL.cell('s' + (k + 1), [{ t: 'STAGE ' + (k + 1) }, { t: CF.stageName(wi, k) }], true, 0, { skulls: CF.stageSkulls(k), col: kwCss }), PL.cell('r' + rl, [{ t: 'RECOMMENDED' }, { t: 'LEVEL ' + rl }], true, 1));
        if (k === WALLS_N - 1) doorWall(S, ze, ctx, PL.cell('fin', [{ t: 'YOU DID IT!' }, { t: 'through the last door' }], true, 0, { skulls: 5, col: kwCss }), PL.cell('r-' + wi, [{ t: 'NEXT' }, { t: 'WORLD' }], true, 1));
        // the floor: the keyboard's plate, dark and deep under the keys, and slabs of lab tile at the runners' height wherever there are no
        // keys: the hall's edges, round its doors, the pad's space, what's in it
        const plateC = id === 'void' ? 0x1a1244 : mixC(shade(kw.keys[2], 0.5), 0x5a3a3a, 0.4), slabC = mixC(mixC(Wd.floor, kw.keys[1], 0.16), 0xffffff, 0.1);
        F.quad([-hw - 0.5, -1.15, zTop], [hw + 0.5, -1.15, zTop], [hw + 0.5, -1.15, zFar], [-hw - 0.5, -1.15, zFar], plateC, { uv: [-hw / 8, zTop / 8, hw / 8, zFar / 8] });
        const slabs = [];
        const slab = (x0, x1, z0, z1) => { x0 = Math.max(-hw - 0.5, x0); x1 = Math.min(hw + 0.5, x1); z0 = Math.max(zFar, z0); z1 = Math.min(zTop, z1); if (x1 - x0 > 0.05 && z1 - z0 > 0.05) slabs.push([x0, x1, z0, z1]); };
        for (const sx of [-1, 1]) slab(sx < 0 ? -hw - 0.5 : hw - 2.4, sx < 0 ? -hw + 2.4 : hw + 0.5, zFar, zTop);
        slab(-hw + 2.4, hw - 2.4, zs - 7, zTop); slab(-hw + 2.4, hw - 2.4, zn, zn + 7);
        if (k === WALLS_N - 1) slab(-hw + 2.4, hw - 2.4, zFar, zn + 7);
        // (the pad's own space, kept clear of keys, a chevron's, a row's band, Slurpzilla's vent)
        slab(pad.x - pad.r - 2.2, pad.x + pad.r + 2.2, pad.z - pad.r - 2.2, pad.z + pad.r + 2.2);
        const nextChase = k + 1 < WALLS_N ? stagePlan(wi, k + 1).list.find((o) => o.kind === 'chaser') : null;
        const vent = (o, z) => ({ cz: z, hw: 6.2, hd: 3.4, o });
        const vents = [];
        for (const o of list) {
            if (o.kind === 'boost') slab(o.x - o.hw - 1.6, o.x + o.hw + 1.6, o.z - o.hd - 1.6, o.z + o.hd + 1.6);
            else if (o.kind === 'cross') slab(-hw + 2.4, hw - 2.4, o.z - CROSS_R - 2.4, o.z + CROSS_R + 2.4);
            else if (o.kind === 'chaser') vents.push(vent(o, o.z0 + 4));
        }
        if (nextChase) vents.push(vent(nextChase, nextChase.z0 + 4));
        for (const v of vents) slab(-v.hw - 1, v.hw + 1, v.cz - v.hd - 1.2, v.cz + v.hd + 1.2);
        // the slabs as one layer: along z, each strip between two of their edges gets the union of the slabs crossing it, so no two slabs
        // ever lie over each other
        {
            const zsS = [...new Set(slabs.flatMap((r) => [r[2], r[3]]))].sort((a, b) => a - b), lay = (c, a, b) => C.box((c[0] + c[1]) / 2, -0.585, (a + b) / 2, c[1] - c[0], 1.17, b - a, slabC, { tile: 8 });
            let run = null, runA = 0;
            const flush = (b) => { if (run) for (const c of run) lay(c, runA, b); };
            for (let i = 0; i + 1 < zsS.length; i++) {
                const a = zsS[i], b = zsS[i + 1], m = (a + b) / 2;
                if (b - a < 0.01) continue;
                const xs = slabs.filter((r) => r[2] <= m && r[3] >= m).map((r) => [r[0], r[1]]).sort((p, q) => p[0] - q[0]), cover = [];
                for (const [x0, x1] of xs) { const c = cover[cover.length - 1]; if (c && x0 <= c[1] + 0.01) c[1] = Math.max(c[1], x1); else cover.push([x0, x1]); }
                const same = run && run.length === cover.length && run.every((c, j) => Math.abs(c[0] - cover[j][0]) < 0.01 && Math.abs(c[1] - cover[j][1]) < 0.01);
                if (same) continue;
                flush(a); run = cover.length ? cover : null; runA = a;
            }
            if (zsS.length) flush(zsS[zsS.length - 1]);
        }
        // the TO GO pad at this stage's end (togo.js)
        pads.push(addTogoPad({ Q, D, E, signs, st, Wd, low, shadows, bake, candles }, wi, k));
        // what's in the way: its art (the pearls and Slurpzilla themselves are hazards.js's)
        for (const o of list) {
            if (o.kind === 'boost') decal(D, 1, o.x, 0.09, o.z, o.hw, o.hd, mixC(kw.keys[1], 0x000000, 0.55), mixC(Wd.glow, 0xffffff, 0.35), 1, 0);
            else if (o.kind === 'cross') {
                // a row's track: stripes of the world's colours along both edges of its band, and on each wall the round hatch the pearl rolls out of
                for (const sz of [-1, 1]) stripeFlat(D, 0, 0.12, o.z + sz * (CROSS_R + 1.2), hw - 2.6, 0.4, st.stripeA, st.stripeB);
                for (const sx of [-1, 1]) {
                    const x = sx * (XIN - 0.5);
                    Q.box(x, 3.4, o.z, 0.9, 6.8, 7.2, st.dark);
                    Q.box(x - sx * 0.4, 3.4, o.z, 0.5, 5.2, 5.6, 0x3a2018);
                    Q.box(x - sx * 0.55, 7.4, o.z, 0.5, 0.8, 8.4, st.cloth);
                    Q.box(x - sx * 0.6, 7.9, o.z, 0.5, 0.6, 1.2, st.flame, { glow: 1 });
                }
            }
        }
        for (const v of vents) {
            // where Slurpzilla bursts out: a floor vent just behind the door, its grille torn open, stripes round it
            Q.box(0, 0.05, v.cz, v.hw * 2, 0.1, v.hd * 2, mixC(st.dark, 0xffffff, 0.1));
            for (let i = 0; i < 6; i++) Q.box(-v.hw * 0.84 + i * v.hw * 0.336, 0.12, v.cz, 0.3, 0.12, v.hd * 1.8, st.metal, i === 2 || i === 3 ? { rz: 0.5 * (i === 2 ? -1 : 1), rx: 0.25 } : undefined);
            for (const sz of [-1, 1]) stripeFlat(D, 0, 0.1, v.cz + sz * (v.hd + 0.6), v.hw, 0.4, st.stripeA, st.stripeB);
        }
        // the keys: keyboard rows across the whole hall, clear of what's in the way and the doors
        keyRows(domes, kw.keys, R, low, -hw + 2.4, hw - 2.4, zFar + (k === WALLS_N - 1 ? 8 : 6), zs - 7, (x, z) => {
            if (z > zn && z < zn + 7) return true;
            if (Math.abs(x - pad.x) < pad.r + 3.4 && Math.abs(z - pad.z) < pad.r + 3.4) return true;
            for (const o of list) {
                if (o.kind === 'boost') { if (Math.abs(x - o.x) < o.hw + 1.6 && Math.abs(z - o.z) < o.hd + 1.6) return true; }
                else if (o.kind === 'cross') { if (Math.abs(z - o.z) < CROSS_R + 2.4) return true; }
            }
            for (const v of vents) if (Math.abs(x) < v.hw + 1 && Math.abs(z - v.cz) < v.hd + 1.2) return true;
            return false;
        }, { lg: kw.legend, gl: kw.glow });
        for (const d of domes) if (d.y === undefined) d.y = KEY_TOP;
    }
    // the far end: the last room's end wall, and standing before it the exit gate (cream towers, a lantern on each): through it the next world
    {
        const S = stretches[stretches.length - 1], { C: C9, Q: P9, W: W9 } = S, z = endPortal.z, nextW = WORLDS[wi + 1], ze = northEnd - 6, X = XIN, H = ROOM.h;
        const plank9 = mixC(st.wood, Wd.wall2, 0.3);
        W9.faceTo([-X, -2, ze], [X, -2, ze], [X, 4.8, ze], [-X, 4.8, ze], [0, 0, 1], plank9, { uv: [-X / 4, 0, X / 4, 1.7] });
        C9.faceTo([-X, 4.8, ze], [X, 4.8, ze], [X, H, ze], [-X, H, ze], [0, 0, 1], Wd.wall, { uv: [-X / 8, 4.8 / 8, X / 8, H / 8] });
        W9.box(0, 4.6, ze + 0.3, X * 2, 0.8, 0.6, mixC(shade(st.wood, 0.85), Wd.keys[1], 0.3), { tile: 4 });
        for (const sx of [-1, 1]) {
            C9.box(sx * 11.6, 11.5, z, 4.2, 23, 4.2, mixC(Wd.trim, 0xffffff, 0.5), { tile: 8 });
            P9.box(sx * 11.6, 1, z, 5.2, 2, 5.2, st.cap);
            for (const y of [7, 15]) P9.box(sx * 11.6, y, z, 4.4, 1.0, 4.4, Wd.banner);
            P9.box(sx * 11.6, 23.6, z, 2.4, 1.2, 2.4, st.cap, { soft: !low }); P9.box(sx * 11.6, 25, z, 1.4, 1.4, 1.4, st.flame, { glow: 1 }); candles.push([sx * 11.6, 25, z, 2.4, st.flame]);
        }
        C9.box(0, 23, z, 28, 3.4, 4.2, mixC(Wd.trim, 0xffffff, 0.5), { tile: 8 });
        P9.box(0, 24.95, z, 28.6, 0.5, 4.8, st.cap, { soft: true });
        P9.box(0, 21.6, z + 2.14, 20, 0.6, 0.1, Wd.banner);
        portalDecal(D, 0, 0.2, z, 19, 21.4, nextW ? nextW.hazard : Wd.hazard, nextW ? mixC(nextW.hazard2, 0xffffff, 0.35) : 0xfff0d8, 0);
        bake.light(0, 11, z + 4, Wd.glow, 28, 0.6);
        signs.add([big(nextW ? 'ON TO ' + nextW.name.toUpperCase() + '!' : 'ALL WORLDS CLEARED!', GOLD, 92, '#4a2a3a')], 20, new V3(0, 29.2, z + 2.6), false, 160);
    }
    // ----- the Worlds portal's second sign: what's behind it (the next world: LOCKED until this one's last door is passed; setProgress keeps
    // it up to date) -----
    const nextSector = WORLDS[wi + 1] || null;
    const vaultLines = (open, need) => (nextSector
        ? [{ t: nextSector.name.toUpperCase(), c: '#bff6ff', s: '#2a4a5a', px: 56 }, open ? { t: 'OPEN! Step in', c: '#b8ff9a', s: '#2a4a2a', px: 44 } : { t: 'LOCKED: ' + need, c: '#ffc0b0', s: '#5a2a2a', px: 40 }]
        : [{ t: 'EVERY WORLD IS OPEN', c: '#bff6ff', s: '#2a4a5a', px: 48 }]);
    const wp = boothAt(worldsPortal, 0, 4.5);
    const worldSign = signs.add(vaultLines(false, 'pass Stage ' + WALLS_N), 11.5, new V3(wp.x, 24.2, wp.z), false, 70);
    // ----- build it -----
    // the light, baked: the lamps' own pools, the lights of the decor; then packed for the materials
    for (const g of dec.glows) bake.light(g[0], g[1], g[2], g[3], g[4], g[5]);
    for (const c of dec.flames) candles.push([c[0], c[1], c[2], c[3], st.flame]);
    bake.commit();
    const decalMat = decalMaterial(Wd, low), decalGeo = D.geometry(), decals = new T.Mesh(decalGeo, decalMat);
    decals.frustumCulled = false; decals.renderOrder = 1;
    group.add(decals);
    const energyMat = energyMaterial(), energyG = E.geometry(), energy = new T.Mesh(energyG, energyMat);
    energy.frustumCulled = false; energy.renderOrder = 3;
    group.add(energy);
    const courseKeys = buildJelly(group, domes, { low, course: true }), squareKeys = buildJelly(group, hubKeys, { low, course: true, chunkX: 36, near: low ? 30 : 56, far: low ? 200 : 300 });
    const jelly = {
        meshes: [...courseKeys.meshes, ...squareKeys.meshes], count: courseKeys.count + squareKeys.count,
        update(c, force) { courseKeys.update(c, force); squareKeys.update(c, force); },
        keysAt(x, z, r, fn) { courseKeys.keysAt(x, z, r, fn); squareKeys.keysAt(x, z, r, fn); },
        keyTopAt(x, z, r) { const a = courseKeys.keyTopAt(x, z, r), b = squareKeys.keyTopAt(x, z, r); return a === null ? b : b === null ? a : Math.max(a, b); },
        showAll() { courseKeys.showAll(); squareKeys.showAll(); },
        dispose() { courseKeys.dispose(); squareKeys.dispose(); },
    };
    // (the pearls and Slurpzilla)
    const hazards = buildHazards(group, wi, low);
    buildBlobs(group, () => Math.random());
    const mats = { C: hullMaterial(low), Q: propMaterial(low), W: woodMaterial(low), T: tileMaterial(low, tileHex), F: floorMaterial(low) };
    const batches = {};
    for (const key of ['C', 'Q', 'W', 'T', 'F']) {
        const mesh = batchKits(stretches.map((S) => S[key]), mats[key], false);
        if (mesh) { mesh.castShadow = false; if (key === 'F') mesh.renderOrder = 0.5; group.add(mesh); batches[key] = mesh; }
    }
    const air = [shadows.build(low, id === 'void' ? 0x0a0630 : 0x7a4a52, id === 'void' ? 0.8 : 0.7), buildFlames(candles, low), buildMotes(low)].filter(Boolean);
    for (const m of air) group.add(m);
    retune(Wd);
    dec.build(group);
    signs.build(group);
    PL.build(group);
    // nothing here moves as a whole: its matrices are worked out once, not every frame
    group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    group.updateMatrixWorld(true);
    scene.add(group);
    setIndoors(group, new T.Box3(new T.Vector3(W.plaza.x0, -30, northEnd - 8), new T.Vector3(W.plaza.x1, ROOM.h + 2, W.plaza.z1)));
    // ----- prompts: Pip's cart (the Trails bay, the Toppings bay), the Rebirth Blender, the Worlds portal, a treadmill with a price, the x2
    // WINS pad, the FREE GIFT bag -----
    const PR = [];
    const at = (p) => new V3(p.x, 0, p.z);
    PR.push({ pos: at(trailsSpot), r: 5.6, label: () => 'Trails', act: () => opts.trails && opts.trails(), zone: 'world' });
    PR.push({ pos: at(toppingSpot), r: 5.6, label: () => "Pip's Toppings", act: () => opts.shop && opts.shop(), zone: 'world' });
    PR.push({ pos: at(blenderSpot), r: blender.r, label: () => 'Rebirth Blender', act: () => opts.rebirth && opts.rebirth(), zone: 'world' });
    PR.push({ pos: at(boothAt(worldsPortal, 0, 0)), r: worldsPortal.r, label: () => 'Worlds', act: () => opts.worlds && opts.worlds(), zone: 'world' });
    for (const v of foyer.postSigns) { const s = postSpot(v.i); if (POSTS[v.i].gems) PR.push({ pos: new V3(s.x, 0, s.z), r: POST_R + 1, label: () => 'Open the ' + POSTS[v.i].name, act: () => opts.post && opts.post(v.i), zone: 'world', on: () => !v.open }); }
    PR.push({ pos: new V3(w2Spot.x, 0, w2Spot.z), r: w2Spot.r, label: () => 'x2 Wins', act: () => opts.w2 && opts.w2(), zone: 'world' });
    PR.push({ pos: new V3(giftSpot.x, 0, giftSpot.z), r: 4.5, label: () => 'Free Gifts', act: () => opts.gift && opts.gift(), zone: 'world' });
    prompts.length = 0; prompts.push(...PR);
    // ----- what changes -----
    const dOn = decalGeo.attributes.aOn;
    const setOn = (attr, from, n, v) => { for (let i = 0; i < n; i++) attr.setX(from + i, v); attr.addUpdateRange(from, n); attr.needsUpdate = true; };
    // a treadmill's sign: its speed, and (shut) what it wants, in red under it
    const postLines = (v, want) => { const c = POSTS[v.i]; return want ? [big(v.label, v.i < 7 ? LIME : PINK, 76, '#3a4a2a', 'bolt'), { t: want, c: '#ffc0b0', s: '#5a2a2a', px: 40 }, { t: c.name, c: '#ffffff', s: '#4a2a3a', px: 32 }] : [big(v.label, v.i < 7 ? LIME : PINK, 76, '#3a4a2a', 'bolt'), { t: c.name, c: '#ffffff', s: '#4a2a3a', px: 36 }]; };
    let stageSeen = -9;
    const view = {
        T: Tw, w: wi, group, signs, plaques: PL, jelly, hazards, pads,
        // (QA: every sign's words, place and size, for tests/signs-check.mjs)
        // (a floating sign turns to the camera; a board or a door's plate is a quad that faces +z (face 1) or -z (face -1))
        signList: () => [
            ...signs.list.map((s) => ({ kind: 'sign', t: s.lines.map((l) => l.t).join(' / '), x: +s.pos.x.toFixed(1), y: +s.pos.y.toFixed(1), z: +s.pos.z.toFixed(1), w: s.worldW, h: +(s.worldW * s.h / signs.CW).toFixed(2), far: s.far, near: s.near, bob: s.bob, on: s.on })),
            ...boards.map((bd) => ({ kind: 'board', t: 'BOARD ' + bd.id, x: bd.x, y: BOARD.y, z: +(bd.z + 0.66).toFixed(2), w: BOARD.w, h: BOARD.h, face: 1, far: 0, bob: 0, on: true })),
            ...PL.q.map(([c, x, y, z, w, h, back]) => ({ kind: 'plate', t: PL.cells[c].lines.map((l) => l.t).join(' / '), x, y, z, w, h, face: back ? -1 : 1, far: 0, bob: 0, on: true })),
        ],
        // the boards: wins, speed, playtime, the highest stage (boards[i]'s id is the key)
        setBoards(m) { for (const bd of boards) drawBoard(boardTexs[bd.id], bd.id, m[bd.id], Wd); },
        // what you've got: which treadmills are open (a shut one's belt stands still, its lights red, its sign saying what opens it)
        setProgress(p, postOpenFn) {
            // the Worlds portal's sign: the next world open yet?
            if (nextSector) {
                const cleared = ((p.bests && p.bests[wi]) || 0) >= WALLS_N, reb = CF.worldReb(wi + 1), short = reb - (p.rebirths || 0);
                signs.set(worldSign, vaultLines(!!CF.worldOpen(p, wi + 1), !cleared ? 'pass Stage ' + WALLS_N : short > 0 ? short + ' more rebirth' + (short > 1 ? 's' : '') : ''));
            }
            for (const v of foyer.postSigns) {
                const open = !!postOpenFn(p, v.i), want = open ? '' : CF.postWant(p, v.i);
                if (want !== v.want) { v.want = want; signs.set(v.name, postLines(v, want)); }
                if (open === v.open) continue;
                v.open = open;
                setOn(dOn, v.bIdx, 4, open ? 1 : 0); setOn(dOn, v.sIdx, 4, open ? 1 : 0);
            }
        },
        // every frame: the pearls and Slurpzilla near the camera move (the rest stay as they are); only the stretch you're in and its
        // neighbours are drawn
        update(t, camX, camZ, lt) {
            const s = SW.stageAt(camZ) + 1;
            if (s !== stageSeen) { stageSeen = s; stageWindow(s); hazards.window(s - 1); }
            hazards.update(t, lt ?? t, camZ);
        },
        dispose() {
            releaseBlobs(group);
            signs.dispose();
            PL.dispose();
            dec.dispose();
            jelly.dispose();
            hazards.dispose();
            decalGeo.dispose(); decalMat.dispose();
            energyG.dispose(); energyMat.dispose();
            for (const m of Object.values(batches)) (m.isBatchedMesh ? m.dispose() : m.geometry.dispose());
            for (const m of air) { m.geometry.dispose(); m.material.dispose(); }
            for (const m of boardMeshes) { m.geometry.dispose(); m.material.dispose(); }
            for (const bt of Object.values(boardTexs)) bt.t.dispose();
            foyer.dispose && foyer.dispose();
            stageWindow(-1);
            scene.remove(group);
            leaveIndoors(group);
        },
    };
    return view;
}
