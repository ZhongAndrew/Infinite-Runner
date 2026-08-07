/**
 * Three.js boilerplate: renderer, scene, lights, the follow camera and the
 * responsive framing logic that keeps all three lanes on screen from a
 * portrait phone to an ultrawide monitor.
 */

import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  MathUtils,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';

import { CONFIG } from './config.js';

const SKY_COLOR = 0x8fd3f4;
const GROUND_COLOR = 0x6fbf73;

export class SceneManager {
  constructor(container) {
    this.container = container;

    this.renderer = new WebGLRenderer({
      antialias: window.devicePixelRatio < 1.5,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(this.renderer.domElement);

    this.scene = new Scene();
    this.scene.background = new Color(SKY_COLOR);
    this.scene.fog = new Fog(SKY_COLOR, 60, 175);

    this.camera = new PerspectiveCamera(60, 1, CONFIG.camera.near, CONFIG.camera.far);
    this.scene.add(this.camera);

    this._addLights();
    this._addGround();

    // Smoothed camera target, so the camera eases into lane changes.
    this._camX = 0;
    this._time = 0;

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    this.resize();
  }

  _addLights() {
    const hemi = new HemisphereLight(0xffffff, 0x6b8f5a, 1.05);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);

    // Shadows are deliberately off (mobile perf); cats get a fake blob instead.
    const sun = new DirectionalLight(0xfff3d6, 1.15);
    sun.position.set(-6, 14, -8);
    this.scene.add(sun);
  }

  /**
   * A single oversized grass plane that is re-centred on the player each
   * frame — cheaper than tiling terrain and never visibly repeats thanks to
   * the fog.
   */
  _addGround() {
    const geometry = new PlaneGeometry(400, 600);
    geometry.rotateX(-Math.PI / 2);
    this.ground = new Mesh(geometry, new MeshLambertMaterial({ color: GROUND_COLOR }));
    this.ground.position.y = -0.42;
    this.ground.renderOrder = -1;
    this.scene.add(this.ground);
  }

  add(object) {
    this.scene.add(object);
  }

  /** Snap the camera straight onto the player (used on start / restart). */
  snapTo(player) {
    this._camX = player.x * CONFIG.camera.lateralFollow;
    this._applyCamera(player.z);
  }

  update(player, dt) {
    this._time += dt;

    const cam = CONFIG.camera;
    const targetX = player.x * cam.lateralFollow;
    // Frame-rate independent exponential smoothing.
    this._camX += (targetX - this._camX) * (1 - Math.exp(-cam.smoothing * dt));

    this._applyCamera(player.z);
    this.ground.position.z = player.z + 120;
  }

  _applyCamera(playerZ) {
    const cam = CONFIG.camera;
    this.camera.position.set(this._camX, cam.height, playerZ - cam.back);
    this.camera.lookAt(this._camX * 0.6, cam.lookHeight, playerZ + cam.lookAhead);
  }

  /**
   * Keeps the full track width inside the horizontal frustum by solving for
   * the vertical FOV that satisfies it at the current aspect ratio. Portrait
   * phones end up with a taller FOV, wide screens get clamped to a sane
   * minimum instead of an absurdly narrow one.
   */
  resize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    const halfWidthNeeded = CONFIG.track.width / 2 + 0.6;
    const tanHalfH = halfWidthNeeded / CONFIG.camera.framingDistance;
    const halfV = Math.atan(tanHalfH / aspect);

    this.camera.aspect = aspect;
    this.camera.fov = MathUtils.clamp(
      MathUtils.radToDeg(halfV) * 2,
      CONFIG.camera.minFov,
      CONFIG.camera.maxFov
    );
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  get maxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this.renderer.dispose();
  }
}
