# Home import: floor plans from PDF, DXF and DWG

Status: all phases built. The owner imported the exported sample into SketchUp on 28 December 2026. Branch `feature/home-import`.

**This repository is public.** Only the invented sample flat may appear here. Results for client plans are reported to the owner in chat.

## Goal

Choose a plan file, check a preview, press Import, and get a new home with the right walls, columns, openings, rooms and furniture. Every face is within 3.2 mm (1/8 inch) of the source. Everything moved, resized, guessed or left out is listed before the import.

`file -> reader -> PlanDraft -> build home -> check -> preview and report -> Import`

## Results

| Phase | File | Found / expected | Largest error | Time |
| --- | --- | --- | --- | --- |
| 0 | – | No import yet | – | – |
| 1 | – | No import yet: the home model only | – | – |
| 2 | Sample flat (PDF attachment) | Walls 17/17, columns 5/5, windows 4/4, openings 5/5, beam 1/1, rooms 4/4, furniture 12/12 | 0.00 mm | 1.5 s to the preview |
| 3 | Sample flat, DXF layers | All of the same elements, hinges, swings and names | 0.61 mm | - |
| 3 | Sample flat, plotted sheet PDF | All of the same elements, hinges, swings and names | 2.03 mm (furniture), 1.02 mm (walls) | 2.2 s to the preview |
| 3 | Sample flat, import PDF with its attachment ignored | All found; built-in furniture has no names in this drawing | 0.00 mm | - |
| 4 | Sample flat, DWG | Same as its DXF | 0.61 mm | 2.0 s to the preview |
| 5 | Sample flat, PDF of lines, traced | 5 walls and 1 crossing | under 1 mm (limit 12.7 mm) | |
| 5 | Sample flat, picture turned by 2 degrees, traced | 4 walls | 0.8 mm (limit 12.7 mm) | |
| 6 | Sample flat (import file and DXF) | Furniture 12/12, no plain boxes left; the counter, sink and hob are one kitchen | 0.00 mm, 0.61 mm | - |

Phase 3 and 4 errors compare the plan read from the lines with the exact plan. The limit is still 3.2 mm.

## Findings before Phase 1

- **Saved homes can be locked out by a large import.** `store.ts` writes without checking `MAX_HOME_BYTES`, but reading refuses anything above it, and then every home shows as unreadable. Phase 2 must check the size before writing.
- **An older version of the app cannot read new fields.** The strict parser refuses the whole list if one home has an unknown door type. Data is left untouched, but homes stay hidden until the newer version runs again. This matters when switching branches on the same address.
- **Stripes in 3D** come from walls and columns that share the same faces (`mesh-plan.ts`).
- **Storey height** exists in `home-inspector.tsx` only for an empty selection, and the panel is closed then. New columns use the storey height already; new walls use the Wall tool's own height.
- **A wall end is a node on the centre line.** An opening that reaches a crossing wall's face therefore stops half a wall thickness before the node. Only thin partitions, columns and changes of thickness need the full length.
- **Sizes outside the catalog** are normal: closets shallower than any wardrobe, counters longer than any unit, and counters that are not rectangles.

## Phase 1 plan: the home model

Each point starts with a failing test. A saved home in today's format is added as a fixture first, and must load to the same data.

1. **Opening without a door.** New door type `open`: no frame, leaf or swing. Update the parser, labels, plan symbol, 3D, the swing check, the inspector and the Door tool. Walk already passes through doors.
2. **Openings at wall ends.** Validity needs 0 mm at an end. Placing by hand still prefers 50 mm, so the tools feel the same.
3. **Columns join walls.** In `rooms.ts`, wall ends that stop inside or against a column are linked for room finding only. Nothing is saved, and room keys still use wall ids, so saved names stay. Clear area ignores the column. An old home whose room was open at a column will now show that room.
4. **No stripes.** Cut the column's area out of the wall solids in `mesh-plan.ts`. The test checks that no wall solid overlaps a column.
5. **Storey height and slab thickness** get a button that opens the panel. The wall tool starts from the storey height. Existing walls and columns do not change by themselves.

