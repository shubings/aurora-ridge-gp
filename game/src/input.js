// Keyboard, mouse and touch input. The game reads a plain state object each
// step; menus register clickable rectangles that clicks are tested against.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.touchSteer = 0;
    this.touchGas = false;
    this.buttons = [];
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('mousemove', (e) => this.setMouse(e));
    canvas.addEventListener('mousedown', (e) => { this.setMouse(e); this.mouse.down = true; this.mouse.clicked = true; });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('touchstart', (e) => this.setTouch(e), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.setTouch(e), { passive: false });
    canvas.addEventListener('touchend', () => { this.touchSteer = 0; this.touchGas = false; this.mouse.down = false; });
  }

  setMouse(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = (e.clientX - r.left) * (this.canvas.width / r.width);
    this.mouse.y = (e.clientY - r.top) * (this.canvas.height / r.height);
  }

  setTouch(e) {
    e.preventDefault();
    const t = e.touches[0];
    if (!t) return;
    const r = this.canvas.getBoundingClientRect();
    const x = (t.clientX - r.left) * (this.canvas.width / r.width);
    const y = (t.clientY - r.top) * (this.canvas.height / r.height);
    this.mouse.x = x; this.mouse.y = y; this.mouse.down = true; this.mouse.clicked = true;
    this.touchSteer = x < this.canvas.width / 2 ? -1 : 1;
    this.touchGas = y < this.canvas.height * 0.6;
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  pressed(code) {
    const hit = this.keys.has(code);
    if (hit) this.keys.delete(code);
    return hit;
  }

  // Driving axes: steer -1..1, throttle -1 (brake) .. 1 (gas).
  axes(playerX) {
    let steer = 0;
    if (this.down('ArrowLeft', 'KeyA')) steer -= 1;
    if (this.down('ArrowRight', 'KeyD')) steer += 1;
    if (this.touchSteer) steer = this.touchSteer;
    if (this.mouse.down && !this.touchSteer) {
      const target = (this.mouse.x / this.canvas.width - 0.5) * 2.4;
      steer = Math.max(-1, Math.min(1, target - playerX * 0.6));
    }
    let throttle = 0;
    if (this.down('ArrowUp', 'KeyW') || this.touchGas) throttle = 1;
    if (this.down('ArrowDown', 'KeyS')) throttle = -1;
    return {
      steer,
      throttle,
      drift: this.down('Space'),
      nitro: this.down('ShiftLeft', 'ShiftRight', 'KeyF'),
    };
  }

  // Menus: call each frame with the buttons on screen; returns the id clicked.
  pollButtons(buttons) {
    this.buttons = buttons;
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    for (const b of buttons) {
      if (this.mouse.x >= b.x && this.mouse.x <= b.x + b.w && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  hoverId() {
    for (const b of this.buttons) {
      if (this.mouse.x >= b.x && this.mouse.x <= b.x + b.w && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }
}
