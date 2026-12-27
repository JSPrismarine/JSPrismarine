import AnimateHandler from './handlers/AnimateHandler';
import AnswerFormHandler from './handlers/AnswerFormHandler';
import AttackEntityHandler from './handlers/AttackEntityHandler';
import ChangeGameModeHandler from './handlers/ChangeGameModeHandler';
import LockDifficultyHandler from './handlers/LockDifficultyHandler';
import SetDifficultyHandler from './handlers/SetDifficultyHandler';
import ChatHandler from './handlers/ChatHandler';
import ClickContainerHandler from './handlers/ClickContainerHandler';
import MoveStacksHandler from './handlers/MoveStacksHandler';
import PressContainerButtonHandler from './handlers/PressContainerButtonHandler';
import RenameItemHandler from './handlers/RenameItemHandler';
import SelectTradeHandler from './handlers/SelectTradeHandler';
import SetBeaconEffectsHandler from './handlers/SetBeaconEffectsHandler';
import CloseContainerHandler from './handlers/CloseContainerHandler';
import CompleteCommandHandler from './handlers/CompleteCommandHandler';
import DamageAnvilHandler from './handlers/DamageAnvilHandler';
import DropHeldItemHandler from './handlers/DropHeldItemHandler';
import EatHandler from './handlers/EatHandler';
import EditBookHandler from './handlers/EditBookHandler';
import EditCommandBlockHandler from './handlers/EditCommandBlockHandler';
import EditCommandMinecartHandler from './handlers/EditCommandMinecartHandler';
import EditSignHandler from './handlers/EditSignHandler';
import EditStructureBlockHandler from './handlers/EditStructureBlockHandler';
import EmoteHandler from './handlers/EmoteHandler';
import EquipEmotesHandler from './handlers/EquipEmotesHandler';
import CloseLoadingScreenHandler from './handlers/CloseLoadingScreenHandler';
import FinishCreditsHandler from './handlers/FinishCreditsHandler';
import OpenLoadingScreenHandler from './handlers/OpenLoadingScreenHandler';
import HoldButtonsHandler from './handlers/HoldButtonsHandler';
import InteractEntityHandler from './handlers/InteractEntityHandler';
import StopRidingHandler from './handlers/StopRidingHandler';
import MoveVehicleHandler from './handlers/MoveVehicleHandler';
import ChangeSkinHandler from './handlers/ChangeSkinHandler';
import CloseScreenHandler from './handlers/CloseScreenHandler';
import SetLocaleHandler from './handlers/SetLocaleHandler';
import SetSkinPartsHandler from './handlers/SetSkinPartsHandler';
import WriteScreenDataHandler from './handlers/WriteScreenDataHandler';
import PaddleBoatHandler from './handlers/PaddleBoatHandler';
import HoldMoveKeysHandler from './handlers/HoldMoveKeysHandler';
import StartRidingJumpHandler from './handlers/StartRidingJumpHandler';
import StopRidingJumpHandler from './handlers/StopRidingJumpHandler';
import OpenMountInventoryHandler from './handlers/OpenMountInventoryHandler';
import JumpHandler from './handlers/JumpHandler';
import ClientTickEndHandler from './handlers/ClientTickEndHandler';
import LeaveBedHandler from './handlers/LeaveBedHandler';
import MineBlockHandler from './handlers/MineBlockHandler';
import MoveHandler from './handlers/MoveHandler';
import OpenInventoryHandler from './handlers/OpenInventoryHandler';
import OpenNpcHandler from './handlers/OpenNpcHandler';
import PickBlockHandler from './handlers/PickBlockHandler';
import PickEntityHandler from './handlers/PickEntityHandler';
import PlaySoundHandler from './handlers/PlaySoundHandler';
import PlayerInitializedHandler from './handlers/PlayerInitializedHandler';
import PressRespawnHandler from './handlers/PressRespawnHandler';
import QueryBossBarHandler from './handlers/QueryBossBarHandler';
import ReleaseItemHandler from './handlers/ReleaseItemHandler';
import RequestAbilityHandler from './handlers/RequestAbilityHandler';
import RequestGameRulesHandler from './handlers/RequestGameRulesHandler';
import RequestStatisticsHandler from './handlers/RequestStatisticsHandler';
import RespawnHandler from './handlers/RespawnHandler';
import RunCommandHandler from './handlers/RunCommandHandler';
import ScriptMessageHandler from './handlers/ScriptMessageHandler';
import SelectAdvancementsTabHandler from './handlers/SelectAdvancementsTabHandler';
import SelectHotbarSlotHandler from './handlers/SelectHotbarSlotHandler';
import SwapHandsHandler from './handlers/SwapHandsHandler';
import SetCreativeSlotHandler from './handlers/SetCreativeSlotHandler';
import SetDefaultGameModeHandler from './handlers/SetDefaultGameModeHandler';
import SetFlyingHandler from './handlers/SetFlyingHandler';
import SetGameRulesHandler from './handlers/SetGameRulesHandler';
import SetGlidingHandler from './handlers/SetGlidingHandler';
import SetPlayerPermissionHandler from './handlers/SetPlayerPermissionHandler';
import EditorNetworkIntentHandler from './handlers/EditorNetworkIntentHandler';
import SetRecipeBookHandler from './handlers/SetRecipeBookHandler';
import SetSneakingHandler from './handlers/SetSneakingHandler';
import SetSprintingHandler from './handlers/SetSprintingHandler';
import SetViewDistanceHandler from './handlers/SetViewDistanceHandler';
import ToggleCrafterSlotHandler from './handlers/ToggleCrafterSlotHandler';
import TurnLecternPageHandler from './handlers/TurnLecternPageHandler';
import UseItemHandler from './handlers/UseItemHandler';
import UseItemOnBlockHandler from './handlers/UseItemOnBlockHandler';
import UseLabTableHandler from './handlers/UseLabTableHandler';
import UseStructureBlockHandler from './handlers/UseStructureBlockHandler';
import PlaceRecipeHandler from './handlers/PlaceRecipeHandler';
import SeeRecipeHandler from './handlers/SeeRecipeHandler';
import StabHandler from './handlers/StabHandler';
import SelectBundleItemHandler from './handlers/SelectBundleItemHandler';