**Gate:** unit tests for each point, the old home unchanged, and a hand-made room with a corner column seen closed and clean in 3D.

### What was built

- **Opening without a door:** door type `open`. It has no 3D parts and no swing check. In the plan it is a gap with dashed lines.
- **Openings at wall ends:** `fitHosted` keeps any position that fits, up to the very end. Only an opening that must be pushed back onto its wall gets 50 mm.
- **Columns join walls:** `src/lib/home/column-joins.ts` builds a temporary wall graph for room finding. A loose wall end within 10 mm of a column joins the other walls there: at a corner, in line, with a step, or against a wall that runs through. Nothing is saved.
- **No stripes:** `mesh-plan.ts` cuts the column out of the wall solids. A wall stays solid above a shorter column.
- **Storey panel:** a button on the plan's right rail. The Wall tool follows the storey height. Existing walls and columns keep their own height.
- **Old homes:** `tests/fixtures/home-saved-2026-12.json` was made before the change. It must load the same and give the same rooms and 3D.
- **Not covered:** a beam that shares a face with a wall or column can still show stripes when the cut-away is off. Check this with the sample in Phase 2.

## Phase 2 plan: exact import

New pure files in `src/lib/home/import/`, screens in `src/components/home/`.

1. **`plan-draft.ts`**: the neutral shape, in mm, y down, with a source for each item.
2. **`read-360.ts`**: strict check of the 360-plan JSON. Refuses a newer version, wrong units, bad numbers and too many items.
3. **`read-layout.ts`**: the app's own Download layout file, checked by `homeData`.
4. **`read-pdf.ts`**: `pdfjs-dist` (Apache-2.0) in a worker, loaded only on import. Reads the attachment and draws the page for the preview.
5. **`build-home.ts`**: runs, centre lines, crossings, openings, columns, rooms, furniture. A run is split wherever the thickness or the centre line changes, so each piece keeps its real faces.
6. **`check-home.ts`**: works out the real faces from the finished home and compares every element with the draft.
7. **Furniture.** Use a catalog item only when the real size is inside its limits. Split a wide closet into equal units when each unit fits. Otherwise place a plain named box of the real size.
8. **Plain shapes** for stairs, voids and counters: one new element with a name, an outline and a height. A parapet becomes a low wall. Unmeasured areas are listed, not built.
9. **Room names.** One closed space can hold several names. They are stored as optional labels with a position.
10. **Store.** `importHome` writes the finished home in one step, after checking size and count. Cancel writes nothing.
11. **Screen.** Import button and drag and drop on Projects, then preview, lists and Import.

**Accuracy check:** `scripts/check-home-import.mjs <file>` prints counts, the largest error and the five worst elements. It takes the path as an argument, so client files stay outside the repository.

**Gate:** the sample and both private plans have 100% of walls, columns, windows and openings, a largest error of 3.2 mm or less, and every furniture item present.

### What was built

- **Files that open:** a PDF with a `360-plan.json` attachment, a 360-plan JSON file, and the app's own layout file. Any other file gets a message that says what to do. Nothing is uploaded.
- **Walls and rooms:** clean corners and T-joints share a node. Elsewhere (a step, a change of thickness, a column) the wall keeps its real end, and the new optional `joins` field closes the room. Joins are used for room finding only. A room's area stops at the column faces.
- **The check** measures the finished home, not the reader's numbers. `TOLERANCE_MM` is 3.2.
- **Furniture:** a catalog model is used only at the exact size. A wide closet becomes equal units, which is reported. Everything else is a named plain shape of the right size.
- **Dining sets:** the table inside the furniture library's 6 and 8 seat blocks is known (72 × 36 and 84 × 42 inches), so it is listed as assumed. Any other set gets a standard table and is listed as guessed.
- **Floors:** an open space that holds a living room and a kitchen gets a wood floor, not tiles.
- **Store:** a list of homes that would be too large to read again is refused before writing.
- **Preview:** the drawing with the new home on top, counts, the largest error, and the lists. A guessed table size, a split closet and the heights can be changed before Import.

### Known limits

