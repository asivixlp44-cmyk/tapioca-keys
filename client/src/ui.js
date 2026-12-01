// The HUD of Tapioca Keys, laid out the way the top "+1 Speed" games are. Left (under the corner Boxity keeps for its toolbar): Wins and
// Gems over six tiles (INVITE, Rebirth, Trails, Shop, Sound, Worlds). Right: x2 Speed, x2 Wins, the Max Speed box; the gear and the menu
// (three bars: Daily, Playtime gifts, Wheel, Quests, Codes, Inventory, Stats, Leaderboards, Teleport) in the corner. Top middle: the quest
// line, the stage you're in, the toasts; the Level Up banner slides in over the quest line. Bottom middle: your Speed with the
// multipliers either side, the Level bar, the Speed packs. And every panel: the Shop (Pip's toppings, upgrades, boosts, treadmills,
// Gems), Inventory (items, trails, auras), Teleport (stages, worlds), the wheel, rebirth, quests, the daily reward, gifts, codes,
// leaderboards, stats, settings. Prices are Wins or Gems only.
// Written only when a value changes, no layout read in a frame: the bars move with transforms.
import { $, VIEW } from './engine.js';
import { S, net, actions } from './state.js';
import { sfx, setMusicDuck, getVolumes, setVolume, playAsmr, soundOff, toggleSound, toggleMusic, musicMuted } from './audio.js';
import { setQuality, getQuality } from './fx.js';
import { palSvg } from './icons.js';
// (a namespace: shared/config.js is shared with the server, and a name missing for a moment mustn't stop the page loading)
import * as CF from '../../shared/config.js';
const {
    CFG, WORLDS, WALLS_N, RARITIES, SPIN, UPGRADES, upgradeCost, stepGain, TRAILS, AURAS, POSTS, postOpen, PALS, palById, teamMax, teamMult, rebirthMult, xpNeed, worldOpen, stageName,
    worldReb, TASKS, QUESTS, DAILY, dailyStatus, dayLeft, GIFTS, PACKS, rewardText, rewardSpeed, clock, fmtComma, fmt,
} = CF;
// (every boost together, the Streak, the Speed packs, the Items Shop: newer names, with stand-ins should one be missing for a moment)
const streakMult = CF.streakMult || (() => 1);
const allBoosts = CF.allBoosts || ((p, x2, w) => stepGain(p, x2, w));
const SPEED_PACKS = CF.SPEED_PACKS || [];
const postLabel = CF.postLabel || ((c) => 'X' + c.mult + ' SPEED');
const postWant = CF.postWant || (() => '');
const upLevel = CF.upLevel || ((p, id) => (p.ups && p.ups[id]) || 0);
const maxWalk = CF.maxWalk || ((p) => Math.min(CFG.vMax, CFG.walk + 1.75 * (Math.max(1, p.lv | 0) - 1)) * (1 + 0.02 * upLevel(p, 'feet')));
const rebirthLv = CF.rebirthLv || ((r) => 10 + 5 * (r || 0));
const rebirthPct = CF.rebirthPct || ((p) => Math.min(100, Math.floor(((p.lv | 0) || 1) / rebirthLv(p.rebirths) * 100)));
const itemBoostPct = CF.itemBoostPct || ((team) => Math.round((teamMult(team) - 1) * 100));
const itemPct = CF.itemPct || ((a) => Math.round(((a && a.mult) || 1) * 100 - 100));
const itemById = CF.itemById || palById;
const stockFor = CF.stockFor || (() => []), stockSlot = CF.stockSlot || (() => 0), stockLeft = CF.stockLeft || (() => 0), stockTier = CF.stockTier || (() => 0);
// your walking speed: your Max Speed (S.cs, when you've set one under your top), never over the top speed your Level gives
export const walkTop = () => { const m = maxWalk(S); return S.cs > 0 ? Math.max(8, Math.min(S.cs, m)) : m; };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const rar = (r) => `<span class="rar" style="color:${(RARITIES[r] || RARITIES.common).color}">${(RARITIES[r] || RARITIES.common).name}</span>`;
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const WC = '<i class="wc"></i>';
// a drawn Gem for the HUD's small prices (the menus' sentences keep the emoji)
const GEM = '<i class="gc ic ic-gem"></i>';
// a drawn icon (icons.js) for a panel's title or a row
const IC = (k) => '<i class="ic ic-' + k + ' pic"></i>';
const sessionSecs = () => (S.sessionSecs || 0) + (Date.now() - S.profileAt) / 1000;
// a price in Wins: the whole number while it's small, a short one (12.5M) when it's big
const price = (v) => (v >= 1e5 ? fmt(v) : fmtComma(v));
// an item's picture, drawn once
const imgCache = new Map();
const itemImg = (a) => { let u = imgCache.get(a.id); if (!u) { u = palSvg(a); imgCache.set(a.id, u); } return u; };
// the HUD's elements, looked up once (never a query in a frame)
const els = Object.create(null);
const E = (id) => els[id] || (els[id] = document.getElementById(id));
const Q = (sel) => els[sel] || (els[sel] = $(sel));

// =====================================================================================
// Small things: toasts, big words, pop-ups, level ups, Wins
// =====================================================================================
// starts a CSS animation over without asking the page for its layout: the class comes back on the next frame
function replay(el) { el.classList.remove('go'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('go'))); }
// Toasts: a short list under the quest. The same words again just stay up longer; the oldest goes when there's no room.
// (the window's shape from VIEW: reading innerWidth just after adding a toast made the page lay itself out there and then)
const TOAST_MAX = () => (VIEW.portrait || VIEW.h <= 560 ? 2 : 3);
// keep: a toast the others don't push out (Wins from a gate: a quest done and the next quest arrive with it, and a phone has two slots)
// cls: 'banner' for the wide gold-edged one (the Topping Shop restocked)
export function toast(text, color, html, keep, cls) {
    const box = E('toasts');
    for (const c of box.children) if (c.dataset.t === text) { c.getAnimations().forEach((a) => { a.currentTime = 400; }); clearTimeout(c.tm); c.tm = setTimeout(() => c.remove(), cls ? 4300 : 2900); return; }
    const el = document.createElement('div');
    el.className = 'toast o1' + (cls ? ' ' + cls : ''); el.dataset.t = text; el.style.color = color || '#fff';
    if (html) el.innerHTML = text; else el.textContent = text;
    if (keep) el.dataset.keep = '1';
    box.appendChild(el);
    while (box.children.length > TOAST_MAX()) { let old = null; for (const c of box.children) if (c !== el && !c.dataset.keep) { old = c; break; } (old || box.firstChild).remove(); }
    el.tm = setTimeout(() => el.remove(), cls ? 4900 : 3300);
}
// The big moments take turns in one lane over your head: a Level, a pile of Wins, a prize never land on top of each other.
// Each shows until its time is up, a little shorter when others are waiting; Levels or Wins waiting already take in the new ones.
const lane = { q: [], on: null, t: 0 };
const LANE_KEEP = 5;
function laneNext() {
    clearTimeout(lane.t);
    if (lane.on) { lane.on.el.hidden = true; lane.on.el.classList.remove('go'); lane.on = null; }
    const it = lane.q.shift();
    // (a big moment in the middle: the stage bar and the toasts under it dim for that while, on a screen with no room for both)
    E('topStack').classList.toggle('laneon', !!it && it.kind !== 'level');
    if (!it) return;
    lane.on = it;
    it.show();
    it.el.hidden = false; replay(it.el);
    lane.t = setTimeout(laneNext, lane.q.length ? it.ms * 0.72 : it.ms);
}
function announce(kind, el, ms, show) {
    const w = lane.q.findIndex((x) => x.kind === kind);
    if (w >= 0 && (kind === 'level' || kind === 'wins')) { lane.q[w].show = show; return; }
    lane.q.push({ kind, el, ms, show });
    while (lane.q.length > LANE_KEEP) lane.q.shift();
    if (!lane.on) laneNext();
    // already up: it hurries along for what's waiting
    else if (lane.q.length === 1) { clearTimeout(lane.t); lane.t = setTimeout(laneNext, 900); }
}
export function bigText(text, color) {
    const el = E('bigText');
    announce('big', el, 1900, () => { el.textContent = text; el.style.color = color || '#ffe24a'; });
}
// sub may hold the drawn icons (html)
export function popup(icon, title, sub, color, html) {
    announce('popup', E('popup'), 2400, () => {
        E('popIc').textContent = icon; E('popT').textContent = title; E('popT').style.color = color || '#ffe24a';
        if (html) E('popS').innerHTML = sub || ''; else E('popS').textContent = sub || '';
    });
}
// "LEVEL UP / Level 15" (several in a row show as one): the banner slides down over the quest line from the top edge
let lvFrom = 0;
export function levelUp(lv0, lv1) {
    if (!lane.q.some((x) => x.kind === 'level')) lvFrom = lv0;
    const from = lvFrom;
    announce('level', E('lvlUp'), 1900, () => {
        // "Level Up! 1 » 2 / Walk Speed 16 » 18"
        const ws = (lv) => Math.round(maxWalk({ ...S, lv }));
        E('lu1').textContent = 'Level Up!  ' + from + ' » ' + lv1;
        E('lu2').textContent = 'Walk Speed  ' + ws(from) + ' » ' + ws(lv1);
    });
    bump('#lvBar');
}
let winsWaiting = 0;
export function winPop(n) {
    winsWaiting = lane.q.some((x) => x.kind === 'wins') ? winsWaiting + n : n;
    const sum = winsWaiting;
    announce('wins', E('winPop'), 1500, () => { E('winPopV').textContent = '+' + fmt(sum) + (sum === 1 ? ' WIN' : ' WINS'); });
}
export function notEnough(m) {
    sfx('denied');
    const gems = m.cur === 'gems';
    askConfirm(gems ? '💎' : '🏆', 'Not enough ' + (gems ? 'Gems' : 'Wins'), `You need ${fmtComma(m.need)} more ${gems ? 'Gems' : 'Wins'} for ${esc(m.name)}.` + (gems ? '<br><small>Gems come from quests, daily quests, gifts, codes, the wheel and the daily reward.</small>' : '<br><small>Wins come from the Boba Run: step on a TO GO pad at the end of a stage to collect them.</small>'),
        gems ? 'Quests' : 'OK', () => { if (gems) openPanel('quests'); });
}
export function codeResult(m) { toast(m.ok ? '🎟️ ' + m.text : m.text, m.ok ? '#7dff6b' : '#ff7a8a'); if (m.ok) sfx('reward'); else sfx('denied'); }
export function questDone(m) { const el = E('questLine'); if (el.animate) el.animate(POP, { duration: 500 }); toast('🎯 ' + esc(m.text) + ' &nbsp;<span style="color:#ffe24a">+ ' + m.reward + '</span>', '#7dff6b', true); }

