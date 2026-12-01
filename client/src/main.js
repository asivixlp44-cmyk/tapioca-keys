import { Client } from '@colyseus/sdk';
import { seeAt } from './seethrough.js';
import {
    T, V3, $, canvas, scene, camera, sun, renderer, updateSky, SUN_DIRECTION, GPU_NAME, setMood, setFogScale, updateEffects, floatText, setFloatCap, billboard, prompts, VIEW,
} from './engine.js';
import { S, actions, net, prof } from './state.js';
import { CU, setEpoch, rel } from './clock.js';
import { initAudio, resumeAudio, audioAway, audioDebug, startMusic, sfx, setVolume, audioSuspended, setMusicMode, setMusicIntensity, toggleMusic, playAsmr, prerenderMusic, allowLiveMusic, musicLite } from './audio.js';
import { buildAsmr, adoptAsmr } from './asmr.js';
import * as BX from './bloxity.js';
import { createAvatar, loadBase, packAvatar } from './avatar.js';
import { pad, pollGamepad, onGamepadConnection, rumble } from './gamepad.js';
import { padNav } from './padnav.js';
import * as FX from './fx.js';
import { render, updateFx, setQuality, getQuality, autoQualityAllowed, shadowDue, setResScale, getResScale, fxWarmGroup, fxShowAll, updateAmbient, setSpeedLines, confetti, screenConfetti } from './fx.js';
import { buildHub } from './world.js';
import { pressBegin, pressAt, pressEnd, rideOn, FOOT, KEY_TOP, jellyU, jellyHit } from './keycaps.js';
import { installIcons } from './icons.js';
import * as SH from './shadows.js';
import { chipsWarm, chipsTick } from './bits.js';
import { beginPals, endPals, palsWarm, Team } from './pals.js';
import { Char, pumpAvatars, avatarsPending } from './chars.js';
import { Track, pingSend, onPong, pingEvery } from './smooth.js';
import {
    toast, bigText, popup, notEnough, animateCounters, bump, updateHud, openPanel, panelIs, refreshPanels, closeTop, anyPopup, codeResult, warmPanels,
    levelUp, measureHud, onSpun, askConfirm, flyWins, stepTick, questDone, dashFill, stageBar, walkTop, moreToggle,
    escapedResults, knockFlash, returnFlash,
} from './ui.js';
// (namespaces: shared/ is being remade alongside, and a name missing for a moment mustn't stop the page loading)
import * as CF from '../../shared/config.js';
import * as UIM from './ui.js';
import * as WD from '../../shared/world.js';
import * as SG from '../../shared/stages.js';
import { newBody, stepBody } from '../../shared/physics.js';
const {
    CFG, WORLDS, WALLS_N, POSTS, postOpen, TASKS, QUESTS, UPGRADES, upgradeCost, stepGain, strideOf, jumpPowerOf, stageName, xpNeed, dailyStatus, fmt, clamp, titleOf, rebirthMult,
    worldOpen, worldReb, maxWalk, xpGain, rebirthPct, recLevel, postXp,
} = CF;
const { W, wallZ, northEnd, endPortal, postSpot, postAt, BELT, worldsPortal, trailsSpot, toppingSpot, stageAt, stagePlan, checkpoint, togoPad, doorLimit, ROOM, STAGE_TYPES } = WD;
const { CHASER, pearlHits, pearlSteer } = SG;

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function storageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pause = () => new Promise((r) => setTimeout(r, 0));
const RND = Math.random;
// a dash and a boost together make you go at most this much faster
const BURST = 2.0;

// =====================================================================================
// The world you're in (its doors are always open: nothing holds you back but a giant pearl and Slurpzilla)
// =====================================================================================
let view = null;
const worldOpts = {
    // (the x2 WINS trophy pad in the Tea House: the same offer as its card's)
    w2: () => askW2(),
    // (Pip's cart: its Trails bay and its Toppings bay; the FREE GIFT bag by the spawn; the Rebirth Blender; the Worlds portal)
    trails: () => openPanel('inv', 'trails'),
    shop: () => openPanel('items'),
    gift: () => openPanel('gifts'),
    rebirth: () => openPanel('rebirth'),
    worlds: () => openPanel('worlds'),
    post: (i) => buyPost(i),
};
function buyPost(i) {
    const c = POSTS[i];
    if (!c.gems) return;
    askConfirm('🏃', c.name, 'Running on it gives x' + c.mult + ' Speed a step, for good.', c.gems + ' 💎', () => net.send('post', { i }));
}
function buildView(w) {
    if (view && view.w === w) return view;
    if (view) { view.dispose(); view = null; }
    worldOpts.low = getQuality() === 'low';
    view = buildHub(w, worldOpts);
    P.world = view.T.make();
    setMood(WORLDS[w].mood, true);
    setFogScale(1);
    view.setProgress(S, postOpen);
    view.setBoards(boards);
    return view;
}
function setProgress() { if (view) view.setProgress(S, postOpen); }
// a world switch: behind the fade, built, drawn once with nothing culled (its shaders and textures on the
// graphics card before you see it)
async function drawHidden(group) {
    const culled = [];
    group.traverse((o) => { if ((o.isMesh || o.isPoints) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1200)]); } catch (e) { /* compiles when drawn */ }
    render();
    for (const o of culled) o.frustumCulled = true;
}
async function switchWorld(w, x, z) {
    switching = true;
    holdFpsWatch(6);
    closeTop(); closeTop();
    await fadeOut();
    try { buildView(w); await drawHidden(view.group); } catch (e) { console.error('[world]', e); noteError('[world] ' + (e && e.message)); }
    for (const r of remotes.values()) r.char.setVisible(false);
    switching = false;
    teleport(x, 0, z, Math.PI);
    fadeIn();
    bigText(WORLDS[w].icon + ' ' + WORLDS[w].name.toUpperCase(), '#7af4ff');
}

// =====================================================================================
// You: the shared physics (shared/physics.js) on your screen, every frame
// =====================================================================================
const P = {
    b: newBody(W.spawn.x, 0, W.spawn.z), facing: Math.PI, moving: false, world: null,
    jumpPress: -9, lastJump: -9, minVy: 0, auto: null, frozen: false, snaps: 0, groundY: 0, floatT: -9, sndT: -9, ride: 0, rideT: 0,
    portalAt: -9, endAt: -9, stunUntil: -9, boostUntil: -9, dashUntil: -9, dashReady: 0, holdDash: false, pilotDash: false,
    tread: -1, treadK: 0, treadAcc: 0, treadLast: -1, distAcc: 0, lastX: W.spawn.x, lastZ: W.spawn.z,
    doorT: new Float64Array(WALLS_N).fill(-99), togoAt: -99, v: CFG.walk, stepK: 0,
    vx: 0, vy: 0, vz: 0,
    // knocked out: a short beat (knocked) where the screen holds you where it happened, then you're at the start of your stage; the stage
    // you were last in (archFrom: a step into the next one, past its door's line, is that door passed)
    knocked: false, archFrom: -1, knockAt: 0, knockK: 0, cartIn: [false, false], pilotTogo: -1,
};
// your Custom Speed (this device's: 0 is your top speed, whatever your Level makes it)
S.cs = Math.max(0, Math.round(+(storageGet('tpk1_cs') || 0)) || 0);
const myTeam = new Team();
let me = null, localAvatarReq = 0;
function buildMe() {
    if (me) me.dispose();
    me = new Char({ name: S.name, lv: S.lv, tr: titleOf(S.cleared), labelW: 4.8 });
    if (me.setShoe) me.setShoe(S.shoe || 0);
    setupLocalAvatar();
}
async function setupLocalAvatar() {
    const req = ++localAvatarReq;
    const a = await createAvatar(BX.currentAvatar(), BX.getSkinTextureUrl());
    if (!a) return;
    if (req !== localAvatarReq || !me) { a.dispose(); return; }
    me.wear(a);
    if (me.setShoe) me.setShoe(S.shoe || 0);
}
function syncMyAvatar() {
    const av = BX.currentAvatar();
    if (me && me.blox && av) { me.blox.setProportions(av.proportions); me.blox.setEquipped(av, BX.getSkinTextureUrl()); }
    net.send('avatar', { av: packAvatar(av) });
}
function teleport(x, y, z, yaw) {
    const b = P.b;
    b.x = x; b.y = Math.max(y || 0, 0); b.z = z; b.vx = b.vy = b.vz = 0; b.onGround = true; b.pound = false;
    camSnap = true;
    P.tpN = (P.tpN || 0) + 1;
    P.tread = -1; P.treadK = 0; P.archFrom = stageAt(z);
    P.lastX = x; P.lastZ = z; P.distAcc = 0;
    if (me && me.trail) me.trail.reset();
    if (yaw !== undefined) { P.facing = yaw; cam.yaw = yaw + Math.PI; }
    sendMove(true);
}
const goTo = (to, k) => { if (P.knocked) return; flushSteps(); net.send('warp', { to, k }); };
actions.respawn = () => goTo('spawn');
actions.go = goTo;

// =====================================================================================
// A step: on your screen straight away (its numbers, its sound), on its way to the server a few times a second
// =====================================================================================
const pending = [];
// what's on its way: steps, their Speed (xp: the server's old name for it) and their XP (lx)
const out = { n: 0, post: -1, xp: 0, lx: 0 };
let seq = 0, outAt = 0, lowQ = false;
const speedNow = () => (S.speed || 0) + (S.pendXp || 0);
const fmtNum = (v) => (v >= 1000 ? fmt(v) : String(Math.round(v * 10) / 10));
function panOf(x, z) {
    const dx = x - camera.position.x, dz = z - camera.position.z;
    const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    return clamp((dx * rx + dz * rz) / 40, -0.8, 0.8);
}
function flushSteps() {
    if (out.n) {
        pending.push({ s: ++seq, xp: out.xp, lx: out.lx, n: out.n, post: out.post });
        net.send('step', { n: out.n, post: out.post, s: seq });
        out.n = 0; out.xp = 0; out.lx = 0;
    }
    outAt = performance.now();
}
// a step: +1 Speed and +1 XP (and everything that multiplies them; a treadmill's belt x its own), a "+1" by your feet
function takeStep(post) {
    const t = clockT, b = P.b;
    if ((post !== out.post) && out.n) flushSteps();
    const k = post >= 0 ? POSTS[post].mult : 1, gain = stepGain(S, S.x2, S.world, S.sq) * k, xg = xpGain(S) * (post >= 0 ? postXp(post) : 1);
    out.n++; out.post = post; out.xp += gain; out.lx += xg;
    S.pendXp = (S.pendXp || 0) + gain; S.pendN = (S.pendN || 0) + 1; S.pendLx = (S.pendLx || 0) + xg;
    S.xp = Math.min((S.need || xpNeed(S.lv, S.rebirths)) - 0.01, (S.xp || 0) + xg);
    S.stepsShown = (S.stepsShown || 0) + 1;
    P.stepK = 1;
    stepTick();
    // (the numbers are one instanced glyph sheet, a single draw for them all: one every step, on Low too). Beside you, as the
    // camera sees you, left and right in turn, at chest height: clear of the big words over your head
    if (t - P.floatT > 0.06 && !window.__noFloat) {
        P.floatT = t; P.floatSide = -(P.floatSide || 1);
        const sd = P.floatSide * (2.2 + RND() * 1.6), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
        floatText('+' + fmtNum(gain), post >= 0 ? '#7dff6b' : '#ffffff', FX.tmpV.set(P.vx + rx * sd, P.vy + 3.6 + RND() * 1.8, P.vz + rz * sd), 3, false, 'speed');
    }
    if (out.n >= 12) flushSteps();
}
// DASH: a burst of speed (on a treadmill: hold it to sprint)
function dash() {
    const t = clockT;
    if (P.frozen) return;
    if (P.tread >= 0) { P.sprintAt = t; return; }
    if (t < P.dashReady) return;
    P.dashUntil = t + CFG.dashSecs; P.dashReady = t + CFG.dashCool;
    fovKick = Math.max(fovKick, 5);
    playAsmr('whoosh', 0.5, 1.1 + RND() * 0.1);
    rumble(0.3, 80);
    if (me) me.stretch(0.4);
    FX.ring(FX.tmpV.set(P.b.x, P.b.y + 0.4, P.b.z), 0x7af4ff, 7, 0.35);
}
actions.dash = dash;

