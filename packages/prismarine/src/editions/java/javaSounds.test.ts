import { java_sounds } from '@jsprismarine/bedrock-data';
import { LevelSoundEvent } from '@jsprismarine/minecraft';
import { describe, expect, it, onTestFinished } from 'vitest';

import type { ShownSound } from '../../player/presenter/SessionPresenter';
import { javaSoundOf } from './javaSounds';
import type { JavaSoundTranslations } from './javaSounds';
import type { StepSound } from '../../world/changelog/ChangeEntry';

/** Bedrock's names as Java's, the way the vanilla mapping names most entities and blocks. */
const sameNames: JavaSoundTranslations = {
    entityTypeOf: (bedrockType) => bedrockType,
    blockOf: (runtimeId) =>
        ({ 1: 'minecraft:stone', 2: 'minecraft:lily_pad', 4: 'minecraft:oak_door', 5: 'minecraft:stone_button' })[
            runtimeId
        ]
};

const at = { x: 1, y: 64, z: 1 };
const entity = (event: LevelSoundEvent, entityType: string): ShownSound => ({
    kind: 'entity',
    event,
    entityType,
    ...at
});
const block = (event: LevelSoundEvent, runtimeId: number): ShownSound => ({
    kind: 'block',
    event,
    block: runtimeId,
    ...at
});
const named = (name: string): ShownSound => ({ kind: 'named', name, volume: 0.5, pitch: 2, ...at });

