/**
 * Java's `instrument` registry: what a goat horn plays.
 */
import { instrumentSoundEvent } from '@jsprismarine/item-behaviors';
import type { Definitions } from '@jsprismarine/packs';

/**
 * The sound event one instrument plays, such as `minecraft:item.goat_horn.sound.0` for
 * `minecraft:ponder_goat_horn`.
 *
 * @param definitions - The loaded definitions, whose `instruments` hold the registry.
 * @param instrument - The instrument's identifier.
 * @returns The sound event, or undefined when no instrument has that identifier or it names none.
 */
export const instrumentSoundOf = (
    definitions: Pick<Definitions, 'instruments'>,
    instrument: string
): string | undefined => instrumentSoundEvent(definitions.instruments.get(instrument)?.data);
