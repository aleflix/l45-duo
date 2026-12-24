/* Checks the site and the demo as a phone app. Usage: npm test, or node test/site.js
 * Against the published site: SITE=https://aleflix.github.io/l45-duo/ node test/site.js */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const positions = require('./positions.js'), serve = require('./serve.js');
const by = Object.fromEntries(positions.map(p => [p.name, p]));
const FIVE = ['closed', 'closed-right', 'closed-left', 'open', 'open-landscape'];
let failures = 0;

function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || detail == null ? '' : '  ' + JSON.stringify(detail)));
}

async function home(browser, url, size, opts = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: !!opts.touch, hasTouch: !!opts.touch, reducedMotion: opts.calm ? 'reduce' : 'no-preference', colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await context.newPage();
  page.errors = [];
  page.away = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('request', r => { if (!r.url().startsWith(url) && !r.url().startsWith('data:')) page.away.push(r.url()); });
  await page.goto(url + (opts.live ? '' : '#still'));
  await page.waitForSelector('#stage[data-ready]');
  return page;
}

const settled = (page, place) => page.waitForFunction(p => { const s = document.getElementById('stage'); return s.dataset.shown === p && !s.classList.contains('moving'); }, place, { timeout: 15000 });
const verdict = page => page.textContent('.verdict');

/* 1. both demo pages tell the same story, every file the pages ask for is there */
async function files(browser, url) {
  console.log('\nPages and files');
  const content = f => /<!-- content -->[\s\S]*<!-- \/content -->/.exec(fs.readFileSync(path.join(__dirname, '..', 'demo', f), 'utf8'))[0];
  report(content('index.html') === content('plain.html'), 'with and without the kit: same content');

  const page = await home(browser, url, [1280, 800]), missing = [], seen = new Set();
  for (const from of ['', 'demo/', 'demo/plain.html']) {
    const html = await (await page.request.get(url + from)).text();
    for (const [, to] of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
      if (/^(https?:|data:)/.test(to) || to.includes("' +")) continue;
      const full = new URL(to, url + from).href.split('?')[0];
      if (seen.has(full)) continue;
      seen.add(full);
      const answer = await page.request.get(full);
      if (!answer.ok()) missing.push(full + ' ' + answer.status());
    }
  }
  const manifest = await (await page.request.get(url + 'demo/manifest.webmanifest')).json();
  for (const icon of manifest.icons) if (!(await page.request.get(new URL(icon.src, url + 'demo/').href)).ok()) missing.push(icon.src);
  const card = await page.getAttribute('meta[property="og:image"]', 'content');
  if (!fs.existsSync(path.join(__dirname, '..', card.replace('https://aleflix.github.io/l45-duo/', '')))) missing.push(card);
  report(!missing.length, seen.size + ' links and files, ' + manifest.icons.length + ' icons', missing);
  report(!page.away.length, 'nothing is loaded from other sites', page.away);
  await page.context().close();
}

/* 2. the home page fits every width, in light and dark */
async function widths(browser, url) {
  console.log('\nHome page');
  for (const [w, h, touch, dark] of [[320, 568, 1], [393, 852, 1, 1], [382, 580, 1], [594, 368, 1], [669, 867, 1], [951, 585, 1], [768, 1024, 1], [1024, 700], [1280, 720], [1440, 820, 0, 1], [1920, 1080]]) {
    const page = await home(browser, url, [w, h], { touch, dark }), wrong = [];
    for (const place of FIVE) {
      await page.click('.places [data-go=' + place + ']');
      await settled(page, place);
      const look = await page.evaluate(() => {
        const field = document.querySelector('.field').getBoundingClientRect(), out = [], cut = [];
        document.querySelectorAll('.dims text, .dims circle, .phone').forEach(el => { const r = el.getBoundingClientRect(); if (r.left < field.left - 1 || r.right > field.right + 1 || r.top < field.top - 1 || r.bottom > field.bottom + 1) out.push(el.textContent.trim() || el.className.baseVal || el.className || el.tagName); });
        document.querySelectorAll('.plate dd, .switch button').forEach(el => { if (el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent); });
        return { wide: document.documentElement.scrollWidth - innerWidth, out, cut };
      });
      if (look.wide > 0 || look.out.length || look.cut.length) wrong.push([place, look]);
    }
    report(!wrong.length && !page.errors.length, (w + 'x' + h).padEnd(10) + (touch ? 'finger ' : 'mouse  ') + (dark ? 'dark' : 'light'), wrong.concat(page.errors));
    await page.context().close();
  }
}