describe('javaSoundOf', () => {
    describe('an entity sound', () => {
        it("plays the entity's own event, in the category its class plays in", () => {
            expect(javaSoundOf(entity(LevelSoundEvent.HURT, 'minecraft:zombie'), sameNames)).toEqual({
                id: 'minecraft:entity.zombie.hurt',
                source: 'hostile',
                volume: 1,
                pitch: 1
            });
            expect(javaSoundOf(entity(LevelSoundEvent.AMBIENT, 'minecraft:cow'), sameNames)).toMatchObject({
                id: 'minecraft:entity.cow.ambient',
                source: 'neutral',
                volume: 0.4
            });
        });

        it('plays the sound its class returns where Java registers no event of its own name', () => {
            // A mooshroom moos as a cow does, and an armor stand is hit rather than hurt.
            expect(javaSoundOf(entity(LevelSoundEvent.AMBIENT, 'minecraft:mooshroom'), sameNames)?.id).toBe(
                'minecraft:entity.cow.ambient'
            );
            expect(javaSoundOf(entity(LevelSoundEvent.HURT, 'minecraft:armor_stand'), sameNames)?.id).toBe(
                'minecraft:entity.armor_stand.hit'
            );
        });

        it("plays a player's sounds in the player category, and a typeless one as the generic event", () => {
            expect(javaSoundOf(entity(LevelSoundEvent.DEATH, 'minecraft:player'), sameNames)).toMatchObject({
                id: 'minecraft:entity.player.death',
                source: 'player'
            });
            expect(javaSoundOf(entity(LevelSoundEvent.ATTACK_STRONG, 'minecraft:player'), sameNames)?.id).toBe(
                'minecraft:entity.player.attack.strong'
            );
            expect(javaSoundOf(entity(LevelSoundEvent.EXPLODE, ''), sameNames)).toMatchObject({
                id: 'minecraft:entity.generic.explode',
                source: 'neutral'
            });
        });

        it('plays an equipment event as the item sound Java files it under', () => {
            expect(javaSoundOf(entity(LevelSoundEvent.ARMOR_EQUIP_GENERIC, 'minecraft:zombie'), sameNames)?.id).toBe(
                'minecraft:item.armor.equip_generic'
            );
        });

        it("plays a type Java lacks, such as a pack's, as the generic event, and nothing when there is none", () => {
            const unknown = { ...sameNames, entityTypeOf: () => undefined };
            expect(javaSoundOf(entity(LevelSoundEvent.HURT, 'example:custom'), unknown)?.id).toBe(
                'minecraft:entity.generic.hurt'
            );
            expect(javaSoundOf(entity(LevelSoundEvent.AMBIENT, 'minecraft:iron_golem'), sameNames)).toBeUndefined();
        });

        it("plays a block's event an entity makes on a block as that block's sound", () => {
            const step: ShownSound = {
                kind: 'entity',
                event: LevelSoundEvent.PLACE,
                entityType: 'minecraft:player',
                block: 1,
                ...at
            };
            expect(javaSoundOf(step, sameNames)?.id).toBe('minecraft:block.stone.place');
        });
    });

    describe('a step', () => {
        const step = (entityType: string, sound: StepSound): ShownSound => ({ kind: 'step', entityType, sound, ...at });

        it("plays the block's step in the walker's own category, as `Entity.playSound` does", () => {
            const onStone = { kind: 'block', block: 1, muffled: false } as const;
            expect(javaSoundOf(step('minecraft:cow', onStone), sameNames)).toEqual({
                id: 'minecraft:block.stone.step',
                source: 'neutral',
                volume: 0.15,
                pitch: 1
            });
            expect(javaSoundOf(step('minecraft:player', onStone), sameNames)?.source).toBe('player');
        });

        it('plays a muffled step quieter and lower, as `Entity.playMuffledStepSound` does', () => {
            expect(
                javaSoundOf(step('minecraft:player', { kind: 'block', block: 1, muffled: true }), sameNames)
            ).toEqual({ id: 'minecraft:block.stone.step', source: 'player', volume: 0.05, pitch: 0.8 });
        });

        it("plays an entity's own event at the block's step volume, as a horse's hooves on wood", () => {
            const hooves = {
                kind: 'block',
                block: 1,
                muffled: false,
                event: 'minecraft:entity.horse.step_wood'
            } as const;
            expect(javaSoundOf(step('minecraft:horse', hooves), sameNames)).toEqual({
                id: 'minecraft:entity.horse.step_wood',
                source: 'neutral',
                volume: 0.15,
                pitch: 1
            });
        });

        it("plays an entity's own step as it names it, and nothing for an event the release lacks", () => {
            const own = { kind: 'own', event: 'minecraft:entity.zombie.step', volume: 0.15, pitch: 1 } as const;
            expect(javaSoundOf(step('minecraft:zombie', own), sameNames)).toEqual({
                id: 'minecraft:entity.zombie.step',
                source: 'hostile',
                volume: 0.15,
                pitch: 1
            });
            expect(
                javaSoundOf(step('minecraft:zombie', { ...own, event: 'minecraft:entity.zombie.tiptoe' }), sameNames)
            ).toBeUndefined();
        });
    });

    describe('a block sound', () => {
        it("plays the event of the block's Java sound type at the volume and pitch Java plays it", () => {
            expect(javaSoundOf(block(LevelSoundEvent.PLACE, 1), sameNames)).toEqual({
                id: 'minecraft:block.stone.place',
                source: 'block',
                volume: 1,
                pitch: 0.8
            });
            expect(javaSoundOf(block(LevelSoundEvent.STEP, 1), sameNames)).toMatchObject({
                id: 'minecraft:block.stone.step',
                volume: 0.15,
                pitch: 1
            });
        });

        it("plays the sound type's own event where it borrows another block's", () => {
            // A lily pad breaks with the big dripleaf's sound.
            expect(javaSoundOf(block(LevelSoundEvent.BREAK, 2), sameNames)?.id).toBe(
                'minecraft:block.big_dripleaf.break'
            );
        });

        it('plays nothing for an event the sound set leaves out, as a 26.4 set does', () => {
            // A set with a place sound and no fall sound, on a block of its own.
            java_sounds.soundTypes['jsp:test_set'] = { volume: 1, pitch: 1, place: 'minecraft:block.stone.place' };
            java_sounds.blocks['jsp:test_block'] = 'jsp:test_set';
            onTestFinished(() => {
                delete java_sounds.soundTypes['jsp:test_set'];
                delete java_sounds.blocks['jsp:test_block'];
            });
            const translations: JavaSoundTranslations = { ...sameNames, blockOf: () => 'jsp:test_block' };

            expect(javaSoundOf(block(LevelSoundEvent.PLACE, 3), translations)?.id).toBe('minecraft:block.stone.place');
            expect(javaSoundOf(block(LevelSoundEvent.FALL, 3), translations)).toBeUndefined();
        });

        it("plays a door's switch as its block set's sound, at a pitch from 0.9 up to 1 that vanilla's random picks", () => {
            expect(javaSoundOf(block(LevelSoundEvent.DOOR_OPEN, 4), sameNames, () => 0)).toEqual({
                id: 'minecraft:block.wooden_door.open',
                source: 'block',
                volume: 1,
                pitch: 0.9
            });
            const closed = javaSoundOf(block(LevelSoundEvent.DOOR_CLOSE, 4), sameNames, () => 0.5);
            expect(closed?.id).toBe('minecraft:block.wooden_door.close');
            expect(closed?.pitch).toBeCloseTo(0.95);
        });

        it("plays a button's click at pitch 1, and nothing for a block that has no such switch", () => {
            expect(javaSoundOf(block(LevelSoundEvent.BUTTON_CLICK_OFF, 5), sameNames, () => 0)).toEqual({
                id: 'minecraft:block.stone_button.click_off',
                source: 'block',
                volume: 1,
                pitch: 1
            });
            expect(javaSoundOf(block(LevelSoundEvent.DOOR_OPEN, 1), sameNames)).toBeUndefined();
        });

        it('plays nothing for a hit, which a Java client plays for its own mining only, or an unknown block', () => {
            expect(javaSoundOf(block(LevelSoundEvent.HIT, 1), sameNames)).toBeUndefined();
            expect(javaSoundOf(block(LevelSoundEvent.PLACE, 3), sameNames)).toBeUndefined();
        });
    });

    describe('a sound by name', () => {
        it('plays a Java sound event as it is, with its volume and pitch', () => {
            expect(javaSoundOf(named('minecraft:item.bottle.fill'), sameNames)).toEqual({
                id: 'minecraft:item.bottle.fill',
                source: 'neutral',
                volume: 0.5,
                pitch: 2
            });
            expect(javaSoundOf(named('block.door.open'), sameNames)?.id).toBeUndefined();
            expect(javaSoundOf(named('block.wooden_door.open'), sameNames)).toMatchObject({
                id: 'minecraft:block.wooden_door.open',
                source: 'block'
            });
        });

        it('plays a Bedrock definition as the Java event that plays it', () => {
            expect(javaSoundOf(named('random.chestopen'), sameNames)).toMatchObject({
                id: 'minecraft:block.chest.open',
                source: 'block'
            });
            expect(javaSoundOf(named('mob.zombie.say'), sameNames)).toMatchObject({
                id: 'minecraft:entity.zombie.ambient',
                source: 'hostile'
            });
        });

        it("sends a pack's own sound by its name, and plays nothing for a name nothing defines", () => {
            expect(javaSoundOf(named('example:custom.sound'), sameNames)?.id).toBe('example:custom.sound');
            expect(javaSoundOf(named('no.such.sound'), sameNames)).toBeUndefined();
        });
    });
});
