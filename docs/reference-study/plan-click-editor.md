# Click-based cabinet editor plan

Approved by the owner on 23 December 2026. All phases, 0 to 8, are built on `feature/click-editor`. Based on the [wardrobe interaction study](cabinet-reel.md). Progress and decisions are in the [tracker](tracker.md).

## Context

Building a cabinet today means opening a docked form, editing nested compartment and section cards, then pressing Apply. For a plain two-door cabinet that form already has 57 controls and is 1,712 px tall. The demo reel does the same job with **pick a part, click a space, adjust it where it sits**. The goal is to make CutPlan work and feel like that, without losing the manufacturing output (cut list, sheets, G-code, quotes) that the demo does not have.

**Your decisions**

- Demo look with CutPlan branding: cream workspace, line-drawing model, red dimensions. A switch shows real board colours. Dark theme stays.
- Cabinets, wardrobes and the 72 templates first. Shoe rack, bookshelf, table, Home and Kitchen keep their current screens.
- The current form stays as an **Advanced** panel, closed by default.

**Studied:** `docs/reference-study/cabinet-reel.md`, all 39 stills, the replay notes and transcript, the tracker, the editor code and the running app. I worked from the stills and did not watch the video as motion; Phase 3 checks timing against it.

## What the screen becomes

| Area | Contents |
| --- | --- |
| Header | Logo, project name, units, undo, redo, save, **Sheet** button. Photo, quote, model export, materials, cutting sheets and history move into a More menu. |
| Model, left | W/H/D fields top left with door type and handle buttons below. Part tools top right: drawer, shelf, shoe rack, rail, upright. Base, Doors, Dimensions and Labels switches along the bottom. |
| Drawings, right | Front view (with/without doors), section cut, plan and warnings, always live. |
| Near the selection | Small strip with count, size, contents, extend to next bay and delete. |

Every click applies immediately and is one undo step. There is no Apply button outside Advanced.

## Findings that shape the work

1. **Cloud saving needs fixing first.** With every repo migration applied to a test database, the save check rejected **all 72 templates**, and any design using a handle, door style, open front or light. `cutplan_valid_compartments` and the cabinet check only accept the original field names. Guest browser drafts do not use this check. I have not checked the hosted database.
2. **The 3D view is rebuilt on every edit.** The main effect in `cabinet-viewport.tsx` depends on `input`, so each change creates a new WebGL renderer. That is too heavy for click-by-click editing.
3. **The saved tree already fits most of this.** A board between two sections is the shelf, `hanging` is the rail, `drawer` is the drawer stack, and `calculation.openings` gives each space's position and size. Only the shoe rack is new.
4. **Our measurements will differ slightly from the reel.** CutPlan puts a board between racks and drawers; the demo does not. Tests use CutPlan's own numbers.

## Phases

Each phase ends usable, tested and committed locally on `feature/click-editor` (already created from the latest `main`).

### Phase 0 – Safety net
- Run the full browser suite and record existing failures. Unit baseline is 276 of 276 passing.
- Save this plan as `docs/reference-study/plan-click-editor.md` and add the decisions to `tracker.md`.
- Add a temporary switch so the old and new editors can be compared on the same design.

### Phase 1 – Editing engine and saving (no visible change)
- New pure module `src/lib/furniture/cabinet-actions.ts`: `placePart`, `setCount`, `setGap`, `setRailOffset`, `extendShelf`, `splitBay`, `removePart`, `resizeCabinet`. Each returns a complete valid design, or a reason and the bay that failed. Group edits succeed in every bay or change nothing.
- Each bay keeps one automatic open space that absorbs changes. Reuse `allocateHeight`, `editSectionHeight`, `equalWidths`, `fitNestedWidths`, `sectionMinimumHeight` and `cabinetCompartments`.
- Shoe rack: optional `rack` settings on a `shelf` section, producing real boards in the cut list. `ENGINE_VERSION` stays unchanged and old designs calculate identically (decision D3).
- New Supabase migration accepting the current optional fields plus the new ones. Tested locally against all 72 templates and malformed input. **Applied to the hosted database only after you say yes.**