// ----- moving -----
// (the same objects every frame: read straight away, never kept)
const meSt = { x: 0, y: 0, z: 0, ry: 0, snapRy: true, air: false, moving: false, speed: 0, vy: 0, jump: false, airJump: false, pose: null, lick: 0, tilt: 0, sprint: false };
const remSt = { x: 0, y: 0, z: 0, ry: 0, air: false, moving: false, speed: 0, vy: 0, far: false, pose: null, lick: 0, sprint: false };
let teamRef = null, teamStr = '';
function updateMe(dt) {
    const t = clockT, b = P.b;
    let f = 0, r = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) r += 1;
    if (keys.KeyA || keys.ArrowLeft) r -= 1;
    f -= touchMove.y + pad.ly; r += touchMove.x + pad.lx;
    // the camera's stick: slow near the middle for aiming, quick at the edge
    if (pad.rx || pad.ry) {
        if (!anyPopup()) { cam.yaw -= pad.rx * Math.abs(pad.rx) * 3.2 * dt * camSens; cam.pitch = clamp(cam.pitch + pad.ry * Math.abs(pad.ry) * 2 * dt * camSens, -0.5, 1.3); }
    }
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    let hold = !!(keys.Space || touchJump || (pad.held.has('A') && !padNav.hud));
    let pressed = t - P.jumpPress < 0.15;
    // the QA autopilot drives instead
    P.pilotDash = false;
    if (P.auto) { const a = pilot(dt); mx = a.mx; mz = a.mz; hold = a.hold; pressed = a.jump; }
    // sent to a treadmill (the Treadmill button): a few steps onto its belt by yourself, unless you steer
    if (P.walkTo) {
        const dx = P.walkTo.x - b.x, dz = P.walkTo.z - b.z, d = Math.hypot(dx, dz);
        if (mx * mx + mz * mz > 0.01 || t > P.walkTo.until || d < 0.6 || postAt(b.x, b.z) >= 0) P.walkTo = null;
        else { mx = dx / d; mz = dz / d; }
    }
    P.frozen = anyPopup() || switching || t < P.stunUntil || P.knocked;
    if (P.frozen) { mx = 0; mz = 0; pressed = false; hold = false; }
    P.moving = mx * mx + mz * mz > 0.01;
    if (P.moving) { b.lastMx = mx; b.lastMz = mz; }
    // steering or jumping steps off the treadmill
    if (P.tread >= 0 && (P.moving || pressed)) { P.tread = -1; P.treadAcc = 0; }
    // holding JUMP keeps jumping
    if (hold && b.onGround && !pressed && t - P.lastJump > 0.12) pressed = true;
    const dashing = t < P.dashUntil, boosted = t < P.boostUntil;
    // (how fast you walk: your Custom Speed, under the top your Level gives; a dash and a boost on top, never past BURST of the top)
    P.v = Math.min(walkTop() * (boosted ? 1.45 : 1) * (dashing ? CFG.dashK : 1), maxWalk(S) * BURST);
    const inp = { mx, mz, jump: pressed, hold, power: jumpPowerOf(S), double: false, speed: P.v / CFG.walk };
    if (!b.onGround) P.minVy = Math.min(P.minVy, b.vy);
    const px = b.x, pz = b.z;
    // your body moves in real time down to 10 frames a second (a slow frame is two steps): the frame clock stops at 20, and
    // below that a weak device would run in slow motion while the Wobblers, on the server's clock, don't
    const dtB = Math.max(dt, Math.min(0.1, frameDt));
    let ev = stepBody(b, inp, dtB > 0.05 ? dtB / 2 : dtB, P.world);
    if (dtB > 0.05) { const ev2 = stepBody(b, inp.jump ? { ...inp, jump: false } : inp, dtB / 2, P.world); if (!ev) ev = ev2; }
    if (ev === 1 || ev === 2) {
        // that press is used up: one press, one jump
        P.jumpPress = -9; P.lastJump = t;
        me.stretch(0.6);
        playAsmr('jump', 0.3, 1.05 + RND() * 0.1);
        P.minVy = 0;
        fovKick = Math.max(fovKick, 2.2);
    } else if (ev === 3 || ev === 4) {
        const k = clamp(-P.minVy / 60, 0.3, 1.4);
        me.squash(k);
        jellyHit(b.x, b.z, 0.9 + k * 1.1);
        playAsmr('land', 0.5, 0.9);
        if (!lowQ && k > 0.6) FX.dust(FX.tmpV.set(b.x, b.y + KEY_TOP, b.z), 6, 0.6);
        P.minVy = 0;
    }
    if (P.moving) P.facing = lerpA(P.facing, Math.atan2(mx, mz), 1 - Math.exp(-dt * 14));
    // steps on the ground: a stride at a time (longer the faster you go)
    const moved = Math.hypot(b.x - px, b.z - pz);
    if (b.onGround && P.moving && moved < 6) {
        P.distAcc += moved;
        const st = strideOf(P.v);
        const onKeys = !!(view && view.jelly && view.jelly.keyTopAt(b.x, b.z, FOOT) !== null);
        while (P.distAcc >= st) {
            P.distAcc -= st; takeStep(-1);
            if (!onKeys && !window.__noStepSound && t - P.sndT > (lowQ ? 0.16 : 0.07)) { P.sndT = t; playAsmr('crunch', 0.34, 0.95 + RND() * 0.2); }
        }
    }
    // on a treadmill: your legs go by themselves (faster while you hold DASH); every step x the belt
    {
        const i = postAt(b.x, b.z);
        if (P.tread < 0 && i >= 0 && !P.moving && b.onGround && t - (P.treadOff || -9) > 0.3) {
            if (postOpen(S, i)) { P.tread = i; P.treadAcc = 0; P.facing = BELT.face ?? Math.PI; playAsmr('belt', 0.35, 1); }
            else if (t - (P.lockT || -9) > 3) { P.lockT = t; const c = POSTS[i]; toast('🔒 ' + c.name + ' (X' + c.mult + ' SPEED)' + (c.gems ? ': open it with ' + c.gems + ' Gems' : (S.totalWins || 0) < c.need ? ' opens when you have earned ' + fmt(c.need) + ' Wins (you have ' + fmt(S.totalWins || 0) + ')' : ' also needs ' + c.reb + (c.reb > 1 ? ' rebirths' : ' rebirth') + ' (you have ' + (S.rebirths || 0) + ')'), '#ff9a8a'); }
        }
        if (P.tread >= 0 && i !== P.tread) { P.tread = -1; P.treadOff = t; }
        if (P.tread >= 0) {
            const sprint = P.holdDash || P.pilotDash || keys.ShiftLeft || keys.ShiftRight || keys.KeyF || keys.Enter || pad.held.has('X') || pad.held.has('RT') || t - (P.sprintAt || -9) < 0.35;
            P.treadAcc += dt * (sprint ? CFG.treadSprint : CFG.treadRate);
            P.sprinting = sprint;
            while (P.treadAcc >= 1) { P.treadAcc -= 1; takeStep(P.tread); if (t - P.sndT > 0.1) { P.sndT = t; playAsmr('space', 0.3, 1 + RND() * 0.1); } }
        }
    }
    hubTouch(t);
    if (b.y < -40) goTo('spawn');
    if (b.onGround) P.groundY = b.y;
    S.inCourse = b.z < W.plaza.z0;
    // where you're drawn: on the ground, or centred on the belt running in place
    P.treadK += ((P.tread >= 0 ? 1 : 0) - P.treadK) * Math.min(1, dt * 10);
    let dx = b.x, dy = b.y, dz = b.z, ry = P.facing;
    if (P.treadK > 0.002 && (P.tread >= 0 || P.treadLast >= 0)) {
        const i = P.tread >= 0 ? P.tread : P.treadLast, s = postSpot(i), e = P.treadK;
        dx += (s.x - dx) * e; dz += (s.z + ((BELT.face ?? Math.PI) === 0 ? -1 : 1) - dz) * e; dy += (0.55 - dy) * e;
        ry = lerpA(ry, BELT.face ?? Math.PI, e);
    }
    if (P.tread >= 0) P.treadLast = P.tread;
    // on keys you stand on the pressed key's top (it goes down under you), never with your feet inside it
    if (b.onGround) { const top = P.tread < 0 && view && view.jelly ? view.jelly.keyTopAt(b.x, b.z, FOOT) : null; P.rideT = rideOn(top, b.y); }
    P.ride += ((P.rideT || 0) - P.ride) * (1 - Math.exp(-dt * 20));
    dy += P.ride * (1 - P.treadK);
    P.vx = dx; P.vy = dy; P.vz = dz;
    P.stepK = Math.max(0, P.stepK - dt * 6);
    const onTread = P.treadK > 0.5;
    if (me) {
        const q = meSt; q.x = dx; q.y = dy; q.z = dz; q.ry = ry; q.air = !b.onGround && !onTread; q.moving = (P.moving && b.onGround) || onTread;
        q.speed = onTread ? (P.sprinting ? 34 : 20) : Math.hypot(b.vx, b.vz); q.vy = b.vy; q.jump = ev === 1; q.airJump = ev === 2; q.pose = null; q.lick = 0; q.tilt = 0; q.sprint = dashing || q.speed > 30;
        me.update(dt, t, q);
    }
    // your Familiars
    if (S.team !== teamRef) { teamRef = S.team; teamStr = (S.team || []).join(','); }
    myTeam.set(teamStr); myTeam.update(dt, t, b.x, b.y, b.z, ry, onTread || (P.moving && b.onGround));
    sendMove(false);
}
const lerpA = (a, b2, k) => { let d = (b2 - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
function updateSteps() {
    // what's gone to the server: a few times a second (a connection that is holding things back gets them in bigger, fewer messages)
    if (performance.now() - outAt > 120 && out.n && !(out.n < 20 && !net.down && net.buffered() > 400)) flushSteps();
    // the DASH button fills back up after a dash; on a treadmill it's always ready to sprint
    const t = clockT;
    dashFill(P.tread >= 0 ? 1 : clamp(1 - (P.dashReady - t) / CFG.dashCool, 0, 1), P.tread >= 0);
    const holding = P.holdDash || keys.ShiftLeft || keys.ShiftRight || keys.KeyF || keys.Enter || pad.held.has('X') || pad.held.has('RT') || P.pilotDash;
    if (holding && P.tread < 0 && t >= P.dashReady && P.moving) dash();
}
// ----- what you're standing on: a door passed, a boost, a pearl, Slurpzilla, a TO GO pad, the way on to the next world, the Worlds portal -----
function hubTouch(t) {
    const b = P.b;
    if (!view || switching || P.knocked) return;
    if (b.z < W.plaza.z0) {
        const k = stageAt(b.z), w = S.world || 0;
        archCheck(t, b, k);
        let chased = false;
        if (k >= 0 && k < WALLS_N) {
            togoCheck(t, b, k);
            chased = stageTouch(t, k, w, b, net.now() / 1000);
        }
        if (!chased) chaseOff();
        // the far end: on to the next world
        if (Math.abs(b.z - endPortal.z) < 2 && Math.abs(b.x - endPortal.x) < endPortal.r) { if (t - P.endAt > 3 && !anyPopup()) { sfx('whoosh'); openPanel('tele', 'worlds'); } P.endAt = t; }
    } else {
        P.archFrom = -1;
        chaseOff();
        // walking east into the Worlds portal in the east wall
        if (Math.abs(b.z - worldsPortal.z) < 7 && b.x > worldsPortal.x - 3) { if (t - P.portalAt > 3 && !anyPopup()) { sfx('whoosh'); openPanel('tele', 'worlds'); } P.portalAt = t; }
        cartTouch(b);
    }
}
// walking up to one of Pip's two bays opens its panel (the Trails; the Toppings), once each time you come up to it: walk away and back
// for it again
const CART_R = 3.4;
function cartTouch(b) {
    for (let i = 0; i < 2; i++) {
        const s = i ? toppingSpot : trailsSpot, d = Math.hypot(b.x - s.x, b.z - s.z);
        if (d > CART_R + 3) P.cartIn[i] = false;
        else if (d < CART_R && !P.cartIn[i] && b.onGround && !anyPopup() && !switching) { P.cartIn[i] = true; sfx('click'); if (i) openPanel('items'); else openPanel('inv', 'trails'); }
    }
}
// through a stage's end door (into the next stage, heading north, a stud or two past its line): it pays nothing, but it raises your
// Highest Stage. The server checks it saw you past it, in that stage this visit; a door counts again only after a cool-down
function archCheck(t, b, k) {
    if (k === P.archFrom) return;
    if (k === P.archFrom + 1 && k >= 1) {
        if (b.z > wallZ(k) - 1.5) return;
        if (t - P.doorT[k - 1] >= CFG.doorCool) { P.doorT[k - 1] = t; flushSteps(); sendMove(true); doorsSent.set(k - 1, performance.now()); net.send('door', { k: k - 1 }); }
    }
    P.archFrom = k;
}
// a TO GO pad: step on the one at the end of the stage you're in. The server pays it, and sends you home, only if it has you at that pad
// this visit (no answer: you stay, and ask again a moment later while you stand there)
function togoCheck(t, b, k) {
    const pad = togoPad(k);
    if (!b.onGround || t - P.togoAt < 1.5 || Math.abs(b.x - pad.x) > pad.r || Math.abs(b.z - pad.z) > pad.r) return;
    P.togoAt = t;
    flushSteps(); sendMove(true);
    net.send('togo', { k });
    playAsmr('tick', 0.6, 1.4);
}
let stageTipK = -1;
const tipsShown = new Set();
// the stage's own challenges: the chevrons (a boost), a pearl (rolling down a lane, rolling across the hall) and Slurpzilla
function stageTouch(t, k, w, b, nowS) {
    const plan = stagePlan(w, k), free = t > P.stunUntil + 0.6;
    let chased = false;
    // a new kind of stage: what to do in it (once a session each)
    if (stageTipK !== k) { stageTipK = k; const T2 = STAGE_TYPES && STAGE_TYPES[plan.type]; if (T2 && !tipsShown.has(plan.type) && b.z < wallZ(k) - 2) { tipsShown.add(plan.type); toast('🎯 ' + T2.title + ': ' + T2.tip, '#ffe24a'); } }
    for (const o of plan.list) {
        if (o.kind === 'boost') { if (b.onGround && Math.abs(b.x - o.x) < o.hw && Math.abs(b.z - o.z) < o.hd && t > P.boostUntil - 1.2) { P.boostUntil = t + 1.5; playAsmr('boost', 0.5, 1); fovKick = Math.max(fovKick, 4); if (!lowQ) FX.ring(FX.tmpV.set(b.x, b.y + 0.3, b.z), 0x7dff6b, 8, 0.3); } }
        else if (o.kind === 'chaser') { chased = true; if (chaseTick(t, k, o, b)) return true; }
    }
    // a pearl has you (over the top of a row's, at a jump's height, is clear): the same test the bots use (shared/stages.js)
    if (free && pearlHits(plan, b.x, b.z, b.y, nowS, W.halfW)) { knockOut(k, 'ball'); return chased; }
    return chased;
}
// ----- Slurpzilla: it bursts out from behind the door the moment you come through it (or are put just inside it), sprints after you
// and stays close behind (shared/stages.js chaseStep: it keeps up with a runner at the stage's Recommended Level, and has anyone who
// stalls). The camera rises over it while it's close, so you see it at your back. Only your own: each player has theirs, on their own
// screen -----
const chase = { k: -1, tp: -1, at: 0, ch: null, x: 0, on: false, near: false, roared: false, lunging: false, veil: -1 };
let chaseCam = 0;
function chaseTick(t, k, o, b) {
    if (chase.k !== k || chase.tp !== P.tpN) {
        // not through the door yet: asleep behind it
        if (b.z > o.z0 - 1 || P.knocked) { chaseOff(); return false; }
        chase.k = k; chase.tp = P.tpN; chase.at = t; chase.ch = SG.chaseStart(o); chase.x = b.x; chase.roared = false; chase.lunging = false;
    }
    const ch = chase.ch, dt = Math.min(0.05, Math.max(0, t - chase.at));
    chase.at = t;
    // (the same step the bots and the tests take)
    const caught = SG.chaseStep(o, ch, b.z, b.y, dt);
    const el = ch.el, gap = ch.jz - b.z;
    const lg = SG.chaserLunge(el) && gap < 25;
    if (lg && !chase.lunging) { playAsmr('roar', 0.55, 1.1); shake = Math.max(shake, 0.3); rumble(0.35, 140); }
    chase.lunging = lg;
    chase.x += (b.x - chase.x) * Math.min(1, dt * 2.2);
    chase.near = el > CHASER.delay * 0.35 && gap < 36;
    if (!chase.roared && el > CHASER.delay * 0.5) {
        chase.roared = true;
        playAsmr('roar', 0.8, 0.85); shake = Math.max(shake, 0.5); rumble(0.6, 260);
        bigText('RUN!', '#ff6a7a');
    }
    if (view) view.hazards.chaser(true, chase.x, ch.jz, 0, t, caught || gap < CHASER.reach + 1 ? 'bite' : el < CHASER.delay + 0.5 ? 'burst' : 'run');
    chase.on = true;
    // the screen's edges glow as it closes in
    const vk = clamp(1 - (gap - CHASER.reach) / 34, 0, 1) * (el > CHASER.delay ? 0.85 : 0);
    if (Math.abs(vk - chase.veil) > 0.03) { chase.veil = vk; $('#veil').style.opacity = vk.toFixed(2); }
    if (caught) { knockOut(k, 'chase'); return true; }
    return false;
}
function chaseOff() {
    if (!chase.on) return;
    chase.on = false; chase.near = false; chase.k = -1;
    if (view) view.hazards.chaser(false);
    if (chase.veil > 0) { chase.veil = 0; $('#veil').style.opacity = '0'; }
}
// A pearl rolled over you, or Slurpzilla caught you: KNOCKED OUT. ui.js knockFlash is the beat (about half a second of splat), and then
// you are put just inside the door of the stage you were in. Nothing is lost: no Wins, no run, no wait. The server is told at once ('knock',
// the stage and what it was), judges nothing (your screen did) and puts you at that stage's start on its side too; the moves still on
// their way from where you were are dropped there until you arrive
const KNOCK_SECS = 0.55;
// what the server may not have heard if the connection dropped as it was sent: the last knock-out (answered with 'kack') and the doors
// passed (answered with 'doorok'); and the newest 'you are somewhere new' it told us (each said once: it may be said again after a drop)
let pendingKnock = null, knockN = 0, placeSeen = 0;
const doorsSent = new Map();
function placedNew(m) { const n = (m && m.pid) | 0; if (n && n <= placeSeen) return false; if (n) placeSeen = n; return true; }
function knockOut(k, why) {
    const b = P.b;
    if (P.knocked || switching) return;
    P.knocked = true; P.knockAt = clockT; P.knockK = k;
    b.vx = b.vz = 0;
    if (me) me.squash(1);
    if (why === 'chase') { sfx('caught'); FX.ring(FX.tmpV.set(b.x, b.y + 0.6, b.z), 0xff3a6a, 9, 0.45); }
    else { playAsmr('smash', 0.7, 0.8); FX.ring(FX.tmpV.set(b.x, b.y + 0.4, b.z), 0xfff0c8, 9, 0.45); }
    rumble(0.8, 220); shake = Math.max(shake, 0.55);
    flushSteps();
    P.deaths = (P.deaths || 0) + 1;
    pendingKnock = { k, why, n: ++knockN };
    net.send('knock', { k, why, n: knockN });
    knockFlash(why);
}
// every frame: when the beat is over, back just inside that stage's door (Slurpzilla and the pearls start again with it)
function knockTick(t) {
    if (!P.knocked || t - P.knockAt < KNOCK_SECS) return;
    P.knocked = false;
    chaseOff();
    const c = checkpoint(P.knockK);
    teleport(c.x, 0, c.z, Math.PI);
}

// ----- the guide: chevrons on the ground, flowing from you to what to do next -----
const GUIDE_N = 12;
let guide = null, guideOn = false;
const guideM = new T.Matrix4(), guideQ = new T.Quaternion(), guideV = new V3(), guideS = new V3(1, 1, 1), guideUp = new V3(0, 1, 0);
function guideMesh() {
    const s = new T.Shape();
    s.moveTo(-2.2, -1); s.lineTo(0, 0.8); s.lineTo(2.2, -1); s.lineTo(2.2, 0.2); s.lineTo(0, 2); s.lineTo(-2.2, 0.2); s.closePath();
    const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2);
    const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }), GUIDE_N);
    m.frustumCulled = false; m.renderOrder = 2; m.count = 0;
    scene.add(m);
    return m;
}
function bestPost() {
    let best = 0;
    for (let i = 0; i < POSTS.length; i++) if (postOpen(S, i) && POSTS[i].mult >= POSTS[best].mult) best = i;
    return best;
}
// the furthest stage you've reached in this world (where TO STAGE and the Teleport's last stop go)
const frontier = () => Math.max(0, Math.min(WALLS_N - 1, (S.bests && S.bests[S.world || 0]) || 0));
// short of Levels for the stage ahead (its Recommended Level, and a bit): a while on a treadmill first
function needTraining() {
    const k = frontier();
    return k > 0 && (S.lv || 1) < recLevel(S.world || 0, k) - 1;
}
function guideTarget() {
    const g = guideGoal(), b = P.b;
    // from the Tea House into the course: through the mouth in its north wall
    if (b.z >= W.plaza.z0 && g.z < W.plaza.z0 && Math.abs(b.x) > 20) return { x: clamp(b.x, -16, 16), z: W.plaza.z0 + 8 };
    return g;
}
function guideGoal() {
    const b = P.b, Q = QUESTS[S.qi];
    if (b.z < W.plaza.z0) {
        // in the course: north, through the next door (the last one: the portal to the next world)
        const k = Math.max(0, stageAt(b.z));
        if (k + 1 < WALLS_N) return { x: 0, z: wallZ(k + 1) - 10 };
        return { x: 0, z: endPortal.z };
    }
    if (Q && Q.kind === 'hatch' && cheapestOffer()) return { x: toppingSpot.x, z: toppingSpot.z + 2 };
    if (needTraining()) { const s = postSpot(bestPost()); return { x: s.x, z: s.z + 1 }; }
    return { x: 0, z: wallZ(0) + 8 };
}
function updateGuide(t) {
    if (!guide) guide = guideMesh();
    const b = P.b;
    const on = !switching && !anyPopup() && P.tread < 0 && !P.knocked && (S.steps || 0) < 6000;
    const g = on ? guideTarget() : null;
    if (!g) { if (guideOn) { guideOn = false; guide.count = 0; guide.visible = false; } return; }
    const dx = g.x - b.x, dz = g.z - b.z, d = Math.hypot(dx, dz);
    if (d < 7) { guide.count = 0; guide.visible = false; guideOn = false; return; }
    guideOn = true; guide.visible = true;
    const ux = dx / d, uz = dz / d, gap = 6, off = (t * 11) % gap, y = (b.onGround ? b.y : P.groundY) + KEY_TOP + 0.14;
    guideQ.setFromAxisAngle(guideUp, Math.atan2(ux, uz) + Math.PI);
    let n = 0;
    for (let i = 0; i < GUIDE_N; i++) {
        const s = 3 + i * gap + off;
        if (s > d - 2) break;
        const fade = Math.min(1, (d - 2 - s) / 3) * Math.min(1, (s - 1) / 2);
        guide.setMatrixAt(n++, guideM.compose(guideV.set(b.x + ux * s, y, b.z + uz * s), guideQ, guideS.setScalar(Math.max(0.05, fade))));
    }
    guide.count = n;
    guide.instanceMatrix.needsUpdate = true;
}
// the stage you're in, at the top of the screen: its name, how far through it to its door, its Recommended Level when you're under it
let stageNameK = -1, stageNameS = '', stageTxtS = '';
function stageHud() {
    const b = P.b;
    if (b.z > W.plaza.z0 + 2) { stageBar(false); return; }
    const k = stageAt(b.z), w = S.world || 0;
    if (k < 0 || k >= WALLS_N) { stageBar(false); return; }
    const z0 = wallZ(k), z1 = wallZ(k + 1), f = clamp((z0 - b.z) / (z0 - z1), 0, 1), rec = recLevel(w, k), low = (S.lv || 1) < rec;
    // (the words made again only when the stage or your Level against it changes)
    const nk = w * 1000 + k * 2 + (low ? 1 : 0);
    if (nk !== stageNameK) { stageNameK = nk; stageNameS = 'STAGE ' + (k + 1) + ' · ' + stageName(w, k); stageTxtS = low ? 'Try Level ' + rec : k + 1 < WALLS_N ? 'to the next door!' : 'the last door!'; }
    stageBar(true, stageNameS, f, stageTxtS, low, k);
}
// =====================================================================================
// The QA autopilot: plays the loop by itself (trains, buys, runs the halls steering round the pearls, and takes a TO GO pad when it is asked to)
// =====================================================================================
let pilotBuyAt = 0, pilotPopAt = 0;
// the cheapest offer in the Items Shop's stock you can afford now (or null)
function cheapestOffer() {
    const st = CF.stockFor(CF.stockSlot(net.now()), CF.stockTier(S)), slot = CF.stockSlot(net.now()), got = S.stock && S.stock.slot === slot ? S.stock.n || {} : {};
    let best = null;
    for (const o of st) { const a = CF.itemById[o.id]; if (a && (got[o.id] || 0) < o.qty && S.wins >= a.wins && (!best || a.wins < best.wins)) best = a; }
    return best;
}
function pilot() {
    const o = { mx: 0, mz: 0, jump: false, hold: false }, b = P.b, t = clockT;
    if (switching || P.knocked) return o;
    // (a panel opened by walking up to a cart: shut again after a moment, as a player would)
    if (anyPopup()) { if (t - pilotPopAt > 1) { pilotPopAt = t; closeTop(); } return o; }
    pilotPopAt = t;
    if (!view) return o;
    if (t > pilotBuyAt) {
        pilotBuyAt = t + 1.2;
        if (rebirthPct(S) >= 100 && b.z > W.plaza.z0) net.send('rebirth', {});
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'hatch' && cheapestOffer()) net.send('item', { id: cheapestOffer().id });
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'upgrades') { const u = UPGRADES.find((x) => S.wins >= upgradeCost(x, (S.ups && S.ups[x.id]) || 0)); if (u) net.send('upgrade', { id: u.id }); }
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'trail' && S.wins >= 15) net.send('trail', { i: 1 });
        else if ((S.hatched || 0) < 5 && cheapestOffer() && S.wins >= cheapestOffer().wins * 2) net.send('item', { id: cheapestOffer().id });
    }
    let tgt = guideTarget();
    // on a treadmill: train (sprinting) while it's short of Levels for the stage ahead
    if (P.tread >= 0 && needTraining()) { P.pilotDash = true; return o; }
    P.pilotDash = b.z < W.plaza.z0;
    if (b.z < W.plaza.z0) {
        const k = stageAt(b.z);
        if (k >= 0 && k < WALLS_N) {
            // (asked to cash in at this stage's TO GO pad: it goes to the pad; else on to the next door, steering round the pearls)
            const pad = P.pilotTogo === k ? togoPad(k) : null;
            if (pad) tgt = { x: pad.x, z: pad.z };
            else {
                const st = pearlSteer(stagePlan(S.world || 0, k), b.x, b.z, Math.max(10, P.v), net.now() / 1000, W.halfW);
                tgt = { x: st.x, z: tgt.z };
                if (!st.go) { o.brake = true; P.pilotDash = false; }
            }
            // (a doorway coming up: in towards its opening in good time)
            const lim = Math.min(doorLimit(b.z), doorLimit(b.z - Math.max(6, P.v * 0.35))) - 1.4;
            if (Math.abs(tgt.x) > lim) tgt = { x: Math.sign(tgt.x) * lim, z: tgt.z };
        }
    }
    const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz);
    // (in the halls: mostly forward, steering to the side as it comes)
    if (d > 0.8) { if (b.z < W.plaza.z0) { const sx = clamp(dx * 0.25, -1, 1), sz = dz < 0 ? -1 : 1; const l = Math.hypot(sx, sz); o.mx = sx / l; o.mz = sz / l; if (Math.abs(dz) < 2) { o.mx = dx / d; o.mz = dz / d; } } else { o.mx = dx / d; o.mz = dz / d; } }
    // in the air over where it means to land: ease off going forward (as a player does)
    if (o.brake) { o.mz = 0; o.mx = clamp(dx * 0.4, -1, 1); }
    cam.yaw = b.z < W.plaza.z0 ? 0 : cam.yaw;
    return o;
}

