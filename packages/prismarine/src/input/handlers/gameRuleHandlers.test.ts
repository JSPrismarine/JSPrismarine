import { describe, expect, it } from 'vitest';

import type { ShownGameRule } from '../../content/world/gameRules';
import type { PermissionManager } from '../../permission/PermissionManager';
import type PlayerSession from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import type Server from '../../Server';
import { inputContext, sessionContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import GameRuleManager from '../../world/GameRuleManager';
import type { HandlerLog, HandlerServices } from '../../player/context/HandlerContext';
import RequestGameRulesHandler from './RequestGameRulesHandler';
import SetGameRulesHandler from './SetGameRulesHandler';

/** A log that keeps nothing. */
const log = stub<HandlerLog>({ debug: () => {} });

const quiet = stub<Server>({ getLogger: () => stub<ReturnType<Server['getLogger']>>({ error: () => {} }) });

/** A player in a world with the default rules, who may run `/gamerule` or not, and what it is shown. */
const player = (mayChange: boolean) => {
    const rules = new GameRuleManager(quiet);
    const shown: (readonly ShownGameRule[])[] = [];
    const permissions = stub<PermissionManager>({
        can: () => stub<ReturnType<PermissionManager['can']>>({ execute: () => mayChange })
    });
    const session = stub<PlayerSession>({
        getPlayer: () => stub<ReturnType<PlayerSession['getPlayer']>>({ getName: () => 'Steve' }),
        getWorld: () => stub<ReturnType<PlayerSession['getWorld']>>({ getGameRuleManager: () => rules }),
        getServer: () => stub<Server>({ getPermissionManager: () => permissions }),
        presenter: stub<SessionPresenter>({ showGameRuleValues: async (values) => void shown.push(values) })
    });
    return { rules, shown, session, services: stub<HandlerServices>({ permissions }) };
};

describe('RequestGameRulesHandler', () => {
    it("shows a player who may run /gamerule its world's rules by their ids", async () => {
        const { session, shown } = player(true);

        await new RequestGameRulesHandler().handle({ kind: 'requestGameRules' }, sessionContext(session));

        expect(shown).toHaveLength(1);
        expect(shown[0]).toContainEqual({ rule: 'minecraft:keep_inventory', value: false });
        expect(shown[0]).toContainEqual({ rule: 'minecraft:random_tick_speed', value: 3 });
    });

    it('answers nobody else', async () => {
        const { session, shown } = player(false);

        await new RequestGameRulesHandler().handle({ kind: 'requestGameRules' }, sessionContext(session, { log }));

        expect(shown).toEqual([]);
    });
});

describe('SetGameRulesHandler', () => {
    it('sets each rule under the spelling the world stores it by', () => {
        const { session, services, rules } = player(true);

        new SetGameRulesHandler().handle(
            {
                kind: 'setGameRules',
                rules: [
                    { rule: 'minecraft:keep_inventory', value: true },
                    { rule: 'minecraft:random_tick_speed', value: 7 }
                ]
            },
            inputContext(session, { services }).context
        );

        expect(rules.findGameRule('keepInventory')?.[0]).toBe(true);
        expect(rules.findGameRule('randomTickSpeed')?.[0]).toBe(7);
    });

    it('changes nothing for a player who may not run /gamerule, or a value of the wrong type', () => {
        const refused = player(false);
        new SetGameRulesHandler().handle(
            { kind: 'setGameRules', rules: [{ rule: 'minecraft:keep_inventory', value: true }] },
            inputContext(refused.session, { services: refused.services, log }).context
        );
        expect(refused.rules.findGameRule('keepInventory')?.[0]).toBe(false);

        const allowed = player(true);
        new SetGameRulesHandler().handle(
            { kind: 'setGameRules', rules: [{ rule: 'minecraft:keep_inventory', value: 1 }] },
            inputContext(allowed.session, { services: allowed.services }).context
        );
        expect(allowed.rules.findGameRule('keepInventory')?.[0]).toBe(false);
    });
});
