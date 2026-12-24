/**
 * What replication keeps of a world's entities, folded from the change log
 * ([ADR 0016](../../../../../docs/adr/0016-replication-reads-the-change-log.md)).
 *
 * An entity enters the replica with the saved form its membership entry carries, and every
 * entity and slot entry after it is written over that form, field by field, until a leaving entry
 * takes it out. The replica holds plain data only: each logged field by the name its entries
 * address it with (`entity/data/savedForm.ts`), and each container slot. It reads nothing of the
 * live simulation.
 *
 * {@link EntityReplica.view} answers what a client is shown of an entity, as the
 * {@link EntityView} a store actor makes from live state (`entity/data/actorView.ts`). The
 * component-derived part of the metadata is read off the component set the entity's type and its
 * logged groups resolve to, which is content and not simulation state.
 */
import type { EntityType, PropertyDefinition, PropertyValue } from '@jsprismarine/entities';
import { javaEntityNavigation } from '@jsprismarine/entities';
import { peekAmountOf } from '@jsprismarine/entities/components/peek';

import type { ServerContent } from '../../content/ServerContent';
import type { ComponentView } from '../../entity/data/actorMetadata';
import { componentMetadataFacts, END_CRYSTAL_IDENTIFIER, projectActorMetadata } from '../../entity/data/actorMetadata';
import { orbValueOf } from '../../entity/data/experienceOrbs';
import { rocketAttachment, rocketFireworksOf } from '../../entity/data/fireworkRockets';
import { PLAYER_IDENTIFIER } from '../../entity/playerOverlay';
import type { EntityAppearance, EntityView, ShownHealth, ShownPose } from '../../entity/data/actorView';
import { villagerFieldOf } from '../../entity/data/actorView';
import { villagerViewOf } from '../../entity/data/villagerProfession';
import { conditionField } from '../../entity/data/DataEntity';
import { ITEM_COMPONENT } from '../../entity/data/droppedItems';
import {
    attributeIn,
    bodyFieldValue,
    booleanField,
    equipmentInventorySlotsIn,
    identityIn,
    optionalNumberField,
    propertyIn,
    statusEffectsIn,
    stringsIn
} from '../../entity/data/entityFields';
import { loggedFieldsOfSavedForm, loggedSlotsOfSavedForm } from '../../entity/data/savedForm';
import { MOB_EQUIPMENT_SLOTS } from '../../entity/equipment';
import type { MobEquipmentSlot } from '../../entity/equipment';
import { mobEquipmentAddress } from '../../inventory/EntityInventory';
import type { SlotAddress } from '../../inventory/EntityInventory';
import { SHOWN_PLAYER_COMPONENTS, shownPlayerStateIn, slotKey } from '../../entity/playerShown';
import type { ShownPlayerState } from '../../entity/playerShown';
import type { EntityId } from '../../world/changelog/ChangeEntry';
import type { SealedTick } from '../../world/changelog/ChangeLog';
import { estimatePlainBytes } from '../../world/changelog/changeLogCost';
import type { PlainData, PlainRecord } from '../../world/changelog/PlainData';
import { isPlainRecord } from '../../world/changelog/PlainData';
import { syncedPropertiesOf } from '../../editions/bedrock/actorProperties';
import { withBoatVariant } from '../../entity/data/bedrockBoats';

/** The entity a logged firework rocket attachment names, or undefined for none. */
const attachedEntityIn = (value: PlainData): number | undefined =>
    rocketAttachment.is(value) ? value.entity : undefined;

/** The vehicle a logged `vehicle` field names, or undefined for none. */
const vehicleIn = (value: PlainData): EntityId | undefined =>
    typeof value === 'number' ? BigInt(value) : typeof value === 'bigint' ? value : undefined;

/** The prefix a leash holder's identity carries when the holder is a player. */
const PLAYER_HOLDER_PREFIX = 'player:';

