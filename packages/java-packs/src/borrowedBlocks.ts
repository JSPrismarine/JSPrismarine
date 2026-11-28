/**
 * The vanilla blocks whose states custom block states borrow on Java: each one's real blocks are
 * sent with a few property values fixed, which its vanilla model does not read, and every other
 * state of it is lent to a custom block state, which the converted pack draws instead.
 */
/** A vanilla block custom block states borrow states of. */
export interface BorrowedBlockPool {
    readonly block: string;
    /**
     * The property values every real block of it is sent with. Its vanilla model reads none of
     * them, so a real block looks as it always does; every state with other values is lent.
     */
    readonly real: Readonly<Record<string, string>>;
    /** Whether the block collides, as a custom block state that borrows it then does for a Java client. */
    readonly collides: boolean;
}

/**
 * The borrowed blocks, in the order a custom block state of their shape tries them: a note block,
 * a full cube, for a state that collides, and a tripwire, flat and with nothing to collide with,
 * for one that does not.
 */
export const BORROWED_BLOCKS = [
    { block: 'minecraft:note_block', real: { instrument: 'harp', note: '0', powered: 'false' }, collides: true },
    { block: 'minecraft:tripwire', real: { disarmed: 'false', powered: 'false' }, collides: false }
] as const satisfies readonly BorrowedBlockPool[];

/**
 * A state's properties as a blockstates variant spells them, by name, as vanilla's files and the
 * converted pack's do.
 * @param properties - The properties.
 */
export const variantSpelling = (properties: Readonly<Record<string, string>>): string =>
    Object.keys(properties)
        .sort()
        .map((name) => `${name}=${properties[name]}`)
        .join(',');

/** A blockstates variant's properties, by name. */
export const propertiesOf = (variant: string): Record<string, string> => {
    const properties: Record<string, string> = {};
    for (const pair of variant.split(',')) {
        if (pair === '') continue;
        const equals = pair.indexOf('=');
        properties[pair.slice(0, equals)] = pair.slice(equals + 1);
    }
    return properties;
};
