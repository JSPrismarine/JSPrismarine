import EditorNetworkPacket from '@jsprismarine/protocol/bedrock/packet/EditorNetworkPacket';
import UpdateAbilitiesPacket, {
    AbilityLayer,
    AbilityLayerFlag,
    AbilityLayerType
} from '@jsprismarine/protocol/bedrock/packet/UpdateAbilitiesPacket';
import { CommandPermissionLevel, PlayerPermissionLevel } from '@jsprismarine/minecraft';

import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';

import bdsEditorInit from '../../editions/bedrock/editor/bds-editor-init';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

type CapturedEditorPacket = {
    routeToManager: boolean;
    variant: string;
    b64: string;
};

/** Every `EditorNetworkPacket` BDS sent during a real editor handshake, in order. */
const BDS_EDITOR_INIT = bdsEditorInit as unknown as CapturedEditorPacket[];

/** Remainder of the editor init to send after the client completes the services handshake. */
const pendingEditorInitRest = new WeakMap<object, CapturedEditorPacket[]>();

/** Per-client-variant overrides BDS sends, so handshake responses match the client exactly. */
const HANDSHAKE_RESPONSES: Record<string, { variant: string; data: string }> = {
    'Editor::Network::StructureQueryPayload': {
        variant: 'Editor::Network::StructureMetadataListPayload',
        data: '\u0000'
    },
    'Editor::Network::PersistenceQuerySharedGroupPayload': {
        variant: 'Editor::Network::PersistenceSharedGroupListPayload',
        data: '\u0000'
    },
    'Editor::Network::BlockPaletteStartHandshakeRequestPayload': {
        variant: 'Editor::Network::BlockPaletteStartHandshakeResponsePayload',
        data: ''
    },
    'Editor::Network::DataTransferServiceRegisterCollectionPayload': {
        variant: 'Editor::Network::DataTransferServiceRegisterCollectionResponsePayload',
        data: '\u0000'
    },
    'Editor::Network::DataTransferServiceDeferredExperimentEnabledPayload': {
        variant: 'Editor::Network::DataTransferServiceDeferredExperimentEnabledResponsePayload',
        data: '\u0000'
    }
};

/** Editor-session abilities: BDS editor flight/noclip is client-driven, but the server must
 *  grant permissive abilities so the client can fly by default (E up / Q down / noclip) without
 *  collision or fall damage. */
const EDITOR_ABILITIES: ReadonlyMap<AbilityLayerFlag, boolean> = new Map([
    [AbilityLayerFlag.FLY_SPEED, true],
    [AbilityLayerFlag.WALK_SPEED, true],
    [AbilityLayerFlag.VERTICAL_FLY_SPEED, true],
    [AbilityLayerFlag.MAY_FLY, true],
    [AbilityLayerFlag.FLYING, true],
    [AbilityLayerFlag.NO_CLIP, true],
    [AbilityLayerFlag.OPERATOR_COMMANDS, false],
    [AbilityLayerFlag.TELEPORT, false],
    [AbilityLayerFlag.INVULNERABLE, true],
    [AbilityLayerFlag.MUTED, false],
    [AbilityLayerFlag.WORLD_BUILDER, false],
    [AbilityLayerFlag.INSTABUILD, true],
    [AbilityLayerFlag.LIGHTNING, false],
    [AbilityLayerFlag.PRIVILEGED_BUILDER, false],
    [AbilityLayerFlag.BUILD, true],
    [AbilityLayerFlag.MINE, true],
    [AbilityLayerFlag.DOORS_AND_SWITCHES, true],
    [AbilityLayerFlag.OPEN_CONTAINERS, true],
    [AbilityLayerFlag.ATTACK_PLAYERS, true],
    [AbilityLayerFlag.ATTACK_MOBS, true]
]);

/**
 * Handles Bedrock Editor network intents (protocol-decoded, logic here).
 *
 * Enforces that only admitted editor sessions may process editor payloads. The login gate
 * already checked `enable-editor` and operator status; this revalidates at the effect boundary.
 */
export default class EditorNetworkIntentHandler implements IntentHandler<'editorNetwork'> {
    public static readonly Kind = 'editorNetwork';

