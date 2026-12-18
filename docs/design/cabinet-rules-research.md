# Cabinet construction rules — research and decisions, December 2026

This record follows the [October sourcebook review](cabinet-sourcebook-review.md). It lists the trade rules now in `src/lib/furniture/construction-rules.ts`, their sources, and whether each rule blocks a design or only warns. Every value is a proposed default. Nothing here is a manufacturing approval: `manufacturingApproved` stays `false`, and drilling is review-only.

## Why

When every product preset was run through the engine, it showed gaps that a workshop would hit on the first job:

- The 3-door wardrobe back (1464 × 1984 mm) never fits a 1220 × 2440 sheet, because backs were never split.
- Internal drawers behind hinged doors had no hinge spacers.
- Adjustable shelves bought no pins.
- Shelves spanned up to 864 mm with no sag check.
- Edge banding was never deducted from cut size.
- Hinges were counted by height only.
- External drawer faces stood proud of inset doors.

## Rules

| Rule | Value | Effect | Source |
| --- | --- | --- | --- |
| Back split | Split where the back exceeds usable stock. Prefer a joint over a main partition; otherwise use equal pieces with an H-profile joiner. | Automatic; note | Sheet sizes 1220 × 2440; common practice |
| Grooved back | Back = opening + 2 × (groove depth − 1 mm play). Groove 8 mm deep, 10 mm from the rear. Depth ≤ half the carcass board. | Option; error if too deep | [Wood Designer forum](https://wooddesigner.org/forum/polyboard/grooved-in-back/); common practice |
| Edge banding | Cut = finished − band thickness on each banded edge, when the workshop setting is on (no pre-milling). Banding length totals include 50 mm trim per edge. | Option | [Mozaik](https://mozaik.support.cyncly.com/hc/en-us/articles/43567545837585), [Microvellum](https://intercom.help/microvellum-knowledge-base/en/articles/14858858-edgeband-premill-settings-and-part-size-adjustment) |
| Slide length | Box depth snaps down to 250–600 mm in 50 mm steps. Slide = box depth. | Automatic; error under 250 mm | Standard slide lengths |
| Side-mount slides | 12.7 mm per side | Default | [Accuride side space](https://help.accuride-europe.com/knowledge/understanding-side-space) |
| Undermount runners | Inside width = opening − 42 mm. Sides ≤ 16 mm. Bottom recessed 13 mm. Box height ≤ opening − 21 mm. | Option; warn on thick sides | [Blum TANDEM](https://cdn.shopify.com/s/files/1/0709/8495/8225/files/Blum-Tandem-Plus-563H-Specs.pdf) |
| Hinge spacers | 25 mm per hinged side for internal drawers | Automatic; spacers bought | [Emuca spacer](https://www.emuca.com/drawers/concept-drawer/accessories-concept/lateral-spacer), [Salice](https://www.salice.com/downloads/2989/2532/Salice-Excessories-Pull-Out-spacers-assembly-instructions-ENG.pdf) |
| Shelf sag | About 700 mm for 18 mm particleboard/MDF under general load; × (t/18)^0.75; books × 0.85, light × 1.25; fixed shelves +20 %; 8 mm glass 800 mm | Warning | [CPA span tables](https://www.woodweb.com/knowledge_base/Free_Span_Limits_of_Cabinet_Shelving.html), [Sagulator](https://woodbin.com/?p=1249) |
| Hinge count | Max of the height rule (2 to 900, 3 to 1500, 4 to 2000, else 5) and the weight rule (2 to 6 kg … 7 to 32 kg) | Automatic | [Blum catalogue](https://publications.blum.com/2024/catalogue/ko/121) |
| Hinge positions | 100 mm from each end, others evenly spaced. Moved in 16 mm steps to stay 20 mm clear of fixed shelves on the hinge side. | Automatic; error if no clear position | Common practice |
| Leaf size | Hinged leaf > 600 mm wide: warning. Board leaf > 1800 mm tall: warning and a straightener is bought. | Warning | [Eagle Woodworking tolerances](https://eaglewoodworking.com/cabinet-doors/specs-and-tolerances); forums |
| Wardrobe rail | Centre support from 800 mm; required over 1000 mm | Support bought | [Hettich 25 mm tube](https://shop-diy.hettich.com/de_EN/Hettich/Cabinet-interior-fittings-%26-Accessories/Cabinet-tubes-%26-Cabinet-tube-bearing/Wardrobe-tube%2C-round%2C-%C3%98-25-x-1200-mm%2C-steel-chrome-plated/p/9120539) |
| Hanging space | Clear depth ≥ 530 mm. Drop below the rail ≥ 900 mm. Rail ≤ 1900 mm above the floor. | Warning | Neufert / Panero ergonomics |
| Anti-tip | Floor unit taller than 1500 mm, or with height/depth > 4 | Warning; straps bought | Common safety practice |
| Plinth rails | Plinth under a bottom wider than 900 mm gets a rear rail and cross rails under the main partitions | New cut parts | Common practice |
| Reach | Drawer top ≤ 1400 mm | Warning | Ergonomics |
| Line boring | 5 mm holes, 37 mm setback, 32 mm pitch; 35 mm hinge cups | Review schedule | [System 32](https://www.Wikipedia.com/wiki/System_32_(furniture)), [Häfele](https://cdn.shopify.com/s/files/1/0616/1711/1178/files/Hafele_20A-Series_20Clip_20Hinge_20Instructions_20Full_20and_20Half_20Overla.pdf) |
| Joint fittings | 2 per joint to 400 mm, 3 to 800 mm, then 4. Back fixings every 150 mm. | Review schedule | Common practice |

## Behaviour changes for saved designs

Older inputs keep their options. Recalculating them applies these fixes:

- Internal drawers behind hinged doors lose 50 mm of box width (two spacers).
- Drawer box depth snaps to a slide length.
- External drawer faces sit flush with inset doors, and span side and partition edges in overlay mode.
- Oversized backs split.
- Wide plinths gain rails.
- Schedules gain pins, spacers, supports, straps and fittings.

`ENGINE_VERSION` stays `cabinet-review-1.0.0`: the Supabase snapshot validators (`supabase/migrations/202610220005_cabinet_designs.sql` and later) pin that string. Bumping it needs a new migration and a re-issued commerce policy. That is a separate, approved database change.

## Not yet covered

- Board kind comes from the catalog only as a name. Sag and door weight assume particleboard (the weakest common board) until the catalog carries a board kind and density.
- Notched shelves keep their notch positions when edge banding is deducted. The notch dimensions are not reduced.
- Drilling points for slides and shelf pins are described in notes, not as coordinates. Nothing reaches G-code.
