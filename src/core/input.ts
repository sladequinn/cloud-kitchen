export interface Drag {
  x: number;
  y: number;
  dx: number;
  dy: number;
  down: boolean;
  /** True only on the frame the button went down. */
  pressed: boolean;
  released: boolean;
  moved: number;
  /** True when the active pointer is a touch contact. */
  touch: boolean;
}

/** Keyboard, pointer, multi-touch pinch, and virtual mobile controls, polled once per frame. */
export class Input {
  readonly held = new Set<string>();
  readonly pointer: Drag = { x: 0, y: 0, dx: 0, dy: 0, down: false, pressed: false, released: false, moved: 0, touch: false };
  wheel = 0;
  /** True once touch capability or a touch event is observed. */
  isTouch: boolean;
  private hits = new Set<string>();
  private pend = { dx: 0, dy: 0, pressed: false, released: false, wheel: 0 };
  private touches = new Map<number, { x: number; y: number }>();
  private primaryId: number | null = null;
  private pinchDist: number | null = null;
  private virtualAxis = { x: 0, y: 0 };
  private virtualSprint = false;
  enabled = true;
  onTouchSeen: (() => void) | null = null;

  constructor(target: HTMLElement) {
    this.isTouch =
      (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).matches?.('input, select, textarea')) return;
      const k = e.code;
      if (!e.repeat) this.hits.add(k);
      this.held.add(k);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k) && !(e.target as HTMLElement).closest?.('button')) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => {
      this.held.clear();
      this.pointer.down = false;
      this.touches.clear();
      this.primaryId = null;
      this.pinchDist = null;
      this.virtualAxis.x = 0;
      this.virtualAxis.y = 0;
    });

    const markTouch = () => {
      if (!this.isTouch) {
        this.isTouch = true;
        this.onTouchSeen?.();
      }
    };

    target.addEventListener('pointerdown', (e) => {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        /* ignore synthetic pointer capture failure */
      }
      (document.activeElement as HTMLElement | null)?.blur?.();

      if (e.pointerType === 'touch') {
        markTouch();
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size === 1) {
          this.primaryId = e.pointerId;
          this.pinchDist = null;
          this.pointer.x = e.clientX;
          this.pointer.y = e.clientY;
          this.pointer.down = true;
          this.pointer.touch = true;
          this.pointer.moved = 0;
          this.pend.pressed = true;
        } else if (this.touches.size >= 2) {
          // Switch cleanly to two-finger pinch-to-zoom without jerking single-finger look.
          const pts = [...this.touches.values()];
          this.pinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
          this.pointer.down = false;
        }
        return;
      }

      this.primaryId = e.pointerId;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.down = true;
      this.pointer.touch = false;
      this.pointer.moved = 0;
      this.pend.pressed = true;
    });

    target.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        if (!this.touches.has(e.pointerId)) return;
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size >= 2) {
          const pts = [...this.touches.values()];
          const d = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
          if (this.pinchDist !== null && d > 8) {
            // Positive wheel zooms out, negative zooms in.
            this.pend.wheel += (this.pinchDist - d) / 42;
          }
          this.pinchDist = d;
          return;
        }
        if (e.pointerId !== this.primaryId) return;
      } else if (this.primaryId !== null && e.pointerId !== this.primaryId && this.pointer.down) {
        return;
      }

      this.pend.dx += e.clientX - this.pointer.x;
      this.pend.dy += e.clientY - this.pointer.y;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    });

    const up = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touches.delete(e.pointerId);
        if (this.touches.size < 2) this.pinchDist = null;
        if (this.touches.size === 1) {
          // Smoothly hand primary control to the remaining finger without jumping deltas.
          const [id, pt] = [...this.touches.entries()][0]!;
          this.primaryId = id;
          this.pointer.x = pt.x;
          this.pointer.y = pt.y;
          this.pointer.down = true;
          this.pointer.moved = 4;
          return;
        }
        if (this.touches.size === 0) {
          this.primaryId = null;
          if (this.pointer.down) this.pend.released = true;
          this.pointer.down = false;
        }
        return;
      }

      if (e.pointerId === this.primaryId) this.primaryId = null;
      if (this.pointer.down) this.pend.released = true;
      this.pointer.down = false;
    };

    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('wheel', (e) => {
      this.pend.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
  }

  /** Set analog movement vector from the virtual thumbstick (-1..1). */
  setVirtualAxis(x: number, y: number) {
    const l = Math.hypot(x, y);
    if (l > 1) {
      this.virtualAxis.x = x / l;
      this.virtualAxis.y = y / l;
    } else {
      this.virtualAxis.x = x;
      this.virtualAxis.y = y;
    }
  }

  setVirtualSprint(on: boolean) {
    this.virtualSprint = on;
  }

  /** Trigger a one-frame virtual button press (e.g. 'KeyE', 'Escape'). */
  press(code: string) {
    this.hits.add(code);
  }

  get sprinting(): boolean {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.virtualSprint;
  }

  begin() {
    const p = this.pointer;
    p.dx = this.pend.dx;
    p.dy = this.pend.dy;
    p.pressed = this.pend.pressed;
    p.released = this.pend.released;
    this.wheel = this.pend.wheel;
    if (p.down) p.moved += Math.hypot(p.dx, p.dy);
    this.pend = { dx: 0, dy: 0, pressed: false, released: false, wheel: 0 };
  }

  end() {
    this.hits.clear();
    this.wheel = 0;
  }

  hit(...codes: string[]): boolean {
    return codes.some((c) => this.hits.has(c));
  }

  use(...codes: string[]): boolean {
    const h = this.hit(...codes);
    for (const c of codes) this.hits.delete(c);
    return h;
  }

  axis(): { x: number; y: number } {
    const h = this.held;
    const kx = (h.has('KeyD') || h.has('ArrowRight') ? 1 : 0) - (h.has('KeyA') || h.has('ArrowLeft') ? 1 : 0);
    const ky = (h.has('KeyW') || h.has('ArrowUp') ? 1 : 0) - (h.has('KeyS') || h.has('ArrowDown') ? 1 : 0);
    if (kx || ky) {
      const l = Math.hypot(kx, ky) || 1;
      return { x: kx / l, y: ky / l };
    }
    return { x: this.virtualAxis.x, y: this.virtualAxis.y };
  }
}