/** The prefix of the fields an entity's property values are logged as. */
const PROPERTY_FIELD_PREFIX = 'property:';

/** The field a shell's openness is logged as. */
const PEEK_FIELD = 'component:minecraft:peek';

/** The field the entity a firework rocket is attached to is logged as. */
const ATTACHMENT_FIELD = `component:${rocketAttachment.component}`;

/** The fields {@link isAppearanceField} answers for by name. */
const APPEARANCE_FIELDS: ReadonlySet<string> = new Set([
    'groups',
    'fireTicks',
    conditionField('in_water'),
    'fuseTicks',
    'tradeTier',
    'sleepingPos',
    'owner',
    'leash',
    'nameTag',
    'color',
    'beamTarget',
    'showBottom',
    'silent',
    PEEK_FIELD,
    ATTACHMENT_FIELD,
    'seat',
    'steeredBy',
    'standTicks',
    'dashCooldown',
    ...SHOWN_PLAYER_COMPONENTS
]);

/**
 * Whether a logged field is one that {@link EntityReplica.appearance} reads, or a component of a
 * player its metadata shows. An entity none of whose were written looks as it did, with two
 * exceptions that no field of its own says: its leash's holder came or went, or the content changed.
 */
export const isAppearanceField = (field: string): boolean =>
    APPEARANCE_FIELDS.has(field) || field.startsWith(PROPERTY_FIELD_PREFIX);

/** One entity as the replica holds it, or as it entered within a tick. */
export type HeldEntity = {
    /** Where the entity stands in the order the replica took entities in, which is the store's. */
    readonly order: number;
    readonly identifier: string;
    /**
     * The type clients are shown: the identifier, or for an inert actor the one it was saved with
     * (`savedForm`'s `shownAs`).
     */
    readonly shownIdentifier: string;
    /** The stable identity a leash names its holder by. */
    readonly persistentIdentity: string | undefined;
    /** The `block` the spawn data names, which a falling block shows and nothing writes. */
    readonly spawnBlock: unknown;
    /** The `states` the spawn data gives that block. */
    readonly spawnBlockStates?: unknown;
    /** The wood a boat's placing item named, from its spawn data. */
    readonly spawnVariant?: unknown;
    /** The points its spawn data gives each orb, which an experience orb shows and nothing writes. */
    readonly orbValue: number;
    /** The `minecraft:fireworks` its spawn data gives it, which a firework rocket shows and nothing writes. */
    readonly fireworks?: Readonly<Record<string, unknown>> | undefined;
    readonly fields: Map<string, PlainData>;
    /** Each container slot by `container:slot`, holding an item's saved form or nothing. */
    readonly slots: Map<string, PlainRecord | null>;
};

/**
 * One entity entering or leaving, in the order the tick's entries say. An entering entity comes
 * with itself as it entered, before the entries after its entry wrote over it.
 */
export type MembershipChange =
    | { readonly change: 'enter'; readonly entity: EntityId; readonly entering: HeldEntity }
    | { readonly change: 'leave'; readonly entity: EntityId };

/** What one sealed tick changed in the entities clients see. Built for the caller, which may keep and change it. */
export type EntityTickChanges = {
    /** The entities that entered the world, in the order they entered. */
    readonly entered: ReadonlySet<EntityId>;
    /** The entities that left it, in the order they left. */
    readonly left: ReadonlySet<EntityId>;
    /** Every entering and leaving, in the order of the tick's entries. */
    readonly memberships: readonly MembershipChange[];
    /**
     * The fields each entity still held at the end of the tick had written, by entity: since the
     * tick began, or since its entering entry for one that entered.
     */
    readonly fields: Map<EntityId, Set<string>>;
    /** The slots each entity still held at the end of the tick had written, as `container:slot`. */
    readonly slots: Map<EntityId, Set<string>>;
    /** The entities the tick asked to have synced at once. */
    readonly needingSync: readonly EntityId[];
};

