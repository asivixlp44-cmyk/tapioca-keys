// Every floating sign of a scene in one draw: one texture, one mesh, each quad turned to face the camera in the vertex
// shader (a sign with bob: 1 floats up and down). A sign's words change only when they're written again.
import { T, texFrom, drawLines, linesHeight, renderer } from './engine.js';
import { CU } from './clock.js';

// the signs' lettering: chunky, outlined (in warm cocoa, not black), with a sheen; sweet colours
export const GOLD = ['#fff4a8', '#ffb81e'], LIME = ['#f0ffd0', '#4ad858'], RED = ['#ffb4a0', '#ff5a5a'], AQUA = ['#e0fcff', '#2ec8e0'], PINK = ['#ffe0f2', '#ff6ab8'];
export const big = (t, g, px, s, ic) => ({ t, c: g[1], g, s: s || '#4a2a3a', px, f: 'chunky', ic });

export class Signs {
    constructor(cols, CW, CH) { this.list = []; this.cols = cols || 4; this.CW = CW || 448; this.CH = CH || 152; }
    // far: how far off it can still be read (past that it's faded out, so signs in a row don't pile up on each other); near: how much
    // sooner than the usual it fades out as you come up to it (a sign you stand by isn't drawn over what's behind it)
    add(lines, worldW, pos, bob, far, near) { const s = { lines, worldW, pos: pos.clone(), bob: bob ? 1 : 0, far: far || 280, near: near || 0, on: true, i: this.list.length, h: 0 }; this.list.push(s); return s; }
    build(parent) {
        const n = this.list.length, { cols, CW, CH } = this;
        this.rows = Math.ceil(n / cols);
        this.c = document.createElement('canvas'); this.c.width = cols * CW; this.c.height = this.rows * CH;
        this.x = this.c.getContext('2d');
        this.tex = texFrom(this.c);
        const g = new T.BufferGeometry(), idx = [];
        this.pos = new Float32Array(n * 12); this.off = new Float32Array(n * 8); this.uv = new Float32Array(n * 8);
        const bob = new Float32Array(n * 4), farA = new Float32Array(n * 4), nearA = new Float32Array(n * 4);
        for (const s of this.list) {
            for (let k = 0; k < 4; k++) { this.pos.set([s.pos.x, s.pos.y, s.pos.z], s.i * 12 + k * 3); bob[s.i * 4 + k] = s.bob; farA[s.i * 4 + k] = s.far; nearA[s.i * 4 + k] = s.near; }
            const b = s.i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
            this.paint(s);
        }
        g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
        g.setAttribute('aOff', new T.BufferAttribute(this.off, 2));
        g.setAttribute('uv', new T.BufferAttribute(this.uv, 2));
        g.setAttribute('aBob', new T.BufferAttribute(bob, 1));
        g.setAttribute('aFar', new T.BufferAttribute(farA, 1));
        g.setAttribute('aNear', new T.BufferAttribute(nearA, 1));
        g.setIndex(idx);
        g.computeBoundingSphere();
        g.boundingSphere.radius += 14;
        const m = new T.ShaderMaterial({
            uniforms: { map: { value: this.tex }, uNow: CU.uNow },
            vertexShader: `attribute vec2 aOff; attribute float aBob; attribute float aFar; attribute float aNear; uniform float uNow; varying vec2 vUv; varying float vFade;
                void main() {
                    vUv = uv;
                    vec3 c = position; c.y += aBob * sin(uNow * 2.0 + position.z * 0.07) * 0.4;
                    vec4 mv = modelViewMatrix * vec4(c, 1.0);
                    float d = -mv.z;
                    vFade = smoothstep(14.0 + aNear + length(aOff), 20.0 + aNear + length(aOff) * 1.2, d) * (1.0 - smoothstep(aFar * 0.78, aFar, d));
                    mv.xy += aOff;
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vFade;
                void main() {
                    vec4 t = texture2D(map, vUv);
                    t.a *= vFade;
                    if (t.a < 0.02) discard;
                    gl_FragColor = t;
                    #include <colorspace_fragment>
                }`,
            transparent: true, depthWrite: false,
        });
        this.mesh = new T.Mesh(g, m);
        this.mesh.renderOrder = 2;
        this.mesh.frustumCulled = n < 3;
        parent.add(this.mesh);
    }
    // a sign's words into its cell, its quad sized to them
    paint(s) {
        // (drawn straight into its cell, scaled: no canvas of its own made and copied in for each sign)
        const W0 = Math.round(this.CW * 768 / 448), k = this.CW / W0, H0 = linesHeight(s.lines), h = Math.min(this.CH, Math.ceil(H0 * k));
        const cx = (s.i % this.cols) * this.CW, cy = Math.floor(s.i / this.cols) * this.CH, x = this.x;
        x.save();
        x.beginPath(); x.rect(cx, cy, this.CW, this.CH); x.clip();
        x.clearRect(cx, cy, this.CW, this.CH);
        x.translate(cx, cy); x.scale(k, k * Math.min(1, this.CH / (H0 * k)));
        drawLines(x, s.lines, W0);
        x.restore();
        s.h = h;
        const W2 = this.c.width, H2 = this.c.height, u0 = cx / W2, u1 = (cx + this.CW) / W2, v1 = 1 - cy / H2, v0 = 1 - (cy + h) / H2;
        this.uv.set([u0, v0, u1, v0, u1, v1, u0, v1], s.i * 8);
        this.quad(s);
    }
    quad(s) {
        const hw = s.on ? s.worldW / 2 : 0, hh = s.on ? s.worldW * s.h / this.CW / 2 : 0;
        this.off.set([-hw, -hh, hw, -hh, hw, hh, -hw, hh], s.i * 8);
    }
    // new words: only when they differ
    set(s, lines) {
        const key = JSON.stringify(lines);
        if (s.key === key) return;
        s.key = key; s.lines = lines;
        this.paint(s);
        if (!this.upCell(s)) this.tex.needsUpdate = true;
        this.dirty();
    }
    upCell(s) {
        const p = renderer.properties.get(this.tex);
        if (!p.__webglTexture || this.tex.version !== p.__version) return false;
        if (!this.cell) { this.cell = document.createElement('canvas'); this.cell.width = this.CW; this.cell.height = this.CH; this.cellX = this.cell.getContext('2d'); this.cellTex = new T.CanvasTexture(this.cell); this.cellPos = new T.Vector2(); }
        const cx = (s.i % this.cols) * this.CW, cy = Math.floor(s.i / this.cols) * this.CH;
        this.cellX.clearRect(0, 0, this.CW, this.CH);
        this.cellX.drawImage(this.c, cx, cy, this.CW, this.CH, 0, 0, this.CW, this.CH);
        // (the atlas is uploaded flipped: its rows count up from the canvas's bottom)
        this.cellPos.set(cx, this.c.height - cy - this.CH);
        try { renderer.copyTextureToTexture(this.cellTex, this.tex, null, this.cellPos); } catch (e) { return false; }
        return true;
    }
    show(s, on) { if (s.on === on) return; s.on = on; this.quad(s); this.dirty(); }
    dirty() { if (!this.mesh) return; const g = this.mesh.geometry; g.attributes.aOff.needsUpdate = true; g.attributes.uv.needsUpdate = true; }
    dispose() { if (!this.mesh) return; this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); if (this.cellTex) this.cellTex.dispose(); if (this.mesh.parent) this.mesh.parent.remove(this.mesh); }
}

