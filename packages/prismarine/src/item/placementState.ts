/**
 * The state a block goes down in when a player places it, as the server decides it: Java's
 * `getStateForPlacement` where `@jsprismarine/block-behaviors` copies it, and otherwise the
 * block's default states turned by its `minecraft:placement_direction` trait and the special
 * cases below, with the half a slab or a stair takes from where the click landed.
 *
 * It is its own module so the parity suite can place a block the way the server does without a
 * player or a world, over the placement vectors Java recorded.
 */
import type { BlockFace, BlockStateValue, FaceLocation } from '@jsprismarine/blocks';
import { facingFromYaw, opposite } from '@jsprismarine/block-behaviors';
import type { PlacementInput } from '@jsprismarine/block-behaviors/rules/javaPlacement';
import {
    placedStateOf,
    stackedStateOf,
    stacksOnto,
    withClickedHalf
} from '@jsprismarine/block-behaviors/rules/javaPlacement';
import { bedrockBlockStates } from '@jsprismarine/mapping';

import type { ServerContent } from '../content/ServerContent';

/** Blocks whose Java placement state faces away from their support. */
const TORCH_BLOCKS = new Set([
    'minecraft:torch',
    'minecraft:redstone_torch',
    'minecraft:soul_torch',
    'minecraft:copper_torch'
]);

/** The block's default states, with placement-facing states set from the player's view. */
const placementStatesOf = (
    content: ServerContent,
    identifier: string,
    rotation: { readonly yaw: number; readonly pitch: number },
    face: BlockFace
): Record<string, BlockStateValue> => {
    const type = content.blocks.types.get(identifier);
    if (type === undefined) return {};

    const trait = type.definition.description.traits.find(
        (candidate) => candidate.name === 'minecraft:placement_direction'
    );
    const states: Record<string, BlockStateValue> = { ...type.state().values };

    const enabledStates = new Set(trait?.enabledStates ?? []);
    const offset = trait?.parameters.y_rotation_offset;
    const yRotationOffset = typeof offset === 'number' && Number.isFinite(offset) ? offset : 0;
    const yaw = rotation.yaw - yRotationOffset;
    const facing = Math.abs(rotation.pitch) > 45 ? (rotation.pitch < 0 ? 'up' : 'down') : facingFromYaw(yaw);

    if (identifier === 'minecraft:piston' || identifier === 'minecraft:sticky_piston') {
        // Java pistons point opposite the nearest direction the player looks. Convert that
        // Java-facing state through the block-specific table; Bedrock's legacy piston values
        // reverse horizontal directions but keep up and down as written.
        Object.assign(states, bedrockBlockStates(identifier, { facing_direction: opposite(facing) }));
    } else if (TORCH_BLOCKS.has(identifier)) {
        // A wall torch's Java facing points away from its support, while the click face already
        // names that direction. `bedrockBlockStates` translates the two editions' opposing
        // state vocabularies before the behavior hook checks the support block.
        if (face !== 'down') {
            const torchFacing = face === 'up' ? 'top' : face;
            Object.assign(states, bedrockBlockStates(identifier, { torch_facing_direction: torchFacing }));
        }
    } else {
        if (
            enabledStates.has('minecraft:cardinal_direction') ||
            enabledStates.has('minecraft:corner_and_cardinal_direction')
        ) {
            states['minecraft:cardinal_direction'] = facingFromYaw(yaw);
        }

        if (enabledStates.has('minecraft:facing_direction')) states['minecraft:facing_direction'] = facing;
    }

    if (enabledStates.has('minecraft:sixteen_way_rotation')) {
        const step = Math.round(yaw / 22.5);
        states['minecraft:sixteen_way_rotation'] = ((step % 16) + 16) % 16;
    }

    return states;
};

/** What a placement needs beyond Java's own input: where on the clicked face the click landed. */
export interface PlacementStateInput extends PlacementInput {
    readonly faceLocation: FaceLocation;
}

/**
 * The block and states a held block goes down as, or null where the placement is refused.
 *
 * @param content - The server's content, whose block types hold each block's placement trait.
 * @param held - The Bedrock block the held item places.
 * @param input - Where it goes, the face clicked and where on it, the look and the sneak.
 */
export const placementStateOf = (
    content: ServerContent,
    held: string,
    input: PlacementStateInput
): { readonly identifier: string; readonly states: Record<string, BlockStateValue> } | null => {
    // A slab, a candle or snow put where the same block stands takes more of it, as Java's
    // `getStateForPlacement` reads the block already there.
    const existing = input.world.getBlock(input.position);
    if (existing !== undefined && stacksOnto(existing, held, input)) {
        const stacked = stackedStateOf(existing);
        if (stacked !== undefined) return stacked;
    }
    const rotation = { yaw: input.yaw, pitch: input.pitch };
    // Java's `getStateForPlacement`: which way the block faces, whether it goes on a wall, and
    // whether it can go here at all. A block no rule there decides keeps the states the trait
    // and the special cases above give it.
    const decided = placedStateOf(held, placementStatesOf(content, held, rotation, input.face), input);
    if (decided === null) return null;
    return {
        identifier: decided?.identifier ?? held,
        states: withClickedHalf(
            decided?.states ?? placementStatesOf(content, held, rotation, input.face),
            input.face,
            input.faceLocation
        )
    };
};