/** An entity the replica holds, by its id, or one as it entered. */
export type EntityRef = EntityId | HeldEntity;

/** How clients are shown an entity: as a player, as a dropped stack, or as any other actor. */
export type ShownKind = 'player' | 'item' | 'actor';

/** What the replica holds and what it has done, by count. */
export type EntityReplicaCounts = {
    /** The entities it holds. */
    readonly entities: number;
    /** The estimated bytes of their fields and slots (`estimatePlainBytes`). */
    readonly bytes: number;
    /** Membership, entity and slot entries read from sealed ticks. */
    readonly entriesRead: number;
    /** Appearances projected from held fields, alone or as part of a view. */
    readonly appearances: number;
};

/** Resolves a player's identity to the runtime id it has in this world, if it is here. */
export type PlayerIdOf = (identity: string) => number | undefined;

const addTo = (changes: Map<EntityId, Set<string>>, entity: EntityId, name: string): void => {
    let names = changes.get(entity);
    if (names === undefined) {
        names = new Set();
        changes.set(entity, names);
    }
    names.add(name);
};

/** The entities of one world as replication last read them. */
export class EntityReplica {
    private readonly entities = new Map<EntityId, HeldEntity>();
    private readonly byIdentity = new Map<string, EntityId>();
    /** One component view per type and group list, so the facts read off it are cached with it. */
    private readonly componentViews = new Map<string, ComponentView>();
    private viewsGeneration: number | undefined;
    /** Who rides each vehicle, in the order they got on. */
    private readonly riders = new Map<EntityId, readonly EntityId[]>();
    /** The entities whose leash names a holder, whose metadata a holder entering or leaving changes. */
    private readonly leashedEntities = new Set<EntityId>();
    private entered = 0;
    private entriesRead = 0;
    private appearances = 0;

    /**
     * @param content - The content now, whose entity types the component sets resolve against.
     */
    public constructor(private readonly content: () => ServerContent) {}

    /**
     * Reads the membership, entity and slot entries of one sealed tick into the replica. An entry
     * for an entity the replica does not hold is passed over: its entity entered before the
     * replica was attached, and no entry carried its saved form.
     * @param sealed - The tick, read once.
     * @returns What changed, for the flush.
     */
    public read(sealed: SealedTick): EntityTickChanges {
        const entered = new Set<EntityId>();
        const left = new Set<EntityId>();
        const memberships: MembershipChange[] = [];
        const fields = new Map<EntityId, Set<string>>();
        const slots = new Map<EntityId, Set<string>>();
        const needingSync: EntityId[] = [];
        for (const entry of sealed.entries) {
            if (entry.kind === 'membership') {
                this.entriesRead++;
                if (entry.change === 'enter') {
                    const held = this.enter(entry.entity, entry.saved);
                    left.delete(entry.entity);
                    entered.add(entry.entity);
                    // A copy, so the entries after this one write over the replica and not over it.
                    const entering = { ...held, fields: new Map(held.fields), slots: new Map(held.slots) };
                    memberships.push({ change: 'enter', entity: entry.entity, entering });
                } else {
                    this.leave(entry.entity);
                    entered.delete(entry.entity);
                    left.add(entry.entity);
                    memberships.push({ change: 'leave', entity: entry.entity });
                }
                fields.delete(entry.entity);
                slots.delete(entry.entity);
                continue;
            }
            if (entry.kind === 'occurrence') {
                if (entry.occurrence === 'needs-sync') needingSync.push(entry.data.entity);
                continue;
            }
            if (entry.kind !== 'field') continue;
            if (entry.field === 'entity') {
                this.entriesRead++;
                const { entity, field } = entry.address;
                const held = this.entities.get(entity);
                if (held === undefined) continue;
                if (field === 'vehicle') this.noteVehicle(entity, held.fields.get('vehicle') ?? null, entry.after);
                held.fields.set(field, entry.after);
                if (field === 'leash') this.noteLeash(entity, entry.after);
                addTo(fields, entity, field);
                continue;
            }
            if (entry.field !== 'inventory-slot') continue;
            this.entriesRead++;
            const { entity, container, slot } = entry.address;
            const held = this.entities.get(entity);
            if (held === undefined) continue;
            const key = slotKey(container, slot);
            held.slots.set(key, entry.after);
            addTo(slots, entity, key);
        }
        return { entered, left, memberships, fields, slots, needingSync };
    }

