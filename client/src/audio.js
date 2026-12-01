// Procedural soundtrack, effects and the ambient bed of Tapioca Keys, the bubble-tea shop (Web Audio, no asset files).
//
// Music, two songs of our own:
// - "Pip's Tea Time" ('plaza': the lobby, the Tea House): a cosy, bouncy café tune in F major at 96 BPM with a little swing, sixteen bars in
//   four. A marimba sings the tune over a soft round bass, an electric piano (a soft FM tine) comping chords, brushed drums (a soft kick,
//   the brush on two and four, a shaker). The second eight bars start a fourth up (on Bb), sing longer notes and the piano breaks its
//   chords into eighths, so the loop doesn't wear. The full band adds a pizzicato on two and four, bubbles popping up the chords, a kalimba
//   an octave up on the long notes, a rim click and more echo.
// - "Boba Rush" ('run', also 'climb': the course): an upbeat pop-chiptune in G major at 128 BPM, eight bars (G, D, Em, C, then G, D, C, D).
//   A punchy bass, a kick, claps, hats; a glockenspiel plays the hook (a square lead joins it in the second four bars) over bright
//   synth-pluck arpeggios. The chase, and the Sugar Rush (intensity 2), go double time: sixteenth hats and arpeggios, synth stabs, claps
//   rolling through the last bar, a riser through the last two bars into a crash on the downbeat.
// Each song is rendered once in the background into a loop per intensity (an OfflineAudioContext), levelled to a known loudness and
// soft-limited, and plays from those (see "the songs as loops"): the loops are cross-faded as the intensity changes and the notes are
// never built at play time. Their instruments are synthesised a note at a time, sample by sample, the first time a note is needed.
//
// The ambient bed of the course (a gentle bubbling, now and then a distant ice clink or a cup set down) and the big effects (Slurpzilla's
// slurp, the Mochi Muncher's chomp, Gummo's footfall, the bubble-pop chimes, the comic splat...) are made in fk-sound.js (off the page's
// thread, in a worker) and played from buffers; the footsteps, key clicks and the rest of the effects are asmr.js's, played from buffers
// too. playAsmr and sfx look in the Tapioca Keys' bank first.
import { asmrBuffer, fxBuffer, fxWet } from './asmr.js';
import { fkJobs, fkMake, fkWet } from './fk-sound.js';

let ctx = null, master, comp, musicBus, musicOut, duckFilter, sfxBus, fxSend, asmrBus, reverb, roomVerb, delay, panL, panR, ambBus;
let meter = null;
let musicOn = false, schedTimer = null, seqStep = 0, nextTime = 0, ducked = false;
const settings = { music: 0.5, sfx: 0.8, asmr: 0.9, master: 1, muted: false, off: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('tpk1_audio') || '{}')); } catch (e) { /* defaults */ }

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
let intensity = 1;
// 0 calm (before GO), 1 running, 2 a chaser close behind
export function setMusicIntensity(k) { intensity = Math.max(0, Math.min(2, k | 0)); }

// a stereo pan into a bus (where there's no panner: the bus itself)
function panner(c, to, v) { if (!c.createStereoPanner) return to; const p = c.createStereoPanner(); p.pan.value = v; p.connect(to); return p; }
// a soft clip for the very last stage (nothing leaves above full scale): linear to 0.8, then a smooth bend towards 1
function softClipCurve() {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }
    return c;
}
export function initAudio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 1.0;
    const clip = ctx.createWaveShaper(); clip.curve = softClipCurve();
    comp.connect(master).connect(clip).connect(ctx.destination);
    meter = ctx.createAnalyser(); meter.fftSize = 2048; master.connect(meter);
    musicBus = ctx.createGain();
    duckFilter = ctx.createBiquadFilter(); duckFilter.type = 'lowpass'; duckFilter.frequency.value = 20000; duckFilter.Q.value = 0.5;
    const warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 9500; warm.Q.value = 0.3;
    musicOut = ctx.createGain();
    musicBus.connect(warm).connect(duckFilter).connect(musicOut).connect(comp);
    panL = panner(ctx, musicBus, -0.4); panR = panner(ctx, musicBus, 0.4);
    sfxBus = ctx.createGain(); sfxBus.connect(comp);
    asmrBus = ctx.createGain(); asmrBus.connect(comp);
    // the ambient bed: under the music (so a menu's muffle and the music's volume are its too)
    ambBus = ctx.createGain(); ambBus.gain.value = 1; ambBus.connect(musicBus);
    applyVolumes();
    reverb = ctx.createConvolver(); reverb.buffer = makeIR(ctx, 1.8, 3, true);
    const revGain = ctx.createGain(); revGain.gain.value = 0.3;
    reverb.connect(revGain).connect(musicBus);
    // the room the effects ring on in (the café's tiled walls): every effect that wants it sends into it through one gain
    roomVerb = ctx.createConvolver(); roomVerb.buffer = makeIR(ctx, 1.4, 3, true);
    const roomGain = ctx.createGain(); roomGain.gain.value = 0.25;
    roomVerb.connect(roomGain).connect(sfxBus);
    fxSend = ctx.createGain(); fxSend.gain.value = 0.8; fxSend.connect(roomVerb);
    delay = ctx.createDelay(1);
    // a dotted eighth of the café tune (the song that plays live while its loops are still rendering)
    delay.delayTime.value = 0.46875;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 3200;
    const dlGain = ctx.createGain(); dlGain.gain.value = 0.2;
    delay.connect(dlf).connect(fb).connect(delay);
    dlf.connect(dlGain).connect(musicBus);
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend(); else if (!away) ctx.resume();
    });
    startFk();
}
function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    // (the Sound button: everything off)
    const m = (settings.master ?? 1) * (settings.off ? 0 : 1);
    musicOut.gain.setTargetAtTime(settings.muted ? 0 : settings.music * 1.5 * m * (ducked ? 0.6 : 1), t, 0.08);
    sfxBus.gain.setTargetAtTime(settings.sfx * m, t, 0.05);
    asmrBus.gain.setTargetAtTime((settings.asmr ?? 1) * 1.1 * m, t, 0.05);
}
function save() { try { localStorage.setItem('tpk1_audio', JSON.stringify(settings)); } catch (e) { /* ignore */ } }
export function getVolumes() { return { ...settings }; }
export function setVolume(kind, v) { settings[kind] = Math.max(0, Math.min(1, v)); save(); applyVolumes(); }
export function toggleMusic() { settings.muted = !settings.muted; save(); applyVolumes(); return !settings.muted; }
export const musicMuted = () => !!settings.muted;
// the HUD's Sound button: every sound off (music, footsteps, effects), or back on
export function toggleSound() { settings.off = !settings.off; save(); applyVolumes(); return !settings.off; }
export const soundOff = () => !!settings.off;
// Browsers keep audio off until a click or key press: every gesture retries until it's running
// scrolled out of view, or the connection's gone: silence until told otherwise
let away = false;
export function audioAway(on) { away = !!on; if (!ctx) return; if (away) ctx.suspend(); else if (!document.hidden) ctx.resume(); }
export function resumeAudio() { if (away) return; initAudio(); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); if (ctx && !musicOn && wantMusic) startMusic(); }
const level = () => { if (!meter) return 0; const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); return +p.toFixed(3); };
export const audioDebug = () => ({
    peak: level(), state: ctx && ctx.state, musicOn, settings: { ...settings }, intensity, song: nameOf(song),
    loops: { plaza: !!loops.plaza, run: !!loops.run, climb: !!loops.run }, loopStats, player: player ? nameOf(player.song) + ':' + player.k : '',
    voices: { asmr: voices, fx: fxVoices },
    fk: { bank: fkState, asmr: Object.keys(fkReady.asmr).length + Object.keys(fk.asmr).length, fx: Object.keys(fkReady.fx).length + Object.keys(fk.fx).length, amb: Object.keys(fkReady.amb).length + Object.keys(fk.amb).length },
    ambient: { want: ambWant, wind: !!bed, bed: !!bed, events: ambEvents },
});
export const audioSuspended = () => !ctx || ctx.state !== 'running';
// Menus open: the music goes muffled and a little quieter
export function setMusicDuck(on) {
    if (!ctx || on === ducked) return;
    ducked = on;
    duckFilter.frequency.setTargetAtTime(on ? 900 : 20000, ctx.currentTime, 0.12);
    applyVolumes();
}

