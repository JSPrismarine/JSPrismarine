/**
 * What a hopper reads of a live world, for {@link import('./hopper').pushItemsTick}.
 *
 * One {@link HopperPass} serves one hopper's tick. It reads each container once, keeps the slots the
 * tick moves items through in memory, and {@link HopperPass.commit} writes the containers that
 * changed back to their block entities, so the next hopper to tick reads what this one left.
 */
import { slotsOf } from '@jsprismarine/block-behaviors';
import type { WorldActions } from '@jsprismarine/block-behaviors';
import type { HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, bedrockBlockSupportOf } from '@jsprismarine/mapping';

import type { ServerContent } from '../content/ServerContent';
import type { ContentItemDrop, ContentPosition } from '../content/world/adapter';
import { inSuckBox } from '../entity/data/itemHopper';
import { halvesOf } from '../inventory/containerStore';
import { maxStackSizeOf } from '../item/Item';
import { isCookingStation, isFurnaceFuel } from './cooking';
import type { HopperBlock, HopperClock, HopperContainer, HopperFace, HopperItemEntity, HopperWorld } from './hopper';

/** The bare name of a namespaced identifier: `minecraft:chest` is `chest`. */
const bareName = (identifier: string): string => identifier.replace(/^[^:]*:/, '');

/**
 * The containers every slot of which takes any item through any face: Java's plain `Container`
 * block entities. The copper chests are matched by suffix, waxed and weathered alike.
 */
const PLAIN_CONTAINERS: ReadonlySet<string> = new Set([
    'chest',
    'trapped_chest',
    'barrel',
    'dispenser',
    'dropper',
    'hopper'
]);

/** The block tag whose full blocks still let items through to the hopper under them. */
const DOES_NOT_BLOCK_HOPPERS = 'minecraft:does_not_block_hoppers';

/** `#minecraft:does_not_block_hoppers` as vanilla lists it, for content that does not load the tag. */
const VANILLA_DOES_NOT_BLOCK_HOPPERS: ReadonlySet<string> = new Set(['minecraft:beehive', 'minecraft:bee_nest']);

/** How far from the hopper's center, across, an item in its suck box can lie. */
const SUCK_QUERY_RADIUS = 1;

/** The directions a hopper can face, by Java's `facing` value. */
const HOPPER_FACINGS: Readonly<Record<string, HopperFace>> = {
    down: 'down',
    north: 'north',
    south: 'south',
    west: 'west',
    east: 'east'
};

/**
 * The direction a quarter turn counterclockwise on the horizontal plane.
 *
 * @javaSource Direction.getCounterClockWise()Lnet/minecraft/core/Direction;
 */
const COUNTER_CLOCKWISE: Readonly<Record<string, HopperFace>> = {
    north: 'west',
    west: 'south',
    south: 'east',
    east: 'north'
};

const FURNACE_INPUT = 0;
const FURNACE_FUEL = 1;
const FURNACE_RESULT = 2;

/**
 * The slots each face of a furnace leads to.
 *
 * @javaSource AbstractFurnaceBlockEntity.SLOTS_FOR_UP
 * @javaSource AbstractFurnaceBlockEntity.SLOTS_FOR_DOWN
 * @javaSource AbstractFurnaceBlockEntity.SLOTS_FOR_SIDES
 */
const FURNACE_SLOTS: Readonly<Record<HopperFace, readonly number[]>> = {
    up: [FURNACE_INPUT],
    down: [FURNACE_RESULT, FURNACE_FUEL],
    north: [FURNACE_FUEL],
    south: [FURNACE_FUEL],
    west: [FURNACE_FUEL],
    east: [FURNACE_FUEL]
};

const BUCKET = 'minecraft:bucket';
const WATER_BUCKET = 'minecraft:water_bucket';

/** What a container's slots accept, by the kind of block entity it is. */
interface SlotRules {
    slotsForFace(face: HopperFace, size: number): readonly number[];
    canPlaceItem(slot: number, item: ContentItemDrop, held: (slot: number) => ContentItemDrop | undefined): boolean;
    canTakeItem(slot: number, item: ContentItemDrop, face: HopperFace): boolean;
}

