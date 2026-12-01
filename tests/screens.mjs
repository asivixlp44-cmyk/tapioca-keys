// Every screen at every size: the HUD (left tiles, right cards, the quest line, the stage bar, the toasts, your Speed, the Level bar, the
// Speed packs), the menu's sheet, each panel, the big moments, both flashes, the touch controls. Measures the boxes for overlaps, things
// cut off, text spilling out of its box, the Boxity corner (top left) and, on touch screens, anything under a thumb's width (44 px), and
// saves a screenshot of each. Run: node tests/screens.mjs [size,size]   (TEST_PORT, VITE_PORT and OUT_DIR move it)
import { startServer, startVite, stopAll, launch, open, qa, shot, sleep, OUT, TEST_PORT } from './lib.mjs';

const ALL = [
    // portrait phones: the sizes of the screen's width
    { name: '390x844', w: 390, h: 844, dpr: 2, touch: true },
    { name: '360x800', w: 360, h: 800, dpr: 2, touch: true },
    { name: '375x667', w: 375, h: 667, dpr: 2, touch: true },
    { name: '412x915', w: 412, h: 915, dpr: 2, touch: true },
    { name: '320x568', w: 320, h: 568, dpr: 2, touch: true },
    // landscape phones
    { name: '844x390', w: 844, h: 390, dpr: 2, touch: true },
    { name: '667x375', w: 667, h: 375, dpr: 2, touch: true },
    { name: '932x430', w: 932, h: 430, dpr: 2, touch: true },
    // tablets, laptops, desktops
    { name: '768x1024', w: 768, h: 1024, dpr: 2, touch: true },
    { name: '1024x768', w: 1024, h: 768, dpr: 2, touch: true },
    { name: '1280x720', w: 1280, h: 720, dpr: 1, touch: false },
    { name: '1366x768', w: 1366, h: 768, dpr: 1, touch: false },
    { name: '1920x1080', w: 1920, h: 1080, dpr: 1, touch: false },
    { name: '1024x600', w: 1024, h: 600, dpr: 1, touch: false },
    { name: '800x600', w: 800, h: 600, dpr: 1, touch: false },
];
const SIZES = process.argv[2] && process.argv[2] !== 'all' ? ALL.filter((s) => process.argv[2].split(',').includes(s.name)) : ALL;
// the HUD's boxes (the stick, DASH and JUMP too: they stay clear of every one of them)
const HUD = ['#bSettings', '#bMore', '#winsBox', '#gemsBox', '#bInvite', '#bRebirth', '#bTrails', '#bShop', '#bSound', '#bWorlds', '#questLine', '#bX2', '#bW2', '#csBox', '#bStats', '#lvBar', '#sp0', '#sp1', '#sp2', '#stick', '#lickBtn', '#jumpBtn', '#tips'];
// the words that come and go: the stage bar, the toasts, the level banner, the big moments, each against everything else on the screen
const TOP = [...HUD, '#wallBar', '#toasts', '#lvlUp'];
const LANE = [...TOP, '#bigText', '#popup', '#winPop'];
const PANELS = [['rebirth'], ['shop', 'toppings'], ['shop', 'upgrades'], ['shop', 'boosts'], ['shop', 'tread'], ['shop', 'gems'], ['shop', 'codes'], ['inv', 'team'], ['inv', 'trails'], ['inv', 'auras'], ['tele', 'stages'], ['tele', 'worlds'], ['worlds'], ['spin'], ['quests'], ['daily'], ['gifts'], ['boards'], ['stats'], ['settings'], ['codes']];
// the boxes on screen: which overlap, what's cut off, what spills out of its box, what a thumb can't hit
const audit = (page, sels, touch) => page.evaluate((list, touch) => {
    const out = { off: [], over: [], corner: [], clip: [], small: [] }, boxes = [], W = innerWidth, H = innerHeight;
    const vis = (e) => { if (!e || e.closest('[hidden]')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width >= 1 && r.height >= 1; };
    for (const s of list) {
        const e = document.querySelector(s);
        if (!vis(e)) continue;
        const r = e.getBoundingClientRect();
        boxes.push({ s, e, l: r.left, t: r.top, r: r.right, b: r.bottom });
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.off.push(s + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        // the Bloxity overlay's corner: top-left stays free
        if (r.left < 100 && r.top < 60) out.corner.push(s);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j], ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
        if (ox > 1.5 && oy > 1.5) out.over.push(a.s + ' x ' + b.s + ' (' + Math.round(ox) + 'x' + Math.round(oy) + ')');
    }
    // text inside its box (a label wider than its tile spills over the border)
    for (const [inner, outer] of [['.mb .ml', '.mb'], ['.mb .lk', '.mb'], ['.mc .ml', '.mc'], ['.rc > b', '.rc'], ['.rc > small', '.rc'], ['.spk b', '.spk'], ['.spk small', '.spk'], ['#lvTxt', '#lvBar'], ['#lvNum', '#lvBar'], ['#powerLine', '#bStats'], ['#multL', '#bStats'], ['#multR', '#bStats'], ['#csMax', '#csBox'], ['#csBox .csT', '#csBox'], ['#wbName', '#wallBar'], ['#wbHp', '#wbOut'], ['#lu1', '#lvlUp'], ['#lu2', '#lvlUp']]) {
        for (const e of document.querySelectorAll(inner)) {
            if (!vis(e)) continue;
            const p = e.closest(outer), r = e.getBoundingClientRect(), q = p.getBoundingClientRect();
            if (r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5) out.clip.push(inner + ' "' + e.textContent.trim().slice(0, 14) + '" ' + [r.left - q.left, q.right - r.right].map(Math.round));
        }
    }
    // touch targets: at least 44 px each way (the HUD's buttons, inputs and tap boxes; the open panel's buttons)
    if (touch) for (const e of document.querySelectorAll('#hud button, #hud input, #hud .tap, #modal button, #modal input, #confirm button')) {
        if (!vis(e) || e.id === 'moreBack') continue;
        const r = e.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) out.small.push((e.id ? '#' + e.id : e.className.split(' ')[0] + '"' + e.textContent.trim().slice(0, 8) + '"') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
    return out;
}, sels, touch);
let bad = 0;
await startServer(TEST_PORT, { QA: '1' });
await startVite();
const browser = await launch();
try {
    for (const S of SIZES) {
        console.log('\n=== ' + S.name);
        const page = await open(browser, 'http://localhost:5803/', { ...S, q: 'low', uid: 'scr' + S.name + Date.now() });
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
        await sleep(600);
        const report = async (tag, sels) => {
            await sleep(450);
            await shot(page, S.name + '-' + tag);
            if (!sels) return;
            const a = await audit(page, sels, S.touch);
            const msg = [...a.off.map((x) => 'CUT ' + x), ...a.over.map((x) => 'OVER ' + x), ...a.corner.map((x) => 'CORNER ' + x), ...a.clip.map((x) => 'CLIP ' + x), ...a.small.map((x) => 'SMALL ' + x)];
            if (msg.length) { bad += msg.length; console.log('  ' + tag + ': ' + msg.join(' · ')); } else console.log('  ' + tag + ': clean');
        };
        // the world's own scene behind it: the HUD fresh, then with Wins, Gems, a spin, a gift waiting, a quest done
        await report('hud', HUD);
        await qa(page, () => { window.__qa.give({ wins: 3000, gems: 200, playSecs: 200, best: 2, spins: 2, lv: 9, allPals: true }); });
        await sleep(300);
        await report('hud2', HUD);
        // big numbers (a long Wins count and Gems, a long Speed): nothing overlaps
        await qa(page, () => { window.__qa.give({ wins: 12345678, gems: 12345, rebirths: 2 }); });
        await sleep(2600);
        await report('hud-big', HUD);
        // the small "Reconnecting…" sign (a bad connection): hanging from the top edge, whole on the screen, clear of Boxity's corner (top left)
        {
            const r = await page.evaluate(() => { const e = document.querySelector('#netSign'); e.hidden = false; const b = e.getBoundingClientRect(); e.hidden = true; return { l: b.left, r: b.right, t: b.top, b: b.bottom, W: innerWidth }; });
            if (r.l < 4 || r.r > r.W - 4 || r.t < -1 || (r.l < 100 && r.t < 60)) { bad++; console.log('  reconnecting sign: off screen or in the corner ' + JSON.stringify(r)); } else console.log('  reconnecting sign: ' + Math.round(r.l) + '-' + Math.round(r.r) + ' of ' + r.W + ', ' + Math.round(r.b) + ' px tall');
        }
        // the menu (three bars): its sheet open, a badge on it, each cell inside the screen
        await qa(page, () => window.__qa.ui.moreSet(true));
        await sleep(250);
        await report('menu', ['#bSettings', '#bMore', '#moreMenu']);
        const cells = await page.evaluate(() => [...document.querySelectorAll('#moreMenu .mc')].map((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.top >= -1; }));
        if (cells.length !== 9 || cells.some((c) => !c)) { bad++; console.log('  menu: ' + cells.length + ' cells, not all on screen ' + JSON.stringify(cells)); }
        await qa(page, () => window.__qa.ui.moreSet(false));
        // the Worlds tile: shut (what it wants), then open
        await qa(page, () => { window.__qa.give({ rebirths: 0 }); window.__qa.S.rebirths = 0; window.__qa.S.bests = {}; window.__qa.ui.updateHud(); });
        await sleep(200);
        const lockTxt = await page.evaluate(() => ({ locked: document.querySelector('#bWorlds').classList.contains('locked'), need: document.querySelector('#worldNeed').textContent, word: document.querySelector('#worldTxt').textContent }));
        if (!lockTxt.locked) { bad++; console.log('  worlds tile: not shut with no rebirths ' + JSON.stringify(lockTxt)); } else console.log('  worlds tile shut: "' + lockTxt.need + ' ' + lockTxt.word + '"');
        await report('worlds-shut', HUD);
        await qa(page, () => { window.__qa.give({ openWorlds: true }); });
        await sleep(600);
        await report('worlds-open', HUD);
        // each panel, inside the screen, its buttons a thumb's width
        for (const [k, t] of PANELS) {
            await qa(page, (a) => { window.__qa.close(); window.__qa.panel(a.k, a.t); }, { k, t });
            await sleep(120);
            await shot(page, S.name + '-panel-' + k + (t ? '-' + t : ''));
            const fit = await page.evaluate(() => { const p = document.querySelector('#modal .panel'); if (!p) return 'none'; const r = p.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? '' : 'CUT ' + [r.left, r.top, r.right, r.bottom].map(Math.round); });
            const sm = S.touch ? (await audit(page, [], true)).small.filter((x) => !/^#(bSettings|bMore)/.test(x)) : [];
            const msg = [fit, ...sm.slice(0, 4).map((x) => 'SMALL ' + x)].filter(Boolean);
            if (msg.length) { bad += msg.length; console.log('  ' + k + (t ? '/' + t : '') + ': ' + msg.join(' · ')); }
        }
        await qa(page, () => window.__qa.close());
        // in a stage: the stage bar, with two toasts under it; then the Level Up banner over the quest line
        const zStage = await qa(page, () => window.__qa.wallZ(1) - 10);
        await qa(page, (z) => { window.__qa.teleport(0, 0, z, Math.PI); }, zStage);
        await sleep(1200);
        await qa(page, () => { const u = window.__qa.ui; u.toast('🏆 +12 Wins banked!', '#ffe24a'); u.toast('🎯 Quest done! + 3 💎', '#7dff6b'); });
        await report('stage', TOP);
        await qa(page, () => window.__qa.ui.levelUp(13, 14));
        await report('level', TOP);
        await sleep(2400);
        // the big moments, one at a time in their lane, with two toasts up
        for (const [tag, say] of [['big', "t.bigText('EVERY STEP IS +5 SPEED!', '#ffe24a')"], ['popup', "t.popup('🔄', 'REBIRTH 12!', 'Every step now gives x7 Speed', '#e0a8ff')"], ['wins', 't.winPop(12345)']]) {
            await page.evaluate("(() => { const t = window.__qa.ui; t.toast('👟 Run up the Boba Run! Pearls roll, Slurpzilla slurps. Every pad: Wins!', '#fff'); t.toast('🏆 +12 Wins · first time through: x3!', '#ffe24a'); " + say + '; })()');
            await sleep(500);
            // (a phone under 600 px tall has no room under the stage bar and the toasts for a big moment: there they dim while it shows, and may touch it)
            await report('lane-' + tag, S.h < 600 ? LANE.filter((x) => x !== '#toasts' && x !== '#wallBar') : LANE);
            await sleep(2600);
        }
        // the two flashes: a knock-out (SPLAT!, then SLURP!) and a To-Go pad paying (the golden +N WINS)
        for (const why of ['ball', 'chase']) {
            await qa(page, (w) => window.__qa.ui.knockFlash(w), why);
            await sleep(170);
            await shot(page, S.name + '-knock-' + why);
            await sleep(600);
        }
        // (measured in the page at the moment the words hold, before the screenshot: they fly off into the counter a moment later)
        const gfit = await page.evaluate(async () => { window.__qa.ui.returnFlash(12345); await new Promise((r) => setTimeout(r, 480)); const e = document.querySelector('#goldBox'); const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 ? '' : 'CUT ' + [r.left, r.top, r.right, r.bottom].map(Math.round); });
        await shot(page, S.name + '-togo');
        if (gfit) { bad++; console.log('  to-go flash: ' + gfit); } else console.log('  to-go flash: inside the screen');
        await sleep(1500);
        // on a treadmill
        await qa(page, () => { window.__qa.tpPost(0); });
        await sleep(900);
        await report('tread', HUD);
        // typing a Max Speed: the keys go to the box (the runner stays put), Enter sets it
        const cs = await page.evaluate(async () => {
            const q = window.__qa, box = document.querySelector('#csIn'), z0 = q.state().z;
            box.focus(); box.value = '';
            return { z0, focused: document.activeElement === box, numeric: box.inputMode === 'numeric' };
        });
        await page.keyboard.type('12');
        await page.keyboard.down('KeyW'); await sleep(400); await page.keyboard.up('KeyW');
        await page.keyboard.press('Enter');
        await sleep(300);
        const cs2 = await qa(page, () => ({ z: window.__qa.state().z, walk: window.__qa.state().walk, cs: window.__qa.state().cs, val: document.querySelector('#csIn').value }));
        const csOk = cs.focused && cs.numeric && Math.abs(cs2.z - cs.z0) < 0.5 && cs2.walk === 12;
        if (!csOk) { bad++; console.log('  max speed: FAIL ' + JSON.stringify({ ...cs, ...cs2 })); } else console.log('  max speed: typed 12, walking ' + cs2.walk + ', stood still');
        await qa(page, () => { const b = document.querySelector('#csIn'); b.value = '999'; b.dispatchEvent(new Event('change')); });
        await sleep(300);
        // the last door of a world passed: the WORLD ESCAPED card in the middle (the card itself measured against the screen's edges)
        await qa(page, () => { const q = window.__qa; q.close(); q.ui.escapedResults({ w: 0, wins: 125, next: 1, open: false, reb: 1 }); });
        await sleep(700);
        await shot(page, S.name + '-escaped');
        const fit = await page.evaluate(() => { const p = document.querySelector('#modal .panel'); if (!p) return 'no card'; const r = p.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? '' : 'cut off ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round)); });
        if (fit) { bad++; console.log('  escaped card: ' + fit); } else console.log('  escaped card: clean');
        await qa(page, () => window.__qa.close());
        const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
        if (errs.length) { bad += errs.length; console.log('  errors:', errs.slice(0, 4)); }
        await page.close();
    }
} catch (e) { console.error(e); bad++; } finally { await browser.close(); stopAll(); }
console.log('\n' + (bad ? bad + ' problems' : 'all clean') + '; shots in', OUT);
process.exit(bad ? 1 : 0);
