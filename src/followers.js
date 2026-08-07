/**
 * The follower chain.
 *
 * The player writes its position into a fixed-size ring buffer keyed by
 * distance travelled. Cat N samples that trail `N * spacing` metres back,
 * which produces the classic snaking conga-line: every cat retraces the exact
 * path the player took, including the arc of a jump.
 *
 * Distance-keyed (rather than time-keyed) history keeps the spacing constant
 * even though the run speed ramps up over time.
 */

import { Mesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial } from 'three';

import { CONFIG } from './config.js';
import { CAT_PALETTES, makeCatTexture, makeShadowTexture } from './textures.js';

/** Ring buffer of {x, y, z, d} samples; every slot is allocated once. */
class Trail {
  constructor(capacity) {
    this.capacity = capacity;
    this.samples = new Array(capacity);
    for (let i = 0; i < capacity; i++) this.samples[i] = { x: 0, y: 0, z: 0, d: 0 };
    this.head = 0; // index of the newest sample
    this.count = 1;
    this.distance = 0;
  }

  reset(x, y, z) {
    this.head = 0;
    this.count = 1;
    this.distance = 0;
    const first = this.samples[0];
    first.x = x;
    first.y = y;
    first.z = z;
    first.d = 0;
  }

  get newest() {
    return this.samples[this.head];
  }

  /** Appends a sample once the player has moved at least `sampleStep`. */
  record(x, y, z) {
    const last = this.newest;
    const step = Math.hypot(x - last.x, z - last.z);
    if (step < CONFIG.followers.sampleStep) {
      // Keep vertical motion live so short jumps aren't lost between samples.
      last.y = y;
      return;
    }

    this.distance += step;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;

    const sample = this.samples[this.head];
    sample.x = x;
    sample.y = y;
    sample.z = z;
    sample.d = this.distance;
  }

  /**
   * Walks the history backwards once, emitting the interpolated position for
   * each follower. `distances` must be strictly increasing, which lets the
   * whole chain be resolved in a single pass over the buffer.
   *
   * @param {number[]} distances metres behind the head, ascending
   * @param {number} count how many entries of `distances` to use
   * @param {{x:number,y:number,z:number}} out reused output object
   * @param {(index:number, point:object) => void} emit
   */
  sampleChain(distances, count, out, emit) {
    let index = this.head;
    let newer = this.samples[index];
    let walked = 1;

    for (let f = 0; f < count; f++) {
      const target = this.distance - distances[f];

      while (walked < this.count) {
        const olderIndex = (index - 1 + this.capacity) % this.capacity;
        const older = this.samples[olderIndex];
        if (older.d <= target) {
          const span = newer.d - older.d;
          const t = span > 1e-5 ? (target - older.d) / span : 0;
          out.x = older.x + (newer.x - older.x) * t;
          out.y = older.y + (newer.y - older.y) * t;
          out.z = older.z + (newer.z - older.z) * t;
          emit(f, out);
          break;
        }
        index = olderIndex;
        newer = older;
        walked++;
      }

      // Trail isn't long enough yet — clamp to the oldest sample available.
      if (walked >= this.count) {
        out.x = newer.x;
        out.y = newer.y;
        out.z = newer.z;
        emit(f, out);
      }
    }
  }
}

export class FollowerChain {
  constructor(scene) {
    this.scene = scene;
    this.trail = new Trail(CONFIG.followers.trailCapacity);
    this._point = { x: 0, y: 0, z: 0 };
    this._time = 0;
    this.count = 0;

    // Shared geometry/texture: one blob shadow definition for every cat.
    this._shadowGeometry = new PlaneGeometry(1, 1);
    this._shadowGeometry.rotateX(-Math.PI / 2);
    this._shadowTexture = makeShadowTexture();

    // Every follower slot (sprite + shadow) is built once, up front.
    this.slots = [];
    this.followDistances = new Array(CONFIG.followers.max);
    for (let i = 0; i < CONFIG.followers.max; i++) {
      this.slots.push(this._createSlot(i));
      this.followDistances[i] = CONFIG.followers.spacing * (i + 1);
    }

    this._emit = (index, point) => this._place(this.slots[index], index, point);
  }

  _createSlot(index) {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: makeCatTexture(1 + (index % (CAT_PALETTES.length - 1))),
        transparent: true,
        depthWrite: false,
      })
    );
    sprite.scale.setScalar(CONFIG.followers.spriteScale);
    sprite.center.set(0.5, 0.08);
    sprite.visible = false;
    this.scene.add(sprite);

    const shadow = new Mesh(
      this._shadowGeometry,
      new MeshBasicMaterial({
        map: this._shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.4,
      })
    );
    shadow.scale.set(1.1, 1, 1.1);
    shadow.visible = false;
    shadow.renderOrder = 1;
    this.scene.add(shadow);

    return { sprite, shadow };
  }

  get isFull() {
    return this.count >= CONFIG.followers.max;
  }

  reset(player) {
    this.count = 0;
    this._time = 0;
    this.trail.reset(player.x, player.y, player.z);
    for (const slot of this.slots) {
      slot.sprite.visible = false;
      slot.shadow.visible = false;
    }
  }

  /**
   * Adds one cat to the tail of the chain.
   * @returns {boolean} false when the queue is already at its cap.
   */
  add() {
    if (this.isFull) return false;
    const slot = this.slots[this.count];
    slot.sprite.visible = true;
    slot.shadow.visible = true;
    this.count++;
    return true;
  }

  update(dt, player) {
    this._time += dt;
    this.trail.record(player.x, player.y, player.z);
    if (this.count > 0) {
      this.trail.sampleChain(this.followDistances, this.count, this._point, this._emit);
    }
  }

  _place(slot, index, p) {
    // A tiny per-cat wobble keeps the line from looking like a rigid rail.
    const wobble = Math.sin(this._time * 6 + index * 1.3) * 0.05;
    const bob = Math.abs(Math.sin(this._time * 15 + index * 0.9)) * 0.05;

    slot.sprite.position.set(p.x + wobble, p.y + bob, p.z);

    const shrink = 1 - Math.min(0.55, p.y * 0.18);
    slot.shadow.position.set(p.x + wobble, 0.015, p.z);
    slot.shadow.scale.set(1.1 * shrink, 1, 1.1 * shrink);
    slot.shadow.material.opacity = 0.4 * shrink;
  }
}
