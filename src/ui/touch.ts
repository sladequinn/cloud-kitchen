import type { Input } from '../core/input';
import type { TouchMode } from '../game/state';

export type ActionGlyph =
  | 'hand'
  | 'dig'
  | 'plant'
  | 'pick'
  | 'cook'
  | 'serve'
  | 'talk'
  | 'fire'
  | 'rest'
  | 'pet'
  | 'sit'
  | 'stand'
  | 'water'
  | 'sparkle'
  | 'decor'
  | 'net'
  | 'shop';

const ICONS: Record<ActionGlyph, string> = {
  hand: '<path d="M12 19V9a1.4 1.4 0 0 1 2.8 0v4.2M9.2 13V7.6a1.4 1.4 0 0 1 2.8 0V13M14.8 13.5v-3a1.4 1.4 0 0 1 2.8 0v4.8c0 3.7-2.4 6.2-5.9 6.2-3 0-5.1-1.8-6-4.7l-1.3-3.6a1.4 1.4 0 0 1 2.5-1.2L9.2 15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  dig: '<path d="M14.5 5.5 19 10m-1.8-1.8-7.4 7.4m-1.3-1.3 2.6 2.6-3.4 2.5c-1.4 1-3-.6-2-2l2.5-3.4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  plant: '<path d="M12 19v-7m0 0c0-3.5 2.5-6 6-6 0 3.5-2.5 6-6 6Zm0 0c0-3-2-5-5-5 0 3 2 5 5 5Zm-5 7h10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  pick: '<path d="M12 18c-3.5 0-6-2.4-6-5.5 0-3.5 2.8-6.5 6-6.5s6 3 6 6.5c0 3.1-2.5 5.5-6 5.5Zm0-12V3.5m-2 1.8c1-1.3 3-1.3 4 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  cook: '<path d="M5 12h14v3.5A4.5 4.5 0 0 1 14.5 20h-5A4.5 4.5 0 0 1 5 15.5V12Zm-2 0h18M9 8.5c0-1.2 1-1.6 1-2.8M14.5 8.5c0-1.2 1-1.6 1-2.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  serve: '<path d="M4 15h16M5.5 15a6.5 6.5 0 0 1 13 0M12 8.5V6.8m-2 0h4M6 18.5h12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  talk: '<path d="M5.5 6.5h13a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H11l-4.2 3v-3H5.5a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  fire: '<path d="M12 4.5c2.2 2.4 5 5.4 5 9a5 5 0 0 1-10 0c0-1.8.8-3.4 2-4.8.2 1.4 1 2.2 2 2.4-.5-2.2-.2-4.4 1-6.6Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  rest: '<path d="M17.5 14.8A6.5 6.5 0 0 1 9.2 6.5a6.5 6.5 0 1 0 8.3 8.3Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  pet: '<path d="M12 19.2s-6.5-4.1-6.5-8.4A3.8 3.8 0 0 1 12 8.1a3.8 3.8 0 0 1 6.5 2.7c0 4.3-6.5 8.4-6.5 8.4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  sit: '<path d="M6 12h12M7.5 12v6.5M16.5 12v6.5M5 15.5h14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  stand: '<path d="M12 18V6m0 0-4.5 4.5M12 6l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  water: '<path d="M12 4.2c3.2 4.3 5.8 7.3 5.8 10.5a5.8 5.8 0 0 1-11.6 0c0-3.2 2.6-6.2 5.8-10.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  sparkle: '<path d="M12 3.8 14 9.5 19.8 11.5 14 13.5 12 19.2 10 13.5 4.2 11.5 10 9.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  decor: '<path d="M4.5 16.5 15.5 5.5l3 3-11 11H4.5v-3Zm8.5-8.5 3 3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  net: '<path d="M4.5 19.5 12.2 11.8M11 8.5a4.5 4.5 0 1 0 6.4 6.4 4.5 4.5 0 0 0-6.4-6.4Zm5.5 1.5c2 2.4 2.5 5.2 1.2 6.8-1.4 1.6-4.2 1-6.5-1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  shop: '<path d="M4 10h16l-1.4 8.5a1.5 1.5 0 0 1-1.5 1.2H6.9a1.5 1.5 0 0 1-1.5-1.2L4 10Zm1.2-4.5h13.6L20 10H4l1.2-4.5ZM9.5 14h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
};

