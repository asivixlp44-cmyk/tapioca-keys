// The tea house's light, baked: the soft daylight that fills every room (its colour is the world's: warm peach, fresh green, golden
// noon, or the Starlight Tea House's indigo dusk), every lamp's warm pool, the sunlight slanting in through the windows and the faint
// shade that gathers in the corners, worked out once when a world is built into a small volume (the
// course: along z, across x, up from its floor; the Tea House its own) packed into one texture. The halls' materials read it per pixel
// (one or two texture reads, no lights, nothing per frame on the CPU) and soften their junctions (wall to floor, wall to ceiling,
// corners) by a few sums in the shader. The floors are flat.
//   const bake = new LightBake({ zMin, zMax, doors, doorHW, doorH, low, amb (the daylight's colour), ambK, occ })
//   bake.light(x, y, z, colour, radius, strength)   a warm (or neon pink, or cyan) pool; y: the world's height
//   bake.window(x, y, z, nx)                          sunlight (or moonlight) through a window on a wall facing nx
//   bake.shade(x, y, z, r, k)                         a spot of extra shade (under a roof, behind a booth)
//   bake.commit()                                     pack it and hand it to every material
//   litMaterial(m, { base, gain, self, key, vertex, low, flat, noShadow })
//                                                     a Lambert material reads it (base: how much of the room's plain light it keeps)
import { T, renderer, SELF_LIT_GLSL } from './engine.js';
import { CU } from './clock.js';
import { W as WORLD, ROOM } from '../../shared/world.js';

const XIN = WORLD.halfW + 0.5, PL = WORLD.plaza, LH = ROOM.lobbyH, H = ROOM.h;
// the two volumes: [a: the long axis, y, b: the other] from, to, cells (the course's a is z, the Tea House's is x)
const CB = { b0: -27.5, b1: 27.5, nb: 18, y0: -4, y1: H + 2, ny: 14 };
const FB = { a0: PL.x0 - 2, a1: PL.x1 + 2, na: 72, b0: 39, b1: PL.z1 + 3, nb: 33, y0: -3, y1: LH + 3, ny: 16 };

const dummy3 = () => { const t = new T.Data3DTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, 1); t.format = T.RGBAFormat; t.needsUpdate = true; return t; };
const black = dummy3();
export const lightU = {
    // the course's volume (its u along z, v across x, w up from its floor) and the Tea House's (x, z, up): 3D textures, rgb the light
    // (half), a the open air; each read at ((place - uLF?o) * uLF?i)
    uLFC3: { value: black }, uLFF3: { value: black },
    uLFCo: { value: new T.Vector3() }, uLFCi: { value: new T.Vector3(1, 1, 1) },
    uLFFo: { value: new T.Vector3() }, uLFFi: { value: new T.Vector3(1, 1, 1) },
    uLFNow: CU.uNow,
    // (how dark the junctions go: 0 off)
    uLFOcc: { value: 1 },
};
// for what stands outside the halls (the baked light is no use there): the same dim light everywhere, no dark junctions
const even = (() => { const t = new T.Data3DTexture(new Uint8Array([84, 78, 74, 255]), 1, 1, 1); t.format = T.RGBAFormat; t.needsUpdate = true; return t; })();
export const flatU = {
    uLFC3: { value: even }, uLFF3: { value: even },
    uLFCo: { value: new T.Vector3() }, uLFCi: { value: new T.Vector3(1, 1, 1) },
    uLFFo: { value: new T.Vector3() }, uLFFi: { value: new T.Vector3(1, 1, 1) },
    uLFNow: CU.uNow,
    uLFOcc: { value: 0 },
};

