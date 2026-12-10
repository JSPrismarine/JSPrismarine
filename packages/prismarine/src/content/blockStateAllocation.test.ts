import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { buildServerContent } from './ServerContent';

// The digest covers the complete pinned stack, Java tags and all, which only the real-data jobs
// have. A build without them gets another digest: the cause of #3062, where the unit job ran this
// file before it carried the tag.
describe('resolved block state allocation', { tags: ['real-data'] }, () => {
    // Building the whole vanilla stack takes most of the default 20 s budget on its own.
    it('keeps the vanilla state digest unchanged', { timeout: 60_000 }, () => {
        const built = buildServerContent();

        // A missing pack member changes the digest too, so name it instead of reporting a mismatch.
        const missing = built.diagnostics.filter(({ code }) => code === 'pack.missing').map(({ message }) => message);
        expect(missing, 'the digest needs the complete pinned stack').toEqual([]);

        const states = built.blocks.states.map(({ runtimeId, values, permutations, tags, javaTags, content }) => ({
            runtimeId,
            values,
            permutations,
            tags,
            javaTags,
            flags: content.flags
        }));
        const digest = createHash('sha256').update(JSON.stringify(states)).digest('hex');

        // Captured from the complete pinned stack. Re-captured when the block families took over
        // the lamp, sponge, concrete powder, cactus and button rules, which changed their flags,
        // and when water and lava stopped taking random ticks, which cleared their flag, and
        // when the catalog moved to 1.26.60, which added three blocks and gave fire, redstone
        // wire and chorus plants their connection states, and when the climbing family took a
        // random tick to grow twisting and weeping vines, which sets its blocks' flag, and when
        // the overlay gave each per-state light level a permutation and every family took
        // `onPlace` for a pillar block's axis, which adds permutations and sets that flag, and
        // when the overlay gave each per-state light dampening a permutation too, and when copper
        // torches and lanterns moved to the torch and lantern families, and when the rails took a
        // scheduled tick for the detector rail, which sets their flag, and when the three command
        // blocks moved from the inert family to their own, whose hooks set their flags, and when
        // the bubble column joined the liquid family and the sulfur spike the dripstone family,
        // so both break without their support, and when the dripstone family took a scheduled
        // tick and a placement guard for its falling stalactites and the lantern family a
        // placement and its guard for hanging, and when huge mushroom blocks, mangrove roots and
        // chains left the plant and climbing families for the plain block, which holds no hooks
        // that set a flag, and when the bamboo and kelp blocks did the same and the bamboo shelf
        // joined the other shelves, and when every family with an `onPlace` or neighbor rule
        // took the `survivesPlacement` check, and when the ore family took a use, a step and a
        // random tick for the redstone ores and the egg family a use for the dragon egg, and when
        // the copper chests joined the container family, which took a random tick and a neighbor
        // rule for them, and when the tripwire joined the redstone family under its Bedrock name,
        // and when the egg family took a place and a scheduled tick for the sniffer egg and the
        // flora family the same for frogspawn, and when the lightning rods took a family of their
        // own that weathers them, and when the catalog moved to 1.26.70, which added 28 blocks,
        // dropped the disc press and gave repeaters their lock and scaffolding its bottom, and
        // when the ice crystal joined the dripstone family and the packed ice bricks and chiseled
        // packed ice left the ice family for the plain block, and packed, blue and brittle ice
        // for the glass family, and when the icicle took the dripstone family's placement and
        // random tick, brittle ice cracked under what stands on it, and the 1.26.70 slabs, stairs
        // and walls took their kind's shape.
        expect(digest).toBe('737e0a5e2c62a8d53add6bbfbf9cdabd125f8c4989d76dab4e6972f71ac5db53');
    });
});
