import { soundsTable } from './tables';

/**
 * The Bedrock sound definition a Java sound event plays as, such as `bottle.fill` for Java's
 * `minecraft:item.bottle.fill`, which is the name a `PlaySound` packet carries.
 *
 * The namespace is optional, since content names its sounds both ways: `block.door.open` and
 * `minecraft:item.hoe.till` are both Java sound events.
 *
 * @param javaSound - A Java sound event identifier.
 * @returns The Bedrock sound definition, or undefined when the name is no Java sound event or
 *   Bedrock defines no sound for it.
 */
export const javaSoundToBedrock = (javaSound: string): string | undefined => {
    const namespaced = javaSound.includes(':') ? javaSound : `minecraft:${javaSound}`;
    return soundsTable.sounds[namespaced];
};