// ----- the instruments -----
// Each note of each instrument is synthesised sample by sample the first time it's asked for, at the rate it plays at (the loops'
// while they render, the device's live), and kept. A note in play is then a buffer source and a gain, not a dozen oscillators,
// filters and envelopes.
const TAU = Math.PI * 2;
const kitCache = new Map();
function kit(name, n, len) {
    const sr = ctx.sampleRate, key = name + n + ':' + (len ? len.toFixed(3) : '') + '@' + sr;
    let b = kitCache.get(key);
    if (!b) {
        const x = SYN[name](n, sr, len);
        b = ctx.createBuffer(1, x.length, sr);
        b.copyToChannel(x, 0);
        kitCache.set(key, b);
    }
    return b;
}
// a note: a buffer from t at a gain into a bus (the music's by default), some of it into the reverb and the echo. Notes at the same gain
// into the same bus with the same sends share one gain node (and its sends): a note is then one buffer source, which keeps the graph a
// loop is rendered from (and the main thread's work to build it) a third of the size
const groups = new WeakMap();
function group(out, gain, wet, echo) {
    let m = groups.get(out);
    if (!m) groups.set(out, (m = new Map()));
    const key = gain + '|' + (wet || 0) + '|' + (echo || 0);
    let g = m.get(key);
    if (!g) {
        g = ctx.createGain(); g.gain.value = gain; g.connect(out);
        if (wet) send(g, reverb, wet);
        if (echo) send(g, delay, echo);
        m.set(key, g);
    }
    return g;
}
function voice(buf, t, gain, out, wet, echo) {
    const src = ctx.createBufferSource(), g = group(out || musicBus, gain, wet, echo);
    src.buffer = buf; src.connect(g);
    src.start(Math.max(0, t));
    return g;
}
function send(g, to, amt) { if (amt >= 1) g.connect(to); else { const s = ctx.createGain(); s.gain.value = amt; g.connect(s).connect(to); } }
// a decaying sine added into x from `at` s: f Hz, amplitude a, dying away at d per second (a running recurrence, not a sin() a sample)
function partial(x, sr, f, a, d, at) {
    if (f >= sr * 0.45) return;
    const w = TAU * f / sr, c = 2 * Math.cos(w), e = Math.exp(-d / sr);
    let s1 = 0, s2 = -Math.sin(w), env = a;
    for (let i = Math.round((at || 0) * sr); i < x.length && env > 1e-5; i++) { x[i] += s1 * env; const s0 = c * s1 - s2; s2 = s1; s1 = s0; env *= e; }
}
// noise between lo and hi Hz, from `at` s for len s, amplitude a dying away at d per second (an attack of att s)
function hiss(x, sr, at, len, a, d, lo, hi, att) {
    const i0 = Math.round(at * sr), n = Math.round(len * sr), cl = 1 - Math.exp(-TAU * lo / sr), ch = 1 - Math.exp(-TAU * Math.min(hi, sr * 0.45) / sr), e = Math.exp(-d / sr), A = (att || 0) * sr;
    let l1 = 0, l2 = 0, h1 = 0, h2 = 0, env = a;
    for (let i = 0; i < n && i0 + i < x.length; i++, env *= e) {
        const w = Math.random() * 2 - 1;
        l1 += (w - l1) * cl; l2 += (l1 - l2) * cl; h1 += (w - l2 - h1) * ch; h2 += (h1 - h2) * ch;
        x[i0 + i] += h2 * env * (i < A ? i / A : 1);
    }
}
// the finish: an attack of att s, a short fade at the end, the peak at 1
function fin(x, sr, att) {
    let m = 0;
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
    const k = m > 0 ? 1 / m : 0, A = Math.max(1, Math.round(att * sr)), F = Math.min(x.length, Math.round(sr * 0.015));
    for (let i = 0; i < x.length; i++) x[i] *= k * (i < A ? (i + 1) / A : 1) * (i >= x.length - F ? (x.length - i) / F : 1);
    return x;
}
// a band-limited saw's correction at its jump (polyBLEP)
const blep = (p, dt) => (p < dt ? ((p /= dt), p + p - p * p - 1) : p > 1 - dt ? ((p = (p - 1) / dt), p * p + p + p + 1) : 0);
// a resonant low-pass (a state-variable filter): const lp = svf(); lp.set(cutoff, rate, q) now and then; y = lp.run(x) a sample
function svf() {
    let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
    return {
        set(fc, sr, q) { const g = Math.tan(Math.PI * Math.min(fc, sr * 0.45) / sr); a1 = 1 / (1 + g * (g + 1 / q)); a2 = g * a1; a3 = g * a2; },
        run(v) { const v3 = v - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; return v2; },
    };
}
// the same filter as a band-pass (a vowel's formant)
function svfBP() {
    let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0, k = 1;
    return {
        set(fc, sr, q) { const g = Math.tan(Math.PI * Math.min(fc, sr * 0.45) / sr); k = 1 / q; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; },
        run(v) { const v3 = v - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; return v1 * k; },
    };
}
const SYN = {
    // ---- the café tune's band ----
    // an electric piano (a soft FM tine): a sine carrier and a sine modulator at the same pitch, the modulation dying away (the hammer's
    // little bark, then the mellow bell) and a faint tine seven times up, ringing T s
    ep(n, sr, T) {
        const f = midi(n), R = T || 1.3, N = Math.round(sr * R), x = new Float32Array(N), w = TAU * f / sr, ke = Math.exp(-4.2 / R / sr), kI = Math.exp(-6.5 / sr);
        for (let i = 0, e = 1, I = 1.3; i < N; i++, e *= ke, I *= kI) { const ph = w * i; x[i] = Math.sin(ph + (I + 0.18) * Math.sin(ph)) * e; }
        partial(x, sr, f * 7, 0.07, 36 / R);
        return fin(x, sr, 0.004);
    },
    // a marimba bar struck with a soft mallet: its round fundamental, the bar's second mode two octaves up (gone quickly), the mallet's knock
    mba(n, sr, T) {
        const f = midi(n), R = T || 0.9, x = new Float32Array(Math.round(sr * R)), d = 6 / R;
        partial(x, sr, f, 1, d); partial(x, sr, f * 4, 0.3, d * 3.2); partial(x, sr, f * 9.9, 0.06, d * 7);
        hiss(x, sr, 0, 0.008, 0.25, 300, 700, 2600, 0.0006);
        return fin(x, sr, 0.001);
    },
    // a kalimba's tine: a clean sine, a bright metallic overtone that goes at once, the thumb's tick, ringing T s
    kal(n, sr, T) {
        const f = midi(n), R = T || 1.2, x = new Float32Array(Math.round(sr * R)), d = 5.2 / R;
        partial(x, sr, f, 1, d); partial(x, sr, f * 2, 0.16, d * 2); partial(x, sr, f * 5.4, 0.13, d * 6); partial(x, sr, f * 8.2, 0.04, d * 10);
        hiss(x, sr, 0, 0.004, 0.2, 900, 3500, 9000, 0.0002);
        return fin(x, sr, 0.0008);
    },
    // a soft round bass: a sine and its octave, a little pitch drop on the pluck, dying away over T s
    sbass(n, sr, T) {
        const f = midi(n), R = T || 0.5, N = Math.round(sr * R), x = new Float32Array(N), k = Math.exp(-5.5 / R / sr);
        for (let i = 0, ph = 0, e = 1; i < N; i++, e *= k) { const t = i / sr; ph += TAU * f * (1 + 0.05 * Math.exp(-t * 45)) / sr; x[i] = (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.06 * Math.sin(3 * ph)) * e * Math.min(1, t / 0.004); }
        return fin(x, sr, 0.002);
    },
    // a plucked string, pizzicato (Karplus-Strong: a fractional delay, the loop's averaging filter taking the highs off as it rings) with the
    // body's thump under it, ringing T s
    pizz(n, sr, T) {
        const f = midi(n), R = T || 0.4, L = Math.round(sr * R), D = sr / f - 0.5, N = Math.floor(D), fr = D - N, rho = Math.pow(0.001, 1 / (f * R)), cut = 1 - Math.exp(-TAU * Math.min(f * 6, 2600) / sr);
        const ex = new Float32Array(N + 1), y = new Float32Array(L);
        let lp = 0, mean = 0;
        for (let i = 0; i <= N; i++) { lp += (Math.random() * 2 - 1 - lp) * cut; ex[i] = lp; mean += lp / (N + 1); }
        for (let i = 0; i < L; i++) { const j = i - N; y[i] = (i <= N ? ex[i] - mean : 0) + (j >= 2 ? rho * 0.5 * ((1 - fr) * y[j] + y[j - 1] + fr * y[j - 2]) : 0); }
        let m = 0; for (let i = 0; i < L; i++) m = Math.max(m, Math.abs(y[i]));
        for (let i = 0; i < L; i++) y[i] /= m || 1;
        partial(y, sr, f, 0.5, 26); partial(y, sr, f * 2, 0.12, 40);
        return fin(y, sr, 0.0004);
    },
    // a bubble: a sine that chirps up fast as it pops and dies (n its pitch, before the chirp)
    bub(n, sr, T) {
        const f = midi(n), R = T || 0.16, N = Math.round(sr * R), x = new Float32Array(N);
        for (let i = 0, ph = 0; i < N; i++) { const t = i / sr; ph += TAU * f * (1 + (1 - Math.exp(-t * 30))) / sr; x[i] = Math.sin(ph) * Math.exp(-t * 20) * Math.min(1, t / 0.002); }
        return fin(x, sr, 0.001);
    },
    // brushes on a snare: a swish of noise, a slow front, dying away (0 the long sweep, 1 a short soft one)
    brush(v, sr) { v %= 2; const L = v ? 0.14 : 0.22, x = new Float32Array(Math.round(sr * L)); hiss(x, sr, 0, L, 1, v ? 26 : 15, 1800, 8500, v ? 0.012 : 0.02); return fin(x, sr, 0.004); },
    // a kick drum: 0 soft and round (the café), 1 punchy, with a click (the rush): a sine falling into its note
    kick(v, sr) {
        v %= 2;
        const N = Math.round(sr * (v ? 0.32 : 0.4)), x = new Float32Array(N);
        for (let i = 0, ph = 0; i < N; i++) { const t = i / sr; ph += TAU * (v ? 48 + 130 * Math.exp(-t * 38) : 52 + 70 * Math.exp(-t * 28)) / sr; x[i] = Math.sin(ph) * Math.exp(-t * (v ? 11 : 9)) * Math.min(1, t / 0.0015); }
        if (v) hiss(x, sr, 0, 0.012, 0.35, 250, 1200, 5000, 0.0003); else hiss(x, sr, 0, 0.02, 0.1, 150, 300, 1500, 0.002);
        return fin(x, sr, 0.001);
    },
    // a cross-stick: a woody click and its hollow knock
    rim(v, sr) {
        const x = new Float32Array(Math.round(sr * 0.09));
        partial(x, sr, 1700, 0.5, 170); partial(x, sr, 3100, 0.3, 230); partial(x, sr, 880, 0.3, 120);
        hiss(x, sr, 0, 0.01, 0.6, 400, 1500, 6000, 0.0002);
        return fin(x, sr, 0.0003);
    },
    // a shaker or a hat: 0 a closed hat, 1 an open one, 2 a soft shaker (a breath of noise with a soft front)
    shk(v, sr) {
        v %= 3;
        const L = [0.07, 0.3, 0.12][v], x = new Float32Array(Math.round(sr * L));
        hiss(x, sr, 0, L, 1, [80, 12, 34][v], [6500, 5000, 3200][v], [11000, 11000, 9000][v], [0.001, 0.003, 0.01][v]);
        return fin(x, sr, 0.002);
    },
    // ---- the rush's band ----
    // a glockenspiel bar: a bright strike, its overtones (not in tune with it: the sparkle) going before the fundamental does
    glock(n, sr, T) {
        const f = midi(n), R = T || 0.8, x = new Float32Array(Math.round(sr * R)), d = 6.5 / R;
        partial(x, sr, f, 1, d); partial(x, sr, f * 2.756, 0.34, d * 2.2); partial(x, sr, f * 5.404, 0.12, d * 4.6);
        hiss(x, sr, 0, 0.003, 0.15, 1500, 4000, 9000, 0.0002);
        return fin(x, sr, 0.0007);
    },
    // a synth pluck: a narrow pulse (a quarter) through a resonant low-pass that snaps shut, ringing T s (the arpeggios)
    pls(n, sr, T) {
        const f = midi(n), R = T || 0.2, N = Math.round(sr * (R + 0.02)), x = new Float32Array(N), lp = svf(), dt = f / sr;
        for (let i = 0, p = 0; i < N; i++) {
            const t = i / sr;
            if ((i & 7) === 0) lp.set(700 + 5200 * Math.exp(-t * 26), sr, 1.1);
            p += dt; if (p >= 1) p -= 1;
            let q = p + 0.25; if (q >= 1) q -= 1;
            x[i] = lp.run((2 * p - 1 - blep(p, dt)) - (2 * q - 1 - blep(q, dt))) * Math.exp(-t * 8 / R) * Math.min(1, t / 0.002);
        }
        return fin(x, sr, 0);
    },
    // a square lead (the chiptune's voice, its edge rising with the glockenspiel's sine): a square and a quarter pulse, a vibrato that comes in late, a bright low-pass, held len s
    lead(n, sr, len) {
        const f = midi(n), N = Math.round(sr * (len + 0.06)), x = new Float32Array(N), lp = svf();
        for (let i = 0, p = 0; i < N; i++) {
            const t = i / sr, d = f * (1 + 0.006 * Math.sin(TAU * 5.5 * t) * Math.min(1, Math.max(0, (t - 0.1) / 0.15))) / sr;
            if ((i & 15) === 0) lp.set(2400 + 1800 * Math.min(1, t / 0.05), sr, 0.8);
            p += d; if (p >= 1) p -= 1;
            let q = p + 0.5, r = p + 0.25; if (q >= 1) q -= 1; if (r >= 1) r -= 1;
            const sq = (2 * q - 1 - blep(q, d)) - (2 * p - 1 - blep(p, d)), pu = (2 * r - 1 - blep(r, d)) - (2 * p - 1 - blep(p, d));
            x[i] = lp.run(sq * 0.6 + pu * 0.4) * Math.min(1, t / 0.004) * (0.78 + 0.22 * Math.exp(-t * 8)) * (t > len ? Math.exp(-(t - len) * 45) : 1);
        }
        return fin(x, sr, 0);
    },
    // a punchy bass: a saw through a low-pass that snaps shut, a sine under it, T s
    pbass(n, sr, T) {
        const f = midi(n), R = T || 0.2, N = Math.round(sr * R), x = new Float32Array(N), lp = svf(), dt = f / sr, w = TAU * f / sr;
        for (let i = 0, p = 0; i < N; i++) {
            const t = i / sr;
            if ((i & 7) === 0) lp.set(420 + 2600 * Math.exp(-t * 34), sr, 1.4);
            p += dt; if (p >= 1) p -= 1;
            x[i] = (-lp.run(2 * p - 1 - blep(p, dt)) * 0.8 + 0.55 * Math.sin(w * i)) * Math.exp(-t * 3.5 / R) * Math.min(1, t / 0.0015);
        }
        return fin(x, sr, 0.001);
    },
    // a chord stab: two saws a few cents apart through a bright low-pass that snaps shut, held len s
    stab(n, sr, len) {
        const f = midi(n), x = new Float32Array(Math.round(sr * (len + 0.08))), lp = svf(), dt = f / sr;
        for (let i = 0, p1 = 0, p2 = 0.4; i < x.length; i++) {
            const t = i / sr;
            if ((i & 15) === 0) lp.set(1400 + 3600 * Math.exp(-t * 20), sr, 0.9);
            p1 += dt * 1.004; p2 += dt * 0.996; if (p1 >= 1) p1 -= 1; if (p2 >= 1) p2 -= 1;
            const s = (2 * p1 - 1 - blep(p1, dt)) + (2 * p2 - 1 - blep(p2, dt));
            x[i] = lp.run(s) * Math.min(1, t / 0.004) * Math.exp(-t * 3.5 / len) * (t > len ? Math.exp(-(t - len) * 60) : 1);
        }
        return fin(x, sr, 0);
    },
    // a clap: three quick bursts of noise a hair apart and the room's tail after them
    clap(v, sr) {
        const x = new Float32Array(Math.round(sr * 0.28));
        for (const [at, a] of [[0, 0.7], [0.011, 0.8], [0.022, 0.9]]) hiss(x, sr, at, 0.012, a, 260, 800, 3800, 0.0008);
        hiss(x, sr, 0.032, 0.24, 0.8, 20, 700, 3200, 0.001);
        return fin(x, sr, 0.0008);
    },
    // a riser: a saw gliding up three octaves, a band of noise sweeping up, chopped faster and faster (a snare roll), loudest at the very
    // end (len s)
    rise(v, sr, len) {
        const N = Math.round(sr * len), x = new Float32Array(N), lp = svf(), bp = svfBP();
        for (let i = 0, p = 0, r = 0; i < N; i++) {
            const u = i / N, dt = 220 * Math.pow(2, 3 * u) / sr;
            if ((i & 15) === 0) { lp.set(300 + 6500 * u * u, sr, 0.8); bp.set(500 * Math.pow(14, u), sr, 1.8); }
            p += dt; if (p >= 1) p -= 1;
            r += (6 + 22 * u * u) / sr; if (r >= 1) r -= 1;
            x[i] = (lp.run(2 * p - 1 - blep(p, dt)) * 0.45 + bp.run(Math.random() * 2 - 1) * 1.6) * u * u * (r < 0.55 ? 1 : 0.3);
        }
        return fin(x, sr, 0.05);
    },
    // a crash cymbal (the downbeat after the riser): a hiss that rings on, its first strike
    crash(v, sr) {
        const x = new Float32Array(Math.round(sr * 1.8));
        hiss(x, sr, 0, 1.8, 1, 2.8, 4200, 11000, 0.002); hiss(x, sr, 0, 0.08, 0.6, 30, 2500, 9000, 0.0005);
        return fin(x, sr, 0.001);
    },
};

