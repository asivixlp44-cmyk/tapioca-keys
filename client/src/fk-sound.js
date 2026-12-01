// Tapioca Keys' own voices: the big comic sounds of the bubble-tea shop (Slurpzilla's slurp, the Mochi Muncher's chomp, Gummo's footfall,
// the bubble-pop chimes, the splat) and the quiet ambient bed of the course (a gentle bubbling, a distant ice clink, a cup set down).
// Synthesised sample by sample (no files) into Float32Arrays once, off the page's thread (fk-sound-worker.js; audio.js starts it), then
// played as buffer sources like every other effect. Everything not made here (the key clicks, footsteps, coins and the like) still comes
// from asmr.js: audio.js looks here first.
//
// asmr (playAsmr's keys):
//   thud     a soft heavy squish-thump: Gummo's footfall, the seal press's slam (played slow, rate 0.45 to 0.9)
//   crunch   the Mochi Muncher's squishy chomp (played slow, rate 0.5). Played quickly (rate 0.75 up) it's a footstep: see tap
//   tap      a soft step on plastic keys
//   roar     Slurpzilla's big comic slurp-and-burble: a straw sucking air, a wet gulp, a goofy growl and a pop (never scary)
//   whoosh   a soft airy whoosh (the dash)
//   splash   the syrup: a sticky gloop with a bubble pop
// fx (sfx's names): reward, trophy (a sweet bubble-pop chime), caught (a comic splat and boing), whoosh (a portal's), zap (a cartoon
//   pew and boing), win, go, respawn, revive, levelup, rankup, tick: all cheerful
// amb (the course's ambient bed): bed (a seamless stereo loop of gentle bubbling), ice and cup (one-shots, played now and then)
let SR = 44100;
const TAU = Math.PI * 2;
let seed = 987654321;
const nz = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const rnd = (a, b) => a + (nz() * 0.5 + 0.5) * (b - a);
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ----- little DSP kit (in place on Float32Arrays) -----
const buf = (secs) => new Float32Array(Math.max(1, Math.round(secs * SR)));
function biquad(x, type, f, q) {
    const w = TAU * Math.min(f, SR * 0.45) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.707));
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    return x;
}
// a band-pass whose centre moves (f(t) in Hz; its tuning moved every 8 samples): a state-variable filter, which stays clean (no zipper
// noise) while it is being swept, even at a sharp q
function sweepBP(x, fOf, q) {
    const k = 1 / q;
    let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < x.length; i++) {
        if ((i & 7) === 0) { const g = Math.tan(Math.PI * Math.min(fOf(i / SR), SR * 0.45) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
        const v3 = x[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
        ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
        x[i] = v1 * k;
    }
    return x;
}
function rmsTo(x, r) {
    let e = 0;
    for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    const k = e > 0 ? r / Math.sqrt(e / x.length) : 0;
    for (let i = 0; i < x.length; i++) x[i] *= k;
    return x;
}
const peakOf = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; };
// to a peak, with a fade at the end and a soft ramp in (no clicks)
function norm(x, peak, fade, att) {
    const m = peakOf(x), k = m > 0 ? peak / m : 0, F = Math.min(x.length, Math.max(220, Math.round((fade || 0) * SR))), A = Math.max(1, Math.round((att || 0.0008) * SR));
    for (let i = 0; i < x.length; i++) x[i] *= k * (i > x.length - F ? (x.length - i) / F : 1) * (i < A ? (i + 1) / A : 1);
    return x;
}
const CR = 8;
// noise (through the filters [type, Hz, q]) from `at` s for len s, amplitude amp, shaped by env(t, len)
function addNoise(x, at, len, amp, env, filt) {
    const n = buf(len);
    for (let i = 0; i < n.length; i++) n[i] = nz();
    if (filt) { for (const f of filt) biquad(n, f[0], f[1], f[2]); rmsTo(n, 0.33); }
    const i0 = Math.round(at * SR), m = Math.min(n.length, x.length - i0);
    for (let i = 0, ea = env(0, len); i < m; i += CR) {
        const eb = env((i + CR) / SR, len);
        for (let j = 0; j < CR && i + j < m; j++) x[i0 + i + j] += n[i + j] * amp * (ea + (eb - ea) * j / CR);
        ea = eb;
    }
}
// a sine whose frequency follows f(t), amplitude env(t, len)
function addTone(x, at, len, f, amp, env) {
    const i0 = Math.round(at * SR), m = Math.min(Math.ceil(len * SR), x.length - i0), k = TAU / SR;
    let ph = 0;
    for (let i = 0, fa = f(0), ea = env(0, len); i < m; i += CR) {
        const t = (i + CR) / SR, fb = f(t), eb = env(t, len);
        for (let j = 0; j < CR && i + j < m; j++) { const u = j / CR; ph += k * (fa + (fb - fa) * u); if (ph > TAU) ph -= TAU; x[i0 + i + j] += Math.sin(ph) * amp * (ea + (eb - ea) * u); }
        fa = fb; ea = eb;
    }
}
const dec = (k, a) => (t) => (a && t < a ? t / a : 1) * Math.exp(-(t - (a && t > a ? a : 0)) * k);
const hump = (t, l) => Math.sin(Math.PI * Math.min(1, t / l));
// a steady sine dying away: f Hz, amplitude amp, d per second (a running recurrence)
function addPartial(x, at, f, amp, d, att) {
    if (f >= SR * 0.45) return;
    const w = TAU * f / SR, c = 2 * Math.cos(w), e = Math.exp(-d / SR), A = Math.max(1, (att || 0) * SR), i0 = Math.round(at * SR);
    let s1 = 0, s2 = -Math.sin(w), env = amp;
    for (let i = 0; i0 + i < x.length && env > 1e-5; i++) { x[i0 + i] += s1 * env * (i < A ? i / A : 1); const s0 = c * s1 - s2; s2 = s1; s1 = s0; env *= e; }
}
const addThump = (x, at, f, drop, k, len, amp, d) => addTone(x, at, len, (t) => f * (1 + drop * Math.exp(-t * k)), amp, dec(d, 0.0012));
// grit: n tiny crackles scattered over span s, between lo and hi Hz
function addGrit(x, at, span, n, amp, lo, hi) {
    const g = buf(span + 0.004);
    for (let k = 0; k < n; k++) {
        const t0 = Math.pow(nz() * 0.5 + 0.5, 1.6) * span, i0 = Math.round(t0 * SR), m = Math.max(2, Math.round(rnd(0.0003, 0.0015) * SR)), a = rnd(0.2, 1) * (1 - 0.7 * t0 / span);
        for (let i = 0; i < m && i0 + i < g.length; i++) g[i0 + i] += nz() * a * (1 - i / m);
    }
    biquad(g, 'hp', lo, 0.7); biquad(g, 'lp', hi, 0.7);
    const m = peakOf(g), i0 = Math.round(at * SR);
    if (m > 0) for (let i = 0; i < g.length && i0 + i < x.length; i++) x[i0 + i] += g[i] * amp / m;
}
// a whoosh: noise through a band-pass sweeping f0 to f1 over len s (q its sharpness), swelling in and out
function swish(x, at, len, f0, f1, q, amp, flut) {
    const n = buf(len);
    for (let i = 0; i < n.length; i++) n[i] = nz();
    sweepBP(n, (t) => f0 * Math.pow(f1 / f0, Math.min(1, t / len)), q);
    rmsTo(n, 0.33);
    const i0 = Math.round(at * SR);
    for (let i = 0; i < n.length && i0 + i < x.length; i++) { const p = i / n.length; x[i0 + i] += n[i] * amp * Math.pow(Math.sin(Math.PI * p), 1.3) * (flut ? 1 - flut * (0.5 + 0.5 * Math.sin(TAU * 17 * i / SR)) : 1); }
}
// a sparkle: a high hiss fading, a few tiny pings in it
function addSparkle(x, at, len, a) {
    addNoise(x, at, len, a * 0.4, (t, l) => hump(t, l) * Math.exp(-t * 2.5), [['hp', 6500, 0.7], ['lp', 11000, 0.7]]);
    for (let k = 0; k < 8; k++) addPartial(x, at + nz() * 0.5 * len + len * 0.5 * 0.3, rnd(4200, 8400), a * rnd(0.1, 0.3), rnd(22, 45), 0.001);
}

// ----- instruments the effects share -----
// a bubble: a little sine chirping up as it pops, len s, its loudness dying away (rise: how far up it goes, a fraction of f)
function blip(x, at, f, len, amp, rise) { addTone(x, at, len, (t) => f * (1 + rise * Math.min(1, t / len)), amp, (t, l) => Math.min(1, t / 0.0015) * Math.exp(-t * 5 / l)); }
// a boba bubble popping: a blip and the film's little tick
function pop(x, at, f, amp) { blip(x, at, f, 0.05, amp, 1.4); addNoise(x, at + 0.003, 0.012, amp * 0.25, dec(300), [['bp', 2400, 0.9]]); }
// a kalimba's tine: a clean, slightly bright pluck (its overtones gone quickly), a tick of the thumb on its front, ringing T s
function tine(x, at, n, a, T) {
    const f = midi(n), d = 6.4 / (T || 1.2);
    addPartial(x, at, f, a, d, 0.0012); addPartial(x, at, f * 2.0, a * 0.22, d * 1.7, 0.0008); addPartial(x, at, f * 4.1, a * 0.1, d * 3.4, 0.0006); addPartial(x, at, f * 6.3, a * 0.04, d * 6, 0.0004);
    addNoise(x, at, 0.004, a * 0.22, dec(1800), [['bp', 5200, 1], ['lp', 8000, 0.7]]);
}
// a glockenspiel bar (its overtones not in tune: the sparkle)
function glock(x, at, n, a, T) {
    const f = midi(n), d = 7.5 / (T || 1.4);
    for (const [k, aa, m] of [[1, 1, 1], [2.756, 0.34, 2.2], [5.404, 0.12, 4.6]]) addPartial(x, at, f * k, a * aa, d * m, 0.0015);
}
// a marimba bar struck with a soft mallet: a round fundamental, the bar's second mode two octaves up, the mallet's knock, ringing T s
function mallet(x, at, n, a, T) {
    const f = midi(n), d = 6 / (T || 0.9);
    addPartial(x, at, f, a, d, 0.0008); addPartial(x, at, f * 4, a * 0.3, d * 3.2, 0.0006); addPartial(x, at, f * 9.9, a * 0.06, d * 7, 0.0004);
    addNoise(x, at, 0.008, a * 0.22, dec(300), [['bp', 1400, 0.9], ['lp', 3000, 0.7]]);
}
// an electric piano note (a soft FM tine, as in the café tune): ringing T s
function epNote(x, at, n, a, T) {
    const f = midi(n), R = T || 1.2, i0 = Math.round(at * SR), N = Math.max(0, Math.min(Math.round(R * SR), x.length - i0)), w = TAU * f / SR, ke = Math.exp(-4.2 / R / SR), kI = Math.exp(-6.5 / SR), A = 0.004 * SR;
    for (let i = 0, e = 1, I = 1.3; i < N; i++, e *= ke, I *= kI) { const ph = w * i; x[i0 + i] += Math.sin(ph + (I + 0.18) * Math.sin(ph)) * e * a * (i < A ? i / A : 1); }
    addPartial(x, at, f * 7, a * 0.07, 36 / R, 0.0004);
}
// a soft held chord note: two triangles a few cents apart through a gentle low-pass, swelling in, len s
function padNote(x, at, n, len, amp) {
    const f = midi(n), m = buf(len + 0.3), dt = f / SR, i0 = Math.round(at * SR);
    for (let i = 0, p1 = 0, p2 = 0.3, lp = 0; i < m.length && i0 + i < x.length; i++) {
        p1 += dt * 1.004; p2 += dt * 0.996; if (p1 >= 1) p1 -= 1; if (p2 >= 1) p2 -= 1;
        lp += ((4 * Math.abs(p1 - 0.5) - 1) + (4 * Math.abs(p2 - 0.5) - 1) - lp) * 0.2;
        const t = i / SR;
        x[i0 + i] += lp * amp * 0.5 * Math.min(1, t / 0.05) * (t > len ? Math.max(0, 1 - (t - len) / 0.3) : 1);
    }
}
// a gulp: a low sine sagging and springing back, a wet click on its front
function glug(x, at, len, f, amp) {
    addTone(x, at, len, (t) => f * (1 - 0.5 * Math.sin(Math.PI * Math.min(1, t / len))), amp, (t, l) => hump(t, l));
    addNoise(x, at, 0.012, amp * 0.3, dec(400), [['bp', 900, 1]]);
}
// bubbling through a straw ("blblblbl"): a tone whose pitch and loudness wobble r times a second, swelling in and out
function blub(x, at, len, f, amp, r) {
    const i0 = Math.round(at * SR), m = Math.min(Math.round(len * SR), x.length - i0);
    for (let i = 0, ph = 0; i < m; i++) {
        const t = i / SR, w = Math.sin(TAU * r * t);
        ph += TAU * f * (1 + 0.3 * w) / SR;
        x[i0 + i] += (Math.sin(ph) + 0.4 * Math.sin(2 * ph)) * amp * Math.pow(0.5 + 0.5 * Math.sin(TAU * r * t - 1.2), 1.5) * hump(t, len);
    }
}
// a straw sucking air: a narrow band of noise sweeping up (the whistle of it), a hiss over it and a faint pure whistle riding the sweep
function slurp(x, at, len, f0, f1, amp) {
    swish(x, at, len, f0, f1, 7, amp, 0.25);
    swish(x, at + 0.02, len * 0.95, f0 * 2.2, f1 * 1.6, 1.3, amp * 0.3);
    addTone(x, at, len, (t) => f0 * Math.pow(f1 / f0, Math.min(1, t / len)) * (1 + 0.012 * Math.sin(TAU * 11 * t)), amp * 0.05, (t, l) => hump(t, l));
}
// a cartoon voice ("mwaaah"): a saw sliding f0 up to f1 and back down, a wobble, through two soft vowel formants (no scare in it)
function cartoonVoice(x, at, len, f0, f1, amp, vow) {
    const n = buf(len), fm = vow || [560, 1250];
    for (let i = 0, ph = 0, d = 0; i < n.length; i++) {
        if ((i & 7) === 0) { const t = i / SR; d = f0 * Math.pow(f1 / f0, Math.sin(Math.PI * Math.min(1, t / len * 1.1))) * (1 + 0.03 * Math.sin(TAU * 6 * t)) / SR; }
        ph += d; if (ph >= 1) ph -= 1;
        n[i] = 2 * ph - 1;
    }
    const a = Float32Array.from(n), b = Float32Array.from(n);
    biquad(a, 'bp', fm[0], 4); biquad(b, 'bp', fm[1], 5);
    for (let i = 0; i < n.length; i++) n[i] = a[i] + b[i] * 0.55;
    biquad(n, 'lp', 3500, 0.7);
    rmsTo(n, 0.33);
    const i0 = Math.round(at * SR);
    for (let i = 0; i < n.length && i0 + i < x.length; i++) { const t = i / SR; x[i0 + i] += n[i] * amp * Math.min(1, t / 0.05) * Math.pow(Math.max(0, 1 - t / len), 0.8); }
}
// a spring's boing: a sine sliding down while it wobbles (the wobble dying away), its octave over it
function boing(x, at, f, len, amp) {
    const fo = (t) => f * (1 + 0.55 * Math.exp(-t * 3.2)) * (1 + 0.16 * Math.sin(TAU * 11 * t) * Math.exp(-t * 2.6));
    addTone(x, at, len, fo, amp, dec(3.4, 0.004)); addTone(x, at, len, (t) => 2 * fo(t), amp * 0.25, dec(4.5, 0.004));
}

// ----- the effects playAsmr plays -----
const MK = {
    // Gummo's footfall and the seal press: the weight (a soft deep boom), the squish of a heavy gummy body, a slow jelly quiver, a hint
    // of the cup-seal film's tick. Played slowly (rate 0.45 to 0.9), so everything is higher than it ends up
    thud() {
        const x = buf(0.8), p = rnd(0.92, 1.08);
        addThump(x, 0, 62 * p, 1.2, 24, 0.5, 0.9, 7);
        addThump(x, 0.004, 120 * p, 0.8, 34, 0.25, 0.7, 15);
        addNoise(x, 0, 0.2, 0.8, (t) => Math.min(1, t / 0.01) * Math.exp(-t * 15), [['lp', 700, 0.8]]);
        addTone(x, 0.03, 0.4, (t) => 95 * p * (1 + 0.06 * Math.sin(TAU * 7 * t)) * (1 - 0.1 * t), 0.35, dec(8, 0.01));
        addNoise(x, 0, 0.006, 0.25, dec(500), [['bp', 1700 * p, 1]]);
        biquad(x, 'hp', 28, 0.7); biquad(x, 'lp', 3500, 0.7);
        return norm(x, 0.6, 0.1);
    },
    // the Mochi Muncher's chomp (played at half speed, so everything here is an octave higher than it ends up): the soft dough closing
    // (a low thump, a squish), two little teeth, the chewing (two squelchy bubbles), the mouth coming open again with a wet smack and a pop
    crunch() {
        const x = buf(0.6), p = rnd(0.94, 1.06);
        addThump(x, 0, 96 * p, 1.0, 36, 0.3, 0.65, 12);
        addNoise(x, 0, 0.22, 0.6, (t) => Math.min(1, t / 0.012) * Math.exp(-t * 13) * (0.65 + 0.35 * Math.sin(TAU * 21 * t)), [['lp', 1300 * p, 0.8]]);
        addNoise(x, 0.018, 0.008, 0.28, dec(500), [['bp', 2100 * p, 0.9], ['lp', 4500, 0.7]]);
        addNoise(x, 0.05, 0.008, 0.2, dec(500), [['bp', 2500 * p, 0.9], ['lp', 4500, 0.7]]);
        blip(x, 0.11, 140 * p, 0.11, 0.55, 1.2); blip(x, 0.22, 170 * p, 0.1, 0.4, 1.3);
        addNoise(x, 0.34, 0.06, 0.3, dec(40, 0.002), [['hp', 900, 0.7], ['lp', 4500, 0.7]]);
        pop(x, 0.36, 520 * p, 0.35);
        biquad(x, 'hp', 40, 0.7); biquad(x, 'lp', 6000, 0.7);
        return norm(x, 0.5, 0.08);
    },
    // a soft step on plastic keys: a rubber sole's dull thump, the keycap's tick and its hollow ring, a breath of squeak now and then
    tap(i) {
        const x = buf(0.13), p = rnd(0.9, 1.12);
        addThump(x, 0, 150 * p, 0.5, 70, 0.08, 0.8, 50);
        addNoise(x, 0, 0.01, 0.5, dec(800, 0.0004), [['bp', 1700 * p, 1]]);
        addPartial(x, 0, 1150 * p, 0.12, 140, 0.0002); addPartial(x, 0, 2300 * p, 0.05, 200, 0.0002);
        addNoise(x, 0, 0.02, 0.3, dec(140, 0.0005), [['lp', 800 * p, 0.7]]);
        if (i % 3 === 2) addNoise(x, 0.045, 0.006, 0.2, dec(700), [['bp', 2100 * p, 1]]);
        biquad(x, 'hp', 60, 0.7);
        return norm(x, 0.3, 0.02);
    },
    // Slurpzilla: a straw sucking air up (a whistly sweep), a wet gulp and another, the burble of the cup, a goofy "mwaaah" and a little
    // "bwuh" over it, a big bubble popping at the end
    roar() {
        const x = buf(1.5), p = rnd(0.95, 1.05);
        slurp(x, 0, 0.62, 700 * p, 2600 * p, 0.9);
        glug(x, 0.52, 0.14, 330 * p, 0.8); glug(x, 0.66, 0.12, 380 * p, 0.5);
        blub(x, 0.68, 0.55, 190 * p, 0.45, 17);
        for (let k = 0; k < 10; k++) blip(x, 0.7 + k * 0.05 + rnd(0, 0.03), rnd(180, 650) * p, rnd(0.03, 0.07), rnd(0.15, 0.4), rnd(1, 2.2));
        cartoonVoice(x, 0.76, 0.6, 140 * p, 230 * p, 0.45);
        cartoonVoice(x, 1.0, 0.3, 150 * p, 95 * p, 0.3, [480, 1000]);
        pop(x, 1.3, 430 * p, 0.6);
        biquad(x, 'hp', 40, 0.7); biquad(x, 'lp', 6500, 0.7);
        return norm(x, 0.42, 0.14);
    },
    // a soft airy whoosh: breath through a wide sliding band, a hush of air above it and a low breath under
    whoosh() {
        const x = buf(0.55), p = rnd(0.92, 1.08);
        swish(x, 0, 0.45, 500 * p, 2400 * p, 1.3, 1, 0.08);
        swish(x, 0.03, 0.4, 2800, 1200, 0.9, 0.16);
        addNoise(x, 0, 0.42, 0.18, (t, l) => hump(t, l), [['lp', 300, 0.8]]);
        biquad(x, 'hp', 60, 0.7);
        return norm(x, 0.4, 0.1, 0.01);
    },
    // the syrup: a thick plop (a low tone sagging and springing back), the squelch of it closing over, stretchy strands of sticky ticks
    // thinning out, slow fat bubbles, one last bubble popping
    splash() {
        const x = buf(1.0), p = rnd(0.92, 1.08);
        addTone(x, 0, 0.28, (t) => 230 * p * (1 - 0.45 * Math.sin(Math.PI * Math.min(1, t / 0.22))) * (1 + 0.05 * Math.sin(TAU * 20 * t)), 0.7, (t, l) => hump(t, l));
        addThump(x, 0, 70 * p, 0.7, 28, 0.35, 0.7, 10);
        addNoise(x, 0.004, 0.4, 0.45, (t) => Math.min(1, t / 0.01) * Math.exp(-t * 6) * (0.65 + 0.35 * Math.sin(TAU * 15 * t)), [['lp', 900, 0.8]]);
        for (let k = 0; k < 16; k++) { const at = 0.12 + Math.pow(k / 16, 1.3) * 0.62; addNoise(x, at + rnd(0, 0.02), 0.004, 0.2 * (1 - k / 22), dec(1200), [['bp', rnd(1800, 4200), 1.3]]); }
        for (let k = 0; k < 6; k++) blip(x, 0.1 + k * rnd(0.07, 0.1), rnd(150, 350) * p, rnd(0.07, 0.1), rnd(0.18, 0.3), 1.4);
        pop(x, 0.8, 600 * p, 0.5);
        biquad(x, 'hp', 35, 0.7);
        return norm(x, 0.5, 0.15);
    },
};
const COUNT = { thud: 3, crunch: 3, tap: 5, roar: 2, whoosh: 4, splash: 3 };

// ----- the effects sfx plays -----
const FXM = {
    // the sweetest: a bubble popping, a run up a bright major chord on kalimba tines and a marimba under them, a glint of glockenspiel
    reward() {
        const x = buf(1.5);
        pop(x, 0, 760, 0.5); pop(x, 0.2, 900, 0.3); pop(x, 0.33, 1200, 0.25);
        [79, 84, 88, 91, 96].forEach((n, i) => { tine(x, 0.04 + i * 0.075, n, 0.72 - 0.04 * i, 1.1); if (i < 3) mallet(x, 0.04 + i * 0.075, n - 12, 0.35, 0.8); });
        glock(x, 0.36, 103, 0.15, 1.1); addSparkle(x, 0.22, 0.8, 0.09);
        return norm(x, 0.19, 0.2);
    },
    // a door passed: a bubble popping, three quick tines up a major chord, a glock glint
    trophy() {
        const x = buf(1.0);
        pop(x, 0, 820, 0.55);
        [88, 91, 96].forEach((n, i) => tine(x, 0.04 + i * 0.05, n, 0.78, 0.8));
        glock(x, 0.16, 100, 0.12, 0.8); addSparkle(x, 0.1, 0.5, 0.08);
        return norm(x, 0.17, 0.14);
    },
    // slurped: a wet SPLAT (a slap of water sliding down, a soft thump, a few drops), a boing springing out of it and a slide-whistle
    // "wheeoop" falling away: a pratfall, not a scare
    caught() {
        const x = buf(1.1);
        swish(x, 0, 0.16, 2200, 350, 1.2, 0.7);
        addNoise(x, 0, 0.18, 0.7, (t) => Math.min(1, t / 0.004) * Math.exp(-t * 18), [['lp', 2200, 0.8]]);
        addThump(x, 0, 110, 1.0, 40, 0.2, 0.7, 14);
        for (let k = 0; k < 3; k++) blip(x, 0.05 + 0.04 * k, rnd(500, 900), 0.04, 0.2, 1.2);
        boing(x, 0.1, 250, 0.7, 0.55);
        addTone(x, 0.62, 0.38, (t) => 900 * Math.pow(300 / 900, t / 0.38) * (1 + 0.03 * Math.sin(TAU * 9 * t)), 0.18, (t, l) => hump(t, l));
        biquad(x, 'hp', 30, 0.7); biquad(x, 'lp', 6500, 0.7);
        return norm(x, 0.3, 0.15);
    },
    // a portal: a soft airy swirl rising, three bubbles climbing, a glint of glockenspiel at its end
    whoosh() {
        const x = buf(0.8);
        swish(x, 0, 0.6, 350, 2400, 2, 1, 0.1);
        swish(x, 0.05, 0.5, 2400, 5200, 1.2, 0.2);
        [84, 88, 91].forEach((n, i) => blip(x, 0.18 + i * 0.07, midi(n - 12), 0.07, 0.25, 1));
        glock(x, 0.3, 96, 0.14, 0.5); addSparkle(x, 0.28, 0.35, 0.07);
        return norm(x, 0.12, 0.12, 0.01);
    },
    // knocked out by a hazard: a cartoon "pew" falling, a bonk, a little boing and three marimba notes sinking ("aww")
    zap() {
        const x = buf(0.95);
        addTone(x, 0, 0.22, (t) => 2400 * Math.pow(380 / 2400, t / 0.22) * (1 + 0.05 * Math.sin(TAU * 30 * t)), 0.4, (t, l) => Math.min(1, t / 0.004) * (1 - t / l));
        addThump(x, 0.1, 140, 0.8, 40, 0.2, 0.6, 20);
        boing(x, 0.12, 330, 0.4, 0.4);
        [84, 79, 72].forEach((n, i) => mallet(x, 0.3 + i * 0.12, n, 0.5, 0.6));
        biquad(x, 'lp', 8500, 0.7);
        return norm(x, 0.22, 0.14);
    },
    // a win: a run up on electric piano and kalimba, then a big sweet chord (piano, a soft pad, glock) and a shower of bubble pops
    win() {
        const x = buf(2.0);
        [72, 76, 79, 84, 88, 91].forEach((n, i) => { epNote(x, 0.04 + i * 0.065, n, 0.5, 0.9); tine(x, 0.04 + i * 0.065, n + 12, 0.25, 1.0); });
        for (const n of [60, 64, 67, 72, 76]) padNote(x, 0.5, n, 1.0, 0.3);
        for (const n of [72, 76, 79, 84]) epNote(x, 0.5, n, 0.5, 1.4);
        glock(x, 0.5, 96, 0.18, 1.4); glock(x, 0.55, 100, 0.14, 1.3);
        pop(x, 0.5, 900, 0.3); for (let k = 0; k < 4; k++) pop(x, 0.56 + k * 0.08 + rnd(0, 0.04), rnd(700, 1600), rnd(0.15, 0.3));
        addSparkle(x, 0.45, 1.0, 0.08);
        return norm(x, 0.3, 0.3);
    },
    // a run begins: a round bubbly bloop, a bright major chord stab, a glint, a swirl of air going by
    go() {
        const x = buf(1.2);
        addThump(x, 0, 58, 1.4, 30, 0.35, 1.0, 9); pop(x, 0, 500, 0.6);
        for (const n of [60, 64, 67, 72]) epNote(x, 0, n, 0.5, 0.8);
        tine(x, 0.05, 96, 0.4, 0.9); glock(x, 0.12, 91, 0.14, 0.9);
        swish(x, 0.05, 0.5, 300, 2400, 1.8, 0.4, 0.1);
        return norm(x, 0.3, 0.2);
    },
    // back in the game: three bubbles climbing, glockenspiel notes running up a major chord after them, glitter
    respawn() {
        const x = buf(0.95);
        [300, 420, 600].forEach((f, i) => blip(x, i * 0.1, f, 0.12, 0.5, 1.2));
        [84, 88, 91, 96, 100].forEach((n, i) => glock(x, 0.2 + i * 0.05, n, 0.34, 0.6));
        addSparkle(x, 0.2, 0.5, 0.08);
        return norm(x, 0.15, 0.12);
    },
    revive() {
        const x = buf(1.1);
        [280, 380, 520, 760].forEach((f, i) => blip(x, i * 0.08, f, 0.11, 0.45, 1.2));
        [72, 76, 79, 84, 88, 91].forEach((n, i) => { tine(x, 0.2 + i * 0.055, n + 12, 0.55, 1.0); if (i % 2 === 0) epNote(x, 0.2 + i * 0.055, n, 0.3, 0.8); });
        for (const n of [60, 64, 67]) padNote(x, 0.3, n, 0.5, 0.2);
        addSparkle(x, 0.2, 0.6, 0.09);
        return norm(x, 0.235, 0.14);
    },
    // a Level: marimba and glock up two octaves of a major chord, a held sweet chord, a shower of pops, glitter
    levelup() {
        const x = buf(2.0);
        [72, 76, 79, 84, 88, 91, 96, 100].forEach((n, i) => { mallet(x, i * 0.06, n - 12, 0.55, 0.9); glock(x, i * 0.06, n, 0.12, 0.8); });
        for (const n of [72, 76, 79, 84]) epNote(x, 0.5, n, 0.45, 1.5);
        for (const n of [60, 67, 72, 76]) padNote(x, 0.5, n, 1.0, 0.22);
        [96, 100, 103].forEach((n) => glock(x, 0.52, n, 0.16, 1.4));
        for (let k = 0; k < 6; k++) pop(x, 0.45 + k * 0.08 + rnd(0, 0.05), rnd(700, 1700), rnd(0.15, 0.3));
        addSparkle(x, 0.4, 1.0, 0.1);
        return norm(x, 0.23, 0.3);
    },
    // a Rebirth: higher, bigger: the arpeggio racing up three octaves, a huge chord, a shower of boba popping
    rankup() {
        const x = buf(2.6);
        [60, 64, 67, 72, 76, 79, 84, 88, 91, 96].forEach((n, i) => { mallet(x, i * 0.058, n - 12, 0.5, 1.0); glock(x, i * 0.058, n, 0.13, 1.0); });
        for (const n of [60, 67, 72, 76, 79]) epNote(x, 0.62, n, 0.4, 1.8);
        for (const n of [48, 55, 60, 64, 67]) padNote(x, 0.62, n, 1.6, 0.25);
        [96, 100, 103, 108].forEach((n) => glock(x, 0.66, n, 0.16, 1.8));
        for (let k = 0; k < 14; k++) pop(x, 0.65 + Math.pow(k / 14, 1.2) * 1.1 + rnd(0, 0.04), rnd(600, 1800), rnd(0.15, 0.35));
        addSparkle(x, 0.55, 1.4, 0.12);
        return norm(x, 0.215, 0.4);
    },
    // Wins ticking into the counter: a little bubble blip, a woody tick and a kalimba tine
    tick() {
        const x = buf(0.3);
        blip(x, 0, 700, 0.05, 0.5, 1.2);
        addNoise(x, 0, 0.004, 0.4, dec(1800), [['bp', 3600, 1.2]]);
        tine(x, 0, 88, 0.6, 0.35);
        return norm(x, 0.15, 0.04);
    },
};
const WET = { reward: 1, trophy: 1, whoosh: 1, win: 1, go: 1, respawn: 1, revive: 1, levelup: 1, rankup: 1 };

// ----- the ambient bed (22.05 kHz is plenty: it is all low and soft) -----
// bed: a stereo loop, `L` s, that joins itself: a soft murmur (a low-passed hush that swells now and then: whole numbers of cycles in the
// loop) with a faint fizz above it, and bubbles popping up through it, a few a second, now and then a big slow one. The bubbles are
// written round the loop's end (so they never show a seam); the murmur's seam is a cross-fade of the tail into the head.
function bubbleBed(L) {
    const X = 1.5, n = Math.round((L + X) * SR), nL = Math.round(L * SR), xn = Math.round(X * SR), out = [];
    for (let c = 0; c < 2; c++) {
        const x = new Float32Array(n);
        for (let i = 0; i < n; i++) x[i] = nz();
        const w1 = TAU / L, ph = c * 1.3, low = Float32Array.from(x), hi = Float32Array.from(x);
        biquad(low, 'lp', 520, 0.8); biquad(hi, 'bp', 2600, 0.9);
        rmsTo(low, 0.33); rmsTo(hi, 0.33);
        for (let i = 0; i < n; i++) { const t = i / SR; x[i] = low[i] * (0.4 + 0.16 * Math.sin(w1 * 2 * t + ph)) + hi[i] * 0.05 * (0.5 + 0.5 * Math.sin(w1 * 3 * t + 1 + ph)); }
        const y = new Float32Array(nL);
        for (let i = 0; i < nL; i++) { if (i < xn) { const u = i / xn; y[i] = x[i] * Math.sin(u * Math.PI / 2) + x[nL + i] * Math.cos(u * Math.PI / 2); } else y[i] = x[i]; }
        // the bubbles
        const small = Math.round(L * 16), fat = Math.round(L * 0.6);
        for (let k = 0; k < small + fat; k++) {
            const big = k >= small, f0 = big ? rnd(150, 340) : rnd(260, 950), len = big ? rnd(0.08, 0.16) : rnd(0.025, 0.07), a = big ? rnd(0.15, 0.36) : rnd(0.1, 0.4), i0 = Math.floor(rnd(0, 1) * nL), m = Math.round(len * SR), kk = 5 / len;
            for (let i = 0, p = 0; i < m; i++) { const t = i / SR; p += TAU * f0 * (1 + 1.2 * Math.min(1, t / len)) / SR; y[(i0 + i) % nL] += Math.sin(p) * a * Math.exp(-t * kk) * Math.min(1, t / 0.002); }
        }
        out.push(y);
    }
    // to the old bed's loudness (an rms of 0.15 over both channels), its peaks no higher than full scale
    let e = 0, pk = 0;
    for (const y of out) for (let i = 0; i < y.length; i++) { e += y[i] * y[i]; const v = Math.abs(y[i]); if (v > pk) pk = v; }
    const rms = Math.sqrt(e / (out.length * out[0].length)), k = Math.min(rms > 0 ? 0.15 / rms : 0, pk > 0 ? 1 / pk : 0);
    for (const y of out) for (let i = 0; i < y.length; i++) y[i] *= k;
    return out;
}
// ice cubes clinking in a glass: two to four glassy ticks a moment apart, each with its ring and the dull knock of the ice
function iceClink(v) {
    const L = [0.55, 0.7, 0.45, 0.6][v % 4], cnt = [3, 4, 2, 3][v % 4], x = buf(L);
    for (let k = 0, t = 0; k < cnt; k++, t += rnd(0.05, 0.16)) {
        const f = rnd(2500, 5200), a = rnd(0.5, 1) * Math.pow(0.8, k);
        addNoise(x, t, 0.003, a * 0.8, dec(1400), [['bp', f * 1.2, 1.2]]);
        for (const [m, pa, d] of [[1, 1, 38], [1.51, 0.5, 52], [2.2, 0.28, 70]]) addPartial(x, t, f * m * rnd(0.98, 1.02), a * pa * 0.35, d * rnd(0.8, 1.2), 0.0002);
        addPartial(x, t, rnd(850, 1400), a * 0.2, 90, 0.0004);
    }
    biquad(x, 'lp', 9000, 0.7);
    return norm(x, 1, 0.08);
}
// a cup set down on the counter: the tock of it, the ceramic ringing, a tick of the saucer
function cupClink(v) {
    const x = buf(0.5), f = [1250, 1480][v % 2] * rnd(0.95, 1.05);
    addNoise(x, 0, 0.004, 0.7, dec(1100), [['bp', 2600, 1]]);
    addThump(x, 0, 190, 0.3, 90, 0.05, 0.4, 70);
    for (const [m, a, d] of [[1, 1, 16], [2.76, 0.45, 26], [5.4, 0.15, 40]]) addPartial(x, 0.004, f * m, a * 0.4, d, 0.0003);
    addNoise(x, 0.09, 0.003, 0.25, dec(1300), [['bp', 3400, 1.2]]);
    return norm(x, 1, 0.1);
}

// ----- the bank -----
// jobs: [kind, key, how many]
export function fkJobs(low) {
    const j = [];
    for (const k of Object.keys(MK)) j.push(['asmr', k, low ? Math.max(1, Math.ceil(COUNT[k] / 2)) : COUNT[k]]);
    for (const k of Object.keys(FXM)) j.push(['fx', k, 1]);
    j.push(['amb', 'bed', 1], ['amb', 'ice', low ? 2 : 4], ['amb', 'cup', low ? 1 : 2]);
    return j;
}
// one job made: an array of variations, each an array of channels
export function fkMake(kind, key, n) {
    const out = [];
    const sr = kind === 'amb' ? 22050 : 44100;
    SR = sr;
    try {
        for (let i = 0; i < n; i++) {
            if (kind === 'asmr') out.push([MK[key](i)]);
            else if (kind === 'fx') out.push([FXM[key]()]);
            else if (key === 'bed') out.push(bubbleBed(14));
            else if (key === 'ice') out.push([iceClink(i)]);
            else out.push([cupClink(i)]);
        }
    } finally { SR = 44100; }
    return { sr, list: out };
}
export const fkWet = (name) => !!WET[name];
export const fkHas = (kind, key) => (kind === 'asmr' ? !!MK[key] : kind === 'fx' ? !!FXM[key] : true);
// everything at once (what the worker runs)
export function fkAll(low) {
    const bank = { asmr: {}, fx: {}, amb: {} };
    for (const [kind, key, n] of fkJobs(low)) bank[kind][key] = fkMake(kind, key, n);
    return bank;
}