// =====================================================================================
// The camera: close behind you (drag to turn, wheel / pinch to zoom); wider the faster you go
// =====================================================================================
const cam = { yaw: 0, pitch: 0.2, dist: isTouch ? 22 : 20 };
let camD = 18, camSens = 1, camSnap = true, shake = 0, fovKick = 0, speedFov = 0;
const dirV = new V3(), pivotV = new V3(), backV = new V3(), camPos = new V3(), lookV = new V3();
let pivotY = 5;
function lookDir(out_) { const p = cam.pitch + chaseCam * Math.max(0, 0.62 - cam.pitch), cp = Math.cos(p); return out_.set(-Math.sin(cam.yaw) * cp, -Math.sin(p), -Math.cos(cam.yaw) * cp); }
const LZD = SUN_DIRECTION.clone().normalize(), LX = new V3(0, 1, 0).cross(LZD).normalize(), LY = LZD.clone().cross(LX), snapV = new V3();
function snapShadow(p) {
    const c = sun.shadow.camera, texel = (c.right - c.left) / sun.shadow.mapSize.x;
    const a = Math.round(p.dot(LX) / texel) * texel, b = Math.round(p.dot(LY) / texel) * texel;
    snapV.copy(LX).multiplyScalar(a).addScaledVector(LY, b).addScaledVector(LZD, p.dot(LZD));
    sun.target.position.copy(snapV);
    sun.position.copy(snapV).addScaledVector(LZD, 200);
}
const AX = [0, 1, 2], oA = [0, 0, 0], dA = [0, 0, 0];
function rayHit(o, d, maxT) {
    let best = maxT;
    oA[0] = o.x; oA[1] = o.y; oA[2] = o.z; dA[0] = d.x; dA[1] = d.y; dA[2] = d.z;
    for (const c of P.world.solids) {
        if (c.max[1] - c.min[1] < 3 || c.max[1] < o.y + 8 || Math.max(c.max[0] - c.min[0], c.max[2] - c.min[2]) < 4) continue;
        // (a pillar right behind you doesn't pull the camera in front of your face: only what's taller than you are wide counts)
        if (Math.abs(c.min[2] - o.z) > 60 && Math.abs(c.max[2] - o.z) > 60) continue;
        let t0 = 0, t1 = best, miss = false;
        for (const a of AX) {
            if (Math.abs(dA[a]) < 1e-9) { if (oA[a] < c.min[a] || oA[a] > c.max[a]) { miss = true; break; } continue; }
            let ta = (c.min[a] - oA[a]) / dA[a], tb = (c.max[a] - oA[a]) / dA[a];
            if (ta > tb) { const q = ta; ta = tb; tb = q; }
            t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
            if (t0 > t1) { miss = true; break; }
        }
        if (!miss && t0 > 0 && t0 < best) best = t0;
    }
    return best;
}
// a low wall (a maze wall, a counter) between you and the camera: how high the camera has to be to look over it
function liftOver(o, c) {
    let y = c.y;
    const dx = c.x - o.x, dz = c.z - o.z;
    for (const s of P.world.solids) {
        const top = s.max[1];
        if (top >= o.y + 8 || top - s.min[1] < 3.5 || s.max[0] - s.min[0] < 5.5) continue;
        if (Math.abs(s.min[2] - o.z) > 50 && Math.abs(s.max[2] - o.z) > 50) continue;
        let t0 = 0, t1 = 1;
        if (Math.abs(dx) > 1e-6) { let a = (s.min[0] - o.x) / dx, b = (s.max[0] - o.x) / dx; if (a > b) { const q = a; a = b; b = q; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); } else if (o.x < s.min[0] || o.x > s.max[0]) continue;
        if (Math.abs(dz) > 1e-6) { let a = (s.min[2] - o.z) / dz, b = (s.max[2] - o.z) / dz; if (a > b) { const q = a; a = b; b = q; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); } else if (o.z < s.min[2] || o.z > s.max[2]) continue;
        if (t0 > t1 || t0 >= 1 || t1 <= 0) continue;
        y = Math.max(y, o.y + (top + 1.4 - o.y) / Math.max(0.14, t0));
    }
    return Math.min(y, c.y + 13);
}
let camUp = 0, camFree = false;
function updateCamera(dt) {
    const b = P.b, portrait = VIEW.portrait;
    chaseCam += ((chase.near ? 1 : 0) - chaseCam) * (1 - Math.exp(-dt * 2.5));
    lookDir(dirV);
    // (a chase looks a little behind you, so the chaser shows under you, above the bottom HUD)
    const fx = P.vx, fz = P.vz + chaseCam * 3, gy = (b.y + (P.vy - b.y) * 0.72) + 5.2;
    if (camSnap || (pivotV.x - fx) ** 2 + (pivotV.z - fz) ** 2 > 900) { pivotV.set(fx, gy, fz); pivotY = gy; camSnap = false; }
    else {
        const kx = 1 - Math.exp(-dt * 16);
        pivotV.x += (fx - pivotV.x) * kx; pivotV.z += (fz - pivotV.z) * kx;
        pivotY += (gy - pivotY) * (1 - Math.exp(-dt * (b.onGround ? 10 : 6)));
        pivotV.y = pivotY;
    }
    backV.copy(dirV).negate();
    // (high behind you and the chaser, so it fills the bottom of the picture at your heels)
    const chaseD = chase.on ? clamp((chase.ch.jz - b.z) * 1.2 + 17, 28, 34) : cam.dist;
    let lim = cam.dist + chaseCam * Math.max(0, chaseD - cam.dist) + (portrait ? 7 : 0) + Math.min(10, Math.max(0, b.y - P.groundY) * 0.08) + speedFov * 0.3;
    // (QA only, the store covers: camFree keeps the camera where it was asked, through whatever is in the way)
    if (!camFree) lim = Math.min(lim, rayHit(pivotV, backV, lim + 1) - 0.8);
    // the Tea House: a hall. The camera stays this side of its walls
    if (pivotV.z >= W.plaza.z0 + 4 && !camFree) {
        const Pz = W.plaza, m = 1.4;
        if (backV.x > 1e-4) lim = Math.min(lim, (Pz.x1 - m - pivotV.x) / backV.x); else if (backV.x < -1e-4) lim = Math.min(lim, (Pz.x0 + m - pivotV.x) / backV.x);
        if (backV.z > 1e-4) lim = Math.min(lim, (Pz.z1 - m - pivotV.z) / backV.z);
        else if (backV.z < -1e-4 && Math.abs(pivotV.x + backV.x * lim) > W.halfW - 0.8) lim = Math.min(lim, (Pz.z0 - 0.2 - pivotV.z) / backV.z);
    }
    // (the course, by its mouth: the camera stays between its walls)
    if (pivotV.z - backV.z * -lim < W.plaza.z0 + 4 || pivotV.z < W.plaza.z0 + 4) {
        const m = W.halfW - 0.8;
        if (Math.abs(backV.x) > 1e-4 && pivotV.z + backV.z * lim < W.plaza.z0 + 4) lim = Math.min(lim, (Math.sign(backV.x) * m - pivotV.x) / backV.x);
    }
    lim = Math.max(2, lim);
    camD = lim < camD ? lim : camD + (lim - camD) * (1 - Math.exp(-dt * 4));
    camPos.copy(pivotV).addScaledVector(backV, camD);
    if (camPos.y < 0.8) camPos.y = 0.8;
    // (over a low wall behind you, eased)
    if (!camFree) { const need = Math.max(0, liftOver(pivotV, camPos) - camPos.y); camUp += (need - camUp) * (1 - Math.exp(-dt * (need > camUp ? 9 : 3))); camPos.y += camUp; }
    if (!camFree) { const hall = camPos.z > W.plaza.z0 - 1.5 && Math.abs(camPos.x) > W.halfW, top = (hall || camPos.z > W.plaza.z0 + 2 ? ROOM.lobbyH : ROOM.h) - 1.4; if (camPos.y > top) camPos.y = top; }
    camera.position.copy(camPos);
    camera.lookAt(lookV.copy(camPos).addScaledVector(dirV, 30));
    if (shake > 0.001) { const s = shake * shake * 0.8; camera.position.x += (RND() * 2 - 1) * s; camera.position.y += (RND() * 2 - 1) * s; shake = Math.max(0, shake - dt * 2.4); }
    // every takeoff and dash widens the view a touch, easing back; and the faster you run, the wider it stays
    fovKick = Math.max(0, fovKick - dt * 9);
    const hv = Math.hypot(b.vx, b.vz), sfTarget = clamp((hv - 22) * 0.16, 0, 9);
    speedFov += (sfTarget - speedFov) * Math.min(1, dt * 2.5);
    const want = (portrait ? 86 : 70) + fovKick + speedFov;
    if (Math.abs(camera.fov - want) > 0.01) { camera.fov += (want - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (me) me.root.visible = camD > 2.2;
    // (anything between you and the camera dithers away round you)
    seeAt(renderer, camera, P.vx, P.vy, P.vz, !camFree && !!view && !switching);
}

// =====================================================================================
// Input
// =====================================================================================
const keys = {};
const touchMove = { x: 0, y: 0 };
let running = false, touchJump = false;
actions.onPanel = (open, kind) => {
    for (const k in keys) keys[k] = false; touchJump = false; P.holdDash = false;
    if (!running) return;
    if (open) { adNow(kind === 'results' ? 'results' : 'panel'); BX.gameplayEnd(); } else { adNow(); BX.gameplayStart(); }
};
// which of the declared screens is up now (Boxity puts its banners round it; gameplay has none: the developer's choice)
let adShown = '';
function adNow(kind) {
    const k = kind || 'gameplay';
    if (k === adShown) return;
    adShown = k;
    BX.adScreen(k);
}
addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); if (e.key === 'Escape') closeTop(); return; }
    if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    if (!running) return;
    if (e.code === 'Escape' && !e.repeat) { if (closeTop()) return; if (BX.isEmbedded()) BX.showPortalMenu(); else openPanel('settings'); return; }
    keys[e.code] = true;
    if (e.repeat || anyPopup()) return;
    if (e.code === 'Space') P.jumpPress = clockT;
    // (E: what you're next to)
    if (e.code === 'KeyE' && activePrompt) usePrompt();
    if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') dash();
    if (e.code === 'KeyM') actions.toggleSound();
    if (e.code === 'KeyR') goTo('spawn');
    if (e.code === 'KeyB') goStage();
    if (e.code === 'KeyQ') openPanel('quests');
    if (e.code === 'KeyC') openPanel('spin');
    if (e.code === 'KeyG') openPanel('shop');
    if (e.code === 'KeyT') openPanel('tele');
    if (e.code === 'KeyJ') openPanel('inv');
    if (e.code === 'KeyU') openPanel('work');
    // (never P: on CrazyGames it opens Boxity's pause menu)
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; touchJump = false; drags.clear(); pinchD = 0; P.holdDash = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const drags = new Map();
let pinchD = 0, holdId = null;
canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    if (!running || anyPopup()) return;
    canvas.setPointerCapture(e.pointerId);
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, at: performance.now() });
    if (drags.size === 2) { const [a, b] = [...drags.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); P.holdDash = false; holdId = null; }
    // a click on the world on a treadmill is a sprint (held: keep sprinting). The right button is only ever the camera
    else if (e.button === 0 && P.tread >= 0) { dash(); holdId = e.pointerId; P.holdDash = true; }
});
canvas.addEventListener('pointermove', (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) { d.moved = true; if (holdId === e.pointerId) { holdId = null; P.holdDash = false; } }
    if (drags.size === 2) {
        const [a, b] = [...drags.values()], nd = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchD) cam.dist = clamp(cam.dist * pinchD / Math.max(20, nd), 10, 46);
        pinchD = nd;
    } else if (d.moved) {
        const k = (e.pointerType === 'touch' ? 0.0068 : 0.0045) * camSens;
        cam.yaw -= (e.clientX - d.x) * k;
        cam.pitch = clamp(cam.pitch + (e.clientY - d.y) * k, -0.5, 1.3);
    }
    d.x = e.clientX; d.y = e.clientY;
});
const endDrag = (e) => { drags.delete(e.pointerId); if (drags.size < 2) pinchD = 0; if (holdId === e.pointerId) { holdId = null; P.holdDash = false; } };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 2, 10, 46); e.preventDefault(); }, { passive: false });
(function touchControls() {
    const stick = $('#stick'), knob = $('#knob');
    let id = null, rect = null;
    const set = (e) => {
        const r = rect;
        let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const max = r.width / 2, l = Math.hypot(dx, dy);
        if (l > max) { dx *= max / l; dy *= max / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        touchMove.x = dx / max; touchMove.y = dy / max;
    };
    // (no delay: it answers the finger going down, and the finger stays with it even when it slides off)
    stick.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; rect = stick.getBoundingClientRect(); stick.setPointerCapture(id); set(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) { e.preventDefault(); set(e); } });
    const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; touchMove.x = touchMove.y = 0; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end); stick.addEventListener('lostpointercapture', end);
    const jb = $('#jumpBtn'), wb = $('#lickBtn');
    jb.addEventListener('pointerdown', (e) => { e.preventDefault(); jb.setPointerCapture(e.pointerId); P.jumpPress = clockT; touchJump = true; jb.classList.add('on'); });
    const jEnd = () => { touchJump = false; jb.classList.remove('on'); };
    jb.addEventListener('pointerup', jEnd); jb.addEventListener('pointercancel', jEnd); jb.addEventListener('lostpointercapture', jEnd);
    wb.addEventListener('pointerdown', (e) => { e.preventDefault(); wb.setPointerCapture(e.pointerId); wb.classList.add('on'); dash(); P.holdDash = true; });
    const wEnd = () => { wb.classList.remove('on'); P.holdDash = false; };
    wb.addEventListener('pointerup', wEnd); wb.addEventListener('pointercancel', wEnd); wb.addEventListener('lostpointercapture', wEnd);
})();

