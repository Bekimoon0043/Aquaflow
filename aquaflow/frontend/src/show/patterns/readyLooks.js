// Ready-made looks beside the waves: water looks for each kind of nozzle, movements for 1D, 2D and
// 3D nozzles, and light looks. Plain settings only: every look can be changed after it is added,
// in the side panel and in the pattern creator. `for` names the nozzle kinds (nozzleKind) it suits best.
const water = (id, name, hint, field, extra = {}) => ({ id, name, hint, tab: 'water', field, ...extra });
const moving = (axes, id, name, hint, motion, field = {}) => ({ id, name, hint, tab: `${axes}d`,
  field: { shape: 'sine', path: 'together', period: 5, low: 70, high: 95, ...field }, motion: { axes, centreTiltDeg: 0, ...motion } });
const light = (id, name, hint, field, lamp) => ({ id, name, hint, tab: 'lights', lamps: true, field: { low: 10, high: 100, ...field }, light: lamp });
const steady = { shape: 'sine', path: 'together', period: 8, low: 100, high: 100 };
const drawn = (...points) => ({ shape: 'drawn', points: points.map(([time, value]) => ({ time, value })) });

export const WATER_LOOKS = [
  // Small accents: good alone, made to go on top of a wave as a layer.
  water('sparkle', 'Sparkle', 'Single jets jump up here and there, like glitter', { shape: 'bump', width: 0.07, path: 'random', period: 3, low: 10, high: 85 }, { accent: true }),
  water('pulse', 'Pulse', 'All jets jump up together and fall back slowly', { shape: 'rise-fall', rise: 0.1, path: 'together', period: 2, low: 10, high: 85 }, { accent: true }),
  water('from-middle', 'Out from the middle', 'The middle rises first, then the jets on both sides', { shape: 'sine', path: 'from-point', origin: 'centre', crests: 1, period: 4, low: 15, high: 85 }),
  water('to-middle', 'In to the middle', 'The two ends rise first and the wave closes in the middle', { shape: 'sine', path: 'from-point', origin: 'centre', inward: true, crests: 1, period: 4, low: 15, high: 85 }),
  water('one-two', 'One, two', 'Jets 1, 3, 5 … stand up while 2, 4, 6 … are down, then they change', { shape: 'pulse', width: 0.13, path: 'together', opposite: true, period: 4, low: 5, high: 85 }, { for: ['jet', 'jumping', 'shooter'] }),
  water('pairs', 'Pairs', 'The jets work two by two: one pair rises while the next pair falls', { shape: 'sine', path: 'together', group: 2, opposite: true, period: 4, low: 15, high: 85 }),
  water('running-gap', 'Running gap', 'Every jet stands tall while one gap runs along', { ...drawn([0, 1], [0.36, 1], [0.5, 0], [0.64, 1], [1, 1]), path: 'around', crests: 1, period: 5, low: 5, high: 85 }),
  water('water-wall', 'Water wall', 'All jets stand up as one wall, hold, and drop together', { ...drawn([0, 0], [0.08, 1], [0.6, 1], [0.7, 0], [1, 0]), path: 'together', period: 5, low: 0, high: 90 }, { for: ['curtain', 'jet'] }),
  water('salvo', 'Salvo', 'Short hard shots, one jet after another', { shape: 'pulse', width: 0.06, path: 'around', crests: 1, period: 6, low: 0, high: 100, ease: 0 }, { for: ['shooter', 'jumping'] }),
  water('centre-shot', 'Shot from the middle', 'The middle shoots first and the shots run out to both sides', { shape: 'rise-fall', rise: 0.06, path: 'from-point', origin: 'centre', crests: 0.5, period: 5, low: 0, high: 100, ease: 0 }, { for: ['shooter'] }),
  water('leap-frog', 'Leap frog', 'Every other jet leaps while its neighbours rest', { shape: 'pulse', width: 0.11, path: 'together', opposite: true, period: 3, low: 0, high: 100, ease: 0 }, { for: ['jumping'] }),
  water('slow-bloom', 'Slow bloom', 'Opens softly from the middle, stays, and closes again: for foam, bells and flowers', { ...drawn([0, 0], [0.35, 1], [0.6, 1], [1, 0]), path: 'from-point', origin: 'centre', crests: 0.25, period: 10, low: 35, high: 85, ease: 2 }, { for: ['geyser', 'ring', 'basket'] }),
  water('soft-breath', 'Soft breath', 'A long, calm breath that moves slowly along: for mist, foam and curtains', { shape: 'sine', path: 'around', crests: 0.5, period: 12, low: 45, high: 80, ease: 2 }, { for: ['mist', 'geyser', 'curtain', 'basket'] }),
];

