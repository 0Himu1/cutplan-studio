# 2D measurement refinement

3 November 2026. Post-Phase-22 refinement; no new numbered phase.

The 2D front elevation, floor plan and right elevation follow the existing global display unit. Overall dimensions, panel titles and internal annotations use millimeters or inch/suta. Thickness remains millimeters. Changing the display unit does not change stored measurements.

Front elevations show clear compartment widths below the cabinet and section heights inside dashed section boundaries. Drawer, shelf, hanging and open sections retain their names and visual order. Nested sections use their actual calculated positions. Floor plans show compartment widths; right elevations show clear depth and inner height. Legacy casework shows its overall clear opening instead of inventing compartments. Tables retain overall dimensions without cabinet-interior labels.

The existing compartment construction traversal now emits optional opening measurements with its panel calculation. Annotations therefore share automatic height allocation, intentional empty space, horizontal divider deductions and door-frame clearance with the generated geometry. Drawer allocation heights are also retained in section titles. No database, snapshot schema, construction rules or panel geometry changes are required.

Very small sections use smaller labels; zoom in to inspect dense layouts. These drawings remain construction-review previews, not manufacturing approval.

Verification: 129 unit/database tests passed, including opening positions, section/divider height conservation, frame clearances and drawer allocations. Browser checks cover global unit switching, 2D annotations, elevations, light/dark screenshots and bounded mobile layout. Existing editor and notch views were also checked. Changes remain local until separately pushed.
