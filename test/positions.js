/* Positions of the iPhone Duo and of a few other screens, in CSS px. Insets: top, right, bottom, left.
 *
 * measured: true  = read on a real iPhone Duo, Home Screen app, 24 December 2026.
 * system          = area taken by clock, battery and signal: left, top, width, height.
 * expect          = what the kit must understand: bar, camera, place of the commands, size.
 * camera          = center of the camera hole of the outer display (37 px wide). It is fixed on the phone,
 *                   so it moves to the bottom of the side bar when the closed phone is turned to the right. */
module.exports = [
  { name: 'closed', w: 466, h: 678, insets: [0, 84, 34, 0], expect: 'right top side narrow', system: [382, 0, 84, 170], camera: [424.5, 47.5], measured: true },
  { name: 'closed-right', w: 678, h: 466, insets: [0, 84, 34, 0], expect: 'right bottom side narrow', system: [594, 0, 84, 106], camera: [630.5, 424.5], measured: true },
  { name: 'closed-left', w: 678, h: 466, insets: [0, 0, 34, 84], expect: 'left top side narrow', system: [0, 0, 84, 170], camera: [47.5, 41.5], measured: true },
  { name: 'open', w: 669, h: 951, insets: [82, 0, 34, 0], expect: 'none none bottom medium', system: [535, 0, 134, 82], measured: true },
  { name: 'open-landscape', w: 951, h: 669, insets: [0, 84, 34, 0], expect: 'right none side wide', system: [867, 0, 84, 120], measured: true },
  { name: 'split-right', w: 475, h: 669, insets: [0, 84, 34, 0], expect: 'right none side narrow', system: [391, 0, 84, 120] },
  { name: 'split-left', w: 475, h: 669, insets: [0, 0, 34, 84], expect: 'left none side narrow', system: [0, 0, 84, 120] },
  { name: 'iphone', w: 393, h: 852, insets: [59, 0, 34, 0], expect: 'none none bottom narrow' },
  { name: 'iphone-small', w: 320, h: 568, insets: [20, 0, 0, 0], expect: 'none none bottom narrow' },
  { name: 'iphone-landscape', w: 852, h: 393, insets: [0, 59, 21, 59], expect: 'none none beside medium' },
  { name: 'computer', w: 1280, h: 800, insets: [0, 0, 0, 0], expect: 'none none none wide', computer: true }
];