const RUN_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h10m-7 4h11m-9 4h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m14.5 6 4 3-4 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const BACK_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6 9 12l6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Short, natural button verb and icon inferred from the current world spot label. */
export function classifyAction(label: string): { text: string; glyph: ActionGlyph } {
  const low = label.toLowerCase();
  if (low.startsWith('stand up')) return { text: 'Stand up', glyph: 'stand' };
  if (low.startsWith('water')) return { text: 'Water', glyph: 'water' };
  if (low.startsWith('hot spring')) return { text: 'Spring', glyph: 'water' };
  if (low.startsWith('collect')) return { text: 'Collect', glyph: 'pick' };
  if (low.startsWith('harvest')) return { text: 'Harvest', glyph: 'pick' };
  if (low.startsWith('rake')) return { text: 'Rake', glyph: 'dig' };
  if (low.startsWith('catch')) return { text: 'Catch', glyph: 'net' };
  if (low.startsWith('browse') || low.startsWith('caravan')) return { text: 'Caravan', glyph: 'shop' };
  if (low.startsWith('chat')) return { text: 'Chat', glyph: 'talk' };
  if (low.startsWith('check') || low.startsWith('postbox')) return { text: 'Mail', glyph: 'talk' };
  if (low.startsWith('starlight')) return { text: 'Firepit', glyph: 'fire' };
  if (low.startsWith('intihuatana')) return { text: 'Sun-Stone', glyph: 'sparkle' };
  if (low.startsWith('sun-drying')) return { text: 'Sun rack', glyph: 'sparkle' };
  if (low.startsWith('summit frost')) return { text: 'Frost', glyph: 'sparkle' };
  if (low.startsWith('make an apacheta')) return { text: 'Offer', glyph: 'sparkle' };
  if (low.startsWith('decorate')) return { text: 'Decorate', glyph: 'decor' };
  if (low.startsWith('change') || low.startsWith('wardrobe')) return { text: 'Wardrobe', glyph: 'decor' };
  if (low.startsWith('greet')) return { text: 'Greet', glyph: 'pet' };
  if (low.startsWith('dig')) return { text: 'Dig', glyph: 'dig' };
  if (low.startsWith('plant')) return { text: 'Plant', glyph: 'plant' };
  if (low.startsWith('pick up')) return { text: 'Pick up', glyph: 'pick' };
  if (low.startsWith('pick')) return { text: 'Pick', glyph: 'pick' };
  if (low.startsWith('cook')) return { text: 'Cook', glyph: 'cook' };
  if (low.startsWith('serve')) return { text: 'Serve', glyph: 'serve' };
  if (low.startsWith('taste')) return { text: 'Taste', glyph: 'serve' };
  if (low.startsWith('talk') || low.startsWith('ask')) return { text: 'Talk', glyph: 'talk' };
  if (low.startsWith('light')) return { text: 'Light oven', glyph: 'fire' };
  if (low.startsWith('warm')) return { text: 'Warm', glyph: 'fire' };
  if (low.startsWith('rest at')) return { text: 'Sit', glyph: 'sit' };
  if (low.startsWith('rest')) return { text: 'Rest', glyph: 'rest' };
  if (low.startsWith('pet')) return { text: 'Pet', glyph: 'pet' };
  if (low.startsWith('load')) return { text: 'Load', glyph: 'hand' };
  if (low.startsWith('sit') || low.startsWith('put your feet')) return { text: 'Sit', glyph: 'sit' };
  return { text: label.split(' ').slice(0, 2).join(' '), glyph: 'hand' };
}

/** Tactile mobile thumbstick, hurry toggle, contextual action button, and step-back control. */
export class TouchControls {
  readonly root: HTMLElement;
  private zone: HTMLElement;
  private ring: HTMLElement;
  private knob: HTMLElement;
  private actBtn: HTMLButtonElement;
  private actSvg: SVGSVGElement;
  private actLabel: HTMLElement;
  private runBtn: HTMLButtonElement;
  private backBtn: HTMLButtonElement;
  private input: Input | null = null;
  private mode: TouchMode = 'auto';
  private freeRoam = false;
  private canBack = false;
  private stickId: number | null = null;
  private originX = 0;
  private originY = 0;
  private baseShiftX = 0;
  private baseShiftY = 0;
  private sprinting = false;
  private actKey = '';
  private actFn: (() => void) | null = null;
  private coarseQuery: MediaQueryList | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch-layer';

