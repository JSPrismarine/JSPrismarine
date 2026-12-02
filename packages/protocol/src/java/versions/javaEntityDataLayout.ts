/** One synced field of a Java entity type: where it sits in the type's entity data, and how it is written. */
export interface JavaEntityDataField {
    /** The field as Java names it, `Class.FIELD`, such as `LivingEntity.DATA_HEALTH_ID`. */
    readonly name: string;
    /** Its index in the type's entity data. */
    readonly index: number;
    /** Its serializer's network id. */
    readonly serializer: number;
}

/** A release's entity data layout as `dump:java-protocol` writes it. */
export interface JavaEntityDataCapture {
    /** The serializers by network id, as `EntityDataSerializers` names their fields, such as `BYTE`. */
    readonly serializers: readonly string[];
    /** The fields each class declares, by simple class name, each with its serializer's network id. */
    readonly classes: Readonly<Record<string, readonly { readonly name: string; readonly serializer: number }[]>>;
    /** Each entity type's classes that declare fields, by simple name, root first. */
    readonly types: Readonly<Record<string, readonly string[]>>;
}

/**
 * Where each entity type of a release keeps its synced fields, its entity data.
 *
 * A field's index depends on the type: Java numbers a class's fields after its superclasses',
 * so a villager keeps its villager data at one index and a zombie villager at another. A client
 * drops the connection on a value whose serializer is not the one its own entity has at that
 * index, so look a field up here by the type and the field's Java name rather than by a number.
 */
export class JavaEntityDataLayout {
    private readonly serializerIds: ReadonlyMap<string, number>;
    private readonly layouts = new Map<string, ReadonlyMap<string, JavaEntityDataField> | undefined>();

    /**
     * @param capture - The release's layout, as `entityData.json` holds it.
     */
    public constructor(private readonly capture: JavaEntityDataCapture) {
        this.serializerIds = new Map(capture.serializers.map((name, id) => [name, id]));
    }

    /**
     * A serializer's network id.
     * @param name - The serializer as `EntityDataSerializers` names it, such as `VILLAGER_DATA`.
     * @returns The id, or undefined for a serializer the release lacks.
     */
    public serializerId(name: string): number | undefined {
        return this.serializerIds.get(name);
    }

    /**
     * Every synced field of an entity type, in index order.
     * @param type - The Java entity type, such as `minecraft:zombie_villager`.
     * @returns The fields, or undefined for a type the release lacks.
     */
    public fieldsOf(type: string): readonly JavaEntityDataField[] | undefined {
        const layout = this.layoutOf(type);
        return layout === undefined ? undefined : [...layout.values()];
    }

    /**
     * One synced field of an entity type.
     * @param type - The Java entity type, such as `minecraft:zombie_villager`.
     * @param field - The field as Java names it, such as `ZombieVillager.DATA_VILLAGER_DATA`.
     * @returns The field, or undefined when the type has no such field.
     */
    public fieldOf(type: string, field: string): JavaEntityDataField | undefined {
        return this.layoutOf(type)?.get(field);
    }

    private layoutOf(type: string): ReadonlyMap<string, JavaEntityDataField> | undefined {
        if (this.layouts.has(type)) return this.layouts.get(type);
        const classes = Object.hasOwn(this.capture.types, type) ? this.capture.types[type] : undefined;
        const layout =
            classes === undefined
                ? undefined
                : new Map(
                      classes
                          .flatMap((owner) => this.capture.classes[owner] ?? [])
                          .map(({ name, serializer }, index) => [name, { name, index, serializer }])
                  );
        this.layouts.set(type, layout);
        return layout;
    }
}