// A button: a click with a mouse; with a finger, its lift. (A browser makes no click for a second finger, and a thumb on the stick is
// the first.)
let touchesDown = 0;
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchesDown++; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (e.pointerType === 'touch') touchesDown = Math.max(0, touchesDown - 1); }, true);
addEventListener('blur', () => { touchesDown = 0; });
function tapOn(el, fn) {
    // (a finger's lift is the tap at once, whichever finger it is: no waiting for the browser's click, which a second finger never gets
    // and a drag across a button can lose; the click that follows is ignored. A mouse or a pen clicks)
    let id = null, at = 0, x0 = 0, y0 = 0;
    el.addEventListener('pointerdown', (e) => { id = e.pointerType === 'touch' ? e.pointerId : null; x0 = e.clientX; y0 = e.clientY; });
    el.addEventListener('pointerup', (e) => {
        if (e.pointerId !== id) return;
        id = null;
        // (a finger that slid a long way is a drag, not a tap)
        if (Math.hypot(e.clientX - x0, e.clientY - y0) > 16) return;
        const r = el.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { at = performance.now(); fn(); }
    });
    el.addEventListener('pointercancel', () => { id = null; });
    el.addEventListener('click', () => { if (performance.now() - at > 700) fn(); });
}
actions.tapOn = tapOn;
// ----- proximity prompts (the carts, the Blender, the Worlds portal, a treadmill with a price, the x2 WINS pad, the gift) -----
let activePrompt = null, promptX = -1, promptY = -1, promptW = 0, promptH = 0;
const pv = new V3();
// the clear strip between the HUD's two columns, and how far down they reach (CSS px): read once after each resize, so the prompt never
// sits over a tile or a card. Below the columns it can use the whole width
let promptBox = null;
addEventListener('resize', () => { promptBox = null; });
function measurePromptBox() {
    const l = $('#leftCol').getBoundingClientRect(), r = $('#rightCol').getBoundingClientRect();
    promptBox = { lo: l.width ? l.right + 8 : 8, hi: r.width ? r.left - 8 : VIEW.w - 8, bottom: Math.max(l.width ? l.bottom : 0, r.width ? r.bottom : 0) };
}
function updatePrompt() {
    let best = null, bd = 1e9;
    const b = P.b;
    // (the Tea House's: the carts, the Blender, the Worlds portal, a shut treadmill, the x2 WINS pad, the FREE GIFT bag; the course has none)
    if (!anyPopup() && P.tread < 0 && !P.knocked && b.y < 6 && b.z > W.plaza.z0 - 4) { for (const p of prompts) { if (p.on && !p.on()) continue; const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (d < p.r && d < bd) { bd = d; best = p; } } }
    activePrompt = best;
    const el = $('#promptBtn');
    if (!best) { if (!el.hidden) el.hidden = true; return; }
    pv.copy(best.pos).setY(best.pos.y + 6).project(camera);
    if (pv.z > 1) { el.hidden = true; return; }
    el.hidden = false;
    const lbl = best.label();
    // (its size read only when its words change)
    if ($('#promptTxt').textContent !== lbl || !promptW) { $('#promptTxt').textContent = lbl; promptW = el.offsetWidth; promptH = el.offsetHeight; }
    if (!promptBox) measurePromptBox();
    const py = Math.round(clamp((1 - pv.y) / 2, 0.24, 0.74) * VIEW.h), below = py - promptH * 1.1 > promptBox.bottom;
    const lo = (below ? 8 : promptBox.lo) + promptW / 2, hi = (below ? VIEW.w - 8 : promptBox.hi) - promptW / 2;
    const px = Math.round(lo > hi ? (lo + hi) / 2 : clamp((pv.x + 1) / 2 * VIEW.w, lo, hi));
    if (px !== promptX || py !== promptY) { promptX = px; promptY = py; el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -110%)`; }
}
function usePrompt() { if (activePrompt) { sfx('click'); activePrompt.act(); } }
tapOn($('#promptBtn'), usePrompt);

// ----- controller -----
let padMode = false, padSeen = 0, padTipsShown = false, padMenu = false, padHud = false;
function setPadMode(on) {
    if (padMode === on) return;
    padMode = on;
    document.body.classList.toggle('pad', on);
    $('#promptBtn').querySelector('kbd').textContent = on ? 'Y' : 'E';
    if (!on) { padNav.clear(); setPadMenu(false); }
    else if (running && !padTipsShown) { padTipsShown = true; showTips(); }
}
function setPadMenu(on) {
    if (padMenu !== on) { padMenu = on; document.body.classList.toggle('padmenu', on); }
    const h = on && padNav.hud && !anyPopup();
    if (padHud !== h) { padHud = h; document.body.classList.toggle('padhud', h); }
}
// a mouse, a key, a finger: the ring and the controller's hints get out of the way until the controller's used again
const padOff = () => { if (padMode) setPadMode(false); };
addEventListener('keydown', padOff, true);
addEventListener('pointerdown', padOff, true);
addEventListener('pointermove', (e) => { if (padMode && e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) padOff(); }, true);
onGamepadConnection((g, on) => {
    if (on) { toast('🎮 Controller ready!', '#7dff6b'); setPadMode(true); } else { toast('🎮 Controller disconnected', '#ffc27a'); setPadMode(false); }
});
const ZOOMS = [14, 20, 30];
function padButtons(dt) {
    if (!pad.connected) return;
    if (pad.lastUsed !== padSeen) {
        padSeen = pad.lastUsed;
        setPadMode(true);
        // a button on a controller doesn't count as a tap for the browser's sound rules everywhere
        if (pad.pressed.size && audioSuspended()) resumeAudio();
    }
    if (!running) return;
    const menu = padNav.frame(performance.now(), dt, padMode);
    setPadMenu(!!menu && padMode);
    if (!padMode) return;
    if (pad.pressed.has('START')) { if (!closeTop()) openPanel('settings'); return; }
    if (menu === 'back') { closeTop(); return; }
    if (menu) return;
    if (pad.pressed.has('A')) P.jumpPress = clockT;
    if (pad.pressed.has('X') || pad.pressed.has('RT') || pad.pressed.has('LT')) dash();
    for (const d of ['UP', 'DOWN', 'LEFT', 'RIGHT']) if (pad.pressed.has(d)) { padNav.enterHud(d); return; }
    if (pad.pressed.has('R3')) { const i = ZOOMS.findIndex((z) => z >= cam.dist - 0.5); cam.dist = ZOOMS[(i + 1) % ZOOMS.length] || ZOOMS[0]; }
    if (pad.pressed.has('Y')) { if (activePrompt) usePrompt(); else goStage(); }
    if (pad.pressed.has('BACK')) openPanel('quests');
    if (pad.pressed.has('L3')) goTo('spawn');
}

// =====================================================================================
// Everyone else in your world (smoothed on the server's clock)
// =====================================================================================
const remotes = new Map();
const smp = { x: 0, y: 0, z: 0, ry: 0, a: 0, speed: 0 };
class Remote {
    constructor(p, id) {
        this.id = id;
        this.char = new Char({ name: p.name, lv: p.lv, tr: p.title });
        this.char.setAvatar(p.av);
        this.av = p.av; this.track = new Track(); this.air = false; this.prevY = p.y; this.vy = 0; this.minVy = 0; this.here = false;
        this.team = new Team(); this.treadK = 0; this.treadI = -1; this.shoe = -1; this.p = p; this.rank = 0; this.dist2 = 0; this.pl = p;
    }
    update(p, dt, t) {
        this.p = p;
        this.track.push(p.t, p.x, p.y, p.z, p.ry, p.anim);
        this.here = p.world === S.world;
        if (!this.here || switching) { this.char.setVisible(false); this.onGround = false; return; }
        const rt = net.now() - this.track.delayFor(dt);
        if (!this.track.sample(rt, smp, dt)) { smp.x = p.x; smp.y = p.y; smp.z = p.z; smp.ry = p.ry; smp.a = p.anim; smp.speed = 0; }
        const air = smp.a === 2, vy = dt > 0 ? (smp.y - this.prevY) / dt : 0;
        this.vy += (vy - this.vy) * Math.min(1, dt * 12);
        if (air) this.minVy = Math.min(this.minVy, this.vy);
        if (this.air && !air) { this.char.squash(0.6); this.minVy = 0; }
        if (!this.air && air && this.vy > 3) this.char.stretch(0.5);
        this.air = air; this.prevY = smp.y;
        if (p.av !== this.av) { this.av = p.av; this.char.setAvatar(p.av); }
        if (p.shoe !== this.shoe && this.char.setShoe) { this.shoe = p.shoe; this.char.setShoe(p.shoe); }
        // (their tag, when something on it has changed)
        if (p.lv !== this.tagLv || p.name !== this.tagName || p.title !== this.tagTr) { this.tagLv = p.lv; this.tagName = p.name; this.tagTr = p.title; this.char.setLabel(p.name, p.lv, p.title); }
        this.char.setTrail(p.trail); this.char.setAura(p.aura);
        // (right up against the camera a rival would fill the screen and hide you: they aren't drawn there)
        // (a full room's worth of runners in view is most of a weak phone's frame: only the nearest few are drawn in full, the next few as
        // simply as the far ones, and on Low the rest not at all. this.rank: nearest first, set by syncRemotes)
        const d2 = camera.position.distanceToSquared(FX.tmpV.set(smp.x, smp.y + 3, smp.z)), near = d2 < (lowQ ? 150 * 150 : 240 * 240) && d2 > 64 && this.rank < (lowQ ? 9 : 14);
        this.char.setVisible(near);
        if (near) {
            this.char.fitLabel(Math.sqrt(d2));
            const far = d2 > 90 * 90 || this.rank >= (lowQ ? 4 : 8);
            // on a treadmill: on the belt, running in place
            const tread = p.post !== 255 && p.anim === 3;
            this.treadK += ((tread ? 1 : 0) - this.treadK) * Math.min(1, dt * 8);
            if (tread) this.treadI = p.post;
            let x = smp.x, y = smp.y, z = smp.z, ry = smp.ry;
            if (this.treadK > 0.01 && this.treadI >= 0) {
                const s = postSpot(this.treadI), e = this.treadK;
                x += (s.x - x) * e; y += (0.55 - y) * e; z += (s.z + 1 - z) * e; ry = lerpA(ry, Math.PI, e);
            }
            const down = smp.a === 4, spd = this.treadK > 0.35 ? 22 : smp.speed;
            // (on keys: on the pressed key's top, like you)
            if (!air && view && view.jelly) { const top = this.treadK > 0.3 ? null : view.jelly.keyTopAt(x, z, FOOT); this.rideT = rideOn(top, y); }
            this.ride = (this.ride || 0) + ((this.rideT || 0) - (this.ride || 0)) * Math.min(1, dt * 20);
            y += this.ride;
            const q = remSt; q.x = x; q.y = y; q.z = z; q.ry = ry; q.air = air && this.treadK < 0.3; q.moving = ((smp.a === 1 || smp.speed > 2) || this.treadK > 0.35) && !down; q.speed = spd; q.vy = this.vy; q.far = far; q.pose = down ? 'down' : null; q.lick = 0; q.sprint = spd > 30;
            this.char.update(dt, t, q);
            if (!far) { this.team.set(p.team); this.team.update(dt, t, smp.x, smp.y, smp.z, this.char.root.rotation.y, q.moving); }
            if (!far && q.moving && !q.air && d2 < 60 * 60 && t - (this.sndT || -9) > 0.28) {
                this.sndT = t;
                if (d2 < 40 * 40) playAsmr('step', 0.12 * (1 - Math.sqrt(d2) / 45), 0.95 + RND() * 0.2, panOf(x, z));
            }
            this.x = x; this.y = y; this.z = z;
        }
        this.onGround = !air;
    }
    dispose() { this.char.dispose(); }
}
const seenIds = new Set(), rankBuf = [];
function syncRemotes(dt, t) {
    const room = net.room;
    if (!room || !room.state || !room.state.players) return;
    seenIds.clear();
    // (first who is there and how near: a handful of numbers, sorted nearest first)
    let n = 0, made = 0;
    room.state.players.forEach((p, id) => {
        if (id === room.sessionId) {
            if (S.name !== p.name) { S.name = p.name; myLabel(); }
            return;
        }
        seenIds.add(id);
        let r = remotes.get(id);
        // (one new runner a frame: building a character is a few milliseconds, and a room full of them all at once is a frame lost on a phone)
        if (!r) { if (made >= 1) return; made++; r = new Remote(p, id); remotes.set(id, r); }
        r.dist2 = (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 + (p.world === S.world ? 0 : 1e9);
        let i = n++;
        while (i > 0 && rankBuf[i - 1].dist2 > r.dist2) { rankBuf[i] = rankBuf[i - 1]; i--; }
        rankBuf[i] = r; r.pl = p;
    });
    for (let i = 0; i < n; i++) { const r = rankBuf[i]; r.rank = i; r.update(r.pl, dt, t); }
    rankBuf.length = n;
    for (const [id, r] of remotes) if (!seenIds.has(id)) { r.dispose(); remotes.delete(id); }
}

// =====================================================================================
// HUD buttons
// =====================================================================================
let switching = false;
// (the button lets go of the keyboard: SPACE jumps, it never presses the last button clicked again)
const bind = (sel, fn) => { const el = $(sel); if (!el) return; tapOn(el, () => { sfx('click'); el.blur(); fn(); }); };
// INVITE: Bloxity's invite link, shared where the phone can, else copied
async function inviteFriends() {
    let link = '';
    try { link = String((await BX.getInviteLink()) || ''); } catch (e) { /* the page's own address */ }
    if (!link) link = location.href;
    try { if (isTouch && navigator.share) { await navigator.share({ title: 'Tapioca Keys', text: 'Come run the Boba Run with me!', url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); toast('🔗 Invite link copied: send it to your friends!', '#7dff6b'); } catch (e) { askConfirm('🔗', 'Invite friends', 'Send them this link:<br><small>' + esc(link) + '</small>', 'OK', () => {}); }
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the left column's big buttons
bind('#bInvite', () => inviteFriends());
bind('#bRebirth', () => openPanel('rebirth'));
bind('#bTrails', () => openPanel('inv', 'trails'));
bind('#bShop', () => openPanel('shop'));
bind('#bSound', () => actions.toggleSound());
bind('#bWorlds', () => openPanel('worlds'));
let treadAskAt = -9;
actions.toTread = () => { if (P.knocked) return; treadAskAt = clockT; goTo('post'); toast('🏃 To your best treadmill!', '#7af4ff'); };
// the corner: the gear and the menu (three bars: its sheet binds its own cells in ui.js)
bind('#bSettings', () => openPanel('settings'));
bind('#bMore', () => moreToggle());
// the right column
bind('#bX2', () => { if (S.x2) { toast('⚡ 2X SPEED is on: ' + Math.ceil(((S.x2Until || 0) - net.now()) / 60000) + ' min left', '#7dff6b'); return; } askConfirm('⚡', '2X SPEED', 'Double Speed from every step for ' + CFG.boostP2Mins + ' minutes' + (BX.adsAvailable() ? ' (or ' + CFG.adX2Mins + ' minutes for a short ad)' : '') + '.', '💎 ' + CFG.boostP2Gems, () => net.send('x2', {}), BX.adsAvailable() ? { label: '▶ FREE', act: () => actions.adX2() } : null); });
// x2 WINS (Gems), STATS (your Speed), the three +SPEED buttons (Gems), SKIP the stage you're in (Gems)
const askW2 = () => { if ((S.w2Until || 0) > net.now()) { toast('🏆 x2 WINS is on: ' + Math.ceil(((S.w2Until || 0) - net.now()) / 60000) + ' min left', '#7dff6b'); return; } askConfirm('🏆', 'x2 WINS', 'Double the Wins from every door for ' + CFG.boostW2Mins + ' minutes.', '💎 ' + CFG.boostW2Gems, () => net.send('w2', {})); };
bind('#bW2', askW2);
bind('#bStats', () => openPanel('stats'));
for (let i = 0; i < 3; i++) bind('#sp' + i, () => {
    const k = (CF.SPEED_PACKS || [])[i];
    if (!k) return;
    const n = fmt(CF.rewardSpeed({ speed: k.sp }, S.lv));
    askConfirm('⚡', '+' + n + ' SPEED', 'Get ' + n + ' Speed (and as much XP) right now.', '💎 ' + k.gems, () => net.send('spack', { i }));
});
const askSkip = () => { if (P.knocked) return; askConfirm('⏩', 'SKIP THIS STAGE?', 'Jump straight past this stage\'s door (it pays no Wins).', '💎 ' + (CFG.skipGems || 8), () => net.send('skip', {}), BX.adsAvailable() ? { label: '▶ FREE', act: () => actions.adSkip() } : null); };
bind('#bSkip', askSkip);
bind('#questLine', () => openPanel('quests'));
bind('#winsBox', () => openPanel('boards'));
bind('#gemsBox', () => openPanel('shop', 'boosts'));
// Max Speed: type a walking speed (up to the top your Level gives), OK or Enter. The keys go to the box, never to your feet; a phone
// shows its number pad
(function customSpeed() {
    const box = $('#csIn');
    const apply = (quiet) => {
        const v = parseInt(box.value, 10), top = maxWalk(S);
        if (!isFinite(v)) { updateHud(); return; }
        const c = clamp(v, 8, Math.floor(top));
        // (your top speed: 0, so it keeps up with your Level)
        S.cs = c >= Math.floor(top) ? 0 : c;
        storageSet('tpk1_cs', String(S.cs));
        box.value = String(Math.round(walkTop()));
        updateHud();
        if (quiet === true) return;
        toast('🏃 Walking speed: ' + Math.round(walkTop()) + (S.cs ? '' : ' (your max)'), '#7af4ff');
    };
    box.addEventListener('focus', () => { for (const k in keys) keys[k] = false; touchJump = false; P.holdDash = false; box.select(); });
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { apply(); box.blur(); } else if (e.key === 'Escape') { box.blur(); updateHud(); } });
    box.addEventListener('input', () => { const d = box.value.replace(/\D/g, '').slice(0, 3); if (d !== box.value) box.value = d; });
    box.addEventListener('change', apply);
    tapOn($('#csOk'), () => { sfx('click'); apply(); box.blur(); });
    // − / + (touch screens): a step a tap, held it keeps going; applied at once, the box shows the speed
    const step = (d) => { const top = Math.floor(maxWalk(S)), v = clamp((parseInt(box.value, 10) || Math.round(walkTop())) + d, 8, top); box.value = String(v); apply(true); sfx('tick'); };
    for (const [id, d] of [['#csDn', -1], ['#csUp', 1]]) {
        const el = $(id); let t0 = 0, t1 = 0;
        const stop = () => { clearTimeout(t0); clearInterval(t1); };
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); stop(); step(d); t0 = setTimeout(() => { t1 = setInterval(() => step(d), 70); }, 380); });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, stop);
        el.addEventListener('click', (e) => { if (e.detail === 0) step(d); });
    }
})();
function goStage() {
    if (P.knocked) return;
    goTo('stage', frontier());
}
function fadeOut() { $('#fade').style.opacity = 1; return sleep(260); }
function fadeIn() { $('#fade').style.opacity = 0; }
let showFps = false;
actions.fpsOn = () => showFps;
actions.toggleFps = () => { showFps = !showFps; $('#fps').hidden = !showFps; };
let boards = { wins: [], speed: [], play: [], stage: [] };
actions.boards = () => boards;
actions.world = (w) => { if (w === S.world) { closeTop(); goTo('spawn'); return; } net.send('world', { w }); };
actions.toggleMusic = () => toggleMusic();
actions.toggleSound = () => { const on = toggleMusic(); toast(on ? '🎵 Music on' : '🔇 Music off', '#7de8ff'); updateHud(); };
// (a rewarded ad: one at a time)
let adAsking = false;
// a FREE skip for an ad, x2 Speed for an ad (both granted on the server once Boxity's token checks out)
actions.adsOk = () => BX.adsAvailable();
actions.adSkip = async () => {
    if (P.knocked || adAsking) return;
    if (!BX.adsAvailable()) { toast('No ad right now: try again later!', '#ff9a8a'); return; }
    adAsking = true;
    const r = await BX.showRewarded('skip-stage');
    adAsking = false;
    if (r && r.status === 'completed' && r.rewardToken) { flushSteps(); net.send('adskip', { token: r.rewardToken }); } else toast('No ad was watched: try again later!', '#ff9a8a');
};
actions.adX2 = async () => {
    if (adAsking) return;
    if (!BX.adsAvailable()) { toast('No ad right now: try again later!', '#ff9a8a'); return; }
    adAsking = true;
    const r = await BX.showRewarded('x2-speed');
    adAsking = false;
    if (r && r.status === 'completed' && r.rewardToken) net.send('adx2', { token: r.rewardToken }); else toast('No ad was watched: try again later!', '#ff9a8a');
};
actions.openBoard = (id) => { if (!BX.openLeaderboard(id || 'wins')) toast('The full leaderboards are on Bloxity', '#ffffff'); };
actions.myZ = () => P.b.z;
addEventListener('resize', () => measureHud());

// =====================================================================================
// Networking
// =====================================================================================
const BLOXITY_GAME_ID = import.meta.env.VITE_BLOXITY_GAME_ID || '';
// Hosted on Boxity: every connect resolves a pod through the Boxity matchmaker (never the fixed <id>.host route), a new Client from each
// answer, retried with a backoff while a server wakes up (up to a minute). Locally: the server that serves the page (or the dev server's
// game port). The page never works out where it is from its own address: Boxity tells it (BX.env()).
let relayId = '';
async function serverEndpoint() {
    if (BLOXITY_GAME_ID && BX.bloxity.available()) {
        const t0 = Date.now();
        let wait = 1200;
        while (Date.now() - t0 < 60000) {
            const r = await BX.resolveEndpoint(BLOXITY_GAME_ID);
            if (r && r.endpoint) { relayId = r.roomId || ''; if (r.cold) loadingText('Waking up a server…'); return r.endpoint; }
            loadingText('Waking up a server…');
            await sleep(wait); wait = Math.min(8000, wait * 1.6);
        }
        throw new Error('the Boxity matchmaker did not answer');
    }
    // (VITE_SERVER_URL: local test runs only, a game server on another local port)
    return import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:3275` : location.origin);
}
// a room by its id (?roomId= from Boxity's Open Rooms, a friend's invite, a CrazyGames invite): 'relay~colyseus' joins that pod's room
// straight away; a bare id is looked up in the room directory first (a bare joinById could land on another pod)
async function joinById(roomParam, opts) {
    const [relay, rid] = roomParam.includes('~') ? roomParam.split('~') : ['', roomParam];
    if (relay) { const c = new Client(BX.env().playUrl.replace(/^http/, 'ws') + '/v1/ws/' + relay); relayId = relay; return c.joinById(rid, opts); }
    if (BLOXITY_GAME_ID) {
        const r = await fetch(BX.env().playUrl + '/v1/dir/' + BLOXITY_GAME_ID + '/list').then((x) => x.json()).catch(() => null);
        const e = r && Array.isArray(r.rooms) ? r.rooms.find((x) => x.id === rid || x.roomId === rid || x.colyseusRoomId === rid) : null;
        if (e && e.joinUrl) return new Client(e.joinUrl).joinById(rid, opts);
    }
    return null;
}
let lastMoveSent = 0, lastMoveKey = '';
function sendMove(force) {
    // (knocked out: the beat is on your screen only; the server has you at the stage start already)
    if (switching || P.knocked) return;
    const now = performance.now();
    // ten a second while moving (what the others see is as smooth: they are drawn between two of these); a bad connection, down or stalled,
    // gets only a heartbeat, and nothing is added to what hasn't got out yet: the moves a socket holds back would all arrive at once and
    // late, and the next one says where you are anyway. (A door, a pad, a knock-out: forced, always sent, in order behind the moves
    // before it.)
    if (!force && (net.down || rejoining || now - lastMoveSent < 100 || (net.stalled && now - lastMoveSent < 1000) || net.buffered() > 700)) return;
    const b = P.b, tread = P.tread >= 0 && P.treadK > 0.3;
    const a = tread ? 3 : !b.onGround ? 2 : P.moving ? 1 : 0;
    const x = Math.round(b.x * 100), y = Math.round(b.y * 100), z = Math.round(b.z * 100), ry = Math.round(P.facing * 1000);
    const key = x + ',' + y + ',' + z + ',' + ry + ',' + a;
    // (standing still or on a treadmill: once a second says you're there)
    if (!force && key === lastMoveKey && now - lastMoveSent < 1000) return;
    lastMoveKey = key; lastMoveSent = now;
    // (the compact move: whole numbers, the stamp counted from the join; the server reads the same numbers)
    const m = [x, y, z, ry, a, Math.round(Math.hypot(b.vx, b.vz)), Math.max(0, Math.round(net.now() - net.t0))];
    if (tread) m.push(P.tread);
    net.send('mv', m);
}
function playerUid() {
    let uid = storageGet('tpk1_uid');
    if (!uid) { uid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); storageSet('tpk1_uid', uid); }
    return uid;
}
// an answer from the server: its numbers, plus what you've stepped since that it hasn't seen yet
function reconcile(m) {
    if (m.ack !== undefined) while (pending.length && pending[0].s <= m.ack) pending.shift();
    let x = out.xp, n = out.n, lx = out.lx;
    for (const p of pending) { x += p.xp; n += p.n; lx += p.lx || 0; }
    S.pendXp = x; S.pendN = n; S.pendLx = lx;
    if (m.xp !== undefined) S.xp = Math.min((m.need || S.need) - 0.01, m.xp + lx);
    delete m.xp; delete m.ack;
}
let gotProfile = false, lastGems = 0, lastWins = 0, lastReb = -1, epochSet = false, connLost = false;
async function connect(name, endpoint) {
    const id = BX.identity();
    const opts = { uid: playerUid(), name: name || id.name, token: id.token, av: packAvatar(BX.currentAvatar()), save: storageGet('tpk1_save') || '' };
    let room = null;
    // Boxity's Join button and invites open the game with ?roomId=: that room first (gone or full: normal matchmaking)
    const wantRoom = new URLSearchParams(location.search).get('roomId');
    if (wantRoom && !connect.tried) { connect.tried = true; try { room = await joinById(wantRoom, opts); } catch (e) { room = null; } }
    if (!room) { const url = endpoint || await serverEndpoint(); room = await new Client(url).joinOrCreate('run', opts); }
    net.room = room;
    net.bloxity = false;
    BX.updateRoom(relayId ? relayId + '~' + room.roomId : room.roomId);
    room.onMessage('hello', (m) => { net.offset = m.now - Date.now(); if (!epochSet) { epochSet = true; setEpoch(m.now - 300000); } if (m.join) net.t0 = m.now; net.bloxity = !!m.bloxity; pingSend(); });
    net.down = false; net.stalled = false; net.rxAt = performance.now();
    // (anything heard from the server, a state patch above all: twenty a second when all is well)
    room.onStateChange(() => { net.rxAt = performance.now(); });
    // The socket closed: the SDK comes back to the same seat by itself (the server keeps it 30 s; every 3 s at most). The game runs on
    // on this screen meanwhile (your own moving is yours), with a small "Reconnecting…" sign; what was sent and not answered goes again
    // when it's back (the server counts a step's seq once)
    room.onDrop(() => { net.down = true; room.reconnection.maxDelay = 3000; });
    room.onReconnect(() => {
        net.down = false; net.stalled = false; net.rxAt = performance.now();
        for (const p of pending) net.send('step', { n: p.n, post: p.post, s: p.s });
        flushSteps(); sendMove(true);
        // (a knock-out or a door the server may never have heard: told again; it answers each once)
        if (pendingKnock) net.send('knock', { k: pendingKnock.k, why: pendingKnock.why, n: pendingKnock.n, re: 1 });
        for (const [k, at] of doorsSent) { if (performance.now() - at < 12000) net.send('door', { k }); else doorsSent.delete(k); }
        toast('📶 Back online!', '#7dff6b');
    });
    room.onMessage('pong', onPong);
    room.onMessage('profile', (m) => {
        const first = !gotProfile;
        if (m.save) storageSet('tpk1_save', m.save);
        delete m.now;
        const prevWorld = S.world, prevShoe = S.shoe;
        // (which treadmills were open: the Wins in this message may open the next one)
        const wasOpen = first ? null : POSTS.map((c, i) => postOpen(S, i));
        reconcile(m);
        Object.assign(S, m);
        if (wasOpen) for (let i = POSTS.length - 1; i > 0; i--) if (!wasOpen[i] && !POSTS[i].gems && postOpen(S, i)) { popup('🔓', 'X' + POSTS[i].mult + ' SPEED TREADMILL OPEN!', 'Every step on the ' + POSTS[i].name + ' counts x' + POSTS[i].mult + ': press Train', '#7dff6b'); sfx('reward'); break; }
        S.x2 = (S.x2Until || 0) > net.now();
        S.profileAt = Date.now();
        gotProfile = true;
        if (!first && m.gems > lastGems) { bump('#gemsBox'); sfx('gem'); }
        if (!first && m.wins > lastWins + 0.5) bump('#winsBox');
        lastGems = m.gems; lastWins = m.wins;
        if (me) { myLabel(); me.setTrail(S.trail); me.setAura(S.aura); if (prevShoe !== S.shoe && me.setShoe) me.setShoe(S.shoe); }
        setProgress();
        if (lastReb !== S.rebirths) { lastReb = S.rebirths; document.body.classList.toggle('reborn', S.rebirths > 0); }
        // a world switch made elsewhere (another tab) shows up here
        if (!first && running && !switching && prevWorld !== S.world && view && view.w !== S.world) switchWorld(S.world, W.spawn.x, W.spawn.z);
        refreshPanels();
        updateHud();
    });
    // while running: only what changes then, four times a second
    room.onMessage('lite', (m) => {
        reconcile(m);
        S.lv = m.lv; S.need = m.need; S.wins = m.wins; S.totalSpeed = m.totalSpeed; S.speed = m.speed; S.steps = m.steps; S.megas = m.megas; S.cleared = m.cleared; S.escapes = m.escapes;
        if (m.qv !== undefined) S.qv = m.qv;
        if (m.sq !== undefined) S.sq = m.sq;
        if (m.bests) S.bests = m.bests;
        S.profileAt = S.profileAt || Date.now();
        updateHud();
    });
    room.onMessage('toast', (m) => toast(m.text, m.color));
    // the squad boost: players came or went
    room.onMessage('sq', (m) => { const was = S.sq || 0; S.sq = +m.sq || 0; if (gotProfile && S.sq > was) toast('🤝 Friend Bonus: +' + Math.round(S.sq * 100) + '% Speed a step!', '#7dff6b'); updateHud(); });
    room.onMessage('broke', (m) => notEnough(m));
    room.onMessage('code', (m) => codeResult(m));
    room.onMessage('boards', (m) => { boards = m; if (view) view.setBoards(m); if (panelIs('boards')) refreshPanels(); });
    room.onMessage('reward', (m) => { popup(m.gems && !/pc|wc/.test(m.text) ? '💎' : '🧰', m.why || 'Reward!', m.text, '#ffe24a', true); sfx('reward'); confetti(P.b); if (/wc/.test(m.text)) flyWins(8); });
    room.onMessage('levelup', (m) => {
        const was = S.lv;
        S.lv = m.lv; S.need = m.need || xpNeed(m.lv, S.rebirths); S.xp = m.xp !== undefined ? Math.min(S.need - 0.01, m.xp) : 0;
        sfx('levelup');
        levelUp(was, m.lv);
        if (me) { FX.sparkleColumn(P.b, 0x7af4ff); myLabel(); }
        updateHud();
    });
    // a door passed (no Wins, but it counts); a TO GO pad cashed in (the Wins, and you're sent home)
    room.onMessage('doorok', (m) => { doorsSent.delete(m.k); onDoorOk(m); });
    room.onMessage('togook', (m) => { if (placedNew(m)) onTogoOk(m); });
    room.onMessage('kack', (m) => { if (pendingKnock && m.n >= pendingKnock.n) pendingKnock = null; });
    room.onMessage('warped', (m) => {
        if (!placedNew(m)) return;
        const tread = clockT - treadAskAt < 3;
        warpTo(m.x, m.y, m.z).then(() => { if (tread) { treadAskAt = -9; const s = postSpot(bestPost()); P.walkTo = { x: s.x, z: s.z, until: clockT + 2.5 }; } });
    });
    room.onMessage('reborn', (m) => {
        if (!placedNew(m)) return;
        sfx('rankup');
        popup('🔄', 'REBIRTH ' + m.r + '!', 'Every step now gives x' + rebirthMult(m.r) + ' Speed and XP', '#e0a8ff');
        screenConfetti(90);
        pending.length = 0; out.n = 0; out.xp = 0; out.lx = 0; S.pendXp = 0; S.pendN = 0; S.pendLx = 0;
        P.knocked = false; chaseOff();
        teleport(m.x, 0, m.z, Math.PI);
    });
    room.onMessage('warp', (m) => { if (!placedNew(m)) return; S.world = m.w; pending.length = 0; out.n = 0; out.xp = 0; out.lx = 0; S.pendXp = 0; S.pendN = 0; S.pendLx = 0; P.knocked = false; switchWorld(m.w, m.x, m.z); });
    room.onMessage('spun', (m) => onSpun(m));
    room.onMessage('bought', (m) => {
        sfx('buy');
        screenConfetti(60);
        if (m.what === 'upgrade') toast('⬆️ Upgraded!', '#7dff6b');
        else if (m.what === 'post') toast('🏃 The ' + POSTS[m.i].name + ' is open: go and run on it!', '#7dff6b');
        // an item from Mortis's Items Shop: what it adds, and what everything you carry adds now
        else if (m.id && CF.itemById && CF.itemById[m.id]) { const it = CF.itemById[m.id]; popup('🧋', (m.fresh ? 'NEW! ' : '') + it.name.toUpperCase(), '+' + CF.itemPct(it) + '% Items Boost · all you carry: +' + Math.round(((m.mult || 1) - 1) * 100) + '%', '#ffa8dc'); refreshPanels(); }
    });
    room.onMessage('taskdone', (m) => { sfx('task'); toast('✅ Daily task done: ' + TASKS[m.k].text + '! Claim it in Quests', '#7dff6b'); });
    room.onMessage('questdone', (m) => { sfx('task'); questDone(m); if (m.wins) flyWins(m.wins); });
    room.onMessage('authed', (m) => { S.name = m.name; });
    room.onMessage('snap', (m) => { P.snaps++; teleport(m.x, m.y, m.z); });
    room.onMessage('emote', (m) => { const r = remotes.get(m.s); if (r && r.char.blox) playEmoteOn(r.char.blox, m.id); });
    room.onMessage('chat', (m) => { if (BX.hasChat()) return; const r = remotes.get(m.s); if (r) chatBubble(r.char.root, m.text); else if (m.s === room.sessionId && me) chatBubble(me.root, m.text); });
    room.onLeave((code) => {
        if (room !== net.room || leftByUs) return;
        // in the game, and the connection simply gone (the wait for the seat is over, or the SDK gave up): back in on a new one, the game
        // running on meanwhile
        if (running && code !== 4000) { rejoin(); return; }
        if (code === 4000) { $('#connectErr').textContent = 'You joined from somewhere else.'; }
        else $('#connectErr').textContent = 'Lost the connection to the server.';
        $('#start').hidden = false; $('#connectErr').hidden = false; $('#retryBtn').hidden = false; $('#loading').textContent = '';
        running = false; connLost = true;
        audioAway(true);
    });
    return room;
}
// The connection is gone for good (more than the server's 30 s, or the SDK's tries ran out): in again on a new one, the profile saved
// on this device and on the server. The server puts you in the Tea House (a stage's pearls and Slurpzilla are on your own screen, so
// there is nothing to carry over); what you stepped while away, and could not send, is lost. The game runs on meanwhile, under the
// small "Reconnecting…" sign, and the error screen only comes after a minute and a half of trying
let rejoining = false, leftByUs = false;
async function rejoin() {
    if (rejoining) return;
    rejoining = true; net.down = true;
    const t0 = performance.now();
    for (let attempt = 0; running; attempt++) {
        if (performance.now() - t0 > 90000) break;
        try {
            const saved = (storageGet('tpk1_name') || '').slice(0, 20);
            gotProfile = false;
            await connect(BX.identity().loggedIn ? '' : saved, null);
            // (a new seat: a new count of steps, nothing left over from the old one)
            pending.length = 0; out.n = 0; out.xp = 0; out.lx = 0; seq = 0; S.pendXp = 0; S.pendN = 0; S.pendLx = 0;
            pendingKnock = null; knockN = 0; placeSeen = 0; doorsSent.clear();
            P.knocked = false; chaseOff();
            const t1 = performance.now();
            while (!gotProfile && performance.now() - t1 < 6000) await sleep(50);
            const p = net.room.state.players.get(net.room.sessionId);
            if (S.world !== (view && view.w)) await switchWorld(S.world, W.spawn.x, W.spawn.z);
            else teleport(p ? p.x : W.spawn.x, 0, p ? p.z : W.spawn.z, Math.PI);
            rejoining = false;
            toast('📶 You were offline for a while: you are back in the Tea House!', '#7dff6b');
            return;
        } catch (e) {
            console.warn('[rejoin] attempt', attempt + 1, e && e.message);
            await sleep(Math.min(5000, 1200 + attempt * 800));
        }
    }
    rejoining = false;
    if (!running) return;
    $('#connectErr').textContent = 'Lost the connection to the server.';
    $('#start').hidden = false; $('#connectErr').hidden = false; $('#retryBtn').hidden = false; $('#loading').textContent = '';
    running = false; connLost = true;
    audioAway(true);
}
// a quick way round: behind a short fade (no moves go out meanwhile: the server has you where you're going already)
async function warpTo(x, y, z) {
    switching = true;
    await fadeOut();
    switching = false;
    teleport(x, y || 0, z, Math.PI);
    fadeIn();
    FX.sparkleColumn(P.b, 0x7dff6b);
}
// through a stage's end door: it pays nothing, but it counts (your Highest Stage, the quests)
function onDoorOk(m) {
    const w = S.world || 0;
    if (m.k + 1 > ((S.bests && S.bests[w]) || 0)) {
        S.bests = { ...S.bests, [w]: m.k + 1 };
        sfx('trophy');
        FX.sparkleColumn(P.b, 0x7dff6b);
        toast('🚪 Stage ' + (m.k + 1) + ' done: your Highest Stage!', '#7dff6b');
        updateHud();
    }
    // the world's last door: WORLD ESCAPED! (the next world, and what it wants)
    if (m.k === WALLS_N - 1) {
        const nx = w + 1 < WORLDS.length ? w + 1 : -1;
        setTimeout(() => { if (running && !P.knocked && !anyPopup()) escapedResults({ w, wins: 0, next: nx, open: nx >= 0 && worldOpen(S, nx), reb: nx >= 0 ? worldReb(nx) : 0 }); }, 900);
    }
}
// a TO GO pad paid: "+N WINS" flies into the counter, and you're home in the Tea House
function onTogoOk(m) {
    sfx('trophy');
    FX.coinBurst(FX.tmpV.set(P.b.x, P.b.y + 3, P.b.z));
    if (!lowQ) screenConfetti(40);
    returnFlash(m.n);
    chaseOff();
    warpTo(m.x, 0, m.z).then(() => setTimeout(offerDaily, 2500));
}
// the daily reward pops up only on the ground, between things
function offerDaily() {
    if (!running || !P.b.onGround || anyPopup() || offerDaily.done || P.b.z < W.plaza.z0) return;
    if (!dailyStatus(S.daily, net.now()).can) return;
    offerDaily.done = true;
    openPanel('daily');
}
async function playEmoteOn(avatar, id) {
    if (!avatar) return;
    const cat = await BX.loadEmotes();
    const e = cat.get(id);
    if (e && e.clip) avatar.playEmote(e.clip);
}
function chatBubble(group, text) {
    if (!group) return;
    if (group.userData.bubbleLbl) { group.remove(group.userData.bubbleLbl); group.userData.bubbleLbl.material.map.dispose(); }
    const lb = billboard([{ t: '💬 ' + text, c: '#ffffff', s: '#10203a', px: 44 }], 9, 1024, new V3(0, 11, 0), group);
    group.userData.bubbleLbl = lb;
    setTimeout(() => { if (group.userData.bubbleLbl === lb) { group.remove(lb); lb.material.map.dispose(); group.userData.bubbleLbl = null; } }, BX.bubbleSeconds() * 1000);
}
// a Boxity chat line over its sender's head (found by their Boxity account id; a newer line replaces it)
function onBoxityChat(m) {
    let root = null;
    if (m.isLocalPlayer) root = me && me.root;
    else { const uid = String(m.userId || '').replace(/^legion_/, ''); const room = net.room; if (uid && room && room.state) room.state.players.forEach((p, id) => { if (p.bx && p.bx === uid) { const r = remotes.get(id); if (r) root = r.char.root; } }); }
    if (!root) return;
    const text = BX.bubbleText(m);
    if (!BX.attachBubble(T, root, text)) chatBubble(root, text);
}