const allSlots = (size: number): number[] => Array.from({ length: size }, (_, slot) => slot);

const PLAIN_RULES: SlotRules = {
    slotsForFace: (_face, size) => allSlots(size),
    canPlaceItem: () => true,
    canTakeItem: () => true
};

/**
 * A shulker box takes any item but another shulker box, through any face.
 *
 * @javaSource ShulkerBoxBlockEntity.canPlaceItemThroughFace
 */
const SHULKER_RULES: SlotRules = {
    slotsForFace: (_face, size) => allSlots(size),
    canPlaceItem: (_slot, item) => !bareName(item.identifier).endsWith('shulker_box'),
    canTakeItem: () => true
};

/**
 * A furnace takes what it cooks through its top and fuel through its sides, and gives up its result
 * and an emptied bucket through its bottom.
 *
 * @javaSource AbstractFurnaceBlockEntity.canPlaceItem
 * @javaSource AbstractFurnaceBlockEntity.canTakeItemThroughFace
 */
const furnaceRules = (content: ServerContent): SlotRules => ({
    slotsForFace: (face) => FURNACE_SLOTS[face],
    canPlaceItem: (slot, item, held) => {
        if (slot === FURNACE_RESULT) return false;
        if (slot !== FURNACE_FUEL) return true;
        return (
            isFurnaceFuel(content, item.identifier) ||
            (item.identifier === BUCKET && held(FURNACE_FUEL)?.identifier !== BUCKET)
        );
    },
    canTakeItem: (slot, item, face) =>
        face !== 'down' || slot !== FURNACE_FUEL || item.identifier === WATER_BUCKET || item.identifier === BUCKET
});

/** The rules for the container a block is, or undefined for a block a hopper cannot use. */
const rulesOf = (content: ServerContent, identifier: string): SlotRules | undefined => {
    const name = bareName(identifier);
    if (PLAIN_CONTAINERS.has(name) || name.endsWith('copper_chest')) return PLAIN_RULES;
    if (name.endsWith('shulker_box')) return SHULKER_RULES;
    if (isCookingStation(identifier)) return furnaceRules(content);
    return undefined;
};

/** Java's state for a Bedrock block, or undefined for one that maps to none. */
const javaPropertiesOf = (block: HookBlock): Readonly<Record<string, string>> | undefined => {
    const mapped = bedrockBlockStateToJava(block.identifier, block.states);
    return mapped.kind === 'mapped' ? mapped.java.properties : undefined;
};

/** The step from one position to a horizontal neighbor, or undefined for any other. */
const directionBetween = (from: ContentPosition, to: ContentPosition): HopperFace | undefined => {
    if (from.y !== to.y) return undefined;
    if (to.x === from.x + 1 && to.z === from.z) return 'east';
    if (to.x === from.x - 1 && to.z === from.z) return 'west';
    if (to.z === from.z + 1 && to.x === from.x) return 'south';
    if (to.z === from.z - 1 && to.x === from.x) return 'north';
    return undefined;
};

/**
 * The two halves of a double chest in the order Java's compound container reads them: the right
 * half first, which is the one whose other half lies counterclockwise from its facing.
 *
 * @javaSee ChestBlock.getBlockType
 * @javaSee ChestBlock.getConnectedDirection
 */
const javaChestOrder = (
    world: WorldActions,
    halves: readonly ContentPosition[],
    identifier: string
): readonly ContentPosition[] => {
    const [first, second] = halves;
    if (first === undefined || second === undefined) return halves;
    const block = world.getBlock(first);
    const facing = block === undefined ? undefined : javaPropertiesOf({ ...block, identifier })?.['facing'];
    const left = facing === undefined ? undefined : COUNTER_CLOCKWISE[facing];
    if (left === undefined) return halves;
    return directionBetween(first, second) === left ? [first, second] : [second, first];
};

/** One container a pass read, its slots kept in Java's order. */
class StagedContainer implements HopperContainer {
    public readonly size: number;
    private readonly slots: (ContentItemDrop | undefined)[];
    private readonly changed = new Set<number>();

