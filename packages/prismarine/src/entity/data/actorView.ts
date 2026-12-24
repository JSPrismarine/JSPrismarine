/**
 * What a client is shown of a store entity, as one plain view.
 *
 * A store actor (`storeActors.ts`) shows an entity from live store state and the entity replica
 * (`network/replica/EntityReplica.ts`) from the change log. Both build an {@link EntityView}
 * through the same helpers, here and in `actorMetadata.ts`, so the two cannot drift apart, and a
 * test can hold one against the other.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { Attribute, AttributeIds, Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { SyncedProperties } from '@jsprismarine/protocol/bedrock/wire/structures/SyncedProperties';

import { syncedPropertiesOf } from '../../editions/bedrock/actorProperties';
import type { StatusEffect } from '../StatusEffect';
import { actorMetadataProjection } from './actorMetadata';
import type { ActorMetadataProjection } from './actorMetadata';
import type { DataEntity } from './DataEntity';
import { villagerViewOf } from './villagerProfession';
import type { VillagerView } from './villagerProfession';

/** A view's villager field, left out for an entity that is no villager. */
export const villagerFieldOf = (villager: VillagerView | undefined): { readonly villager?: VillagerView } =>
    villager === undefined ? {} : { villager };

/** Where an entity stands and faces, which a move is measured from. */
export interface ShownPose {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
    /** Where the head faces, which a look turns apart from the body. */
    readonly headYaw: number;
    readonly pitch: number;
}

/** The health a client is shown: the current value and the most it can be. */
export interface ShownHealth {
    readonly current: number;
    readonly max: number;
}

/**
 * The attributes a client is sent for an entity with the given health.
 *
 * The type's maximum rather than `Attributes.getDefaults`' twenty, so a client draws a ten-health
 * cow with five hearts instead of with two and a half. A type with no health is sent none, so an
 * armor stand is not drawn as a living thing.
 * @param health - The entity's health, or undefined for a type with none.
 */
export const healthAttributesOf = (health: ShownHealth | undefined): Attributes => {
    const attributes = new Attributes(health === undefined ? [] : Attributes.getDefaults());
    if (health !== undefined)
        attributes.setAttribute(
            new Attribute({
                name: AttributeIds.Health,
                min: 0,
                max: health.max,
                def: health.max,
                value: health.current
            })
        );
    return attributes;
};

/**
 * Everything a client is shown of one store entity that its store fields decide: where it is,
 * its metadata, its health, its synced properties and its status effects.
 *
 * What it holds and wears is in its slots, which the replica reads apart
 * (`EntityReplica.equipment`). What a player's own components add (breath, sprinting, flight) and
 * what a session holds of a player (its skin and its name) are not part of it.
 */
export type EntityView = {
    readonly identifier: string;
    readonly pose: ShownPose;
    readonly velocity: EntityPosition;
    readonly onGround: boolean;
    readonly metadata: ActorMetadataProjection;
    readonly health: ShownHealth | undefined;
    readonly properties: SyncedProperties;
    readonly statusEffects: readonly StatusEffect[];
    /** What a villager's outfit and badge are drawn from, or undefined for any other entity. */
    readonly villager?: VillagerView;
};

/** The part of an {@link EntityView} its metadata packet carries, and the outfit a villager's metadata is drawn from. */
export type EntityAppearance = Pick<EntityView, 'metadata' | 'properties' | 'villager'>;

/**
 * The view of a live store entity.
 * @param leashHolderId - Runtime id of the entity holding its leash, when one is loaded.
 */
export const entityViewOf = (entity: DataEntity, leashHolderId?: number): EntityView => {
    const { body, instance } = entity;
    const at = body.position;
    const health = instance.attributes.get('health');
    return {
        identifier: entity.identifier,
        pose: { x: at.x, y: at.y, z: at.z, yaw: body.yaw, headYaw: body.headYaw, pitch: body.pitch },
        velocity: { ...body.velocity },
        onGround: body.conditions.has('on_ground'),
        metadata: actorMetadataProjection(entity, leashHolderId),
        health: health === undefined ? undefined : { current: health.current, max: health.max },
        properties: syncedPropertiesOf(instance.properties),
        statusEffects: [...body.statusEffects.values()],
        ...villagerFieldOf(villagerViewOf(instance.type.entity, instance.activeComponentGroups(), body.tradeTier))
    };
};