    /** One entity as the replica holds it, or undefined when it holds none by that id. */
    public held(entity: EntityId): HeldEntity | undefined {
        return this.entities.get(entity);
    }

    /** Every entity the replica holds by its id, in the order it took them in. */
    public entries(): IterableIterator<[EntityId, HeldEntity]> {
        return this.entities.entries();
    }

    /** What an entity rides, by its id, or undefined when it rides nothing. */
    public vehicleOf(entity: EntityRef): EntityId | undefined {
        return vehicleIn(this.resolve(entity)?.fields.get('vehicle') ?? null);
    }

    /** Who rides an entity, in the order the change log seated them, the first of them steering. */
    public ridersOf(vehicle: EntityId): readonly EntityId[] {
        return this.riders.get(vehicle) ?? [];
    }

    /** The entities whose leash names a holder. */
    public leashed(): ReadonlySet<EntityId> {
        return this.leashedEntities;
    }

    /**
     * How clients are shown an entity: a store player as a player, a dropped stack as an item, and
     * anything else, a player no store player started included, as an actor.
     */
    public kindOf(ref: EntityRef): ShownKind | undefined {
        const held = this.resolve(ref);
        if (held === undefined) return undefined;
        if (this.playerOf(held) !== undefined) return 'player';
        const type = this.typeOf(held.identifier);
        const groups = stringsIn('groups', held.fields.get('groups') ?? []);
        return this.componentView(held.identifier, type, groups).hasComponent(ITEM_COMPONENT) ? 'item' : 'actor';
    }

    /** Whether the replica holds an entity. */
    public has(entity: EntityId): boolean {
        return this.entities.has(entity);
    }

    /** Every entity the replica holds, in the order they entered. */
    public ids(): IterableIterator<EntityId> {
        return this.entities.keys();
    }

    /**
     * One logged field of an entity as the replica holds it.
     * @returns The value, or undefined when the entity or the field is not held.
     */
    public field(entity: EntityRef, name: string): PlainData | undefined {
        return this.resolve(entity)?.fields.get(name);
    }

    /**
     * One container slot of an entity as the replica holds it.
     * @returns The item's saved form, null for an empty slot, or undefined when it is not held.
     */
    public slot(entity: EntityRef, container: string, slot: number): PlainRecord | null | undefined {
        return this.resolve(entity)?.slots.get(slotKey(container, slot));
    }

    /**
     * What clients are shown of a store player beside its entity: its head yaw, its hand, its
     * sprint, its game mode and its breath.
     * @returns The state, or undefined when the replica does not hold the entity or it is no store
     *   player.
     */
    public player(entity: EntityRef): ShownPlayerState | undefined {
        const held = this.resolve(entity);
        return held === undefined ? undefined : this.playerOf(held);
    }

    /**
     * What a client is shown of an entity, from the fields the replica holds.
     * @param playerIdOf - Resolves a player that holds a leash to its runtime id in this world.
     * @returns The view, or undefined when the replica does not hold the entity.
     */
    public view(entity: EntityRef, playerIdOf?: PlayerIdOf): EntityView | undefined {
        const held = this.resolve(entity);
        return held === undefined ? undefined : this.viewOf(held, playerIdOf);
    }