// =====================================================================================
// Every frame
// =====================================================================================
let clockT = 0, slowT = 0, pingT = 0, metaT = 20;
// the keys under every foot this frame go down: yours (a touch ahead of your stride), the nearest others', Slurpzilla's; your own key
// going down clacks (sound and key together: the keyboard's feel)
function jellyPresses(dt) {
    const J = view && view.jelly;
    pressBegin();
    let fresh = 0;
    if (J && J.keysAt) {
        const b = P.b;
        // (the key you're on, and the one your next stride is coming down on)
        if (b.onGround && !P.knocked && P.treadK < 0.3) fresh = pressAt(J, P.vx, P.vz, FOOT, true) + pressAt(J, P.vx + b.vx * 0.055, P.vz + b.vz * 0.055, 0.45, true);
        let n = 0;
        for (const r of remotes.values()) {
            if (n >= 4) break;
            if (!r.here || r.x === undefined || Math.abs(r.z - P.vz) > 70 || Math.abs(r.x - P.vx) > 60 || r.y > 1.6) continue;
            pressAt(J, r.x, r.z, FOOT);
            n++;
        }
        if (chase.on) pressAt(J, chase.x, chase.ch.jz, 1.6);
    }
    pressEnd(dt);
    if (fresh && !window.__noStepSound && clockT - (P.keyT || -9) > (lowQ ? 0.09 : 0.055)) { P.keyT = clockT; playAsmr('step', 0.36, 0.9 + RND() * 0.22); }
}
// the connection's health, every frame (cheap: two numbers): nothing heard from the server for 2 s is a stall (a bad patch of network:
// the socket is open and holds everything back), a closed socket is a drop; either way the small "Reconnecting…" sign is up. It never
// stops the game: your own moving is yours
let netSignOn = false;
function netWatch() {
    if (!running) return;
    net.stalled = !net.down && performance.now() - net.rxAt > 2000;
    const on = net.down || net.stalled || rejoining;
    if (on !== netSignOn) { netSignOn = on; $('#netSign').hidden = !on; }
}
// the Tea House's song in the Tea House, the run song on the Boba Run (it changes over at the next bar); everything in it (intensity 2)
// while Slurpzilla is at your heels
let musicZoneNow = 'plaza', musicIk = 1;
function musicZone() {
    if (switching || !running) return;
    const z = P.b.z < W.plaza.z0 ? 'run' : 'plaza';
    if (z !== musicZoneNow) { musicZoneNow = z; setMusicMode(z); }
    const ik = z === 'run' && chase.on && chase.near ? 2 : 1;
    if (ik !== musicIk) { musicIk = ik; setMusicIntensity(ik); }
}
function update(dt) {
    clockT += dt;
    const t = clockT;
    CU.uNow.value = rel(net.now());
    if (lowQ !== (getQuality() === 'low')) { lowQ = !lowQ; setFloatCap(lowQ ? 4 : 12); }
    pumpAvatars();
    beginPals();
    updateMe(dt);
    knockTick(t);
    updateSteps();
    updatePrompt();
    syncRemotes(dt, t);
    jellyPresses(dt);
    stageHud();
    musicZone();
    updateGuide(t);
    contactShadows();
    endPals();
    chipsTick();
    // (the pearls roll on the server's own seconds: the same clock the hits use)
    if (view) view.update(net.now() / 1000, camera.position.x, camera.position.z, clockT);
    updateEffects(dt);
    updateFx(dt);
    S.powerShown = speedNow();
    S.runV = P.v;
    animateCounters(dt);
    slowT -= dt;
    if (slowT <= 0) {
        slowT = 1;
        S.x2 = (S.x2Until || 0) > net.now();
        updateHud();
    }
    netWatch(dt);
    pingT -= dt;
    if (pingT <= 0) { pingT = pingEvery(); if (!net.down && net.buffered() < 300) pingSend(); }
    metaT -= dt;
    if (metaT <= 0) { metaT = 30; sendMeta(); }
}
// your own tag: your Level, your name
function myLabel() { if (me) me.setLabel(S.name, S.lv, titleOf(S.cleared)); }
// the contact shadows (Low quality): under you and everyone near
function contactShadows() {
    SH.shadowsOn(lowQ);
    if (!lowQ) { SH.begin(); SH.end(); return; }
    SH.begin();
    { const gy = P.b.onGround ? P.vy : (P.groundY || 0) + P.ride; SH.add(P.vx, gy, P.vz, Math.max(0, P.vy - gy), 3); }
    for (const r of remotes.values()) if (r.here && r.x !== undefined) { const gy = r.ride || 0; SH.add(r.x, gy, r.z, Math.max(0, r.y - gy), 3); }
    SH.end();
}
const AMB = { hazard: { color: 0xfff4c8, dir: 0.08, snow: false }, biolab: { color: 0xffc8ec, dir: 0.12, snow: false }, cryo: { color: 0xeaf8ff, dir: 0.16, snow: true }, void: { color: 0xc8b8ff, dir: 0.22, snow: false } };
function updateCameraAll(dt) {
    updateCamera(dt);
    const t = clockT;
    if (shadowDue()) snapShadow(FX.tmpV.set(P.b.x, P.b.y, P.b.z));
    updateSky(camera.position, t, dt);
    const w = S.world;
    updateAmbient(camera.position, t, AMB[WORLDS[w || 0].mood] || AMB.hazard);
    // speed lines at the edges: running fast, dashing, boosted
    const hv = Math.hypot(P.b.vx, P.b.vz);
    // (not on Low: drawing them is a canvas's worth of work every frame)
    setSpeedLines(lowQ ? 0 : clamp((hv - 30) / 40, 0, 1), dt);
}

