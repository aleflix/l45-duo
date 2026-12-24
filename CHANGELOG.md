# Changelog

## Site and demo - 24 December 2026

The kit did not change.

- Site at https://aleflix.github.io/l45-duo/: a drawn phone that folds, unfolds and turns, with the demo running inside it, with and without the kit.
- The demo can go on the Home Screen. On an iPhone Duo it checks the five positions and prepares a result to copy.
- `demo/plain.html`: the same page without the kit.
- Corrected in the README: the 282 px were measured when the open phone turns upright, not when it unfolds.

## 1.2.0 - 24 December 2026

First public version, MIT license. Names and comments in English, new demo page and tests that run on their own.

- Fixed: half of the inner display in Split View (475 x 669) was taken for the outer display, with space left for a camera that is not there.

## 1.1 - 24 December 2026

- App mode: the screen stays still, only the page scrolls. Commands no longer move when the phone unfolds.
- Full height after a rotation (WebKit bug 322083).
- Camera of the outer display kept free in every rotation.
- Solid veil behind clock and signal.
- No zoom with double tap or pinch in app mode.
- Reading starts again from the same section.

## 1.0 - 24 December 2026

First version: free space, side bar commands, text fitting, overlap check.
