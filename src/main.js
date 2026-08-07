/**
 * Entry point: wires the modules together and drives the requestAnimationFrame
 * loop. All gameplay rules live in the modules; this file only orchestrates.
 */

import './style.css';

import { CONFIG } from './config.js';
import { FollowerChain } from './followers.js';
import { GameState, STATE } from './gameState.js';
import { Hud } from './hud.js';
import { COMMAND, InputManager } from './input.js';
import { Player } from './player.js';
import { SceneManager } from './scene.js';
import { Spawner } from './spawner.js';

const container = document.getElementById('game-root');

let sceneManager;
try {
  sceneManager = new SceneManager(container);
} catch (error) {
  console.error(error);
  container.innerHTML =
    '<p style="padding:2rem;text-align:center;color:#123">' +
    '這個瀏覽器無法啟動 WebGL,請改用較新的瀏覽器。</p>';
  throw error;
}

const player = new Player(sceneManager.scene);
const spawner = new Spawner(sceneManager);
const followers = new FollowerChain(sceneManager.scene);
const input = new InputManager(window);

const gameState = new GameState({
  onChange: (state) => {
    if (state === STATE.PLAYING) hud.showPlaying();
    else if (state === STATE.GAME_OVER) hud.showGameOver(gameState);
    else hud.showMenu();
  },
});

const hud = new Hud({
  onStart: startRun,
  onRestart: startRun,
});

hud.showMenu();
sceneManager.snapTo(player);

/** Full reset of every subsystem, then straight into PLAYING. */
function startRun() {
  if (gameState.state === STATE.GAME_OVER && !gameState.canRestart) return;

  player.reset();
  spawner.reset(player.z);
  followers.reset(player);
  sceneManager.snapTo(player);
  input.clear();

  gameState.start();
  hud.update(gameState);
}

function handleInput() {
  input.drain((command) => {
    if (gameState.isPlaying) {
      if (command === COMMAND.LEFT) player.moveLane(-1);
      else if (command === COMMAND.RIGHT) player.moveLane(1);
      else if (command === COMMAND.JUMP) player.jump();
      return;
    }

    if (command !== COMMAND.CONFIRM) return;
    if (gameState.state === STATE.MENU || gameState.canRestart) startRun();
  });
}

function step(dt) {
  player.update(dt);
  spawner.update(dt, player);

  const { collected, crashed } = spawner.collide(player);
  for (let i = 0; i < collected; i++) {
    // Past the cap, a fish is worth points only — the queue stops growing.
    gameState.collectItem(followers.add());
  }

  followers.update(dt, player);
  gameState.setDistance(player.distance);
  hud.update(gameState);

  if (crashed) {
    player.kill();
    gameState.gameOver();
  }
}

let lastTime = performance.now();

function frame(now) {
  requestAnimationFrame(frame);

  const dt = Math.min((now - lastTime) / 1000, CONFIG.maxDelta);
  lastTime = now;

  gameState.tick(dt);
  handleInput();

  if (gameState.isPlaying) step(dt);

  sceneManager.update(player, dt);
  sceneManager.render();
}

// Handy for tweaking values from the devtools console during development.
window.__catRunner = { player, spawner, followers, gameState, sceneManager, CONFIG };

// Coming back from a background tab must not produce a giant delta.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lastTime = performance.now();
});

requestAnimationFrame(frame);