- Stairs and voids are flat marks. Toilets, basins and counters are plain boxes with typical heights. See Phase 6.
- Layout warnings appear for a sink in a counter or a chair under a table. See Phase 6.
- Moving or deleting a column in an imported home leaves its room line in place.
- A branch without Phase 2 cannot read a home that was imported here. The data stays untouched.

## Phase 3: layered PDF and DXF

`file -> read-dxf / pdf-drawing -> Drawing -> scale and layer roles -> readLayers -> PlanDraft`, then the same build, check and preview as Phase 2.

- **DXF:** our own small reader for text DXF (`read-dxf.ts`), so there is no new dependency. It reads lines, arcs, polylines, text and nested blocks, and skips hidden layers and paper space. The unit comes from the file. Without one, the user chooses it or measures a known distance.
- **PDF:** the page's lines and text with their layers (`pdf-drawing.ts`). The scale is accepted only when written dimensions agree with the lines beside them (`drawing-scale.ts`). Otherwise the user must say. With several pages, the page with the most wall lines is used, and the report says so.
- **Layers:** the company's names are certain. Similar names are proposed. Unknown names are listed, and the user can change the use of any layer (`layer-roles.ts`).
- **Legend:** only the group with the most wall area is built. The rest is reported as left out.
- **Walls** come from closed outlines, cut into straight boxes (`outlines.ts`). Slanted and curved walls are not built and are reported.
- **Doors:** hinge and swing come from the arc. A bare rectangle is read as a sliding door, listed as guessed, and can be changed in the preview.
- **Furniture:** DXF blocks by name. In a PDF, by size and line pattern from the company's furniture library (`furniture-library.ts`, made by `scripts/make-furniture-library.mjs`). Name and front can be corrected, or an item left out.
- **The check:** a wrong face is measured by its own depth (`wrongSize`). Before, two thin slivers that met in a corner counted by their length. The limit did not change, and a test proves that a real error is still caught.
- **Measuring:** `node scripts/check-home-import.mjs <drawing> --exact=<exact plan.json>` compares a drawing with the exact plan.

### Limits of Phase 3

- A plotted PDF rounds its lines by up to about 2 mm. The report says so. A DXF is better when there is one.
- In a PDF, the front of a symmetric item (a dining table, a square table) and a mirrored item can be the wrong way round. The report says when names and fronts are guessed from plain boxes.
- The sample's sheet PDF and DXF have the company's title block, so they are not in this repository. The tests write their own DXF (`tests/helpers/sample-dxf.mjs`) and read the import PDF with its attachment ignored.
- Binary DXF and PDFs without layers are refused with a message that says what to do.

## Phase 4: DWG reader test (28 December 2026)

Tested outside the app. Nothing was added to `package.json`. Each reader turns the DWG into DXF text, which our own `read-dxf.ts` then reads, so there is still one import path.

| Reader | Licence | Sample DWG against sample DXF | Sample time | A 5 MB DWG |
| --- | --- | --- | --- | --- |
| `@node-projects/acad-ts` 3.11.0 | MIT | Same (0.00 mm, same names, hinges and swings) | 0.3 s | about 11 s |
| `dwg-to-dxf` 0.1.2 | MPL-2.0 | Same | 0.2 s | about 2 to 3 s |
| `@mlightcad/libredwg-web` 0.10.1 | GPL-3.0 | Same | 0.15 s | about 2 to 3 s |

- All three refuse an empty, cut short or damaged DWG without a crash.
- **GPL-3.0:** code sent to a visitor's browser is generally treated as distributed, so the app itself could have to be offered under the GPL. This is not legal advice.
- **MPL-2.0:** only changes to the library's own files must be shared. The notice and a link to its source must stay.
- **MIT:** keep the copyright notice.
- **Recommended:** `acad-ts`: the simplest licence, readable TypeScript and recent releases. It is slow on large files, so it must run in a worker. `dwg-to-dxf` is faster, but it is a ready-made binary from one person, two months old.
- **Chosen by the owner on 28 December 2026:** `@node-projects/acad-ts` 3.11.0 (MIT), pinned. Its notice is in `public/licenses/`.

### What was built

