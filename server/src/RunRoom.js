import { Room } from 'colyseus';
import { GameState, PlayerState } from './schema.js';
import {
    getProfile, hasProfile, markDirty, saveProfiles, adoptGuestProgress, loadProfile, releaseProfile,
    topProfiles, recordSession, saveSoon, USE_DB,
} from './profiles.js';
import { sealProfile, openSave } from './saves.js';
import { verifyBloxityToken, verifyAdReward, queueScore } from './bloxity.js';
import {
    CFG, WORLDS, WALLS_N, SHOES, TRAILS, AURAS, POSTS, postOpen, postXp, palById, teamMax, teamMult, SPIN, spinPrize, upgradeById, upgradeCost, jumpH, jumpPowerOf, xpNeed,
    stepGain, xpGain, maxWalk, rebirthLv, stageScore, recLevel, strideOf, toGoPay, toGoWins, worldOpen, worldReb, titleOf, TASKS, tasksFor, dayKey, QUESTS, DAILY, dailyStatus, GIFTS, CODES, PACKS, rewardText, rewardSpeed, clamp, BOT_NAMES, PALS, SPEED_PACKS, squadOf,
    stockSlot, stockFor, stockTier,
} from '../../shared/config.js';
import { W, doorLimit, hubFor, wallZ, passedArch, nearPost, postSpot, northEnd, stageAt, checkpoint, togoPad, BELT, stagePlan } from '../../shared/world.js';
import { pearlHits, pearlSteer, chaseStart, chaseStep } from '../../shared/stages.js';
import { newBody, stepBody, moveBudget } from '../../shared/physics.js';

const GREEN = '#7dff6b', GOLD = '#ffd028', RED = '#ff9a8a';
const cleanName = (name) => String(name || '').replace(/[^\w .\-]/g, '').trim().slice(0, 20);
const randomName = () => 'Runner' + Math.floor(1000 + Math.random() * 9000);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v, d) => (finite(v) ? v : d);
const rnd = (a, b) => a + Math.random() * (b - a);
const r1 = (v) => Math.round(v * 10) / 10;
// Guest ids come from the browser; they can never claim a Bloxity identity
const guestUid = (uid, fallback) => String(uid || fallback).replace(/^legion_/, 'guest_').slice(0, 64);
const cleanAvatar = (av) => (typeof av === 'string' && av.length <= 2000 ? av : '');
// the most a dash and a boost together make you go
const BURST = 2.0;
// how far a move may go, studs a second, at a top walk speed v (a dash, a boost: a little over it for a while;
// the server's guard never trusts the screen's own Custom Speed, only your Level's)
const moveRate = (v) => Math.max(v * 1.6 + 8, 46);

export const liveRooms = new Set();
const LEGACY_NET = !!process.env.NET_LEGACY && !process.env.BLOXITY_GAME_ID;

// One server: up to 16 players training in the same Tea House (a few bots keep it lively when it's quiet). Moving is client-side;
// every step, every door passed, every TO GO pad and everything that earns or costs anything is counted and checked here. A knock-out is
// judged on the player's own screen (a pearl or Slurpzilla got them: latency-proof) and only told here, to put them at their stage's start.
// A visit: from the spawn (or a knock-out, a warp) to the next trip home; the server remembers the stages your position was in during it.
export class RunRoom extends Room {
    maxClients = CFG.maxPlayers;
    // (a real client sends well under a hundred: its moves, its steps, a ping)
    maxMessagesPerSecond = 160;

    onCreate() {
        liveRooms.add(this);
        this.setState(new GameState());
        this.setPatchRate(50);
        // (a weak phone's page can be busy building the world for ten seconds and more between getting its seat and opening its socket: the seat
        // is kept a minute, not the default fifteen seconds)
        this.seatReservationTimeout = 60;
        this.sessions = new Map();
        this.bots = [];
        const on = (type, fn) => this.onMessage(type, (client, m) => { try { fn.call(this, client, m || {}); } catch (e) { console.warn('[msg]', type, e.message); } });
        on('ping', (client, m) => client.send('pong', { c: num(m.c, 0), s: Date.now() }));
        on('move', this.onMove);
        on('mv', this.onMv);
        on('step', this.onStep);
        on('door', this.onDoor);
        on('togo', this.onTogo);
        on('knock', this.onKnock);
        on('warp', this.onWarp);
        // rewarded ads (Boxity's token checked with Boxity before anything is granted): a FREE skip, x2 Speed
        on('adskip', this.onAdSkip);
        on('adx2', this.onAdX2);
        on('shoe', this.onBuyShoe);
        on('upgrade', this.onUpgrade);
        on('trail', this.onTrail);
        on('aura', this.onAura);
        on('post', this.onBuyPost);
        on('item', this.onItem);
        on('team', this.onTeam);
        on('teamBest', this.onTeamBest);
        on('rebirth', this.onRebirth);
        on('world', this.onWorld);
        on('spin', this.onSpin);
        on('pack', this.onPack);
        on('spack', this.onSpeedPack);
        on('skip', this.onSkip);
        on('x2', this.onX2);
        on('w2', this.onW2);
        on('tclaim', this.onTaskClaim);
        on('daily', this.onDaily);
        on('gift', this.onGift);
        on('code', this.onCode);
        on('tut', this.onTut);
        on('meta', this.onMeta);
        // (opening Quests: how far the daily tasks have got)
        on('want', (client) => { const s = this.sessions.get(client.sessionId), now = Date.now(); if (s && now - (s.wantAt || 0) > 1000) { s.wantAt = now; this.sendProfile(s); } });
        on('auth', this.onBloxityLogin);
        on('avatar', this.onAvatar);
        on('emote', this.onEmote);
        on('chat', this.onChat);
        // QA only (QA=1, never on Legion): give yourself Wins, Gems, levels...
        if (process.env.QA === '1' && !process.env.BLOXITY_GAME_ID) on('qa', this.onQa);
        this.lastTick = Date.now();
        this.secAcc = 0;
        this.setSimulationInterval(() => this.update(), 50);
        this.clock.setInterval(() => this.broadcastBoards(), 10000);
        this.fillBots();
    }

    async onAuth(client, options) {
        const legion = options && options.token ? await verifyBloxityToken(options.token) : null;
        return legion ? { legion } : { guest: true };
    }

