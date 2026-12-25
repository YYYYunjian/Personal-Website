// collision.js — the walkable world.
//
// The palace is a set of flat rectangles at different heights joined by ramps,
// plus axis-aligned walls. That is enough to describe every route a visitor can
// take — plaza, three flights, three tier tops, hall floor — without a general
// mesh collider, and it costs almost nothing per frame.
//
// Coordinates: x is east, z is south (the front of the hall faces +z), y is up.
//
// Two rules keep the movement honest, and both were learned the hard way:
//
//   1. The step limit applies to *horizontal* movement, not to vertical settling.
//      Walking into the 2.7 m face of a terrace must be blocked; walking up a 28°
//      ramp must not be. Only the horizontal probe can tell those apart, because
//      it knows where the body is trying to go.
//   2. Vertical settling never snaps the body upward or downward onto the ground.
//      If it does, a jump is cancelled the frame it starts (the feet are above the
//      ground, so "settle" pulls them back), and stepping off an edge teleports
//      the body down instead of letting it fall.

/** Largest height difference a walking body can climb in one move. */
const STEP_HEIGHT = 0.65;
/** Body height, for deciding whether a wall is overhead or underfoot. */
const BODY_HEIGHT = 1.72;
/** Sub-step length for the swept move, so a fast run cannot tunnel a thin wall. */
const SWEEP = 0.2;

/**
 * @typedef {object} FlatSurface
 * @property {'flat'} kind
 * @property {number} x0 @property {number} x1
 * @property {number} z0 @property {number} z1
 * @property {number} y
 * @property {string} tag
 *
 * @typedef {object} RampSurface
 * @property {'ramp'} kind
 * @property {number} x0 @property {number} x1
 * @property {number} z0 @property {number} z1
 * @property {number} yTop     height at z0
 * @property {number} yBottom  height at z1
 * @property {string} tag
 *
 * @typedef {object} WallBox
 * @property {number} x0 @property {number} x1
 * @property {number} z0 @property {number} z1
 * @property {number} y0 @property {number} y1
 * @property {string} kind
 */

export class World {
  /**
   * @param {{surfaces: object[], walls: object[]}} data
   */
  constructor({ surfaces, walls }) {
    this.surfaces = surfaces;
    this.walls = walls;
  }

