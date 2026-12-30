# Task record

One place for any AI agent or developer to see what is pending, what was done and why. Last updated: **30 December 2026**.

## How to use this file

1. Read **Current state** and **Pending tasks** before you start.
2. Pick a task, set its status to `in progress`, and check its **Blocked by** line.
3. When you finish, move it to **Completed work** with the date, the commits and the test result.
4. Add new work you find as a pending task with the next free number. Never reuse a number.
5. Add one line to the **Session log**.

Statuses: `open`, `in progress`, `blocked`, `needs owner` (only the owner can do or decide it).

This file is a summary. Design decisions and per-phase detail stay in the [reference tracker](reference-study/tracker.md). The whole story in date order is in the [project history](HISTORY.md). Older documents are in the [documentation index](README.md).

**The GitHub repository is public.** Never write credentials, customer details or private data here.

## Current state

| Item | State |
| --- | --- |
| Production branch | `main`, last changed by [pull request 9](https://github.com/0Himu1/cutplan-studio/pull/9) on 30 December 2026 (T-17, T-18, T-19) |
| Work not on `main` | None |
| Live site | [cutplan-studio.vercel.app](https://cutplan-studio.vercel.app). Merging into `main` deploys it. A new cabinet opened there without page errors on 23 December. |
| Live material library | **Broken.** `/api/catalog` returned 503 on 23 and 25 December. See T-01. |
| Hosted database | **Unreachable.** The address of the CutPlan Studio Supabase project does not exist in public DNS (checked 25 December). See T-01. |
| Pending migration | `202612230001_cabinet_design_options.sql` is written and tested locally, **not applied**. See T-02. |
| Local environment | `.env.local` on the main development machine holds placeholder Supabase values, so sign-in, cloud projects and the catalog cannot work there. Guest drafts do. |
| Next.js | 16.5.3 since 30 December 2026 (T-03) |
| Unit tests | 485 of 485 pass (30 December 2026) |
| Browser tests | 148 of 175 pass in the full run of 30 December 2026 on `chore/next-16.5.3`, 16 minutes with 2 workers. The 27 failures are exactly the T-05 list. |
| Launch and manufacturing | Not approved. See the [current handoff](delivery/HANDOFF.md). |

## Pending tasks

### Overview

| ID | Task | Priority | Status | Blocked by |
| --- | --- | --- | --- | --- |
| T-01 | Restore the hosted Supabase project | Urgent | needs owner | – |
| T-02 | Apply the cabinet options migration | High | blocked | T-01 |
| T-03 | Upgrade Next.js to fix security advisories | High | done | – |
| T-04 | Check sign-in and cloud saving on the live site | High | blocked | T-01, T-02 |
| T-05 | Repair or retire the 27 failing browser tests | Medium | open | – |
| T-06 | Run the auth, Google and style contract suites | Medium | run; one old test left | – |
| T-07 | Try the click editor on a real phone and tablet | Medium | needs owner | – |
| T-08 | Make `check:docs` work without the reference videos | Low | open | – |
| T-09 | Let contents be placed on the cabinet floor | Low | open | – |
| T-10 | Clear the handle buttons from the cabinet on 820 px tablets | Low | open | – |
| T-11 | Decide whether other furniture gets the click editor | Later | needs owner | – |
| T-12 | Continue the reference study's remaining work | Later | open | – |
| T-13 | Import floor plans from PDF, DXF and DWG | High | needs owner | In `main`. Only the owner's check of assumed heights and the sample flat is left |
| T-14 | Keep the owner's local folders out of `npm run lint` | Low | open | – |
| T-15 | Select a part in 3D when it was picked in 2D or the cut list | Medium | open | – |
| T-16 | Make buttons, fields and colours consistent | Medium | done | – |
| T-17 | Make the SketchUp file a useful start for a designer | High | in progress | On `main` (pull request 9). The designer's check |
| T-18 | Import plans from other offices: several plans, loose wall lines, no unit | High | in progress | All 3 phases are on `main` (pull request 9). The owner's check with a DWG file |
| T-19 | Custom cabinet of any size on a wall of a home | High | in progress | Phases 1 to 5 are on `main` (pull request 9). The owner's check |

### T-01 Restore the hosted Supabase project

- **Why:** the live material library fails, and sign-in, cloud projects and saved quotes probably fail too. The project holds the owner's cloud designs.
- **Known:** the [storage runbook](integrations/supabase-project-storage-cutover.md) and [CLI guide](integrations/supabase-cli.md) name the project. The owner says it is still in their dashboard. It is probably paused, but that is not confirmed.
- **Steps for the owner:** restore the project in the Supabase dashboard, then connect Supabase to the agent with the account that owns it.
- **Warning:** Supabase limits how long a paused project can be restored. Do not delete it or create a replacement.
- **Warning:** on 23 December the connected Supabase account could see only `360-material-library`. That is a different app. **Never apply CutPlan migrations to it.** Check that `public.projects` and the `cutplan_…` functions exist before changing any database.
- **Backup:** the runbook mentions a private archive in `.private/project-storage/20261029-atlas-ui/`. It is not in this checkout, so ask the owner where it is.
- **Done when:** the project is healthy, its address resolves and `/api/catalog` on the live site returns 200.

### T-02 Apply the cabinet options migration

- **File:** `supabase/migrations/202612230001_cabinet_design_options.sql`
- **Why:** with every earlier migration applied to a local test database, the save check rejected all 72 templates and any design with newer options. Cloud saves of those designs are expected to fail until this is applied. Guest drafts are not affected.
- **Approval:** the owner approved it on 23 December 2026, then postponed it. Confirm again before applying.
- **Steps:**
  1. Confirm the database is CutPlan's and compare its migration history with `supabase/migrations/`.
  2. Stop and tell the owner if any earlier migration is missing.
  3. Apply only this file. It replaces save-check functions, changes no saved rows and runs in one transaction.
  4. Check that the 72 templates and the existing saved designs pass `cutplan_valid_project_snapshot`, that malformed input is rejected, and that browser roles cannot run the new functions.
- **Local test:** `tests/unit/cabinet-options-migration.test.mjs`
- **Done when:** the migration is in the hosted history and T-04 can start.

### T-03 Upgrade Next.js

- **Why:** `npm audit` reported seven advisories for 16.4.2, including cookie exposure, cache leaks and an image check bypass. `next build` also stopped at random with `SecurityFatalError`.
- **Done on 30 December 2026:** `next` and `eslint-config-next` are 16.5.3, approved by the owner. A normal `npm audit fix` updated developer tools inside their allowed ranges. No app code changed; the upgrade notes ask for nothing this app uses.
- **Result:** `npm audit` finds 0 problems. 422 unit tests, types and lint pass. Every build passed on its first try. The browser suite matches the T-05 list, style 7 of 7, sign-in 7 of 7, Google and account 19 of 20 (the known old test, T-06).
- **Watch out:** `next dev` 16.5.3 adds a block "Next.js upgrade reminders" to `AGENTS.md`, which tells agents to follow upgrade messages. Do not commit it: upgrades need the owner. `experimental.agentUpgrade: false` in `next.config.ts` would stop it, but it also stops the security reminders, so the owner decides.

### T-04 Check sign-in and cloud saving on the live site

- **Steps:** sign in, save a template and a design with a shoe rack, contents and a moved section cut, reload, compare the cut list, then open an older saved design.
- **Done when:** all of them save and reopen unchanged. The owner must do the Google sign-in.

### T-05 Repair or retire the 27 failing browser tests

The first 26 failed before the click editor. The last one was found on 27 December 2026. Compare every full run with this list: **a failure that is not here is new.**

| Cause | Tests |
| --- | --- |
| Looks for the removed `Enable compartments` button (12) | `board-defaults` (1), `config-hints` (2), `corner-notch` (1), `door-frames` (1), `drawing-dimensions` (1), `form-alignment` (1), `section-reorder` (4), `top-down-sections` (1) |
| Expects the old project form: a type picker, or `Create draft` before a type is chosen (8) | `guest-drafts`: the four "can be selected" tests, invalid names, write failure, future schema, populated projects |
| Expects old page content: a `New project` link (1) | `foundation`: workspace routes |
| **Cause not investigated. Could be a real fault** (5) | `design-stock` (2, no stock fit warning found), `cabinet-review` (2, expected part size and alert missing), `materials-workspace` `materials-workspace` (1, `Construction thicknesses` not visible) |
| Focus is lost in the development server. Cause found, not repaired (1) | `canvas-workspace`: Escape does not return keyboard focus to `Advanced`. React's development check starts `EditorDialog`'s effect twice. The first cleanup sends focus to `Advanced` while it is still disabled, and the second start then remembers the dialog's own Close button as the place to return to. A production build does not start effects twice, so it is probably not affected; that was not checked. |

- **Steps:** investigate the last group first. Then update the others to the current screens, reusing `tests/e2e/cabinet-form.ts`.
- `tests/google-contract/cabinet-editor.spec.ts` uses the same removed button.

### T-06 Run the contract suites

- Run on 30 December 2026: sign-in 7 of 7, style 7 of 7, Google and account 19 of 20. **Left:** `tests/google-contract/cabinet-editor.spec.ts` looks for `Outside carcass` in the old cabinet form. Repair it with T-05.
- These suites build the app first. If that build stops with `SecurityFatalError`, a new Next.js advisory is out: tell the owner and start the suite again.
- Run them one at a time. They share ports and output.

### T-07 Try it on a real phone and tablet

- Touch was tested only in Chrome's phone emulation. Check pinch, drag, long press, typing a size with the on-screen keyboard, and saving the PDF.

### T-08 Make `check:docs` work without the reference videos

- 20 large reference videos are left out of the main development checkout at the owner's request (a sparse checkout without `*.mp4`). The study links to them, so `npm run check:docs`, and therefore `npm run check`, fails there.
- **Fix:** let `scripts/check-docs.mjs` accept a missing file that Git still tracks.

### T-09 Let contents be placed on the cabinet floor

- Contents belong to a shelf, rail, rack or drawer. An open space on the cabinet floor cannot be dressed until it has one.

### T-10 Handle buttons on small tablets

- At 820 px wide, the handle buttons slightly overlap the corner of the drawn cabinet. Cosmetic.

### T-11 Other furniture in the click editor

- The owner chose "cabinets first". Shoe rack, bookshelf, table, Home and Kitchen keep their earlier screens. Ask before extending it.

### T-12 Reference study

- See **Left to do** in the [reference tracker](reference-study/tracker.md): partial matches, open patterns, apartment controls, CAD work and architect workflow research.

### T-13 Import floor plans

- **Goal:** choose a plan file, check a preview and get a correct, editable home in 2D and 3D. Plan, findings and results are in [home-import.md](design/home-import.md).
- **Branch:** `feature/home-import`. Phase 0 (baseline and plan, `711057b`), Phase 1 (home model, `158916b`), Phase 2 (exact import, `0570256`) and Phase 3 (layered PDF and DXF, `a6ac964`) are finished. Phase 4 (DWG) is finished with `acad-ts` (MIT), chosen by the owner. Phase 5 (tracing) is finished. Phase 6 (missing objects) is finished. Phase 7 (better 3D) is finished. Phase 8 (export of the whole home) is finished; the owner imported the sample flat into SketchUp on 28 December 2026.
- **Left to do:** a full browser run and a build after the merge `3dd9524` (the owner will test on another computer). Then a pull request with the owner's OK. The owner allowed the furniture block list in `furniture-library.ts` to be public.
- **Rule:** no client plan, name or picture in this repository. Only the invented sample flat may be a test fixture.
- **Baseline, 27 December 2026:** unit tests 320 of 320; typecheck passes; lint passes for `src`, `tests` and `scripts`; the build passed on the second run (T-03); browser tests 110 of 137.
- **Phase 1, 27 December 2026:** unit tests 336 of 336; types, lint and build pass; browser tests 111 of 138, with the same 27 failures as the baseline.
- **Phase 2, 27 December 2026:** the sample imports with every element found and a largest error of 0.00 mm. Unit tests 358 of 358; types and lint pass; the build passed on the second run. Full browser run: 109 of 142, with 6 timeouts outside the known list (`canvas-workspace` 1, `casework-families` 3, `docked-editor` 1, `door-finishes` 1). All 6 passed when run again on their own. The import tests pass, 5 of 5; the fifth was added after the full run.
- **Phase 3, 28 December 2026:** the sample's DXF, sheet PDF and import PDF (attachment ignored) give the same home as the exact data; largest error 2.03 mm. Unit tests 371 of 371; types and lint pass; the build passed on the second run. Full browser run: 119 of 147, with one timeout outside the known list (`door-finishes`, see the table above). All 9 import tests pass, 5 for Phase 2 and 4 for Phase 3.
- **Phase 8, 28 December 2026:** the whole home is written as `.dae` (zip with pictures) or `.glb`, with real sizes, groups, names and materials. The files are read back and compared: same part count, wall size within 0.01 mm. Unit tests 414 of 414; types and lint pass; the build passed on the second run. Full browser run: 127 of 156 (see the table above). Browser runs beside another heavy program fail on timing; check that the CPU is free first.
- **Phase 7, 28 December 2026:** ceiling, wall colours, finishes, room lights, saved views and Save picture. Unit tests 409 of 409; types and lint pass; the build passed on the second run. Two full browser runs were slow (23 and 25 minutes, 14 before) and had 9 and 8 failures outside the known list, a different set each time except one `inch-suta` test. The first 9 then passed 3 of 3. The 8 are in `assembly-launch`, `canvas-workspace`, `casework-families`, `docked-editor`, `door-finishes` and `inch-suta`; they pass on most runs but not all. In the same repeated test of four of these files the old code failed 1 of 54 and the new code 3 of 54, with the same mean time. `docked-editor` looks for a closing state that lasts a moment. They were made steady on the same day; see [Steady browser tests](#steady-browser-tests-28-december-2026).
- **Phase 6, 28 December 2026:** bathroom items, stools, tables, appliances, stairs, voids and lift shafts have models. Imported counters, sinks and hobs become kitchens. Unit tests 401 of 401; types and lint pass; the build passed on the second run. Full browser run: 126 of 153, only the known failures.
- **Phase 5, 28 December 2026:** pictures and PDFs without layers can be traced at real size. Crossing walls are cut and joined, and wall lengths can be typed. Unit tests 394 of 394; types and lint pass; the build passed on the second run. Full browser run: 124 of 152 (see the table above). All 14 import and tracing tests pass.
- **Phase 4, 28 December 2026:** the sample's DWG gives the same home as its DXF. Unit tests 376 of 376; types and lint pass; the build passed on the second run. Full browser run: 121 of 149, with one failure outside the known list (see the table above). All 11 import tests pass.
- **Page reloads for ever in development (`HMR hash mismatch`):** the Next.js cache in `.next/dev` is stale. Stop the server, delete `.next/dev` and start again. A restart alone does not help.
- **New dependency:** `@node-projects/acad-ts` 3.11.0 (MIT), loaded only when a DWG is imported.
- **New dependency:** `pdfjs-dist` 6.5.438 (Apache-2.0), loaded only when a PDF is imported.
- **Accuracy check:** `node scripts/check-home-import.mjs <file>`.
- **Running the browser suite:** keep 2 workers. With 4, the development PC reached full load and working tests timed out.

### T-14 Lint reads local folders

- `npm run lint` fails with 22 warnings, all in the untracked `exports/` folder. `npx eslint src tests scripts --max-warnings 0` passes.
- **Fix:** ignore the owner's local folders in the ESLint settings.

### T-15 A part picked outside the 3D view is not selected in it

- **Fault:** in a cabinet, open 2D, choose a part under More, **Panels and cut list**, then go back to 3D. The part is not selected and its edit strip does not open. The same happens when a part is picked before the click editor has loaded. Picked while 3D is open, it works.
- **Cause:** `CabinetStudio` compares the picked panel with the one it saw last (`followed`), and starts with the current panel as already seen. A panel picked before it opens is never followed.
- **Done when:** the part is selected on return to 3D, and a browser test covers it.

### T-16 Make buttons, fields and colours consistent

Audit of 28 December 2026: 21 screens in light and dark at 1440 px, 16 at phone size, measured in Chrome. No code changed. The staff catalog was read in code only, because it needs a sign-in.

- **Faults:** the drawing sheet's **Save PDF** loses its fill on hover, so its text cannot be read (`.cad-dialog button:hover` in `globals.css` wins over `.primary`). The catalog's main button uses `--accent-button-hover`, which does not exist. `--text` (`kitchen.css`) and `--surface` (`production/review.tsx`) do not exist either. On a phone, the Kitchen studio tabs are cut off (16 px box, 25 px content).
- **Main buttons:** three colours (indigo; green in Kitchen studio; red in the drawing sheet), five heights (32, 36, 40, 44, 48 px), four weights. `DESIGN.md` says indigo, 40 px, 7 px corners, 12 px text at weight 550.
- **Selected state:** solid indigo in Home and other furniture, black (white in dark theme) in the cabinet editor, pale indigo in Kitchen studio and Advanced.
- **Fields:** 28, 32, 34, 40, 44 and 46 px high.
- **Touch:** with touch on, all 31 controls of Kitchen studio are under 44 px. The view tabs of Home and other furniture are 32 px high.
- **In code:** no shared button component. The same class text is copied between files, and there are about 20 font sizes and 15 corner sizes.

**Owner's decisions (28 December 2026):** indigo is the main colour everywhere. The cabinet drawing area stays cream. Size lines become dark grey, also on the A3 sheet and PDF. The selected part and the space for a new part become indigo. Red means only errors and deletion. The rules are in `DESIGN.md`, "Shared controls".

Phase 1 is in `main` (pull request 5), and so are Phases 2 to 5 (pull request 6) and Phase 6 (pull request 7). The work stops after each phase for the owner's OK.

| Phase | Work | Status |
| --- | --- | --- |
| 1 | Repair the faults; shared values, button, field and tab styles; contrast test | done |
| 2 | Normal pages and windows: projects, sign-in, account, import, catalog, orders, staff | done |
| 3 | Kitchen studio | done |
| 4 | Home and other furniture | done |
| 5 | Cabinet editor and drawing sheet, 3D and PDF colours | done |
| 6 | Leftover sizes, full audit, full browser run and build, records | done |

**Phase 1 result:** Save PDF is the shared indigo button and keeps its text on hover. The three missing colour names are repaired, and also `bg-canvas`, a missing class that left the import windows' fields without a fill. The Kitchen studio tabs are whole on a phone. Of 42 pictures at 1440 px, only the drawing sheet and the import preview changed. The browser tests of the changed screens pass. The catalog hover was checked in code only.

**Phase 2 result:** the copied button and field text is gone from the landing, project, sign-in, account, import, trace, order, catalog and staff pages. In 21 screens at 1440 px and 390 px, every button and field on these pages is 40 px, or 44 px on touch; the catalog editor uses the 32 px small size. The official Google sign-in image keeps its own size. The selected tab on Orders is now visible. Buttons inside the project tools of a cloud project belong to the editors (phases 4 and 5). Browser tests of these pages: 49 pass, and the 11 failures are all in the T-05 list. The 9 signed-in catalog tests pass, and the catalog was checked in pictures. The production build works. `npm run test:styles` (T-06) compares pages with the look of October 2026, so its fixture must be renewed after phase 6.

**Phase 3 result:** the green is gone from Kitchen studio; the main button and the chosen opening are indigo, and **Confirm removal** is a red delete button. Tabs, tools and footer are 40 px, the side form and drawing buttons 32 px, and all of them 44 px on touch, in all five tabs. On a phone the walls and openings share one row that slides sideways, so nothing under the drawing is cut off. The kitchen, home and theme browser tests pass (7 of 7). Not changed: on a phone on its side (844 × 390) the preview still has to be scrolled, as before.

**Phase 4 result:** the Home editor, the bookshelf and table editor and their windows use the shared values. Eleven control heights became two, 32 and 40 px, and every control measured on the phone is 44 px. A chosen tool, tab or choice is pale indigo with an indigo border instead of solid indigo, so solid indigo now means only the main button. Field borders are visible, and the last step of deleting a home or a traced picture is red. Repaired on the phone: the furniture filters were squashed flat, the bottom bar wrapped onto two lines, and the units list was 16 px high. The rules are in `globals.css`, which the cabinet editor's windows (**Advanced**, templates, drawings) also use, so those changed too. In a low window the cabinet's **More** menu ran off the bottom with the taller buttons; menus now stay on the screen and scroll. 96 browser tests of the touched screens: 84 pass and the 12 failures are all on the T-05 list. After the last repairs, the 43 tests of the changed parts ran again, with one failure from that list.

**Phase 5 result:** the cabinet editor's one red is now three meanings. Size lines and numbers are dark grey in 3D, in the drawings, on the A3 sheet and in the PDF. The selected part, the active tool, the space for a new part and the active section mark are indigo. Red is left for refused numbers, deletion and overlapping panels, and warnings are amber. Controls are 40 px in the top row and 32 px elsewhere, 44 px on touch; part tools with a label keep their larger size. The help text says "size number" instead of "red number", and two tests changed with it. Checked with pictures at six screen sizes, a saved PDF, 419 unit tests, types and lint. **At the owner's request the browser tests were not run.**

**Phase 6 result (30 December 2026):**

- **Audit:** 64 pictures of all main screens in light, dark and on a phone. Buttons and fields are 40 or 32 px, and 44 px on touch. Odd text sizes (10, 15, 16, 18, 20, 21, 25 px) and fixed corner sizes are gone. No measured text is under the contrast limit; the amber notice on the CNC review page and two small texts were too pale. The axis tool of the furniture editors has a larger touch area.
- **Kept on purpose:** numbers and labels on drawings, picture cards, part tools with a label, and the landing page titles.
- **Browser suite:** it found two faults from Phase 5 that were on the live site. On touch, the 3D, 2D and Sheets buttons were 42 px high; on a phone on its side, so were the part tools. Both are 44 px now. One test expected the old tab colour and was updated.
- **Style suite (T-06):** it demanded the look of October 2026. It now measures the "Shared controls" rules on both sides of every breakpoint, and its page test follows the present screens. 7 of 7 pass. `fixtures/pre-tailwind.css` stays as history and is no longer used.
- **New unit test:** `ui-scale.test.mjs` fails when a component brings its own text or corner size.
- **Not checked:** cloud project screens against the real database (T-01), and a real phone (T-07).

### T-18 Import plans from other offices

- **Goal:** the owner chooses one floor from a drawing made by another office and gets its walls, doors, windows and rooms.
- **State, 30 December 2026:** causes confirmed on three private drawings, and a wall reader for loose lines tried outside the app. Causes, trial and the three phases are under Phase 9 in [home-import.md](design/home-import.md).
- **Phase 1, 30 December 2026:** the owner chooses one plan from a file, or draws a box, and a missing unit is proposed. Tried on the three drawings in the browser. Unit tests 433 of 433; types and lint pass; the build passes. Import and tracing browser tests 19 of 20. The one failure, `a dropped file opens the same preview`, fails the same way on the code before this work: without `.env.local` in the worktree, the sign-in check never answers and the test waits for it. The drop itself works. The full browser suite was not run.
- **Phase 2, 30 December 2026:** walls are read from pairs of loose lines, without stairs and steps. Rooms close at columns drawn over walls. A few slanted lines no longer turn a level plan. Tried on seven plans from the three drawings: all found walls are built in B and C, and 45 of 48 and 30 of 33 in A. The numbers are in [home-import.md](design/home-import.md). Unit tests 444 of 444; types, lint and the build pass. Import and tracing browser tests 19 of 20, with the same known failure. The full browser suite was not run.
- **Phase 3, 30 December 2026:** layer names, doors, windows, doorways and room names are read, and written room sizes are compared with the built rooms. On seven plans every wall, window and door that is found is built within 3.2 mm. 7 of 23 written room sizes agree, all to the inch; most of the others stand in spaces that do not close. Unit tests 449 of 449; types, lint and the build pass. Import and tracing browser tests 20 of 21, with the same known failure. The full browser suite was not run.
- **Not finished:** some rooms do not close, mostly on the first floor of A and in the flat of C. The reasons are in [home-import.md](design/home-import.md).
- **Next:** the owner tries the three drawings. It is joined with T-17 on `feature/sketchup-base`. Then ask for a pull request.
- **Rule:** the three drawings, their names and their pictures stay out of this repository. Tests use invented drawings.
## Completed work

### The click editor (22–23 December 2026)

**Goal:** the owner found the cabinet form long and hard to use. They asked for a fast editor built on clicks, like the one in a product demo reel. Now you pick a part, click a space and adjust it in place.

**Owner's decisions**

- The demo's look with CutPlan's own brand: cream workspace, line-drawing model and red dimensions. A switch shows real board colours, and the dark theme stays.
- Cabinets, wardrobes and the 72 templates first.
- The old form stays as **Advanced**, closed by default.
- Reference videos are not needed in the local checkout.

| ID | Phase | Result | Commits |
| --- | --- | --- | --- |
| C-00 | Study and plan | Read the [reel study](reference-study/cabinet-reel.md), wrote the [plan](reference-study/plan-click-editor.md), recorded the browser baseline | `f841763` |
| C-01 | Edit engine and saving | `cabinet-actions.ts`, shoe racks as real boards, the save-check migration | `6d32591` |
| C-02 | Workspace and fast 3D | New layout and one 3D scene that updates in place | `942a6aa`, `955fac0` |
| C-03 | Click to build | Place, select, resize by number, extend, delete, undo | `942a6aa`, `52f5208` |
| C-04 | Doors and inspection | Open one door or drawer, door type, handles, count, hinge side | `78ee08e` |
| C-05 | Live drawings and warnings | Front, sections and plan; warnings by bay with fixes | `5c1f211` |
| C-06 | Contents | Clothes, shoes, boxes and more; never in the cut list | `b0de80f` |
| C-07 | Drawing sheet | A3 page with true scale, print and vector PDF | `d5e9756` |
| C-08 | Every screen, now the default | Phone, tablet, touch, keyboard, tips; the temporary switch removed | `87379a8` |
| C-09 | Merge | Pull request 3 merged into `main` and live | `dee610c`, `d74aee1` |

**Acceptance:** the reel's wardrobe is built from an empty cabinet with clicks and typed sizes, without Advanced, then saved, reloaded and downloaded as a one-page PDF. `tests/e2e/cabinet-everywhere.spec.ts` checks its 52 boards.

**Not finished in this work:** the hosted migration (T-02), a real device test (T-07) and the contract suites (T-06).

### Steady browser tests (28 December 2026)

Nine tests in six files passed on most runs but not all. Only test code changed.

| Test | Cause | Repair |
| --- | --- | --- |
| `docked-editor`, docking | `data-closing` lasts 260 ms and could end between two looks | Every value is recorded from before the click |
| `casework-families`, explode | Read the progress once after the click and expected it to be unfinished | Every value is recorded; at least one must be between 0 and 1 |
| `casework-families`, all four | A page had 5 seconds to open, and two families ran in one test | Waits for the editor itself; one test for each family |
| `assembly-launch`, cabinet | The right-click landed on the click editor's Units list, which keeps its own menu. It passed only when the click came before the editor loaded | Right-clicks empty canvas once the editor is ready |
| `door-finishes`, picker | Picked a door before the click editor loaded, which shows the fault in T-15. Also needed most of its 30 seconds | Waits for the editor; five shorter tests |
| `inch-suta`, global unit; `canvas-workspace`, screen sizes | Too many steps for 30 seconds | One test for each subject or screen size |

- **For new tests:** open pages with `newDraft`, `savedProject`, `plainCabinet` or `reopen` from `tests/e2e/cabinet-form.ts`. They return when the editor takes clicks. Use `record` for a state that lasts a moment and `facing` after a change of view. The time limits are unchanged.
- **Seen or worked out:** the failures of `canvas-workspace`, `door-finishes`, `assembly-launch` and the `casework-families` toolbar test were reproduced. The others did not fail here in two runs, so their causes come from the code and from their run times.
- **Result:** the six files ran five times with 2 workers (`--repeat-each=5`): 44 of 45 tests passed all five times, over two runs. The other one is the `Advanced` focus test listed under T-05, which failed all five times. The slowest pass took 24 of the 30 seconds (`inch-suta`, two open tabs); the rest took under 20. The 21 other files that use the same helpers ran once: 30 of 45 passed, and the 15 failures are all in the T-05 list. Types and lint pass.

## Where the click editor lives

| Area | Files |
| --- | --- |
| Page, save, undo, More menu, Advanced | `src/components/furniture/cabinet-editor.tsx` |
| Workspace, tools, selection, sizes | `src/components/furniture/studio/cabinet-studio.tsx` and its `.module.css` |
| 3D scene | `src/components/three/studio-scene.ts`, mounted by `studio/studio-viewport.tsx` |
| Every click edit | `src/lib/furniture/cabinet-actions.ts` |
| Opening doors and drawers | `src/lib/furniture/opening.ts` |
| Front, section and plan lines | `src/lib/furniture/drawings.ts`, shown by `studio/studio-drawings.tsx` and `studio/studio-front.tsx` |
| Warnings and fixes | `src/lib/furniture/design-warnings.ts`, `issues.ts` |
| Contents | `src/lib/furniture/contents.ts` |
| A3 sheet and PDF | `src/lib/furniture/drawing-sheet.ts`, `isometric.ts`, `sheet-pdf.ts`, `studio/drawing-sheet-dialog.tsx` |
| Calculator and saved shape | `src/lib/furniture/cabinet.ts`, `compartments.ts` |
| Browser tests | `tests/e2e/cabinet-studio.spec.ts`, `cabinet-everywhere.spec.ts`, helpers in `cabinet-form.ts` |

`cabinet-viewport.tsx` is the older 3D view. Other furniture still uses it.

## Rules that must stay true

- **Old designs calculate the same.** New options are optional, and leaving one out gives the same output as before. `ENGINE_VERSION` stays `cabinet-review-1.0.0` unless the owner approves a change.
- **One click is one undo step.** An action in `cabinet-actions.ts` returns a complete valid design or a reason. Group edits change every part or none.
- **Previews never change parts.** Opening, hiding, contents, section cuts and sheet layout stay out of the cut list, cutting sheets, quote and G-code.
- **New saved fields need three changes:** the calculator's allowlist and validation, a new database migration, and a round-trip test. Without the migration, cloud saves are rejected.
- **Never edit an applied migration.** Add a new one.
- **The 3D scene is created once.** Update it in place and do not move the camera on an edit.
- **Screen, print and PDF share one list of lines.** Do not draw them separately.

### T-19 Custom cabinet of any size

- **Why:** the owner could not put a 96 inch cabinet on a bedroom wall. Every template has its own largest width, and no wardrobe goes up to the ceiling.
- **Branch:** `feature/custom-cabinet`, from `feature/sketchup-base`.
- **Phase 1, 30 December 2026: built.** In a home, **Custom cabinet** (furniture catalog or Elevation) takes a wall, width, height, depth, doors and height above the floor. The app divides the width into parts of 300 to 1200 mm. A typed part width stays, and the others share the rest. Above 2400 mm it adds a second row, because a side is cut from a 2438 mm sheet (changed in phase 3). The outline shows on the wall while typing. Unit tests 470 of 470; types and lint pass; all 38 browser tests of the home and `cabinet-everywhere` pass, one of them new. The full browser run and the production build were not repeated.
- **How:** each part is a normal cabinet of the home, so cut list, drawings, inspector and export work as before. Rules are in `src/lib/home/custom-cabinet.ts`, the five kinds of parts in `CUSTOM_PARTS` in `presets.ts` (not in the template library), the form in `home-custom-cabinet.tsx`. No new saved option, so no migration.
- **Phase 2, 30 December 2026: built.** The parts of one custom cabinet share a new optional field `group` on the furniture of a home. Dragging, arrow keys, turning, locking, copying and deleting take all parts; size, doors and inside stay edits of one part. **Change whole cabinet** reads the placed cabinet back into the form, and a part of the same kind at the same place keeps its tag, doors and hand-made layout. **Separate parts** and **Join parts** split and join, also for cabinets placed in phase 1. **Change whole cabinet** also shows for custom parts that are not joined and for a cabinet of one part (added after the owner could not find the button). Rules are in `src/lib/home/cabinet-group.ts`. Keyboard shortcuts now work after a click in Elevation. Unit tests 474 of 474; types, lint and the build pass; full browser run: 157 of 184 in 17 minutes, and the 27 failures are exactly the T-05 list.
- **Phase 3, loft, 30 December 2026: built.** The owner: in a full-height cabinet, what is above 7 ft is a different body. The lower body is now 84 in high and the loft on it has its own sides, top, bottom, back and doors. The owner chose 84 in, the depth of the lower body and no shelf. All of these can be changed in the form, also the doors of the loft. A rest under 300 mm stays part of the lower body when that fits a sheet. **Up to the ceiling** leaves 1 in for fitting. A cabinet placed before keeps its own division until it is changed. New kind of part: `custom-loft`. Unit tests 475 of 475; types and lint pass. Browser tests of the home and `cabinet-everywhere`: 34 of 39 passed; the 5 failures, all in `cabinet-everywhere`, waited for the 3D editor while other checks ran, and that file passed 6 of 6 when run alone. The full browser run and the production build were not repeated.
- **Phase 4, loft on a placed wardrobe, 30 December 2026: built.** A straight wardrobe from a template that stands against a wall offers **Add loft above**, and **Add loft above all** for the wardrobes side by side with it. The wardrobe becomes 84 in high, also when it was lower. Empty bodies stand on it up to 1 in below the ceiling, with door lines above the door lines below, and the doors and handles of the wardrobe. All of it moves, copies and deletes as one. Not offered for corner wardrobes and the low children's wardrobe. Rules are in `src/lib/home/loft.ts`. Unit tests 479 of 479; types, lint and the build pass. Full browser run: 157 of 185 in 20 minutes; 27 failures are the T-05 list. The other one, `tables-nesting` (sheet view), waits 5 seconds for the 3D picture and failed 2 of 5 times when run alone. It does not use the files of this phase; it was not compared with an older version.
- **Limits of phase 4:** a single door of 600 mm or wider gets two loft doors above it. A cabinet with a template wardrobe in it cannot be changed with **Change whole cabinet**.
- **Phase 5, fillers, cut list and notes, 30 December 2026: built.** A placed custom cabinet, or wardrobes with a loft, has a section **Fitting**. It shows the free space at both sides and the ceiling. **Add fillers** closes a space of 3 to 100 mm with 18 mm strips behind the line of the doors; not beside a door or window. The strips are parts of the cabinet (new hidden item `filler`), so they move, copy, delete and export with it. After a move the section says that they no longer fit; **Change whole cabinet** makes them again. **Cut list (CSV)** has all boards and glass of the whole cabinet, the strips (10 mm wider, for trimming on site) and the fitting notes. The form has a new field **Free at each side**. Rules are in `src/lib/home/fillers.ts`.
  - Unit tests 485 of 485; types, lint and the build pass. Full browser run on the dev server: 151 of 186 in 24 minutes; 27 failures are the T-05 list. The other 8 (6 in `cabinet-studio`, 2 in `casework-families`) waited more than 5 seconds for the 3D editor. On the dev server, which had run for many hours, other tests of `cabinet-studio` then failed in the same way. Against the production build of the same code, `cabinet-studio`, `casework-families` and `tables-nesting` passed 32 of 32. So the delay belongs to the dev server.
  - **Limits:** the cut list has no hardware and is not a nesting plan. Screw sizes in the notes are a proposal for 18 mm boards. The workshop and the fitter decide joints, anchors and loads.
- **Not yet:** other insides for the wall-hung parts than empty or shelves; sliding doors in the form. The size typed is the size built: type the space for fitting in **Free at each side**.

### T-17 A useful start for the SketchUp designer

- **Why:** a 3D designer tried an exported home and could not work with it: nothing was grouped, there was no 2D plan on the floor, windows did not fit their openings, sashes had no frame and the floor had no thickness.
- **Branch:** `feature/sketchup-base`. Four phases. The owner wants the browser tests only in the last one.
- **Phase 1, groups: done on 30 December 2026.** Measured in SketchUp 2021: its `.dae` import melts plain nested nodes into one lump and keeps only `instance_node`s of `library_nodes`, as components. It also turns the shapes of a Y-up file but not the places of components. `toCollada` now writes every group and part as a component, in a Z-up file. The sample flat then has the right groups and sizes in SketchUp. This also covers single cabinets. Unit tests 423 of 423; types and lint pass. No browser test yet.
- **The designer's usual way of working** (from the owner): a 2D layout with furniture in AutoCAD, then import into SketchUp, then 3D. So the app should take her DWG or DXF and give back the same layout on the floor, with slab and walls ready.
- **Phase 2, floor, walls and plan: done on 30 December 2026.** One slab, all walls as one solid, and the 2D plan with furniture symbols on the floor. New homes and imports use the sizes below. Details are in [home-import.md](design/home-import.md#phase-8-export-the-whole-home). Checked in SketchUp 2021 with a real flat of 43 walls and 11 rooms and with the sample flat: slab and walls are closed solids, and SketchUp's volumes equal the app's. Unit tests 430 of 430; types and lint pass. `home-export.spec.ts` was changed but not run.
- **Left from Phase 2:** the lines on the floor are drawn from the home, not copied from the CAD file. Her own dimensions, notes and hatches are not there. Ask the owner whether they are needed. A real DWG from her was not tested.
- **Phase 3, doors and windows: done on 30 December 2026.** Each one is exactly as large as its opening and is one component with its own axes. Leaves and sashes are components inside it, with the sizes of the designer's own models. A new choice in the export window leaves the openings empty. Details are in [home-import.md](design/home-import.md#phase-8-export-the-whole-home). Checked in SketchUp 2021 with the real flat (11 doors and windows) and the sample flat (8): sizes are right and every piece is a closed solid. Unit tests 435 of 435; types and lint pass. No browser test was run, and the new choice was not looked at on screen. Not made: the window grille of her models.
- **Phase 4, designer export: built on 30 December 2026; the check by the designer is open.** The export window has a choice between **Whole home** and **Designer base**: slab, 2D plan with the furniture layout, walls, columns, beams, balconies, doors and windows, without 3D furniture. The choices for ceilings and empty openings work with both.
  - Unit tests 436 of 436; types and lint pass; the build passed.
  - Browser tests: all home, kitchen and import files, `reference-built-in` and `reference-dining` pass. The 8 failures in `guest-drafts` are on the T-05 list. Two tests of `cabinet-everywhere` failed as the first ones on a cold server and passed when the file ran again (6 of 6). `home-export` passed again after the last text change. The other browser tests were not run.
  - Looked at in light and dark, at 1440 px and 390 px and in a low window. SketchUp 2021: no open solid in the real flat (58 pieces) and the sample flat (45).
- **Joined with T-18 on 30 December 2026, on `feature/sketchup-base`.** Eight plans from three real DWG files went through import and export, and four of them were imported into SketchUp 2021. This found three faults, now repaired: solids stayed open when a drawing is a few tenths of a mm uneven, a plan with 307 walls took 19 seconds (now about 4), and spaces with open walls had no slab. SketchUp shows closed slabs. Walls have no holes, but in a few places two wall corners only touch along a line, so SketchUp does not call those walls a solid. Unit tests 465 of 465; types, lint and the build pass. Full browser run: 153 of 182 in 18 minutes. 27 failures are the T-05 list. The other two, in `cabinet-studio`, waited more than 5 seconds for the 3D editor to open on a cold server and passed 6 of 6 when run again.
- **Default sizes, chosen by the owner:** walls 114 in, top of doors and windows 84 in, slab 6 in, window sill 30 in (her files have 24 and 30). Existing homes keep their sizes.
- **The designer's own models, measured from her files:** door frame 5 in deep and 3 in wide with a 2 in leaf; window frame 3 in deep, two sashes of 1.5 in with a 2 in frame and 0.2 in glass.
- **Limit:** SketchUp gives its own names (`Component1`) to imported components and drops ours. Tags and material names are not kept either.
- **Not in this task:** furniture. The owner has more to say about it.

## Session log

| Date | What happened |
| --- | --- |
| 22 December 2026 | Reference study of the demo reel added to `main` (`c645ecc`). |
| 23 December 2026 | Latest changes pulled. Click editor planned, approved and built in Phases 0–8. |
| 23 December 2026 | Migration approved, then postponed: the hosted project was unreachable and the connected account belonged to another app. No database was changed. |
| 23 December 2026 | Pull request 3 merged at the owner's request. The live editor opens; the live material library returns 503. |
| 25 December 2026 | This record and `CLAUDE.md` added. The database address still does not resolve. |
| 27 December 2026 | Floor plan import (T-13) started: baseline recorded and Phases 1 and 2 planned. No feature code changed. |
| 27 December 2026 | T-13 Phase 1: openings without a door, openings at wall ends, columns that join walls, no stripes at columns, storey panel. |
| 27 December 2026 | T-13 Phase 2: import from PDF attachment, 360-plan JSON and layout file, with preview, report and accuracy check. |
| 28 December 2026 | T-13 Phase 3: import from layered DXF and PDF drawings, with layer, unit and scale settings and corrections in the preview. |
| 28 December 2026 | T-13 Phase 4 started: three DWG readers tested outside the app. The licence choice is with the owner. No app code changed. |
| 28 December 2026 | T-13 Phase 4: DWG import with `acad-ts` (MIT) in a worker. Objects that cannot be read are listed, also for DXF. |
| 28 December 2026 | T-13 Phase 5: trace a scan, photo or unknown PDF behind the plan; cut and join crossing walls; type a wall length. |
| 28 December 2026 | T-13 Phase 6: models for the missing objects, counters imported as kitchens, no false overlap warnings for chairs and corner sofas. |
| 28 December 2026 | T-13 Phase 7: ceiling, room colours and finishes, room lights, saved views, Save picture; shadows drawn only on change. |
| 28 December 2026 | Nine unsteady browser tests made steady (see Completed work). Fault T-15 found; cause of the `Advanced` focus failure in T-05 found. No app code changed. |
| 28 December 2026 | T-13 Phase 8: export of the whole home for SketchUp (`.dae`) and as `.glb`. The owner imported the sample into SketchUp. |
| 28 December 2026 | Steadied tests merged into `feature/home-import` (`3dd9524`); unit tests, types and lint pass, browser suite left for another computer. [Project history](HISTORY.md) written from Git, the documents and all session records. |
| 28 December 2026 | `feature/home-import` pushed with the owner's approval, for testing on another computer. |
| 28 December 2026 | Checked the look of all main screens for consistency. Results and faults are in T-16. No code changed. |
| 28 December 2026 | T-16 Phase 1: faults repaired, shared control styles and a contrast test added. With the owner's approval, [pull request 5](https://github.com/0Himu1/cutplan-studio/pull/5) brings the home import, tracing, looks, export and this phase into `main`. |
| 28 December 2026 | T-16 Phase 2: normal pages and windows moved to the shared buttons and fields, on `feature/ui-pages`. |
| 28 December 2026 | T-16 Phase 3: Kitchen studio moved to the shared look, on `feature/ui-pages`. |
| 28 December 2026 | T-16 Phase 4: Home and the other furniture editors moved to the shared look, on `feature/ui-pages`. |
| 28 December 2026 | T-16 Phase 5: cabinet editor, 3D and drawing sheet moved to the shared look. Browser tests skipped at the owner's request. `AGENTS.md` now holds the working instructions for any agent. With the owner's approval, [pull request 6](https://github.com/0Himu1/cutplan-studio/pull/6) brings Phases 2 to 5 into `main`. |
| 30 December 2026 | T-16 Phase 6: last odd sizes and pale texts repaired, two touch faults from Phase 5 repaired, style suite renewed, all suites run. With the owner's approval, [pull request 7](https://github.com/0Himu1/cutplan-studio/pull/7) brings it into `main`. |
| 30 December 2026 | T-03: Next.js 16.5.3 and developer tool fixes, all suites run. With the owner's approval, [pull request 8](https://github.com/0Himu1/cutplan-studio/pull/8) brings it into `main`. |
| 30 December 2026 | T-17 started after a designer's review. Phase 1: groups and sizes now survive the import into SketchUp. Phase 2: one slab, one solid for all walls, and the 2D plan with furniture on the floor. Phase 3: doors and windows like the designer's own. Phase 4: the **Designer base** export, browser tests of the changed screens and a build. |
| 30 December 2026 | T-18 started: why drawings from other offices fail to import is confirmed, and a plan in three phases is written. No app code changed. |
| 30 December 2026 | T-18 Phase 1: one plan can be chosen from a drawing with several, by picture or by box, and a missing unit is proposed. Not pushed. |
| 30 December 2026 | T-18 Phase 2: walls are read from loose lines, rooms close at columns drawn over walls, and slanted lines no longer turn a level plan. 444 unit tests pass; import and trace browser tests 19 of 20, the same failure as before (no `.env.local`). Not pushed. |
| 30 December 2026 | T-18 Phase 3: layer names, doors, windows and room names of other offices are read, and written room sizes are compared with the built rooms. 449 unit tests pass; import and trace browser tests 20 of 21, the same failure as before. Not every room closes. Not pushed. |
| 30 December 2026 | T-17 and T-18 joined. Real DWG files were taken through import, export and SketchUp; three faults in the export found and repaired. |
| 30 December 2026 | T-19 Phase 1: a custom cabinet of any size can be placed on a wall of a home, divided into parts that can be built. |
| 30 December 2026 | T-19 Phase 2: a placed custom cabinet moves, copies, deletes and changes as one. |
| 30 December 2026 | T-19 Phase 3: a full-height custom cabinet has a separate loft body above 84 in. |
| 30 December 2026 | T-19 Phase 4: a placed wardrobe can get a loft up to the ceiling. |
| 30 December 2026 | T-19 Phase 5: filler strips, a cut list and fitting notes for a whole cabinet. |
| 30 December 2026 | Pull request 9 (T-17, T-18, T-19) merged at the owner's request. The 4 custom cabinet browser tests pass on the live site. |
