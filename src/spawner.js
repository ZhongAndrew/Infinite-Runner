/**
 * Endless track generation.
 *
 * Two pooled systems live here:
 *   1. Track segments — a fixed ring of road pieces that leap-frog from
 *      behind the player to the far end of the visible track.
 *   2. Track objects — obstacles and collectibles, drawn from pre-allocated
 *      pools and returned once they fall behind the player.
 *
 * Nothing is created or destroyed after `constructor()` runs, so a long run
 * causes no allocation churn and no GC hitches.
 */

import {
  BoxGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';

import { CONFIG, LANES, laneToX } from './config.js';
import { makeFishTexture, makeRoadTexture } from './textures.js';

/** Minimal fixed-size pool with a free-list; never grows. */
class Pool {
  constructor(size, factory) {
    this.all = new Array(size);
    this.free = new Array(size);
    for (let i = 0; i < size; i++) {
      const item = factory(i);
      item.active = false;
      this.all[i] = item;
      this.free[i] = item;
    }
  }

  acquire() {
    const item = this.free.pop();
    if (!item) return null; // pool exhausted — caller skips this spawn
    item.active = true;
    return item;
  }

  release(item) {
    if (!item.active) return;
    item.active = false;
    this.free.push(item);
  }
}

const DECOR_COLORS = [0x4e8f4a, 0x3f7a3c, 0x6ba05e, 0x8a6b4a];
const RAIL_COLORS = [0xf2f2f4, 0xffd166];

export class Spawner {
  constructor(sceneManager) {
    const scene = sceneManager.scene;
    this.scene = scene;

    this._buildTrack(sceneManager);
    this._buildObjectPools(scene);

    /** Active track objects (obstacles + items), swap-removed on recycle. */
    this.activeObjects = [];
    this._cursorZ = 0;
    this._lastFreeLane = 0;
    this._time = 0;

    this.reset(0);
  }

  /* ------------------------------ setup ------------------------------ */

  _buildTrack(sceneManager) {
    const { segmentLength, segmentCount, width, decorPerSegment } = CONFIG.track;

    // One shared, tiling road texture for every segment.
    const roadTexture = makeRoadTexture(2);
    roadTexture.anisotropy = Math.min(4, sceneManager.maxAnisotropy);
    const roadMaterial = new MeshLambertMaterial({ map: roadTexture });

    const roadGeometry = new PlaneGeometry(width, segmentLength);
    roadGeometry.rotateX(-Math.PI / 2);

    const railGeometry = new BoxGeometry(0.28, 0.55, segmentLength);
    const decorGeometry = new BoxGeometry(1, 1, 1);

    this.railMaterials = RAIL_COLORS.map((color) => new MeshLambertMaterial({ color }));
    this.decorMaterials = DECOR_COLORS.map((color) => new MeshLambertMaterial({ color }));

    this.segments = [];
    for (let i = 0; i < segmentCount; i++) {
      const group = new Group();

      const road = new Mesh(roadGeometry, roadMaterial);
      group.add(road);

      const railX = width / 2 + 0.14;
      const leftRail = new Mesh(railGeometry, this.railMaterials[0]);
      leftRail.position.set(-railX, 0.2, 0);
      const rightRail = new Mesh(railGeometry, this.railMaterials[0]);
      rightRail.position.set(railX, 0.2, 0);
      group.add(leftRail, rightRail);

      const decor = [];
      for (let d = 0; d < decorPerSegment; d++) {
        const block = new Mesh(decorGeometry, this.decorMaterials[0]);
        group.add(block);
        decor.push(block);
      }

      group.userData = { rails: [leftRail, rightRail], decor };
      this.scene.add(group);
      this.segments.push(group);
    }

    this._segmentFrontZ = 0; // far edge of the furthest segment
  }

  _buildObjectPools(scene) {
    const { spawn } = CONFIG;

    // --- obstacles: a barrier box with a warning bar on top ---
    const bodyGeometry = new BoxGeometry(
      spawn.obstacleHalfWidth * 2,
      spawn.obstacleHeight - 0.18,
      spawn.obstacleHalfDepth * 2
    );
    const capGeometry = new BoxGeometry(
      spawn.obstacleHalfWidth * 2 + 0.12,
      0.18,
      spawn.obstacleHalfDepth * 2 + 0.12
    );
    const bodyMaterial = new MeshLambertMaterial({ color: 0xe2564a });
    const capMaterial = new MeshLambertMaterial({ color: 0xfff1e0 });

    this.obstaclePool = new Pool(spawn.obstaclePoolSize, () => {
      const group = new Group();
      const body = new Mesh(bodyGeometry, bodyMaterial);
      body.position.y = (spawn.obstacleHeight - 0.18) / 2;
      const cap = new Mesh(capGeometry, capMaterial);
      cap.position.y = spawn.obstacleHeight - 0.09;
      group.add(body, cap);
      group.visible = false;
      scene.add(group);

      return {
        type: 'obstacle',
        mesh: group,
        lane: 0,
        x: 0,
        y: 0,
        z: 0,
        halfWidth: spawn.obstacleHalfWidth,
        halfDepth: spawn.obstacleHalfDepth,
        height: spawn.obstacleHeight,
      };
    });

    // --- items: billboard fish sprites ---
    const fishTexture = makeFishTexture();
    this.itemPool = new Pool(spawn.itemPoolSize, () => {
      const sprite = new Sprite(
        new SpriteMaterial({ map: fishTexture, transparent: true, depthWrite: false })
      );
      sprite.scale.setScalar(0.95);
      sprite.visible = false;
      scene.add(sprite);

      return {
        type: 'item',
        mesh: sprite,
        lane: 0,
        x: 0,
        y: 0,
        z: 0,
        phase: 0,
        halfWidth: 0.5,
        halfDepth: 0.5,
        height: 0.9,
      };
    });
  }

  /* ------------------------------ runtime ------------------------------ */

  reset(playerZ = 0) {
    // Return every active object to its pool.
    for (let i = this.activeObjects.length - 1; i >= 0; i--) {
      const obj = this.activeObjects[i];
      obj.mesh.visible = false;
      (obj.type === 'obstacle' ? this.obstaclePool : this.itemPool).release(obj);
    }
    this.activeObjects.length = 0;

    // Lay the track out starting just behind the player.
    const { segmentLength } = CONFIG.track;
    this._segmentFrontZ = playerZ - segmentLength;
    for (const segment of this.segments) {
      this._placeSegment(segment, this._segmentFrontZ + segmentLength / 2);
      this._segmentFrontZ += segmentLength;
    }

    this._cursorZ = playerZ + CONFIG.spawn.aheadMin;
    this._lastFreeLane = 0;
    this._time = 0;
  }

  update(dt, player) {
    this._time += dt;
    this._recycleSegments(player.z);
    this._recycleObjects(player.z);
    this._fillAhead(player);
    this._animateItems();
  }

  _placeSegment(segment, centerZ) {
    segment.position.z = centerZ;

    // Alternate rail colour per segment for a sense of speed.
    const index = Math.round(centerZ / CONFIG.track.segmentLength);
    const railMaterial = this.railMaterials[Math.abs(index) % this.railMaterials.length];
    for (const rail of segment.userData.rails) rail.material = railMaterial;

    // Re-randomise roadside decoration.
    const half = CONFIG.track.width / 2;
    const { segmentLength } = CONFIG.track;
    segment.userData.decor.forEach((block, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      // Kept well clear of the road so nothing looms into the camera.
      const offset = half + 5 + Math.random() * 14;
      const height = 1.2 + Math.random() * 3.6;
      const widthX = 0.8 + Math.random() * 1.8;
      block.scale.set(widthX, height, widthX);
      block.position.set(
        side * offset,
        height / 2 - 0.4,
        (Math.random() - 0.5) * segmentLength
      );
      block.material = this.decorMaterials[(Math.random() * this.decorMaterials.length) | 0];
    });
  }

  _recycleSegments(playerZ) {
    const { segmentLength, recycleBehind } = CONFIG.track;
    const cutoff = playerZ - recycleBehind;
    for (const segment of this.segments) {
      if (segment.position.z + segmentLength / 2 < cutoff) {
        this._placeSegment(segment, this._segmentFrontZ + segmentLength / 2);
        this._segmentFrontZ += segmentLength;
      }
    }
  }

  _recycleObjects(playerZ) {
    const cutoff = playerZ - 12;
    for (let i = this.activeObjects.length - 1; i >= 0; i--) {
      const obj = this.activeObjects[i];
      if (obj.z < cutoff) this._despawnAt(i);
    }
  }

  /** Swap-remove so recycling never shifts the whole array. */
  _despawnAt(index) {
    const obj = this.activeObjects[index];
    obj.mesh.visible = false;
    (obj.type === 'obstacle' ? this.obstaclePool : this.itemPool).release(obj);

    const last = this.activeObjects.pop();
    if (index < this.activeObjects.length) this.activeObjects[index] = last;
  }

  /**
   * Keeps the spawn cursor topped up to `aheadMax`, laying down one pattern
   * (an obstacle row or a run of fish) at a time.
   */
  _fillAhead(player) {
    const { spawn } = CONFIG;
    const limit = player.z + spawn.aheadMax;
    const startFloor = player.z + spawn.aheadMin;
    if (this._cursorZ < startFloor) this._cursorZ = startFloor;

    // Gap grows with speed so the reaction window stays playable.
    const minGap = 7 + player.speed * 0.42;

    let guard = 0;
    while (this._cursorZ < limit && guard++ < 24) {
      this._cursorZ += minGap + Math.random() * 10;

      if (Math.random() < spawn.obstacleChance) {
        this._spawnObstacleRow(this._cursorZ, player.difficulty);
      } else {
        this._cursorZ += this._spawnItemRun(this._cursorZ);
      }
    }
  }

  _spawnObstacleRow(z, difficulty) {
    const { spawn } = CONFIG;
    const doubleChance =
      spawn.doubleBlockChanceMin +
      (spawn.doubleBlockChanceMax - spawn.doubleBlockChanceMin) * difficulty;

    // Always leave one lane open, and keep it reachable from the last opening.
    const candidates = LANES.filter((lane) => Math.abs(lane - this._lastFreeLane) <= 1);
    const freeLane = candidates[(Math.random() * candidates.length) | 0];
    this._lastFreeLane = freeLane;

    const blocked = LANES.filter((lane) => lane !== freeLane);
    if (Math.random() >= doubleChance) {
      // Block a single lane instead of two.
      blocked.splice((Math.random() * blocked.length) | 0, 1);
    }

    for (const lane of blocked) {
      const obstacle = this.obstaclePool.acquire();
      if (!obstacle) return;
      obstacle.lane = lane;
      obstacle.x = laneToX(lane);
      obstacle.y = 0;
      obstacle.z = z;
      obstacle.mesh.position.set(obstacle.x, 0, z);
      obstacle.mesh.visible = true;
      this.activeObjects.push(obstacle);
    }
  }

  /**
   * A line of fish along one lane. Roughly a third of them arc upward so the
   * player is rewarded for jumping. Returns the Z length consumed.
   */
  _spawnItemRun(z) {
    const { spawn } = CONFIG;
    const count =
      spawn.itemRunMin + ((Math.random() * (spawn.itemRunMax - spawn.itemRunMin + 1)) | 0);
    const lane = LANES[(Math.random() * LANES.length) | 0];
    const arc = Math.random() < 0.34;
    const x = laneToX(lane);

    for (let i = 0; i < count; i++) {
      const item = this.itemPool.acquire();
      if (!item) break;

      // Parabola peaking in the middle of the run, matching the jump height.
      const t = count > 1 ? i / (count - 1) : 0.5;
      const height = arc ? spawn.itemHeight + Math.sin(t * Math.PI) * 1.5 : spawn.itemHeight;

      item.lane = lane;
      item.x = x;
      item.y = height;
      item.z = z + i * spawn.itemSpacing;
      item.phase = Math.random() * Math.PI * 2;
      item.mesh.position.set(x, height, item.z);
      item.mesh.visible = true;
      this.activeObjects.push(item);
    }

    return (count - 1) * spawn.itemSpacing;
  }

  _animateItems() {
    const t = this._time;
    for (const obj of this.activeObjects) {
      if (obj.type !== 'item') continue;
      obj.mesh.position.y = obj.y + Math.sin(t * 3 + obj.phase) * 0.12;
    }
  }

  /**
   * Resolves the player against every active object.
   * Returns how many items were picked up, and whether an obstacle was hit.
   */
  collide(player) {
    let collected = 0;
    let crashed = false;

    for (let i = this.activeObjects.length - 1; i >= 0; i--) {
      const obj = this.activeObjects[i];

      if (obj.type === 'obstacle') {
        if (player.hits(obj)) crashed = true;
      } else if (player.canCollect(obj)) {
        collected++;
        this._despawnAt(i);
      }
    }

    return { collected, crashed };
  }
}