// ----- play stats: how the game runs on this device and any error it hit -----
const fpsWin = { sum: 0, n: 0 }, errSeen = new Set(), errQueue = [];
let metaFirst = true, loadSecs = 0, lastFps = 60;
function noteError(msg, src, line, col) {
    const file = src ? String(src).split('/').pop().split('?')[0] : '';
    const k = String(msg || '?').slice(0, 150) + (file ? ' @' + file + ':' + (line || 0) + ':' + (col || 0) : '');
    if (errSeen.has(k) || errSeen.size >= 20) return;
    errSeen.add(k); errQueue.push(k);
}
window.addEventListener('error', (e) => noteError(e.message, e.filename, e.lineno, e.colno));
window.addEventListener('unhandledrejection', (e) => noteError('promise: ' + ((e.reason && e.reason.message) || e.reason)));
addEventListener('pagehide', () => { if (running) sendMeta(); });
let gpuNameCache = null;
function gpuName() {
    if (gpuNameCache !== null) return gpuNameCache;
    gpuNameCache = GPU_NAME.slice(0, 90) + (renderer.getContext().getContextAttributes().antialias ? '' : ' (no AA)');
    return gpuNameCache;
}
function sendMeta() {
    const m = { touch: isTouch, fps: fpsWin.n ? Math.round(fpsWin.sum / fpsWin.n) : lastFps, q: getQuality(), errs: errQueue.splice(0, 5) };
    fpsWin.sum = 0; fpsWin.n = 0;
    if (metaFirst) { metaFirst = false; Object.assign(m, { gpu: gpuName(), load: loadSecs, dpr: Math.round(devicePixelRatio * 100) / 100, w: innerWidth, h: innerHeight, cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0 }); }
    net.send('meta', m);
}

