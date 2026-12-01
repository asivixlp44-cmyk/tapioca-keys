// The wall decor of the tea-house halls and the Tea House lobby: a canvas-drawn atlas of twenty little cafe decorations (a boba-cup poster,
// a chalk menu board, a fruit-slice sign, a shelf of pearl jars, a smiling-cup neon sign, a sakura branch, a framed teapot, a strawberry
// print, an OPEN sign, string lights, a sunny window, a cloud, a taiyaki sign, steam swirls, a bundle of straws, a lucky-cat clock; and
// for the Starlight Tea House a starry window, a paper lantern, a neon moon and stars, and for the leafy worlds palm and monstera
// leaves) and the way they are hung: every one is a flat quad on a wall, all of a stage's in one Kit, all the Kits one material and one
// batched draw, each stage's culled like the rest of the hall. Kid-friendly, sweet, all original.
// The look is baked into the atlas: clean flat shapes with a cocoa outline. What glows (the neon, the OPEN sign, the string lights, the
// lantern, the window's sky) is drawn through glow(), which also paints a mask: the finishing pass lifts every glowing pixel to full
// brightness and dims the rest to 0.72, so the shader can tell them apart by their brightest channel. The shader lights what doesn't
// glow with the halls' baked light (lightfield.js: the daylight, the lamp pools, the sun at the windows), keeps the bright pixels (the
// glow) at full strength, and twinkles the glow of a quad flagged 1 (the string lights, the lanterns) from the shared clock, so no light
// costs the CPU anything. Every glowing one also gets a soft pool of its own colour on the floor (world.js reads decor.glows).
import { T, texFrom } from './engine.js';
import { Kit, batchKits } from './geo.js';
import { CU } from './clock.js';
import { lightU, LF_VERT_LIT_PARS, LF_VERT_LIT, LF_FRAG_LIT } from './lightfield.js';

const C = 256, COLS = 5, ROWS = 4, AW = C * COLS, AH = C * ROWS;
// the cells (their ids), their crop (the part of the 256 x 256 cell that has art in it, so a quad is as wide as the art is), their wall
// height in studs (min, max), how often they're picked (w; 0: only placed on purpose), twk: their glow twinkles, lit: 1 a light of its own
// colour [colour, radius, strength], only: the world that may pick it
export const CELL = { cup: 0, menu: 1, fruit: 2, jars: 3, neon: 4, sakura: 5, teapot: 6, berry: 7, open: 8, lights: 9, window: 10, cloud: 11, taiyaki: 12, steam: 13, straws: 14, cat: 15, nightwin: 16, lantern: 17, star: 18, leaf: 19 };
const DEF = [
    { id: 'cup', crop: [34, 12, 222, 244], h: [5, 6.8], w: 1.2 },
    { id: 'menu', crop: [20, 22, 236, 234], h: [4.6, 6.2], w: 1.1 },
    { id: 'fruit', crop: [22, 22, 234, 234], h: [4.4, 6], w: 1.0 },
    { id: 'jars', crop: [8, 30, 248, 232], h: [4, 5.4], w: 0.9 },
    { id: 'neon', crop: [28, 20, 228, 236], h: [4.8, 6.4], w: 0.5, lit: [0xff8ad0, 9, 0.5] },
    { id: 'sakura', crop: [6, 28, 250, 232], h: [4.4, 6], w: 0.9 },
    { id: 'teapot', crop: [34, 18, 222, 238], h: [4.6, 6.2], w: 1.0 },
    { id: 'berry', crop: [34, 14, 222, 242], h: [4.8, 6.4], w: 0.9 },
    { id: 'open', crop: [24, 6, 232, 214], h: [3.6, 4.6], w: 0.4, lit: [0xffa0d8, 8, 0.4] },
    { id: 'lights', crop: [0, 50, 256, 190], h: [2.4, 3.4], w: 0.7, twk: 1, lit: [0xffe0a0, 7, 0.28] },
    { id: 'window', crop: [52, 6, 204, 250], h: [10, 13], w: 0, lit: [0xfff0cc, 10, 0.3] },
    { id: 'cloud', crop: [14, 52, 242, 204], h: [3.4, 4.6], w: 0.8 },
    { id: 'taiyaki', crop: [22, 18, 234, 238], h: [4.4, 6], w: 0.5 },
    { id: 'steam', crop: [40, 14, 216, 242], h: [4.6, 6.4], w: 0.6 },
    { id: 'straws', crop: [44, 14, 212, 244], h: [5, 6.6], w: 0.8 },
    { id: 'cat', crop: [30, 10, 226, 246], h: [5, 6.6], w: 0.5 },
    { id: 'nightwin', crop: [52, 6, 204, 250], h: [10, 13], w: 0, lit: [0x9a8aff, 10, 0.3] },
    { id: 'lantern', crop: [66, 0, 190, 256], h: [4.8, 6.6], w: 0.9, twk: 1, only: 'void', lit: [0xff8ac0, 10, 0.55] },
    { id: 'star', crop: [20, 24, 236, 232], h: [4.2, 5.8], w: 0.9, only: 'void', lit: [0x80f0ff, 9, 0.4] },
    { id: 'leaf', crop: [26, 8, 230, 248], h: [5, 7], w: 0.9, only: 'leafy' },
];
// how each world picks: the weights of the cells it likes more (or less) than the plain ones; 'leafy' ones are for Matcha Meadow and Mango Lagoon
const FLAVOR = {
    hazard: {},
    cryo: { sakura: 1.6, teapot: 1.5, leaf: 1.4, cloud: 1.2, fruit: 0.7, cat: 0.8 },
    biolab: { fruit: 1.7, cloud: 1.3, leaf: 1.5, sakura: 0.3, taiyaki: 0.7, teapot: 0.6, berry: 0.8 },
    void: { neon: 3.2, open: 2.6, lights: 2.2, lantern: 2.6, star: 2.4, cloud: 0.15, fruit: 0.4, sakura: 0.6, berry: 0.6, jars: 0.7, menu: 0.8, cup: 0.9 },
};
const OUTL = '#5a3340';

