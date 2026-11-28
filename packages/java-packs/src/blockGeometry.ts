/**
 * Bedrock block geometry as Java block model elements.
 *
 * Bedrock's model space mirrors x: a cube's `origin` is its corner at the lowest coordinates with
 * x counted the other way, and its rotations turn the other way about x and y, as Blockbench reads
 * them. Each cube becomes one element in Java's model space, 0 to 16 on every axis from the
 * block's corner, with the rotations of the cube, of every bone above it and of the state's
 * `minecraft:transformation` composed into the one rotation an element has. Java rotates an
 * element by `Rz·Ry·Rx` about its origin, with no limit on the angles, so the composition is
 * exact. A cube past the -16 to 32 a Java model holds is left out, as is a face whose UV the
 * converter cannot read; a face that gives its UV corner without a size spans the face's own size,
 * as Bedrock maps it.
 */
import { isRecord } from './isRecord';

/** A three-component vector. */
type Vec3 = readonly [number, number, number];

/** A rotation as a row-major 3x3 matrix. */
type Mat3 = readonly [Vec3, Vec3, Vec3];

/** One face of a Java element. */
export interface JavaElementFace {
    /** Its UV rectangle, 0 to 16 across the texture, from the first corner to the second. */
    readonly uv: readonly [number, number, number, number];
    /** The texture variable it draws, `#` and the material instance's name. */
    readonly texture: string;
    /** Its UV rotation, in steps of 90 degrees. */
    readonly rotation?: number;
}

/** A Java model element. */
export interface JavaElement {
    readonly from: Vec3;
    readonly to: Vec3;
    readonly rotation?: { readonly origin: Vec3; readonly x: number; readonly y: number; readonly z: number };
    readonly faces: Readonly<Partial<Record<GeometryFace, JavaElementFace>>>;
}

/** The faces of a cube, as both editions name them. */
const FACES = ['north', 'east', 'south', 'west', 'up', 'down'] as const;

/** One of {@link FACES}. */
export type GeometryFace = (typeof FACES)[number];

/** A geometry's bone, as its file holds it. */
interface Bone {
    readonly name: string;
    readonly parent: string | undefined;
    readonly pivot: Vec3;
    readonly rotation: Vec3;
    readonly mirror: boolean;
    readonly inflate: number | undefined;
    readonly cubes: readonly unknown[];
}

/** A block geometry: its texture size and its bones. */
export interface BlockGeometry {
    readonly textureWidth: number;
    readonly textureHeight: number;
    readonly bones: readonly Bone[];
}

/** A vector of three numbers, or the fallback. */
const vec3Of = (value: unknown, fallback: Vec3 = [0, 0, 0]): Vec3 =>
    Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n))
        ? [value[0], value[1], value[2]]
        : fallback;

/** A positive number, or the fallback. */
const sizeOf = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

/** A geometry's bones, as one entry of a geometry file lists them. */
const bonesOf = (bones: unknown): Bone[] =>
    (Array.isArray(bones) ? bones : []).filter(isRecord).map((bone, index) => ({
        name: typeof bone.name === 'string' ? bone.name : `#${index}`,
        parent: typeof bone.parent === 'string' ? bone.parent : undefined,
        pivot: vec3Of(bone.pivot),
        rotation: vec3Of(bone.rotation),
        mirror: bone.mirror === true,
        inflate: typeof bone.inflate === 'number' ? bone.inflate : undefined,
        cubes: Array.isArray(bone.cubes) ? bone.cubes : []
    }));

/**
 * The geometries one geometry file defines, by identifier: the `minecraft:geometry` list of
 * format 1.12 and later, and the `geometry.<name>` keys of the older format, whose identifier can
 * carry `:<parent>` after it.
 * @param file - The file, parsed.
 */
export const blockGeometriesIn = (file: unknown): Map<string, BlockGeometry> => {
    const geometries = new Map<string, BlockGeometry>();
    if (!isRecord(file)) return geometries;
    const list = file['minecraft:geometry'];
    if (Array.isArray(list)) {
        for (const entry of list) {
            if (!isRecord(entry) || !isRecord(entry.description)) continue;
            const { identifier, texture_width, texture_height } = entry.description;
            if (typeof identifier !== 'string') continue;
            geometries.set(identifier, {
                textureWidth: sizeOf(texture_width, 16),
                textureHeight: sizeOf(texture_height, 16),
                bones: bonesOf(entry.bones)
            });
        }
    }
    for (const [key, entry] of Object.entries(file)) {
        if (!key.startsWith('geometry.') || !isRecord(entry)) continue;
        geometries.set(key.split(':')[0]!, {
            textureWidth: sizeOf(entry.texturewidth, 16),
            textureHeight: sizeOf(entry.textureheight, 16),
            bones: bonesOf(entry.bones)
        });
    }
    return geometries;
};

