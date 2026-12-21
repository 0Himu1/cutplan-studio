/** Study recipes from the studio tracker. Dimensions and hidden mechanisms are illustrative. */
import { kitchenTemplate, opening, type Kitchen, type Use } from './kitchen.ts';
export const studies = [
  [32, 2, 'U and glass'],
  [34, 2, 'Pantry return'],
  [36, 10, 'White L'],
  [37, 10, 'Window sink'],
  [39, 10, 'Window bridge'],
  [41, 10, 'Hob and window'],
  [42, 10, 'Drawer return'],
  [44, 3, 'Oven beside island'],
  [45, 3, 'Island backdrop'],
  [46, 12, 'Washer niche'],
  [47, 3, 'Appliance tower'],
  [50, 10, 'Recessed shelves'],
  [51, 3, 'Split appliance heights'],
  [52, 11, 'Tall baskets'],
  [53, 3, 'Paired fridge'],
  [54, 1, 'Peninsula'],
  [55, 11, 'Spice slots'],
  [56, 10, 'Hob return'],
  [57, 12, 'Window and washer'],
  [58, 12, 'Laundry end'],
  [62, 10, 'Window break'],
  [63, 10, 'Spice shelves'],
  [64, 10, 'Sink turn'],
  [65, 12, 'Laundry counter'],
  [67, 11, 'Single pull-out'],
  [68, 10, 'Window and fridge'],
  [69, 3, 'Hutch'],
  [70, 11, 'Pantry and hood'],
  [71, 10, 'Pink return'],
  [72, 3, 'Glazed dining row'],
  [74, 10, 'Pink fridge'],
  [75, 10, 'Mint corner'],
  [76, 10, 'Mint fridge'],
  [77, 3, 'Fridge bridge'],
  [78, 10, 'Glass beside hood'],
  [79, 10, 'Window drawers'],
  [80, 10, 'Window return'],
  [85, 10, 'Blind fridge corner'],
  [86, 10, 'Two windows'],
  [87, 10, 'Grey return'],
  [89, 10, 'White loft'],
  [90, 10, 'Grey end'],
  [92, 10, 'Microwave shelf'],
  [93, 10, 'Screen return'],
  [94, 9, 'Utensil racks'],
  [95, 9, 'Window racks'],
  [98, 9, 'Window drawers'],
  [100, 8, 'Oven tower'],
  [101, 3, 'Fridge surround'],
  [102, 3, 'Serving wall'],
  [103, 8, 'Four openings'],
  [104, 12, 'Washer opening'],
  [106, 8, 'Glazed display'],
  [107, 8, 'Tall spice rack'],
  [108, 12, 'Laundry niche'],
  [110, 10, 'Mint bar'],
  [111, 8, 'Bar return'],
  [112, 10, 'Serving divider'],
  [113, 10, 'Timber return'],
  [114, 10, 'Shelf post'],
  [115, 10, 'Glass return'],
] as const;
export const refName = (n: number) => 'S' + String(n).padStart(3, '0');
export function studioKitchen(n: number, id = 'study' + n): Kitchen {
  const study = studies.find((row) => row[0] === n);
  if (!study) throw Error('No kitchen study ' + n);
  const k = kitchenTemplate(study[1], id);
  const [a, b] = k.runs;
  const bay = (w: number, u: Use = 'storage') => opening('D' + n + '-' + u, w, u);
  const has = (...nn: number[]) => nn.includes(n);
  if (has(34, 39, 41, 42, 50, 62, 63, 64, 65, 68, 70, 71, 74, 77, 78, 79, 80)) k.finish = 'blush';
  if (has(75, 76, 110, 111, 112, 113, 114)) k.finish = 'sage';
  if (has(34, 107)) a.bays.unshift(bay(380, 'tower'));
  if (has(34, 107)) a.bays[0].required = 295;
  if (
    has(36, 37, 39, 41, 42, 50, 56, 62, 63, 64, 68, 71, 74, 75, 76, 78, 79, 80, 85, 86, 87, 89, 90, 92, 93, 115)
  ) {
    if (has(36, 41, 64, 71, 75, 85, 87, 89, 115)) a.corner = 'blind-left';
    if (has(50, 56, 63))
      for (const o of [...a.bays, ...b.bays]) {
        if (o.glass) {
          o.glass = false;
          o.openMiddle = true;
        }
      }
    if (has(68, 71, 74, 75, 76, 85, 87, 89)) {
      b.bays[2] = bay(840, 'fridge');
      b.bays[1].hideMiddle = true;
    }
    if (has(42, 62, 79, 80, 86)) b.bays[2].hideMiddle = true;
    if (n === 92) b.bays[2] = bay(660, 'microwave');
    if (n === 115)
      for (const o of [...a.bays, ...b.bays]) {
        o.glass = true;
        o.lit = true;
      }
  }
  if (has(46, 57, 58, 65, 104, 108)) {
    a.bays[0].glass = true;
    if (has(57, 58, 65)) a.bays.reverse();
    a.bays[1].openMiddle = true;
  }
  if (has(47, 51, 53, 77, 101, 102)) {
    a.bays = [
      bay(820, 'fridge'),
      opening('A2', 820, 'fridge'),
      opening('A3', 480),
      opening('A4', 660, 'stack'),
    ];
    if (n === 51) a.bays[0].product[1] = 910;
    a.bays[2].openMiddle = true;
    a.bays[2].lit = true;
    if (n === 77) a.bays[1] = { ...opening('A2', 950, 'empty'), hideMiddle: true };
  }
  if (has(69, 72)) {
    a.bays = [
      opening('A1', 550, 'drawerBank'),
      opening('A2', 660, 'microwave'),
      opening('A3', 520),
      opening('A4', 520),
    ];
    for (const o of a.bays) {
      o.glass = true;
      o.lit = true;
    }
  }
  if (has(52, 55, 67, 70)) a.bays[3].openMiddle = true;
  if (has(100, 103, 106, 107)) {
    a.bays.splice(1, 0, { ...opening('Display', 440), glass: true, lit: true });
    a.bays.splice(-1, 0, { ...opening('Spices', 420), glass: true, lit: true });
    a.bays[2].hideMiddle = false;
    a.bays[2].openMiddle = true;
  }
  if (has(94, 95, 98)) {
    a.bays = [opening('A1', 210, 'bottle'), opening('A2', 800, 'drawerBank'), opening('A3', 210, 'bottle')];
    for (const o of a.bays) {
      o.hideMiddle = true;
      o.hideLoft = true;
    }
    if (n === 94) {
      a.bays.push({ ...opening('A4', 110, 'empty'), hideMiddle: true, hideLoft: true });
      b.bays.push({ ...opening('B5', 720, 'sink'), hideMiddle: true });
    } else k.runs = [a];
  }
  if (has(32, 34)) {
    b.bays[1].hood = false;
    for (const o of b.bays) {
      o.glass = true;
      o.lit = true;
    }
    const end = a.bays[a.bays.length - 1];
    end.use = 'storage';
    end.glass = true;
    k.runs[2].bays[1] = { ...opening('C2', 710, 'sink'), hideMiddle: true };
  }
  if (has(85, 87, 89)) {
    a.bays = [opening('A1', 920, 'fridge'), { ...opening('A2', 280), right: true }];
    b.bays[2] = opening('B3', 650, 'drawerBank');
  }
  if (has(67, 70)) {
    k.runs.push({
      id: 'B',
      corner: 'closed',
      bays: [opening('B1', 600), { ...opening('B2', 760, 'sink'), hideMiddle: true }],
    });
  }
  if (n === 100) a.bays.unshift(bay(840, 'fridge'));
  if (n === 46) {
    a.bays[2] = opening('A3', 760, 'hob');
    a.bays[2].hood = true;
    a.bays[2].second = [600, 270, 300];
  }
  if (has(101, 102))
    a.bays = [
      { ...opening('A1', 800), openMiddle: true, lit: true },
      opening('A2', 860, 'fridge'),
      { ...opening('A3', 400), glass: true },
    ];
  return k;
}
