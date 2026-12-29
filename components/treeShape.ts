/**
 * Shared silhouette of the fir tree (local space: base around y = 1.25, apex around y = 11.7).
 * Foliage, ornaments, lights and polaroids all read from these helpers so decorations hug
 * the sculpted tiers instead of floating.
 */
export const TREE_HEIGHT = 11.8;
export const TREE_RADIUS = 5.05;

export const TREE_TIERS = 8;
export const TREE_DROP_BASE = 0.2;
export const TREE_DROP_LOBE = 0.26;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TIER_BASE = 1.25;
const TIER_SPAN = 8.35;
const TIER_TOP_Y = 11.32;
const TIER_TOP_R = 0.05;
const LOBES_BOTTOM = 13;
const LOBES_TOP = 6;
const LOBE_POWER = 1.12;

/** Base height of a tier (tierT 0 = lowest skirt, 1 = top tier just under the leader). */
export const tierBaseY = (tierT: number) => TIER_BASE + Math.pow(Math.max(0, tierT), 1.04) * TIER_SPAN;

/** Tip radius of a tier (tierT 0 = lowest skirt, 1 = top tier). */
export const tierRadius = (tierT: number) => TREE_RADIUS * (1 - Math.min(1.04, Math.max(0, tierT)) * 0.88);

/** Approximate foliage radius at a local height y (slightly shrinks above the top tier). */
export const treeRadiusAtY = (y: number) => {
  const tierT = Math.min(1.04, Math.max(0, (y - TIER_BASE) / TIER_SPAN));
  return Math.max(0.12, tierRadius(tierT));
};

export interface TierProfile {
  tier: number;
  tierT: number;
  baseY: number;
  R: number;
  yTop: number;
  rTop: number;
  lobes: number;
  phase: number;
  dropBase: number;
  dropLobe: number;
}

const buildTierProfiles = () => {
  const list: TierProfile[] = [];
  for (let tier = 0; tier < TREE_TIERS; tier++) {
    const tierT = tier / (TREE_TIERS - 1);
    const isTop = tier === TREE_TIERS - 1;
    const R = tierRadius(tierT);
    list.push({
      tier,
      tierT,
      baseY: tierBaseY(tierT),
      R,
      yTop: isTop ? TIER_TOP_Y : 0,
      rTop: isTop ? TIER_TOP_R : 0,
      lobes: Math.round(LOBES_BOTTOM + (LOBES_TOP - LOBES_BOTTOM) * Math.pow(tierT, 0.92)),
      phase: tier * 0.64 + tier * GOLDEN_ANGLE * 0.19 + 0.2,
      dropBase: TREE_DROP_BASE,
      dropLobe: TREE_DROP_LOBE,
    });
  }

  // Tuck each tier's hidden inner ring just inside the skirt of the tier above it.
  for (let tier = TREE_TIERS - 2; tier >= 0; tier--) {
    const above = list[tier + 1];
    const yTop = above.baseY - above.dropBase + 0.52;
    const aboveRimValley = above.baseY - above.dropBase;
    const span = above.yTop - aboveRimValley;
    const u = Math.pow(Math.min(1, Math.max(0, (above.yTop - yTop) / span)), 1 / 0.82);
    const aboveRadius = above.rTop + (above.R * 0.935 - above.rTop) * Math.pow(u, 1.45);
    list[tier].yTop = yTop;
    list[tier].rTop = Math.max(0.12, aboveRadius * 0.93);
  }

  return list;
};

const TIER_PROFILES = buildTierProfiles();

export const getTierProfile = (tier: number) =>
  TIER_PROFILES[Math.max(0, Math.min(TREE_TIERS - 1, Math.round(tier)))];

/** Scalloped ridge strength around a tier: 1 on a bough ridge, 0 in the valley between boughs. */
export const lobeStrength = (theta: number, profile: TierProfile) =>
  Math.pow(0.5 + 0.5 * Math.cos(profile.lobes * (theta - profile.phase)), LOBE_POWER);

/**
 * Point on a sculpted tier shell.
 * u = 0 is the hidden inner ring tucked under the tier above, u = 1 is the scalloped rim.
 */
export const tierSurfacePoint = (profile: TierProfile, theta: number, u: number) => {
  const lobe = lobeStrength(theta, profile);
  const wave =
    1 + 0.02 * Math.sin(3 * theta + profile.tier * 1.7) + 0.012 * Math.sin(5 * theta + 0.6);
  const rOuter = profile.R * (0.87 + 0.13 * lobe) * wave;
  const radius = profile.rTop + (rOuter - profile.rTop) * Math.pow(u, 1.45);
  const yRim = profile.baseY - profile.dropBase - profile.dropLobe * lobe;
  const y = profile.yTop + (yRim - profile.yTop) * Math.pow(u, 0.82);
  return { radius, y, lobe };
};

/**
 * Outermost foliage radius at a height y and angle theta — follows the sculpted tier shells
 * (including their scalloped rims), so garlands and trim can hug the visible surface.
 */
export const treeOuterRadiusAt = (y: number, theta: number) => {
  let best = 0.12;
  for (let tier = 0; tier < TREE_TIERS; tier++) {
    const profile = TIER_PROFILES[tier];
    const rimValleyY = profile.baseY - profile.dropBase;
    const rimY = rimValleyY - profile.dropLobe * lobeStrength(theta, profile);
    if (y < rimY - 0.02 || y > profile.yTop) continue;
    const span = profile.yTop - rimValleyY;
    const u = Math.pow(Math.max(0, Math.min(1, (profile.yTop - y) / span)), 1 / 0.82);
    best = Math.max(best, tierSurfacePoint(profile, theta, u).radius);
  }
  return best;
};