    // Left thumb zone: generous invisible capture zone + floating analog stick ring.
    this.zone = document.createElement('div');
    this.zone.className = 'touch-zone on';
    this.zone.setAttribute('aria-label', 'Move');

    this.ring = document.createElement('div');
    this.ring.className = 'joy-ring';
    this.ring.innerHTML =
      '<i class="tick n"></i><i class="tick s"></i><i class="tick e"></i><i class="tick w"></i>';

    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.ring.append(this.knob);
    this.zone.append(this.ring);

    // Right thumb zone: Hurry toggle + primary contextual Action button.
    const right = document.createElement('div');
    right.className = 'touch-right';

    this.runBtn = document.createElement('button');
    this.runBtn.type = 'button';
    this.runBtn.className = 'touch-run on';
    this.runBtn.setAttribute('aria-label', 'Hurry');
    this.runBtn.setAttribute('aria-pressed', 'false');
    this.runBtn.innerHTML = `${RUN_ICON}<span>Hurry</span>`;

    this.actBtn = document.createElement('button');
    this.actBtn.type = 'button';
    this.actBtn.className = 'touch-act on idle';
    this.actBtn.setAttribute('aria-label', 'Interact');

    const ns = 'http://www.w3.org/2000/svg';
    this.actSvg = document.createElementNS(ns, 'svg');
    this.actSvg.setAttribute('viewBox', '0 0 24 24');
    this.actSvg.setAttribute('aria-hidden', 'true');
    this.actSvg.innerHTML = ICONS.hand;

    this.actLabel = document.createElement('span');
    this.actLabel.className = 'touch-act-label';
    this.actLabel.textContent = 'Act';

    this.actBtn.append(this.actSvg, this.actLabel);
    right.append(this.runBtn, this.actBtn);

    // Activity cancel ("Step back") button shown when Escape is available during Dig.
    this.backBtn = document.createElement('button');
    this.backBtn.type = 'button';
    this.backBtn.className = 'touch-back on hide';
    this.backBtn.innerHTML = `${BACK_ICON}<span>Step back</span>`;

    this.root.append(this.zone, right);
    host.append(this.root, this.backBtn);

    this.bindStick();
    this.bindButtons();

