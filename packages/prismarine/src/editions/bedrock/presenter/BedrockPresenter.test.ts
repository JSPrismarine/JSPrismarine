import { Difficulty, Gametype, LevelEvent, TitleType } from '@jsprismarine/minecraft';
import LevelEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelEventPacket';
import TransferPacket from '@jsprismarine/protocol/bedrock/packet/TransferPacket';
import {
    AchievementId,
    AwardAchievementPacket,
    CommandOutputPacket,
    CommandOutputType,
    TakeItemActorPacket
} from '@jsprismarine/protocol';
import CommandOriginType from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginType';
import LegacyTelemetryEventPacket, {
    LegacyTelemetryEventType
} from '@jsprismarine/protocol/bedrock/packet/LegacyTelemetryEventPacket';
import UnlockedRecipesPacket, {
    UnlockedRecipesType
} from '@jsprismarine/protocol/bedrock/packet/UnlockedRecipesPacket';
import SetDifficultyPacket from '@jsprismarine/protocol/bedrock/packet/SetDifficultyPacket';
import SetSpawnPositionPacket, {
    SpawnPositionType
} from '@jsprismarine/protocol/bedrock/packet/SetSpawnPositionPacket';
import { Vector3 } from '@jsprismarine/math';
import {
    ObjectiveSortOrder,
    PositionMode,
    RemoveObjectivePacket,
    ScorePacketEntryAction,
    SetDisplayObjectivePacket,
    SetScorePacket,
    TextPacketType
} from '@jsprismarine/protocol';
import SetTitlePacket from '@jsprismarine/protocol/bedrock/packet/SetTitlePacket';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import BossEventPacket, {
    BossBarColor,
    BossBarOverlay,
    BossEventUpdateType
} from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import ContainerClosePacket from '@jsprismarine/protocol/bedrock/packet/ContainerClosePacket';
import MovePlayerPacket from '@jsprismarine/protocol/bedrock/packet/MovePlayerPacket';
import AddActorPacket from '@jsprismarine/protocol/bedrock/packet/AddActorPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import RemoveActorPacket from '@jsprismarine/protocol/bedrock/packet/RemoveActorPacket';
import PlayerListPacket from '@jsprismarine/protocol/bedrock/packet/PlayerListPacket';
import { PlayerListAction } from '@jsprismarine/protocol/bedrock/wire/structures/PlayerListEntry';
import Skin from '@jsprismarine/protocol/bedrock/wire/structures/skin/Skin';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import SetDefaultGameTypePacket from '@jsprismarine/protocol/bedrock/packet/SetDefaultGameTypePacket';
import SetPlayerGameTypePacket from '@jsprismarine/protocol/bedrock/packet/SetPlayerGameTypePacket';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import UpdateAdventureSettingsPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAdventureSettingsPacket';
import UpdatePlayerGameTypePacket from '@jsprismarine/protocol/bedrock/packet/UpdatePlayerGameTypePacket';
import SyncWorldClocksPacket, {
    SyncWorldClocksDataType
} from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';
import { OVERWORLD_CLOCK_ID } from '../worldClock';
import Chunk from '../../../world/chunk/Chunk';
import { describe, expect, it } from 'vitest';

