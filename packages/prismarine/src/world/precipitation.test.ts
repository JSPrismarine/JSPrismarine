import { describe, expect, it } from 'vitest';

import type { ContentBlock, ContentPosition } from '../content/world/adapter';
import type { BiomeWeather, PrecipitationWorld } from './precipitation';
import { PRECIPITATION_ODDS, canFreeze, tickChunkPrecipitation, tickPrecipitation } from './precipitation';

/** A snowy plains, which is cold enough to snow at every height here. */
const SNOWY: BiomeWeather = { climate: { baseTemperature: 0, temperatureModifier: 'none' }, hasPrecipitation: true };
/** A plains, where it rains. */
const PLAINS: BiomeWeather = { climate: { baseTemperature: 0.8, temperatureModifier: 'none' }, hasPrecipitation: true };
/** A desert's cold cousin: cold, but dry. */
const DRY: BiomeWeather = { climate: { baseTemperature: 0, temperatureModifier: 'none' }, hasPrecipitation: false };

const AIR: ContentBlock = { identifier: 'minecraft:air', states: {} };
const STONE: ContentBlock = { identifier: 'minecraft:stone', states: {} };
const WATER: ContentBlock = { identifier: 'minecraft:water', states: { liquid_depth: 0 } };

const key = ({ x, y, z }: ContentPosition) => `${x},${y},${z}`;

/**
 * A column world: the blocks set, air elsewhere, one biome everywhere, and a random whose integer
 * and float draws answer what the test gives them.
 */
const world = ({
    weather = SNOWY,
    raining = true,
    maxSnow = 1,
    floats = [0],
    ints = [0]
}: { weather?: BiomeWeather; raining?: boolean; maxSnow?: number; floats?: number[]; ints?: number[] } = {}) => {
    const blocks = new Map<string, ContentBlock>();
    const draws = { floats: 0, ints: 0 };
    const looks: ContentPosition[] = [];
    const at: PrecipitationWorld = {
        random: {
            nextFloat: () => floats[draws.floats++ % floats.length] ?? 0,
            nextInt: () => ints[draws.ints++ % ints.length] ?? 0
        },
        raining: () => raining,
        seaLevel: 63,
        minY: -64,
        maxY: 320,
        motionBlockingY: (x, z) => {
            looks.push({ x, y: 0, z });
            for (let y = 100; y >= -64; y--) {
                const block = blocks.get(key({ x, y, z }));
                if (block !== undefined && block.identifier !== 'minecraft:snow_layer') return y + 1;
            }
            return -64;
        },
        weatherAt: () => weather,
        blockAt: (position) => blocks.get(key(position)) ?? AIR,
        liquidAt: () => undefined,
        blockLight: () => 0,
        snowSurvives: ({ x, y, z }) => blocks.get(key({ x, y: y - 1, z }))?.identifier === 'minecraft:stone',
        maxSnowAccumulation: () => maxSnow,
        setBlock: (position, block) => {
            blocks.set(key(position), block);
        }
    };
    return { at, blocks, draws, looks };
};

describe('tickPrecipitation', () => {
    it("freezes a lake's edge in a cold biome, under a clear sky too, but not water with water on all four sides", () => {
        const lake = world({ raining: false });
        for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) lake.blocks.set(key({ x, y: 62, z }), WATER);

        tickPrecipitation(lake.at, 0, 0);
        tickPrecipitation(lake.at, 1, 1);

        expect(lake.blocks.get('0,62,0')?.identifier).toBe('minecraft:ice');
        expect(lake.blocks.get('1,62,1')?.identifier).toBe('minecraft:water');
    });

    it('leaves water in a warm biome', () => {
        const warm = world({ weather: PLAINS });
        warm.blocks.set('0,62,0', WATER);

        tickPrecipitation(warm.at, 0, 0);

        expect(warm.blocks.get('0,62,0')?.identifier).toBe('minecraft:water');
    });

    it('settles a snow layer while it snows, and grows it only to the game rule height', () => {
        const field = world({ maxSnow: 2 });
        field.blocks.set('0,63,0', STONE);

        tickPrecipitation(field.at, 0, 0);
        expect(field.blocks.get('0,64,0')).toMatchObject({ identifier: 'minecraft:snow_layer', states: { height: 0 } });

        tickPrecipitation(field.at, 0, 0);
        tickPrecipitation(field.at, 0, 0);
        expect(field.blocks.get('0,64,0')?.states['height']).toBe(1);
    });

    it('settles no snow without weather, with the game rule at 0, or where the biome is dry', () => {
        for (const options of [{ raining: false }, { maxSnow: 0 }, { weather: DRY }]) {
            const field = world(options);
            field.blocks.set('0,63,0', STONE);

            tickPrecipitation(field.at, 0, 0);

            expect(field.blocks.get('0,64,0')).toBeUndefined();
        }
    });

    it('fills an empty cauldron with water in the rain on a lucky draw', () => {
        const yard = world({ weather: PLAINS, floats: [0.01] });
        yard.blocks.set('0,64,0', {
            identifier: 'minecraft:cauldron',
            states: { fill_level: 0, cauldron_liquid: 'water' }
        });

        tickPrecipitation(yard.at, 0, 0);

        expect(yard.blocks.get('0,64,0')?.states).toEqual({ fill_level: 2, cauldron_liquid: 'water' });
    });
});

describe('tickChunkPrecipitation', () => {
    it('acts once for each roll that comes up, drawing a column for it alone', () => {
        // Of three rolls, the second comes up.
        const chunk = world({ ints: [1, 0, PRECIPITATION_ODDS - 1] });
        const drawn: ContentPosition[] = [];

        tickChunkPrecipitation(
            chunk.at,
            2,
            3,
            3,
            (x, y, z) => {
                const position = { x: x + 5, y, z: z + 7 };
                drawn.push(position);
                return position;
            },
            true
        );

        expect(chunk.draws.ints).toBe(3);
        expect(drawn).toEqual([{ x: 37, y: 0, z: 55 }]);
        expect(chunk.looks).toEqual(drawn);
    });

    it('draws a column it does not look at where nothing can freeze and nothing falls', () => {
        for (const [freezes, raining, looks] of [
            [false, false, 0],
            [false, true, 2],
            [true, false, 2]
        ] as const) {
            const chunk = world({ raining });
            let drawn = 0;

            tickChunkPrecipitation(chunk.at, 0, 0, 2, (x, y, z) => ({ x: x + drawn++, y, z }), freezes);

            expect(drawn).toBe(2);
            expect(chunk.looks).toHaveLength(looks);
        }
    });
});

describe('canFreeze', () => {
    it('is true of a chunk with one biome that gets cold enough, rain or no rain', () => {
        const [PLAINS_ID, DESERT_ID, SNOWY_ID, UNKNOWN_ID] = [1, 2, 12, 60_000];
        const biome = (temperature: number, has_precipitation: boolean) => ({
            data: { temperature, has_precipitation }
        });
        const worldgen = new Map([
            ['biome/minecraft:plains', biome(0.8, true)],
            ['biome/minecraft:desert', biome(2, false)],
            ['biome/minecraft:snowy_plains', biome(0, false)]
        ]);
        const freezesIn = (...ids: number[]) => canFreeze(worldgen, { distinctIds: () => ids }, 320, 63);

        expect(freezesIn(PLAINS_ID, DESERT_ID)).toBe(false);
        expect(freezesIn(PLAINS_ID, SNOWY_ID)).toBe(true);
        expect(freezesIn(UNKNOWN_ID)).toBe(false);
    });
});
