// The stages' own challenges: every stage of the Boba Run (the bubble-tea café course whose floor is a keyboard) is one long, wide, flat
// hall, and only two things in this game can get you: a giant tapioca pearl and Slurpzilla (a giant angry boba cup). Touch either and
// you're knocked back to the start of the stage you're in: nothing is lost. A world runs through the kinds in its own order, harder and
// denser the further in; what's in a stage is sized for its Recommended Level (stageV: too slow and Slurpzilla has you, or you can't
// slip between the pearls). shared/world.js builds each stage from its kind and its seed; the client draws it and judges it on your
// screen; the server knows what's in it to steer its bots.
//   field      an open hall, nothing in the way: boost chevrons to run over. Stage 1 of every world, and the breathers
//   boulders   giant tapioca pearls rolling down lanes at you
//   crossballs rows of pearls rolling ACROSS the whole hall, one row after another
//   chase      Slurpzilla bursts out behind the door and chases you up the hall
//   gauntlet   pearls and Slurpzilla at once (the last stage of a world, and a couple of late ones)

export const STAGE_TYPES = {
    field: { title: 'Open Hall', tip: 'An open hall. Run over the chevrons for a boost, then on to the TO GO pad or the next door!' },
    boulders: { title: 'Pearl Run', tip: 'Giant tapioca pearls roll down the hall at you! Slip between the lanes.' },
    crossballs: { title: 'Pearl Crossing', tip: 'Rows of pearls roll across the hall! Time your run between them.' },
    chase: { title: 'Slurpzilla Chase', tip: "Slurpzilla is awake and thirsty! RUN and don't stop!" },
    gauntlet: { title: 'Pearl Gauntlet', tip: 'Pearls and Slurpzilla at once! Dodge, and keep running!' },
};
// each world's twenty: a field to start, a breather now and then, the pearls and Slurpzilla (harder further in), a couple of gauntlets late
// on and one to finish. Each world its own order
const ORDER = [
    ['field', 'boulders', 'chase', 'crossballs', 'boulders', 'field', 'chase', 'crossballs', 'boulders', 'chase', 'field', 'crossballs', 'boulders', 'chase', 'gauntlet', 'boulders', 'crossballs', 'gauntlet', 'chase', 'gauntlet'],
    ['field', 'boulders', 'crossballs', 'chase', 'boulders', 'field', 'crossballs', 'chase', 'boulders', 'crossballs', 'field', 'chase', 'boulders', 'crossballs', 'gauntlet', 'chase', 'boulders', 'gauntlet', 'crossballs', 'gauntlet'],
    ['field', 'crossballs', 'boulders', 'chase', 'field', 'crossballs', 'boulders', 'chase', 'crossballs', 'field', 'boulders', 'chase', 'crossballs', 'boulders', 'gauntlet', 'chase', 'crossballs', 'gauntlet', 'boulders', 'gauntlet'],
    ['field', 'chase', 'crossballs', 'boulders', 'field', 'chase', 'boulders', 'crossballs', 'chase', 'field', 'crossballs', 'boulders', 'chase', 'crossballs', 'gauntlet', 'boulders', 'chase', 'gauntlet', 'crossballs', 'gauntlet'],
];
export const stageType = (w, k) => (ORDER[(w | 0) % ORDER.length][k] || 'field');

// ----- a giant pearl rolling down a lane: its radius; the z of ball i at server time t (it rolls from the stage's far end towards its door,
// again and again; o.v its speed, o.ph[i] where in the cycle it is, o.lanes[i] its lane's x) -----
export const BALL = { r: 5.4 };
export function ballZ(o, i, t) { const L = o.z1 - o.z0 + 24, s = ((t * o.v + o.ph[i]) % L + L) % L; return o.z0 - 12 + s; }
// a pearl rolling ACROSS the hall along a row at z: each comes out of the wall on one side, rolls right across in roll seconds (a
// fraction of the period) and goes into the wall on the other side; then the next
export const CROSS = { r: 4.4, frac: 0.55, over: 7 };
// where row o's pearl is across the hall at server time t (null: none in the hall this moment); hw: the hall's half width
export function crossX(o, t, hw) {
    const P = o.period, u = (((t + o.phase) % P) + P) % P, roll = P * CROSS.frac;
    if (u > roll) return null;
    const span = (hw + CROSS.over) * 2;
    return o.dir * (-(hw + CROSS.over) + span * (u / roll));
}
// does it bowl you over (within its radius, lower than its top)?
export function crossHits(o, x, z, y, t, hw) {
    if (Math.abs(z - o.z) > CROSS.r + 1.2 || y > CROSS.r * 2 - 0.6) return false;
    const bx = crossX(o, t, hw);
    return bx !== null && (x - bx) ** 2 + (z - o.z) ** 2 < (CROSS.r + 0.85) ** 2;
}
// does a pearl of this stage have you (feet y studs over the floor)? The one test the screen and the bots share
export function pearlHits(plan, x, z, y, t, hw) {
    for (const o of plan.list) {
        if (o.kind === 'boulders') {
            if (z < o.z0 - 16 || z > o.z1 + 16) continue;
            for (let i = 0; i < o.lanes.length; i++) {
                const bz = ballZ(o, i, t);
                if (bz < o.z0 - 2 || bz > o.z1 + 2) continue;
                if (Math.hypot(x - o.lanes[i], z - bz) < BALL.r + 0.7 && y < BALL.r * 2 - 0.5) return true;
            }
        } else if (o.kind === 'cross' && crossHits(o, x, z, y, t, hw)) return true;
    }
    return false;
}

