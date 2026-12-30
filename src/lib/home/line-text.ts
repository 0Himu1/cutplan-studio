/** Simple letters made of straight lines, for names in a drawing. Pure. */
import type { Vec } from './model.ts';

/** Each stroke is a list of points: column 0 to 4, then row 0 (top) to 6. */
const STROKES: Record<string, string> = {
  A: '062046 1333', B: '06003041423303 3344453606', C: '4130100105163645', D: '06002042442606', E: '40000646 0333', F: '400006 0333', G: '41301001051636454323', H: '0006 4046 0343', I: '1030 2026 1636', J: '4045361605',
  K: '0006 400346', L: '000646', M: '0600234046', N: '06004640', O: '103041453616050110', P: '06003041423303', Q: '103041453616050110 2446', R: '06003041423303 2346', S: '413010010213334445361605', T: '0040 2026', U: '000516364540', V: '002640', W: '0016233640', X: '0046 4006', Y: '002340 2326', Z: '00400646',
  0: '103041453616050110', 1: '112026 1636', 2: '01103041420646', 3: '0110304142334445361605 1333', 4: '36300444', 5: '400003334445361605', 6: '4130100105163645443303', 7: '004016', 8: '13020110304142331304051636454433', 9: '4313020110304145361605',
  '.': '2526', ',': '2517', '-': '1333', '/': '0640', "'": '2021', '(': '30111536', ')': '10313516', '&': '46111020210405162644', '+': '1333 2224', ':': '2122 2425',
};

/** Lines that write `text` around `center`, `height` high but not wider than `width`. Letters that are not known are left empty. */
export function textLines(text: string, center: Vec, height: number, width: number): [Vec, Vec][] {
  const letters = [...text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase()], columns = letters.length * 6 - 2;
  if (columns < 1) return [];
  const k = Math.min(height / 6, width / columns), x0 = center.x - columns * k / 2, y0 = center.y - 3 * k;
  return letters.flatMap((letter, i) => (STROKES[letter] ?? '').split(' ').flatMap(stroke => {
    const points = (stroke.match(/../g) ?? []).map(([x, y]) => ({ x: x0 + (i * 6 + Number(x)) * k, y: y0 + Number(y) * k }));
    return points.slice(1).map((p, n): [Vec, Vec] => [points[n], p]);
  }));
}
