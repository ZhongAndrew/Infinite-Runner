/**
 * The player cat: forward run, smoothly interpolated lane changes, a
 * simplified parabolic jump and the collision queries used against the
 * spawner's track objects.
 */

import { Mesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial } from 'three';

import { CONFIG, laneToX } from './config.js';
import { makeCatTexture, makeShadowTexture } from './textures.js';

export class Player {
  constructor(scene) {
    const { player } = CONFIG;

    this.currentLane = 0;
    this.targetLane = 0;
    this.x = 0;
    this.y = 0; // feet height above the road
    this.z = 0; // distance travelled along the track
    this.speed = player.startSpeed;
    this.isJumping = false;
    this.jumpVelocityY = 0;
    this.alive = true;

    this._runTime = 0;

    // Billboard sprite — always faces the camera, which is what sells the
    // "3D world / 2D character" look.
    const material = new SpriteMaterial({
      map: makeCatTexture(0),
      transparent: true,
      depthWrite: false,
    });
    this.sprite = new Sprite(material);
    this.sprite.scale.setScalar(player.spriteScale);
    this.sprite.center.set(0.5, 0.08); // anchor near the feet
    scene.add(this.sprite);

    // Fake contact shadow.
    const shadowGeometry = new PlaneGeometry(1, 1);
    shadowGeometry.rotateX(-Math.PI / 2);
    this.shadow = new Mesh(
      shadowGeometry,
      new MeshBasicMaterial({
        map: makeShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    this.shadow.renderOrder = 1;
    scene.add(this.shadow);

    this.reset();
  }

  reset() {
    const { player } = CONFIG;
    this.currentLane = 0;
    this.targetLane = 0;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.speed = player.startSpeed;
    this.isJumping = false;
    this.jumpVelocityY = 0;
    this.alive = true;
    this._runTime = 0;
    this._syncMeshes();
  }

  /** Difficulty ramp, 0 at the start line and 1 at top speed. */
  get difficulty() {
    const { startSpeed, maxSpeed } = CONFIG.player;
    return (this.speed - startSpeed) / (maxSpeed - startSpeed);
  }

  get distance() {
    return this.z;
  }

  moveLane(direction) {
    if (!this.alive) return;
    const { min, max } = CONFIG.lane;
    const next = Math.min(max, Math.max(min, this.targetLane + direction));
    if (next !== this.targetLane) this.targetLane = next;
  }

  jump() {
    if (!this.alive || this.isJumping) return;
    this.isJumping = true;
    this.jumpVelocityY = CONFIG.player.jumpVelocity;
  }

  update(dt) {
    const { player, lane } = CONFIG;
    this._runTime += dt;

    // Forward motion with a gentle speed ramp.
    this.speed = Math.min(player.maxSpeed, this.speed + player.acceleration * dt);
    this.z += this.speed * dt;

    // Lane change: frame-rate independent exponential lerp, never a teleport.
    const targetX = laneToX(this.targetLane);
    this.x += (targetX - this.x) * (1 - Math.exp(-lane.smoothing * dt));
    if (Math.abs(targetX - this.x) < 0.005) {
      this.x = targetX;
      this.currentLane = this.targetLane;
    }

    // Simplified parabolic jump — fixed gravity, fixed launch velocity.
    if (this.isJumping) {
      this.jumpVelocityY -= player.gravity * dt;
      this.y += this.jumpVelocityY * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.jumpVelocityY = 0;
        this.isJumping = false;
      }
    }

    this._syncMeshes();
  }

  _syncMeshes() {
    const bob = this.isJumping ? 0 : Math.sin(this._runTime * 17) * 0.045;
    this.sprite.position.set(this.x, this.y + bob, this.z);
    // A slight lean into the lane change adds life for free. Screen X is
    // mirrored relative to world X (see laneToX), hence the sign.
    this.sprite.material.rotation = (laneToX(this.targetLane) - this.x) * 0.09;

    const shrink = 1 - Math.min(0.55, this.y * 0.18);
    this.shadow.position.set(this.x, 0.02, this.z);
    this.shadow.scale.set(1.5 * shrink, 1, 1.5 * shrink);
    this.shadow.material.opacity = 0.55 * shrink;
  }

  /**
   * Axis-aligned overlap test against a pooled track object.
   * `obj` needs { x, z, halfWidth, halfDepth, height }.
   */
  hits(obj) {
    const { halfWidth, halfDepth } = CONFIG.player;
    if (Math.abs(this.z - obj.z) > halfDepth + obj.halfDepth) return false;
    if (Math.abs(this.x - obj.x) > halfWidth + obj.halfWidth) return false;
    // Cleared it in the air? The feet must be above the obstacle's top.
    return this.y < obj.height - 0.12;
  }

  /** Looser, height-tolerant test used for pickups. */
  canCollect(obj) {
    if (Math.abs(this.z - obj.z) > 1.05) return false;
    if (Math.abs(this.x - obj.x) > 0.95) return false;
    return Math.abs(this.y + 0.6 - obj.y) < 1.45;
  }

  kill() {
    this.alive = false;
  }
}