    public constructor(
        /** The blocks it spans, in Java's order. */
        public readonly halves: readonly ContentPosition[],
        /** The blocks it spans, in the order this server's container screens number them. */
        public readonly screenHalves: readonly ContentPosition[],
        public readonly per: number,
        read: (at: ContentPosition) => readonly (ContentItemDrop | undefined)[],
        private readonly rules: SlotRules,
        public readonly clock: HopperClock | undefined
    ) {
        this.size = per * halves.length;
        this.slots = halves.flatMap((at) => {
            const items = read(at);
            return Array.from({ length: per }, (_, slot) => items[slot]);
        });
    }

    public item(slot: number): ContentItemDrop | undefined {
        return this.slots[slot];
    }

    public setItem(slot: number, item: ContentItemDrop | undefined): void {
        if (slot < 0 || slot >= this.size) return;
        this.slots[slot] = item;
        this.changed.add(slot);
    }

    public slotsForFace(face: HopperFace): readonly number[] {
        return this.rules.slotsForFace(face, this.size);
    }

    public canPlaceItem(slot: number, item: ContentItemDrop): boolean {
        return this.rules.canPlaceItem(slot, item, (at) => this.slots[at]);
    }

    public canTakeItem(slot: number, item: ContentItemDrop, face: HopperFace): boolean {
        return this.rules.canTakeItem(slot, item, face);
    }

    /** The slots that changed, as `[half, slot within that half]`. */
    public changes(): readonly (readonly [number, number])[] {
        return [...this.changed].sort((a, b) => a - b).map((slot) => [Math.floor(slot / this.per), slot % this.per]);
    }

    /** One half's slots as its block entity stores them. */
    public itemsOf(half: number): (ContentItemDrop | undefined)[] {
        return this.slots.slice(half * this.per, (half + 1) * this.per);
    }
}

/** A container a pass changed, for whoever has it open and the comparators reading it. */
export interface ChangedContainer {
    /** Each block whose slots changed. */
    readonly blocks: readonly ContentPosition[];
    /**
     * The block each screen of it can be open at, with the changed slots numbered as the screen
     * numbers them: both halves of a double chest show all 54.
     */
    readonly screens: readonly { readonly at: ContentPosition; readonly slots: readonly number[] }[];
}

/** What a {@link HopperPass} reads of the world. */
export interface HopperPassOptions {
    /** The blocks and block entities of the hopper's dimension. */
    readonly blocks: WorldActions;
    readonly content: ServerContent;
    readonly gameTime: number;
    /** The timers of the hopper at a position, created on first use. */
    clockAt(at: ContentPosition): HopperClock;
    /** The dropped stacks within a distance across of a point, lying at the bottom of their boxes. */
    itemsNear(center: ContentPosition, radius: number): readonly (HopperItemEntity & { position: ContentPosition })[];
    /** Takes up to `count` items from a dropped stack. */
    takeItem(id: number, count: number): ContentItemDrop | undefined;
}

const keyOf = (at: ContentPosition): string => `${at.x},${at.y},${at.z}`;

/** One hopper's tick of a live world. */
export class HopperPass implements HopperWorld {
    public readonly gameTime: number;
    private readonly containers = new Map<string, StagedContainer | null>();

    public constructor(private readonly options: HopperPassOptions) {
        this.gameTime = options.gameTime;
    }

    /** The most of one item a stack holds, from the content's item types. */
    public maxStackOf(item: ContentItemDrop): number {
        return maxStackSizeOf(item.identifier, this.options.content);
    }

    /**
     * The container in a block, read once a pass: both halves of a double chest, in Java's order,
     * are one container whichever half is asked for.
     */
    public containerAt(at: ContentPosition): StagedContainer | undefined {
        const key = keyOf(at);
        const known = this.containers.get(key);
        if (known !== undefined) return known ?? undefined;

        const staged = this.read(at);
        // Both halves of a double chest are the one container, whichever half is asked for.
        for (const half of staged?.halves ?? [at]) this.containers.set(keyOf(half), staged ?? null);
        return staged;
    }

