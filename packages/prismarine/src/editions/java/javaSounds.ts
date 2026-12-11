/**
 * The sound a Java client plays for one the world makes in Bedrock's terms.
 *
 * A Bedrock client is told a level sound event, such as `hurt`, and the entity type or block that
 * made it, and looks the sound up in its own resource pack. A Java client is told the sound event
 * itself, so the server works it out here from Java's own data: the sound registry, and the
 * sounds the Java dumper read from the jar (`java_sounds` in `@jsprismarine/bedrock-data`).
 */
import { java_sounds } from '@jsprismarine/bedrock-data';
import type { JavaBlockSoundType, JavaToggleSounds } from '@jsprismarine/bedrock-data';
import { bedrockSoundToJava } from '@jsprismarine/mapping/soundMapping';
import { LevelSoundEvent, LevelSoundEventName } from '@jsprismarine/minecraft';
import { JAVA_SOUND_SOURCES } from '@jsprismarine/protocol/java/packet/play';
import type { JavaSoundSource } from '@jsprismarine/protocol/java/packet/play';
import { SOUND_EVENTS } from '@jsprismarine/protocol/java/versions/newest';

import type { ShownSound } from '../../player/presenter/SessionPresenter';
import type { StepSound } from '../../world/changelog/ChangeEntry';

/** A sound as a Java client is sent it. */
export interface JavaPlayedSound {
    /** The sound event, such as `minecraft:entity.zombie.hurt`. */
    readonly id: string;
    /** The category whose volume setting it plays at. */
    readonly source: JavaSoundSource;
    readonly volume: number;
    readonly pitch: number;
}

/** What the resolver needs of the client's translations. */
export interface JavaSoundTranslations {
    /** The Java entity type a Bedrock one shows as, such as `minecraft:zombie`, or undefined. */
    readonly entityTypeOf: (bedrockType: string) => string | undefined;
    /** The Java block a Bedrock runtime id shows as, such as `minecraft:stone`, or undefined. */
    readonly blockOf: (runtimeId: number) => string | undefined;
}

/** Whether the release registers a sound event, which a client then knows by its id. */
const registered = (id: string): boolean => SOUND_EVENTS.idOf(id) !== undefined;

/** The path of a namespaced id, `zombie` for `minecraft:zombie`. */
const pathOf = (id: string): string => id.slice(id.indexOf(':') + 1);

/**
 * The category an entity type's sounds play in: the one the dumper read off its class, then the
 * player's own, then the one every other entity plays in.
 * @javaSource Player.getSoundSource
 * @javaSource Entity.getSoundSource
 */
const entitySourceOf = (javaType: string | undefined): JavaSoundSource => {
    const dumped = javaType === undefined ? undefined : java_sounds.entities[javaType]?.source;
    const source = JAVA_SOUND_SOURCES.find((name) => name === dumped);
    if (source !== undefined) return source;
    return javaType === 'minecraft:player' ? 'player' : 'neutral';
};

/** The events the dumper read off each entity class, by the Bedrock level sound event's name. */
const DUMPED_EVENTS = ['ambient', 'hurt', 'death'] as const;

/**
 * An entity's level sound event as a Java sound event: `entity.<type>.<event>` where the release
 * registers it, as `entity.zombie.hurt` for a zombie's `hurt`, then the sound its class returns,
 * which a mooshroom's cow sounds need, then `entity.generic.<event>`, such as the explosion, then
 * `item.<event>`, which Java files an entity's equipment sounds under, such as
 * `item.armor.equip_generic` for `armor.equip_generic`.
 */
const entitySoundOf = (event: string, javaType: string | undefined): string | undefined => {
    const own = javaType === undefined ? undefined : `minecraft:entity.${pathOf(javaType)}.${event}`;
    if (own !== undefined && registered(own)) return own;
    const dumpedEvent = DUMPED_EVENTS.find((name) => name === event);
    const dumped =
        javaType === undefined || dumpedEvent === undefined ? undefined : java_sounds.entities[javaType]?.[dumpedEvent];
    if (dumped !== undefined && registered(dumped)) return dumped;
    const generic = `minecraft:entity.generic.${event}`;
    if (registered(generic)) return generic;
    const item = `minecraft:item.${event}`;
    return registered(item) ? item : undefined;
};

/**
 * How Java plays each event of a block's sound type, from the type's own volume and pitch. A
 * block's hit sound is left out: a Java client plays it only for its own player's mining.
 * @javaSource BlockItem.place
 * @javaSource Entity.playStepSound
 * @javaSource LivingEntity.playBlockFallSound
 */
