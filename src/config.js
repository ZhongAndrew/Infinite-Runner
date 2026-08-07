/**
 * Central tuning table.
 *
 * World convention used everywhere in this project:
 *   +Z = forward (into the screen).  The player's Z grows over time and the
 *        camera sits behind at (playerZ - camera.back).
 *   +Y = up.  Ground level is y = 0, the player's Y is its *feet* height.
 *   +X = screen LEFT, because aiming the camera along +Z mirrors the X axis.
 *        Always go through laneToX() rather than multiplying by lane.width;
 *        see the note on that function.
 */

export const LANES = [-1, 0, 1];

export const CONFIG = {
  lane: {
    width: 2.2,
    min: -1,
    max: 1,
    /** Exponential smoothing rate for the lane lerp (higher = snappier). */
    smoothing: 13,
  },

  player: {
    startSpeed: 13,
    maxSpeed: 27,
    /** Forward speed gained per second while running. */
    acceleration: 0.17,
    jumpVelocity: 15.5,
    gravity: 52,
    /** Half-extents used for collision tests (feet-anchored). */
    halfWidth: 0.42,
    halfDepth: 0.42,
    spriteScale: 2,
  },

  camera: {
    /**
     * Far enough back that the tail of the follower queue isn't blown up by
     * perspective (the whole chain spans ~5m out of a 14m camera distance,
     * so the nearest cat is only ~1.5x the size of the player).
     */
    back: 14,
    height: 5.2,
    lookAhead: 7,
    lookHeight: 1,
    /** How much of the player's lane offset the camera copies (0..1). */
    lateralFollow: 0.45,
    smoothing: 6,
    near: 0.5,
    far: 320,
    /** Distance at which the full track width must stay inside the frustum. */
    framingDistance: 14.5,
    minFov: 64,
    maxFov: 96,
  },

  track: {
    segmentLength: 16,
    /** Pooled segments; segmentCount * segmentLength = visible track length. */
    segmentCount: 12,
    /**
     * Exactly three lanes wide, so the road texture's thirds line up with the
     * lane centres. Anything else and the painted dividers drift off the lanes.
     */
    get width() {
      return CONFIG.lane.width * 3;
    },
    /** Segments are recycled once they fall this far behind the player. */
    recycleBehind: 24,
    decorPerSegment: 4,
  },

  spawn: {
    /** Nothing is spawned closer than this to the player (reaction buffer). */
    aheadMin: 45,
    /** Spawn cursor is kept filled out to here. */
    aheadMax: 150,
    obstaclePoolSize: 36,
    itemPoolSize: 72,
    /** Chance a pattern is an obstacle row rather than an item run. */
    obstacleChance: 0.62,
    /** Chance an obstacle row blocks two lanes instead of one (ramps up). */
    doubleBlockChanceMin: 0.08,
    doubleBlockChanceMax: 0.45,
    itemRunMin: 3,
    itemRunMax: 6,
    itemSpacing: 1.7,
    itemHeight: 0.95,
    obstacleHeight: 1.15,
    obstacleHalfWidth: 0.8,
    obstacleHalfDepth: 0.5,
  },

  followers: {
    max: 10,
    /** Trail distance between consecutive cats — short enough that the whole
     *  queue stays inside the camera's view. */
    spacing: 0.62,
    spriteScale: 1.45,
    /** Trail samples are recorded every N metres of travel. */
    sampleStep: 0.12,
    trailCapacity: 256,
  },

  score: {
    perMetre: 1,
    perItem: 50,
    storageKey: 'catrunner.best',
  },

  input: {
    /** Swipe distance (in px) that triggers one lane change. */
    swipeThresholdRatio: 0.045,
    swipeThresholdMin: 22,
    swipeThresholdMax: 90,
    /** A press shorter than this with little movement counts as a tap-jump. */
    tapMaxDuration: 400,
    /**
     * The PRD says "release the finger -> jump". Firing a jump at the end of
     * every swipe makes lane changes unusable in practice, so a release only
     * jumps when the gesture was NOT a swipe. Flip this to true for the
     * literal PRD behaviour.
     */
    jumpAfterSwipe: false,
  },

  /** Frame delta is clamped so tab-switches can't teleport the player. */
  maxDelta: 1 / 20,
};

/**
 * Lane index (-1|0|1) -> world X.
 *
 * Note the negation. A Three.js camera looks down its own -Z, so aiming it at
 * a point further along +Z spins it 180 degrees around Y — which mirrors the X
 * axis on screen: world -X ends up on the viewer's right. Flipping here keeps
 * lane +1 on the player's right where the input layer expects it, and every
 * other X in the game is derived from this function.
 */
export function laneToX(lane) {
  return -lane * CONFIG.lane.width;
}
