# P15 · Deeper base with shallow upper cabinets

**Implemented after approval.** The original design is below. The delivered version also includes optional towers and rounded shelf kits, a 20 mm worktop, recess linings, a base lift and a crown within total height. See [D23–D25](tracker.md#decision-log). The studio tests cover the project input contract and sheet plan locally. Supplier pricing, live database storage and fabrication approval are separate checks.

## Original design

Use a full-depth base and a shallower upper run with a shared back plane. Leave a clear full-width gap between them. Use one design in the editor, one overall height and a rectangular home footprint at the base depth. Keep free-standing towers and curved shelves separate under P17 and P20.

An alternative is to notch the full-height side panels and every partition. That keeps a single frame but interrupts the work surface, forces matching bay widths and requires new cut contours. Two runs allow a centre drawer bank below four glazed doors, as in D23. They also allow a microwave to sit across the line between two base bays.

## Dimensions and outputs

- Base height includes the plinth and existing top panel. Upper height equals overall height minus base height and the clear gap. Upper depth must be positive, smaller than the base and sufficient for the selected doors and shelves.
- Keep independent compartment widths, door spans, drawer clearances, backs and hardware for the two runs. Each must calculate cleanly alone. Use stable, separate panel IDs and transform upper positions and boring lines into cabinet coordinates once.
- Treat the upper run as wall mounted. Show its mounting requirements. Do not imply that the open gap carries weight. A worktop in stone and mirrored splash panels remain separate decisions.
- Merge schedules and report each panel once. Use the combined strip length for one driver. Put recess lighting under the upper run. Keep fittings and glass outside the sheet list.
- The editor, measured drawings, previews, exports and apartment view must agree on both depths and the clear gap. Preserve old single-depth designs without adding defaults or silently converting them.

## Acceptance checks

1. Rebuild D23 with a three-bay base and four upper doors. Verify a clear counter and an uninterrupted gap, with no upright through the opening.
2. Test a shallow glass upper over a deep drawer base, including hinge and slide clearances. Check combined sheet counts, hardware, both export formats and the saved design after reload.
3. Reject impossible heights, equal or greater upper depth, unsupported mounting and incompatible corner returns. Check that changing upper widths preserves base overrides.
4. Before enabling saves, test the project snapshot validators, home dimensions, cost review and migration requirements. Leave existing designs and the pinned engine version unchanged.
