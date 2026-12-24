/* Demo only. On a real phone it ticks off the five positions of iPhone Duo and prepares a result to copy.
 * Nothing is sent: the result stays on the phone until somebody pastes it somewhere. */
(function () {
  'use strict';
  if (/[?&]duo=/.test(location.search) || !navigator.maxTouchPoints || !window.Duo) return;   // drawn on a computer

  var PLACES = [
    { id: 'closed', name: 'Closed', w: 466, h: 678, bar: 'right', camera: [424, 48] },
    { id: 'right', name: 'Closed, turned right', w: 678, h: 466, bar: 'right', camera: [630, 424] },
    { id: 'left', name: 'Closed, turned left', w: 678, h: 466, bar: 'left', camera: [48, 42] },
    { id: 'open', name: 'Open', w: 669, h: 951, bar: 'none' },
    { id: 'turned', name: 'Open, turned', w: 951, h: 669, bar: 'right' }
  ];
  var KEY = 'l45-duo-check-' + Duo.version;
  var short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height);
  var isDuo = short === 466 && long === 678;      // iPhone Duo says 466 x 678 even when it is open
  var installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  var results = {}, looking = '', wait = 0, card = document.createElement('section');

  try { results = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { results = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(results)); } catch (e) { /* private window */ } }

  function here(state) {
    return PLACES.filter(function (p) {
      return Math.abs(p.w - state.w) <= 3 && (p.w > p.h) === (state.w > state.h) && p.bar === state.bar;
    })[0];
  }

  // Looks when the phone has settled. A problem has to be there four times in a row before it counts.
  function look(tries) {
    var state = Duo.state(), place = here(state), missing = Duo.diagnostics().missingHeight;
    looking = '';
    if (!place) return draw();
    var problems = Duo.check(true);
    if (missing) problems.push(missing + ' px missing at the bottom');
    if (problems.length && tries > 1) { looking = place.id; wait = setTimeout(look, 1500, tries - 1); return; }
    results[place.id] = { size: state.w + ' x ' + state.h, insets: [state.top, state.right, state.bottom, state.left].join(' '), problems: problems };
    save();
    draw();
  }

  function shape(p, mark) {
    var k = 0.05, w = p.w * k, h = p.h * k, bar = 84 * k, x = w / 2 - (p.bar === 'right' ? 2 : p.bar === 'left' ? -2 : 0), y = h / 2;
    return '<svg width="' + (w + 2) + '" height="' + (h + 2) + '" viewBox="-1 -1 ' + (w + 2) + ' ' + (h + 2) + '" aria-hidden="true">' +
      '<rect width="' + w + '" height="' + h + '" rx="3.500"/>' +
      (p.bar === 'none' ? '' : '<path d="M' + (p.bar === 'right' ? w - bar : bar) + ' 0v' + h + '"/>') +
      (p.camera ? '<circle cx="' + p.camera[0] * k + '" cy="' + p.camera[1] * k + '" r="1.300"/>' : '') +
      (!mark ? '' : '<path class="tick" d="M' + (mark === 'ok' ? (x - 5) + ' ' + y + 'l3.500 3.500 6.500-7' : x + ' ' + (y - 6) + 'v7M' + x + ' ' + (y + 5.500) + 'v.1') + '"/>') + '</svg>';
  }

  function report() {
    var d = Duo.diagnostics(), lines = ['L45 Duo ' + Duo.version + ', iPhone Duo, Home Screen app, ' + new Date().toString().slice(0, 21)];
    PLACES.forEach(function (p) {
      var r = results[p.id];
      lines.push(p.name + ': ' + (r ? r.size + ', insets ' + r.insets + ', ' + (r.problems.length ? r.problems.join('; ') : 'fine') : 'not seen'));
    });
    lines.push('Page put back ' + d.restored + ' times, worst shift ' + d.worstShift + ' px. Height measured again ' + d.remeasured + ' times.');
    lines.push(navigator.userAgent);
    return lines.join('\n');
  }

  function draw() {
    var place = here(Duo.state()), seen = PLACES.filter(function (p) { return results[p.id]; });
    var bad = seen.filter(function (p) { return results[p.id].problems.length; });
    card.querySelector('h2 em').textContent = seen.length + ' of ' + PLACES.length;
    card.querySelector('ol').innerHTML = PLACES.map(function (p) {
      var r = results[p.id], mark = !r ? '' : (r.problems.length ? 'bad' : 'ok');
      return '<li class="' + mark + (place === p ? ' now' : '') + '" aria-label="' + p.name + ': ' + (!r ? 'not seen' : (mark === 'ok' ? 'fine' : 'problem')) + '">' + shape(p, mark) + '</li>';
    }).join('');
    var text = 'Fold it, unfold it, turn it. A position gets its tick when nothing is covered and the page fills the screen.';
    if (bad.length) text = bad[0].name + ': ' + results[bad[0].id].problems.join('; ') + '.';
    else if (seen.length === PLACES.length) text = 'All five positions are fine on this phone.';
    if (looking) text = 'Looking at this position.';
    card.querySelector('.say').textContent = text;
    card.querySelector('.copy').hidden = card.querySelector('.again').hidden = !seen.length;
    Duo.badge(0, PLACES.length - seen.length);
  }

  function copy() {
    var button = this, text = report();
    function done(label) { button.textContent = label; setTimeout(function () { button.textContent = 'Copy the result'; }, 2500); }
    function byHand() {
      var box = card.querySelector('textarea') || card.appendChild(document.createElement('textarea'));
      box.readOnly = true; box.rows = 8; box.value = text; box.focus(); box.select();
      done('Select and copy');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done('Copied'); }, byHand);
    else byHand();
  }

  card.id = 'check';
  card.className = 'duo-panel';
  if (isDuo && installed) {
    card.innerHTML = '<h2>Check this phone <em></em></h2><ol></ol><p class="say" aria-live="polite"></p>' +
      '<div class="actions"><button type="button" class="copy">Copy the result</button><button type="button" class="again">Start again</button><a href="plain.html">Without the kit</a></div>';
    card.querySelector('.copy').addEventListener('click', copy);
    card.querySelector('.again').addEventListener('click', function () { results = {}; save(); draw(); wait = setTimeout(look, 600, 4); });
  } else if (isDuo) {
    card.innerHTML = '<h2>Put the hut on your Home Screen</h2><p>Tap Share, then Add to Home Screen, and open it from there. That is where iPhone Duo gives web apps their three problems.</p>';
  } else {
    card.innerHTML = '<h2>Made for iPhone Duo</h2><p>On this phone the commands simply stay at the bottom. Open this page on an iPhone Duo to see them move.</p>';
  }
  document.querySelector('header').insertAdjacentElement('afterend', card);
  Duo.refresh();

  if (isDuo && installed) Duo.on(function () {
    clearTimeout(wait);
    looking = '';
    draw();
    wait = setTimeout(look, 1300, 4);
  });
})();