// ----- baking -----
export class LightBake {
    constructor(o) {
        this.low = !!o.low;
        const gl = renderer.getContext(), max3 = Math.min(2048, gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) || 256);
        const zMin = o.zMin, zMax = o.zMax, len = zMax - zMin;
        const da = Math.max(this.low ? 3.4 : 2.7, len / (max3 - 4)), na = Math.max(2, Math.ceil(len / da));
        this.C = vol(zMin, zMin + na * da, na, CB.y0, CB.y1, CB.ny, CB.b0, CB.b1, CB.nb);
        this.F = vol(FB.a0, FB.a1, FB.na, FB.y0, FB.y1, FB.ny, FB.b0, FB.b1, FB.nb);
        this.doors = o.doors || []; this.doorHW = o.doorHW ?? 12.5; this.doorH = o.doorH ?? 19.4;
        this.zMin = zMin; this.zMax = zMax;
        // the daylight in every cell (colour x strength), and how much the corners and junctions darken
        const ac = tc.set(o.amb ?? 0xffe8d0);
        this.amb = [ac.r * (o.ambK ?? 0.5), ac.g * (o.ambK ?? 0.5), ac.b * (o.ambK ?? 0.5)];
        this.occ = o.occ ?? 0.45;
    }
    // is the straight way from a light at lz to a cell at (x, h, z) cut by one of the door walls between the halls?
    cut(doors, lz, x, h, z) {
        for (let i = 0; i < doors.length; i++) { const d = doors[i]; if ((z - d) * (lz - d) < 0 && (Math.abs(x) > this.doorHW || h > this.doorH)) return true; }
        return false;
    }
    light(x, y, z, colour, radius0, strength0) {
        // (Low hangs fewer sconces and trinkets: those it has reach a little further, so its halls aren't gloomier)
        const radius = radius0 * (this.low ? 1.12 : 1), strength = strength0 * (this.low ? 1.3 : 1);
        const c = tc.set(colour), cr = c.r * strength, cg = c.g * strength, cb = c.b * strength;
        // the course's volume when it reaches it, the Tea House's when it reaches that
        if (z - radius < PL.z0 + 4) {
            const V = this.C, hy = y, doors = this.doors.filter((d) => Math.abs(d - z) < radius);
            splat(V, z, hy, x, radius, (ia, iy, ib, az, ah, ax, f, o) => {
                if (doors.length && this.cut(doors, z, ax, ah, az)) return;
                V.acc[o] += cr * f; V.acc[o + 1] += cg * f; V.acc[o + 2] += cb * f;
            });
        }
        if (z + radius > FB.b0) {
            const V = this.F;
            splat(V, x, y, z, radius, (ia, iy, ib, ax, ah, az, f, o) => { V.acc[o] += cr * f; V.acc[o + 1] += cg * f; V.acc[o + 2] += cb * f; });
        }
    }
    // moonlight through a window on the wall at x (facing nx: +1 or -1 along x, or along z with axis 'z'): a soft cool shaft slanting
    // down into the room, and a little round the window itself
    window(x, y, z, n, o) {
        o = o || {};
        const col = tc.set(o.colour ?? 0xfff0cc), cr = col.r, cg = col.g, cb = col.b, k = o.strength ?? 0.5, reach = o.reach ?? 44, hw = o.hw ?? 4.4, hh = o.hh ?? 5.6;
        const alongZ = o.axis === 'z';
        // the shaft's direction: into the room, and down
        let dx = alongZ ? 0 : n, dz = alongZ ? n : 0.12, dy = -(o.drop ?? 0.82);
        const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const one = (V, cx, cy, cz, course) => {
            // the box round the whole shaft
            const ex = cx + dx * reach, ey = cy + dy * reach, ez = cz + dz * reach, m = Math.max(hw, hh) * 1.4;
            const lo = [Math.min(cx, ex) - m, Math.min(cy, ey) - m, Math.min(cz, ez) - m], hi = [Math.max(cx, ex) + m, Math.max(cy, ey) + m, Math.max(cz, ez) + m];
            const doors = course ? this.doors.filter((d) => d > lo[2] && d < hi[2]) : [];
            box(V, course ? lo[2] : lo[0], course ? hi[2] : hi[0], lo[1], hi[1], course ? lo[0] : lo[2], course ? hi[0] : hi[2], (a, h, b, o2) => {
                const px = course ? b : a, pz = course ? a : b, rx = px - cx, ry = h - cy, rz = pz - cz;
                const t = rx * dx + ry * dy + rz * dz;
                if (t < 0 || t > reach) return;
                const qx = rx - dx * t, qy = ry - dy * t, qz = rz - dz * t;
                // across the window (along the wall) and up it
                const u = alongZ ? qx : qz, w = Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - u * u));
                const s = soft(Math.abs(u) / hw) * soft(w / hh);
                if (s <= 0) return;
                if (doors.length && this.cut(doors, cz, px, h, pz)) return;
                const f = s * Math.pow(1 - t / reach, 1.1) * k * Math.min(1, 0.35 + t / 6);
                V.acc[o2] += cr * f; V.acc[o2 + 1] += cg * f; V.acc[o2 + 2] += cb * f;
            });
        };
        if (z - reach < PL.z0 + 4) one(this.C, x, y, z, true);
        if (z + reach > FB.b0) one(this.F, x, y, z, false);
        this.light(x + (alongZ ? 0 : n * 1.6), y - 1, z + (alongZ ? n * 1.6 : 0), o.colour ?? 0xfff0cc, 11, k * 0.55);
    }
    // extra dark round a point (a roof over a booth, a corner behind a stack of crates): k at its middle, gone at r
    shade(x, y, z, r, k) {
        const apply = (V, a, h, b) => splat(V, a, h, b, r, (ia, iy, ib, aa, ah, ab, f, o) => { V.acc[o + 3] *= 1 - k * Math.min(1, f * 1.5); });
        if (z - r < PL.z0 + 4) apply(this.C, z, y, x);
        if (z + r > FB.b0) apply(this.F, x, y, z);
    }
    commit() {
        const C = this.C, F = this.F;
        // the daylight everywhere (a touch less up under the ceiling), and the shade of the corners and ceilings (gentle: it's a bright room)
        const am = this.amb;
        box(C, C.a0, C.a1, CB.y0, CB.y1, CB.b0, CB.b1, (z, h, x, o) => {
            const up = 1 - 0.22 * sm(18, 34, h);
            C.acc[o] += am[0] * up; C.acc[o + 1] += am[1] * up; C.acc[o + 2] += am[2] * up;
            let ao = 1 - 0.1 * sm(16, 33, h);
            for (let i = 0; i < this.doors.length; i++) {
                const d = Math.abs(z - this.doors[i]);
                if (d < 7) { const wall = Math.abs(x) > this.doorHW - 1 || h > this.doorH - 1.5; if (wall) ao *= 1 - 0.14 * (1 - d / 7); }
            }
            C.acc[o + 3] *= ao;
        });
        box(F, F.a0, F.a1, FB.y0, FB.y1, FB.b0, FB.b1, (x, h, z, o) => {
            const up = 1 - 0.22 * sm(24, LH, h);
            F.acc[o] += am[0] * up; F.acc[o + 1] += am[1] * up; F.acc[o + 2] += am[2] * up;
            F.acc[o + 3] *= 1 - 0.1 * sm(24, LH, h);
        });
        lightU.uLFOcc.value = this.occ;
        // (a volume's cells are laid out as a 3D texture's: a along u, b along v, up along w)
        const tex = (V) => {
            const data = new Uint8Array(V.na * V.nb * V.ny * 4);
            for (let o = 0; o < data.length; o += 4) {
                for (let j = 0; j < 3; j++) { const v = V.acc[o + j] * 127.5; data[o + j] = v > 255 ? 255 : v + 0.5; }
                data[o + 3] = Math.max(0, Math.min(255, V.acc[o + 3] * 255 + 0.5));
            }
            // (the sums are laid out row by row of b within each layer up, which is a 3D texture's own order)
            const t = new T.Data3DTexture(data, V.na, V.nb, V.ny);
            t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 1; t.colorSpace = T.NoColorSpace; t.needsUpdate = true;
            return t;
        };
        const old = [lightU.uLFC3.value, lightU.uLFF3.value];
        lightU.uLFC3.value = tex(C); lightU.uLFF3.value = tex(F);
        lightU.uLFCo.value.set(C.a0, C.b0, C.y0); lightU.uLFCi.value.set(1 / (C.na * C.da), 1 / (C.nb * C.db), 1 / (C.ny * C.dy));
        lightU.uLFFo.value.set(F.a0, F.b0, F.y0); lightU.uLFFi.value.set(1 / (F.na * F.da), 1 / (F.nb * F.db), 1 / (F.ny * F.dy));
        for (const t of old) if (t !== black) t.dispose();
        C.acc = null; F.acc = null;
    }
}
const tc = new T.Color();
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const soft = (v) => (v <= 0.6 ? 1 : v >= 1.35 ? 0 : 1 - sm(0.6, 1.35, v));
function vol(a0, a1, na, y0, y1, ny, b0, b1, nb) {
    const acc = new Float32Array(na * ny * nb * 4);
    for (let i = 3; i < acc.length; i += 4) acc[i] = 1;
    return { a0, a1, na, y0, y1, ny, b0, b1, nb, da: (a1 - a0) / na, dy: (y1 - y0) / ny, db: (b1 - b0) / nb, acc };
}
// every cell of V within [a0..a1] x [y0..y1] x [b0..b1]: fn(a, y, b, offset)
function box(V, a0, a1, y0, y1, b0, b1, fn) {
    const ia0 = Math.max(0, Math.ceil((a0 - V.a0) / V.da - 0.5)), ia1 = Math.min(V.na - 1, Math.floor((a1 - V.a0) / V.da - 0.5));
    const iy0 = Math.max(0, Math.ceil((y0 - V.y0) / V.dy - 0.5)), iy1 = Math.min(V.ny - 1, Math.floor((y1 - V.y0) / V.dy - 0.5));
    const ib0 = Math.max(0, Math.ceil((b0 - V.b0) / V.db - 0.5)), ib1 = Math.min(V.nb - 1, Math.floor((b1 - V.b0) / V.db - 0.5));
    for (let iy = iy0; iy <= iy1; iy++) {
        const y = V.y0 + (iy + 0.5) * V.dy;
        for (let ib = ib0; ib <= ib1; ib++) {
            const b = V.b0 + (ib + 0.5) * V.db;
            let o = ((iy * V.nb + ib) * V.na + ia0) * 4;
            for (let ia = ia0; ia <= ia1; ia++, o += 4) fn(V.a0 + (ia + 0.5) * V.da, y, b, o);
        }
    }
}
// every cell within r of (a, y, b): fn(ia, iy, ib, a, y, b, falloff, offset); the falloff bright near the middle and soft at its edge
function splat(V, a, y, b, r, fn) {
    const r2 = r * r;
    const ia0 = Math.max(0, Math.ceil((a - r - V.a0) / V.da - 0.5)), ia1 = Math.min(V.na - 1, Math.floor((a + r - V.a0) / V.da - 0.5));
    const iy0 = Math.max(0, Math.ceil((y - r - V.y0) / V.dy - 0.5)), iy1 = Math.min(V.ny - 1, Math.floor((y + r - V.y0) / V.dy - 0.5));
    const ib0 = Math.max(0, Math.ceil((b - r - V.b0) / V.db - 0.5)), ib1 = Math.min(V.nb - 1, Math.floor((b + r - V.b0) / V.db - 0.5));
    for (let iy = iy0; iy <= iy1; iy++) {
        const cy = V.y0 + (iy + 0.5) * V.dy, dy2 = (cy - y) * (cy - y);
        for (let ib = ib0; ib <= ib1; ib++) {
            const cb = V.b0 + (ib + 0.5) * V.db, dyb = dy2 + (cb - b) * (cb - b);
            if (dyb >= r2) continue;
            let o = ((iy * V.nb + ib) * V.na + ia0) * 4;
            for (let ia = ia0; ia <= ia1; ia++, o += 4) {
                const ca = V.a0 + (ia + 0.5) * V.da, d2 = dyb + (ca - a) * (ca - a);
                if (d2 >= r2) continue;
                const q = d2 / r2, f = (1 - q) * (1 - q) / (1 + q * 8);
                fn(ia, iy, ib, ca, cy, cb, f, o);
            }
        }
    }
}