// ----- Slurpzilla: how long after you come through the door it bursts out, how close behind you it has to get to have you, its length (for
// the art). chaserDist: how far up the stage (from the door) its mouth is t seconds after you came through
// gap: how close behind you it keeps while you run (studs); press: how fast it closes in while you're stalling (studs/s);
// sprint: how much faster than the stage's pace it runs to catch up when it's fallen back
// pace: its own speed against the stage's (o.v1); far: further back than this and it sprints to close in (catchUp at most);
// lunge: every so often it throws itself forward for a moment (gain: the studs it makes up on you, whatever your speed). reach: this
// close and it has you -----
export const CHASER = { delay: 0.4, reach: 5.5, len: 20, gap: 8.5, press: 6, sprint: 1.75, keep: 1.35, pace: 0.985, far: 14, catchUp: 1.45, lunge: { every: 3.6, dur: 0.7, gain: 4.5 } };
// its speed: gap studs behind you, el seconds since it burst out
export function chaserSpeed(o, gap, el) {
    const u = el - CHASER.delay, L = CHASER.lunge;
    let v = o.v1 * CHASER.pace;
    if (gap > CHASER.far) v *= Math.min(CHASER.catchUp, 1 + (gap - CHASER.far) * 0.05);
    const lunging = u > 1.6 && (u % L.every) > L.every - L.dur && gap < CHASER.far + 8;
    return lunging ? v + L.gain / L.dur : v;
}
// is it lunging at el (its roar, the shake)?
export const chaserLunge = (el) => { const u = el - CHASER.delay, L = CHASER.lunge; return u > 1.6 && (u % L.every) > L.every - L.dur; };
export function chaserDist(o, t) {
    const u = Math.max(0, t - CHASER.delay), tu = Math.min(u, (o.v1 - o.v0) / o.acc);
    // speeding up from v0 to v1 (acc a second), then steady
    return o.v0 * tu + 0.5 * o.acc * tu * tu + o.v1 * Math.max(0, u - tu) - CHASER.len * 0.4;
}

// ----- building a stage of a kind: what's in the way -----
// g: { w, k, a (the zone's south end: a little inside the door you come in by), b (its north end: well short of the end door, the TO GO
// pad's breathing space), v (the stage's pace: the top walk speed at its Recommended Level), hw (half its width), r (its random numbers),
// d (0..1: how far into the world) }; returns { list }. list: boost (chevrons to run over), boulders, cross (a row), chaser
export function buildStage(type, g) {
    const out = { list: [] };
    const B = BUILD[type] || BUILD.field;
    B(g, out, g.a, g.b);
    return out;
}
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const boost = (g, out, z) => out.list.push({ kind: 'boost', z: +z.toFixed(2), x: +((g.r() - 0.5) * (g.hw * 2 - 16)).toFixed(2), hw: 5, hd: 4 });

