import { describe, expect, it } from 'vitest';

import type { CommandManager, CommandSuggestions } from '../../command/CommandManager';
import type PlayerSession from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import type Server from '../../Server';
import { sessionContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import CompleteCommandHandler from './CompleteCommandHandler';

describe('CompleteCommandHandler', () => {
    it("answers the request by its number with the manager's suggestions for the line", async () => {
        const asked: string[] = [];
        const answered: { request: number; suggestions: CommandSuggestions }[] = [];
        const suggestions: CommandSuggestions = { start: 1, length: 3, matches: [{ text: 'teleport', tooltip: null }] };
        const session: PlayerSession = stub<PlayerSession>({
            getServer: () =>
                stub<Server>({
                    getCommandManager: () =>
                        stub<CommandManager>({
                            suggest: async (player, line) => {
                                expect(player).toBe(session);
                                asked.push(line);
                                return suggestions;
                            }
                        })
                }),
            presenter: stub<SessionPresenter>({
                showCommandSuggestions: async (request, shown) => void answered.push({ request, suggestions: shown })
            })
        });

        await new CompleteCommandHandler().handle(
            { kind: 'completeCommand', request: 4, line: '/tel' },
            sessionContext(session)
        );

        expect(asked).toEqual(['/tel']);
        expect(answered).toEqual([{ request: 4, suggestions }]);
    });
});
