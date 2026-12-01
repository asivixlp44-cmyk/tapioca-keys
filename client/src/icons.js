// The HUD's icons, drawn: chunky cute-café art (SVG with soft gradients, a deep cocoa-plum outline and a white shine), made once at load and
// set as CSS classes (.ic-spin, .ic-rebirth...). The menus never show an emoji for what is on screen all the time. Every ITEM in Pip's
// Topping Shop has its picture made here too (palSvg draws it by its shape: pearl, cube, straw, cup, jelly, berry, mango, pop, tart,
// macaron, donut, cookie, mochi, dango, fish, onigiri, lolly, cupcake, cone, candy, teapot, cat, fortune, flower, cloud, rainbow,
// moon, star, crown, galaxy). The upgrades have theirs too (.ic-soles, .ic-feet, .ic-scholar, .ic-spring, .ic-reach, .ic-luck, .ic-den).
const O = '#2a1226';
const FACE = '#3a2230';
const f = (n) => +n.toFixed(1);
const svg = (body, defs) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
const stops = (s) => s.map((c, i) => `<stop offset='${f(i / (s.length - 1))}' stop-color='${c}'/>`).join('');
const grad = (id, s, x2, y2) => `<linearGradient id='${id}' x1='0' y1='0' x2='${x2 ?? 0}' y2='${y2 ?? 1}'>${stops(s)}</linearGradient>`;
const radial = (id, s, cx, cy, r) => `<radialGradient id='${id}' cx='${cx ?? 0.5}' cy='${cy ?? 0.5}' r='${r ?? 0.5}'>${stops(s)}</radialGradient>`;
const shine = (cx, cy, rx, ry, rot, o) => `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}' fill='#fff' opacity='${o || 0.55}'${rot ? ` transform='rotate(${rot} ${cx} ${cy})'` : ''}/>`;
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
// a colour (0xRRGGBB) toward white (t > 0) or black (t < 0); how light one is (0..1)
const tint = (c, t) => { const k = Math.abs(t), w = t > 0 ? 255 : 0, ch = (s) => Math.round(((c >> s) & 255) * (1 - k) + w * k); return hex((ch(16) << 16) | (ch(8) << 8) | ch(0)); };
const lum = (c) => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
const uri = (s) => 'data:image/svg+xml,' + encodeURIComponent(s.replace(/\s*\n\s*/g, ''));
const pt = (cx, cy, r, a) => f(cx + r * Math.cos(a)) + ' ' + f(cy + r * Math.sin(a));
// a star with n points (radii R, r)
const star = (cx, cy, R, r, n) => { let d = ''; for (let i = 0; i < (n || 5) * 2; i++) d += (i ? 'L' : 'M') + pt(cx, cy, i % 2 ? r : R, -Math.PI / 2 + i * Math.PI / (n || 5)); return d + 'Z'; };
const sparkle = (x, y, s, c) => `<path d='M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z' fill='${c || '#fff'}' stroke='${O}' stroke-width='1.3' stroke-linejoin='round'/>`;
// a thick outlined stroke along a path (a cord, a leg)
const band = (d, w, c) => `<g fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='${d}' stroke='${O}' stroke-width='${w + 3.2}'/><path d='${d}' stroke='${c}' stroke-width='${w}'/></g>`;
const ink = (w) => `stroke='${O}' stroke-width='${w}' stroke-linejoin='round'`;
const GOLD = grad('y', ['#fff6c0', '#ffd24a', '#e8962a']);
const M = `transform='matrix(-1 0 0 1 64 0)'`;
// a kawaii face centred at (cx, cy): dark eyes with a glint, blushing cheeks and a smile (closed: happy ^ ^ eyes; white: white eyes for a dark body)
const kface = (cx, cy, s, o) => {
    s = s || 1; o = o || {};
    const g = 7 * s, ey = cy;
    let e = '';
    for (const sx of [-1, 1]) {
        const x = cx + sx * g;
        if (o.closed) e += `<path d='M${f(x - 2.8 * s)} ${f(ey + 0.8 * s)}Q${f(x)} ${f(ey - 2.8 * s)} ${f(x + 2.8 * s)} ${f(ey + 0.8 * s)}' fill='none' stroke='${FACE}' stroke-width='${f(1.8 * s)}' stroke-linecap='round'/>`;
        else if (o.white) e += `<ellipse cx='${f(x)}' cy='${f(ey)}' rx='${f(3.6 * s)}' ry='${f(4.2 * s)}' fill='#fff'/><ellipse cx='${f(x + 0.4 * s)}' cy='${f(ey + 0.6 * s)}' rx='${f(2 * s)}' ry='${f(2.7 * s)}' fill='${FACE}'/><circle cx='${f(x + 1.1 * s)}' cy='${f(ey - 0.5 * s)}' r='${f(0.85 * s)}' fill='#fff'/>`;
        else e += `<ellipse cx='${f(x)}' cy='${f(ey)}' rx='${f(2.2 * s)}' ry='${f(3 * s)}' fill='${FACE}'/><circle cx='${f(x - 0.7 * s)}' cy='${f(ey - 1.1 * s)}' r='${f(0.9 * s)}' fill='#fff'/>`;
        e += `<ellipse cx='${f(cx + sx * (g + 4.6 * s))}' cy='${f(ey + 4.6 * s)}' rx='${f(3 * s)}' ry='${f(1.8 * s)}' fill='#ff7a98' opacity='.78'/>`;
    }
    e += `<path d='M${f(cx - 2.8 * s)} ${f(ey + 4 * s)}Q${f(cx)} ${f(ey + 7 * s)} ${f(cx + 2.8 * s)} ${f(ey + 4 * s)}' fill='none' stroke='${o.mouth || FACE}' stroke-width='${f(1.7 * s)}' stroke-linecap='round'/>`;
    return e;
};