- **`read-dwg.ts`** turns the DWG into DXF text with the library and gives it to `read-dxf.ts`. One path checks and reads every CAD file.
- **`dwg-worker.ts` and `open-dwg.ts`** run this away from the page. The library (1.3 MB) loads only when a DWG is chosen. The worker stops at the end, on Cancel, or after 2 minutes.
- **Nothing is lost silently.** Objects that the library or our reader cannot read, and parts linked from another drawing file, are listed under Left out. This also covers DXF.
- **Tests** make a DWG of the invented flat in six formats (2000 to 2018), so no DWG file is in this repository.

### Limits of Phase 4

- A 5 to 7 MB drawing takes about 10 to 17 seconds. The page can still be used.
- Two drawings made by others were tried in the preview. One has walls drawn as loose lines, not closed outlines, so the import says that no walls could be read. More of these are to be expected; they can be traced (Phase 5). Phase 5 (tracing) is for these.
- DWG formats older than 2000 are not tested.

## Phase 5: trace a scan, a photo or an unknown PDF

### What was built

- **What opens for tracing:** JPG, PNG and WebP pictures, and PDFs without layers. A layered PDF, DXF or DWG whose walls cannot be read has the button **Trace it instead**. Walls are never guessed.
- **A new project** is made with an empty plan and the picture behind it. In an open home, **Trace a picture** on the right rail adds, changes or removes one.
- **Size** comes from two points and a typed distance, from the sizes written in the drawing, from the scale list (PDF) or from the unit in the file. A second distance is then compared, with 1/2 inch as the limit. Without a size, the panel and the canvas both warn.
- **Snapping to lines** (`trace.ts`). The app keeps a wall by its middle line, but drawings show its two faces. The Wall tool therefore finds the middle between two parallel faces 50 to 500 mm apart, the corner of two such lines, and the wall thickness. The line runs on 650 mm past its faces, because corner columns are often wider than the wall. Other tools snap to corners and lines.
- **No rounding while tracing.** The 10 mm and 50 mm grid is off while a picture is shown, because it would change the sizes in the drawing.
- **Typed length:** type a number while drawing a wall or beam, then press Enter. The direction is that of the pointer.
- **Crossing walls** (`draw-wall.ts`) are cut and joined, with or without a picture. Rooms keep their names. If a door, window or balcony would be moved or lost, nothing changes and a message says why.
- **Storage** (`trace-store.ts`): IndexedDB `cutplan.trace.v1`, one picture for each home, at most 5000 pixels on its long side. It is drawn again first, so hidden data such as the place of a photo is not kept. Deleting a home deletes its picture. The home data has no new field.
- **CAD drawings with several plans** are cut at empty bands of 3 m. The parts are listed as pages, and the number of objects not shown is given.

### Limits of Phase 5

- A photo taken at an angle has no single scale. The second distance shows this, but the app does not correct it.
- When one dot of a picture is wider than 1/4 inch, the panel says that 1/2 inch is hard to reach.
- Undo does not change the picture, and **Download layout** does not include it.
- HEIC photos must be saved as JPG first.

## Phase 6: missing objects

### What was built

- **New catalog items** (`catalog-fixtures.ts`, `fixture-models.ts`): toilet, squat pan, wash basin, shower tray, shower head, bathtub, bar stool, side table, table or desk, office chair, washing machine, refrigerator, kitchen sink, hob, stairs, void and lift shaft. The coffee table can be a triangle. Every part of a model stays inside the size of its item.
- **Counters become kitchens** (`import/counters.ts`). Each counter is its own kitchen with one straight run, because a kitchen has one depth and drawn counters often differ. A counter that goes round a column becomes one kitchen for each depth. The sink and hob keep their exact place and size. The app chooses the doors, puts none behind another counter, and adds no wall cabinets.
- **Counters the kitchen tool cannot hold** (slanted, or too small or deep) are a `counter` with the drawn outline. The report gives the reason.
- **Built-ins outside the workshop's sizes** are a `built-in`: a picture with doors, drawers or shelves, and no cut list. The report names them.
- **Stairs** climb the way the drawing says. If it does not say, the way is listed as a guess and can be set in the preview. **Voids** cannot be walked on. A room named LIFT gets a lift shaft of its size.
- **Warnings:** a chair or stool under a table or desk no longer overlaps it, and does not block the front of the desk. A corner sofa counts as an L, so a table can stand in its corner. Real clashes still warn.
- **Older homes:** `shape` and `floor-mark` still open unchanged. There is a test for this.

