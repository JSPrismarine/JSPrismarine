import { describe, expect, it } from 'vitest';

import { INTENT_KINDS, Intents, isIntentKind, laneOfIntents, PLAYER_ANIMATIONS } from './Intent';

describe('input/Intent', () => {
    it('lists the supported kinds, each once', () => {
        // A literal list, so a kind dropped from the table fails here rather than passing by
        // comparing the table with itself.
        expect([...INTENT_KINDS].sort()).toEqual([
            'animate',
            'answerForm',
            'attackEntity',
            'changeGameMode',
            'changeSkin',
            'chat',
            'clickContainer',
            'clientTickEnd',
            'closeContainer',
            'closeLoadingScreen',
            'closeScreen',
            'completeCommand',
            'damageAnvil',
            'dropHeldItem',
            'eat',
            'editBook',
            'editCommandBlock',
            'editCommandMinecart',
            'editSign',
            'editStructureBlock',
            'editorNetwork',
            'emote',
            'equipEmotes',
            'finishCredits',
            'holdButtons',
            'holdMoveKeys',
            'interactEntity',
            'jump',
            'leaveBed',
            'lockDifficulty',
            'mineBlock',
            'move',
            'moveStacks',
            'moveVehicle',
            'openInventory',
            'openLoadingScreen',
            'openMountInventory',
            'openNpc',
            'paddleBoat',
            'pickBlock',
            'pickEntity',
            'placeRecipe',
            'playSound',
            'playerInitialized',
            'pressContainerButton',
            'pressRespawn',
            'queryBossBar',
            'releaseItem',
            'renameItem',
            'requestAbility',
            'requestGameRules',
            'requestStatistics',
            'respawn',
            'runCommand',
            'scriptMessage',
            'seeRecipe',
            'selectAdvancementsTab',
            'selectBundleItem',
            'selectHotbarSlot',
            'selectTrade',
            'setBeaconEffects',
            'setCreativeSlot',
            'setDefaultGameMode',
            'setDifficulty',
            'setFlying',
            'setGameRules',
            'setGliding',
            'setLocale',
            'setPlayerPermission',
            'setRecipeBook',
            'setSkinParts',
            'setSneaking',
            'setSprinting',
            'setViewDistance',
            'stab',
            'startRidingJump',
            'stopRiding',
            'stopRidingJump',
            'swapHands',
            'toggleCrafterSlot',
            'turnLecternPage',
            'useItem',
            'useItemOnBlock',
            'useLabTable',
            'useStructureBlock',
            'writeScreenData'
        ]);
    });

    it('declares a lane for every kind', () => {
        for (const kind of INTENT_KINDS) expect(['connection', 'read', 'input'], kind).toContain(Intents[kind].lane);
    });

    it('takes the strictest lane of a set of kinds', () => {
        expect(laneOfIntents(['queryBossBar'])).toBe('read');
        expect(laneOfIntents(['queryBossBar', 'openInventory'])).toBe('input');
        expect(laneOfIntents(['openInventory', 'queryBossBar'])).toBe('input');
        expect(laneOfIntents([])).toBe('connection');
    });

    it('tells a kind from any other string, including prototype names', () => {
        expect(isIntentKind('openInventory')).toBe(true);
        expect(isIntentKind('teleport')).toBe(false);
        expect(isIntentKind('toString')).toBe(false);
    });

    it('names each player animation once', () => {
        expect(new Set(PLAYER_ANIMATIONS).size).toBe(PLAYER_ANIMATIONS.length);
    });
});
