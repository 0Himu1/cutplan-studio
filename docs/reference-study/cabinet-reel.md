# Building a wardrobe by clicking inside it

Interaction study for CutPlan Studio · [Original reel](https://www.facebook.com/reel/3091516494520126/) · [Local replay and English voice notes](cabinet-reel/replay.html) · [Source MP4](facebook-3091516494520126.mp4)

**The main interaction is a choice of part followed by a choice of space.** The designer picks a drawer icon once, clicks the empty space above the left shoe racks, then clicks the corresponding space on the right. The software supplies the width, position and first drawer. Only when he wants two drawers per side does he select both groups and change one number. He never has to calculate the two bay widths or the height left for hanging clothes.

| One click in the left bay | After placing on the right, selecting both and increasing the quantity |
| --- | --- |
| ![One left drawer and its cap above two racks, right bay still empty above the racks](cabinet-reel/f0924.jpg) | ![Two selected drawers on each side with a single local quantity control](cabinet-reel/f1018.jpg) |

**How to use this study.** Start with [the build sequence](#the-build-sequence), then [the dimension ledger](#dimension-ledger) and [the CutPlan test cases](#cutplan-test-cases). Open the replay HTML locally in a browser to step through the source, compare 39 stills and jump to 37 spoken cues. Keep the MP4 alongside this Markdown file. The stills and notes also work without video playback.

### Scope and evidence

One source only, Eixo – Escola de Archicad, reel **3091516494520126**. The presenter calls it a template for modelling and detailing joinery in Claude. The visible workspace says **Marcenaria**, with **Armário** as the object. That identifies the demonstration, not its underlying software architecture or availability. The surrounding conversation strip, presenter, subtitles and hand-drawn red annotations are outside the cabinet editor.

The 1080 × 1920 recording has 3,546 video frames at 30 fps, approximately 1 minute 58 seconds. The review scanned the upper interface region of every decoded frame for visual changes, inspected a one-second storyboard throughout and checked individual frames around interactions. The Portuguese audio was transcribed locally using speech recognition and compared with visible captions and UI changes. English voice notes convey meaning, with approximate timing. The presenter sometimes describes an action before it appears.

Times below use elapsed **minutes and seconds**. Frame IDs start at zero. A time usually marks the first visible change or a representative state, not a logged mouse-down. The video contains cuts and no keyboard or mouse event log. **Right-click** is explicit in the narration. Other clicks describe a visible target and result. Modifier keys, focus-loss versus Enter, gestures used to orbit and some tool exits cannot be recovered reliably.

## The build sequence

### 00:00–00:14.96 · Start with a cabinet and change one size

1. **00:00–04.18** — The camera moves around a completed open-front wardrobe. Two bays have upper shelves, hanging clothes, drawers and shoe racks. This is a teaser. Its drawer faces read 15.0 cm and the central clearance reads 102.8 cm. The later build uses 18.0 and 96.8. Preserve these as separate states.
2. **00:04.23 · [f0127](cabinet-reel/f0127.jpg)** — Cut to an already formed cabinet with two closed doors, each 60 cm wide. The narrator describes this as the starting state on opening the app. No project wizard or initial panel-by-panel construction appears. He moves the view to expose the side. Width, height and depth stay fixed at the upper left.
3. **00:07–11.50 · [f0345](cabinet-reel/f0345.jpg)** — He points out L, H and P. Only L is edited. The active field gets a red outline and the old numeric text becomes blue-selected. The metre suffix remains separate.
4. **00:11.60 · [f0348](cabinet-reel/f0348.jpg)** — Entering 2 expands the carcass. There is a short, real intermediate state with two 100.0 cm doors. **00:11.87** — The field normalizes to 2,00 m and the front resolves into four 50.0 cm doors in two pairs. Height remains 2,20 m and depth 0,60 m. The narrator explicitly attributes door count to the width change. No door-count click or divider placement is shown here.

| During numeric entry | After the field settles |
| --- | --- |
| ![Two wide leaves while the L field contains 2](cabinet-reel/f0348.jpg) | ![Four narrower leaves after the width is formatted](cabinet-reel/f0365.jpg) |

The equal leaves, two handle pairs, dashed diagonals, circular handle graphics and dimension chains redraw together. Visible callouts include 6,0 offsets, Ø6,0 and 90,0 height. These are graphic observations, insufficient to specify drilling. One resize example cannot establish a door-width threshold, rounding rule, or what happens to custom contents on resize.

### 00:15–00:21.16 · Open individual doors, then hide the fronts

1. **00:15.07** — The far-right leaf turns coral under the pointer. The presenter says to use the right mouse button. The leaves swing out in sequence from right to left, with movement around 15.43, 15.90, 16.57 and 17.07 seconds. Previously opened leaves remain open. [Mid-swing at f0485](cabinet-reel/f0485.jpg).
2. **00:18.63 · [f0565](cabinet-reel/f0565.jpg)** — Moving to **Portas** exposes a compact popover with minus, 4, plus and an **Abrir** angle slider. Its readout is 0° even though individual leaves have just opened. Neither the count control nor slider is exercised. Do not infer that the slider mirrors each hinge.
3. **00:19.20 · [f0600](cabinet-reel/f0600.jpg)** — Uncheck Portas. The door panels and their handle annotations disappear. The count remains visible in the popover and the angle row goes away. Two clear openings, a central upright and 211.4 cm clear height per side become easy to target. Base, Cotas and Textos stay checked. Later plan arcs and the sheet with doors confirm the doors still exist.

**Three different operations matter here.** Opening a leaf moves that leaf. Hiding fronts exposes the work area. Changing a component count changes the cabinet. A preview should never silently change the parts list.

### 00:21.38–00:27.34 · Place shoe racks and repeat within both bays

1. **00:22.87 · [f0700](cabinet-reel/f0700.jpg)** — Choose **Sapateira**, the third icon in the row with small plus signs. Its tile turns red with a white symbol. The pointer becomes a crosshair. The instruction invites a click at the desired height in the front view or 3D and offers Esc to exit. The demo uses 3D.
2. **00:23.73** — Click inside the left opening. A low labelled rack appears across that bay only. The vertical clear dimension changes from 211.4 to 206.4. **00:24.23** — Click inside the right opening without returning to the tool. It gets its own rack and 206.4 label. The icon returns to neutral around 24.40. No precise pixel-to-height rule or exit keystroke is visible.
3. Hover passes over the upright and rack in salmon. **00:25.07** — Select the left rack. It becomes solid red and a floating strip appears near the selection. **00:25.57** — Add the right rack to the selection. Both stay red and the strip relocates. The presenter confirms selecting two. A modifier key cannot be determined.
4. **00:27.03** — Use the upward quantity stepper once, from 1 to 2. The hover hint **Mais uma** means one more. Each bay now has two racks, all four red. Both clearances become 186.4. The control expresses quantity **per selected group**, even though the screen contains four items.

| Left click placed one rack | Second placement, same active tool | One selected, one hovered |
| --- | --- | --- |
| ![Rack appears only at lower left](cabinet-reel/f0719.jpg) | ![One rack per side](cabinet-reel/f0730.jpg) | ![Left rack selected in red, right in salmon](cabinet-reel/f0762.jpg) |
| **Both selected, count 1** | **Both selected, count 2** | **What to watch** |
| ![One per group](cabinet-reel/f0810.jpg) | ![Two per group](cabinet-reel/f0818.jpg) | The central upright remains. Each side uses its own clear width. The designer never types an overall total. |

The strip also contains a part icon, values 5,0 and 15,0 beside small dimension glyphs, a shoe symbol and trash. The two values are consistent with the visible rack dimension chain and the extra 20 cm consumed. Their exact property definitions are untested. A short dark feedback message is partly cropped.

### 00:27.34–00:40.06 · Stack drawers and inspect the linked views

1. **00:29.00** — Choose the first icon, the drawer stack. The instruction now asks for an opening in the front view or 3D, with Esc to exit. The previous selection no longer drives the toolbar.
2. **00:30.27 · [f0924](cabinet-reel/f0924.jpg)** — Click in the clear left space above the shoe group. A drawer labelled **gaveta** and a top board labelled **prateleira** appear together. The right bay still reads 186.4. Left clear height is now 151.6. There is no separate click for the cap.
3. **00:31.03** — Repeat on the right. Both stacks now match. Placement mode ends around 31.70.
4. **00:32.30 and 32.77** — Select left, then add right. The shared strip shows a drawer glyph, count 1, height 18,0 and trash. **00:33.77 · [f1018](cabinet-reel/f1018.jpg)** — Increment once. Each side now contains two 18 cm drawer faces under one cap. Both clear spaces above become 133.6. The selection clears around 34.33.
5. **00:35.47–40.06 · [f1120](cabinet-reel/f1120.jpg)** — The recording pans right across the same workspace. Front elevation, section and plan already reflect the cabinet. The narrator describes automatic updates. There is no manual refresh, export or view-switch action here. Two width warnings are already visible.

### 00:40.06–00:53.16 · Set one shelf by its clear gap, then match its neighbour

1. **00:41.73** — Select the second add icon, **Prateleira**. **00:43.20** — Click high in the **right** bay. A horizontal shelf spans just that bay. The 133.6 opening is now a 30.0 top space, a board and 101.8 below. The left bay stays unchanged. Tool highlighting ends near 43.53.
2. **00:44.7–45.0** — Target the vertical 30,0 dimension itself. The pointer changes over the text. A small horizontal input appears over the label with a red outline and selected blue text. There is no trip to a property panel.
3. **00:46.00–46.27** — Replace the value with 35. As editing ends the shelf moves **down** 5 cm. The upper clearance grows to 35.0 and the lower shrinks to 96.8. The cabinet height and drawer stack stay fixed. This edits a space measured from above, not an absolute shelf elevation from the floor.

| Shelf appears | Select the gap value | Result after entering 35 |
| --- | --- | --- |
| ![Shelf with 30 above and 101.8 below](cabinet-reel/f1300.jpg) | ![Inline field over a rotated dimension](cabinet-reel/f1350.jpg) | ![Shelf moved down with 35 above and 96.8 below](cabinet-reel/f1400.jpg) |

4. **00:48.77** — After changing the viewing angle, select the right shelf. It turns red. The toolbar includes a count stepper at 1, a faint lower arrow, a dotted symbol, several contents pictograms, a horizontal arrow between stops and a bin.
5. **00:49.80** — Activate the horizontal arrow. The source stays red, the shelf tool lights again, and the prompt asks for another opening at the same height. The presenter calls this extending to the first upright.
6. **00:51.00** — Click across the divider in the **left** opening. The other bay gains a matching shelf. Both display 35.0 above and 96.8 below. The divider remains visible. Later each shelf accepts a different object. The recording does not establish permanent alignment constraints, board continuity or how a blocked target behaves.

| Choose the extend command | Target the other opening | Matched clearances |
| --- | --- | --- |
| ![Pointer on the horizontal arrow between stops](cabinet-reel/f1493.jpg) | ![Red shelf is retained as the source](cabinet-reel/f1515.jpg) | ![Two aligned shelf spans separated by an upright](cabinet-reel/f1542.jpg) |

### 00:53.16–01:01 · Attach hanging rails and change the distance below each shelf

1. **00:53.77** — Select the hanger, fourth in the add row. The view moves while placement remains active. He calls these **cabideiros**. Place in the right middle opening around 55.56, then in the left around 56.40. Each slim horizontal rail sits 15 cm below its shelf. [Both rails at f1695](cabinet-reel/f1695.jpg). The tool returns to neutral near 56.53.
2. **00:57.30–58.53 · [f1720](cabinet-reel/f1720.jpg)** — Target the left 15,0 offset and type 10. **00:59.93–01:00.83** — Repeat independently on the right. Both rails move up by 5 cm. The 96.8 clear opening remains the same. The rod lives inside it without splitting it into two shelf-sized spaces.
3. Compare this to the paired count edit. Two stacks changed together via one quantity input. Here the presenter edits two dimension labels separately. The clip never demonstrates editing a shared dimension across a selection.

### 01:01–01:31 · Dress the model and inspect a moving drawer

| Time | Target and action | Visible result |
| --- | --- | --- |
| 01:01–01:06.72 | He explains that the drawing will read better with contents. Select the left rail at 01:03.70, add the right at 01:04.53, then use the [shirt icon](cabinet-reel/f1945.jpg) around 01:05.80. | Both rods turn red on selection. The short strip offers a shirt and trash. [Hangers and clothes](cabinet-reel/f2040.jpg) fill both spans in fine grey outlines, with varied lengths. No individual garment placement. |
| 01:09.33–01:13.82 | Select the left rack group, then the right around 01:10.03. Choose the [shoe icon](cabinet-reel/f2145.jpg) around 01:11.80. | Four rack surfaces highlight together. Shoes appear across both levels on both sides in one operation. The presenter calls these representations. |
| 01:14.10–01:18.88 | Cut closer, hover the fronts and right-click the upper drawer of the **right** stack around 01:15.3. The camera moves closer and above. | A single drawer translates outward. The lower one and opposite stack stay put. [The exposed tray](cabinet-reel/f2325.jpg) has divided organizer cells and small rolled or folded objects. He points out the organizers. He never designs their compartments here. |
| 01:18.97–01:23.78 | Cut back to a closed drawer and empty upper shelves. Select the right shelf around 01:21.33. Choose the [box pictogram](cabinet-reel/f2474.jpg) around 01:22.67. | Two textured organizer bins appear side by side above the right shelf. No separate position or count entry appears. |
| 01:24.60–01:26.18 | Select the left shelf, then choose the [cushion symbol](cabinet-reel/f2560.jpg) around 01:26.03. | Two stacked pillows appear at left. The bins stay at right. Matched heights allow independent contents. |
| 01:26.52–01:31 | Orbit the [completed model](cabinet-reel/f2690.jpg) while describing the result. | The middle upright, two shelf spans, two rails, four drawers and four racks remain visible. Fronts stay hidden. The thin dressing lines let the eye follow the structure. |

**Continuity warning.** The close-up at 01:14 already contains the pillows and bins featured later. The cut back removes them and closes the drawer. There is no evidence of an automatic shelf-fill rule, undo, or a particular closing gesture. Adding contents is demonstrated. Removing those contents by pressing the same icon again is unverified.

### 01:29.96–01:39.48 · Read drawings and add a section cut

A **bay** (vão) is a physical open space inside the wardrobe. A **Corte** is a drawing cut through it. The plus beside Corte adds a view, not an upright or a new cabinet bay.

1. **01:32.23 · [f2800](cabinet-reel/f2800.jpg)** — The adjacent drawing area reappears. **Vista frontal** has Com portas and Sem portas, with the latter dark and active. The left pillows, right bins, hanging clothes and rack contents also appear as subdued 2D symbols. **Corte A** reads 50.4 cm and cuts through the left bay. The side section shows pillows at the top.
2. **Planta** shows a 200 cm run, two 97.3 cm clear spans, 60 cm depth, heavy panel outlines, four dashed swing arcs and reference markers A and 01. Portas is still off in 3D. The plan height badge reads 90.0 cm, then 50.0 around 01:34.13. A separate plus is visible beside this badge. The edit causing the change is unclear.
3. **Avisos** lists one warning per bay, each marked with a slim red line and a bay number. Both explain that 97.3 cm drawers exceed 90 cm, may put strain on the slides, and suggest a vertical support. The presenter continues to the sheet. This is an advisory in this template. It does not establish a universal manufacturing limit.
4. **01:35.70** — Click **+ beside Corte**. A red vertical dashed cutting line follows horizontal pointer movement across the plan. The cursor becomes a horizontal double arrow. Aim into the right bay.
5. **01:37.50** — Place the line. **B** appears as an active red tab with ×, A remains available, and a B marker appears below the plan. The section now shows a bin in place of the pillow profile. A short message indicates the cut can be moved by dragging. He identifies it as B. No subsequent drag or deletion is demonstrated.
6. **01:40.70 · [f3021](cabinet-reel/f3021.jpg)** — A tooltip gives B's location as **169.7 cm from the left**. The pointer moves to Prancha. Read this as a cut position across the width, independent of plan height.

| Before placement | After placement |
| --- | --- |
| ![Dashed red cut guide in the right bay](cabinet-reel/f2924.jpg) | ![Cut B tab and right-hand section, with A still available](cabinet-reel/f2950.jpg) |

### 01:39.74–01:58.20 · Arrange and print the sheet

1. **01:41.50** — Click the red **Prancha** button. A white landscape sheet with a fine inset border appears over a darker surround. The presenter says it was generated automatically. [Initial layout](cabinet-reel/f3080.jpg). **Organizar automático** is briefly visible above the sheet.
2. The six captions identify a front with doors, a front without doors, sections A and B, plan and isometric perspective. The fronts show different information about the same cabinet. The isometric emphasizes construction and dimensions, omitting the decorative clothes and bins seen in the working perspective. The drawings have individual scale captions.
3. **01:43.77–01:45.20** — Drag the isometric from the crowded right side near B down and left into open space next to the plan. A red dashed rectangle bounds the moving view and a four-way cursor indicates movement. After release the top row reads closed front, open front, A. Below, the plan sits left, the isometric centrally and B at right above the title area. **Inverter** appears on hover. Its effect is untested.
4. The title block shows **Armário**, **Medidas** 200,0 × 60,0 × 220,0 cm (width, **depth**, height), **Folha** A3, 420 × 297 mm, **Configuração** four swing doors and two shelves, scale 1:25 and units. The two shelves in the summary are consistent with the two upper spans. Do not infer that every board labelled prateleira counts as a separate user-placed shelf.
5. **01:46.18–01:49.72 · [f3290](cabinet-reel/f3290.jpg)** — He points to **Imprimir ou salvar PDF** with a printer symbol. The close × is separate. He describes printing or saving a PDF. No print dialog, file or completed export appears. **01:50.10–end** — He remarks on the result, says the template will be available to students and invites viewers to follow. The reel ends with branding.

| Moving the isometric | After release |
| --- | --- |
| ![Dashed drag bounds over the sheet](cabinet-reel/f3136.jpg) | ![Rearranged six-view sheet with hover affordance](cabinet-reel/f3170.jpg) |

## Dimension ledger

All values below are **centimetres** unless stated. The editor uses a decimal comma. This table uses decimal points. Read one bay from the base upward. Each placement affects only the target until the second placement or an explicit group action.

| State | Left clear height | Right clear height | What changed |
| --- | ---: | ---: | --- |
| Fronts hidden | 211.4 | 211.4 | Baseline between visible inside faces |
| First left shoe rack | 206.4 | 211.4 | First rack takes 5.0 |
| One per side | 206.4 | 206.4 | Second placement affects the other bay |
| Two per side | 186.4 | 186.4 | Additional rack consumes 20.0 including intervening space |
| Left drawer group | 151.6 | 186.4 | First drawer assembly consumes 34.8 |
| Both drawer groups | 151.6 | 151.6 | Matching assembly on right |
| Two drawers per side | 133.6 | 133.6 | Second drawer consumes 18.0 per bay |
| Upper shelf at right | 133.6 | 101.8 | 30.0 clear above right shelf |
| Right gap edited | 133.6 | 96.8 | 35.0 clear above right shelf |
| Extend to left | 96.8 | 96.8 | 35.0 above each, equal lower openings |
| Rod offsets 15 → 10 | 96.8 | 96.8 | Only the distance below the shelf changes |

**Cross-checks, not a construction specification.** 35 + 1.8 + 96.8 = 133.6. Two 97.3 spans plus three 1.8 uprights sum to 200. The first drawer assembly's 34.8 is consistent with 15 + 18 + 1.8. The display supports an 18 mm board interpretation, but does not prove every panel thickness, attachment detail or clearance rule. The two 3 cm differences in drawer height also account for the teaser's 6 cm larger middle space.

## Visual and interaction reference

| Region | What the designer sees | What changes during use |
| --- | --- | --- |
| Header | Warm pale background, small red rounded square containing a white wire cube, bold black Marcenaria. Object and unit dropdowns, a curved arrow and circular arrows, then a red Prancha button with a white sheet icon. | Armário and “m · cotas em cm” remain displayed. The dropdown contents and two arrow actions are never shown. |
| Work surface | Large softly rounded, fine-bordered viewport at left. Smaller bordered drawings to the right, then a wide plan and stacked warnings. Little decoration. | The reel crops and pans across a desktop workspace. It never demonstrates a mobile layout or a switch between editor pages. |
| Upper left of viewport | Three compact, vertically stacked L/H/P fields with directional glyphs, two-decimal metres and small unit suffixes. Below them a 2 × 2 cluster of door-like pictograms, left column dark. | Controls stay screen-aligned during orbit. The four pictograms are visible without a demonstrated action. |
| Upper right | Five small outlined square buttons in one row. Left to right, drawer group, shelf, shoe rack, rail and a vertical panel-like icon. | Plus marks distinguish insertion tools from parts already in the model. The active tile is red. The fifth icon may be an upright but is never used. |
| Bottom corners | **Base** and **Portas** on the left, **Cotas** and **Textos** on the right. Pale chips with small red checked squares. | Only doors are explicitly switched. Cotas denotes dimensions and Textos labels. The effect of Base is unconfirmed. |
| Model | White panel faces, very thin dark contours, restrained hidden or dashed lines, red dimension strings with extension lines and ticks, small black part names attached to surfaces. | Perspective and foreshortening give depth. No realistic materials, cast shadows or lighting controls are demonstrated. Decorations use paler, thinner lines than the fitted parts. |
| Dimension text | Internal clear gaps and external sizes sit next to the geometry, often rotated vertically and shown to one decimal in cm. | A selected value becomes a horizontal text field in place. Red focus outline and blue text selection make replacement obvious. |
| Selection | White at rest, light coral under the pointer, opaque bright red when selected. Black or white pointers vary by operation. | Crosshair for placement, hand for buttons, text cursor for numeric replacement, horizontal resize cursor for a cut and four-way move for sheet layout. Selected parts remain distinguishable from the next hovered part. |
| Local tools | Short cream strip with rounded ends, faint border and shadow near the selection, above the model. Small white number controls and black line icons. | Follows the selected type. Count, dimensions, decoration, extend and delete appear only where relevant. The strip can temporarily obscure nearby geometry. |
| Feedback | Brief mode instructions, transient dark messages, small tooltips and persistent red-lined warnings. | Placement hints explain target and exit. Width warnings remain visible while the designer works. No blocking dialog is shown for the warnings. |

### What “add a section” means in this demonstration

| User intent | Target | Result in the model |
| --- | --- | --- |
| Make the cabinet wider | Overall L field | Door arrangement updates. Two internal bays are revealed when fronts disappear. A manual bay split is never shown. |
| Use the bottom space | Empty opening | A shoe group occupies the lower part, leaving an addressable space above. |
| Stack another kind of part | Space above the existing group | A drawer group appears with its own upper boundary. |
| Add one more to a stack | Selected group or matched pair of groups | The local count grows each group in place. |
| Divide a tall space | Point high in the opening | A shelf creates independently measured gaps above and below. |
| Match another bay | Source shelf, extend, target opening | A second span appears level with the first. |
| Hang clothes | Space under a shelf, then rail offset | A rail sits within the gap. It does not create another shelf boundary. |
| Explain intended use | Selected rail, rack or shelf | A host-specific symbol fills that part with representative objects. |
| Show a different cross-section | Corte +, then plan location | The drawing set gains another cut while the wardrobe stays intact. |

The critical distinction for a new designer is **where to click**. With an insertion tool active, empty space is a target. With no insertion tool active, an existing component is a target. A dimension is a third target with its own numeric action. The video does not demonstrate a generic “new section” form, arbitrary vertical splits, dragging a shelf to resize, or a library dragged onto the cabinet.

## CutPlan implications

These are proposed decisions for the next update. They are separate from observations of the reel.

1. **Start with the usable empty cabinet.** Show the current size and editable model immediately. Keep detailed materials, dimensions and construction options in the existing inspector. Avoid forcing a trip through the compartment tree before the first placement.
2. **Let the user point at the remaining space.** In both front and perspective views highlight the innermost eligible opening and preview the result, including its clear dimensions. Keep the chosen tool active for repeated clicks. Support Esc and an explicit Done action. Treat camera movement as navigation so an orbit cannot insert a part.
3. **Keep the adjustment attached to the thing it changes.** A floating control for two groups could read “2 each · 4 total”. Expose explicit multi-select for touch and keyboard. For mismatched quantities show a mixed state. Validate both bays before applying a group edit and undo them together.
4. **Edit the measured gap.** Highlight both reference faces when a gap gains focus. Accept the current display units, retain millimetres internally and recalculate the remainder only once. Use an explicit copy-at-height command for the adjacent bay. Show a reason if its geometry conflicts.
5. **Separate model edits, preview state and drawing layout.** Components affect fabrication. Clothes, shoes, pillows and example bins should stay outside manufacturing output unless deliberately specified as parts. Opening a front, hiding it, dragging a sheet view and placing a drawing cut must leave the part list unchanged.
6. **Make the quick path discoverable.** Provide text on hover and keyboard focus, accessible button names, a visible selected count and an Open action usable without right-click. Preserve existing panel actions. Show clearance or hardware advice alongside the affected bay and use actual hardware settings when available.

### Where to start in this repository

| Existing starting point | Suggested use and constraint |
| --- | --- |
| [Cabinet editor](../../src/components/furniture/cabinet-editor.tsx) and [3D viewport](../../src/components/furniture/cabinet-viewport.tsx) | Panel selection can already reveal its form path. Reuse this mapping for the optional inspector. Keep a separate target for empty openings. Right-click already routes through `onPanelContext`, so retain access to that menu when adding individual open actions. |
| [Cabinet drawing](../../src/components/furniture/cabinet-drawing.tsx) and [compartment geometry](../../src/lib/furniture/compartments.ts) | `calculation.openings` provides IDs, kind, position and clear size. Distinguish compartment, section and drawer records. Derive eligible residual space from the same geometry for 2D and 3D. A drawer interior should not accept another drawer stack by accident. |
| [Section allocation](../../src/lib/furniture/cabinet-allocation.ts) and [current configuration](../../src/components/furniture/cabinet-config.tsx) | Respect bottom-up section order, physical dividers, section minimums and zero as automatic allocation. A split must reserve board thickness exactly once. Preserve existing IDs and nested settings. Check whether a shoe rack needs a distinct construction model before treating it as a shelf. |
| [Automatic compartment sizing](../../src/lib/furniture/compartments.ts) | The current automatic path uses a 457.2 mm width target in its door calculation. The observed 1.2 m and 2 m examples do not establish the template's algorithm. Keep CutPlan's rule explicit and test the interaction with a known two-bay fixture. |

## CutPlan test cases

For a first prototype, prioritize tests 1–5. The example measurements assume a matching two-bay fixture with 18 mm boards and the clearances in the ledger. Different construction settings should produce their own consistent values.

| Test | Rehearsal | Pass condition |
| --- | --- | --- |
| 1. First interaction | Open a default wardrobe, edit width, hide doors. | No compulsory form. The front redraws and the cabinet retains its doors in the cut list. |
| 2. Repeat placement | Choose racks once, click left and right, exit, select both and increment. Repeat for drawers above them. | Four racks and four drawers. No duplicated cap, no manual width calculation, one undo reverses each grouped increment. |
| 3. Clear-space edit | Place a right shelf, change the top gap from 300 to 350 mm, extend left. | Both openings show 350 above and 968 below for the fixture. Divider is intact and each span can be selected separately. |
| 4. Offset edit | Place two rods and change each offset from 150 to 100 mm. | Each moves up 50 mm while openings, shelf heights and drawer positions remain fixed. |
| 5. Invalid target | Repeat placement over a filled region, then try a paired increase with insufficient room on one side. | Explain which target fails. Neither bay is partially edited. Cancel restores the last valid state. |
| 6. Inspection and dressing | Add clothes and shoes to both sides, bins right, pillows left. Open one drawer and one door. | The correct parts move independently. Preview actions leave physical dimensions, part identity and counts unchanged. |
| 7. Drawing consistency | Compare both fronts and plan, then place B at 1697 mm from the left. | A remains available. B resolves the right side. Hidden 3D fronts still have plan arcs. Both width warnings identify the correct bays if the demo warning threshold is configured. |
| 8. Sheet | Generate six views, move the isometric, preview output. | Scale, labels, view positions and title block remain legible and unclipped. Actual PDF output requires a separate test because the source stops at the button. |

**Unanswered by the reel** — exact selection modifiers, unselected-tool shortcuts, placement snapping or rounding, limits on repeated items, details of deleting a host, collision handling, resizing a populated cabinet, custom door counts, saving and restoring a project, undo history, manufacturing tolerances, hardware data, cut lists, nesting and CNC export. The recording supplies no evidence for those behaviours.