const IDENTITY: Mat3 = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

const multiply = (a: Mat3, b: Mat3): Mat3 => {
    const row = (i: 0 | 1 | 2): Vec3 => [
        a[i][0] * b[0][0] + a[i][1] * b[1][0] + a[i][2] * b[2][0],
        a[i][0] * b[0][1] + a[i][1] * b[1][1] + a[i][2] * b[2][1],
        a[i][0] * b[0][2] + a[i][1] * b[1][2] + a[i][2] * b[2][2]
    ];
    return [row(0), row(1), row(2)];
};

const apply = (m: Mat3, v: Vec3): Vec3 => [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]
];

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const DEGREES = Math.PI / 180;

/**
 * The rotation Java's Euler angles name, in degrees: about x, then y, then z. The 26.3 client
 * builds a model element's Euler rotation with JOML's `rotationZYX`, which is `Rz·Ry·Rx`, and
 * turns each vertex about the rotation's origin.
 */
export const eulerMatrix = ([x, y, z]: Vec3): Mat3 => {
    const [cx, sx] = [Math.cos(x * DEGREES), Math.sin(x * DEGREES)];
    const [cy, sy] = [Math.cos(y * DEGREES), Math.sin(y * DEGREES)];
    const [cz, sz] = [Math.cos(z * DEGREES), Math.sin(z * DEGREES)];
    const rx: Mat3 = [
        [1, 0, 0],
        [0, cx, -sx],
        [0, sx, cx]
    ];
    const ry: Mat3 = [
        [cy, 0, sy],
        [0, 1, 0],
        [-sy, 0, cy]
    ];
    const rz: Mat3 = [
        [cz, -sz, 0],
        [sz, cz, 0],
        [0, 0, 1]
    ];
    return multiply(rz, multiply(ry, rx));
};

/** A number rounded to what a model file needs, with -0 as 0. */
const tidy = (n: number): number => Math.round(n * 1e4) / 1e4 + 0;

/** The Euler angles of a rotation, in degrees, as {@link eulerMatrix} reads them. */
export const eulerAngles = (m: Mat3): Vec3 => {
    const y = Math.asin(Math.max(-1, Math.min(1, -m[2][0])));
    if (Math.abs(Math.cos(y)) > 1e-6) {
        return [
            tidy(Math.atan2(m[2][1], m[2][2]) / DEGREES),
            tidy(y / DEGREES),
            tidy(Math.atan2(m[1][0], m[0][0]) / DEGREES)
        ];
    }
    // At a right angle about y, x and z turn about the same axis; z takes none of it.
    return [tidy(Math.atan2(-m[1][2], m[1][1]) / DEGREES), tidy(y / DEGREES), 0];
};

/** A rotation about a point, as Bedrock's model space turns it, in Java's model space. */
interface Turn {
    readonly matrix: Mat3;
    readonly pivot: Vec3;
}

/** A Bedrock pivot and rotation in Java's model space: x mirrored, and the block's corner as origin. */
const turnOf = (pivot: Vec3, rotation: Vec3): Turn => ({
    matrix: eulerMatrix([-rotation[0], -rotation[1], rotation[2]]),
    pivot: [8 - pivot[0], pivot[1], pivot[2] + 8]
});

/** An affine map: a rotation, then a translation. */
interface Affine {
    readonly matrix: Mat3;
    readonly offset: Vec3;
}

/** `outer` after `inner`. */
const compose = (outer: Affine, inner: Affine): Affine => ({
    matrix: multiply(outer.matrix, inner.matrix),
    offset: add(apply(outer.matrix, inner.offset), outer.offset)
});

/** A turn as an affine map: `R(p - pivot) + pivot`. */
const affineOf = ({ matrix, pivot }: Turn): Affine => ({ matrix, offset: sub(pivot, apply(matrix, pivot)) });

/** A face's UV rectangle in texture pixels, from the first corner to the second. */
type PixelUv = readonly [number, number, number, number];

