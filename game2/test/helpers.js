'use strict';
/* 單元測試共用：在隔離 VM 中載入與瀏覽器相同的腳本，不共用全域狀態。 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeCtx(cv) {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(target, key) {
      if (key === 'canvas') return cv;
      if (key === 'measureText') return text => ({ width: String(text).length * 12 });
      if (['createLinearGradient', 'createRadialGradient', 'createPattern'].includes(key)) return () => gradient;
      if (key in target) return target[key];
      return () => undefined;
    },
    set(target, key, value) { target[key] = value; return true; }
  });
}
function makeCanvas(width = 300, height = 150) {
  const listeners = Object.create(null);
  const canvas = { width, height, style: {}, dataset: {} };
  canvas.getContext = () => makeCtx(canvas);
  canvas.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
  canvas.emit = (type, event = {}) => {
    for (const fn of listeners[type] || []) fn({ preventDefault() {}, ...event });
  };
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540 });
  return canvas;
}

function createGame() {
  const root = path.join(__dirname, '..');
  const gameCanvas = makeCanvas(960, 540);
  const listeners = Object.create(null);
  const storage = Object.create(null);
  const buttons = ['left', 'right', 'down', 'jump', 'fire', 'dash', 'pause'].map(k => {
    const handlers = Object.create(null);
    return {
      dataset: { k }, style: {},
      addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
      setPointerCapture() {},
      emit(type, pointerId = 1) {
        for (const fn of handlers[type] || []) fn({ pointerId, preventDefault() {} });
      }
    };
  });
  const sandbox = {
    console,
    queueMicrotask,
    setTimeout,
    clearTimeout,
    document: {
      getElementById: id => id === 'game' ? gameCanvas : null,
      createElement: tag => tag === 'canvas' ? makeCanvas() : { style: {}, dataset: {} },
      querySelectorAll: selector => selector === '.tbtn' ? buttons : []
    },
    localStorage: {
      getItem: key => Object.hasOwn(storage, key) ? storage[key] : null,
      setItem: (key, value) => { storage[key] = String(value); },
      removeItem: key => { delete storage[key]; }
    },
    requestAnimationFrame: () => 0,
    __SMOKE__: 1
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
  sandbox.Image = class {
    constructor() { this.width = 300; this.height = 300; }
    set src(_) { queueMicrotask(() => this.onload?.()); }
  };
  const context = vm.createContext(sandbox);
  for (const file of ['core.js', 'audio.js', 'art.js', 'navigation.js', 'monkey_frames.js', 'monkey.js', 'entities.js', 'level.js', 'game.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: path.join(root, 'js', file) });
  }
  const g = expression => vm.runInContext(expression, context);
  return {
    context, g, canvas: gameCanvas, storage, listeners, buttons,
    Game: g('Game'), Input: g('Input'), A: g('A'),
    touch(key, type = 'pointerdown', pointerId = 1) {
      const button = buttons.find(b => b.dataset.k === key);
      if (!button) throw new Error(`Unknown touch button: ${key}`);
      button.emit(type, pointerId);
    },
    emit(type, event = {}) {
      for (const fn of listeners[type] || []) fn({ preventDefault() {}, repeat: false, ...event });
    },
    reset(stage = 0, seed = 424242) {
      this.Input.reset();
      this.Game.startRun();
      this.Game.seed = seed;
      this.Game.beginStage(stage);
      this.Game.run.hearts = this.Game.run.maxHearts;
      this.Input.reset();
      return this.Game;
    },
    key(code, down = true) { this.emit(down ? 'keydown' : 'keyup', { code }); }
  };
}

function noFx(Game) {
  Game.burst = () => {};
  Game.confetti = () => {};
  Game.float = () => {};
  Game.shake = () => {};
  Game.flash = () => {};
}
module.exports = { createGame, makeCanvas, makeCtx, noFx };