### Limits of Phase 6

- Assumed heights: counters 900 mm, basin counters 850 mm, each stair step 150 mm, lift 2300 mm.
- A free-standing refrigerator is its own item, not a part of a kitchen.
- The counters of one kitchen are separate in Kitchen studio.
- A void is a dark area on the floor. The floor under it is not cut.
- Meeting tables and the manager desk of the block library have no model and stay plain boxes, which the report names.

## Phase 7: better 3D

### What was built

- **Room looks** (`finishes.ts`, stored in `roomMeta`): six floors (wood, dark wood, tile, dark tile, stone, marble), four wall finishes (paint, tile, wood panel, stone), a wall colour, and a ceiling light (warm, neutral, cool or none). All fields are optional, so older homes open unchanged.
- **Wall faces know their room.** One wall can have a different colour on each side, also where it passes several rooms. Columns do the same. The inside edges of an opening follow the room beside it.
- **Patterns** (`home-textures.ts`) are drawn by the app at real size: 600 mm floor tiles, 300 mm wall tiles, 150 mm boards. No picture files are loaded.
- **Ceiling** in Walk, with a switch. The 3D view from above stays open.
- **Room lights** light only their own room. Each face carries the lamps of its room, so light does not pass through walls and no shadow is calculated for lamps. Daylight goes down when they are on.
- **Saved views** (`views.ts`, stored in `views`, 24 at most) keep the camera of 3D or Walk. Editing the home no longer moves the camera, unless the size of the home changes.
- **Save picture** gives a PNG at least 2560 pixels wide. It stays on the computer.

### Speed

Intel Iris Xe, 1440 x 900, middle value of each run, old and new code measured one after the other. "Large" is a local flat with about 1100 parts.

| | Sample before | Sample after | Large before | Large after |
| --- | --- | --- | --- | --- |
| One 3D frame | 12.4 ms | 9.8 ms | 21.8 ms | 15.6 ms |
| One Walk frame | 11.4 ms | 8.4 ms | 14.4 ms | 7.0 ms |
| Open 3D | 0.33 s | 0.46 s | 0.78 s | 0.92 s |
| Open Walk | 0.34 s | 0.40 s | 0.69 s | 0.88 s |

Frames cost less because shadows are drawn again only when something moves or changes. With room lights on, a 3D frame of the large flat took 25.9 ms in one run that was not compared side by side.

### Limits of Phase 7

- Furniture gives no shadow under room lights.
- A space that walls do not close is not a room, so it has no ceiling, colour or lamp.
- A chosen colour is matched by eye to normal daylight. Light and shade still change it.
- Lamp places are chosen by the app and cannot be moved.
- Colours and finishes are for the picture only. They are not in a cut list or a price.

## Phase 8: export the whole home

**Export 3D model** in the header writes the home for SketchUp (`.dae`) or as `.glb`. It works in every view and nothing leaves the computer.

- `export-model.ts` turns the home into the neutral model of the cabinet exporter. The same writers then make both files, so cabinets and homes cannot drift apart. `ExportPart.groups` is new and optional; a cabinet file has none and is written as before.
- **Real size.** Lengths are mm in the `.dae` file and metres in the `.glb` file. The outer corner of the home is at the zero point.
- **Groups:** Floors, 2D plan, Walls, Columns and beams, Doors and windows, Balconies, Furniture, Kitchens and Ceilings. Each door or item is one group with the name shown in the app. A second part with the same name gets a number.
- **Floors, Walls and 2D plan (T-17, 30 December 2026)** come from `export-shell.ts`, not from the pieces of the 3D view:
  - the floor is one slab under the whole home, also under the walls, with the floor of each room on top. A space whose walls do not close gets a plain floor when there is a wall or room on all four sides of it;
  - all walls are one closed solid without seams. A wall keeps a square end above a parapet;
  - the plan is lines on the floor: walls, openings, beams, furniture symbols and room names. It stays when a wall is deleted. Only the `.dae` file has it.