// ----- the art -----
const grad = (x, y0, y1, a, b) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const rgrad = (x, cx, cy, r0, r1, a, b) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const fillOut = (x, fill, w) => { x.fillStyle = fill; x.fill(); x.lineWidth = w ?? 6; x.strokeStyle = OUTL; x.stroke(); };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const circle = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); };
const ellipse = (x, cx, cy, rx, ry, rot) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, Math.PI * 2); };
// a star with n points, outer radius R, inner r
function star(x, cx, cy, R, r, n, rot) {
    x.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (rot ?? -Math.PI / 2) + i * Math.PI / n, k = i % 2 ? r : R; const px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.closePath();
}
// a four-point sparkle
function sparkle(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy - s); x.quadraticCurveTo(cx, cy, cx + s, cy); x.quadraticCurveTo(cx, cy, cx, cy + s); x.quadraticCurveTo(cx, cy, cx - s, cy); x.quadraticCurveTo(cx, cy, cx, cy - s); x.closePath(); }
function heart(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * 0.9); x.bezierCurveTo(cx - s * 1.5, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.4); x.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.5, cy - s * 0.1, cx, cy + s * 0.9); x.closePath(); }
// a honey-oak frame round a box (a, b, w, h): outer, then the inner opening is left to the caller
function frame(x, a, b, w, h, r, t) {
    rr(x, a, b, w, h, r); fillOut(x, grad(x, b, b + h, '#e0a860', '#b87a3a'), 7);
    rr(x, a + t, b + t, w - t * 2, h - t * 2, Math.max(2, r - 4)); x.lineWidth = 3; x.strokeStyle = 'rgba(90,51,64,0.7)'; x.stroke();
}
// a glossy highlight on a round thing
function shine(x, cx, cy, rx, ry, rot, a) { ellipse(x, cx, cy, rx, ry, rot); x.fillStyle = 'rgba(255,255,255,' + (a ?? 0.7) + ')'; x.fill(); }
// a smile and two eyes and blush on a face centred cx, cy of size s
function face(x, cx, cy, s, blush) {
    x.fillStyle = OUTL; for (const sx of [-1, 1]) { circle(x, cx + sx * s * 0.36, cy, s * 0.11); x.fill(); }
    x.beginPath(); x.arc(cx, cy + s * 0.12, s * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); x.lineWidth = Math.max(3, s * 0.06); x.strokeStyle = OUTL; x.lineCap = 'round'; x.stroke();
    if (blush !== false) { x.fillStyle = 'rgba(255,120,150,0.55)'; for (const sx of [-1, 1]) { ellipse(x, cx + sx * s * 0.58, cy + s * 0.2, s * 0.15, s * 0.09); x.fill(); } }
}
// the takeaway cup, drawn in its own box: tea body, lid, straw, pearls. (ox, oy) its top left, w, h; straw colour
function cup(x, ox, oy, w, h, tea, straw) {
    const top = oy + h * 0.18, bw = w * 0.84, bx = ox + (w - bw) / 2;
    // the straw first (behind the lid)
    x.lineCap = 'round'; x.strokeStyle = OUTL; x.lineWidth = w * 0.17; x.beginPath(); x.moveTo(ox + w * 0.56, top); x.lineTo(ox + w * 0.74, oy - h * 0.02); x.stroke();
    x.strokeStyle = straw; x.lineWidth = w * 0.09; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = w * 0.03; x.setLineDash([w * 0.06, w * 0.06]); x.stroke(); x.setLineDash([]);
    // the body
    x.beginPath(); x.moveTo(bx, top + h * 0.06); x.lineTo(bx + bw, top + h * 0.06); x.lineTo(bx + bw * 0.82, oy + h); x.lineTo(bx + bw * 0.18, oy + h); x.closePath();
    fillOut(x, grad(x, top, oy + h, tea[0], tea[1]), 6);
    // milk swirl and the pearls at the foot
    x.save(); x.clip(); x.fillStyle = 'rgba(255,240,220,0.35)'; ellipse(x, ox + w * 0.42, top + h * 0.3, w * 0.28, h * 0.1, -0.3); x.fill();
    for (let i = 0; i < 9; i++) { const px = bx + bw * (0.24 + (i % 5) * 0.13) + (i > 4 ? bw * 0.065 : 0), py = oy + h * (i > 4 ? 0.82 : 0.9); circle(x, px, py, w * 0.065); x.fillStyle = '#5a3524'; x.fill(); circle(x, px - w * 0.02, py - w * 0.02, w * 0.02); x.fillStyle = 'rgba(255,230,210,0.8)'; x.fill(); }
    x.restore();
    // the lid
    rr(x, bx - w * 0.04, top - h * 0.03, bw + w * 0.08, h * 0.1, h * 0.04); fillOut(x, '#fff0e0', 5);
    x.beginPath(); x.moveTo(bx + bw * 0.1, top - h * 0.03); x.quadraticCurveTo(ox + w / 2, top - h * 0.16, bx + bw * 0.9, top - h * 0.03); x.closePath(); fillOut(x, 'rgba(255,255,255,0.75)', 4);
}
function drawCup(x) {
    // a poster in a honey frame: a pink sky, a big cup of milk tea, sparkles and a heart
    frame(x, 40, 12, 176, 232, 12, 12);
    rr(x, 54, 26, 148, 204, 6); x.fillStyle = grad(x, 26, 230, '#ffc8e0', '#ffe6a8'); x.fill();
    x.save(); rr(x, 54, 26, 148, 204, 6); x.clip(); x.fillStyle = 'rgba(255,255,255,0.4)'; for (const [px, py, r] of [[78, 210, 30], [118, 224, 36], [172, 214, 28]]) { circle(x, px, py, r); x.fill(); } x.restore();
    cup(x, 78, 62, 100, 138, ['#f0c088', '#c88a52'], '#ff6ea8');
    x.fillStyle = '#ffffff'; sparkle(x, 66, 58, 10); x.fill(); sparkle(x, 194, 96, 8); x.fill(); sparkle(x, 188, 56, 6); x.fill();
    x.fillStyle = '#ff6a98'; heart(x, 76, 212, 9); x.fill();
    x.font = '800 24px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = '#ffffff'; x.strokeText('BOBA!', 138, 216); x.fillStyle = '#c03a78'; x.fillText('BOBA!', 138, 216);
}
function drawMenu(x) {
    // a chalk menu board in a honey frame: a heading, lines of "writing" with prices, doodles of a cup, a heart and a star
    frame(x, 22, 24, 212, 208, 12, 13);
    rr(x, 37, 39, 182, 178, 4); x.fillStyle = grad(x, 39, 217, '#3e5a52', '#2e463f'); x.fill();
    x.save(); rr(x, 37, 39, 182, 178, 4); x.clip(); x.fillStyle = 'rgba(255,255,255,0.05)'; ellipse(x, 110, 90, 90, 40, -0.3); x.fill(); x.restore();
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.font = '800 34px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f6eed8'; x.fillText('MENU', 118, 66);
    x.strokeStyle = '#f6eed8'; x.lineWidth = 3; x.beginPath(); x.moveTo(62, 86); x.lineTo(194, 86); x.stroke();
    const cols = ['#f6eed8', '#ffc6dc', '#c8f0d8', '#ffe6a0'];
    for (let i = 0; i < 4; i++) {
        const y = 108 + i * 26; x.strokeStyle = cols[i]; x.lineWidth = 4;
        x.beginPath(); x.moveTo(56, y); for (let k = 0; k < 6; k++) x.quadraticCurveTo(56 + k * 16 + 6, y - 7 - (k % 2) * 3, 56 + k * 16 + 14, y + (k % 2) * 3); x.stroke();
        x.setLineDash([2, 6]); x.lineWidth = 3; x.beginPath(); x.moveTo(158, y + 2); x.lineTo(176, y + 2); x.stroke(); x.setLineDash([]);
        x.fillStyle = cols[i]; x.fillRect(180, y - 4, 10, 8);
    }
    x.fillStyle = '#ffc6dc'; heart(x, 198, 66, 7); x.fill(); star(x, 60, 66, 8, 3.4, 5); x.fillStyle = '#ffe6a0'; x.fill();
}
function drawFruit(x) {
    // a round sign: a slice of orange (segments, pith, rind) in a honey ring, a leaf on top, a little lime wedge at its foot
    circle(x, 128, 128, 104); fillOut(x, grad(x, 24, 232, '#e0a860', '#b87a3a'), 7);
    circle(x, 128, 128, 90); fillOut(x, '#fff0d0', 4);
    circle(x, 128, 128, 80); x.fillStyle = '#f08a2a'; x.fill();
    circle(x, 128, 128, 72); x.fillStyle = '#ffb04a'; x.fill();
    x.fillStyle = '#ffd890';
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; x.beginPath(); x.moveTo(128 + Math.cos(a - 0.17) * 10, 128 + Math.sin(a - 0.17) * 10); x.lineTo(128 + Math.cos(a - 0.2) * 64, 128 + Math.sin(a - 0.2) * 64); x.arc(128, 128, 64, a - 0.2, a + 0.2); x.lineTo(128 + Math.cos(a + 0.17) * 10, 128 + Math.sin(a + 0.17) * 10); x.closePath(); x.fill(); }
    x.strokeStyle = '#fff0d0'; x.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2 + Math.PI / 8; x.beginPath(); x.moveTo(128 + Math.cos(a) * 8, 128 + Math.sin(a) * 8); x.lineTo(128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); x.stroke(); }
    shine(x, 94, 90, 18, 8, -0.7, 0.55);
    // a green leaf on the rim, a smile in the slice
    x.save(); x.translate(176, 52); x.rotate(0.7); ellipse(x, 0, 0, 26, 12); fillOut(x, '#7ad060', 5); x.beginPath(); x.moveTo(-22, 0); x.lineTo(22, 0); x.lineWidth = 3; x.strokeStyle = '#3e8a38'; x.stroke(); x.restore();
    face(x, 128, 124, 50, true);
}
function drawJars(x) {
    // a honey shelf with three glass jars: tapioca pearls, popping boba, green jelly; lids, labels
    const jar = (cx, y0, w, h, fill, fill2, label) => {
        rr(x, cx - w / 2, y0 + 16, w, h - 16, 14); fillOut(x, 'rgba(236,246,250,0.9)', 5);
        x.save(); rr(x, cx - w / 2 + 3, y0 + 16, w - 6, h - 16, 12); x.clip();
        x.fillStyle = grad(x, y0 + h * 0.4, y0 + h, fill, fill2); x.fillRect(cx - w / 2, y0 + h * 0.34, w, h);
        for (let i = 0; i < 16; i++) { const px = cx - w * 0.36 + (i % 4) * w * 0.24 + (Math.floor(i / 4) % 2) * 6, py = y0 + h * 0.5 + Math.floor(i / 4) * (h * 0.12); circle(x, px, py, 7); x.fillStyle = fill2; x.fill(); circle(x, px - 2, py - 2, 2.4); x.fillStyle = 'rgba(255,255,255,0.7)'; x.fill(); }
        x.restore();
        shine(x, cx - w * 0.3, y0 + h * 0.5, 4, 22, 0, 0.55);
        rr(x, cx - w / 2 - 3, y0 + 2, w + 6, 18, 5); fillOut(x, '#ffc8dc', 5);
        rr(x, cx - w * 0.3, y0 + h * 0.62, w * 0.6, h * 0.2, 4); x.fillStyle = '#fff6e8'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = OUTL; x.stroke();
        x.fillStyle = label; circle(x, cx, y0 + h * 0.72, 5); x.fill();
    };
    jar(60, 62, 62, 124, '#6a4028', '#4a2a1a', '#ff7aa8'); jar(130, 52, 62, 134, '#ff9ac8', '#e85a98', '#ffffff'); jar(198, 70, 58, 116, '#9ae0a0', '#58b868', '#ff7aa8');
    rr(x, 8, 184, 240, 22, 7); fillOut(x, grad(x, 184, 206, '#e8b068', '#c0803e'), 6);
    rr(x, 18, 206, 18, 26, 4); fillOut(x, '#c0803e', 5); rr(x, 220, 206, 18, 26, 4); fillOut(x, '#c0803e', 5);
}
function drawNeon(x, G) {
    // a dark plate with a neon smiling boba cup on it, two stars: the tubes glow (pink cup, cyan straw, yellow smile)
    rr(x, 32, 24, 192, 208, 28); fillOut(x, grad(x, 24, 232, '#4a3a78', '#32285a'), 7);
    x.lineCap = 'round'; x.lineJoin = 'round';
    const tube = (col, w, path) => { G((c) => { c.save(); c.strokeStyle = col; c.lineWidth = w; path(c); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = w * 0.32; path(c); c.stroke(); c.restore(); }); };
    // the cup
    tube('#ff8ad0', 9, (c) => { c.beginPath(); c.moveTo(78, 100); c.lineTo(178, 100); c.lineTo(160, 206); c.lineTo(96, 206); c.closePath(); c.moveTo(70, 100); c.lineTo(186, 100); });
    tube('#7af0ff', 9, (c) => { c.beginPath(); c.moveTo(138, 94); c.lineTo(156, 44); c.lineTo(176, 44); });
    tube('#ffe27a', 8, (c) => { c.beginPath(); c.arc(128, 148, 22, 0.15 * Math.PI, 0.85 * Math.PI); });
    G((c) => { c.fillStyle = '#ffe27a'; for (const sx of [-1, 1]) { c.beginPath(); c.arc(128 + sx * 18, 132, 6, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#ffffff'; for (const [px, py] of [[104, 190], [128, 196], [152, 190]]) { c.beginPath(); c.arc(px, py, 7, 0, Math.PI * 2); c.fill(); } });
    tube('#7af0ff', 5, (c) => { star(c, 62, 62, 14, 6, 4); });
    tube('#ffe27a', 5, (c) => { star(c, 196, 140, 12, 5, 4); });
}
function drawSakura(x) {
    // a branch crossing the cell with pink blossoms (five round petals, a darker heart) and a few buds
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = OUTL; x.lineWidth = 17; x.beginPath(); x.moveTo(10, 200); x.bezierCurveTo(80, 190, 120, 130, 246, 96); x.stroke();
    x.beginPath(); x.moveTo(120, 160); x.bezierCurveTo(140, 190, 170, 200, 200, 214); x.stroke(); x.beginPath(); x.moveTo(94, 178); x.bezierCurveTo(90, 130, 100, 100, 82, 60); x.stroke();
    x.strokeStyle = '#8a5a44'; x.lineWidth = 10; x.beginPath(); x.moveTo(10, 200); x.bezierCurveTo(80, 190, 120, 130, 246, 96); x.stroke();
    x.lineWidth = 7; x.beginPath(); x.moveTo(120, 160); x.bezierCurveTo(140, 190, 170, 200, 200, 214); x.stroke(); x.beginPath(); x.moveTo(94, 178); x.bezierCurveTo(90, 130, 100, 100, 82, 60); x.stroke();
    const bloom = (cx, cy, s, rot) => {
        for (let i = 0; i < 5; i++) { const a = rot + i / 5 * Math.PI * 2; ellipse(x, cx + Math.cos(a) * s * 0.62, cy + Math.sin(a) * s * 0.62, s * 0.5, s * 0.42, a); fillOut(x, '#ffc0d8', 3.5); }
        circle(x, cx, cy, s * 0.3); x.fillStyle = '#ff8ab4'; x.fill();
        x.fillStyle = '#ffe27a'; for (let i = 0; i < 5; i++) { const a = rot + 0.3 + i / 5 * Math.PI * 2; circle(x, cx + Math.cos(a) * s * 0.18, cy + Math.sin(a) * s * 0.18, s * 0.05); x.fill(); }
    };
    bloom(70, 72, 24, 0.2); bloom(150, 144, 28, 0.9); bloom(214, 100, 24, 0.5); bloom(40, 182, 20, 0.1); bloom(194, 202, 20, 0.7); bloom(100, 130, 17, 0.4);
    for (const [px, py] of [[240, 120], [20, 150], [118, 100]]) { circle(x, px, py, 7); fillOut(x, '#ffb0cc', 3); }
}
function drawTeapot(x) {
    // a framed picture of a teal teapot with a heart on it, steam curling up, a cup beside it, on a cream mat
    frame(x, 36, 18, 184, 220, 12, 12);
    rr(x, 50, 32, 156, 192, 5); x.fillStyle = grad(x, 32, 224, '#fff0d8', '#ffdcc0'); x.fill();
    x.lineCap = 'round'; x.strokeStyle = '#d8b8a8'; x.lineWidth = 6;
    for (const [px, o] of [[104, 0], [128, 10], [152, 0]]) { x.beginPath(); x.moveTo(px, 110); x.bezierCurveTo(px - 14, 92 - o, px + 14, 80 - o, px, 58 - o); x.stroke(); }
    // the pot: a round body, a lid with a knob, a curved spout and a handle
    ellipse(x, 126, 162, 50, 40); fillOut(x, rgrad(x, 108, 148, 6, 60, '#9ae8d8', '#48b8aa'), 6);
    rr(x, 100, 118, 52, 14, 6); fillOut(x, '#78d8c8', 5); circle(x, 126, 112, 9); fillOut(x, '#ff8ab4', 4);
    x.beginPath(); x.moveTo(168, 160); x.bezierCurveTo(200, 160, 196, 124, 212, 120); x.lineTo(212, 134); x.bezierCurveTo(206, 142, 206, 176, 168, 182); x.closePath(); fillOut(x, '#78d8c8', 5);
    x.beginPath(); x.arc(78, 160, 26, Math.PI * 0.55, Math.PI * 1.55); x.lineWidth = 12; x.strokeStyle = OUTL; x.stroke(); x.lineWidth = 6; x.strokeStyle = '#78d8c8'; x.stroke();
    x.fillStyle = '#ff7aa8'; heart(x, 126, 168, 13); x.fill(); shine(x, 100, 146, 12, 6, -0.6, 0.6);
    ellipse(x, 126, 206, 60, 8); x.fillStyle = 'rgba(180,120,100,0.35)'; x.fill();
}
function drawBerry(x) {
    // a framed strawberry: red, seeds, a green hat, a leafy sprig, a blush of light
    frame(x, 36, 12, 184, 232, 12, 12);
    rr(x, 50, 26, 156, 204, 5); x.fillStyle = grad(x, 26, 230, '#ffe6ee', '#ffd0dc'); x.fill();
    x.beginPath(); x.moveTo(128, 214); x.bezierCurveTo(70, 190, 66, 120, 82, 100); x.bezierCurveTo(100, 80, 156, 80, 174, 100); x.bezierCurveTo(190, 120, 186, 190, 128, 214); x.closePath();
    fillOut(x, rgrad(x, 108, 130, 6, 90, '#ff6a7a', '#d8344e'), 6);
    x.fillStyle = '#ffe6a0'; for (const [px, py] of [[104, 118], [128, 112], [152, 120], [96, 146], [120, 142], [144, 144], [166, 148], [108, 172], [134, 172], [156, 176], [124, 194]]) { ellipse(x, px, py, 3.4, 5, 0.2); x.fill(); }
    shine(x, 98, 108, 12, 7, -0.7, 0.55);
    x.fillStyle = '#7ad060'; x.strokeStyle = OUTL; x.lineWidth = 5;
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.62; x.save(); x.translate(128, 90); x.rotate(a + Math.PI / 2); ellipse(x, 0, -18, 12, 24); fillOut(x, i % 2 ? '#7ad060' : '#5cb84a', 4); x.restore(); }
    x.strokeStyle = OUTL; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(128, 80); x.lineTo(132, 52); x.stroke(); x.strokeStyle = '#5cb84a'; x.lineWidth = 6; x.stroke();
}
function drawOpen(x, G) {
    // an OPEN sign hanging on two chains: a rounded plate with a double neon border (pink) and OPEN in glowing cyan
    x.lineCap = 'round';
    x.strokeStyle = OUTL; x.lineWidth = 7; for (const px of [64, 192]) { x.beginPath(); x.moveTo(px, 6); x.lineTo(px, 52); x.stroke(); }
    x.strokeStyle = '#d8d0e0'; x.lineWidth = 3; for (const px of [64, 192]) { x.beginPath(); x.moveTo(px, 6); x.lineTo(px, 52); x.stroke(); }
    rr(x, 26, 50, 204, 150, 30); fillOut(x, grad(x, 50, 200, '#4a3a78', '#32285a'), 7);
    G((c) => {
        c.lineJoin = 'round';
        c.strokeStyle = '#ff8ad0'; c.lineWidth = 8; c.beginPath(); c.roundRect(42, 66, 172, 118, 20); c.stroke();
        c.strokeStyle = '#ffffff'; c.lineWidth = 2.6; c.beginPath(); c.roundRect(42, 66, 172, 118, 20); c.stroke();
        c.font = '800 66px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 12; c.strokeStyle = '#7af0ff'; c.strokeText('OPEN', 128, 128); c.fillStyle = '#ffffff'; c.fillText('OPEN', 128, 128);
    });
    G((c) => { c.fillStyle = '#ffe27a'; for (const [px, py] of [[60, 168], [196, 168]]) { c.beginPath(); c.arc(px, py, 5, 0, Math.PI * 2); c.fill(); } });
}
function drawLights(x, G) {
    // a wire swagged across the cell twice, a bulb every little way along it in sweet colours (they glow)
    x.lineCap = 'round';
    const wire = (y0, sag) => { x.beginPath(); x.moveTo(0, y0); x.quadraticCurveTo(64, y0 + sag, 128, y0); x.quadraticCurveTo(192, y0 + sag, 256, y0); };
    const cols = ['#ff9ad0', '#ffe27a', '#7af0ff', '#9affc0', '#ffc27a'];
    for (const [y0, sag, n] of [[78, 60, 9], [120, 70, 9]]) {
        x.strokeStyle = OUTL; x.lineWidth = 5; wire(y0, sag); x.stroke();
        for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n, half = t < 0.5, u = half ? t * 2 : t * 2 - 1, px = t * 256, py = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + sag) + u * u * y0, col = cols[(i + (y0 > 100 ? 2 : 0)) % cols.length];
            x.fillStyle = OUTL; x.fillRect(px - 3.4, py, 6.8, 10);
            G((c) => { c.fillStyle = col; c.beginPath(); c.ellipse(px, py + 20, 9.5, 12.5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(px - 2.6, py + 16, 3.2, 5, 0, 0, Math.PI * 2); c.fill(); });
        }
    }
}
// the sunny (or starry) window: an arch in a honey frame, a sky of glowing light (G), a cross of bars, a sill
function windowArt(x, G, night) {
    const arch = (inset) => { x.beginPath(); x.moveTo(60 + inset, 244 - inset); x.lineTo(60 + inset, 82); x.arc(128, 82, 68 - inset, Math.PI, 0); x.lineTo(196 - inset, 244 - inset); x.closePath(); };
    arch(0); fillOut(x, grad(x, 10, 244, '#e8b068', '#c0803e'), 7);
    const sky = (c) => {
        c.beginPath(); c.moveTo(72, 232); c.lineTo(72, 82); c.arc(128, 82, 56, Math.PI, 0); c.lineTo(184, 232); c.closePath();
        const g = c.createLinearGradient(0, 14, 0, 232);
        if (night) { g.addColorStop(0, '#5a40ff'); g.addColorStop(1, '#a86aff'); } else { g.addColorStop(0, '#6ac8ff'); g.addColorStop(1, '#d0f2ff'); }
        c.fillStyle = g; c.fill();
        c.save(); c.clip();
        if (night) {
            c.fillStyle = '#fff4c0'; c.beginPath(); c.arc(150, 70, 26, 0, Math.PI * 2); c.fill(); c.fillStyle = '#7a5aff'; c.beginPath(); c.arc(160, 62, 24, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#ffffff'; for (const [px, py, r] of [[96, 50, 3.2], [118, 106, 2.6], [172, 126, 3], [92, 150, 2.4], [128, 36, 2.8], [150, 176, 2.6], [104, 190, 3]]) { c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); }
            c.fillStyle = '#8a7aff'; c.beginPath(); c.moveTo(72, 232); c.quadraticCurveTo(110, 190, 150, 206); c.quadraticCurveTo(170, 212, 184, 196); c.lineTo(184, 232); c.closePath(); c.fill();
        } else {
            // a sun with rays, two clouds, rolling green hills
            c.strokeStyle = '#fff6a0'; c.lineWidth = 5; c.lineCap = 'round'; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; c.beginPath(); c.moveTo(150 + Math.cos(a) * 24, 64 + Math.sin(a) * 24); c.lineTo(150 + Math.cos(a) * 34, 64 + Math.sin(a) * 34); c.stroke(); }
            c.fillStyle = '#fff6a0'; c.beginPath(); c.arc(150, 64, 20, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#ffffff'; for (const [cx, cy, s] of [[96, 118, 1], [150, 164, 0.8]]) for (const [dx, dy, r] of [[-14, 4, 11], [0, -4, 15], [15, 3, 12], [28, 8, 8]]) { c.beginPath(); c.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2); c.fill(); }
            c.fillStyle = '#a0ff80'; c.beginPath(); c.moveTo(72, 232); c.lineTo(72, 206); c.quadraticCurveTo(110, 184, 140, 204); c.quadraticCurveTo(164, 216, 184, 198); c.lineTo(184, 232); c.closePath(); c.fill();
            c.fillStyle = '#70f0a0'; c.beginPath(); c.moveTo(72, 232); c.lineTo(72, 220); c.quadraticCurveTo(120, 206, 184, 224); c.lineTo(184, 232); c.closePath(); c.fill();
        }
        c.restore();
    };
    G((c) => sky(c));
    // the bars (a cross) and the frame's inner edge
    x.save(); arch(12); x.clip(); x.strokeStyle = '#d89a52'; x.lineWidth = 7; for (const px of [128]) { x.beginPath(); x.moveTo(px, 14); x.lineTo(px, 244); x.stroke(); } for (const py of [96, 168]) { x.beginPath(); x.moveTo(60, py); x.lineTo(196, py); x.stroke(); } x.restore();
    arch(12); x.lineWidth = 4; x.strokeStyle = OUTL; x.stroke();
    rr(x, 50, 236, 156, 14, 5); fillOut(x, '#e8b068', 5);
}
function drawWindow(x, G) { windowArt(x, G, false); }
function drawNightWin(x, G) { windowArt(x, G, true); }
function drawCloud(x) {
    // a puffy smiling cloud sticker with blushing cheeks
    x.beginPath();
    x.moveTo(40, 190); x.bezierCurveTo(8, 190, 6, 138, 44, 136); x.bezierCurveTo(40, 94, 96, 74, 120, 104); x.bezierCurveTo(140, 62, 206, 78, 202, 132); x.bezierCurveTo(250, 130, 254, 190, 214, 190); x.closePath();
    fillOut(x, grad(x, 74, 190, '#ffffff', '#e2e8ff'), 7);
    shine(x, 78, 118, 14, 7, -0.7, 0.8);
    face(x, 126, 142, 56, true);
}
function drawTaiyaki(x) {
    // a taiyaki (a fish-shaped waffle) on a little hanging board: golden, scale lines, a happy face, a bean-paste smile
    x.strokeStyle = OUTL; x.lineWidth = 7; x.lineCap = 'round'; for (const px of [70, 186]) { x.beginPath(); x.moveTo(px, 18); x.lineTo(px, 56); x.stroke(); }
    x.strokeStyle = '#d8d0e0'; x.lineWidth = 3; for (const px of [70, 186]) { x.beginPath(); x.moveTo(px, 18); x.lineTo(px, 56); x.stroke(); }
    rr(x, 24, 52, 208, 176, 22); fillOut(x, grad(x, 52, 228, '#ffd8e8', '#ffc0d8'), 7);
    x.save(); x.translate(128, 140); x.rotate(-0.12);
    x.beginPath(); x.moveTo(-76, 6); x.bezierCurveTo(-60, -50, 20, -64, 52, -26); x.lineTo(92, -54); x.bezierCurveTo(100, -22, 100, 22, 92, 52); x.lineTo(52, 28); x.bezierCurveTo(20, 66, -60, 60, -76, 6); x.closePath();
    fillOut(x, rgrad(x, -20, -20, 6, 100, '#ffd08a', '#e09a44'), 6);
    x.strokeStyle = 'rgba(160,90,30,0.55)'; x.lineWidth = 3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { x.beginPath(); x.arc(-10 + i * 26 + (j % 2) * 13, -6 + j * 18, 11, 0.1 * Math.PI, 0.9 * Math.PI); x.stroke(); }
    x.fillStyle = OUTL; circle(x, -52, -8, 5.4); x.fill(); shine(x, -54, -10, 2.2, 2.2, 0, 0.9);
    x.beginPath(); x.arc(-62, 16, 12, 0.1 * Math.PI, 0.8 * Math.PI); x.lineWidth = 3.4; x.strokeStyle = OUTL; x.stroke();
    x.fillStyle = 'rgba(255,120,150,0.5)'; ellipse(x, -48, 14, 9, 5); x.fill();
    x.restore();
    x.fillStyle = '#ff6a98'; heart(x, 204, 78, 9); x.fill();
}
function drawSteam(x) {
    // three curling steam trails over a little cup, white and pale pink, with sparkles
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const [px, col, w, o] of [[84, '#ffd0e4', 18, 20], [128, '#ffffff', 22, 0], [172, '#cfe8ff', 18, 30]]) {
        x.strokeStyle = OUTL; x.lineWidth = w + 7; x.beginPath(); x.moveTo(px, 176); x.bezierCurveTo(px - 40, 150 - o, px + 40, 118 - o, px, 96 - o); x.bezierCurveTo(px - 28, 76 - o, px + 24, 56 - o, px + 2, 30 - o * 0.4); x.stroke();
        x.strokeStyle = col; x.lineWidth = w; x.stroke();
    }
    x.fillStyle = '#ffffff'; sparkle(x, 52, 60, 10); x.fill(); sparkle(x, 206, 82, 8); x.fill(); sparkle(x, 66, 128, 6); x.fill();
    // the cup it rises from
    x.beginPath(); x.moveTo(62, 184); x.lineTo(194, 184); x.bezierCurveTo(194, 224, 160, 240, 128, 240); x.bezierCurveTo(96, 240, 62, 224, 62, 184); x.closePath(); fillOut(x, grad(x, 184, 240, '#fff0e0', '#f4cfd8'), 6);
    x.beginPath(); x.arc(196, 202, 18, -Math.PI / 2, Math.PI / 2); x.lineWidth = 11; x.strokeStyle = OUTL; x.stroke(); x.lineWidth = 5; x.strokeStyle = '#fff0e0'; x.stroke();
    ellipse(x, 128, 184, 66, 8); fillOut(x, '#d8a070', 4); x.fillStyle = '#ff8ab4'; heart(x, 128, 214, 10); x.fill();
}
function drawStraws(x) {
    // a bundle of candy-striped straws standing in a tin, tied with a bow
    const straw = (cx, ang, col, h) => {
        x.save(); x.translate(cx, 214); x.rotate(ang);
        x.lineCap = 'round'; x.strokeStyle = OUTL; x.lineWidth = 24; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h); x.stroke();
        x.strokeStyle = '#ffffff'; x.lineWidth = 16; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h); x.stroke();
        x.strokeStyle = col; x.lineWidth = 16; x.setLineDash([14, 24]); x.lineDashOffset = -4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h); x.stroke(); x.setLineDash([]);
        x.restore();
    };
    straw(86, -0.2, '#ff7aa8', 160); straw(170, 0.2, '#6ad0f0', 168); straw(112, -0.07, '#ffb84a', 190); straw(146, 0.08, '#7ae0a0', 184); straw(128, 0.0, '#ff7aa8', 204);
    x.beginPath(); x.moveTo(70, 160); x.lineTo(186, 160); x.lineTo(176, 232); x.lineTo(80, 232); x.closePath(); fillOut(x, grad(x, 160, 232, '#ffd8e8', '#f0a8c8'), 6);
    for (const px of [100, 128, 156]) { x.fillStyle = 'rgba(255,255,255,0.6)'; circle(x, px, 196, 8); x.fill(); }
    rr(x, 66, 152, 124, 16, 6); fillOut(x, '#fff0e0', 5);
    x.fillStyle = '#ff6a98'; for (const s of [-1, 1]) { x.save(); x.translate(128 + s * 26, 166); x.rotate(s * 0.4); ellipse(x, 0, 0, 24, 13); fillOut(x, '#ff6a98', 4); x.restore(); } circle(x, 128, 166, 9); fillOut(x, '#ff90b8', 4);
}
function drawCat(x) {
    // a lucky cat clock: a white maneki-neko with a raised paw, a red bib and a gold bell, a little clock on its belly
    x.beginPath(); x.moveTo(60, 232); x.bezierCurveTo(46, 170, 66, 138, 128, 134); x.bezierCurveTo(190, 138, 210, 170, 196, 232); x.closePath(); fillOut(x, '#ffffff', 6);
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 28, 70); x.lineTo(128 + s * 64, 26); x.lineTo(128 + s * 74, 80); x.closePath(); fillOut(x, '#f6efe8', 5); x.beginPath(); x.moveTo(128 + s * 40, 72); x.lineTo(128 + s * 62, 44); x.lineTo(128 + s * 66, 76); x.closePath(); x.fillStyle = '#ffb0c8'; x.fill(); }
    ellipse(x, 128, 100, 70, 58); fillOut(x, rgrad(x, 108, 80, 6, 90, '#ffffff', '#efe4dc'), 6);
    // the raised paw (ours left), waving
    x.save(); x.translate(60, 150); x.rotate(-0.25); rr(x, -18, -70, 36, 80, 18); fillOut(x, '#f6efe8', 5); x.fillStyle = '#ffb0c8'; circle(x, 0, -40, 8); x.fill(); x.restore();
    x.fillStyle = OUTL; for (const s of [-1, 1]) { ellipse(x, 128 + s * 26, 98, 5, 7); x.fill(); }
    x.fillStyle = '#ffb0c8'; ellipse(x, 128, 112, 7, 5); x.fill(); x.lineWidth = 3.4; x.strokeStyle = OUTL; x.lineCap = 'round'; x.beginPath(); x.arc(121, 114, 7, 0.2 * Math.PI, 0.9 * Math.PI); x.stroke(); x.beginPath(); x.arc(135, 114, 7, 0.1 * Math.PI, 0.8 * Math.PI); x.stroke();
    x.lineWidth = 2.6; for (const s of [-1, 1]) for (const dy of [-3, 6]) { x.beginPath(); x.moveTo(128 + s * 44, 112 + dy); x.lineTo(128 + s * 76, 108 + dy * 1.6); x.stroke(); }
    x.fillStyle = 'rgba(255,120,150,0.5)'; for (const s of [-1, 1]) { ellipse(x, 128 + s * 46, 118, 10, 6); x.fill(); }
    // the bib, the bell, the clock
    x.beginPath(); x.moveTo(78, 152); x.quadraticCurveTo(128, 178, 178, 152); x.lineTo(172, 166); x.quadraticCurveTo(128, 190, 84, 166); x.closePath(); fillOut(x, '#ff5a6a', 5);
    circle(x, 128, 176, 12); fillOut(x, '#ffd23a', 4);
    circle(x, 128, 210, 25); fillOut(x, '#fff8ee', 5);
    x.lineCap = 'round'; x.strokeStyle = OUTL; x.lineWidth = 3.4; x.beginPath(); x.moveTo(128, 210); x.lineTo(128, 194); x.moveTo(128, 210); x.lineTo(139, 214); x.stroke();
    x.fillStyle = '#ff5a6a'; for (const a of [0, 3, 6, 9]) { const an = a / 12 * Math.PI * 2; circle(x, 128 + Math.sin(an) * 19, 210 - Math.cos(an) * 19, 2.2); x.fill(); }
}
function drawLantern(x, G) {
    // a round paper lantern hung from a cord: glowing pink paper with ribs, gold caps and a yellow tassel
    x.lineCap = 'round'; x.strokeStyle = OUTL; x.lineWidth = 6; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 52); x.stroke();
    rr(x, 100, 48, 56, 16, 5); fillOut(x, '#f0c050', 5);
    G((c) => { c.beginPath(); c.ellipse(128, 130, 62, 66, 0, 0, Math.PI * 2); c.fillStyle = (() => { const g = c.createRadialGradient(128, 124, 6, 128, 130, 68); g.addColorStop(0, '#fff2f8'); g.addColorStop(0.55, '#ff9ac8'); g.addColorStop(1, '#ff5aa8'); return g; })(); c.fill(); });
    x.strokeStyle = 'rgba(190,60,120,0.7)'; x.lineWidth = 3.4; for (const k of [0.34, 0.68]) { x.beginPath(); x.ellipse(128, 130, 62 * k, 66, 0, 0, Math.PI * 2); x.stroke(); } x.beginPath(); x.moveTo(128, 64); x.lineTo(128, 196); x.stroke();
    ellipse(x, 128, 130, 62, 66); x.lineWidth = 5; x.strokeStyle = OUTL; x.stroke();
    rr(x, 100, 190, 56, 16, 5); fillOut(x, '#f0c050', 5);
    x.strokeStyle = OUTL; x.lineWidth = 11; x.beginPath(); x.moveTo(128, 206); x.lineTo(128, 232); x.stroke(); x.strokeStyle = '#ffd860'; x.lineWidth = 6; x.stroke();
    for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(128, 232); x.lineTo(128 + i * 6, 254); x.lineWidth = 4; x.strokeStyle = OUTL; x.stroke(); x.lineWidth = 2; x.strokeStyle = '#ffd860'; x.stroke(); }
}
function drawStar(x, G) {
    // neon on the bare wall: a crescent moon, a big star and a little one; the tubes glow
    x.lineCap = 'round'; x.lineJoin = 'round';
    const tube = (col, w, path) => { G((c) => { c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = w; path(c); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = w * 0.32; path(c); c.stroke(); c.restore(); }); };
    // (a crescent: the outer circle's long way round the left, back along the inner one)
    tube('#7af0ff', 11, (c) => { c.beginPath(); c.moveTo(106.2, 58.1); c.arc(100, 128, 70, -1.482, 0.443, true); c.arc(128, 112, 58, 0.916, 4.328, false); c.closePath(); });
    tube('#ff8ad0', 9, (c) => { star(c, 176, 76, 34, 15, 5, -Math.PI / 2 + 0.2); });
    tube('#ffe27a', 7, (c) => { star(c, 196, 170, 18, 8, 5); });
    G((c) => { c.fillStyle = '#ffffff'; for (const [px, py, s] of [[44, 54, 9], [150, 206, 8], [220, 118, 7]]) { c.beginPath(); c.moveTo(px, py - s); c.quadraticCurveTo(px, py, px + s, py); c.quadraticCurveTo(px, py, px, py + s); c.quadraticCurveTo(px, py, px - s, py); c.quadraticCurveTo(px, py, px, py - s); c.fill(); } });
}
function drawLeaf(x) {
    // a bunch of big tropical leaves (monstera and palm) rising out of the bottom of the cell
    x.lineCap = 'round'; x.lineJoin = 'round';
    const leaf = (ang, len, wd, c1, c2, holes) => {
        x.save(); x.translate(128, 246); x.rotate(ang);
        x.strokeStyle = OUTL; x.lineWidth = 10; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.5); x.stroke(); x.strokeStyle = '#3e8a44'; x.lineWidth = 5; x.stroke();
        x.beginPath(); x.moveTo(0, -len * 0.3); x.bezierCurveTo(wd, -len * 0.35, wd * 1.1, -len * 0.85, 0, -len); x.bezierCurveTo(-wd * 1.1, -len * 0.85, -wd, -len * 0.35, 0, -len * 0.3); x.closePath();
        fillOut(x, grad(x, -len, -len * 0.3, c1, c2), 5);
        x.strokeStyle = 'rgba(30,90,50,0.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -len * 0.3); x.lineTo(0, -len * 0.96); x.stroke();
        for (let i = 0; i < 5; i++) { const y = -len * (0.42 + i * 0.1); x.beginPath(); x.moveTo(0, y); x.lineTo(wd * 0.7 * (1 - i * 0.12), y - len * 0.1); x.moveTo(0, y); x.lineTo(-wd * 0.7 * (1 - i * 0.12), y - len * 0.1); x.stroke(); }
        if (holes) { x.fillStyle = 'rgba(255,255,255,0)'; x.globalCompositeOperation = 'destination-out'; for (const [hx, hy] of [[wd * 0.45, -len * 0.55], [-wd * 0.45, -len * 0.6], [wd * 0.4, -len * 0.75], [-wd * 0.4, -len * 0.8]]) { ellipse(x, hx, hy, 7, 11, 0.5); x.fill(); } x.globalCompositeOperation = 'source-over'; }
        x.restore();
    };
    leaf(-0.62, 168, 44, '#78d870', '#34a050', false); leaf(0.66, 176, 46, '#70d070', '#2e9a4c', false); leaf(-0.22, 214, 56, '#86e07a', '#38a850', true); leaf(0.24, 204, 52, '#7cd874', '#34a04c', true); leaf(0.0, 232, 40, '#94e888', '#40b058', false);
}
const DRAW = [drawCup, drawMenu, drawFruit, drawJars, drawNeon, drawSakura, drawTeapot, drawBerry, drawOpen, drawLights, drawWindow, drawCloud, drawTaiyaki, drawSteam, drawStraws, drawCat, drawNightWin, drawLantern, drawStar, drawLeaf];