/**
 * A box-UV cube's faces, as Bedrock lays them out from the cube's corner on the texture, by the
 * cube's size: a mirrored cube's faces flip across and swap east for west.
 */
const boxUvs = (offset: readonly [number, number], [w, h, d]: Vec3, mirror: boolean): Record<GeometryFace, PixelUv> => {
    const region = (u: number, v: number, du: number, dv: number): PixelUv => {
        const [u0, v0] = [offset[0] + u, offset[1] + v];
        return mirror ? [u0 + du, v0, u0, v0 + dv] : [u0, v0, u0 + du, v0 + dv];
    };
    const east = region(0, d, d, h);
    const west = region(d + w, d, d, h);
    return {
        east: mirror ? west : east,
        west: mirror ? east : west,
        up: region(d + w, d, -w, -d),
        down: region(d + 2 * w, 0, -w, d),
        south: region(2 * d + w, d, w, h),
        north: region(d, d, w, h)
    };
};

/** A face's own size on a cube of `size`: across and down the face as the texture maps it. */
const faceSizeOf = (face: GeometryFace, [w, h, d]: Vec3): readonly [number, number] =>
    face === 'up' || face === 'down' ? [w, d] : face === 'east' || face === 'west' ? [d, h] : [w, h];

/** What a converted geometry holds, and what of the Bedrock one it could not. */
export interface ConvertedGeometry {
    readonly elements: JavaElement[];
    /** The material instance names its faces draw, which the model's textures name. */
    readonly materials: ReadonlySet<string>;
    /** How many cubes reach past what a Java model may hold, which were left out. */
    readonly outside: number;
    /** How many faces give no UV corner the converter reads, which were left out. */
    readonly unmapped: number;
}

/** The coordinates a Java element may reach. */
const JAVA_MIN = -16;
const JAVA_MAX = 32;

/**
 * The texture variable a material instance draws as: its name with every character but a letter
 * or a digit spelled as its code point, and a prefix, so two names never meet and none is
 * `particle`.
 */
export const textureVariableOf = (material: string): string =>
    `m_${material.replace(/[^a-zA-Z0-9]/g, (char) => `_${char.codePointAt(0)!.toString(16)}_`)}`;

/**
 * A geometry's cubes as Java elements.
 * @param geometry - The geometry.
 * @param options - The state's bones to leave out, as its `bone_visibility` hides them, and the
 *   rotation its `minecraft:transformation` turns it by, in degrees about its pivot, offset from
 *   the block's center in blocks.
 */