- `solid-union.ts` joins the outlines. Each solid is checked while it is made; if it is not closed, it is filled again with strips in another direction. It fills areas in strips, because the ear cutting of three.js laid triangles over each other when many rooms line up. It also gives touching triangles the same points; without that SketchUp leaves the solid open.
- **Cabinets** are exported from their boards, with handles, hinges and chosen finishes, not from the simple boxes of the 3D view.
- **Materials** keep name and colour. Tile, wood, stone and marble are drawn as PNG pictures at real size, so the `.dae` file comes in a zip with its pictures.
- **Designer base** in the export window leaves out furniture, cabinets and kitchens. The furniture layout stays in the 2D plan.
- **Doors and windows (T-17, 30 December 2026)** come from `export-openings.ts`, not from the 3D view. Their sizes were measured in the designer's own models:
  - each one is exactly as large as its opening and is one group with its own axes, so its box follows a turned wall;
  - door: frame up to 5 in deep at the face to which it opens, a 2 in leaf with eight raised panels, and a lever on both faces;
  - window: frame 3 in deep at the outer face, and sashes in groups of their own, each with a frame and 1/4 in glass. Sliding sashes are in two tracks. Sliding doors are built the same way;
  - **Leave door and window openings empty** keeps the holes and the lines on the floor, for the designer's own models.
- Doors, windows and drawers are closed. Walls have full height and no dark cut tops. Ceilings are added only when **Include ceilings** is on.
- `looks.ts` (palettes and finishes) and `prism-geometry.ts` moved out of the 3D view, so the view and the files use one source.

### Accuracy

The files are read back by `tests/read-3d-files.ts`, which shares no code with the writers.

| Sample flat | Result |
| --- | --- |
| Parts, apart from the walls, floors and plan | all of them |
| Outer wall size, 9144 x 6350 mm and the storey height | error below 0.01 mm |
| Same part in `.dae` and `.glb` | same names and materials, places within 0.01 mm |
| Opened with the three.js loaders | both opened on 28 December 2026; not repeated after T-17 |

### Limits of Phase 8

- SketchUp reads the `.dae` file only through **File > Import**. **File > Open** says that it is not a SketchUp model.
- Room lamps are not exported as lights. Saved views are not exported.
- Every item has its own geometry, so ten equal chairs are ten different SketchUp components.
- SketchUp replaces the names of groups and parts with its own (`Component1`). Other programs keep them.
- Since 30 December 2026 the `.dae` file is Z up and each group is a component (T-17). Before that, SketchUp melted the whole home into one lump.

## Phase 9 plan: drawings from other offices (T-18)

All three phases are built (30 December 2026). Measured on 30 December 2026 with three private DWG files, called A, B and C here.

### Causes, confirmed

1. **Several drawings in one file.** A holds two floors. B holds about 15 plan drawings, mostly copies of the same floors, some inside large sheet frames. C holds two plans and a large library of blocks. The import takes the group with the most wall area, so a sheet frame or a legend can win. Cutting at empty bands is not enough, because a frame joins the plans inside it.
2. **Walls are loose lines, not closed outlines.** This is the larger cause. With one floor cut out by hand, between 37 and 100% of the pieces on the wall layers still do not close, and 0 to 26 walls are found. Choosing a floor does not repair this by itself.
3. **No unit.** A has no unit in its header. Its length format is architectural (feet and inches), where one unit is one inch.
4. **Layer names.** Misspelled and short names, such as COLUM and Glass, are not known. Wall layers also hold stairs, frames, title blocks and tables.
5. **Smaller faults.** A stray block far away makes the plan tiny in the raw picture. Text codes such as `\L` stay in room names. All of B at once takes about 13 seconds on the page; one floor of it takes less than 0.1 second.

### Trial of a wall reader for loose lines

Outside the app: two parallel lines a usual wall thickness apart, with nothing between them, are one wall. The usual thickness comes from the drawing. In all six plans tried it was 5 inches, and 10 inches in three of them.

