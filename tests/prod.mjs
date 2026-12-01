// The production build with real input only: no QA hooks, the keyboard, mouse and touch as a player uses them, the game's own words
// on screen as the only way to know what happened. The new HUD: the tiles, the cards, the Max Speed box, the menu (three bars) and its
// sheet, every panel, a code typed in, the Shop's tabs (a topping, an upgrade, the treadmills), the Teleport to a treadmill, a phone's
// thumbs (the stick, DASH, a tap with a thumb still on the stick). Run: node tests/prod.mjs (it builds first)
import { execSync } from 'node:child_process';
import { startServer, stopAll, launch, open, sleep, shot, ROOT, TEST_PORT } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const parse = (t) => { const n = parseFloat(String(t).replace(/,/g, '')); return /K$/.test(t) ? n * 1000 : /M$/.test(t) ? n * 1e6 : /B$/.test(t) ? n * 1e9 : n; };
const num = async (page, sel) => parse(await text(page, sel));
const visible = (page, sel) => page.$eval(sel, (e) => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).catch(() => false);
const toasts = (page) => page.$eval('#toasts', (e) => e.textContent);
const center = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
async function waitFor(fn, secs, every) { const t0 = Date.now(); while (Date.now() - t0 < secs * 1000) { const v = await fn(); if (v) return v; await sleep(every || 150); } return null; }
const modalUp = (page) => page.$eval('#modal', (e) => !e.hidden && !!e.querySelector('.panel'));
const title = (page) => page.$eval('#modal .panel h2 .tt', (e) => e.textContent).catch(() => '');
const closeModal = async (page) => { if (await page.$eval('#modal', (e) => !e.hidden)) { await page.click('#modal [data-close]').catch(() => {}); await sleep(250); } };
const menuUp = (page) => visible(page, '#moreMenu');
// Speed as the HUD shows it, every change (the steps), from now on
const watchSpeed = (page) => page.evaluate(() => {
    window.__sp = [];
    const el = document.querySelector('#powerVal');
    if (window.__spObs) window.__spObs.disconnect();
    window.__spObs = new MutationObserver(() => window.__sp.push(el.textContent));
    window.__spObs.observe(el, { childList: true, characterData: true, subtree: true });
});
const speedSeen = (page) => page.evaluate(() => window.__sp.splice(0));
// how many steps that was (each puts Speed up by about 20; the server's word on it changes nothing you can see)
const stepsIn = (list, from) => list.map(parse).filter((v, i, a) => v - (i ? a[i - 1] : from) >= 0.5).length;
// every box of the HUD that a thumb or a pointer is meant to hit: its size (a thumb's width at least on a phone)
const hudTargets = (page) => page.evaluate(() => [...document.querySelectorAll('#hud button, #hud input, #hud .tap')].filter((e) => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, w: Math.round(r.width), h: Math.round(r.height) }; }));
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
const rects = (page, sels) => page.evaluate((list) => Object.fromEntries(list.map((s) => { const e = document.querySelector(s); if (!e || e.closest('[hidden]')) return [s, null]; const r = e.getBoundingClientRect(); return [s, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }]; })), sels);

