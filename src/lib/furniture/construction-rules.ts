/** Named casework rules, one place. Pure; millimetres and kilograms.
 * Every value is a proposed trade default, not manufacturing approval. Sources: docs/design/cabinet-rules-research.md.
 */

/** Legacy front setback of shelves, separators and nested partitions behind the usable depth (1 inch). */
export const SHELF_FRONT_SETBACK_MM = 25.4;
/** Legacy door-frame support strip depth and drawer support strip depth (3 inches). */
export const SUPPORT_STRIP_MM = 76.2;
/** Legacy auto-layout target leaf width (18 inches). */
export const AUTO_LEAF_WIDTH_MM = 457.2;
/** Legacy drawer box front drop below the sides for side-mount boxes (2.5 inches). */
export const DRAWER_FRONT_DROP_MM = 63.5;
/** Clear space above a side-mount drawer box (1 inch). */
export const DRAWER_TOP_CLEARANCE_MM = 25.4;

/** Groove back: default groove depth into the carcass and offset of the groove from the rear edge. */
export const GROOVE = { depthMm: 8, offsetMm: 10, playMm: 1 } as const;
/** Plastic H-profile that joins two back pieces where no partition is behind the joint. */
export const BACK_JOINT_PROFILE = 'H-profile back joiner for 3–6 mm backs';

/** Side-mount ball-bearing slides need 12.7 mm (1/2 inch) per side. */
export const SIDE_MOUNT_CLEARANCE_MM = 12.7;
/** Undermount (Blum TANDEM type): inside box width = opening − 42 mm; bottom recess and height limits. */
export const UNDERMOUNT = { insideDeductMm: 42, bottomRecessMm: 13, heightDeductMm: 21, maxSideMm: 16 } as const;
/** Standard slide lengths. Box depth snaps down to one of these so slide and box match. */
export const SLIDE_LENGTHS_MM = [250, 300, 350, 400, 450, 500, 550, 600] as const;
/** Spacer block on each hinged side so an internal drawer clears the hinge arms. */
export const HINGE_SPACER_MM = 25;

/** Shelf pins per adjustable board shelf. */
export const SHELF_PINS_PER_SHELF = 4;

/** Maximum free span (mm) under general load, by board kind and thickness band.
 * About 700 mm for 18 mm MDF/particleboard; plywood is stiffer; books reduce it. */
export type BoardKind = 'particleboard' | 'mdf' | 'plywood' | 'solid' | 'glass';
export type ShelfLoad = 'light' | 'general' | 'books';
const SPAN_18MM: Record<BoardKind, number> = { particleboard: 700, mdf: 700, plywood: 800, solid: 900, glass: 800 };
const LOAD_FACTOR: Record<ShelfLoad, number> = { light: 1.25, general: 1, books: 0.85 };
/** Span scales with thickness^(3/4) when the load stays the same: deflection ∝ L⁴/t³.
 * Fixed shelves joined to both sides deflect less than shelves on pins: allow 20 % more span (cam joints are not rigid). Glass reference: 8 mm. */
export function shelfSpanLimitMm(kind: BoardKind, thicknessMm: number, load: ShelfLoad = 'general', fixed = false) {
  const reference = kind === 'glass' ? 8 : 18;
  return Math.round(SPAN_18MM[kind] * Math.pow(thicknessMm / reference, 0.75) * LOAD_FACTOR[load] * (fixed && kind !== 'glass' ? 1.2 : 1));
}
/** Board kind from a catalog category code or board name; unknown boards are treated as particleboard (the weakest). */
export function boardKind(text: string | undefined | null): BoardKind {
  const value = (text ?? '').toLowerCase();
  if (/ply/.test(value)) return 'plywood';
  if (/mdf|hdf|fibre|fiber/.test(value)) return 'mdf';
  if (/solid|timber|wood/.test(value) && !/particle|chip|board/.test(value)) return 'solid';
  return 'particleboard';
}
/** Density for door weight (kg/m³). */
export const DENSITY_KG_M3: Record<BoardKind, number> = { particleboard: 650, mdf: 750, plywood: 600, solid: 700, glass: 2500 };

/** Concealed hinges: first and last hinge from the leaf ends; collision distance to a fixed shelf face. */
export const HINGE = { endOffsetMm: 100, shelfClearanceMm: 20, cupDiameterMm: 35, cupDepthMm: 12.5, cupEdgeMm: 4, plateSetbackMm: 37 } as const;
/** Hinged leaf limits: wider leaves sag; taller leaves warp without a straightener. */
export const MAX_LEAF_WIDTH_MM = 600;
/** Stretcher rail depth when a worktop replaces the carcass top (kitchen base and sink units). */
export const TOP_RAIL_MM = 100;
export const TALL_DOOR_MM = 1800;
/** Hinge count by leaf height (one per ~600 mm) and weight (about 4.5 kg per hinge for 600 mm wide fronts). */
export function hingeCountFor(heightMm: number, weightKg = 0) {
  const byHeight = heightMm <= 900 ? 2 : heightMm <= 1500 ? 3 : heightMm <= 2000 ? 4 : 5;
  const byWeight = weightKg <= 6 ? 2 : weightKg <= 12 ? 3 : weightKg <= 17 ? 4 : weightKg <= 22 ? 5 : weightKg <= 27 ? 6 : 7;
  return Math.max(byHeight, byWeight);
}
/** Hinge centre heights measured from the leaf bottom: 100 mm from each end, the rest evenly between. */
export function hingePositions(leafHeightMm: number, count: number) {
  const end = Math.min(HINGE.endOffsetMm, leafHeightMm / 4);
  if (count <= 1) return [leafHeightMm / 2];
  return Array.from({ length: count }, (_, i) => end + (leafHeightMm - 2 * end) * i / (count - 1));
}

