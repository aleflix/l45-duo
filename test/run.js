/* Checks the kit on the demo page. Usage: npm test   (photos of every position: PHOTOS=1 npm test) */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const positions = require('./positions.js');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const by = Object.fromEntries(positions.map(p => [p.name, p]));
let failures = 0;

function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || !detail ? '' : '  ' + JSON.stringify(detail)));
}

function serve() {
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (file.endsWith(path.sep)) file += 'index.html';
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done(server)));
}

async function open(browser, url, position, opts = {}) {
  const context = await browser.newContext({ viewport: { width: position.w, height: position.h }, deviceScaleFactor: 2, isMobile: !position.computer, hasTouch: !position.computer });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  if (opts.installed) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => true }));
  if (opts.init) await page.addInitScript(opts.init);
  const cdp = await context.newCDPSession(page);
  page.cdp = cdp;
  page.place = async (p, wait = 2300) => {
    const [top, right, bottom, left] = p.insets;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } });
    await page.setViewportSize({ width: p.w, height: p.h });
    await page.waitForTimeout(wait);
  };
  page.finger = async (dy, x, y) => {
    const h = await page.evaluate(() => innerHeight), steps = 16;
    const from = dy < 0 ? Math.min(h - 30, y + Math.abs(dy) / 2) : Math.max(30, y - Math.abs(dy) / 2);
    const to = Math.max(12, Math.min(h - 12, from + dy));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + (to - from) * i / steps }] });
      await page.waitForTimeout(12);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(450);
  };
  await page.place(position, 0);
  await page.goto(url);
  await page.waitForTimeout(700);
  return page;
}

const nav = page => page.evaluate(() => {
  const box = document.querySelector('.duo-nav').getBoundingClientRect(), el = Duo.elements();
  return {
    box: [box.left, box.top, box.right, box.bottom].map(Math.round).join(' '),
    buttons: [...document.querySelectorAll('.duo-nav button')].map(b => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Math.round(r.top) + (hit && b.contains(hit) ? '' : '!'); }).join(' '),
    document: [scrollX, scrollY, Math.round(visualViewport.offsetTop)].join(' '),
    read: Math.round(el.scroller.scrollTop), taller: document.documentElement.scrollHeight - innerHeight,
    fixed: [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).position === 'fixed' && getComputedStyle(e).visibility !== 'hidden').length
  };
});

/* 1. every position: nothing covered, nothing outside, commands clear of clock, battery and camera */
async function layout(browser, url) {
  console.log('\nLayout');
  for (const p of positions) {
    const page = await open(browser, url, p);
    const result = await page.evaluate(([system, camera]) => {
      const problems = Duo.check(true);
      document.querySelectorAll('.duo-nav button svg, .duo-nav button span').forEach(el => {
        const r = el.getBoundingClientRect(), label = el.closest('button').textContent;
        if (!r.width) return;
        if (system && r.left < system[0] + system[2] && r.right > system[0] && r.top < system[1] + system[3] && r.bottom > system[1]) problems.push('under clock or battery: ' + label);
        if (camera) {
          const x = Math.max(r.left, Math.min(camera[0], r.right)), y = Math.max(r.top, Math.min(camera[1], r.bottom));
          if (Math.hypot(x - camera[0], y - camera[1]) < 18.5 + 4) problems.push('under the camera: ' + label);
        }
      });
      return problems;
    }, [p.system || null, p.camera || null]);
    const understood = await page.evaluate(() => { const s = Duo.state(); return [s.bar, s.camera, s.nav, s.size].join(' '); });
    if (understood !== p.expect) result.push('understood ' + understood + ', expected ' + p.expect);
    report(!result.length && !page.errors.length, p.name.padEnd(18) + p.w + 'x' + p.h, result.concat(page.errors));
    if (process.env.PHOTOS) {
      fs.mkdirSync(path.join(__dirname, 'photos'), { recursive: true });
      await page.evaluate(([s, c]) => {
        const add = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:999;pointer-events:none;' + css; document.body.appendChild(d); };
        if (s) add(`left:${s[0]}px;top:${s[1]}px;width:${s[2]}px;height:${s[3]}px;outline:1px dashed #888;outline-offset:-1px`);
        if (c) add(`left:${c[0] - 18.5}px;top:${c[1] - 18.5}px;width:37px;height:37px;border-radius:50%;background:#000`);
      }, [p.system || null, p.camera || null]);
      await page.screenshot({ path: path.join(__dirname, 'photos', p.name + '.png') });
    }
    await page.context().close();
  }
}

