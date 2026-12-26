/**
 * Hearth & Roast — Procedural 3D Modular Prop Block Mesh Factory for @pixi/3d
 *
 * Backward-compatible public facade re-exporting focused builders from `./smartPropParts/`.
 */

export {
  MIN_PROP_STRUCTURAL_GAUGE,
  PROP_OUTER_INK_HALF_RADIUS,
  clampPropGaugeRadius,
  type CompiledProp3DMeshBatch,
  type CompiledProp3DMeshes,
  type CompiledPropInkRibbonBatch,
  type PropInkTier,
} from './smartPropParts/propContractsAndMath';
export { PropMeshCollector } from './smartPropParts/collectorElliptical';
export { buildFusedCounterBase } from './smartPropParts/counterBase';
export { buildPropApplianceTop } from './smartPropParts/applianceTops';
export {
  buildSmartProps3DMeshBatches,
  buildStandaloneProp3D,
} from './smartPropParts/standaloneFurniture';