// =====================================================================================
// The HUD (written only when a value changes; the bars move with transforms)
// =====================================================================================
const shown = { w: 0, g: 0 }, shownTxt = { w: '', g: '' };
function rollCounter(key, v, id, f, up, down) {
    const target = v || 0;
    if (shown[key] === target) return;
    shown[key] += (target - shown[key]) * (target > shown[key] ? up : down);
    if (Math.abs(target - shown[key]) < 0.05) shown[key] = target;
    const txt = f(Math.round(shown[key]));
    if (txt !== shownTxt[key]) { shownTxt[key] = txt; E(id).textContent = txt; fitLen('#' + id, txt.length > 7 ? 'xl' : txt.length > 5 ? 'l' : ''); }
}
export function animateCounters(dt) {
    // Gems count up quickly; Wins roll up over a second or so, as the trophies fly in
    const kf = Math.min(1, dt * 12), ks = Math.min(1, dt * 2.6);
    rollCounter('w', S.wins, 'winsVal', fmt, ks, kf);
    rollCounter('g', S.gems, 'gemVal', fmtComma, kf, kf);
    // the level bar and your Speed (predicted between the server's updates; the words only when they change)
    const need = S.need || xpNeed(S.lv, S.rebirths), f = Math.min(1, (S.xp || 0) / need);
    if (Math.abs(f - lvFillShown) > 0.002) { lvFillShown = f; E('lvFill').style.transform = 'scaleX(' + f.toFixed(3) + ')'; }
    const now = performance.now();
    if (now - lvNumAt > 110) {
        lvNumAt = now;
        const xt = xpText(), pv = fmt(S.powerShown || 0);
        put('#lvNum', xt); fitLen('#lvNum', xt.length > 16 ? 'xl' : xt.length > 13 ? 'l' : '');
        put('#powerVal', pv); fitLen('#powerLine', pv.length > 7 ? 'xl' : pv.length > 6 ? 'l' : '');
    }
}
// "178 / 547", "1.07K / 2.27K"
const xpText = () => fmt(Math.floor(S.xp || 0)) + ' / ' + fmt(S.need || xpNeed(S.lv, S.rebirths));
let lvFillShown = -1, lvNumAt = 0;
// a long number a size smaller (a data attribute, written only when its size changes: no measuring)
const lenShown = Object.create(null);
function fitLen(sel, k) { if (lenShown[sel] === k) return; lenShown[sel] = k; const el = Q(sel); if (k) el.dataset.len = k; else delete el.dataset.len; }
// a springy pop (an animation of its own: no class toggling, so no layout read)
const POP = [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.35 }, { transform: 'scale(1)' }];
export function bump(sel) { const el = Q(sel); if (el && el.animate) el.animate(POP, { duration: 420, easing: 'cubic-bezier(0.34, 1.6, 0.5, 1)' }); }
// every step: the level bar ticks
const TICK = [{ transform: 'scale(1)' }, { transform: 'scale(1.04)', offset: 0.4 }, { transform: 'scale(1)' }];
let tickAt = 0;
export function stepTick() { if (getQuality() === 'low') return; const now = performance.now(); if (now - tickAt < 130) return; tickAt = now; const el = E('lvBar'); if (el.animate) el.animate(TICK, { duration: 160, easing: 'ease-out' }); }
// Wins: little trophies burst out of the middle of the screen and stream into the Wins counter, each one a chime
let winsAt = null, flying = 0;
export function flyWins(n) {
    if (!winsAt || flying > 24) return;
    const box = E('flyLayer'), k = Math.min(10, Math.max(3, Math.round(Math.sqrt(n) * 2.5)));
    const fx = VIEW.w / 2, fy = VIEW.h * 0.42;
    for (let i = 0; i < k; i++) {
        const el = document.createElement('i');
        el.className = 'ic ic-trophy';
        box.appendChild(el);
        flying++;
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 80, sx = fx + Math.cos(a) * r, sy = fy + Math.sin(a) * r * 0.7;
        const at = (x, y, sc) => 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px) translate(-50%,-50%) scale(' + sc + ')';
        const anim = el.animate([
            { transform: at(fx, fy, 0.2), opacity: 0 },
            { transform: at(sx, sy, 1.3), opacity: 1, offset: 0.3 },
            { transform: at(winsAt.x, winsAt.y, 0.75), opacity: 1 },
        ], { duration: 820 + i * 60, delay: i * 50, easing: 'cubic-bezier(0.45, 0, 0.65, 1)', fill: 'both' });
        anim.onfinish = () => { el.remove(); flying--; bump('#winsBox'); playAsmr('tick', 0.14, 1.5 + i * 0.06); };
    }
}
const worth = (r) => ({ ...r, speed: rewardSpeed(r, S.lv) });
// text written only when it changed (the last thing written, by its selector)
const lastTxt = Object.create(null);
const put = (sel, v, html) => { if (lastTxt[sel] === v) return; lastTxt[sel] = v; const el = Q(sel); if (html) el.innerHTML = v; else el.textContent = v; };
// a multiplier: x1, x1.5, x2.25, x200, x6.4K
const mx = (v) => 'x' + (v >= 1000 ? fmt(v) : String(Math.round(v * 100) / 100));
let soundShown = null, pctShown = -1, bound = false;
// the open Speed packs' labels: their Speed grows with your Level
const packSpeed = (k) => rewardSpeed({ speed: k.sp }, S.lv);

