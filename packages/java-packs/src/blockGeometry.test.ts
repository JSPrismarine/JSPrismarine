import { describe, expect, it } from 'vitest';

import type { BlockGeometry } from './blockGeometry';
import { blockGeometriesIn, eulerAngles, eulerMatrix, javaElementsOf } from './blockGeometry';

/** A geometry file of the current format, of one geometry with the given bones. */
const geometryFile = (bones: object[], size = 16) => ({
    format_version: '1.21.0',
    'minecraft:geometry': [
        { description: { identifier: 'geometry.test', texture_width: size, texture_height: size }, bones }
    ]
});

/** The one geometry a file of {@link geometryFile} defines. */
const geometryOf = (bones: object[], size = 16): BlockGeometry =>
    blockGeometriesIn(geometryFile(bones, size)).get('geometry.test')!;

/** A per-face UV entry. */
const face = (uv: [number, number], uv_size: [number, number], material_instance?: string) => ({
    uv,
    uv_size,
    ...(material_instance === undefined ? {} : { material_instance })
});

describe('blockGeometriesIn', () => {
    it('reads the current format and the older one, whose key names the geometry', () => {
        const legacy = { format_version: '1.10.0', 'geometry.old:geometry.base': { texturewidth: 32, bones: [] } };
        expect(blockGeometriesIn(geometryFile([])).get('geometry.test')).toMatchObject({ textureWidth: 16 });
        expect(blockGeometriesIn(legacy).get('geometry.old')).toMatchObject({ textureWidth: 32, textureHeight: 16 });
    });
});

describe('eulerMatrix and eulerAngles', () => {
    it('read back the angles they build, as Java turns about x, then y, then z', () => {
        for (const angles of [
            [10, 20, 30],
            [-45, 60, 5],
            [0, -90, 0],
            [90, 0, 0]
        ] as const) {
            expect(eulerAngles(eulerMatrix(angles))).toEqual(angles);
        }
    });
});

