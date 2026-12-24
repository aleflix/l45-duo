# L45 Duo

**The first open-source kit that solves, together, the three problems iPhone Duo gives to web apps** ([how we checked](#first-and-how-we-checked)):

1. **The camera covers your last command.** Turn the closed phone to the right and the outer camera ends up on it.
2. **Your commands run away.** Unfold the phone, turn it, and iOS can leave the page shifted, 282 px measured: buttons move with it and taps land elsewhere.
3. **The page stays short.** Turn the open phone and 82 px can be missing at the bottom ([WebKit 322083](https://bugs.webkit.org/show_bug.cgi?id=322083)).

L45 Duo fixes all three in every position we measured, for web pages and Home Screen web apps. One CSS file, one JavaScript file, no dependencies. Measured on a real iPhone Duo.

**[See it work](https://aleflix.github.io/l45-duo/)** on a drawn phone, with and without the kit. If you have an iPhone Duo, open the **[demo](https://aleflix.github.io/l45-duo/demo/)**, add it to the Home Screen, then fold, unfold and turn: the page ticks off the five positions by itself.

![The demo page in five positions, with their measures](docs/positions.png)

CSS px. The hatched corner is where iOS writes clock and battery, the black dot is the outer camera.

## First, and how we checked

Until now every app had to fix these problems on its own, one at a time. As far as we know, L45 Duo is the first kit that solves the three together and that you can drop into any page.

On 24 December 2026, between 13:47 and 16:07 CET, we went through the 1,221 repositories and the 471 pull requests and issues that GitHub returned for iPhone Duo and foldable phones, then npm and the web, and opened the 76 closest to this work. Each of these solves a part:

| Who | What it solves |
|---|---|
| [Duet](https://github.com/JayFarei/duet) | Commands in the system bar, for React apps |
| [Splay](https://github.com/aztechead/splay) | Safari extension: pages on the whole outer display, links moved away from the camera |
| [DuoWide](https://github.com/hyungchulc/duowide) | Safari userscript: pages on the whole outer display |
| [uatu #721](https://github.com/tjakobsson/uatu/pull/721) | Commands that stay still and full height, inside one app |
| [xum #8042](https://github.com/coder/xum/pull/8042), [openclaw #227332](https://github.com/openclaw/openclaw/pull/227332), [norne #330](https://github.com/Narwhals99/norne/pull/330), [schedule-helper #67](https://github.com/skenmy/schedule-helper/pull/67) | The missing height, inside one app each |
| [qui #4298](https://github.com/autobrr/qui/pull/4298) | The shifted page after a rotation, inside one app |
| [cra #1230](https://github.com/VictorKildahl/cra/issues/1230) | The camera on the turned phone, in a native app |
| [duokit](https://github.com/arjunkshah12345-hash/duokit), [foldable](https://github.com/apaonum/foldable), [fold-ready](https://github.com/tyoukyou23/fold-ready), [fold.js](https://github.com/christophe77/fold.js), [capacitor-foldable](https://github.com/erkamyaman/capacitor-foldable) | Fold state and two-pane layouts |

Thank you to everyone who published a fix. If you know an earlier kit, open an issue and we will write it here.

## What it solves

Safe-area insets tell you how much space the system takes. They do not tell you where the camera is, and they do not protect you from what iOS does while the phone unfolds.

| Problem | What the kit does |
|---|---|
| The system bar takes 84 px on one side, and the side changes | Puts your commands in that bar, below clock and battery. Without a bar they go to the bottom, or beside the page on short screens |
| The outer camera is a hole in that bar. Turn the closed phone to the right and it ends up under your last command | Knows where the camera goes in each position and keeps that spot free |
| Unfold or turn the phone while a Home Screen app is open and iOS can leave the document shifted: 282 px measured when the open phone turns upright. `position: fixed` elements move with the page, taps land elsewhere | The screen stays still and only the page scrolls inside it. If the document moves anyway, it goes back to zero |
| After turning the open phone the page can stay 82 px short, with an empty band at the bottom ([WebKit 322083](https://bugs.webkit.org/show_bug.cgi?id=322083)) | Uses `100lvh`. If height is still missing it makes iOS measure again, three times at most |
| `innerWidth` and `innerHeight` lag behind while the phone unfolds | Measures the real box and looks again after 0.06, 0.3, 0.9 and 2 seconds |
| iOS paints a halo around the clock, page content shows behind it | A veil that is solid down to the edge of the system area and fades below it |
| A double tap zooms the app and the commands leave the screen | Zoom is off in app mode. On iOS `touch-action: pan-y` does not stop a double tap, `manipulation` does |
| Folding changes the layout and you lose your place | Reading starts again from the same section |

## Measured on a real phone

iPhone Duo, app opened from the Home Screen, 24 December 2026. CSS px, scale 3.

| Position | Page | Top | Right | Bottom | Left | Free space |
|---|---|---|---|---|---|---|
| Closed | 466 x 678 | 0 | 84 | 34 | 0 | 382 x 644 |
| Closed, turned right (angle 270) | 678 x 466 | 0 | 84 | 34 | 0 | 594 x 432 |
| Closed, turned left (angle 90) | 678 x 466 | 0 | 0 | 34 | 84 | 594 x 432 |
| Open | 669 x 951 | 82 | 0 | 34 | 0 | 669 x 835 |
| Open, turned either way | 951 x 669 | 0 | 84 | 34 | 0 | 867 x 635 |

`screen.width` and `screen.height` always say 466 x 678, even when the phone is open. Do not use them.

In a Safari tab the page does not reach under the side bar, so the closed phone gives 382 or 594 px of width ([WebKit's table](https://webkit.org/blog/18486/webkit-features-for-safari-27-1/)). The three problems belong to web apps opened from the Home Screen.

## Quick start

```html
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="stylesheet" href="l45-duo.css">
<style>:root { --duo-background: #f3efe6 }</style>

<main class="duo-page">
  <section class="duo-panel" id="numbers"><h2 data-duo-fit="12">A title that has to fit</h2></section>
</main>

<script src="l45-duo.js"></script>
<script>
Duo.start({
  app: true,
  nav: [
    { to: 'top', label: 'Home', icon: '<svg viewBox="0 0 24 24">...</svg>' },
    { to: '#numbers', label: 'Numbers', icon: '<svg viewBox="0 0 24 24">...</svg>' }
  ]
});
</script>
```

For a normal page leave out `app: true` and the zoom limits in the viewport tag.

## Reference

**Options of `Duo.start`**: `app` (still screen, scrolling page), `nav` (up to six commands: `to` is `'top'`, a selector or a function that returns one), `label` (name of the command bar for screen readers), `ignore` (selector that `Duo.check` skips).

**Functions**

| Call | Result |
|---|---|
| `Duo.on(fn)` | Calls `fn(state)` now and at every change of position |
| `Duo.state()` | Size, insets, `bar`, `camera`, `free`, `nav`, `fold` |
| `Duo.go('#id')` | Scrolls to a section |
| `Duo.badge(index, count)` | Number on a command, 0 removes it |
| `Duo.check(true)` | List of texts that overlap or leave the free space, and of commands under clock, battery or camera. An empty list means all good |
| `Duo.diagnostics()` | What the phone is really doing: height, shift, times it was put back, missing height, zoom |
| `Duo.elements()` | `shell`, `scroller` and `nav` elements |

**In your HTML**: `duo-page` (right margins on every side), `duo-panel` (use `@container panel (min-width: 540px)`, so a panel follows its own width and not the phone), `data-duo-fit="9"` (text shrinks to fit, 9 px at least), `data-duo-fit-group="name"` (same size for a group), `data-duo-anchor` (does not scroll; `data-duo-anchor="behind"` for backgrounds). Give anchored elements `position: absolute`, never `fixed`.

**On `<html>`**: `data-duo-bar` (right, left, none), `data-duo-camera` (top, bottom, none), `data-duo-size` (narrow below 600, medium below 760, wide), `data-duo-height` (short below 480, tall), `data-duo-nav` (side, bottom, beside, none), `data-duo-band` (yes when a title can sit beside the clock), `data-duo-fold`, `data-duo-orientation`, `data-duo-scrolled`.

**CSS variables**: `--duo-top`, `--duo-right`, `--duo-bottom`, `--duo-left`, `--duo-free-w`, `--duo-free-h`, `--duo-system-top`, `--duo-system-bottom`, `--duo-fold`, `--duo-fold-gap`. To set: `--duo-background`, `--duo-margin`, `--duo-fade`.

## Try it and test it

On an iPhone Duo open the [demo](https://aleflix.github.io/l45-duo/demo/) from the Home Screen. It checks every position while you turn the phone and prepares a result you can copy into an issue. "Without the kit" opens the same page written the usual way (`demo/plain.html`).

On a computer open `demo/index.html?duo=closed` in a window of the size in the table above. Other values: `closed-right`, `closed-left`, `open`, `open-landscape`, `split-right`, `split-left`.

```
npm install
npx playwright install chromium
npm test
```

The tests open eleven screens, unfold and turn the phone with the page half read, tap every command and imitate the 82 px bug. Then they check the site and the demo as a Home Screen app. `PHOTOS=1 npm test` also saves a picture of every position.

## Limits

- Split View follows Apple's rules, it was not measured. A phone half folded was not tested: Safari keeps the fold APIs off by default, the kit uses them when they are there.
- A Live Activity makes the camera area grow and it can cover the nearest command. The browser does not say when.
- The camera position in each rotation comes from the geometry of the phone and was confirmed in use. The size of the clock and battery area comes from the simulator.
- App mode turns zoom off, so text must be readable without it. The 9 px of `data-duo-fit` is a floor, not a goal.
- The logic was tested on a real phone, in every position above, inside an app that uses the first version of this kit.

## Sources

- [WebKit features for Safari 27.1](https://webkit.org/blog/18486/webkit-features-for-safari-27-1/), read 24 December 2026, 13:05 CET
- [Apple, Design for iPhone Duo](https://developer.apple.com/videos/play/tech-talks/111466/), read 24 December 2026, 13:05 CET
- [Apple, Designing for iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo), read 24 December 2026, 14:29 CET
- [WebKit bug 322083](https://bugs.webkit.org/show_bug.cgi?id=322083), read 24 December 2026, 14:14 CET
- [FoldHunt, screen sizes from the simulator](https://foldhunt.com/guides/iphone-duo-screen-sizes/), read 24 December 2026, 13:05 CET

---

Made by [L45 Suisse](https://www.l45suisse.ch), Lugano. [MIT license](LICENSE): use it, change it, publish it, and keep the copyright line. Not affiliated with Apple. iPhone, iPhone Duo and Safari are trademarks of Apple Inc.
