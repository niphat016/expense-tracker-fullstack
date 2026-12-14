/**
 * Single centralized proportion & dimension config for Spendly World.
 * Reference unit: Player character height = 1.0 unit.
 * Changing any value here automatically propagates across all builders.
 */
export const WORLD_SCALE = {
  // Characters (Reference = 1.0)
  player: 1.0,
  villager: 1.0,
  fox: 0.5,

  // Buildings & Landmarks
  houseA: 3.2,
  houseB: 3.4,
  market: 3.5,
  farmhouse: 3.0,
  watermill: 3.2,
  pavilion: 2.5,
  tower: 9.0,
  windmill: 7.6,
  well: 1.2,
  fountain: 2.2,

  // Farm & Props
  cropMin: 0.25,
  cropMax: 0.35,
  crate: 0.6,
  barrel: 0.7,
  haystack: 1.0,
  fence: 0.8,
  cartHeight: 0.8,
  cartLength: 2.0,
  farmhouseYardRadius: 3.0,

  // Animals (Height / Primary Span)
  pigHeight: 0.78,
  pigLength: 1.3,
  chicken: 0.5,
  deer: 1.3,
  crab: 0.12,
  butterflySpan: 0.25,
  duck: 0.36,

  // Water Creatures (Primary Length)
  fishMinLength: 0.4,
  fishMaxLength: 0.8,
  dolphinLength: 2.8,

  // Harbor & Bridge
  dockWidth: 2.5,
  dockLength: 7.0,
  shipLength: 8.0,
  shipMastHeight: 5.6,
  bridgeWidth: 2.5,
  bridgeExtraLength: 1.5,

  // Nature & Terrain
  bush: 0.72,
  bushLarge: 0.9,
  flowers: 0.6,
  rockMin: 0.55,
  rockMax: 1.15,
  treeSmall: 4.3,
  treeMed: 5.1,
  treeTall: 5.8,
  hillA: 9.0,
  hillB: 7.5,
  mountainCenter: 37.0,
  mountainSideA: 28.0,
  mountainSideB: 26.0,
  mountainBack: 25.0,

  // Water level reference
  oceanSurfaceY: -0.55
} as const;