    async onJoin(client, options, auth) {
        options = options || {};
        const guest = guestUid(options.uid, client.sessionId);
        let uid = guest, name = cleanName(options.name);
        if (auth && auth.legion) {
            uid = 'legion_' + auth.legion.id;
            name = cleanName(auth.legion.name) || name;
            await adoptGuestProgress(uid, guest, name, auth.legion.carriedFrom);
        }
        await loadProfile(uid);
        // (the guest's copy was only loaded to look at: once it's been handed over, it doesn't stay in this server's memory)
        if (uid !== guest && !isOnline(guest)) releaseProfile(guest, isOnline);
        // A fresh server on a temporary disk restores the browser's signed backup (never with a database)
        const restore = !USE_DB && !hasProfile(uid) && openSave(options.save, [uid, guest]);
        const profile = getProfile(uid, name, randomName());
        if (restore) { Object.assign(profile, restore); markDirty(); }
        this.fixProfile(profile);
        kickOthers(uid, null);
        const player = new PlayerState();
        player.name = profile.name;
        player.pid = this.freePid();
        player.bx = auth && auth.legion ? auth.legion.id : '';
        player.av = cleanAvatar(options.av);
        const now = Date.now();
        this.streakDay(profile, now);
        Object.assign(player, { x: W.spawn.x + rnd(-4, 4), y: 0, z: W.spawn.z, ry: Math.PI, t: now, world: profile.world || 0 });
        this.state.players.set(client.sessionId, player);
        const s = {
            id: client.sessionId, client, profile, player, guest, joinedAt: now, lastChat: 0, playSecs: 0, dirtyAt: 0, sealAt: 0, ack: 0, tokens: 0, tokAt: 0, ttok: 0, ttokAt: 0,
            gifts: {}, last: { x: player.x, y: 0, z: player.z }, lastAt: now, snapAt: 0, warpAt: 0, stepAt: 0, distAcc: 0, knockAt: 0, togoAt: 0, doors: {},
            // life: this visit's stages (newLife)
            life: null,
            stats: {
                fresh: now - (profile.firstPlay || 0) < 60000, steps: 0, wins: 0, pads: 0, togos: 0, cleared: 0, best: 0, buys: 0, hatch: 0, lv0: profile.lv, rb0: profile.rebirths, deaths: 0,
                touch: false, fps: 0, fpsSum: 0, fpsN: 0, fpsMin: 0, q: '', gpu: '', load: 0, dev: null, errs: [], firstPadAt: 0,
            },
        };
        this.newLife(s, -1);
        this.sessions.set(client.sessionId, s);
        this.syncPublic(s);
        this.squadChanged();
        client.send('hello', { now, bloxity: uid.startsWith('legion_'), join: true });
        profile.lastSeen = now;
        this.sendProfile(s, true);
        this.broadcastBoards(client);
        this.fillBots();
    }
    freePid() {
        const used = new Set([...this.state.players.values()].map((p) => p.pid));
        for (let i = 1; i < 255; i++) if (!used.has(i)) return i;
        return 255;
    }
    // Older saves / hand-edited data: keep every field the right shape
    fixProfile(p) {
        for (const k of ['wins', 'totalWins', 'totalSpeed', 'topSpeed', 'gems', 'xp', 'speed', 'rebirths', 'shoe', 'trail', 'aura', 'steps', 'cleared', 'escapes', 'catches', 'spins', 'spinsUsed', 'pads', 'togos', 'togoWins', 'upgrades', 'hatched', 'playtime', 'lastSeen', 'qi', 'tut', 'x2Until', 'w2Until', 'world', 'deaths', 'tread', 'streak', 'stageBest']) if (!finite(p[k]) || p[k] < 0) p[k] = 0;
        if (typeof p.streakDay !== 'string') p.streakDay = '';
        p.gems = Math.floor(p.gems);
        p.lv = clamp(Math.floor(num(p.lv, 1)), 1, 999);
        p.qi = clamp(Math.floor(p.qi), 0, QUESTS.length);
        p.world = clamp(Math.floor(p.world), 0, WORLDS.length - 1);
        // (reach: per world, the furthest stage you've been in this rebirth: TELEPORT goes that far)
        for (const k of ['daily', 'codes', 'seen', 'jq', 'bests', 'ups', 'trails', 'auras', 'posts', 'pals', 'index', 'times', 'reach']) p[k] = obj(p[k]);
        if (!worldOpen(p, p.world)) p.world = 0;
        p.shoe = clamp(Math.floor(p.shoe), 0, SHOES.length - 1);
        p.trail = clamp(Math.floor(p.trail), 0, TRAILS.length - 1);
        p.aura = clamp(Math.floor(p.aura), 0, AURAS.length - 1);
        p.topSpeed = Math.max(p.topSpeed, p.speed);
        for (const id of Object.keys(p.ups)) { const u = upgradeById[id]; if (!u) delete p.ups[id]; else p.ups[id] = clamp(num(p.ups[id], 0) | 0, 0, u.max); }
        for (const id of Object.keys(p.pals)) { if (!palById[id]) delete p.pals[id]; else p.pals[id] = Math.max(0, num(p.pals[id], 0) | 0); }
        p.team = (Array.isArray(p.team) ? p.team : []).filter((id) => p.pals[id] > 0).slice(0, teamMax(p));
        p.stock = p.stock && typeof p.stock === 'object' && !Array.isArray(p.stock) ? { slot: Math.floor(num(p.stock.slot, 0)), n: obj(p.stock.n) } : { slot: 0, n: {} };
        p.stageBest = Math.max(p.stageBest || 0, stageScore(p));
        p.jq = { day: String(p.jq.day || ''), list: Array.isArray(p.jq.list) ? p.jq.list.slice(0, 3).map((q) => ({ k: String(q.k), p: Math.max(0, num(q.p, 0)), c: !!q.c })).filter((q) => TASKS[q.k]) : [] };
        if (!finite(p.firstPlay)) p.firstPlay = Date.now();
        for (const k of ['padsDone', 'padAt', 'jbDone', 'candies', 'candyN', 'megas', 'revives', 'freeReviveAt', 'matches', 'matchWins', 'podium', 'labPts', 'labWins', 'battles']) delete p[k];
        p.spinSecs = Math.max(0, num(p.spinSecs, 0) | 0);
    }

    // A dropped connection has 30 seconds to come back. Meanwhile they aren't shown in the world. kickOthers ends the wait if they turn up
    // in a new session instead.
    onDrop(client) {
        const r = this.allowReconnection(client, 30), s = this.sessions.get(client.sessionId);
        r.catch(() => {});
        if (!s) return;
        s.recon = r; s.dropAt = Date.now();
        s.player.world = OFFSTAGE;
    }
    onReconnect(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        s.client = client; s.recon = null;
        kickOthers(s.profile.uid, s);
        this.syncPublic(s);
        client.send('hello', { now: Date.now(), bloxity: s.profile.uid.startsWith('legion_') });
        this.sendProfile(s, true);
        this.broadcastBoards(client);
        // A short drop changes nothing: you were running on on your own screen, and your position and visit stand (the moves held up behind
        // the gap arrive now: a silence earns its distance). A longer one (more than 10 s) and the screen has run too far on to trust: back
        // in the stage you were in, at its checkpoint
        const k = stageAt(s.last.z), away = Date.now() - (s.dropAt || 0);
        if (away > 10000 && k >= 0 && k < WALLS_N) this.toCheckpoint(s, k, 'back', s.life.from);
        // (it was sent somewhere just before the drop, and the screen may never have heard: again)
        else if (s.placed) client.send(s.placed.type, s.placed.msg);
    }
    onLeave(client) {
        const s = this.sessions.get(client.sessionId);
        this.state.players.delete(client.sessionId);
        this.sessions.delete(client.sessionId);
        markDirty();
        this.fillBots();
        this.squadChanged();
        if (!s) return;
        const p = s.profile, st = s.stats;
        p.lastSeen = Date.now();
        recordSession({
            at: new Date(), secs: Math.round((Date.now() - s.joinedAt) / 1000), fresh: st.fresh, touch: st.touch,
            fps: st.fpsN ? Math.round(st.fpsSum / st.fpsN) : st.fps, fpsMin: st.fpsMin, q: st.q, gpu: st.gpu, load: st.load, dev: st.dev, errs: st.errs,
            steps: st.steps, cleared: st.cleared, wins: st.wins, pads: st.pads, togos: st.togos, best: st.best, buys: st.buys, hatch: st.hatch, lv0: st.lv0, lv: p.lv, rb0: st.rb0, rb: p.rebirths, deaths: st.deaths,
            skips: st.skips || 0, squad: this.sessions.size,
            firstPad: st.firstPadAt ? Math.round((st.firstPadAt - s.joinedAt) / 1000) : -1, qi: p.qi,
        }).catch((e) => console.warn('[stats]', e.message));
        if (!isOnline(p.uid)) releaseProfile(p.uid, isOnline);
    }
    onDispose() {
        liveRooms.delete(this);
        for (const s of this.sessions.values()) s.profile.lastSeen = Date.now();
        markDirty();
        return saveProfiles();
    }