| Plan | Wall line length explained |
| --- | --- |
| A, two floors | 80% and 86% |
| B, a flat and a duplex floor | 83% and 70% |
| C, two plans | 87% and 96% |

This is a share of the line length, not a count of correct walls. The rest is mostly frames, steps, wall ends and lines that are not walls. Stair treads and entrance steps were wrongly taken as walls, so rows of equal lines must be left out.

### Phases

Each phase starts with failing tests on invented drawings and stops for the owner's OK.

1. **Choose one plan.** Find the separate plans, ignore sheet frames, and show them as pictures with their written titles. The user picks one or draws a box. A likely unit is proposed when the file has none, and the user confirms it. A file with one plan opens as it does today.
2. **Walls from loose lines.** Pair the faces, leave out stairs and steps, and close corners at columns and crossing walls. Closed outlines keep today's reader. Every paired wall is listed as read from loose lines.
3. **Names, doors, windows and rooms.** More layer spellings, windows and doors that lie in a running wall, clean room names. Written room sizes, such as 11'-2" x 13'-4", are compared with the built rooms, as a check that does not depend on our own reader.

**Gate:** the owner picks one floor from each file and gets walls, doors, windows and closed rooms. All existing import tests pass. The sample flat keeps its present errors.

### What was built in Phase 1

- **`plan-parts.ts`** finds the plans. Lines on the building layers that come within about 1.2 m of each other are one group. Sheet frames are recognised and ignored. Small details, bare outlines, stairs and title blocks are not offered.
- **The picker** (`home-import-plans.tsx`) shows each plan as a picture with its written title and size. **Draw a box instead** takes two clicks on the whole drawing. An object that crosses the edge is left out, never cut, and the report gives the number.
- **A file with one plan** opens as before. It is cut out only when it stands in a frame or among many other objects.
- **`likely-unit.ts`** proposes a unit from the length format of the file and from door swings. When the two disagree, nothing is proposed. It is never used until the user confirms it.
- **Trace it instead** now takes only the chosen plan, at its real size.

| Drawing | Offered plans | From file to picker |
| --- | --- | --- |
| A | 2 of 2, with titles; inches proposed | 1.6 s |
| B | 14 cards; one card holds two plans that stand 1.2 m apart | 5.6 s |
| C | 2 of 2, none of the block library | 11.2 s |

Almost all of the time is reading the DWG. After a plan is chosen, the preview takes 0.1 to 0.3 s.

### Limits of Phase 1

- Two plans closer than about 1.2 to 2.4 m can be offered as one. Draw a box then.
- A plan smaller than 3 m on one side is not offered. Draw a box then.
- A box needs a mouse or a finger; the cards also work from the keyboard.

### What was built in Phase 2

- **`loose-walls.ts`** pairs loose faces. It runs only when more than 10% of the line length on a wall or parapet layer does not close, or when a closed outline is far too thick for a wall. Other drawings keep the reader they had.
- The usual thicknesses come from the drawing. A thickness with less than 4% of the length is left out. The most usual one chooses first, so the gap between two walls is not a third wall.
- Corners, T-junctions and crossings are filled. A break of up to 300 mm in one face is bridged when the other face runs on.
- Rows of equal lines (stairs, steps) and rows of equal boxes (slats) are not walls.
- **Columns over walls** (`stopAtColumns` in `wall-runs.ts`): a wall that ends inside a column stops at its face, so rooms close.
- **An old fault is repaired:** a few slanted lines on the wall layer turned a level plan by about 0.25 degrees, and then few of its walls were read. The most common direction now decides.
- The report says under Guessed that walls come from loose lines, and under Left out how much of the wall lines is not built.

| Plan | Walls built / found | Rooms | Wall line length explained |
| --- | --- | --- | --- |
| A ground | 45 / 48 | 1 | 65% |
| A first floor | 30 / 33 | 1 | 64% |
| B flat (card 14) | 43 / 43 | 8 | 98% |
| B duplex ground (card 11) | 33 / 33 | 3 | 73% |
| B, card 5 | 56 / 56 | 10 | 80% |
| C sanitation | 164 / 164 | 1 | 92% |
| C flat | 28 / 28 | 0 | 87% |

