import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { GameRuleValueType } from '@jsprismarine/protocol/bedrock/wire/structures/GameRule';
import {
    GUARDIAN_ELDER_EFFECT,
    IMMEDIATE_RESPAWN,
    JavaAnimation,
    JavaEntityEvent,
    JavaHand,
    LIMITED_CRAFTING,
    NO_RESPAWN_BLOCK_AVAILABLE,
    PLAY_ARROW_HIT_SOUND,
    PUFFER_FISH_STING
} from '@jsprismarine/protocol/java/packet/play';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { isRecord } from '../../utils/isRecord';
import { Dimensions } from '../../world/DimensionType';
import { GameRules } from '../../world/GameRuleManager';
import { blankSavedMap } from '../../world/savedMap';
import type { ShownEntity } from '../../world/ShownActor';
import { JavaPresenter } from './JavaPresenter';

/** A Java presenter for player 7 that records what it sends, by packet name. */
const record = () => {
    const sent: { name: string; value: unknown }[] = [];
    const java = new JavaPresenter((definition, value) => void sent.push({ name: definition.name, value }), 7n);
    return { sent, java, names: () => sent.map(({ name }) => name) };
};

/** The fields of a sent packet, or a throw for one that carries none. */
const fieldsOf = (sent: { readonly value: unknown } | undefined): Record<string, unknown> => {
    if (!isRecord(sent?.value)) throw new Error('expected a packet with fields');
    return sent.value;
};

/** A sign's compound as the world keeps it. */
const signCompound = (text: string): NBTTagCompound => {
    const front = new NBTTagCompound('FrontText');
    front.addValue('Text', new Types.StringVal(text));
    front.addValue('IgnoreLighting', new Types.ByteVal(1));
    const sign = new NBTTagCompound('');
    sign.addValue('id', new Types.StringVal('HangingSign'));
    sign.addValue('FrontText', front);
    sign.addValue('IsWaxed', new Types.ByteVal(1));
    return sign;
};

describe('JavaPresenter combat', () => {
    it('shows a blow to another entity as its damage event, naming who dealt it', async () => {
        const { sent, java } = record();

        await java.showHurt({ runtimeId: 9n, damageType: 'minecraft:player_attack', cause: 7n, direct: 7n, yaw: 0 });

        expect(sent).toEqual([
            {
                name: 'Damage Event',
                value: {
                    entityId: 9,
                    sourceType: 'minecraft:player_attack',
                    sourceCause: 7,
                    sourceDirect: 7,
                    sourcePosition: null
                }
            }
        ]);
    });

    it("tilts the player's own camera toward a blow it took", async () => {
        const { sent, java } = record();

        await java.showHurt({ runtimeId: 7n, damageType: 'minecraft:fall', yaw: 45 });

        expect(sent.map(({ name }) => name)).toEqual(['Damage Event', 'Hurt Animation']);
        expect(sent[1]?.value).toEqual({ entityId: 7, yaw: 45 });
    });

    it('sends a damage type the client was not configured with as a generic blow', async () => {
        const { sent, java } = record();

        await java.showHurt({ runtimeId: 9n, damageType: 'example:made_up', yaw: 0 });

        expect(sent[0]?.value).toMatchObject({ sourceType: 'minecraft:generic', sourceCause: null });
    });

    it('swings an arm with its own packet and plays a critical hit as an animation', async () => {
        const { sent, java } = record();

        await java.showAnimation(9n, 'swing');
        await java.showAnimation(9n, 'critical');
        await java.showAnimation(9n, 'magic-critical');

        expect(sent).toEqual([
            {
                name: 'Swing Animation',
                value: { entityId: 9, hand: JavaHand.Main, animation: 'whack', duration: 6 }
            },
            { name: 'Entity Animation', value: { entityId: 9, action: JavaAnimation.CriticalHit } },
            { name: 'Entity Animation', value: { entityId: 9, action: JavaAnimation.MagicCriticalHit } }
        ]);
    });

    it('draws hearts about an animal in love', async () => {
        const { sent, java } = record();

        await java.showEntityEvent(9n, 'love-hearts');

        expect(sent).toEqual([{ name: 'Entity Event', value: { entityId: 9, event: JavaEntityEvent.InLoveHearts } }]);
    });

    it('tells the client it entered combat, and how long it lasted when it ends', async () => {
        const { sent, java } = record();

        await java.showCombat({ kind: 'enter' });
        await java.showCombat({ kind: 'end', durationTicks: 340 });

        expect(sent).toEqual([
            { name: 'Enter Combat', value: {} },
            { name: 'End Combat', value: { duration: 340 } }
        ]);
    });

    it("pushes the player's own client by its velocity", async () => {
        const { sent, java } = record();

        await java.showMotion({ x: 0.4, y: 0.36, z: -0.2 });

        expect(sent).toEqual([
            { name: 'Set Entity Velocity', value: { entityId: 7, velocity: { x: 0.4, y: 0.36, z: -0.2 } } }
        ]);
    });

    it("tells the client a fireball's push as it comes into view, and an arrow's none", async () => {
        const { names, java } = record();
        const shown = (type: string): ShownEntity => ({
            getRuntimeId: () => 9n,
            getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
            getTrackingRange: () => 8,
            spawnTo: async () => {},
            describe: () => ({ type, feet: { x: 0, y: 64, z: 0 }, yaw: 0, pitch: 0, headYaw: 0 })
        });

        await java.showEntity(shown('minecraft:fireball'));
        expect(names()).toContain('Projectile Power');

        const { names: arrowNames, java: arrows } = record();
        await arrows.showEntity(shown('minecraft:arrow'));
        expect(arrowNames()).not.toContain('Projectile Power');
    });
});