    // ----- helpers -----
    // (what puts a player somewhere new is kept, with a number, until the first move from the new place arrives: a connection that dropped
    // as it was sent never heard it, and is told again when it is back; the screen takes each number once)
    sendTo(s, type, msg) {
        try {
            if (!s) return;
            if (PLACING.has(type)) { msg = { ...msg, pid: (s.pid = (s.pid || 0) + 1) }; s.placed = { type, msg }; }
            s.client.send(type, msg);
        } catch (e) { /* gone */ }
    }
    syncPublic(s) {
        const p = s.profile, pl = s.player;
        pl.name = p.name; pl.lv = p.lv; pl.wins = p.totalWins; pl.world = s.recon ? OFFSTAGE : p.world;
        pl.shoe = p.shoe; pl.trail = p.trail; pl.aura = p.aura;
        pl.team = (p.team || []).join(',');
        pl.title = titleOf(p.cleared);
    }
    x2On(p, now) { return (p.x2Until || 0) > (now || Date.now()); }
    w2On(p, now) { return (p.w2Until || 0) > (now || Date.now()); }
    // The player's private progress: straight away for anything they clicked on; while running, four times a second, only
    // what changes then (the rest of it isn't sent over and over)
    sendProfile(s, seal) {
        const p = s.profile, now = Date.now();
        s.dirtyAt = 0;
        this.jqOf(p, now);
        this.checkQuests(s);
        const m = {
            wins: Math.floor(p.wins), totalWins: Math.floor(p.totalWins), totalSpeed: Math.floor(p.totalSpeed), topSpeed: Math.floor(p.topSpeed), gems: p.gems, xp: r1(p.xp), speed: p.speed, lv: p.lv, need: xpNeed(p.lv), ack: s.ack,
            rebirths: p.rebirths, shoe: p.shoe, trail: p.trail, aura: p.aura, trails: p.trails, auras: p.auras, posts: p.posts, ups: p.ups, upgrades: p.upgrades,
            steps: p.steps, cleared: p.cleared, escapes: p.escapes, catches: p.catches, bests: p.bests, togos: p.togos, togoWins: p.togoWins, pals: p.pals, team: p.team, stock: p.stock, stageBest: p.stageBest || 0, hatched: p.hatched, index: p.index,
            spins: p.spins, spinIn: Math.max(0, CFG.spinMins * 60 - p.spinSecs), spinsUsed: p.spinsUsed, pads: p.pads, world: p.world,
            x2Until: p.x2Until, w2Until: p.w2Until, sq: this.squad(),
            qi: p.qi, qv: p.qi < QUESTS.length ? this.questValue(p, QUESTS[p.qi].kind) : 0, jq: p.jq, daily: p.daily, codes: p.codes,
            gifts: s.gifts, sessionSecs: s.playSecs, playtime: p.playtime, tut: p.tut, seen: p.seen, firstPlay: p.firstPlay, now,
            deaths: p.deaths, tread: p.tread, reach: p.reach,
            streak: p.streak,
        };
        if (!USE_DB && (seal || now - s.sealAt > 10000)) { s.sealAt = now; m.save = sealProfile(p); }
        this.sendTo(s, 'profile', m);
    }
    sendLite(s) {
        const p = s.profile;
        s.dirtyAt = 0;
        this.checkQuests(s);
        // a quest or task just came good: there's more to tell than the short message holds
        if (s.jqDirty) { s.jqDirty = false; this.sendProfile(s); return; }
        const m = { xp: r1(p.xp), speed: p.speed, lv: p.lv, need: xpNeed(p.lv), ack: s.ack, steps: p.steps, tread: p.tread, cleared: p.cleared, deaths: p.deaths, wins: Math.floor(p.wins), totalSpeed: Math.floor(p.totalSpeed), bests: p.bests };
        if (p.qi < QUESTS.length) m.qv = this.questValue(p, QUESTS[p.qi].kind);
        m.sq = this.squad();
        this.sendTo(s, 'lite', m);
    }
    dirty(s) { if (!s.dirtyAt) s.dirtyAt = Date.now(); markDirty(); }
    changed(s) { this.syncPublic(s); this.sendProfile(s); saveSoon(); }
    toast(s, text, color) { this.sendTo(s, 'toast', { text, color: color || '#ffffff' }); }
    broke(s, need, name, cur) { this.sendTo(s, 'broke', { need: Math.ceil(need), name, cur }); }
    payWins(s, n, name) { const p = s.profile; if (p.wins < n) { this.broke(s, n - p.wins, name, 'wins'); return false; } p.wins -= n; s.stats.buys++; return true; }
    payGems(s, n, name) { const p = s.profile; if (p.gems < n) { this.broke(s, n - p.gems, name, 'gems'); return false; } p.gems -= n; s.stats.buys++; return true; }
    giveReward(s, r, why) {
        const p = s.profile, speed = rewardSpeed(r, p.lv);
        // (a reward's Speed comes with as much XP)
        if (speed) { this.addSpeed(s, speed); this.addXp(s, speed); }
        if (r.wins) this.addWins(s, r.wins);
        if (r.gems) p.gems += r.gems;
        if (r.spins) p.spins += r.spins;
        if (r.x2) p.x2Until = Math.max(Date.now(), p.x2Until || 0) + r.x2 * 60000;
        const shown = { ...r, speed };
        if (why) this.sendTo(s, 'reward', { text: rewardText(shown), why, gems: r.gems || 0 });
        return shown;
    }
    addWins(s, n) {
        const p = s.profile;
        p.wins += n; p.totalWins += n; s.stats.wins += n;
        queueScore(p.uid, 'wins', n);
        this.task(s, 'wins', n);
    }
    // Speed: the big number (and the leaderboard's)
    addSpeed(s, n) {
        const p = s.profile;
        p.speed += n; p.totalSpeed += n;
        if (p.speed > p.topSpeed) p.topSpeed = p.speed;
    }
    // XP fills the Level bar (no cap; what's over carries on into the next Level)
    addXp(s, n) {
        const p = s.profile;
        p.xp += n;
        let ups = 0;
        while (p.lv < 999 && p.xp >= xpNeed(p.lv)) { p.xp -= xpNeed(p.lv); p.lv++; ups++; }
        if (ups) {
            this.task(s, 'levels', ups);
            this.sendTo(s, 'levelup', { lv: p.lv, xp: r1(p.xp), need: xpNeed(p.lv), walk: r1(maxWalk(p)), cap: false });
            s.player.lv = p.lv;
        }
    }

    // ----- daily tasks, quests -----
    jqOf(p, now) {
        const d = dayKey(now);
        if (p.jq.day !== d) p.jq = { day: d, list: tasksFor(d).map((k) => ({ k, p: 0, c: false })) };
        return p.jq;
    }
    task(s, k, n) {
        const jq = this.jqOf(s.profile, Date.now());
        for (const q of jq.list) {
            if (q.k !== k || q.c) continue;
            const was = q.p;
            q.p = Math.min(TASKS[k].n, q.p + n);
            if (was < TASKS[k].n && q.p >= TASKS[k].n) { this.sendTo(s, 'taskdone', { k }); s.jqDirty = true; }
        }
        this.dirty(s);
    }
    questValue(p, kind) {
        if (kind === 'spins') return p.spinsUsed;
        if (kind === 'best') return (p.bests && p.bests[0]) || 0;
        if (kind === 'hatch') return p.hatched;
        return Math.floor(p[kind] || 0);
    }
    // a quest done pays at once, and the next one comes up
    checkQuests(s) {
        const p = s.profile;
        for (let k = 0; k < 4 && p.qi < QUESTS.length; k++) {
            const Q = QUESTS[p.qi];
            if (this.questValue(p, Q.kind) < Q.n) break;
            p.qi++;
            this.giveReward(s, Q);
            this.sendTo(s, 'questdone', { text: Q.text, reward: rewardText(Q), wins: Q.wins || 0 });
            s.jqDirty = true;
        }
    }
    onTaskClaim(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const q = this.jqOf(s.profile, Date.now()).list[m.i | 0];
        if (!q || q.c || q.p < TASKS[q.k].n) return;
        q.c = true;
        this.giveReward(s, TASKS[q.k], 'Daily task done!');
        this.changed(s);
    }

    // ----- 20 times a second: the bots; every second: playtime, free spins -----
    update() {
        const now = Date.now(), dt = Math.min(0.1, (now - this.lastTick) / 1000);
        this.lastTick = now;
        // (the state's own clock isn't written any more: every patch would carry it, and nobody reads it: clocks are kept by ping. QA only: NET_LEGACY=1 brings back what was sent before this was tightened, to measure against)
        if (LEGACY_NET) this.state.now = now;
        // whatever goes wrong in one tick, the room and everyone in it carry on
        try {
            // (the bots move ten times a second, as the players send their moves: twice as many patches would say nothing more)
            this.botDt = (this.botDt || 0) + dt;
            if (this.botDt >= (LEGACY_NET ? 0 : 0.09)) { const bd = Math.min(0.12, this.botDt); this.botDt = 0; for (const b of this.bots) this.driveBot(b, now, bd); }
            this.secAcc += dt;
            if (this.secAcc >= 1) { this.secAcc -= 1; this.tick(now); }
            for (const s of this.sessions.values()) if (s.dirtyAt && now - s.dirtyAt > 250) { this.syncPublic(s); if (s.jqDirty) { s.jqDirty = false; this.sendProfile(s); } else this.sendLite(s); }
        } catch (e) { console.warn('[update]', e.message); }
    }
    tick(now) {
        for (const s of this.sessions.values()) {
            const p = s.profile;
            // gone for now: their clocks wait
            if (s.recon) continue;
            p.playtime = (p.playtime || 0) + 1;
            // (still playing past midnight: today counts as another day of your streak)
            if (p.streakDay !== dayKey(now)) { this.streakDay(p, now); this.toast(s, '🔥 Streak day ' + p.streak + '!', GOLD); this.changed(s); }
            // (the Top Speed board: once a second, only when it's gone up)
            if (p.topSpeed > (s.lbSpeed || 0)) { s.lbSpeed = p.topSpeed; queueScore(p.uid, 'speed', Math.floor(p.topSpeed)); }
            // (the Playtime board: a minute at a time, counted on the server's own clock)
            s.lbPlay = (s.lbPlay || 0) + 1;
            if (s.lbPlay >= 60) { s.lbPlay = 0; queueScore(p.uid, 'playtime', 1); }
            p.lastSeen = now;
            s.playSecs++;
            if (p.spins < CFG.spinMax) { p.spinSecs++; if (p.spinSecs >= CFG.spinMins * 60) { p.spinSecs = 0; p.spins++; this.toast(s, '🎡 A free spin is ready!', GOLD); this.changed(s); } } else p.spinSecs = 0;
            const g = GIFTS.findIndex((x, i) => !s.gifts[i] && s.playSecs >= x.min * 60 && s.playSecs < x.min * 60 + 1);
            if (g >= 0) this.toast(s, '🎁 A FREE gift is ready!', GOLD);
        }
        markDirty();
    }

