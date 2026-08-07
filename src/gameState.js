/**
 * Game state machine + score bookkeeping.
 *
 *   MENU ──start()──► PLAYING ──gameOver()──► GAME_OVER ──restart()──► PLAYING
 */

import { CONFIG } from './config.js';

export const STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  GAME_OVER: 'gameOver',
};

/** Death freezes input briefly so the killing keypress can't insta-restart. */
const RESTART_LOCKOUT = 0.5;

export class GameState {
  constructor({ onChange } = {}) {
    this.onChange = onChange ?? (() => {});
    this.state = STATE.MENU;
    this.distance = 0;
    this.items = 0;
    this.cats = 1; // the player counts as the first cat
    this.best = this._loadBest();
    this._lockout = 0;
  }

  get isPlaying() {
    return this.state === STATE.PLAYING;
  }

  get canRestart() {
    return this.state === STATE.GAME_OVER && this._lockout <= 0;
  }

  get score() {
    return Math.floor(this.distance * CONFIG.score.perMetre + this.items * CONFIG.score.perItem);
  }

  tick(dt) {
    if (this._lockout > 0) this._lockout -= dt;
  }

  _setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.onChange(next, this);
  }

  reset() {
    this.distance = 0;
    this.items = 0;
    this.cats = 1;
  }

  start() {
    this.reset();
    this._setState(STATE.PLAYING);
  }

  gameOver() {
    if (!this.isPlaying) return;
    this._lockout = RESTART_LOCKOUT;
    if (this.score > this.best) {
      this.best = this.score;
      this._saveBest(this.best);
    }
    this._setState(STATE.GAME_OVER);
  }

  setDistance(metres) {
    this.distance = metres;
  }

  /** @param {boolean} joinedQueue whether the pickup also added a cat */
  collectItem(joinedQueue) {
    this.items++;
    if (joinedQueue) this.cats++;
  }

  /* --------------------- local best score (no cloud) --------------------- */

  _loadBest() {
    try {
      return Number(localStorage.getItem(CONFIG.score.storageKey)) || 0;
    } catch {
      return 0; // private mode / storage disabled
    }
  }

  _saveBest(value) {
    try {
      localStorage.setItem(CONFIG.score.storageKey, String(value));
    } catch {
      /* ignore — the score just won't persist */
    }
  }
}
