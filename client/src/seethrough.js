// Nothing hides your runner: whatever stands between the camera and them (a doorway's wall, a maze wall, Clackjaw, the molten wave,
// the Maw's gums) dithers away in a soft window round them. Only what's nearer the camera than they are, and above the line of their
// feet on screen, so the floor and the keys under them never go. It rides in three.js's fog chunk, so every built-in material (and
// every custom one that merges UniformsLib.fog) has it; main.js points it at the runner each frame (seeAt).
import * as THREE from 'three';

// uSee: the runner's chest on screen (drawing-buffer pixels, y up), their view depth, the window's radius (0: off); uSeeFloor: the
// screen height of their feet (nothing below it goes). Float32Arrays: three.js passes them by reference into every material's copy
const SEE = new Float32Array(4), FLOOR = new Float32Array(2);
const uniforms = { uSee: { value: SEE }, uSeeFloor: { value: FLOOR } };

THREE.ShaderChunk.fog_pars_fragment += `
#ifdef USE_FOG
uniform vec4 uSee;
uniform vec2 uSeeFloor;
#endif
`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
if (uSee.w > 0.0 && vFogDepth < uSee.z - 2.2 && gl_FragCoord.y > uSeeFloor.x) {
    float seeD = distance(gl_FragCoord.xy, uSee.xy) / uSee.w;
    if (seeD < 1.0) {
        float seeN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (seeN > smoothstep(0.55, 1.0, seeD) * 0.9 + 0.1) discard;
    }
}
#endif
` + THREE.ShaderChunk.fog_fragment;
Object.assign(THREE.UniformsLib.fog, uniforms);
for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, uniforms); }

const v = new THREE.Vector3(), size = new THREE.Vector2();
// each frame, after the camera is placed: where the runner is (their feet at (x, y, z)); on false: nothing goes
export function seeAt(renderer, camera, x, y, z, on) {
    if (!on) { SEE[3] = 0; return; }
    renderer.getDrawingBufferSize(size);
    v.set(x, y + 3.2, z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    if (depth < 3) { SEE[3] = 0; return; }
    v.applyMatrix4(camera.projectionMatrix);
    SEE[0] = (v.x * 0.5 + 0.5) * size.x;
    SEE[1] = (v.y * 0.5 + 0.5) * size.y;
    SEE[2] = depth;
    SEE[3] = Math.min(size.y * 0.2, size.x * 0.3);
    v.set(x, y + 0.4, z).project(camera);
    FLOOR[0] = (v.y * 0.5 + 0.5) * size.y - 3;
}
