/**
 * Re-exported from the generated source, which is built from Mojang's protocol documentation
 * for the version pinned in `datagen/manifest.json`. Nothing here is maintained by hand:
 * change the manifest and run `pnpm generate`.
 */
import { LevelSoundEvent, LevelSoundEventName } from './generated/LevelSoundEvent';

export { LevelSoundEvent, LevelSoundEventName };

/** The event behind each name, read off {@link LevelSoundEventName} once. */
const eventByName: ReadonlyMap<string, LevelSoundEvent> = new Map(
    Object.entries(LevelSoundEventName).map(([value, name]) => [name, Number(value)])
);

/**
 * The level sound event a name stands for, such as `HURT` for `hurt`: the inverse of
 * {@link LevelSoundEventName}, by which the wire and entity files name the events.
 * @param name - The name, spelled as the documentation spells it.
 * @returns The event, or undefined for a name that is none.
 */
export const levelSoundEventOf = (name: string): LevelSoundEvent | undefined => eventByName.get(name);