// ----- the quest line: what to do next, in short words (a quest's own `line`, when it has one, else made from what it counts) -----
function questWords(Qd, p) {
    if (Qd.line) return Qd.line;
    const n = Qd.n, many = n > 1, at = many ? ' (' + fmt(p) + '/' + fmt(n) + ')' : '';
    switch (Qd.kind) {
        case 'speed': return 'Train your Speed' + at;
        case 'tread': return many ? 'Train on a treadmill' + at : 'Hop on a treadmill!';
        case 'totalWins': case 'wins': case 'togoWins': return 'Earn ' + fmtComma(n) + (n === 1 ? ' Win' : ' Wins') + at;
        case 'togos': return many ? 'Cash in at ' + n + ' TO GO pads' + at : 'Step on a TO GO pad!';
        case 'lv': return 'Reach Level ' + n + at;
        case 'best': return 'Pass Stage ' + n;
        case 'upgrades': return many ? 'Buy ' + n + ' upgrades' + at : 'Buy an upgrade';
        case 'hatch': return many ? 'Buy ' + n + ' toppings' + at : 'Buy a topping';
        case 'trail': return 'Get a trail';
        case 'rebirths': return many ? 'Rebirth ' + n + ' times' + at : 'Rebirth!';
        case 'spins': return many ? 'Spin the wheel ' + n + ' times' + at : 'Spin the wheel!';
        case 'steps': return 'Take ' + fmtComma(n) + ' steps' + at;
        default: return Qd.text + at;
    }
}
// the line: the quest in hand, then the daily quests (the first one not done; one done and not claimed; all done)
let questDoneNow = false;
function questLineText() {
    questDoneNow = false;
    const Qd = QUESTS[S.qi];
    if (Qd) return questWords(Qd, Math.min(Qd.n, S.qv || 0));
    const list = (S.jq && S.jq.list) || [];
    const open = list.find((q) => !q.c && TASKS[q.k] && q.p < TASKS[q.k].n);
    if (open) { const T = TASKS[open.k]; return T.text + ' (' + fmt(open.p) + '/' + fmt(T.n) + ')'; }
    if (list.some((q) => !q.c && TASKS[q.k] && q.p >= TASKS[q.k].n)) { questDoneNow = true; return 'Claim your quest reward!'; }
    questDoneNow = true;
    return list.length ? 'All quests done: back tomorrow!' : 'Run up the Boba Run!';
}
// the Worlds tile: shut (a padlock and what it wants) until the first other world opens
let worldKey = '';
function worldTile() {
    const w1 = WORLDS.length > 1 && !worldOpen(S, 1);
    let key = 'open', num = 0, word = '';
    if (w1) {
        if ((S.rebirths || 0) < worldReb(1)) { num = worldReb(1); word = num === 1 ? 'REBIRTH' : 'REBIRTHS'; } else { num = WALLS_N; word = 'STAGES'; }
        key = num + word;
    }
    if (key === worldKey) return;
    worldKey = key;
    const el = E('bWorlds'); el.classList.toggle('locked', w1);
    put('#worldNeed', String(num)); put('#worldTxt', w1 ? word : 'Worlds');
}
export function updateHud() {
    bindLate();
    put('#lvTxt', 'Level ' + S.lv);
    // the lines either side of the Speed number: the Items Boost and your Streak left, your trail (and aura) and Rebirth right
    put('#mItems', '+' + itemBoostPct(S.team) + '%');
    put('#mStreak', mx(streakMult(S.streak)));
    put('#mTrail', mx((TRAILS[S.trail | 0] || TRAILS[0]).mult * (AURAS[S.aura | 0] || AURAS[0]).mult)); put('#mReb', mx(rebirthMult(S.rebirths)));
    // Max Speed: the top your Level gives, the one you've chosen (the box isn't written while you're typing in it)
    const top = Math.round(maxWalk(S)), cur = Math.round(walkTop());
    put('#csMax', 'Top: ' + top);
    const ci = E('csIn');
    if (document.activeElement !== ci && ci.value !== String(cur)) ci.value = String(cur);
    // the Speed packs (Gems): what each gives at your Level
    for (let i = 0; i < SPEED_PACKS.length && i < 3; i++) { const n = fmt(packSpeed(SPEED_PACKS[i])); put('#sp' + i + 't', '+' + n + ' Speed'); fitLen('#sp' + i + 't', n.length > 5 ? 'xl' : n.length > 4 ? 'l' : ''); put('#sp' + i + 'g', GEM + ' ' + SPEED_PACKS[i].gems, true); }
    // the quest line
    const qt = questLineText(), ql = E('questLine');
    if (qt !== lastTxt.quest) { const first = lastTxt.quest === undefined; lastTxt.quest = qt; ql.textContent = qt; if (!first && ql.animate) ql.animate(POP, { duration: 420, easing: 'cubic-bezier(0.34, 1.6, 0.5, 1)' }); }
    if (ql.classList.contains('done') !== questDoneNow) ql.classList.toggle('done', questDoneNow);
    // x2 SPEED, x2 WINS: their price, or how long is left (a phone held upright has narrow cards: the price alone)
    const P = VIEW.portrait, mins = (n) => (P ? '' : ' · ' + n + ' MIN'), lft = (u) => clock((u - net.now()) / 1000) + (P ? '' : ' left');
    put('#x2Txt', S.x2 ? lft(S.x2Until || 0) : GEM + ' ' + CFG.boostP2Gems + mins(CFG.boostP2Mins), true);
    E('bX2').classList.toggle('on', !!S.x2);
    const w2 = (S.w2Until || 0) > net.now();
    put('#w2Txt', w2 ? lft(S.w2Until || 0) : GEM + ' ' + CFG.boostW2Gems + mins(CFG.boostW2Mins), true);
    E('bW2').classList.toggle('on', w2);
    // how far to a rebirth (100%: ready)
    const pct = rebirthPct(S);
    if (pct !== pctShown) { pctShown = pct; put('#rebPct', pct + '%'); E('rebPct').classList.toggle('full', pct >= 100); }
    // the Sound tile's picture (it turns the music on and off)
    const on = !(soundOff() || musicMuted());
    if (on !== soundShown) { soundShown = on; E('soundIc').className = 'mi ic ic-' + (on ? 'sound' : 'mute'); }
    worldTile();
    // badges: something to do. Each cell of the menu has its own, the menu button one for all of them
    const ds = dailyStatus(S.daily, net.now());
    const list = (S.jq && S.jq.list) || [];
    const secs = sessionSecs();
    const ready = GIFTS.filter((g, i) => !(S.gifts && S.gifts[i]) && g.min * 60 <= secs).length;
    const nw = WORLDS.findIndex((w, i) => i > S.world && worldOpen(S, i));
    const carried = (S.team || []).length, owned = PALS.reduce((n, a) => n + ((S.pals && S.pals[a.id]) || 0), 0);
    const b = {
        mDaily: ds.can ? '!' : '', mGifts: ready ? String(ready) : '', mSpin: S.spins > 0 ? String(S.spins) : '',
        mQuests: list.some((q) => !q.c && TASKS[q.k] && q.p >= TASKS[q.k].n) ? '!' : '',
        mTele: nw > 0 && !(S.seen && S.seen['w' + nw]) ? 'NEW' : '', mInv: owned > carried && carried < teamMax(S) ? '!' : '',
    };
    let any = false;
    for (const id in b) { setBadge('#' + id, b[id]); if (b[id]) any = true; }
    setBadge('#bMore', any ? '!' : '');
    // the Shop: an upgrade you can afford
    setBadge('#bShop', UPGRADES.some((u) => { const k = (S.ups && S.ups[u.id]) || 0; return k < u.max && S.wins >= upgradeCost(u, k); }) ? '!' : '');
    // the Worlds tile: a world just opened that you haven't seen
    setBadge('#bWorlds', nw > 0 && !(S.seen && S.seen['w' + nw]) ? 'NEW' : '');
    tickPanel();
    stockWatch();
}
// the buttons that only ui.js knows about (main.js gives us its tap handling once it has loaded)
function bindLate() {
    if (bound || !actions.tapOn) return;
    bound = true;
    for (const c of E('moreMenu').querySelectorAll('[data-open]')) actions.tapOn(c, () => { sfx('click'); c.blur(); openPanel(c.dataset.open); });
    // a tap outside the sheet puts it away (the catcher is over everything else, so the tap goes nowhere else)
    E('moreBack').addEventListener('pointerdown', (e) => { e.preventDefault(); moreSet(false); });
}
// ----- the menu (the three-bar button): a sheet of cells under it -----
let moreIsOpen = false;
export const moreOpen = () => moreIsOpen;
export function moreSet(on, quiet) {
    on = !!on;
    if (on === moreIsOpen) return;
    moreIsOpen = on;
    E('moreMenu').hidden = !on; E('moreBack').hidden = !on;
    E('bMore').classList.toggle('on', on);
    E('bMore').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!quiet) sfx(on ? 'open' : 'close');
    if (on) updateHud();
}
export const moreToggle = () => moreSet(!moreIsOpen);
// Pip's Topping Shop restocks on the clock: when the slot moves on one step, a banner (and the open shop is laid out again)
let stockSeen = null;
function stockWatch() {
    const slot = stockSlot(net.now());
    if (stockSeen === null) { stockSeen = slot; return; }
    if (slot === stockSeen) return;
    const step = slot === stockSeen + 1;
    stockSeen = slot;
    if (!step || E('hud').hidden) return;
    toast('🧋 TOPPING SHOP RESTOCKED!', '#ffd0ea', false, true, 'banner');
    sfx('reward');
    if (!E('modal').hidden && panelKind === 'shop' && shopTab() === 'toppings') renderPanel();
}
// The open panel's timers, written once a second on their own: a panel rebuilt under a finger loses the tap, and a rebuild
// from the frame loop means a layout. It's rebuilt only when what it shows changes (a gift's time comes).
function tickPanel() {
    const m = E('modal');
    if (m.hidden || !panelKind) return;
    const set = (sel, text) => { const el = m.querySelector(sel); if (el && el.textContent !== text) el.textContent = text; };
    if (panelKind === 'quests') set('[data-t="day"]', 'Resets in ' + clock(dayLeft(net.now())));
    else if (panelKind === 'daily') set('[data-t="daily"]', 'Next reward in ' + clock(dayLeft(net.now())));
    else if (panelKind === 'shop') {
        const left = (u) => ((u || 0) > net.now() ? 'Active: ' + clock((u - net.now()) / 1000) + ' left' : '');
        set('[data-t="stock"]', 'Restocks in ' + clock(stockLeft(net.now())));
        set('[data-t="x2"]', left(S.x2Until) || 'Double every step');
        set('[data-t="w2"]', left(S.w2Until) || 'Double the Wins you earn');
    }
    else if (panelKind === 'stats') set('[data-t="played"]', clock(statsLife()));
    else if (panelKind === 'spin' && !spinning) {
        const left = Math.max(0, (S.spinIn || 0) - (Date.now() - S.profileAt) / 1000);
        set('[data-t="spin"]', S.spins >= CFG.spinMax ? 'Spins full: use one!' : 'Next free spin in ' + clock(left));
    } else if (panelKind === 'gifts') {
        const secs = sessionSecs();
        for (let i = 0; i < GIFTS.length; i++) {
            if (S.gifts[i]) continue;
            const left = GIFTS[i].min * 60 - secs, b = m.querySelector('[data-act="gift"][data-i="' + i + '"]');
            if (!b) continue;
            if (left <= 0 && b.disabled) { renderPanel(); return; }
            if (left > 0) set('[data-act="gift"][data-i="' + i + '"]', clock(left));
        }
    }
}
function setBadge(sel, text) {
    const el = Q(sel);
    let b = el.querySelector('.badge');
    if (!text) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; el.appendChild(b); }
    if (b.textContent !== text) b.textContent = text;
}
// where the Wins counter's trophy is (for the flying trophies): read when the window changes shape, never in a frame
export function measureHud() {
    const w = E('winsBox').querySelector('.ic').getBoundingClientRect(); if (w.width > 0) winsAt = { x: w.left + w.width / 2, y: w.top + w.height / 2 };
}
// the DASH button fills back up after a dash (on a treadmill it says SPRINT)
let dashShown = -1, dashTread = null;
export function dashFill(k, tread) {
    if (tread !== dashTread) { dashTread = tread; put('#lickTxt', tread ? 'SPRINT' : 'DASH'); }
    if (Math.abs(k - dashShown) < 0.01) return;
    dashShown = k;
    E('lickFill').style.transform = 'scaleY(' + k.toFixed(2) + ')';
    E('lickBtn').classList.toggle('ready', k >= 0.99);
}
// the stage you're in, under the quest line: its name, how far to its door, its Recommended Level (a transform and short words, only when they change)
let wbKey = '', wbOn = false, wbF = -1, wbHot = null, wbSkip = null;
export function stageBar(on, name, f, txt, hot, k) {
    const el = E('wallBar');
    if (!on) { if (wbOn) { wbOn = false; el.hidden = true; document.body.classList.remove('wallbar'); } return; }
    if (!wbOn) { wbOn = true; el.hidden = false; document.body.classList.add('wallbar'); }
    // SKIP: the stage you're in, for Gems (never the last one: k is only given on the Boba Run)
    const skip = k !== undefined && k >= 0 && k < WALLS_N - 1;
    if (skip !== wbSkip) { wbSkip = skip; E('bSkip').hidden = !skip; }
    // (a long name a size smaller, so it fits a phone held upright; no measuring)
    if (name !== wbKey) { wbKey = name; const e = E('wbName'); e.textContent = name; e.dataset.len = name.length > 44 ? 'xl' : name.length > 37 ? 'l' : ''; }
    f = Math.max(0, Math.min(1, f));
    if (Math.abs(f - wbF) > 0.003) { wbF = f; E('wbFill').style.transform = 'scaleX(' + f.toFixed(3) + ')'; }
    if (hot !== wbHot) { wbHot = hot; el.classList.toggle('hot', !!hot); }
    put('#wbHp', txt);
}

// the last door of a world passed: WORLD ESCAPED! (the results screen: Boxity may show banners round it). m: { w, wins (this door's),
// next (the next world's index or -1), open (is it open already), reb (the rebirths it wants) }
let resultsBody = '', resultsTitle = '';
export function escapedResults(m) {
    const Wd = WORLDS[m.w] || WORLDS[0], N = m.next >= 0 ? WORLDS[m.next] : null;
    panelKind = 'results'; panelTab = null;
    const next = !N ? '<p class="o1" style="margin:.4rem 0 0">You escaped every world. Rebirth and run them again, faster!</p>'
        : m.open ? `<p class="o1" style="margin:.4rem 0 0">${esc(N.icon + ' ' + N.name)} is open: step through the portal at the far end!</p>`
            : `<p class="o1" style="margin:.4rem 0 0">${esc(N.icon + ' ' + N.name)} opens after ${m.reb} rebirth${m.reb === 1 ? '' : 's'}: Rebirth, then come back!</p>`;
    resultsBody = `<div style="text-align:center"><i class="ic ic-trophy" style="width:4.2rem;height:4.2rem;margin:-0.3rem 0 0.2rem"></i><div class="resPrize o">${rewardText({ wins: m.wins || 0 })}</div><p class="o1" style="margin:.6rem 0 0">You escaped ${esc(Wd.name)}: all ${WALLS_N} stages!</p>${next}
        <div style="display:flex;gap:.6rem;justify-content:center;margin-top:.9rem;flex-wrap:wrap">${N ? `<button class="btn g-gem o" data-act="goto" data-k="worlds">🌍 WORLDS</button>` : ''}<button class="btn g-green o" data-act="shut">KEEP RUNNING</button></div></div>`;
    resultsTitle = 'WORLD ESCAPED!';
    E('modal').hidden = false;
    document.body.classList.add('panelopen');
    renderPanel();
    sfx('win');
    setMusicDuck(true);
    if (actions.onPanel) actions.onPanel(true, 'results');
}

