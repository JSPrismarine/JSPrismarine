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

/** The words of a sound name, split at its dots and underscores. */
const wordsOf = (name: string): string[] => name.replace(/^minecraft:/, '').split(/[._]/);

/** How many words of a Bedrock definition's name a Java sound event's name has. */
const likeness = (bedrock: readonly string[], java: string): number =>
    wordsOf(java).filter((word) => bedrock.includes(word)).length;

let bedrockToJava: Map<string, string> | undefined;

/** The Java sound event each Bedrock definition plays as, read off the table once. */
const inverse = (): Map<string, string> => {
    if (bedrockToJava !== undefined) return bedrockToJava;
    const candidates = new Map<string, string[]>();
    for (const [java, bedrock] of Object.entries(soundsTable.sounds)) {
        const listed = candidates.get(bedrock);
        if (listed === undefined) candidates.set(bedrock, [java]);
        else listed.push(java);
    }
    bedrockToJava = new Map();
    for (const [bedrock, javas] of candidates) {
        const words = wordsOf(bedrock);
        const exact = javas.find((java) => java === `minecraft:${bedrock}`);
        const best =
            exact ??
            javas.reduce((kept, java) => {
                const difference = likeness(words, java) - likeness(words, kept);
                return difference > 0 || (difference === 0 && java.length < kept.length) ? java : kept;
            });
        bedrockToJava.set(bedrock, best);
    }
    return bedrockToJava;
};

/**
 * The Java sound event a Bedrock sound definition plays as, such as
 * `minecraft:block.chest.open` for Bedrock's `random.chestopen`: the table's mapping read backward.
 *
 * Several Java events share many Bedrock definitions, such as `random.fizz`, which a fire, lava
 * and a drying sponge all play. The event named the same as the definition wins, then the one
 * that shares the most words with it, then the shortest.
 *
 * @param bedrockSound - A Bedrock sound definition, such as `random.fizz`.
 * @returns The Java sound event, or undefined when no Java event plays as the definition.
 */
export const bedrockSoundToJava = (bedrockSound: string): string | undefined => inverse().get(bedrockSound);
