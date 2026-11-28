import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { readZip, writeZip } from '@jsprismarine/packs/zip';
import { afterEach, describe, expect, it } from 'vitest';

import { JavaResourcePacks, javaPackKey } from './JavaResourcePacks';
import type { ServedResourcePack } from './ServedResourcePacks';

const encoder = new TextEncoder();
const target = { release: '26.3', format: [97, 1] as const };

/** A Bedrock pack as `ServedResourcePacks` serves it: zipped, with its hash. */
const served = (name: string, lang: string): ServedResourcePack => {
    const bytes = writeZip(new Map([['texts/en_US.lang', encoder.encode(lang)]]));
    return {
        key: name,
        name,
        uuid: '00000000-0000-4000-8000-000000000000',
        version: '1.0.0',
        resourceName: `${name}_1.0.0`,
        addon: false,
        rayTracing: false,
        subpacks: [],
        contentIdentity: '',
        contentKey: '',
        bytes,
        sha256: createHash('sha256').update(bytes).digest(),
        chunkCount: 1
    };
};

const scratch: string[] = [];
afterEach(async () => {
    for (const directory of scratch.splice(0)) await rm(directory, { recursive: true, force: true });
});

const store = (directory: string, bedrock: () => readonly ServedResourcePack[]) =>
    new JavaResourcePacks({
        bedrock: async () => bedrock(),
        target,
        cacheDirectory: directory,
        log: { info: () => {}, debug: () => {} }
    });

describe('JavaResourcePacks', () => {
    const cache = (): string => {
        const directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-java-packs-'));
        scratch.push(directory);
        return directory;
    };
    const langOf = (pack: { readonly bytes: Uint8Array }): unknown =>
        JSON.parse(new TextDecoder().decode(readZip(pack.bytes).get('assets/bedrock/lang/en_us.json')));

    it('converts each addon into a pack of its own, pushed bottom first, and serves each by its SHA-1', async () => {
        const directory = cache();
        const stack = [served('furniture', 'tile.lamp.name=Lamp'), served('decor', 'tile.vase.name=Vase')];
        const first = store(directory, () => stack);

        const packs = await first.current();
        expect(await first.current()).toBe(packs);
        expect(first.conversions).toBe(2);
        // The stack is top first; the client puts the last push on top.
        expect(packs.map(({ slot }) => slot)).toEqual(['addon:decor', 'addon:furniture']);
        expect(packs.map(langOf)).toEqual([{ 'tile.vase.name': 'Vase' }, { 'tile.lamp.name': 'Lamp' }]);
        for (const pack of packs) {
            expect(pack.sha1).toBe(createHash('sha1').update(pack.bytes).digest('hex'));
            expect(first.find(pack.sha1)).toBe(pack);
        }
        expect((await readdir(directory)).sort()).toEqual(packs.map(({ key }) => `${key}.zip`).sort());

        const restarted = store(directory, () => stack);
        const again = await restarted.current();
        expect(restarted.conversions).toBe(0);
        expect(again.map(({ id, sha1 }) => ({ id, sha1 }))).toEqual(packs.map(({ id, sha1 }) => ({ id, sha1 })));
    });

    it("keeps an addon's pack when another addon changes, and converts only the changed one", async () => {
        const directory = cache();
        let stack: readonly ServedResourcePack[] = [served('furniture', 'a=1'), served('decor', 'b=1')];
        const packs = store(directory, () => stack);
        const [decor, furniture] = await packs.current();

        stack = [served('furniture', 'a=2'), stack[1]!];
        const [decorAgain, furnitureAgain] = await packs.current();
        expect(packs.conversions).toBe(3);
        expect(decorAgain?.key).toBe(decor?.key);
        expect(furnitureAgain?.key).not.toBe(furniture?.key);
        // Every pack this run gave stays, for a client still downloading it.
        expect(packs.find(furniture!.sha1)).toBe(furniture);
    });

    it('merges the addons a merge names into one pack, with its name, description and icon', async () => {
        // The PNG signature, which is what the icon is checked for.
        const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const stack = [served('furniture-chairs', 'a=1'), served('decor', 'b=1'), served('furniture-lamps', 'c=1')];
        const packs = new JavaResourcePacks({
            bedrock: async () => stack,
            merges: () => [
                {
                    addons: ['furniture-*'],
                    name: 'Furniture',
                    description: 'Chairs and lamps',
                    icon: 'icons/furniture.png'
                }
            ],
            readIcon: async (file) => (file === 'icons/furniture.png' ? png : undefined),
            target,
            cacheDirectory: cache(),
            log: { info: () => {}, debug: () => {} }
        });

        const [decor, furniture, ...rest] = await packs.current();
        expect(rest).toEqual([]);
        expect(decor?.slot).toBe('addon:decor');
        expect(furniture?.slot).toBe('merge:0');
        const files = readZip(furniture!.bytes);
        expect(JSON.parse(new TextDecoder().decode(files.get('pack.mcmeta')))).toMatchObject({
            pack: { description: 'Furniture\nChairs and lamps' }
        });
        expect(files.get('pack.png')).toEqual(png);
        // The higher addon's key wins, as the stack resolves it.
        expect(langOf(furniture!)).toEqual({ a: '1', c: '1' });
    });

    it('draws custom content in one more pack, pushed last, which builds again when the content changes', async () => {
        const directory = cache();
        const stack = [served('furniture', 'item.furniture:lamp.name=Lamp')];
        let items = [{ model: 'furniture:lamp', icon: 'lamp' }];
        const packs = new JavaResourcePacks({
            bedrock: async () => stack,
            items: () => items,
            target,
            cacheDirectory: directory,
            log: { info: () => {}, debug: () => {} }
        });

        const first = await packs.current();
        expect(first.map(({ slot }) => slot)).toEqual(['addon:furniture', 'content']);
        items = [...items, { model: 'furniture:chair', icon: 'chair' }];
        const second = await packs.current();
        expect(packs.conversions).toBe(3);
        expect(second[0]?.key).toBe(first[0]?.key);
        expect(second[1]?.key).not.toBe(first[1]?.key);
    });

    it('builds again after a build failed, rather than handing out the failure', async () => {
        const parent = cache();
        // A file where the cache folder should be, so the first build's write fails.
        const directory = path.join(parent, 'java-packs');
        await writeFile(directory, 'in the way');
        const stack = [served('furniture', 'a=1')];
        const packs = store(directory, () => stack);

        await expect(packs.current()).rejects.toThrow();
        await rm(directory);
        const [pack] = await packs.current();

        expect(pack?.sha1).toMatch(/^[0-9a-f]{40}$/);
        expect(packs.conversions).toBe(1);
    });

    it('offers no pack when no addon has a resource pack, and deletes the cache files no run gave', async () => {
        const directory = cache();
        await writeFile(path.join(directory, 'stale.zip'), 'old');
        expect(await store(directory, () => []).current()).toEqual([]);
        expect(await readdir(directory)).toEqual([]);
    });

    it('keys a conversion by its packs in order, the target and what else it holds', () => {
        const a = served('a', 'x=1');
        const b = served('b', 'y=1');
        expect(javaPackKey(target, [a, b])).not.toBe(javaPackKey(target, [b, a]));
        expect(javaPackKey(target, [a])).not.toBe(javaPackKey({ ...target, format: [98, 0] }, [a]));
        expect(javaPackKey(target, [a], ['Furniture', null])).not.toBe(javaPackKey(target, [a]));
    });
});