const BUILD = {
    // an open hall: boost chevrons here and there, nothing else
    field(g, out, a, b) {
        const L = a - b, n = g.k === 0 ? 3 : cl(3 + Math.floor(g.d * 3), 3, 6);
        for (let i = 0; i < n; i++) boost(g, out, a - L * (i + 0.5) / n);
    },
    // pearls down lanes: three lanes early, four later; one pearl a lane early, up to three a lane further in. The pearls' places in the
    // cycle are shared out evenly (no two lanes' pearls side by side), the lanes' order shuffled once
    boulders(g, out, a, b) {
        const { r, d, hw } = g, z1 = a - 6, z0 = b + 4, L = z1 - z0 + 24, nl = d < 0.25 ? 3 : 4, per = d < 0.3 ? 1 : d < 0.6 ? 2 : 3;
        const span = hw - BALL.r - 0.8, xs = Array.from({ length: nl }, (_, i) => +(((i + 0.5) / nl * 2 - 1) * span).toFixed(2));
        const order = xs.map((_, i) => i).sort(() => r() - 0.5), o0 = r() * L, lanes = [], ph = [];
        for (let j = 0; j < per; j++) for (let i = 0; i < nl; i++) { lanes.push(xs[i]); ph.push(+(o0 + ((order[i] + j * nl + 0.25) / (nl * per)) * L).toFixed(2)); }
        out.list.push({ kind: 'boulders', z: (z0 + z1) / 2, z0, z1, lanes, v: +(15 + d * 14).toFixed(2), ph });
    },
    // rows of pearls across the hall, never two so close you can't stop between: room for a stop and a sprint at the stage's pace
    crossballs(g, out, a, b) {
        const { r, v, d } = g, L = a - b, room = CROSS.r * 2 + v * 0.6 + 9, n = cl(Math.min(3 + Math.floor(d * 4), Math.floor((L - 24) / room)), 2, 7), span = (L - 24) / n;
        for (let i = 0; i < n; i++) out.list.push({ kind: 'cross', z: +(a - 12 - span * (i + 0.5)).toFixed(2), period: +(Math.max(1.95, 3.0 - d * 1.1) + r() * 0.5).toFixed(3), phase: +(r() * 9).toFixed(3), dir: r() < 0.5 ? -1 : 1 });
        boost(g, out, a - 6);
    },
    // Slurpzilla bursts out behind the door and comes after you; a chevron or two to help a runner who is a little short of the Level
    chase(g, out, a, b) {
        const { v, d } = g;
        out.list.push({ kind: 'chaser', z: (a + b) / 2, z0: a + 24, z1: b - 6, v0: +(v * 0.8).toFixed(3), v1: +(v * (0.96 + d * 0.02)).toFixed(3), acc: +(v * 0.06).toFixed(3) });
        boost(g, out, a - (a - b) * 0.3); boost(g, out, a - (a - b) * 0.65);
    },
    // everything at once: Slurpzilla all the way (a touch slower: there are pearls too), pearls down lanes first, rows of them across the
    // hall after
    gauntlet(g, out, a, b) {
        const mid = a - (a - b) * 0.52;
        BUILD.chase({ ...g, v: g.v * 0.97 }, out, a, b);
        out.list = out.list.filter((o) => o.kind !== 'boost');
        BUILD.boulders({ ...g, d: Math.min(g.d, 0.62) }, out, a, mid + 8);
        BUILD.crossballs({ ...g, d: Math.min(g.d, 0.7) }, out, mid, b);
    },
};

// ----- one tick of Slurpzilla chasing someone: ch = { jz (where its mouth is), el (seconds since it burst out) } -----
// Starts just behind the door it bursts out of (o.z0 + 4); returns true when it has you (feet y studs over the floor, z where you are)
export function chaseStart(o) { return { jz: o.z0 + 4, el: 0 }; }
export function chaseStep(o, ch, z, y, dt) {
    ch.el += dt;
    if (ch.el > CHASER.delay) ch.jz = Math.max(ch.jz - chaserSpeed(o, ch.jz - z, ch.el) * dt, o.z1);
    return ch.el > CHASER.delay && ch.jz - z < CHASER.reach && y < 8;
}

// ----- steering through the pearls (the bots', the QA autopilot's): where to be and whether to run on, from a runner at (x, z) going
// north at v studs a second at server time t. It looks a couple of seconds ahead: for each place across the hall, would the runner, going
// there, stay clear of every pearl on the way? The nearest safe place wins; none safe: wait where it is if that's safe, else the roomiest
// one. Returns { x (where to steer), go (false: wait here) } -----
export function pearlSteer(plan, x, z, v, t, hw) {
    const H = 1.9, step = 0.06, lim = hw - 2.2, vl = v * 0.85, vf = v * 0.72, balls = [], rows = [];
    for (const q of plan.list) {
        if (q.kind === 'boulders') { if (z > q.z0 - 30 - v * H && z < q.z1 + 40) balls.push(q); }
        else if (q.kind === 'cross' && Math.abs(q.z - z) < v * H + 24) rows.push(q);
    }
    if (!balls.length && !rows.length) return { x, go: true };
    const room = (cx, go) => {
        let px = x, pz = z, minc = 99;
        for (let tau = 0; tau <= H; tau += step) {
            const dx = cx - px;
            px += Math.sign(dx) * Math.min(Math.abs(dx), vl * step);
            if (go) pz -= (Math.abs(dx) > 0.4 ? vf : v) * step;
            const tt = t + tau;
            for (const q of balls) for (let i = 0; i < q.lanes.length; i++) {
                const bz = ballZ(q, i, tt);
                if (bz < q.z0 - 2 || bz > q.z1 + 2) continue;
                const c = Math.hypot(px - q.lanes[i], pz - bz) - (BALL.r + 0.7);
                if (c < minc) minc = c;
            }
            for (const q of rows) { const bx = crossX(q, tt, hw); if (bx === null) continue; const c = Math.hypot(px - bx, pz - q.z) - (CROSS.r + 0.85); if (c < minc) minc = c; }
        }
        return minc;
    };
    const SAFE = 1.4;
    let best = null, bc = 1e9, roomy = null, rm = -1e9;
    const cands = [x];
    for (let cx = -lim; cx <= lim + 0.01; cx += 3) cands.push(Math.round(cx * 10) / 10);
    for (const cx of cands) {
        const m = room(cx, true), cost = Math.abs(cx - x);
        if (m > SAFE && cost < bc) { bc = cost; best = cx; }
        if (m > rm) { rm = m; roomy = cx; }
    }
    if (best !== null) return { x: best, go: true };
    if (room(x, false) > SAFE) return { x, go: false };
    return { x: roomy, go: true };
}
