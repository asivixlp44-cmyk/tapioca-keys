// What hangs in the tea house's air and lies on its floors, a draw each for a whole world: the soft glow of every lamp with a twinkle in
// it (fairy-light sparkles), the faint soft shade under whatever stands on the floor or hangs on a wall (contact shadows), tiny bubbles
// and sparkles drifting round the camera and tinted by the light they float through. The air is clear and sunny. All animated in the shaders from the shared clock: nothing per
// frame on the CPU. Unlit, matte.
import { T } from './engine.js';
import { CU } from './clock.js';
import { lightU, LF_SAMPLE } from './lightfield.js';
import { W as WORLD, ROOM } from '../../shared/world.js';

const XIN = WORLD.halfW + 0.5;
const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const fogged = (extra) => { const u = T.UniformsUtils.merge([T.UniformsLib.fog, extra || {}]); u.uNow = CU.uNow; return u; };
const done = (mesh, order) => { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = order; mesh.raycast = () => {}; return mesh; };
// the size of a point in pixels, per stud at one stud: set from the drawing buffer each time it's drawn
const pointScale = (mesh, u) => { const v = new T.Vector2(); mesh.onBeforeRender = (r, s, camera) => { r.getDrawingBufferSize(v); u.value = v.y * 0.5 * camera.projectionMatrix.elements[5]; }; };

// ----- lamp glows: list [x, y (the bulb), z, size, colour]: a soft round halo of the lamp's own colour, a little four-point twinkle in it
// (each lamp to its own beat) -----
export function buildFlames(list, low) {
    if (!list.length) return null;
    const n = list.length, pos = new Float32Array(n * 12), q = new Float32Array(n * 16), col = new Float32Array(n * 12), idx = [], c = new T.Color();
    list.forEach((f, i) => {
        c.set(f[4]);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => {
            pos.set([f[0], f[1], f[2]], i * 12 + k * 3);
            q.set([u, v, f[3], rnd(i, 3) * 40], i * 16 + k * 4);
            col.set([c.r, c.g, c.b], i * 12 + k * 3);
        });
        const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aQ', new T.BufferAttribute(q, 4)); g.setAttribute('aCol', new T.BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new T.ShaderMaterial({
        uniforms: fogged(), fog: true,
        vertexShader: `attribute vec4 aQ; attribute vec3 aCol; uniform float uNow; varying vec2 vP; varying vec3 vC; varying float vPh;
            #include <fog_pars_vertex>
            void main() {
                float s = aQ.z, ph = aQ.w;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vP = aQ.xy;
                mvPosition.xy += aQ.xy * s * 1.5;
                mvPosition.z += s * 0.9;
                vC = aCol; vPh = ph;
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: `uniform float uNow; varying vec2 vP; varying vec3 vC; varying float vPh;
            #include <fog_pars_fragment>
            void main() {
                float r = length(vP);
                // the halo: soft and round, breathing a little
                float halo = pow(max(0.0, 1.0 - r), 2.6) * (0.2 + 0.03 * sin(uNow * 1.6 + vPh));
                // the twinkle: a four-point star that swells and fades, each lamp on its own beat
                float tw = pow(max(0.0, sin(uNow * 1.7 + vPh * 2.3)), 5.0);
                vec2 a = abs(vP);
                float st = (1.0 - smoothstep(0.0, 0.5, min(a.x, a.y) * 6.0 + max(a.x, a.y) * 0.9)) * (1.0 - smoothstep(0.35, 1.0, r)) * tw * 0.7;
                float core = (1.0 - smoothstep(0.0, 0.16, r)) * 0.4;
                vec3 o = vC * (halo + core) + vec3(1.0, 0.96, 0.9) * st;
                #ifdef USE_FOG
                o *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
                #endif
                gl_FragColor = vec4(0.0);
                #include <fog_fragment>
                gl_FragColor = vec4(o, 0.0);
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    });
    m.customProgramCacheKey = () => 'tpk-flames' + (low ? '-l' : '');
    return done(new T.Mesh(g, m), 4);
}

// ----- contact shadows: list of quads, each { p: [4 corners [x, y, z]], k: strength, b: 0 round .. 1 square }. Soft and faint: a warm
// cocoa (indigo at night), not black -----
export class Shadows {
    constructor() { this.pos = []; this.q = []; this.idx = []; this.n = 0; }
    quad(corners, k, b) {
        const base = this.n * 4;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { this.pos.push(...corners[i]); this.q.push(u, v, k, b); });
        this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        this.n++;
    }
    // under a thing standing on the floor at (x, z), its floor at y: half sizes hx, hz, turned ry
    floor(x, y, z, hx, hz, k, o) {
        o = o || {};
        const c = Math.cos(o.ry || 0), s = Math.sin(o.ry || 0), P = (lx, lz) => [x + lx * c + lz * s, y + (o.lift ?? 0.06), z - lx * s + lz * c];
        this.quad([P(-hx, hz), P(hx, hz), P(hx, -hz), P(-hx, -hz)], k, o.box ?? 0.6);
    }
    // on a wall (its face at pos along n), behind something hung there: middle (x, y, z), half width and height, facing (nx, nz)
    wall(x, y, z, hw0, hh0, nx, nz, k) {
        const hw = hw0 * 0.85, hh = hh0 * 0.85;
        const rx = nz, rz = -nx, P = (u, v) => [x + rx * u * hw + nx * 0.12, y + v * hh, z + rz * u * hw + nz * 0.12];
        this.quad([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], k, 0.2);
    }
    // colour: the shade's colour (a hex), strength: how much of k it keeps
    build(low, colour, strength) {
        if (!this.n) return null;
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(this.q, 4)); g.setIndex(this.idx);
        g.computeBoundingSphere();
        const sc = new T.Color(colour ?? 0x7a4a52), sk = strength ?? 0.7;
        const m = new T.ShaderMaterial({
            uniforms: fogged({ uShC: { value: sc }, uShK: { value: sk } }), fog: true,
            vertexShader: `attribute vec4 aS; varying vec4 vS;
                #include <fog_pars_vertex>
                void main() { vS = aS; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
                    #include <fog_vertex>
                }`,
            fragmentShader: `uniform vec3 uShC; uniform float uShK; varying vec4 vS;
                #include <fog_pars_fragment>
                void main() {
                    vec2 a = abs(vS.xy);
                    float d = mix(length(vS.xy), length(max(a - 0.45, 0.0)) / 0.55 * 0.62 + max(a.x, a.y) * 0.38, vS.w);
                    float k = vS.z * uShK * (1.0 - smoothstep(0.22, 1.0, d));
                    #ifdef USE_FOG
                    k *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
                    #endif
                    if (k < 0.008) discard;
                    gl_FragColor = vec4(0.0);
                #include <fog_fragment>
                gl_FragColor = vec4(uShC, k);
                    #include <colorspace_fragment>
                }`,
            transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: T.DoubleSide,
        });
        m.customProgramCacheKey = () => 'tpk-shadows' + (low ? '-l' : '');
        return done(new T.Mesh(g, m), 1);
    }
}

