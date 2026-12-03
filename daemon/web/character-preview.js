const FRAME_MS = 1000 / 30;
// The art area of a character frame, as packs store it; a pack thumbnail is this area halved.
const ART_WIDTH = 412;
const ART_HEIGHT = 352;
let engineScript;

function createEngine() {
  engineScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/character-engine.js';
    script.onload = () => {
      if (typeof window.createEngine === 'function') resolve();
      else {
        script.remove();
        reject(new Error('The character renderer is unavailable.'));
      }
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('The character renderer could not be loaded.'));
    };
    document.head.append(script);
  }).catch(error => {
    engineScript = null;
    throw error;
  });
  return engineScript.then(() => {
    if (typeof window.createEngine !== 'function') throw new Error('The character renderer is unavailable.');
    return window.createEngine();
  });
}

export class CharacterPreview {
  constructor(canvas, {loadPack, notify, changed, engineFactory = createEngine}) {
    this.canvas = canvas;
    this.loadPack = loadPack;
    this.notify = notify;
    this.changed = changed;
    this.engineFactory = engineFactory;
    this.character = null;
    this.loaded = null;
    this.loading = null;
    this.engine = null;
    this.enginePromise = null;
    this.abort = null;
    this.generation = 0;
    this.frame = 0;
    this.active = false;
    this.failed = false;
    this.last = 0;
    this.context = null;
    this.image = null;
    this.dirty = false;
    this.appearance = {palette: 0, accessory: 255};
    canvas.hidden = true;
    canvas.dataset.previewState = 'paused';
  }

  setCanvas(canvas) {
    if (this.canvas === canvas) return;
    this.stop();
    this.canvas = canvas;
    this.context = null;
    this.image = null;
    if (!this.loading) this.failed = false;
    canvas.hidden = true;
    canvas.dataset.previewState = this.failed ? 'error' : 'paused';
  }

  update(character, active, appearance = this.appearance) {
    const wasActive = this.active;
    const changedAppearance = appearance.palette !== this.appearance.palette
      || appearance.accessory !== this.appearance.accessory;
    this.appearance = appearance;
    if (changedAppearance && this.engine?._ac_appearance) {
      this.engine._ac_appearance(appearance.palette, appearance.accessory);
      this.dirty = true;
    }
    if (character !== this.character) {
      this.stop();
      this.abort?.abort();
      this.generation++;
      this.character = character;
      this.loaded = null;
      this.loading = null;
      this.failed = false;
      this.context = null;
      this.image = null;
    }
    this.active = Boolean(character && active);
    if (!this.active) {
      this.stop();
      return Promise.resolve(false);
    }
    if (!wasActive && this.failed && !this.loading) this.failed = false;
    if (this.loaded === character) {
      return Promise.resolve(this.start());
    }
    if (!this.loading && !this.failed) {
      const generation = this.generation;
      this.loading = this.load(character, generation).finally(() => {
        if (generation === this.generation) {
          this.loading = null;
          this.abort = null;
        }
      });
    }
    return this.loading ?? Promise.resolve(false);
  }

  async load(character, generation) {
    const abort = new AbortController();
    this.abort = abort;
    this.canvas.dataset.previewState = 'loading';
    try {
      this.enginePromise ??= Promise.resolve().then(() => this.engineFactory()).catch(error => {
        this.enginePromise = null;
        throw error;
      });
      const [engine, data] = await Promise.all([this.enginePromise, this.loadPack(character, abort.signal)]);
      if (generation !== this.generation || abort.signal.aborted) return false;
      const bytes = new Uint8Array(data);
      const at = engine._ac_reserve(bytes.length);
      if (!at) throw new Error('The character renderer has no room for this pack.');
      // Reserving can grow WebAssembly memory, so read HEAPU8 only afterward.
      engine.HEAPU8.set(bytes, at);
      if (!engine._ac_load_reserved((Math.random() * 0xffffffff) >>> 0))
        throw new Error(engine.UTF8ToString(engine._ac_error()) || 'The character pack is invalid.');
      this.engine = engine;
      this.context = null;
      this.image = null;
      engine._ac_mode(0, 0);
      engine._ac_appearance?.(this.appearance.palette, this.appearance.accessory);
      this.loaded = character;
      this.dirty = true;
      if (this.active) return this.start();
      this.canvas.dataset.previewState = 'paused';
      return true;
    } catch (error) {
      if (generation !== this.generation || abort.signal.aborted) return false;
      this.fail(error);
      return false;
    }
  }

  show(visible) {
    const changed = this.canvas.hidden === visible;
    this.canvas.hidden = !visible;
    if (changed) this.changed();
  }

  start() {
    if (this.frame) return true;
    if (!this.active || !this.loaded) return false;
    this.last = performance.now();
    this.dirty = true;
    if (!this.context) {
      try {
        this.context = this.canvas.getContext('2d', {alpha: false});
        if (!this.context) throw new Error('This window cannot display the character animation.');
        this.canvas.width = this.canvas.height = this.engine._ac_display();
        this.image = this.context.createImageData(this.engine._ac_width(), this.engine._ac_height());
      } catch (error) {
        this.fail(error);
        return false;
      }
    }
    if (!this.paint(0)) return false;
    this.canvas.dataset.previewState = 'playing';
    this.show(true);
    this.frame = requestAnimationFrame(now => this.tick(now));
    return true;
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.canvas.dataset.previewState = this.failed ? 'error' : 'paused';
    this.show(false);
  }