A was measured with COLUM set to columns and Glass set to windows by hand. "Built" compares the home with the walls that were found; it does not prove that every wall in the drawing was found. The pictures were compared by eye.

### Limits of Phase 2

- **Most rooms in A and C stay open.** Their doors and windows are gaps that are not read before Phase 3. In A, 3 walls are wrong because of wrongly read doors.
- The balcony walls that share a line with a window, and some duct walls, can be wrong or missing.
- A wall layer with more than 6000 straight lines is not paired.


### What was built in Phase 3

- **Layer names:** COLUM, Glass, FUR and misspelled hatch layers are proposed. A layer with an unknown name that holds two or more room names or sizes is proposed for room names. The user can change every one.
- **Doors** (`read-doors.ts`, only with loose walls): a wall that runs on behind a door is opened there. The drawn leaf decides between two possible walls. Stretched door blocks and frame posts are understood.
- **Windows and doorways** (`wall-gaps.ts`, only with loose walls): glass lines in a gap or in a running wall are windows. Two lines across a whole gap are a window, and the report says so. A gap of 600 to 1300 mm without a door is an opening without a door, listed under Guessed. Corridors, and gaps with a wall close beside them, are not doorways.
- **Room names** (`room-names.ts`): the size is separated from the name, VER becomes Verandah, and notes such as TV or UP are not rooms.
- **Written room sizes** are compared with the built rooms, wall face to wall face. Up to 2 inches still agree. This check does not depend on our reader. It is a section of its own in the report.
- Named spaces are now counted in the room where the name stands. Before, two rooms with one name were both counted when one was closed.
- Single lines on furniture layers are no longer furniture of zero depth.

| Plan | Walls | Windows | Doors and openings | Closed rooms | Named spaces | Written sizes that agree |
| --- | --- | --- | --- | --- | --- | --- |
| A ground | 47 / 47 | 11 / 11 | 4 / 4 | 6 | 6 / 10 | 5 / 10 |
| A first floor | 33 / 33 | 1 / 1 | 3 / 3 | 2 | 1 / 7 | 0 / 7 |
| B flat (card 14) | 43 / 43 | 12 / 12 | 10 / 10 | 8 | 3 / 5 | 2 / 5 |
| B duplex ground (card 11) | 33 / 33 | 10 / 10 | 7 / 7 | 3 | no names | none written |
| B, card 5 | 56 / 56 | 10 / 10 | 9 / 9 | 11 | 1 / 1 | 0 / 1 |
| C sanitation | 164 / 164 | 76 / 76 | 46 / 46 | 17 | no names | none written |
| C flat | 28 / 28 | 0 | 6 / 6 | 1 | no names | none written |

The numbers are built / found, with the layers as the app proposes them. Every size that agrees is the same to the inch.

### The gate, and what is left

The gate is met in part: walls, doors, windows and some closed rooms come from each file, but **not every room closes**.

- A first floor: most windows are drawn with lines that do not agree with the walls, on the text layer. They are not read, so 6 of its 7 named spaces stay open.
- A ground: the living room, the dining room and two verandahs stay open, at a bay, at a corner with a 45 mm step, and beside a parapet that does not reach the wall.
- B: the kitchen and dining room have no wall between them and the outside line in the drawing.
- C flat: its windows are wide gaps without any line, so nothing says that they are windows.
- A sliding door drawn as closed thin boxes on the wall layer is read as wall.
- A doorway between two crossing walls, with no wall end beside it, is not found.

These places are finished in the app by drawing a wall or window, or with **Trace it instead**.

**Not promised:** slanted and curved walls, and lines that are wrong in the drawing. They stay listed under Left out.

## Open questions for the owner

1. **The sample's Living area does not agree with its walls.** The room box ends at 95 inches, which is the column's face. The wall face is at 100 inches. Between the walls the area is 230.9 sft, not 218.8 sft (5.5% more). The other three rooms agree. Until answered, no test uses the Living number.
2. **Heights** are not in the files. Without an answer the import uses the app's defaults and lists them as assumed.
3. **Dining tables:** answered for the library's own blocks. Other sets still need their table size.
