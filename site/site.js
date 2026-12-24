/* The drawing on the home page: a phone that folds, unfolds and turns, with the demo running inside it.
 * The two pages in it are real: demo/plain.html and demo/index.html. A computer does not do what iOS does
 * after the phone unfolds or turns, so the 282 px and the 82 px read on a real phone are added here. */
(function () {
  'use strict';

  // Same numbers as the table in the README. system = where clock and battery are, clock = their center.
  var PLACES = {
    'closed': { name: 'Closed', w: 466, h: 678, insets: [0, 84, 34, 0], camera: [424.5, 47.5], system: [382, 0, 84, 170], clock: [424, 116], angle: 0 },
    'closed-right': { name: 'Closed, turned right', w: 678, h: 466, insets: [0, 84, 34, 0], camera: [630.5, 424.5], system: [594, 0, 84, 106], clock: [636, 52], angle: 90 },
    'closed-left': { name: 'Closed, turned left', w: 678, h: 466, insets: [0, 0, 34, 84], camera: [47.5, 41.5], system: [0, 0, 84, 170], clock: [42, 116], angle: -90 },
    'open': { name: 'Open', w: 669, h: 951, insets: [82, 0, 34, 0], system: [535, 0, 134, 82], clock: [602, 43], fold: 'across', angle: 90 },
    'open-landscape': { name: 'Open, turned', w: 951, h: 669, insets: [0, 84, 34, 0], system: [867, 0, 84, 120], clock: [909, 58], fold: 'down', angle: 0 }
  };
  // From one position to the next the phone does one thing at a time: it turns, or it unfolds.
  var NEXT_TO = { 'closed-right': 'closed', 'closed-left': 'closed', 'open-landscape': 'closed', 'open': 'open-landscape', 'closed': null };
  var STORIES = {
    camera: { from: 'closed', to: 'closed-right' },
    commands: { from: 'closed', to: 'open', shift: 282 },            // unfolded, then turned upright
    height: { from: 'open', to: 'open-landscape', short: 82 }
  };
  var SIDES = ['top', 'right', 'bottom', 'left'];

  function find(selector, inside) { return (inside || document).querySelector(selector); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function pause(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

  function outline(p, k) {
    var w = p.w * k, h = p.h * k, bar = 84 * k, left = p.insets[3], right = p.insets[1];
    return '<svg width="' + (w + 2) + '" height="' + (h + 2) + '" viewBox="-1 -1 ' + (w + 2) + ' ' + (h + 2) + '" aria-hidden="true"><rect width="' + w + '" height="' + h + '" rx="3"/>' +
      (left || right ? '<path d="M' + (left ? bar : w - bar) + ' 0v' + h + '"/>' : '') +
      (p.camera ? '<circle cx="' + p.camera[0] * k + '" cy="' + p.camera[1] * k + '" r="1.500"/>' : '') + '</svg>';
  }
  each(document.querySelectorAll('tr[data-place]'), function (row) {
    find('th', row).insertAdjacentHTML('afterbegin', outline(PLACES[row.getAttribute('data-place')], 0.048));
  });

  /* ------------------------------------------------------------- copy */
  var copy = find('.copy');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', function () {
      navigator.clipboard.writeText(find('.snippet code').textContent).then(function () { copy.textContent = 'Copied'; }, function () { copy.textContent = 'Select it'; });
      setTimeout(function () { copy.textContent = 'Copy'; }, 2200);
    });
  }

  /* ----------------------------------------------------------- drawing */
  var stage = find('#stage');
  if (!stage || !window.Promise) return;
  var field = find('.field', stage), phone = find('.phone', stage), glass = find('.glass', stage), book = find('.book', stage), cover = find('.cover', book);
  var dims = find('.dims', stage), system = find('.system', stage), clock = find('.clock', stage), gap = find('.gap', stage), camera = find('.camera', stage), crease = find('.crease', stage), touch = find('.touch', stage);
  var verdict = find('.verdict', stage), frames = { off: find('iframe.off', stage), on: find('iframe.on', stage) };
  var calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  var at = 'closed', want = { place: 'closed', story: null }, shown = { place: 'closed', story: null }, kit = false, moving = null, telling = 0, ready = false, asked = '';

  function compact() { return field.clientWidth < 600; }

  function room() {
    var small = compact(), side = small ? 34 : 70, above = small ? 34 : 64, below = small ? 14 : 24;
    return { side: side, above: above, w: field.clientWidth - 2 * side, h: field.clientHeight - above - below };
  }

  function scale(p) { var r = room(); return Math.min(1, r.w / p.w, r.h / p.h); }

  function box(p) {
    var r = room(), s = scale(p), w = p.w * s, h = p.h * s;
    return { s: s, w: w, h: h, x: (field.clientWidth - w) / 2, y: r.above + (r.h - h) / 2 };
  }

  function px(el, values) { for (var name in values) el.style[name] = values[name] + 'px'; }

  // Puts the phone in a position at once, without the pages inside it.
  function draw(place) {
    var p = PLACES[place], b = box(p), s = b.s;
    at = place;
    stage.setAttribute('data-place', place);
    px(phone, { left: b.x, top: b.y, width: b.w, height: b.h });
    phone.style.setProperty('--r', 44 * s + 'px');
    px(glass, { width: p.w, height: p.h });
    glass.style.transform = 'scale(' + s + ')';
    px(system, { left: p.system[0], top: p.system[1], width: p.system[2], height: p.system[3] });
    px(clock, { left: p.clock[0], top: p.clock[1] });
    camera.hidden = !p.camera;
    if (p.camera) px(camera, { left: (p.camera[0] - 18.5) * s, top: (p.camera[1] - 18.5) * s, width: 37 * s, height: 37 * s });
    crease.hidden = !p.fold;
    if (p.fold === 'down') px(crease, { left: b.w / 2 - 0.5, top: 0, width: 1, height: b.h });
    if (p.fold === 'across') px(crease, { left: 0, top: b.h / 2 - 0.5, width: b.w, height: 1 });
  }

  // Gives both pages the new size and safe area, and the plain one what iOS does to it.
  function fill(place, story) {
    var p = PLACES[place];
    each(['off', 'on'], function (which) {
      var frame = frames[which], page = frame.contentDocument, off = which === 'off';
      each(SIDES, function (side, i) { page.documentElement.style.setProperty('--duo-sim-' + side, p.insets[i] + 'px'); });
      px(frame, { width: p.w, height: p.h - (off && story && story.short || 0) });
      if (off) {
        find('nav', page).style.transform = story && story.shift ? 'translateY(-' + story.shift + 'px)' : '';
        frame.contentWindow.scrollTo(0, 0);
      } else {
        frame.contentWindow.Duo.refresh();
        frame.contentWindow.Duo.elements().scroller.scrollTop = 0;
      }
    });
    gap.style.height = (story && story.short || 0) + 'px';
    shown = { place: place, story: story };
  }

  /* ---------------------------------------------------------- measures */
  function measure(x1, y1, x2, y2, label) {        // a dimension line with 45 degree ticks
    var level = y1 === y2, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, t = 4;
    function tick(x, y) { return '<line class="tick" x1="' + (x - t) + '" y1="' + (y + t) + '" x2="' + (x + t) + '" y2="' + (y - t) + '"/>'; }
    return '<line x1="' + (x1 - (level ? 5 : 0)) + '" y1="' + (y1 - (level ? 0 : 5)) + '" x2="' + (x2 + (level ? 5 : 0)) + '" y2="' + (y2 + (level ? 0 : 5)) + '"/>' + tick(x1, y1) + tick(x2, y2) +
      (label == null ? '' : level ? '<text x="' + mx + '" y="' + (my - 6) + '">' + label + '</text>' : '<text transform="translate(' + (mx - 6) + ' ' + my + ') rotate(-90)">' + label + '</text>');
  }

  function parts(before, total, after) {
    var list = [];
    if (before) list.push([0, before]);
    list.push([before, total - after]);
    if (after) list.push([total - after, total]);
    return list;
  }

  function annotate() {
    var p = PLACES[shown.place], story = shown.story, b = box(p), s = b.s, small = compact(), x = b.x, y = b.y, r = x + b.w, d = y + b.h, out = '', near = small ? 17 : 22, far = 46;
    function thin(x1, y1, x2, y2) { out += '<line class="thin" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>'; }

    var top = small ? near : far;
    thin(x, y - 9, x, y - top - 5); thin(r, y - 9, r, y - top - 5);
    thin(x - 9, y, x - top - 5, y); thin(x - 9, d, x - top - 5, d);
    out += measure(x, y - top, r, y - top, p.w) + measure(x - top, y, x - top, d, p.h);
    if (!small) {
      var across = parts(p.insets[3], p.w, p.insets[1]), down = parts(p.insets[0], p.h, p.insets[2]);
      if (across.length > 1) across.forEach(function (a) { thin(x + a[0] * s, y - 9, x + a[0] * s, y - near - 5); out += measure(x + a[0] * s, y - near, x + a[1] * s, y - near, a[1] - a[0]); });
      down.forEach(function (a) { thin(x - 9, y + a[0] * s, x - near - 5, y + a[0] * s); out += measure(x - near, y + a[0] * s, x - near, y + a[1] * s, a[1] - a[0]); });
    }
    if (p.fold) {                                               // the axis of the fold, outside the phone
      var fx = x + b.w / 2, fy = y + b.h / 2;
      [-1, 1].forEach(function (way) {
        var from = way * ((p.fold === 'down' ? b.h : b.w) / 2 + 8), to = from + way * 12;
        out += p.fold === 'down' ? '<line x1="' + fx + '" y1="' + (fy + from) + '" x2="' + fx + '" y2="' + (fy + to) + '"/>' : '<line x1="' + (fx + from) + '" y1="' + fy + '" x2="' + (fx + to) + '" y2="' + fy + '"/>';
      });
    }

    // the problem, with its number: red without the kit, green with it
    var number = 0, mark = '', side = r + (small ? 20 : 52), line = small ? side : r + 26, level = 0;
    if (shown.place === 'closed-right') {
      var cx = x + p.camera[0] * s, cy = y + p.camera[1] * s, ring = 18.5 * s + 7;
      number = 1; level = cy;
      mark = '<circle class="ring" cx="' + cx + '" cy="' + cy + '" r="' + ring + '"/><line x1="' + (cx + ring) + '" y1="' + cy + '" x2="' + side + '" y2="' + cy + '"/>';
    } else if (story && (story.shift || story.short)) {
      var size = story.shift || story.short;
      number = story.shift ? 2 : 3; level = d - size * s / 2;
      if (!kit) mark = [d, d - size * s].map(function (h) { return '<line class="thin" x1="' + (r + 9) + '" y1="' + h + '" x2="' + (line + 5) + '" y2="' + h + '"/>'; }).join('') +
        measure(line, d - size * s, line, d) + (small ? '' : '<text x="' + line + '" y="' + (d - size * s - 13) + '">' + size + '</text>');
    }
    if (number) out += '<g class="' + (kit ? 'good' : 'bad') + '">' + mark + '<g class="balloon"><circle cx="' + side + '" cy="' + level + '" r="' + (small ? 12 : 15) + '"/><text x="' + side + '" y="' + (level + 6) + '">' + number + '</text></g></g>';
    dims.innerHTML = out;
    dims.setAttribute('viewBox', '0 0 ' + field.clientWidth + ' ' + field.clientHeight);
  }

  /* ----------------------------------------------- what the page is like now
   * Read from the page that is running, not written here. */
  function look() {
    var frame = frames[kit ? 'on' : 'off'], page = frame.contentDocument, p = PLACES[shown.place], story = shown.story, covered = [];
    var bar = find('nav', page).getBoundingClientRect(), across = bar.width > p.w / 2, end = across ? bar.top : p.h - (!kit && story && story.short || 0);
    each(page.querySelectorAll('nav button'), function (button) {
      each(button.querySelectorAll('svg, span'), function (part) {
        var r = part.getBoundingClientRect(), name = find('span', button).textContent, c = p.camera, q = p.system;
        var x = c && Math.max(r.left, Math.min(c[0], r.right)), y = c && Math.max(r.top, Math.min(c[1], r.bottom));
        if (((c && Math.hypot(x - c[0], y - c[1]) < 18.5) || (r.left < q[0] + q[2] && r.right > q[0] && r.top < q[1] + q[3] && r.bottom > q[1])) && covered.indexOf(name) < 0) covered.push(name);
      });
    });
    return { covered: covered, room: [p.w - p.insets[1] - p.insets[3], Math.round(end - p.insets[0])] };
  }

  function sentence(found) {
    var place = shown.place, story = shown.story || {}, bar = PLACES[place].insets[1] || PLACES[place].insets[3];
    if (found.covered.length) return [false, 'The camera covers \u201c' + found.covered.join('\u201d, \u201c') + '\u201d.'];
    if (!kit) {
      if (story.shift) return [false, 'The commands are ' + story.shift + ' px off. Tap one: the tap lands elsewhere.'];
      if (story.short) return [false, story.short + ' px stay empty at the bottom.'];
      return [true, bar ? 'Nothing is covered here, but the side bar is wasted.' : 'Nothing is covered here.'];
    }
    if (story.shift) return [true, 'The commands stay in place. Tap one: it answers.'];
    if (story.short) return [true, 'The page reaches the bottom edge.'];
    return [true, {
      'closed': 'The commands use the side bar and the page keeps its full height.',
      'closed-right': 'The commands move up the side bar and leave the camera free.',
      'closed-left': 'The bar is on the left now, and the commands follow it.',
      'open': 'No side bar here: commands at the bottom, title beside the clock.',
      'open-landscape': 'Two columns that meet at the fold.'
    }[place]];
  }

  function tell() {
    var p = PLACES[shown.place], story = shown.story || {}, found = look(), said = sentence(found), short = !kit && story.short || 0;
    verdict.innerHTML = '<span></span>';
    verdict.firstChild.textContent = said[1];
    verdict.classList.toggle('bad', !said[0]);
    var cells = { place: p.name, page: p.w + ' x ' + (p.h - short), insets: p.insets.join(' '), room: !kit && story.shift ? 'broken in two' : found.room.join(' x '), scale: Math.round(scale(p) * 100) + '%' };
    for (var name in cells) {
      var cell = find('[data-cell=' + name + ']', stage);
      cell.textContent = cells[name];
      cell.classList.toggle('bad', (name === 'page' && short > 0) || (name === 'room' && !kit && !!(story.shift || short)));
    }
  }

  function setKit(on) {
    kit = on;
    stage.setAttribute('data-kit', on ? 'on' : 'off');
    each(stage.querySelectorAll('.switch button'), function (button) { button.setAttribute('aria-pressed', String((button.getAttribute('data-kit') === 'on') === on)); });
    if (!moving) { annotate(); tell(); }
  }

  /* ---------------------------------------------------------- movement */
  function play(el, frames, ms) {
    if (!el.animate) return Promise.resolve();
    return new Promise(function (done) {
      var animation = el.animate(frames, { duration: ms, easing: 'cubic-bezier(.6, 0, .3, 1)', fill: 'forwards' });
      animation.onfinish = animation.oncancel = function () { done(animation); };
    });
  }

  function turn(from, to, ms) {
    var ratio = scale(PLACES[to]) / scale(PLACES[from]), angle = PLACES[to].angle - PLACES[from].angle;
    // half way it steps back a little, as a hand does
    return play(phone, [{ transform: 'rotate(0deg) scale(1)' }, { transform: 'rotate(' + angle / 2 + 'deg) scale(' + (1 + ratio) / 2 * 0.88 + ')' }, { transform: 'rotate(' + angle + 'deg) scale(' + ratio + ')' }], ms).then(function (animation) {
      draw(to);
      if (animation) animation.cancel();
    });
  }

  function unfold(to, ms) {        // like the cover of a book, both ways
    var opening = to === 'open-landscape', slim = PLACES.closed, b = box(PLACES['open-landscape']), c = box(slim), dot = find('i', cover), half = find('.half', book);
    var kx = c.w / (b.w / 2), ky = c.h / b.h, round = 44 * c.s + 'px', wide = 44 * b.s + 'px';
    function way(list) { return opening ? list : list.slice().reverse(); }
    function corners(k) { return { borderRadius: k ? '3px ' + wide + ' ' + wide + ' 3px' : round }; }
    px(book, { left: b.x, top: b.y, width: b.w, height: b.h });
    px(dot, { left: (slim.camera[0] - 18.5) * c.s / kx, top: (slim.camera[1] - 18.5) * c.s / ky, width: 37 * c.s / kx, height: 37 * c.s / ky });
    book.hidden = false;
    // the open phone is one piece: it fades into the two halves before folding, and out of them after unfolding
    return (opening ? Promise.resolve() : play(phone, [{ opacity: 1 }, { opacity: 0 }], 140)).then(function (faded) {
      phone.style.visibility = 'hidden';
      if (faded) faded.cancel();
      return Promise.all([
        play(book, way([{ transform: 'translate(' + -b.w / 4 * kx + 'px, 0) scale(' + kx + ', ' + ky + ')' }, { transform: 'translate(0, 0) scale(1, 1)' }]), ms),
        play(cover, way([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }]), ms),
        play(cover, way([corners(0), corners(1)]), ms), play(half, way([corners(0), corners(1)]), ms),
        play(dot, way([{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }, { opacity: 0 }]).map(function (k, i) { k.offset = [0, 0.49, 0.5, 1][i]; return k; }), ms)
      ]);
    }).then(function (list) {
      draw(to);
      phone.style.visibility = '';
      return (opening ? play(phone, [{ opacity: 0 }, { opacity: 1 }], 160) : Promise.resolve()).then(function (faded) {
        book.hidden = true;
        list.concat(faded || []).forEach(function (animation) { if (animation) animation.cancel(); });
      });
    });
  }

  function route(from, to) {
    var up = [from], down = [to], i;
    while (NEXT_TO[up[up.length - 1]]) up.push(NEXT_TO[up[up.length - 1]]);
    while (NEXT_TO[down[0]]) down.unshift(NEXT_TO[down[0]]);
    for (i = 0; i < up.length; i++) if (down.indexOf(up[i]) >= 0) return up.slice(1, i + 1).concat(down.slice(down.indexOf(up[i]) + 1));
    return [to];
  }

  // One movement after the other until the phone is where it was last asked to be.
  function go(place, story) {
    want = { place: place, story: story || null };
    each(stage.querySelectorAll('.places button'), function (button) { button.setAttribute('aria-pressed', String(button.getAttribute('data-go') === place)); });
    if (moving) return moving;
    stage.classList.add('moving');
    moving = pause(calm ? 0 : 200).then(function step() {
      if (at === want.place) return;
      if (calm) { draw(want.place); return; }
      var way = route(at, want.place), ms = way.length > 1 ? 420 : 620, folds = (at === 'closed' && way[0] === 'open-landscape') || (at === 'open-landscape' && way[0] === 'closed');
      return (folds ? unfold(way[0], ms) : turn(at, way[0], ms)).then(step);
    }).then(function () {
      draw(want.place);
      fill(want.place, want.story);
      return pause(calm ? 0 : 90);
    }).then(function () {
      moving = null;
      if (at !== want.place || shown.story !== want.story) return go(want.place, want.story);
      annotate();
      tell();
      stage.classList.remove('moving');
      stage.setAttribute('data-shown', want.place);
    });
    return moving;
  }

  // A problem from start to end: how it happens, what it does, and the same moment with the kit.
  function story(name) {
    var mine = ++telling, s = STORIES[name];
    function mineStill() { return mine === telling; }
    each(document.querySelectorAll('.problems button'), function (button) { button.setAttribute('aria-pressed', String(button.getAttribute('data-story') === name)); });
    setKit(false);
    if (calm) return go(s.to, s);
    return go(s.from, null).then(function () { return pause(mineStill() ? 700 : 0); }).then(function () {
      if (mineStill()) return go(s.to, s).then(function () { return pause(2800); }).then(function () { if (mineStill()) setKit(true); });
    });
  }

  function free(place) {
    telling++;
    each(document.querySelectorAll('.problems button'), function (button) { button.setAttribute('aria-pressed', 'false'); });
    return go(place, null);
  }

  /* ---------------------------------------------------------- commands */
  function hit(e) {
    var s = scale(PLACES[at]), r = touch.getBoundingClientRect(), x = (e.clientX - r.left) / s, y = (e.clientY - r.top) / s, p = PLACES[at];
    var page = frames[kit ? 'on' : 'off'].contentDocument, off = !kit && shown.story && shown.story.shift, el = page.elementFromPoint(x, y), button = el && el.closest && el.closest('nav button');
    var hole = p.camera && Math.hypot(x - p.camera[0], y - p.camera[1]) < 18.5;
    return { x: x, y: y, button: hole || off ? null : button, missed: !!(button && (hole || off)) };
  }

  touch.addEventListener('mousemove', function (e) { var h = hit(e); touch.style.cursor = h.button || h.missed ? 'pointer' : ''; });
  touch.addEventListener('click', function (e) {
    var h = hit(e), ripple = document.createElement('i');
    telling++;
    if (!h.button && !h.missed) return;
    ripple.className = 'ripple' + (h.missed ? ' bad' : '');
    px(ripple, { left: h.x, top: h.y });
    glass.appendChild(ripple);
    play(ripple, [{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], 480).then(function () { ripple.remove(); });
    if (h.button) h.button.click();
    else if (shown.story && shown.story.shift) verdict.firstChild.textContent = 'That tap landed on the page, ' + shown.story.shift + ' px away from the command.';
  });

  function start() {
    if (ready) return;
    ready = true;
    find('.places', stage).innerHTML = Object.keys(PLACES).map(function (place) {
      return '<button type="button" data-go="' + place + '" aria-pressed="false" aria-label="' + PLACES[place].name + '" title="' + PLACES[place].name + '">' + outline(PLACES[place], 0.038) + '</button>';
    }).join('');
    find('.tools', stage).hidden = false;
    each(['off', 'on'], function (which) { each(frames[which].contentDocument.querySelectorAll('a, button, [tabindex]'), function (el) { el.tabIndex = -1; }); });

    each(stage.querySelectorAll('.switch button'), function (button) { button.addEventListener('click', function () { telling++; setKit(button.getAttribute('data-kit') === 'on'); }); });
    each(stage.querySelectorAll('.places button'), function (button) { button.addEventListener('click', function () { free(button.getAttribute('data-go')); }); });
    window.addEventListener('resize', function () { if (!moving) { draw(at); annotate(); tell(); } });

    draw('closed');
    fill('closed', null);
    setKit(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!moving) annotate(); });
    stage.setAttribute('data-ready', 'yes');

    if (asked) { story(asked); return; }
    if (location.hash === '#still') return;                     // for the tests and the pictures
    if (!window.IntersectionObserver) { story('camera'); return; }
    var seen = new IntersectionObserver(function (list) {
      if (!list.some(function (x) { return x.isIntersecting; })) return;
      seen.disconnect();
      pause(500).then(function () { if (!telling) story('camera'); });
    }, { threshold: 0.35 });
    seen.observe(field);
  }

  each(document.querySelectorAll('.problems button'), function (button) {
    button.addEventListener('click', function () {
      var name = button.getAttribute('data-story');
      if (ready) story(name);
      else asked = name;
    });
  });

  // Both pages have to be there, and the kit has to be running in one of them.
  (function wait(tries) {
    var plain = frames.off.contentDocument, page = frames.on.contentWindow;
    if (plain && find('nav button', plain) && plain.readyState === 'complete' && page && page.Duo && page.Duo.state && page.Duo.state().w) return start();
    if (tries) setTimeout(wait, 60, tries - 1);
  })(250);
})();