    // ----- visits: where you (re)start, the stages you're in, knock-outs -----
    // a new visit from stage k (-1: the Tea House): the stages your position has been in since (a bit each), the furthest; from: the
    // stage the run began in (what a TO GO pad adds up from: a knock-out keeps it)
    newLife(s, k, from) { s.life = { from: from ?? k, maxK: k, bits: k >= 0 && k < WALLS_N ? 1 << k : 0 }; }
    // a move from z0 to z1: every stage on the way is one you've been in this visit (and this rebirth: TELEPORT goes that far)
    lifeMove(s, z0, z1) {
        const L = s.life, p = s.profile, ka = Math.max(0, stageAt(Math.max(z0, z1))), kb = Math.min(WALLS_N - 1, stageAt(Math.min(z0, z1)));
        for (let k = ka; k <= kb; k++) { L.bits |= 1 << k; if (k > L.maxK) L.maxK = k; }
        if (L.maxK > (finite(p.reach[p.world]) ? p.reach[p.world] : -1)) p.reach[p.world] = L.maxK;
    }
    // somewhere new by the server's word: the moves still on their way from where you were are dropped (no snap) until one arrives from
    // there, and the move guard starts afresh
    placeAt(s, x, y, z) { const now = Date.now(); s.last = { x, y, z }; s.homeAt = now; s.lastAt = now; s.moveB = undefined; s.moveX = 0; const pl = s.player; pl.x = x; pl.y = y; pl.z = z; pl.t = now; pl.anim = 0; }
    // to the start of stage k (back from a dropped connection, a SKIP), a new visit from there
    toCheckpoint(s, k, why, from) {
        const cp = checkpoint(k);
        this.placeAt(s, cp.x, 0, cp.z);
        this.newLife(s, k, from);
        this.sendTo(s, 'warped', { x: cp.x, y: 0, z: cp.z, why });
    }
    // your screen saw a pearl or Slurpzilla knock you out in stage k (why: 'ball' or 'chase'): you're at that stage's start now, on your
    // screen already (it judged the hit, so no round trip is waited for); here you're put there too, and nothing is lost. The stage is never
    // further than your position got this visit, so it can't be a way ahead. No answer goes back: the move guard drops the moves still on
    // their way from where you were
    // n: the screen's own count of its knock-outs, answered with 'kack' (a knock-out told to a connection that dropped is told again when it
    // is back: the same n is answered and not counted twice). re: that second telling: the screen has run on from its stage's start by now,
    // so nobody is put anywhere (the visit starts afresh from that stage, and the next move says where they are)
    onKnock(client, m) {
        const s = this.sessions.get(client.sessionId), now = Date.now();
        if (!s) return;
        const n = finite(m.n) ? m.n | 0 : 0;
        if (n && n <= (s.knockN || 0)) { this.sendTo(s, 'kack', { n }); return; }
        if (now - s.knockAt < 350) return;
        const p = s.profile, L = s.life;
        if (L.maxK < 0) { if (n) { s.knockN = n; this.sendTo(s, 'kack', { n }); } return; }
        s.knockAt = now;
        if (n) s.knockN = n;
        const k = clamp(finite(m.k) ? m.k | 0 : L.maxK, 0, L.maxK), cp = checkpoint(k);
        p.deaths++; s.stats.deaths++;
        if (m.re) s.homeAt = 0; else this.placeAt(s, cp.x, 0, cp.z);
        this.newLife(s, k, L.from);
        this.dirty(s);
        if (n) this.sendTo(s, 'kack', { n });
    }