/* 3. the three problems: there without the kit, gone with it */
async function problems(browser, url) {
  console.log('\nThree problems');
  const page = await home(browser, url, [1440, 820]);
  const expected = {
    camera: ['closed-right', /camera covers .Notes./, /camera free/],
    commands: ['open', /282 px off/, /stay in place/],
    height: ['open-landscape', /82 px stay empty/, /reaches the bottom/]
  };
  const state = () => page.evaluate(() => {
    const on = document.getElementById('stage').dataset.kit === 'on', frame = document.querySelector(on ? 'iframe.on' : 'iframe.off');
    const nav = frame.contentDocument.querySelector('nav').getBoundingClientRect();
    return { nav: [nav.left, nav.top, nav.right, nav.bottom].map(Math.round), height: frame.clientHeight, problems: on ? frame.contentWindow.Duo.check(true) : null };
  });
  for (const [name, [place, without, withKit]] of Object.entries(expected)) {
    await page.click('[data-story=' + name + ']');
    await settled(page, place);
    const p = by[place], before = [await verdict(page), await state()];
    await page.click('[data-kit=on]');
    await page.waitForTimeout(120);
    const after = [await verdict(page), await state()], nav = before[1].nav;
    const there = name === 'camera' ? nav[2] === p.w && nav[3] === p.h : name === 'commands' ? nav[3] === p.h - 282 : before[1].height === p.h - 82;
    report(without.test(before[0]) && there && withKit.test(after[0]) && after[1].height === p.h && !after[1].problems.length, name, { before, after });
  }

  // taps: lost on the commands that ran away, answered with the kit
  const tap = async () => {
    const spot = await page.evaluate(() => {
      const on = document.getElementById('stage').dataset.kit === 'on', frame = document.querySelector(on ? 'iframe.on' : 'iframe.off'), k = frame.getBoundingClientRect(), s = k.width / frame.clientWidth;
      const b = [...frame.contentDocument.querySelectorAll('nav button')].find(x => /Kitchen/.test(x.textContent)).getBoundingClientRect();
      return [k.left + (b.left + b.width / 2) * s, k.top + (b.top + b.height / 2) * s];
    });
    await page.mouse.click(spot[0], spot[1]);
    await page.waitForTimeout(900);
    return page.evaluate(() => [Math.round(document.querySelector('iframe.off').contentWindow.scrollY), Math.round(document.querySelector('iframe.on').contentWindow.Duo.elements().scroller.scrollTop)]);
  };
  await page.click('[data-story=commands]');
  await settled(page, 'open');
  const lost = await tap(), said = await verdict(page);
  await page.click('[data-kit=on]');
  const found = await tap();
  report(lost[0] === 0 && /landed on the page/.test(said) && found[1] > 100, 'a tap is lost without the kit and answered with it', { lost, said, found });
  report(!page.errors.length, 'no script errors', page.errors);
  await page.context().close();
}

/* 4. it starts by itself once, it stops when somebody takes over, it stands still for who asked for less motion */
async function story(browser, url) {
  console.log('\nStory');
  let page = await home(browser, url, [1440, 820], { live: true });
  await settled(page, 'closed-right');
  const first = await verdict(page);
  await page.waitForFunction(() => document.getElementById('stage').dataset.kit === 'on', null, { timeout: 8000 });
  report(/camera covers/.test(first) && /camera free/.test(await verdict(page)), 'starts with the camera, then turns the kit on', first);
  await page.click('[data-story=height]');
  await page.click('[data-story=commands]');
  await page.click('.places [data-go=closed-left]');
  await settled(page, 'closed-left');
  await page.waitForTimeout(4200);
  const calm = await page.evaluate(() => [document.getElementById('stage').dataset.shown, document.querySelectorAll('.problems [aria-pressed=true]').length]);
  report(calm[0] === 'closed-left' && calm[1] === 0, 'three quick choices: the last one wins', calm);
  await page.context().close();

  page = await home(browser, url, [1440, 820], { live: true, calm: true });
  await settled(page, 'closed-right');
  await page.waitForTimeout(3600);
  report(/camera covers/.test(await verdict(page)), 'reduced motion: shows the problem and waits', await verdict(page));
  await page.context().close();
}

