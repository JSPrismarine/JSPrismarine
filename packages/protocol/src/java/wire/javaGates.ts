/**
 * Every Java Edition protocol fork in the wire format, in one file, as `bedrock/wire/wireGates.ts`
 * holds Bedrock's.
 *
 * Java numbers its releases and its snapshots on two scales: a release counts up from 1, and a
 * snapshot, pre-release or release candidate has bit 30 set and counts up on its own. A gate
 * holds a bound on each, so the release a preview becomes keeps the fields its preview added.
 */
import type { WireGate } from '../../bedrock/wire/wireGates';
import { frozen } from '../../wire/frozen';

/** The bit a snapshot's protocol number has set. */
const SNAPSHOT_BIT = 0x4000_0000;

/**
 * A gate admitting a field from a release on, and from a snapshot on.
 * @param release - The first release number with the field, one past the last release without it.
 * @param snapshot - The first pinned snapshot number with the field.
 * @param reason - Why the wire branches here.
 * @returns The gate.
 */
export const javaSince = (release: number, snapshot: number, reason: string): WireGate =>
    frozen({
        reason,
        includedAt: (version: number) => ((version & SNAPSHOT_BIT) === 0 ? version >= release : version >= snapshot)
    });

/**
 * The fields 26.4 added or reshaped, first measured in 26.4 Release Candidate 1 (1073742176). The
 * release number is one past 26.3's 777, since 26.4 takes the next one.
 */
export const SINCE_26_4 = javaSince(778, 1_073_742_176, 'changed in Java Edition 26.4');

/** The other half of a layout change at 26.4: the field as 26.3 and earlier wrote it. */
export const UNTIL_26_4: WireGate = frozen({
    reason: 'superseded in Java Edition 26.4',
    includedAt: (version: number) => !SINCE_26_4.includedAt(version)
});