// ----- tiny bubbles and sparkles drifting round the camera (the bubbles rise, the sparkles twinkle), tinted by the light they float
// through -----
export function buildMotes(low) {
    const N = low ? 0 : 360;
    if (!N) return null;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { pos.set([rnd(i, 1), rnd(i, 2), rnd(i, 3)], i * 3); seed.set([rnd(i, 4), rnd(i, 5), rnd(i, 6), rnd(i, 7)], i * 4); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aR', new T.BufferAttribute(seed, 4));
    const psU = { value: 600 }, u = fogged();
    Object.assign(u, lightU); u.uPS = psU;
    const m = new T.ShaderMaterial({
        uniforms: u, fog: true,
        vertexShader: `attribute vec4 aR; uniform float uNow; uniform float uPS; varying vec3 vC; varying float vA; varying float vB;
            ${LF_SAMPLE}
            #include <fog_pars_vertex>
            void main() {
                vec3 B = vec3(40.0, 22.0, 56.0);
                // (a bubble: aR.x > 0.62: it rises; a sparkle hangs and drifts)
                float bub = step(0.62, aR.x);
                vec3 drift = vec3(sin(uNow * 0.21 + aR.x * 20.0) * 1.4 + (aR.y - 0.5) * 0.5 * uNow, sin(uNow * 0.33 + aR.z * 17.0) * 0.8 + (bub * 0.55 - 0.1) * uNow * (0.4 + aR.w), cos(uNow * 0.17 + aR.w * 13.0) * 1.2 + (aR.x - 0.5) * 0.35 * uNow);
                vec3 centre = cameraPosition + vec3(0.0, -1.0, -12.0);
                vec3 p = mod(position * B + drift - centre + B * 0.5, B) - B * 0.5 + centre;
                float h = p.y;
                float inside = step(0.4, h) * step(h, p.z > ${WORLD.plaza.z0.toFixed(1)} ? 40.0 : ${(ROOM.h - 1.5).toFixed(1)}) * (p.z > ${WORLD.plaza.z0.toFixed(1)} ? 1.0 : step(abs(p.x), ${(XIN - 0.4).toFixed(1)}));
                vec4 s = lfSample(p, h);
                vec3 L = s.rgb * 2.0;
                vC = mix(vec3(1.0, 0.97, 0.92), normalize(L + 0.2) * 1.2, 0.35) * (0.6 + 0.4 * min(1.0, length(L)));
                vB = bub;
                vec4 mvPosition = viewMatrix * vec4(p, 1.0);
                float d = -mvPosition.z;
                vec3 edge = abs(p - centre) / (B * 0.5);
                vA = inside * smoothstep(2.5, 6.0, d) * (1.0 - smoothstep(0.75, 1.0, max(edge.x, max(edge.y, edge.z)))) * (0.4 + 0.6 * aR.y) * (bub > 0.5 ? 0.8 : 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uNow * (1.2 + aR.z * 2.5) + aR.w * 30.0), 3.0));
                gl_Position = projectionMatrix * mvPosition;
                gl_PointSize = clamp((bub > 0.5 ? 0.16 + 0.18 * aR.x * aR.x : 0.07 + 0.1 * aR.z) * uPS / max(1.0, d), 1.5, bub > 0.5 ? 9.0 : 5.0);
                if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
                #include <fog_vertex>
            }`,
        fragmentShader: `varying vec3 vC; varying float vA; varying float vB;
            #include <fog_pars_fragment>
            void main() {
                vec2 pc = gl_PointCoord - 0.5;
                float r = length(pc) * 2.0;
                if (r > 1.0) discard;
                float a;
                if (vB > 0.5) {
                    // a bubble: a thin bright rim, a faint body, a glint
                    a = (smoothstep(0.55, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r)) * 0.9 + 0.12) + (1.0 - smoothstep(0.0, 0.22, length(pc + vec2(0.18, 0.2)))) * 0.8;
                } else {
                    a = (1.0 - r * r) * 0.9;
                }
                a *= vA;
                #ifdef USE_FOG
                a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
                #endif
                gl_FragColor = vec4(0.0);
                #include <fog_fragment>
                gl_FragColor = vec4(vC * a, 0.0);
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    });
    m.customProgramCacheKey = () => 'tpk-motes';
    const mesh = new T.Points(g, m);
    pointScale(mesh, psU);
    return done(mesh, 5);
}