    /** The {@link view} of an entity in hand. */
    public viewOf(held: HeldEntity, playerIdOf?: PlayerIdOf): EntityView {
        return {
            identifier: held.identifier,
            pose: this.pose(held),
            velocity: bodyFieldValue('velocity', held.fields.get('velocity') ?? null),
            onGround: this.onGround(held),
            health: this.health(held),
            statusEffects: statusEffectsIn(held.fields.get('statusEffects') ?? null),
            ...this.appearance(held, playerIdOf)
        };
    }

    /** Where an entity stands and faces, as its {@link view} shows it. */
    public pose({ fields }: HeldEntity): ShownPose {
        const position = bodyFieldValue('position', fields.get('position') ?? null);
        const yaw = fields.get('yaw') ?? null;
        return {
            x: position.x,
            y: position.y,
            z: position.z,
            yaw: bodyFieldValue('yaw', yaw),
            // A log written before bodies had a head of their own holds no head yaw; the head
            // then faces where the body does.
            headYaw: bodyFieldValue('headYaw', fields.get('headYaw') ?? yaw),
            pitch: bodyFieldValue('pitch', fields.get('pitch') ?? null)
        };
    }

    /** Whether an entity stands on something, as its {@link view} shows it. */
    public onGround({ fields }: HeldEntity): boolean {
        return booleanField('condition')(fields.get(conditionField('on_ground')) ?? null);
    }

    /** An entity's health, as its {@link view} shows it. */
    public health({ fields }: HeldEntity): ShownHealth | undefined {
        const health = attributeIn(fields.get('attribute:health') ?? null);
        return health === null ? undefined : { current: health.current, max: health.max };
    }

    /**
     * How an entity looks, as its {@link view} shows it, from the fields {@link isAppearanceField}
     * names and nothing else the replica holds of it.
     */
    public appearance(held: HeldEntity, playerIdOf?: PlayerIdOf): EntityAppearance {
        this.appearances++;

        const value = (name: string): PlainData => held.fields.get(name) ?? null;
        const type = this.typeOf(held.identifier);
        const groups = stringsIn('groups', value('groups'));
        const beam = bodyFieldValue('beamTarget', value('beamTarget'));
        const sleepingPos = bodyFieldValue('sleepingPos', value('sleepingPos'));
        const metadata = projectActorMetadata(
            withBoatVariant(
                held.identifier,
                held.spawnVariant,
                componentMetadataFacts(this.componentView(held.identifier, type, groups))
            ),
            {
                onFire: bodyFieldValue('fireTicks', value('fireTicks')) > 0,
                inWater: booleanField('condition')(value(conditionField('in_water'))),
                fuseTicks: bodyFieldValue('fuseTicks', value('fuseTicks')),
                tradeTier: bodyFieldValue('tradeTier', value('tradeTier')),
                ...(sleepingPos === undefined ? {} : { sleepingPos }),
                player: held.identifier === PLAYER_IDENTIFIER,
                owned: bodyFieldValue('owner', value('owner')) !== undefined,
                leashHolderId: this.holderOf(identityIn('leash', value('leash')), playerIdOf),
                nameTag: bodyFieldValue('nameTag', value('nameTag')),
                color: bodyFieldValue('color', value('color')),
                beamX: beam === undefined ? undefined : Math.floor(beam.x),
                beamY: beam === undefined ? undefined : Math.floor(beam.y),
                beamZ: beam === undefined ? undefined : Math.floor(beam.z),
                endCrystal: held.identifier === END_CRYSTAL_IDENTIFIER,
                showBottom: bodyFieldValue('showBottom', value('showBottom')) !== false,
                // A log written before entities kept `Silent` holds no such field.
                silent: value('silent') === true,
                spawnBlock: held.spawnBlock,
                spawnBlockStates: held.spawnBlockStates,
                orbValue: held.orbValue,
                peek: peekAmountOf(value(PEEK_FIELD)),
                fireworks: held.fireworks,
                attachedTo: attachedEntityIn(value(ATTACHMENT_FIELD)),
                seat: bodyFieldValue('seat', value('seat')),
                steered: bodyFieldValue('steeredBy', value('steeredBy')) !== undefined,
                // A log written before horses stood and camels dashed holds neither count.
                standing: (optionalNumberField('standTicks')(value('standTicks')) ?? 0) > 0,
                dashCoolingDown: (optionalNumberField('dashCooldown')(value('dashCooldown')) ?? 0) > 0
            }
        );

        return {
            metadata,
            properties: syncedPropertiesOf(propertiesOf(type?.entity.description.properties, held.fields)),
            ...villagerFieldOf(
                type === undefined
                    ? undefined
                    : villagerViewOf(type.entity, groups, bodyFieldValue('tradeTier', value('tradeTier')))
            )
        };
    }