// ----- reading it, in the shaders: where a vertex is in each volume is worked out per vertex, so a pixel pays one 3D texture read and a
// few sums -----
export const LF_VERT_PARS = `
varying vec3 vLW; varying vec4 vLN; varying vec3 vLC; varying vec3 vLF;
uniform vec3 uLFCo; uniform vec3 uLFCi; uniform vec3 uLFFo; uniform vec3 uLFFi;
`;
// (after the vertex is placed; nrm: the vertex's normal's name)
export const LF_VERT = (nrm) => `
{
    vec4 lfW = vec4(transformed, 1.0); vec3 lfN = ${nrm};
    #ifdef USE_BATCHING
    lfW = batchingMatrix * lfW; lfN = mat3(batchingMatrix) * lfN;
    #endif
    #ifdef USE_INSTANCING
    lfW = instanceMatrix * lfW; lfN = mat3(instanceMatrix) * lfN;
    #endif
    lfW = modelMatrix * lfW; lfN = normalize(mat3(modelMatrix) * lfN);
    // (vLN: the face's way, and the height over the floor)
    vLW = lfW.xyz; vLN = vec4(lfN, lfW.y);
    // (read a stud off the surface, on its own side of any wall)
    vec3 lfO = lfW.xyz + lfN * 1.1;
    vLC = (vec3(lfO.z, lfO.x, lfO.y) - uLFCo) * uLFCi;
    vLF = (vec3(lfO.x, lfO.z, lfO.y) - uLFFo) * uLFFi;
}`;
// the volumes read at a place (h: height over the floor), for things that work it out themselves: rgb the light (half), a the open air
export const LF_SAMPLE = `
uniform highp sampler3D uLFC3; uniform highp sampler3D uLFF3; uniform vec3 uLFCo; uniform vec3 uLFCi; uniform vec3 uLFFo; uniform vec3 uLFFi;
vec4 lfSample(vec3 wp, float h) {
    vec4 s;
    if (wp.z > ${(PL.z0 - 1.5).toFixed(1)}) s = textureLod(uLFF3, (vec3(wp.x, wp.z, wp.y) - uLFFo) * uLFFi, 0.0);
    else s = textureLod(uLFC3, (vec3(wp.z, wp.x, h) - uLFCo) * uLFCi, 0.0);
    return s;
}`;
// what a surface gets: its light (the baked pools) and how open it is (the
// dark where wall meets floor and ceiling, and in the corners). rgb the light, a the open air
const LF_CORE = `
uniform highp sampler3D uLFC3; uniform highp sampler3D uLFF3;
uniform float uLFNow; uniform float uLFOcc;
vec4 lfCore(vec3 wp, vec4 nh, vec3 uc, vec3 uf) {
    vec3 n = abs(nh.xyz); float h = nh.w;
    bool foy = wp.z > ${(PL.z0 - 1.5).toFixed(1)};
    vec4 s;
    if (foy) s = textureLod(uLFF3, uf, 0.0); else s = textureLod(uLFC3, uc, 0.0);
    vec3 L = s.rgb * 2.0;
    float fk = sin(uLFNow * 8.3 + wp.z * 0.41 + wp.x * 0.23) * sin(uLFNow * 5.1 - wp.z * 0.17 + wp.x * 0.09);
    // (the lamps shine steady: only a faint breathing in the warmest pools)
    L *= 1.0 + 0.012 * fk * clamp((L.r - L.b) * 2.5, 0.0, 1.0);
    // the dark of the junctions: near the floor, near the ceiling, in from the walls
    vec4 d = vec4(h, (foy ? ${LH.toFixed(1)} : ${H.toFixed(1)}) - h, (foy ? ${PL.x1.toFixed(1)} : ${XIN.toFixed(1)}) - abs(wp.x), foy ? min(wp.z - ${(PL.z0 - 1.5).toFixed(1)}, ${PL.z1.toFixed(1)} - wp.z) : 99.0);
    vec4 k = clamp(1.0 - d * vec4(0.23, 0.14, 0.2, 0.2), 0.0, 1.0);
    if (h < -0.6) k.x = 0.0;
    k *= k;
    float occ = (1.0 - n.y) * (k.x * 0.5 + k.y * 0.35) + (1.0 - n.x) * k.z * 0.4 + (1.0 - n.z) * k.w * 0.35;
    return vec4(L, s.a * (1.0 - min(0.72, occ) * uLFOcc));
}`;
// per pixel (walls, floors): the fragment shader's part
export const LF_FRAG = `
varying vec3 vLW; varying vec4 vLN; varying vec3 vLC; varying vec3 vLF;` + LF_CORE + `
void lfLight(out vec3 L, out float ao) { vec4 r = lfCore(vLW, vLN, vLC, vLF); L = r.rgb; ao = r.a; }`;
// per vertex (small things): the vertex shader works it all out and hands it over
export const LF_VERT_LIT = (nrm) => LF_VERT(nrm) + '\nvLit = lfCore(vLW, vLN, vLC, vLF);';
export const LF_VERT_LIT_PARS = LF_VERT_PARS + 'varying vec4 vLit;\n' + LF_CORE;
export const LF_FRAG_LIT = `
varying vec4 vLit;
void lfLight(out vec3 L, out float ao) { L = vLit.rgb; ao = vLit.a; }`;

