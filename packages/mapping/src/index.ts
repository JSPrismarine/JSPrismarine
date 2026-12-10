export {
    BEDROCK_TARGET_STATE_COUNT,
    MAPPING_VERSIONS,
    bedrockBlockStateToJava,
    bedrockBlockToJava,
    javaBlockStateToBedrock,
    type BedrockBlockState,
    type BlockMappingResult,
    type JavaBlockState,
    type JavaMappingResult
} from './blockMapping';
export { javaBlockFluidKindOf, type JavaBlockFluidKind } from './blockFluid';
export {
    bedrockBannerType,
    bedrockBlockEntityDyeIndexOf,
    bedrockDyeIndexOf,
    bedrockSignTextColorOf,
    isOminousBannerPattern,
    javaDyeColorAt,
    javaDyeColorIndexOf,
    bedrockBannerPatternToJava,
    javaBannerPatternToBedrock,
    javaBannerPatternsWithBedrockCodes,
    javaBlockOfBedrockDyeIndex,
    javaSignTextColorOf,
    type BannerLayer
} from './blockEntityContent';
export { bedrockBlockStates, javaBlockStates, type BlockStateValue } from './blockStates';
export {
    BEDROCK_ONLY_BLOCKS,
    BLOCK_PROPERTY_CONFLICTS,
    BLOCK_PROPERTY_VERSIONS,
    bedrockBlockPropertiesOf,
    bedrockBlockStateOverridesOf,
    blockPropertiesOfRelease,
    type BedrockBlockProperties,
    type ReleaseBlockProperties
} from './blockProperties';
export {
    BLOCK_SUPPORT_JAVA_VERSION,
    bedrockBlockSupportOf,
    type BedrockBlockSupport,
    type BlockSupportFace,
    type SupportType
} from './blockSupport';
export { bedrockDimensionOverlay, javaDimensionTypeOf, type BedrockDimensionOverlay } from './dimensionMapping';
export { javaEntityTypeToBedrock, type EntityMappingResult } from './entityMapping';
export { javaItemToBedrock, type BedrockItem, type ItemMappingResult } from './itemMapping';
export {
    createPackIdentifierResolver,
    type PackIdentifierResolution,
    type PackIdentifierResolver
} from './packIdentifierResolver';
export { SERVER_SIDE_REGISTRIES, type ServerSideRegistry, type ServerSideRegistryId } from './packRegistries';
export {
    BEDROCK_BIOME_LOSSES,
    BLOCK_ENTITY_CONTENT_LOSSES,
    BLOCK_LOSSES,
    BLOCK_MERGES,
    BLOCK_STATE_LOSSES,
    DROPPED_BLOCK_PROPERTIES,
    ENTITY_LOSSES,
    ENTITY_MERGES,
    ITEM_LOSSES,
    ITEM_MERGES,
    PARTIAL_BLOCK_PROPERTY_COLLAPSES,
    REGISTRY_LOSSES,
    UNTRANSLATED_REGISTRIES,
    type BedrockBiomeLoss,
    type BlockEntityContentLoss,
    type BlockEntityContentLossKind,
    type BlockLoss,
    type BlockMerge,
    type BlockPropertyRecovery,
    type BlockStateLoss,
    type DroppedBlockProperty,
    type EntityLoss,
    type EntityLossKind,
    type EntityMerge,
    type ItemLoss,
    type ItemMerge,
    type PartialBlockPropertyCollapse,
    type RegistryLoss,
    type UntranslatedRegistry
} from './lossList';
export {
    MAPPED_REGISTRIES,
    bedrockBiomeToJava,
    bedrockIdentifierToJava,
    javaIdentifierToBedrock,
    mappedJavaIdentifiers,
    type BedrockBiome,
    type BedrockBiomeResult,
    type IdentifierMappingResult,
    type InvertibleRegistry,
    type MappedRegistry
} from './registryMapping';
export type { Conflict } from './blockProperties';
export type { StateValue } from './blockProperties';
