// @module-tag integration

/**
 * Text components on both editions at once: a Java client gets `/help` and a pack's `text` with
 * what a click and a hover do, and following a click works. A Bedrock client gets the same words.
 *
 * A machine without the script host library runs no scripts, so the pack's test skips there unless
 * `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead, as CI does on Linux x64.
 */
import path from 'node:path';

import type { ClickEvent, TextComponent } from '@jsprismarine/text/component';
import { plainTextOf } from '@jsprismarine/text/component';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { shownCount, shownText, wasShown } from './scenarioSupport.test-utils';

/** The `/scriptevent` id that makes the pack greet everyone. */
const GREET_EVENT = 'e2e:greet';

const MANIFEST = {
    format_version: 2,
    header: {
        name: 'Loopback Java text',
        uuid: '4c0f8a52-6e1b-4d37-9a80-2f5b7c1d9e60',
        version: [1, 0, 0],
        min_engine_version: [1, 21, 0]
    },
    modules: [
        {
            type: 'script',
            language: 'javascript',
            uuid: '4c0f8a52-6e1b-4d37-9a80-2f5b7c1d9e61',
            version: [1, 0, 0],
            entry: 'scripts/main.js'
        }
    ],
    dependencies: [{ module_name: '@minecraft/server', version: '2.0.0' }]
};

const GREETING = {
    text: 'Read the rules',
    color: 'gold',
    click_event: { action: 'open_url', url: 'https://example.com/rules' },
    hover_event: { action: 'show_text', value: 'Opens a page' }
} as const satisfies TextComponent;

const SCRIPT = `import { system, world } from '@minecraft/server';
const { text } = await import('@jsprismarine/server');
system.afterEvents.scriptEventReceive.subscribe(({ id }) => {
    if (id !== '${GREET_EVENT}') return;
    text.broadcast(${JSON.stringify(GREETING)});
    world.sendMessage('§mBedrock red');
});
`;

/** Every click in a component, by the words that carry it. */
const clicksOf = (component: TextComponent): ReadonlyMap<string, ClickEvent> => {
    const clicks = new Map<string, ClickEvent>();
    const visit = (part: TextComponent): void => {
        if (typeof part === 'string') return;
        if (part.click_event !== undefined && 'text' in part) clicks.set(part.text, part.click_event);
        if ('extra' in part) for (const child of part.extra ?? []) visit(child);
    };
    visit(component);
    return clicks;
};

describe('text components', () => {
    let jsp: LoopbackServer;
    let java: JavaClient;
    let steve: LoopbackPlayer;
    const lines: TextComponent[] = [];

    beforeAll(async () => {
        jsp = await startLoopbackServer({
            name: 'java-text',
            files: { 'pack/manifest.json': JSON.stringify(MANIFEST), 'pack/scripts/main.js': SCRIPT },
            config: (stateRoot) => ({
                'content-world-packs': [path.join(stateRoot, 'pack')],
                'java-enabled': true,
                'java-port': 0
            })
        });
        java = await jsp.joinJava('Wanderer');
        java.on('chat', (content) => lines.push(content));
        steve = await jsp.join('Steve');
    }, 900_000);

    afterAll(async () => {
        await jsp?.close();
    }, 60_000);

    beforeEach(() => {
        lines.length = 0;
    });

    /** Waits for a page of help and gives its lines, the border first. */
    const helpPage = async (page: number): Promise<readonly TextComponent[]> => {
        const isBorder = (line: TextComponent) => plainTextOf(line).includes(`Help ${page}/`);
        await jsp.untilJava(() => lines.filter(isBorder).length === 2, `help page ${page} never came`);
        return lines.splice(0);
    };

    it('types a command from a click in /help, and turns the page from a click on the arrow', async () => {
        java.chat('/help');
        const [border, entry, usage] = await helpPage(1);
        if (border === undefined || entry === undefined || usage === undefined) throw new Error('the page is empty');

        const [[name, typed] = []] = [...clicksOf(entry)];
        expect(name).toMatch(/^\/\w+/);
        expect(typed).toMatchObject({ action: 'suggest_command', command: expect.stringMatching(`^${name} ?$`) });
        expect([...clicksOf(usage).values()]).toEqual([typed]);

        // The first page has no page before it.
        const arrows = clicksOf(border);
        expect([...arrows.keys()]).toEqual(['›']);
        const next = arrows.get('›');
        if (next?.action !== 'run_command') throw new Error('the arrow runs no command');
        java.chat(next.command);

        const [second] = await helpPage(2);
        expect(clicksOf(second ?? '').get('‹')).toEqual({ action: 'run_command', command: '/help 1' });
    });

    it("types a subcommand from a click on a command's own help", async () => {
        java.chat('/help help');
        await jsp.untilJava(() => lines.some((line) => plainTextOf(line).includes('Usage:')), 'no help for /help came');

        const clicks = new Map(lines.flatMap((line) => [...clicksOf(line)]));
        expect(clicks.get('/help')).toEqual({ action: 'suggest_command', command: '/help' });
    });

    it('sends a Bedrock player the same page as plain chat', async () => {
        const before = shownCount(steve);
        await steve.runCommand('/help');
        await jsp.until(() => wasShown(steve, 'Help §b1', before), 'no help came');

        expect(shownText(steve, before).join('\n')).not.toMatch(/click|suggest|rawtext/i);
    });

    it("shows a pack's component whole on Java and its words on Bedrock", async (context) => {
        const scripted = jsp.server.getScripts() !== undefined;
        if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
        expect(scripted).toBe(true);
        const before = shownCount(steve);

        expect((await jsp.command(`scriptevent ${GREET_EVENT}`)).ran).toBe(true);
        await jsp.untilJava(() => lines.length >= 2, 'the greeting never came');

        expect(lines).toEqual([GREETING, { text: 'Bedrock red', color: '#ee222c' }]);
        await jsp.until(() => wasShown(steve, 'Bedrock red', before), 'Steve was never greeted');
        expect(shownText(steve, before)).toEqual(['§6Read the rules', '§mBedrock red']);
    });
});