describe('JavaPresenter player events and rules', () => {
    it('tells the client of each event that happened to its player alone', async () => {
        const { sent, java } = record();

        for (const event of [
            'spawn-point-lost',
            'arrow-hit-player',
            'pufferfish-sting',
            'elder-guardian-curse'
        ] as const)
            await java.showPlayerEvent(event);

        expect(sent.map(({ value }) => value)).toEqual([
            { event: NO_RESPAWN_BLOCK_AVAILABLE, value: 0 },
            { event: PLAY_ARROW_HIT_SOUND, value: 0 },
            { event: PUFFER_FISH_STING, value: 0 },
            { event: GUARDIAN_ELDER_EFFECT, value: 1 }
        ]);
    });

    it('tells the client of the rules it reads itself, and nothing of the rest', async () => {
        const { sent, java } = record();
        const rule = (ruleName: string, value: boolean) => ({
            ruleName,
            ruleCanBeModified: true,
            ruleValue: { type: GameRuleValueType.Boolean, value }
        });

        await java.showGameRules([
            rule(GameRules.DoImmediateRespawn, true),
            rule(GameRules.DoLimitedCrafting, false),
            rule(GameRules.DoDayLightCycle, false)
        ]);

        expect(sent).toEqual([
            { name: 'Game Event', value: { event: IMMEDIATE_RESPAWN, value: 1 } },
            { name: 'Game Event', value: { event: LIMITED_CRAFTING, value: 0 } }
        ]);
    });
});

describe('JavaPresenter sounds', () => {
    it('plays a sound from an entity it holds as one that follows the entity', async () => {
        const { sent, java } = record();

        await java.playSound({
            kind: 'named',
            name: 'minecraft:item.goat_horn.sound.0',
            volume: 16,
            pitch: 1,
            x: 1,
            y: 64,
            z: 1,
            entity: 9n
        });

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            name: 'Entity Sound Effect',
            value: { sound: { id: 'minecraft:item.goat_horn.sound.0' }, entityId: 9, volume: 16 }
        });
    });

    it('stops every sound, or one by its Java event, naming a Bedrock definition by the Java event it plays as', async () => {
        const { sent, java } = record();

        await java.stopSound(undefined);
        await java.stopSound('minecraft:music_disc.cat');
        await java.stopSound('example.sound_java_lacks');

        expect(sent).toEqual([
            { name: 'Stop Sound', value: { stop: {} } },
            { name: 'Stop Sound', value: { stop: { sound: 'minecraft:music_disc.cat' } } }
        ]);
    });
});