    /**
     * Which slot each of a mob's equipment slots reads: its own container slot, or the
     * `inventory` slot the aliases the replica holds point it at.
     * @returns The slots, or undefined when the replica does not hold the entity.
     */
    public equipmentAddresses(entity: EntityRef): ReadonlyMap<MobEquipmentSlot, SlotAddress> | undefined {
        const held = this.resolve(entity);
        if (held === undefined) return undefined;
        const aliases = new Map(equipmentInventorySlotsIn(held.fields.get('equipmentInventorySlots') ?? []));
        return new Map(
            MOB_EQUIPMENT_SLOTS.map((slot): [MobEquipmentSlot, SlotAddress] => {
                const index = aliases.get(slot);
                return [
                    slot,
                    index === undefined ? mobEquipmentAddress(slot) : { container: 'inventory', slot: index }
                ];
            })
        );
    }

    /** What the replica holds and what it has done. */
    public counts(): EntityReplicaCounts {
        let bytes = 0;
        for (const { fields, slots } of this.entities.values()) {
            for (const [name, value] of fields) bytes += name.length * 2 + estimatePlainBytes(value);
            for (const [key, value] of slots) bytes += key.length * 2 + estimatePlainBytes(value);
        }
        return { entities: this.entities.size, bytes, entriesRead: this.entriesRead, appearances: this.appearances };
    }

    private enter(entity: EntityId, saved: PlainRecord): HeldEntity {
        this.leave(entity);
        const record = saved['record'];
        const plainRecord = record !== undefined && isPlainRecord(record) ? record : {};
        const identifier = typeof plainRecord['identifier'] === 'string' ? plainRecord['identifier'] : '';
        const shownAs = saved['shownAs'];
        const identity = plainRecord['persistentIdentity'];
        const spawnData = plainRecord['spawnData'];
        const held: HeldEntity = {
            order: this.entered++,
            identifier,
            shownIdentifier: typeof shownAs === 'string' ? shownAs : identifier,
            persistentIdentity: typeof identity === 'string' ? identity : undefined,
            spawnBlock: spawnData !== undefined && isPlainRecord(spawnData) ? spawnData['block'] : undefined,
            spawnBlockStates: spawnData !== undefined && isPlainRecord(spawnData) ? spawnData['states'] : undefined,
            spawnVariant: spawnData !== undefined && isPlainRecord(spawnData) ? spawnData['variant'] : undefined,
            orbValue: orbValueOf(spawnData !== undefined && isPlainRecord(spawnData) ? spawnData : undefined),
            fireworks: rocketFireworksOf(spawnData !== undefined && isPlainRecord(spawnData) ? spawnData : undefined),
            fields: loggedFieldsOfSavedForm(saved),
            slots: loggedSlotsOfSavedForm(saved)
        };
        this.entities.set(entity, held);
        this.noteVehicle(entity, null, held.fields.get('vehicle') ?? null);
        if (typeof identity === 'string') this.byIdentity.set(identity, entity);
        this.noteLeash(entity, held.fields.get('leash') ?? null);
        return held;
    }