### Phase 2 – New workspace and fast 3D
- Move history, recovery and save logic out of `cabinet-editor.tsx` into a shared hook, so both editors save the same way.
- New `cabinet-studio.tsx` layout, with cream and dark tokens recorded in `DESIGN.md`.
- Split the viewport into a scene created once and a model updated in place. The camera must not jump on edit. Target: under 100 ms from click to redraw on a two-bay wardrobe.
- Line-drawing style plus the real-colours switch. W/H/D fields resize live and update doors by CutPlan's existing rule.
- New cabinets open ready to edit, with templates one click away.

### Phase 3 – Click to build (the core)
- Pick a tool, see the target space highlighted with a preview, click to place, keep clicking other bays. Esc or Done exits. Dragging to orbit never places a part.
- Works in 3D and in the front drawing from the same targets.
- Hover and selection colours; Shift-click or a **Select several** button for groups. The strip shows "2 each · 4 total".
- Click a red dimension and type to change it, in the user's chosen unit.
- Extend a shelf to the next bay at the same height. Delete, undo and redo.
- **Checkpoint: you try it before Phase 4 starts.**

### Phase 4 – Doors and inspection
- Right-click, or an Open button, opens one door or drawer. The existing panel menu stays reachable.
- Doors switch with count and opening-angle slider. Hinged/sliding and handle buttons.
- Opening or hiding never changes the parts list.

### Phase 5 – Live drawings and warnings
- New `src/lib/furniture/drawings.ts` turns a design into 2D lines once, for both screen and PDF.
- Front with/without doors, plan with door swings, and section cuts A, B and more, placed and dragged on the plan.
- Warnings name the bay and offer a fix where one exists, using CutPlan's own limits.

### Phase 6 – Contents
- Clothes, shoes, boxes, pillows and drawer organisers as light outlines in 3D and drawings.
- Never included in the cut list, sheets, quote or G-code.

### Phase 7 – Drawing sheet
- **Sheet** builds an A3 page: both fronts, sections, plan, isometric view and title block with scale.
- Drag views, auto-arrange, print, and save a vector PDF with the installed `pdf-lib`.

### Phase 8 – Finish and switch over
- Phone and tablet layout, touch, full keyboard use, 44 px touch targets, reduced motion, first-use hints.
- Connect Advanced, materials, cutting sheets, quote, photo and model export to the new layout.
- Make the new editor the default for cabinets and remove the temporary switch. Update docs and tracker.
- Open a pull request when you ask.

## Main files

- **Change:** `src/components/furniture/cabinet-editor.tsx`, `cabinet-viewport.tsx`, `cabinet-drawing.tsx`, `cabinet-config.tsx`; `src/lib/furniture/compartments.ts`, `presentation.ts`; `src/app/globals.css`; the pages that mount `CabinetEditor` (`draft-detail.tsx`, `cloud-project-detail.tsx`, `accepted-order.tsx`).
- **Add:** `cabinet-actions.ts`, `drawings.ts`, `cabinet-studio.tsx` with its tool, strip and dimension components, a shared editor hook, one migration.
- **Leave alone:** nesting, G-code, Home and Kitchen editors.

## Testing

**After every phase**
- Unit tests, type check, lint, docs check and production build.
- Full browser suite, compared with the Phase 0 baseline. The 27 specs that use the form or Apply keep running against Advanced.
- A hands-on run in the browser, light and dark, with screenshots beside the matching reel stills.

**New tests**
- The eight rehearsals in `cabinet-reel.md` become browser tests.
- Every action is run on all 72 templates: the result is valid, survives save and reload, and undo restores the exact original.
- Parts list is identical before and after opening doors, hiding fronts, adding contents or moving drawings.
- Old saved designs produce the same cut list as on `main`.

**Final acceptance:** build the reel's wardrobe from an empty cabinet using clicks and typed dimensions only, never opening Advanced; save, reload, and get a correct cut list and PDF.

## Risks

| Risk | Handling |
| --- | --- |
| Viewport rewrite breaks x-ray, explode, clash check or finishes | Old viewer stays available until Phase 8; existing browser tests cover these |
| Limit of 8 sections per bay is reached by clicking | Clear message first; raise the limit in the Phase 1 migration only if real designs need it |
| Corner units, built-ins and nested dividers are harder to click | Main bays first; anything not clickable stays editable in Advanced and says so |
| Copying another product too closely | Reuse the interaction ideas and layout; use our own logo, icons and wording |

## Needs your separate approval

Approving this plan covers code and local commits on the branch. I will still ask before applying the database migration, pushing, opening a pull request or merging.
