/** Bathroom, seating, appliance and building items of the ready-made catalog. Pure data; sizes in mm. */
import type { CatalogItem, ParamSpec } from './catalog.ts';

const range = (min: number, max: number) => ({ min, max });
const choice = (key: string, label: string, ...options: [string, string][]): ParamSpec => ({ key, label, kind: 'choice', options: options.map(([value, text]) => ({ value, label: text })) });
const count = (key: string, label: string, min: number, max: number): ParamSpec => ({ key, label, kind: 'number', min, max, step: 1, unit: 'count' });

export const FIXTURES: CatalogItem[] = [
  {
    id: 'wc', label: 'Toilet', tagPrefix: 'TL', rooms: ['bathroom'], description: 'Commode with a tank at the back.',
    limits: { width: range(330, 600), depth: range(450, 850), height: range(350, 1100) },
    defaults: { width: 380, depth: 700, height: 780, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 500, reason: 'Keep 500 mm free in front of the toilet' }, wallFriendly: true, solid: true,
  },
  {
    id: 'squat-pan', label: 'Squat pan', tagPrefix: 'SP', rooms: ['bathroom'], description: 'Floor-level pan.',
    limits: { width: range(350, 700), depth: range(450, 900), height: range(10, 300) },
    defaults: { width: 500, depth: 660, height: 20, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: true, solid: false,
  },
  {
    id: 'basin', label: 'Wash basin', tagPrefix: 'WB', rooms: ['bathroom', 'dining'], description: 'On the wall, on a pedestal or in a counter.',
    limits: { width: range(300, 900), depth: range(250, 650), height: range(40, 950) },
    defaults: { width: 525, depth: 410, height: 200, elevation: 650, params: { mount: 'wall' } }, presets: [],
    params: [choice('mount', 'Fixing', ['wall', 'On the wall'], ['pedestal', 'On a pedestal'], ['counter', 'In a counter'])],
    clearance: { front: 500, reason: 'Keep 500 mm free in front of the basin' }, wallFriendly: true, liftable: true, solid: true,
  },
  {
    id: 'shower', label: 'Shower tray', tagPrefix: 'SW', rooms: ['bathroom'], description: 'Tray with a drain.',
    limits: { width: range(600, 2400), depth: range(600, 2400), height: range(20, 250) },
    defaults: { width: 900, depth: 900, height: 100, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: true, solid: false,
  },
  {
    id: 'shower-head', label: 'Shower head', tagPrefix: 'SX', rooms: ['bathroom'], description: 'Head on a wall arm.',
    limits: { width: range(100, 500), depth: range(100, 600), height: range(40, 400) },
    defaults: { width: 200, depth: 350, height: 100, elevation: 2000, params: {} }, presets: [], params: [], wallFriendly: true, liftable: true, solid: false,
  },
  {
    id: 'bathtub', label: 'Bathtub', tagPrefix: 'BT', rooms: ['bathroom'], description: 'Built-in tub.',
    limits: { width: range(1000, 2200), depth: range(550, 1200), height: range(350, 750) },
    defaults: { width: 1525, depth: 760, height: 560, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 500, reason: 'Keep 500 mm free to step out of the bath' }, wallFriendly: true, solid: true,
  },
  {
    id: 'bar-stool', label: 'Bar stool', tagPrefix: 'ST', rooms: ['dining', 'kitchen'], description: 'High stool with a back.',
    limits: { width: range(300, 600), depth: range(300, 600), height: range(550, 1200) },
    defaults: { width: 410, depth: 450, height: 1000, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: false, solid: true,
  },
  {
    id: 'side-table', label: 'Side table', tagPrefix: 'TT', rooms: ['drawing', 'bedroom'], description: 'Small table beside a sofa or bed.',
    limits: { width: range(300, 900), depth: range(300, 900), height: range(300, 750) },
    defaults: { width: 450, depth: 450, height: 500, elevation: 0, params: { shape: 'round' } }, presets: [],
    params: [choice('shape', 'Shape', ['round', 'Round'], ['rect', 'Rectangular'])], wallFriendly: false, solid: true,
  },
  {
    id: 'table', label: 'Table or desk', tagPrefix: 'TB', rooms: ['study', 'any'], description: 'Plain table for study, laundry or work.',
    limits: { width: range(300, 6000), depth: range(300, 3000), height: range(400, 1100) },
    defaults: { width: 1200, depth: 600, height: 750, elevation: 0, params: { shape: 'rect' } }, presets: [],
    params: [choice('shape', 'Shape', ['rect', 'Rectangular'], ['round', 'Round'])], wallFriendly: true, solid: true,
  },
  {
    id: 'office-chair', label: 'Office chair', tagPrefix: 'OC', rooms: ['study'], description: 'Swivel chair with arms.',
    limits: { width: range(450, 800), depth: range(450, 800), height: range(750, 1300) },
    defaults: { width: 600, depth: 600, height: 1000, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { back: 300, reason: 'Room to roll the chair back' }, wallFriendly: false, solid: true,
  },
  {
    id: 'washing-machine', label: 'Washing machine', tagPrefix: 'WM', rooms: ['kitchen', 'bathroom'], description: 'Free-standing front loader.',
    limits: { width: range(400, 800), depth: range(400, 850), height: range(700, 1100) },
    defaults: { width: 600, depth: 600, height: 850, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 500, reason: 'Leave room to open the door' }, wallFriendly: true, solid: true,
  },
  {
    id: 'fridge', label: 'Refrigerator', tagPrefix: 'FR', rooms: ['kitchen', 'dining'], description: 'Free-standing, freezer on top.',
    limits: { width: range(450, 1200), depth: range(450, 950), height: range(800, 2100) },
    defaults: { width: 760, depth: 750, height: 1750, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 700, reason: 'Leave room to open the doors' }, wallFriendly: true, solid: true,
  },
  {
    id: 'sink', label: 'Kitchen sink', tagPrefix: 'SK', rooms: ['kitchen'], description: 'Sink on a counter. A fitted kitchen has its own.',
    limits: { width: range(300, 1400), depth: range(300, 700), height: range(10, 300) },
    defaults: { width: 800, depth: 460, height: 30, elevation: 900, params: {} }, presets: [], params: [], wallFriendly: true, liftable: true, solid: true,
  },
  {
    id: 'hob', label: 'Hob', tagPrefix: 'HB', rooms: ['kitchen'], description: 'Burners on a counter. A fitted kitchen has its own.',
    limits: { width: range(250, 1100), depth: range(250, 650), height: range(20, 200) },
    defaults: { width: 760, depth: 350, height: 40, elevation: 900, params: {} }, presets: [], params: [], wallFriendly: true, liftable: true, solid: true,
  },
  {
    id: 'stairs', label: 'Stairs', tagPrefix: 'SR', rooms: ['hall'], description: 'One straight flight. It climbs from its front to its back.',
    limits: { width: range(500, 6000), depth: range(250, 15_000), height: range(100, 6000) },
    defaults: { width: 1000, depth: 2500, height: 1500, elevation: 0, params: { treads: 10 } }, presets: [],
    params: [count('treads', 'Steps', 1, 60)], wallFriendly: true, solid: true, named: true,
  },
  {
    id: 'void', label: 'Void', tagPrefix: 'VD', rooms: ['hall'], description: 'A place without a floor, such as a duct. You cannot walk on it.',
    limits: { width: range(100, 30_000), depth: range(100, 30_000), height: range(5, 100) },
    defaults: { width: 1000, depth: 1000, height: 10, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: false, solid: true, named: true,
  },
  {
    id: 'lift', label: 'Lift shaft', tagPrefix: 'LF', rooms: ['hall'], description: 'The clear space of a lift.',
    limits: { width: range(800, 4000), depth: range(800, 4000), height: range(1800, 6000) },
    defaults: { width: 1600, depth: 1600, height: 2300, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: true, solid: true, named: true,
  },
  {
    id: 'counter', label: 'Counter', tagPrefix: 'CO', rooms: [], description: 'A counter of any size or outline. It is a picture only, with no cut list.',
    limits: { width: range(150, 8000), depth: range(150, 3000), height: range(300, 1200) },
    defaults: { width: 1200, depth: 600, height: 900, elevation: 0, params: {} }, presets: [], params: [], wallFriendly: true, solid: true, hidden: true, named: true, outlined: true,
  },
  {
    id: 'built-in', label: 'Built-in cabinet', tagPrefix: 'BI', rooms: [], description: 'A cabinet outside our workshop sizes. It is a picture only, with no cut list.',
    limits: { width: range(150, 8000), depth: range(100, 1500), height: range(200, 3000) },
    defaults: { width: 1200, depth: 450, height: 2100, elevation: 0, params: { front: 'doors' } }, presets: [],
    params: [choice('front', 'Front', ['doors', 'Doors'], ['drawers', 'Drawers'], ['open', 'Open shelves'])], wallFriendly: true, liftable: true, solid: true, hidden: true, named: true,
  },
];
