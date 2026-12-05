import { describe, expect, it } from 'vitest';

import { shownObjectiveOf } from '../command/host/scoreboard';
import { Scoreboard } from '../world/Scoreboard';
import type { ScoreboardViewers } from './scriptScoreboard';
import { scriptScoreboard } from './scriptScoreboard';

/** Viewers that record what each change would tell the clients. */
const recording = () => {
    const sent: unknown[] = [];
    const viewers: ScoreboardViewers = {
        display: (slot) => void sent.push(['display', slot]),
        score: (objective, line, value) => void sent.push(['score', objective, line, value]),
        removed: (objective, cleared) => void sent.push(['removed', objective, cleared])
    };
    return { sent, viewers };
};

/** A player the scripts know by runtime id `7`, named Steve. */
const steve = (id: string) => (id === '7' ? { type: 'Player' as const, name: 'Steve', saved: 70n } : undefined);

describe('scriptScoreboard', () => {
    it("tells the clients of a script's display, score, reset and removal", () => {
        const board = new Scoreboard();
        const { sent, viewers } = recording();
        const scripts = scriptScoreboard(board, steve, () => undefined, viewers);

        scripts.addObjective('kills', 'Kills');
        scripts.setDisplay('Sidebar', { objective: 'kills', sortOrder: 1 });
        const participant = scripts.setScore('kills', { entity: '7' }, 3);
        scripts.removeScore('kills', participant.id);
        scripts.removeObjective('kills');

        expect(sent).toEqual([
            ['display', 'sidebar'],
            ['score', 'kills', { holder: 'Steve', identity: BigInt(participant.id) }, 3],
            ['score', 'kills', { holder: 'Steve', identity: BigInt(participant.id) }, undefined],
            ['removed', 'kills', ['sidebar']]
        ]);
    });

    it('tells the clients nothing for a change that changed nothing', () => {
        const board = new Scoreboard();
        const { sent, viewers } = recording();
        const scripts = scriptScoreboard(board, steve, () => undefined, viewers);

        scripts.setDisplay('Sidebar', undefined);
        expect(scripts.removeScore('kills', 1)).toBe(false);
        expect(scripts.removeObjective('kills')).toBe(false);
        expect(sent).toEqual([]);
    });

    it('draws a scripted player and the fake player sharing its name as two lines', () => {
        const board = new Scoreboard();
        const scripts = scriptScoreboard(board, steve, () => undefined);
        scripts.addObjective('kills', 'Kills');
        scripts.setDisplay('Sidebar', { objective: 'kills', sortOrder: 0 });
        const player = scripts.setScore('kills', { entity: '7' }, 3);
        const fake = scripts.setScore('kills', { name: 'Steve' }, 5);

        expect(shownObjectiveOf(board, 'sidebar')?.scores).toEqual([
            { holder: 'Steve', identity: BigInt(player.id), value: 3 },
            { holder: 'Steve', identity: BigInt(fake.id), value: 5 }
        ]);
    });
});