    if (typeof matchMedia === 'function') {
      this.coarseQuery = matchMedia('(pointer: coarse)');
      this.coarseQuery.addEventListener?.('change', () => this.refresh());
    }
    addEventListener('resize', () => this.refresh());
    addEventListener('blur', () => this.releaseStick());
    this.refresh();
  }

  attach(input: Input) {
    this.input = input;
    input.onTouchSeen = () => this.refresh();
    this.refresh();
  }

  setMode(mode: TouchMode) {
    this.mode = mode;
    this.refresh();
  }

  /** Whether touch controls are currently enabled (used to tailor UI copy & layout). */
  get enabled(): boolean {
    if (this.mode === 'on') return true;
    if (this.mode === 'off') return false;
    return (
      !!this.input?.isTouch ||
      !!this.coarseQuery?.matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      innerWidth <= 860
    );
  }

  /** Show or hide the free-roam thumbstick and action cluster. */
  setFreeRoam(visible: boolean) {
    if (this.freeRoam === visible) return;
    this.freeRoam = visible;
    if (!visible) this.releaseStick();
    this.refresh();
  }

  /** Show or hide the "Step back" button during cancellable activities. */
  setStepBack(visible: boolean) {
    this.canBack = visible;
    this.backBtn.classList.toggle('hide', !(visible && this.enabled));
  }

  /** Update the contextual bottom-right action button for the nearest reachable spot. */
  setAction(label: string | null, act: (() => void) | null) {
    this.actFn = act;
    const active = !!(label && act);
    const key = active ? label : '';
    if (key === this.actKey) return;
    this.actKey = key;
    this.actBtn.classList.toggle('idle', !active);
    this.actBtn.disabled = !active;
    if (active) {
      const { text, glyph } = classifyAction(label);
      this.actSvg.innerHTML = ICONS[glyph];
      this.actLabel.textContent = text;
      this.actBtn.setAttribute('aria-label', label);
    } else {
      this.actSvg.innerHTML = ICONS.hand;
      this.actLabel.textContent = 'Act';
      this.actBtn.setAttribute('aria-label', 'Interact');
    }
  }

  refresh() {
    const on = this.enabled;
    document.body.classList.toggle('touch-ui', on);
    const showFree = on && this.freeRoam;
    this.root.classList.toggle('hide', !showFree);
    this.backBtn.classList.toggle('hide', !(on && this.canBack));
    if (!showFree) this.releaseStick();
  }

  private bindStick() {
    const MAX_R = 46;
    const DEAD = 0.1;

    const updateStick = (clientX: number, clientY: number) => {
      const dx = clientX - this.originX;
      const dy = clientY - this.originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, MAX_R);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      this.knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

      const raw = clamped / MAX_R;
      if (raw < DEAD) {
        this.input?.setVirtualAxis(0, 0);
        return;
      }
      const norm = (raw - DEAD) / (1 - DEAD);
      // Gentle curve gives delicate slow-walk control near center and full stride at the rim.
      const mag = Math.pow(norm, 1.25);
      const ax = (dx / (dist || 1)) * mag;
      const ay = -(dy / (dist || 1)) * mag;
      this.input?.setVirtualAxis(ax, ay);
    };

    this.zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      e.stopPropagation();
      e.preventDefault();
      this.stickId = e.pointerId;
      try {
        this.zone.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }

      // Gently re-center the stick where the thumb landed (clamped within the thumb zone).
      const rect = this.zone.getBoundingClientRect();
      const restX = rect.left + rect.width * 0.44;
      const restY = rect.top + rect.height * 0.56;
      const clampShift = 34;
      this.baseShiftX = Math.max(-clampShift, Math.min(clampShift, e.clientX - restX));
      this.baseShiftY = Math.max(-clampShift, Math.min(clampShift, e.clientY - restY));
      this.originX = restX + this.baseShiftX;
      this.originY = restY + this.baseShiftY;

      this.ring.classList.add('active');
      this.ring.style.transform = `translate3d(${this.baseShiftX.toFixed(1)}px, ${this.baseShiftY.toFixed(1)}px, 0)`;
      updateStick(e.clientX, e.clientY);
    });

    this.zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      e.stopPropagation();
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });

    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      e.stopPropagation();
      this.releaseStick();
    };
    this.zone.addEventListener('pointerup', end);
    this.zone.addEventListener('pointercancel', end);
  }

  private releaseStick() {
    this.stickId = null;
    this.baseShiftX = 0;
    this.baseShiftY = 0;
    this.ring.classList.remove('active');
    this.ring.style.transform = '';
    this.knob.style.transform = '';
    this.input?.setVirtualAxis(0, 0);
  }

  private bindButtons() {
    this.actBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!this.actFn) return;
      this.actBtn.classList.add('press');
      this.actFn();
    });
    const clearAct = (e: PointerEvent) => {
      e.stopPropagation();
      this.actBtn.classList.remove('press');
    };
    this.actBtn.addEventListener('pointerup', clearAct);
    this.actBtn.addEventListener('pointercancel', clearAct);
    this.actBtn.addEventListener('click', (e) => {
      // Keyboard accessibility fallback (Enter/Space on focused button).
      if (e.detail === 0 && this.actFn) this.actFn();
    });

    this.runBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.sprinting = !this.sprinting;
      this.runBtn.classList.toggle('active', this.sprinting);
      this.runBtn.setAttribute('aria-pressed', String(this.sprinting));
      this.input?.setVirtualSprint(this.sprinting);
    });
    this.runBtn.addEventListener('click', (e) => {
      if (e.detail === 0) {
        this.sprinting = !this.sprinting;
        this.runBtn.classList.toggle('active', this.sprinting);
        this.runBtn.setAttribute('aria-pressed', String(this.sprinting));
        this.input?.setVirtualSprint(this.sprinting);
      }
    });

    this.backBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.input?.press('Escape');
    });
    this.backBtn.addEventListener('click', (e) => {
      if (e.detail === 0) this.input?.press('Escape');
    });
  }
}