export const javaElementsOf = (
    geometry: BlockGeometry,
    options: {
        readonly hiddenBones?: ReadonlySet<string>;
        readonly rotation?: Vec3;
        readonly rotationPivot?: Vec3;
    } = {}
): ConvertedGeometry => {
    const bones = new Map(geometry.bones.map((bone) => [bone.name, bone]));
    const scaleU = 16 / geometry.textureWidth;
    const scaleV = 16 / geometry.textureHeight;
    // The transformation turns the block about its center, in world space, which Java's model
    // space shares.
    const pivot = options.rotationPivot ?? [0, 0, 0];
    const block: Affine = affineOf({
        matrix: eulerMatrix(options.rotation ?? [0, 0, 0]),
        pivot: [8 + pivot[0] * 16, 8 + pivot[1] * 16, 8 + pivot[2] * 16]
    });
    /** A bone and every bone above it, nearest first, or undefined when one of them is hidden. */
    const chainOf = (bone: Bone): Bone[] | undefined => {
        const chain: Bone[] = [];
        const seen = new Set<string>();
        let at: Bone | undefined = bone;
        // A bone a broken file makes its own ancestor ends the chain where it repeats.
        while (at !== undefined && !seen.has(at.name)) {
            if (options.hiddenBones?.has(at.name) === true) return undefined;
            seen.add(at.name);
            chain.push(at);
            at = at.parent === undefined ? undefined : bones.get(at.parent);
        }
        return chain;
    };
    const elements: JavaElement[] = [];
    const materials = new Set<string>();
    let outside = 0;
    let unmapped = 0;
    for (const bone of geometry.bones) {
        const chain = chainOf(bone);
        if (chain === undefined) continue;
        // The bones, the nearest first, then the block's own turn outermost.
        let bonesTurn: Affine = { matrix: IDENTITY, offset: [0, 0, 0] };
        for (const at of chain) bonesTurn = compose(affineOf(turnOf(at.pivot, at.rotation)), bonesTurn);
        const outer = compose(block, bonesTurn);
        for (const cube of bone.cubes) {
            if (!isRecord(cube)) continue;
            const origin = vec3Of(cube.origin);
            const size = vec3Of(cube.size);
            const inflate = typeof cube.inflate === 'number' ? cube.inflate : (bone.inflate ?? 0);
            const mirror = typeof cube.mirror === 'boolean' ? cube.mirror : bone.mirror;
            // The box in Java's model space, x mirrored, grown by its inflate on every side.
            const from: Vec3 = [8 - origin[0] - size[0] - inflate, origin[1] - inflate, origin[2] + 8 - inflate];
            const to: Vec3 = [
                8 - origin[0] + inflate,
                origin[1] + size[1] + inflate,
                origin[2] + size[2] + 8 + inflate
            ];
            // A cube turns about its pivot, or about its own center when it names none.
            const center0: Vec3 = [origin[0] + size[0] / 2, origin[1] + size[1] / 2, origin[2] + size[2] / 2];
            const turn = Array.isArray(cube.rotation)
                ? compose(outer, affineOf(turnOf(vec3Of(cube.pivot, center0), vec3Of(cube.rotation))))
                : outer;
            // The element turns about its own center: the box moves so its center lands where the
            // turn takes the cube's center.
            const center: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
            const moved = sub(add(apply(turn.matrix, center), turn.offset), center);
            const elementFrom = add(from, moved);
            const elementTo = add(to, moved);
            if ([...elementFrom, ...elementTo].some((n) => n < JAVA_MIN || n > JAVA_MAX)) {
                outside++;
                continue;
            }
            const angles = eulerAngles(turn.matrix);
            const faces: Partial<Record<GeometryFace, JavaElementFace>> = {};
            const uv = cube.uv;
            const [u, v] = Array.isArray(uv) ? uv : [];
            const boxFaces = typeof u === 'number' && typeof v === 'number' ? boxUvs([u, v], size, mirror) : undefined;
            for (const face of FACES) {
                const entry = isRecord(uv) ? uv[face] : undefined;
                let pixels: PixelUv | undefined = boxFaces?.[face];
                let material: string = face;
                let rotation = 0;
                if (boxFaces === undefined) {
                    if (!isRecord(entry)) continue;
                    if (typeof entry.material_instance === 'string') material = entry.material_instance;
                    if (typeof entry.uv_rotation === 'number') rotation = ((entry.uv_rotation % 360) + 360) % 360;
                    const at = Array.isArray(entry.uv) ? entry.uv : undefined;
                    if (at === undefined || typeof at[0] !== 'number' || typeof at[1] !== 'number') {
                        unmapped++;
                        continue;
                    }
                    // Without a size, the face spans its own size on the texture.
                    const span = Array.isArray(entry.uv_size) ? entry.uv_size : faceSizeOf(face, size);
                    const [u, v, du, dv] = [at[0], at[1], Number(span[0]) || 0, Number(span[1]) || 0];
                    // Bedrock reads an up or a down face from its far corner.
                    pixels = face === 'up' || face === 'down' ? [u + du, v + dv, u, v] : [u, v, u + du, v + dv];
                }
                if (pixels === undefined) continue;
                materials.add(material);
                faces[face] = {
                    uv: [
                        tidy(pixels[0] * scaleU),
                        tidy(pixels[1] * scaleV),
                        tidy(pixels[2] * scaleU),
                        tidy(pixels[3] * scaleV)
                    ],
                    texture: `#${textureVariableOf(material)}`,
                    ...(rotation === 0 ? {} : { rotation })
                };
            }
            if (Object.keys(faces).length === 0) continue;
            const turned = angles.some((angle) => angle !== 0);
            elements.push({
                from: [tidy(elementFrom[0]), tidy(elementFrom[1]), tidy(elementFrom[2])],
                to: [tidy(elementTo[0]), tidy(elementTo[1]), tidy(elementTo[2])],
                ...(turned
                    ? {
                          rotation: {
                              origin: [
                                  tidy(center[0] + moved[0]),
                                  tidy(center[1] + moved[1]),
                                  tidy(center[2] + moved[2])
                              ],
                              x: angles[0],
                              y: angles[1],
                              z: angles[2]
                          }
                      }
                    : {}),
                faces
            });
        }
    }
    return { elements, materials, outside, unmapped };
};