let atlas = null;
// the atlas, drawn once for the page (a rebuilt world shares it)
export function decorAtlas() {
    if (atlas) return atlas;
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const mk = document.createElement('canvas'); mk.width = AW; mk.height = AH;
    const x = cv.getContext('2d'), mx = mk.getContext('2d');
    DRAW.forEach((fn, i) => {
        const ox = (i % COLS) * C, oy = Math.floor(i / COLS) * C;
        for (const g of [x, mx]) { g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, C, C); g.clip(); g.lineJoin = 'round'; g.lineCap = 'round'; }
        // (glow: the same strokes on the picture and on the mask)
        const G = (f) => { f(x); f(mx); };
        fn(x, G);
        x.restore(); mx.restore();
    });
    finish(x, mx);
    atlas = texFrom(cv);
    atlas.anisotropy = 4; atlas.generateMipmaps = true; atlas.minFilter = T.LinearMipmapLinearFilter; atlas.magFilter = T.LinearFilter;
    return atlas;
}
// every glowing pixel (the mask) brought up to full brightness; every other pixel dimmed to 0.72 at most (the shader lights those and
// calls anything brighter than 0.9 a glow)
function finish(x, mx) {
    const img = x.getImageData(0, 0, AW, AH), d = img.data, m = mx.getImageData(0, 0, AW, AH).data, n = AW * AH;
    for (let i = 0; i < n; i++) {
        const o = i * 4;
        if (d[o + 3] < 8) continue;
        if (m[o + 3] > 110) {
            const mxv = Math.max(d[o], d[o + 1], d[o + 2]) || 1, k = 255 / mxv;
            d[o] = Math.min(255, d[o] * k); d[o + 1] = Math.min(255, d[o + 1] * k); d[o + 2] = Math.min(255, d[o + 2] * k);
        } else { d[o] *= 0.72; d[o + 1] *= 0.72; d[o + 2] *= 0.72; }
    }
    x.putImageData(img, 0, 0);
}

