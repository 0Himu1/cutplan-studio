# Home furniture layout (step 2 of the interior pipeline)

Status: parts 1–4 implemented, browser-only, 26 November 2026. There is no hosted schema yet. It follows the [floor layout](home-floor-layout.md).

## What is in

- **Furniture element** (`kind: 'furniture'` in `src/lib/home/model.ts`):
  - It stores a product id, a tag (for example BD-01), its centre and rotation, its width, depth and height, and its height above the floor.
  - It also stores catalog parameters and an optional **wall anchor** (wall, side, offset along the wall, gap). Attached items move with their wall and become free-standing if the wall is deleted.
  - Cabinetry also carries the manufactured `cabinet` (`FurnitureInput`). Its size must match the footprint, or the home will not load.
- **Catalog** (`src/lib/home/catalog.ts`):
  - Ready-made items, each with size presets and limits: bed, sofa, armchair, coffee table, dining table (chairs placed automatically), chair, TV, rug, plant.
  - One cabinetry product for each cabinet-engine preset (`src/lib/furniture/presets.ts`).
  - Each item can define a clearance zone and its reason, for example walking space beside a bed or room to pull out chairs.
- **Models built in code** (`furniture-models.ts`): 3D primitives and plan symbols are built from the same parameters. Resizing changes parameters (seat count, mattress size), never scales the model. Cabinets are drawn from the engine's own panels, glass parts and hanging rods (`cabinetry.ts`).
- **Placement** (`placement.ts`):
  - Items attach to the nearest wall face within 600 mm of their back and slide into a corner when within 150 mm. Alt places freely.
  - You can type an exact distance from any side to a wall.
  - Edge handles resize the item while the opposite edge stays put.
  - Shortcuts: R rotates 90°, Ctrl+D duplicates, arrow keys nudge, Shift+L locks.
- **Layout warnings** (`clearances.ts`). These are soft and never block anything:
  - items overlapping each other, or running into a wall;
  - items in a door's swing;
  - too little walking or use space;
  - TV viewing distance outside 1.2–1.63 × the diagonal.
- **Cabinet guide** (`home-cabinet-inspector.tsx`) walks through five steps: Type (choose a layout), Size (with fit to the wall and ergonomic hints), Doors, Review and Advanced.
  - **Doors** covers style (wooden, glass in an aluminium frame, glass in a wooden frame, none), hinged or sliding, hinge side and handles.
  - **Review** lists the board panel count and the glass & hardware schedule.
  - **Advanced** is the full compartment form. Saving there keeps the design as a custom layout.
  - Preset cabinets are rebuilt from preset, size and options on every change, so resizing never breaks them.

Glass and aluminium doors and glass shelves are bought in. They appear only in the schedule; the cabinet body still goes to nesting and CNC.

## Still to do

- Drag handles in the 3D view.
- Wall elevation view and "Fill this wall".
- Corner (L-shaped) units and filler panels.
- Materials step in the cabinet guide.
- Schedules and a whole-home cut list ("Manufacture this home").
- Room templates and PDF sheets.