// ----- the two songs -----
// the chords: a root (the bass's), the notes of the electric piano's voicing (they move a step or two from chord to chord), the chord's
// notes up high (the plucks, the bubbles and the arpeggios), and the notes of the synth stabs
const CH = {
    // "Pip's Tea Time", in F major (F is Fmaj7, Dm Dm7, Gm Gm7, C7, Am Am7, Bb Bbmaj7)
    F: { r: 41, ep: [53, 57, 60, 64], up: [69, 72, 76, 81] }, Dm: { r: 38, ep: [53, 57, 60, 62], up: [69, 72, 74, 77] },
    Gm: { r: 43, ep: [53, 58, 62, 67], up: [70, 74, 77, 79] }, C7: { r: 48, ep: [52, 58, 60, 64], up: [67, 70, 72, 76] },
    Am: { r: 45, ep: [55, 60, 64, 69], up: [69, 72, 76, 79] }, Bb: { r: 46, ep: [53, 57, 62, 65], up: [70, 74, 77, 81] },
    // "Boba Rush", in G major (I, V, vi, IV)
    rG: { r: 43, up: [67, 71, 74, 79], st: [62, 67, 71] }, rD: { r: 50, up: [66, 69, 74, 78], st: [62, 66, 69] },
    rEm: { r: 40, up: [64, 67, 71, 76], st: [64, 67, 71] }, rC: { r: 48, up: [64, 67, 72, 76], st: [60, 64, 67] },
};
const SONGS = {
    // the lobby: "Pip's Tea Time": 96 BPM in four with a little swing, sixteen bars. spb: steps (sixteenths) a bar, delay: the echo's length
    // in steps (a dotted eighth)
    plaza: {
        bpm: 96, spb: 16, bars: 16, delay: 3, pre: 32,
        // the first eight bars (A), then eight that start a fourth up and sing longer notes (B)
        harm: ['F', 'Dm', 'Gm', 'C7', 'F', 'Am', 'Bb', 'C7', 'Bb', 'C7', 'Am', 'Dm', 'Gm', 'C7', 'F', 'C7'],
        // the marimba's tune: [step, note, steps long]
        lead: [
            [[0, 72, 4], [4, 69, 2], [6, 72, 2], [8, 74, 6], [14, 72, 2]], [[0, 69, 4], [4, 65, 2], [6, 69, 2], [8, 72, 6], [14, 69, 2]],
            [[0, 70, 4], [4, 67, 2], [6, 70, 2], [8, 74, 4], [12, 72, 2], [14, 70, 2]], [[0, 67, 2], [2, 70, 2], [4, 72, 4], [8, 70, 2], [10, 67, 2], [12, 64, 4]],
            [[0, 72, 4], [4, 69, 2], [6, 72, 2], [8, 77, 6], [14, 76, 2]], [[0, 76, 4], [4, 72, 2], [6, 69, 2], [8, 72, 4], [12, 69, 2], [14, 72, 2]],
            [[0, 74, 4], [4, 70, 2], [6, 74, 2], [8, 77, 6], [14, 74, 2]], [[0, 76, 4], [4, 72, 2], [6, 70, 2], [8, 67, 2], [10, 70, 2], [12, 72, 4]],
            [[0, 77, 6], [6, 74, 2], [8, 70, 4], [12, 74, 4]], [[0, 76, 6], [6, 72, 2], [8, 67, 4], [12, 72, 4]],
            [[0, 81, 6], [6, 79, 2], [8, 76, 4], [12, 72, 4]], [[0, 77, 4], [4, 74, 2], [6, 77, 2], [8, 81, 6], [14, 79, 2]],
            [[0, 79, 4], [4, 77, 2], [6, 74, 2], [8, 70, 4], [12, 74, 2], [14, 77, 2]], [[0, 79, 2], [2, 82, 2], [4, 81, 2], [6, 79, 2], [8, 76, 4], [12, 72, 2], [14, 70, 2]],
            [[0, 77, 6], [6, 76, 2], [8, 72, 4], [12, 69, 4]], [[0, 70, 2], [2, 67, 2], [4, 70, 2], [6, 72, 2], [8, 74, 4], [12, 72, 4]],
        ],
        // each loop's loudness (rms): the core band and the full one
        rms: [0.033, 0.035], reverb: 0.42,
    },
    // the course: "Boba Rush": 128 BPM in four, eight bars
    run: {
        bpm: 128, spb: 16, bars: 8, delay: 3, pre: 16,
        harm: ['rG', 'rD', 'rEm', 'rC', 'rG', 'rD', 'rC', 'rD'],
        // the hook (a glockenspiel, and a square lead in the second half): [step, note, steps long]
        lead: [
            [[0, 79, 3], [3, 76, 3], [6, 74, 2], [8, 76, 4], [12, 74, 2], [14, 71, 2]], [[0, 78, 3], [3, 74, 3], [6, 78, 2], [8, 81, 4], [12, 78, 2], [14, 74, 2]],
            [[0, 79, 3], [3, 76, 3], [6, 71, 2], [8, 74, 4], [12, 76, 2], [14, 79, 2]], [[0, 79, 2], [2, 76, 2], [4, 72, 4], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
            [[0, 83, 3], [3, 79, 3], [6, 74, 2], [8, 79, 4], [12, 83, 2], [14, 86, 2]], [[0, 81, 3], [3, 78, 3], [6, 74, 2], [8, 78, 4], [12, 81, 2], [14, 78, 2]],
            [[0, 84, 3], [3, 79, 3], [6, 76, 2], [8, 79, 4], [12, 84, 2], [14, 83, 2]], [[0, 81, 2], [2, 78, 2], [4, 74, 2], [6, 78, 2], [8, 81, 4]],
        ],
        rms: [0.026, 0.032, 0.036], reverb: 0.3,
    },
};
// (other names main.js may ask for: the course is the run, and an old race's climb is too)
SONGS.climb = SONGS.run;
let song = SONGS.plaza, songNext = SONGS.plaza, STEP = 60 / song.bpm / 4;
// 'plaza' (the lobby) or 'run' / 'climb' (the course): the song changes at the next bar
export function setMusicMode(name) { if (SONGS[name]) { songNext = SONGS[name]; ambWant = SONGS[name] === SONGS.run; } }
function playStep(s, t) {
    const sg = song, bar = Math.floor(s / sg.spb) % sg.bars, i = s % sg.spb;
    if (sg === SONGS.plaza) plazaStep(bar, i, t, intensity); else runStep(bar, i, t, intensity);
}
// the café tune. The core band (0, and the only loop on Low): the soft bass, the electric piano's comping (in the first eight bars chord
// stabs on the one, the "and" of two and the "and" of three; in the second eight a broken chord in eighths), the marimba's tune, brushes
// (a soft kick on the one and three and now and then the "and" of three, the brush on two and four, a shaker on the off-beats). The full band (1): the shaker in eighths, a
// pizzicato plucking the chord on two and four, bubbles popping up the chord (in the first eight where the tune holds a long note, then
// on the off sixteenths), a kalimba an octave up on the long notes of the second eight, a rim click closing each four bars, more echo.
// The off-beat eighths are late by SWING of a sixteenth: the tune's little swing
const SWING = 0.35, ARP = [0, 1, 2, 3, 2, 3, 1, 2];
function plazaStep(bar, i, t, k) {
    const sg = SONGS.plaza, ch = CH[sg.harm[bar]], B = bar >= 8, ts = i % 4 === 2 ? t + STEP * SWING : t;
    // the bass: the root, the fifth on the "and" of two, the octave on three, a fifth on the "and" of four every other bar
    if (i === 0) voice(kit('sbass', ch.r, 0.6), t, 0.15, musicBus);
    if (i === 6) voice(kit('sbass', ch.r + 7, 0.3), ts, 0.1, musicBus);
    if (i === 8) voice(kit('sbass', ch.r + 12, 0.4), t, 0.08, musicBus);
    if (i === 14 && bar % 2) voice(kit('sbass', ch.r + 7, 0.3), ts, 0.07, musicBus);
    // the electric piano
    if (!B) {
        if (i === 0) ch.ep.forEach((n, j) => voice(kit('ep', n, 1.2), t + j * 0.012, 0.05, panL, 0.35));
        if (i === 6) for (let j = 1; j < 4; j++) voice(kit('ep', ch.ep[j], 0.5), ts + j * 0.01, 0.044, panL, 0.35);
        if (i === 10) for (const j of [1, 3]) voice(kit('ep', ch.ep[j], 0.5), ts, 0.038, panL, 0.35);
    } else if (i % 2 === 0) voice(kit('ep', ch.ep[ARP[i >> 1]], 0.7), ts, 0.05, i % 4 ? panR : panL, 0.35);
    // the marimba's tune
    for (const [s0, n, len] of sg.lead[bar]) if (s0 === i) {
        voice(kit('mba', n, len > 4 ? 1.1 : 0.7), ts, 0.1, musicBus, 0.3, k ? 0.18 : 0.1);
        if (k && B && len >= 6) voice(kit('kal', n + 12, 1.3), ts, 0.075, panR, 0.5, 0.2);
    }
    // the brushed drums
    if (i === 0 || i === 8 || (i === 10 && bar % 2)) voice(kit('kick', 0), ts, i === 10 ? 0.07 : 0.1, musicBus);
    if (i === 4 || i === 12) voice(kit('brush', 0), t, 0.035, musicBus);
    if (i % 2 === 0 && (k || i % 4 === 2)) voice(kit('shk', 2), ts, i % 4 === 2 ? 0.02 : 0.012, i % 4 ? panR : panL);
    if (!k) return;
    // the full band
    if (i === 4) voice(kit('pizz', ch.up[1] - 12, 0.3), t, 0.15, panR, 0.2);
    if (i === 12) voice(kit('pizz', ch.up[2] - 12, 0.3), t, 0.14, panR, 0.2);
    if (i === 14 && bar % 4 === 3) voice(kit('rim', 0), ts, 0.04, panL);
    if (!B) { if ((bar === 0 || bar === 1 || bar === 4 || bar === 6) && (i === 11 || i === 13)) voice(kit('bub', ch.up[i === 11 ? 2 : 3] - 12, 0.16), t, 0.09, i === 11 ? panL : panR, 0.5); }
    else if (i % 4 === 1) voice(kit('bub', ch.up[((i >> 2) + bar) & 3] - 12, 0.16), t, 0.08, i % 8 === 1 ? panL : panR, 0.5);
}
// the rush. The core band (0, and the only loop on Low): the punchy bass (on the one, the "and" of two, three and the "and" of four), the
// kick on one and three, the clap on two and four, a hat on the "and" of two and four, the glockenspiel's hook. Running (1): the bass in
// eighths with the octave jumping on the off-beats, the kick on every beat, a hat on every off-beat, an arpeggio in eighths, the square
// lead joining the hook in the second four bars. The chase or the Sugar Rush (2): double time (sixteenth hats with the open ones on the
// off-beats, sixteenth arpeggios, a kick on the "and" of two and of three, a ghost clap before the next one, synth stabs on the off-beats),
// the square lead the whole way round, claps rolling through the last bar, and a riser through the last two bars into a crash on the
// downbeat
function runStep(bar, i, t, k) {
    const sg = SONGS.run, ch = CH[sg.harm[bar]], r = ch.r, last = bar === 7, four = i % 4 === 0;
    // the bass
    if (k ? i % 2 === 0 : i === 0 || i === 6 || i === 8 || i === 14) voice(kit('pbass', r + ((k ? i % 4 === 2 : i === 14) ? 12 : 0), 0.2), t, 0.085, musicBus);
    // the drums
    if (four && (k || i % 8 === 0)) voice(kit('kick', 1), t, 0.115, musicBus);
    if (k === 2 && (i === 6 || i === 10)) voice(kit('kick', 1), t, i === 10 ? 0.07 : 0.05, musicBus);
    if (k === 2 && i === 14 && !last) voice(kit('clap', 0), t, 0.028, panL, 0.2);
    if (i === 4 || i === 12) voice(kit('clap', 0), t, k ? 0.05 : 0.04, musicBus, 0.2);
    if (k === 2 && last && i >= 13) voice(kit('clap', 0), t, 0.022 + (i - 12) * 0.006, i % 2 ? panL : panR, 0.2);
    if (k === 2) voice(kit('shk', i % 4 === 2 ? 1 : 0), t, i % 4 === 2 ? 0.016 : 0.008, i % 2 ? panR : panL);
    else if (i % 4 === 2 && (k || i % 8 === 6)) voice(kit('shk', k ? 1 : 0), t, 0.014, panR);
    // the arpeggio: sixteenths in the chase, eighths running
    if (k === 2 || (k === 1 && i % 2 === 0)) voice(kit('pls', ch.up[ARP[k === 2 ? i & 7 : i >> 1]], 0.2), t, four ? 0.105 : 0.075, i % 2 ? panR : panL, 0.2);
    // the stabs
    if (k === 2 && (i === 6 || i === 14)) for (const n of ch.st) voice(kit('stab', n, 0.14), t, 0.055, musicBus, 0.3);
    // the hook
    for (const [s0, n, len] of sg.lead[bar]) if (s0 === i) {
        voice(kit('glock', n, len > 3 ? 0.7 : 0.45), t, 0.105, musicBus, 0.3, 0.14);
        if (k === 2 || (k === 1 && bar >= 4)) voice(kit('lead', n, len * STEP * 0.9), t, 0.042, panR, 0.2);
    }
    // the riser and the crash that lands it
    if (k === 2 && i === 0) { if (bar === 6) voice(kit('rise', 0, STEP * 32 - 0.1), t, 0.1, musicBus, 0.3); if (bar === 0) voice(kit('crash', 0), t, 0.1, musicBus, 0.2); }
}

// ----- the songs as loops -----
// Every part repeats after the song's bars, so each song is rendered once per intensity (in the background, an
// OfflineAudioContext) into a loop, and the loops play from buffers, in step, crossfading as the
// intensity changes. Played live, a note at a time, a song builds a hundred-odd audio nodes a second: a few
// percent of every frame on a weak laptop's main thread, and the audio thread's work on top.
// Until a song's loops are ready it plays live, as it always did.
const LOOP_RATE = 24000;
const loopSteps = (sg) => sg.spb * sg.bars;
const KS = { plaza: [0, 1], run: [0, 1, 2] };
const loops = { plaza: null, run: null };
let player = null;     // the loops playing: { song, srcs, gains, k }
const nameOf = (sg) => (sg === SONGS.run ? 'run' : 'plaza');
// the loop for an intensity: the nearest one rendered so far
const loopK = (sg, k) => Math.min(k, (loops[nameOf(sg)] || KS[nameOf(sg)]).length - 1);
function scheduler() {
    ambTick();
    while (nextTime < ctx.currentTime + 0.2) {
        // (no live notes: the next song waits until its loops are ready, the one playing carries on)
        if (seqStep % song.spb === 0 && song !== songNext && (liveMusic || loops[nameOf(songNext)])) {
            // the new song from its first bar; the old one's loops stop there
            song = songNext; STEP = 60 / song.bpm / 4; seqStep = 0;
            delay.delayTime.setValueAtTime(STEP * song.delay, Math.max(ctx.currentTime, nextTime));
            if (player) stopPlayer(nextTime);
        }
        if (player && globalThis.__ovtLegacy) stopPlayer(nextTime);
        // more of this song's loops ready since it started: picked up at the bar line, seamlessly
        if (player && seqStep % song.spb === 0 && loops[nameOf(song)] && loops[nameOf(song)].length > player.srcs.length) stopPlayer(nextTime);
        if (!player && loops[nameOf(song)] && seqStep % song.spb === 0 && !globalThis.__ovtLegacy) startPlayer(nextTime, (seqStep % loopSteps(song)) * STEP);
        if (!player && liveMusic) playStep(seqStep, nextTime);
        nextTime += STEP;
        seqStep++;
    }
    if (player) {
        const k = Math.min(loopK(song, intensity), player.gains.length - 1);
        if (k !== player.k) { player.k = k; player.gains.forEach((g, i) => g.gain.setTargetAtTime(i === k ? 1 : 0, ctx.currentTime, 0.12)); }
    }
}
function startPlayer(t, offset) {
    const k = loopK(song, intensity), srcs = [], gains = [];
    loops[nameOf(song)].forEach((buf, i) => {
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = buf; src.loop = true;
        g.gain.value = i === k ? 1 : 0;
        src.connect(g).connect(musicBus);
        src.start(t, offset);
        srcs.push(src); gains.push(g);
    });
    player = { song, srcs, gains, k };
}
function stopPlayer(t) {
    for (const g of player.gains) { g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.06); }
    for (const src of player.srcs) src.stop(t + 0.08);
    player = null;
}
// a room's reverb from noise: dying away (decay: how fast), and if dark the highs dying faster than the rest
function makeIR(c, secs, decay, dark) {
    const len = Math.round(c.sampleRate * secs), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
            const u = i / len, w = Math.random() * 2 - 1;
            // (a one-pole low-pass that closes as the tail goes: 9 kHz down to 1.2 kHz)
            if (dark) { const k = 1 - Math.exp(-TAU * (9000 * Math.pow(0.133, Math.min(1, u * 1.4))) / c.sampleRate); lp += (w - lp) * k; d[i] = lp * Math.pow(1 - u, decay) * 1.6; } else d[i] = w * Math.pow(1 - u, decay);
        }
    }
    return b;
}
// the idle time left before the next frame; a game using all of every frame (a weak laptop) has none,
// so then a short slice every tenth of a second
const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback((d) => r(d), { timeout: 100 }) : setTimeout(() => r(null), 50)));
// behind the loading screen the loops get big slices (nothing else is drawing yet); in play, idle moments only
let loadingFast = false;
// (on Low, what the loading screen didn't finish waits for the first 20 s of play: a player's first moments stay smooth)
let holdUntil = 0;
const slice = () => (loadingFast ? new Promise((r) => setTimeout(() => r({ fast: true }), 0)) : performance.now() < holdUntil ? new Promise((r) => setTimeout(r, holdUntil - performance.now())).then(idle) : idle());
let loopIR = null;
// One song at one intensity: its bars after a run-up (the end of the loop, so the loop starts with its own last notes' echoes still
// ringing, as it will when it goes round), the notes laid out a few at a time in idle moments (each instrument's notes synthesised as
// they're first needed), then the loop kept, levelled to the song's loudness and soft-limited (nothing in it near full scale).
// QA: how long each loop took (the notes laid out on the main thread, in ms; its slices; the audio rendering) and how loud it is
const loopStats = [];
async function renderLoop(sg, k) {
    const w0 = performance.now(); let js = 0, slices = 0;
    const LS = loopSteps(sg), PRE = sg.pre;
    const step = 60 / sg.bpm / 4, len = Math.round(LS * step * LOOP_RATE), pre = Math.round(PRE * step * LOOP_RATE);
    const oc = new OfflineAudioContext(2, pre + len, LOOP_RATE);
    const bus = oc.createGain(); bus.connect(oc.destination);
    const rv = oc.createConvolver(); rv.buffer = loopIR || (loopIR = makeIR(oc, 1.8, 3, true));
    const rg = oc.createGain(); rg.gain.value = sg.reverb; rv.connect(rg).connect(bus);
    // the echo, in time with the song
    const dl = oc.createDelay(1); dl.delayTime.value = step * sg.delay;
    const fb = oc.createGain(); fb.gain.value = 0.3;
    const lf = oc.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 3200;
    const dg = oc.createGain(); dg.gain.value = 0.2;
    dl.connect(lf).connect(fb).connect(dl); lf.connect(dg).connect(bus);
    const pl = panner(oc, bus, -0.4), pr = panner(oc, bus, 0.4);
    for (let s = -PRE; s < LS;) {
        const d = await slice(), until = performance.now() + (d && d.fast ? 12 : d && !d.didTimeout ? Math.min(6, Math.max(1, d.timeRemaining() - 1)) : 2);
        // the note builders draw on these: pointed at the offline graph while they build, all in one go
        // (the live music never sees them)
        const live = { ctx, musicBus, reverb, delay, panL, panR, song, STEP, intensity };
        ctx = oc; musicBus = bus; reverb = rv; delay = dl; panL = pl; panR = pr; song = sg; STEP = step; intensity = k;
        const j0 = performance.now(); slices++;
        try { do { playStep((s + LS) % LS, (s + PRE) * step); s++; } while (s < LS && performance.now() < until); } finally { ({ ctx, musicBus, reverb, delay, panL, panR, song, STEP, intensity } = live); }
        js += performance.now() - j0;
    }
    const r0 = performance.now(), out = await oc.startRendering();
    const L = out.getChannelData(0).subarray(pre, pre + len), R = out.getChannelData(1).subarray(pre, pre + len);
    // levelled: the rms (as the ear hears it: the low end below 120 Hz counted for little) to the song's, then a soft knee from 0.55 so no
    // peak goes near full scale
    let e = 0;
    for (const src of [L, R]) { const a = 1 / (1 + TAU * 120 / LOOP_RATE); let y = 0, xp = 0; for (let i = 0; i < len; i++) { y = a * (y + src[i] - xp); xp = src[i]; e += y * y; } }
    const rms = Math.sqrt(e / (2 * len)), gain = rms > 0 ? sg.rms[k] / rms : 1, knee = 0.55;
    const loop = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: LOOP_RATE });
    let peak = 0;
    for (let c = 0; c < 2; c++) {
        const src = c ? R : L, dst = loop.getChannelData(c);
        for (let i = 0; i < len; i++) { let v = src[i] * gain; const a = Math.abs(v); if (a > knee) v = Math.sign(v) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); dst[i] = v; if (Math.abs(v) > peak) peak = Math.abs(v); }
    }
    loopStats.push({ song: nameOf(sg), k, secs: +(len / LOOP_RATE).toFixed(1), js: Math.round(js), slices, render: Math.round(performance.now() - r0), wall: Math.round(performance.now() - w0), rms: sg.rms[k], peak: +peak.toFixed(3), gain: +gain.toFixed(2) });
    return loop;
}
// (QA) a rendered loop's samples, left and right
export function musicDump(name, k) { const b = loops[name === 'climb' ? 'run' : name] && loops[name === 'climb' ? 'run' : name][k]; return b ? [b.getChannelData(0).slice(), b.getChannelData(1).slice()] : null; }
let loopsStarted = false;
// on Low only the first (calm) loop of each song is made: the others are minutes of synthesis in a weak device's idle moments,
// and megabytes of notes for the garbage collector, all while you play (the song keeps one mood instead of rising with the chase)
let loopsMax = 9;
export function musicLite(on) { loopsMax = on ? 1 : 9; }
// on a slow device (Low quality) the music waits for its loops in silence rather than being played note by note
let liveMusic = true;
export function allowLiveMusic(on) { liveMusic = !!on; }
// each instrument's synthesis run once first on a throwaway note, a slice each, so its code is warmed up (compiled) before the
// loops need it: a first, slow run in the middle of play would hold a frame up
async function warmKit() { for (const name of Object.keys(SYN)) { await slice(); SYN[name](72, LOOP_RATE, 0.05); } }
async function renderLoops() {
    if (loopsStarted || typeof OfflineAudioContext === 'undefined') return;
    loopsStarted = true;
    try {
        await warmKit();
        // the calmest loop of the song playing now, then the other song's, then the rest: a song plays as soon as
        // it has one (the music starts several times sooner than waiting for all of them)
        const order = nameOf(song) === 'run' ? ['run', 'plaza'] : ['plaza', 'run'];
        for (let i = 0; i < Math.max(KS.plaza.length, KS.run.length) && i < loopsMax; i++) {
            for (const name of order) {
                if (i >= KS[name].length) continue;
                const buf = await renderLoop(SONGS[name], KS[name][i]);
                (loops[name] || (loops[name] = [])).push(buf);
            }
        }
    } catch (e) { console.warn('[music] loops', e); }
    // the notes synthesised for the loops aren't needed again
    for (const key of [...kitCache.keys()]) if (key.endsWith('@' + LOOP_RATE)) kitCache.delete(key);
}
let wantMusic = false;
export function startMusic() {
    wantMusic = true;
    if (!ctx || musicOn) return;
    musicOn = true;
    seqStep = 0; nextTime = ctx.currentTime + 0.1;
    schedTimer = setInterval(scheduler, 30);
    // a few seconds in, not while the game is still settling after loading
    loadingFast = false;
    holdUntil = performance.now() + (loopsMax === 1 ? 20000 : 0);
    if (!loopsStarted) setTimeout(renderLoops, 5000);
}
// while the game loads: the songs' loops start rendering now, in big slices, so the music never has to be
// played note by note (that builds a hundred-odd audio nodes a second: a real cost on a slow phone)
export function prerenderMusic() { if (!ctx || loopsStarted) return; loadingFast = true; renderLoops(); }
export function stopMusic() { musicOn = false; clearInterval(schedTimer); if (player) stopPlayer(ctx.currentTime); stopBed(); }