describe('javaElementsOf', () => {
    it('places a cube from the block corner with x mirrored, and reads an up face from its far corner', () => {
        const { elements, materials } = javaElementsOf(
            geometryOf([
                {
                    name: 'frame',
                    cubes: [
                        {
                            origin: [-8, 0, -1.5],
                            size: [16, 1, 3],
                            uv: { north: face([0, 0], [16, 1], 'frame'), up: face([0, 4], [16, 3], 'frame') }
                        },
                        { origin: [-8, 0, -8], size: [2, 16, 16], uv: { east: face([0, 0], [16, 16]) } }
                    ]
                }
            ])
        );
        expect(elements).toEqual([
            {
                from: [0, 0, 6.5],
                to: [16, 1, 9.5],
                faces: {
                    north: { uv: [0, 0, 16, 1], texture: '#m_frame' },
                    up: { uv: [16, 7, 0, 4], texture: '#m_frame' }
                }
            },
            // Bedrock's lowest x is Java's east side.
            { from: [14, 0, 0], to: [16, 16, 16], faces: { east: { uv: [0, 0, 16, 16], texture: '#m_east' } } }
        ]);
        expect([...materials]).toEqual(['frame', 'east']);
    });

    it('lays a box UV out on the texture as Bedrock does, scaled to the texture size', () => {
        const [element] = javaElementsOf(
            geometryOf([{ name: 'box', cubes: [{ origin: [-2, 0, -1.5], size: [4, 2, 3], uv: [0, 0] }] }], 32)
        ).elements;
        expect(element?.faces).toEqual({
            north: { uv: [1.5, 1.5, 3.5, 2.5], texture: '#m_north' },
            east: { uv: [0, 1.5, 1.5, 2.5], texture: '#m_east' },
            south: { uv: [5, 1.5, 7, 2.5], texture: '#m_south' },
            west: { uv: [3.5, 1.5, 5, 2.5], texture: '#m_west' },
            up: { uv: [3.5, 1.5, 1.5, 0], texture: '#m_up' },
            down: { uv: [5.5, 0, 3.5, 1.5], texture: '#m_down' }
        });
    });

    it("turns a bone's cubes about its pivot, the other way about y, as one element rotation", () => {
        // A slab along the north side, on a bone turned a quarter about y: it ends on the east side.
        const [element] = javaElementsOf(
            geometryOf([
                {
                    name: 'door',
                    pivot: [0, 0, 0],
                    rotation: [0, 90, 0],
                    cubes: [{ origin: [-8, 0, -8], size: [16, 16, 2], uv: { north: face([0, 0], [16, 16]) } }]
                }
            ])
        ).elements;
        expect(element).toMatchObject({
            from: [7, 0, 7],
            to: [23, 16, 9],
            rotation: { origin: [15, 8, 8], x: 0, y: -90, z: 0 }
        });
    });

    it('turns the whole block by its transformation, counterclockwise from above about its center', () => {
        // The same slab, turned a quarter by the state: it ends on the west side.
        const [element] = javaElementsOf(
            geometryOf([
                {
                    name: 'slab',
                    cubes: [{ origin: [-8, 0, -8], size: [16, 16, 2], uv: { north: face([0, 0], [16, 16]) } }]
                }
            ]),
            { rotation: [0, 90, 0] }
        ).elements;
        expect(element).toMatchObject({ from: [-7, 0, 7], to: [9, 16, 9], rotation: { origin: [1, 8, 8], y: 90 } });
    });

    it('turns a cube about its own center when it names no pivot', () => {
        const [element] = javaElementsOf(
            geometryOf([
                {
                    name: 'post',
                    cubes: [
                        {
                            origin: [-8, 0, -8],
                            size: [4, 2, 2],
                            rotation: [0, 90, 0],
                            uv: { north: face([0, 0], [4, 2]) }
                        }
                    ]
                }
            ])
        ).elements;
        expect(element).toMatchObject({ from: [12, 0, 0], to: [16, 2, 2], rotation: { origin: [14, 1, 1], y: -90 } });
    });

    it("spans a face's own size on the texture when it gives only its UV corner", () => {
        const [element] = javaElementsOf(
            geometryOf([
                { name: 'box', cubes: [{ origin: [-2, 0, -1], size: [4, 2, 3], uv: { east: { uv: [1, 1] } } }] }
            ])
        ).elements;
        expect(element?.faces.east?.uv).toEqual([1, 1, 4, 3]);
    });

    it('gives material names that differ only in punctuation their own texture variables', () => {
        const { elements } = javaElementsOf(
            geometryOf([
                {
                    name: 'trim',
                    cubes: [
                        {
                            origin: [-8, 0, -8],
                            size: [16, 1, 16],
                            uv: { north: face([0, 0], [16, 1], 'trim-dark'), south: face([0, 0], [16, 1], 'trim_dark') }
                        }
                    ]
                }
            ])
        );
        const [north, south] = [elements[0]?.faces.north?.texture, elements[0]?.faces.south?.texture];
        expect(north).not.toBe(south);
        expect([north, south]).not.toContain('#particle');
    });

    it('leaves out the bones a state hides with their children, cubes past what Java holds, and auto UV faces', () => {
        const converted = javaElementsOf(
            geometryOf([
                {
                    name: 'body',
                    cubes: [{ origin: [-8, 0, -8], size: [16, 16, 16], uv: { north: { uv_size: [1, 1] } } }]
                },
                { name: 'lid', cubes: [{ origin: [-8, 16, -8], size: [16, 2, 16], uv: [0, 0] }] },
                { name: 'knob', parent: 'lid', cubes: [{ origin: [-1, 18, -1], size: [2, 2, 2], uv: [0, 0] }] },
                { name: 'tower', cubes: [{ origin: [-1, 0, -1], size: [2, 40, 2], uv: [0, 0] }] }
            ]),
            { hiddenBones: new Set(['lid']) }
        );
        expect(converted).toMatchObject({ elements: [], outside: 1, unmapped: 1 });
    });
});