// always this code, not a build left over from before
execSync('npm run build', { cwd: ROOT, stdio: 'ignore' });
await startServer(TEST_PORT, {});
const browser = await launch();
try {
    console.log('--- desktop, keyboard and mouse');
    const url = 'http://localhost:' + TEST_PORT + '/';
    const page = await open(browser, url, { w: 1280, h: 720, uid: 'prod' + Date.now() });
    console.log('  load + join', page.loadSecs, 's');
    check(await page.evaluate(() => !window.__qa), 'no QA hooks in the build');
    check(await visible(page, '#hud') && await visible(page, '#menuGrid') && await visible(page, '#botArea') && await visible(page, '#topBtns'), 'no start menu: straight in the world, the HUD up');
    check(!(await page.$('#revive')) && !(await page.$('#runBox')) && !(await visible(page, '#dark')) && !(await visible(page, '#darkBar')), 'no death card, no run box, no Sugar Rush overlay');
    check(/^\d+ Speed$/.test((await text(page, '#powerLine')).trim()) && /^Level 1$/.test(await text(page, '#lvTxt')) && /^Top: 16$/.test(await text(page, '#csMax')) && /^x1\.1$/.test(await text(page, '#mStreak')) && /^\+0%$/.test(await text(page, '#mItems')) && /^0 \/ 20$/.test(await text(page, '#lvNum')), 'the HUD\'s words: "' + (await text(page, '#powerLine')).trim() + '", "' + await text(page, '#lvTxt') + '", "' + await text(page, '#lvNum') + '", "' + await text(page, '#csMax') + '", streak ' + await text(page, '#mStreak'));
    const labels = await page.$$eval('#menuGrid .mb', (e) => e.map((x) => x.id + ':' + x.textContent.replace(/\s+/g, ' ').trim()));
    check(labels.length === 6 && /INVITE/.test(labels[0]) && /Rebirth/.test(labels[1]) && /Trails/.test(labels[2]) && /Shop/.test(labels[3]) && /Sound/.test(labels[4]) && /REBIRTH/.test(labels[5]), 'six tiles: ' + labels.join(' | '));
    check(await page.$eval('#bWorlds', (e) => e.classList.contains('locked')), 'the Worlds tile is shut with a padlock: "' + await text(page, '#worldNeed') + ' ' + await text(page, '#worldTxt') + '"');
    const quest0 = (await text(page, '#questLine')).trim();
    check(quest0.length > 3 && !/undefined|NaN/.test(quest0), 'the quest line says what to do: "' + quest0 + '"');
    check(!(await visible(page, '#stick')) && !(await visible(page, '#jumpBtn')) && await visible(page, '#lickBtn'), 'a keyboard: no stick, no JUMP button, DASH there');
    // what a step is worth: all your boosts (x1.1 to start: day 1 of the Streak)
    const boost = parseFloat((await text(page, '#mStreak')).slice(1)) || 1;
    await sleep(1200);
    // the first thing: running is Speed, +1 a step times all your boosts
    await watchSpeed(page);
    const p0 = await num(page, '#powerVal');
    await page.keyboard.down('KeyW');
    await sleep(1600);
    const p1 = await num(page, '#powerVal');
    const seen = await speedSeen(page);
    const deltas = seen.map(parse).map((v, i, a) => v - (i ? a[i - 1] : p0)).filter((d) => d > 0).sort((a, b) => a - b);
    // (the HUD shows whole Speed: +1.1 a step shows as +1 or +2, so the steps' mean is what's worth)
    const med = deltas.length ? Math.round(deltas.reduce((a, d) => a + d, 0) / deltas.length * 100) / 100 : 0;
    check(p1 >= p0 + 3 && med >= 0.8 * boost && med <= 1.6 * boost, 'W: running, every step +' + med + ' Speed (all your boosts x' + boost + '; ' + deltas.length + ' steps in 1.6 s): ' + await text(page, '#powerVal'));
    await page.keyboard.up('KeyW');
    const bar = await page.$eval('#lvFill', (e) => e.style.transform);
    check(/scaleX\(0\.\d+\)/.test(bar) && !/scaleX\(0\.000\)/.test(bar), 'the Level bar moves with the steps: ' + bar + ' (' + await text(page, '#lvNum') + ')');
    const quest1 = (await text(page, '#questLine')).trim();
    const q0 = quest0.match(/\((\d+)\/(\d+)\)/), q1 = quest1.match(/\((\d+)\/(\d+)\)/);
    check(!q0 || (q1 && +q1[1] >= +q0[1]), 'the quest line counts: "' + quest0 + '" then "' + quest1 + '"');
    await shot(page, 'prod-hud');
    // Max Speed: home, typed into (the runner stays put), then a walk: slower, by the steps it takes
    await page.keyboard.press('KeyR');
    await sleep(1500);
    const walkRate = async (secs) => { await watchSpeed(page); const v0 = await num(page, '#powerVal'); await page.keyboard.down('KeyW'); await sleep(secs * 1000); await page.keyboard.up('KeyW'); await sleep(150); return stepsIn(await speedSeen(page), v0) / secs; };
    const fast = await walkRate(1.5);
    const max0 = await text(page, '#csMax');
    await page.keyboard.press('KeyR'); await sleep(1500);
    await page.click('#csIn', { clickCount: 3 });
    const s0 = await num(page, '#powerVal');
    await page.keyboard.type('8');
    await page.keyboard.down('KeyW'); await sleep(900); await page.keyboard.up('KeyW');
    const s1 = await num(page, '#powerVal');
    const typed = await page.$eval('#csIn', (e) => e.value);
    await page.keyboard.press('Enter');
    await sleep(300);
    check(s1 === s0 && typed === '8', 'typing in the Max Speed box (W too): the runner doesn\'t move (' + s0 + ' → ' + s1 + '), the box says ' + typed);
    check((await page.$eval('#csIn', (e) => e.value)) === '8' && /Walking speed: 8/.test(await toasts(page)), 'Enter: walking at 8 (' + max0 + ')');
    const slow = await walkRate(1.5);
    check(slow > 0 && slow < fast * 0.7, 'and it walks slower: ' + slow.toFixed(1) + ' steps a second, against ' + fast.toFixed(1) + ' at the top');
    await page.click('#csIn', { clickCount: 3 });
    await page.keyboard.type('999');
    await page.click('#csOk');
    await sleep(300);
    const top = (await text(page, '#csMax')).match(/\d+/)[0];
    check((await page.$eval('#csIn', (e) => e.value)) === top, '999 and OK: back to the top: "' + await page.$eval('#csIn', (e) => e.value) + '" of ' + top);
    // the menu (three bars): the sheet opens, nine cells; Escape puts it away; so does a click on the world; each cell opens its panel
    await page.click('#bMore'); await sleep(300);
    const cells = await page.$$eval('#moreMenu .mc', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    check(await menuUp(page) && cells.length === 9, 'the menu opens its sheet: ' + cells.join(', '));
    await shot(page, 'prod-menu');
    await page.keyboard.press('Escape'); await sleep(250);
    check(!(await menuUp(page)) && !(await modalUp(page)), 'Escape puts the sheet away (and opens nothing)');
    await page.click('#bMore'); await sleep(250);
    await page.mouse.click(640, 420); await sleep(250);
    check(!(await menuUp(page)) && !(await modalUp(page)), 'a click anywhere else puts it away');
    let cellsOk = true;
    for (const [id, re] of [['#mDaily', /Daily/], ['#mGifts', /Playtime/], ['#mSpin', /Wheel/], ['#mQuests', /Quests/], ['#mCodes', /Codes/], ['#mInv', /Inventory/], ['#mStats', /Stats/], ['#mBoards', /Leaderboards/], ['#mTele', /Teleport/]]) {
        await page.click('#bMore'); await sleep(200);
        await page.click(id); await sleep(300);
        const t = await title(page);
        if (!(await modalUp(page)) || !re.test(t) || (await menuUp(page))) { check(false, id + ' opens its panel (' + t + ') and the sheet goes'); cellsOk = false; }
        await closeModal(page);
    }
    check(cellsOk, 'every cell of the menu opens its panel, the sheet away behind it');
    // a code typed in (the menu's Codes cell): some Wins to spend
    await page.click('#bMore'); await sleep(200);
    await page.click('#mCodes'); await sleep(300);
    await page.type('#codeIn', 'boba'); await page.keyboard.press('Enter'); await sleep(600);
    check(/Code redeemed/.test(await toasts(page)), 'a code typed in (Menu, Codes): ' + ((await toasts(page)).match(/Code redeemed[^🏆🎯✅]*/) || [''])[0]);
    await closeModal(page);
    await page.click('#bMore'); await sleep(200);
    await page.click('#mCodes'); await sleep(300);
    await page.type('#codeIn', 'pearls'); await page.keyboard.press('Enter'); await sleep(600);
    await closeModal(page);
    // the tiles: each opens its panel, its X closes it
    let tilesOk = true;
    for (const [id, re, tab] of [['#bRebirth', /Rebirth/], ['#bTrails', /Inventory/, 'Trails'], ['#bShop', /Shop/, 'Toppings'], ['#bWorlds', /Worlds/], ['#bSettings', /Settings/], ['#gemsBox', /Shop/, 'Boosts'], ['#winsBox', /Leaderboards/], ['#bStats', /Stats/], ['#questLine', /Quests/]]) {
        await page.click(id); await sleep(250);
        const t = await title(page), on = await page.$eval('#modal .tab.on', (e) => e.textContent).catch(() => '');
        if (!(await modalUp(page)) || !re.test(t) || (tab && !on.includes(tab))) { check(false, id + ' opens ' + re + (tab ? ' on ' + tab : '') + ': "' + t + '" "' + on + '"'); tilesOk = false; }
        const tabs = await page.$$eval('#modal [data-tab]', (e) => e.map((x) => x.dataset.tab));
        for (const tb of tabs) {
            await page.click('#modal [data-tab="' + tb + '"]'); await sleep(150);
            if (!(await page.$eval('#modal [data-tab="' + tb + '"]', (e) => e.classList.contains('on')))) { check(false, id + ': its ' + tb + ' tab'); tilesOk = false; }
        }
        await page.click('#modal [data-close]'); await sleep(160);
        if (await page.$eval('#modal', (e) => !e.hidden)) { check(false, id + ': its X closes it'); tilesOk = false; }
    }
    check(tilesOk, 'every tile and counter opens its panel (every tab of the Shop, Inventory, Teleport too), its X closes it');
    // the Shop: an upgrade (a tab), a topping (the Toppings tab), the treadmills (the Treadmills tab)
    await page.click('#bShop'); await sleep(300);
    await page.click('#modal [data-tab="upgrades"]'); await sleep(200);
    const ub = await page.$('#modal [data-act="upgrade"].g-green');
    if (ub) await ub.click();
    check(!!ub && !!(await waitFor(async () => /Upgraded/.test(await toasts(page)), 4)), 'an upgrade bought on the Shop\'s Upgrades tab');
    await page.click('#modal [data-tab="toppings"]'); await sleep(250);
    const buy = await page.$('#modal [data-act="item"].g-green');
    if (buy) await buy.click();
    const bought = await waitFor(async () => /\+[1-9]\d*%/.test(await text(page, '#mItems')), 4);
    await sleep(500);
    await shot(page, 'prod-shop');
    check(!!buy && !!bought, 'a topping bought on the Toppings tab: Items Boost ' + await text(page, '#mItems'));
    await page.click('#modal [data-tab="tread"]'); await sleep(250);
    const rows = await page.$$eval('#modal .row', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    check(rows.length >= 6 && rows.some((r) => /Open/.test(r)), 'the Treadmills tab: ' + rows.length + ' treadmills, the first open: ' + (rows.find((r) => /Open/.test(r)) || '').slice(0, 50));
    const gemBtn = await page.$('#modal [data-act="post"]');
    if (gemBtn) { await gemBtn.click(); await sleep(500); }
    const broke = await page.$eval('#confirm', (e) => !e.hidden && /Not enough Gems/.test(e.textContent)).catch(() => false);
    check(!!gemBtn && broke, 'a Gem treadmill without the Gems: asks for them ("Not enough Gems")');
    await page.click('#confirm [data-no]').catch(() => {}); await sleep(200);
    await closeModal(page);
    // Sound: the music off by its tile, on again
    const snd0 = await page.$eval('#soundIc', (e) => e.className);
    await page.click('#bSound'); await sleep(250);
    const snd1 = await page.$eval('#soundIc', (e) => e.className);
    check(snd1 !== snd0 && /Music off/.test(await toasts(page)), 'Sound: the music off by its tile (' + snd1 + ')');
    await page.click('#bSound'); await sleep(250);
    check((await page.$eval('#soundIc', (e) => e.className)) === snd0, 'and on again');
    // INVITE: the link copied (or shown, where a page may not touch the clipboard)
    await page.click('#bInvite'); await sleep(600);
    check(/Invite link copied/.test(await toasts(page)) || await page.$eval('#confirm', (e) => !e.hidden && /Invite friends/.test(e.textContent)).catch(() => false), 'INVITE: the link copied, or shown');
    await page.click('#confirm [data-no]').catch(() => {}); await sleep(200);
    // the cards: x2 Speed, x2 Wins, a +SPEED button: each asks first (Gems)
    await page.click('#bX2'); await sleep(250);
    const x2q = await page.$eval('#confirm', (e) => !e.hidden && /2X SPEED/.test(e.textContent));
    await page.click('#confirm [data-no]').catch(() => {}); await sleep(200);
    check(x2q && await page.$eval('#confirm', (e) => e.hidden), '2X SPEED asks first; Cancel');
    await page.click('#bW2'); await sleep(250);
    const w2q = await page.$eval('#confirm', (e) => !e.hidden && /x2 WINS/.test(e.textContent));
    await page.click('#confirm [data-no]').catch(() => {}); await sleep(200);
    check(w2q && await page.$eval('#confirm', (e) => e.hidden), 'x2 WINS asks first; Cancel');
    const spL = (await text(page, '#sp0')).trim();
    await page.click('#sp0'); await sleep(250);
    const spq = await page.$eval('#confirm', (e) => !e.hidden && /SPEED/.test(e.textContent) && /💎/.test(e.textContent));
    await page.click('#confirm [data-no]').catch(() => {}); await sleep(200);
    check(/\+[\d.,]+[KMBT]? Speed/i.test(spL) && spq && await page.$eval('#confirm', (e) => e.hidden), 'a +SPEED button ("' + spL.replace(/\s+/g, ' ') + '") asks first, for Gems; Cancel');
    // the wheel (the menu's Wheel cell), if a spin is waiting
    await page.click('#bMore'); await sleep(200);
    await page.click('#mSpin'); await sleep(300);
    const canSpin = await page.$eval('#modal [data-act="spin"]', (e) => !e.disabled).catch(() => false);
    if (canSpin) { await page.click('#modal [data-act="spin"]'); await sleep(3900); check(/YOU WON/.test(await text(page, '#popT')), 'the wheel by its button: ' + await text(page, '#popS')); } else console.log('  --  no spin waiting for a new player');
    await closeModal(page);
    // Teleport's Train stop: to your best treadmill and onto the belt by itself; it runs by itself, faster holding SHIFT
    await page.click('#bMore'); await sleep(200);
    await page.click('#mTele'); await sleep(300);
    await page.click('#modal [data-act="tp"][data-k="-2"]');
    await sleep(300);
    { const y = await page.$('#confirm:not([hidden]) [data-yes]'); if (y) await y.click(); }
    check(/To your best treadmill/.test(await toasts(page)), 'Teleport, Train: ' + ((await toasts(page)).match(/To your best treadmill!?/) || [''])[0]);
    await sleep(3200);
    const sp1 = await num(page, '#powerVal');
    await sleep(1500);
    const spA = await num(page, '#powerVal');
    await sleep(1500);
    const sp2 = await num(page, '#powerVal');
    const idle = Math.min(spA - sp1, sp2 - spA) / 1.5;
    check(sp2 > sp1 + 8, 'onto the belt by itself: it runs by itself (' + sp1 + ' → ' + sp2 + ')');
    check(/SPRINT/.test(await text(page, '#lickTxt')), 'on the belt DASH says SPRINT');
    await page.keyboard.down('ShiftLeft'); await sleep(2000); await page.keyboard.up('ShiftLeft');
    const sp3 = await num(page, '#powerVal');
    check((sp3 - sp2) / 2 > idle * 1.4, 'holding SHIFT sprints: ' + ((sp3 - sp2) / 2).toFixed(1) + ' a second, against ' + idle.toFixed(1));
    await shot(page, 'prod-tread');
    // the daily reward (the menu's Daily cell); claim it with its button
    await page.click('#bMore'); await sleep(200);
    await page.click('#mDaily'); await sleep(300);
    const canDaily = await page.$eval('#modal [data-act="daily"]', (e) => !e.disabled).catch(() => false);
    if (canDaily) { await page.click('#modal [data-act="daily"]'); await sleep(600); check(/Next reward/.test(await page.$eval('#modal', (e) => e.textContent)), 'the daily reward claimed by its button'); } else check(false, 'a daily reward to claim');
    await closeModal(page);
    check(page.errors.length === 0, 'no console errors: ' + JSON.stringify(page.errors.slice(0, 4)));
    await page.close();

    console.log('--- what the game tells Bloxity (an SDK stand-in)');
    const STUB = 'window.__log = []; window.Legion = { SDK: { init() { window.__log.push("init"); }, portal: { isEmbeddedInLegion() { return false; } }, game: { loadingStep() {}, updateRoom(r) { window.__log.push(r ? "room:yes" : "room:no"); }, loadingEnd() { window.__log.push("loadingEnd"); window.__startHidden = document.querySelector("#start").hidden; } }, on() {}, off() {} } };';
    const sdkPage = await open(browser, url, { w: 1280, h: 720, uid: 'prodsdk' + Date.now(), sdkStub: STUB });
    await sleep(800);
    const lg = await sdkPage.evaluate(() => window.__log);
    check(lg.filter((x) => x === 'loadingEnd').length === 1, 'loadingEnd() is called once: ' + lg.join(', '));
    check(lg.indexOf('room:yes') >= 0 && lg.indexOf('room:yes') < lg.indexOf('loadingEnd'), 'after it has joined a server, with no menu in between');
    check(await sdkPage.evaluate(() => window.__startHidden === true), 'with the loading screen already gone');
    check(sdkPage.errors.length === 0, 'no console errors: ' + JSON.stringify(sdkPage.errors.slice(0, 4)));
    await sdkPage.close();

    console.log('--- a phone in portrait, touch only');
    const ph = await open(browser, url, { w: 390, h: 844, dpr: 2, touch: true, uid: 'prodph' + Date.now() });
    console.log('  load + join', ph.loadSecs, 's');
    await sleep(1500);
    check(await visible(ph, '#stick') && await visible(ph, '#lickBtn') && await visible(ph, '#jumpBtn'), 'the stick, DASH and JUMP are there');
    const small = (await hudTargets(ph)).filter((t) => t.w < 43.5 || t.h < 43.5);
    check(small.length === 0, 'every button is a thumb wide at least (44 px): ' + (small.length ? JSON.stringify(small.slice(0, 4)) : 'all of them'));
    // the thumbs' controls stay clear of every box of the HUD
    {
        const ids = ['#stick', '#lickBtn', '#jumpBtn'], others = ['#bSettings', '#bMore', '#winsBox', '#gemsBox', '#bInvite', '#bRebirth', '#bTrails', '#bShop', '#bSound', '#bWorlds', '#questLine', '#bX2', '#bW2', '#csBox', '#bStats', '#lvBar', '#sp0', '#sp1', '#sp2'];
        const R = await rects(ph, [...ids, ...others]), hits = [];
        for (const a of ids) for (const b of others) if (R[a] && R[b] && overlap(R[a], R[b])) hits.push(a + ' x ' + b);
        check(hits.length === 0, 'the stick, DASH and JUMP clear of the HUD (390x844)' + (hits.length ? ': ' + hits.join(', ') : ''));
    }
    const stick = await ph.$eval('#stick', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
    const cdp = await ph.createCDPSession();
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const tapAt = async (p, id) => { await touch('touchStart', [{ x: p.x, y: p.y, id }]); await sleep(50); await touch('touchEnd', []); };
    // the thumbs: the stick (id 1, pushed up), DASH held (id 2)
    const th = { dx: 0, dy: -stick.r };
    const thumbs = () => [{ x: stick.x + th.dx, y: stick.y + th.dy, id: 1 }];
    const pw0 = await num(ph, '#powerVal');
    await touch('touchStart', [{ x: stick.x, y: stick.y, id: 1 }]);
    await touch('touchMove', thumbs());
    await sleep(1500);
    check(await num(ph, '#powerVal') >= pw0 + 3, 'the stick runs, and every step is Speed: ' + await text(ph, '#powerVal'));
    // a thumb on the stick, the other on DASH (a touch list: a new finger in it goes down; touchEnd lifts the fingers it lists)
    const lb = await center(ph, '#lickBtn');
    await touch('touchMove', [...thumbs(), { x: lb.x, y: lb.y, id: 2 }]);
    await sleep(60);
    const f0 = await ph.$eval('#lickFill', (e) => e.style.transform);
    await touch('touchEnd', [{ x: lb.x, y: lb.y, id: 2 }]);
    await sleep(100);
    check(/scaleY\(0\.[0-8]/.test(await ph.$eval('#lickFill', (e) => e.style.transform)) || /scaleY\(0\.[0-8]/.test(f0), 'DASH with a thumb still on the stick: the button empties and fills back');
    await touch('touchEnd', []);
    // no page scroll or zoom from a drag across the HUD
    {
        const a = await center(ph, '#bShop'), b = await center(ph, '#bX2');
        await touch('touchStart', [{ x: a.x, y: a.y, id: 5 }]);
        for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 - i * 14, id: 5 }]);
        await touch('touchEnd', []);
        await sleep(200);
        const vv = await ph.evaluate(() => ({ y: scrollY, x: scrollX, s: visualViewport ? visualViewport.scale : 1 }));
        check(vv.x === 0 && vv.y === 0 && vv.s === 1, 'a drag across the HUD: the page neither scrolls nor zooms ' + JSON.stringify(vv));
        await sleep(300);
        if (await modalUp(ph)) await closeModal(ph);
    }
    await sleep(300);
    await shot(ph, 'prod-phone');
    // the tiles, the menu's sheet and its cells, by touch
    await tapAt(await center(ph, '#bShop'), 3); await sleep(350);
    check(await modalUp(ph) && /Shop/.test(await title(ph)), 'a tile by touch (Shop)');
    await sleep(300);
    await tapAt(await center(ph, '#modal [data-close]'), 4); await sleep(350);
    check(await ph.$eval('#modal', (e) => e.hidden), 'its X by touch');
    await tapAt(await center(ph, '#bMore'), 5); await sleep(350);
    check(await menuUp(ph), 'the menu by touch: the sheet opens');
    await shot(ph, 'prod-phone-menu');
    await tapAt(await center(ph, '#mQuests'), 6); await sleep(350);
    check(await modalUp(ph) && /Quests/.test(await title(ph)) && !(await menuUp(ph)), 'a cell of the sheet by touch (Quests)');
    await tapAt(await center(ph, '#modal [data-close]'), 7); await sleep(350);
    await tapAt(await center(ph, '#bMore'), 8); await sleep(300);
    await tapAt({ x: 195, y: 520 }, 9); await sleep(350);
    check(!(await menuUp(ph)) && !(await modalUp(ph)), 'a tap on the world puts the sheet away');
    // a thumb on the stick, the other on a button: a browser makes no click for a second finger
    const t1 = await center(ph, '#bTrails');
    await touch('touchStart', [{ x: stick.x, y: stick.y, id: 1 }]); await sleep(120);
    await touch('touchStart', [{ x: stick.x, y: stick.y, id: 1 }, { x: t1.x, y: t1.y, id: 2 }]); await sleep(60);
    await touch('touchEnd', [{ x: stick.x, y: stick.y, id: 1 }]); await sleep(120);
    await touch('touchEnd', []); await sleep(400);
    check(await modalUp(ph) && /Inventory/.test(await title(ph)), 'a tile pressed with a thumb still on the stick (Trails)');
    check(ph.errors.length === 0, 'no console errors: ' + JSON.stringify(ph.errors.slice(0, 4)));
    await ph.close();

    console.log('--- a phone on its side, touch only');
    const ls = await open(browser, url, { w: 844, h: 390, dpr: 2, touch: true, uid: 'prodls' + Date.now() });
    await sleep(1500);
    check(await visible(ls, '#stick') && await visible(ls, '#lickBtn') && await visible(ls, '#jumpBtn'), 'the stick, DASH and JUMP are there');
    check((await ls.$eval('#menuGrid', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)) === 3, 'the tiles three across (two rows) to leave the stick room');
    const small2 = (await hudTargets(ls)).filter((t) => t.w < 43.5 || t.h < 43.5);
    check(small2.length === 0, 'every button is a thumb wide at least (44 px): ' + (small2.length ? JSON.stringify(small2.slice(0, 4)) : 'all of them'));
    {
        const ids = ['#stick', '#lickBtn', '#jumpBtn'], others = ['#bSettings', '#bMore', '#winsBox', '#gemsBox', '#bInvite', '#bRebirth', '#bTrails', '#bShop', '#bSound', '#bWorlds', '#questLine', '#bX2', '#bW2', '#csBox', '#bStats', '#lvBar', '#sp0', '#sp1', '#sp2'];
        const R = await rects(ls, [...ids, ...others]), hits = [];
        for (const a of ids) for (const b of others) if (R[a] && R[b] && overlap(R[a], R[b])) hits.push(a + ' x ' + b);
        check(hits.length === 0, 'the stick, DASH and JUMP clear of the HUD (844x390)' + (hits.length ? ': ' + hits.join(', ') : ''));
    }
    const lstick = await ls.$eval('#stick', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
    const lcdp = await ls.createCDPSession();
    const ltouch = (type, pts) => lcdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const lp0 = await num(ls, '#powerVal');
    await ltouch('touchStart', [{ x: lstick.x, y: lstick.y, id: 1 }]);
    await ltouch('touchMove', [{ x: lstick.x, y: lstick.y - lstick.r, id: 1 }]);
    await sleep(1500);
    await ltouch('touchEnd', []);
    check(await num(ls, '#powerVal') >= lp0 + 3, 'the stick runs on its side too: ' + await text(ls, '#powerVal'));
    await shot(ls, 'prod-phone-landscape');
    check(ls.errors.length === 0, 'no console errors: ' + JSON.stringify(ls.errors.slice(0, 4)));
    await ls.close();
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
