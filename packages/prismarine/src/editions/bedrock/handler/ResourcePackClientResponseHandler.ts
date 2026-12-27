import { PlayerRespawnState } from '@jsprismarine/minecraft';
import RespawnPacket from '@jsprismarine/protocol/bedrock/packet/RespawnPacket';

import type { Vector3 } from '@jsprismarine/math';
import { DisconnectReason } from '@jsprismarine/minecraft';
import StartGamePacket from '@jsprismarine/protocol/bedrock/packet/StartGamePacket';
import type PlayerSession from '../../../player/PlayerSession';
import { eyePositionAt } from '../../../entity/playerEyes';
import { syncActorPropertyPacket } from '../actorProperties';
import { announceArrival, playerArriving } from '../../../player/playerArrival';
import BiomeDefinitionListPacket, {
    appendBiomeDefinitions
} from '@jsprismarine/protocol/bedrock/packet/BiomeDefinitionListPacket';
import FeatureRegistryPacket from '@jsprismarine/protocol/bedrock/packet/FeatureRegistryPacket';
import ItemRegistryPacket from '@jsprismarine/protocol/bedrock/packet/ItemRegistryPacket';
import JigsawStructureDataPacket from '@jsprismarine/protocol/bedrock/packet/JigsawStructureDataPacket';
import type ResourcePackClientResponsePacket from '@jsprismarine/protocol/bedrock/packet/ResourcePackClientResponsePacket';
import ResourcePackDataInfoPacket, { PackType } from '@jsprismarine/protocol/bedrock/packet/ResourcePackDataInfoPacket';
import ResourcePackStackPacket from '@jsprismarine/protocol/bedrock/packet/ResourcePackStackPacket';
import { RESOURCE_PACK_CHUNK_SIZE } from '../../../resourcePacks/ServedResourcePacks';
import { allowPackDownloads } from '../resourcePackDownloads';
import { EditorPackType, ResourcePackStatus } from '@jsprismarine/protocol';
import { joinContentPayloads } from '../contentPayloads';
import { customDimensionData } from '../customDimensionData';
import { knownOverworldSpawnOf, overworldSpawnOf, playerSpawnPositionPacket } from '../spawnPosition';
import { allSent } from '../../../network/allSent';
import { outsideTick } from '../../../world/TickContext';
import { whenInputCommits } from '../../../world/inputUnit';
import type { World } from '../../../world/World';
import { createStartGameData } from '../startGameData';
import { experimentToggles } from '../../../world/WorldExperiments';
import { sendCachedJoinPacket } from '../joinPacketCache';
import type { InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import { aimAssistPresetsPacket, cameraPresetsPacket } from '../cameraJoinPackets';
import { showScoreboard } from '../../../command/host/scoreboard';
import { packBiomesOf } from '../../../content/packBiomes';
import type { ServerContent } from '../../../content/ServerContent';
import { actorIdentifiersFor } from '../actorIdentifiers';
import { sendCraftingData, sendCreativeContents } from '../joinContent';

/** The spawn of a world and its level's Overworld spawn, when both are found. */
/**
 * The join's biome list: the codec's captured vanilla list, with the content's pack biomes after
 * it, as BDS sends them. The join cache keeps one per content and codec.
 */
const biomeDefinitionsFor = (
    vanilla: Buffer | undefined,
    content: ServerContent | undefined
): BiomeDefinitionListPacket => {
    const packet = new BiomeDefinitionListPacket();
    const added = content === undefined ? [] : packBiomesOf(content.biomes);
    if (vanilla !== undefined && added.length > 0) packet.definitions = appendBiomeDefinitions(vanilla, added);
    return packet;
};

const knownSpawns = (world: World): { readonly world: Vector3; readonly overworld: Vector3 } | undefined => {
    const spawn = world.getKnownSpawnPosition();
    const overworld = knownOverworldSpawnOf(world);
    return spawn === null || overworld === null ? undefined : { world: spawn, overworld };
};

/**
 * Drives the end of the login exchange, from the client's answer about resource packs to the
 * burst of registries and world state that puts it in a world.
 */
export default class ResourcePackClientResponseHandler implements InputLaneHandler<ResourcePackClientResponsePacket> {
    public static PacketName = 'ResourcePackClientResponsePacket';
    public readonly phases = ['resourcePacks'] as const;
    public readonly lane = 'input';

    /**
     * The `Respawn` packets that end a join, as `[position, state, runtime id]`.
     *
     * For a player placed at the spawn, the three a Bedrock Dedicated Server sends: searching
     * at the requested spot's eyes, searching at its feet, then ready at the final spot's eyes,
     * all with runtime id 0. BDS sends the ready one about a third of a second later, once its
     * search is done and before the client has asked for a chunk radius; this server has
     * finished placing the player already.
     *
     * None for a player returning to a saved position. What BDS sends then has not been
     * measured, and this server sent none before.
     */
    private static joinRespawns(
        session: Pick<PlayerSession, 'getJoinSpawn'>
    ): Array<[Vector3, PlayerRespawnState, bigint]> {
        const joinSpawn = session.getJoinSpawn();
        if (joinSpawn === null) return [];

        return [
            [eyePositionAt(joinSpawn.requested), PlayerRespawnState.SEARCHING_FOR_SPAWN, 0n],
            [joinSpawn.requested, PlayerRespawnState.SEARCHING_FOR_SPAWN, 0n],
            [eyePositionAt(joinSpawn.position), PlayerRespawnState.READY_TO_SPAWN, 0n]
        ];
    }

    /**
     * Sessions whose join has started, so a repeated `Completed` cannot start it again.
     *
     * Kept here rather than on the session because this handler is the only reader. A
     * `WeakSet` entry goes away with the session, so nothing has to clear it on disconnect.
     */
    private readonly joined = new WeakSet<PlayerSession>();

    /**
     * Answers each status and drops anything else.
     *
     * `HaveAllPacks` gets the pack stack and `Completed` starts the join, each at most once
     * per session. A client that repeats either after its join started is logged and ignored:
     * a second burst would announce the player to everyone again and fire a second
     * `playerSpawn`. `Completed` is accepted without a `HaveAllPacks` before it, since the
     * client is the one that knows whether it has the stack.
     *
     * `Refused` is the player declining packs the server requires, and ends the connection with
     * a resource pack reason, which is what a vanilla server does, instead of leaving the client
     * on the loading screen until RakNet times it out. `SendPacks` asks the server to send the
     * packs in `Downloading Packs`, and gets one `ResourcePackDataInfoPacket` per pack; the
     * client then asks for each pack's chunks. One the server never offered ends the connection
     * the same way a refusal does. The stack `HaveAllPacks` gets lists the packs the server
     * offers, top first.
     *
     * A status outside the four, which `decodePayload` never produces but a caller can set, is
     * logged at debug level and dropped.
     */
    public handle(packet: ResourcePackClientResponsePacket, context: InputContext): undefined {
        const { session, log, step } = context;
        const { name } = session.identity;
        const response = packet.getPacketData();

        if (response === null) {
            log.debug(`${name} sent an empty resource pack response; dropped`);
            return;
        }

        switch (response.status) {
            case ResourcePackStatus.Refused:
                // The kick queues the goodbye and takes the player off in this input's unit; the
                // step lets the connection close without waiting for it.
                step.output(session.kick('Declined the resource packs', DisconnectReason.RESOURCE_PACK_PROBLEM));
                return;

            case ResourcePackStatus.SendPacks: {
                const packs = response.packIds.map((id) => context.services.resourcePacks.find(id));
                if (packs.length === 0 || packs.includes(undefined)) {
                    log.debug(
                        `${name} asked for resource packs ${response.packIds.join(', ')}, not all of which the server offers`
                    );
                    // As for a refusal.
                    step.output(
                        session.kick(
                            'Asked for resource packs this server does not have',
                            DisconnectReason.RESOURCE_PACK_PROBLEM
                        )
                    );
                    return;
                }
                allowPackDownloads(
                    session,
                    packs.filter((pack) => pack !== undefined)
                );
                const sends = packs.flatMap((pack, index) => {
                    if (pack === undefined) return [];
                    const info = new ResourcePackDataInfoPacket();
                    // The name the client asked by, which it matches the answer against.
                    info.resourceName = response.packIds[index]!;
                    info.chunkSize = RESOURCE_PACK_CHUNK_SIZE;
                    info.numberOfChunks = pack.chunkCount;
                    info.fileSize = BigInt(pack.bytes.byteLength);
                    info.fileHash = pack.sha256;
                    info.isPremiumPack = false;
                    info.packType = PackType.Resources;
                    return [session.getConnection().sendDataPacket(info)];
                });
                step.output(allSent(sends));
                return;
            }

            case ResourcePackStatus.HaveAllPacks: {
                if (this.joined.has(session)) {
                    log.debug(`${name} said it had all packs after its join started; dropped`);
                    return;
                }

                const experiments = session.getWorld().getLevel().getExperiments();
                const { resourcePacks } = context.services;
                const offered = resourcePacks.offered();
                step.output(
                    session.getConnection().sendDataPacket(
                        new ResourcePackStackPacket({
                            texturePackRequired: offered.length > 0 && context.config.getTexturepackRequired(),
                            // The subpack the pack list named, as BDS names it in both.
                            texturePacks: offered.map(({ uuid, version, resourceName }) => ({
                                uuid,
                                version,
                                subPackName: resourcePacks.chosenSubpack(resourceName)
                            })),
                            gameVersion: '*',
                            experiments: experimentToggles(experiments),
                            experimentsAlreadyEnabled: experiments.length > 0,
                            editorPackTypes: EditorPackType.None
                        })
                    )
                );
                return;
            }

            case ResourcePackStatus.Completed:
                if (this.joined.has(session)) {
                    log.debug(`${name} completed the resource packs twice; the second was dropped`);
                    return;
                }

                this.beginJoin(context);
                return;

            default:
                log.debug(`Dropped a resource pack response with unknown status ${response.status} from ${name}`);
        }
    }

    /**
     * Starts a session's join once its client has agreed on resource packs, or for a split screen
     * player, whose client is offered none, once its login is in: moves the connection to the play
     * phase and sends the burst of registries and world state described at {@link startJoin}.
     * @param context - The input that starts the join.
     */
    public beginJoin(context: InputContext): void {
        const { session } = context;
        // Once the input commits. Neither is in the log, so set inside the input they
        // outlived an undo: the client's next `Completed` was dropped as a repeat, and in
        // the play phase it would not even reach this handler. Committing is still before
        // the burst goes out, which matters for the phase: the client answers `StartGame`
        // with play-phase packets - `RequestChunkRadius` first - while the burst is still
        // being sent.
        whenInputCommits(session, () => {
            this.joined.add(session);
            session.getConnection().phase = 'play';
            session
                .getConnection()
                .startKeepAlive(context.config.getKeepAliveIntervalMs(), context.config.getBedrockKeepAliveTimeoutMs());
        });

        this.startJoin(context);
    }

    /**
     * Everything a client is sent between agreeing on resource packs and asking for a chunk
     * radius, in the order a Bedrock Dedicated Server sends it. Protocol 2193.
     *
     * 1. `JigsawStructureData`. The one exception to "StartGame first": a client that reaches
     *    StartGame without the jigsaw rules disconnects with `MissingStructureData`.
     * 2. `StartGame`. Nothing game-related may precede it. A client still in its login state
     *    treats game packets as malformed and drops with `InitialConnection-90`. Then
     *    `DimensionData`, only for a level with a dimension type the client has no built-in
     *    dimension for: see `customDimensionData`.
     * 3. `ItemRegistry` (our `ItemRegistryPacket`), `AvailableActorIdentifiers`,
     *    `BiomeDefinitionList`, `FeatureRegistry`, `CreativeContent`, `CraftingData`,
     *    `AvailableCommands`. The registries the client builds its world from; it needs them
     *    before anything that references an item, an actor type or a biome. The feature
     *    registry is empty, as a dedicated server's is for a world with no custom features.
     * 4. `PlayerList`. Added to everyone's list and sent the whole list. The client keys the
     *    list on uuids it only has after StartGame.
     * 5. `SetTime`, `SetSpawnPosition`. World state, once there is a world to apply it to. The
     *    spawn is the player's own point when they have one, in that point's dimension, so a
     *    bed in another dimension shows where it is.
     * 6. `SetPlayerGameType`, `UpdateAdventureSettings`, `UpdateAbilities`, `UpdateAttributes`,
     *    `SetActorData`. The local player, which the client creates when it handles StartGame.
     * 7. `InventoryContent`. Needs the item registry from step 3 and a player from step 6.
     * 8. `Respawn`, three of them, for a player placed at the spawn: see {@link joinRespawns}.
     *    An unpinned BDS sends them right after `AvailableCommands`, at the end of its own burst.
     * 9. The join message, as the last thing so it lands on a client that can show it.
     *
     * Not sent here, on purpose:
     * - `ClientReadyToSpawn`. This used to send it, and only a client sends that state.
     * - `LevelChunk` and `PlayStatus(PlayerSpawn)`. The client discards terrain that arrives
     *   before it has asked for a radius and been answered - see `PlayerSession.setViewDistance`.
     * - The entity spawns. They follow PlayerSpawn, from `announceSpawnIfReady`.
     * - A second round of settings and inventory. `PlayerSession.completeSpawn` runs once, from
     *   `SetLocalPlayerAsInitializedHandler`, because the client rebuilds its local player while
     *   spawning and throws away what step 6 told it.
     */
    private startJoin(context: InputContext): void {
        const { session, log, services, step } = context;
        const arrival = playerArriving({ log, events: services.events }, session);
        if (!arrival.joins) {
            // The kick takes the player off in this input's unit; the step lets the connection
            // close without waiting for it.
            step.output(arrival.leaving);
            return;
        }

        // The burst reads the spawn of the world the player joins and the level's Overworld
        // spawn, which placing a new player found before this. A world that has not found its
        // own yet, such as a Nether a returning player comes back to, searches outside the tick,
        // and the burst is then a message to that world, applied at the input step after it.
        const world = session.getWorld();
        const spawns = knownSpawns(world);
        if (spawns !== undefined) {
            step.output(this.sendJoinBurst(context, spawns));
            return;
        }
        outsideTick(() =>
            Promise.all([world.getSpawnPosition(), overworldSpawnOf(world)]).then(
                () =>
                    services.messages.send(world, () => {
                        const found = knownSpawns(world);
                        if (found === undefined)
                            throw new PrismarineNetworkErrors.SpawnLostDuringJoin({ name: world.getName() });
                        session.released(this.sendJoinBurst(context, found));
                    }),
                (error: unknown) => log.error(error)
            )
        );
    }

    /**
     * The packets of {@link startJoin}, in order, once the `playerSpawn` event let the join go on.
     * Every packet is queued before this returns.
     *
     * @param spawns - The spawn of the player's world and the level's Overworld spawn.
     * @returns Settles once the transport has framed the packets.
     */
    private sendJoinBurst(
        { session, log, config, services, step }: InputContext,
        spawns: { readonly world: Vector3; readonly overworld: Vector3 }
    ): Promise<void> {
        const connection = session.getConnection();
        const world = session.getWorld();
        const content = services.content;
        const recipeLimit = config.getCraftingRecipeLimit();
        const compressionLevel = config.getPacketCompressionLevel();

        // Built at startup and cached, so this is a lookup. Undefined only when the
        // build could not produce payloads, and each packet below then writes what it
        // wrote before the content build existed. Built against this session's own item
        // numbering: the registry, the creative entries and the brewing recipes all carry
        // item numbers, and the numbering is a property of the negotiated protocol.
        const payloads = joinContentPayloads(content, log, {
            itemData: connection.codec.itemData
        });

        const sends = [
            sendCachedJoinPacket(connection, content, recipeLimit, compressionLevel, new JigsawStructureDataPacket())
        ];

        const worldSpawnPos = spawns.world;
        sends.push(
            connection.sendDataPacket(
                new StartGamePacket(
                    createStartGameData({
                        config,
                        tick: step.tick,
                        player: session,
                        world,
                        worldSpawnPosition: worldSpawnPos,
                        serverVersion: connection.codec.minecraftVersions.at(-1) ?? '',
                        blockProperties: payloads?.blockProperties,
                        editorMode: connection.editorMode
                    })
                )
            )
        );

        const dimensionData = customDimensionData(world.getLevel());
        if (dimensionData !== undefined) sends.push(connection.sendDataPacket(dimensionData));

        // Every item the content build resolved, with the numbers the
        // captured table gives them. Without it a pack's own item has no row
        // the client could resolve it through.
        const itemRegistry =
            payloads === undefined ? new ItemRegistryPacket() : new ItemRegistryPacket({ items: [...payloads.items] });
        sends.push(sendCachedJoinPacket(connection, content, recipeLimit, compressionLevel, itemRegistry));

        // Register each type's render-facing properties before any actor of that type spawns.
        for (const type of content.entities.registry.values()) {
            const propertyPacket = syncActorPropertyPacket(type.identifier, type.entity.description.properties);
            if (propertyPacket !== undefined) {
                sends.push(
                    sendCachedJoinPacket(
                        connection,
                        content,
                        recipeLimit,
                        compressionLevel,
                        propertyPacket,
                        type.identifier
                    )
                );
            }
        }

        sends.push(
            sendCachedJoinPacket(
                connection,
                content,
                recipeLimit,
                compressionLevel,
                actorIdentifiersFor(connection.codec.context.entityIdentifiers, content)
            )
        );
        sends.push(
            sendCachedJoinPacket(
                connection,
                content,
                recipeLimit,
                compressionLevel,
                biomeDefinitionsFor(connection.codec.context.biomeDefinitions, content)
            )
        );
        // The camera presets and aim assist registry BDS sends, which a script's camera and aim assist name.
        sends.push(connection.sendDataPacket(cameraPresetsPacket(connection.codec.context.protocolVersion)));
        sends.push(connection.sendDataPacket(aimAssistPresetsPacket(connection.codec.context.protocolVersion)));
        sends.push(
            sendCachedJoinPacket(
                connection,
                content,
                recipeLimit,
                compressionLevel,
                new FeatureRegistryPacket({ features: [] })
            )
        );
        const join = {
            content,
            payloads,
            recipeLimit,
            compressionLevel,
            creativeInventory: () => services.creativeInventory,
            log
        };
        sends.push(sendCreativeContents(session, join));
        sends.push(sendCraftingData(session, join));
        sends.push(session.sendAvailableCommands());

        sends.push(session.addToPlayerList());
        sends.push(session.sendPlayerList());

        sends.push(session.sendTime());
        // The level's display slots, which a client forgets when it leaves.
        sends.push(showScoreboard(session, world.getLevel().getScoreboard(), false));

        sends.push(connection.sendDataPacket(playerSpawnPositionPacket(session.getPlayer(), world, spawns.overworld)));

        sends.push(session.announceSettings());
        sends.push(session.sendAttributes(), session.sendMetadata(), session.sendInventory());

        // A packet object encodes once and keeps its bytes, so each of these is its own.
        for (const [position, state, runtimeEntityId] of ResourcePackClientResponseHandler.joinRespawns(session)) {
            const respawn = new RespawnPacket({
                position: { x: position.getX(), y: position.getY(), z: position.getZ() },
                state,
                runtimeEntityId
            });
            sends.push(connection.sendDataPacket(respawn));
        }

        sends.push(announceArrival(services, session));
        return allSent(sends);
    }
}
