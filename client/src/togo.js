// The TO GO pads (shared/world.js togoPad): at the end of every stage, on the right just before the next door, a pad to step on for the
// Wins of the stages behind you (and a ride home to the Tea House). Each is a gold plate on the floor (the decal shader's kind 2: rays
// turning, a pulse of light) inside a low cream kerb with a lantern at each corner, a column of light over it that can be seen from far
// down the hall (the energy shader's kind 1: low, so the sign over it stays clear; it fades out as you come close, so it never blocks the view), and over it a bobbing sign:
// TO GO! and what it pays. They are built into the world's batches and its one decal and one energy draw (world.js buildHub), so a pad
// costs no draw call of its own.
import { V3 } from './engine.js';
import { big, GOLD } from './signs.js';
import { togoPad } from '../../shared/world.js';
import { toGoWins, fmt } from '../../shared/config.js';
import { decal, energyQuad, halo, mixC } from './world.js';

const COCOA = '#5a3340';
// c: { Q (this hall's props), D (the decal quads), E (the energy quads), signs, st (the world's style), Wd, low, shadows, bake, candles };
// w: the world; k: the stage whose end it stands at. Returns where it stands and what its sign says
export function addTogoPad(c, w, k) {
    const { Q, D, E, signs, st, Wd, low } = c, pad = togoPad(k), x = pad.x, z = pad.z, r = pad.r, n = toGoWins(w, k);
    // the plate (it lies on the slab the hall lays under it: its top is the floor), and a low cream kerb round it
    decal(D, 2, x, 0.12, z, r, r, 0, 0, 1, 0);
    const kerb = mixC(st.cap, Wd.trim, 0.25);
    for (const s of [-1, 1]) {
        Q.box(x + s * (r + 0.35), 0.3, z, 0.7, 0.6, r * 2 + 1.4, kerb, { soft: !low });
        Q.box(x, 0.3, z + s * (r + 0.35), r * 2, 0.6, 0.7, kerb, { soft: !low });
    }
    // a lantern post at each of the pad's far corners (the ones towards the wall and the door: you come at it from the middle of the hall)
    for (const sx of [-1, 1]) for (const sz of [1, -1]) {
        if (sx < 0 && sz > 0) continue;
        const px = x + sx * (r + 0.35), pz = z + sz * (r + 0.35), top = 4.4;
        Q.box(px, top / 2, pz, 0.5, top, 0.5, st.cap);
        Q.box(px, top + 0.7, pz, 1.5, 1.4, 1.5, 0xffd23a, { glow: 1, soft: !low });
        Q.box(px, top + 1.7, pz, 1.1, 0.3, 1.1, st.cap);
        c.candles.push([px, top + 0.7, pz, 1.6, 0xffc21e]);
    }
    // the column of light: two crossed planes, tall, gold fading to cream
    energyQuad(E, 1, x, 0.2, z, r * 1.3, 22, 0xffc21e, 0xffd870, 0.5, 0, 0);
    energyQuad(E, 1, x, 0.2, z, r * 1.3, 22, 0xffc21e, 0xffd870, 0.5, 0, Math.PI / 2);
    halo(E, x, 3.2, z, 9, 0xffd23a, 0.5);
    c.bake.light(x, 4, z, 0xffd070, 22, 0.55);
    c.shadows.floor(x, 0, z, r + 1.2, r + 1.2, 0.25, { box: 0.8 });
    // the sign, bobbing over it (readable from well down the hall)
    const sign = signs.add([big('TO GO!', GOLD, 118, COCOA, 'bolt'), { t: '+' + fmt(n) + ' WINS', c: '#ffffff', s: COCOA, px: 60 }], 16, new V3(x, 15, z), true, 260);
    return { k, x, z, r, wins: n, sign };
}
