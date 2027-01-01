import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

import { AddonToolsErrors } from '@jsprismarine/errors/addon-tools';
import { readZip, writeZip } from '@jsprismarine/packs/zip';
import { afterEach, assert, describe, expect, it } from 'vitest';

import { createAddonIndex, parseAddonIndex } from './addonIndex';
import { buildAddons, fetchPublishedIndex, readAddons, releaseDownloadUrl } from './build';
import { copyHello, FIXTURE_ADDONS, listHello, setHelloVersion, temporaryDirectory } from './fixture.test-utils';
import { sha256Of } from './sha256';

const BASE_URL = releaseDownloadUrl('owner/repo');

describe('buildAddons', () => {
    it('writes each pack and an index whose entry names its URL and hash', async () => {
        const { addons } = await copyHello();
        await writeFile(path.join(addons, 'README.md'), '# Addons\n');
        const out = await temporaryDirectory();

        const result = await buildAddons({ addonsDirectory: addons, outDirectory: out, baseUrl: BASE_URL });

        expect((await readdir(out)).sort()).toEqual(['hello-1.2.3.mcpack', 'hello-1.2.3.md', 'index.json']);
        const pack = await readFile(path.join(out, 'hello-1.2.3.mcpack'));
        const readme = await readFile(path.join(out, 'hello-1.2.3.md'));
        const index = parseAddonIndex(JSON.parse(await readFile(path.join(out, 'index.json'), 'utf8')));
        const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
        expect(index).toEqual(result.index);
        expect(index.addons).toEqual([
            {
                name: 'hello',
                version: '1.2.3',
                description: 'Says hello.',
                minServer: '0.22.0',
                url: 'https://github.com/owner/repo/releases/download/addons/hello-1.2.3.mcpack',
                sha256: sha256(pack),
                listing: {
                    title: 'Hello',
                    license: 'MIT',
                    tags: [],
                    authors: [],
                    readme: {
                        url: 'https://github.com/owner/repo/releases/download/addons/hello-1.2.3.md',
                        sha256: sha256(readme)
                    },
                    screenshots: [],
                    commands: []
                }
            }
        ]);
        expect([...readZip(pack).keys()]).toEqual(['README.md', 'addon.json', 'manifest.json', 'scripts/main.js']);
        expect(result.added).toEqual(index.addons);
        expect(result.addedListingFiles).toEqual(['hello-1.2.3.md']);
    });

    it('writes the icon and screenshots beside the pack, leaving media out of it', async () => {
        const { addons, addon } = await copyHello();
        await listHello(addon);
        const out = await temporaryDirectory();

        const result = await buildAddons({ addonsDirectory: addons, outDirectory: out, baseUrl: BASE_URL });

        expect((await readdir(out)).sort()).toEqual([
            'hello-1.2.3-1.png',
            'hello-1.2.3.mcpack',
            'hello-1.2.3.md',
            'hello-1.2.3.png',
            'index.json'
        ]);
        expect(await readFile(path.join(out, 'hello-1.2.3-1.png'))).toEqual(
            await readFile(path.join(addon, 'media', 'wave.png'))
        );
        expect([...readZip(await readFile(path.join(out, 'hello-1.2.3.mcpack'))).keys()]).not.toContain(
            'media/wave.png'
        );
        expect(result.addedListingFiles).toEqual(['hello-1.2.3.md', 'hello-1.2.3.png', 'hello-1.2.3-1.png']);
    });

    it('refuses a published version whose screenshot changed', async () => {
        const { addons, addon } = await copyHello();
        await listHello(addon);
        const first = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });
        await writeFile(path.join(addon, 'media', 'wave.png'), 'another image');

        await expect(
            buildAddons({
                addonsDirectory: addons,
                outDirectory: await temporaryDirectory(),
                baseUrl: BASE_URL,
                published: first.index
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedListingChanged);
    });

    it('adds nothing for a version already published with the same pack', async () => {
        const { addons } = await copyHello();
        const first = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });

        const again = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL,
            published: first.index
        });

        expect(again.added).toEqual([]);
        expect(again.addedListingFiles).toEqual([]);
        expect(again.index).toEqual(first.index);
    });

    it('keeps the published versions beside a new one', async () => {
        const { addons, addon } = await copyHello();
        const first = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });
        await setHelloVersion(addon, [1, 3, 0]);

        const next = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL,
            published: first.index
        });

        expect(next.index.addons.map((entry) => entry.version)).toEqual(['1.2.3', '1.3.0']);
        expect(next.added.map((entry) => entry.version)).toEqual(['1.3.0']);
    });

    it('refuses a changed addon whose version is already published', async () => {
        const { addons, addon } = await copyHello();
        const first = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });
        await writeFile(path.join(addon, 'scripts', 'main.js'), '// changed\n');

        await expect(
            buildAddons({
                addonsDirectory: addons,
                outDirectory: await temporaryDirectory(),
                baseUrl: BASE_URL,
                published: first.index
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedVersionChanged);
    });

    it('leaves the last build in the output folder when it refuses a changed published version', async () => {
        const { addons, addon } = await copyHello();
        const out = await temporaryDirectory();
        const first = await buildAddons({ addonsDirectory: addons, outDirectory: out, baseUrl: BASE_URL });
        const pack = await readFile(path.join(out, 'hello-1.2.3.mcpack'));
        const index = await readFile(path.join(out, 'index.json'), 'utf8');
        await writeFile(path.join(addon, 'scripts', 'main.js'), '// changed\n');

        await expect(
            buildAddons({ addonsDirectory: addons, outDirectory: out, baseUrl: BASE_URL, published: first.index })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedVersionChanged);

        expect(await readFile(path.join(out, 'hello-1.2.3.mcpack'))).toEqual(pack);
        expect(await readFile(path.join(out, 'index.json'), 'utf8')).toBe(index);
    });

    it('writes an index of the published versions when the folder has no addons', async () => {
        const published = createAddonIndex([]);
        const result = await buildAddons({
            addonsDirectory: await temporaryDirectory(),
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL,
            published
        });

        expect(result).toEqual({ index: published, built: [], added: [], addedListingFiles: [], warnings: [] });
    });

    it("records the commands each addon's scripts register in its listing", async () => {
        const { addons, addon } = await copyHello();
        await writeFile(
            path.join(addon, 'scripts', 'main.js'),
            `import { CommandPermissionLevel, system } from '@minecraft/server';
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) =>
    customCommandRegistry.registerCommand(
        { name: 'hello:wave', description: 'Waves.', permissionLevel: CommandPermissionLevel.GameDirectors },
        () => undefined
    )
);`
        );

        const { built, warnings } = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });

        expect(built[0]?.listing?.commands).toEqual([
            { name: 'hello:wave', description: 'Waves.', permissionLevel: 1, cheatsRequired: false, parameters: [] }
        ]);
        expect(warnings).toEqual([]);
    });

    it('builds an addon whose commands cannot be read without them, and says why', async () => {
        const { addons, addon } = await copyHello();
        await writeFile(path.join(addon, 'scripts', 'main.js'), "throw new Error('broken');");

        const { built, warnings } = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL
        });

        expect(built[0]?.listing).not.toHaveProperty('commands');
        expect(warnings).toEqual([expect.stringMatching(/^hello: .*broken/)]);
    });

    it.each([
        ['https://example.com/download', 'https://example.com/download/hello-1.2.3.mcpack'],
        ['https://example.com/download///', 'https://example.com/download/hello-1.2.3.mcpack'],
        ['https://example.com/download/?token=x', 'https://example.com/download/hello-1.2.3.mcpack?token=x'],
        [`https://example.com${'/'.repeat(100_000)}`, 'https://example.com/hello-1.2.3.mcpack']
    ])('adds the pack to the path of the base URL %s', async (baseUrl, url) => {
        const { addons } = await copyHello();

        const { built } = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl
        });

        expect(built.map((entry) => entry.url)).toEqual([url]);
    });

    it('refuses a base URL that is not https', async () => {
        await expect(
            buildAddons({
                addonsDirectory: await temporaryDirectory(),
                outDirectory: await temporaryDirectory(),
                baseUrl: 'http://example.com'
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.InvalidBaseUrl);
    });
});