export const MOTION_LOOKS = [
  moving(1, 'swing-together', 'Swing together', 'All nozzles lean left and right together', { amplitudeDeg: 35 }),
  moving(1, 'swing-wave', 'Wind in the grass', 'The swing runs along the group, like wind over a field', { amplitudeDeg: 32 }, { path: 'around', crests: 1 }),
  moving(1, 'swing-cross', 'Cross and open', 'The left and the right side lean to each other, cross, and open again', { amplitudeDeg: 35, sides: 'mirror' }),
  moving(1, 'swing-neighbours', 'Scissors', 'Each nozzle swings against its neighbours, so the jets cut through each other', { amplitudeDeg: 28 }, { opposite: true, period: 4 }),
  moving(1, 'swing-fan', 'Peacock fan', 'The jets stand straight, open like a peacock tail, and close', { amplitudeDeg: 17, centreDeg: 17, sides: 'fan' }, { ...drawn([0, 0], [0.4, 1], [0.6, 1], [1, 0]), period: 8, low: 75, high: 100 }),
  moving(1, 'swing-wiper', 'Wipers', 'Straight, even strokes from side to side', { amplitudeDeg: 40 }, { shape: 'triangle', width: 0.5, period: 4, low: 85, high: 85 }),
  moving(1, 'swing-whip', 'Whip', 'A fast throw to one side and a slow way back, one nozzle after another', { amplitudeDeg: 35 }, { shape: 'rise-fall', rise: 0.25, path: 'around', crests: 1, period: 5 }),
  moving(1, 'swing-pose', 'Left, right, pose', 'Lean, hold the pose, then change to the other side', { amplitudeDeg: 30 }, { ...drawn([0, 0], [0.35, 0], [0.5, 1], [0.85, 1], [1, 0]), period: 6, low: 85, high: 100 }),
  moving(1, 'swing-wings', 'Wings', 'Quick small beats of both sides, like the wings of a bird', { amplitudeDeg: 14, centreDeg: 16, sides: 'mirror' }, { period: 2, low: 60, high: 90 }),

  moving(2, 'cone', 'Rotating cone', 'All nozzles draw a circle in the air together', { path: 'circle', panAmplitudeDeg: 25, tiltAmplitudeDeg: 25 }, { low: 85, high: 85 }),
  moving(2, 'cone-wave', 'Circles in a row', 'Each nozzle starts its circle just after the one before it', { path: 'circle', panAmplitudeDeg: 25, tiltAmplitudeDeg: 25 }, { path: 'around', crests: 1 }),
  moving(2, 'cone-mirror', 'Waltz', 'The left and the right side turn against each other, like couples dancing', { path: 'circle', panAmplitudeDeg: 28, tiltAmplitudeDeg: 20, sides: 'mirror' }, { period: 6 }),
  moving(2, 'twister', 'Twister', 'Small fast circles twist each jet into a spiral', { path: 'circle', panAmplitudeDeg: 9, tiltAmplitudeDeg: 9 }, { period: 1.5, low: 90, high: 90 }),
  moving(2, 'eight', 'Figure 8', 'The jets write an 8 in the air', { path: 'figure8', panAmplitudeDeg: 32, tiltAmplitudeDeg: 16 }, { period: 8, low: 85, high: 85 }),
  moving(2, 'star', 'Cross', 'Left and right, then forward and back', { path: 'cross', panAmplitudeDeg: 30, tiltAmplitudeDeg: 25 }, { period: 8 }),
  moving(2, 'aim-spiral', 'Opening spiral', 'The circle grows from the middle outwards and closes again', { path: 'spiral', panAmplitudeDeg: 30, tiltAmplitudeDeg: 30, turns: 3 }, { period: 10, low: 80, high: 95 }),
  moving(2, 'bow', 'Take a bow', 'The group bends forward to the people and stands up again, one after another', { path: 'custom', points: [{ x: 0, y: 0 }, { x: 0, y: 1 }], panAmplitudeDeg: 10, tiltAmplitudeDeg: 35, closed: true }, { path: 'around', crests: 0.25, period: 6 }),
  moving(2, 'dance', 'Free dance', 'A soft, free movement that does not look repeated', { path: 'dance', panAmplitudeDeg: 30, tiltAmplitudeDeg: 25 }, { path: 'around', crests: 0.5, period: 8 }),

  moving(3, 'propeller', 'Propeller', 'Each head stands straight and turns, so its water twists', { path: 'circle', panAmplitudeDeg: 0, tiltAmplitudeDeg: 0, rollMode: 'spin', rollRpm: 20 }, { low: 85, high: 85 }),
  moving(3, 'corkscrew', 'Corkscrew', 'The jets draw circles while their heads turn', { path: 'circle', panAmplitudeDeg: 22, tiltAmplitudeDeg: 22, rollMode: 'spin', rollRpm: 30 }, { path: 'around', crests: 1, period: 6 }),
  moving(3, 'tornado', 'Tornado', 'A growing spiral with fast turning heads', { path: 'spiral', panAmplitudeDeg: 28, tiltAmplitudeDeg: 28, turns: 3, rollMode: 'spin', rollRpm: 45 }, { period: 10, low: 70, high: 100 }),
  moving(3, 'mirror-turn', 'Mirror dance', 'Both sides turn and spin against each other', { path: 'circle', panAmplitudeDeg: 26, tiltAmplitudeDeg: 18, sides: 'mirror', rollMode: 'spin', rollRpm: 20 }, { period: 6 }),
  moving(3, 'leaves', 'Turning leaves', 'The heads turn back and forth while the jets write an 8', { path: 'figure8', panAmplitudeDeg: 28, tiltAmplitudeDeg: 14, rollMode: 'sway', rollAmplitudeDeg: 90 }, { period: 8 }),
  moving(3, 'ballet', 'Ballet', 'A free dance; each head turns a little after its neighbour', { path: 'dance', panAmplitudeDeg: 28, tiltAmplitudeDeg: 24, rollMode: 'sway', rollAmplitudeDeg: 120, rollFollowGroup: true }, { path: 'around', crests: 0.5, period: 9 }),
];