    private leave(entity: EntityId): void {
        const held = this.entities.get(entity);
        if (held === undefined) return;
        this.entities.delete(entity);
        this.leashedEntities.delete(entity);
        this.noteVehicle(entity, held.fields.get('vehicle') ?? null, null);
        if (held.persistentIdentity !== undefined && this.byIdentity.get(held.persistentIdentity) === entity)
            this.byIdentity.delete(held.persistentIdentity);
    }

    /** Moves a rider from the riders of the vehicle it rode to the end of the riders of the one it rides now. */
    private noteVehicle(entity: EntityId, before: PlainData, after: PlainData): void {
        const from = vehicleIn(before);
        const to = vehicleIn(after);
        if (from === to) return;
        if (from !== undefined) {
            const remaining = this.ridersOf(from).filter((rider) => rider !== entity);
            if (remaining.length === 0) this.riders.delete(from);
            else this.riders.set(from, remaining);
        }
        if (to !== undefined) this.riders.set(to, [...this.ridersOf(to), entity]);
    }

    private noteLeash(entity: EntityId, leash: PlainData): void {
        if (leash === null) this.leashedEntities.delete(entity);
        else this.leashedEntities.add(entity);
    }

    private resolve(ref: EntityRef): HeldEntity | undefined {
        return typeof ref === 'bigint' ? this.entities.get(ref) : ref;
    }

    private playerOf(held: HeldEntity): ShownPlayerState | undefined {
        return shownPlayerStateIn((name) => held.fields.get(name));
    }

    /** The runtime id of a leash holder named by its identity, as `EntityRuntime.leashHolderIdOf` finds it. */
    private holderOf(identity: string | undefined, playerIdOf: PlayerIdOf | undefined): number | undefined {
        if (identity === undefined) return undefined;
        const held = this.byIdentity.get(identity);
        if (held !== undefined) return Number(held);
        if (!identity.startsWith(PLAYER_HOLDER_PREFIX)) return undefined;
        return playerIdOf?.(identity.slice(PLAYER_HOLDER_PREFIX.length));
    }

    private typeOf(identifier: string): EntityType | undefined {
        const registry = this.content().entities.registry;
        if (this.viewsGeneration !== registry.generation) {
            this.componentViews.clear();
            this.viewsGeneration = registry.generation;
        }
        return registry.get(identifier);
    }

    /** The component set a type and its active groups resolve to, as the live instance builds it. */
    private componentView(identifier: string, type: EntityType | undefined, groups: readonly string[]): ComponentView {
        const key = [identifier, ...groups].join('\n');
        const cached = this.componentViews.get(key);
        if (cached !== undefined) return cached;

        // Base components first, then each group in the order it became active, a later one
        // replacing an earlier component of the same name: `EntityInstance`'s own order.
        const active = new Map<string, unknown>();
        for (const component of type?.components ?? []) active.set(component.name, component.params);
        for (const group of groups)
            for (const component of type?.groups.get(group)?.components ?? [])
                active.set(component.name, component.params);
        const javaNavigation = javaEntityNavigation(identifier, this.content().entities.javaNavigation);
        const view: ComponentView = {
            get componentSetToken() {
                return view;
            },
            componentParams: (name) => active.get(name),
            hasComponent: (name) => active.has(name),
            javaNavigation
        };
        this.componentViews.set(key, view);
        return view;
    }
}

/** An entity's property values as the replica holds them, over its type's definitions in their order. */
const propertiesOf = (
    definitions: ReadonlyMap<string, PropertyDefinition> | undefined,
    fields: ReadonlyMap<string, PlainData>
) => ({
    names: (): readonly string[] => [...(definitions?.keys() ?? [])],
    definition: (name: string): PropertyDefinition | undefined => definitions?.get(name),
    get: (name: string): PropertyValue | undefined => {
        const value = fields.get(`${PROPERTY_FIELD_PREFIX}${name}`);
        return value === undefined ? undefined : propertyIn(value);
    }
});