const BLOCK_EVENTS = {
    place: (type) => ({ volume: (type.volume + 1) / 2, pitch: type.pitch * 0.8 }),
    // The client's break effect plays at the place sound's volume and pitch.
    break: (type) => ({ volume: (type.volume + 1) / 2, pitch: type.pitch * 0.8 }),
    step: (type) => ({ volume: type.volume * 0.15, pitch: type.pitch }),
    fall: (type) => ({ volume: type.volume * 0.5, pitch: type.pitch * 0.75 })
} as const satisfies Partial<
    Record<
        Exclude<keyof JavaBlockSoundType, 'volume' | 'pitch'>,
        (type: JavaBlockSoundType) => { volume: number; pitch: number }
    >
>;

/**
 * How Java plays a muffled step, the block under a carpet or a thin snow layer or under a player
 * in water.
 * @javaSource Entity.playMuffledStepSound
 */
const MUFFLED_STEP = (type: JavaBlockSoundType) => ({ volume: type.volume * 0.05, pitch: type.pitch * 0.8 });

/** One of the events {@link BLOCK_EVENTS} plays. */
type BlockEvent = keyof typeof BLOCK_EVENTS;

const isBlockEvent = (event: string): event is BlockEvent => event in BLOCK_EVENTS;

/** A block's level sound event as the event its Java block's sound type plays. */
const blockSoundOf = (event: string, javaBlock: string | undefined): JavaPlayedSound | undefined => {
    if (!isBlockEvent(event)) return undefined;
    const type = soundTypeOf(javaBlock);
    const id = type?.[event];
    if (type === undefined || id === undefined) return undefined;
    return { id, source: 'block', ...BLOCK_EVENTS[event](type) };
};

/** The Java block sound type of a Java block, or undefined for one the dumper read none for. */
const soundTypeOf = (javaBlock: string | undefined): JavaBlockSoundType | undefined => {
    const typeName = javaBlock === undefined ? undefined : java_sounds.blocks[javaBlock];
    return typeName === undefined ? undefined : java_sounds.soundTypes[typeName];
};

/**
 * One sound of an entity's step, in the entity's sound category, as `Entity.playSound` plays it:
 * the block's step sound, muffled or with an event of the entity's own in its place, or the
 * entity's own step sound.
 * @javaSource Entity.playStepSound
 * @javaSee Entity.playSound(Lnet/minecraft/sounds/SoundEvent;FF)V
 */
const stepSoundOf = (
    sound: StepSound,
    javaType: string | undefined,
    blockOf: JavaSoundTranslations['blockOf']
): JavaPlayedSound | undefined => {
    const source = entitySourceOf(javaType);
    if (sound.kind === 'own')
        return registered(sound.event)
            ? { id: sound.event, source, volume: sound.volume, pitch: sound.pitch }
            : undefined;
    const type = soundTypeOf(blockOf(sound.block));
    const id = sound.event ?? type?.step;
    if (type === undefined || id === undefined || !registered(id)) return undefined;
    return { id, source, ...(sound.muffled ? MUFFLED_STEP(type) : BLOCK_EVENTS.step(type)) };
};

/**
 * How each switch of a door, trapdoor, fence gate, button or pressure plate plays on Java: the
 * block's sound on or off, and whether its pitch varies, from 0.9 up to 1 as vanilla's random
 * picks it, as a door's, a trapdoor's and a fence gate's does. A button and a pressure plate play at
 * volume and pitch 1.
 * @javaSource DoorBlock.playSound
 * @javaSource TrapDoorBlock.playSound
 * @javaSource FenceGateBlock.useWithoutItem
 * @javaSource ButtonBlock.playSound
 * @javaSee BasePressurePlateBlock.checkPressed
 */
const TOGGLE_EVENTS: ReadonlyMap<
    LevelSoundEvent,
    { readonly sound: keyof JavaToggleSounds; readonly varied: boolean }