// =====================================================================================
// The items (Pip's Topping Shop): one picture per shape, in the item's own colours (c1 main, c2 trim, glow what shines on it)
// =====================================================================================
// (kept: other code may still read it)
const BIRD = /\b(owl|owlet|raven|crow|penguin|griffin|gryphon|phoenix|hawk|eagle|falcon|parrot|duck|duckling|chick|swan)s?\b/i;
export function palLook(a) {
    const beak = BIRD.test((a && a.name) || '');
    return { beak, wing: beak || !!(a.spike && a.tail && a.horn), crown: (a.tier | 0) >= 4 || /crown/i.test(a.name || ''), hornB: a.horn === 2 && !!(a.spike || a.ear === 2), ant: !!a.ant };
}
const ITEM = {
    // a tapioca pearl: a fat, glossy ball with a sleepy-happy face (the Golden Pearl too, with a sparkle)
    pearl: (k) => `<ellipse cx='32' cy='35' rx='24' ry='22.5' fill='url(#sp)' ${ink(3.5)}/>
        ${shine(22.5, 23.5, 6.8, 3.4, -38, 0.85)}<circle cx='31.5' cy='18.6' r='1.7' fill='#fff' opacity='.85'/>
        ${kface(32, 35.5, 1.05, { white: true, mouth: k.lum > 0.55 ? FACE : '#ffd0c0' })}${k.lum > 0.55 ? sparkle(54, 11, 5.5, '#fff') + sparkle(10, 14, 3.4, '#fffbe0') : ''}`,
    // an ice cube: a rounded cube seen from a corner, glints and little bubbles
    cube: (k) => `<path d='M32 7L56 19L32 31L8 19Z' fill='${tint(k.c1, 0.62)}' ${ink(3.4)}/>
        <path d='M8 19L32 31V57L8 45Z' fill='url(#g1)' ${ink(3.4)}/><path d='M56 19L32 31V57L56 45Z' fill='${tint(k.c2, 0.28)}' ${ink(3.4)}/>
        <path d='M19 18L30 12' stroke='#fff' stroke-width='2.6' stroke-linecap='round' opacity='.9'/><path d='M13 27L13 38' stroke='#fff' stroke-width='2.6' stroke-linecap='round' opacity='.75'/>
        <circle cx='21' cy='42' r='2.4' fill='#fff' opacity='.75' stroke='${k.C2}' stroke-width='1'/><circle cx='17' cy='34' r='1.6' fill='#fff' opacity='.75'/><circle cx='47' cy='42' r='2' fill='#fff' opacity='.55'/>
        ${sparkle(54, 8, 4.6, '#fff')}`,
    // a paper straw: white with twisting stripes, a bow
    straw: (k) => {
        let bands = '';
        for (let i = 0; i < 6; i++) { const y = 1 + i * 12; bands += `<path d='M20 ${y + 10}L44 ${y}L44 ${y + 7}L20 ${y + 17}Z' fill='${k.C1}'/>`; }
        return `<defs><clipPath id='sc'><rect x='23.5' y='3' width='17' height='58' rx='6'/></clipPath></defs>
        <g transform='rotate(30 32 32)'><rect x='23.5' y='3' width='17' height='58' rx='6' fill='#fff'/><g clip-path='url(#sc)'>${bands}</g>
        <rect x='23.5' y='3' width='17' height='58' rx='6' fill='none' ${ink(3.4)}/><ellipse cx='32' cy='7.4' rx='7.4' ry='3' fill='${tint(k.c1, -0.35)}' ${ink(2.4)}/>
        <path d='M27 6V50' stroke='#fff' stroke-width='2' stroke-linecap='round' opacity='.7'/>
        <path d='M32 49L19 42V56Z' fill='${k.C1}' ${ink(2.6)}/><path d='M32 49L45 42V56Z' fill='${k.C1}' ${ink(2.6)}/><circle cx='32' cy='49' r='3.4' fill='${tint(k.c1, -0.12)}' ${ink(2.2)}/></g>${sparkle(52, 52, 4.4, '#fff')}`;
    },
    // a boba cup: a dome lid, a striped straw, pearls at the bottom and a little face
    cup: (k) => `${band('M35 20L41 4', 5.2, '#ff7a9a')}<path d='M36.5 14.6L38.2 9.4' stroke='#fff' stroke-width='5.4' stroke-linecap='butt'/>
        <path d='M13 28C13 12 51 12 51 28Z' fill='url(#gl)' ${ink(3.2)}/><rect x='9.5' y='26' width='45' height='7' rx='3.5' fill='${tint(k.c1, 0.5)}' ${ink(3)}/>
        <path d='M13 33H51L46.5 57Q46 61 42 61H22Q18 61 17.5 57Z' fill='url(#g1)' ${ink(3.5)}/>
        ${[[22, 55.5], [29.5, 57.4], [37, 57.4], [44, 55.5], [25, 49.5], [32.5, 51.4], [40, 49.5]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='3.3' fill='${k.C2}' ${ink(1.3)}/><circle cx='${x - 0.9}' cy='${y - 1}' r='.9' fill='#fff' opacity='.8'/>`).join('')}
        ${kface(32, 41, 0.78)}<path d='M19 38L21 50' stroke='#fff' stroke-width='2.4' stroke-linecap='round' opacity='.6'/>`,
    // a lychee jelly: a soft cube with a face, a gumdrop on top
    jelly: (k) => `<path d='M9 44C9 29 18 22 27 21C29.5 21 30 17 32 17C34 17 34.5 21 37 21C46 22 55 29 55 44V50C55 56 50 59 44 59H20C14 59 9 56 9 50Z' fill='url(#g1)' ${ink(3.5)}/>
        <path d='M12 52Q32 58 52 52' fill='none' stroke='${k.C2}' stroke-width='2.4' stroke-linecap='round' opacity='.8'/>
        <circle cx='32' cy='14.5' r='6.4' fill='url(#g2)' ${ink(2.6)}/><path d='M33 8.6C35 5 39 4 41 5.4C39.4 8.4 36.4 9.4 33 8.6Z' fill='#6ad06a' ${ink(1.6)}/>
        ${kface(32, 41, 1.0)}${shine(17.5, 32, 2.4, 6, 14, 0.85)}${shine(30, 14, 1.8, 1.2, -30, 0.8)}`,
    // a strawberry: seeds, a leafy hat and a shine
    berry: (k) => {
        const seeds = [[22, 27], [32, 25], [42, 27], [17, 34], [27, 33], [37, 33], [47, 34], [22, 41], [32, 40], [42, 41], [26, 48], [37, 48], [32, 54]];
        return `<path d='M32 59C16 51 7 39 7 28C7 19 14 15 22 15.5C27 16 29.5 18 32 18C34.5 18 37 16 42 15.5C50 15 57 19 57 28C57 39 48 51 32 59Z' fill='url(#g1)' ${ink(3.5)}/>
        ${seeds.map(([x, y]) => `<ellipse cx='${x}' cy='${y}' rx='1.4' ry='2' fill='#ffe27a' stroke='${O}' stroke-width='.8' transform='rotate(${f((x - 32) * 0.7)} ${x} ${y})'/>`).join('')}
        <path d='M32 19L22 11L27 18L16 16L25 22L19 27L30 24L32 30L34 24L45 27L39 22L48 16L37 18L42 11Z' fill='url(#g2)' ${ink(2.6)}/>
        ${band('M32 19Q32 12 37 7', 3.4, k.C2)}${shine(17.5, 26, 2.6, 6.5, 18, 0.7)}`;
    },
    // a mango slice: a cheek of fruit scored into cubes, a leaf
    mango: (k) => {
        const p = 'M38 7C50 8 58 20 56 34C54 49 43 59 29 58C15 57 8 46 10 34C12 22 20 14 29 11C32 9 34 7 38 7Z', tr = `transform='translate(33 33) scale(.8) translate(-33 -33)'`;
        let h = '';
        for (let i = -6; i <= 6; i++) h += `<path d='M${33 + i * 7 - 40} ${33 + 40}L${33 + i * 7 + 40} ${33 - 40}M${33 + i * 7 - 40} ${33 - 40}L${33 + i * 7 + 40} ${33 + 40}' />`;
        return `<defs><clipPath id='mf'><path d='${p}' ${tr}/></clipPath></defs><path d='${p}' fill='url(#g1)' ${ink(3.6)}/>
        <path d='${p}' ${tr} fill='url(#gl)' stroke='${O}' stroke-width='2'/><g clip-path='url(#mf)' stroke='${k.C1}' stroke-width='1.8' opacity='.75'>${h}</g>
        <path d='M36 10C38 3 46 1 52 4C50 10 43 13 36 10Z' fill='#6ad06a' ${ink(2.2)}/><path d='M38 9L47 5' stroke='#3a9a4a' stroke-width='1.2' stroke-linecap='round'/>${shine(20, 24, 2.6, 7, 28, 0.7)}`;
    },
    // popping boba: a little pile of juicy balls
    pop: (k) => {
        const B = [[17, 47, k.C1], [32, 49, '#6ae0c0'], [47, 47, k.C2], [24, 31, '#c8a0ff'], [40, 31, '#6ac8ff'], [32, 15.5, k.C1]];
        return B.map(([x, y, c]) => `<circle cx='${x}' cy='${y}' r='10.4' fill='${c}' ${ink(3.1)}/><circle cx='${x}' cy='${y}' r='10.4' fill='url(#bl)'/>${shine(x - 3.6, y - 4, 3.2, 1.9, -35, 0.85)}<circle cx='${x + 2.4}' cy='${y - 6.4}' r='.9' fill='#fff' opacity='.8'/>`).join('') + `${sparkle(56, 12, 4.6, '#fffbe0')}${sparkle(8, 30, 3.2, '#fff')}`;
    },
    // an egg tart: a fluted golden crust, a glossy custard with toasty spots
    tart: (k) => `<path d='M8 33L56 33L50 53Q49 57 45 57H19Q15 57 14 53Z' fill='url(#g2)' ${ink(3.5)}/>
        <ellipse cx='32' cy='32' rx='25' ry='10' fill='url(#g2)' ${ink(3.5)}/>${Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<circle cx='${f(32 + Math.cos(a) * 24)}' cy='${f(32 + Math.sin(a) * 9.4)}' r='2.6' fill='${tint(k.c2, 0.32)}' stroke='${O}' stroke-width='1'/>`; }).join('')}
        <ellipse cx='32' cy='31' rx='21' ry='7.8' fill='url(#g1)' ${ink(2.4)}/><ellipse cx='25' cy='30' rx='4' ry='1.8' fill='#c8782a' opacity='.7'/><ellipse cx='39' cy='33' rx='3' ry='1.4' fill='#c8782a' opacity='.7'/>
        ${shine(23, 28, 5, 1.4, -8, 0.85)}<path d='M20 40L22 52M28 40L29 53M36 40L36 53M44 40L43 52' stroke='${tint(k.c2, -0.3)}' stroke-width='1.6' stroke-linecap='round' opacity='.5'/>${sparkle(54, 10, 4, '#fff')}`,
    // a macaron: two glossy shells with ruffled feet round a fat cream filling
    macaron: (k) => `<path d='M8 42H56Q56 58 32 58Q8 58 8 42Z' fill='url(#g1)' ${ink(3.4)}/>
        <path d='M7 31H57Q60 36.5 57 42H7Q4 36.5 7 31Z' fill='url(#g2)' ${ink(3.4)}/>${[10, 18, 26, 34, 42, 50].map((x) => `<ellipse cx='${x + 2}' cy='42' rx='4' ry='2.4' fill='${tint(k.c1, 0.38)}' stroke='${O}' stroke-width='1.3'/>`).join('')}
        <path d='M7 31C7 12 20 8 32 8C44 8 57 12 57 31Z' fill='url(#g1)' ${ink(3.4)}/>${[10, 18, 26, 34, 42, 50].map((x) => `<ellipse cx='${x + 2}' cy='31' rx='4' ry='2.4' fill='${tint(k.c1, 0.38)}' stroke='${O}' stroke-width='1.3'/>`).join('')}
        ${shine(21, 17, 6.4, 2.6, -25, 0.8)}<circle cx='33' cy='13' r='1.2' fill='#fff' opacity='.8'/>${sparkle(55, 10, 4.2, '#fff')}`,
    // a donut: icing with drips and sprinkles on a golden ring
    donut: (k) => `<path d='M32 8C47 8 59 19 59 33C59 48 47 58 32 58C17 58 5 48 5 33C5 19 17 8 32 8ZM32 25C27 25 23 28 23 33C23 38 27 41 32 41C37 41 41 38 41 33C41 28 37 25 32 25Z' fill-rule='evenodd' fill='url(#g2)' ${ink(3.6)}/>
        <path d='M32 10.5C45 10.5 56 20 56 32.5C56 38 54 41 50 43C49 47 44 47 43 43C40 47 34 47 33 52C31 55 27 54 26 51C25 47 20 47 17 51C14 52 11 49 12 45C8 43 7 38 7 33C7 20 19 10.5 32 10.5ZM32 25.5C27.5 25.5 24 28.5 24 33C24 37 27.5 40 32 40C36.5 40 40 37 40 33C40 28.5 36.5 25.5 32 25.5Z' fill-rule='evenodd' fill='url(#g1)' ${ink(2.8)}/>
        ${[[18, 20, 30, '#fff'], [30, 15, 100, '#ffe04a'], [42, 19, 60, '#6ae0c0'], [49, 29, 20, '#6ac8ff'], [14, 31, 80, '#ff4a6a'], [46, 38, 130, '#c8a0ff'], [21, 40, 10, '#ffe04a'], [36, 45, 50, '#fff']].map(([x, y, r, c]) => `<rect x='${x - 3.2}' y='${y - 1.2}' width='6.4' height='2.6' rx='1.3' fill='${c}' stroke='${O}' stroke-width='.9' transform='rotate(${r} ${x} ${y})'/>`).join('')}${shine(17, 22, 5, 2, -40, 0.75)}${sparkle(56, 8, 4.4, '#fff')}`,
    // a cookie with a bite out of it and chocolate chunks
    cookie: (k) => `<defs><mask id='bt'><rect width='64' height='64' fill='#fff'/><circle cx='51' cy='13' r='9.5' fill='#000'/><circle cx='58.5' cy='25' r='7.4' fill='#000'/><circle cx='42.5' cy='6.5' r='6.6' fill='#000'/></mask><clipPath id='bc'><circle cx='32' cy='33' r='25'/></clipPath></defs>
        <g mask='url(#bt)'><circle cx='32' cy='33' r='25' fill='url(#g1)' ${ink(3.6)}/></g><g clip-path='url(#bc)' fill='none' ${ink(3.4)}><circle cx='51' cy='13' r='9.5'/><circle cx='58.5' cy='25' r='7.4'/><circle cx='42.5' cy='6.5' r='6.6'/></g>
        ${[[20, 22, 5.4, 4.4, 30], [34, 36, 6, 4.6, -20], [17, 41, 4.6, 4, 60], [44, 44, 5.2, 4.2, 15], [30, 51, 4.4, 3.6, -40], [31, 17, 4, 3.4, 80], [47, 31, 3.6, 3, 10]].map(([x, y, rx, ry, r]) => `<ellipse cx='${x}' cy='${y}' rx='${rx}' ry='${ry}' fill='${k.C2}' ${ink(1.2)} transform='rotate(${r} ${x} ${y})'/><ellipse cx='${x - rx * 0.3}' cy='${y - ry * 0.4}' rx='${rx * 0.3}' ry='${ry * 0.2}' fill='#fff' opacity='.5'/>`).join('')}
        ${shine(15, 22, 2.2, 5.4, 25, 0.5)}${sparkle(9, 10, 3.6, '#fff')}`,
    // a mochi: a squishy rice cake on a leaf, a face, a sprout
    mochi: (k) => `<path d='M10 50C20 54 44 54 54 50L50 58C40 61 24 61 14 58Z' fill='#7ad07a' ${ink(2.6)}/>
        <path d='M8 46C6 30 18 20 32 20C46 20 58 30 56 46C56 54 48 57 32 57C16 57 8 54 8 46Z' fill='url(#g1)' ${ink(3.6)}/>
        ${band('M32 21Q32 14 32 11', 2.6, '#6ac06a')}<path d='M32 12C28 6 22 6 19 9C22 13 28 14 32 12ZM32 12C36 6 42 6 45 9C42 13 36 14 32 12Z' fill='#6ad06a' ${ink(2)}/>
        ${kface(32, 41, 1.12)}${shine(19, 29, 5, 2.4, -32, 0.85)}`,
    // dango: three balls on a skewer (pink, white, green), each with a smile
    dango: (k) => `<path d='M22 2L43 62' stroke='${O}' stroke-width='5.6' stroke-linecap='round'/><path d='M22 2L43 62' stroke='#e8c080' stroke-width='2.6' stroke-linecap='round'/>
        <circle cx='28.5' cy='15' r='12.6' fill='url(#sp)' ${ink(3.3)}/><circle cx='32.5' cy='32' r='12.6' fill='#fff6ee' ${ink(3.3)}/><circle cx='36.5' cy='49' r='12.6' fill='url(#g2)' ${ink(3.3)}/>
        <circle cx='32.5' cy='32' r='12.6' fill='url(#cr)'/>
        ${kface(28.5, 15, 0.56)}${kface(32.5, 32, 0.56, { closed: true })}${kface(36.5, 49, 0.56)}${shine(23.5, 9, 3.4, 1.7, -40, 0.85)}${shine(27.5, 26, 3, 1.5, -40, 0.9)}${shine(31.5, 43, 3.4, 1.7, -40, 0.7)}${sparkle(53, 14, 4, '#fff')}`,
    // a taiyaki: the fish-shaped waffle, scales and a fin, a happy eye
    fish: (k) => `<path d='M58 32C58 19 47 12 35 13C27 14 21 18 17 25L4 14L8 32L4 50L17 39C21 46 27 50 35 51C47 52 58 45 58 32Z' fill='url(#g1)' ${ink(3.6)}/>
        <path d='M30 13C32 7 38 6 42 9C42 13 37 15 30 13Z' fill='url(#g2)' ${ink(2.4)}/>
        <path d='M10 32L15 32M11 24L16 28M11 40L16 36' stroke='${k.C2}' stroke-width='2' stroke-linecap='round'/>
        ${[[24, 26], [24, 38], [32, 32], [18, 32]].map(([x, y]) => `<path d='M${x - 4.4} ${y - 3}Q${x} ${y + 6} ${x + 4.4} ${y - 3}' fill='none' stroke='${k.C2}' stroke-width='1.9' stroke-linecap='round'/>`).join('')}
        <path d='M40 20Q44 32 40 44' fill='none' stroke='${k.C2}' stroke-width='2.4' stroke-linecap='round'/>
        <circle cx='49' cy='27' r='4.2' fill='#fff' ${ink(1.6)}/><circle cx='50' cy='27.6' r='2.4' fill='${FACE}'/><circle cx='50.8' cy='26.6' r='.9' fill='#fff'/>
        <ellipse cx='47' cy='36' rx='3.6' ry='2' fill='#ff7a98' opacity='.8'/><path d='M52 38Q55 40 56 36' fill='none' stroke='${FACE}' stroke-width='1.7' stroke-linecap='round'/>${shine(32, 19, 7, 1.8, 0, 0.55)}${sparkle(55, 8, 4, '#fff')}`,
    // an onigiri: a rice triangle with a nori wrap, a smile and a pink plum
    onigiri: (k) => `<path d='M32 7C36 7 38.5 10 40.5 14L57 47C60 54 57 56 51 56H13C7 56 4 54 7 47L23.5 14C25.5 10 28 7 32 7Z' fill='url(#g1)' ${ink(3.6)}/>
        <path d='M15.5 41H48.5L55.6 53C56.4 55.4 55 56 51 56H13C9 56 7.6 55.4 8.4 53Z' fill='${k.C2}' ${ink(3)}/><path d='M18 45L20 52M26 45L27 52M34 45L35 52M42 45L43 52' stroke='${tint(k.c2, 0.28)}' stroke-width='1.3' stroke-linecap='round' opacity='.6'/>
        <circle cx='32' cy='16' r='3.6' fill='#e0587a' ${ink(1.5)}/>${kface(32, 30, 0.9)}${shine(21, 30, 2.2, 7, 28, 0.7)}${[[24, 47], [37, 50], [31, 51]].map(([x, y]) => `<ellipse cx='${x}' cy='${y}' rx='1.1' ry='.7' fill='#f4ead0'/>`).join('')}${sparkle(55, 10, 4.4, '#fff')}`,
    // a swirl lollipop: a big round candy, a spiral, a stick and a bow
    lolly: (k) => {
        let d = 'M32 25';
        for (let i = 0; i <= 80; i++) { const t = i / 80, th = t * 2.5 * Math.PI - Math.PI / 2, r = 1.5 + t * 15.5; d += `L${f(32 + r * Math.cos(th))} ${f(25 + r * Math.sin(th))}`; }
        return `<rect x='29.4' y='44' width='5.2' height='18' rx='2.6' fill='#fff6ee' ${ink(2.6)}/><circle cx='32' cy='25' r='22' fill='url(#g1)' ${ink(3.6)}/>
        <path d='${d}' fill='none' stroke='${O}' stroke-width='6.4' stroke-linecap='round' stroke-linejoin='round'/><path d='${d}' fill='none' stroke='${k.C2}' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/>
        <circle cx='32' cy='25' r='3' fill='#fff'/>${shine(20.5, 14, 5, 2.2, -42, 0.8)}
        <path d='M32 49L23 43Q21 49 24 53Z' fill='${k.C2}' ${ink(2.2)}/><path d='M32 49L41 43Q43 49 40 53Z' fill='${k.C2}' ${ink(2.2)}/><circle cx='32' cy='49' r='3' fill='${tint(k.c2, 0.25)}' ${ink(2)}/>${sparkle(56, 8, 4.2, '#fff')}`;
    },
    // a cupcake: a pleated paper, a swirl of frosting, a cherry
    cupcake: (k) => `<path d='M10 36H54L48.5 58Q48 61 45 61H19Q16 61 15.5 58Z' fill='url(#g2)' ${ink(3.5)}/><path d='M19 38L21 59M26 38L27 60M32 38V60M38 38L37 60M45 38L43 59' stroke='${tint(k.c2, -0.28)}' stroke-width='1.8' stroke-linecap='round' opacity='.55'/>
        <path d='M7 35C7 28 17 27 32 27C47 27 57 28 57 35C57 40 47 41 32 41C17 41 7 40 7 35Z' fill='url(#g1)' ${ink(3.4)}/>
        <path d='M13 28C13 21 21 20 32 20C43 20 51 21 51 28C51 31 43 32 32 32C21 32 13 31 13 28Z' fill='url(#g1)' ${ink(3.2)}/>
        <path d='M19 21C19 15 25 14 32 14C39 14 45 15 45 21C45 24 39 24 32 24C25 24 19 24 19 21Z' fill='url(#g1)' ${ink(3)}/><path d='M26 15C26 10 29 9 32 9C35 9 38 10 38 15Z' fill='url(#g1)' ${ink(2.8)}/>
        ${band('M32 8Q33 4 37 2', 1.6, '#6a4a2a')}<circle cx='32' cy='7' r='5.6' fill='#e8284a' ${ink(2.2)}/>${shine(30, 5, 1.8, 1.1, -30, 0.85)}
        ${[[15, 33, 20, '#fff'], [26, 38, 70, '#ffe04a'], [42, 37, 120, '#6ae0c0'], [50, 32, 40, '#6ac8ff'], [37, 26, 10, '#c8a0ff'], [24, 25, 100, '#ff4a6a']].map(([x, y, r, c]) => `<rect x='${x - 2.6}' y='${y - 1}' width='5.2' height='2.2' rx='1.1' fill='${c}' stroke='${O}' stroke-width='.8' transform='rotate(${r} ${x} ${y})'/>`).join('')}${shine(17, 31, 4, 1.6, -10, 0.7)}`,
    // an ice cream: a waffle cone, a scoop with a dripping skirt, a cherry
    cone: (k) => `<path d='M13 33H51L32 62Z' fill='url(#g2)' ${ink(3.5)}/><path d='M19 33L40 55M27 33L44 48M35 33L47 42M45 33L24 56M37 33L19 47M29 33L14 42' stroke='${tint(k.c2, -0.38)}' stroke-width='1.7' stroke-linecap='round' opacity='.7'/>
        <path d='M11 32C9 18 19 9 32 9C45 9 55 18 53 32C54 36 50 37 48 34C47 38 42 38 41 34C40 39 35 39 34 35C33 40 29 40 28 35C26 39 22 38 21 34C19 37 14 36 14 33Z' fill='url(#g1)' ${ink(3.5)}/>
        ${[[24, 17, 0.5, '#fff'], [38, 20, 0.5, '#ff4a6a'], [30, 27, 0.3, '#ffe04a'], [44, 29, 0.5, '#6ac8ff'], [19, 27, 0.5, '#c8a0ff']].map(([x, y, r, c]) => `<rect x='${x - 2.6}' y='${y - 1}' width='5.2' height='2.2' rx='1.1' fill='${c}' stroke='${O}' stroke-width='.8' transform='rotate(${r * 180} ${x} ${y})'/>`).join('')}
        <circle cx='32' cy='6' r='5' fill='#e8284a' ${ink(2.2)}/>${shine(30.4, 4.4, 1.6, 1, -30, 0.85)}${shine(20, 18, 5, 2.2, -42, 0.8)}${sparkle(56, 14, 4, '#fff')}`,
    // a wrapped candy: a glossy ball, polka dots and twisted ends
    candy: (k) => `<path d='M17 27L3 14Q6 24 5 32Q6 40 3 50L17 37Z' fill='url(#g2)' ${ink(3)}/><path d='M47 27L61 14Q58 24 59 32Q58 40 61 50L47 37Z' fill='url(#g2)' ${ink(3)}/>
        <path d='M10 22L14 29M8 32H14M10 42L14 35M54 22L50 29M56 32H50M54 42L50 35' stroke='${tint(k.c2, 0.4)}' stroke-width='1.5' stroke-linecap='round'/>
        <ellipse cx='32' cy='32' rx='19' ry='15.5' fill='url(#sp)' ${ink(3.5)}/>${[[24, 27], [37, 24], [30, 37], [42, 35], [21, 36]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.4' fill='${k.C2}'/>`).join('')}
        ${shine(23.5, 24, 5, 2.2, -30, 0.85)}${sparkle(54, 8, 4.4, '#fff')}${sparkle(10, 54, 3.4, '#fffbe0')}`,
    // a teapot: a round belly, a lid with a knob, a curved spout and a handle, painted with flowers
    teapot: (k) => `${band('M17 27C3 25 1 46 17 48', 4.6, k.C1)}
        <path d='M47 37C55 36 57 26 60 20L55 17C53 25 51 29 46 29Z' fill='url(#g1)' ${ink(3.2)}/>
        <path d='M13 38C13 26 21 24 32 24C43 24 51 26 51 38C51 51 44 57 32 57C20 57 13 51 13 38Z' fill='url(#g1)' ${ink(3.5)}/>
        <path d='M13.6 37Q32 42 50.4 37' fill='none' stroke='#fff' stroke-width='2.6' opacity='.85' stroke-linecap='round'/>
        ${[[21, 31], [32, 29], [43, 31], [20, 47], [29, 51], [38, 51], [45, 46]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.1' fill='#fff' opacity='.9'/>`).join('')}
        <path d='M20 24C20 14 44 14 44 24Z' fill='url(#g2)' ${ink(3.2)}/><ellipse cx='32' cy='24' rx='14' ry='3' fill='url(#g2)' ${ink(2.6)}/><circle cx='32' cy='12.5' r='3.8' fill='url(#g2)' ${ink(2.4)}/>
        ${shine(20, 32, 2, 5, 16, 0.65)}${sparkle(56, 8, 4, '#fff')}`,
    // a lucky cat: a white cat with a red collar and a gold bell, one paw waving
    cat: (k) => `<ellipse cx='32' cy='47' rx='17' ry='15' fill='url(#g1)' ${ink(3.4)}/><circle cx='20' cy='58.5' r='5' fill='url(#g1)' ${ink(2.6)}/><circle cx='42' cy='58.5' r='5' fill='url(#g1)' ${ink(2.6)}/>
        ${band('M44 43Q52 34 51 21', 7, hex(k.c1 | 0).length ? k.C1 : k.C1)}<circle cx='51' cy='17.5' r='6.2' fill='url(#g1)' ${ink(2.8)}/><circle cx='51' cy='18.5' r='2.4' fill='#ffa8b8'/>
        <path d='M13 18L12 2L26 11Z' fill='url(#g1)' ${ink(3)}/><path d='M51 18L50 2L36 11Z' fill='url(#g1)' ${ink(3)}/><path d='M15.5 14L15 7L21 11Z' fill='#ffa8b8'/><path d='M48.5 14L49 7L43 11Z' fill='#ffa8b8'/>
        <ellipse cx='32' cy='26' rx='20' ry='16' fill='url(#g1)' ${ink(3.5)}/>
        <path d='M16 38Q32 44 48 38L47 43Q32 49 17 43Z' fill='${k.C2}' ${ink(2.6)}/><circle cx='32' cy='47' r='3.6' fill='${k.GL}' ${ink(1.8)}/><path d='M32 45.4V48.6' stroke='${O}' stroke-width='1' stroke-linecap='round'/>
        <ellipse cx='20' cy='19' rx='4.6' ry='3' fill='${k.C2}' opacity='.9' transform='rotate(-30 20 19)'/><ellipse cx='44' cy='19' rx='4.6' ry='3' fill='${k.C2}' opacity='.9' transform='rotate(30 44 19)'/>
        ${kface(32, 26, 0.95, { closed: true })}<ellipse cx='32' cy='29.8' rx='1.8' ry='1.2' fill='#ff7a96'/><path d='M10 28L19 29M10 33L19 31.5M54 28L45 29M54 33L45 31.5' stroke='${FACE}' stroke-width='1.1' stroke-linecap='round'/>
        <ellipse cx='36' cy='55' rx='5.4' ry='3.6' fill='${k.GL}' ${ink(1.8)} transform='rotate(-14 36 55)'/>${shine(22, 18, 4, 1.8, -30, 0.7)}${sparkle(8, 12, 3.6, '#fff')}`,
    // a fortune cookie: a folded golden crescent with a paper strip peeking out
    fortune: (k) => `<path d='M4 40C4 21 22 11 37 15C51 19 61 31 59 43C53 37 44 38 36 46C28 54 12 54 4 40Z' fill='url(#g1)' ${ink(3.6)}/>
        <path d='M37 15C40 24 40 36 36 46' fill='none' stroke='${tint(k.c1, -0.32)}' stroke-width='2.2' stroke-linecap='round'/>
        <ellipse cx='36' cy='44' rx='10' ry='4' fill='#8a5020' ${ink(2)} transform='rotate(-12 36 44)'/>
        <g transform='rotate(-10 45 43)'><rect x='38' y='37.5' width='24' height='9.6' rx='1.4' fill='#fff8ea' ${ink(2.6)}/><path d='M41 41.4H55M41 44.6H50' stroke='#e04a5a' stroke-width='1.8' stroke-linecap='round'/></g>
        ${shine(19, 27, 6, 2.2, -30, 0.7)}${sparkle(52, 8, 4.4, '#fff')}${sparkle(9, 52, 3.4, '#fffbe0')}`,
    // a sakura blossom: five notched petals, a deeper heart, golden stamens
    flower: (k) => {
        const p = 'M32 32C22 26 18 12 25 7C28.5 5 31 8 32 11C33 8 35.5 5 39 7C46 12 42 26 32 32Z';
        let o = '', v = '', st = '';
        for (let i = 0; i < 5; i++) { o += `<path d='${p}' transform='rotate(${i * 72} 32 32)' fill='url(#g1)' ${ink(3.2)}/>`; v += `<path d='M32 30L32 18' transform='rotate(${i * 72} 32 32)' stroke='${k.C2}' stroke-width='1.5' stroke-linecap='round' opacity='.8'/>`; }
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3, x = f(32 + 9.5 * Math.cos(a)), y = f(32 + 9.5 * Math.sin(a)); st += `<path d='M32 32L${x} ${y}' stroke='${k.C2}' stroke-width='1.1'/><circle cx='${x}' cy='${y}' r='1.9' fill='#ffd23a' stroke='${O}' stroke-width='.9'/>`; }
        return `${o}${v}<circle cx='32' cy='32' r='5.2' fill='url(#g2)' ${ink(1.8)}/>${st}${shine(25, 14, 2.4, 4.4, -15, 0.7)}${sparkle(55, 9, 4.4, '#fff')}`;
    },
    // a cloud: a fluffy white puff with a bluish belly and a sleepy smile
    cloud: (k) => `<path d='M14 50A10.5 10.5 0 0 1 14 29A14 14 0 0 1 38 22A12.5 12.5 0 0 1 57 33A9.5 9.5 0 0 1 52 50Z' fill='url(#g1)' ${ink(3.6)}/>
        <path d='M14 50H52C56 50 58 46 57 42C48 48 24 48 9 42C9 46 10 50 14 50Z' fill='${k.C2}' opacity='.75'/>
        ${kface(33, 36, 0.98, { closed: true })}${shine(22, 28, 5, 2.4, -35, 0.9)}${sparkle(55, 11, 4.6, '#fff')}${sparkle(9, 18, 3.2, '#fffbe0')}`,
    // a rainbow: five bright bands in an arch, a white cloud at each end
    rainbow: (k) => {
        const C = [k.C1, '#ffa04a', '#ffe05a', '#7ad87a', k.C2];
        const arcs = C.map((c, i) => { const r = 25 - i * 4.8, d = `M${32 - r} 44A${r} ${r} 0 0 1 ${32 + r} 44`; return `<path d='${d}' fill='none' stroke='${O}' stroke-width='9' stroke-linecap='butt'/>`; }).join('');
        const cols = C.map((c, i) => { const r = 25 - i * 4.8, d = `M${32 - r} 44A${r} ${r} 0 0 1 ${32 + r} 44`; return `<path d='${d}' fill='none' stroke='${c}' stroke-width='5' stroke-linecap='butt'/>`; }).join('');
        const cl = (x) => `<g><circle cx='${x}' cy='48' r='8.4' fill='#fff' ${ink(3)}/><circle cx='${x + (x < 32 ? 9 : -9)}' cy='50' r='6.4' fill='#fff' ${ink(3)}/><circle cx='${x}' cy='48' r='5.4' fill='#fff'/></g>`;
        return `${arcs}${cols}${cl(10)}${cl(54)}${shine(14, 24, 5, 1.6, -45, 0.55)}${sparkle(32, 8, 4.4, '#fff')}${sparkle(56, 14, 3, '#fffbe0')}`;
    },
    // a crescent moon: a plump sleepy crescent in a little nightcap, with a star
    moon: (k) => {
        const cx = 28, cy = 36, R = 24, x2 = 40, y2 = 30, r2 = 20, d = Math.hypot(x2 - cx, y2 - cy), a = (R * R - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(R * R - a * a), ux = (x2 - cx) / d, uy = (y2 - cy) / d;
        const p1 = [cx + a * ux - h * uy, cy + a * uy + h * ux], p2 = [cx + a * ux + h * uy, cy + a * uy - h * ux];
        return `<path d='M${f(p1[0])} ${f(p1[1])}A${R} ${R} 0 1 1 ${f(p2[0])} ${f(p2[1])}A${r2} ${r2} 0 0 0 ${f(p1[0])} ${f(p1[1])}Z' fill='url(#g1)' ${ink(3.6)}/>
        <circle cx='15' cy='25' r='2.6' fill='${k.C2}' opacity='.6'/><circle cx='13' cy='46' r='2' fill='${k.C2}' opacity='.6'/>
        <path d='M13.5 33Q16.5 29 20 32' fill='none' stroke='${FACE}' stroke-width='1.9' stroke-linecap='round'/><ellipse cx='13' cy='39' rx='3' ry='1.8' fill='#ff7a98' opacity='.8'/><path d='M16 42.5Q19 45.4 22 42.5' fill='none' stroke='${FACE}' stroke-width='1.7' stroke-linecap='round'/>
        <path d='M32 12L44 4L40 18Z' fill='#ff8ac0' ${ink(2.4)}/><circle cx='45' cy='3.6' r='3' fill='#fff' ${ink(1.8)}/>
        <path d='${star(50, 33, 7.5, 3.2, 5)}' fill='${k.GL}' ${ink(2.2)}/>${shine(15, 18, 3.4, 1.8, -55, 0.7)}${sparkle(53, 52, 3.6, '#fff')}`;
    },
    // a wish star: a plump yellow star with a happy face
    star: (k) => `<path d='${star(32, 34, 29, 14, 5)}' fill='url(#g1)' ${ink(4.2)}/><path d='${star(32, 34, 29, 14, 5)}' fill='none' stroke='${tint(k.c1, 0.55)}' stroke-width='1.2' stroke-linejoin='round' opacity='.6' transform='translate(32 34) scale(.84) translate(-32 -34)'/>
        ${kface(32, 36, 1.0)}${shine(23, 18, 3.4, 5.6, 32, 0.85)}${sparkle(55, 10, 5, '#fff')}${sparkle(8, 50, 3.6, '#fffbe0')}`,
    // a pearl crown: a gold band, points tipped with tapioca pearls
    crown: (k) => `<path d='M6 46L8 22L21 33L32 14L43 33L56 22L58 46Z' fill='url(#g1)' ${ink(3.6)}/><rect x='5' y='44' width='54' height='12' rx='4' fill='url(#g1)' ${ink(3.4)}/>
        ${[8, 32, 56].map((x, i) => `<circle cx='${x}' cy='${[19, 11, 19][i]}' r='5.4' fill='url(#sp2)' ${ink(2.6)}/>${shine(x - 1.6, [19, 11, 19][i] - 2, 1.7, 1, -35, 0.85)}`).join('')}
        ${[14, 22, 30, 38, 46, 54].map((x, i) => `<circle cx='${x - 2 + (i % 2 ? 0 : 0)}' cy='50' r='3' fill='${k.C2}' ${ink(1.3)}/>`).join('')}
        <path d='M32 36C28 33 28 28 32 28C36 28 36 33 32 36Z' fill='#ff8ac0' ${ink(1.6)}/>${shine(19, 33, 5, 1.8, -55, 0.55)}${sparkle(54, 8, 4, '#fff')}`,
    // galaxy tea: a cup of glowing indigo and pink tea, painted with stars, glowing pearls and a striped straw
    galaxy: (k) => `<ellipse cx='32' cy='33' rx='31' ry='11' fill='none' stroke='${k.GL}' stroke-width='2.2' opacity='.7' transform='rotate(-18 32 33)'/>
        ${band('M35 20L41 4', 5.2, k.GL)}<path d='M36.5 14.6L38.2 9.4' stroke='#fff' stroke-width='5.4'/>
        <path d='M13 28C13 12 51 12 51 28Z' fill='${k.GL}' opacity='.9' ${ink(3.2)}/><rect x='9.5' y='26' width='45' height='7' rx='3.5' fill='${tint(k.c2, 0.45)}' ${ink(3)}/>
        <path d='M13 33H51L46.5 57Q46 61 42 61H22Q18 61 17.5 57Z' fill='url(#gx)' ${ink(3.5)}/>
        ${[[22, 55.5], [29.5, 57.4], [37, 57.4], [44, 55.5], [25, 49.5], [32.5, 51.4], [40, 49.5]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='3.2' fill='${k.GL}' ${ink(1.2)}/>`).join('')}
        <path d='${star(25, 38, 3.4, 1.2, 4)}' fill='#fff'/><path d='${star(37, 41, 2.8, 1, 4)}' fill='#fff'/><path d='${star(41, 35.5, 2.2, .8, 4)}' fill='#fff'/><circle cx='20.5' cy='42' r='.9' fill='#fff'/><circle cx='31' cy='37' r='.8' fill='#fff'/>
        <path d='M19 36L21 48' stroke='#fff' stroke-width='2.2' stroke-linecap='round' opacity='.55'/>${sparkle(55, 20, 4.6, '#fff')}${sparkle(8, 14, 3.6, k.GL)}${sparkle(56, 52, 3.4, '#fffbe0')}`,
};
// an item's picture (by its shape): its colours, a soft glow behind it; an unknown shape is a plain pearl
export function palSvg(a) {
    const k = { c1: a.c1, c2: a.c2, lum: lum(a.c1), GL: hex(a.glow || a.c1), C1: hex(a.c1), C2: hex(a.c2) };
    const draw = ITEM[a.shape] || ITEM.pearl;
    const gl = a.glow || a.c1;
    const defs = grad('g1', [tint(a.c1, 0.42), hex(a.c1), tint(a.c1, -0.2)]) + grad('g2', [tint(a.c2, 0.36), hex(a.c2), tint(a.c2, -0.2)]) + grad('gl', [tint(a.c1, 0.78), tint(a.c1, 0.42)])
        + grad('gx', [tint(a.c2, 0.15), hex(a.c2), tint(a.c1, 0.3), hex(a.c1)])
        + radial('sp', [tint(a.c1, 0.55), tint(a.c1, 0.12), hex(a.c1), tint(a.c1, -0.3)], 0.34, 0.3, 0.9) + radial('sp2', [tint(a.c2, 0.55), tint(a.c2, 0.1), hex(a.c2), tint(a.c2, -0.3)], 0.34, 0.3, 0.9)
        + radial('bl', ['#ffffff00', '#ffffff00', '#00000030'], 0.4, 0.35, 0.75) + radial('cr', ['#ffffff00', '#ffffff00', '#d8c0b030'], 0.4, 0.35, 0.75)
        + radial('halo', [k.GL + 'aa', k.GL + '00'], 0.5, 0.5, 0.5) + GOLD;
    return uri(svg(`<circle cx='32' cy='32' r='31' fill='url(#halo)'/>${draw(k)}`, defs));
}
// (the Eggs are gone from this game: a plain pearl stands in for a caller that still asks for one)
export function jawSvg() { return palSvg({ shape: 'pearl', c1: 0x3a2418, c2: 0x8a5a3a, glow: 0xffe0b0 }); }

// =====================================================================================
// The HUD's icons
// =====================================================================================
// the Lucky Wheel: candy colours, a studded pink rim, a red pennant pointing at the prize
function wheel() {
    const C = ['#ff7ab8', '#fff4d8', '#6ad8c0', '#ffd24a', '#ff7ab8', '#fff4d8', '#6ad8c0', '#ffd24a'];
    let p = '', s = '', b = '';
    for (let i = 0; i < 8; i++) {
        const a0 = i / 8 * Math.PI * 2 - Math.PI / 2, a1 = a0 + Math.PI / 4;
        p += `<path d='M32 35L${pt(32, 35, 21, a0)}A21 21 0 0 1 ${pt(32, 35, 21, a1)}Z' fill='${C[i]}'/>`;
        s += `M32 35L${pt(32, 35, 21, a0)}`;
    }
    for (let i = 0; i < 12; i++) b += `<circle cx='${f(32 + 24.6 * Math.cos(i * Math.PI / 6))}' cy='${f(35 + 24.6 * Math.sin(i * Math.PI / 6))}' r='1.9' fill='${i % 2 ? '#fff' : '#ffe24a'}'/>`;
    return svg(`<circle cx='32' cy='35' r='27.5' fill='url(#r)' stroke='${O}' stroke-width='3.5'/>${b}<circle cx='32' cy='35' r='21' fill='${O}'/>${p}
        <path d='${s}' fill='none' stroke='${O}' stroke-width='1.6'/><circle cx='32' cy='35' r='21' fill='none' stroke='${O}' stroke-width='2.5'/>
        ${shine(24, 26, 10, 4.5, -30, 0.4)}<circle cx='32' cy='35' r='6' fill='url(#y)' stroke='${O}' stroke-width='3'/>
        <path d='M23.5 1.5L40.5 1.5L40.5 8L32 17L23.5 8Z' fill='url(#g)' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>${shine(28, 5, 2.6, 1.4)}`,
    grad('r', ['#ffc0e0', '#e8508c']) + GOLD + grad('g', ['#ff9ab0', '#e8284a']));
}
const ICONS = {
    spin: wheel(),
    // rebirth: a blender (the Rebirth Blender): pink smoothie swirling in a glass jug, on a lilac base, sparkles flying out
    rebirth: svg(`<path d='M13 50H51L53 58Q53 61.5 49.5 61.5H14.5Q11 61.5 11 58Z' fill='url(#b)' ${ink(3.4)}/><circle cx='32' cy='55.6' r='2.8' fill='url(#y)' ${ink(1.8)}/>
        ${band('M47 20C57 19 58 34 45 36', 3.8, '#e8d0ff')}
        <path d='M14 12H50L45 51H19Z' fill='#e8f6ff' fill-opacity='.78' ${ink(3.6)}/>
        <path d='M16 27Q24 22 32 27T48 27L45 51H19Z' fill='url(#pk)'/><path d='M23 36Q32 29 41 36M25 43Q32 39 39 43' stroke='#fff' stroke-width='2.2' stroke-linecap='round' fill='none' opacity='.8'/>
        <path d='M14 12H50L45 51H19Z' fill='none' ${ink(3.6)}/>
        <rect x='11' y='6' width='42' height='8' rx='4' fill='url(#lid)' ${ink(3.2)}/><circle cx='32' cy='4' r='3.2' fill='url(#lid)' ${ink(2.2)}/>
        <path d='M22 49L25 53M42 49L39 53M32 49V54' stroke='${O}' stroke-width='2' stroke-linecap='round' opacity='.0'/>
        ${shine(21, 20, 2.2, 6, 10, 0.7)}${sparkle(57, 8, 4.6, '#fffbe0')}${sparkle(6, 22, 3.6, '#fff')}${sparkle(55, 46, 3, '#ffe24a')}`,
    grad('b', ['#e0c8ff', '#9a68e0', '#5a30a8']) + GOLD + grad('pk', ['#ff9ac8', '#e8408c']) + grad('lid', ['#ffc0e0', '#e8508c'])),
    // a present (the daily rewards, FREE!): pink with a gold ribbon and bow
    gift: svg(`<rect x='8' y='27' width='48' height='31' rx='4' fill='url(#b)' ${ink(3.5)}/><rect x='5' y='19' width='54' height='11' rx='3.5' fill='url(#l)' ${ink(3.5)}/>
        <rect x='28' y='19' width='8' height='39' fill='url(#y)' stroke='${O}' stroke-width='2.5'/>
        <path d='M32 19C24 5 11 8 15.5 15.5C18.5 19.5 27 19.5 32 19ZM32 19C40 5 53 8 48.5 15.5C45.5 19.5 37 19.5 32 19Z' fill='url(#y)' ${ink(3)}/>
        ${[[14, 38], [20, 48], [44, 40], [49, 51], [15, 53]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='1.7' fill='#fff' opacity='.7'/>`).join('')}
        ${shine(15, 22.5, 5, 1.6)}<rect x='11.5' y='33' width='2.6' height='9' rx='1.3' fill='#fff' opacity='.35'/>${sparkle(57, 8, 4.5, '#fffbe0')}`, grad('b', ['#ffa8d0', '#e8408c']) + grad('l', ['#ffc8e4', '#f060a8']) + GOLD),
    // the playtime gifts: a present with a clock on its corner
    giftclock: svg(`<g transform='translate(-3 -2) scale(.9)'><rect x='8' y='27' width='48' height='31' rx='4' fill='url(#b)' ${ink(3.8)}/><rect x='5' y='19' width='54' height='11' rx='3.5' fill='url(#l)' ${ink(3.8)}/>
        <rect x='28' y='19' width='8' height='39' fill='url(#y)' stroke='${O}' stroke-width='2.6'/>
        <path d='M32 19C24 5 11 8 15.5 15.5C18.5 19.5 27 19.5 32 19ZM32 19C40 5 53 8 48.5 15.5C45.5 19.5 37 19.5 32 19Z' fill='url(#y)' ${ink(3.2)}/>${shine(15, 22.5, 5, 1.6)}</g>
        <circle cx='47' cy='47' r='14' fill='url(#c)' ${ink(3.5)}/><circle cx='47' cy='47' r='10' fill='#fff8e4' stroke='${O}' stroke-width='1.5'/><path d='M47 40V47L52 50' fill='none' stroke='${O}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>`,
    grad('b', ['#ffa8d0', '#e8408c']) + grad('l', ['#ffc8e4', '#f060a8']) + GOLD + grad('c', ['#ffe48a', '#e8a010'])),
    // the worlds: a round window onto a candy landscape: a rainbow, a cloud, matcha hills, a sunny sky
    world: svg(`<circle cx='32' cy='32' r='27' fill='url(#s)'/><g clip-path='url(#cw)'>
        <circle cx='47' cy='16' r='7' fill='#fff4b0'/><circle cx='47' cy='16' r='10' fill='#fff4b0' opacity='.35'/>
        <path d='M10 46A22 22 0 0 1 54 46' fill='none' stroke='#ff7a9a' stroke-width='3.6'/><path d='M14 46A18 18 0 0 1 50 46' fill='none' stroke='#ffd24a' stroke-width='3.6'/><path d='M18 46A14 14 0 0 1 46 46' fill='none' stroke='#6ad8c0' stroke-width='3.6'/><path d='M22 46A10 10 0 0 1 42 46' fill='none' stroke='#8ab4ff' stroke-width='3.6'/>
        <ellipse cx='16' cy='20' rx='9' ry='4.4' fill='#fff'/><ellipse cx='22' cy='17.5' rx='6' ry='4.4' fill='#fff'/>
        <path d='M-2 64V50C10 42 26 46 34 50C42 44 56 44 66 48V64Z' fill='#9ae07a'/><path d='M-2 64V56C14 50 30 54 40 58C50 54 60 54 66 56V64Z' fill='#6ac860'/>
        <rect x='28' y='42' width='9' height='11' rx='2' fill='#fff0d0' stroke='${O}' stroke-width='1.6'/><path d='M30 38H35L36 42H29Z' fill='#ff9ac8' stroke='${O}' stroke-width='1.4'/><path d='M34 38L37 31' stroke='#ff7a9a' stroke-width='2'/></g>
        <circle cx='32' cy='32' r='27' fill='none' stroke='${O}' stroke-width='4'/><circle cx='32' cy='32' r='24.6' fill='none' stroke='#ffd24a' stroke-width='1.4' opacity='.8'/>${shine(18, 17, 6, 2.6, -35, 0.5)}`,
    grad('s', ['#8ad4ff', '#c8ecff', '#ffe8f4']) + GOLD + `<clipPath id='cw'><circle cx='32' cy='32' r='25.5'/></clipPath>`),
    // quests: a clipboard with a checklist and a gold star sticker
    quest: svg(`<rect x='10' y='8' width='44' height='53' rx='6' fill='url(#w)' ${ink(3.5)}/><rect x='15' y='14' width='34' height='42' rx='3' fill='#fff8ec' stroke='${O}' stroke-width='2.4'/>
        <rect x='22' y='3' width='20' height='10' rx='4' fill='url(#m)' ${ink(3)}/><circle cx='32' cy='8' r='2' fill='${O}'/>
        ${[[24, '#ff5a8a'], [34, '#4ac88a'], [44, '#ffb02a']].map(([y, c]) => `<rect x='19' y='${y - 4}' width='7' height='7' rx='2' fill='#fff' stroke='${O}' stroke-width='1.8'/><path d='M20.4 ${y - 0.4}L22.2 ${y + 1.6}L26 ${y - 4.6}' fill='none' stroke='${c}' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/><path d='M30 ${y}H44' stroke='#8a6a7a' stroke-width='2.8' stroke-linecap='round'/>`).join('')}
        <path d='${star(46, 50, 7, 3.2)}' fill='url(#y)' ${ink(2)}/>${shine(14, 22, 1.6, 7, 0, 0.35)}`,
    grad('w', ['#f0b878', '#c07830']) + grad('m', ['#fff', '#b8a8c8']) + GOLD),
    // settings: a mint gear with a pink hub
    gear: svg(`<g fill='url(#m)' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x='26' y='3' width='12' height='16' rx='4' transform='rotate(${a} 32 32)'/>`).join('')}<circle cx='32' cy='32' r='19'/></g>
        <circle cx='32' cy='32' r='10.5' fill='url(#y)' stroke='${O}' stroke-width='3'/><circle cx='32' cy='32' r='4.2' fill='#ff7ab8' stroke='${O}' stroke-width='2'/>
        ${shine(23, 20, 7, 3.2, -35, 0.5)}${shine(28.5, 27.5, 2.6, 1.3, -35, 0.7)}`, grad('m', ['#d0fff0', '#6ae0b8', '#2aa88a']) + GOLD),
    // the shop: a little café front: a striped awning, a window, a door, a sign
    shop: svg(`<rect x='9' y='26' width='46' height='33' rx='3' fill='url(#wl)' ${ink(3.4)}/><rect x='14' y='33' width='20' height='16' rx='2.5' fill='url(#gl)' ${ink(2.6)}/><path d='M16 36L20 47M22 35L26 47' stroke='#fff' stroke-width='2' opacity='.6' stroke-linecap='round'/>
        <rect x='39' y='33' width='11' height='26' rx='2.5' fill='url(#dr)' ${ink(2.6)}/><circle cx='47' cy='47' r='1.3' fill='#ffd24a'/>
        <path d='M4 25L9 8H55L60 25Z' fill='#fff' ${ink(3.4)}/><path d='M9 8H17L15 25H4ZM25 8H33L33 25H24ZM41 8H49L52 25H42Z' fill='#ff6a9a'/>
        <path d='M4 25Q9.5 33 15 25Q20.5 33 26 25Q32 33 38 25Q43.5 33 49 25Q54.5 33 60 25' fill='#fff' ${ink(3.2)}/><path d='M9 8H55L60 25H4Z' fill='none' ${ink(3.4)}/>
        <rect x='20' y='26' width='24' height='0' /><circle cx='24' cy='41' r='4' fill='#ffe0f0' ${ink(1.6)}/><path d='M24 36V32' stroke='${O}' stroke-width='1.2'/>${sparkle(56, 6, 4, '#fffbe0')}`,
    grad('wl', ['#fff6e8', '#f0d8c0']) + grad('gl', ['#c8f0ff', '#7ac8f0']) + grad('dr', ['#ffa8d0', '#e8508c'])),
    // upgrades (the Topping Bar): two jars of toppings on a counter
    work: svg(`<rect x='4' y='52' width='56' height='9' rx='3' fill='url(#w)' ${ink(3)}/>
        <rect x='7' y='22' width='24' height='30' rx='6' fill='#e8f6ff' fill-opacity='.8' ${ink(3.4)}/><rect x='9' y='14' width='20' height='9' rx='3.5' fill='#ff7ab8' ${ink(3)}/>
        ${[[15, 46], [23, 46], [19, 39], [12, 38], [26, 37], [19, 31], [14, 30.5], [24, 30]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='3.6' fill='#4a2a1a' stroke='${O}' stroke-width='1'/><circle cx='${x - 1}' cy='${y - 1}' r='.9' fill='#fff' opacity='.8'/>`).join('')}
        <rect x='34' y='28' width='24' height='24' rx='6' fill='#e8f6ff' fill-opacity='.8' ${ink(3.4)}/><rect x='36' y='20' width='20' height='9' rx='3.5' fill='#6ad8c0' ${ink(3)}/>
        ${[[40, 47, '#ff8aa8'], [48, 46, '#ffe04a'], [53, 40, '#8ab4ff'], [42, 39, '#6ae0a0'], [50, 33, '#ff8aa8']].map(([x, y, c]) => `<rect x='${x - 3.4}' y='${y - 3.4}' width='6.8' height='6.8' rx='2' fill='${c}' stroke='${O}' stroke-width='1.2' transform='rotate(${(x * 7) % 30 - 15} ${x} ${y})'/>`).join('')}
        ${shine(11, 36, 1.6, 7, 0, 0.6)}${shine(38, 40, 1.6, 6, 0, 0.6)}${sparkle(56, 9, 4.6, '#fffbe0')}${sparkle(33, 8, 3.2, '#ffe24a')}`,
    grad('w', ['#f0b878', '#b8702a'])),
    // a Gem: a bright jewel
    gem: svg(`<path d='M14 10L50 10L61 26L32 58L3 26Z' fill='url(#g)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M3 26L61 26M14 10L22 26L32 58L42 26L50 10M22 26L32 10L42 26' fill='none' stroke='#fff' stroke-opacity='.6' stroke-width='2'/>
        <path d='M14 10L22 26L3 26Z' fill='#fff' opacity='.4'/>${shine(20, 16, 5, 2.5, -20, 0.8)}${sparkle(53, 50, 5.5)}`, grad('g', ['#f0ffff', '#6adcff', '#3a8af0'])),
    // a keycap (the floor's keys): pastel, a +1 on it
    keycap: svg(`<path d='M8 18C8 12 12 9 18 9L46 9C52 9 56 12 56 18L58 51C58 56.5 54.5 59.5 49 59.5L15 59.5C9.5 59.5 6 56.5 6 51Z' fill='url(#k)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M15.5 12.5L48.5 12.5C51.5 12.5 53 14.5 53 17.5L51.5 40C51.3 43 49.5 45 46.5 45L17.5 45C14.5 45 12.7 43 12.5 40L11 17.5C11 14.5 12.5 12.5 15.5 12.5Z' fill='url(#t)' stroke='${O}' stroke-width='2.5' stroke-linejoin='round'/>
        <path d='M18.5 29H29.5M24 23.5V34.5M35 25.5L39.5 22.5V35M35.5 35H43.5' fill='none' stroke='#6a2a5a' stroke-width='3.8' stroke-linecap='round' stroke-linejoin='round'/>
        ${shine(19, 16.5, 5, 1.6)}`, grad('k', ['#ffb0d8', '#e0589a']) + grad('t', ['#fffaf6', '#ffe4f0'])),
    // Wins: a gold trophy with handles, a star on it, on a pink base
    trophy: svg(`<path d='M14 14H6C6 26 11 31 18 32M50 14H58C58 26 53 31 46 32' fill='none' stroke='${O}' stroke-width='8' stroke-linecap='round'/>
        <path d='M14 14H6C6 26 11 31 18 32M50 14H58C58 26 53 31 46 32' fill='none' stroke='#ffc21e' stroke-width='4' stroke-linecap='round'/>
        <path d='M13 8H51V22C51 34 42 42 32 42C22 42 13 34 13 22Z' fill='url(#y)' ${ink(3.5)}/><path d='M27 41H37L39 50H25Z' fill='#ffb21e' ${ink(3)}/>
        <rect x='16' y='49' width='32' height='10' rx='3' fill='url(#b)' ${ink(3)}/><path d='${star(32, 23, 8, 3.6)}' fill='#fff' ${ink(2)}/>
        ${shine(19.5, 16, 2.6, 6, 0, 0.7)}${sparkle(56, 7, 4.5, '#fffbe0')}`, GOLD + grad('b', ['#ffa0cc', '#e0488c'])),
    // Upgrade: a fat green arrow pointing up
    up: svg(`<path d='M32 4L59 31L44 31L44 59L20 59L20 31L5 31Z' fill='url(#g)' ${ink(4)}/><path d='M32 11L49 27.5' stroke='#fff' stroke-opacity='.6' stroke-width='3' stroke-linecap='round'/>
        ${shine(25.5, 42, 2.4, 9, 0, 0.4)}${sparkle(55, 50, 4.5, '#fffbe0')}`, grad('g', ['#d0ffa8', '#46e05a', '#1ea83a'])),
    // Inventory: a tote bag with a boba cup on it
    bag: svg(`<path d='M20 24C20 4 44 4 44 24' fill='none' stroke='${O}' stroke-width='6.4' stroke-linecap='round'/><path d='M20 24C20 4 44 4 44 24' fill='none' stroke='#ffd24a' stroke-width='3' stroke-linecap='round'/>
        <path d='M10 24H54L57 56C57 59.5 55 61 51 61H13C9 61 7 59.5 7 56Z' fill='url(#g)' ${ink(3.6)}/><path d='M10 24H54L55 32H9Z' fill='#fff' opacity='.28'/>
        <path d='M24 36H40L38 52Q37.6 54.6 35 54.6H29Q26.4 54.6 26 52Z' fill='#fff8ec' ${ink(2.2)}/><path d='M22 36Q32 30 42 36Z' fill='#ff9ac8' ${ink(2)}/><path d='M33 33L36 24' stroke='#ff5a8a' stroke-width='2.4' stroke-linecap='round'/>
        <circle cx='29' cy='50' r='1.6' fill='#4a2a1a'/><circle cx='33' cy='51' r='1.6' fill='#4a2a1a'/><circle cx='36' cy='49.5' r='1.5' fill='#4a2a1a'/>
        ${shine(14, 33, 1.8, 8, 0, 0.45)}${sparkle(55, 12, 4.4, '#ffe0f4')}`,
    grad('g', ['#ffb0d8', '#e8509a'])),
    // Teleport: a round portal of swirling tea ringed by a striped straw
    portal: svg(`<circle cx='32' cy='32' r='27' fill='${O}'/><circle cx='32' cy='32' r='25' fill='none' stroke='#ff7a9a' stroke-width='7'/><circle cx='32' cy='32' r='25' fill='none' stroke='#fff' stroke-width='7' stroke-dasharray='5.4 5.4'/>
        <circle cx='32' cy='32' r='21.5' fill='url(#p)' stroke='${O}' stroke-width='2.6'/>
        <path d='M32 32m0-2.5a2.5 2.5 0 0 1 2.5 2.5a5.5 5.5 0 0 1-5.5 5.5a8.5 8.5 0 0 1-8.5-8.5a11.5 11.5 0 0 1 11.5-11.5a14.5 14.5 0 0 1 14.5 14.5' fill='none' stroke='#fff6e4' stroke-width='3' stroke-linecap='round'/>
        <circle cx='24' cy='42' r='2.2' fill='#4a2a1a' stroke='#fff' stroke-width='.8'/><circle cx='42' cy='24' r='1.8' fill='#4a2a1a' stroke='#fff' stroke-width='.8'/>
        ${shine(20, 17, 6, 2.4, -38, 0.5)}${sparkle(57, 9, 4.4, '#fffbe0')}`,
    `<radialGradient id='p' cx='.5' cy='.5' r='.6'><stop offset='0' stop-color='#fff0d8'/><stop offset='.5' stop-color='#e0a468'/><stop offset='1' stop-color='#8a4a22'/></radialGradient>`),
    // Sound: a speaker sending out waves; mute: the same with a red cross
    sound: svg(`<path d='M7 23H19L34 9V55L19 41H7Z' fill='url(#s)' ${ink(4)}/>
        <path d='M42 22C46.5 26.5 46.5 37.5 42 42M49 15C57 22 57 42 49 49' fill='none' stroke='${O}' stroke-width='8' stroke-linecap='round'/>
        <path d='M42 22C46.5 26.5 46.5 37.5 42 42M49 15C57 22 57 42 49 49' fill='none' stroke='#fff' stroke-width='4' stroke-linecap='round'/>${shine(14, 27, 3.5, 1.5)}`,
    grad('s', ['#fff4e0', '#ffc070', '#e88a3a'])),
    mute: svg(`<path d='M7 23H19L34 9V55L19 41H7Z' fill='url(#s)' ${ink(4)}/>
        <path d='M41 23L58 41M58 23L41 41' stroke='${O}' stroke-width='9' stroke-linecap='round'/><path d='M41 23L58 41M58 23L41 41' stroke='#ff3a6a' stroke-width='5' stroke-linecap='round'/>${shine(14, 27, 3.5, 1.5)}`,
    grad('s', ['#f0e4d8', '#c8b8a8', '#8a7a6c'])),
    // Music: two beamed notes; music off: the same with a red slash
    music: svg(`<path d='M24 14L52 8V44' fill='none' stroke='${O}' stroke-width='11' stroke-linecap='round' stroke-linejoin='round'/><path d='M24 14L52 8V44M24 26L52 20' fill='none' stroke='#ff9ac8' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/><path d='M24 14V48' stroke='${O}' stroke-width='11' stroke-linecap='round'/><path d='M24 14V48' stroke='#ff9ac8' stroke-width='5' stroke-linecap='round'/>
        <ellipse cx='17' cy='49' rx='9.5' ry='7.5' fill='url(#y)' ${ink(3.4)}/><ellipse cx='45' cy='45' rx='9.5' ry='7.5' fill='url(#y)' ${ink(3.4)}/>${shine(14, 46.5, 3.4, 1.8, -20, 0.7)}${shine(42, 42.5, 3.4, 1.8, -20, 0.7)}`, GOLD),
    musicoff: svg(`<path d='M24 14L52 8V44' fill='none' stroke='${O}' stroke-width='11' stroke-linecap='round' stroke-linejoin='round'/><path d='M24 14L52 8V44M24 26L52 20' fill='none' stroke='#c8b8a8' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/><path d='M24 14V48' stroke='${O}' stroke-width='11' stroke-linecap='round'/><path d='M24 14V48' stroke='#c8b8a8' stroke-width='5' stroke-linecap='round'/>
        <ellipse cx='17' cy='49' rx='9.5' ry='7.5' fill='url(#g)' ${ink(3.4)}/><ellipse cx='45' cy='45' rx='9.5' ry='7.5' fill='url(#g)' ${ink(3.4)}/>
        <path d='M8 8L58 58' stroke='${O}' stroke-width='10' stroke-linecap='round'/><path d='M8 8L58 58' stroke='#ff3a6a' stroke-width='5.4' stroke-linecap='round'/>`, grad('g', ['#f0e4d8', '#9a8a7c'])),
    // Treadmill: a pastel treadmill, a mint belt with pink marks, its handle up behind
    tread: svg(`<path d='M45 8L53 8L51 40' fill='none' stroke='${O}' stroke-width='8' stroke-linecap='round' stroke-linejoin='round'/><path d='M45 8L53 8L51 40' fill='none' stroke='#ffc0e0' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/>
        <rect x='3' y='38' width='58' height='19' rx='9.5' fill='url(#m)' ${ink(4)}/><rect x='9' y='43' width='46' height='9' rx='4.5' fill='#5a3a6a'/>
        <path d='M15 47.5H23M29 47.5H37M43 47.5H49' stroke='#ffb0d8' stroke-width='2.8' stroke-linecap='round'/>
        <path d='M10 24C10 21 12 19 15 19L41 19C44 19 46 21 46 24L46 33C46 35 45 36 43 36L13 36C11 36 10 35 10 33Z' fill='url(#k)' ${ink(3)}/><path d='M19 27.5H23.5M21.2 25.2V29.8M29 25.5L31.5 24V31' fill='none' stroke='#6a2a5a' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'/>`,
    grad('m', ['#d0fff0', '#78e0c0', '#34a88a']) + grad('k', ['#fffaf6', '#ffe0f0'])),
    // (hidden in this game: kept because main.js still binds the race button) a café service bell
    race: svg(`<path d='M12 46C12 28 20 18 32 18C44 18 52 28 52 46Z' fill='url(#r)' ${ink(3.5)}/><rect x='6' y='45' width='52' height='9' rx='4' fill='url(#m)' ${ink(3)}/><rect x='29' y='9' width='6' height='9' rx='3' fill='url(#m)' ${ink(2.6)}/>${shine(22, 30, 3, 7, 20, 0.6)}`,
    grad('r', ['#fff0a8', '#ffc42a', '#e8902a']) + grad('m', ['#fff', '#c8b8d8'])),
    // Codes: a golden ticket
    code: svg(`<path d='M5 17H59V27A5 5 0 0 0 59 37V47H5V37A5 5 0 0 0 5 27Z' fill='url(#t)' ${ink(3.5)}/><path d='M43 20V44' stroke='${O}' stroke-width='2.2' stroke-dasharray='3 3'/>
        <path d='M13 28H34M13 36H27' stroke='#a85a1a' stroke-width='3.2' stroke-linecap='round'/><path d='${star(51, 32, 4.5, 2)}' fill='#ff4a8a' stroke='${O}' stroke-width='1.4'/>${shine(13, 21, 5, 1.5)}`,
    grad('t', ['#fff4a8', '#ffc02a'])),
    // a revive: a pink-red heart
    heart: svg(`<path d='M32 57C14 44 5 34 5 21C5 12 12 6 20 6C26 6 30 9 32 14C34 9 38 6 44 6C52 6 59 12 59 21C59 34 50 44 32 57Z' fill='url(#r)' ${ink(4)}/>
        ${shine(18, 17, 6.5, 3.5, -30, 0.7)}`, grad('r', ['#ffa0b8', '#ff4a78', '#d0204a'])),
    // x2 Speed: a fat gold lightning bolt
    bolt: svg(`<path d='M39 3L11 37H29L22 61L53 24H35Z' fill='url(#y)' ${ink(4)}/><path d='M35 9L19 31' stroke='#fff' stroke-opacity='.7' stroke-width='2.6' stroke-linecap='round'/>${sparkle(54, 49, 5, '#fffbe0')}${sparkle(9, 13, 3.6, '#fffbe0')}`, GOLD),
    // STATS: three bars rising, a gold star over the tallest
    stats: svg(`<rect x='5' y='54' width='54' height='6' rx='3' fill='#c0a0d8' ${ink(2.6)}/><rect x='9' y='34' width='12' height='21' rx='3' fill='url(#a)' ${ink(3)}/><rect x='26' y='24' width='12' height='31' rx='3' fill='url(#b)' ${ink(3)}/><rect x='43' y='14' width='12' height='41' rx='3' fill='url(#c)' ${ink(3)}/>
        <path d='${star(49, 7, 6, 2.6)}' fill='url(#y)' stroke='${O}' stroke-width='2' stroke-linejoin='round'/>${shine(13, 38, 1.4, 4)}${shine(30, 28, 1.4, 5)}${shine(47, 17, 1.4, 6)}`,
    grad('a', ['#ffc0b0', '#ff6a5a']) + grad('b', ['#fff0a0', '#ffc02a']) + grad('c', ['#e8c8ff', '#a068f0']) + GOLD),
    // the Streak: a cheerful flame
    flame: svg(`<path d='M33 3C34 13 46 19 46 36C46 48 40 60 32 60C23 60 17 52 17 42C17 34 21 29 25 25C25 31 28 33 30 32C28 24 29 12 33 3Z' fill='url(#o)' ${ink(3.6)}/>
        <path d='M32 28C33 35 40 39 40 47C40 54 36 58 32 58C27 58 24 54 24 49C24 44 27 41 29 38C30 41 31 42 32 41C31 36 31 32 32 28Z' fill='url(#i)'/>
        <ellipse cx='28.6' cy='48' rx='1.2' ry='1.7' fill='${FACE}'/><ellipse cx='35.6' cy='48' rx='1.2' ry='1.7' fill='${FACE}'/><path d='M30 51.4Q32 53.6 34.2 51.4' fill='none' stroke='${FACE}' stroke-width='1.3' stroke-linecap='round'/>${shine(25, 40, 1.6, 5, 15, 0.5)}`,
    grad('o', ['#ffe04a', '#ff8a2a', '#e8383e']) + grad('i', ['#fffbd0', '#ffd24a'])),
    // the Friend Bonus: a smiling boba cup with a green plus
    friends: svg(`${band('M25 20L30 5', 4.4, '#ff7a9a')}<path d='M9 28C9 14 41 14 41 28Z' fill='url(#l)' ${ink(3)}/><rect x='6' y='26' width='38' height='6' rx='3' fill='#fff' ${ink(2.8)}/>
        <path d='M9 32H41L37 56Q36.6 60 33 60H17Q13.4 60 13 56Z' fill='url(#g)' ${ink(3.3)}/>${[[17, 54], [24, 56], [31, 54], [20, 48.4], [28, 49.6]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.8' fill='#4a2a1a' stroke='${O}' stroke-width='1'/>`).join('')}
        ${kface(25, 41, 0.62)}<circle cx='49' cy='47' r='13' fill='url(#n)' ${ink(3.2)}/><path d='M49 40V54M42 47H56' stroke='#fff' stroke-width='4.4' stroke-linecap='round'/>${shine(15, 40, 1.4, 6, 0, 0.55)}`,
    grad('g', ['#f4d4a8', '#c89860']) + grad('l', ['#fff8ec', '#f0dcc0']) + grad('n', ['#9aff8a', '#18b83a'])),
    // a padlock (the Worlds tile while the next world is shut): a lilac shackle, a honey-gold body, a keyhole
    lock: svg(`${band('M19 31V22C19 8 45 8 45 22V31', 6.4, '#d8c8f4')}<rect x='9' y='28' width='46' height='32' rx='9' fill='url(#b)' ${ink(3.6)}/>
        <circle cx='32' cy='41.6' r='5' fill='${O}'/><path d='M29.6 43.5L28 52.5H36L34.4 43.5Z' fill='${O}'/>${shine(18, 34, 5.5, 2, -10, 0.65)}<rect x='46' y='34' width='3' height='14' rx='1.5' fill='#fff' opacity='.3'/>${sparkle(55, 11, 4.4, '#fffbe0')}`,
    grad('b', ['#fff0a0', '#ffc02a', '#e07a1a'])),
    // the menu button (the three-bar one): candy bars, cream with a lilac shade
    menu: svg(`${[9, 26, 43].map((y) => `<rect x='6' y='${y}' width='52' height='12' rx='6' fill='url(#w)' ${ink(3.6)}/>${shine(15, y + 4, 5, 1.7, 0, 0.8)}`).join('')}${sparkle(56, 8, 4, '#fffbe0')}`,
    grad('w', ['#ffffff', '#e4d8ff', '#bca6ec'])),
    // Trails: a ribbon of strawberry light streaking off to a boba pearl, sparkles along it
    trails: svg(`${band('M5 55C16 55 23 43 31 36C39 29 45 26 51 18', 10, '#ff8ac8')}<path d='M9 52.5C18 51.5 25 42 33 35' fill='none' stroke='#ffd4ee' stroke-width='2.8' stroke-linecap='round'/>
        <circle cx='51' cy='17' r='11' fill='url(#p)' ${ink(3.6)}/><ellipse cx='47.4' cy='12.6' rx='3.6' ry='2.3' fill='#fff' opacity='.85' transform='rotate(-35 47.4 12.6)'/>
        ${sparkle(14, 28, 5, '#fffbe0')}${sparkle(30, 14, 3.6, '#fff')}${sparkle(57, 46, 4.2, '#ffe24a')}${sparkle(38, 53, 3.2, '#fff')}`,
    radial('p', ['#a0683e', '#5a3420', '#2a160c'], 0.38, 0.32, 0.8)),
    // the knocked-out card: a boba cup tipped over, X eyes, spilled pearls and milk tea, dizzy stars
    skull: svg(`<ellipse cx='20' cy='56' rx='17' ry='5' fill='#e8c8a0' ${ink(2.6)}/><ellipse cx='16' cy='55' rx='8' ry='1.8' fill='#fff' opacity='.5'/>
        ${[[10, 49, 4], [21, 52, 4.2], [32, 58, 3.6], [7, 58, 3.4]].map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='#4a2a1a' ${ink(1.8)}/><circle cx='${x - r * 0.3}' cy='${y - r * 0.35}' r='${r * 0.28}' fill='#fff' opacity='.8'/>`).join('')}
        <g transform='translate(-3 4) scale(.9)'><g transform='rotate(-68 40 34)'>${band('M36 14L40 1', 5, '#ff7a9a')}<path d='M24 20C24 5 56 5 56 20Z' fill='#fff8ec' ${ink(3.2)}/><rect x='21' y='18' width='38' height='7' rx='3.5' fill='#fff' ${ink(3)}/>
        <path d='M24 25H56L52 52Q51.6 56 48 56H32Q28.4 56 28 52Z' fill='url(#g)' ${ink(3.5)}/>${[[31, 50], [37, 52], [43, 52], [49, 50], [34, 45]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.8' fill='#4a2a1a' stroke='${O}' stroke-width='1'/>`).join('')}
        <path d='M32 31L38 37M38 31L32 37M42 31L48 37M48 31L42 37' stroke='${FACE}' stroke-width='2.4' stroke-linecap='round'/><path d='M36 43Q40 40 44 43' fill='none' stroke='${FACE}' stroke-width='2' stroke-linecap='round'/><ellipse cx='41.5' cy='45.4' rx='2.2' ry='2.8' fill='#ff7a98' ${ink(1.2)}/>
        <ellipse cx='30' cy='40.5' rx='2.6' ry='1.6' fill='#ff7a98' opacity='.7'/><ellipse cx='50' cy='40.5' rx='2.6' ry='1.6' fill='#ff7a98' opacity='.7'/></g></g>
        ${sparkle(14, 12, 5, '#ffe24a')}${sparkle(30, 6, 3.4, '#fff')}${sparkle(57, 8, 4.4, '#ffe24a')}`,
    grad('g', ['#f4d4a8', '#c89860'])),
    // ----- the upgrades (Topping Bar) -----
    // Bubble Sneakers: a chunky sky-blue sneaker blowing bubbles
    soles: svg(`<path d='M9 20H25L28 29C34 32 48 31 55 40C59 45 58 49 56 51H8V25Q8 20 9 20Z' fill='url(#sk)' ${ink(3.6)}/>
        <path d='M9 38H56L56 51H8Z' fill='#fff' opacity='.0'/><rect x='5' y='47' width='55' height='11' rx='5.5' fill='#fff' ${ink(3.4)}/><path d='M9 52.5H56' stroke='#ff7ab8' stroke-width='3' stroke-linecap='round'/>
        <path d='M33 34L37 40M40 36L43 42M26 29L30 34' stroke='#fff' stroke-width='2.6' stroke-linecap='round'/><path d='M44 42C50 42 54 44 56 47' fill='none' stroke='#fff' stroke-width='2.6' stroke-linecap='round' opacity='.7'/>
        <circle cx='14' cy='12' r='5.6' fill='#e8f8ff' fill-opacity='.8' ${ink(2.2)}/><circle cx='30' cy='9' r='4' fill='#e8f8ff' fill-opacity='.8' ${ink(2)}/><circle cx='22' cy='3.6' r='2.4' fill='#e8f8ff' fill-opacity='.8' ${ink(1.6)}/>
        <path d='M11.6 10.4A3.4 3.4 0 0 1 14 8.6' stroke='#fff' stroke-width='1.4' fill='none' stroke-linecap='round'/>${shine(14, 27, 2.4, 5, 10, 0.55)}${sparkle(55, 14, 4.4, '#fffbe0')}`,
    grad('sk', ['#c0f0ff', '#58b8f4', '#2a78d8'])),
    // Turbo Syrup: a bottle of golden syrup with a lightning label
    feet: svg(`<path d='M19 30C19 23 26 22 26 16V9H38V16C38 22 45 23 45 30V54C45 58.5 42 61 38 61H26C22 61 19 58.5 19 54Z' fill='url(#sy)' ${ink(3.6)}/>
        <rect x='23' y='33' width='18' height='20' rx='3.5' fill='#fff8ec' ${ink(2.6)}/><path d='M33.6 36L27.6 45H31.8L30 51L37 42H32.6Z' fill='url(#y)' ${ink(1.8)}/>
        <rect x='24' y='3' width='16' height='8' rx='3' fill='#ff7ab8' ${ink(3)}/><path d='M27 4.6V9.4M32 4.6V9.4M37 4.6V9.4' stroke='#fff' stroke-width='1.2' stroke-linecap='round' opacity='.6'/>
        ${shine(23, 25, 1.8, 5, 8, 0.7)}<path d='M48 24C50 28 53 30 53 33C53 36 51 37 49 37C47 37 45 36 45 33C45 30 47 28 48 24Z' fill='#ffc040' ${ink(2)}/>${sparkle(55, 8, 4.4, '#fffbe0')}`,
    grad('sy', ['#ffe08a', '#f0a02a', '#c86a14']) + GOLD),
    // Recipe Book: a pink recipe book with a boba cup on the cover and a bookmark
    scholar: svg(`<path d='M12 8C12 6 14 5 16 5H46C48.5 5 50 6.5 50 9V53C50 55.5 48.5 57 46 57H16C13.5 57 12 55.5 12 53Z' fill='url(#bk)' ${ink(3.6)}/>
        <path d='M50 8H55V54H50' fill='#fff8e8' ${ink(2.8)}/><path d='M52.4 14V50' stroke='#e0c898' stroke-width='1'/><path d='M12 54H51V60H17C14 60 12 58 12 56Z' fill='#fff8e8' ${ink(2.8)}/>
        <rect x='12' y='5' width='8' height='52' rx='3' fill='url(#bs)' ${ink(2.6)}/><path d='M16 10V52' stroke='#ffd0e8' stroke-width='1.4' stroke-dasharray='3 3'/>
        <path d='M26 22H42L40 40Q39.6 42.6 37 42.6H31Q28.4 42.6 28 40Z' fill='#fff8ec' ${ink(2.2)}/><path d='M24 22Q34 14 44 22Z' fill='#ffc8e4' ${ink(2)}/><path d='M35 17L38 9' stroke='#ff5a8a' stroke-width='2.4' stroke-linecap='round'/>
        <circle cx='31' cy='37' r='1.6' fill='#4a2a1a'/><circle cx='35' cy='38' r='1.6' fill='#4a2a1a'/><circle cx='38' cy='36.5' r='1.5' fill='#4a2a1a'/><path d='M30 28.6Q33 31 36 28.6' fill='none' stroke='${FACE}' stroke-width='1.4' stroke-linecap='round'/>
        <path d='M43 5V19L46.5 15.6L50 19V5Z' fill='#ffd24a' ${ink(2)}/>${shine(26, 10, 5, 1.4, 0, 0.4)}${sparkle(56, 28, 4.2, '#fffbe0')}`,
    grad('bk', ['#ffa8d0', '#f0589c']) + grad('bs', ['#e0508c', '#a8286a'])),
    // Jelly Boots: a green jelly boot with a wobble
    spring: svg(`<path d='M18 6H38V30C46 32 56 34 58 44C59.5 49 56 53 52 53H12C8 53 6 48 9 44L18 33Z' fill='url(#jb)' ${ink(3.6)}/>
        <path d='M10 47H55L55 53H11Z' fill='#fff' opacity='.55'/><rect x='6' y='50' width='53' height='9' rx='4.5' fill='#fff' ${ink(3.2)}/>
        <path d='M18 14H38' stroke='#fff' stroke-width='3.2' stroke-linecap='round' opacity='.7'/><path d='M22 22Q28 26 34 22' fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' opacity='.7'/>
        ${shine(23, 36, 2.6, 8, 12, 0.65)}<path d='M3 36Q-1 40 3 44M61 28Q65 32 61 36' fill='none' stroke='${O}' stroke-width='2.4' stroke-linecap='round'/>${sparkle(54, 12, 4.4, '#fffbe0')}`,
    grad('jb', ['#d8ffe0', '#70e0a0', '#30b070'])),
    // Long Legs: two long legs in candy-striped socks and little shoes, an up arrow
    reach: svg(`<defs><clipPath id='lg'><rect x='14' y='2' width='13' height='50' rx='5.5'/><rect x='33' y='2' width='13' height='50' rx='5.5'/></clipPath></defs>
        <rect x='14' y='2' width='13' height='50' rx='5.5' fill='#ffd8b8'/><rect x='33' y='2' width='13' height='50' rx='5.5' fill='#ffd8b8'/>
        <g clip-path='url(#lg)'>${[22, 30, 38, 46].map((y, i) => `<rect x='10' y='${y}' width='40' height='4.4' fill='${i % 2 ? '#fff' : '#ff6a9a'}'/>`).join('')}<rect x='10' y='14' width='40' height='4' fill='#ffc0dc' opacity='0'/></g>
        <rect x='14' y='2' width='13' height='50' rx='5.5' fill='none' ${ink(3.4)}/><rect x='33' y='2' width='13' height='50' rx='5.5' fill='none' ${ink(3.4)}/>
        <path d='M11 52H29Q31 52 31 55V59H11Q8 59 8 56Q8 52 11 52Z' fill='url(#sh)' ${ink(3.2)}/><path d='M30 52H48Q50 52 50 55V59H30Q27 59 27 56Q27 52 30 52Z' fill='url(#sh)' ${ink(3.2)}/>
        <path d='M54 24V10M50 14L54 9L58 14' fill='none' stroke='${O}' stroke-width='6.4' stroke-linecap='round' stroke-linejoin='round'/><path d='M54 24V10M50 14L54 9L58 14' fill='none' stroke='#6ae070' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>${shine(18, 10, 1.5, 4, 0, 0.6)}`,
    grad('sh', ['#c0f0ff', '#58b8f4'])),
    // Lucky Pearl: a glossy tapioca pearl with a four-leaf clover
    luck: svg(`<circle cx='32' cy='34' r='25' fill='url(#pe)' ${ink(3.8)}/>${shine(21, 22, 7.4, 3.6, -38, 0.85)}<circle cx='30' cy='15.5' r='1.8' fill='#fff' opacity='.85'/>
        <g transform='translate(34 40)'>${[[0, -5.6], [5.6, 0], [0, 5.6], [-5.6, 0]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='5' fill='#6ae070' ${ink(2)}/>`).join('')}<circle cx='0' cy='0' r='3.2' fill='#8af090'/><path d='M0 8Q2 14 7 17' fill='none' stroke='${O}' stroke-width='4.4' stroke-linecap='round'/><path d='M0 8Q2 14 7 17' fill='none' stroke='#3ab04a' stroke-width='2' stroke-linecap='round'/></g>
        ${sparkle(55, 10, 5, '#fffbe0')}${sparkle(9, 52, 3.6, '#ffe24a')}`,
    radial('pe', ['#a86a4a', '#5a3420', '#2e180e'], 0.34, 0.3, 0.9)),
    // Topping Bag: a drawstring pouch with pearls peeking out
    den: svg(`<path d='M18 24C8 34 6 48 13 55C18 60 46 60 51 55C58 48 56 34 46 24Z' fill='url(#pb)' ${ink(3.6)}/>
        <circle cx='25' cy='17' r='5.6' fill='#4a2a1a' ${ink(2.4)}/><circle cx='34' cy='15' r='5.6' fill='#4a2a1a' ${ink(2.4)}/><circle cx='42' cy='18' r='5' fill='#4a2a1a' ${ink(2.4)}/>
        <circle cx='23.6' cy='15.4' r='1.4' fill='#fff' opacity='.8'/><circle cx='32.6' cy='13.4' r='1.4' fill='#fff' opacity='.8'/>
        <path d='M17 25Q32 31 47 25L46 31Q32 37 18 31Z' fill='url(#y)' ${ink(2.8)}/><path d='M32 33L24 41L27 45L32 38ZM32 33L40 41L37 45L32 38Z' fill='url(#y)' ${ink(2.2)}/><circle cx='32' cy='34' r='3' fill='#ffe48a' ${ink(2)}/>
        <path d='${star(32, 48, 6, 2.8)}' fill='#fff' ${ink(1.8)}/>${shine(15, 42, 1.8, 7, 12, 0.5)}${sparkle(56, 28, 4.2, '#fffbe0')}`,
    grad('pb', ['#ffe0f0', '#ff9ac8', '#e8589a']) + GOLD),
};
// one icon by name (the contact sheets in the tests)
export const iconSvg = (k) => uri(ICONS[k] || ICONS.skull);
export const ICON_NAMES = Object.keys(ICONS);
export function installIcons() {
    const st = document.createElement('style');
    st.textContent = Object.entries(ICONS).map(([k, s]) => `.ic-${k}{background-image:url("${uri(s)}")}`).join('\n');
    document.head.appendChild(st);
}