/**
 * The built-in handler of every intent kind, which `IntentHandlerRegistry.enable` registers. A
 * test checks that every kind in the intent table has exactly one class here.
 */
export {
    AnimateHandler,
    AnswerFormHandler,
    ChangeSkinHandler,
    CloseScreenHandler,
    SetLocaleHandler,
    SetSkinPartsHandler,
    WriteScreenDataHandler,
    AttackEntityHandler,
    ChangeGameModeHandler,
    SetDifficultyHandler,
    LockDifficultyHandler,
    ChatHandler,
    ClickContainerHandler,
    MoveStacksHandler,
    PressContainerButtonHandler,
    RenameItemHandler,
    SelectTradeHandler,
    SetBeaconEffectsHandler,
    CloseContainerHandler,
    CompleteCommandHandler,
    DamageAnvilHandler,
    DropHeldItemHandler,
    SwapHandsHandler,
    EatHandler,
    EditBookHandler,
    EditCommandBlockHandler,
    EditCommandMinecartHandler,
    EditSignHandler,
    EditStructureBlockHandler,
    EmoteHandler,
    EquipEmotesHandler,
    CloseLoadingScreenHandler,
    FinishCreditsHandler,
    OpenLoadingScreenHandler,
    HoldButtonsHandler,
    InteractEntityHandler,
    StopRidingHandler,
    MoveVehicleHandler,
    PaddleBoatHandler,
    HoldMoveKeysHandler,
    StartRidingJumpHandler,
    StopRidingJumpHandler,
    OpenMountInventoryHandler,
    JumpHandler,
    ClientTickEndHandler,
    LeaveBedHandler,
    MineBlockHandler,
    MoveHandler,
    OpenInventoryHandler,
    OpenNpcHandler,
    PickBlockHandler,
    PickEntityHandler,
    PlaySoundHandler,
    PlayerInitializedHandler,
    PressRespawnHandler,
    QueryBossBarHandler,
    ReleaseItemHandler,
    RequestAbilityHandler,
    RequestGameRulesHandler,
    RequestStatisticsHandler,
    RespawnHandler,
    RunCommandHandler,
    ScriptMessageHandler,
    SelectAdvancementsTabHandler,
    SelectHotbarSlotHandler,
    SetCreativeSlotHandler,
    SetDefaultGameModeHandler,
    SetFlyingHandler,
    SetGameRulesHandler,
    SetGlidingHandler,
    SetPlayerPermissionHandler,
    EditorNetworkIntentHandler,
    SetRecipeBookHandler,
    SetSneakingHandler,
    SetSprintingHandler,
    SetViewDistanceHandler,
    ToggleCrafterSlotHandler,
    TurnLecternPageHandler,
    UseItemHandler,
    UseItemOnBlockHandler,
    UseLabTableHandler,
    UseStructureBlockHandler,
    PlaceRecipeHandler,
    SeeRecipeHandler,
    StabHandler,
    SelectBundleItemHandler
};