/* 5. the demo on an iPhone Duo, opened from the Home Screen: it ticks off the five positions, or says what is wrong */
async function phone(browser, url) {
  console.log('\nDemo on the phone');
  const duo = async (opts) => {
    const context = await browser.newContext({ viewport: { width: 466, height: 678 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] }), page = await context.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    await page.addInitScript(([installed, screen]) => {
      Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => installed });
      Object.defineProperty(Screen.prototype, 'width', { configurable: true, get: () => screen[0] });
      Object.defineProperty(Screen.prototype, 'height', { configurable: true, get: () => screen[1] });
    }, [opts.installed !== false, opts.screen || [466, 678]]);
    const cdp = await context.newCDPSession(page);
    page.place = async p => {
      const [top, right, bottom, left] = p.insets;
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } });
      await page.setViewportSize({ width: p.w, height: p.h });
    };
    await page.place(opts.first || by.closed);
    await page.goto(url + (opts.path || 'demo/'));
    return page;
  };
  const said = page => page.textContent('#check .say');

  let page = await duo({});
  for (const name of FIVE) {
    await page.place(by[name]);
    await page.waitForFunction(n => document.querySelectorAll('#check li.ok').length === n, FIVE.indexOf(name) + 1, { timeout: 12000 }).catch(() => {});
    const problems = await page.evaluate(() => Duo.check(true));
    report(!problems.length && (await page.locator('#check li.ok').count()) === FIVE.indexOf(name) + 1, 'ticked: ' + name, [problems, await said(page)]);
  }
  await page.click('#check .copy');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  report(/All five positions are fine/.test(await said(page)) && (copied.match(/fine/g) || []).length === 5 && /Open, turned: 951 x 669, insets 0 84 34 0, fine/.test(copied), 'the result can be copied', copied);
  await page.reload();
  await page.waitForTimeout(400);
  report((await page.locator('#check li.ok').count()) === 5, 'the result is still there after closing the app');
  await page.click('#check .again');
  await page.waitForTimeout(100);
  report((await page.locator('#check li.ok').count()) === 0, 'start again');
  await page.click('#check a');
  await page.waitForSelector('#back a');
  report(/plain\.html$/.test(page.url()), 'opens the page without the kit');
  await page.click('#back a');
  await page.waitForSelector('#check');
  report(!page.errors.length, 'and comes back, no script errors', page.errors);
  await page.context().close();

  page = await duo({});
  await page.addStyleTag({ content: '.duo-nav { padding-bottom: 0 !important } html[data-duo-camera=bottom] .duo-nav { bottom: 20px !important }' });
  await page.place(by['closed-right']);
  await page.waitForSelector('#check li.bad', { timeout: 15000 }).catch(() => {});
  report(/turned right: .*under clock or camera/.test(await said(page)), 'says when a command is covered', await said(page));
  await page.context().close();

  page = await duo({ installed: false, first: { w: 382, h: 580, insets: [0, 0, 0, 0] } });
  report(/Home Screen/.test(await page.textContent('#check h2')), 'in Safari it asks to go to the Home Screen');
  await page.context().close();
  page = await duo({ installed: false, screen: [393, 852], first: by.iphone });
  report(/Made for iPhone Duo/.test(await page.textContent('#check h2')) && !(await page.evaluate(() => Duo.check(true))).length, 'on another phone it says so');
  await page.context().close();
  page = await duo({ path: 'demo/?duo=closed' });
  report(!(await page.locator('#check').count()), 'in the drawing it stays out of the way');
  await page.context().close();
}

(async () => {
  const server = process.env.SITE ? null : await serve(), browser = await chromium.launch();
  const url = process.env.SITE || 'http://127.0.0.1:' + server.address().port + '/', only = process.argv[2];
  for (const [name, test] of Object.entries({ files, widths, problems, story, phone })) if (!only || only === name) await test(browser, url);
  await browser.close();
  if (server) server.close();
  console.log(failures ? '\n' + failures + ' failed' : '\nall passed');
  process.exit(failures ? 1 : 0);
})();