describe('buildAddons on a version whose README facts changed after it was published', () => {
    const README = (value: string, prose = 'It greets each player.') =>
        `# Hello\n\n${prose} It waits <!-- fact:hello.delay -->${value}<!-- /fact --> ticks.\n`;

    const servers: { close: () => void }[] = [];
    afterEach(() => {
        for (const server of servers.splice(0)) server.close();
    });

    /**
     * Publishes `hello` with a README and serves the published files over HTTP, with a fetch that
     * records each URL the build asks for and downloads it from that server.
     */
    const publish = async (readme: string) => {
        const { addons, addon } = await copyHello();
        await writeFile(path.join(addon, 'README.md'), readme);
        const release = await temporaryDirectory();
        const first = await buildAddons({ addonsDirectory: addons, outDirectory: release, baseUrl: BASE_URL });
        const server = createServer((request, response) => {
            readFile(path.join(release, path.posix.basename(request.url ?? ''))).then(
                (body) => response.writeHead(200).end(body),
                () => response.writeHead(404).end('Not Found')
            );
        });
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        // listen() on a TCP port gives an AddressInfo.
        const served = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        const requested: string[] = [];
        const fetcher: typeof fetch = (input, init) => {
            requested.push(String(input));
            return fetch(String(input).replace(BASE_URL, served), init);
        };
        return { addons, addon, release, first, fetcher, requested };
    };

    it('keeps the published pack and README when only a fact value differs', async () => {
        const { addons, addon, release, first, fetcher, requested } = await publish(README('`20`'));
        await writeFile(path.join(addon, 'README.md'), README('`40`'));
        const out = await temporaryDirectory();

        const again = await buildAddons({
            addonsDirectory: addons,
            outDirectory: out,
            baseUrl: BASE_URL,
            published: first.index,
            fetcher
        });

        expect(again.added).toEqual([]);
        expect(again.index).toEqual(first.index);
        expect(await readFile(path.join(out, 'hello-1.2.3.mcpack'))).toEqual(
            await readFile(path.join(release, 'hello-1.2.3.mcpack'))
        );
        expect(await readFile(path.join(out, 'hello-1.2.3.md'), 'utf8')).toBe(README('`20`'));
        expect(requested).toEqual([`${BASE_URL}/hello-1.2.3.mcpack`, `${BASE_URL}/hello-1.2.3.md`]);
    });

    it('keeps the published pack of a version that was packed with the drawing of its icon', async () => {
        const { addons, addon, release, first } = await publish('# Hello\n\nIt greets each player.\n');
        const drawing = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
        await writeFile(path.join(addon, 'pack_icon.svg'), drawing);
        const pack = path.join(release, 'hello-1.2.3.mcpack');
        const bytes = writeZip(new Map([...readZip(new Uint8Array(await readFile(pack))), ['pack_icon.svg', drawing]]));
        const entry = first.index.addons.find(({ name }) => name === 'hello')!;
        const published = { ...first.index, addons: [{ ...entry, sha256: sha256Of(bytes) }] };

        const again = await buildAddons({
            addonsDirectory: addons,
            outDirectory: await temporaryDirectory(),
            baseUrl: BASE_URL,
            published,
            fetcher: async () => new Response(bytes)
        });
        expect(again.added).toEqual([]);
        expect(again.index.addons[0]?.sha256).toBe(sha256Of(bytes));
    });

    it('refuses a README whose text outside the facts changed', async () => {
        const { addons, addon, first, fetcher } = await publish(README('`20`'));
        await writeFile(path.join(addon, 'README.md'), README('`20`', 'It greets every player.'));

        await expect(
            buildAddons({
                addonsDirectory: addons,
                outDirectory: await temporaryDirectory(),
                baseUrl: BASE_URL,
                published: first.index,
                fetcher
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedVersionChanged);
    });

    it('refuses a changed script even when the README differs only in a fact', async () => {
        const { addons, addon, first, fetcher } = await publish(README('`20`'));
        await writeFile(path.join(addon, 'README.md'), README('`40`'));
        await writeFile(path.join(addon, 'scripts', 'main.js'), '// changed\n');

        await expect(
            buildAddons({
                addonsDirectory: addons,
                outDirectory: await temporaryDirectory(),
                baseUrl: BASE_URL,
                published: first.index,
                fetcher
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedVersionChanged);
    });

    it('refuses when a published file to compare cannot be downloaded', async () => {
        const { addons, addon, first } = await publish(README('`20`'));
        await writeFile(path.join(addon, 'README.md'), README('`40`'));

        await expect(
            buildAddons({
                addonsDirectory: addons,
                outDirectory: await temporaryDirectory(),
                baseUrl: BASE_URL,
                published: first.index,
                fetcher: async () => new Response('Not Found', { status: 404 })
            })
        ).rejects.toBeInstanceOf(AddonToolsErrors.PublishedFileUnavailable);
    });
});

describe('readAddons', () => {
    it('reads every addon folder in name order, skipping files and dot folders', async () => {
        const { addons } = await copyHello('zeta');
        await cp(path.join(FIXTURE_ADDONS, 'hello'), path.join(addons, 'alpha'), { recursive: true });
        await mkdir(path.join(addons, '.cache'));
        await writeFile(path.join(addons, 'README.md'), '# Addons\n');

        const read = await readAddons(addons);

        expect(read.map(({ name, version }) => [name, version])).toEqual([
            ['alpha', '1.2.3'],
            ['zeta', '1.2.3']
        ]);
        expect(read[0]).toMatchObject({ description: 'Says hello.', minServer: '0.22.0' });
    });

    it('reads none from a folder without addons', async () => {
        expect(await readAddons(await temporaryDirectory())).toEqual([]);
    });
});

describe('fetchPublishedIndex', () => {
    const servers: { close: () => void }[] = [];
    afterEach(() => {
        for (const server of servers.splice(0)) server.close();
    });

    /** Serves one response for every request, and gives the URL a release's files would sit under. */
    const serve = async (status: number, body: string): Promise<string> => {
        const server = createServer((_, response) => response.writeHead(status).end(body));
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        // listen() on a TCP port gives an AddressInfo.
        return `http://127.0.0.1:${(server.address() as AddressInfo).port}/releases/download/addons`;
    };

    it('reads the index the release serves', async () => {
        const index = createAddonIndex([]);

        expect(await fetchPublishedIndex(await serve(200, JSON.stringify(index)))).toEqual(index);
    });

    it('answers undefined when the release has no index yet', async () => {
        expect(await fetchPublishedIndex(await serve(404, 'Not Found'))).toBeUndefined();
    });

    it('reads the old index a failed upload left when the release has no index.json', async () => {
        const index = createAddonIndex([]);
        const requested: string[] = [];
        const server = createServer((request, response) => {
            requested.push(request.url ?? '');
            if (request.url?.endsWith('/index.previous.json')) response.writeHead(200).end(JSON.stringify(index));
            else response.writeHead(404).end('Not Found');
        });
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        // listen() on a TCP port gives an AddressInfo.
        const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/releases/download/addons`;

        expect(await fetchPublishedIndex(base)).toEqual(index);
        expect(requested).toEqual([
            '/releases/download/addons/index.json',
            '/releases/download/addons/index.previous.json'
        ]);
    });

    it('refuses any other error', async () => {
        await expect(fetchPublishedIndex(await serve(500, ''))).rejects.toBeInstanceOf(
            AddonToolsErrors.PublishedIndexUnavailable
        );
    });

    it('downloads through the fetch it is given', async () => {
        const base = await serve(200, JSON.stringify(createAddonIndex([])));
        const requested: string[] = [];
        const fetcher: typeof fetch = (input, init) => {
            requested.push(String(input));
            return fetch(String(input).replace(BASE_URL, base), init);
        };

        expect(await fetchPublishedIndex(BASE_URL, fetcher)).toEqual(createAddonIndex([]));
        expect(requested).toEqual([`${BASE_URL}/index.json`]);
    });

    it('adds each index file to the path of a base URL with a query', async () => {
        const requested: string[] = [];
        const server = createServer((request, response) => {
            requested.push(request.url ?? '');
            response.writeHead(404).end('Not Found');
        });
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const address = server.address();
        assert(address !== null && typeof address === 'object', 'listen() on a TCP port gives an AddressInfo');

        expect(
            await fetchPublishedIndex(`http://127.0.0.1:${address.port}/releases/download/addons/?token=x`)
        ).toBeUndefined();
        expect(requested).toEqual([
            '/releases/download/addons/index.json?token=x',
            '/releases/download/addons/index.previous.json?token=x'
        ]);
    });

    it('refuses an index that does not follow the schema', async () => {
        await expect(fetchPublishedIndex(await serve(200, '{"schemaVersion": 1}'))).rejects.toBeInstanceOf(
            AddonToolsErrors.InvalidAddonIndex
        );
    });
});