export const LIGHT_LOOKS = [
  light('light-rainbow', 'Rainbow road', 'The whole rainbow runs along the lamps', steady, { color: '#ff66cc', colorMode: 'rainbow', rainbowPeriod: 8 }),
  light('light-run', 'Running colours', 'Blue, pink and turquoise run along the lamps', steady, { color: '#3b6cff', colorMode: 'run', colors: ['#1f4dff', '#ff3bd0', '#1fe0c8'], rainbowPeriod: 8 }),
  light('light-bands', 'Colour bands', 'Three colours stand next to each other, like a flag', steady, { color: '#16a34a', colorMode: 'run', colors: ['#00c853', '#ffd600', '#ff1744'], rainbowPeriod: 0 }),
  light('light-fade', 'Colour fade', 'All lamps change softly from colour to colour', steady, { color: '#3b6cff', colorMode: 'fade', colors: ['#1f4dff', '#8a2be2', '#ff3b6b', '#ff9a1f'], rainbowPeriod: 16 }),
  light('light-swap', 'Two-colour swap', 'Every other lamp is blue, the others amber, and they swap', steady, { color: '#1f4dff', colorMode: 'alternate', colors: ['#1f4dff', '#ffa01f'], rainbowPeriod: 4 }),
  light('light-chase', 'Light chase', 'One bright lamp runs along', { shape: 'bump', width: 0.09, path: 'around', crests: 1, period: 4, low: 4 }, { color: '#ffffff' }),
  light('light-comet', 'Comet', 'A bright head with a long tail runs along', { shape: 'rise-fall', rise: 0.06, path: 'around', crests: 1, period: 4, low: 2 }, { color: '#35d0ff' }),
  light('light-theatre', 'Theatre lights', 'Every other lamp is on, then the others', { shape: 'pulse', width: 0.13, path: 'together', opposite: true, period: 2, low: 8 }, { color: '#ffc46b' }),
  light('light-open', 'Open from the middle', 'The light opens from the middle to both sides and closes again', { shape: 'sine', path: 'from-point', origin: 'centre', crests: 0.5, period: 5, low: 5 }, { color: '#ff4fd8' }),
  light('light-breathe', 'Breathing light', 'All lamps get brighter and darker together, slowly', { shape: 'sine', path: 'together', period: 6, low: 12 }, { color: '#4f8cff' }),
  light('light-stars', 'Stars', 'Single lamps twinkle on a dark blue floor', { shape: 'bump', width: 0.08, path: 'random', period: 4, low: 12 }, { color: '#dfe9ff', colorMode: 'height', colors: ['#1030c0', '#ffffff'] }),
  light('light-fire', 'Fire', 'Red, orange and yellow flicker like flames', { kind: 'flame', period: 2, low: 30 }, { color: '#ff5a1f', colorMode: 'height', colors: ['#ff1a00', '#ff7a00', '#ffd23b'] }),
  light('light-ocean', 'Ocean', 'Deep blue and turquoise drift over the water', { kind: 'lake', period: 8, crests: 1.5, low: 35 }, { color: '#1f7bff', colorMode: 'height', colors: ['#0a1aff', '#0aa0ff', '#3bffe0'] }),
];