// ----- the material: cut out; what doesn't glow lit by the halls' baked light (tinted by the quad's colour), the bright pixels kept at
// full strength (the glow); a quad flagged 1 twinkles -----
let mat = null;
export function decorMaterial() {
    if (mat) return mat;
    mat = new T.MeshBasicMaterial({ map: decorAtlas(), vertexColors: true, alphaTest: 0.45 });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        Object.assign(sh.uniforms, lightU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vFl; varying vec3 vWp;' + LF_VERT_LIT_PARS)
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFl = aGlow; vWp = position;')
            .replace('#include <fog_vertex>', LF_VERT_LIT('normal') + '\n#include <fog_vertex>');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNow; varying float vFl; varying vec3 vWp;' + LF_FRAG_LIT)
            .replace('#include <color_fragment>', `
float jl = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
float jem = smoothstep(0.78, 0.9, jl);
float jfl = vFl > 0.5 ? 0.9 + 0.1 * sin(uNow * 3.1 + vWp.x * 1.9 + vWp.z * 1.3) * sin(uNow * 1.7 + vWp.z * 0.7 + vWp.x * 0.4 + 1.0) : 1.0;
vec3 jL; float jA;
lfLight(jL, jA);
diffuseColor.rgb *= mix(vColor.rgb * (vec3(0.3) + jL * 1.05) * (0.55 + 0.45 * jA) * 1.55, vColor.rgb * jfl, jem);`);
    };
    mat.customProgramCacheKey = () => 'tpk-decor';
    return mat;
}

