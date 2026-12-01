// World: 16 x 10 units, origin bottom-left.
// walls: [ax, ay, bx, by]  cups: {x, y, w, h, need}  drains: [x, y, w, h]
// paddles: {x, y, len, speed}
export const LEVELS = [
  {
    name: 'Erster Tropfen',
    hint: 'Zeichne eine Rampe, damit das Wasser im Glas landet. Dann ▶ drücken.',
    tap: { x: 2.6, y: 9.2, amount: 420 },
    ink: 9,
    walls: [[1.2, 7.2, 4.2, 6.6]],
    cups: [{ x: 12.2, y: 0.6, w: 2.6, h: 2.2, need: 160 }],
    drains: [[0, -0.6, 16, 0.5]],
    paddles: [],
  },
  {
    name: 'Der Umweg',
    hint: 'Die Mauer ist im Weg, und unten wartet der Abfluss.',
    tap: { x: 13.4, y: 9.2, amount: 460 },
    ink: 12,
    walls: [[8, 0.4, 8, 6.2], [11.5, 7.4, 14.8, 7.0]],
    cups: [{ x: 1.4, y: 0.6, w: 2.6, h: 2.2, need: 160 }],
    drains: [[8.4, 0.3, 7, 0.5], [0, -0.6, 16, 0.5]],
    paddles: [],
  },
  {
    name: 'Die Mühle',
    hint: 'Das Rad schleudert das Wasser. Nutze es, oder bau drum herum.',
    tap: { x: 5.0, y: 9.2, amount: 480 },
    ink: 10,
    walls: [[3.2, 3.2, 7.4, 3.2]],
    cups: [{ x: 11.8, y: 3.4, w: 2.6, h: 2.0, need: 150 }],
    drains: [[0, 0.1, 16, 0.5]],
    paddles: [{ x: 7.6, y: 5.6, len: 1.7, speed: -1.6 }],
  },
  {
    name: 'Zwei Gläser',
    hint: 'Beide Gläser müssen voll werden. Teile den Strom!',
    tap: { x: 8, y: 7.8, amount: 560 },
    ink: 11,
    walls: [[6.4, 6.0, 9.6, 6.0], [6.4, 6.0, 6.4, 6.8], [9.6, 6.0, 9.6, 6.8]],
    cups: [
      { x: 0.7, y: 0.6, w: 2.4, h: 2.0, need: 135 },
      { x: 12.9, y: 0.6, w: 2.4, h: 2.0, need: 135 },
    ],
    drains: [[3.5, 0.1, 9.0, 0.5], [0, -0.6, 16, 0.5]],
    paddles: [],
  },
];