    /**
     * The hopper a block is, or undefined when it is none.
     *
     * @param at - The hopper's block.
     */
    public hopperAt(at: ContentPosition): HopperBlock | undefined {
        const block = this.options.blocks.getBlock(at);
        if (block === undefined || bareName(block.identifier) !== 'hopper') return undefined;
        const container = this.containerAt(at);
        const properties = javaPropertiesOf(block);
        const facing = HOPPER_FACINGS[properties?.['facing'] ?? ''];
        if (container === undefined || !hasClock(container) || facing === undefined) return undefined;
        return { position: at, facing, enabled: properties?.['enabled'] !== 'false', container };
    }

    /**
     * Whether the block keeps dropped stacks from the hopper under it: Java's full collision cube,
     * unless the block is in `#minecraft:does_not_block_hoppers`.
     */
    public blocksPickup(at: ContentPosition): boolean {
        const { blocks } = this.options;
        const block = blocks.getBlock(at);
        if (block === undefined) return false;
        const full =
            bedrockBlockSupportOf(block.identifier, block.states)?.collisionFull ?? blocks.isFullCube?.(block) ?? false;
        if (!full) return false;
        const passes =
            blocks.hasBlockTag?.(block, DOES_NOT_BLOCK_HOPPERS) ?? VANILLA_DOES_NOT_BLOCK_HOPPERS.has(block.identifier);
        return !passes;
    }

    /** The dropped stacks in the hopper's suck box, in ascending runtime id order. */
    public itemsAbove(hopper: ContentPosition): readonly HopperItemEntity[] {
        const level = { x: hopper.x + 0.5, y: hopper.y + 0.5, z: hopper.z + 0.5 };
        return this.options
            .itemsNear({ x: level.x, y: hopper.y + 1, z: level.z }, SUCK_QUERY_RADIUS)
            .filter((lying) => inSuckBox(level, lying.position));
    }

    /** Takes up to `count` items from a dropped stack. */
    public takeItem(id: number, count: number): ContentItemDrop | undefined {
        return this.options.takeItem(id, count);
    }

    /** Writes every container the tick changed to its block entities. */
    public commit(): readonly ChangedContainer[] {
        const { blocks } = this.options;
        const written: ChangedContainer[] = [];
        for (const container of new Set(this.containers.values())) {
            if (container === null) continue;
            const changes = container.changes();
            if (changes.length === 0) continue;

            const halves = [...new Set(changes.map(([half]) => half))];
            for (const half of halves) {
                const at = container.halves[half]!;
                blocks.setBlockData(at, {
                    ...blocks.getBlockData(at),
                    items: container.itemsOf(half),
                    capacity: container.per
                });
            }
            const screenSlots = changes.map(([half, slot]) => {
                const screenHalf = container.screenHalves.findIndex(
                    (at) => keyOf(at) === keyOf(container.halves[half]!)
                );
                return screenHalf * container.per + slot;
            });
            written.push({
                blocks: halves.map((half) => container.halves[half]!),
                screens: container.screenHalves.map((at) => ({ at, slots: screenSlots }))
            });
        }
        return written;
    }

    private read(at: ContentPosition): StagedContainer | undefined {
        const { blocks, content } = this.options;
        const block = blocks.getBlock(at);
        if (block === undefined) return undefined;
        const rules = rulesOf(content, block.identifier);
        if (rules === undefined) return undefined;

        const name = bareName(block.identifier);
        const chest = name === 'chest' || name === 'trapped_chest' || name.endsWith('copper_chest');
        const screenHalves = chest ? halvesOf(blocks, at, block.identifier) : [at];
        const halves = chest ? javaChestOrder(blocks, screenHalves, block.identifier) : screenHalves;
        return new StagedContainer(
            halves,
            screenHalves,
            slotsOf(block.identifier),
            (half) => blocks.getBlockData(half)?.items ?? [],
            rules,
            name === 'hopper' ? this.options.clockAt(at) : undefined
        );
    }
}

/** Whether a container is a hopper's, which carries its timers. */
const hasClock = (container: StagedContainer): container is StagedContainer & { readonly clock: HopperClock } =>
    container.clock !== undefined;
