/**
 * Thin wrapper over the DOM overlay declared in index.html: the live score
 * readout plus the start and game-over screens.
 *
 * Kept as plain DOM rather than canvas text so it stays crisp on every DPR
 * and costs the render loop nothing.
 */

import { CONFIG } from './config.js';

export class Hud {
  constructor({ onStart, onRestart }) {
    this.el = {
      hud: document.getElementById('hud'),
      score: document.getElementById('hud-score'),
      items: document.getElementById('hud-items'),
      cats: document.getElementById('hud-cats'),
      screenStart: document.getElementById('screen-start'),
      screenOver: document.getElementById('screen-over'),
      resultScore: document.getElementById('result-score'),
      resultDistance: document.getElementById('result-distance'),
      resultItems: document.getElementById('result-items'),
      resultCats: document.getElementById('result-cats'),
      resultBest: document.getElementById('result-best'),
      btnStart: document.getElementById('btn-start'),
      btnRestart: document.getElementById('btn-restart'),
    };

    this.el.btnStart.addEventListener('click', onStart);
    this.el.btnRestart.addEventListener('click', onRestart);

    // Cached so we only touch the DOM when a value actually changes.
    this._last = { score: -1, items: -1, cats: -1 };
  }

  showMenu() {
    toggle(this.el.screenStart, true);
    toggle(this.el.screenOver, false);
    this.el.hud.classList.add('is-hidden');
  }

  showPlaying() {
    toggle(this.el.screenStart, false);
    toggle(this.el.screenOver, false);
    this.el.hud.classList.remove('is-hidden');
  }

  showGameOver(state) {
    toggle(this.el.screenStart, false);
    toggle(this.el.screenOver, true);
    this.el.hud.classList.add('is-hidden');

    this.el.resultScore.textContent = String(state.score);
    this.el.resultDistance.textContent = `${Math.floor(state.distance)} m`;
    this.el.resultItems.textContent = String(state.items);
    this.el.resultCats.textContent = `${state.cats} / ${CONFIG.followers.max + 1}`;
    this.el.resultBest.textContent = String(state.best);
  }

  update(state) {
    const score = state.score;
    if (score !== this._last.score) {
      this.el.score.textContent = String(score);
      this._last.score = score;
    }
    if (state.items !== this._last.items) {
      this.el.items.textContent = String(state.items);
      this._last.items = state.items;
    }
    if (state.cats !== this._last.cats) {
      this.el.cats.textContent = String(state.cats);
      this._last.cats = state.cats;
    }
  }
}

function toggle(element, visible) {
  element.classList.toggle('is-hidden', !visible);
}