// =====================================================================================
// The Tapioca Keys' own sounds (fk-sound.js): the big comic effects and the ambient bed. A worker makes them while the page loads; should it
// not start or not answer, they're made here a few at a time in idle moments. Until a sound is ready its asmr.js stand-in plays.
// =====================================================================================
const fk = { asmr: {}, fx: {}, amb: {} }, fkReady = { asmr: {}, fx: {}, amb: {} };
let fkState = '';
function fkAdopt(bank) { for (const kind of Object.keys(fk)) for (const key of Object.keys(bank[kind] || {})) if (!fk[kind][key] && !fkReady[kind][key]) fk[kind][key] = bank[kind][key]; }
async function fkHere(low) {
    fkState = 'idle';
    for (const [kind, key, n] of fkJobs(low)) { if (fk[kind][key] || fkReady[kind][key]) continue; await idle(); fk[kind][key] = fkMake(kind, key, n); }
    fkState = 'done';
}
function startFk() {
    if (fkState) return;
    const low = loopsMax === 1;
    let w = null;
    fkState = 'worker';
    try { w = new Worker(new URL('./fk-sound-worker.js', import.meta.url), { type: 'module' }); } catch (e) { fkHere(low); return; }
    const end = (res) => { clearTimeout(tm); try { w.terminate(); } catch (e) { /* gone */ } if (res) { fkAdopt(res); fkState = 'done'; } else fkHere(low); };
    const tm = setTimeout(() => end(null), 20000);
    w.onmessage = (e) => end(e.data && e.data.bank ? e.data.bank : null);
    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); end(null); };
    w.postMessage({ low });
}
// a sound's AudioBuffer (made from its samples the first time it's wanted; one of its variations by chance)
function fkBuf(kind, key) {
    let list = fkReady[kind][key];
    if (!list) {
        const raw = fk[kind][key];
        if (!raw) return null;
        list = fkReady[kind][key] = raw.list.map((v) => { const b = ctx.createBuffer(v.length, v[0].length, raw.sr); v.forEach((ch, c) => b.copyToChannel(ch, c)); return b; });
        fk[kind][key] = null;
    }
    return list[Math.floor(Math.random() * list.length)];
}
const fkHas = (kind, key) => !!(fkReady[kind][key] || fk[kind][key]);

