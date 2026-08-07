/**
 * Turns keyboard, mouse and touch events into a single stream of abstract
 * commands: 'left' | 'right' | 'jump' | 'confirm'.
 *
 * Everything downstream (player, game state) only ever sees these commands,
 * so adding a gamepad or on-screen buttons later touches nothing else.
 */

import { CONFIG } from './config.js';

export const COMMAND = {
  LEFT: 'left',
  RIGHT: 'right',
  JUMP: 'jump',
  CONFIRM: 'confirm',
};

export class InputManager {
  constructor(target = window) {
    this.target = target;
    /** Commands buffered since the last drain(); reused, never re-allocated. */
    this._queue = [];

    this._pointer = null; // active touch/mouse gesture
    this._keysDown = new Set();

    this._bind();
  }

  /** Pixel distance for one lane change, scaled to the viewport. */
  get _swipeThreshold() {
    const { swipeThresholdRatio, swipeThresholdMin, swipeThresholdMax } = CONFIG.input;
    const base = Math.min(window.innerWidth, window.innerHeight) * swipeThresholdRatio;
    return Math.min(Math.max(base, swipeThresholdMin), swipeThresholdMax);
  }

  _push(command) {
    // Guard against a stuck listener flooding the buffer.
    if (this._queue.length < 8) this._queue.push(command);
  }

  /** Consumes the buffered commands, calling `fn` once per command. */
  drain(fn) {
    for (let i = 0; i < this._queue.length; i++) fn(this._queue[i]);
    this._queue.length = 0;
  }

  clear() {
    this._queue.length = 0;
    this._pointer = null;
  }

  /* --------------------------------------------------------------- */

  _bind() {
    const t = this.target;

    this._onKeyDown = (event) => {
      if (event.repeat) return;
      switch (event.code) {
        case 'ArrowLeft':
        case 'KeyA':
          this._push(COMMAND.LEFT);
          break;
        case 'ArrowRight':
        case 'KeyD':
          this._push(COMMAND.RIGHT);
          break;
        case 'Space':
        case 'ArrowUp':
        case 'KeyW':
          this._push(COMMAND.JUMP);
          this._push(COMMAND.CONFIRM);
          event.preventDefault();
          break;
        case 'Enter':
        case 'NumpadEnter':
          this._push(COMMAND.CONFIRM);
          break;
        default:
          return;
      }
      this._keysDown.add(event.code);
    };

    this._onKeyUp = (event) => this._keysDown.delete(event.code);

    t.addEventListener('keydown', this._onKeyDown, { passive: false });
    t.addEventListener('keyup', this._onKeyUp);

    // --- Touch ---------------------------------------------------------
    this._onTouchStart = (event) => {
      if (this._pointer) return; // ignore extra fingers
      const touch = event.changedTouches[0];
      this._beginGesture(touch.identifier, touch.clientX, touch.clientY);
    };

    this._onTouchMove = (event) => {
      const touch = this._findTouch(event.changedTouches);
      if (touch) {
        this._moveGesture(touch.clientX, touch.clientY);
        // Stop iOS/Android from scrolling or triggering pull-to-refresh.
        if (event.cancelable) event.preventDefault();
      }
    };

    this._onTouchEnd = (event) => {
      const touch = this._findTouch(event.changedTouches);
      if (touch) this._endGesture(touch.clientX, touch.clientY);
    };

    t.addEventListener('touchstart', this._onTouchStart, { passive: true });
    t.addEventListener('touchmove', this._onTouchMove, { passive: false });
    t.addEventListener('touchend', this._onTouchEnd, { passive: true });
    t.addEventListener('touchcancel', () => (this._pointer = null), { passive: true });

    // --- Mouse (desktop mirrors the touch gestures) ---------------------
    this._onMouseDown = (event) => {
      if (event.button !== 0 || this._pointer) return;
      this._beginGesture('mouse', event.clientX, event.clientY);
    };
    this._onMouseMove = (event) => {
      if (this._pointer?.id === 'mouse') this._moveGesture(event.clientX, event.clientY);
    };
    this._onMouseUp = (event) => {
      if (this._pointer?.id === 'mouse') this._endGesture(event.clientX, event.clientY);
    };

    t.addEventListener('mousedown', this._onMouseDown);
    t.addEventListener('mousemove', this._onMouseMove);
    t.addEventListener('mouseup', this._onMouseUp);

    // Long-press context menu would cancel gestures on some Android builds.
    t.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _findTouch(list) {
    if (!this._pointer) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === this._pointer.id) return list[i];
    }
    return null;
  }

  _beginGesture(id, x, y) {
    this._pointer = {
      id,
      startX: x,
      startY: y,
      lastX: x,
      startTime: performance.now(),
      swiped: false,
    };
  }

  /**
   * A swipe fires one lane change per threshold crossed, and the origin is
   * re-anchored each time so a long drag can chain two lane changes.
   */
  _moveGesture(x, y) {
    const p = this._pointer;
    if (!p) return;

    const threshold = this._swipeThreshold;
    let dx = x - p.lastX;

    while (Math.abs(dx) >= threshold) {
      this._push(dx > 0 ? COMMAND.RIGHT : COMMAND.LEFT);
      p.swiped = true;
      const step = dx > 0 ? threshold : -threshold;
      p.lastX += step;
      dx -= step;
    }
  }

  _endGesture(x, y) {
    const p = this._pointer;
    this._pointer = null;
    if (!p) return;

    const dx = x - p.startX;
    const dy = y - p.startY;
    const elapsed = performance.now() - p.startTime;
    const threshold = this._swipeThreshold;

    // Swipe up is always a jump.
    if (dy < -threshold * 1.2 && Math.abs(dy) > Math.abs(dx)) {
      this._push(COMMAND.JUMP);
      return;
    }

    if (p.swiped && !CONFIG.input.jumpAfterSwipe) return;

    // Tap: released quickly without travelling far.
    const isTap = elapsed <= CONFIG.input.tapMaxDuration && Math.hypot(dx, dy) < threshold;
    if (isTap || CONFIG.input.jumpAfterSwipe) {
      this._push(COMMAND.JUMP);
      this._push(COMMAND.CONFIRM);
    }
  }

  dispose() {
    const t = this.target;
    t.removeEventListener('keydown', this._onKeyDown);
    t.removeEventListener('keyup', this._onKeyUp);
    t.removeEventListener('touchstart', this._onTouchStart);
    t.removeEventListener('touchmove', this._onTouchMove);
    t.removeEventListener('touchend', this._onTouchEnd);
    t.removeEventListener('mousedown', this._onMouseDown);
    t.removeEventListener('mousemove', this._onMouseMove);
    t.removeEventListener('mouseup', this._onMouseUp);
  }
}