  /** Ground height at (x, z), or null when nothing is under the point. */
  heightAt(x, z) {
    let best = null;
    for (const s of this.surfaces) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      let y;
      if (s.kind === 'flat') {
        y = s.y;
      } else {
        // Linear interpolation along z. The stairs are drawn as steps but the body
        // walks the pitch line, which is what a real stair feels like underfoot.
        const t = (z - s.z0) / (s.z1 - s.z0);
        y = s.yTop + (s.yBottom - s.yTop) * t;
      }
      if (best === null || y > best) best = y;
    }
    return best;
  }

  /** Whether (x, z) lies on a sloped surface rather than a flat one. */
  isOnRamp(x, z) {
    for (const s of this.surfaces) {
      if (s.kind !== 'ramp') continue;
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return true;
    }
    return false;
  }

  /** Whether (x, z) is inside a wall the body would collide with at height y. */
  blockedByWall(x, z, y, radius) {
    for (const w of this.walls) {
      // A wall entirely below the feet is a kerb the body walks over.
      if (y + STEP_HEIGHT >= w.y1) continue;
      // A wall entirely above the head is a lintel the body passes under.
      if (y + BODY_HEIGHT <= w.y0) continue;
      if (x + radius > w.x0 && x - radius < w.x1 && z + radius > w.z0 && z - radius < w.z1) {
        return true;
      }
    }
    return false;
  }

  /**
   * Resolve a proposed horizontal move.
   *
   * @param {{x:number, y:number, z:number}} position feet position (not mutated)
   * @param {{x:number, z:number}} delta requested horizontal movement
   * @param {number} radius body radius
   * @param {boolean} grounded whether the body is standing on the ground
   * @returns {{x:number, y:number, z:number, grounded:boolean, blocked:boolean}}
   */
  move(position, delta, radius, grounded) {
    let { x, y, z } = position;
    let onGround = grounded;
    let blocked = false;

    /**
     * Can the body stand at (nx, nz) without changing height?
     * @returns {number|null} the ground height there, or null if the move is refused
     */
    const probe = (nx, nz) => {
      if (this.blockedByWall(nx, nz, y, radius)) return null;
      const ground = this.heightAt(nx, nz);
      if (ground === null) return null;
      // While grounded, a rise taller than a step is a wall: the terrace faces are
      // exactly this case, and it is why they need no collider of their own.
      if (onGround && ground - y > STEP_HEIGHT) return null;
      return ground;
    };

    // Sweep the move so a 7 m/s run cannot skip through a 0.4 m thick balustrade.
    const distance = Math.hypot(delta.x, delta.z);
    if (distance < 1e-6) return { x, y, z, grounded: onGround, blocked: false };
    const steps = Math.max(1, Math.ceil(distance / SWEEP));
    const stepX = delta.x / steps;
    const stepZ = delta.z / steps;

    for (let i = 0; i < steps; i += 1) {
      let ground = probe(x + stepX, z + stepZ);
      if (ground !== null) {
        x += stepX;
        z += stepZ;
        // Adopt the ground height, but only upward: a drop means the body has
        // walked off an edge and should fall, not teleport down.
        if (onGround) {
          if (y - ground > 0.02) onGround = false;
          else y = ground;
        }
        continue;
      }

      // Blocked: slide along whichever axis still works.
      let slid = false;
      if (stepX !== 0) {
        const gx = probe(x + stepX, z);
        if (gx !== null) {
          x += stepX;
          if (onGround) {
            if (y - gx > 0.02) onGround = false;
            else y = gx;
          }
          slid = true;
        }
      }
      if (!slid && stepZ !== 0) {
        const gz = probe(x, z + stepZ);
        if (gz !== null) {
          z += stepZ;
          if (onGround) {
            if (y - gz > 0.02) onGround = false;
            else y = gz;
          }
          slid = true;
        }
      }
      blocked = true;
      if (!slid) break;
    }

    return { x, y, z, grounded: onGround, blocked };
  }

  /**
   * Integrate one frame of vertical motion.
   *
   * This deliberately does *not* snap the body to the ground. Jumping raises the
   * feet above the ground; a settle step would pull them straight back and the
   * jump would never leave the floor. Ground contact is reported so the caller can
   * zero the velocity, and the only upward correction is for the body having sunk
   * below the floor (which should not happen, but must not fall through the map).
   *
   * @param {{x:number, y:number, z:number}} position feet position (not mutated)
   * @param {number} velocity vertical velocity, positive up
   * @param {boolean} grounded
   * @param {number} dt seconds
   * @returns {{y:number, velocity:number, grounded:boolean}}
   */
  integrate(position, velocity, grounded, dt) {
    const ground = this.heightAt(position.x, position.z);

    // Standing: follow the floor exactly (ramps, steps) and stay put vertically.
    if (grounded) {
      if (ground === null) return { y: position.y, velocity, grounded: false };
      return { y: ground, velocity: 0, grounded: true };
    }

    // Airborne: gravity, then land only when descending through the floor.
    const nextVelocity = velocity + GRAVITY * dt;
    let y = position.y + nextVelocity * dt;
    if (ground !== null && nextVelocity <= 0 && y <= ground) {
      return { y: ground, velocity: 0, grounded: true };
    }
    // No floor under this point at all: keep falling, but never below the lowest
    // walkable surface, so a map gap cannot drop the body out of the world.
    if (ground === null && y < -5) {
      return { y: -5, velocity: 0, grounded: false };
    }
    return { y, velocity: nextVelocity, grounded: false };
  }
}

const GRAVITY = -21;

/** Build a world from the pieces each builder returned. */
export function createWorld(parts) {
  const surfaces = [];
  const walls = [];
  for (const part of parts) {
    if (part.surfaces) surfaces.push(...part.surfaces);
    if (part.walls) walls.push(...part.walls);
  }
  return new World({ surfaces, walls });
}