/* 2. the phone unfolds, turns and folds with the page half read: commands stay still, the page scrolls, reading goes on */
async function anchored(browser, url) {
  console.log('\nCommands stay still');
  const page = await open(browser, url, by.closed);
  // while it unfolds a real phone reports the old width with the new height for a moment
  const halfway = { w: 466, h: 669, insets: [0, 84, 34, 0] };
  const steps = [['closed', []], ['unfolded, landscape', [[halfway, 180], [by['open-landscape']]]], ['folded', [[halfway, 180], [by.closed]]],
    ['unfolded, upright', [[by.open]]], ['turned', [[by['open-landscape']]]], ['closed, turned', [[by['closed-right']]]], ['closed again', [[by.closed]]]];
  for (const [name, moves] of steps) {
    for (const [p, wait] of moves) await page.place(p, wait);
    const before = await nav(page), size = await page.evaluate(() => [Duo.state().free.w + Duo.state().left, innerHeight]);
    let still = true, scrolled = false, read = before.read;   // a short page can end where it started: look at every move
    for (const dy of [-420, -600, 800, -300]) {
      await page.finger(dy, size[0] * 0.4, size[1] * 0.55);
      const now = await nav(page);
      if (now.read !== read) scrolled = true;
      read = now.read;
      if (now.box !== before.box || now.buttons !== before.buttons || /[1-9]/.test(now.document)) still = false;
    }
    const after = await nav(page), b = before.box.split(' ').map(Number);
    await page.finger(-250, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
    const dragged = await nav(page);
    const ok = still && scrolled && dragged.box === before.box && !/[1-9]/.test(dragged.document) && !before.fixed && before.taller <= 0 && !/!/.test(before.buttons);
    report(ok, name, { before, after, dragged });
  }
  report(!page.errors.length, 'no script errors', page.errors);
  await page.context().close();
}

/* 3. every command reaches its section and is big enough for a thumb */
async function commands(browser, url) {
  console.log('\nCommands');
  for (const name of ['closed', 'closed-right', 'closed-left', 'open', 'open-landscape']) {
    const page = await open(browser, url, by[name]), wrong = [];
    const count = await page.locator('.duo-nav button').count();
    for (let i = 0; i < count; i++) {
      await page.evaluate(() => { Duo.elements().scroller.scrollTop = 0; });
      await page.waitForTimeout(120);
      const box = await page.locator('.duo-nav button').nth(i).boundingBox();
      if (box.width < 44 || box.height < 44) wrong.push('small ' + i + ': ' + Math.round(box.width) + 'x' + Math.round(box.height));
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(1200);
      const seen = await page.evaluate(i => {
        const id = [null, '#trail', '#numbers', '#kitchen', '#weather', '#notes'][i], el = id ? document.querySelector(id) : document.querySelector('header'), r = el.getBoundingClientRect();
        return r.top >= -1 && r.top < innerHeight * 0.8 && document.querySelectorAll('.duo-nav button')[i].classList.contains('on');
      }, i);
      if (!seen) wrong.push('section ' + i);
    }
    report(!wrong.length, name, wrong);
    await page.context().close();
  }
}

/* 4. iOS keeps the page 82 px short after a rotation (WebKit bug 322083) */
async function shortPage(browser, url) {
  console.log('\nMissing height');
  const watch = () => { window.__meta = []; addEventListener('DOMContentLoaded', () => { const m = document.querySelector('meta[name=viewport]'); new MutationObserver(() => window.__meta.push(/contain/.test(m.content) ? 'contain' : 'cover')).observe(m, { attributes: true }); }); };
  const look = page => page.evaluate(() => ({ shell: Duo.elements().shell.clientHeight, meta: window.__meta.join(' '), opacity: getComputedStyle(Duo.elements().shell).opacity, problems: Duo.check(true), d: Duo.diagnostics() }));
  const short = { w: 951, h: 587, insets: [0, 84, 34, 0] };

  let page = await open(browser, url, by.open, { installed: true, init: watch });
  await page.addStyleTag({ content: 'html.duo-app.duo-installed, html.duo-app.duo-installed body { height: 951px !important }' });   // 100lvh as the real phone gives it
  await page.place({ w: 669, h: 869, insets: [82, 0, 34, 0] }, 3000);
  let s = await look(page);
  report(s.shell === 951 && !s.meta && s.opacity === '1' && !s.problems.length, '100lvh fills the screen', s);
  await page.context().close();

  page = await open(browser, url, by.open, { installed: true, init: watch });
  await page.place(short, 0);
  for (let i = 0; i < 100 && (await page.evaluate(() => window.__meta.length)) < 2; i++) await page.waitForTimeout(40);
  await page.place(by['open-landscape'], 3000);
  s = await look(page);
  report(s.shell === 669 && s.meta === 'contain cover' && s.d.remeasured === 1 && s.opacity === '1' && !s.problems.length, 'iOS measures again', s);
  await page.context().close();

  page = await open(browser, url, by.open, { installed: true, init: watch });
  await page.place(short, 7000);
  s = await look(page);
  report(s.shell === 587 && s.meta.split(' ').filter(x => x === 'contain').length === 3 && s.opacity === '1' && !s.problems.length, 'gives up after three times', s);
  await page.context().close();
}

(async () => {
  const server = await serve(), browser = await chromium.launch();
  const url = 'http://127.0.0.1:' + server.address().port + '/demo/index.html';
  const only = process.argv[2];
  for (const [name, test] of Object.entries({ layout, anchored, commands, shortPage })) if (!only || only === name) await test(browser, url);
  await browser.close();
  server.close();
  console.log(failures ? '\n' + failures + ' failed' : '\nall passed');
  process.exit(failures ? 1 : 0);
})();