    // ----- moving -----
    // the game's own move, as a short list of whole numbers (a move is the most sent message there is, ten a second): [x, y, z] in hundredths
    // of a stud, ry in thousandths of a radian, anim, speed, the stamp in ms since the join (the hello's time), and on a treadmill its
    // number. It is checked exactly like the plain move
    onMv(client, a) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !Array.isArray(a) || a.length < 7 || !a.every(finite)) return;
        this.onMove(client, { x: a[0] / 100, y: a[1] / 100, z: a[2] / 100, ry: a[3] / 1000, a: a[4], v: a[5], ts: s.joinedAt + a[6], post: a.length > 7 ? a[7] : undefined });
    }
    // where a player says they are: checked against how far their Level's walk speed could have taken them, and how high they can jump
    onMove(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !finite(m.x) || !finite(m.y) || !finite(m.z)) return;
        const now = Date.now(), p = s.profile, L = s.last;
        const dt = (now - s.lastAt) / 1000;
        s.lastAt = now;
        // just sent somewhere (a knock-out, a TO GO, a warp, a rebirth, a world): the moves still on their way from where they were are
        // dropped (no snap) until they arrive
        if (s.homeAt) {
            if (now - s.homeAt < 30000 && Math.hypot(m.x - L.x, m.z - L.z) > 6) return;
            s.homeAt = 0; s.placed = null;
        }
        const v = maxWalk(p), maxY = jumpH(jumpPowerOf(p)) + 12, dist = Math.hypot(m.x - L.x, m.z - L.z);
        const bad = !moveBudget(s, dist, moveRate(v), dt) || m.y > maxY || m.y < -40 || m.z < northEnd - 3 || m.z > W.plaza.z1 + 3 || Math.abs(m.x) > W.plaza.x1 + 3 || (m.z < W.plaza.z0 - 3 && Math.abs(m.x) > W.halfW + 3);
        if (bad) {
            if (now - s.snapAt > 300) { s.snapAt = now; this.sendTo(s, 'snap', { x: L.x, y: L.y, z: L.z }); if (process.env.QA === '1') console.log('[snap]', p.name, 'from', [L.x, L.y, L.z].map((x) => +x.toFixed(1)), 'to', [m.x, m.y, m.z].map((x) => +x.toFixed(1)), 'dt', +dt.toFixed(2)); }
            return;
        }
        // strides for steps on the ground (a step needs the ground under it)
        if (m.y < 0.6 || m.a === 1) s.distAcc = Math.min(60, s.distAcc + dist);
        this.lifeMove(s, L.z, m.z);
        L.x = m.x; L.y = m.y; L.z = m.z;
        this.setPublicMove(s, m, now);
        const post = finite(m.post) ? m.post | 0 : -1;
        s.player.post = m.a === 3 && post >= 0 && post < POSTS.length && postOpen(p, post) && nearPost(post, m.x, m.z, 6) ? post : 255;
        s.player.spd = clamp(finite(m.v) ? m.v : v, 0, v * BURST);
    }
    setPublicMove(s, m, now) {
        const pl = s.player;
        pl.x = m.x; pl.y = m.y; pl.z = m.z; pl.ry = finite(m.ry) ? m.ry : 0; pl.anim = finite(m.a) ? clamp(m.a | 0, 0, 3) : 0;
        pl.t = finite(m.ts) ? clamp(m.ts, now - 1500, now + 50) : now;
    }
    // ----- steps: from your screen, counted here. n of them, on a treadmill (post) or on the ground -----
    token(s, now, tread) {
        if (tread) {
            // (cap: what a stall on a bad connection holds back and lets go of at once: about six seconds of sprinting)
            const rate = CFG.treadSprint * 1.12, cap = 36;
            s.ttok = Math.min(cap, (s.ttokAt ? s.ttok : cap) + (now - (s.ttokAt || now)) / 1000 * rate);
            s.ttokAt = now;
            if (s.ttok < 1) return false;
            s.ttok -= 1;
            return true;
        }
        s.tokens = Math.min(CFG.stepBurst, (s.tokAt ? s.tokens : CFG.stepBurst) + (now - (s.tokAt || now)) / 1000 * CFG.stepRate);
        s.tokAt = now;
        if (s.tokens < 1) return false;
        s.tokens -= 1;
        return true;
    }
    // every step: Speed (stepGain) and XP (xpGain), a treadmill's multipliers on top (mult for Speed, xp for XP)
    onStep(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !finite(m.n)) return;
        // (a seq already counted: the same steps sent again after a dropped connection, which didn't know they had got there)
        if (finite(m.s)) { if (m.s > 0 && (m.s | 0) <= s.ack) return; s.ack = Math.max(s.ack, m.s | 0); }
        const now = Date.now(), p = s.profile, w = p.world, L = s.last, n = clamp(m.n | 0, 0, 30), x2 = this.x2On(p, now);
        let post = finite(m.post) ? m.post | 0 : -1;
        if (post >= 0 && (post >= POSTS.length || !postOpen(p, post) || !nearPost(post, L.x, L.z, 7))) post = -1;
        // (a stride at the pace you're going, never more than your Level's)
        const sq = this.squad(), pm = post >= 0 ? POSTS[post].mult : 1, px = post >= 0 ? postXp(post) : 1, stride = strideOf(clamp(s.player.spd || 0, CFG.walk, maxWalk(p))) * 0.7;
        let got = 0;
        for (let i = 0; i < n; i++) {
            if (!this.token(s, now, post >= 0)) break;
            if (post < 0) { if (s.distAcc < stride) break; s.distAcc -= stride; }
            got++;
            p.steps++; s.stats.steps++;
            this.addSpeed(s, stepGain(p, x2, w, sq) * pm);
            this.addXp(s, xpGain(p) * px);
        }
        if (got) { this.task(s, 'steps', got); s.stepAt = now; if (post >= 0) { p.tread += got; this.task(s, 'tread', got); } }
        this.dirty(s);
    }
    // through stage k's end door: your position (the server's) past its line (a few studs' slack), in that stage this visit. It pays
    // nothing; it raises your Highest Stage (and the quests that count doors)
    onDoor(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !finite(m.k)) return;
        const p = s.profile, k = m.k | 0, L = s.last, now = Date.now(), w = p.world;
        if (k < 0 || k >= WALLS_N || !passedArch(k, L.z, W.archSlack) || !(s.life.bits & (1 << k))) return;
        // (a door counts again only after a while: no hopping back and forth over one)
        const key = w + ":" + k;
        if (now - (s.doors[key] || 0) < CFG.doorCool * 1000) return;
        s.doors[key] = now;
        p.pads++; s.stats.pads++; p.cleared++; s.stats.cleared++;
        this.task(s, "cleared", 1);
        if (k + 1 > (p.bests[w] || 0)) { p.bests[w] = k + 1; s.stats.best = Math.max(s.stats.best, k + 1); p.stageBest = stageScore(p); queueScore(p.uid, "stage", p.stageBest); }
        if (k >= 4) this.task(s, 'pads', 1);
        if (!s.stats.firstPadAt) s.stats.firstPadAt = now;
        this.sendTo(s, 'doorok', { k });
        this.changed(s);
    }
    // a TO GO pad stepped on: the one at the end of stage k, only if the server has you at it (your position is the last one it was
    // told, and you've been in that stage this visit), once a visit: the Wins (everything the doors you ran to it would add up to, times
    // your Lucky Pearls and x2 WINS) and you're home in the Tea House. A pad you haven't run to pays nothing
    onTogo(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !m || !finite(m.k)) return;
        const p = s.profile, k = m.k | 0, L = s.last, now = Date.now(), w = p.world;
        if (k < 0 || k >= WALLS_N || now - s.togoAt < CFG.togoGap * 1000 || !(s.life.bits & (1 << k))) return;
        const pad = togoPad(k);
        if (Math.hypot(L.x - pad.x, L.z - pad.z) > pad.r + 8 || L.y > 6) return;
        s.togoAt = now;
        const n = toGoPay(p, w, k, this.w2On(p, now), s.life.from);
        this.addWins(s, n);
        p.togos++; p.togoWins += n; s.stats.togos++;
        const sx = W.spawn.x + rnd(-4, 4);
        this.placeAt(s, sx, 0, W.spawn.z);
        this.newLife(s, -1);
        this.sendTo(s, 'togook', { k, n, x: sx, z: W.spawn.z });
        this.changed(s);
    }
    // the quick ways round: the plaza, your best open treadmill, any stage you've been in this rebirth
    onWarp(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const now = Date.now(), p = s.profile;
        if (now - s.warpAt < 700) return;
        s.warpAt = now;
        let to = { x: W.spawn.x + rnd(-4, 4), y: 0, z: W.spawn.z }, k = -1;
        if (m.to === 'post') {
            let best = 0;
            for (let i = 0; i < POSTS.length; i++) if (postOpen(p, i) && POSTS[i].mult >= POSTS[best].mult) best = i;
            const sp = postSpot(best);
            // (at the belt's open end: its console stands at the other, the end its runner faces)
            to = { x: sp.x, y: 0, z: sp.z + (BELT.face === 0 ? -1 : 1) * (BELT.l / 2 + 2.5) };
        } else if (m.to === 'stage') {
            const top = Math.min(WALLS_N - 1, finite(p.reach[p.world]) ? p.reach[p.world] : 0);
            k = clamp(m.k | 0, 0, Math.max(0, top));
            const cp = checkpoint(k);
            to = { x: cp.x, y: 0, z: cp.z };
        }
        this.placeAt(s, to.x, to.y, to.z);
        this.newLife(s, k);
        this.sendTo(s, 'warped', { ...to, k });
    }

    // ----- spending: upgrades, trails, auras, treadmills, Eggs, rebirths, worlds -----
    // (boots: gone from the game; a request for the next pair is ignored)
    onBuyShoe() {}
    onUpgrade(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, u = upgradeById[m.id];
        if (!u) return;
        const n = p.ups[u.id] || 0;
        if (n >= u.max) return;
        if (!this.payWins(s, upgradeCost(u, n), u.name)) return;
        p.ups[u.id] = n + 1; p.upgrades++;
        if (u.id === 'den' && !p.teamSet) this.bestTeam(p);
        this.sendTo(s, 'bought', { what: 'upgrade', id: u.id, n: n + 1 });
        this.changed(s);
    }
    onTrail(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, i = m.i | 0, X = TRAILS[i];
        if (!X) return;
        if (!p.trails[X.id] && i > 0) { if (!this.payWins(s, X.wins, X.name)) return; p.trails[X.id] = 1; this.sendTo(s, 'bought', { what: 'trail', i }); }
        p.trail = i;
        this.changed(s);
    }
    onAura(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, i = m.i | 0, X = AURAS[i];
        if (!X) return;
        if (!p.auras[X.id] && i > 0) { if (!this.payGems(s, X.gems, X.name)) return; p.auras[X.id] = 1; this.sendTo(s, 'bought', { what: 'aura', i }); }
        p.aura = i;
        this.changed(s);
    }
    onBuyPost(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, c = POSTS[m.i | 0];
        if (!c || !c.gems || p.posts[c.id]) return;
        if (!this.payGems(s, c.gems, c.name)) return;
        p.posts[c.id] = 1;
        this.sendTo(s, 'bought', { what: 'post', i: m.i | 0 });
        this.changed(s);
    }
    // Pip's Topping Shop: one of this stock's offers (the stock for your tier this slot; a few seconds' grace past a restock for a
    // click already on its way), as many of it as the offer's qty allows from this stock
    onItem(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, id = String((m && m.id) || ''), a = palById[id], now = Date.now();
        if (!a) return;
        const tier = stockTier(p);
        let slot = stockSlot(now), offer = stockFor(slot, tier).find((o) => o.id === id);
        if (!offer && now - slot * CFG.stockSecs * 1000 < 4000) { slot -= 1; offer = stockFor(slot, tier).find((o) => o.id === id); }
        if (!offer) { this.toast(s, 'The shop has restocked: that one is gone', RED); return; }
        if (!p.stock || p.stock.slot !== slot) p.stock = { slot, n: {} };
        const had = p.stock.n[id] || 0;
        if (had >= offer.qty) { this.toast(s, 'Sold out! Back in a later stock', RED); return; }
        if (!this.payWins(s, a.wins, a.name)) return;
        p.stock.n[id] = had + 1;
        p.pals[id] = (p.pals[id] || 0) + 1;
        p.hatched++; s.stats.hatch++;
        const fresh = !p.index[id];
        p.index[id] = 1;
        this.task(s, 'hatch', 1);
        // the best of what you own is carried by itself until you've chosen for yourself
        if (!p.teamSet) this.bestTeam(p);
        this.sendTo(s, 'bought', { id, fresh, mult: teamMult(p.team), left: offer.qty - had - 1 });
        this.changed(s);
    }
    bestTeam(p) {
        const owned = PALS.filter((a) => p.pals[a.id] > 0).sort((a, b) => b.mult - a.mult), team = [];
        for (const a of owned) for (let c = 0; c < p.pals[a.id] && team.length < teamMax(p); c++) team.push(a.id);
        p.team = team;
    }
    onTeam(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, id = String(m.id || ''), i = p.team.indexOf(id);
        if (!palById[id] || !p.pals[id]) return;
        if (m.on === false) { if (i >= 0) p.team.splice(i, 1); } else {
            const have = p.team.filter((x) => x === id).length;
            if (p.team.length >= teamMax(p) || have >= p.pals[id]) { this.toast(s, 'Your pockets are full: put an item away first', RED); return; }
            p.team.push(id);
        }
        p.teamSet = 1;
        this.changed(s);
    }
    onTeamBest(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        s.profile.teamSet = 0;
        this.bestTeam(s.profile);
        this.changed(s);
    }
    // rebirth: at Level 10 the first time, 5 more each time after (it costs nothing). Speed, Level and XP back to the start Wins, Gems, toppings, upgrades, trails, auras and worlds kept; every step x0.5 more for good
    onRebirth(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, need = rebirthLv(p.rebirths);
        if (p.lv < need) { this.toast(s, 'Rebirth needs Level ' + need, RED); return; }
        p.rebirths++; p.lv = 1; p.xp = 0; p.speed = 0;
        p.reach = {};
        s.player.lv = 1;
        const sx = W.spawn.x + rnd(-4, 4);
        this.placeAt(s, sx, 0, W.spawn.z);
        this.newLife(s, -1);
        this.task(s, 'rebirth', 1);
        this.sendTo(s, 'reborn', { r: p.rebirths, x: sx, z: W.spawn.z, next: rebirthLv(p.rebirths) });
        this.changed(s);
    }
    onWorld(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, w = clamp(m.w | 0, 0, WORLDS.length - 1);
        if (w === p.world) return;
        if (!worldOpen(p, w)) {
            const cleared = ((p.bests && p.bests[w - 1]) || 0) >= WALLS_N, reb = worldReb(w);
            this.toast(s, '🔒 ' + WORLDS[w].name + ': ' + (cleared ? 'needs ' + reb + ' rebirths (you have ' + (p.rebirths || 0) + ')' : 'pass the last door of ' + WORLDS[w - 1].name + (reb > (p.rebirths || 0) ? ' and rebirth ' + reb + ' times' : '')), RED);
            return;
        }
        p.world = w;
        const sx = W.spawn.x + rnd(-4, 4);
        this.placeAt(s, sx, 0, W.spawn.z);
        this.newLife(s, -1);
        this.sendTo(s, 'warp', { w, x: sx, z: W.spawn.z });
        this.changed(s);
    }
    onSpin(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile;
        if (p.spins < 1) return;
        p.spins--; p.spinsUsed++;
        let r = Math.random() * SPIN.reduce((a, x) => a + x.w, 0), i = 0;
        for (; i < SPIN.length - 1; i++) { r -= SPIN[i].w; if (r < 0) break; }
        const prize = spinPrize(SPIN[i], p);
        if (prize.speed) { this.addSpeed(s, prize.speed); this.addXp(s, prize.speed); }
        if (prize.wins) this.addWins(s, prize.wins);
        if (prize.gems) p.gems += prize.gems;
        if (prize.x2) p.x2Until = Math.max(Date.now(), p.x2Until || 0) + prize.x2 * 60000;
        this.task(s, 'spins', 1);
        this.sendTo(s, 'spun', { i, text: rewardText(prize) });
        this.changed(s);
    }
    onPack(client, m) {
        const s = this.sessions.get(client.sessionId), k = s && PACKS.find((x) => x.id === m.id);
        if (!k || !this.payGems(s, k.gems, k.wins + ' Wins')) return;
        const n = Math.round(k.wins * WORLDS[s.profile.world].wins);
        this.addWins(s, n);
        this.toast(s, '+' + n + ' Wins!', GOLD);
        this.changed(s);
    }
    // the squad boost: every other real player in this server (bots don't count) adds Speed to every step
    squad() { return squadOf(this.sessions.size - 1); }
    squadChanged() { this.broadcast('sq', { sq: this.squad() }); }

    // your streak: today counted (one more day if you played yesterday, else back to day 1)
    streakDay(p, now) {
        const today = dayKey(now);
        if (p.streakDay === today) return;
        p.streak = p.streakDay === dayKey(now - 86400000) ? Math.min(999, (p.streak || 0) + 1) : 1;
        p.streakDay = today;
    }
    // a Speed pack for Gems (the +SPEED buttons): a few Levels' worth of Speed at your Level, with as much XP
    onSpeedPack(client, m) {
        const s = this.sessions.get(client.sessionId), i = finite(m.i) ? m.i | 0 : -1, k = SPEED_PACKS[i];
        if (!s || !k) return;
        const now = Date.now();
        if (now - (s.spackAt || 0) < 400) return;
        s.spackAt = now;
        if (!this.payGems(s, k.gems, 'a Speed pack')) return;
        this.giveReward(s, { speed: k.sp }, '⚡ Speed pack!');
        this.changed(s);
    }
    // SKIP: the stage you're in (where the server has you), for Gems: you land just inside the next door. The skipped door pays
    // nothing; it does count as reached (TO STAGE can take you there). Not the last stage
    onSkip(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const now = Date.now(), k = stageAt(s.last.z);
        if (now - (s.skipAt || 0) < 900) return;
        if (k < 0 || k >= WALLS_N - 1) { this.toast(s, k < 0 ? 'Run into a stage to skip it' : "The last stage can't be skipped!", RED); return; }
        if (!this.payGems(s, CFG.skipGems, 'a skip')) return;
        this.skipFrom(s, k, now);
    }
    // a rewarded ad watched for a FREE skip of the stage you're in (the server's word for where you are)
    async onAdSkip(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.adBusy) return;
        s.adBusy = true;
        const ok = await verifyAdReward(m && m.token);
        s.adBusy = false;
        if (!this.sessions.has(client.sessionId)) return;
        if (!ok) { this.toast(s, 'The ad could not be checked: try again later', RED); return; }
        const now = Date.now(), k = stageAt(s.last.z);
        if (k < 0 || k >= WALLS_N - 1) { this.toast(s, k < 0 ? 'Run into a stage to skip it' : "The last stage can't be skipped!", RED); return; }
        s.stats.adSkips = (s.stats.adSkips || 0) + 1;
        this.skipFrom(s, k, now);
    }
    skipFrom(s, k, now) {
        const p = s.profile;
        s.skipAt = now;
        const w = p.world;
        if (!finite(p.reach[w]) || p.reach[w] < k + 1) p.reach[w] = k + 1;
        s.stats.skips = (s.stats.skips || 0) + 1;
        this.toCheckpoint(s, k + 1, 'skip');
        this.toast(s, '⏩ Skipped to Stage ' + (k + 2) + '!', GOLD);
        this.changed(s);
    }
    // a rewarded ad watched for x2 Speed (a few minutes)
    async onAdX2(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.adBusy) return;
        s.adBusy = true;
        const ok = await verifyAdReward(m && m.token);
        s.adBusy = false;
        if (!this.sessions.has(client.sessionId)) return;
        if (!ok) { this.toast(s, 'The ad could not be checked: try again later', RED); return; }
        const p = s.profile;
        p.x2Until = Math.max(Date.now(), p.x2Until || 0) + CFG.adX2Mins * 60000;
        s.stats.adX2 = (s.stats.adX2 || 0) + 1;
        this.toast(s, 'x2 Speed for ' + CFG.adX2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    onX2(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !this.payGems(s, CFG.boostP2Gems, 'x2 Speed')) return;
        const p = s.profile;
        p.x2Until = Math.max(Date.now(), p.x2Until || 0) + CFG.boostP2Mins * 60000;
        this.toast(s, 'x2 Speed for ' + CFG.boostP2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    onW2(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !this.payGems(s, CFG.boostW2Gems, 'x2 Wins')) return;
        const p = s.profile;
        p.w2Until = Math.max(Date.now(), p.w2Until || 0) + CFG.boostW2Mins * 60000;
        this.toast(s, 'x2 Wins for ' + CFG.boostW2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    // ----- rewards -----
    onDaily(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, now = Date.now(), st = dailyStatus(p.daily, now);
        if (!st.can) return;
        p.daily = { last: dayKey(now), streak: st.streak + 1 };
        this.giveReward(s, DAILY[st.day], 'Daily reward: day ' + (st.day + 1) + '!');
        this.changed(s);
    }
    onGift(client, m) {
        const s = this.sessions.get(client.sessionId), i = m.i | 0, g = GIFTS[i];
        if (!s || !g || s.gifts[i] || s.playSecs < g.min * 60 - 2) return;
        s.gifts[i] = true;
        this.giveReward(s, g, 'FREE gift!');
        this.changed(s);
    }
    onCode(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const code = String(m.code || '').trim().toUpperCase().slice(0, 20), r = CODES[code];
        if (!r) { this.sendTo(s, 'code', { ok: false, text: 'That code doesn\'t work' }); return; }
        if (s.profile.codes[code]) { this.sendTo(s, 'code', { ok: false, text: 'You already used that code' }); return; }
        s.profile.codes[code] = true;
        const shown = this.giveReward(s, r);
        this.sendTo(s, 'code', { ok: true, text: 'Code redeemed: ' + rewardText(shown, true) });
        this.changed(s);
    }
    onTut(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        if (finite(m.tut)) s.profile.tut = clamp(Math.max(s.profile.tut, m.tut | 0), 0, 99);
        // (only the worlds' "new" flags are ever kept)
        if (typeof m.seen === 'string' && /^w\d$/.test(m.seen)) s.profile.seen[m.seen] = 1;
        markDirty();
    }
    onMeta(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const st = s.stats;
        if (typeof m.touch === 'boolean') st.touch = m.touch;
        if (finite(m.fps)) { const f = clamp(Math.round(m.fps), 0, 240); st.fps = f; st.fpsSum += f; st.fpsN++; st.fpsMin = st.fpsN === 1 ? f : Math.min(st.fpsMin, f); }
        if (typeof m.q === 'string') st.q = m.q.slice(0, 8);
        if (typeof m.gpu === 'string' && !st.gpu) st.gpu = m.gpu.slice(0, 90);
        if (finite(m.load) && !st.load) st.load = clamp(Math.round(m.load * 10) / 10, 0, 600);
        if (!st.dev && finite(m.w)) st.dev = { w: clamp(m.w | 0, 0, 9999), h: clamp(m.h | 0, 0, 9999), dpr: clamp(num(m.dpr, 1), 0, 8), cores: clamp(m.cores | 0, 0, 256), mem: clamp(num(m.mem, 0), 0, 1024) };
        if (Array.isArray(m.errs)) for (const e of m.errs.slice(0, 5)) if (typeof e === 'string' && st.errs.length < 8) st.errs.push(e.slice(0, 220));
    }
    broadcastBoards(client) {
        const row = (key, v) => topProfiles(key).filter((p) => v(p) > 0).map((p) => ({ n: p.name, v: v(p) }));
        const m = { wins: row('totalWins', (p) => Math.floor(p.totalWins || 0)), speed: row('topSpeed', (p) => Math.floor(p.topSpeed || 0)), play: row('playtime', (p) => Math.floor((p.playtime || 0) / 60)), stage: row('stageBest', (p) => Math.floor(p.stageBest || 0)) };
        if (client) client.send('boards', m); else this.broadcast('boards', m);
    }

    onQa(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile;
        if (finite(m.wins)) { p.wins += m.wins; p.totalWins += Math.max(0, m.wins); }
        if (finite(m.gems)) p.gems += m.gems;
        if (finite(m.lv)) { p.lv = clamp(m.lv | 0, 1, 999); p.xp = 0; }
        if (finite(m.speed)) { p.speed = Math.max(0, m.speed); p.topSpeed = Math.max(p.topSpeed, p.speed); }
        if (finite(m.rebirths)) p.rebirths = clamp(m.rebirths | 0, 0, 99);
        if (finite(m.shoe)) p.shoe = clamp(m.shoe | 0, 0, SHOES.length - 1);
        if (m.ups && typeof m.ups === 'object') for (const id of Object.keys(m.ups)) { const u = upgradeById[id]; if (u) p.ups[id] = clamp(m.ups[id] | 0, 0, u.max); }
        if (finite(m.steps)) p.steps = Math.max(0, m.steps | 0);
        if (finite(m.spins)) p.spins = clamp(m.spins | 0, 0, 99);
        if (finite(m.qi)) p.qi = clamp(m.qi | 0, 0, QUESTS.length);
        if (finite(m.playSecs)) s.playSecs = m.playSecs | 0;
        if (m.tasks) { const jq = this.jqOf(p, Date.now()); for (const q of jq.list) q.p = TASKS[q.k].n; }
        if (finite(m.best)) { p.bests[p.world] = clamp(m.best | 0, 0, WALLS_N); }
        if (m.openWorlds) { for (let w = 0; w < WORLDS.length; w++) p.bests[w] = WALLS_N; p.rebirths = Math.max(p.rebirths, worldReb(WORLDS.length - 1)); }
        if (m.allPals) { for (const a of PALS) { p.pals[a.id] = (p.pals[a.id] || 0) + 1; p.index[a.id] = 1; } this.bestTeam(p); }
        if (finite(m.lv)) s.player.lv = p.lv;
        if (finite(m.streak)) { p.streak = clamp(m.streak | 0, 1, 999); p.streakDay = dayKey(Date.now()); }
        // every bot off to the Boba Run now (to watch them run it); a number: the stage whose TO GO pad they head for
        // (every bot, one already up a run too: home first, so all of them start this run from the Tea House)
        if (m.botsRun !== undefined && m.botsRun !== false) for (const b of this.bots) { if (b.run) this.botHome(b); b.hang = 0; b.post = -1; b.pl.post = 255; b.goal = { x: rnd(-4, 4), z: wallZ(0) - 3, run: true, stage: finite(m.botsRun) ? clamp(m.botsRun | 0, 0, WALLS_N - 1) : undefined }; b.until = Date.now() + 60000; }
        // a QA teleport: where the next move is checked from (a new visit from where it lands, like a warp)
        if (Array.isArray(m.tp) && m.tp.every(finite)) { s.last = { x: m.tp[0], y: m.tp[1], z: m.tp[2] }; s.lastAt = Date.now(); s.homeAt = 0; s.placed = null; s.moveB = undefined; this.newLife(s, clamp(stageAt(m.tp[2]), -1, WALLS_N - 1)); }
        this.changed(s);
    }

    // ----- the bots: a few runners about when it's quiet (each real player sends one home): on a treadmill a while, wandering over to
    // the next thing, then up the Boba Run at their Level's walk speed (they level up as they go): as far as the stages laid out for
    // about their Level, steering between the pearls and outrunning Slurpzilla on the server's clock, then onto that stage's TO GO pad
    // and home to train. A pearl or Slurpzilla knocks a bot back to its stage's start as it would anyone; twice in one stage and it
    // gives up and goes home -----
    fillBots() {
        // (QA: no bots at all, for a clean shot)
        const want = process.env.NO_BOTS && !process.env.BLOXITY_GAME_ID ? 0 : Math.max(0, CFG.bots - this.sessions.size);
        while (this.bots.length > want) {
            const b = this.bots.pop();
            this.state.players.delete(b.id);
        }
        const used = new Set([...this.state.players.values()].map((p) => p.name));
        while (this.bots.length < want) {
            const id = 'bot' + Math.floor(Math.random() * 1e9);
            let name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
            for (let i = 0; used.has(name) && i < 20; i++) name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + (i > 10 ? i : '');
            used.add(name);
            const lv = Math.floor(rnd(2, 27)), pl = new PlayerState(), x = rnd(-30, 30), z = rnd(100, 122);
            const team = Array.from({ length: Math.floor(rnd(0, 3)) }, () => (Math.random() < 0.6 ? ['pearl', 'ice', 'straw', 'milktea'] : ['lychee', 'berry', 'mango', 'popping'])[Math.floor(rnd(0, 4))]).join(',');
            Object.assign(pl, { name, bot: true, pid: this.freePid(), lv, wins: Math.floor(rnd(5, 600)), x, y: 0, z, t: Date.now(), world: 0, shoe: 0, team, title: titleOf(lv), trail: Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 3) : 0 });
            pl.av = botAvatar();
            this.state.players.set(id, pl);
            this.bots.push({ id, pl, lv, v: maxWalk({ lv }), skill: rnd(0.55, 0.95), lvAt: Date.now() + rnd(30000, 80000), body: newBody(x, 0, z), goal: null, until: 0, next: 0, post: -1, hang: 0, run: null });
        }
    }
    driveBot(b, now, dt) {
        const pl = b.pl;
        // a Level every minute or so (its walk speed with it)
        if (now > b.lvAt) { b.lvAt = now + rnd(45000, 90000); if (b.lv < 45) { b.lv++; b.v = maxWalk({ lv: b.lv }); pl.lv = b.lv; } }
        if (b.run) { this.botRun(b, now, dt); return; }
        const T = hubFor(0), body = b.body;
        const inp = { mx: 0, mz: 0, jump: false, hold: true, power: CFG.power, double: false, speed: b.v / CFG.walk };
        // on a treadmill: running in place
        if (b.hang > now) { pl.anim = 3; pl.post = b.post; pl.t = now; pl.spd = 22; return; }
        if (b.post >= 0) { b.post = -1; pl.post = 255; b.goal = null; }
        if (!b.goal || now > b.until) {
            const r = Math.random();
            // (a treadmill nobody else is on; off to the Boba Run; or a stroll round the Tea House)
            const taken = new Set(); for (const o of this.bots) if (o !== b && o.goal && o.goal.post !== undefined) taken.add(o.goal.post);
            const free = [0, 1, 2, 3, 4, 5].filter((i) => !taken.has(i));
            if (r < 0.3 && free.length) { const pi = free[Math.floor(rnd(0, free.length))], sp = postSpot(pi); b.goal = { x: sp.x, z: sp.z, post: pi }; }
            else if (r < 0.7) b.goal = { x: rnd(-6, 6), z: wallZ(0) - 3, run: true };
            // (a stroll: anywhere on the open floor, never in among the two treadmill banks either side of the aisle)
            else { const x = rnd(-62, 62); let z = rnd(56, 128); if (Math.abs(x) > 17 && Math.abs(x) < 73 && z > 90 && z < 112) z = z < 101 ? 88 : 114; b.goal = { x, z }; }
            // (a stroll that runs into a cart or a stand gives up soon and picks something else)
            b.until = now + (b.goal.run || b.goal.post !== undefined ? 25000 : 9000);
        }
        // to the Boba Run through the middle of the mouth; through its first door, the run itself
        let gx = b.goal.x, gz = b.goal.z;
        if (b.goal.run && body.z > W.plaza.z0 + 2 && Math.abs(body.x) > 8) { gx = 0; gz = W.plaza.z0 - 4; }
        if (b.goal.run && body.z < wallZ(0) - 1) { this.botStart(b); return; }
        const dx = gx - body.x, dz = gz - body.z, d = Math.hypot(dx, dz);
        if (d > 1.2) { inp.mx = dx / d; inp.mz = dz / d; } else if (b.goal.post !== undefined) { b.post = b.goal.post; b.hang = now + rnd(3500, 8000); pl.ry = Math.PI; body.x = b.goal.x; body.z = b.goal.z; pl.x = body.x; pl.z = body.z; }
        else if (!b.goal.run) b.goal = null;
        // it keeps clear of everyone else
        let ax = 0, az = 0;
        this.state.players.forEach((o) => {
            if (o === pl || o.world !== 0) return;
            const ex = body.x - o.x, ez = body.z - o.z, e2 = ex * ex + ez * ez;
            if (e2 < 49 && e2 > 0.01) { const e = Math.sqrt(e2), k = (7 - e) / 7 / e; ax += ex * k; az += ez * k; }
        });
        if ((ax || az) && d > 4) {
            inp.mx += ax * 2; inp.mz += az * 2;
            const ml = Math.hypot(inp.mx, inp.mz);
            if (ml > 1) { inp.mx /= ml; inp.mz /= ml; }
        }
        // a hop now and then
        if (body.onGround && now >= b.next) { if (Math.random() < 0.1) inp.jump = true; b.next = now + rnd(700, 2600); }
        stepBody(body, inp, dt, T.world);
        pl.x = body.x; pl.y = body.y; pl.z = body.z; pl.t = now;
        const sp = Math.hypot(body.vx, body.vz);
        if (sp > 1) pl.ry = Math.atan2(body.vx, body.vz);
        pl.anim = !body.onGround ? 2 : sp > 2 ? 1 : 0;
        pl.spd = Math.floor(sp);
    }
    // into the Boba Run: as far as the stages laid out for about its Level (a little further, now and then)
    botStart(b) {
        let goal = 0;
        const lv = b.lv + rnd(-2, 4);
        for (let k = 0; k < WALLS_N; k++) if (recLevel(0, k) <= lv) goal = k;
        if (b.goal && b.goal.stage !== undefined) goal = b.goal.stage;
        b.run = { x: b.body.x, z: b.body.z, goal, k: -9, ch: null, o: null, knocks: 0, hold: 0, aim: { x: b.body.x, go: true }, at: 0, care: true };
    }
    // back in the Tea House (a TO GO, or a bot that gave up)
    botHome(b) {
        const pl = b.pl, x = W.spawn.x + rnd(-5, 5), z = W.spawn.z + rnd(-3, 3);
        b.run = null; b.goal = null; b.until = 0;
        b.body = newBody(x, 0, z);
        pl.x = x; pl.y = 0; pl.z = z; pl.anim = 0; pl.ry = Math.PI;
    }
    // a bot's run, one tick: it runs at its Level's walk speed (never faster) up the hall, steering by the pearls (shared/stages.js
    // pearlSteer, the way a player's autopilot does), outrunning Slurpzilla (a bot gets the margin a player's DASH gives); in its goal stage
    // it goes over to that stage's TO GO pad and steps on it
    botRun(b, now, dt) {
        const r = b.run, pl = b.pl, t = now / 1000, v = b.v, hw = W.halfW;
        pl.t = now; pl.post = 255;
        // (a knock-out's beat, or standing on the pad a moment)
        if (r.hold > now) { pl.spd = 0; return; }
        const k = stageAt(r.z);
        if (k >= WALLS_N) { this.botHome(b); return; }
        const P = stagePlan(0, Math.max(0, k)), pad = togoPad(Math.max(0, k));
        // a new stage: its Slurpzilla starts when it passes the door; whether it minds the pearls this time
        if (k !== r.k) {
            r.k = k; r.knocks = 0; r.ch = null; r.o = null;
            r.care = Math.random() < 0.55 + 0.45 * b.skill;
            const o = P.list.find((q) => q.kind === 'chaser');
            if (o) r.o = { ...o, v1: o.v1 * 0.9 };
        }
        if (r.o && !r.ch && r.z < r.o.z0 - 1) r.ch = chaseStart(r.o);
        // (the stage it's after: on past this one, or, in the last, over to its pad)
        const last = k >= r.goal;
        // where to steer (every few ticks: it's a lot of looking ahead)
        if (now - r.at > 120) { r.at = now; r.aim = r.care ? pearlSteer(P, r.x, r.z, v, t, hw) : { x: r.x, go: true }; }
        let tx = r.aim.x, go = r.aim.go;
        if (last && r.z < pad.z + 22) { tx = pad.x; go = true; }
        // (a doorway coming up: in towards its opening in good time, and never through the wall beside it)
        { const lim = Math.min(doorLimit(r.z), doorLimit(r.z - Math.max(6, v * 0.35))) - 1.2; if (Math.abs(tx) > lim) tx = Math.sign(tx) * lim; }
        const dx = tx - r.x, sx = Math.sign(dx) * Math.min(Math.abs(dx), v * 0.85 * dt), zs = go ? (Math.abs(dx) > 0.4 ? v * 0.72 : v) : 0;
        r.x += sx; r.z -= zs * dt;
        { const lim = doorLimit(r.z); if (Math.abs(r.x) > lim) r.x = Math.sign(r.x) * lim; }
        // a pearl has it, or Slurpzilla: back to the start of the stage; twice in one stage and it goes home
        if (k >= 0 && ((r.o && r.ch && chaseStep(r.o, r.ch, r.z, 0, dt)) || pearlHits(P, r.x, r.z, 0, t, hw))) {
            const cp = checkpoint(k);
            r.knocks++;
            if (r.knocks >= 2) { this.botHome(b); return; }
            Object.assign(r, { x: cp.x, z: cp.z, ch: null, hold: now + 700 });
            pl.x = r.x; pl.z = r.z; pl.anim = 4; pl.spd = 0;
            return;
        }
        // on its goal stage's pad: Wins on the board over its head, and home
        if (last && Math.abs(r.z - pad.z) < 2 && Math.abs(r.x - pad.x) < 3) {
            pl.wins += toGoWins(0, k);
            this.botHome(b);
            return;
        }
        pl.x = r.x; pl.y = 0; pl.z = r.z;
        if (zs > 0.5 || Math.abs(sx) > 0.01) pl.ry = Math.atan2(sx / dt, -zs);
        pl.anim = zs > 0.5 ? 1 : 0;
        pl.spd = Math.floor(zs);
    }

    // ----- Bloxity -----
    async onBloxityLogin(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !m || s.authing) return;
        s.authing = true;
        const legion = await verifyBloxityToken(m.token);
        s.authing = false;
        if (!legion || !this.sessions.has(client.sessionId)) return;
        const uid = 'legion_' + legion.id;
        if (s.profile.uid === uid) return;
        const name = cleanName(legion.name) || s.profile.name;
        const guestProfile = s.profile, world0 = guestProfile.world;
        guestProfile.lastSeen = Date.now();
        await adoptGuestProgress(uid, guestProfile.uid, name, legion.carriedFrom);
        await loadProfile(uid);
        if (!this.sessions.has(client.sessionId)) return;
        kickOthers(uid, s);
        s.profile = getProfile(uid, name, randomName());
        this.fixProfile(s.profile);
        s.profile.lastSeen = Date.now();
        if (!isOnline(guestProfile.uid)) releaseProfile(guestProfile.uid, isOnline);
        s.player.name = s.profile.name;
        s.player.bx = legion.id;
        const w1 = s.profile.world;
        if (w1 !== world0 || s.last.z < W.plaza.z0) {
            const sx = W.spawn.x + rnd(-4, 4), to = { x: sx, y: 0, z: W.spawn.z };
            this.placeAt(s, to.x, 0, to.z);
            this.newLife(s, -1);
            if (w1 !== world0) this.sendTo(s, 'warp', { w: w1, x: sx, z: W.spawn.z }); else this.sendTo(s, 'warped', to);
        }
        this.changed(s);
        client.send('authed', { name: s.profile.name });
        this.toast(s, 'Logged in as ' + s.profile.name, GREEN);
        this.broadcastBoards();
    }
    onAvatar(client, m) {
        const s = this.sessions.get(client.sessionId), now = Date.now();
        if (!s || !m || now - (s.avAt || 0) < 500) return;
        s.avAt = now;
        s.player.av = cleanAvatar(m.av);
    }
    onEmote(client, m) {
        const s = this.sessions.get(client.sessionId);
        const now = Date.now();
        if (!s || !m || typeof m.id !== 'string' || m.id.length > 40 || now - (s.emoteAt || 0) < 700) return;
        s.emoteAt = now;
        this.broadcast('emote', { s: client.sessionId, id: m.id }, { except: client });
    }
    onChat(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !m || typeof m.text !== 'string') return;
        const now = Date.now();
        if (now - s.lastChat < 800) return;
        s.lastChat = now;
        const text = m.text.replace(/\s+/g, ' ').trim().slice(0, 120);
        if (text) this.broadcast('chat', { s: client.sessionId, name: s.profile.name, text });
    }
}

// a dropped player's "world": nobody's in it, so nobody draws them
const OFFSTAGE = 99;
const PLACING = new Set(['togook', 'warped', 'warp', 'reborn']);
const botAvatar = () => JSON.stringify({ e: { skinId: String(Math.floor(Math.random() * 21)) }, p: { height: Math.round(rnd(0.92, 1.08) * 100) / 100 } });
// the same player somewhere else (another tab, another server): they leave there
function kickOthers(uid, keep) {
    // (one waiting to reconnect has no socket to close: its wait is over)
    for (const room of liveRooms) for (const o of room.sessions.values()) if (o.profile.uid === uid && o !== keep) { try { if (o.recon) o.recon.reject(false); else o.client.leave(4000); } catch (e) { /* gone */ } }
}
function isOnline(uid) {
    for (const room of liveRooms) for (const s of room.sessions.values()) if (s.profile.uid === uid) return true;
    return false;
}
