# Reference rebuild tracker

Durable record for the furniture accuracy brief: the goal, the work done, decisions, observations and what is left (Project record), then the reference-design study (Phase 2) with one row per image and one row per recurring issue. Update this file after every batch pass and every decision, not just the conversation.

Images live in `Referances/Cabinets/<category>/` (web references, sources in `Referances/Cabinets/Sources.csv`) and `Referances/Cabinets/Our 3D Designs/<category>/` (the studio's own renders).

## Project record

This section is the running summary: what the brief asked for, what has been done, what was decided and why, what was observed, and what is left. The batch tables further down hold the per-image detail. Keep both current.

### The brief

"Furniture/Cabinet Design Accuracy & 3D Rendering Upgrade", worked phase by phase in order:

| Phase | Goal | Current status |
| --- | --- | --- |
| 1 | Collect reference images. | Done. The owner supplied `Referances/Cabinets/`: 200 web references in 18 categories (sources in `Sources.csv`) and 255 studio renders in 7 categories under `Our 3D Designs/` (sources in `Project sources.csv`). |
| 2 | Review images, build matching modules and test recurring changes in batches. | B1–B22 cover all 455 images. B12–B22 add 218 studio views, initially 70 close and 148 partial. K1 moves 21 kitchen views to close, leaving 91 close and 127 partial. See the individual gaps below. These are module studies, not 455 measured project files. |
| 3 | Reusable templates with thumbnails. | 72 styled templates with [rendered images](template-library.png), inside views, size limits and search across all seven room tags. The apartment catalog uses the same preview images. |
| 4 | Hardware and rendering. | Shared hardware, trim, lighting, preview finishes and model exports use the existing Three.js stack. The external library survey remains a separate proposal. |
| 5 | CAD work, apartment controls and rendering. | Studio PNG capture is available in the cabinet editor. The ten source CAD files and apartment work are pending. |
| 6 | Research architect workflows and summarise before applying anything. | Not started. |

### K1 — Measured kitchens and studio review

See the 3D views for [Amena S032](kitchen-amena.png) and [Medha Garden S103](kitchen-medha.png). The layouts use example appliance bodies. The moving clearance check samples travel in 2% steps against neighbouring openings and room objects. Check fittings within the same opening against the supplier drawings.

In Home, open **Kitchen → Templates**. Pick one of 13 illustrated starting layouts or choose a studio number. The 61 studies use estimated dimensions. Repeated views share a starting layout. The original Recipe column below still identifies the single cabinet used in earlier tests. Use the S number for the linked kitchen. The [comparison sheet](kitchen-review.html) puts the original render beside each study. Regenerate it from the project root with `node scripts/review-kitchens.mjs`.

- **Result.** Compared the 61 partial views in B14–B17. Of these, 21 now have a close match for the main visible arrangement. Another 40 still need work, including islands, screens, serving counters, window details and lighting. Including the 23 previously close views gives 44 close and 40 partial out of 84 kitchens. The other 87 partial views remain in B12–B13 and B18–B22.
- **Measurements.** Use 609.6 mm as the default finished depth. The lower box uses the available depth after projection and service space. Middle and loft rows have separate depths. Set individual overrides in Levels. A slab opening can use shutters between supports or a complete box. Review both adjacent openings before applying a support move.
- **Construction.** Turns can be closed, blind from either side, or connected. The studio views cannot establish how a hidden corner was built. Check room dimensions, support conditions, hinges, travel and installation drawings on site.
- **Production review.** Export the confirmed layout from Review. The closed board list, estimated edge lengths and rectangular sheet preview use the kitchen layout. Site items and hardware stay separate. The default boards and appliance bodies are illustrative. These outputs need a workshop check before fabrication.
- **Checks.** [Kitchen tests](../../tests/unit/home-kitchens.test.mjs) cover depth inheritance, saved inputs, both slab methods, corner choices, product fit and mid-travel obstruction. [Studio tests](../../tests/unit/reference-studio.test.mjs) rebuild the linked recipes, check closed boards for overlap and verify stock placement. [Home browser tests](../../tests/e2e/home-kitchen.spec.ts) exercise confirmation, undo, reload, appliance errors and motion controls. An automated pass alone does not change a visual rating.

### How the work is done

- **Batch loop.** For each batch:
  1. Build contact sheets of the images.
  2. Write a row per image: design, fit before, gaps.
  3. Group the gaps into recurring issues (F = fixed or to fix, P = patch-level open item, A = architectural).
  4. Fix the most frequent gaps across engine, form, 3D view and export, and add templates for the recurring layouts.
  5. Re-test: a `tests/unit/reference-batch<N>.test.mjs` file, the full unit suite, `npm run lint`, `npm run check:docs`, and a browser check on a guest draft at `http://127.0.0.1:3100`.
  6. Log fit after the pass.
- **Optional-option rule.** Every new engine option is optional. When it is absent the output is unchanged, so saved designs keep calculating the same way. `ENGINE_VERSION` was not bumped. New options are added to the option allowlists and validation, and to the round-trip normaliser where they live on sections or drawers.
- **Bought-in, not cut.** Legs, castors, glass plates, mirrors, basins, stays, grommets, file rails and LED strips are purchased items with positions. They are not sheet panels, so nesting, cutting lists and G-code stay untouched.
- **One shared 3D module.** `src/components/three/cabinet-hardware.ts` draws all hardware for both the editor view and the GLB/DAE export, so the two cannot drift apart.

### Decisions

Each decision has an ID used across this file. Columns: what was decided, who decided, and where its full record is in the decision log below.

| ID | Decision | By | Status |
| --- | --- | --- | --- |
| D1 | Work phase by phase, batch by batch, from the supplied folder. | Owner | Active |
| D2 | Architectural items are planned in writing and built only on approval. | Brief | Active |
| D3 | New engine options are optional, and `ENGINE_VERSION` does not change. | Claude, from an earlier project record | Active |
| D4 | Legs, glass, basins, castors, fittings and lights are bought-in items, not sheet panels. | Claude | Active |
| D5 | One shared hardware module draws for both the 3D view and the export. | Claude | Active |
| D6 | Build legs (A2) and the corner return (A4). | Owner ("Build legs + corner") | Done |
| D7 | Build the corner return as a second carcass turned 90°, not as notched L panels. Homes place it as a rectangle. | Claude, inside D6 | Done |
| D8 | Templates must calculate cleanly at every size they allow. Limits are narrowed instead of relaxing a rule. | Claude | Active |
| D9 | Face panels apply only to door spans in the compartment's own door style. | Claude | Done (B7) |
| D10 | Vanity drawers stop short of the waste trap instead of being U-cut. | Claude | Done (B6); U-cut stays open as P13 |
| D11 | Drop-down flaps and tilt-out bins reuse the lift-up flap path. | Claude | Done (B8, B9) |
| D12 | Castors are a leg style, not a separate base option. | Claude | Done (B9) |
| D13 | The file-rail direction is chosen automatically, without a warning. | Claude | Done (B9) |
| D14 | Lighting: one strip per lit section, one driver per cabinet; the export keeps the strips but not the lights. | Claude | Done (B10) |
| D15 | Multi-bay templates use board shelves where door-frame supports are booked. | Engine rule, kept | Active |
| D16 | Glass-shelf line boring (P3) stays unchanged until the owner signs off. | Pending owner | Open |
| D17 | The owner approved the proposed wall, glazing, trim and arch work. The steel-frame carcass A3 remains outside the approval. | Owner | See D23–D25 |
| D18 | Add Bathroom and Hallway rooms to the template picker. | Claude | Done |
| D19 | Studio renders are batched about 20 at a time in folder and name order. Room fit-out renders are marked n/a. | Claude | Active |
| D20 | Nothing is committed until the owner asks. | Owner / harness rule | Active |
| D21 | Add independent lights under fixed board shelves only. Keep the existing section-top switch. | Codex | B11 |
| D22 | Count each studio view once, even if several views share cabinet modules. Rate the visible cabinetry and record unmatched components. | Codex | B11 |
| D23 | Join the centre, upper and optional side cabinets in a single straight wall. | Owner approval of proposed features | Implemented |
| D24 | Include the crown within the requested height. Use supplier shapes for trim, arches and curved shelves. | Codex implementation choice | Implemented |
| D25 | Use framed board sides with purchased glass panes. Retain D16. | Codex implementation choice | Implemented |
| D26 | Refresh the earlier templates and show images when choosing a design. | Owner | Implemented for all 72 templates |
| D27 | Rebuild the cabinet editor around clicking parts into spaces, in phases on `feature/click-editor`. | Owner | Active |
| D28 | Use the demo's layout and drawing look with CutPlan branding. Keep dark theme and a real-colour switch. | Owner | Active; D32 replaces its red colour |
| D29 | Cabinets and templates first. Other furniture, Home and Kitchen keep their screens. | Owner | Active |
| D30 | Keep the existing form as a closed Advanced panel. | Owner | Active |
| D31 | Commit each phase locally. Ask before a hosted migration, push, pull request or merge. | Owner approval of the plan | Active |
| D32 | One look for the whole app: indigo for main buttons and everything selected, red only for errors and deletion, dark grey size lines. The cabinet drawing area stays cream. | Owner, 28 December 2026 | Active, all phases done under T-16 |

### Decision log

The record behind each decision: the context, the options, the reasoning, the evidence (documents, code, tests, images) and what testing showed.

**D1. Work order.**
- **Context:** the brief says "work phase by phase in order". The owner started Phase 2 from `Referances/Cabinets` and has said "Go to batch N" at each step.
- **Reasoning:** catalogue references come first because they are single, well-defined products, so gaps are easy to name. The studio renders come after, because they are composite built-ins.
- **Evidence:** the Batch plan table below. Contact sheets were made per category, 4 across and 300 px per tile.
- **Experience:** catalogue batches got most images to full fit. The first studio batch got 1 of 17, because composite built-ins hit the architectural gaps P15, P17 and P20.

**D2. Architectural changes need a plan and approval.**
- **Context:** the brief asks for architectural changes to be flagged apart from quick patches.
- **Options:** build as found, or plan first.
- **Reasoning:** architectural items change the carcass envelope, add part families or touch saved homes, so mistakes are costly.
- **Evidence:**
  - [plan-legs-glass-sides.md](plan-legs-glass-sides.md) holds the A1-A4 plans with touch points and a risk per layer.
  - The Scope key in this file defines what counts as architectural.
- **Experience:** A2 and A4 were built only after "Build legs + corner". A1 and A3 are still proposals.

**D3. Optional options, no engine version bump.**
- **Context:** saved designs must keep calculating the same way.
- **Options:**
  - Bump `ENGINE_VERSION` and migrate.
  - Keep every new option optional, so a missing option means the old output.
- **Reasoning:** an earlier project record explains why the version is pinned. [cabinet-rules-research.md](../design/cabinet-rules-research.md) ("Behaviour changes for saved designs") says the Supabase snapshot validators (`supabase/migrations/202610220005_cabinet_designs.sql`) pin `cabinet-review-1.0.0`, and a bump needs a new migration and a re-issued commerce policy.
- **How it is applied:**
  - Every option is added to `CABINET_OPTION_KEYS` or `COMPARTMENT_OPTION_KEYS`, or to the section and drawer allowlists in `validCompartments`.
  - It is also added to the round-trip normaliser in `src/lib/furniture/compartments.ts`.
- **Evidence:** each reference test checks that a missing option leaves output unchanged. Examples: the "missing legs leave the plinth unchanged" case in [reference-legs-corner.test.mjs](../../tests/unit/reference-legs-corner.test.mjs), and "no light unless asked" in [reference-batch10.test.mjs](../../tests/unit/reference-batch10.test.mjs).
- **Experience:** B9 found a drawer `files` flag dropped by the normaliser. The round-trip test in [cabinet-p1.test.mjs](../../tests/unit/cabinet-p1.test.mjs) ("every product preset calculates with no blocking errors and round-trips") caught it.

**D4. Bought-in parts are not sheet panels.**
- **Reasoning:**
  - Legs, castors, glass plates, mirrors, basins, stays, grommets, file rails and LED strips are bought, not cut.
  - If they were panels, they would enter nesting, cutting lists and G-code.
  - So they are `PurchasedItem`s with `positionMm`, `lengthMm` or a size, and the 3D view draws them from that.
- **Evidence:** the A2 plan in [plan-legs-glass-sides.md](plan-legs-glass-sides.md) ("Legs and stretchers are bought-in items … nesting and CNC stay untouched"). Code: `legItems()`, `liftItems()` and `CABLE_OUTLET` in `src/lib/furniture/purchased.ts`.
- **Experience:** none of the 10 batches needed a change to nesting or sheets.

**D5. One hardware module for the view and the export.**
- **Context:** F8 found that the GLB and DAE exports had no hardware or glass, even though the 3D view drew them.
- **Reasoning:** two drawing paths drift apart. One module, `src/components/three/cabinet-hardware.ts`, is called by both `cabinet-viewport.tsx` and `src/lib/furniture/model-export.ts`.
- **Evidence:** "model export carries glazed leaves, hinges and handles" in [cabinet-p1.test.mjs](../../tests/unit/cabinet-p1.test.mjs), and "legs reach the 3D export as solid parts" in [reference-legs-corner.test.mjs](../../tests/unit/reference-legs-corner.test.mjs).
- **Experience:** every later part type reached the export with a single extra call. That covers appliances, legs, basins, grommets and lights.

**D6 and D7. Legs and the corner return.**
- **Context:** the B5 children's and corner wardrobes could not be built (A2, A4). The owner approved the build.
- **Options for the corner:**
  - The plan's single carcass with notched L panels.
  - A second carcass from the same engine, turned 90°.
- **Reasoning:** reusing the tested engine avoids new geometry in nesting and the contour code. The plan rated polygon home footprints as **high** risk, so homes keep a rectangle and show a warning.
- **Evidence:** the A4 section and its risk table in [plan-legs-glass-sides.md](plan-legs-glass-sides.md), and 8 tests in [reference-legs-corner.test.mjs](../../tests/unit/reference-legs-corner.test.mjs).
- **Experience:**
  - The first return doors were 634 mm wide and clashed with the main doors, so the return leaves are now trimmed.
  - A hat shelf on the open end blocked the boring check, so the return layout uses full-height hanging with the rod at `ROD_HEIGHT_MM.single`.
  - `ROD_HEIGHT_MM` moved from `presets.ts` to `construction-rules.ts` to avoid an import cycle.

**D8. Templates stay inside the engine's rules.**
- **Context:** photos often show bays, drawers or depths that the engine's rules refuse.
- **Options:**
  - Relax the rule.
  - Narrow the template's size limits, or split bays.
- **Reasoning:** the rules come from sourced trade practice, listed in [cabinet-rules-research.md](../design/cabinet-rules-research.md). Examples: shelf sag about 700 mm at 18 mm, hinged leaves up to 600 mm, slides 250-600 mm, and a 50 mm minimum face for drawer sides and plinths.
- **Evidence:** the template checks run every template at each limit (`calculateFurniture(cabinetPreset(id,size))`). The round-trip test in [cabinet-p1.test.mjs](../../tests/unit/cabinet-p1.test.mjs) covers all 72. [Batch 11](../../tests/unit/reference-batch11.test.mjs) checks all eight combinations of minimum and maximum width, height and depth per template, including sheet and glass clashes.
- **Experience:**

| Batch | What happened | Change made |
| --- | --- | --- |
| B4 | Long-hang wardrobes failed under 1900 mm. | Minimum height raised. |
| B5 | The kids' wardrobe long hang overflowed above the drawer row. | It uses automatic hanging plus an open top. |
| B6 | Vanities at 400-460 mm deep had no room for a 250 mm slide after the trap clearance. | Minimum depth 480 mm. |
| B9 | Pedestal drawers under about 90 mm failed the drawer-side minimum. Six castor drawers at 660 mm high were too shallow. | Five drawers; height limits raised. |
| B9 | The shoe drawer at 280 mm deep had no slide. | Minimum depth 300 mm. |
| B10 | 900 mm crockery bays broke the shelf-span limits. | Bays of about 600 mm. |
| B7 | The 2-door sideboard broke the shelf span. | Split into 2 bays. |

**D9. Panel splits follow the compartment's own door style.**
- **Context:** in B7 the glazed hutch (Havsta SC3-5) put glazing-bar columns on the plain shaker doors below it.
- **Reasoning:** `faceDivisions` and `faceColumns` describe the compartment's door style. A span with its own section door style is a different front.
- **Evidence:** "face panels follow the compartment style" in [reference-batch7.test.mjs](../../tests/unit/reference-batch7.test.mjs).

**D10. Drawers clear the basin trap by stopping short.**
- **Options:**
  - A U-cut drawer (IKEA style).
  - A shorter drawer near the top.
- **Reasoning:**
  - Drawer parts are rectangles, and the contour code only cuts corner notches.
  - A shorter box is workshop-friendly.
  - The U-cut stays open as P13.
- **Evidence:** the `BASIN` comment in `src/lib/furniture/construction-rules.ts`, and "washbasin: … drawers near the top keep clear of the trap" in [reference-batch6.test.mjs](../../tests/unit/reference-batch6.test.mjs).
- **Experience:** slides snap to standard lengths, so the drawer loses up to 250 mm rather than exactly 200 mm. The test checks the clearance, not the exact length.

**D11. Drop-down flaps and tilt-out bins reuse the lift-up path.**
- **Reasoning:**
  - All three are one leaf per span with no side hinges.
  - `hingedLeaves()` in `src/lib/furniture/door-frames.ts` returns 0 for them, so they book no door-frame supports and get no leaf-width warning.
  - Only the stays, the pull edge and the opening motion in `src/lib/furniture/presentation.ts` differ.
- **Evidence:** [reference-batch8.test.mjs](../../tests/unit/reference-batch8.test.mjs) and [reference-batch9.test.mjs](../../tests/unit/reference-batch9.test.mjs).
- **Experience:** in B9 a new height check was inserted between `if(lift)` and its `else`. That gave every flap side hinges. The existing lift-up test in [cabinet-p1.test.mjs](../../tests/unit/cabinet-p1.test.mjs) caught it before the browser check.

**D12. Castors are a leg style.**
- **Reasoning:** castors share leg placement (corners, a middle pair over 1200 mm), the clearance validation and the form control. They differ only in the item spec, the braked front pair, the ban on stretchers and the tip warning over 900 mm.
- **Evidence:** "castors" in [reference-batch9.test.mjs](../../tests/unit/reference-batch9.test.mjs).

**D13. The file-rail direction is automatic.**
- **Context:** the first version warned on the default Alex pedestal, whose box is 263 mm wide.
- **Reasoning:** narrow pedestals hang folders front-to-back on cross rails. So the rails run along the sides when the box is 300-450 mm wide, and across when the box is at least 330 mm deep. A warning appears only when neither fits.
- **Evidence:** "suspension files" in [reference-batch9.test.mjs](../../tests/unit/reference-batch9.test.mjs).

**D14. Lighting.**
- **Reasoning:**
  - A strip per lit section, because the studio renders light each recess and each glass upper separately.
  - One driver per cabinet, sized with 20 % headroom, because one transformer usually feeds one unit.
  - The export drops the point lights, because DAE and GLB viewers handle scene lights differently. The glowing strip mesh is kept.
- **Evidence:** [reference-batch10.test.mjs](../../tests/unit/reference-batch10.test.mjs), and B10 D1-D20 in the per-image table.
- **Limits:** the wattage and driver values have no maker's source yet (see Rule sources).

**D15. Board shelves in multi-bay templates.**
- **Context:** the engine refuses glass shelves in a compartment with door-frame supports: "Glass shelves cannot be notched around a door frame".
- **Reasoning:** the rule is physically right, so the crockery-wall template uses board shelves. The renders show glass, so those rows are logged as close fit, not full.

**D16 and D17. Scope of approval.**
- P3 changes boring counts on existing designs.
- The approval covers A1, P9, P15, P17, P20 and P24. A3 remains a proposal. D23–D25 record the implementation choices.

**D18. New rooms in the template picker.**
- **Reasoning:** vanities and shoe cabinets did not belong to any existing room.
- **Code:** `PresetRoom` in `src/lib/furniture/presets.ts`, `RoomTag` in `src/lib/home/catalog.ts` and `ROOMS` in `src/components/furniture/template-picker.tsx`. Every template id also needs a `CABINET_TAGS` entry in `catalog.ts`.

**D19. Batching the studio renders.**
- **Reasoning:** 255 renders are too many for one pass. About 20 per batch keeps one batch to one review.
- **Out of scope:** renders that show room fit-out (bar counters, wall panelling, utility shelves), marked n/a.

**D20. No commits yet.**
- **Rule:** commit only when asked.
- **State:** all work is uncommitted on `main` (see `git status`).

**D21. Shelf lighting and export.**
- D22 and D35-D37 show repeated illuminated openings. Fixed board shelves provide a continuous mounting surface. Adjustable shelves and glass require different details, so the control clears when the supporting shelf becomes incompatible. D16 still applies.
- Each strip keeps its own length and position. The driver includes both runs of an L cabinet. The viewport limits point lights to eight for performance and keeps all glowing meshes. Both export formats carry emissive materials without scene lights. Lighting remains a preview, with no supplier or electrical certification.

**D22. Scope of reference validation.**
- The two manifests, numbered web rows, studio file names and hashes determine coverage. Historical fit labels describe the prior review. They do not prove that each image has an individual saved model.
- Batch 11 tests map every image to buildable modules. Sizes are inferred starting points. Checks cover module geometry and saved input. Combined room placement and exact materials still require visual review.

**D23. Wall layout.**
- The root width includes the towers. The central cabinet occupies the remaining width. Base height includes any lift, plinth and optional 20 mm worktop. A clear gap separates the base from one to six equal upper bays. The shared rear plane allows a shallower upper cabinet and side units. Upper and tower parts have separate IDs. The base keeps its original IDs.
- The kitchen and dining recipes use a 330 mm upper depth. Overlay doors project beyond the carcass. Glazed doors on D23 add 20 mm and a 2 mm gap. The worktop projects 24 mm. A full wall can have one driver and several individually positioned lights.
- The composition is straight. Returns around windows, islands, distributed units across a room and separate ceiling supports need their own designs.

**D24. Purchased profiles.**
- A 30–180 mm crown reduces the available cabinet height. Arches have a curved inner outline. Quarter-round end shelves use a purchased 18 mm kit with wall supports. Arches and curved pieces are extruded in the editor and model files. The apartment preview approximates the arch with narrow strips.
- The optional stone and mirror surfaces represent finished supplier items. Confirm trim sizes, fixing, glass allowances, wall conditions and supplier prices before production. The standard quote logic does not price custom supplier shapes individually.

**D25. Glazed sides.**
- Each framed side has two 90 mm board stiles, two 80 mm rails and one purchased 6 mm pane. The fixed geometry is a starting point, subject to joint and rebate review. Side panes never enter sheet nesting. Glass shelf line boring remains unchanged.

**D26. Existing templates and image gallery.**
- The earlier 60 templates and the 12 new layouts use nine coordinated preview palettes. The finish selector in Dimensions changes unassigned slots only. Published board selections are retained. Saved cabinet configurations are not rewritten.
- The earlier templates now use relevant configuration features. Examples include lit glass displays, hanging space lighting, cable outlets on the study and media units, shaker kitchen fronts and fluted wardrobe and sideboard fronts.
- The [template sheet](template-library.png) shows the default exterior of each item. The [desktop gallery](template-picker.png) and [phone layout](template-picker-mobile.png) open from Dimensions. Use Exterior or Inside to switch views, search by name or finish, select a room, or open the magnifier to inspect dimensions. When keeping a size, the card shows the clamped dimensions. The pictures stay at their default proportions.
- The 144 local WebP images come from the same geometry as the exported model. Inside views remove door leaves and attached fittings. Drawer-only examples extend the first drawer. Open shelves use a second angle. These are illustrative views, without a movement or service-clearance simulation.
- Rebuild the images and contact sheet with `node scripts/render-cabinet-templates.mjs`. Individual template IDs can be passed to regenerate just those pairs. Images live in `public/cabinet-templates`. No reference photos or private studio renders are shipped to browsers.
- The preview review exposed an XYZ rotation error in corner elevations. The corrected bounds now agree with the viewport. Elevation checks also account for legs, return rods, mirrors and face details.

**D27–D31. Click-based editor.**
- **Context:** the owner found the form slow to use and asked for the interaction shown in the [wardrobe study](cabinet-reel.md). The phases and tests are in the [approved plan](plan-click-editor.md).
- **Finding, saving:** with all earlier migrations applied to a local test database, the save check rejected all 72 templates because it accepted only the original field names. `202612230001_cabinet_design_options.sql` accepts all 72 locally. The hosted database has not been checked or changed.
- **Finding, 3D:** the viewport rebuilt its WebGL renderer on every edit, which is too slow for clicking parts into place.
- **Browser baseline:** on unmodified `c645ecc`, 83 of 110 browser tests passed and 27 failed, mostly because they look for controls the current app no longer has (for example `Enable compartments`). New work is compared with that list.
- **Built so far (Phases 0–3):**
  - `cabinet-actions.ts` holds every click edit. Each returns a complete valid design or a reason, and group edits change all parts or none.
  - Shoe racks are real boards in the cut list (`rack` on a shelf section). Contents and drawing layout are saved fields that never change parts; they have no controls yet.
  - `src/components/furniture/studio/` and `studio-scene.ts` are the new workspace. One 3D scene lives for the whole session, so the camera stays still while building.
  - A **Try click editor** switch in the header compared the two editors until Phase 8 removed it.
- **Kept different from the reel:** CutPlan places a board between racks and drawers, so clear heights differ. A door-frame strip still appears only where doors hinge on both sides of an upright.
- **Phase 3 test result:** 293 of 293 unit tests pass. In the browser, 92 of 120 pass, including all 10 new click-editor tests. 27 of the 28 failures are the baseline ones. The other, `panel-visibility`, timed out once waiting for the classic 3D view to load with three browsers running; it passed in the previous full run and 6 of 6 times alone.
- **Open:** `check:docs` fails on a checkout without the reference videos, because the study links to them. Next.js 16.4.2 has a published security advisory and needs an upgrade.
- **Phase 4, doors and inspection:** the owner approved starting it after the Phase 3 checkpoint.
  - `opening.ts` decides what can open. Right-click, or **Open** beside a selected part, opens one door or drawer. The door settings slider moves every door. Opening and hiding are preview only and never enter the design.
  - A drawer behind doors opens them first, and stays in while a visible door in front of it is closed. A sliding pair opens as one unit.
  - Door type, handles, doors per bay and hinge side are single undoable edits in `cabinet-actions.ts`. A handle choice applies to the whole cabinet and replaces handles set per bay.
  - Right-click on any other part still opens the panel menu. Doors and drawers reach it through the **…** button.
  - Fixed: board doors and drawers did not show their handles and hinges in the click editor.
- **Phase 4 test result:** 301 of 301 unit tests pass. In the browser, 95 of 123 pass, including all 13 click-editor tests. 27 of the 28 failures are the baseline ones. The other, `door-finishes` in the classic editor, ran past its 30 second limit with three browsers running and passed 4 of 4 times alone.
- **Different from the reel:** its door counter is a total for the wardrobe. CutPlan allows up to two doors per bay, so the counter is per bay and shows the total beside it. Flaps, door styles and per-bay handles stay in Advanced.
- **Phase 5, live drawings and warnings:** the owner asked to start it on 23 December 2026.
  - `drawings.ts` slices the calculated boards into 2D lines in millimetres: front with or without doors, a section at any place across the width, and a plan at any height with door swings. Phase 7 will put the same lines on the sheet.
  - The right panel shows the front, section and plan together and follows every edit. **+** beside Section places a new cut on the plan (up to six). Cuts drag, move with the arrow keys and can be removed. They are saved with the design, are undoable and never change a part.
  - `design-warnings.ts` groups the calculator's own warnings by bay. **Show** selects the part. A fix button appears only when applying the fix clears that warning: add a divider, use side-mount slides, or use two doors. General advice sits under **General notes**.
  - Bought-in pieces (arch, worktop, mirror, cornice, rounded shelves, legs) are drawn where they stand.
  - Fixed: a pressed button lost its label while the pointer was over it.
- **Phase 5 observations:** a cut stays inside a bay, because a slice along an upright shows one solid board. The first cut sits a third of the way into the first bay, since the middle falls in the gap between two doors. The long-span warning on the board between two sections has no fix button: an upright above that board does not support it.
- **Phase 5 test result:** 310 of 310 unit tests pass, with the drawings checked on all 72 templates. In the browser, 99 of 126 pass, including all 16 click-editor tests. 26 of the 27 failures are baseline ones. The other, a `foundation` page check, hit a one-off Chrome screenshot error and passed 3 of 3 times alone.
- **Phase 6, contents:** the owner asked to start it on 23 December 2026.
  - `contents.ts` draws clothes, shoes, boxes, pillows, folded clothes, books and drawer organisers from the saved choice and the calculated boards. The 3D model, front and section use the same outlines.
  - Buttons beside the selection offer only what that part can hold, work on several parts at once, and remove the contents when clicked again. Each click is one undo step. **Contents** in the lower row hides them without changing the design.
  - Drawer contents move with the drawer when it opens.
  - Contents never enter `calculateCabinet`, so the cut list, sheets, purchased items, warnings and G-code stay identical. Tests compare them.
  - Fixed: the cutting-sheet workspace treated any design change as new boards, so moving a section cut would have cleared its settings, custom parts and finished ticks. It now ignores section cuts and contents (`partsKey`).
- **Phase 6 observations:** contents belong to a shelf, rail, rack or drawer, so an open space standing on the cabinet floor cannot be dressed until it has a shelf or rail. The plan leaves contents out, as the reel does, to stay readable.
- **Phase 6 test result:** 314 of 314 unit tests pass, with contents checked against every board on all 72 templates. In the browser, 101 of 128 pass, including all 18 click-editor tests, and the 27 failures are exactly the baseline ones. An earlier run caught the wider edit strip covering a height label; the strip now steps clear of measurements.
- **Phase 7, drawing sheet:** the owner asked to start it on 23 December 2026.
  - **Drawing sheet** in the click editor's header opens an A3 page with both fronts, every section, the plan, an isometric view and a title block.
  - All views share one true scale. The layout picks the largest common scale that fits. The reel's 2000 × 2200 × 600 mm wardrobe comes out at 1:25, the same as in the reel.
  - Views can be dragged or moved with the arrow keys, and stay inside the border. Each move is one undo step and is saved with the design. **Auto-arrange** puts everything back.
  - **Turn isometric** shows the other side. L-shaped corner units start from their open side.
  - `drawing-sheet.ts` produces one list of lines and text in paper millimetres. The screen, print and PDF all draw that list. `isometric.ts` hides covered edges by drawing nearer boards last.
  - The PDF has vector lines and real text. A project name the built-in PDF fonts cannot write, such as Bangla, is added as an image.
  - The title block says the design is proposed and not approved for manufacture.
- **Phase 7 decisions:** the button is named "Drawing sheet" because "Sheets" already means cutting sheets. Sheet settings add one saved option, `drawings.isoSide`, to the migration that is still waiting for approval.
- **Phase 7 test result:** 320 of 320 unit tests pass, with the sheet laid out for all 72 templates without overlaps. In the browser, 104 of 130 pass, including all 20 click-editor tests. The 26 failures are all baseline ones; one baseline failure passed this time. Printed and saved PDFs were each checked as one A3 page.
- **Phase 8, finish and switch over:** the owner asked to start it on 23 December 2026.
  - The click editor is now the only 3D screen for cabinets, and the switch is gone. Other furniture, Home and Kitchen are unchanged. The old form is still under **Advanced**.
  - Materials, door finishes, panels and cut list, cutting sheets, quote, photo suggestions, model export, assembly documents, commands and history are in the header's **More** menu. **Inspect** holds X-ray with its overlap check, Explode and Back.
  - Phone, tablet and landscape layouts, touch, full keyboard use, reduced motion, first-use tips, Help and a units picker are in place.
- **Phase 8 fixes found by testing:**
  - On a phone, tapping a size field opened the Cabinet actions menu over the screen, so nothing could be typed. The same handler blocked the Paste menu in text fields on desktop. Text fields now keep their own menu.
  - Red numbers caught taps meant for the space behind them.
  - Drawings hid the model when a window was made narrow.
  - The footer showed "inch/suta" for every unit except millimetres.
  - Focusing a control near the edge could scroll the fixed workspace by a pixel. It no longer scrolls.
  - Right-clicking empty space in the 3D view opens the cabinet's own actions again.
- **Phase 8 acceptance:** the reel's wardrobe is built from an empty cabinet with clicks and typed sizes, without Advanced, then saved, reloaded and downloaded as a one-page PDF. Its 52 boards were checked by hand and are asserted in `cabinet-everywhere.spec.ts`. At 2000 mm CutPlan starts with three bays, so the build removes one upright and presses **Equal bays**. That gives two 964 mm bays with four doors.
- **Phase 8 tests:** older cabinet tests now work through the click editor and Advanced, with shared steps in `tests/e2e/cabinet-form.ts`.
- **Phase 8 test result:** 320 of 320 unit tests pass. In the browser, 111 of 137 pass on a production build, including all 26 click-editor tests. The 26 failures are all baseline ones, mostly tests that look for an `Enable compartments` button or a project-type picker the app no longer has.
- **Pull request:** [Build cabinets by clicking parts into place](https://github.com/0Himu1/cutplan-studio/pull/3), opened and merged into `main` on 23 December 2026.
- **Migration postponed by the owner (23 December 2026).** `202612230001_cabinet_design_options.sql` is not applied. The hosted CutPlan Studio project's address did not resolve that day, so the project may be paused, and the Supabase account connected to the session had no access to it. The owner says the project is still in their dashboard.
- **Next:** restore the hosted project, sign in with the account that owns it, check its data and migration history, then apply only this migration. Next.js 16.4.2 still needs its security upgrade. Pending work is now listed in the [task record](../TASKS.md).

### Rule sources

The values added in this study live in `src/lib/furniture/construction-rules.ts` and `src/lib/furniture/purchased.ts`. Older rules and their sources are in [cabinet-rules-research.md](../design/cabinet-rules-research.md).

The values below are **working trade defaults from general practice**. They affect validation, previews and schedules. No maker's sheet has been checked for them yet. Confirming them against makers' sheets is listed in Left to do.

| Rule | Value | Effect | Source status |
| --- | --- | --- | --- |
| Legs (A2) | Section 20-100 mm, inset 0-150 mm, at least 60 mm clear, middle pair over 1200 mm wide, tip warning when height/depth > 4.5 | Error or warning | The tip ratio reuses the anti-tip idea in the research doc; the rest is pending |
| Castors (F25) | Space under the cabinet ≥ wheel + 15 mm; no stretchers; warning over 900 mm high | Error or warning | Pending |
| Corner return (A4) | Return 300-3000 mm long, 250-900 mm deep | Error | Pending; set from the B5 references |
| Mirror door (F14) | 4 mm bonded mirror, 40 mm margin, counted in leaf weight | Schedule | Pending |
| Face divisions (F15, F22) | 2-5 panels top to bottom, 2-3 across | Validation | Design range |
| Grooved face (F21) | 30 mm pitch, 4 mm groove, 3 mm deep | Note and drawing | Pending |
| Overhang top (F19) | 0-60 mm each side and front | Validation | Pending |
| Glass top (F18) | 6 mm toughened, 5 mm inset | Schedule | Pending |
| Washbasin (F20) | Trap zone 350 mm below the top, 200 mm clear at the back, rim warning outside 780-950 mm | Warning | Rim range from common vanity heights; pending |
| Appliances (F12) | `APPLIANCES` niche table | Error or warning | Code comment: EU 60 cm system, makers' installation charts. Confirm per model |
| Cable outlet (F24) | 80 mm hole, 80 mm below the bay top | Schedule | Pending |
| Suspension files (F26) | At least 250 mm inside; side frame 300-450 mm; cross rails need 330 mm depth | Error or warning | Pending |
| Tilt-out bins (F27) | Opens about 35°, front at least 150 mm high, advice over 400 mm deep | Error or warning | Pending |
| LED strip (F28) | 10 W/m, 30 mm setback from the supporting surface’s front edge, 16 × 8 mm profile, driver at 1.2 × load (15 W minimum, 5 W steps) | Schedule and note | Pending |
| Rod height | 1750 mm single; 2050 and 1050 mm double hang | Template layout | Consistent with the research doc's 1900 mm reach limit; pending |

### Observations

- **Recurring gaps.** Lighting, stepped depth, straight wall combinations and crown profiles now have controls. Joined corner runs, window openings, appliance voids, decorative finishes and pull-outs still limit room reconstructions.
- **Studio renders differ from catalogue furniture.** They are built-ins: a deep counter base, a lit open recess, shallow glass uppers, a glass display tower, curved open end shelves and stone tops. Catalogue items are single boxes.
- **Rules that shaped templates.** These engine rules repeatedly limited template sizes. They are kept, and the templates were sized around them:
  - drawer boxes need at least 50 mm of side height;
  - plinths need at least a 50 mm face;
  - the shortest slide is 250 mm;
  - shelf spans are about 700 mm (adjustable) and 840 mm (fixed) at 18 mm;
  - hinged leaves are 600 mm wide at most.
- **Earlier batch tests caught two geometry bugs.**
  - sliding doors lost their shaker face (F16);
  - the hinge arm showed outside the carcass (F17).

  Two regressions were also caught and fixed during the passes: an `else` broken by a new check (B9), and a drawer flag dropped by the normaliser (B9).
- **Out of scope:** some renders show room fit-out (bar counters, wall panelling, utility shelves) and are marked n/a. Metal carcasses (Helmer, Milsbo) and solid-frame furniture (Flisat) do not fit a sheet-cutting product.

### What exists now (uncommitted)

- **Engine options:**
  - `builtIn`, `corniceMm`, `arch` and `glassSides` in the wall layout and trim section. See `built-in.ts`, `detail-profiles.ts`, `cabinet-details.ts` and `built-in-fields.tsx`.
  - Doors and faces:
    - `doorType`: shaker, mirror and grooved.
    - `doorKind`: lift-up, drop-down and tilt-out.
    - Section `doorBreak`.
    - Compartment `faceDivisions` and `faceColumns`.
  - Base and shape:
    - `legs`: square, round or castor; steel or timber; with stretchers.
    - `corner` return.
  - Tops and fittings:
    - `topStyle: 'rails'`, `topOverhang`, `glassTop`, `basin`.
    - Section `appliance`, `lit` and `litShelves`.
    - Compartment `cableOutlet`.
    - Drawer `files`.
- **3D view and export:**
  - Glass doors and shelves, hinges, handles, knobs, latches, flap hinges.
  - Shaker frames, mullions, grooves, glazing bars.
  - Shelf-pin holes, legs and castors, appliances, basins, grommets, LED strips.
- **Form:** every option above has a control in `cabinet-config.tsx`.
- **Templates.** 72 in total. Room tags cover living room (26), bedroom (22), dining (21), kitchen (14), study (11), hallway (5) and bathroom (4). The unfiltered list shows each template once. Room filters include secondary tags.
- **Tests.** The reference suites include B1–B11, legs and corner cases, and the tracker-driven B12–B22 cases in `reference-studio.test.mjs`. The browser suites cover the cabinet form, guest persistence, thumbnails, PNG, GLB and DAE.
- **Files changed:** see `git status`. Main ones:
  - Engine: `src/lib/furniture/{cabinet,compartments,purchased,construction-rules,presets,presentation,door-frames,model-export}.ts`.
  - 3D and form: `src/components/three/cabinet-hardware.ts` (new), `src/components/furniture/{cabinet-config,cabinet-viewport,template-picker}.tsx`.
  - Home: `src/lib/home/{catalog,cabinetry}.ts`.
  - Browser tests cover the cabinet form, the 3D canvas, guest persistence and both export formats.

### Left to do

1. Keep P3 glass shelf boring and A3 steel frames pending owner review. Confirm the crown convention and supplied detail dimensions before workshop use.
2. Prioritise the remaining partial matches. The most useful additions are joined corner and window runs, appliance spaces, pantry pull-outs, integrated dressing bays and shaped decorative faces.
3. Revisit P4–P8, P11, P13–P14, P16, P18–P19 and P22–P23 in the recurring issue table. The present crown covers one profile. Shaped plinths, decorative glazing and tiled patterns remain open.
4. Continue with a separate library proposal before changing the rendering stack. Apartment wall controls, CAD reproductions and architect workflow research remain separate phases.
5. Confirm construction rules against supplier sheets. Home corner footprints remain rectangular. There is no manufacturing approval or publication. No commit was requested.

## Status keys

- **Fit**: how close a rebuild gets today. `full` = structure and components match; `close` = structure matches, a visual detail is missing; `partial` = a component type is missing; `no` = the engine cannot build the main structure.
- **Scope**: `patch` = small change in an existing module; `feature` = new option across engine, form and 3D; `arch` = needs an architectural change (new part family, new geometry kind or a schema/engine-version change). Arch items are flagged and not started without a plan.

## Batch plan

| Batch | Images | Status |
| --- | --- | --- |
| B1 | Kitchen wall (13), Glass display (10) | Pass 2 done (F1-F8, P1, legacy hinge boring). A1 added in the studio follow-up, A2 shipped in B5 |
| B2 | Kitchen base (12), Kitchen sink (12) | Pass 1 done (F9-F11 fixed and re-tested) |
| B3 | Tall pantry (11), Appliance cabinets (6) | Pass 1 done (F12-F13 fixed and re-tested) |
| B4 | Hinged wardrobes (10), Sliding wardrobes (11) | Pass 1 done (F14-F17 fixed and re-tested) |
| B5 | Corner wardrobes (11), Childrens wardrobes (9) | Pass 2 done after A2 legs and A4 corner were built. P9 crown added in the studio follow-up |
| B6 | Bedroom dressers (12), Bathroom vanities (12) | Pass 1 done (F18-F20 fixed and re-tested) |
| B7 | Dinner wagons and sideboards (12), Storage cupboards (12) | Pass 1 done (F21-F22 fixed and re-tested) |
| B8 | TV consoles (11), TV wall units (12) | Pass 1 done (F23-F24 fixed and re-tested) |
| B9 | Office cabinets (12), Shoe cabinets (12) | Pass 1 done (F25-F27 fixed and re-tested) |
| B10 | Our 3D Designs: Dinner wagons and display cabinets 1-20 | Pass 1 done (F28 fixed and re-tested) |
| B11 | Dinner wagons and display cabinets 21-37 | Pass 1 done. F29-F34 and three templates |
| B12 | Dressing and vanity units (23) | S001–S023 reviewed, 8 close and 15 partial |
| B13 | Hallway and utility storage (8) | S024–S031 reviewed, 2 close and 6 partial |
| B14 | Kitchen cabinets (21) | S032–S052 reviewed, 11 close and 10 partial after K1 |
| B15 | Kitchen cabinets (21) | S053–S073 reviewed, 10 close and 11 partial after K1 |
| B16 | Kitchen cabinets (21) | S074–S094 reviewed, 13 close and 8 partial after K1 |
| B17 | Kitchen cabinets (21) | S095–S115 reviewed, 10 close and 11 partial after K1 |
| B18 | Study and office storage (21) | S116–S136 reviewed, 6 close and 15 partial |
| B19 | TV cabinets (19) | S137–S155 reviewed, 15 close and 4 partial |
| B20 | TV cabinets (18) | S156–S173 reviewed, 10 close and 8 partial |
| B21 | Wardrobes (22) | S174–S195 reviewed, 4 close and 18 partial |
| B22 | Wardrobes (23) | S196–S218 reviewed, 2 close and 21 partial |

Verified inventory on 2026-12-20 totals 455 images across both manifests. The previous summary overcounted web images by eight and studio renders by one. Dining tables and other non-cabinet furniture are not in the folder yet.

## Recurring issues

| ID | Issue | Root cause | Scope | Seen in | Status |
| --- | --- | --- | --- | --- | --- |
| F1 | Glass doors and glass shelves are invisible in the cabinet editor 3D view. | `CabinetViewport` draws `calculation.panels` and rods only; `calculation.glassParts` is ignored. | patch (renderer) | B1 KW5-8, all GD | Fixed in pass 1 |
| F2 | Hinges are never visible. | No hinge geometry exists. The hinge-plate boring schedule has positions but nothing draws them. Legacy single-carcass doors (no compartment tree) list hinges but have no hinge side or boring points at all. | patch (renderer) | B1 all hinged | Fixed in pass 1. Renderer falls back to `hingePositions()` and the door-animation side rule for legacy doors. Pass 2: engine now emits hinge boring for legacy doors too, on the same side rule. A shelf clash is a warning for legacy doors, so old designs stay valid. |
| F3 | Handles, knobs and push latches are never visible. | `calculation.purchased` handle items carry `positionMm` but the cabinet viewport does not draw them. | patch (renderer) | B1 KW7, GD1-3, GD8-9 | Fixed in pass 1 |
| F4 | Two stacked doors in one column (upper glass + lower glass, Billy/Oxberg). | Door spans only break at external drawers and open-front sections. No way to split a leaf at a shelf. | feature | B1 GD5-7 | Fixed in pass 1 (`doorBreak` on top-level sections) |
| F5 | Lift-up (top-hinged) flap doors. | `doorKind` is hinged or sliding only. | feature | B1 KW12-13 | Fixed in pass 1 (`doorKind: 'lift-up'`) |
| F6 | Shaker / frame-and-panel door faces. | Door types are slab, glass-alu, glass-wood. No raised frame / recessed panel style. | feature | B1 KW2, KW10-11, KW13, GD5-7 frames | Fixed in pass 1 (`doorType: 'shaker'`, routed face, review-only machining note) |
| F7 | Cabinet editor form cannot choose door style, door kind, hinge side or handle per compartment. | Engine supports `doorType/doorKind/hingeSide/handleType`, but `cabinet-config.tsx` exposes only door count; only templates and the home inspector reach them. | patch (form) | all | Fixed in pass 1 |
| F8 | Hardware and glass missing from exported models (GLB/DAE). | Export walks sheet panels only. | patch | all | Fixed in pass 2. `buildExportModel` flattens the same hardware objects the 3D view draws; glass exports with opacity 0.25 (Collada `<transparency>`, glTF transparent material). |
| A1 | Glass side panels and glass top (vitrine). | Carcass sides/top are always board. Needs a glass carcass-part option and frame profiles. | arch | GD1-4, GD8-9 | Framed sides and loose panes implemented under D25. Glass top plate remains a separate option. |
| A2 | Leg stand / frame base with stretchers instead of plinth or wall hanging. | Base options are plinth (skirting) or wall mount. Legs need a new non-sheet part family (metal/solid timber). | arch | GD1-3, GD8-9, CH2-3 | Done (2026-12-20): `legs` option (square or round, steel or timber, inset, stretchers). Bought-in `leg` items, sides stop at the bottom panel, no plinth panels. Middle pair over 1200 mm wide. Rendered in 3D and export. Form: Base = Plinth or Legs |
| A3 | Metal-frame carcass (thin black steel profile cabinets). | Engine is sheet-board only. | arch | GD1-4 | Open, out of scope for sheet cutting; render-only option later |
| P1 | Shelf-pin hole rows on sides behind adjustable shelves. | Boring schedule had shelf-pin counts but no positions. | patch | KW1, KW5-7 | Fixed in pass 2 for board shelves (`linesMm` on the shelf-pin op, instanced holes in 3D). Glass shelves still get no line boring (P3) |
| P3 | Adjustable glass shelves list no line boring, though real glass shelves sit on pins (KW5-7). | `compartments.ts` skips boring when `shelfMaterial === 'glass'`. | patch | KW5-7 | Open. Changes boring counts, so it needs owner sign-off |
| P2 | Open-frame carcass shown with no doors (Sektion frame). | Already supported (door count 0). | none | KW1 | OK |
| F9 | Base and sink units have front and rear top rails, not a full top panel (worktop goes over). | Carcass always builds a full top. | feature | B2 all | Fixed in B2 pass 1 (`topStyle: 'rails'`, 100 mm rails, `TOP_RAIL_MM`) |
| F10 | Sink units have an open back, but the form could not choose it. | Engine supports `backPosition: 'none'`; form offered inset and outside only. | patch (form) | B2 KS1-12 | Fixed in B2 pass 1 |
| F11 | No kitchen templates; recurring layouts had to be rebuilt by hand. | Preset list had no kitchen room. | feature (Phase 3 seed) | B1, B2 | Fixed: 7 templates (kitchen base doors/drawers, sink, wall, wall lift-up, wall glass, glass-door bookcase) in a new Kitchen room. The cabinet picker lists sizes and descriptions |
| P4 | Raised-and-fielded (bevelled) door panels. | `faceProfile` has shaker only. | patch | B2 KB12 | Open, low. Shaker is the nearest match |
| P5 | Drawer interiors: cutlery organisers, waste-sorting bins. | Drawers are empty boxes; no insert part type. | feature | B2 KS6 | Open |
| P6 | Metal drawer sides (Maximera-type box systems) look different from board boxes. | Drawer boxes are always board. | patch (render) | B2 KB2-5, KB12 | Open, cosmetic |
| F12 | Appliance niches (oven, compact oven, microwave, integrated fridge, fridge-freezer, dishwasher) have no appliance, size check or ventilation note. | No appliance concept; niches were plain open sections. | feature | B3 AC1, AC3-6 | Fixed in B3 pass 1: section `appliance` (top-level open sections). It checks clear width, height and depth against `APPLIANCES` niche minimums (blocking), warns on oversized niches, covered ovens and uncovered integrated appliances, adds a vent note and a plinth grille for integrated units, and draws a placeholder in 3D and in exports |
| F13 | No tall-unit templates. | Preset list stopped at base and wall units. | feature (Phase 3) | B3 | Fixed: tall pantry, tall oven/microwave housing, tall fridge housing |
| P7 | Appliance trim frame and air grille in the niche (AC5-6 black trim). | Not modelled. | patch (render) | B3 AC5-6 | Open, cosmetic |
| P8 | Diagonal cross-brace on the oven base frame (AC1). | No brace part. | patch | B3 AC1 | Open, low |
| F14 | Mirror doors. | Door types had no mirror. | feature | B4 HW1-2 | Fixed in B4 pass 1: `doorType: 'mirror'` (board leaf plus a bought-in 4 mm bonded mirror, 40 mm margin, counted in leaf weight for hinge count) |
| F15 | Multi-panel fronts: shaker doors with mid rails (2-4 panels), aluminium-banded sliding doors. | Shaker drew one panel; slab had no bands. | feature | B4 HW6-9, SW1-2, SW5, SW9-11 | Fixed: compartment `faceDivisions` (2-5), drawn as shaker mid rails or aluminium bands on slab |
| F16 | Sliding doors lost their shaker face. | Bug: the door-extras ternary took the sliding branch and dropped `faceProfile`. | patch (bug) | B4 SW1-2, SW5-6 | Fixed, with a regression test |
| F17 | Hinge arm and plate stuck out past the carcass side on full-overlay doors. | Bug: the arm ran sideways from the cup. | patch (render bug) | B4 HW1 | Fixed: the arm runs back and the plate lies on the carcass inner face |
| P9 | Cornice, crown moulding, top gallery and shaped plinth trim. | No trim part. Trim adds height above `heightMm`, so overall height and the home footprint would need to change. | arch | B4 HW7-9, SW1-2 | Stepped crown inside total height under D24. Shaped plinths remain open. |
| P10 | Vertical mullions inside a leaf (2 × 2 panel grids). | `faceDivisions` stacks panels vertically only. | patch | B4 SW6 | Fixed in B7 by F22 (`faceColumns`) |
| A4 | L-shaped corner carcass (corner wardrobes, later kitchen corners). | Engine builds rectangular carcasses only. Home footprints are rectangles. | arch | B5 CW1-11 | Done in the cabinet editor (2026-12-20): `corner` option. The return is its own carcass turned 90° onto the side wall, open into the main one. Home footprint still rectangular (warning shown) |
| P12 | Non-sheet frame furniture (solid pine frame on castors, Flisat). | Not a panel cabinet. | out of scope | B5 CH8 | Not planned |
| F18 | Loose glass top plate on dressers. | No glass top part. | feature | B6 DR2, DR5-6 | Fixed: `glassTop` option. 6 mm toughened plate bought in, drawn as glass, never a sheet part |
| F19 | Overhanging top on dressers and vanities. | The top always sat between the sides. | feature | B6 DR9-10, DR12; later sideboards | Fixed: `topOverhang {sideMm, frontMm}` (0-60). The top sits on the sides and overlay fronts stop under it |
| F20 | Washbasin on vanities, with drawers clearing the waste trap. | No basin; drawers ran full depth. | feature | B6 VA1-3, VA7-12 | Fixed: `basin` option (bought in, drawn as ceramic with a tap). Drawers within 350 mm of the top keep 200 mm clear of the back, with a warning. The rim height is checked against about 850 mm |
| P13 | U-cut drawers around the trap (IKEA style), instead of shortened drawers. | Drawer parts are rectangles; a centre notch is not a corner notch. | patch | B6 VA1-9 | Open, low |
| P14 | Two knobs on wide drawer fronts (Hemnes). | Handle rules give one knob per face. | patch | B6 DR9-10, VA10-12 | Open, low |
| F21 | Grooved fronts (fluted, beadboard). | Door types had no grooved face. | feature | B7 SB1-2, SB9-10 | Fixed: `doorType: 'grooved'`, drawn as V-grooves at 30 mm pitch, with a workshop note on routing |
| F22 | Side-by-side face panels: shaker mullions and timber glazing bars. | Panels stacked vertically only; glass doors had no bars. | feature | B7 SC3-6; B4 SW6 | Fixed: compartment `faceColumns` (2-3). Glass-wood doors draw bars for `faceDivisions` × `faceColumns`. Face panels apply only to spans in the compartment's own door style |
| F23 | Drop-down (bottom-hinged) flaps on wall-hung TV benches. | Only side-hinged, sliding and lift-up doors. | feature | B8 TC6-11 | Fixed: `doorKind: 'drop-down'`, flap stays and bottom hinges, pull or push latch at the top edge, opens down to horizontal in 3D |
| F24 | Cable outlets in the back of media bays. | No way to mark a cable hole. | feature | B8 TC1-11, TW1-12 | Fixed: compartment `cableOutlet`: an 80 mm back-panel hole (boring list) plus a grommet (purchased, drawn in 3D) |
| P17 | Wall composition: tall side units, a bridge over the TV, and a bench as one design. | One template is one carcass; corner returns are the only joined units. | arch | B8 TW6-12 | One straight wall with optional upper and side cabinets under D23. |
| F25 | Castors on mobile drawer units. | Legs only. | feature | B9 OC6-12 | Fixed: leg style `section: 'caster'` (plate castors, the front pair braked); no stretchers; clearance and tip checks; drawn as plate, fork and wheel |
| F26 | Suspension-file drawers. | Drawers had no file option. | feature | B9 OC4-5 | Fixed: drawer `files: true` buys rails (along the sides or as cross rails in narrow boxes) and blocks under 250 mm clear |
| F27 | Tilt-out shoe bins. | No pivoting bin front. | feature | B9 SH1-12 | Fixed: `doorKind: 'tilt-out'`, one pivot fitting per bin, pull at the top, opens about 35° in 3D; depth advice over 400 mm |
| P18 | Cut-out finger pulls (a scoop routed in the top edge of the front). | Handle types are knob, bar, profile, push, none. | patch | B9 OC1-9, SH2, SH8 | Open: use the grip profile for now |
| P19 | Metal carcasses (Helmer). | Board carcasses only. | material | B9 OC10-12 | Open, low |
| F28 | LED strip lighting in recesses, glass uppers and display towers. | No lighting option. | feature | B10 D1-D20 (nearly every render) | Fixed: section `lit` buys a 12 V strip in a profile (length from the clear width), one driver per cabinet sized with 20 % headroom, and a wiring note; drawn as a glowing diffuser with a soft downlight |
| F29 | Multiple lit openings in one bay | Only the section ceiling carried a strip | feature | D22, D35-D37 | Fixed with optional `litShelves` on top-level fixed board shelves |
| F30 | Mixed solid and glass fronts could only be set in templates | The editor omitted the door override and validation rejected grooved spans | patch | D21-D34 | Fixed with Section door style on the first section of each door span |
| F31 | Shelf material hidden in the cabinet editor | Only stored layouts selected glass | patch | D22, D29-D30 | Added Shelf material. Frame and boring rules still apply |
| F32 | Lighting hardware differed from its specification | Mesh was 14 × 6 instead of 16 × 8 mm, placement ignored shelf setbacks, export lost emission | patch | B10-B11 | Fixed profile, placement, scene falloff and exported materials |
| F33 | Corner lighting bought two drivers and drew return strips along the main run | Driver sized before return merge and strips lacked direction | patch | B5 and B10 combined regression | Fixed by sizing after merge and rotating each profile |
| F35 | No visual template comparison | Text-only template list | feature | B12–B22 | Exterior and inside renders, zoom, size limits, search and room filtering |
| F36 | No rendered image download | Model file formats only | feature | B12–B22 | PNG at 2400 × 1800 from the same closed geometry |
| F37 | Generic finish and missing hardware | No preview palettes, runners or latch strikes | feature | B12–B22 | Nine palettes, drawer runners, push latches, rim lighting and studio shadows |
| P25 | Connected kitchens and windows | One straight built-in at a time | arch | B14–B17 | Open |
| P26 | Integrated dressing bays with wardrobes | Tower layouts and centre drawers have different requirements | feature | B21–B22 | Partial |
| F34 | Switching display units replaced the 3D canvas | WebGL setup depended on an inline panel selection callback | patch | B11 browser regression | Viewport reads the latest pointer callbacks from a ref |
| P22 | Decorative glazing and mirrored splash panels | Plain rectangular panes and straight bars only | material | D23-D24, D28-D33 | A plain mirror backing is available. Decorative glass and patterned mirrors remain open. |
| P23 | Pull-out pantry baskets | Fixed shelves lack moving wire fittings | feature | D25 | Open with P5 |
| P24 | Arched illuminated display surrounds | Rectangular front geometry only | arch | D35-D36 | Open arch and arched towers under D24. |
| P20 | Quarter-round open end shelves (curved corner units beside tall cabinets). | Carcasses are rectangular. | arch | B10 D5, D13, D15, D17 | Purchased left or right rounded shelf kits under D24. |
| P21 | Stone counter top on the base with a stone or tile backsplash in the recess. | Per-panel material only covers boards; no stone top part. | material | B10 D5-D9, D17-D18 | Stone worktop and lining available. Tile layouts still open. |
| P15 | Stepped stack: a shallower glazed hutch on a deeper base, with a cornice. | One carcass has one depth. | arch | B7 SC3-6, B10 D5-D9 and D17-D20, B11 D21 and D23-D34 (deep counter, shallow uppers) | Implemented under D23. See [dimensions and checks](plan-stepped-depth.md). |
| P16 | Veneer patterns (herringbone, book-matched). | The finish is one texture per panel. | material | B7 SB6 | Open, low |
| P11 | External drawers side by side under sliding doors. | A divider section with drawer slots is not treated as an external drawer row, so sliding spans do not stop above it. | feature | B4 SW3 | Open |

## B1 - per image

KW = `Referances/Cabinets/Kitchen wall`, GD = `Referances/Cabinets/Glass display`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| KW1 | 002-sektion-wall-cabinet-white.jpg | Wall carcass, no doors, shelf-pin rows | full | P1 | full (P1 open) |
| KW2 | 020-...-2-doors-...enkoeping-white-wood-effect.jpg | 2 shaker doors, 2 shelves | close | F2, F6 | full |
| KW3 | 038-...-2-doors-...vallstena-white.jpg | 2 slab doors, 2 shelves | close | F2 | full |
| KW4 | 055-...-2-doors-...veddinge-white.jpg | 2 slab doors, 2 shelves, push-open | close | F2 | full |
| KW5 | 072-...-2-glass-doors-...enkoeping.jpg | 2 framed glass doors, glass shelves | partial | F1, F2, F6 | full |
| KW6 | 089-...-2-glass-doors-...axstad.jpg | 2 framed glass doors, glass shelves | partial | F1, F2 | full |
| KW7 | 105-...-2-glass-doors-...hejsta.jpg | 2 alu-frame glass doors, glass shelves, bar handles | partial | F1, F2, F3 | full |
| KW8 | 121-...-2-glass-doors-...walnut.jpg | 2 timber-frame glass doors, glass shelves | partial | F1, F2 | full (walnut finish via materials) |
| KW9 | 135-sektion-wall-cabinet-white-vallstena-white.jpg | 1 slab door, 2 shelves | close | F2 | full |
| KW10 | 150-...-enkoeping-white-wood-effect.jpg | 1 shaker door, 2 shelves | close | F2, F6 | full |
| KW11 | 166-...-axstad-matte-white.jpg | Narrow 1 shaker door | close | F2, F6 | full |
| KW12 | 184-...-horizontal-...vallstena-white.jpg | Lift-up slab flap | no | F5 | full |
| KW13 | 199-...-horizontal-...enkoeping.jpg | Lift-up shaker flap | no | F5, F6 | full |
| GD1 | 012-milsbo-glass-door-cabinet-anthracite.jpg | Steel frame vitrine, glass sides, legs | no | A1, A2, A3, F1 | partial (doors, glass shelves; no glass sides, legs) |
| GD2 | 030-milsbo-glass-door-cabinet-white.jpg | Same, white | no | A1, A2, A3, F1 | partial |
| GD3 | 047-rudsta-glass-door-cabinet-anthracite.jpg | Steel frame, tinted glass, legs | no | A1, A2, A3, F1 | partial |
| GD4 | 064-blaliden-glass-door-cabinet-black.jpg | Narrow 1-door vitrine, glass sides | no | A1, A3, F1 | partial |
| GD5 | 081-billy-oxberg-...-black-oak-effect.jpg | Bookcase, 2 columns x 2 stacked glazed doors | partial | F1, F4 | full |
| GD6 | 098-billy-oxberg-...-brown-walnut-effect.jpg | Same, walnut | partial | F1, F4 | full |
| GD7 | 113-billy-oxberg-...-oak-effect.jpg | Same, oak | partial | F1, F4 | full |
| GD8 | 143-fabrikoer-...-dark-yellow.jpg | Metal vitrine, glass sides, legs with cross stretcher | no | A1, A2, A3 | partial |
| GD9 | 159-fabrikoer-...-dark-gray.jpg | Same, grey | no | A1, A2, A3 | partial |
| GD10 | 176-billy-oxberg-...-with-glass-door-oak-effect-clear-glass.jpg | Narrow bookcase, 1 glazed door (shown open/removed) | partial | F1 | full |

### B1 pass log

- Pass 1 (2026-12-20): analysed 23 images; top gaps F1-F7 fixed; F8 and A1-A3 carried to pass 2.
  - Engine: `doorType: 'shaker'` (board leaf with `faceProfile: 'shaker'` and a workshop note), `doorKind: 'lift-up'` (one flap per span, `Lift-up flap stay` pair + top hinges, pull on the bottom edge, no side-hinge frame booking, no leaf-width warning), section `doorBreak` (stacked leaves meeting over the separator). Validation accepts the new values; nested sections reject `doorBreak`.
  - 3D: new `src/components/three/cabinet-hardware.ts` draws glazed leaves (frame + pane), glass shelves, concealed hinges (cup, arm, plate), knobs, bar handles, edge profiles, flush pulls, flap hinges and shaker frames. Hardware rides on its leaf, so it swings, slides and lifts with the door animation.
  - Form: compartment cards gain Door style, Door opening, Hinge side (1 hinged door) and Handle. Sections gain "Start a new door at this section".
  - Re-test: unit tests `tests/unit/reference-batch1.test.mjs` (5) plus full suite 201/201; lint and docs check pass. Browser check on a guest draft: default cabinet shows 6 hinges with doors open; a 2-compartment build shows aluminium glass doors with bar handles and hinges, and a shaker lift-up flap that rises about its top edge.
  - Not yet matched: glass sides and legs (GD1-4, GD8-9), shelf-pin rows (KW1), hardware in GLB/DAE export.
- Pass 2 (2026-12-20): F8, P1 and legacy hinge boring fixed. A1/A2 written up as a plan (architectural, not started). Re-test: `reference-batch1.test.mjs` 8/8; full unit suite passes. Browser: a 2-compartment adjustable-shelf build shows 140 pin holes and 9 fittings.
  - Fit changes: KW1 is now full (pin rows). Glass display GD1-4 and GD8-9 stay partial until A1/A2.

## B2 - per image

KB = `Referances/Cabinets/Kitchen base`, KS = `Referances/Cabinets/Kitchen sink`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| KB1 | 001-sektion-base-cabinet-white.jpg | Open base carcass, top rails, pin rows | close | F9 | full |
| KB2 | 019-...maximera...-3-drawers-...enkoeping.jpg | 3 graduated drawers, shaker fronts | close | F9, P6 | full (P6 cosmetic) |
| KB3 | 037-...maximera...-3-drawers-...vallstena.jpg | 3 graduated drawers, slab fronts | close | F9, P6 | full |
| KB4 | 054-...maximera...-3-drawers-...axstad.jpg | 4 drawers (2 shallow), shaker | close | F9, P6 | full |
| KB5 | 071-...maximera...-3-drawers-...walnut.jpg | 3 drawers, walnut shaker | close | F9, P6 | full |
| KB6 | 088-...-shelves-2-doors-...enkoeping.jpg | 2 shaker doors, adjustable shelf | close | F9 | full |
| KB7 | 120-...-shelves-2-doors-...vallstena.jpg | 2 slab doors, adjustable shelf | close | F9 | full |
| KB8 | 134-...-shelves-...enkoeping.jpg | 1 shaker door, shelves | close | F9 | full |
| KB9 | 149-...-shelves-...vallstena.jpg | 1 slab door, shelves | close | F9 | full |
| KB10 | 165-...-shelves-...axstad.jpg | 1 shaker door, shelves | close | F9 | full |
| KB11 | 183-...-shelves-...tistorp-walnut.jpg | 1 walnut slab door | close | F9 | full |
| KB12 | 198-...maximera...-bodbyn-off-white.jpg | 3 drawers, raised-panel fronts | close | F9, P4, P6 | close (P4) |
| KS1 | 004-...-sink-2-doors-...aspudden.jpg | Sink, 2 doors, open back, rails | partial | F9, F10 | full |
| KS2 | 022-...-sink-2-doors-...vallstena.jpg | Same | partial | F9, F10 | full |
| KS3 | 040-...-sink-2-doors-...tistorp-walnut.jpg | Same, walnut | partial | F9, F10 | full |
| KS4 | 057-...-sink-2-doors-...havstorp-beige.jpg | Same, beige | partial | F9, F10 | full |
| KS5 | 074-...-sink-2-doors-...askersund.jpg | Same, ash | partial | F9, F10 | full |
| KS6 | 090-...maximera...-sink-waste-sorting...jpg | Sink with drawer fronts, waste bins | partial | F9, F10, P5 | close (P5) |
| KS7 | 107-...-sink-...vallstena.jpg | Sink, 1 door | partial | F9, F10 | full |
| KS8 | 122-...-sink-...veddinge.jpg | Sink, 1 door | partial | F9, F10 | full |
| KS9 | 137-...-sink-...askersund.jpg | Sink, 1 door, ash | partial | F9, F10 | full |
| KS10 | 152-...-sink-...nickebo-anthracite.jpg | Sink, 1 door | partial | F9, F10 | full |
| KS11 | 168-...-sink-...havstorp-deep-green.jpg | Sink, 1 door | partial | F9, F10 | full |
| KS12 | 186-...-sink-...nickebo-grey-green.jpg | Sink, 1 door | partial | F9, F10 | full |

### B2 pass log

- Pass 1 (2026-12-20): 24 images analysed. B1 fixes (shaker, pin rows, hinges) already covered most fronts; the remaining gaps were top rails, the missing open-back choice and no kitchen templates.
  - Engine: `topStyle: 'rails'` (front and rear 100 mm rails at top height, same clear height, front rail not grooved, warning on wall units).
  - Form: Construction gains "Top" (panel or rails) and "No back".
  - Templates: Kitchen room with 7 templates.
  - Re-test: `tests/unit/reference-batch2.test.mjs` 3/3; full suite 207/207 (the existing preset round-trip test caught the glazed bookcase at its 400 mm minimum, so it now uses one door per row under 600 mm); lint passes. Browser: the sink template shows rails, open back and bar handles.
  - Fit: 22 of 24 full, 2 close (P4, P5).

## B3 - per image

TP = `Referances/Cabinets/Tall pantry`, AC = `Referances/Cabinets/Appliance cabinets`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| TP1 | 003-sektion-high-cabinet-white.jpg | Open tall carcass, fixed middle shelf | full | - | full |
| TP2 | 021-...-shelves-2-doors-...vallstena.jpg | 1 column, 2 stacked slab doors, shelves | full (B1 `doorBreak`) | - | full |
| TP3 | 039-...-shelves-2-doors-...enkoeping.jpg | Same, shaker | full | - | full |
| TP4 | 056-...-2-drs-3-fronts-5-drawers-...vallstena.jpg | 2 doors over 2 internal drawers, 3 external drawers | full | - | full |
| TP5 | 073-maximera-...-axstad-gray-green.jpg | Same, shaker | full | P6 | full |
| TP6 | 106-...-askersund-light-ash.jpg | Same, ash | full | P6 | full |
| TP7 | 136-maximera-...-door-2-fronts-4-drawers-...enkoeping.jpg | 1 door over internal drawers, 2 external | full | P6 | full |
| TP8 | 151-...-vallstena.jpg | Same, slab | full | P6 | full |
| TP9 | 167-...-havstorp-beige.jpg | Same | full | P6 | full |
| TP10 | 185-...-tistorp-walnut.jpg | Same, walnut | full | P6 | full |
| TP11 | 200-...-shelves-2-doors-...aspudden.jpg | 1 column, 2 stacked doors | full | - | full |
| AC1 | 005-sektion-base-cabinet-for-oven-white.jpg | Oven base housing, open front | partial | F12, P8 | close (P8) |
| AC2 | 023-sektion-top-cabinet-with-ventilation-white.jpg | Top cabinet over fridge | full | - | full |
| AC3 | 041-sektion-high-cabinet-f-built-in-appliances-white.jpg | Tall appliance carcass, open | partial | F12 | full |
| AC4 | 091-...-for-fridge-freezer-...askersund.jpg | Fridge housing, 2 doors, plinth grille | partial | F12 | full |
| AC5 | 153-maximera-...-micro-w-3-drawers-2-doors-...walnut.jpg | Doors, microwave niche with trim, 3 drawers | partial | F12, P7 | close (P7) |
| AC6 | 169-maximera-...-micro-w-3-drawers-2-doors-...aspudden.jpg | Same, white | partial | F12, P7 | close (P7) |

### B3 pass log

- Pass 1 (2026-12-20): 17 images analysed. All 11 pantry designs were already buildable with the B1-B2 fixes (stacked doors, internal and external drawers, shaker). The appliance cabinets were the gap.
  - Engine: `CabinetSection.appliance` with `APPLIANCES` niche table (EU 60 cm system, proposal values) and `Calculation.appliances` placeholders.
  - 3D and export: `applianceObject()` (body, glass front, handle) in the viewport and in GLB/DAE.
  - Form: "Appliance niche" choice on top-level open sections, showing the minimum niche size.
  - Templates: tall pantry, tall oven/microwave housing, tall fridge housing.
  - Re-test: `tests/unit/reference-batch3.test.mjs` 4/4; full suite 211/211; lint passes. Browser: the oven housing template shows doors above, the oven in its open niche and three drawers below.
  - Fit: 14 of 17 full, 3 close (P7, P8).

## B4 - per image

HW = `Referances/Cabinets/Hinged wardrobes`, SW = `Referances/Cabinets/Sliding wardrobes`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| HW1 | 006-brimnes-wardrobe-with-3-doors-white.jpg | 3 doors: shaker, mirror, shaker | partial | F14, F17 | full |
| HW2 | 024-brimnes-...-3-doors-black.jpg | Same, black | partial | F14 | full |
| HW3 | 058-kleppstad-wardrobe-with-3-doors-white.jpg | 3 slab doors, hang + shelves | full | - | full |
| HW4 | 075-brimnes-...-2-doors-white.jpg | 2 shaker doors, bar handles | full | - | full |
| HW5 | 092-brimnes-...-2-doors-black.jpg | Same, black | full | - | full |
| HW6 | 123-rakkestad-...-3-doors-black-brown.jpg | 3 doors, 3-panel shaker, knobs | close | F15 | full |
| HW7 | 138-fagelfjaellet-...-2-doors-off-white.jpg | 2-panel raised doors, cornice, shaped plinth | close | F15, P4, P9 | close (P4, P9) |
| HW8 | 154-fagelfjaellet-...-dark-gray-blue.jpg | Same | close | F15, P4, P9 | close |
| HW9 | 170-fagelfjaellet-...-black-oak-effect.jpg | Same | close | F15, P4, P9 | close |
| HW10 | 187-kleppstad-...-2-doors-white.jpg | 2 slab doors, knobs | full | - | full |
| SW1 | 007-hauga-...-sliding-doors-white.jpg | 2 sliders, 2-panel shaker, top gallery | partial | F15, F16, P9 | close (P9) |
| SW2 | 025-hauga-...-gray.jpg | Same, grey | partial | F15, F16, P9 | close (P9) |
| SW3 | 042-ankarudden-...-oak-effect.jpg | 2 sliders over 2 side-by-side drawers | close | P11 | close (P11) |
| SW4 | 059-kleppstad-...-sliding-doors-white.jpg | 2 plain sliders | full | - | full |
| SW5 | 076-rakkestad-...-sliding-doors-black-brown.jpg | 2 sliders, 3-panel shaker | partial | F15, F16 | full |
| SW6 | 093-pax-grimo-...-white.jpg | Sliders with a panel grid, open interior bays | partial | F16, P10 | close (P10) |
| SW7 | 108-pax-hasvik-...-dark-gray.jpg | Plain sliders over the middle, open end bays | full | - | full |
| SW8 | 124-pax-hasvik-...-white.jpg | Same, white | full | - | full |
| SW9 | 155-pax-mehamn-...-white.jpg | Banded sliders (4), open end bays, baskets | partial | F15, P5 | full (P5 baskets open) |
| SW10 | 171-pax-mehamn-...-walnut.jpg | Same, walnut, dark carcass | partial | F15, P5 | full |
| SW11 | 188-pax-mehamn-...-oak-effect.jpg | Same, oak | partial | F15, P5 | full |

### B4 pass log

- Pass 1 (2026-12-20): 21 images analysed.
  - Engine: `doorType: 'mirror'`, compartment `faceDivisions`. Fixed sliding leaves dropping their face (F16).
  - 3D: shaker mid rails, aluminium bands, mirror pane. Hinge arm geometry kept inside the carcass (F17).
  - Form: "Mirror on board" door style and "Panels per door". The home inspector also offers Mirror.
  - Templates: 3-door mirror wardrobe, 2-door panelled wardrobe, sliding wardrobe with open end bays.
  - Re-test: `tests/unit/reference-batch4.test.mjs` 5/5; full suite 216/216; lint passes. `cabinet-p1.test.mjs` used `'mirror'` as its example of an invalid door type and now uses `'mosaic'`. The template limit test raised the minimum height of the two hinged templates to 1900 mm, the smallest height that fits the long hang. Browser: the mirror wardrobe matches HW1, and its open doors show hinges inside the carcass.
  - Fit: 14 of 21 full, 7 close (P4, P9, P10, P11).

## B5 - per image

CW = `Referances/Cabinets/Corner wardrobes`, CH = `Referances/Cabinets/Childrens wardrobes`.

| Ref | File | Design | Fit | Gaps |
| --- | --- | --- | --- | --- |
| CW1 | 008-pax-grimo-corner-wardrobe-white-white.jpg | L corner module, 1 shaker door + fixed face | no | A4 |
| CW2 | 026-pax-fardal-aheim-...-mirror-glass.jpg | L corner module, mirror door | no | A4 (mirror done in B4) |
| CW3 | 043-pax-corner-wardrobe-white.jpg | Open L run: corner module plus straight bays, drawers, shelves, rails | partial (straight bays only) | A4, P5 |
| CW4 | 060-pax-tonstad-...-oak-veneer.jpg | L run with hinged doors and inner drawers | partial | A4 |
| CW5 | 077-pax-grimo-aheim-...-mirror-glass.jpg | L run, shaker and mirror doors | partial | A4 |
| CW6 | 094-pax-bergsbo-...-dark-gray.jpg | L corner module, 4-panel shaker | no | A4 |
| CW7 | 109-pax-gullaberg-...-white.jpg | L run, shaker doors, baskets | partial | A4, P5 |
| CW8 | 125-pax-corner-wardrobe-dark-gray-gray.jpg | L run, shaker doors, baskets | partial | A4, P5 |
| CW9 | 139-pax-corner-wardrobe-dark-gray.jpg | Open L run, drawers, shelves | partial | A4 |
| CW10 | 156-pax-tyssedal-...-gray-beige.jpg | L run, 3-panel shaker, baskets | partial | A4, P5 |
| CW11 | 172-pax-corner-wardrobe-...-oak-veneer.jpg | Open L run plus an open-end hanging bay | partial | A4 |
| CH1 | 018-godishus-wardrobe-white.jpg | 2 doors, round knobs, plinth | full | - |
| CH2 | 036-sundvik-wardrobe-gray.jpg | Shaker doors, drawer below, legs, top gallery | partial | A2, P9 |
| CH3 | 053-sundvik-wardrobe-white.jpg | Same, white | partial | A2, P9 |
| CH4 | 070-smagoera-wardrobe-white.jpg | 2 doors, curved top and shaped plinth | close | P9 |
| CH5 | 087-smastad-uppfoera-...-blue-with-3-shelves.jpg | 2 doors (per-door colour), shelves, plinth drawer | full | - |
| CH6 | 104-smastad-uppfoera-...-white-with-3-shelves.jpg | Same | full | - |
| CH7 | 119-smastad-uppfoera-...-light-green-...jpg | Same | full | - |
| CH8 | 182-flisat-open-storage-combination-...jpg | Solid pine frame, castor boxes | no | P12 |
| CH9 | 197-smastad-uppfoera-...-with-4-drawers.jpg | 1 door over 3 drawers plus plinth drawer | full | - |

### B5 pass log

- Pass 1 (2026-12-20): 20 images analysed. The 5 children's wardrobes that are buildable (CH1, CH5-7, CH9) are full with the existing tools. Every remaining gap is architectural (A2 legs, A4 L corner, P9 trim) or out of scope (P12). No code change this pass. The A4 plan is written; implementation waits for approval.
- Pass 2 (2026-12-20): approved items A2 (legs) and A4 (L corner) built, then re-tested.
  - Legs: `legs` option, `legItems` (corner legs, a middle pair over 1200 mm, perimeter or cross stretchers), rendered from the purchased list. Rules: floor only, at least 60 mm high, must fit the footprint, tip warning for tall shallow units.
  - Corner: `corner: {side, returnWidthMm, returnDepthMm?, layout?, returnCompartments?}`. The return is calculated by the same engine and its corner end side is removed. Every part is turned 90° (`frontYaw` drives doors and drawers). Return leaves are trimmed to clear main overlay doors, and return doors copy the main door style.
  - Corner rules: main compartments behind the return need no doors or drawer fronts. Shelves, pins, slides or hinges that would bear on the open end are refused. A warning is shown when the corner partition does not line up with the return front.
  - Form: Base, Leg style, Stretchers, Corner return (none, left or right), Return length, Return depth, Return layout.
  - Templates: L corner wardrobe with doors (CW1, CW6), open L corner run (CW3, CW9, CW11), children's wardrobe on legs (CH2-3).
  - Re-test: `tests/unit/reference-legs-corner.test.mjs` 8/8; full suite 224/224; lint passes. Browser: the L unit renders with shaker doors on both faces and its doors open; the children's wardrobe stands on 4 legs with 4 stretchers.
  - Fit after pass 2: CW1-2, CW4-6 close (PAX corner modules use a diagonal corner frame, which this model builds as two straight faces). CW3, CW7-11 close (P5 baskets). CH2-3 close (P9 top gallery). Full: CH1, CH5-7, CH9. CH4 close (P9). CH8 out of scope.
  - Open: placing the L footprint in the home planner (it uses the main footprint and shows a warning). The 2D front view draws the return parts turned.

## B6 - per image

DR = `Referances/Cabinets/Bedroom dressers`, VA = `Referances/Cabinets/Bathroom vanities`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| DR1 | 016-storklinta-6-drawer-dresser-white-...jpg | 2 × 3 handle-less drawers, low plinth | full | - | full (template `dresser-6-drawer`) |
| DR2 | 034-storklinta-chest-of-6-drawers-white-with-glass-top.jpg | Same plus a glass top | close | F18 | full |
| DR3 | 051-storklinta-6-drawer-dresser-dark-brown-...jpg | 2 × 3 drawers | full | - | full |
| DR4 | 068-storklinta-6-drawer-dresser-oak-effect-...jpg | 2 × 3 drawers | full | - | full |
| DR5 | 085-storklinta-chest-of-6-drawers-oak-effect-with-glass-top.jpg | Glass top | close | F18 | full |
| DR6 | 102-storklinta-...-dark-brown-...-with-glass-top.jpg | Glass top | close | F18 | full |
| DR7 | 117-storklinta-6-drawer-dresser-gray-green-...jpg | 2 small over 4 full drawers | full | - | full (template `chest-2-4-drawer`) |
| DR8 | 132-lillberget-6-drawer-dresser-white.jpg | 2 × 3 drawers on short legs | full (with A2 legs) | - | full |
| DR9 | 147-hemnes-8-drawer-dresser-white-stain.jpg | 4 small over 4 large, knobs, legs, overhanging top | partial | F19, P14 | full (template `dresser-8-drawer`; P14 open) |
| DR10 | 163-hemnes-8-drawer-dresser-black-brown.jpg | Same | partial | F19, P14 | full |
| DR11 | 180-storklinta-3-drawer-dresser-white-...jpg | 3 drawers | full | - | full (template `chest-3-drawer`) |
| DR12 | 195-storklinta-3-drawer-dresser-gray-green-...jpg | 3 drawers, slight overhanging top | close | F19 | full |
| VA1 | 013-aengsjoen-orrsjoen-...-w-drawers-and-sink-oak-effect.jpg | Wall-hung, 2 drawers, basin | partial | F20, P13 | full (template `vanity-wall-2-drawer`; P13 open) |
| VA2 | 031-aengsjoen-orrsjoen-...-brown-oak-effect.jpg | Same | partial | F20 | full |
| VA3 | 048-aengsjoen-orrsjoen-...-high-gloss-white.jpg | Same, gloss | partial | F20 | full |
| VA4 | 065-aengsjoen-bathroom-vanity-with-drawers-high-gloss-white.jpg | Cabinet only, raised sides around the top | close | - | close (raised side upstands not modelled) |
| VA5 | 082-aengsjoen-...-oak-effect.jpg | Same | close | - | close |
| VA6 | 099-aengsjoen-...-brown-oak-effect.jpg | Same | close | - | close |
| VA7 | 114-aengsjoen-backsjoen-...-oak-effect.jpg | Narrow wall-hung vanity, basin | partial | F20 | full |
| VA8 | 129-aengsjoen-backsjoen-...-high-gloss-white.jpg | Same | partial | F20 | full |
| VA9 | 144-aengsjoen-backsjoen-...-brown-oak-effect.jpg | Same | partial | F20 | full |
| VA10 | 160-hemnes-bathroom-vanity-with-drawers-white.jpg | Floor vanity, legs from the sides, rail top, 2 drawers, knobs | partial | A2, F20, P14 | close (legs are separate posts, not side extensions; P14) |
| VA11 | 177-hemnes-bathroom-vanity-with-drawers-blue.jpg | Same | partial | A2, F20, P14 | close |
| VA12 | 192-hemnes-bathroom-vanity-with-drawers-gray.jpg | Same | partial | A2, F20, P14 | close |

### B6 pass log

- Pass 1 (2026-12-20): 24 images analysed.
  - Engine: `topOverhang`, `glassTop`, `basin` (trap clearance for the drawers). The `sanitary` purchased category is drawn as a ceramic basin with a tap. The overlay front zone stops under an overhanging top (`frontTop`).
  - Form: "Overhanging top" with side and front overhangs, "Glass top plate", and "Washbasin on top" with its width and depth.
  - Templates: `dresser-6-drawer`, `chest-2-4-drawer`, `chest-3-drawer`, `dresser-8-drawer`, `vanity-wall-2-drawer`, `vanity-legs-2-drawer`. Templates gain a Bathroom room.
  - Re-test: `tests/unit/reference-batch6.test.mjs` 4/4; full suite 228/228; lint passes. The template limit test raised the minimum vanity depth to 480 mm, so drawers still take a 250 mm slide after the trap clearance. Browser: the Hemnes-style dresser shows 4 small over 4 large drawers on legs under an overhanging top. The wall vanity shows its basin and tap.
  - Fit: 18 of 24 full, 6 close (P13, P14, Ängsjön side upstands, Hemnes leg style).

## B7 - per image

SB = `Referances/Cabinets/Dinner wagons and sideboards`, SC = `Referances/Cabinets/Storage cupboards`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| SB1 | 011-stockholm-2025-sideboard-oak-veneer.jpg | 4 grooved oak doors on a timber leg frame | partial | F21, A3 (leg frame) | close (legs are posts, not a frame) |
| SB2 | 029-besta-...-bjoerkoeviken-stubbarp-brown-stained.jpg | 2 fluted doors on legs, push to open | partial | F21 | full (`sideboard-2-door-legs` + Grooved) |
| SB3 | 046-besta-...-lappviken-stubbarp-whit.jpg | 2 slab doors on legs | full (A2) | - | full |
| SB4 | 063-besta-...-lappviken-stubbarp-white.jpg | Same, white | full | - | full |
| SB5 | 080-besta-...-black-brown.jpg | Same, black-brown | full | - | full |
| SB6 | 097-besta-...-hedeviken-stubbarp-oak-veneer.jpg | Herringbone veneer doors | close | P16 | close |
| SB7 | 112-besta-...-brown-walnut-effe.jpg | Walnut-effect doors on legs | full | - | full |
| SB8 | 128-besta-...-hanviken-stubbarp-black-brown.jpg | Shaker doors on legs | full | - | full |
| SB9 | 142-skruvby-sideboard-black-blue.jpg | Grooved doors, drawer over open shelves, oak top | partial | F21, F19 | full (`sideboard-grooved-open`; set the top material per panel) |
| SB10 | 158-skruvby-sideboard-white.jpg | Same, white | partial | F21 | full |
| SB11 | 175-vihals-sideboard-white.jpg | 2 drawers over 4 doors, plinth | full | - | full (`sideboard-4-door-2-drawer`) |
| SB12 | 191-besta-...-with-drawers-...jpg | Door, drawers, door on legs | full | - | full (`sideboard-doors-drawers`) |
| SC1 | 017-brimnes-cabinet-with-doors-white.jpg | 2 two-panel doors, bar handles | full | - | full (`cupboard-2-door`) |
| SC2 | 035-brimnes-cabinet-with-doors-black.jpg | Same, black | full | - | full |
| SC3 | 052-havsta-storage-combination-w-glass-doors-white.jpg | Glazed 2 × 2 hutch over shaker doors, base plinth | partial | F22, P15 | close (`cupboard-glass-hutch`; P15) |
| SC4 | 069-havsta-...-gray-beige.jpg | Same | partial | F22, P15 | close |
| SC5 | 086-havsta-...-black.jpg | Same | partial | F22, P15 | close |
| SC6 | 103-lommarp-cabinet-with-glass-doors-dark-blue-green.jpg | Glazed hutch, arched panels, cornice, shaped legs | partial | F22, P9, P15 | close |
| SC7 | 118-havsta-cabinet-with-base-white.jpg | Shaker doors, flush base, overhanging top, knobs | close | F19 | full (`cupboard-with-base`) |
| SC8 | 133-havsta-cabinet-with-base-black.jpg | Same | close | F19 | full |
| SC9 | 148-havsta-cabinet-with-base-gray-beige.jpg | Same | close | F19 | full |
| SC10 | 164-havsta-storage-combination-with-doors-gray-beige.jpg | Tall: 2 doors over 2 doors on a base | close | P15 | close (one depth) |
| SC11 | 181-havsta-...-with-doors-white.jpg | Same | close | P15 | close |
| SC12 | 196-havsta-...-with-doors-black.jpg | Same | close | P15 | close |

### B7 pass log

- Pass 1 (2026-12-20): 24 images analysed.
  - Engine: `doorType: 'grooved'`, compartment `faceColumns`, glazing bars on glass-wood doors. Face panels now apply only to spans in the compartment's own door style, so a shaker base under a glazed hutch stays plain.
  - 3D: V-grooves, shaker mullions, glazing bars.
  - Form: "Grooved (fluted)" door style, "Panels across", and "Panes per door" for glazed doors.
  - Templates: `sideboard-2-door-legs`, `sideboard-grooved-open`, `sideboard-4-door-2-drawer`, `sideboard-doors-drawers`, `cupboard-2-door`, `cupboard-with-base`, `cupboard-glass-hutch`.
  - Re-test: `tests/unit/reference-batch7.test.mjs` 4/4; full suite 232/232; lint passes. Browser: the hutch shows a 2 × 2 glazing-bar grid over plain shaker doors; the grooved sideboard shows fluted doors beside a drawer and open shelves.
  - Fit: 15 of 24 full, 9 close (P15 stepped stack, P16 veneer, SB1 leg frame, SC6 cornice).

## B8 - per image

TC = `Referances/Cabinets/TV consoles`, TW = `Referances/Cabinets/TV wall units`.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| TC1 | 009-kallax-tv-unit-black-brown.jpg | Open: 2 wide bays over 4 cubbies | close (manual nesting) | - | full (`tv-cube-staggered`) |
| TC2 | 027-kallax-tv-unit-white-stained-oak-effect.jpg | Same | close | - | full |
| TC3 | 044-kallax-tv-unit-white.jpg | Same | close | - | full |
| TC4 | 061-brimnes-tv-unit-white.jpg | Open shelves over 3 frosted drop-down flaps | partial | F23, F24 | close (frosted glass flaps: set glass-alu per bay) |
| TC5 | 078-brimnes-tv-unit-black.jpg | Same, black | partial | F23, F24 | close |
| TC6 | 095-besta-tv-bench-with-doors-...walnut-effect.jpg | Wall-hung bench, 3 drop-down doors | partial | F23, F24 | full (`tv-bench-drop-doors`) |
| TC7 | 110-besta-tv-unit-with-doors-white-stained-oak-effect.jpg | Same | partial | F23 | full |
| TC8 | 126-besta-tv-unit-with-doors-black-brown.jpg | Same | partial | F23 | full |
| TC9 | 140-besta-tv-unit-with-doors-white.jpg | Same | partial | F23 | full |
| TC10 | 173-besta-tv-bench-with-doors-white-lappviken-brown-walnut-effect.jpg | Same, two-tone | partial | F23 | full (per-panel material) |
| TC11 | 189-besta-tv-bench-with-doors-white-bjoerkoeviken-oak-veneer.jpg | Same, grooved fronts | partial | F23, F21 | full (Grooved door style) |
| TW1 | 010-skruvby-tv-storage-combination-white.jpg | Low open bench beside a tall bookcase | partial | P17 | close (two cabinets) |
| TW2 | 028-skruvby-tv-storage-combination-black-blue.jpg | Same | partial | P17 | close |
| TW3 | 045-kallax-tv-storage-combination-white-stained-oak-effect.jpg | Open bays over cubbies with doors and drawers | close | - | full (`tv-cube-storage`) |
| TW4 | 062-kallax-tv-storage-combination-black-brown.jpg | Same | close | - | full |
| TW5 | 079-kallax-tv-storage-combination-white.jpg | Same | close | - | full |
| TW6 | 096-hauga-tv-storage-combination-white.jpg | Bench with drawers between two hutch towers | partial | P17, P15 | close (bench: `tv-bench-open-drawers`; towers: `cupboard-glass-hutch`) |
| TW7 | 111-hauga-tv-storage-combination-gray.jpg | Same | partial | P17, P15 | close |
| TW8 | 127-havsta-tv-storage-combination-glass-doors-black.jpg | Glazed bench between glazed hutch towers | partial | P17, P15 | close (`tv-bench-glass-doors` + `cupboard-glass-hutch`) |
| TW9 | 141-havsta-...-gray-beige.jpg | Same | partial | P17, P15 | close |
| TW10 | 157-havsta-...-white.jpg | Same | partial | P17, P15 | close |
| TW11 | 174-besta-tv-storage-combination-glass-doors-white-...jpg | Wall of units: towers, bridge, bench | partial | P17 | close (separate cabinets) |
| TW12 | 190-besta-...-white-stained-oak-effect...jpg | Same | partial | P17 | close |

### B8 pass log

- Pass 1 (2026-12-20): 23 images analysed.
  - Engine: `doorKind: 'drop-down'` (bottom-hinged flap with stays) and compartment `cableOutlet` (back-panel hole plus grommet).
  - 3D: flaps open down to horizontal with hinges on the bottom edge; grommets on the back panel.
  - Form: "Drop-down flap (1 door)" door kind and a "Cable outlet in the back" toggle per compartment.
  - Templates: `tv-cube-staggered`, `tv-bench-drop-doors`, `tv-bench-open-drawers`, `tv-cube-storage`, `tv-bench-glass-doors`.
  - Re-test: `tests/unit/reference-batch8.test.mjs` 3/3; full suite 235/235; lint passes. Browser: the wall-hung bench shows 3 flaps that open down to horizontal and 3 cable grommets.
  - Fit after recounting the rows in B11 was 12 of 23 full and 11 close. Most of the close ones are wall compositions (P17), which need several cabinets placed together.

## B9 - per image

OC = `Referances/Cabinets/Office cabinets`, SH = `Referances/Cabinets/Shoe cabinets`. The template picker gains a Hallway room for shoe cabinets.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| OC1 | 015-alex-drawer-unit-white.jpg | Narrow pedestal, 5 drawers, cut-out pulls | close | P18 | close (`pedestal-5-drawer`, grip profile) |
| OC2 | 033-alex-drawer-unit-black-brown.jpg | Same | close | P18 | close |
| OC3 | 050-alex-drawer-unit-dark-gray.jpg | Same | close | P18 | close |
| OC4 | 067-alex-drawer-unit-drop-file-storage-white.jpg | Small drawers over a file drawer | partial | F26, P18 | close (`pedestal-file-drawer`) |
| OC5 | 084-alex-drawer-unit-drop-file-storage-black-brown.jpg | Same | partial | F26, P18 | close |
| OC6 | 101-alex-drawer-unit-on-casters-white.jpg | Wide unit, 6 drawers, castors | partial | F25, P18 | close (`drawer-unit-castors`, 5 drawers: 6 would fall under the 50 mm box-side minimum at 660 mm) |
| OC7 | 116-alex-drawer-unit-on-casters-dark-gray.jpg | Same | partial | F25 | close |
| OC8 | 131-alex-drawer-unit-on-casters-black-brown.jpg | Same | partial | F25 | close |
| OC9 | 146-friidrott-drawer-unit-on-casters-white.jpg | 4 drawers on castors | partial | F25, P18 | close (castor unit at 4 drawers) |
| OC10 | 162-helmer-drawer-unit-on-caster-black.jpg | Metal, 6 drawers, label-holder pulls, castors | partial | F25, P19 | close (board carcass) |
| OC11 | 179-helmer-drawer-unit-on-caster-white.jpg | Same | partial | F25, P19 | close |
| OC12 | 194-helmer-drawer-unit-on-caster-red.jpg | Same | partial | F25, P19 | close |
| SH1 | 014-trones-shoe-storage-cabinet-white.jpg | 2 moulded tilt-out bins | partial | F27 | close (`shoe-cabinet-2-bins`; moulded plastic face) |
| SH2 | 032-staell-shoe-cabinet-with-4-compartments-white.jpg | 2 × 2 tilt-out bins on legs | partial | F27, P18 | full (`shoe-cabinet-4-bins-legs`) |
| SH3 | 049-brusali-shoe-cabinet-with-3-compartments-white.jpg | Open top over 3 shaker bins | partial | F27 | full (`shoe-cabinet-3-bins-open`) |
| SH4 | 066-brusali-shoe-cabinet-with-3-compartments-brown.jpg | Same | partial | F27 | full |
| SH5 | 083-gullaberg-shoe-cabinet-with-2-compartments-gray.jpg | 2 small drawers over 2 bins, tapered legs | partial | F27, P11 | close (`shoe-cabinet-drawer-bins-legs`: one full-width drawer) |
| SH6 | 100-gullaberg-shoe-cabinet-with-2-compartments-white.jpg | Same | partial | F27, P11 | close |
| SH7 | 115-bissa-shoe-cabinet-with-2-compartments-white.jpg | 2 tilt-out bins, push | partial | F27 | full (`shoe-cabinet-2-bins`) |
| SH8 | 130-staell-shoe-cabinet-with-4-compartments-oak-veneer.jpg | 2 × 2 bins on legs, oak | partial | F27 | full |
| SH9 | 145-gullaberg-shoe-cabinet-with-4-compartments-white.jpg | 2 × 2 bins with knobs on legs | partial | F27 | full (4-bin template, knobs) |
| SH10 | 161-gullaberg-shoe-cabinet-with-4-compartments-gray.jpg | Same | partial | F27 | full |
| SH11 | 178-bissa-shoe-cabinet-with-3-compartments-white.jpg | 3 tilt-out bins, tall and narrow | partial | F27 | full (2-bin template plus a third span) |
| SH12 | 193-trones-shoe-storage-cabinet-black.jpg | Same as SH1, black | partial | F27 | close |

### B9 pass log

- Pass 1 (2026-12-20): 24 images analysed.
  - Engine: castor leg style, suspension-file drawers, `doorKind: 'tilt-out'`.
  - 3D: castors drawn as plate, fork and wheel; bins tilt out about 35°.
  - Form: "Castors" leg style, a "Suspension files" toggle per drawer, a "Tilt-out shoe bin (1 door)" door kind, and a Hallway room in the template picker.
  - Templates: `pedestal-5-drawer`, `pedestal-file-drawer`, `drawer-unit-castors`, `shoe-cabinet-2-bins`, `shoe-cabinet-3-bins-open`, `shoe-cabinet-4-bins-legs`, `shoe-cabinet-drawer-bins-legs`.
  - Fixed while re-testing: the tilt-out height check broke the hinge `else` branch (caught by the lift-up regression test); the drawer `files` flag was dropped by the round-trip normaliser.
  - Re-test: `tests/unit/reference-batch9.test.mjs` 4/4; full suite 239/239; lint passes. Browser: the castor unit shows 4 castors under a raised carcass; the 4-bin shoe cabinet tilts its bins out on timber legs.
  - Fit: 8 of 24 full, 16 close. Most close ones lack cut-out pulls (P18) or a metal carcass (P19).

## B10 - per image

D = `Referances/Cabinets/Our 3D Designs/Dinner wagons and display cabinets`, files 1-20 in name order. These are room renders; the row describes the cabinet work in each.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| D1 | Aftab Nagar - 001.png | Tall slab-door wall with a lit open niche column beside a fridge | close | F28 | close (P17: tall units and niche as separate cabinets) |
| D2 | Aftab Nagar - 002.png | Dining wall: counter, lit shelves, gloss uppers | close | F28, P15 | close |
| D3 | Agargaon - 002.png | Bedroom study wall: lit open shelves, desk, drawer column | close | F28, P17 | close |
| D4 | Agargaon - 010.png | Lit glass-shelf display over a low credenza | partial | F28 | close (`crockery-wall-recess` without the recess) |
| D5 | Apartment interior - August 2025 - 011.jpg | Counter, lit recess, dark-framed glass uppers; glass tower; curved open end | partial | F28, P15, P20, P21 | close (`crockery-wall-recess` + `display-tower-glass`) |
| D6 | Apartment interior - August 2025 - 018.jpg | Counter, lit recess with appliances, glass uppers with bars, open end | partial | F28, P15, P20 | close |
| D7 | Apartment interior - August 2025 - 020.jpg | Same wall from the side, beside a vanity | partial | F28, P15 | close |
| D8 | Apartment interior - November 2025 - 004.jpg | Twin open-shelf towers over door bases either side of a window | close | - | full (`bookcase` variants on a door base) |
| D9 | Apartment interior - November 2025 - 006.jpg | Long counter with drawers, lit recess, glass uppers with bars | partial | F28, P15, P21 | close |
| D10 | Ashulia - Shapla Housing - 011.jpg | Dining wall: lit glass niche, slab uppers, open shelves | partial | F28 | close |
| D11 | Ashulia - Shapla Housing - 012.jpg | Kitchen bar counter (out of scope: room fit-out) | - | - | n/a |
| D12 | Bashundhara - 016 - Dining & Living.jpg | Counter with grooved splash, lit recess, dark-framed glass uppers | partial | F28, F21, P15 | close |
| D13 | Bashundhara - 020 - Dining & Living.jpg | Open curved-end shelves and a counter | partial | P20 | partial |
| D14 | Bashundhara - K Block - 012.png | Lit open niche tower and a coloured upper run | close | F28 | close |
| D15 | DOHS - 002.jpg | Open metal-and-timber shelving, glass tower, curved open end | partial | P20, P19 | partial |
| D16 | DOHS - 005.jpg | Wall panelling with a small console (out of scope) | - | - | n/a |
| D17 | DOHS - 030.jpg | Counter, lit recess with microwave, dark-framed glass uppers, tall glass tower, curved open end | partial | F28, P15, P20, P21 | close (`crockery-wall-recess` + `display-tower-glass`) |
| D18 | DOHS - 041.jpg | Counter, lit recess, glass uppers, slab tall unit, glass tower | partial | F28, P15 | close |
| D19 | DOHS - 045.jpg | Open utility shelves over a wash basin (out of scope) | - | - | n/a |
| D20 | DOHS - 049.jpg | Lit open shelves over a low counter with glass doors, tall glass tower | partial | F28, P15 | close |

### B10 pass log

- Pass 1 (2026-12-20): 20 renders analysed (17 in scope).
  - Engine: section `lit` (LED strip in a profile), one driver per cabinet, wiring note.
  - 3D and export: glowing strips with a soft downlight; the export keeps the strip mesh and drops the light.
  - Form: an "LED strip light" toggle per section.
  - Templates: `crockery-wall-recess` (drawers and doors under a counter, a lit open recess, lit aluminium-framed glass uppers; bays about 600 mm so shelves and leaves stay in span) and `display-tower-glass`.
  - Re-test: `tests/unit/reference-batch10.test.mjs` 2/2; full suite 241/241; lint passes. Browser: the crockery wall shows 6 lit strips (recess and upper in each bay) over solid base doors and drawers.
  - Fit: 1 of 17 full, 14 close, 2 partial. The close ones mostly need a deeper base with shallower uppers (P15), curved open ends (P20) and stone tops (P21). P15 is now the most frequent gap across batches.

## B11 - per image

D21-D37 finish `Our 3D Designs/Dinner wagons and display cabinets` in filename order. The comparison covers cabinetry only. Each row maps to a set of individual modules in [reference-batch11.test.mjs](../../tests/unit/reference-batch11.test.mjs). The room layouts have no supplied measurements.

| Ref | File | Design | Fit before | Gaps | Fit after pass 1 |
| --- | --- | --- | --- | --- | --- |
| D21 | DOHS - 051.jpg | Left display pair, overhead doors, drawer bank and narrow glazed tower | close | F30, P15, P17, P21 | close (recess wall plus tower, uniform depth) |
| D22 | DOHS - 072.jpg | Four tall dark-framed glazed doors with light at each shelf | partial | F29, F32 | full (`display-wall-glass`, board shelves) |
| D23 | Lakshmipur - 001 - Dining Room.jpg | Four decorative glass fronts, loft cupboards, centre drawers and mirrored splash | partial | F30, P15, P21, P22 | close (`crockery-wall-loft` with two centre leaves, plain glass) |
| D24 | Lakshmipur - 004 - Dining Room.jpg | Matching dining wall and a second counter flanked by glass cases | partial | F30, P15, P17, P22 | close (loft and separate display towers) |
| D25 | Lakshmipur - 022 - Kitchen.jpg | Open pantry with wire racks, overhead cupboards and glazed spice cabinet | partial | P5, P15, P23 | partial (pantry and wall units, no moving racks) |
| D26 | Lakshmipur - 050.jpg | Glazed niche with solid uppers, lit side shelves and microwave counter | close | F29, P15, P17, P21 | close (recess and open shelf modules) |
| D27 | Lakshmipur - 102.jpg | D25 closed, flush pantry door, solid overhead and paired dark glass doors | close | F30, P15, P17 | close (separate pantry, wall and base units) |
| D28 | Lakshmipur - 108.jpg | Dark glazed band below solid cupboards, centre drawers and diamond mirror | partial | F30, P15, P21, P22 | close (loft with four glazed leaves) |
| D29 | Lakshmipur - 111.jpg | Wash counter between slim towers on solid bases beside the dining wall | partial | F30, F31, P17, P21, P22 | close (two tower variants and a sink base) |
| D30 | Lakshmipur - 113.jpg | Front of D29, lit glass shelves and a stone surround | partial | F31, P17, P21, P22 | close (tower doors split over solid bases) |
| D31 | Lakshmipur - 117.jpg | Four framed glass doors, clear glass, white loft and central drawers | partial | F30, P15, P21, P22 | close (loft with four glazed leaves) |
| D32 | Lakshmipur - 126.jpg | D31 with a darker glass finish | partial | F30, P15, P22 | close (glass tint and mirror remain unmatched) |
| D33 | Lakshmipur - View 8769.jpg | Decorative glazing on the right with the wash counter opposite | partial | F30, P15, P17, P22 | close (loft plus separate wash modules) |
| D34 | Pabna - Duplex - 007.jpg | Tall glazed cabinet beside a lit counter and glass wall units under the landing | close | F29, P15, P17, P21 | close (glass tower and recess wall) |
| D35 | Savar Parlour - 004.png | Lit product shelves above drawers and arched display bays | partial | F29, P17, P24 | partial (straight shelves match, arches missing) |
| D36 | Savar Parlour - 005.png | Alternate angle of the illuminated retail display | partial | F29, P17, P24 | partial (same arch limitation) |
| D37 | Sreenagar - 007.png | Two illuminated open columns beside a central niche above a wide drawer bank | partial | F29, P17 | close (`display-niche-drawers` as separate modules) |

### B11 pass log

- Audit on 2026-12-20. Verified all 200 numbered web rows against the web manifest, checked the 255 studio file hashes against the studio manifest and matched D1-D20 in name order. Reviewed the two sheets of 37 dining renders. The incoming tree passed 241 unit tests, type checking and the docs check. A recount corrected B8 from 13 full and 10 close to 12 full and 11 close. The picker has no thumbnails yet. The earlier B1-B9 visual ratings were not independently re-created.
- Pass 1 added the three templates, the section door and shelf controls, and independent fixed-shelf lighting. Saves keep optional flags only. Existing lit designs get the corrected diffuser placement. No engine version, sheet output, glass boring or room footprint changes.
- Pass 2 checked every module recipe, all 60 default layouts and 480 combinations at the size limits. No blocking errors or sheet/glass clashes at those sizes. The limits check samples corners of the allowed ranges and does not prove every intermediate size.
- Seven B11 unit cases and 248 total unit tests passed. Chrome verified a guest draft with one grooved span, two glass doors and nine strips, including a save, reload and GLB and DAE inspection. All six browser cases in the [dining](../../tests/e2e/reference-dining.spec.ts) and [compartment](../../tests/e2e/cabinet-compartments.spec.ts) suites passed after updating obsolete selectors and fixing F34. The production build passed. The production server used 127.0.0.1 port 3101 after repeated development-server reloads on port 3100.
- Fit after review was 1 full, 13 close and 3 partial. P15 and P17 still limit built-ins. [Stepped-depth plan](plan-stepped-depth.md) awaits owner approval. Next is B12 with all 23 dressing and vanity renders.

## B12–B22 validation

- The reference tests build 218 studio entries and revisit 34 applicable dining views. The remaining three dining views were classified as room fit-out in the original pass. All 72 presets build at their default sizes and the 576 combinations of dimension limits. Tests check cabinet panels and glass for overlaps. Custom-shaped supplier parts need separate workshop review.
- The D23 test checks the three lower bays, four glazed uppers, four drawer faces, wall rail, clear recess and combined driver. The new preset tests also check local project snapshots, nesting, preview dimensions and both image files for each preset.
- The [sample dining wall](dining-wall.png) is a 2400 × 1800 PNG downloaded from an edited guest draft with a 310 mm upper run, 850 mm base height, 500 mm gap and 305 mm curved end. The PNG uses a fixed studio angle. GLB and DAE carry the model and emissive strips.
- Verification on 2026-12-21 passed 267 unit tests, eight Chrome cases, production build, type checking, application and test lint, and the documentation check. Repository-wide lint reports two pre-existing unused variables under `exports/shahnaz-samad/scripts`. The installed Next.js CLI displayed an upgrade advisory during the build. No dependency changes were made.
- The checks use a local production build and Chrome on port 3101. They cover browser storage and the local project contract. Live account storage, supplier quotes and workshop sign-off remain unverified.

## B10 and B11 follow-up

The original pass ratings above remain a record of the original tests. The new tests revisit every dining view below with the same cabinet recipe vocabulary used for B12–B22. D11, D16 and D19 remain outside the cabinetry comparison.

| Views | Recipe | Reassessment |
| --- | --- | --- |
| D1, D14, D25, D27 | kitchen-pantry-wall | The tower joins the counter. D25 still needs pull-outs and D27 needs a closed pantry front. |
| D2, D10 | kitchen-stepped | One clear worktop with independent cupboard depth. Light spacing and shelf layout vary. |
| D3 | study-bridge | Overhead, desk and book tower fit together. The drawer pedestal remains separate. |
| D4, D9, D12, D23, D28, D31, D32 | dining-stepped | Clear recess with four glazing positions on three base bays. D23 retains four drawers and loft doors. Tint, diamond mirrors and decorative glass remain approximate. |
| D5, D6, D7, D13, D15, D17 | dining-curved | Seven rounded shelf pieces and a separate glass tower. D15 still lacks an exposed metal frame. Appliances are separate. |
| D8 | cupboard-with-base | Reuse two units on opposite sides of the window. |
| D18, D20, D21, D26, D34 | dining-stepped:tower | Attached side case beside the upper and lower runs. Different door splits and the landing slope remain unresolved. |
| D22 | display-wall-glass | Retains the four illuminated doors and 20 strips in the original test. |
| D24, D29, D30, D33 | wash-display-wall | Both towers and a mirror fit on one wall. The basin and any opposite dining run still require separate modules. |
| D35, D36 | arched-shop | Both arch surrounds and lit shelving render and export. The retail drawer layout remains approximate. |
| D37 | tv-bridge:open | Twin storage sides and centre recess. A custom drawer bank is still needed. |

## Studio review method

S001–S218 follow folder and filename order after excluding the 37 dining views. Each row records the principal visible cabinet, a reproducible module recipe and the remaining mismatch. Each recipe starts at the template dimensions. A suffix selects a glass band, mixed outer doors, open uppers or a side tower. The tests in [reference-studio.test.mjs](../../tests/unit/reference-studio.test.mjs) read these rows, build every module and check geometry and saved inputs. Repeated views share recipes.

Fit compares the visible cabinet structure before and after the wall features. These are visual estimates. The images supply no measured dimensions. A close fit can still require changes to door counts, colours or shelf positions. A partial fit omits a component or joint. The study covers a representative straight run where a picture shows several walls. It does not certify an entire room or a cutting plan.

## B12 - Dressing and vanity units (S001–S023)

The floating base frees space for a stool. Rectangular mirror linings work for dressing alcoves. Round mirrors and sanitary cut-outs remain separate.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S001 | Aftab Nagar - 005.png | Desk beside door with two floating shelves | partial | study-bridge | close | independent ledges |
| S002 | Agargaon - 007.png | Slim floating vanity and backlit mirror | partial | dressing-mirror-wall | close | perimeter light |
| S003 | Apartment interior - August 2025 - 008.jpg | Inset mirror and stool in tall bank | partial | dressing-mirror-wall | partial | full-height doors |
| S004 | Apartment interior - August 2025 - 014.jpg | Charcoal basin drawers and oval halo | close | vanity-wall-2-drawer | close | oval mirror |
| S005 | Apartment interior - August 2025 - 019.jpg | White basin base against fridge screen | partial | wash-display-wall | partial | sanitaryware |
| S006 | Apartment interior - August 2025 - 027.jpg | Compact desk below lit cubbies | partial | study-bridge | close | cubby grid |
| S007 | Ashulia - Shapla Housing - 006.jpg | Wide wash wall with rounded mirror and shelf end | partial | wash-display-wall | partial | rounded basin detail |
| S008 | Bashundhara - 010 - Dining & Living.jpg | Dark wall drawers below oval glass | close | vanity-wall-2-drawer | close | fluted lining |
| S009 | Bashundhara - Home office - 003.jpg | Desk pedestal with wide drawer open | partial | study-unit | partial | side pedestal position |
| S010 | Bashundhara - Home office - 006.jpg | Opposite drawer extended at worktop | partial | study-unit | partial | drawer sequence |
| S011 | Bashundhara - Home office - 008.jpg | Pull-out storage at both ends | partial | study-unit | partial | twin drawer banks |
| S012 | Bedroom - Teal headboard - 003.jpg | Full mirror and curved product shelves | partial | dressing-mirror-wall | partial | shaped side panel |
| S013 | Bedroom - Teal headboard - 004.jpg | Low mirror plinth and side shelves | partial | dressing-mirror-wall | partial | full-height mirror |
| S014 | Chittagong - 017.png | Floating drawers below circular mirror | partial | dressing-mirror-wall | close | circle and cove |
| S015 | DOHS - 069.jpg | Paired rounded wall niches at seating | partial | entry-arch | partial | recessed masonry |
| S016 | Hallway - March 2025 - 002.jpg | Laundry counter with side drawers | partial | vanity-legs-2-drawer | partial | washer bay |
| S017 | Lakshmipur - 015 - Daughters Room.jpg | Blush dressing desk below central mirror | partial | dressing-mirror-wall | partial | adjacent wardrobe |
| S018 | Lakshmipur - 031 - Living Room.jpg | Low white wash counter below wide mirror | partial | wash-display-wall | partial | basin fittings |
| S019 | Lakshmipur - 059.jpg | Narrow basin in fluted niche | close | vanity-wall-2-drawer | close | round hanging mirror |
| S020 | Lakshmipur - 080.jpg | Slab storage and long mirror by tall doors | partial | wash-display-wall | partial | basin and tall doors |
| S021 | Lakshmipur - 085.jpg | Makeup drawer and illuminated corner shelves | partial | dressing-mirror-wall | partial | wraparound corner |
| S022 | Lakshmipur - 121.jpg | Capsule mirror beside lit shelves | partial | dressing-mirror-wall | close | curved rim |
| S023 | Sreenagar - 006.png | Lit bathroom recess with floating cabinet | partial | vanity-wall-2-drawer | partial | shower partition |

## B13 - Hallway and utility storage (S024–S031)

The wash-wall arrangement fits the paired showcases. Laundry fittings and special vented fronts still need separate design.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S024 | DOHS - 031.jpg | Washer opening beside thin display spine | partial | tall-appliance-housing | partial | utility plumbing |
| S025 | DOHS - 038.jpg | Laundry bank with lit niches | partial | tall-appliance-housing | partial | continuous vertical strip |
| S026 | DOHS - 046.jpg | Open shelves and white base | close | display-niche-drawers | close | asymmetric niches |
| S027 | Hallway - March 2025 - 001.jpg | Three glazed cupboards over microwave ledge | partial | dining-stepped | partial | vented lower doors |
| S028 | Hallway - March 2025 - 003.jpg | Hall credenza with curved cutouts | close | sideboard-4-door-2-drawer | close | custom door insets |
| S029 | Lakshmipur - 043 - Washing Zone.jpg | Laundry alcove with fridge and washer | partial | tall-fridge-housing | partial | joined services |
| S030 | Lakshmipur - 053.jpg | Fridge framed by shelves and overhead | partial | tall-fridge-housing | partial | stone screen |
| S031 | Lakshmipur - 114.jpg | Mirror between illuminated cases | partial | wash-display-wall | partial | round mirror and sink |

## B14 - Kitchen cabinets (S032–S052)

The same shallow upper supports a dark glazed band or a mixed arrangement. A return still needs its own run.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S032 | Amena Kitchen - 001.png | Pink U kitchen with lit glass band | partial | kitchen-stepped:glass | close | [K1](kitchen-review.html#S032) U with two returns and glazed middle row. Match window width and door rhythm. |
| S033 | Amena Kitchen - 002.png | Front hob run with lit vitrines | partial | kitchen-stepped:glass | close | extractor |
| S034 | Amena Kitchen - 003.png | Short return and dark pantry | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S034) Both returns and a pantry fit. The glazed band still stops before the turn. |
| S035 | Amena Kitchen - 004.png | Window end of blush kitchen | partial | kitchen-stepped:glass | close | interrupted uppers |
| S036 | Apartment interior - November 2025 - 007.jpg | White cook wall with glazed niches | partial | kitchen-stepped:mixed | partial | [K1](kitchen-review.html#S036) Joined counter and hood recess. The short glazed side niches differ. |
| S037 | Apartment interior - November 2025 - 008.jpg | White sink run by glazed partition | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S037) Sink and two wall runs fit. Partition and plumbing still need layout work. |
| S038 | Basabo - 005.jpg | Lit black framed wall units and drawers | partial | kitchen-stepped:glass | close | hood gap |
| S039 | Basabo - 006.jpg | Corner of black framed upper run | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S039) Short return modeled. Continuous framed window bridge missing. |
| S040 | Bashundhara - 042.jpg | White and mauve loft above glazed spice cases | partial | kitchen-stepped:mixed | close | hood recess |
| S041 | Bashundhara - 043.jpg | Dark framed cupboards flanking hood | partial | kitchen-stepped:mixed | close | [K1](kitchen-review.html#S041) L top, hood gap, drawer bank and window break. Adjust the glazed bay widths. |
| S042 | Bashundhara - 044.jpg | Mauve window wall with drawer return | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S042) Window cutaway and drawer return fit. The concealed side and lintel still differ. |
| S043 | BTI Azampur - 001.jpg | Taupe base and horizontal displays | partial | kitchen-stepped:mixed | close | hood |
| S044 | BTI Azampur - 002.jpg | Island beside oven and glass storage | partial | kitchen-pantry-wall | partial | [K1](kitchen-review.html#S044) Oven wall only. Seating island missing. |
| S045 | BTI Azampur - 005.jpg | Suspended display over island | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S045) Appliance wall only. Ceiling-hung showcase missing. |
| S046 | Chittagong - 001.png | Cream straight kitchen and laundry niche | partial | kitchen-stepped:mixed | close | [K1](kitchen-review.html#S046) Washer at the left, glazed storage and a hood opening. Adjust front sizes. |
| S047 | Chittagong - 002.png | Double fridge beside lit oven tower | partial | tall-appliance-housing | partial | [K1](kitchen-review.html#S047) Independent fridge bays and oven stack. The tall display column is missing. |
| S048 | DOHS - 024 - Kitchen.jpg | White high storage and spice ledges | partial | kitchen-stepped | close | open rail |
| S049 | DOHS - 025 - Kitchen.jpg | White sink wall and glowing toe kick | partial | kitchen-stepped | close | plinth LED |
| S050 | DOHS - 026 - Kitchen.jpg | Right-angle white kitchen with recessed shelf bands | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S050) Return and open shelves fit. Continuous plinth lighting missing. |
| S051 | DOHS - 027 - Kitchen.jpg | Fridge and low freezer under overheads | partial | tall-fridge-housing | partial | [K1](kitchen-review.html#S051) Different appliance heights fit. Side tower and freezer enclosure differ. |
| S052 | DOHS - 042.jpg | Slim pantry beside long counter | partial | kitchen-pantry-wall | close | [K1](kitchen-review.html#S052) Tall pull-out beside drawer run. Match the basket spacing and finish. |

## B15 - Kitchen cabinets (S053–S073)

The pantry tower can stand beside the counter. Window openings and slim sliding mechanisms need separate treatment.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S053 | DOHS - 044.jpg | Paired fridge under glass doors | partial | tall-fridge-housing | partial | [K1](kitchen-review.html#S053) Paired appliance spaces fit. Glazed fridge bridge missing. |
| S054 | DOHS - 053.jpg | White peninsula with end storage | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S054) Return fits. Back-to-back peninsula storage missing. |
| S055 | DOHS - 054.jpg | Straight white kitchen with lit spice slots | partial | kitchen-pantry-wall | partial | [K1](kitchen-review.html#S055) Baskets move. Open spice slots still differ. |
| S056 | Kitchen - December 2025 - 001.jpg | Light wood drawer base with spice rack | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S056) Drawer return fits. The corner shelf group is incomplete. |
| S057 | Kitchen - December 2025 - 002.jpg | Pale sink base below window | partial | kitchen-stepped | close | [K1](kitchen-review.html#S057) Washer bay and sink under an interrupted middle row. Adjust left storage width. |
| S058 | Kitchen - December 2025 - 003.jpg | Pale hob wall beside laundry counter | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S058) Laundry opening added. Open end detail missing. |
| S059 | Kitchen - December 2025 - 004.jpg | White wall units and timber overheads | partial | kitchen-stepped | close | spice cubbies |
| S060 | Kitchen - December 2025 - 005.jpg | Pink kitchen with white display | partial | kitchen-stepped:mixed | close | corner ledges |
| S061 | Kitchen - December 2025 - 006.jpg | Mauve loft with lit shelves beside vent | partial | kitchen-stepped:mixed | close | vent opening |
| S062 | Kitchen - December 2025 - 007.jpg | Mauve window elevation beside washer | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S062) Window break fits. Separate washer wall missing. |
| S063 | Kitchen - December 2025 - 008.jpg | Pink drawers with white uppers | partial | kitchen-stepped:mixed | partial | [K1](kitchen-review.html#S063) Drawers and open shelves fit. Tall spice slots missing. |
| S064 | Kitchen - December 2025 - 010.jpg | Oblique sink return in mauve and white | partial | kitchen-stepped:mixed | close | [K1](kitchen-review.html#S064) Joined pink return and sink with a loft. Adjust finishes and shelf count. |
| S065 | Kitchen - January 2026 - 002.jpg | Compact pink run with laundry counter | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S065) Washer opening fits. Perpendicular laundry counter missing. |
| S066 | Kitchen - January 2026 - 003.jpg | Pink drawers under slim black hood | partial | kitchen-stepped | close | open spice grid |
| S067 | Kitchen - January 2026 - 004.jpg | White display around hood and tall pantry | partial | kitchen-pantry-wall | close | [K1](kitchen-review.html#S067) Slim moving pantry and hood beside the sink return. Tune basket count and heights. |
| S068 | Kitchen - January 2026 - 007.jpg | White window return with refrigerator | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S068) Fridge and window fit. Narrow pantry missing. |
| S069 | Kitchen - January 2026 - 008.jpg | Glass hutch beside lit wash niche | partial | dining-stepped | partial | [K1](kitchen-review.html#S069) Glazing and microwave added. Arched mirror still missing. |
| S070 | Kitchen - January 2026 - 009.jpg | Blush pantry and white hood wall | partial | kitchen-pantry-wall | close | [K1](kitchen-review.html#S070) Tall pull-out plus glazed hood wall and return. Adjust front widths. |
| S071 | Kitchen - January 2026 - 011.jpg | Pink window cabinets with fridge enclosure | partial | kitchen-stepped | close | [K1](kitchen-review.html#S071) Window return, fridge and continuous loft. Check hinge hand and colours. |
| S072 | Kitchen - January 2026 - 012.jpg | Taupe dining wall with four glazed doors | partial | dining-stepped | partial | [K1](kitchen-review.html#S072) Glazed upper bank. Mirror and basin wall missing. |
| S073 | Kitchen - January 2026 - 013.jpg | Pink gloss uppers and open pantry | partial | kitchen-pantry-wall | close | thin spice ledges |

## B16 - Kitchen cabinets (S074–S094)

Finish swaps reuse the layout. Ceiling cupboards over windows need independent spans.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S074 | Kitchen - January 2026 - 015.jpg | Reflective pink cabinets around window | partial | kitchen-stepped | close | [K1](kitchen-review.html#S074) Fridge bay beside the window return. Match the finish and gaps. |
| S075 | Kitchen - January 2026 - 016.jpg | Mint corner run and glossy loft | partial | kitchen-stepped | close | [K1](kitchen-review.html#S075) Mint corner with an appliance space and window return. Adjust front colours. |
| S076 | Kitchen - January 2026 - 018.jpg | Mint window bank with white base fronts | partial | kitchen-stepped | close | [K1](kitchen-review.html#S076) Fridge beside the interrupted wall row. Adjust window position. |
| S077 | Kitchen - June 2025 - 001.jpg | Pink storage over fridge and doorway | partial | tall-fridge-housing | partial | [K1](kitchen-review.html#S077) Clear opening with loft. Doorway and tall surround differ. |
| S078 | Kitchen - June 2025 - 002.jpg | Pink worktop bank with tall glazed side | partial | kitchen-pantry-wall | partial | [K1](kitchen-review.html#S078) Hood opening fits. Tall glazed end case missing. |
| S079 | Kitchen - June 2025 - 003.jpg | Pink sink cabinets and window | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S079) Upper break and drawer return fit. Window wall proportions still differ. |
| S080 | Kitchen - June 2025 - 005.jpg | Alternate sink view with dark pulls | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S080) Similar to S079. Window position and pull layout still differ. |
| S081 | Kitchen - June 2025 - 007.jpg | Mint serving wall and glass tower | partial | kitchen-pantry-wall | close | open spice row |
| S082 | Kitchen - June 2025 - 008.jpg | Mint glazing by cooktop and sink return | partial | kitchen-stepped:mixed | close | hood and corner |
| S083 | Kitchen - June 2025 - 010.jpg | Taupe glass tower with open shelves | partial | kitchen-pantry-wall | close | double glazing bays |
| S084 | Kitchen - June 2025 - 011.jpg | Taupe wall units with slots by vent | partial | kitchen-stepped:mixed | close | spice row |
| S085 | Kitchen - November 2025 - 001.jpg | Grey overhead above dark fridge | partial | tall-fridge-housing | close | [K1](kitchen-review.html#S085) Blind return beside fridge. Verify the access side against the site. |
| S086 | Kitchen - November 2025 - 002.jpg | Grey low cabinets beneath two windows | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S086) Middle row stops at the window. Separate second window opening missing. |
| S087 | Kitchen - November 2025 - 006.jpg | Grey storage wrapping French door fridge | partial | tall-fridge-housing | close | [K1](kitchen-review.html#S087) Refrigerator and perpendicular return. Tune handles and finish. |
| S088 | Kitchen - November 2025 - 007.jpg | Cream cook wall through doorway | partial | kitchen-stepped | close | vent recess |
| S089 | Kitchen - November 2025 - 008.jpg | White loft and fridge beside sink | partial | tall-fridge-housing | close | [K1](kitchen-review.html#S089) Fridge and sink on adjacent runs. Check the exact window height. |
| S090 | Kitchen - September 2025 - 001.jpg | Windowed grey kitchen with black end | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S090) Cabinet return only. Partition missing. |
| S091 | Kitchen - September 2025 - 002.jpg | Grey slab loft with timber stripes | partial | kitchen-stepped:mixed | close | fine inlay |
| S092 | Kitchen - September 2025 - 003.jpg | Glazed row above microwave | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S092) Microwave fitted in a base recess. Counter shelf arrangement still differs. |
| S093 | Kitchen - September 2025 - 004.jpg | Pale corner base viewed through screen | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S093) Corner bank fits. Framed screen missing. |
| S094 | Lakshmipur - 023 - Kitchen.jpg | White hood run with exposed utensil racks | partial | kitchen-stepped | close | [K1](kitchen-review.html#S094) Narrow rack and drawer bank turn into the hood run. Verify actual rack travel. |

## B17 - Kitchen cabinets (S095–S115)

The high and low runs separate around the splash. The serving island and two-sided bars remain independent.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S095 | Lakshmipur - 024 - Kitchen.jpg | Window base with narrow racks open | partial | kitchen-stepped | close | [K1](kitchen-review.html#S095) Twin moving racks around drawers below the window. Match shelf spacing. |
| S096 | Lakshmipur - 027 - Kitchen.jpg | Grey pantry beside spice display | partial | kitchen-pantry-wall | close | display grid |
| S097 | Lakshmipur - 062.jpg | Glazed tall cabinet and lit upper pair | partial | kitchen-pantry-wall | close | spice rail |
| S098 | Lakshmipur - 103.jpg | Closed drawers under window | partial | kitchen-stepped | close | [K1](kitchen-review.html#S098) Closed drawer bank with narrow side fronts. Adjust the drawer split. |
| S099 | Lakshmipur - 104.jpg | Hood and spice ledges above slabs | partial | kitchen-stepped | close | vent recess |
| S100 | Medha Garden - 8th floor - 001.jpg | White L kitchen and dark spice cases | partial | kitchen-stepped:mixed | partial | [K1](kitchen-review.html#S100) Appliance tower and return fit. Recessed floor lighting and tower spacing still differ. |
| S101 | Medha Garden - 8th floor - 002.jpg | Lit serving ledges beside glazed partition | partial | dining-stepped:open | partial | [K1](kitchen-review.html#S101) Refrigerator opening fits. Serving ledges and partition missing. |
| S102 | Medha Garden - 8th floor - 003.jpg | Open partition showing serving zone | partial | dining-stepped:open | partial | [K1](kitchen-review.html#S102) Fridge and side display fit. Sliding screen missing. |
| S103 | Medha Garden - 8th floor - 007.jpg | Two glazed cupboards with oven and washer | partial | kitchen-stepped:mixed | close | [K1](kitchen-review.html#S103) Stack, hood, hob, sink, washer and fridge turn. Verify all model numbers. |
| S104 | Medha Garden - 8th floor - 011.jpg | Bidirectional counter and lit ledges | partial | kitchen-stepped:open | partial | [K1](kitchen-review.html#S104) Washer bay fits. Opposite counter still missing. |
| S105 | Medha Garden - 8th floor - 012.jpg | White vent band framed by open niches | partial | kitchen-stepped:open | close | hood slot |
| S106 | Medha Garden - 8th floor - 013.jpg | Glazed double display and oven | partial | kitchen-stepped:mixed | close | [K1](kitchen-review.html#S106) Appliance stack and paired glazed bays. Adjust sizes and lighting. |
| S107 | Medha Garden - 8th floor - 014.jpg | Tall spice rack and horizontal slots | partial | kitchen-pantry-wall | close | [K1](kitchen-review.html#S107) Moving spice tower and appliance stack. Check slot spacing and basket travel. |
| S108 | Medha Garden - 8th floor - View 9167.jpg | Dark glass cupboards above laundry niche | partial | dining-stepped:glass | partial | [K1](kitchen-review.html#S108) Washer and glass fit. Dividing wall missing. |
| S109 | Pabna - Duplex - 017.jpg | Pair of dark glass doors over microwave | partial | dining-stepped:glass | close | microwave clearance |
| S110 | Pabna - Duplex - 018.jpg | Mint overheads behind breakfast bar | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S110) Cook wall only. Island and stools missing. |
| S111 | Pabna - Duplex - 019.jpg | Timber oven stack beside bar return | partial | tall-appliance-housing | partial | [K1](kitchen-review.html#S111) Oven and return fit. Breakfast peninsula missing. |
| S112 | Pabna - Duplex - 020.jpg | Lit black glass and wood serving divider | partial | dining-stepped:glass | partial | [K1](kitchen-review.html#S112) Storage wall only. Two-sided divider missing. |
| S113 | Pabna - Duplex - 021.jpg | Mint loft above timber cook wall | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S113) Mint wall return only. Timber bar missing. |
| S114 | Pabna - Duplex - 022.jpg | Timber peninsula with shelf post | partial | kitchen-stepped | partial | [K1](kitchen-review.html#S114) Mint return only. Post and seating missing. |
| S115 | Sreenagar - 004.png | Dark framed illuminated corner uppers | partial | kitchen-stepped:glass | partial | [K1](kitchen-review.html#S115) Glass fronts on both walls. Illuminated glazed joint still missing. |

## B18 - Study and office storage (S116–S136)

A lifted drawer case provides knee space. A return bench or freestanding drawer pedestal still needs another component.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S116 | Agargaon - 003.png | White writing shelf and illuminated book niche | partial | study-bridge | close | flush full-height returns |
| S117 | Apartment interior - August 2025 - 010.jpg | Window desk and low right drawer unit | partial | study-bridge | close | window recess |
| S118 | Apartment interior - November 2025 - 010.jpg | Children's corner desk with open cubbies | partial | study-bridge:open | partial | corner joint |
| S119 | Ashulia - Shapla Housing - 003.png | Timber shelf wall beside bed | partial | study-bridge:open | partial | side pedestal |
| S120 | Bashundhara - K Block - 009.png | Study alcove with vertical display | partial | study-bridge | close | unequal shelf spacing |
| S121 | Bedroom - October 2025 - 002.jpg | Pink desk with staggered storage | partial | study-bridge:open | close | split shelf levels |
| S122 | Bedroom - October 2025 - 012.jpg | White display bank with wood recess | close | display-niche-drawers | close | off-centre openings |
| S123 | Chittagong - 016.png | Timber desk below white loft | partial | study-bridge | close | adjacent wardrobe |
| S124 | DOHS - 020 - Guest & Study Room.jpg | End-wall bookcase over closed base | partial | bookshelf | partial | lower doors |
| S125 | DOHS - 059.jpg | Pink desk with narrow display and tall doors | partial | study-bridge | partial | arched front decoration |
| S126 | DOHS - 060.jpg | Window workstation with upright shelf | partial | study-bridge | partial | two seats |
| S127 | DOHS - 061.jpg | Alternate view of twin workstation | partial | study-bridge | partial | shared desk width |
| S128 | Lakshmipur - 035 - Son,S Room.jpg | Bookcase beside gaming wall | partial | bookshelf | partial | illuminated trim |
| S129 | Lakshmipur - 041 - Son,S Room.jpg | Gaming desk and tall shelf column | partial | study-unit | partial | separate display |
| S130 | Lakshmipur - 061.jpg | Bedside writing niche and books | partial | study-bridge:open | partial | adjacent bed bridge |
| S131 | Lakshmipur - 097.jpg | Tall bookcase beside dark gaming panel | partial | bookshelf | partial | horizontal lighting |
| S132 | Lakshmipur - 098.jpg | Gaming desk with bookshelf opposite | partial | study-unit | partial | room-spanning arrangement |
| S133 | Uttara - Abdur Rashid Mia - 001.jpg | Window desk between display columns | partial | study-bridge | partial | window seat |
| S134 | Uttara - Abdur Rashid Mia - 002.jpg | Tall book storage with low drawers | partial | study-hutch | partial | window return |
| S135 | Uttara - Abdur Rashid Mia - 003.jpg | Book bank and staggered corner shelves | partial | study-hutch | partial | wraparound shelves |
| S136 | Uttara - Abdur Rashid Mia - 005.jpg | Timber desk returning into window bench | partial | study-bridge:open | partial | bench junction |

## B19 - TV cabinets (S137–S155)

Side towers and bridge storage fit the same design as the bench. Curved cove lighting and wall finishes remain visual gaps.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S137 | Aftab Nagar - 004.png | Pale TV recess and slim lit tower | partial | tv-bridge | close | vertical accent |
| S138 | Agargaon - 008.png | Pink fluted TV wall with left display | partial | tv-bridge | close | ribbed finish |
| S139 | Apartment interior - August 2025 - 004.jpg | TV bench returning under window | partial | tv-unit | partial | window seat |
| S140 | Apartment interior - August 2025 - 016.jpg | Long floating console with timber top | close | tv-unit | close | curved wall light |
| S141 | Apartment interior - August 2025 - 030.jpg | Lit panel above low white console | close | tv-unit | close | backlight halo |
| S142 | Ashulia - Shapla Housing - 007.jpg | Timber TV surround with lit side niches | partial | tv-bridge | close | stone return |
| S143 | Basabo - 008.jpg | Timber and pale wall with right storage | partial | tv-bridge | close | fluted screen |
| S144 | Bashundhara - 055.jpg | Compact white media niche with open shelves | partial | tv-bridge | partial | flush surrounds |
| S145 | Bashundhara - K Block - 003.png | Low illuminated bench at window | close | tv-unit | close | window alignment |
| S146 | Bashundhara - K Block - 010.png | Dark timber display wall and white front | close | tv-unit | close | vertical lighting |
| S147 | Bashundhara - K Block - 011.png | Floating bench with single display strip | partial | tv-bridge | close | asymmetrical trim |
| S148 | BTI Azampur - 007.jpg | Stone wall with low floating ledge | close | tv-unit | close | feature cladding |
| S149 | Chittagong - 007.png | White media bank between lit wood displays | partial | tv-bridge | close | adjacent dining unit |
| S150 | DOHS - 008 - Bedroom 1 , 2.jpg | Bench beside window seat | partial | tv-unit | partial | window-side bookcases |
| S151 | DOHS - 013 - Bedroom 1 , 2.jpg | Shallow low shelf and drawer under TV | close | tv-unit | close | fluted screen |
| S152 | DOHS - 029.jpg | White centre panel and three lower drawers | close | tv-unit | close | side sconces |
| S153 | DOHS - 035.jpg | White drawers on lit wood slab | close | tv-unit | close | curved wall light |
| S154 | DOHS - 070.jpg | Compact bench beside tall narrow shelves | close | tv-unit | close | curved wall niche |
| S155 | Lakshmipur - 007 - Master Bedroom.jpg | TV bench below loft next to wardrobe | partial | tv-bridge | partial | arched wardrobe doors |

## B20 - TV cabinets (S156–S173)

Keep simple benches as independent products where there are no overheads. A mixed media and wardrobe bank still needs extra units.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S156 | Lakshmipur - 029 - Living Room.jpg | Asymmetric overhead and floating slab drawers | partial | tv-bridge | close | underbench light |
| S157 | Lakshmipur - 030 - Living Room.jpg | Same white wall beside bookcase | partial | tv-bridge | partial | bookcase junction |
| S158 | Lakshmipur - 032 - Living Room.jpg | Close view of timber upper and pale console | partial | tv-bridge | close | mixed finish split |
| S159 | Lakshmipur - 049.jpg | Bedside monitor and attached study shelves | partial | study-bridge:open | partial | bed recess |
| S160 | Lakshmipur - 058.jpg | Tall bookshelf and white floating media bench | partial | tv-bridge | close | offset shelves |
| S161 | Lakshmipur - 066.jpg | Overhead display cubes and TV drawers | partial | tv-bridge | partial | wardrobe junction |
| S162 | Lakshmipur - 069.jpg | Alternate view with tall flush doors | partial | tv-bridge | partial | vanity return |
| S163 | Lakshmipur - 076.jpg | Side view of console by book bank | partial | tv-bridge | close | book bank width |
| S164 | Lakshmipur - 078.jpg | White unit beside glazed partition | partial | tv-bridge | close | wall returns |
| S165 | Lakshmipur - 079.jpg | Low console beside mirror-backed sideboard | partial | tv-bridge | partial | adjacent counter |
| S166 | Lakshmipur - 083.jpg | Three drawers beside full-height books | partial | tv-bridge | close | separate bookcase |
| S167 | Lakshmipur - 092.jpg | Media drawers beside open hanging bay | partial | tv-unit | partial | adjacent wardrobe |
| S168 | Lakshmipur - 093.jpg | Same console beside open shelf bay | partial | tv-unit | partial | folding door detail |
| S169 | Lakshmipur - 115.jpg | TV alcove within tall wardrobe | partial | tv-bridge | partial | decorative fronts |
| S170 | Lakshmipur - 118.jpg | Stone background and offset low storage | close | tv-unit | close | asymmetric panelling |
| S171 | Lakshmipur - 122.jpg | Dark media cubby beside slab drawers | close | tv-bench-open-drawers | close | stone cladding |
| S172 | Sreenagar - 008.png | Media bench and lit upright displays | partial | tv-bridge | close | arched recess |
| S173 | Teknaf - 002.jpg | Low white console framed by vertical panels | close | tv-unit | close | stone surround |

## B21 - Wardrobes (S174–S195)

Glazed hanging bays and solid wings can share a crown. Door inlays and an offset dressing niche remain approximate.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S174 | Aftab Nagar - 007.png | Pink tall doors and recessed vanity | partial | wardrobe-3-door | partial | arched makeup niche |
| S175 | Agargaon - 005.png | Cream panelled bank beside study | close | wardrobe-2-door-panelled | close | inset trim |
| S176 | Agargaon - 012.png | Flush pink floor-to-ceiling storage | close | wardrobe-3-door | close | continuous loft |
| S177 | Agargaon - 013.png | Pink wardrobe beside dressing counter | partial | wardrobe-3-door | partial | integrated vanity |
| S178 | Apartment interior - August 2025 - 002.jpg | Wardrobe with drawer rows and display column | partial | wardrobe-3-door | partial | vanity junction |
| S179 | Apartment interior - August 2025 - 006.jpg | Storage enclosing lit dressing mirror | partial | wardrobe-3-door-mirror | partial | offset drawers |
| S180 | Apartment interior - August 2025 - 028.jpg | White wardrobe with timber pulls and mirror | partial | wardrobe-2-door-panelled | partial | diagonal inlay |
| S181 | Apartment interior - August 2025 - 039.jpg | White tall doors beneath loft | partial | wardrobe-2-door-panelled | partial | custom inlay |
| S182 | Apartment interior - August 2025 - 045.jpg | Cream bank with tall handles by mirror | partial | wardrobe-3-door | partial | rounded vanity |
| S183 | Ashulia - Shapla Housing - 004.png | Plain tall bank beside stacked display | partial | wardrobe-3-door | partial | mirror bridge |
| S184 | Basabo - 002.jpg | Wide bank with illuminated shelf spine | partial | wardrobe-3-door | partial | desk recess |
| S185 | Basabo - 003.jpg | Narrow centre wardrobe and makeup counter | partial | wardrobe-2-door | partial | doorway bridge |
| S186 | Basabo - 010.jpg | Illuminated central hanging doors and open spine | partial | wardrobe-lit-glass | partial | side cubbies |
| S187 | Bashundhara - 033 - Master Bedroom.jpg | Framed wardrobe and fluted wall | partial | wardrobe-2-door-panelled | partial | mirror niche |
| S188 | Bashundhara - 040 - Son,S Room 1.jpg | Two-tone wardrobe by recessed vanity | partial | wardrobe-3-door | partial | colour split |
| S189 | Bashundhara - 050.jpg | White and grey doors with matching loft | partial | wardrobe-3-door | partial | rounded inlay |
| S190 | Bashundhara - 053.jpg | Grey lower band with dresser return | partial | wardrobe-3-door-mirror | partial | uneven finish split |
| S191 | Bashundhara - 056.jpg | Alternate view of dresser return | partial | wardrobe-3-door-mirror | partial | horizontal band |
| S192 | Bedroom - April 2025 - 002.jpg | Pair with arched timber inserts | close | wardrobe-2-door | close | curved insets |
| S193 | Bedroom - April 2025 - 003.jpg | Same doors and adjacent drawer niche | partial | wardrobe-2-door | partial | round pulls |
| S194 | Chittagong - 003.png | Lit double glazed centre with pale wings | partial | wardrobe-lit-glass | close | groove alignment |
| S195 | Chittagong - 004.png | Two glazed pairs around solid doors | partial | wardrobe-lit-glass | partial | second hanging pair |

## B22 - Wardrobes (S196–S218)

Door and drawer layouts are reusable. A connected vanity, ornamental face and inside-corner storage rarely fit the same straight run.

| Ref | File | Visible cabinet | Before | Recipe | After | Remaining gap |
| --- | --- | --- | --- | --- | --- | --- |
| S196 | Chittagong - 011.png | Illuminated clothes storage by vanity | partial | wardrobe-lit-glass | partial | arched vanity |
| S197 | Chittagong - 012.png | Glazed hanging pair below overhead | partial | wardrobe-lit-glass | close | adjacent doorway |
| S198 | DOHS - 009 - Bedroom 1 , 2.jpg | White slab bank with drawers and accent trim | partial | wardrobe-3-door | partial | open side niches |
| S199 | DOHS - 062.jpg | White and blue wardrobe with shelf strip | partial | wardrobe-3-door | partial | curved border |
| S200 | DOHS - 064.jpg | Corner storage opposite vanity | partial | wardrobe-corner-doors | partial | fluted dressing wall |
| S201 | DOHS - 066.jpg | Wardrobe linked to open desk by loft | partial | wardrobe-3-door | partial | desk bridge |
| S202 | DOHS - 071.jpg | Laundry basin with open shelves | partial | open-shelf | partial | plumbing |
| S203 | Lakshmipur - 010 - Daughters Room.jpg | Blush children's wardrobe and corner vanity | partial | wardrobe-kids-legs | partial | star decoration |
| S204 | Lakshmipur - 011 - Daughters Room.jpg | Open folded storage and pink drawers | partial | wardrobe-3-door | partial | corner vanity |
| S205 | Lakshmipur - 019 - Guest Room.jpg | Pale bank with teal inserts and dresser | partial | wardrobe-3-door-mirror | partial | rounded inserts |
| S206 | Lakshmipur - 021 - Guest Room.jpg | Open folded storage beside mirror drawers | partial | wardrobe-3-door | partial | thin mirror tower |
| S207 | Lakshmipur - 034 - Son,S Room.jpg | Hanging and shelf bays open | partial | wardrobe-3-door | partial | drawer positions |
| S208 | Lakshmipur - 040 - Son,S Room.jpg | Grey corner wardrobe with oval mirror | partial | wardrobe-corner-doors | partial | rounded face details |
| S209 | Lakshmipur - 047.jpg | White framed doors over grey drawers | partial | wardrobe-2-door-panelled | partial | custom moulding |
| S210 | Lakshmipur - 065.jpg | Pink end wardrobe by entry shelves | partial | wardrobe-2-door | partial | curved colour break |
| S211 | Lakshmipur - 067.jpg | Decorative doors with small side display | partial | wardrobe-2-door-panelled | partial | applied trim |
| S212 | Lakshmipur - 088.jpg | Grey inset fronts and narrow dresser | partial | wardrobe-3-door-mirror | partial | curved insets |
| S213 | Lakshmipur - 090.jpg | Folded shelves open beside mirror drawer bank | partial | wardrobe-3-door | partial | mirror junction |
| S214 | Lakshmipur - 091.jpg | Hanging rails and folded shelves exposed | partial | wardrobe-3-door | partial | mirror junction |
| S215 | Lakshmipur - 096.jpg | White corner storage beside bed | partial | wardrobe-corner-doors | partial | curved trim |
| S216 | Lakshmipur - 120.jpg | Tall white doors with chevron band | close | wardrobe-3-door | close | veneer pattern |
| S217 | Sreenagar - 002.png | Cream hanging doors next to lit mirror | partial | wardrobe-3-door | partial | dressing tower |
| S218 | Teal bedroom - July 2025 - 003.jpg | Teal inset wardrobe and central TV | partial | wardrobe-3-door | partial | integrated media band |