// ----- hanging them -----
// A set of decor for one world: Kits (a stage's each, so each is culled with its stage), all drawn in one batch
export class Decor {
    // o: { low (fewer of them), tint (a colour that warms them to the world), flavor ('hazard' | 'cryo' | 'biolab' | 'void': which it likes) }
    constructor(o) {
        o = o || {};
        this.low = !!o.low; this.kits = []; this.tint = new T.Color(o.tint ?? 0xffffff);
        this.flavor = o.flavor || 'hazard'; this.night = this.flavor === 'void';
        this.weights = DEF.map((d) => {
            if (!d.w) return 0;
            if (d.only === 'void' && !this.night) return 0;
            if (d.only === 'leafy' && this.flavor !== 'cryo' && this.flavor !== 'biolab') return 0;
            return d.w * ((FLAVOR[this.flavor] || {})[d.id] ?? 1);
        });
        this.wSum = this.weights.reduce((a, b) => a + b, 0);
        this.mesh = null;
        // lamps' halos [x, y, z, size] (none now), the light the glowing ones give [x, y, z, colour, radius, strength], shadows on the walls [x, y, z, hw, hh, nx, nz, strength]
        this.flames = []; this.glows = []; this.shadows = [];
    }
    // a Kit for a stretch of the world: drawn only within far studs of the camera
    kit(far) { const k = new Kit({ glow: true }); k.far = far || (this.low ? 220 : 320); this.kits.push(k); return k; }
    // the window of this world (the sunny one, or the starry one at night)
    get windowId() { return this.night ? 'nightwin' : 'window'; }
    // hang a decoration (cell id or index) on a wall: its middle at cx, cy, cz, its height h studs, facing the way (nx, nz) (a unit normal
    // in the floor plane), lifted off the wall by lift. o: { flip (mirrored), rot (turned in its plane, radians), c (its colour: the
    // tint when missing), w (width, studs, when not the art's own) }
    put(kit, cell, cx, cy, cz, h, nx, nz, o) {
        o = o || {};
        const i = typeof cell === 'number' ? cell : CELL[cell], d = DEF[i], [x0, y0, x1, y1] = d.crop;
        const w = o.w ?? h * (x1 - x0) / (y1 - y0), lift = o.lift ?? 0.22;
        const rx = nz, rz = -nx, ca = Math.cos(o.rot || 0), sa = Math.sin(o.rot || 0);
        // right and up, turned in the plane by rot
        const Rx = rx * ca, Ry = sa, Rz = rz * ca, Ux = -rx * sa, Uy = ca, Uz = -rz * sa;
        const px = cx + nx * lift, pz = cz + nz * lift, hw = w / 2, hh = h / 2;
        const pt = (u, v) => [px + Rx * u * hw + Ux * v * hh, cy + Ry * u * hw + Uy * v * hh, pz + Rz * u * hw + Uz * v * hh];
        // the glowing ones light the room round them in their own colour
        if (d.lit && !(this.low && i === CELL.lights)) this.glows.push([cx + nx * 1.4, cy, cz + nz * 1.4, d.lit[0], d.lit[1], d.lit[2]]);
        // (no contact shadow behind them: flat cheerful stickers on a bright wall; this.shadows stays for callers that read it)
        const cu = (px0) => (i % COLS * C + px0) / AW, cv = (py0) => 1 - (Math.floor(i / COLS) * C + py0) / AH;
        let u0 = cu(x0), u1 = cu(x1);
        if (o.flip) { const t = u0; u0 = u1; u1 = t; }
        kit.quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), o.c ?? this.tint, { uv: [u0, cv(y1), u1, cv(y0)], glow: d.twk || 0 });
    }
    // a random decoration for a wall (not the windows), by its weight in this world
    pick(R) { let v = R() * this.wSum; for (let i = 0; i < DEF.length; i++) { v -= this.weights[i]; if (v <= 0 && this.weights[i] > 0) return i; } return 0; }
    heightOf(i, R) { const [a, b] = DEF[i].h; return a + R() * (b - a); }
    widthOf(i, h) { const [x0, y0, x1, y1] = DEF[i].crop; return h * (x1 - x0) / (y1 - y0); }
    // A stretch of wall hung with them: rows at rowsY, each picked at random, set a little crooked, spaced along the wall with gaps. The
    // wall stands at pos (its face: an x, or a z with o.axis 'x'), looking the way nn (+1 / -1), a0 < a1 along it. avoid(a, w, y, h): true
    // where one may not hang (a doorway, a lamp, a window). Returns the count.
    wall(kit, R, pos, nn, a0, a1, rowsY, avoid, o) {
        o = o || {};
        const dens = this.low ? 0.55 : (o.dens ?? 0.8), gap = o.gap ?? 2.8, ax = o.axis === 'x';
        let n = 0;
        rowsY.forEach((ry, row) => {
            let a = a0 + 3 + R() * 5;
            while (a < a1 - 3) {
                const i = this.pick(R), h = this.heightOf(i, R) * (o.scale ?? 1), w = this.widthOf(i, h), ac = a + w / 2;
                if (ac + w / 2 > a1 - 1.5) break;
                const y = ry + (R() - 0.5) * 1.0 + (o.fy ? o.fy(ac) : 0), rot = DEF[i].id === 'lights' || DEF[i].id === 'lantern' ? 0 : (R() - 0.5) * 0.1, flip = R() < 0.5 && DEF[i].id !== 'open' && DEF[i].id !== 'menu' && DEF[i].id !== 'cat';
                // (this one's turn, unless it's a gap or something's in the way)
                if (R() < dens && !(avoid && avoid(ac, w, y, h))) {
                    if (ax) this.put(kit, i, ac, y, pos, h, 0, nn, { rot, flip }); else this.put(kit, i, pos, y, ac, h, nn, 0, { rot, flip });
                    n++;
                }
                a += w + gap + R() * 2.4 + row * 0.1;
            }
        });
        return n;
    }
    // every Kit of it as one batched draw
    build(parent) {
        this.mesh = batchKits(this.kits, decorMaterial(), false);
        // (drawn first: the walls behind them are never shaded)
        if (this.mesh) { this.mesh.castShadow = false; this.mesh.receiveShadow = false; this.mesh.renderOrder = -0.5; parent.add(this.mesh); }
        return this.mesh;
    }
    dispose() { if (this.mesh) { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); (this.mesh.isBatchedMesh ? this.mesh.dispose() : this.mesh.geometry.dispose()); this.mesh = null; } }
}
