import ActorEventDecoder from './ActorEventDecoder';
import ActorPickRequestDecoder from './ActorPickRequestDecoder';
import AnimateDecoder from './AnimateDecoder';
import AnvilDamageDecoder from './AnvilDamageDecoder';
import BlockActorDataDecoder from './BlockActorDataDecoder';
import BlockPickRequestDecoder from './BlockPickRequestDecoder';
import BookEditDecoder from './BookEditDecoder';
import BossEventDecoder from './BossEventDecoder';
import CommandBlockUpdateDecoder from './CommandBlockUpdateDecoder';
import CommandRequestDecoder from './CommandRequestDecoder';
import ContainerCloseDecoder from './ContainerCloseDecoder';
import EmoteDecoder from './EmoteDecoder';
import EmoteListDecoder from './EmoteListDecoder';
import InteractDecoder from './InteractDecoder';
import MoveActorAbsoluteDecoder from './MoveActorAbsoluteDecoder';
import LabTableDecoder from './LabTableDecoder';
import LecternUpdateDecoder from './LecternUpdateDecoder';
import LevelSoundEventDecoder from './LevelSoundEventDecoder';
import MobEquipmentDecoder from './MobEquipmentDecoder';
import PlayerActionDecoder from './PlayerActionDecoder';
import PlayerToggleCrafterSlotRequestDecoder from './PlayerToggleCrafterSlotRequestDecoder';
import RequestAbilityDecoder from './RequestAbilityDecoder';
import RequestChunkRadiusDecoder from './RequestChunkRadiusDecoder';
import RequestPermissionsDecoder from './RequestPermissionsDecoder';
import RespawnDecoder from './RespawnDecoder';
import ScriptMessageDecoder from './ScriptMessageDecoder';
import SetDefaultGameTypeDecoder from './SetDefaultGameTypeDecoder';
import SetDifficultyDecoder from './SetDifficultyDecoder';
import PlayerSkinDecoder from './PlayerSkinDecoder';
import ServerboundDataDrivenScreenClosedDecoder from './ServerboundDataDrivenScreenClosedDecoder';
import ServerboundDataStoreDecoder from './ServerboundDataStoreDecoder';
import SetLocalPlayerAsInitializedDecoder from './SetLocalPlayerAsInitializedDecoder';
import SetPlayerFurnaceOptionsDecoder from './SetPlayerFurnaceOptionsDecoder';
import SetPlayerGameTypeDecoder from './SetPlayerGameTypeDecoder';
import SetPlayerInventoryOptionsDecoder from './SetPlayerInventoryOptionsDecoder';
import SettingsCommandDecoder from './SettingsCommandDecoder';
import ServerboundLoadingScreenDecoder from './ServerboundLoadingScreenDecoder';
import ShowCreditsDecoder from './ShowCreditsDecoder';
import StructureBlockUpdateDecoder from './StructureBlockUpdateDecoder';
import StructureTemplateDataRequestDecoder from './StructureTemplateDataRequestDecoder';
import TextDecoder from './TextDecoder';

/**
 * Every Bedrock packet decoder, which `PacketHandlerRegistry.enable` wraps into a packet handler
 * and registers under its packet's name. A test checks that each one names a packet Protocol
 * exports and that no packet has both a decoder here and a handler in `Handlers`.
 */
export {
    ActorEventDecoder,
    ActorPickRequestDecoder,
    AnimateDecoder,
    AnvilDamageDecoder,
    BlockActorDataDecoder,
    BlockPickRequestDecoder,
    BookEditDecoder,
    BossEventDecoder,
    CommandBlockUpdateDecoder,
    CommandRequestDecoder,
    ContainerCloseDecoder,
    EmoteDecoder,
    EmoteListDecoder,
    InteractDecoder,
    MoveActorAbsoluteDecoder,
    LabTableDecoder,
    LecternUpdateDecoder,
    LevelSoundEventDecoder,
    MobEquipmentDecoder,
    PlayerActionDecoder,
    PlayerToggleCrafterSlotRequestDecoder,
    RequestAbilityDecoder,
    RequestChunkRadiusDecoder,
    RequestPermissionsDecoder,
    RespawnDecoder,
    ScriptMessageDecoder,
    SetDefaultGameTypeDecoder,
    SetDifficultyDecoder,
    PlayerSkinDecoder,
    ServerboundDataDrivenScreenClosedDecoder,
    ServerboundDataStoreDecoder,
    SetLocalPlayerAsInitializedDecoder,
    SetPlayerFurnaceOptionsDecoder,
    SetPlayerGameTypeDecoder,
    SetPlayerInventoryOptionsDecoder,
    SettingsCommandDecoder,
    ServerboundLoadingScreenDecoder,
    ShowCreditsDecoder,
    StructureBlockUpdateDecoder,
    StructureTemplateDataRequestDecoder,
    TextDecoder
};