describe('JavaPresenter world events', () => {
    it("names a block event's block by its block, not its state", async () => {
        const { sent, java } = record();

        await java.showBlockEvent({
            x: 1,
            y: 64,
            z: -3,
            type: 1,
            value: 2,
            block: BlockRuntimeIds.getByName('minecraft:chest')
        });

        expect(sent).toEqual([
            {
                name: 'Block Action',
                value: { position: { x: 1, y: 64, z: -3 }, action: 1, parameter: 2, block: 'minecraft:chest' }
            }
        ]);
    });

    it("shows another player's broken block with its Java state, and not the player's own", async () => {
        const { sent, java } = record();
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        await java.showLevelEvent({ kind: 'block-broken', x: 1.5, y: 64.5, z: 1.5, block: stone, madeBy: 9n });
        await java.showLevelEvent({ kind: 'block-broken', x: 1.5, y: 64.5, z: 1.5, block: stone, madeBy: 7n });

        expect(sent).toHaveLength(1);
        expect(sent[0]?.value).toMatchObject({ event: 2001, position: { x: 1, y: 64, z: 1 }, global: false });
        const { data } = fieldsOf(sent[0]);
        expect(typeof data === 'number' ? BLOCK_STATES.stateOf(data)?.name : undefined).toBe('minecraft:stone');
    });

    it('draws the block a falling block came to rest as, by its Java state', async () => {
        const { sent, java } = record();

        await java.showTransientBlock({
            x: 4,
            y: 64,
            z: -9,
            runtimeId: BlockRuntimeIds.getByName('minecraft:sand'),
            waterlogged: false
        });

        expect(sent).toHaveLength(1);
        const { position, state } = fieldsOf(sent[0]);
        expect(position).toEqual({ x: 4, y: 64, z: -9 });
        expect(typeof state === 'number' ? BLOCK_STATES.stateOf(state)?.name : undefined).toBe('minecraft:sand');
    });

    it("sends a map's changed pixels and its markers, leaving out a marker Java has no type for", async () => {
        const { sent, java } = record();
        const map = blankSavedMap({ dimension: 'minecraft:overworld', x: 0, z: 0, scale: 1 });

        await java.showMapData({
            id: 7,
            map,
            dimension: 0,
            update: {
                patch: { startX: 4, startY: 8, width: 2, height: 1, colors: new Uint8Array([30, 31]) },
                decorations: [
                    { type: 'minecraft:player', x: -4, y: 6, rotation: 8 },
                    { type: 'example:none', x: 0, y: 0, rotation: 0 }
                ]
            }
        });
        await java.showMapData({ id: 7, map, dimension: 0, update: {} });

        expect(sent.map(({ value }) => value)).toEqual([
            {
                mapId: 7,
                scale: 1,
                locked: false,
                decorations: [{ type: 'minecraft:player', x: -4, y: 6, rotation: 8, name: null }],
                patch: { startX: 4, startY: 8, width: 2, height: 1, colors: Buffer.from([30, 31]) }
            },
            { mapId: 7, scale: 1, locked: false, decorations: null, patch: null }
        ]);
    });

    it('plays a zombie at a door as the door knock', async () => {
        const { sent, java } = record();

        await java.showLevelEvent({ kind: 'door-knocked', x: 4, y: 64, z: 4 });

        expect(sent[0]?.value).toMatchObject({ event: 1019, data: 0 });
    });

    it("draws a villager's happy sparkles, a farmer's bone meal, and nothing for a particle Java lacks", async () => {
        const { sent, java } = record();

        await java.showParticle({ name: 'minecraft:villager_happy', x: 1.5, y: 65.75, z: 1.5 });
        await java.showParticle({ name: 'minecraft:crop_growth_emitter', x: 3, y: 64, z: 3 });
        await java.showParticle({ name: 'minecraft:example_only_bedrock', x: 0, y: 64, z: 0 });

        expect(sent.map(({ name }) => name)).toEqual(['Particle', 'World Event']);
        expect(sent[0]?.value).toMatchObject({ particle: 'minecraft:happy_villager', count: 5 });
        expect(sent[1]?.value).toMatchObject({ event: 1505, data: 15 });
    });

    it("sends a sign's text as Java's four lines, its glow and its wax", async () => {
        const { sent, java } = record();

        await java.showBlockEntity({ x: 1, y: 64, z: 1 }, signCompound('Hello\nworld'));

        expect(sent.map(({ name }) => name)).toEqual(['Block Entity Data']);
        const { type, data } = fieldsOf(sent[0]);
        expect(type).toBe('minecraft:hanging_sign');
        if (!(data instanceof NBTTagCompound)) throw new Error('expected a compound');
        const front = data.getCompound('front_text', false);
        expect([...(front?.getList('messages', false) ?? [])].map((line) => line.getValue())).toEqual([
            'Hello',
            'world',
            '',
            ''
        ]);
        expect(front?.getByte('has_glowing_text', 0)).toBe(1);
        expect(data.getByte('is_waxed', 0)).toBe(1);
    });

    it('sends nothing for a block entity a Java client draws without data', async () => {
        const { sent, java } = record();
        const chest = new NBTTagCompound('');
        chest.addValue('id', new Types.StringVal('Chest'));

        await java.showBlockEntity({ x: 1, y: 64, z: 1 }, chest);

        expect(sent).toEqual([]);
    });

    it("numbers a section's light from the bottom of Java's world, with the one below it first", async () => {
        const { sent, java } = record();
        const lit = new Uint8Array(4096).fill(15);

        // The overworld starts at y -64, section -4, which is light section 1.
        await java.showLight({
            chunkX: 2,
            chunkZ: -1,
            dimension: Dimensions.Overworld,
            sky: new Map([[0, lit]]),
            block: new Map([[0, undefined]])
        });

        expect(sent).toHaveLength(1);
        expect(sent[0]?.value).toMatchObject({
            x: 2,
            z: -1,
            skyMask: [5],
            emptySkyMask: [],
            blockMask: [],
            emptyBlockMask: [5]
        });
        expect(fieldsOf(sent[0]).skyLight).toEqual([Buffer.alloc(2048, 0xff)]);
    });

    it('sends no light for sections outside Java’s world', async () => {
        const { sent, java } = record();

        await java.showLight({
            chunkX: 0,
            chunkZ: 0,
            dimension: Dimensions.Overworld,
            sky: new Map([[40, undefined]]),
            block: new Map()
        });

        expect(sent).toEqual([]);
    });

    it('draws a large explosion without its sound or push, which go out on their own', async () => {
        const { sent, java } = record();

        await java.showExplosion({ x: 0.5, y: 64, z: 0.5, radius: 4, blockCount: 12, large: true });

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            name: 'Explosion',
            value: {
                radius: 4,
                blockCount: 12,
                playerKnockback: null,
                explosionParticle: 'minecraft:explosion_emitter',
                playSound: false
            }
        });
    });
});
