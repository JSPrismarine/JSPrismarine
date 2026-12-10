import { describe, expect, it } from 'vitest';

import { ADDON_SOURCE_ENTRIES } from '../packages/addon-tools/src/compile.ts';

import { BUILD_ONLY, headerVersion, packedAddon, raisePatchVersion } from './check-addon-versions.mts';

describe('packedAddon', () => {
    it("leaves out the addon tools' source entries except src, which compiles into the pack", () => {
        expect([...BUILD_ONLY].sort()).toEqual(ADDON_SOURCE_ENTRIES.filter((entry) => entry !== 'src').sort());
    });

    it('names the addon of a file its pack or listing reads, sources included', () => {
        expect(packedAddon('addons/tps-bar/README.md')).toBe('tps-bar');
        expect(packedAddon('addons/tps-bar/src/bar.ts')).toBe('tps-bar');
        expect(packedAddon('addons/tps-bar/media/bar.png')).toBe('tps-bar');
    });

    it('leaves out the files that only build the scripts, and paths outside an addon', () => {
        expect(packedAddon('addons/tps-bar/package.json')).toBeUndefined();
        expect(packedAddon('addons/tps-bar/tsconfig.json')).toBeUndefined();
        expect(packedAddon('addons/tps-bar/turbo.json')).toBeUndefined();
        expect(packedAddon('addons/listings.json')).toBeUndefined();
        expect(packedAddon('packages/prismarine/README.md')).toBeUndefined();
    });
});

describe('headerVersion', () => {
    it('reads the header version, not a module or dependency version', () => {
        const manifest = JSON.stringify({
            header: { version: [1, 0, 4] },
            modules: [{ version: [1, 0, 3] }],
            dependencies: [{ module_name: '@minecraft/server', version: '2.1.0' }]
        });
        expect(headerVersion(manifest)).toBe('1.0.4');
    });

    it('reads a manifest without a header version as none', () => {
        expect(headerVersion('{}')).toBeUndefined();
        expect(headerVersion('not json')).toBeUndefined();
    });
});

describe('raisePatchVersion', () => {
    it('raises the header and matching module versions and keeps the layout', () => {
        const manifest =
            '{\n    "header": { "version": [1, 2, 9] },\n    "modules": [{ "version": [1, 2, 9] }],\n' +
            '    "dependencies": [{ "uuid": "x", "version": [1, 0, 0] }, { "module_name": "m", "version": "1.2.9" }]\n}\n';
        expect(raisePatchVersion(manifest)).toBe(manifest.replaceAll('[1, 2, 9]', '[1, 2, 10]'));
    });

    it('leaves a manifest without an array header version unraised', () => {
        expect(raisePatchVersion('{"header": {"version": "1.0.0"}}')).toBeUndefined();
        expect(raisePatchVersion('{}')).toBeUndefined();
    });
});