// ----- the ambient bed of the course: a gentle bubbling, now and then a distant ice clink or a cup set down -----
// (levels are against the music's: the bubbling about eleven decibels under it, the clinks a little above it)
const BED_LEVEL = 0.1, ICE_LEVEL = 0.05, CUP_LEVEL = 0.04;
let ambWant = false, bed = null, ambNext = 0, ambEvents = 0;
function startBed() {
    const b = fkBuf('amb', 'bed');
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = b; src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(BED_LEVEL, t + 4);
    src.connect(g).connect(ambBus);
    src.start(t, Math.random() * b.duration);
    bed = { src, g };
    ambNext = t + 4 + Math.random() * 4;
}
function stopBed() {
    if (!bed || !ctx) { bed = null; return; }
    const w = bed, t = ctx.currentTime;
    bed = null;
    w.g.gain.cancelScheduledValues(t); w.g.gain.setValueAtTime(w.g.gain.value, t); w.g.gain.linearRampToValueAtTime(0, t + 1.8);
    w.src.stop(t + 1.9);
}
// an ice clink or a cup set down from somewhere in the shop: a buffer, a gain, a pan, some of it into the reverb (so it sounds far off)
function ambEvent() {
    const ice = Math.random() < 0.6, b = fkBuf('amb', ice ? 'ice' : 'cup');
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.05;
    src.buffer = b;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = (ice ? ICE_LEVEL : CUP_LEVEL) * (0.6 + Math.random() * 0.4);
    const p = panner(ctx, ambBus, (Math.random() * 2 - 1) * 0.85);
    src.connect(g).connect(p);
    const s = ctx.createGain(); s.gain.value = 0.9; g.connect(s).connect(reverb);
    src.onended = () => { src.disconnect(); g.disconnect(); s.disconnect(); if (p !== ambBus) p.disconnect(); };
    src.start(t);
    ambEvents++;
}
// (every tick of the scheduler: on the course the bubbling fades in and an event comes every so often; off it the bubbling fades out)
function ambTick() {
    if (ambWant && !bed && fkHas('amb', 'bed') && settings.music > 0) startBed();
    else if (!ambWant && bed) stopBed();
    if (bed && ctx.currentTime >= ambNext) { ambEvent(); ambNext = ctx.currentTime + 5 + Math.random() * 8; }
}


