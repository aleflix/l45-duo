/*! L45 Duo 1.2.0 - layout kit for web pages and Home Screen web apps on iPhone Duo.
 *  (c) 2026 L45 Suisse Sagl, MIT license. Plain JavaScript, no dependencies. Goes with l45-duo.css.
 *
 *  Duo.start({ app: true, nav: [{ to: 'top', label: 'Home', icon: '<svg ...>' }, ...] });
 *
 *  Try it on a computer by adding ?duo=closed to the address. Other values:
 *  closed-right, closed-left, open, open-landscape, split-right, split-left.
 */
(function (window, document) {
  'use strict';

  var root = document.documentElement;
  var options = {};
  var state = {};
  var signature = '';
  var listeners = [];
  var probe = null;          // hidden box that reads env(safe-area-inset-*)
  var shell = null;          // app mode: a box as big as the screen that never moves
  var scroller = null;       // app mode: the only element that scrolls
  var installed = false;     // running from the Home Screen
  var timer = 0;
  var rechecks = [];

  // Insets for tests on a computer: top, right, bottom, left (CSS px).
  var SIMULATED = {
    'closed': [0, 84, 34, 0],
    'closed-right': [0, 84, 34, 0],
    'closed-left': [0, 0, 34, 84],
    'open': [82, 0, 34, 0],
    'open-landscape': [0, 84, 34, 0],
    'split-right': [0, 84, 34, 0],
    'split-left': [0, 0, 34, 84]
  };

  // Full height of a Home Screen app for each width, measured on a real iPhone Duo.
  var FULL_HEIGHT = { 466: 678, 678: 466, 669: 951, 951: 669 };

  function px(value) { return Math.round((parseFloat(value) || 0) * 10) / 10; }

  function matches(query) {
    try { return window.matchMedia(query).matches; } catch (e) { return false; }
  }

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  /* ------------------------------------------------------------------ shell
   * iOS can leave the whole document shifted when the phone unfolds or turns
   * while an app is open (282 px measured on a real device). Everything with
   * position: fixed then sits in the wrong place and taps land elsewhere.
   * In app mode nothing depends on position: fixed: the document never scrolls,
   * one inner box does, and the commands live outside that box. */
  function buildShell() {
    var page = document.querySelector('.duo-page');
    if (!page) return;
    shell = document.createElement('div');
    shell.className = 'duo-shell';
    scroller = document.createElement('div');
    scroller.className = 'duo-scroller';
    page.parentNode.insertBefore(shell, page);
    shell.appendChild(scroller);
    scroller.appendChild(page);
    each(document.querySelectorAll('[data-duo-anchor]'), function (el) {
      if (el.getAttribute('data-duo-anchor') === 'behind') shell.insertBefore(el, scroller);
      else shell.appendChild(el);
    });
    root.classList.add('duo-app');
  }

  // Sizes come from the real box: while the phone unfolds innerWidth and innerHeight lag behind.
  function width() { return (shell && shell.clientWidth) || window.innerWidth; }
  function height() { return (shell && shell.clientHeight) || window.innerHeight; }
  function scrollTop() { return scroller ? scroller.scrollTop : window.scrollY; }
  function viewHeight() { return scroller ? scroller.clientHeight : window.innerHeight; }
  function totalHeight() { return scroller ? scroller.scrollHeight : root.scrollHeight; }
  function jump(y, instant) {
    (scroller || window).scrollTo({ top: Math.max(0, y), behavior: instant ? 'auto' : 'smooth' });
  }

  var attempts = 0, restored = 0, worstShift = 0;

  function shifted() {
    var view = window.visualViewport;
    if (view && view.scale > 1.01) return 0;
    var offset = view ? Math.max(view.offsetTop || 0, view.offsetLeft || 0) : 0;
    return Math.max(Math.abs(window.scrollX), Math.abs(window.scrollY), offset > 0 && offset < 2000 ? offset : 0);
  }

  function pinDocument() {
    if (!scroller) return;
    var shift = shifted();
    if (shift <= 0.5 || attempts > 7) return;
    attempts++;
    restored++;
    worstShift = Math.max(worstShift, Math.round(shift));
    window.scrollTo(0, 0);
    if (shifted() > 0.5) {
      // The browser already believes it is at zero: one step forth and back makes it realign.
      root.style.height = root.offsetHeight + 2 + 'px';
      window.scrollTo(0, 1);
      window.scrollTo(0, 0);
      root.style.height = '';
    }
  }

  /* ------------------------------------------------------------ full height
   * After turning the open phone iOS keeps subtracting the 82 px of the upright
   * status bar: 869 instead of 951, 587 instead of 669, with an empty band at the
   * bottom (WebKit bug 322083). The CSS uses 100lvh, which stays right. If height
   * is still missing, switching viewport-fit to contain and back to cover makes
   * iOS measure again. At most three times for each position. */
  var remeasures = 0, remeasured = 0, remeasuring = false;

  function isInstalled() {
    return window.navigator.standalone === true || matches('(display-mode: standalone)') || matches('(display-mode: fullscreen)');
  }

  function missingHeight() {
    if (!installed) return 0;
    var w = width(), h = height(), full = FULL_HEIGHT[w] || 0;
    if (window.outerWidth === w) full = Math.max(full, window.outerHeight || 0);
    var gap = full - h;
    return gap > 20 && gap <= 130 ? gap : 0;
  }

  function remeasure() {
    if (remeasuring || document.hidden || !shell || remeasures >= 3 || !missingHeight()) return;
    var meta = document.querySelector('meta[name=viewport]');
    var content = (meta && meta.getAttribute('content')) || '';
    var cover = /viewport-fit\s*=\s*cover/;
    if (!cover.test(content)) return;
    remeasures++;
    remeasuring = true;
    shell.style.transition = 'none';
    shell.style.opacity = '0';
    meta.setAttribute('content', content.replace(cover, 'viewport-fit=contain'));
    setTimeout(function () {
      var ticks = 0;
      meta.setAttribute('content', content);
      var wait = setInterval(function () {
        pinDocument();
        if (missingHeight() && ++ticks < 12) return;
        clearInterval(wait);
        remeasuring = false;
        if (!missingHeight()) remeasured++;
        apply(true);
        shell.style.transition = 'opacity .18s';
        shell.style.opacity = '';
        soon();
      }, 50);
    }, 50 * remeasures);
  }

  /* ------------------------------------------------------- reading position
   * Folding or unfolding changes the whole layout: the page starts again from
   * the section that was being read. */
  var mark = null;

  function sections() {
    return (options.nav || []).map(function (item) {
      return typeof item.to === 'string' && item.to !== 'top' ? document.querySelector(item.to) : null;
    }).filter(Boolean);
  }

  // Where a section starts: below the veil when clock and signal are at the top.
  function firstLine() { return state.top + (state.bar === 'none' && state.top ? 18 : 8); }

  function rememberPosition() {
    if (remeasuring || width() !== state.w || height() !== state.h) return;
    if (scrollTop() < 24) { mark = null; return; }
    var line = firstLine() + 4, best = null;
    sections().forEach(function (el) {
      var box = el.getBoundingClientRect();
      if (box.height && box.top <= line + 40 && (!best || box.top > best.top + 4)) {
        best = { el: el, top: box.top, part: Math.max(0, (line - box.top) / box.height) };
      }
    });
    mark = best;
  }

  function resumePosition() {
    if (!mark || !mark.el.isConnected) return;
    var box = mark.el.getBoundingClientRect();
    if (box.height) jump(box.top + scrollTop() + mark.part * box.height - firstLine() - 4, true);
  }

  /* ------------------------------------------------------------ reading the screen */
  function foldSegments() {
    var list = window.viewport && window.viewport.segments;
    if (list && list.length) return list;
    list = window.visualViewport && window.visualViewport.segments;
    return list && list.length ? list : null;
  }

  function read() {
    var style = getComputedStyle(probe), w = width(), h = height(), s = {};
    s.w = w;
    s.h = h;
    s.top = px(style.paddingTop);
    s.right = px(style.paddingRight);
    s.bottom = px(style.paddingBottom);
    s.left = px(style.paddingLeft);
    s.free = { w: w - s.left - s.right, h: h - s.top - s.bottom };

    // The system bar of the Duo takes one side only. A normal iPhone in landscape has two equal sides.
    s.bar = s.right >= 60 && s.right - s.left > 20 ? 'right' : (s.left >= 60 && s.left - s.right > 20 ? 'left' : 'none');
    s.size = s.free.w < 600 ? 'narrow' : (s.free.w < 760 ? 'medium' : 'wide');
    s.height = s.free.h < 480 ? 'short' : 'tall';
    s.orientation = w > h ? 'landscape' : 'portrait';

    // Open and upright: clock and battery sit at the top right, the band to their left is free for a title.
    s.band = s.bar === 'none' && s.top >= 70 && s.top <= 110 && w >= 640 && w <= 700 && h > w;

    // Outer display: the camera is a hole that is always visible, in the corner of the system bar.
    // It does not move with the page: with the bar on the right in landscape it is at the bottom.
    // The inner camera is under the display and takes no space.
    // 466 x 678 is the outer display; 475 x 669 is half of the inner one in Split View, where there is no hole.
    var outer = s.bar !== 'none' && Math.abs(Math.min(w, h) - 466) <= 4 && Math.abs(Math.max(w, h) - 678) <= 12;
    s.camera = outer ? ((w < h) === (s.bar === 'right') ? 'top' : 'bottom') : 'none';

    // Space to leave in the side bar: clock, battery and camera at the top, camera at the bottom.
    s.systemTop = s.bar === 'none' ? 0 : (s.camera === 'top' ? 170 : (s.camera === 'bottom' ? 106 : 120));
    s.systemBottom = s.bar === 'none' ? 0 : (s.camera === 'bottom' ? 74 : (outer && w > h ? 12 : s.bottom + 2));

    var computer = matches('(hover: hover) and (pointer: fine)') && w >= 1000;
    s.nav = !options.nav ? 'none' : (s.bar !== 'none' ? 'side' : (computer ? 'none' : (s.height === 'short' ? 'beside' : 'bottom')));

    // Fold: from the browser when it tells (Safari keeps it off by default), otherwise the middle of the inner display.
    var parts = foldSegments(), posture = (window.navigator.devicePosture || {}).type, fold = null;
    if (parts && parts.length === 2) {
      fold = parts[0].right <= parts[1].left + 1
        ? { axis: 'vertical', from: parts[0].right, to: parts[1].left }
        : { axis: 'horizontal', from: parts[0].bottom, to: parts[1].top };
      fold.active = true;
    } else if (Math.min(w, h) >= 640 && Math.min(w, h) <= 700 && Math.max(w, h) >= 920 && Math.max(w, h) <= 980) {
      fold = w > h ? { axis: 'vertical', from: w / 2 - 20, to: w / 2 + 20 } : { axis: 'horizontal', from: h / 2 - 20, to: h / 2 + 20 };
      fold.active = posture === 'folded';
    }
    s.fold = fold;
    return s;
  }

  function apply(force) {
    clearTimeout(timer);
    timer = 0;
    if (!probe || remeasuring) return;
    pinDocument();
    var s = read(), next = JSON.stringify(s);
    var changed = state.w && (state.w !== s.w || state.h !== s.h || state.nav !== s.nav);
    if (!force && next === signature) return;
    if (state.w !== s.w) remeasures = 0;
    signature = next;
    state = s;

    var attributes = {
      bar: s.bar, camera: s.camera, band: s.band ? 'yes' : 'no', size: s.size, height: s.height,
      orientation: s.orientation, nav: s.nav, fold: s.fold ? (s.fold.active ? 'folded' : 'flat') : 'none'
    };
    for (var name in attributes) root.setAttribute('data-duo-' + name, attributes[name]);

    var set = function (key, value) { root.style.setProperty('--duo-' + key, value + 'px'); };
    set('free-w', s.free.w);
    set('free-h', s.free.h);
    set('system-top', s.systemTop);
    set('system-bottom', s.systemBottom);
    set('nav-space', s.nav === 'bottom' ? 52 : (s.nav === 'beside' ? 56 : 0));
    set('fold', s.fold && s.fold.axis === 'vertical' ? (s.fold.from + s.fold.to) / 2 : s.w / 2);
    set('fold-gap', s.fold && s.fold.active ? Math.max(20, s.fold.to - s.fold.from) : 20);

    fit();
    listeners.forEach(function (fn) { try { fn(s); } catch (e) { console.error(e); } });
    if (changed) resumePosition();
    spy();
  }

  // iOS settles sizes and insets in more than one step, sometimes without an event: look again a few times.
  function soon() {
    if (remeasuring) return;
    attempts = 0;
    clearTimeout(timer);
    timer = setTimeout(function () { apply(); }, 60);
    rechecks.forEach(clearTimeout);
    rechecks = [300, 900, 2000].map(function (ms) {
      return setTimeout(function () { apply(); if (ms > 800) remeasure(); }, ms);
    });
  }

  function newPosition() { remeasures = 0; soon(); }

  /* ------------------------------------------------------------- text that fits */
  function overflows(el) { return el.scrollWidth > el.clientWidth + 0.5; }

  function fitOne(el, min) {
    el.style.fontSize = '';
    el.style.letterSpacing = '';
    var size = parseFloat(getComputedStyle(el).fontSize) || 12, start = size;
    if (!el.clientWidth) return start;
    while (overflows(el) && size > min) {
      size = Math.max(min, Math.round((size - 0.5) * 10) / 10);
      el.style.fontSize = size + 'px';
      if (start - size > 1) el.style.letterSpacing = '.02em';
    }
    return size;
  }

  function fit() {
    var groups = {};
    each(document.querySelectorAll('[data-duo-fit]'), function (el) {
      var size = fitOne(el, parseFloat(el.getAttribute('data-duo-fit')) || 9);
      var group = el.getAttribute('data-duo-fit-group');
      if (group) (groups[group] || (groups[group] = [])).push({ el: el, size: size });
    });
    for (var name in groups) {
      var smallest = Math.min.apply(null, groups[name].map(function (x) { return x.size; }));
      var tight = groups[name].some(function (x) { return x.el.style.letterSpacing; });
      groups[name].forEach(function (x) {
        if (x.size !== smallest) x.el.style.fontSize = smallest + 'px';
        if (tight) x.el.style.letterSpacing = '.02em';
      });
    }
  }

  /* ------------------------------------------------------------------ commands */
  var bar = null, items = [], taps = 0, tapsPastEdge = 0, holdUntil = 0;

  function buildNav() {
    if (!options.nav) return;
    bar = document.createElement('nav');
    bar.className = 'duo-nav';
    bar.setAttribute('aria-label', options.label || 'Sections');
    items = options.nav.map(function (item, i) {
      var button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = (item.icon || '') + '<span></span>';
      button.querySelector('span').textContent = item.label;
      button.setAttribute('aria-label', item.label);
      button.addEventListener('click', function () { taps++; go(typeof item.to === 'function' ? item.to() : item.to, i); });
      bar.appendChild(button);
      return { button: button, item: item };
    });
    (shell || document.body).appendChild(bar);
  }

  function buildVeils() {
    ['top', 'bottom'].forEach(function (side) {
      var veil = document.createElement('div');
      veil.className = 'duo-veil duo-veil-' + side;
      veil.setAttribute('aria-hidden', 'true');
      (shell || document.body).appendChild(veil);
    });
  }

  function go(target, index) {
    var el = target && target !== 'top' ? document.querySelector(target) : null;
    var instant = matches('(prefers-reduced-motion: reduce)');
    if (index != null) { light(index); holdUntil = Date.now() + 900; }
    jump(el ? el.getBoundingClientRect().top + scrollTop() - firstLine() : 0, instant);
  }

  function light(index) {
    items.forEach(function (x, i) {
      x.button.classList.toggle('on', i === index);
      if (i === index) x.button.setAttribute('aria-current', 'true');
      else x.button.removeAttribute('aria-current');
    });
  }

  // Lights the command of the section on screen.
  function spy() {
    if (!items.length || Date.now() < holdUntil) return;
    var line = state.top + state.free.h * 0.32, current = 0;
    items.forEach(function (x, i) {
      if (typeof x.item.to === 'function' || x.item.to === 'top') return;
      var el = document.querySelector(x.item.to);
      if (el && el.getClientRects().length && el.getBoundingClientRect().top <= line) current = i;
    });
    if (scrollTop() < 24) current = 0;
    else if (viewHeight() + scrollTop() >= totalHeight() - 4) current = items.length - 1;
    light(current);
  }

  var frame = 0, wasScrolled = null;

  function onScroll() {
    if (frame) return;
    frame = requestAnimationFrame(function () {
      frame = 0;
      rememberPosition();
      var scrolled = scrollTop() > 12;
      if (scrolled !== wasScrolled) { wasScrolled = scrolled; root.setAttribute('data-duo-scrolled', scrolled ? 'yes' : 'no'); }
      spy();
    });
  }

  function badge(index, count) {
    var x = items[index];
    if (!x) return;
    var el = x.button.querySelector('i');
    if (!count) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('i'); x.button.appendChild(el); }
    el.textContent = count > 9 ? '9+' : String(count);
  }

  /* --------------------------------------------------------------------- check
   * Finds text that overlaps or leaves the free area, and commands under the clock,
   * the battery or the camera. Works in tests and on the phone. */
  function check(asList) {
    var texts = [], problems = [], node;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);

    function visible(el) {
      for (; el && el.nodeType === 1; el = el.parentElement) {
        var c = getComputedStyle(el);
        if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false;
      }
      return true;
    }
    function anchored(el) {
      if (el.closest('.duo-nav,[data-duo-anchor]')) return true;
      for (; el && el.nodeType === 1; el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return true;
      return false;
    }

    while ((node = walker.nextNode())) {
      var text = node.data.replace(/\s+/g, ' ').trim(), el = node.parentElement;
      if (!text || !el || /^(script|style|title|desc|noscript)$/i.test(el.tagName)) continue;
      if ((options.ignore && el.closest(options.ignore)) || !visible(el)) continue;
      var range = document.createRange();
      range.selectNodeContents(node);
      var size = parseFloat(getComputedStyle(el).fontSize) || 12, svg = el.closest('svg');
      if (svg && svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width) size *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      each(range.getClientRects(), function (box) {
        if (box.width < 1 || box.height < 1) return;
        var trim = Math.max(0, (box.height - size * 0.8) / 2);
        texts.push({ text: text.slice(0, 30), l: box.left, r: box.right, t: box.top + trim, b: box.bottom - trim, el: el.closest('text') || el, fixed: anchored(el), nav: !!el.closest('.duo-nav') });
      });
    }
    each(document.querySelectorAll('[data-duo-solid]'), function (el) {
      if (!visible(el)) return;
      var box = el.getBoundingClientRect();
      if (box.width) texts.push({ text: '<' + (el.id || el.getAttribute('data-duo-solid') || el.tagName) + '>', l: box.left + 1, r: box.right - 1, t: box.top + 1, b: box.bottom - 1, el: el, fixed: anchored(el), nav: false, solid: true });
    });

    texts.forEach(function (a, i) {
      if (!a.nav && (a.r > state.w - state.right + 1 || a.l < state.left - 1)) problems.push('outside: ' + a.text);
      for (var j = i + 1; j < texts.length; j++) {
        var b = texts[j];
        if (a.el === b.el || a.fixed !== b.fixed || (a.solid && a.el.contains(b.el)) || (b.solid && b.el.contains(a.el))) continue;
        var x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (x > 1.2 && y > 1.2) problems.push('overlap: ' + a.text + ' / ' + b.text);
      }
    });

    var wide = (scroller || root).scrollWidth - (scroller ? scroller.clientWidth : window.innerWidth);
    if (wide > 1) problems.push('page wider than the screen by ' + wide);
    if (scroller && shifted() > 0.5) problems.push('document shifted by ' + Math.round(shifted()));
    if (state.nav === 'side') {
      var frameBox = shell ? shell.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      items.forEach(function (x) {
        var box = x.button.getBoundingClientRect();
        if (box.top < frameBox.top + state.systemTop - 1 || box.bottom > frameBox.bottom - state.systemBottom + 1) problems.push('command under clock or camera: ' + x.item.label);
        if (box.height < 43.5) problems.push('command too small: ' + x.item.label);
      });
    }
    problems = problems.filter(function (value, i) { return problems.indexOf(value) === i; });
    return asList ? problems : problems.length;
  }

  /* --------------------------------------------------------------------- start */
  function start(opts) {
    options = opts || {};
    var wanted = /[?&]duo=([a-z-]+)/.exec(window.location.search), insets = wanted && SIMULATED[wanted[1]];
    if (insets) ['top', 'right', 'bottom', 'left'].forEach(function (side, i) { root.style.setProperty('--duo-sim-' + side, insets[i] + 'px'); });

    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;box-sizing:content-box;padding:var(--duo-top) var(--duo-right) var(--duo-bottom) var(--duo-left)';
    document.body.appendChild(probe);

    if (options.app) {
      installed = isInstalled();
      if (installed) root.classList.add('duo-installed');
      buildShell();
    }
    buildVeils();
    buildNav();
    apply(true);
    onScroll();

    window.addEventListener('resize', soon);
    window.addEventListener('orientationchange', newPosition);
    window.addEventListener('pageshow', newPosition);
    if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) window.screen.orientation.addEventListener('change', newPosition);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { pinDocument(); newPosition(); } });
    (scroller || window).addEventListener('scroll', onScroll, { passive: true });

    if (scroller) {
      window.addEventListener('scroll', pinDocument, { passive: true });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('scroll', pinDocument);
        window.visualViewport.addEventListener('resize', soon);
      }
      // An app does not zoom: zoomed in, the commands would leave the screen. Double tap is stopped by
      // touch-action: manipulation (pan-y does not stop it on iOS), pinch by these events.
      ['gesturestart', 'gesturechange'].forEach(function (type) {
        document.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
      });
      shell.addEventListener('pointerdown', function (e) { if (e.clientY > window.innerHeight) tapsPastEdge++; }, { passive: true, capture: true });
    }

    if (window.ResizeObserver) {
      var observer = new ResizeObserver(soon);
      observer.observe(probe, { box: 'border-box' });
      if (shell) observer.observe(shell);
    }
    var posture = window.navigator.devicePosture;
    if (posture && posture.addEventListener) posture.addEventListener('change', soon);

    if (window.MutationObserver) {
      var waiting = 0, selector = '[data-duo-fit]';
      new MutationObserver(function (list) {
        if (waiting) return;
        var touched = list.some(function (change) {
          var el = change.target.nodeType === 1 ? change.target : change.target.parentElement;
          if (el && el.closest && el.closest(selector)) return true;
          return Array.prototype.some.call(change.addedNodes, function (n) { return n.nodeType === 1 && (n.matches(selector) || n.querySelector(selector)); });
        });
        if (touched) waiting = requestAnimationFrame(function () { waiting = 0; fit(); });
      }).observe(document.body, { childList: true, characterData: true, subtree: true });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); listeners.forEach(function (fn) { fn(state); }); });
    return state;
  }

  window.Duo = {
    version: '1.2.0',
    start: start,
    on: function (fn) { listeners.push(fn); if (probe) fn(state); },
    state: function () { return state; },
    go: go,
    badge: badge,
    fit: fit,
    check: check,
    refresh: function () { apply(true); },
    elements: function () { return { shell: shell, scroller: scroller, nav: bar }; },
    // Useful to send home and see what a real phone does.
    diagnostics: function () {
      return {
        width: width(), height: height(), scrollTop: Math.round(scrollTop()), totalHeight: totalHeight(),
        installed: installed, zoom: Math.round((window.visualViewport ? window.visualViewport.scale : 1) * 100),
        shifted: Math.round(shifted()), restored: restored, worstShift: worstShift,
        missingHeight: missingHeight(), remeasures: remeasures, remeasured: remeasured, taps: taps, tapsPastEdge: tapsPastEdge
      };
    }
  };
})(window, document);