// a Lambert material lit by the volume: base, how much of the room's plain light (sky, ambient, sun) it keeps; gain, the baked light
// on it; self, how much of its own colour it gives back (instead of engine.js SELF_LIT). Its program: key
export function litMaterial(m, o) {
    if (m.userData.lit) return m;
    m.userData.lit = true;
    const U = { uLFBase: { value: o.base ?? 0.55 }, uLFGain: { value: o.gain ?? 1.2 }, uLFSelf: { value: o.self ?? 0.03 } };
    m.userData.lfU = U;
    const low = !!o.low, vtx = !!o.vertex, prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.call(m), field = o.flat ? flatU : lightU;
    m.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, field, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (vtx ? LF_VERT_LIT_PARS : LF_VERT_PARS)).replace('#include <fog_vertex>', (vtx ? LF_VERT_LIT : LF_VERT)('objectNormal') + '\n#include <fog_vertex>');
        const own = sh.fragmentShader.includes(SELF_LIT_GLSL);
        let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLFBase; uniform float uLFGain; uniform float uLFSelf;' + (vtx ? LF_FRAG_LIT + '\nvarying vec3 vLW;' : LF_FRAG));
        if (own) fs = fs.replace(SELF_LIT_GLSL, '\ntotalEmissiveRadiance += diffuseColor.rgb * uLFSelf;');
        fs = fs.replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `vec3 lfL; float lfA;
	lfLight(lfL, lfA);
	vec3 outgoingLight = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * (uLFBase * lfA) + diffuseColor.rgb * lfL * (uLFGain * (0.35 + 0.65 * lfA))${own ? '' : ' + diffuseColor.rgb * uLFSelf * lfA'} + totalEmissiveRadiance;`);
        sh.fragmentShader = fs;
        // (the halls' own shading is baked: the sun's shadow map isn't read on them at all)
        if (o.noShadow) { sh.vertexShader = '#undef USE_SHADOWMAP\n' + sh.vertexShader; sh.fragmentShader = '#undef USE_SHADOWMAP\n' + sh.fragmentShader; }
    };
    m.customProgramCacheKey = () => prevKey + '|lf-' + (o.key || 'x') + (vtx ? '-v' : '') + (low ? '-l' : '') + (o.noShadow ? '-ns' : '');
    return m;
}