// =====================================================================================
// Panels
// =====================================================================================
let panelKind = null, panelTab = null, spinning = false, wheelAngle = 0;
let openedAt = 0;
export function openPanel(kind, tab) {
    moreSet(false, true);
    // (the old names: Pip's counter is the Shop on its Toppings tab, the upgrade bench the Shop on Upgrades, a chest booth the Inventory)
    if (kind === 'items') { kind = 'shop'; tab = 'toppings'; }
    else if (kind === 'work') { if (tab === 'trails' || tab === 'auras') kind = 'inv'; else { kind = 'shop'; tab = tab || 'upgrades'; } }
    else if (kind === 'pals') kind = 'inv';
    openedAt = performance.now();
    panelKind = kind; panelTab = tab || null;
    E('modal').hidden = false;
    document.body.classList.add('panelopen');
    renderPanel();
    sfx('open');
    setMusicDuck(true);
    if (actions.onPanel) actions.onPanel(true);
    if (kind === 'quests') net.send('want', {});
    if (kind === 'worlds' || kind === 'tele') { const nx = WORLDS.findIndex((w, i) => i > 0 && worldOpen(S, i) && !(S.seen && S.seen['w' + i])); if (nx > 0) { S.seen = { ...S.seen, ['w' + nx]: 1 }; net.send('tut', { seen: 'w' + nx }); } }
}
// (the old name of the Inventory's first tab)
export function openJaw() { openPanel('inv', 'team'); }
export function closePanel() {
    if (E('modal').hidden) return false;
    E('modal').hidden = true; panelKind = null; renderedKind = null;
    document.body.classList.remove('panelopen');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    setMusicDuck(false);
    if (actions.onPanel) actions.onPanel(false);
    sfx('close');
    return true;
}
export const panelIs = (k) => !E('modal').hidden && panelKind === k;
export function refreshPanels() { if (!E('modal').hidden && !(panelKind === 'spin' && spinning)) renderPanel(); }
function frame(title, icon, body, opts) {
    opts = opts || {};
    return `<div class="panel ${opts.cls || ''}"${opts.w ? ` style="width:min(${opts.w}rem,94vw)"` : ''}>
        <header><h2 class="o">${icon}<span class="tt">${title}</span></h2><div class="hx">${opts.hx || ''}<button class="btn g-red o x" data-close>✕</button></div></header>
        ${opts.tabs ? `<div class="tabs">${opts.tabs.map(([k, l]) => `<button class="tab o1${k === opts.tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>` : '<div></div>'}
        <div class="body">${body}</div>${opts.foot ? `<div class="foot">${opts.foot}</div>` : '<div></div>'}</div>`;
}
let renderedKind = null, renderedHtml = '';
function renderPanel() {
    const m = E('modal');
    const again = renderedKind === panelKind && !m.hidden && m.firstElementChild;
    const html = PANELS[panelKind] ? PANELS[panelKind]() : '';
    if (again && html === renderedHtml) return;
    renderedHtml = html;
    const scroller = again && m.querySelector('.body'), keep = scroller ? scroller.scrollTop : 0;
    m.innerHTML = html;
    renderedKind = panelKind;
    // a refresh of the open panel (a timer, a new value): no pop-in again, the scroll stays where it was
    if (again && m.firstElementChild) { m.firstElementChild.classList.add('still'); const b2 = m.querySelector('.body'); if (b2 && keep) b2.scrollTop = keep; }
    for (const x of m.querySelectorAll('[data-close]')) x.onclick = () => closePanel();
    m.onclick = (e) => { if (e.target === m && performance.now() - openedAt > 400) closePanel(); };
    for (const b of m.querySelectorAll('[data-tab]')) b.onclick = () => { panelTab = b.dataset.tab; sfx('click'); renderPanel(); };
    for (const b of m.querySelectorAll('[data-act]')) b.onclick = (e) => { e.stopPropagation(); doAct(b.dataset.act, b.dataset); };
    const code = m.querySelector('#codeIn');
    if (code) code.onkeydown = (e) => { if (e.key === 'Enter') doAct('code', {}); };
    for (const r of m.querySelectorAll('input[type=range]')) r.oninput = () => setVolume(r.dataset.vol, r.value / 100);
}
// a wheel prize's label
const spinLabel = (s) => (s.xp ? '<i class="pc"></i> Speed' : s.wins ? WC + ' Wins' : s.gems ? '💎 ' + s.gems : s.x2 ? 'x2 ' + s.x2 + 'm' : '');
// the Inventory's tabs, the Shop's, Teleport's
const INV_TABS = [['team', '🧋 Items'], ['trails', '🌈 Trails'], ['auras', '✨ Auras']];
const SHOP_TABS = [['toppings', '🧋 Toppings'], ['upgrades', '⬆️ Upgrades'], ['boosts', '⚡ Boosts'], ['tread', '🏃 Treadmills'], ['gems', '💎 Gems']];
const TELE_TABS = [['stages', '📍 Stages'], ['worlds', '🌍 Worlds']];
// the Shop's open tab (Toppings when none is asked for)
const shopTab = () => (SHOP_TABS.some((t) => t[0] === panelTab) ? panelTab : 'toppings');
// an item as a card (the shop's, the Inventory's): its rarity colour round it, its picture, its name and Items Boost; extra: corner tags, more lines, a button
const itemCard = (a, x) => {
    const R = RARITIES[a.rarity] || RARITIES.common;
    return `<div class="card item${x.cls ? ' ' + x.cls : ''}" style="--rc:${R.color}"><span class="rarTag">${R.name}</span>${x.tag || ''}<div class="ci"><img src="${itemImg(a)}" alt=""></div><b class="o1">${esc(a.name)}</b><span class="ibt o1">+${itemPct(a)}% Items Boost</span>${x.mid || ''}${x.btn || ''}</div>`;
};
// =====================================================================================
// Pip's Topping Shop: six offers, a new stock every few minutes (the same for everyone at your stage of the game). Each is bought for Wins,
// and only so many of it from one stock
// =====================================================================================
function toppingsBody() {
    const slot = stockSlot(net.now()), offers = stockFor(slot, stockTier(S)), got = S.stock && S.stock.slot === slot ? S.stock.n || {} : {};
    return `<div class="shopTop"><i>“Fresh toppings, made with love! Pick your favourites.” <b class="o1" style="font-style:normal">&mdash; Pip</b></i><span class="tm" data-t="stock">Restocks in ${clock(stockLeft(net.now()))}</span></div>
        <div class="grid itemGrid">${offers.map((o) => {
            const a = itemById[o.id];
            if (!a) return '';
            const left = Math.max(0, o.qty - (got[o.id] || 0)), can = S.wins >= a.wins;
            return itemCard(a, {
                cls: left ? '' : 'sold', tag: `<span class="qtyTag${left ? '' : ' none'}">${left ? left + ' left' : 'Sold out'}</span>`,
                btn: `<button class="btn ${!left ? 'g-grey' : can ? 'g-green' : 'g-orange'} o1" data-act="item" data-id="${a.id}" ${left ? '' : 'disabled'}>${left ? 'BUY ' + WC + ' ' + price(a.wins) : 'SOLD OUT'}</button>`,
            });
        }).join('')}</div>`;
}
// the Inventory's items: the ones you carry (tap one to put it away) and all you own, to carry or put away. Best: your strongest
function itemsTab(tab) {
    const slots = teamMax(S), team = S.team || [], owned = PALS.filter((a) => S.pals && S.pals[a.id] > 0).sort((a, b) => b.mult - a.mult);
    const hx = `<span class="o1">${WC} ${fmtComma(S.wins)}</span>`;
    const teamHtml = Array.from({ length: slots }, (_, i) => { const a = itemById[team[i]]; return a ? `<button class="slot" style="--rc:${(RARITIES[a.rarity] || RARITIES.common).color}" data-act="teamoff" data-id="${a.id}" title="Put ${esc(a.name)} away"><img src="${itemImg(a)}" alt=""><span class="palX o1">+${itemPct(a)}%</span></button>` : '<div class="slot empty"></div>'; }).join('');
    const body = `<div class="slots">${teamHtml}</div><div style="text-align:center;margin:.5rem 0 .8rem"><span class="palX o" style="font-size:1.25rem">Items Boost +${itemBoostPct(team)}%</span> <span class="o1" style="font-weight:700;opacity:.85">· carrying ${team.length}/${slots}</span> &nbsp;<button class="btn g-blue o1" data-act="teambest" style="padding:.2rem .8rem;font-size:1rem">Best</button></div>`
        + (owned.length ? `<div class="grid itemGrid">${owned.map((a) => {
            const on = team.filter((x) => x === a.id).length, n = S.pals[a.id], canAdd = on < n && team.length < slots;
            const btn = canAdd ? `<button class="btn g-green o1" data-act="teamon" data-id="${a.id}">Equip</button>` : on ? `<button class="btn g-grey o1" data-act="teamoff" data-id="${a.id}">Unequip</button>` : '<button class="btn g-grey o1" disabled>Slots full</button>';
            return itemCard(a, { cls: on ? 'on' : '', tag: `<span class="qtyTag">${n > 1 ? 'x' + n : ''}${on ? (n > 1 ? ' · ' : '') + on + ' on' : ''}</span>`, btn });
        }).join('')}</div>` : `<div style="text-align:center;padding:1rem 0"><i class="ic ic-bag" style="width:4rem;height:4rem"></i><p class="o1" style="font-weight:700;margin:.4rem 0 .8rem">No items yet! Pip sells them in the Tea House.</p><button class="btn g-green o" data-act="goto" data-k="items">Topping Shop</button></div>`);
    return frame('Inventory', IC('bag'), body, { w: 46, tabs: INV_TABS, tab, hx, foot: 'Every item you carry multiplies every step\'s Speed. Tap one you carry to put it away. Items stay when you rebirth.' });
}
// the Inventory's trails (for Wins) and auras (for Gems)
function stylePanel(tab) {
    const trails = tab === 'trails', list = trails ? TRAILS : AURAS, owned = trails ? (S.trails || {}) : (S.auras || {}), on = trails ? (S.trail || 0) : (S.aura || 0);
    const body = '<div class="grid">' + list.map((x, i) => {
        const have = i === 0 || owned[x.id], cost = trails ? WC + ' ' + fmt(x.wins) : '💎 ' + fmtComma(x.gems);
        const bg = x.rainbow ? 'conic-gradient(#ff4a6a,#ffd23a,#46ec50,#3ab4ff,#b45aff,#ff4a6a)' : `radial-gradient(circle at 40% 35%, #fff, ${hex(x.c1)} 60%)`;
        return `<div class="card${i === on ? ' on' : ''}"><div class="ci"><span class="sw" style="background:${bg}"></span></div><b class="o1">${esc(x.name)}</b><small>${rar(x.rarity)}</small><span class="palX o1">x${x.mult} Speed</span><button class="btn ${i === on ? 'g-grey' : have ? 'g-blue' : 'g-green'} o1" data-act="${trails ? 'trail' : 'aura'}" data-i="${i}" ${i === on ? 'disabled' : ''}>${i === on ? 'On' : have ? 'Wear' : cost}</button></div>`;
    }).join('') + '</div>';
    return frame('Inventory', IC('bag'), body, { w: 46, tabs: INV_TABS, tab, hx: `<span class="o1">${trails ? WC + ' ' + fmtComma(S.wins) : '💎 ' + fmtComma(S.gems)}</span>`, foot: trails ? 'A trail behind you, and more Speed from every step.' : 'An aura round you, and more Speed from every step.' });
}
// the worlds: where you are, where you can go
function worldsPanel(tabs, tab) {
    const body = '<div class="grid wgrid">' + WORLDS.map((w, i) => {
        const open = worldOpen(S, i), here = S.world === i, best = (S.bests && S.bests[i]) || 0;
        const btn = here ? '<button class="btn g-blue o" data-act="world" data-w="' + i + '">Back to the Tea House</button>' : open ? `<button class="btn g-green o" data-act="world" data-w="${i}">Teleport</button>` : '<button class="btn g-grey o" disabled>🔒 Locked</button>';
        return `<div class="card wcard${here ? ' on' : ''}" style="--wc:${hex(w.sea)}"><div class="ci">${w.icon}</div><b class="o1">${esc(w.name)}</b><small class="o1">${open ? 'World ' + w.rank + ' · ' + best + ' / ' + WALLS_N + ' stages · Steps x' + fmt(w.pow) : i ? (((S.bests && S.bests[i - 1]) || 0) >= WALLS_N ? '' : 'Pass Stage ' + WALLS_N + ' of ' + esc(WORLDS[i - 1].name)) + ((S.rebirths || 0) < worldReb(i) ? (((S.bests && S.bests[i - 1]) || 0) >= WALLS_N ? '' : ' · ') + worldReb(i) + ' rebirths (' + (S.rebirths || 0) + ' / ' + worldReb(i) + ')' : '') : ''}</small>${btn}</div>`;
    }).join('') + '</div>';
    return frame(tabs ? 'Teleport' : 'Worlds', IC(tabs ? 'portal' : 'world'), body, { w: 40, tabs, tab, foot: 'Every world gives more a step and pays bigger Wins. Pass a world\'s last door (and rebirth enough times) to open the next.' });
}
// STATS: what multiplies every step's Speed, and how far you've come (its play clock ticks on its own: the panel isn't rebuilt for it)
const statsLife = () => (S.playtime || 0) + Math.max(0, sessionSecs() - (S.sessionSecs || 0));
function statsPanel() {
    const W0 = WORLDS[S.world || 0] || WORLDS[0], sq = S.sq || 0, row = (label, v, cls, t) => `<div class="st${cls ? ' ' + cls : ''}"><span class="o1">${label}</span><b class="o1"${t ? ' data-t="' + t + '"' : ''}>${v}</b></div>`;
    const mult = [
        ['🔥 Streak (day ' + Math.max(1, S.streak | 0) + ')', mx(streakMult(S.streak))], ['🧋 Items', mx(teamMult(S.team))], ['🌈 Trail', mx((TRAILS[S.trail | 0] || TRAILS[0]).mult)], ['✨ Aura', mx((AURAS[S.aura | 0] || AURAS[0]).mult)],
        ['👟 ' + esc((CF.upgradeById && CF.upgradeById.soles && CF.upgradeById.soles.name) || 'Sneakers'), mx(1 + 0.15 * upLevel(S, 'soles'))], ['🔁 Rebirths', mx(rebirthMult(S.rebirths))],
        [W0.icon + ' ' + esc(W0.name), mx(W0.pow)], ['⚡ x2 Speed', S.x2 ? 'x2' : 'off'], ['🤝 Friend Bonus', '+' + Math.round(sq * 100) + '%'],
    ];
    const life = statsLife();
    const tot = [
        ['👟 Steps', fmtComma(S.steps)], ['🚪 Doors passed', fmtComma(S.pads || S.cleared || 0)], ['🏁 Stages cleared', fmtComma(S.cleared)], ['🏆 Wins earned', fmt(S.totalWins)],
        ['⚡ Top Speed', fmt(S.topSpeed)], ['🔁 Rebirths', fmtComma(S.rebirths)], ['🏃 Max walk speed', String(Math.round(maxWalk(S)))],
        ['⭐ Level', String(S.lv)], ['⏱️ Played', clock(life), 'played'],
    ];
    const body = `<div class="stGrid">${row('ALL YOUR BOOSTS', mx(allBoosts(S, S.x2, S.world, sq)) + ' SPEED', 'total')}${mult.map(([a, b]) => row(a, b)).join('')}</div>
        <h3 class="stH o1">How far you've come</h3><div class="stGrid">${tot.map(([a, b, t]) => row(a, b, 'dim2', t)).join('')}</div>`;
    return frame('Stats', IC('stats'), body, { w: 40, foot: 'Every step is +1 Speed, times all your boosts. Every other player in your server adds ' + Math.round((CFG.sqEach || 0.1) * 100) + '% (up to ' + Math.round((CFG.sqMax || 0.5) * 100) + '%).' });
}
// the Shop's upgrades (for Wins; they stay when you rebirth), as rows
function upgradeRows() {
    return UPGRADES.map((u) => {
        const n = (S.ups && S.ups[u.id]) || 0, max = n >= u.max, cost = upgradeCost(u, n), can = !max && S.wins >= cost;
        return `<div class="row"><div class="ri"><i class="ic ic-${u.id}" style="width:2.9rem;height:2.9rem"></i></div><div class="rt"><b class="o1">${esc(u.name)} <small style="display:inline;font-weight:700;color:#7dff6b">${u.stat(n)}</small></b><small>${esc(u.text)}</small><div class="prog"><i style="width:${(n / u.max * 100).toFixed(0)}%"></i></div></div><div class="rb"><button class="btn ${max ? 'g-grey' : can ? 'g-green' : 'g-grey'} o1" data-act="upgrade" data-id="${u.id}" ${max ? 'disabled' : ''}>${max ? 'MAX' : WC + ' ' + fmt(cost)}</button></div></div>`;
    }).join('');
}
// the Shop's treadmills: the ones Gems open (a price), and the ones your Wins open by themselves (what they still want)
function treadRows() {
    const sw = (c) => `<span class="sw" style="width:2.8rem;height:2.8rem;background:radial-gradient(circle at 40% 35%, #fff, ${hex(c.c)} 62%)"></span>`;
    const one = (c, i) => {
        const open = postOpen(S, i), want = postWant(S, i);
        const btn = open ? '<button class="btn g-grey o1" disabled>Open ✓</button>' : c.gems ? `<button class="btn g-gem o1" data-act="post" data-i="${i}">💎 ${c.gems}</button>` : `<button class="btn g-grey o1" disabled>🔒</button>`;
        return `<div class="row"><div class="ri">${sw(c)}</div><div class="rt"><b class="o1">${esc(c.name)}</b><small>Every step counts ${postLabel(c).replace(' SPEED', '')}${open ? '' : ' · ' + esc(want || '')}</small></div><div class="rb">${btn}</div></div>`;
    };
    const gem = POSTS.map((c, i) => ({ c, i })).filter((o) => o.c.gems), free = POSTS.map((c, i) => ({ c, i })).filter((o) => !o.c.gems);
    return `<h3 class="sec o1">Open with Gems</h3>${gem.map((o) => one(o.c, o.i)).join('')}<h3 class="sec o1">Open with Wins</h3>${free.map((o) => one(o.c, o.i)).join('')}`;
}
// the Shop's Gems: how to earn them (nothing is sold for money)
function gemRows() {
    const r = (ic, title, text, k, t, label) => `<div class="row"><div class="ri"><i class="ic ic-${ic}"></i></div><div class="rt"><b class="o1">${title}</b><small>${text}</small></div><div class="rb"><button class="btn g-green o1" data-act="goto" data-k="${k}"${t ? ` data-t="${t}"` : ''}>${label || 'GO'}</button></div></div>`;
    return `<p class="o1" style="margin:0 0 .7rem;font-weight:700">💎 Gems are earned in the game. Nothing here is for sale for money.</p>`
        + r('gift', 'Daily Rewards', 'Come back every day: 10 💎 on Day 4, 30 💎 on Day 7.', 'daily') + r('quest', 'Daily Quests', 'Five a day, and every one pays Gems.', 'quests') + r('quest', 'Quests', 'Quest after quest, Gems along the way.', 'quests')
        + r('code', 'Codes', 'Enter a code for free Gems, Wins, Speed and spins.', 'shop', 'codes', 'ENTER') + r('giftclock', 'Playtime Gifts', 'Play and claim a gift every few minutes.', 'gifts') + r('spin', 'Lucky Wheel', 'A free spin every few minutes: up to 15 💎.', 'spin', '', 'SPIN');
}
// the Shop: Pip's toppings, upgrades, boosts, treadmills, Gems. (the Upgrade bench opens it on its Upgrades tab; Codes is its own screen)
function shopPanel(tab) {
    let body = '';
    if (tab === 'boosts') {
        const left = (u) => ((u || 0) > net.now() ? 'Active: ' + clock((u - net.now()) / 1000) + ' left' : '');
        const packs = SPEED_PACKS.map((k, i) => `<div class="card"><div class="ci"><i class="ic ic-bolt"></i></div><b class="o1">+${fmt(packSpeed(k))} Speed</b><small>and as much XP, right now</small><button class="btn g-gem o" data-act="spack" data-i="${i}">💎 ${k.gems}</button></div>`).join('');
        const wins = PACKS.map((p, i) => `<div class="card"><div class="ci"><i class="ic ic-trophy"></i></div><b class="o1">${fmtComma(Math.round(p.wins * WORLDS[S.world || 0].wins))} ${WC}</b><small>${['A handful', 'A pile', 'A heap'][i] || 'Wins'} of Wins</small><button class="btn g-gem o" data-act="pack" data-id="${p.id}">💎 ${p.gems}</button></div>`).join('');
        body = `<h3 class="sec o1">Boosts</h3><div class="grid"><div class="card"><div class="ci"><i class="ic ic-bolt"></i></div><b class="o1">x2 Speed · ${CFG.boostP2Mins} min</b><small data-t="x2">${left(S.x2Until) || 'Double every step'}</small><button class="btn g-gem o" data-act="x2">💎 ${CFG.boostP2Gems}</button></div>
            <div class="card"><div class="ci"><i class="ic ic-trophy"></i></div><b class="o1">x2 Wins · ${CFG.boostW2Mins} min</b><small data-t="w2">${left(S.w2Until) || 'Double the Wins you earn'}</small><button class="btn g-gem o" data-act="w2">💎 ${CFG.boostW2Gems}</button></div></div>
            <h3 class="sec o1">Speed packs</h3><div class="grid">${packs}</div><h3 class="sec o1">Wins packs</h3><div class="grid">${wins}</div>`;
    } else if (tab === 'upgrades') body = upgradeRows();
    else if (tab === 'tread') body = treadRows();
    else if (tab === 'gems') body = gemRows();
    else body = toppingsBody();
    const foot = tab === 'upgrades' ? 'Upgrades stay when you rebirth.' : tab === 'toppings' ? `Every item you carry adds its Items Boost to every step: you carry ${(S.team || []).length} of ${teamMax(S)}. Put them on in the Inventory.` : 'Everything here is bought with Wins or Gems, all earned in the game.';
    return frame('Shop', IC('shop'), body, { w: 46, tabs: SHOP_TABS, tab, hx: `<span class="o1">${WC} ${fmtComma(S.wins)} &nbsp;💎 ${fmtComma(S.gems)}</span>`, foot });
}
function codesPanel() {
    const body = `<div style="display:flex;gap:.5rem"><input class="code" id="codeIn" maxlength="20" placeholder="Enter a code" autocomplete="off"><button class="btn g-green o" data-act="code" style="min-width:6rem">Redeem</button></div>
        <p class="note">Codes give free Speed, Wins, Gems and spins. Try TAPIOCAKEYS!</p>`;
    return frame('Codes', IC('code'), body, { w: 30 });
}
const PANELS = {
    results() { return frame(resultsTitle, '🚪', resultsBody, { w: 32 }); },
    stats() { return statsPanel(); },
    // Pip's Topping Shop (the counter in the Tea House opens it): the Shop on its Toppings tab
    items() { return shopPanel('toppings'); },
    // the Inventory: the items you carry, trails, auras
    inv() { const tab = panelTab || 'team'; return tab === 'trails' || tab === 'auras' ? stylePanel(tab) : itemsTab('team'); },
    // (the old name: a chest booth in the world opens it)
    pals() { return PANELS.inv(); },
    // the Upgrade bench: the Shop on its Upgrades tab (the old trails / auras tabs open the Inventory's)
    work() {
        if (panelTab === 'trails' || panelTab === 'auras') return stylePanel(panelTab);
        return shopPanel(SHOP_TABS.some((t) => t[0] === panelTab) ? panelTab : 'upgrades');
    },
    shop() {
        if (panelTab === 'codes') return codesPanel();
        return shopPanel(shopTab());
    },
    codes() { return codesPanel(); },
    // Teleport: the Tea House, your best treadmill (Train), any stage you've reached, the worlds
    tele() {
        const tab = panelTab || 'stages';
        if (tab === 'worlds') return worldsPanel(TELE_TABS, tab);
        const w = S.world || 0, best = Math.min(WALLS_N - 1, (S.bests && S.bests[w]) || 0);
        const stop = (k, label, sub, cls, on) => `<button class="tp ${cls}" data-act="tp" data-k="${k}"${on ? '' : ' disabled'}><b class="o1">${label}</b><small>${esc(sub)}</small></button>`;
        let body = '<div class="tpGrid">' + stop(-1, '🏠 Tea House', 'The start', 'home', true) + stop(-2, '🏃 Train', 'Your best treadmill', 'home', true);
        for (let k = 0; k < WALLS_N; k++) body += stop(k, (k <= best ? '' : '🔒 ') + 'Stage ' + (k + 1), k <= best ? stageName(w, k) : 'Not reached yet', '', k <= best);
        return frame('Teleport', IC('portal'), body + '</div>', { w: 40, tabs: TELE_TABS, tab, foot: 'Teleport to any stage of ' + esc(WORLDS[w].name) + ' you\'ve reached, to the Tea House, to a treadmill to Train, or to another world.' });
    },
    worlds() { return worldsPanel(null); },
    spin() {
        const n = SPIN.length, seg = 360 / n;
        const grad = SPIN.map((s, i) => `${s.color} ${(i * seg).toFixed(2)}deg ${((i + 1) * seg).toFixed(2)}deg`).join(',');
        const labels = SPIN.map((s, i) => `<span class="wl" style="transform:rotate(${((i + 0.5) * seg).toFixed(2)}deg)"><b class="o1">${spinLabel(s)}</b></span>`).join('');
        const left = Math.max(0, (S.spinIn || 0) - (Date.now() - S.profileAt) / 1000);
        const body = `<div class="wheelWrap"><div class="wptr"></div><div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${wheelAngle}deg)">${labels}</div><div class="whub o">SPIN</div></div>
            <div style="text-align:center;margin-top:.8rem"><button class="btn ${S.spins > 0 ? 'g-green' : 'g-grey'} o" data-act="spin" ${S.spins > 0 && !spinning ? '' : 'disabled'} style="min-width:12rem;height:3.2rem;font-size:1.5rem">${S.spins > 0 ? 'Spin! (' + S.spins + ')' : 'No spins left'}</button>
            <p class="o1" data-t="spin" style="margin:.5rem 0 0;font-weight:700">${S.spins >= CFG.spinMax ? 'Spins full: use one!' : 'Next free spin in ' + clock(left)}</p></div>`;
        return frame('Lucky Wheel', IC('spin'), body, { w: 30, foot: 'A free spin every ' + CFG.spinMins + ' minutes of play (up to ' + CFG.spinMax + ' saved). Prizes grow with you.' });
    },
    // rebirth: at 100% (a Level), your Speed and Level start again for a bigger multiplier, for good
    rebirth() {
        const r = S.rebirths || 0, need = rebirthLv(r), pct = rebirthPct(S), can = pct >= 100;
        const body = `<div class="rebBox"><div class="rebRow"><span>Rebirths</span><b>${r}</b><i>→</i><b class="g">${r + 1}</b></div>
            <div class="rebRow"><span>Speed and XP</span><b>x${rebirthMult(r)}</b><i>→</i><b class="g">x${rebirthMult(r + 1)}</b></div>
            <div class="rebRow"><span>Level needed</span><b>${need}</b><i>→</i><b class="g">${rebirthLv(r + 1)}</b></div>
            <div class="prog" style="width:100%;max-width:22rem"><i style="width:${pct}%"></i></div>
            <small class="o1" style="font-weight:700">${pct}% · Level ${S.lv} / ${need}</small>
            <div class="rebNew o1">🏁 Every door pays its first-time x3 again!</div>
            <p class="rebWarn">Your Speed goes back to 0 and your Level to 1, so you walk slower again for a while. You keep your Wins, Gems, items, upgrades, trails, auras and worlds.</p>
            <button class="btn ${can ? 'g-pink' : 'g-grey'} o" data-act="rebirth" style="min-width:14rem;height:3.4rem;font-size:1.5rem" ${can ? '' : 'disabled'}>${can ? 'Rebirth!' : 'Needs Level ' + need}</button></div>`;
        return frame('Rebirth', IC('rebirth'), body, { w: 32 });
    },
    quests() {
        const Q = QUESTS[S.qi];
        let body = '';
        if (Q) {
            const p = Math.min(Q.n, S.qv || 0);
            body += `<div class="row feat"><div class="ri"><i class="ic ic-quest"></i></div><div class="rt"><small style="color:#d8c4ff;font-weight:700">QUEST ${S.qi + 1} / ${QUESTS.length}</small><b class="o1">${esc(Q.text)}</b><div class="prog"><i style="width:${(p / Q.n * 100).toFixed(0)}%"></i></div><em>${fmt(p)} / ${fmt(Q.n)} · Reward: ${rewardText(Q)} · pays as soon as it's done</em></div></div>`;
        } else body += '<div class="row"><div class="rt"><b>🏆 Every quest done! Nobody escapes like you.</b></div></div>';
        body += `<h3 class="sec o1">🔥 Daily Quests <small data-t="day" style="opacity:.75;font-size:.85rem;font-family:var(--font)">Resets in ${clock(dayLeft(net.now()))}</small></h3>`;
        body += ((S.jq && S.jq.list) || []).map((q, i) => {
            const T = TASKS[q.k], done = q.p >= T.n;
            return `<div class="row"><div class="ri"><span class="ci" style="font-size:2.2rem">${T.icon}</span></div><div class="rt"><b class="o1">${esc(T.text)}</b><div class="prog"><i style="width:${Math.min(100, q.p / T.n * 100).toFixed(0)}%"></i></div><em>${fmt(q.p)} / ${fmt(T.n)} · ${rewardText(T)}</em></div><div class="rb"><button class="btn ${done && !q.c ? 'g-green' : 'g-grey'} o" data-act="tclaim" data-i="${i}" ${done && !q.c ? '' : 'disabled'}>${q.c ? 'Done ✓' : 'Claim'}</button></div></div>`;
        }).join('');
        return frame('Quests', IC('quest'), body, { w: 40 });
    },
    daily() {
        const st = dailyStatus(S.daily, net.now());
        const ic = (r) => (r.gems && !r.wins ? '💎' : r.wins ? WC : r.spins ? '<i class="spinIc"></i>' : r.x2 ? '✨' : '<i class="pc"></i>');
        const days = DAILY.map((r, i) => `<div class="day${i === 6 ? ' big' : ''}${i < st.day ? ' got' : ''}${i === st.day && st.can ? ' now' : ''}"><span class="o1">DAY ${i + 1}</span><span class="di">${i < st.day ? '✅' : ic(r)}</span><span class="o1">${rewardText(worth(r))}</span></div>`).join('');
        const body = `<div class="days">${days}</div><div style="text-align:center;margin-top:1rem"><button class="btn ${st.can ? 'g-green' : 'g-grey'} o" data-act="daily" ${st.can ? '' : 'disabled'} ${st.can ? '' : 'data-t="daily"'} style="min-width:12rem;height:3rem;font-size:1.4rem">${st.can ? 'Claim Day ' + (st.day + 1) : 'Next reward in ' + clock(dayLeft(net.now()))}</button></div>`;
        return frame('Daily Rewards', IC('gift'), body, { w: 44, foot: 'Come back every day: the rewards grow for 7 days in a row, and so does your Streak.' });
    },
    gifts() {
        const secs = sessionSecs();
        const body = GIFTS.map((g, i) => {
            const left = g.min * 60 - secs, got = S.gifts[i];
            return `<div class="row"><div class="ri"><i class="ic ic-${got ? 'heart' : 'gift'}"></i></div><div class="rt"><b class="o1">${rewardText(worth(g))}</b><small>After ${g.min} minutes of play</small></div><div class="rb"><button class="btn ${!got && left <= 0 ? 'g-green' : 'g-grey'} o" data-act="gift" data-i="${i}" ${!got && left <= 0 ? '' : 'disabled'}>${got ? 'Claimed' : left <= 0 ? 'Claim!' : clock(left)}</button></div></div>`;
        }).join('');
        return frame('Playtime Gifts', IC('giftclock'), body, { w: 34, foot: 'Gifts unlock the longer you play this session.' });
    },
    boards() {
        const b = actions.boards ? actions.boards() : { wins: [], speed: [], stage: [] };
        const col = (title, rows) => `<div><h3 class="sec o1" style="margin-top:.2rem">${title}</h3>${(rows || []).map((r, i) => `<div class="row" style="padding:.35rem .6rem;margin-bottom:.3rem"><b style="width:2rem">${['🥇', '🥈', '🥉'][i] || i + 1}</b><div class="rt"><b style="font-size:1rem">${esc(r.n)}</b></div><b>${fmt(r.v)}</b></div>`).join('') || '<p>Be the first!</p>'}</div>`;
        const body = `<p class="o1" style="margin:0 0 .6rem;font-weight:700">You: ${fmtComma(S.totalWins)} Wins earned, top Speed ${fmt(S.topSpeed)}</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:1rem">${col('🏆 Most Wins', b.wins)}${col('⚡ Top Speed', b.speed)}${col('🚪 Highest Stage', b.stage || [])}</div>`;
        return frame('Leaderboards', '🏆', body + `<div style="display:flex;justify-content:center;margin-top:.8rem"><button class="btn g-gem o" data-act="bxboard" style="min-width:14rem;height:2.8rem;font-size:1.1rem">🏆 Weekly &amp; All Time boards</button></div>`, { w: 46 });
    },
    settings() {
        const v = getVolumes(), q = getQuality();
        const body = `<div class="vol"><span>Graphics</span><div class="qbtns">${['low', 'medium', 'high'].map((k) => `<button class="btn g-blue o${q === k ? ' on' : ''}" data-act="quality" data-q="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
            <div class="vol"><span>Music</span><input type="range" min="0" max="100" value="${Math.round(v.music * 100)}" data-vol="music"></div>
            <div class="vol"><span>Footsteps</span><input type="range" min="0" max="100" value="${Math.round((v.asmr ?? 0.9) * 100)}" data-vol="asmr"></div>
            <div class="vol"><span>Effects</span><input type="range" min="0" max="100" value="${Math.round(v.sfx * 100)}" data-vol="sfx"></div>
            <div class="vol"><span>All sound</span><div class="qbtns"><button class="btn g-grey o" data-act="sound">${soundOff() ? 'Off' : 'On'}</button></div></div>
            <div class="vol"><span>Show FPS</span><div class="qbtns"><button class="btn g-grey o" data-act="fps">${actions.fpsOn && actions.fpsOn() ? 'On' : 'Off'}</button></div></div>
            <div class="vol"><span>Stuck?</span><div class="qbtns"><button class="btn g-blue o" data-act="home">Back to the Tea House</button></div></div>
            <p class="note">${document.body.classList.contains('pad') ? 'Left stick: run · right stick: look · RT or X: DASH (on a treadmill, hold to sprint) · A: jump · Y: use · D-pad: the buttons on screen · A: press · B: back · View: quests · L3: home · R3: zoom' : isTouch ? 'The stick runs. DASH bursts ahead (on a treadmill, hold it to sprint). JUMP the syrup and the straws. Drag to look around. MAX SPEED (right) sets how fast you walk.' : 'WASD run · SHIFT: DASH (on a treadmill, hold to sprint) · SPACE jump · E use · T teleport · B to a stage · J inventory · U upgrades · M music · R home · drag to look'}</p>`;
        return frame('Settings', IC('gear'), body, { w: 36 });
    },
};

// =====================================================================================
// What the buttons do
// =====================================================================================
function doAct(act, d) {
    sfx('click');
    switch (act) {
        // (a button that opens another panel: data-k the panel, data-t its tab; close: just close this one)
        case 'goto':
            openPanel(d.k, d.t);
            break;
        case 'shut':
            closePanel();
            break;
        case 'bxboard':
            if (actions.openBoard) actions.openBoard('wins');
            break;
        case 'spin':
            if (S.spins > 0 && !spinning) {
                spinning = true; net.send('spin', {}); renderSpinButton();
                // no answer (no spin left after all): the button comes back
                clearTimeout(spinWait); spinWait = setTimeout(() => { if (spinning) { spinning = false; refreshPanels(); } }, 4000);
            }
            break;
        case 'rebirth': {
            if (rebirthPct(S) < 100) break;
            askConfirm('🔄', 'Rebirth?', 'Your Level goes back to 1 and your Speed to 0. Every step gives x' + rebirthMult(S.rebirths + 1) + ' Speed and XP from now on.', 'Rebirth!', () => { closePanel(); net.send('rebirth', {}); });
            break;
        }
        case 'world': closePanel(); if (actions.world) actions.world(+d.w); break;
        // Teleport: the Tea House (-1), your best treadmill (-2), a stage
        case 'tp': { const k = +d.k; closePanel(); if (actions.go) { if (k === -1) actions.go('spawn'); else if (k === -2) { if (actions.toTread) actions.toTread(); else actions.go('post'); } else actions.go('stage', k); } break; }
        case 'pack': net.send('pack', { id: d.id }); break;
        case 'spack': { const k = SPEED_PACKS[+d.i]; if (!k) break; const n = fmt(packSpeed(k)); askConfirm('⚡', '+' + n + ' SPEED', 'Get ' + n + ' Speed (and as much XP) right now.', '💎 ' + k.gems, () => net.send('spack', { i: +d.i })); break; }
        case 'x2': net.send('x2', {}); break;
        case 'w2': net.send('w2', {}); break;
        case 'code': { const v = ($('#codeIn') || {}).value || ''; if (v.trim()) net.send('code', { code: v.trim() }); break; }
        case 'tclaim': net.send('tclaim', { i: +d.i }); break;
        case 'daily': net.send('daily', {}); break;
        case 'gift': net.send('gift', { i: +d.i }); break;
        case 'quality': setQuality(d.q); renderPanel(); break;
        case 'sound': toggleSound(); renderPanel(); updateHud(); break;
        case 'fps': if (actions.toggleFps) actions.toggleFps(); renderPanel(); break;
        case 'home': closePanel(); if (actions.respawn) actions.respawn(); break;
        case 'upgrade': net.send('upgrade', { id: d.id }); break;
        case 'trail': net.send('trail', { i: +d.i }); sfx('equip'); break;
        case 'aura': net.send('aura', { i: +d.i }); sfx('equip'); break;
        case 'post': net.send('post', { i: +d.i }); break;
        // Pip's Topping Shop: one of the offers
        case 'item': net.send('item', { id: d.id }); break;
        case 'teamon': net.send('team', { id: d.id, on: true }); sfx('equip'); break;
        case 'teamoff': net.send('team', { id: d.id, on: false }); break;
        case 'teambest': net.send('teamBest', {}); sfx('equip'); break;
        case 'again': closePanel(); if (actions.pressPlay) actions.pressPlay(); break;
    }
}
function renderSpinButton() { const b = E('modal').querySelector('[data-act="spin"]'); if (b) b.disabled = true; }
// the wheel's answer: turn to the prize, then show it
let spinWait = 0;
export function onSpun(m) {
    clearTimeout(spinWait);
    const seg = 360 / SPIN.length, target = -((m.i + 0.5) * seg) + (Math.random() - 0.5) * seg * 0.6;
    const base = wheelAngle + 360 * 5;
    wheelAngle = base + ((((target - base) % 360) + 360) % 360);
    const el = $('#wheel');
    spinning = true;
    if (el) { el.style.transition = 'transform 3.4s cubic-bezier(0.15, 0.85, 0.25, 1)'; el.style.transform = 'rotate(' + wheelAngle.toFixed(1) + 'deg)'; }
    let ticks = 0;
    const tick = () => { if (ticks++ < 22) { sfx('click'); setTimeout(tick, 40 + ticks * ticks * 0.35); } };
    tick();
    setTimeout(() => {
        spinning = false;
        sfx('reward');
        popup('🎡', 'YOU WON!', m.text, '#ffe24a', true);
        if (panelKind === 'spin') renderPanel();
    }, el ? 3500 : 50);
}
// a yes / no question (yes may hold html: the drawn icons)
// alt: { label, act } a second way to say yes (a rewarded ad: "▶ FREE")
export function askConfirm(icon, title, text, yes, act, alt) {
    const c = E('confirm');
    c.innerHTML = `<div class="panel"><header><h2 class="o"><span class="tt">${title}</span></h2><div class="hx"><button class="btn g-red o x" data-no>✕</button></div></header><div></div><div class="cbody"><span class="bi">${icon}</span><p>${text}</p><div class="btns"><button class="btn g-green o" data-yes>${yes}</button>${alt ? `<button class="btn g-gem o" data-alt>${alt.label}</button>` : ''}<button class="btn g-grey o" data-no>Cancel</button></div></div><div></div></div>`;
    c.hidden = false;
    for (const b of c.querySelectorAll('[data-no]')) b.onclick = () => { c.hidden = true; sfx('close'); };
    c.querySelector('[data-yes]').onclick = () => { c.hidden = true; act(); };
    if (alt) c.querySelector('[data-alt]').onclick = () => { c.hidden = true; alt.act(); };
    c.onclick = (e) => { if (e.target === c) c.hidden = true; };
}
export function closeTop() {
    if (!E('confirm').hidden) { E('confirm').hidden = true; return true; }
    if (closePanel()) return true;
    if (moreIsOpen) { moreSet(false); return true; }
    return false;
}
// the panels with their real content, for the loading warm-up; returns the clean-up
// lite (Low: a weak phone or laptop): the pop-ups of play and the menus opened first; the big menus (the Inventory, gift boxes, boards,
// worlds) are laid out the first time they're opened instead, while you stand in a menu, not seconds more of loading
// Every emoji the panels and toasts use, painted once with them: an emoji drawn for the first time in the middle of a run is a hitch
const WARM_EMOJI = '🧋🍵🥭🌙🌈✨🍬🍯🦵🍀🌍📍🏆💎⚡🎟️🎯🔥✅🎁🥇🥈🥉🏠▶⏩🔄🏃🔒🚪👟⭐🎡🔁🏁🤝📖🦘👜⬆️⏱️✓✕';
export function warmPanels(lite) {
    const m = E('modal');
    panelKind = 'spin';
    const tabbed = (k, tabs) => tabs.map((t) => { panelTab = t; return PANELS[k](); }).join('');
    if (lite) m.innerHTML = PANELS.spin() + PANELS.quests() + tabbed('shop', ['toppings']) + PANELS.rebirth() + PANELS.stats() + tabbed('tele', ['stages']);
    else m.innerHTML = PANELS.spin() + PANELS.rebirth() + PANELS.daily() + PANELS.quests() + tabbed('shop', ['toppings', 'upgrades', 'boosts', 'tread', 'gems', 'codes']) + PANELS.stats() + tabbed('inv', ['team', 'trails', 'auras']) + tabbed('tele', ['stages', 'worlds']) + PANELS.gifts() + PANELS.boards() + PANELS.settings();
    panelTab = null;
    m.hidden = false; m.classList.add('warmui');
    const em = document.createElement('div');
    em.style.cssText = 'position:absolute;left:0;top:0;opacity:0.01;pointer-events:none;white-space:nowrap;z-index:1';
    em.innerHTML = [1.1, 1.5, 2.3, 3].map((s) => `<div style="font-size:${s}rem">${WARM_EMOJI}</div>`).join('');
    document.body.appendChild(em);
    E('confirm').innerHTML = '<div class="panel"><header><h2 class="o"><span class="tt">Buy?</span></h2></header><div></div><div class="cbody"><span class="bi">🏆</span><p>Sample</p><div class="btns"><button class="btn g-green o">Yes</button></div></div><div></div></div>';
    E('confirm').hidden = false; E('confirm').classList.add('warmui');
    E('popIc').textContent = '⭐'; E('popT').textContent = 'UNLOCKED!'; E('popS').textContent = 'Sample';
    E('lu1').textContent = 'Level Up!  1 » 2'; E('lu2').textContent = 'Walk Speed  16 » 18';
    E('winPopV').textContent = '+12 WINS'; E('bigText').textContent = 'SAMPLE';
    toast('🏆 +12 Wins', '#ffe24a');
    toast('🧋 TOPPING SHOP RESTOCKED!', '#ffd0ea', false, true, 'banner');
    // the HUD's own: the menu's sheet and a badge, the Worlds tile shut, the stage bar with its SKIP, both flashes
    E('moreMenu').hidden = false; E('moreMenu').classList.add('warmui');
    setBadge('#bMore', '!'); setBadge('#mGifts', '2');
    E('bWorlds').classList.add('locked');
    E('bSkip').hidden = false;
    const kn = prepKnock(), gd = prepGold(), lit = kn.blobs.concat(gd.sparks, [kn.txt, gd.box, gd.rays]);
    kn.txt.textContent = 'SPLAT!';
    for (const i of lit) i.style.opacity = '1';
    for (const s of ['#popup', '#lvlUp', '#winPop', '#bigText', '#wallBar', '#knock', '#gold']) { $(s).hidden = false; $(s).classList.add('warmui'); }
    return () => {
        for (const s of ['#modal', '#confirm', '#popup', '#lvlUp', '#winPop', '#bigText', '#wallBar', '#knock', '#gold', '#moreMenu']) { $(s).classList.remove('warmui'); $(s).hidden = true; }
        for (const i of lit) i.style.opacity = '';
        em.remove();
        E('bSkip').hidden = true; wbSkip = null;
        E('bWorlds').classList.toggle('locked', worldKey !== 'open' && worldKey !== '');
        setBadge('#bMore', ''); setBadge('#mGifts', '');
        m.innerHTML = ''; E('confirm').innerHTML = ''; panelKind = null; renderedKind = null; E('toasts').innerHTML = '';
    };
}

export const anyPopup = () => !E('confirm').hidden || !E('modal').hidden;
// ----- the two flashes the gameplay calls -----
// the pieces of each, made once (the loading warm-up makes them too: no node is ever built in a frame of play)
let knockBits = null, goldBits = null;
function prepKnock() {
    if (!knockBits) {
        const root = E('knock'), blobs = [];
        for (let i = 0; i < 10; i++) { const b = document.createElement('i'); root.appendChild(b); blobs.push(b); }
        knockBits = { root, txt: E('knockTxt'), blobs };
    }
    return knockBits;
}
function prepGold() {
    if (!goldBits) {
        const root = E('gold'), sparks = [];
        for (let i = 0; i < 12; i++) { const b = document.createElement('i'); b.className = 'sp'; root.appendChild(b); sparks.push(b); }
        goldBits = { root, box: E('goldBox'), rays: E('goldRays'), sparks };
    }
    return goldBits;
}
// knocked out by a pearl or Slurpzilla: a short punchy SPLAT! (a pearl) or SLURP! (Slurpzilla) in the middle, pearls flying off it, under
// 0.6 s, before you're back at the stage's start (why: 'chase' | 'ball' | ...)
let knockTok = 0;
export function knockFlash(why) {
    const k = prepKnock(), slurp = why === 'chase' || why === 'monster', tok = ++knockTok;
    k.txt.textContent = slurp ? 'SLURP!' : 'SPLAT!';
    k.txt.style.color = slurp ? '#ffe6b0' : '#ff8cc4';
    k.root.hidden = false;
    for (const a of k.txt.getAnimations()) a.cancel();
    const T = k.txt.animate([
        { opacity: 0, transform: 'scale(0.3) rotate(-9deg)' },
        { opacity: 1, transform: 'scale(1.3) rotate(3deg)', offset: 0.2 },
        { opacity: 1, transform: 'scale(1) rotate(-1.5deg)', offset: 0.36 },
        { opacity: 1, transform: 'scale(1.05) rotate(0deg)', offset: 0.74 },
        { opacity: 0, transform: 'scale(1.25) rotate(2deg) translateY(-0.6rem)' },
    ], { duration: 560, easing: 'ease-out', fill: 'forwards' });
    T.onfinish = () => { if (tok === knockTok) k.root.hidden = true; };
    // pearls (or drops of milk tea) thrown out of it
    const sc = Math.min(VIEW.w, VIEW.h) / 520, col = slurp ? ['#fff4de', '#f0d4a8', '#e8c08a'] : ['#4a2a1a', '#6a3e24', '#3a2014'];
    k.blobs.forEach((b, i) => {
        const a = (i / k.blobs.length) * Math.PI * 2 + Math.random() * 0.5, r = (110 + Math.random() * 130) * sc, s = 0.6 + Math.random() * 0.9;
        b.style.background = col[i % 3];
        for (const an of b.getAnimations()) an.cancel();
        b.animate([
            { opacity: 0, transform: 'translate(0, 0) scale(0.2)' },
            { opacity: 1, transform: 'translate(' + (Math.cos(a) * r * 0.6).toFixed(0) + 'px,' + (Math.sin(a) * r * 0.6).toFixed(0) + 'px) scale(' + s.toFixed(2) + ')', offset: 0.3 },
            { opacity: 0, transform: 'translate(' + (Math.cos(a) * r).toFixed(0) + 'px,' + (Math.sin(a) * r + 30 * sc).toFixed(0) + 'px) scale(' + (s * 0.6).toFixed(2) + ')' },
        ], { duration: 480 + Math.random() * 80, easing: 'ease-out', fill: 'forwards' });
    });
    // the screen's own flash (a pink wash), over in the same time
    const fl = E('flash');
    if (fl.animate) fl.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.16 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
}
// a To-Go pad paid and sent you home: the Wins it paid (n, after multipliers). Golden rays, a big gold "+N WINS" that pops in, holds,
// and flies into the Wins counter while the trophies stream there too
let goldTok = 0;
export function returnFlash(n) {
    const g = prepGold(), tok = ++goldTok;
    E('goldTxt').textContent = '+' + fmt(n) + (n === 1 ? ' WIN' : ' WINS');
    g.root.hidden = false;
    for (const a of [...g.box.getAnimations(), ...g.rays.getAnimations()]) a.cancel();
    // (one forced layout, once a To-Go: where the words stand, to fly from there)
    const r = g.box.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const tx = (winsAt ? winsAt.x : VIEW.w * 0.1) - cx, ty = (winsAt ? winsAt.y : VIEW.h * 0.2) - cy, to = 'translate(' + tx.toFixed(0) + 'px,' + ty.toFixed(0) + 'px) ';
    g.rays.animate([
        { opacity: 0, transform: 'scale(0.4) rotate(0deg)' },
        { opacity: 1, transform: 'scale(0.9) rotate(22deg)', offset: 0.18 },
        { opacity: 0.85, transform: 'scale(1.1) rotate(55deg)', offset: 0.6 },
        { opacity: 0, transform: 'scale(1.3) rotate(80deg)' },
    ], { duration: 1500, easing: 'ease-out', fill: 'forwards' });
    const B = g.box.animate([
        { opacity: 0, transform: 'scale(0.2)' },
        { opacity: 1, transform: 'scale(1.25)', offset: 0.14 },
        { opacity: 1, transform: 'scale(0.96)', offset: 0.22 },
        { opacity: 1, transform: 'scale(1.04)', offset: 0.32 },
        { opacity: 1, transform: 'scale(1.04)', offset: 0.58 },
        { opacity: 1, transform: to + 'scale(0.22)', offset: 0.92 },
        { opacity: 0, transform: to + 'scale(0.1)' },
    ], { duration: 1500, easing: 'ease-in-out', fill: 'forwards' });
    B.onfinish = () => { if (tok === goldTok) g.root.hidden = true; bump('#winsBox'); };
    // glitter thrown out as it pops
    const sc = Math.min(VIEW.w, VIEW.h) / 520;
    g.sparks.forEach((b, i) => {
        const a = (i / g.sparks.length) * Math.PI * 2 + Math.random() * 0.4, d = (130 + Math.random() * 170) * sc, s = 0.7 + Math.random() * 1.1;
        for (const an of b.getAnimations()) an.cancel();
        b.animate([
            { opacity: 0, transform: 'translate(0, -8vh) scale(0.2) rotate(0deg)' },
            { opacity: 1, transform: 'translate(' + (Math.cos(a) * d * 0.7).toFixed(0) + 'px,' + (Math.sin(a) * d * 0.7 - VIEW.h * 0.08).toFixed(0) + 'px) scale(' + s.toFixed(2) + ') rotate(90deg)', offset: 0.35 },
            { opacity: 0, transform: 'translate(' + (Math.cos(a) * d).toFixed(0) + 'px,' + (Math.sin(a) * d - VIEW.h * 0.08).toFixed(0) + 'px) scale(0.2) rotate(200deg)' },
        ], { duration: 700 + Math.random() * 400, delay: 80 + Math.random() * 120, easing: 'ease-out', fill: 'forwards' });
    });
    // the trophies stream into the counter while the words hold
    setTimeout(() => { if (tok === goldTok) flyWins(n); }, 480);
}