// ----- the smoothness watch (every half second): the resolution adapts first, then the quality -----
const fpsWatch = { t: 0, avg: 60, low: 0, good: 0, trial: null, cpuUntil: 0, fails: 0, upAt: -99, upFrom: 1, ceil: 1, ceilUntil: 0, holdUntil: 0, lows: 0 };
// a world switch builds things for a moment: the watcher looks away for a few seconds
function holdFpsWatch(secs) { fpsWatch.holdUntil = fpsWatch.t + (secs || 4); fpsWatch.avg = Math.max(fpsWatch.avg, 58); }
let watchOff = false;
function watchFps(fps) {
    if (!running || document.hidden || watchOff) return;
    const w = fpsWatch;
    w.t += 0.5;
    // a single stall (one slow half-second) doesn't count: only two in a row do
    w.lows = fps < 45 ? w.lows + 1 : 0;
    if (w.lows === 1 && fps < 45) return;
    w.avg += (fps - w.avg) * 0.35;
    if (w.t < 3 || w.t < w.holdUntil) return;
    if (w.t > w.ceilUntil) w.ceil = 1;
    if (w.trial) {
        if (w.t - w.trial.at < 2) return;
        if (w.avg < w.trial.fps * 1.06) { setResScale(w.trial.prev); w.fails++; w.cpuUntil = w.t + Math.min(240, 30 * w.fails); } else w.fails = 0;
        w.trial = null;
        return;
    }
    const scale = getResScale();
    // high frame rates first: below 54 a 60 Hz screen is already missing frames
    if (w.avg < 54 && w.t > w.cpuUntil && scale > 0.56) {
        if (w.t - w.upAt < 6) { w.ceil = w.upFrom; w.ceilUntil = w.t + 60; }
        w.trial = { at: w.t, fps: w.avg, prev: scale };
        setResScale(scale * 0.85);
        w.good = 0;
        return;
    }
    if (w.avg >= 57) {
        w.good += 0.5;
        if (w.good >= 6 && scale < w.ceil - 0.01) { w.good = 0; w.upAt = w.t; w.upFrom = scale; setResScale(Math.min(w.ceil, scale / 0.88)); }
    } else w.good = 0;
    if (!autoQualityAllowed()) return;
    w.low = w.avg < 45 && (scale <= 0.56 || w.t < w.cpuUntil) ? w.low + 0.5 : 0;
    if (w.low < 3) return;
    w.low = 0;
    const next = { high: 'medium', medium: 'low' }[getQuality()];
    if (!next) return;
    setQuality(next, true, w.t < 45);
    if (next === 'low') musicLite(true);
    toast('⚙️ Graphics set to ' + (next === 'medium' ? 'Medium' : 'Low') + ' for smoother play', '#7de8ff');
}
// Even frame pacing: on a fast screen (120 Hz and up) a frame that misses the refresh waits for the next one, so
// a game running between half and full rate shows frames of uneven length (a stutter, though the FPS is high).
// When most frames miss and some don't, it draws every other refresh instead: an even 72 on a 144 Hz screen.
const ivs = [];
let refreshMs = 0, paceN = 0, strikes = 0, pacedAt = 0, paced = false, trial = false;
function noteInterval(ms) { if (ms > 2 && ms < 60 && ivs.length < 400) ivs.push(ms); }
function paceFrames() {
    if (!running || document.hidden || isTouch) return;
    const now = performance.now();
    if (paced) { if (now - pacedAt > 30000) { paced = false; skipOdd = false; trial = true; ivs.length = 0; } return; }
    if (ivs.length < 200) return;
    paceN++;
    const s = ivs.slice().sort((a, b) => a - b), p10 = s[Math.floor(s.length * 0.1)];
    refreshMs = refreshMs ? Math.min(refreshMs, p10) : p10;
    const late = s.filter((v) => v > refreshMs * 1.5).length / s.length;
    ivs.length = 0;
    const uneven = refreshMs < 9 && late > 0.25 && late < 0.9;
    strikes = uneven ? strikes + 1 : 0;
    if ((trial && uneven) || (paceN > 3 && strikes >= 2 && fpsWatch.t >= fpsWatch.holdUntil)) {
        paced = true; skipOdd = true; pacedAt = now; strikes = 0;
        console.info('[pace] every other refresh (' + Math.round(500 / refreshMs) + ' FPS), ' + Math.round(late * 100) + '% of frames were late');
    }
    trial = false;
}
const perf = { n: 0, sum: 0, max: 0, last: 0 };
const spikes = [], slowParts = [];
let secAvg = {};
let frameErrors = 0, lastFrame = 0, loadingSignaled = false, fpsAcc = 0, fpsFrames = 0, skipOdd = false, oddFrame = false;
let rafN = 0, frameDt = 0;
// scrolled out of view in a feed (the page doesn't count as hidden then): no sound, nothing worked out or drawn
let offscreen = false, paused = false;
if ('IntersectionObserver' in window) new IntersectionObserver((es) => { offscreen = !es[es.length - 1].isIntersecting; audioAway(offscreen || connLost); }).observe($('#app'));
function frame(now) {
    requestAnimationFrame(frame);
    if (offscreen || paused) { lastFrame = 0; return; }
    rafN++;
    if (skipOdd) { oddFrame = !oddFrame; if (oddFrame) return; }
    frameDt = (now - (lastFrame || now)) / 1000;
    const dt = Math.min(0.05, frameDt);
    if (lastFrame && !skipOdd) noteInterval(now - lastFrame);
    fpsAcc += (now - (lastFrame || now)) / 1000; fpsFrames++;
    if (fpsAcc >= 0.5) {
        const fps = fpsFrames / fpsAcc;
        lastFps = Math.round(fps);
        if (running && !document.hidden) { fpsWin.sum += fps; fpsWin.n++; }
        if (showFps) $('#fps').textContent = lastFps + ' FPS';
        if (isTouch && !skipOdd && fps > 100) skipOdd = true;
        // drawing every other refresh only makes sense on a fast screen keeping up: if the refreshes themselves are slow, draw them all
        if (skipOdd && rafN / fpsAcc < 95) { skipOdd = false; paced = false; pacedAt = 0; }
        rafN = 0;
        paceFrames();
        watchFps(fps); fpsAcc = 0; fpsFrames = 0;
    }
    if (lastFrame && now - lastFrame > 45 && spikes.length < 60) spikes.push({ at: Math.round(now), ms: Math.round(now - lastFrame), work: +perf.last.toFixed(1), res: getResScale() });
    lastFrame = now;
    if (!loadingSignaled) { loadingSignaled = true; BX.triggerAllSettings(); }
    if (epochSet) CU.uNow.value = rel(net.now());
    pollGamepad();
    padButtons(dt);
    if (running) {
        const w0 = performance.now();
        try {
            prof.start();
            update(dt);
            prof.mark('update');
            updateCameraAll(dt);
            // the jelly in view (its chunks are re-chosen only when the camera's view of them changes)
            if (view && view.jelly) view.jelly.update(camera);
            prof.mark('camera+sky');
            render();
            prof.mark('render');
        } catch (e) {
            if (frameErrors++ < 5) console.error('[frame]', e);
            const at = String((e && e.stack) || '').split('\n').find((l) => /:\d+:\d+/.test(l)) || '';
            noteError('[frame] ' + ((e && e.message) || e), '', 0, 0);
            if (at) noteError('[frame at] ' + at.trim().slice(-120));
        }
        const w = performance.now() - w0;
        perf.n++; perf.sum += w; perf.max = Math.max(perf.max, w); perf.last = w;
        for (let i = 0; i < prof.parts.length; i += 2) secAvg[prof.parts[i]] = (secAvg[prof.parts[i]] || 0) + prof.parts[i + 1];
        secAvg.n = (secAvg.n || 0) + 1;
        if (w > 50 && slowParts.length < 20) { const o = {}; for (let i = 0; i < prof.parts.length; i += 2) o[prof.parts[i]] = +(o[prof.parts[i]] || 0) + +prof.parts[i + 1].toFixed(1); slowParts.push({ at: Math.round(now), ms: Math.round(w), calls: renderer.info.render.calls, prog: renderer.info.programs.length, ...o }); }
    }
}

