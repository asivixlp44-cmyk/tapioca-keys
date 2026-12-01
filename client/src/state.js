// Local mirror of this player's progress. The server owns the real values: everyone's position arrives
// through the room state, private progress in "profile" and "lite" messages.
export const S = {
    wins: 0, totalWins: 0, totalSpeed: 0, topSpeed: 0, gems: 0, xp: 0, speed: 0, powerShown: 0, pendXp: 0, pendN: 0, lv: 1, need: 20, rebirths: 0,
    shoe: 0, trail: 0, aura: 0, trails: {}, auras: {}, posts: {}, ups: {}, upgrades: 0, pals: {}, team: [], hatched: 0, index: {},
    steps: 0, megas: 0, cleared: 0, escapes: 0, catches: 0, bests: {}, padsDone: {}, matches: 0, matchWins: 0, podium: 0,
    spins: 0, spinIn: 0, spinsUsed: 0, pads: 0, world: 0,
    x2Until: 0, x2: false, w2Until: 0,
    qi: 0, qv: 0, jq: { day: '', list: [] }, daily: {}, codes: {}, gifts: {}, seen: {}, tut: 0,
    sessionSecs: 0, playtime: 0, firstPlay: Date.now(),
    joinedAt: Date.now(), profileAt: Date.now(), name: '',
};

// Game actions that world objects and panels trigger; filled in by main.js / ui.js
export const actions = {};

export const net = {
    room: null,
    offset: 0,
    rtt: 0,
    // the connection: down (its socket is closed and the SDK is trying to come back), stalled (open, but nothing has come in for a while:
    // a bad patch of network), rxAt (when the server was last heard from, performance.now), t0 (the server time at the join: what a
    // move's stamp counts from)
    down: false, stalled: false, rxAt: 0, t0: 0,
    // what's waiting in the socket's own buffer to go out, in bytes: a stalled connection piles it up
    buffered() { const r = this.room, w = r && r.connection && r.connection.transport && r.connection.transport.ws; return w ? w.bufferedAmount | 0 : 0; },
    // (a socket that is closed keeps the last few messages for when it's back: only what can't be made again goes in. The steps are
    // sent again from the game's own list once it is, and the rest is stale by then)
    send(type, msg) { if (this.room && !(this.down && (type === 'step' || type === 'ping' || type === 'meta'))) this.room.send(type, msg || {}); },
    // Server clock in ms (corrected for the round trip, smooth.js), so timers line up for everyone
    fixedNow: null,
    now() { return this.fixedNow ?? Date.now() + this.offset; },
};

// QA: where a slow frame's time went (sections marked as the frame runs)
export const prof = { t: 0, parts: [], on: true, mark(name) { const n = performance.now(); this.parts.push(name, n - this.t); this.t = n; }, start() { this.parts.length = 0; this.t = performance.now(); } };