  tick(now) {
    this.frame = 0;
    if (!this.active || !this.loaded) return;
    if (now - this.last >= FRAME_MS - 2) {
      const seconds = Math.min(.25, (now - this.last) / 1000);
      this.last = now;
      if (!this.paint(seconds)) return;
    }
    this.frame = requestAnimationFrame(next => this.tick(next));
  }

  paint(seconds) {
    try {
      const engine = this.engine;
      const pixels = engine._ac_frame(seconds, 0);
      if (!pixels) throw new Error(engine.UTF8ToString(engine._ac_error()) || 'The character renderer stopped.');
      if (this.dirty || engine._ac_changed()) {
        // Device frames use only opaque or zero-alpha pixels; no alpha conversion is needed.
        this.image.data.set(engine.HEAPU8.subarray(pixels, pixels + this.image.data.length));
        this.context.putImageData(this.image, engine._ac_frame_x(), 0);
        this.dirty = false;
      }
      return true;
    } catch (error) {
      this.fail(error);
      return false;
    }
  }

  fail(error) {
    this.failed = true;
    this.loaded = null;
    this.stop();
    this.notify(`The character animation could not start: ${error.message} A still preview is used when available.`, 'error');
  }
}

// An engine frame (RGBA) framed like a pack thumbnail (thumbnail_png in tools/character_pack.py):
// the visible pixels in the middle of the art area, then, at scale 2, each 2x2 block averaged.
// Pixels outside the round display are transparent, and count as black.
export function stillPixels(rgba, width, height, scale = 2) {
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (rgba[at + 3] && (rgba[at] || rgba[at + 1] || rgba[at + 2])) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  const dx = right < 0 ? 0 : Math.floor((ART_WIDTH - (right - left + 1)) / 2) - left;
  const dy = right < 0 ? 0 : Math.floor((ART_HEIGHT - (bottom - top + 1)) / 2) - top;
  const stillWidth = ART_WIDTH / scale, stillHeight = ART_HEIGHT / scale, samples = scale * scale;
  const pixels = new Uint8ClampedArray(stillWidth * stillHeight * 4);
  for (let y = 0; y < stillHeight; y++) {
    for (let x = 0; x < stillWidth; x++) {
      let red = 0, green = 0, blue = 0;
      for (let sy = 0; sy < scale; sy++) {
        const fy = y * scale + sy - dy;
        if (fy < 0 || fy >= height) continue;
        for (let sx = 0; sx < scale; sx++) {
          const fx = x * scale + sx - dx;
          const source = (fy * width + fx) * 4;
          if (fx < 0 || fx >= width || !rgba[source + 3]) continue;
          red += rgba[source];
          green += rgba[source + 1];
          blue += rgba[source + 2];
        }
      }
      const target = (y * stillWidth + x) * 4;
      pixels[target] = Math.floor(red / samples);
      pixels[target + 1] = Math.floor(green / samples);
      pixels[target + 2] = Math.floor(blue / samples);
      pixels[target + 3] = 255;
    }
  }
  return {pixels, width: stillWidth, height: stillHeight};
}

// Still images of a character's first idle frame in a chosen look, from the engine that the
// desktop app and the setup preview use. One engine draws them, one at a time.
export class CharacterStill {
  constructor({loadPack, engineFactory = createEngine}) {
    this.loadPack = loadPack;
    this.engineFactory = engineFactory;
    this.engine = null;
    this.pack = null;
    this.queue = Promise.resolve();
  }

  // A PNG data URL. `appearance` holds the engine's palette and accessory numbers; at scale 2 the
  // still is the size of a pack thumbnail, and the default look is the same as the thumbnail.
  render(character, revision, appearance, scale = 2) {
    const drawn = this.queue.then(() => this.draw(character, revision, appearance, scale));
    this.queue = drawn.catch(() => {});
    return drawn;
  }

  async draw(character, revision, appearance, scale) {
    this.engine ??= Promise.resolve().then(() => this.engineFactory()).catch(error => {
      this.engine = null;
      throw error;
    });
    const key = `${character}:${revision}`;
    if (this.pack?.key !== key) {
      const bytes = Promise.resolve().then(() => this.loadPack(character)).then(data => new Uint8Array(data));
      this.pack = {key, bytes};
      bytes.catch(() => {
        if (this.pack?.bytes === bytes) this.pack = null;
      });
    }
    const [engine, bytes] = await Promise.all([this.engine, this.pack.bytes]);
    const at = engine._ac_reserve(bytes.length);
    if (!at) throw new Error('The character renderer has no room for this pack.');
    engine.HEAPU8.set(bytes, at);
    // A new load starts the motion again, so the frame is the first idle pose for any seed.
    if (!engine._ac_load_reserved(1))
      throw new Error(engine.UTF8ToString(engine._ac_error()) || 'The character pack is invalid.');
    engine._ac_mode(0, 0);
    if (!engine._ac_appearance(appearance.palette, appearance.accessory))
      throw new Error('The character renderer cannot show this look.');
    const frame = engine._ac_frame(0, 0);
    if (!frame) throw new Error(engine.UTF8ToString(engine._ac_error()) || 'The character renderer stopped.');
    const width = engine._ac_width(), height = engine._ac_height();
    const still = stillPixels(engine.HEAPU8.subarray(frame, frame + width * height * 4), width, height, scale);
    const canvas = document.createElement('canvas');
    canvas.width = still.width;
    canvas.height = still.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This window cannot draw the character.');
    context.putImageData(new ImageData(still.pixels, still.width, still.height), 0, 0);
    return canvas.toDataURL('image/png');
  }
}
