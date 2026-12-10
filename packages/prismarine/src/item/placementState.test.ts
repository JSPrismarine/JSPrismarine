import { SINCE_ROUNDED_MTH_TRIG } from '@jsprismarine/math/javaMth';
import { describe, expect, it } from 'vitest';

import { pistonPlacementFacing } from './placementState';

describe('pistonPlacementFacing', () => {
    it('faces away from the direction nearest the look', () => {
        expect(pistonPlacementFacing(90, 0)).toBe('east');
        expect(pistonPlacementFacing(0, 0)).toBe('north');
        expect(pistonPlacementFacing(0, 80)).toBe('up');
    });

    it('faces the same way under every release off a tie', () => {
        // 26.3 and 26.4 share `PistonBaseBlock.getStateForPlacement` and `orderedByNearest`; only
        // the sine table differs, which moves no look clear of a tie.
        for (const dataVersion of [SINCE_ROUNDED_MTH_TRIG - 1, SINCE_ROUNDED_MTH_TRIG]) {
            expect(pistonPlacementFacing(30, 0, dataVersion)).toBe('north');
            expect(pistonPlacementFacing(-120, 10, dataVersion)).toBe('west');
            // A diagonal look 40 degrees down is nearer down than either horizontal direction,
            // where a rule that turns vertical only past 45 degrees of pitch would face it sideways.
            expect(pistonPlacementFacing(45, 40, dataVersion)).toBe('up');
            expect(pistonPlacementFacing(135, -38, dataVersion)).toBe('down');
        }
    });

    it("settles a look exactly between two directions with the world's release's sine table", () => {
        // A look at 45 degrees, halfway between south and west: 26.3's truncating `Mth.sin` finds
        // west nearer and 26.4's rounding one south.
        expect(pistonPlacementFacing(45, 0, SINCE_ROUNDED_MTH_TRIG - 1)).toBe('east');
        expect(pistonPlacementFacing(45, 0, SINCE_ROUNDED_MTH_TRIG)).toBe('north');
    });
});