// =====================================================================================
// The ASMR sounds: key ('step', 'crunch', 'space', 'land', 'mega'...), gain, rate (pitch), pan -1..1, delay (s)
// =====================================================================================
let voices = 0;
const MAX_VOICES = 22;
export function playAsmr(key, gain, rate, pan, delay) {
    if (!ctx || ctx.state !== 'running' || settings.off || (settings.asmr ?? 1) <= 0 || voices >= MAX_VOICES) return;
    // ('crunch' is the Mochi Muncher's chomp, played slowly (rate 0.5); played at a walking pace it is a soft step on the plastic keys)
    const fkey = key === 'crunch' && (rate || 1) >= 0.75 ? 'tap' : key;
    const b = fkBuf('asmr', fkey) || asmrBuffer(ctx, key);
    if (!b) return;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = rate || 1;
    const g = ctx.createGain();
    g.gain.value = gain ?? 1;
    let out = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    src.connect(g);
    out.connect(asmrBus);
    voices++;
    src.onended = () => { voices--; src.disconnect(); g.disconnect(); if (out !== g) out.disconnect(); };
    src.start(ctx.currentTime + 0.003 + (delay || 0));
}

// =====================================================================================
// Sound effects (sfx(name, arg)): each one made once into a buffer (fk-sound.js's, else asmr.js's, while loading), played as a buffer
// source and a gain, some of it ringing on in the room; arg pitches 'wall' (its combo). The menus, Gems, doors, chests, fanfares,
// the comic splat when you're slurped, races and the rest.
// =====================================================================================
let fxVoices = 0;
const MAX_FX = 12;
const FX_RATE = { wall: (n) => Math.pow(2, (Math.min(12, n || 1) - 1) / 12) };
export function sfx(name, arg) {
    // (a sound asked for while the tab's away would wait, and play with all the others when it's back)
    if (ctx && ctx.state !== 'running') return;
    if (!ctx || settings.off || settings.sfx <= 0 || fxVoices >= MAX_FX) return;
    const own = fkBuf('fx', name), b = own || fxBuffer(ctx, name);
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    if (FX_RATE[name]) src.playbackRate.value = FX_RATE[name](arg);
    src.connect(g).connect(sfxBus);
    if (own ? fkWet(name) : fxWet(name)) g.connect(fxSend);
    fxVoices++;
    src.onended = () => { fxVoices--; src.disconnect(); g.disconnect(); };
    src.start(ctx.currentTime + 0.005);
}