/** 25 mm wardrobe tube: centre support from 800 mm, required above 1000 mm. */
export const ROD = { supportFromMm: 800, maxSpanMm: 1000 } as const;
/** Coat hangers need about 530 mm of clear depth; short and long hang drops. */
export const HANGING = { minDepthMm: 530, shortDropMm: 900, longDropMm: 1400 } as const;

/** Floor units taller than this, or slimmer than this height/depth ratio, need anti-tip fixing. */
export const STABILITY = { heightMm: 1500, ratio: 4 } as const;
/** Plinths under bottoms wider than this get a rear rail and cross rails under main partitions. */
export const PLINTH_RAIL_FROM_MM = 900;

/** Reach limits above the finished floor. */
export const REACH = { drawerTopMm: 1400, rodMm: 1900, shelfMm: 1900 } as const;

/** System 32 line boring. */
export const BORING = { setbackMm: 37, pitchMm: 32, pinDiameterMm: 5, pinDepthMm: 10 } as const;
/** Carcass joint fittings per joint by joint length. */
export function fittingsPerJoint(lengthMm: number) { return lengthMm <= 400 ? 2 : lengthMm <= 800 ? 3 : 4; }
/** Back nails/screws every 150 mm around the perimeter. */
export const BACK_FIXING_PITCH_MM = 150;
/** Edge banding trim allowance per banded edge. */
export const EDGE_TRIM_MM = 50;

/** Built-in appliance niches (EU 60 cm system, common makers' installation charts). Clear opening minimums and the
 * appliance's own envelope for the 3D placeholder. Always confirm against the chosen model's installation sheet. */
export type ApplianceKind='oven'|'compact-oven'|'microwave'|'fridge-freezer'|'fridge'|'dishwasher';
export const APPLIANCES:Record<ApplianceKind,{label:string;niche:{w:number;h:number;d:number};body:{w:number;h:number;d:number};integrated:boolean;vent:string}>={
  'oven':{label:'Built-in oven',niche:{w:560,h:585,d:550},body:{w:595,h:595,d:550},integrated:false,vent:'Leave a 50 mm air gap behind the oven: cut the back or omit it in this niche.'},
  'compact-oven':{label:'Compact oven / combi microwave',niche:{w:560,h:450,d:550},body:{w:595,h:455,d:550},integrated:false,vent:'Leave a 50 mm air gap behind the appliance.'},
  'microwave':{label:'Built-in microwave',niche:{w:560,h:362,d:320},body:{w:594,h:382,d:320},integrated:false,vent:'Follow the maker\'s vent gap above the microwave.'},
  'fridge-freezer':{label:'Integrated fridge-freezer',niche:{w:560,h:1775,d:550},body:{w:540,h:1770,d:545},integrated:true,vent:'Air flows in at the plinth and out at the top: fit a plinth vent grille and leave a 40 mm chimney behind.'},
  'fridge':{label:'Integrated fridge',niche:{w:560,h:820,d:550},body:{w:540,h:820,d:545},integrated:true,vent:'Fit a plinth vent grille and leave a 40 mm chimney behind.'},
  'dishwasher':{label:'Integrated dishwasher',niche:{w:600,h:820,d:550},body:{w:598,h:815,d:550},integrated:true,vent:'Dishwashers usually stand between units with no carcass of their own.'},
};
/** A niche may exceed the minimum by this much before filler strips are needed. */
export const APPLIANCE_SLACK_MM=40;

/**
 * Vanity washbasin: the waste trap hangs behind the top drawer. Drawers whose top is within trapDropMm of the basin are
 * kept trapDepthMm clear of the back (a workshop-friendly alternative to a U-cut drawer).
 */
export const BASIN={trapDropMm:350,trapDepthMm:200,maxOverhangMm:60} as const;
/** Loose glass top on a dresser or sideboard. */
export const GLASS_TOP={thicknessMm:6,insetMm:5} as const;
/** Suspension files: A4 or foolscap folders hang from rails along the drawer sides (frame spans 300-450 mm),
 * or, in narrow pedestals, from cross rails front and back (needs about 330 mm of box depth).
 * The folder needs about 250 mm clear inside the box. */
export const FILE_DRAWER={minInnerHeightMm:250,minInnerWidthMm:300,maxInnerWidthMm:450,folderSpanMm:330} as const;
/** LED strip lighting: a 12 V strip in an aluminium profile under the top of a lit section, set back from the front edge.
 * Drivers are sized with 20 % headroom over the strip load. */
export const LED_STRIP={wattsPerM:10,setbackMm:30,profileMm:[16,8] as [number,number],driverHeadroom:1.2} as const;
/** Tilt-out shoe bins: the flap pivots at its bottom edge and opens about 35 degrees.
 * Shoes stand on end, so the bins suit shallow cabinets. */
export const SHOE_TILT={openDeg:35,maxDepthMm:400,minLeafHeightMm:150} as const;

/** Single-rod hanging height and double-hang rod heights above the cabinet bottom (wardrobes). */
export const ROD_HEIGHT_MM={single:1750,doubleUpper:2050,doubleLower:1050} as const;