    /** Handles one decoded editor network intent. */
    public handle(intent: Intent<'editorNetwork'>, context: InputContext): undefined {
        context.step.output(this.run(intent, context));
        return undefined;
    }

    private async run(intent: Intent<'editorNetwork'>, context: InputContext): Promise<void> {
        // Only admitted editor sessions may send editor packets. The login gate already checked
        // enable-editor and operator status, so this revalidates at the effect boundary.
        if (!context.session.getConnection().editorMode) return;

        const { session } = context;
        const variant = intent.variant;

        const send = async (rawVariantName: string, rawVariantData = ''): Promise<void> => {
            const pk = new EditorNetworkPacket({ routeToManager: false, rawVariantName, rawVariantData });
            await session.send(pk as unknown as NetworkPacket<unknown>);
        };

        const sendCaptured = async (packets: CapturedEditorPacket[]): Promise<void> => {
            for (const p of packets) {
                const rawVariantData = typeof p.b64 === 'string' ? Buffer.from(p.b64, 'base64').toString('binary') : '';
                const pk = new EditorNetworkPacket({
                    routeToManager: !!p.routeToManager,
                    rawVariantName: p.variant,
                    rawVariantData
                });
                await context.session.send(pk as unknown as NetworkPacket<unknown>);
            }
        };

        const handlers: Record<string, () => Promise<void>> = {
            'Editor::Network::ClientPlayerReadyPayload': async () => {
                const handshakeIdx = BDS_EDITOR_INIT.findIndex(
                    (p) => p.variant === 'Editor::Network::ServerStartServicesHandshakeRequestPayload'
                );
                if (handshakeIdx >= 0) {
                    await sendCaptured(BDS_EDITOR_INIT.slice(0, handshakeIdx + 1));
                    pendingEditorInitRest.set(context.session, BDS_EDITOR_INIT.slice(handshakeIdx + 1));
                } else {
                    await sendCaptured(BDS_EDITOR_INIT);
                }
                await this.applyEditorMovementState(context);
            },
            'Editor::Network::ClientEditorUIReadyPayload': async () => {
                await this.applyEditorMovementState(context);
            },
            'Editor::Network::ClientStartServicesHandshakeResponsePayload': async () => {
                const rest = pendingEditorInitRest.get(context.session);
                if (rest) {
                    pendingEditorInitRest.delete(context.session);
                    await sendCaptured(rest);
                }
                await this.applyEditorMovementState(context);
            },
            'Editor::Network::EditorSessionLifecyclePayload': async () => {
                await this.applyEditorMovementState(context);
            }
        };

        const handler = handlers[variant];
        if (handler) {
            await handler();
            return;
        }

        const override = HANDSHAKE_RESPONSES[variant];
        if (override) await send(override.variant, override.data);
    }

    private async applyEditorMovementState(context: InputContext): Promise<void> {
        const session = context.session;
        const player = session.getPlayer();
        if (!player) return;

        const movementPk = new EditorNetworkPacket({
            routeToManager: false,
            rawVariantName: 'Editor::Network::ServerPlayerMovementStatePayload',
            rawVariantData: '\u0001'
        });
        await session.send(movementPk as unknown as NetworkPacket<unknown>);

        const runtimeId = player.getRuntimeId();
        const op = session.isOp();

        const layer = new AbilityLayer();
        layer.layerType = AbilityLayerType.BASE;
        layer.layerFlags = new Map(EDITOR_ABILITIES);
        layer.flySpeed = 0.05;
        layer.verticalFlySpeed = 1;
        layer.walkSpeed = 0.1;

        const pk = new UpdateAbilitiesPacket();
        pk.commandPermission = op ? CommandPermissionLevel.GAME_DIRECTORS : CommandPermissionLevel.ANY;
        pk.playerPermission = op ? PlayerPermissionLevel.OPERATOR : PlayerPermissionLevel.MEMBER;
        pk.targetActorUniqueId = BigInt(runtimeId);
        pk.abilityLayers = [layer];
        session.inputs().setPlayerFlying(player, true);
        await session.send(pk as unknown as NetworkPacket<unknown>);
    }
}