// ----- a boba pearl on a canvas (this used to be a cartoon skull: the name stays, so every caller keeps working; never an emoji glyph: the
// first draw of one stalls the frame): a fat round tapioca pearl, dark brown with a painted shine, a smaller highlight, a rosy sparkle.
// cx, cy its middle, r its half width. o: { bone (its body colour), bone3 (its lower, deeper colour), eye (a glint colour, or none), dark,
// line (the outline), alpha }. When o.bone is a light colour (a pearl that's "off") it is drawn as a pale ghost of a pearl -----
export function drawSkull(x, cx, cy, r, o) {
    o = o || {};
    const body = o.bone || '#6a3e26', deep = o.bone3 || '#3a2014', line = o.line || '#2a140c';
    x.save();
    x.globalAlpha = o.alpha ?? 1;
    x.translate(cx, cy); x.scale(r, r);
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.beginPath(); x.arc(0, 0, 0.98, 0, Math.PI * 2);
    const g = x.createRadialGradient(-0.3, -0.34, 0.1, 0, 0, 1.0);
    g.addColorStop(0, o.bone2 || body); g.addColorStop(0.55, body); g.addColorStop(1, deep);
    x.fillStyle = g; x.fill();
    x.lineWidth = 0.12; x.strokeStyle = line; x.stroke();
    // the shine: a bright bean near the top left, a tiny dot beside it, a rosy sparkle low right
    x.save(); x.translate(-0.36, -0.4); x.rotate(-0.7); x.beginPath(); x.ellipse(0, 0, 0.3, 0.15, 0, 0, Math.PI * 2); x.fillStyle = o.eye || 'rgba(255,240,220,0.92)'; x.fill(); x.restore();
    x.beginPath(); x.arc(-0.05, -0.62, 0.07, 0, Math.PI * 2); x.fillStyle = o.eye || 'rgba(255,240,220,0.8)'; x.fill();
    x.beginPath(); x.arc(0.42, 0.42, 0.1, 0, Math.PI * 2); x.fillStyle = 'rgba(255,170,150,0.35)'; x.fill();
    x.restore();
}
