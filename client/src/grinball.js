// The giant tapioca pearls: dark brown boba pearls, each as big as a house, rolling down a hall at you
// and across it. A matte sphere with a painted dark-brown skin (mottled, marbled with lighter streaks, dusted with tiny
// sugar crystals that catch the light as bumps on a normal map), its poles on the x axis: a pearl rolls round x (or, turned, round z),
// so the specks and streaks come over the top and back down as it rolls. The shine is not a reflection: a soft painted highlight and a
// small hard one, fixed in the view (an unlit term in the shader, so they stay put as the pearl turns), and a faint sugar-glaze sheen
// along its edges.
import { T, texFrom, selfLit, renderer } from './engine.js';
import { nearFade } from './geo.js';
import { noiseFields, at } from './textures.js';

const rnd = (seed) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// the skin, pixel by pixel: dark brown, mottled, marbled with paler streaks and a few deep blotches; the same relief into the height sheet
function skin(g, h, W, H) {
    const f = noiseFields(), gi = g.createImageData(W, H), hi = h.createImageData(W, H), gd = gi.data, hd = hi.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = x / W, v = y / H, o = (y * W + x) * 4;
        // (the poles squeeze the sheet: the noise stretched along u there, not seen as pinching)
        const m = at(f.mid, u * 3, v * 2), l = at(f.low, u * 2 + 0.3, v * 2 + 0.1), fi = at(f.fine, u * 8, v * 5);
        // marbling: pale veins where a slow noise crosses its middle
        const vein = Math.max(0, 1 - Math.abs(at(f.mid, u * 4 + at(f.fine, u * 2, v * 2) * 0.2, v * 3 + 0.4) - 0.5) / 0.055);
        let r = 58 + (m - 0.5) * 18 + (fi - 0.5) * 6, gg = 32 + (m - 0.5) * 11 + (fi - 0.5) * 4, b = 19 + (m - 0.5) * 8 + (fi - 0.5) * 3;
        const pale = Math.max(0, l - 0.5) * 1.5 + vein * 0.55;
        r += pale * 22; gg += pale * 13; b += pale * 8;
        const deep = Math.max(0, 0.42 - l) * 1.6;
        r -= deep * 22; gg -= deep * 14; b -= deep * 9;
        gd[o] = r; gd[o + 1] = gg; gd[o + 2] = b; gd[o + 3] = 255;
        hd[o] = hd[o + 1] = hd[o + 2] = 128 + (m - 0.5) * 36 + (fi - 0.5) * 22 - vein * 18; hd[o + 3] = 255;
    }
    g.putImageData(gi, 0, 0); h.putImageData(hi, 0, 0);
}
// (painted once for each quality and kept: every world's pearls are the same pearl)
const painted = new Map();
function paint(low) {
    const had = painted.get(!!low);
    if (had) return had;
    const W = low ? 256 : 512, H = W / 2, S = W / 1024, r = rnd(7);
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d', { willReadFrequently: true })]; };
    const [cv, g] = mk(), [hv, h] = mk();
    skin(g, h, W, H);
    // sugar: tiny crystals dusted over the skin (a speck is an ellipse widened by 1 / sin(latitude): round on the ball), a few bigger flakes;
    // each one raised in the height sheet, so under the light it glints
    const speck = (u, v, rad, col, alpha, lift) => {
        const sin = Math.max(0.12, Math.sin(v * Math.PI)), rx = rad / sin, py = v * H;
        for (const dx of rx > W * 0.3 ? [0] : [0, -W, W]) {
            const px = u * W + dx;
            if (px + rx < 0 || px - rx > W) continue;
            g.fillStyle = col; g.globalAlpha = alpha; g.beginPath(); g.ellipse(px, py, rx, rad, 0, 0, 7); g.fill();
            h.fillStyle = '#fff'; h.globalAlpha = lift; h.beginPath(); h.ellipse(px, py, rx * 0.85, rad * 0.85, 0, 0, 7); h.fill();
        }
    };
    const n = low ? 100 : 240;
    for (let i = 0; i < n; i++) {
        // (uniform over the sphere's surface, not the sheet)
        const v = Math.acos(1 - 2 * r()) / Math.PI;
        speck(r(), v, (0.6 + r() * 0.8) * S * (low ? 1.5 : 1), r() < 0.2 ? '#d8b890' : '#c8a880', 0.15 + r() * 0.3, 0.3);
    }
    
    // a few darker pits where the starch pooled
    
    g.globalAlpha = 1; h.globalAlpha = 1;
    const map = texFrom(cv), normal = new T.CanvasTexture(normalFrom(h, W, H));
    normal.colorSpace = T.NoColorSpace;
    for (const t of [map, normal]) t.anisotropy = low ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    painted.set(!!low, { map, normal });
    return { map, normal };
}
// a tangent-space normal map from the height sheet (wrapping round u)
function normalFrom(h, W, H) {
    const src = h.getImageData(0, 0, W, H).data, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), img = x.createImageData(W, H), d = img.data;
    const at2 = (px, py) => src[(((py < 0 ? 0 : py >= H ? H - 1 : py) * W + ((px + W) % W)) * 4)];
    const k = 2.8 / 255;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const dx = (at2(px + 1, py) - at2(px - 1, py)) * k, dy = (at2(px, py + 1) - at2(px, py - 1)) * k;
        const l = Math.hypot(dx, dy, 1), o = (py * W + px) * 4;
        d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return cv;
}

// the pearl's mesh geometry (radius R: the poles on x, the equator in the yz plane)
export function grinballGeo(R, low) {
    return new T.SphereGeometry(R, low ? 24 : 48, low ? 14 : 28).rotateZ(Math.PI / 2);
}
export function grinballMaterial(low) {
    const { map, normal } = paint(low);
    const m = new T.MeshLambertMaterial({ map, ...(low ? {} : { normalMap: normal, normalScale: new T.Vector2(1.0, 1.0) }) });
    // (rounder: darker towards its edges; the painted shine, fixed in the view)
    m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
    vec3 gv = normalize(vViewPosition), gn = normalize(vNormal);
    float nv = clamp(dot(gn, gv), 0.0, 1.0);
    diffuseColor.rgb *= 0.62 + 0.42 * sqrt(nv);
    // the shine: a broad soft one and a small hard one high on its left (in view space: they don't turn with the pearl), the sugar glaze
    // sheening along its lit edge
    vec3 L1 = normalize(vec3(-0.42, 0.62, 0.66));
    float soft = pow(max(0.0, dot(normal, L1)), 9.0), hard = pow(max(0.0, dot(normal, normalize(vec3(-0.46, 0.66, 0.6)))), 46.0);
    float glaze = pow(1.0 - nv, 2.6) * smoothstep(-0.2, 0.6, dot(normal, vec3(-0.3, 0.9, 0.2)));
    totalEmissiveRadiance += vec3(1.0, 0.96, 0.92) * (soft * 0.42 + hard * 1.3) + vec3(0.95, 0.55, 0.25) * glaze * 0.4 + diffuseColor.rgb * 0.1;
}`);
    };
    m.customProgramCacheKey = () => 'tpk-grinball-pearl' + (low ? '-l' : '');
    selfLit(m);
    // (dissolving in a fine checker when it's right on top of you: you see through it as it comes)
    nearFade(m, 'tpk-grinball' + (low ? '-l' : ''), 5, 11);
    m.userData.textures = [map, normal];
    return m;
}