> = new Map([
    [LevelSoundEvent.DOOR_OPEN, { sound: 'on', varied: true }],
    [LevelSoundEvent.DOOR_CLOSE, { sound: 'off', varied: true }],
    [LevelSoundEvent.TRAPDOOR_OPEN, { sound: 'on', varied: true }],
    [LevelSoundEvent.TRAPDOOR_CLOSE, { sound: 'off', varied: true }],
    [LevelSoundEvent.FENCE_GATE_OPEN, { sound: 'on', varied: true }],
    [LevelSoundEvent.FENCE_GATE_CLOSE, { sound: 'off', varied: true }],
    [LevelSoundEvent.BUTTON_CLICK_ON, { sound: 'on', varied: false }],
    [LevelSoundEvent.BUTTON_CLICK_OFF, { sound: 'off', varied: false }],
    [LevelSoundEvent.PRESSURE_PLATE_CLICK_ON, { sound: 'on', varied: false }],
    [LevelSoundEvent.PRESSURE_PLATE_CLICK_OFF, { sound: 'off', varied: false }]
]);

/**
 * A block's switch as the sound its Java block's set plays, or undefined for any other event.
 * @param random - A float from 0 up to 1, which picks a varied pitch.
 */
const toggleSoundOf = (
    event: LevelSoundEvent,
    javaBlock: string | undefined,
    random: () => number
): JavaPlayedSound | undefined => {
    const toggle = TOGGLE_EVENTS.get(event);
    const sounds = toggle === undefined || javaBlock === undefined ? undefined : java_sounds.toggles[javaBlock];
    if (toggle === undefined || sounds === undefined) return undefined;
    return { id: sounds[toggle.sound], source: 'block', volume: 1, pitch: toggle.varied ? random() * 0.1 + 0.9 : 1 };
};

/**
 * The category a sound by name plays in, read off its id: a block's in `block`, an entity's in
 * that entity's, and one under a category's own name, such as `ambient.cave` or `weather.rain`, in
 * that category. Any other plays in `neutral`.
 */
const namedSourceOf = (id: string): JavaSoundSource => {
    const [first, second] = pathOf(id).split('.');
    if (first === 'block') return 'block';
    if (first === 'entity' && second !== undefined) return entitySourceOf(`minecraft:${second}`);
    return JAVA_SOUND_SOURCES.find((name) => name === first) ?? 'neutral';
};

/**
 * A sound by name as a Java sound event: a Java event as it is, a Bedrock definition as the Java
 * event that plays it, and a namespaced name no release registers, such as a pack's, as itself,
 * which a converted resource pack defines.
 */
const namedSoundOf = (name: string): string | undefined => {
    const namespaced = name.includes(':') ? name : `minecraft:${name}`;
    if (registered(namespaced)) return namespaced;
    const fromBedrock = bedrockSoundToJava(name);
    if (fromBedrock !== undefined) return fromBedrock;
    return name.includes(':') && !name.startsWith('minecraft:') ? name : undefined;
};

/**
 * The sound a Java client is sent for one the world makes.
 * @param sound - The sound.
 * @param translations - How the client's edition shows Bedrock's entity types and blocks.
 * @param [random] - A float from 0 up to 1, which picks the pitch of a sound whose pitch varies.
 * @returns The sound, or undefined when Java has none for it.
 */
export const javaSoundOf = (
    sound: ShownSound,
    translations: JavaSoundTranslations,
    random: () => number = Math.random
): JavaPlayedSound | undefined => {
    switch (sound.kind) {
        case 'named': {
            const id = namedSoundOf(sound.name);
            return id === undefined
                ? undefined
                : { id, source: namedSourceOf(id), volume: sound.volume, pitch: sound.pitch };
        }
        case 'block': {
            const block = translations.blockOf(sound.block);
            const toggle = toggleSoundOf(sound.event, block, random);
            if (toggle !== undefined) return toggle;
            const event = LevelSoundEventName[sound.event];
            return event === undefined ? undefined : blockSoundOf(event, block);
        }
        case 'step': {
            const javaType = sound.entityType === '' ? undefined : translations.entityTypeOf(sound.entityType);
            return stepSoundOf(sound.sound, javaType, translations.blockOf);
        }
        case 'entity': {
            const event = LevelSoundEventName[sound.event];
            if (event === undefined) return undefined;
            // A block's sound an entity makes, such as a player's step on the block it names.
            if (sound.block !== undefined && isBlockEvent(event))
                return blockSoundOf(event, translations.blockOf(sound.block));
            const javaType = sound.entityType === '' ? undefined : translations.entityTypeOf(sound.entityType);
            const id = entitySoundOf(event, javaType);
            if (id === undefined) return undefined;
            const volume = javaType === undefined ? 1 : (java_sounds.entities[javaType]?.volume ?? 1);
            return { id, source: entitySourceOf(javaType), volume, pitch: 1 };
        }
    }
};