import { PlayerRespawnState } from '@jsprismarine/minecraft';
import ActorEventPacket, { ActorEvent } from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import DeathInfoPacket from '@jsprismarine/protocol/bedrock/packet/DeathInfoPacket';
import RespawnPacket from '@jsprismarine/protocol/bedrock/packet/RespawnPacket';
import ChangeDimensionPacket from '@jsprismarine/protocol/bedrock/packet/ChangeDimensionPacket';
import PlayerActionPacket from '@jsprismarine/protocol/bedrock/packet/PlayerActionPacket';
import { PlayerActionType, PlayStatus, PlayStatusPacket } from '@jsprismarine/protocol';
import ShowCreditsPacket, { CreditsState } from '@jsprismarine/protocol/bedrock/packet/ShowCreditsPacket';
import SetActorMotionPacket from '@jsprismarine/protocol/bedrock/packet/SetActorMotionPacket';
import UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import { Attribute, AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { SetHealthPacket } from '@jsprismarine/protocol';

import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import ContainerOpenPacket from '@jsprismarine/protocol/bedrock/packet/ContainerOpenPacket';
import InventoryContentPacket from '@jsprismarine/protocol/bedrock/packet/InventoryContentPacket';
import InventorySlotPacket from '@jsprismarine/protocol/bedrock/packet/InventorySlotPacket';
import MobEquipmentPacket from '@jsprismarine/protocol/bedrock/packet/MobEquipmentPacket';
import HumanInventory from '../../../inventory/HumanInventory';
import { WindowIds } from '../../../inventory/WindowIds';
import { WindowTypes } from '../../../inventory/WindowTypes';
import { Item } from '../../../item/Item';

import PlayerStartItemCooldownPacket from '@jsprismarine/protocol/bedrock/packet/PlayerStartItemCooldownPacket';

import { BedrockPresenter } from './BedrockPresenter';

/** A presenter over a connection that keeps what it was asked to send. */
const presenter = () => {
    const sent: NetworkPacket[] = [];
    return { sent, presenter: new BedrockPresenter({ sendDataPacket: async (packet) => void sent.push(packet) }) };
};

describe('BedrockPresenter', () => {
    it("names an item cooldown by its category, as the item's component does", async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showItemCooldown('shield', 100);

        const [packet] = sent;
        if (!(packet instanceof PlayerStartItemCooldownPacket)) throw new Error('expected PlayerStartItemCooldown');
        expect(packet.getPacketData()).toEqual({ itemCategory: 'shield', durationTicks: 100 });
    });

    it.each([
        { advancing: true, isPaused: false },
        { advancing: false, isPaused: true }
    ])(
        'sends the time of day on the overworld clock, paused when it is held (advancing $advancing)',
        async ({ advancing, isPaused }) => {
            const { sent, presenter: bedrock } = presenter();

            await bedrock.sendTime({ dayTime: 30_000, gameTime: 30_000, advancing });

            const [packet] = sent;
            if (!(packet instanceof SyncWorldClocksPacket)) throw new Error('expected SyncWorldClocksPacket');
            expect(sent).toHaveLength(1);
            expect(packet.getPacketData()).toEqual({
                data: {
                    type: SyncWorldClocksDataType.SyncState,
                    clocks: [{ clockId: OVERWORLD_CLOCK_ID, time: 30_000, isPaused }]
                }
            });
        }
    );

    it("sends the client's own game mode", async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendGamemode(Gametype.CREATIVE);

        const [packet] = sent;
        if (!(packet instanceof SetPlayerGameTypePacket)) throw new Error('expected SetPlayerGameTypePacket');
        expect(packet.getPacketData()).toEqual({ gametype: Gametype.CREATIVE });
    });

    it("sends the server's default game mode", async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendDefaultGameMode(Gametype.ADVENTURE);

        expect(sent[0]).toBeInstanceOf(SetDefaultGameTypePacket);
        expect(sent[0]).toMatchObject({ gamemode: Gametype.ADVENTURE });
    });

    describe('answering a command request', () => {
        const request = { uuid: '00112233-4455-6677-8899-aabbccddeeff', requestId: 'request-7', playerEntityId: 42n };
        /** A presenter for the player with runtime id 7, which the telemetry names. */
        const forPlayer = () => {
            const sent: NetworkPacket[] = [];
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet) => void sent.push(packet) },
                undefined,
                { runtimeId: 7n, lastInputTick: () => 0n }
            );
            return { sent, bedrock };
        };

        it('echoes the request origin, UUID included, and counts a command that ran', async () => {
            const { sent, bedrock } = forPlayer();

            await bedrock.showCommandOutcome({ request, line: '/say hi', ran: true, achievements: false });

            expect(sent).toHaveLength(1);
            const [reply] = sent;
            if (!(reply instanceof CommandOutputPacket)) throw new Error('expected CommandOutput');
            const data = reply.getPacketData();
            expect(data).toMatchObject({
                outputType: CommandOutputType.AllOutput,
                successCount: 1,
                outputMessages: [],
                dataSet: null
            });
            expect(data?.originData).toMatchObject({
                type: CommandOriginType.Player,
                requestId: 'request-7',
                uniqueEntityId: 42n
            });
            expect(data?.originData.uuid.toString()).toBe(request.uuid);
        });

        it('reports a command that did not run with a success count of zero, and tells no telemetry', async () => {
            const { sent, bedrock } = forPlayer();

            await bedrock.showCommandOutcome({ request, line: '/gamemode creative', ran: false, achievements: true });

            expect(sent.map((packet) => packet.constructor)).toEqual([CommandOutputPacket]);
            if (!(sent[0] instanceof CommandOutputPacket)) throw new Error('expected CommandOutput');
            expect(sent[0].getPacketData()).toMatchObject({ successCount: 0 });
        });

        it('tells a client that can earn achievements of a command that ran, as BDS does', async () => {
            const { sent, bedrock } = forPlayer();

            await bedrock.showCommandOutcome({ request, line: '/me waves', ran: true, achievements: true });

            expect(sent).toHaveLength(2);
            expect(sent[1]).toBeInstanceOf(LegacyTelemetryEventPacket);
            expect(sent[1]).toMatchObject({
                targetActorId: 7n,
                eventType: LegacyTelemetryEventType.SlashCommand,
                usePlayerId: true,
                eventData: { successCount: 1, errorCount: 0, commandName: 'me', errorList: '' }
            });
        });
    });

    it('answers a close with the id and type the client sent, never as server initiated', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.containerClosed(3, 7);

        expect(sent[0]).toBeInstanceOf(ContainerClosePacket);
        expect(sent[0]).toMatchObject({ containerId: 3, containerType: 7, serverInitiatedClose: false });
    });

    it('sends a JSON text object as the one Text type the client parses one in', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendMessage({
            message: '{"rawtext":[{"text":"hi"}]}',
            kind: 'rawText',
            parameters: [],
            needsTranslation: false,
            sourceName: '',
            xuid: ''
        });

        const [packet] = sent;
        if (!(packet instanceof TextPacket)) throw new Error('expected TextPacket');
        expect(packet.getPacketData()).toMatchObject({ type: TextPacketType.TextObject, filtered: '' });
    });

    it('sends a component as plain chat, or as a rawtext object when it holds a translation', async () => {
        const { sent, presenter: bedrock } = presenter();
        const click_event = { action: 'run_command', command: '/help 2' } as const;

        await bedrock.sendText({ text: 'Next', color: 'gold', click_event });
        await bedrock.sendText({ translate: 'gui.next', click_event });

        const shown = sent.map((packet) => (packet instanceof TextPacket ? packet.getPacketData() : undefined));
        expect(shown).toMatchObject([
            { type: TextPacketType.Raw, message: '§6Next' },
            { type: TextPacketType.TextObject, message: '{"rawtext":[{"translate":"gui.next"}]}' }
        ]);
    });

    it('sends nothing for an empty text component', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendText('');
        await bedrock.sendText({ text: '' });

        expect(sent).toEqual([]);
    });

    it('sends a translation with its key and parameters', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendMessage({
            message: 'chat.type.achievement',
            kind: 'translation',
            parameters: ['Steve', 'Stone Age'],
            needsTranslation: true,
            sourceName: '',
            xuid: ''
        });

        const [packet] = sent;
        if (!(packet instanceof TextPacket)) throw new Error('expected TextPacket');
        expect(packet.getPacketData()).toMatchObject({
            type: TextPacketType.Translate,
            message: 'chat.type.achievement',
            parameters: ['Steve', 'Stone Age'],
            needsTranslation: true
        });
    });

    it('awards the Xbox achievement an advancement stands for, and nothing for one without', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showAdvancementEarned('minecraft:story/smelt_iron');
        await bedrock.showAdvancementEarned('minecraft:story/mine_stone');

        expect(sent).toHaveLength(1);
        const [packet] = sent;
        if (!(packet instanceof AwardAchievementPacket)) throw new Error('expected AwardAchievementPacket');
        expect(packet.getPacketData()).toStrictEqual({ achievementId: AchievementId.AcquireHardware });
    });

    it('announces an advancement under the achievement key, named by its English title', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showAdvancementMade({
            player: 'Steve',
            display: {
                icon: { id: 'minecraft:stone_pickaxe', count: 1 },
                title: { translate: 'advancements.story.mine_stone.title' },
                description: { translate: 'advancements.story.mine_stone.description' },
                frame: 'task',
                showToast: true,
                announceToChat: true,
                hidden: false
            },
            name: 'Stone Age'
        });

        const [packet] = sent;
        if (!(packet instanceof TextPacket)) throw new Error('expected TextPacket');
        expect(packet.getPacketData()).toMatchObject({
            type: TextPacketType.Translate,
            message: 'chat.type.achievement',
            parameters: ['Steve', 'Stone Age'],
            needsTranslation: true
        });
    });

    it("sends another player's game mode with the tick it was given", async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendPlayerGameMode(9n, Gametype.SPECTATOR, 42n);

        const [packet] = sent;
        if (!(packet instanceof UpdatePlayerGameTypePacket)) throw new Error('expected UpdatePlayerGameTypePacket');
        expect(packet.getPacketData()).toEqual({ playerGameType: Gametype.SPECTATOR, targetPlayer: 9n, tick: 42n });
    });

    it('freezes the world for a spectator and leaves it alone for a survival player', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendInteractionSettings(Gametype.SPECTATOR);
        await bedrock.sendInteractionSettings(Gametype.SURVIVAL);

        const [spectator, survival] = sent;
        if (!(spectator instanceof UpdateAdventureSettingsPacket)) throw new Error('expected UpdateAdventureSettings');
        if (!(survival instanceof UpdateAdventureSettingsPacket)) throw new Error('expected UpdateAdventureSettings');
        expect(spectator.getPacketData()).toMatchObject({
            worldImmutable: true,
            noAttackingPlayers: true,
            noAttackingMobs: true
        });
        expect(survival.getPacketData()).toMatchObject({
            worldImmutable: false,
            noAttackingPlayers: false,
            noAttackingMobs: false
        });
    });

    it('turns only the head of a player in a vehicle, with no teleport data', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.sendMove({
            runtimeId: 4n,
            position: new Vector3(1, 65.62, 1),
            pitch: 0,
            yaw: 90,
            headYaw: 90,
            onGround: false,
            mode: 'headRotation',
            inputTick: 0n
        });

        const [packet] = sent;
        if (!(packet instanceof MovePlayerPacket)) throw new Error('expected MovePlayerPacket');
        expect(packet.getPacketData()).toMatchObject({
            runtimeEntityId: 4n,
            mode: PositionMode.OnlyHeadRot,
            teleportData: null,
            tick: 0n
        });
    });

    it('lists every player in one Add, neither as a teacher nor as the host', async () => {
        const { sent, presenter: bedrock } = presenter();
        const listed = (name: string, runtimeId: bigint) => ({
            uuid: UUID.fromRandom(),
            runtimeId,
            name,
            xuid: '',
            platformChatId: '',
            buildPlatform: 7,
            skin: new Skin()
        });

        await bedrock.sendPlayerList([listed('Steve', 1n), listed('Alex', 2n)]);

        const [packet] = sent;
        if (!(packet instanceof PlayerListPacket)) throw new Error('expected PlayerListPacket');
        expect(packet.type).toBe(PlayerListAction.TYPE_ADD);
        expect(
            packet.entries.map((entry) => [entry.getName(), entry.getRuntimeId(), entry.isTeacher(), entry.isHost()])
        ).toEqual([
            ['Steve', 1n, false, false],
            ['Alex', 2n, false, false]
        ]);
    });

    it('sends each boss bar change as a BossEvent that fills every field', async () => {
        const { sent, presenter: bedrock } = presenter();
        const bar = {
            id: 1,
            actorUniqueId: 42n,
            title: 'Ender Dragon',
            progress: 0.5,
            color: 'rebeccaPurple',
            style: 'notched10'
        } as const;

        await bedrock.showBossBar('add', bar);
        await bedrock.showBossBar('progress', bar);
        await bedrock.showBossBar('name', bar);
        await bedrock.showBossBar('remove', bar);

        const events = sent.filter((packet) => packet instanceof BossEventPacket);
        expect(events.map((event) => event.eventType)).toEqual([
            BossEventUpdateType.Add,
            BossEventUpdateType.UpdatePercent,
            BossEventUpdateType.UpdateName,
            BossEventUpdateType.Remove
        ]);
        for (const event of events) {
            expect(event).toMatchObject({
                targetActorId: 42n,
                name: 'Ender Dragon',
                filteredName: '',
                healthPercent: 0.5,
                color: BossBarColor.RebeccaPurple,
                overlay: BossBarOverlay.Notched10
            });
        }
    });

    describe('a boss bar that belongs to no entity', () => {
        const bar = (id: number, title: string) =>
            ({ id, title, progress: 0.5, color: 'green', style: 'progress' }) as const;

        it('binds each bar to a client-only actor of its own, added before the bar', async () => {
            const { sent, presenter: bedrock } = presenter();

            await bedrock.showBossBar('add', bar(1, 'TPS'));
            await bedrock.showBossBar('add', bar(2, 'Compass'));

            const [firstActor, firstBar, secondActor, secondBar] = sent;
            if (!(firstActor instanceof AddActorPacket) || !(secondActor instanceof AddActorPacket)) {
                throw new Error('expected an AddActor before each bar');
            }
            expect(firstBar).toMatchObject({
                eventType: BossEventUpdateType.Add,
                targetActorId: firstActor.runtimeEntityId,
                name: 'TPS'
            });
            expect(secondBar).toMatchObject({
                eventType: BossEventUpdateType.Add,
                targetActorId: secondActor.runtimeEntityId,
                name: 'Compass'
            });
            expect(firstActor.runtimeEntityId).not.toBe(secondActor.runtimeEntityId);
            expect(bedrock.bossBarShownFor(firstActor.runtimeEntityId)).toBe(1);
            expect(bedrock.bossBarShownFor(secondActor.runtimeEntityId)).toBe(2);
        });

        it('updates the bar on its actor, and removes the actor with the bar', async () => {
            const { sent, presenter: bedrock } = presenter();
            await bedrock.showBossBar('add', bar(1, 'TPS'));
            const [actor] = sent;
            if (!(actor instanceof AddActorPacket)) throw new Error('expected AddActor');
            sent.length = 0;

            await bedrock.showBossBar('progress', { ...bar(1, 'TPS'), progress: 0.25 });
            await bedrock.showBossBar('remove', bar(1, 'TPS'));
            await bedrock.showBossBar('progress', bar(1, 'TPS'));

            const [update, remove, removeActor, ...rest] = sent;
            expect(update).toMatchObject({
                eventType: BossEventUpdateType.UpdatePercent,
                targetActorId: actor.runtimeEntityId,
                healthPercent: 0.25
            });
            expect(remove).toMatchObject({
                eventType: BossEventUpdateType.Remove,
                targetActorId: actor.runtimeEntityId
            });
            expect(removeActor).toBeInstanceOf(RemoveActorPacket);
            expect(removeActor).toMatchObject({ uniqueEntityId: actor.runtimeEntityId });
            expect(rest, 'a bar the client no longer has was updated').toEqual([]);
            expect(bedrock.bossBarShownFor(actor.runtimeEntityId)).toBeUndefined();
        });

        it('shows each bar again with its actor after a change of dimension, as it last was', async () => {
            const sent: NetworkPacket[] = [];
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet) => void sent.push(packet) },
                undefined,
                {
                    runtimeId: 7n,
                    lastInputTick: () => 0n,
                    loadingScreens: { begin: () => 1 }
                }
            );
            await bedrock.showBossBar('add', bar(1, 'TPS'));
            await bedrock.showBossBar('name', bar(1, 'TPS: 19'));
            const [actor] = sent;
            if (!(actor instanceof AddActorPacket)) throw new Error('expected AddActor');
            sent.length = 0;

            await bedrock.showWorldChange({
                gamemode: Gametype.SURVIVAL,
                dimension: { id: 'minecraft:the_nether', seaLevel: 32, bedrockId: 1 },
                from: { id: 'minecraft:overworld', seaLevel: 63, bedrockId: 0 },
                feet: { x: 1, y: 70, z: 2 },
                eyes: { x: 1, y: 71.62, z: 2 },
                keepData: true,
                replacesWorld: false
            }).sent;

            const again = sent.findIndex((packet) => packet instanceof AddActorPacket);
            expect(sent[again]).toMatchObject({
                runtimeEntityId: actor.runtimeEntityId,
                position: { x: 1, y: 70, z: 2 }
            });
            expect(sent[again + 1]).toMatchObject({
                eventType: BossEventUpdateType.Add,
                targetActorId: actor.runtimeEntityId,
                name: 'TPS: 19'
            });
        });

        it('keeps the actors beside the player as it moves', async () => {
            const { sent, presenter: bedrock } = presenter();
            await bedrock.showOwnPosition({ x: 0, y: 64, z: 0 });
            await bedrock.showBossBar('add', bar(1, 'TPS'));
            sent.length = 0;

            await bedrock.showOwnPosition({ x: 100, y: 64, z: 0 });

            expect(sent).toHaveLength(1);
            expect(sent[0]).toBeInstanceOf(MoveActorAbsolutePacket);
            expect(sent[0]).toMatchObject({ position: { x: 100, y: 64, z: 0 } });
        });
    });

    it('sends a title as SetTitle, picking the text object type for a rawtext title', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showTitle({ kind: 'title', text: '{"rawtext":[]}', raw: true });
        await bedrock.showTitle({ kind: 'actionbar', text: 'hi' });
        await bedrock.showTitle({ kind: 'times', fadeIn: 1, stay: 2, fadeOut: 3 });

        const titles = sent.filter((packet) => packet instanceof SetTitlePacket);
        expect(titles.map(({ titleType }) => titleType)).toEqual([
            TitleType.TITLE_TEXT_OBJECT,
            TitleType.ACTIONBAR,
            TitleType.TIMES
        ]);
        expect(titles[1]?.titleText).toBe('hi');
        expect([titles[2]?.fadeInTime, titles[2]?.stayTime, titles[2]?.fadeOutTime]).toEqual([1, 2, 3]);
    });

    it('draws a slot as its header and every score, and sends score changes and removals', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showDisplaySlot('sidebar', {
            name: 'kills',
            displayName: 'Kills',
            criterion: 'dummy',
            sortOrder: 'descending',
            scores: [{ holder: 'Steve', identity: 1n, value: 3 }]
        });
        await bedrock.showDisplaySlot('list', undefined);
        await bedrock.showScore('kills', { holder: 'Steve', identity: 1n }, undefined);
        await bedrock.removeObjective('kills');

        const [header, scores, cleared, reset, removed] = sent;
        expect(header).toBeInstanceOf(SetDisplayObjectivePacket);
        expect(header).toMatchObject({
            displaySlotName: 'sidebar',
            objectiveName: 'kills',
            objectiveDisplayName: 'Kills',
            sortOrder: ObjectiveSortOrder.Descending
        });
        expect(scores).toBeInstanceOf(SetScorePacket);
        expect(scores).toMatchObject({
            entries: [
                {
                    action: ScorePacketEntryAction.ChangeFakePlayer,
                    scoreboardId: 1n,
                    objectiveName: 'kills',
                    scoreValue: 3,
                    fakePlayerName: 'Steve'
                }
            ]
        });
        expect(cleared).toMatchObject({ displaySlotName: 'list' });
        expect(reset).toMatchObject({
            entries: [{ action: ScorePacketEntryAction.Remove, scoreboardId: 1n, objectiveName: 'kills' }]
        });
        expect(removed).toBeInstanceOf(RemoveObjectivePacket);
        expect(sent).toHaveLength(5);
    });

    it('sends the weather as level events, the stops first for a client that may hold any', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showWeather(undefined, 'thunder');
        await bedrock.showWeather('thunder', 'clear');

        expect(
            sent.map((packet) => (packet instanceof LevelEventPacket ? packet.getPacketData()?.eventId : packet))
        ).toEqual([
            LevelEvent.STOP_THUNDERSTORM,
            LevelEvent.STOP_RAINING,
            LevelEvent.START_RAINING,
            LevelEvent.START_THUNDERSTORM,
            LevelEvent.STOP_THUNDERSTORM,
            LevelEvent.STOP_RAINING
        ]);
    });

    it('sends the difficulty and the world spawn, and nothing for the tick rate', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showDifficulty(Difficulty.HARD);
        await bedrock.showWorldSpawn({
            dimension: { id: 'minecraft:the_nether', bedrockId: 1 },
            position: { x: 1, y: 2, z: 3 },
            yaw: 0
        });
        await bedrock.showTicking();
        await bedrock.showTickStep();

        const [difficulty, spawn] = sent;
        expect(difficulty).toBeInstanceOf(SetDifficultyPacket);
        if (!(spawn instanceof SetSpawnPositionPacket)) throw new Error('expected SetSpawnPositionPacket');
        expect(spawn.getPacketData()).toMatchObject({ type: SpawnPositionType.WorldSpawn, dimension: 1 });
        expect(sent).toHaveLength(2);
    });

    it('sends a transfer as Transfer, keeping the world loaded until the other server sends its own', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.transfer('play.example.org', 19_132);

        const [transfer] = sent;
        if (!(transfer instanceof TransferPacket)) throw new Error('expected TransferPacket');
        expect(transfer.getPacketData()).toMatchObject({
            address: 'play.example.org',
            port: 19_132,
            reloadWorld: false
        });
    });

    it('sends a pickup as TakeItemActor, and leaves experience to the attributes', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showPickUp(20n, 7n);
        await bedrock.showExperience();

        const [take] = sent;
        if (!(take instanceof TakeItemActorPacket)) throw new Error('expected TakeItemActorPacket');
        expect([take.itemRuntimeEntityId, take.takerRuntimeEntityId]).toEqual([20n, 7n]);
        expect(sent).toHaveLength(1);
    });

    it('names a recipe book change by the entries each recipe went out as', async () => {
        const sent: NetworkPacket[] = [];
        const entries: Readonly<Record<string, readonly string[]>> = {
            'minecraft:torch': ['minecraft:torch'],
            'minecraft:shulker_box_coloring': [
                'minecraft:shulker_box_coloring',
                'minecraft:shulker_box_coloring_from_x'
            ]
        };
        const bedrock = new BedrockPresenter(
            { sendDataPacket: async (packet) => void sent.push(packet) },
            (recipe) => entries[recipe] ?? []
        );

        await bedrock.showRecipeBook({
            kind: 'initial',
            recipes: ['minecraft:torch', 'minecraft:shulker_box_coloring']
        });
        // A recipe outside the book, such as a stonecutter one, names no entry, so this sends nothing.
        await bedrock.showRecipeBook({ kind: 'unlocked', recipes: ['minecraft:stone_slab_from_stonecutting'] });
        await bedrock.showRecipeBook({ kind: 'locked', recipes: ['minecraft:torch'] });

        expect(
            sent.map((packet) => (packet instanceof UnlockedRecipesPacket ? packet.getPacketData() : packet))
        ).toEqual([
            {
                type: UnlockedRecipesType.INITIALLY_UNLOCKED_RECIPES,
                recipes: ['minecraft:torch', 'minecraft:shulker_box_coloring', 'minecraft:shulker_box_coloring_from_x']
            },
            { type: UnlockedRecipesType.REMOVE_UNLOCKED_RECIPES, recipes: ['minecraft:torch'] }
        ]);
    });

    it('sends an empty book at join, so a new player starts from none', async () => {
        const { sent, presenter: bedrock } = presenter();

        await bedrock.showRecipeBook({ kind: 'initial', recipes: [] });

        const [book] = sent;
        if (!(book instanceof UnlockedRecipesPacket)) throw new Error('expected UnlockedRecipesPacket');
        expect(book.getPacketData()).toEqual({ type: UnlockedRecipesType.INITIALLY_UNLOCKED_RECIPES, recipes: [] });
    });

    describe("the player's own state", () => {
        /** A presenter for player 7, whose client last sent input tick 42. */
        const player7 = () => {
            const sent: NetworkPacket[] = [];
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet) => void sent.push(packet) },
                undefined,
                {
                    runtimeId: 7n,
                    lastInputTick: () => 42n
                }
            );
            return { sent, bedrock };
        };
        const health = () => new Attribute({ name: AttributeIds.Health, min: 0, max: 20, def: 20, value: 7 });

        it("stamps the client's last input tick on the player's own attributes and motion, and zero on another's", async () => {
            const { sent, bedrock } = player7();

            await bedrock.showAttributes(7n, [health()]);
            await bedrock.showAttributes(8n, [health()]);
            await bedrock.showMotion({ x: 0, y: 0.4, z: 0 });

            const ticks = sent.map((packet) =>
                packet instanceof UpdateAttributesPacket || packet instanceof SetActorMotionPacket
                    ? packet.tick
                    : undefined
            );
            expect(ticks).toEqual([42n, 0n, 42n]);
        });

        it('opens the death screen with the cause, then where the player will come back', async () => {
            const { sent, bedrock } = player7();

            await bedrock.showDeath({
                key: 'death.attack.drown',
                parameters: ['Steve'],
                respawnAt: { x: 1, y: 64, z: 2 }
            });

            const [info, respawn] = sent;
            if (!(respawn instanceof RespawnPacket) || !(info instanceof DeathInfoPacket)) {
                throw new Error('expected DeathInfo then Respawn');
            }
            expect(respawn.getPacketData()).toMatchObject({
                state: PlayerRespawnState.SEARCHING_FOR_SPAWN,
                position: { x: 1, y: 64, z: 2 },
                runtimeEntityId: 0n
            });
            expect(info.getPacketData()).toEqual({ cause: 'death.attack.drown', messages: ['Steve'] });
        });

        it('shows the player alive again with its health', async () => {
            const { sent, bedrock } = player7();

            await bedrock.showRespawned(20);

            const [event, health] = sent;
            if (!(event instanceof ActorEventPacket) || !(health instanceof SetHealthPacket)) {
                throw new Error('expected ActorEvent then SetHealth');
            }
            expect([event.runtimeEntityId, event.event]).toEqual([7n, ActorEvent.SPAWN_ALIVE]);
            expect(health.getPacketData()).toEqual({ health: 20 });
        });
    });

    it('sends chunks whose biomes changed again through the session, and no packet of its own', async () => {
        const sent: NetworkPacket[] = [];
        const resent: { x: number; z: number }[][] = [];
        const bedrock = new BedrockPresenter({ sendDataPacket: async (packet) => void sent.push(packet) }, undefined, {
            runtimeId: 7n,
            lastInputTick: () => 0n,
            resendChunks: (chunks) => void resent.push([...chunks])
        });

        await bedrock.showBiomes([new Chunk(2, -1), new Chunk(3, -1)]);

        expect(resent).toEqual([
            [
                { x: 2, z: -1 },
                { x: 3, z: -1 }
            ]
        ]);
        expect(sent).toEqual([]);
    });

    describe('the world change and the respawn exchange', () => {
        /** A presenter for player 7 whose session numbers loading screens from 5. */
        const player7 = () => {
            const sent: NetworkPacket[] = [];
            let next = 5;
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet) => void sent.push(packet) },
                undefined,
                { runtimeId: 7n, lastInputTick: () => 0n, loadingScreens: { begin: () => next++ } }
            );
            return { sent, bedrock };
        };
        const overworld = { id: 'minecraft:overworld', seaLevel: 63, bedrockId: 0 };
        const nether = { id: 'minecraft:the_nether', seaLevel: 32, bedrockId: 1 };
        const change = (from: typeof overworld, dimension: typeof overworld) => ({
            gamemode: Gametype.SURVIVAL,
            dimension,
            from,
            feet: { x: 1, y: 70, z: 2 },
            eyes: { x: 1, y: 71.62, z: 2 },
            keepData: true,
            replacesWorld: false
        });

        it('sends the change and the server ack, as the pinned servers do, and waits on its screen', async () => {
            const { sent, bedrock } = player7();

            const shown = bedrock.showWorldChange(change(overworld, nether));
            await shown.sent;

            expect(shown.loadingScreen).toBe(5);
            const [dimension, ack, ...rest] = sent;
            if (!(dimension instanceof ChangeDimensionPacket) || !(ack instanceof PlayerActionPacket)) {
                throw new Error('expected ChangeDimension then PlayerAction');
            }
            expect(dimension.getPacketData()).toMatchObject({ dimension: 1, respawn: false, loadingScreenId: 5 });
            expect(ack.getPacketData()).toMatchObject({
                runtimeEntityId: 7n,
                action: PlayerActionType.ChangeDimensionAck
            });
            expect(rest).toEqual([]);
        });

        it('goes through another dimension first between two worlds of one Bedrock id', async () => {
            const { sent, bedrock } = player7();

            const shown = bedrock.showWorldChange(change(nether, nether));
            await shown.sent;

            const dimensions = sent.flatMap((packet) =>
                packet instanceof ChangeDimensionPacket ? [packet.getPacketData()?.dimension] : []
            );
            expect(dimensions).toEqual([0, 1]);
            // The session waits on the last screen, the real change's.
            expect(shown.loadingScreen).toBe(6);
        });

        it('tells a dead player the block, then the eyes, and a living one the eyes alone', async () => {
            const { sent, bedrock } = player7();

            await bedrock.showRespawnPoint({ block: { x: 1, y: 70, z: 2 }, eyes: { x: 1, y: 71.62, z: 2 } });
            await bedrock.showRespawnPoint({ eyes: { x: 3, y: 65.62, z: 4 } });

            const states = sent.map((packet) =>
                packet instanceof RespawnPacket
                    ? [packet.getPacketData()?.state, packet.getPacketData()?.runtimeEntityId]
                    : undefined
            );
            expect(states).toEqual([
                [PlayerRespawnState.SEARCHING_FOR_SPAWN, 0n],
                [PlayerRespawnState.READY_TO_SPAWN, 0n],
                [PlayerRespawnState.READY_TO_SPAWN, 0n]
            ]);
        });

        it("tells a player whose bed is gone the bed's standing spot first, then where it comes back", async () => {
            const { sent, bedrock } = player7();

            await bedrock.showRespawnPoint({
                lost: { x: 0, y: -59, z: 3 },
                block: { x: 0, y: -60, z: 0 },
                eyes: { x: 0, y: -58.38, z: 0 }
            });

            const respawns = sent.flatMap((packet) => {
                const data = packet instanceof RespawnPacket ? packet.getPacketData() : null;
                return data === null ? [] : [[data.state, data.position.z]];
            });
            // @bdsSee respawn-at-lost-bed
            expect(respawns).toEqual([
                [PlayerRespawnState.SEARCHING_FOR_SPAWN, 3],
                [PlayerRespawnState.SEARCHING_FOR_SPAWN, 0],
                [PlayerRespawnState.READY_TO_SPAWN, 0]
            ]);
        });

        it("closes the join with the player's spawn, ahead of the queue, and rolls the credits for the player", async () => {
            const sent: [NetworkPacket, boolean | undefined][] = [];
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet, immediate) => void sent.push([packet, immediate]) },
                undefined,
                { runtimeId: 7n, lastInputTick: () => 0n }
            );

            await bedrock.showSpawned();
            await bedrock.showCredits();

            const [spawned, rolled] = sent;
            const status = spawned?.[0];
            const credits = rolled?.[0];
            if (!(status instanceof PlayStatusPacket) || !(credits instanceof ShowCreditsPacket)) {
                throw new Error('expected PlayStatus then ShowCredits');
            }
            expect([status.getPacketData()?.status, spawned?.[1]]).toEqual([PlayStatus.PlayerSpawn, true]);
            expect([credits.playerRuntimeId, credits.creditsState]).toEqual([7n, CreditsState.Start]);
        });

        it('refuses a world change without a session to number its screen', () => {
            const { presenter: bedrock } = presenter();

            expect(() => bedrock.showWorldChange(change(overworld, nether))).toThrow(
                PrismarineNetworkErrors.PresenterHasNoSession
            );
        });
    });

    describe("the player's own inventory", () => {
        const protocolContext = { protocolVersion: 2193 };

        /** A presenter whose session holds `inventory`, recording every packet it sends. */
        const inventoryPresenter = (inventory = new HumanInventory()) => {
            const sent: NetworkPacket[] = [];
            const opened: number[] = [];
            const bedrock = new BedrockPresenter(
                { sendDataPacket: async (packet) => void sent.push(packet) },
                undefined,
                {
                    runtimeId: 7n,
                    lastInputTick: () => 0n,
                    inventory: {
                        inventory: () => inventory,
                        codecContext: () => protocolContext,
                        equipment: () => ({}),
                        openWindow: (containerType) => {
                            opened.push(containerType);
                            return WindowIds.FIRST;
                        }
                    }
                }
            );
            return { sent, opened, presenter: bedrock, inventory };
        };

        const contentsOf = (sent: readonly NetworkPacket[], windowId: number): InventoryContentPacket[] =>
            sent.filter(
                (packet): packet is InventoryContentPacket =>
                    packet instanceof InventoryContentPacket && packet.windowId === windowId
            );

        const itemName = (descriptor: InventoryContentPacket['items'][number]): string =>
            Item.fromStackDescriptor(protocolContext, descriptor).getName();

        it('refuses to show the inventory without a session to read it from', async () => {
            const { presenter: bedrock } = presenter();

            await expect(bedrock.showInventory()).rejects.toBeInstanceOf(PrismarineNetworkErrors.PresenterHasNoSession);
        });

        it('opens the inventory under the window the session opened, and sends its contents under it', async () => {
            const { sent, opened, presenter: bedrock } = inventoryPresenter();

            await bedrock.openOwnInventory();

            const [open, contents] = sent;
            if (!(open instanceof ContainerOpenPacket) || !(contents instanceof InventoryContentPacket)) {
                throw new Error('expected ContainerOpen then InventoryContent');
            }
            expect(opened).toEqual([WindowTypes.INVENTORY]);
            expect([open.windowId, open.containerEntityId]).toEqual([WindowIds.FIRST, 7n]);
            expect(contents.windowId).toBe(WindowIds.FIRST);
        });

        it('sends the off hand as window 119 when the inventory is shown, including 64 arrows', async () => {
            const inventory = new HumanInventory();
            inventory.container('offhand').set(0, new Item({ name: 'minecraft:arrow', count: 64 }));
            inventory.container('inventory').set(0, new Item({ name: 'minecraft:stone', count: 3 }));
            inventory.container('armor').set(1, new Item({ name: 'minecraft:diamond_chestplate', count: 1 }));
            const { sent, presenter: bedrock } = inventoryPresenter(inventory);

            await bedrock.showInventory();

            const inventoryWindows = contentsOf(sent, WindowIds.INVENTORY);
            const armorWindows = contentsOf(sent, WindowIds.ARMOR);
            const offhandWindows = contentsOf(sent, WindowIds.OFFHAND);
            expect(inventoryWindows).toHaveLength(1);
            expect(armorWindows).toHaveLength(1);
            expect(offhandWindows).toHaveLength(1);

            const ownInventory = inventoryWindows[0];
            const armor = armorWindows[0];
            const offhand = offhandWindows[0];
            if (ownInventory === undefined || armor === undefined || offhand === undefined) {
                throw new Error('expected inventory, armor and offhand windows');
            }

            expect(ownInventory.items).toHaveLength(36);
            expect(itemName(ownInventory.items[0]!)).toBe('minecraft:stone');
            expect(ownInventory.items[0]?.stackSize).toBe(3);

            expect(armor.windowId).toBe(WindowIds.ARMOR);
            expect(itemName(armor.items[1]!)).toBe('minecraft:diamond_chestplate');

            expect(offhand.containerId).toBe(0);
            expect(offhand.items).toHaveLength(1);
            expect(itemName(offhand.items[0]!)).toBe('minecraft:arrow');
            expect(offhand.items[0]?.stackSize).toBe(64);
            expect(offhand.items[0]?.stackNetId).toBeGreaterThan(0);

            const hands = sent.filter((packet) => packet instanceof MobEquipmentPacket);
            const mainHand = hands.find((packet) => packet.getPacketData()?.windowId === WindowIds.INVENTORY);
            expect(mainHand).toBeInstanceOf(MobEquipmentPacket);
        });

        it('sends one empty offhand slot when the player holds nothing there', async () => {
            const { sent, presenter: bedrock } = inventoryPresenter();

            await bedrock.showInventory();

            const [offhand] = contentsOf(sent, WindowIds.OFFHAND);
            if (offhand === undefined) throw new Error('expected the offhand window');
            expect(offhand.containerId).toBe(0);
            expect(offhand.items).toHaveLength(1);
            expect(offhand.items[0]?.stackSize).toBe(0);
        });

        it('sends the new off hand after it is filled or cleared, without opening a container', async () => {
            const inventory = new HumanInventory();
            const { sent, presenter: bedrock } = inventoryPresenter(inventory);

            inventory.container('offhand').set(0, new Item({ name: 'minecraft:arrow', count: 64 }));
            await bedrock.showInventory();
            const filled = contentsOf(sent, WindowIds.OFFHAND).at(-1);
            if (filled === undefined) throw new Error('expected the filled offhand window');
            expect(itemName(filled.items[0]!)).toBe('minecraft:arrow');
            expect(filled.items[0]?.stackSize).toBe(64);

            sent.length = 0;
            inventory.container('offhand').set(0, null);
            await bedrock.showInventory();
            const emptied = contentsOf(sent, WindowIds.OFFHAND).at(-1);
            if (emptied === undefined) throw new Error('expected the emptied offhand window');
            expect(emptied.items).toHaveLength(1);
            expect(emptied.items[0]?.stackSize).toBe(0);
        });

        it("still shows one of the player's own slots, including the off hand", async () => {
            const inventory = new HumanInventory();
            inventory.container('offhand').set(0, new Item({ name: 'minecraft:shield', count: 1 }));
            const { sent, presenter: bedrock } = inventoryPresenter(inventory);

            await bedrock.showOwnSlot('offhand', 0);

            expect(sent).toHaveLength(1);
            const packet = sent[0];
            if (!(packet instanceof InventorySlotPacket)) throw new Error('expected InventorySlotPacket');
            expect(packet.windowId).toBe(WindowIds.OFFHAND);
            expect(packet.inventorySlot).toBe(0);
            expect(packet.item?.stackSize).toBe(1);
            expect(packet.item?.stackNetId).toBeGreaterThan(0);
        });
    });
});
