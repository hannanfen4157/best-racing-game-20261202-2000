// Keyboard and mouse input: a held-keys set the game reads every frame,
// plus click spots the menus register (buttons are drawn on the canvas, so
// clicks are matched against rectangles the renderer reports).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.clicks = [];
    this.hotspots = [];
    this.canvas = canvas;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.clicks.push({
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      });
    });
  }

  down(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  wasPressed(...codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  /** Driving state for this frame: throttle, brake, steering, boost. */
  drive() {
    const up = this.down('ArrowUp', 'KeyW');
    const downKey = this.down('ArrowDown', 'KeyS');
    const left = this.down('ArrowLeft', 'KeyA');
    const right = this.down('ArrowRight', 'KeyD');
    return {
      throttle: up ? 1 : 0,
      brake: downKey ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      boost: this.down('Space'),
    };
  }

  /** Register a clickable rectangle for this frame; returns its id if hit. */
  hotspot(id, x, y, width, height) {
    this.hotspots.push({ id, x, y, width, height });
  }

  /** The id of a hotspot clicked since the last call, or null. */
  clicked() {
    for (const click of this.clicks) {
      for (const spot of this.hotspots) {
        if (click.x >= spot.x && click.x <= spot.x + spot.width && click.y >= spot.y && click.y <= spot.y + spot.height) {
          this.clicks = [];
          this.hotspots = [];
          return spot.id;
        }
      }
    }
    this.clicks = [];
    this.hotspots = [];
    return null;
  }

  endFrame() {
    this.pressed.clear();
  }
}
