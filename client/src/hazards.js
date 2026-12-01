// What moves in the halls (shared/stages.js): the giant tapioca pearls (rolling down the lanes of a hall, rolling across it) and
// Slurpzilla (monster.js) who chases you. Every pearl of the stretch you are in and the ones next to it is one instance of one mesh
// (one draw); where each is comes from the server's clock (the same on every screen), and whether one has hit you is judged on your own
// screen (main.js, shared/stages.js pearlHits). Slurpzilla is only yours: each player has their own, on their own screen.
import { T } from './engine.js';
import { grinballGeo, grinballMaterial } from './grinball.js';
import { buildScorpion } from './monster.js';
import * as SW from '../../shared/world.js';
import * as SG from '../../shared/stages.js';
import { WALLS_N } from '../../shared/config.js';

const { BALL, CROSS, ballZ, crossX } = SG;
const m4 = new T.Matrix4(), q4 = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(), e3 = new T.Euler();
const AX_Y = new T.Vector3(0, 1, 0), AX_Z = new T.Vector3(0, 0, 1);

// wi: the world; low: Low quality. Returns what main.js and the world read and drive each frame
export function buildHazards(group, wi, low) {
    // every pearl of the world, by stage (a lane's, a row's)
    const byStage = Array.from({ length: WALLS_N }, () => []);
    let hasChaser = false, most = 1;
    for (let k = 0; k < WALLS_N; k++) {
        const P = SW.stagePlan(wi, k);
        for (const o of P.list) {
            if (o.kind === 'boulders') o.lanes.forEach((x, i) => byStage[k].push({ o, i, x, cross: false }));
            else if (o.kind === 'cross') byStage[k].push({ o, cross: true, bx: null });
            else if (o.kind === 'chaser') hasChaser = true;
        }
    }
    // (the most the three stretches round one stage hold)
    for (let k = 0; k < WALLS_N; k++) most = Math.max(most, (byStage[k - 1] || []).length + byStage[k].length + (byStage[k + 1] || []).length);
    const geo = grinballGeo(BALL.r, low), mat = grinballMaterial(low);
    const mesh = new T.InstancedMesh(geo, mat, most);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    // Slurpzilla (one: hidden until chaser() shows him)
    const world = SW.hubFor(wi).Wd, scorp = hasChaser ? buildScorpion(group, world, low) : null;
    let lo = 0, hi = -1, warm = false;
    const H = {
        // the stages whose pearls are moving: k - 1 .. k + 1
        window(k) { lo = Math.max(0, k - 1); hi = Math.min(WALLS_N - 1, k + 1); },
        // every frame: t the server's seconds, lt your own clock's, camZ where the camera is along the course
        update(t, lt, camZ) {
            let n = 0;
            // (only the pearls the camera can see are drawn and moved: the three halls round you hold up to forty, a gauntlet's lanes and
            // rows together, and each one is hundreds of triangles; from far ahead they're lost in the haze, behind you they're gone)
            const zFar = camZ - 250, zNear = camZ + 70;
            for (let k = lo; k <= hi; k++) for (const b of byStage[k]) {
                if (b.cross) {
                    // a pearl across the hall: rolling round z as it goes, coming out of the wall on one side and going into the wall on the other
                    if (b.o.z < zFar || b.o.z > zNear) continue;
                    const bx = crossX(b.o, t, SW.W.halfW);
                    if (bx === null) continue;
                    qa.setFromAxisAngle(AX_Z, -bx / CROSS.r); qb.setFromAxisAngle(AX_Y, Math.PI / 2); q4.multiplyQuaternions(qa, qb);
                    const sc = CROSS.r / BALL.r;
                    m4.compose(v3.set(bx, CROSS.r, b.o.z), q4, s3.set(sc, sc, sc));
                } else {
                    const z = ballZ(b.o, b.i, t);
                    if (z < zFar || z > zNear) continue;
                    q4.setFromEuler(e3.set(z / BALL.r, 0, 0));
                    // a pearl rolls up out of the floor at the far end to full size where it can hit you; past the near end it sinks away into the floor
                    const grow = Math.max(0.12, Math.min(1, (z - b.o.z0 + 12) / 10)), sink = Math.max(0, z - b.o.z1) * 0.6;
                    m4.compose(v3.set(b.x, BALL.r * grow - Math.min(BALL.r * 2.2, sink), z), q4, s3.set(grow, grow, grow));
                }
                mesh.setMatrixAt(n++, m4);
            }
            mesh.count = n; mesh.visible = warm || n > 0;
            if (n) mesh.instanceMatrix.needsUpdate = true;
            void lt;
        },
        // Slurpzilla: on, where his reach is (x, z on the floor), his facing (0 north), the time, what he's doing ('burst' coming up out of
        // his vent, 'run', 'bite'); off: hidden
        chaser(on, x, z, ry, t, mode) {
            if (!scorp) return;
            if (!on) scorp.set(false); else scorp.set(true, x, 0, z, ry, t, mode);
        },
        // the warm-up: everything drawn once, so its programs are compiled behind the loading screen
        showAll(on) {
            warm = !!on;
            if (on) { mesh.count = 1; m4.compose(v3.set(0, -50, 0), q4.identity(), s3.set(1, 1, 1)); mesh.setMatrixAt(0, m4); mesh.instanceMatrix.needsUpdate = true; }
            mesh.visible = warm || mesh.count > 0;
            if (scorp) scorp.warm(warm);
        },
        dispose() {
            group.remove(mesh); mesh.dispose(); geo.dispose();
            for (const t of mat.userData.textures) t.dispose();
            mat.dispose();
            if (scorp) scorp.dispose();
        },
    };
    return H;
}
