# Home floor layout (step 1 of the interior pipeline)

Status: implemented as a browser-only increment, 26 November 2026. No hosted schema or migration.

## Why

CutPlan is moving from "one project = one cabinet" to "one project = one home". The pipeline is:

1. **Floor layout:** walls, doors, windows, columns, beams and balconies.
2. **Furniture layout:** later; cabinetry products from the existing configurator are placed into rooms.
3. **Manufacturing:** the existing sheet nesting and G-code workflow.

This increment delivers step 1. Existing single-furniture drafts are kept unchanged and listed as **Furniture items**. Placing them into a home belongs to step 2.

## What a home contains

- **Walls.** Exterior (200 mm), interior (115 mm) or partition (75 mm). Each wall is a straight segment between two shared **nodes**, so connected walls move together. A wall drawn to the middle of another splits it, making a T-junction. Corners are mitred.
- **Doors.** Swing, double swing (main entrance), sliding (balcony), or an opening without a door.
- **Windows.** Casement, sliding, fixed, or vent (bathroom louvre).
- **Balconies.** A slab projecting from one face of a wall, with a glass rail, metal rail or parapet.
- **Hosted elements.** Doors, windows and balconies are children of a wall (`parentId`). Their position is a centre `offset` along the wall. They re-clamp when the wall changes, and are removed if they no longer fit. Openings never overlap each other.
- **Columns.** Free x/y position, rectangular or round. Walls that stop at a column are joined there when rooms are found.
- **Beams.** Two ends, each either a free point or anchored to a column. An anchored end follows its column.
- **Rooms.** Derived, never stored: the enclosed faces of the wall-centreline graph. The clear area is measured inside the wall faces. Names and floor finishes are stored in `roomMeta`, keyed by the room's sorted wall ids.

Every element has its own height, width and depth/thickness. All values are in millimetres. Child lists are derived from `parentId`, so they cannot drift out of sync.

## Storage

- Homes are saved under the localStorage key `cutplan.homes.v1`, in envelope `schemaVersion: 1`.
- Writes are serialized with `navigator.locks` and use optimistic `version` checks, the same approach as guest drafts.
- Parsing only keeps known fields and checks referential integrity. Corrupt or newer data is reported, never overwritten.
- The editor autosaves about 0.6 s after each change.
- **Deferred:** an account copy and a Supabase schema. Both wait until the model is final.

## Workspace

The home editor reuses the Precision CAD workspace chrome described in [the canvas overhaul](../delivery/CANVAS-EDITOR-OVERHAUL.md).

- **Left rail: drawing tools.** Select (V), Pan (H), Wall (W), Door (D), Window (N), Column (C), Beam (B), Balcony (L), Measure (M) and Delete. Tools with types (wall, door, window, column, balcony) work like Photoshop's grouped tools: a corner triangle on the button, and right-click, long-press or → opens a flyout. The last type used stays on the button.
- **Tool options strip.** A small pill shown only while a placement tool is active, like Photoshop's options bar. It is not a permanent toolbar.
- **Right rail: view toggles.** Snap, grid, wall dimensions and room labels in Plan; cut-away and lighting in 3D.
- **Snapping** works like AutoCAD object snaps, in priority order: endpoint, midpoint, on wall, polar angle in 15° steps, then grid. The active snap is marked on the canvas and named in the status bar.
- **3D** is an isometric dollhouse with walls cut away at 1200 mm and dark wall tops. **Walk** is a first-person view at 1600 mm eye height that collides with walls and lets you through doorways. Double-click a room in the plan to walk into it.

## Door and window animation

- Doors and windows are built closed. Each moving part (a door leaf, a casement sash, a sliding panel) has a motion: a hinge swing or a slide.
- Swing doors open 90° towards their swing side. Casement sashes open 70° outward; outward is the side that isn't inside any room. Sliding doors and windows slide one panel over the other. Fixed windows and vents don't move.
- **Open doors and windows** on the right rail (O) opens or closes everything, easing over about 0.8 s. Reduced motion skips the animation.
- To open or close a single door or window, click it in Walk or double-click it in 3D.
- Open/closed state is a view setting and isn't saved. In Walk, doorways can be walked through whether the door is open or closed.

## Units

- Geometry is always stored in millimetres.
- There is one display unit for the whole app (`cutplan.measurement-unit.v1`): millimetres, centimetres, metres, inches, feet + inches, or the original inch + suta.
- Every length field accepts a plain number in the current unit, or any unit written out in full: `2.4m`, `90cm`, `36"`, `11' 6"`, `3ft 2in`.
- Imperial units show areas in ft². Plan snapping then uses whole inches and the grid shows feet.
- CSV exports for cutting software use the current unit; feet + inches and inch + suta are written as decimal inches.

## Code

- Pure, unit-tested modules: `src/lib/home/model.ts`, `geometry.ts`, `snap.ts`, `rooms.ts`, `mesh-plan.ts`, `walk.ts`, and the generic history in `src/lib/history.ts`.
- Client code: `src/lib/home/store.ts` and `src/components/home/*`.
- Route: `/projects/home/[id]`.

## Known limits

- One storey only.
- Walls that cross in an X shape are not split automatically. To get rooms on both sides, end one wall on the other.
- Curved walls, typed length entry while drawing, and moving an opening to a different wall by dragging are not supported yet.