// =====================================================================================
// Boot: build everything behind the loading screen, join, play (no start menu)
// =====================================================================================
function loadingText(t) { window.__gameRunning = true; const el = $('#loading'); el.textContent = t; delete el.dataset.pre; }
let joining = false, joinTask = null, worldReady = null;
async function joinServer() {
    const endpointTask = serverEndpoint();
    endpointTask.catch(() => {});
    await waitForLogin(400);
    const saved = (storageGet('tpk1_name') || '').slice(0, 20);
    for (let attempt = 0; ; attempt++) {
        try { return await connect(BX.identity().loggedIn ? '' : saved, attempt === 0 ? await endpointTask : null); } catch (e) {
            if (attempt >= 4) throw e;
            console.warn('[join] attempt', attempt + 1, 'failed:', e && e.message);
            loadingText('Waking up a server…');
            await sleep(2000 * (attempt + 1));
        }
    }
}
function waitForLogin(ms) {
    if (!BX.bloxity.ready || BX.identity().loggedIn) return Promise.resolve();
    return new Promise((res) => { const t0 = performance.now(); (function check() { if (BX.identity().loggedIn || performance.now() - t0 > ms) res(); else setTimeout(check, 100); })(); });
}
async function play() {
    if (joining || running) return;
    joining = true;
    $('#connectErr').hidden = true; $('#retryBtn').hidden = true;
    if (!joinTask) joinTask = joinServer();
    initAudio();
    try {
        await worldReady;
        loadingText('Joining a server…');
        $('#loadBar').style.width = '92%';
        BX.loadingStep('Joining a server…');
        await joinTask;
        const t0 = performance.now();
        while (!gotProfile && performance.now() - t0 < 6000) await sleep(50);
    } catch (e) {
        joinTask = null;
        console.error(e);
        joining = false;
        loadingText('');
        $('#connectErr').hidden = false;
        $('#connectErr').textContent = 'Could not reach the game server. Check your connection and try again.';
        $('#retryBtn').hidden = false;
        BX.loadingEnd();
        return;
    }
    joining = false;
    if (connLost) { BX.loadingEnd(); return; }
    // your world (the one you were in last time)
    if (S.world !== view.w) buildView(S.world);
    setProgress();
    running = true;
    S.joinedAt = Date.now();
    if (!me) buildMe();
    me.setTrail(S.trail); me.setAura(S.aura);
    const p = net.room.state.players.get(net.room.sessionId);
    teleport(p ? p.x : W.spawn.x, 0, p ? p.z : W.spawn.z, Math.PI);
    cam.yaw = 0; cam.pitch = 0.2;
    loadingText('Almost there…');
    $('#loadBar').style.width = '100%';
    await primeFrames();
    if (connLost) { BX.loadingEnd(); return; }
    // everyone's avatar made behind the loading screen too
    { const t0 = performance.now(); while (avatarsPending() && performance.now() - t0 < 2000) await sleep(30); }
    fpsAcc = 0; fpsFrames = 0;
    // until a song's first loop is rendered it plays note by note (~100 audio nodes a second): fine on a PC, not on
    // a phone or a weak laptop (Low), which waits for the loop in silence
    allowLiveMusic(getQuality() !== 'low');
    startMusic();
    setMusicMode('plaza');
    $('#start').hidden = true;
    $('#start').style.opacity = '';
    $('#hud').hidden = false;
    measureHud();
    updateHud();
    showTips();
    const fresh = !S.steps && !S.pads;
    if (fresh) {
        setTimeout(() => bigText('+1 SPEED EVERY STEP!', '#ffe24a'), 500);
        setTimeout(() => toast(isTouch ? '🧋 Run up the Boba Run! Step on a TO GO pad to cash in your Wins!' : '🧋 Run up the Boba Run (WASD)! Step on a TO GO pad to cash in your Wins!', '#ffffff'), 3200);
    } else toast('👋 Welcome back, ' + (S.name || 'Runner') + '!', '#ffffff');
    setTimeout(() => { if (audioSuspended()) toast('🔊 Tap anywhere for sound!', '#7de8ff'); }, 3500);
    // the daily reward: straight away for someone back, after the first TO GO for someone new
    if (!fresh) setTimeout(offerDaily, 1500);
    canvas.focus();
    loadSecs = Math.round(performance.now() / 100) / 10;
    metaT = 8;
    BX.loadingEnd();
    adNow();
    BX.gameplayStart();
    console.info('[Bloxity] environment:', BX.env().env, '· SDK', BX.bloxity.ready ? 'ready' : 'missing');
}
async function primeFrames() {
    $('#start').style.opacity = '0.985';
    $('#hud').hidden = false;
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1500)]); } catch (e) { /* compiles on first use */ }
    for (let i = 0; i < 4; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 120); });
    const gl = renderer.getContext();
    if (!gl.fenceSync) return;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const t0 = performance.now();
    while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 1500) await sleep(15);
    gl.deleteSync(sync);
}
let tipsT0 = 0, tipsT1 = 0;
function showTips() {
    if (isTouch && !padMode) return;
    const el = $('#tips');
    const k = (key, what) => `<span><kbd>${key}</kbd>${what}</span>`;
    el.innerHTML = padMode
        ? k('L stick', 'Run') + k('A', 'Jump') + k('RT', 'DASH / sprint') + k('R stick', 'Camera') + k('Y', 'Use') + k('D-pad', 'Menus') + k('Start', 'Settings')
        : k('WASD', 'Run') + k('Space', 'Jump') + k('Shift', 'DASH / sprint') + k('Drag', 'Camera') + k('E', 'Use') + k('T', 'Teleport') + k('R', 'Home');
    el.hidden = false; el.style.opacity = 1;
    clearTimeout(tipsT0); clearTimeout(tipsT1);
    tipsT0 = setTimeout(() => { el.style.opacity = 0; }, 12000);
    tipsT1 = setTimeout(() => { el.hidden = true; }, 12900);
}
function unlockAudioOnGesture() {
    // (kept on: a phone call or another app can stop the sound again, and only a touch brings it back)
    const unlock = () => { if (audioSuspended()) resumeAudio(); };
    for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchstart', 'touchend', 'click']) addEventListener(ev, unlock, true);
}
function wirePortalSettings() {
    const embedded = (fn) => (v) => { if (BX.isEmbedded()) fn(v); };
    const pct = (v) => { const n = parseFloat(String(v)); if (!isFinite(n)) return undefined; return clamp(n > 1 ? n / 100 : n, 0, 1); };
    BX.listenSetting('master_volume', embedded((v) => { const p = pct(v); if (p !== undefined) setVolume('master', p); }));
    BX.listenSetting('music_volume', embedded((v) => { const p = pct(v); if (p !== undefined) setVolume('music', p); }));
    BX.listenSetting('graphics_quality', embedded((v) => { setQuality(v === 'Low' ? 'low' : v === 'Medium' ? 'medium' : 'high', true); musicLite(v === 'Low'); }));
    BX.listenSetting('camera_sensitivity', embedded((v) => { camSens = clamp(parseFloat(v) || 1, 0.1, 5); }));
    BX.listenSetting('show_fps', (v) => { showFps = v === 'true'; $('#fps').hidden = !showFps; });
}
function wirePortalEvents() {
    BX.onPortalEvent((event, data) => {
        // Boxity's "Reset Character": straight back to the Tea House
        if (event === 'respawn_request') { if (running && !P.knocked) goTo('spawn'); }
        else if (event === 'open_daily') openPanel('daily');
        else if (event === 'chat_message_sent' && data && !BX.hasChat()) net.send('chat', { text: String(data) });
        else if (event === 'play_emote' && data) { if (me) playEmoteOn(me.blox, String(data)); net.send('emote', { id: String(data) }); }
    });
    BX.onAvatarChanged(() => syncMyAvatar());
    BX.onProportionsChanged(() => syncMyAvatar());
    if (BX.hasChat()) BX.onChat(onBoxityChat);
    // an ad break (Boxity may start one at any time): everything stops and goes quiet, then carries on
    BX.onAdBreak(() => { paused = true; audioAway(true); for (const k in keys) keys[k] = false; touchJump = false; P.holdDash = false; }, () => { paused = false; lastFrame = 0; audioAway(offscreen || connLost); });
}
// The HUD's words and emoji painted for a few frames behind the loading screen, in the fonts and sizes
// the game uses: the first time a glyph (an emoji above all, on Windows) is drawn costs a long pause.
async function warmHudText() {
    const lines = [['🧋🍬🍵🥭🍯🦵👜🔄✨🌈🌍⚙️🎁❄️🌟🧰🚀🛸🌙🪐🌌🌀🔁🚧🧪❄️⚡📋🥾🦿🪪📦🥚🤝⏩☣️🚨🚪', 2.3], ['🔊🔇🏆🎯✅⭐🎡🏁👟🎟️🏠🔥📍🚩🍀♥', 1.8], ['🥉🥈🥇🔒🔓💬👋🏃🎉📶🐾💎⚡⬆️🏳️🎮⏱️', 1.4], ['⚡🍀🏠🎟️✓✕−+🎮🚩🔥📍💎🏆🚀🌀🔒', 2.6]];
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;width:3000px;opacity:0.01;pointer-events:none;z-index:1';
    d.innerHTML = lines.map(([em, s]) => `<div style="font-size:${s}rem;white-space:nowrap">${em}</div>`).join('')
        + [['var(--chunky)', 3, 400, 'o'], ['var(--chunky)', 2, 400, 'o'], ['var(--font)', 2.3, 700, 'o'], ['var(--font)', 1.1, 700, 'o1']]
            .map(([f, s, w, c]) => `<div class="${c}" style="font-family:${f};font-size:${s}rem;font-weight:${w};white-space:nowrap">LEVEL UP Level SPEED 2X WALK · MAX Walking at OK TRAIL &amp; AURA UPGRADES REBIRTH REBIRTHS STAGES INVITE Trails Shop Sound Worlds Rebirth x / STEP XP SPLAT! SLURP! TO GO! Hop on a treadmill! Train your Speed Earn Wins Reach Level Pass Stage Buy a topping Claim your quest reward! Tea House Topping Shop Stage 0123456789 FREE! Daily Playtime Wheel Quests Codes Inventory Stats Leaderboards Teleport WINS OPEN! MIN left x2 SPEED x2 WINS MAX SPEED Top: Items Streak Trail +1.5 K M B / % SKIP SPIN! Next in</div>`).join('');
    document.body.appendChild(d);
    for (let i = 0; i < 3; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 150); });
    d.remove();
    // and once in a canvas (name tags, chat bubbles and signs are drawn there)
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 140;
    const cx = cv.getContext('2d');
    for (const px of [36, 44, 52, 70, 76]) { cx.font = '700 ' + px + 'px Fredoka, "Arial Rounded MT Bold", sans-serif'; cx.fillText('💬💎🔒🔓🏆🚀⭐✓🥚🚧🧪 Lv. 0123456789 Speed Wins Stage', 4, 100); }
}
// The sound bank: made by a worker on another core while the world is built here (on a weak phone that was over a second of loading
// on this thread). Should the worker not start, or not answer in time, it's made here as before.
function startSounds(low) {
    const here = () => buildAsmr(pause, low);
    let w = null;
    try { w = new Worker(new URL('./asmr-worker.js', import.meta.url), { type: 'module' }); } catch (e) { return null; }
    return new Promise((done) => {
        let over = false;
        const end = (res) => { if (over) return; over = true; clearTimeout(tm); try { w.terminate(); } catch (e) { /* gone */ } if (res) { adoptAsmr(res, low); done(); } else here().then(done, done); };
        const tm = setTimeout(() => end(null), 20000);
        w.onmessage = (e) => end(e.data && e.data.bank ? e.data : null);
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); end(null); };
        w.postMessage({ low });
    });
}
async function prepareWorld() {
    const sounds = startSounds(getQuality() === 'low');
    // (the bar's first third is the download, shown by the page itself as the game's files arrive: index.html; the steps carry on from there)
    const step = (t, k) => { loadingText(t); BX.loadingStep(t); if (k) $('#loadBar').style.width = Math.round(34 + k * 58) + '%'; };
    step('Loading fonts…', 0.08);
    try { await Promise.race([Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('400 40px "Lilita One"')]), sleep(1500)]); } catch (e) { /* fallback font */ }
    await warmHudText();
    step('Brewing the tea…', 0.18);
    buildView(0);
    SH.initShadows();
    await pause();
    step('Cooking the pearls…', 0.36);
    if (!sounds) await buildAsmr(pause, getQuality() === 'low');
    musicLite(getQuality() === 'low');
    prerenderMusic();
    // every HUD screen and panel painted once, invisibly (the browser compiles how to draw them now)
    step('Shaking the jelly…', 0.55);
    {
        const hud = $('#hud');
        hud.hidden = false; hud.classList.add('warmui');
        measureHud();
        const lite = getQuality() === 'low', endPanels = warmPanels(lite);
        for (let i = 0; i < (lite ? 2 : 4); i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 120); });
        endPanels();
        hud.classList.remove('warmui'); hud.hidden = true;
    }
    // the warm-up: every shader the game uses (the halls', the pearls', Slurpzilla's, the pets', every effect) compiled and drawn
    // once now, not in play
    step('Slurpzilla is getting thirsty…', 0.75);
    const extras = [fxWarmGroup()];
    for (const g of extras) { g.position.set(0, -60, 0); scene.add(g); }
    beginPals(); chipsWarm(); palsWarm();
    try {
        const base = await Promise.race([loadBase(), sleep(4000)]);
        const a = base ? await createAvatar(null) : null;
        if (a) { a.root.position.set(0, -60, 10); a.update(1 / 60, { t: 0 }); scene.add(a.root); extras.push(a.root); }
    } catch (e) { /* the avatar's shaders compile when it first shows */ }
    fxShowAll(true);
    if (view && view.jelly) view.jelly.showAll();
    if (view) view.hazards.showAll(true);
    camera.position.set(0, 60, 130); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    gpuName();
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1500)]); } catch (e) { /* later */ }
    const culled = [];
    scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    render();
    for (const o of culled) o.frustumCulled = true;
    await pause();
    fxShowAll(false);
    if (view) view.hazards.showAll(false);
    for (const g of extras) scene.remove(g);
    beginPals(); endPals();
    setMood(WORLDS[view.w].mood, true);
    if (sounds) await sounds;
    console.info('[prewarm] ready,', renderer.info.programs.length, 'shaders');
}
async function boot() {
    installIcons();
    BX.initBloxity();
    joinTask = joinServer();
    joinTask.catch(() => {});
    loadBase().catch(() => {});
    worldReady = prepareWorld();
    wirePortalSettings();
    wirePortalEvents();
    // ONE identity listener (bloxity.js holds the only onUserChanged subscription): a sign-in mid-game is verified on this same
    // connection (the server swaps in the account's progress), so nobody is pulled out of their room
    BX.onIdentity((id) => {
        if (net.room && id.loggedIn && id.token && !net.bloxity) net.send('auth', { token: id.token });
        if (net.room) { setupLocalAvatar(); syncMyAvatar(); }
    });
    BX.onEnvironmentChanged(() => console.info('[Bloxity] environment:', BX.env().env));
    // (the page going away: the room is left on purpose, and not come back to by itself. A page brought back from the browser's back-forward
    // cache (a phone switching tabs) is in again on a new connection)
    addEventListener('pagehide', () => { try { if (net.room) { leftByUs = true; net.room.leave(true); } } catch (e) { /* closing anyway */ } });
    addEventListener('pageshow', (e) => { if (e.persisted && leftByUs && running) { leftByUs = false; rejoin(); } });
    $('#retryBtn').addEventListener('click', () => location.reload());
    unlockAudioOnGesture();
    requestAnimationFrame(frame);
    play();
}
boot();

// =====================================================================================
// QA: the autopilot and hooks for the test scripts
// =====================================================================================
if (import.meta.env.DEV || import.meta.env.VITE_QA) {
    window.__qa = {
        P, S, cam, net, scene, camera, Raycaster: T.Raycaster, me: () => me, renderer: () => renderer, audio: () => audioDebug(), actions, view: () => view, SG, WD,
        signs: () => (view && view.signList ? view.signList() : []),
        state: () => ({ world: S.world, x: +P.b.x.toFixed(2), y: +P.b.y.toFixed(2), z: +P.b.z.toFixed(2), onGround: P.b.onGround, wins: S.wins, gems: S.gems, lv: S.lv, xp: S.xp, speed: S.powerShown, v: +P.v.toFixed(1), rebirths: S.rebirths, shoe: S.shoe, steps: S.steps, cleared: S.cleared, escapes: S.escapes, catches: S.catches, togos: S.togos, togoWins: S.togoWins, pads: S.pads, bests: S.bests, stage: stageAt(P.b.z), tread: P.tread, knocked: P.knocked, deaths: P.deaths || 0, walk: +walkTop().toFixed(1), maxWalk: +maxWalk(S).toFixed(1), cs: S.cs, rebirthPct: rebirthPct(S), snaps: P.snaps, programs: renderer.info.programs.length, prompt: activePrompt && activePrompt.label(), q: getQuality(), others: remotes.size, qi: S.qi, hatched: S.hatched, team: S.team }),
        auto: (on) => { P.auto = on === false ? null : true; },
        // (the autopilot cashes in at stage k's TO GO pad when it is in that stage; -1: never)
        togoAt: (k) => { P.pilotTogo = k; },
        key: (code, down) => { keys[code] = !!down; if (down && code === 'Space') P.jumpPress = clockT; },
        jump: () => { P.jumpPress = clockT; },
        dash,
        // (the server's QA teleport starts a new visit there; a knock-out beat in progress goes with it)
        teleport: (x, y, z, yaw) => { net.send('qa', { tp: [x, y, z] }); P.knocked = false; teleport(x, y, z, yaw); },
        look: (yaw, pitch, dist) => { cam.yaw = yaw; cam.pitch = pitch; if (dist !== undefined) cam.dist = dist; },
        camFree: (on) => { camFree = on !== false; },
        quality: (q) => setQuality(q),
        give: (o) => net.send('qa', o),
        send: (type, m) => net.send(type, m || {}),
        panel: (k, tab) => openPanel(k, tab),
        close: () => { let n = 0; while (closeTop() && n < 9) n++; return n; },
        world: (w) => switchWorld(w, W.spawn.x, W.spawn.z),
        perf: (reset) => { const r = { frames: perf.n, avgMs: +(perf.sum / Math.max(1, perf.n)).toFixed(2), maxMs: +perf.max.toFixed(1), fps: lastFps, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, paced: skipOdd }; if (reset) { perf.n = 0; perf.sum = 0; perf.max = 0; } return r; },
        diag: () => { renderer.info.reset(); renderer.info.autoReset = false; render(); const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: renderer.getPixelRatio(), programs: renderer.info.programs.length }; renderer.info.autoReset = true; return r; },
        errors: () => [...errSeen],
        pendingKnock: () => pendingKnock,
        // (QA: what's held: geometries, textures, shader programs, the JS heap, the resolution scale in use)
        mem: () => ({ geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, progs: renderer.info.programs.length, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : 0, res: +getResScale().toFixed(2) }),
        noWatch: (on) => { watchOff = on === undefined ? true : !!on; },
        hud: (on) => { $('#hud').style.display = on ? '' : 'none'; $('#touch').style.display = on ? '' : 'none'; },
        mood: (m) => setMood(m, true),
        res: (k) => setResScale(k),
        gpu: () => gpuName(),
        spikes: () => spikes.splice(0),
        slow: () => slowParts.splice(0),
        sections: () => { const n = secAvg.n || 1, o = {}; for (const k in secAvg) if (k !== 'n') o[k] = +(secAvg[k] / n).toFixed(2); secAvg = {}; return o; },
        avatars: () => avatarsPending(),
        remotes: () => remotes,
        delays: () => [...remotes.values()].map((r) => Math.round(r.track.delay)),
        ui: { ...UIM, toast, bigText, popup, levelUp, flyWins, escapedResults },
        // (QA: a knock-out as if a pearl or Slurpzilla had you in stage k)
        knock: (k, why) => knockOut(k ?? Math.max(0, stageAt(P.b.z)), why || 'ball'),
        padNav,
        guideTarget,
        checkpoint,
        togoPad,
        northEnd,
        stageType: (k) => stagePlan(S.world || 0, k).type,
        stagePlan: (k) => stagePlan(S.world || 0, k),
        tpPost: (i) => { const sp = postSpot(i || 0); teleport(sp.x, 0, sp.z + 1, Math.PI); },
        chase: () => ({ on: chase.on, gap: chase.on ? +(chase.ch.jz - P.b.z).toFixed(1) : null, cam: +chaseCam.toFixed(2) }),
        camAt: () => camera.position.toArray().map((v) => +v.toFixed(1)),
        // (QA: the key under your foot: how far down it is, how high your feet are drawn over your body's)
        keyUnder: (r) => { let hit = null, hi = -1e9, d = 0; if (view && view.jelly) view.jelly.keysAt(P.vx, P.vz, r ?? FOOT, (k) => { const u = jellyU.uKeys.value.find((v) => v.w > 0.5 && Math.abs(v.x - k.x) < 0.05 && Math.abs(v.y - k.z) < 0.05), kd = u ? u.z : 0, h = k.top - 0.42 * kd; if (h > hi) { hi = h; hit = k; d = kd; } }); if (!hit) return { ride: P.ride, d: null }; return { ride: P.vy - P.b.y, d, top: hit.top, y: P.b.y, vy: P.vy, key: hit.x + ',' + hit.z, n: jellyU.uKeys.value.filter((v) => v.w > 0.5).length }; },
        // (QA: what stands between the camera and your runner: rays to your feet, waist and head; the first thing each one meets, if
        // it's not you)
        occl: () => {
            const rc = new T.Raycaster(), mine = me && me.root, tgt = new V3(), dir = new V3();
            rc.camera = camera;
            return [1, 3, 5].map((h) => {
                tgt.set(P.vx, P.vy + h, P.vz); dir.subVectors(tgt, camera.position);
                const d = dir.length(); rc.set(camera.position, dir.divideScalar(d)); rc.near = 0; rc.far = d - 1.2;
                const hit = rc.intersectObjects(scene.children, true).find((x) => { for (let o = x.object; o; o = o.parent) if (o === mine || !o.visible) return false; return true; });
                return hit ? (hit.object.name || hit.object.type) + '@' + hit.distance.toFixed(0) + '/' + d.toFixed(0) : '';
            });
        },
        wallZ,
    };
}
