# Plan: leg stands and glass carcass sides (tracker A1, A2)

A1 now uses two framed sides, each with four rectangular board members and one purchased pane. See [D25](tracker.md#decision-log). A2 and A4 were implemented in the earlier B5 pass. A3 remains a proposal. The design notes below predate implementation.

As built, A4 differs from the model below: the return is a second carcass from the same engine, turned 90° with its corner end side removed, so top, bottom and shelves are two straight panels rather than one notched L panel.

Reference images: `Referances/Cabinets/Glass display` GD1-4 and GD8-9 (Milsbo, Rudsta, Blåliden, Fabrikör). Many of the studio's own dinner-wagon renders also stand on legs.

## A2: leg stands

### Model

Add an optional cabinet-level `base` option. When it is absent, the base stays plinth or wall, exactly as today.

```ts
base?: {kind:'legs'; heightMm:number; legSection:'square'|'round'; legSizeMm:number; insetMm:number;
        material:'steel'|'timber'; stretcher?:'none'|'perimeter'|'cross'}
```

- `heightMm` replaces `skirtingHeightMm` for the carcass offset. The bottom panel sits at `heightMm`. The engine already shifts everything by `skirtingHeightMm`, so legs reuse that path with the plinth rail suppressed.
- Legs and stretchers are **bought-in items** (`PurchasedItem` category `leg`, with `positionMm` and `lengthMm`). They are not sheet parts, so nesting and CNC stay untouched.
- Validation:
  - Leg count grows with width: 4 legs, or 6 when the width is over 1200 mm.
  - Warn when height ÷ footprint depth is over 4.5. This reuses the anti-tip rule in `construction-rules.ts`.
  - Wall mounting and legs cannot be combined.

### Touch points

| Layer | Change |
| --- | --- |
| `cabinet.ts` | Parse and validate `base`. Map it to `skirtingHeightMm`. Skip the plinth panel. Push leg items. |
| `purchased.ts` | Add `legItems()` and a `'leg'` category. |
| `cabinet-hardware.ts` | Draw legs as boxes or cylinders and stretchers as thin bars, using the hardware materials. |
| `model-export.ts` | Already flattens hardware objects, so nothing beyond the new geometry. |
| `home/cabinetry.ts` | Floor footprint unchanged. The 2D plan symbol may show leg dots. |
| Form | A "Base" choice under Construction (Plinth / Legs / Wall), with leg fields shown only for Legs. |

Risk is low: an absent option keeps current output. There is no `ENGINE_VERSION` bump.

## A1: glass carcass sides and top

### Model

Add per-part glazing on carcass parts. Keep it presentation and schedule only, like glass doors.

```ts
glassCarcass?: {sides?:boolean; top?:boolean; frame:'alu'|'timber'; frameFaceMm:number}
```

- A glazed side becomes a **frame of sheet strips plus a bought-in pane**. The strips can be cut, so they stay sheet parts. Each side yields a front stile, a rear stile, a top rail and a bottom rail, plus a pane `glassPart` with `glazing: 'alu-frame' | 'wood-frame'`.
- Shelves and partitions still need a carrying face. The stiles carry the shelf pins. Glass shelves rest on pins in the stiles, which matches GD1-4.
- Structural check:
  - Glass sides give no racking strength, so require a back panel, or warn and list corner brackets.
  - Warn when the height is over 1600 mm without a fixed middle shelf.

### Touch points

| Layer | Change |
| --- | --- |
| `cabinet.ts` | Replace the side and top panels with a four-strip frame when glazed. Panel ids `cabinet/side-left/stile-front` and so on, so material overrides keep working per strip. |
| `compartments.ts` | `cabinetInterior()` is unchanged, because a frame is still body thickness. Shelf `notches` are not needed. |
| `collisions.ts`, nesting, sheets | No change. The strips are ordinary panels. |
| `cabinet-hardware.ts` | Panes reuse `glassPartObject`. |

Risk is medium. It changes panel ids for glazed designs only, so it needs migration notes for material overrides on old `side-left` ids. It applies only when the option is set.

## A3: steel-frame cabinets

These are thin welded steel cabinets (Milsbo, Rudsta). They do not fit a sheet-cutting product. Option: a **render-only "metal frame" look** that draws carcass panels as 20 mm profiles plus glass, flagged "not producible in the workshop". Recommend deferring it until a customer asks.

## Order

1. A2 legs. Smallest change, and it helps sideboards and dinner wagons in later batches too.
2. A1 glass sides.
3. A3 only on request.

## A4: L-shaped corner carcass (added after batch 5)

Reference images: `Referances/Cabinets/Corner wardrobes` (11 images). Kitchen corner units in later batches need the same thing. The home layout doc already lists "Corner (L-shaped) units and filler panels" as missing.

### Model

Add an optional cabinet-level `corner` option. When it is absent, the cabinet stays a plain box.

```ts
corner?: {side:'left'|'right'; returnWidthMm:number; returnDepthMm?:number /* default depthMm */;
          fronts:'both'|'main'|'return'}
```

- The footprint is an L: a main leg of `widthMm` × `depthMm`, plus a return leg of `returnWidthMm` along the adjacent wall.
- **Top, bottom and fixed shelves** become one L-shaped panel each. That is a rectangle `widthMm` × `returnWidthMm` with a corner notch of (`widthMm` − `depthMm`) × (`returnWidthMm` − `returnDepthMm`). The existing `notches` and `panelContour` already carry this into 3D, drawings, sheets and G-code. Nesting reserves the rectangular envelope (a known limitation).
- **Backs:** two backs, one per wall, meeting at the corner post.
- **Sides:** one end side per leg, plus the two inner faces where doors hang. Each inner face needs a 76.2 mm hinge-support strip, using the existing door-frame booking.
- **Fronts:**
  - `both`: one leaf (or pair) on each inner face.
  - `main` / `return`: one face gets doors, and the other gets a fixed filler panel. This matches PAX corner modules CW1, CW2 and CW6.
- **Interior:** the compartment tree applies to each leg separately (`compartments` and `returnCompartments`). The corner square stays open hanging space with a rod set diagonally or along the main leg.

### Touch points and risk

| Layer | Change | Risk |
| --- | --- | --- |
| `cabinet.ts` | Build the L carcass when `corner` is set. Validate that `returnWidthMm` > `returnDepthMm` + 100. | Medium: new code path, old path untouched. |
| `compartments.ts` | Run the existing builder twice, the second time rotated 90° into the return leg's frame. | Medium. |
| `collisions.ts` | L panels already go through the notch contour. | Low. |
| `home/model.ts`, plan, 3D | Furniture has a rectangular footprint. An L needs a polygon footprint, plus wall snapping on two faces. | **High**: affects collision, snapping, plan symbols and saved homes. |
| Export | No change: panels and hardware already flatten. | Low. |

Recommended first step: build the L carcass in the cabinet editor only, and place it in homes as its bounding rectangle with a warning. Polygon footprints come as a second step.

## Order (updated)

1. A2 legs: unblocks Sundvik children's wardrobes, sideboards and vitrines.
2. A4 corner carcass, cabinet editor only: unblocks the 11 corner wardrobes.
3. A1 glass sides.
4. P9 cornice/gallery: needs a decision on whether trim counts inside `heightMm`.
