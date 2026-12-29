import './style.css';
import {
  allUnlockables,
  BLESSINGS,
  COOK_CATALOG,
  CRITTERS,
  dailyStampsFor,
  DECOR_CATALOG,
  DISHES,
  garnishById,
  HERBS,
  isCaravanDay,
  isFestivalNight,
  isGrowableTuber,
  isStyleUnlocked,
  isTuber,
  LIFETIME_STAMPS,
  nameOf,
  NOOK_RUGS,
  NOOK_SHELVES,
  NOOK_STAGES,
  NOOK_TROPHIES,
  nookSlotsForStage,
  nookTrophyById,
  seasonOf,
  TUBERS,
  tuber,
  unlockHint,
  type CaravanItem,
  type CookCategory,
  type Critter,
  type DecorCategory,
  type DecorOption,
  type Dish,
  type StepKind,
} from '../content';
import {
  type CookLook,
  type DecorState,
  type GameState,
  type NookRugId,
  type NookShelfId,
  type NookState,
  pantry,
  type Quality,
  type Settings,
  type TouchMode,
} from '../game/state';
import { PLOTS } from '../world/layout';
import type * as THREE from 'three';
import { TouchControls } from './touch';

type Child = Node | string | null | undefined | false;
export function h(tag: string, cls = '', ...kids: Child[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}
export function button(cls: string, label: string, act: () => void, key?: string): HTMLButtonElement {
  const b = h('button', `on ${cls}`, label) as HTMLButtonElement;
  b.type = 'button';
  if (key) b.append(h('kbd', '', key));
  b.onclick = (e) => {
    e.stopPropagation();
    b.blur();
    act();
  };
  return b;
}
const html = (s: string) => {
  const t = document.createElement('template');
  t.innerHTML = s;
  return t.content.firstElementChild as HTMLElement;
};

export interface JournalGuest {
  id: string;
  name: string;
  kind: string;
  intro: string;
  story: string[];
}
export interface CookPick {
  parts: string[];
}
export const levelNames = ['the warm first terrace', 'the second terrace', 'the third terrace', 'the kitchen terrace', 'the fifth terrace', 'the high sixth terrace', 'the top beds', 'the summit'];

export class UI {
  readonly root: HTMLElement;
  readonly touch: TouchControls;
  icons = new Map<string, string>();
  onKeyAct: (() => void) | null = null;
  private hud = h('div', 'hud hide');
  private dial = h('div', 'dial');
  private dialText = h('div');
  private sunMark: SVGCircleElement;
  private basket = h('div', 'basket');
  private promptEl = h('button', 'prompt on hide');
  private toasts = h('div', 'toasts');
  private toolEl = h('div', 'tool hide');
  private layer = h('div');
  private loadEl = h('div', 'load', 'Lighting the stove…');
  private fpsEl = h('div', 'fps hide');
  private basketKey = '';
  private dialKey = '';
  private toolKey = '';
  /** Number of open blocking panels. */
  modal: HTMLElement | null = null;
  openJournal: () => void = () => {};
  openSettings: () => void = () => {};
  openDecorate: () => void = () => {};
  openWardrobe: () => void = () => {};
  openNook: () => void = () => {};
  onVoice: ((who: string, idx: number) => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    const svg = html(`<svg viewBox="0 0 66 40"><path d="M4 34 A29 29 0 0 1 62 34" fill="none" stroke="#efe2c4" stroke-width="2.6" stroke-dasharray="3 4"/><path d="M1 37 L18 28 L27 33 L41 24 L65 37 Z" fill="#131722" stroke="#efe2c4" stroke-width="2.4" stroke-linejoin="miter"/><circle r="6.8" fill="#c9682e" stroke="#131722" stroke-width="2.2"/></svg>`);
    this.sunMark = svg.querySelector('circle')!;
    this.dial.append(svg, this.dialText);
    const corner = h('div', 'corner', button('', 'Journal', () => this.openJournal(), 'J'), button('', 'Settings', () => this.openSettings(), 'Esc'));
    this.hud.append(this.dial, corner, this.basket);
    this.promptEl.onclick = () => this.onKeyAct?.();
    root.append(this.hud, this.promptEl, this.toolEl, this.toasts);
    this.touch = new TouchControls(root);
    root.append(this.layer, this.fpsEl, this.loadEl);
  }

  loaded() {
    this.loadEl.classList.add('hide');
  }
  showHud(v: boolean) {
    this.hud.classList.toggle('hide', !v);
  }
  setTime(day: number, hour: number, phase: string) {
    const label = hour < 5 ? 'Deep night' : hour < 7.4 ? 'First light' : hour < 11 ? 'Morning' : hour < 14 ? 'Midday' : hour < 16.4 ? 'Afternoon' : hour < 18 ? 'Golden hour' : hour < 19.3 ? 'Dusk' : hour < 22 ? 'Lantern hours' : 'Late, and in no hurry';
    const night = hour > 18.6 || hour < 5.6;
    const t = night ? (((hour + 24 - 18.6) % 24) / 11) : (hour - 5.6) / 13;
    const a = Math.PI * (1 - Math.min(1, Math.max(0, t)));
    this.sunMark.setAttribute('cx', (33 + Math.cos(a) * 29).toFixed(1));
    this.sunMark.setAttribute('cy', (34 - Math.sin(a) * 29).toFixed(1));
    const season = seasonOf(day);
    const fest = isFestivalNight(day) && (hour >= 17.4 || phase !== 'day');
    const sub = fest ? `${label} · Lantern Festival` : label;
    const k = `${day}|${season.id}|${sub}|${night}`;
    if (k === this.dialKey) return;
    this.dialKey = k;
    this.sunMark.setAttribute('fill', night ? '#efe2c4' : '#c9682e');
    this.dialText.replaceChildren(h('b', '', `Day ${day}`), h('span', '', `${season.name} · ${sub}`));
  }
  setBasket(s: GameState) {
    const k = `${JSON.stringify(s.basket)}|${s.water}`;
    if (k === this.basketKey) return;
    this.basketKey = k;
    const kids: HTMLElement[] = [];
    if (s.water > 0) {
      const pill = h('div', 'water-pill');
      pill.title = 'Watering gourd (refill at the hot spring)';
      pill.append(
        html(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c3.2 4.4 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.8-6.6 6-11Z" fill="currentColor"/></svg>`),
        h('span', '', `${s.water}/5`),
      );
      kids.push(pill);
    }
    for (const [id, n] of Object.entries(s.basket)) {
      const e = h('div', 'it');
      const img = document.createElement('img');
      img.src = this.icons.get(id) ?? '';
      img.alt = nameOf(id);
      e.title = nameOf(id);
      e.append(img, h('i', '', `×${n}`));
      kids.push(e);
    }
    this.basket.replaceChildren(...kids);
  }

  prompt(p: { label: string; sub?: string; passive?: boolean; key?: string } | null, at?: THREE.Vector3, cam?: THREE.Camera) {
    if (!p || !at || !cam) {
      this.promptEl.classList.add('hide');
      return;
    }
    const v = at.clone().project(cam);
    if (v.z > 1) {
      this.promptEl.classList.add('hide');
      return;
    }
    const key = `${p.label}|${p.sub ?? ''}|${p.passive}`;
    if (this.promptEl.dataset.k !== key) {
      this.promptEl.dataset.k = key;
      this.promptEl.replaceChildren(h('kbd', '', p.key ?? 'E'), h('span', '', p.label, p.sub ? h('small', '', `  ${p.sub}`) : null));
      this.promptEl.classList.toggle('passive', !!p.passive);
    }
    const w = innerWidth;
    const hh = innerHeight;
    const bw = this.promptEl.offsetWidth;
    const padBottom = this.touch.enabled ? 170 : 110;
    const x = Math.min(w - bw - 16, Math.max(16, (v.x * 0.5 + 0.5) * w - bw / 2));
    const y = Math.min(hh - padBottom, Math.max(82, (-v.y * 0.5 + 0.5) * hh - 46));
    this.promptEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    this.promptEl.classList.remove('hide');
  }

  toast(text: string, seconds = 4.5) {
    if ([...this.toasts.children].some((c) => c.textContent === text)) return;
    const e = h('div', 'toast', text);
    this.toasts.append(e);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove();
    setTimeout(() => {
      e.style.opacity = '0';
      setTimeout(() => e.remove(), 650);
    }, seconds * 1000);
  }

  tool(
    t: {
      title: string;
      hint: string;
      progress?: number;
      steps?: { labels: string[]; index: number };
      choices?: { label: string; sub?: string; key?: string; color?: string; act: () => void }[];
    } | null,
  ) {
    if (!t) {
      this.toolEl.classList.add('hide');
      this.toolKey = '';
      return;
    }
    const cKey = t.choices ? t.choices.map((c) => `${c.label}:${c.sub ?? ''}`).join(',') : '';
    const sKey = t.steps ? `${t.steps.index}/${t.steps.labels.join(',')}` : '';
    const k = `${t.title}|${t.hint}|${t.progress === undefined}|${cKey}|${sKey}`;
    if (k !== this.toolKey) {
      this.toolKey = k;
      const kids: HTMLElement[] = [];
      if (t.steps && t.steps.labels.length > 1) {
        kids.push(
          h(
            'div',
            'tool-steps',
            ...t.steps.labels.map((lbl, idx) =>
              h(
                'span',
                `tool-step${idx < t.steps!.index ? ' done' : idx === t.steps!.index ? ' cur' : ''}`,
                idx < t.steps!.index ? `✓ ${lbl}` : `${idx + 1}. ${lbl}`,
              ),
            ),
          ),
        );
      }
      kids.push(h('div', 't', t.title), h('div', 'h', t.hint));
      if (t.choices?.length) {
        kids.push(
          h(
            'div',
            'tool-choices',
            ...t.choices.map((c) => {
              const b = button('tool-choice', '', c.act, c.key);
              const textWrap = h('span', 'choice-copy', h('b', '', c.label), c.sub ? h('small', '', c.sub) : null);
              if (c.color) {
                const dot = h('span', 'choice-dot');
                dot.style.background = c.color;
                b.prepend(dot, textWrap);
              } else {
                b.prepend(textWrap);
              }
              return b;
            }),
          ),
        );
      }
      if (t.progress !== undefined) kids.push(h('div', 'bar', h('i')));
      this.toolEl.replaceChildren(...kids);
    }
    const bar = this.toolEl.querySelector<HTMLElement>('.bar i');
    if (bar) bar.style.width = `${Math.round(Math.min(1, t.progress ?? 0) * 100)}%`;
    this.toolEl.classList.remove('hide');
  }

  private show(e: HTMLElement): HTMLElement {
    this.close();
    this.modal = e;
    this.layer.replaceChildren(e);
    return e;
  }
  close() {
    this.modal = null;
    this.layer.replaceChildren();
  }

  card(o: { flag?: string; title: string; mean: string; note: string; taste?: string; chips: string[]; cta: string }, done: () => void) {
    const go = () => {
      this.close();
      done();
    };
    this.show(
      h('div', 'panel card on', h('div', 'in', o.flag ? h('div', 'new', o.flag) : null, h('h2', '', o.title), h('div', 'mean', o.mean), h('p', '', o.note), o.taste ? h('p', '', o.taste) : null, h('div', 'chips', ...o.chips.map((c) => h('span', '', c))), h('p'), button('btn', o.cta, go, 'E'))),
    );
    this.onKeyAct = go;
  }

  /** Several short remarks in a row, then the options. */
  say(who: string, lines: string[], opts: { label: string; act: () => void; alt?: boolean }[], i = 0) {
    if (i >= lines.length - 1) return this.talk(who, lines[i] ?? '', opts);
    this.talk(who, lines[i]!, [{ label: 'Go on', act: () => this.say(who, lines, opts, i + 1) }]);
  }

  talk(who: string, text: string, opts: { label: string; act: () => void; alt?: boolean }[]) {
    const say = h('div', 'say');
    const box = this.show(h('div', 'panel talk on', h('div', 'in', h('div', 'who', who), say, h('div', 'row', ...opts.map((o, i) => button(o.alt ? 'btn alt' : 'btn', o.label, o.act, i === 0 ? 'E' : undefined))))));
    const words = text.split(/(\s+)/);
    let i = 0;
    let spoken = 0;
    const tick = () => {
      if (!box.isConnected) return;
      const tok = words[i++] ?? '';
      say.textContent += tok;
      if (tok.trim().length > 0) {
        if (spoken % 2 === 0) this.onVoice?.(who, spoken);
        spoken++;
      }
      if (i < words.length) setTimeout(tick, 28);
    };
    tick();
    const finishLine = () => {
      if (i < words.length) {
        say.textContent = text;
        i = words.length;
        return true;
      }
      return false;
    };
    say.onclick = () => void finishLine();
    this.onKeyAct = () => {
      if (!finishLine()) opts[0]?.act();
    };
  }

  private itemButton(id: string, n: number, sel: boolean, star: boolean, act: () => void): HTMLElement {
    const b = button(`item${sel ? ' sel' : ''}`, '', act);
    const img = document.createElement('img');
    img.src = this.icons.get(id) ?? '';
    img.alt = '';
    b.append(img, h('span', '', nameOf(id)), h('i', '', `${n}`));
    if (star) b.append(h('em'));
    return b;
  }

  seeds(s: GameState, level: number, pickFn: (id: string) => void, cancel: () => void, greenhouse = false) {
    const list = pantry(s).filter(([id]) => isGrowableTuber(id));
    const fits = (id: string) => {
      if (greenhouse) return true;
      const t = tuber(id)!;
      return level >= t.home[0] && level <= t.home[1];
    };
    const first = list.find(([id]) => fits(id)) ?? list[0];
    const note = greenhouse
      ? 'This is the Sun-Warmed Stone Hollow — every crop yields an heirloom harvest and grows faster here.'
      : `This is ${levelNames[level]}. A teal dot marks crops that yield an heirloom harvest here; the rest will still grow.`;
    this.show(
      h('div', 'panel sheet on', h('div', 'in',
        h('div', 'top', h('h2', '', 'Plant a seed crop'), h('div', 'note', note)),
        h('div', 'items', ...list.map(([id, n]) => this.itemButton(id, n, first?.[0] === id, fits(id), () => pickFn(id)))),
        h('div', 'foot', button('btn alt', 'Not now', cancel, 'Esc'), first ? button('btn', `Plant ${nameOf(first[0])}`, () => pickFn(first[0]), 'E') : null))),
    );
    this.onKeyAct = () => (first ? pickFn(first[0]) : cancel());
  }

  pickItem(title: string, note: string, items: [string, number][], pickFn: (id: string) => void, cancel: () => void) {
    const first = items[0];
    this.show(
      h('div', 'panel sheet on', h('div', 'in',
        h('div', 'top', h('h2', '', title), h('div', 'note', note)),
        h('div', 'items', ...items.map(([id, n]) => this.itemButton(id, n, first?.[0] === id, false, () => pickFn(id)))),
        h('div', 'foot', button('btn alt', 'Not now', cancel, 'Esc'), first ? button('btn', `Choose ${nameOf(first[0])}`, () => pickFn(first[0]), 'E') : null))),
    );
    this.onKeyAct = () => (first ? pickFn(first[0]) : cancel());
  }

  private styleOption(
    opt: DecorOption,
    active: boolean,
    s: GameState,
    onPick: () => void,
    onLocked: (hint: string) => void,
  ): HTMLElement {
    const unlocked = isStyleUnlocked(opt.unlock, s);
    const hint = !unlocked && opt.unlock ? unlockHint(opt.unlock, s) : '';
    const b = button(`decor-btn${active ? ' sel' : ''}${unlocked ? '' : ' locked'}${opt.rare ? ' rare' : ''}`, '', () => {
      if (unlocked) onPick();
      else onLocked(hint);
    });
    const sw = h('span', 'swatch');
    sw.style.background = opt.swatch;
    if (!unlocked) {
      sw.append(html(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8.5a4.5 4.5 0 0 1 9 0V11m-10.5 0h12v8.5h-12V11Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`));
    }
    b.append(
      sw,
      h(
        'span',
        'decor-copy',
        h('b', '', opt.name, opt.rare ? h('span', 'rare-mark', '★') : null),
        unlocked ? h('small', '', opt.note) : h('small', 'lock-hint', hint),
      ),
    );
    return b;
  }

  wardrobe(
    current: CookLook,
    s: GameState,
    opts: {
      onChange: (next: CookLook) => void;
      onTurn: () => void;
      onLocked: (hint: string) => void;
      onOpenDecor: () => void;
      onOpenNook?: () => void;
      done: () => void;
    },
    tab: 'face' | 'hat' | 'attire' = 'attire',
  ) {
    const groupsByTab: Record<'face' | 'hat' | 'attire', { key: CookCategory; label: string }[]> = {
      face: [
        { key: 'skin', label: 'Skin Tone' },
        { key: 'hair', label: 'Hairstyle' },
        { key: 'hairColor', label: 'Hair Color' },
      ],
      hat: [{ key: 'hat', label: 'Headwear' }],
      attire: [
        { key: 'outfit', label: 'Pollera & Chaqueta' },
        { key: 'shawl', label: 'Woven Lliclla Shawl' },
        { key: 'apron', label: 'Kitchen Apron' },
        { key: 'pin', label: 'Tupu Brooch Pin' },
        { key: 'bundle', label: 'Harvest Bundle' },
      ],
    };
    const unlockList = allUnlockables().filter((u) => u.where === 'wardrobe');
    const unlockedCount = unlockList.filter((u) => isStyleUnlocked(u.unlock, s)).length;

    const tabs = h(
      'div',
      'style-tabs',
      ...(
        [
          ['attire', 'Attire'],
          ['hat', 'Headwear'],
          ['face', 'Face & Hair'],
        ] as const
      ).map(([id, label]) =>
        button(`style-tab${tab === id ? ' sel' : ''}`, label, () => this.wardrobe(current, s, opts, id)),
      ),
    );

    const body = h(
      'div',
      'decor-groups',
      ...groupsByTab[tab].map(({ key, label }) =>
        h(
          'div',
          'decor-group',
          h('h3', '', label),
          h(
            'div',
            'decor-grid',
            ...COOK_CATALOG[key].map((opt) =>
              this.styleOption(
                opt,
                current[key] === opt.id,
                s,
                () => opts.onChange({ ...current, [key]: opt.id } as CookLook),
                opts.onLocked,
              ),
            ),
          ),
        ),
      ),
    );

    const sameTab = this.modal?.classList.contains('wardrobe-sheet') && this.modal.dataset.tab === tab;
    const prevScroll = sameTab ? (this.modal?.querySelector('.in')?.scrollTop ?? 0) : 0;
    const box = h(
      'div',
      'panel sheet wardrobe-sheet on',
      h(
        'div',
        'style-bar',
        h('div', 'style-title', h('h2', '', 'Cook’s Wardrobe'), h('span', 'unlock-pill', `${unlockedCount}/${unlockList.length} earned`)),
        tabs,
        h(
          'div',
          'style-actions',
          button('btn alt compact', '↺ Turn', opts.onTurn),
          opts.onOpenNook ? button('btn alt compact', 'Nook', opts.onOpenNook) : null,
          button('btn alt compact', 'Decor', opts.onOpenDecor),
          button('btn compact', 'Done', opts.done, 'Esc'),
        ),
      ),
      h('div', 'in', body),
    );
    box.dataset.tab = tab;
    if (this.modal?.classList.contains('wardrobe-sheet')) box.style.animation = 'none';
    this.show(box);
    box.querySelector('.in')!.scrollTop = prevScroll;
    this.onKeyAct = opts.done;
  }

  decorate(
    current: DecorState,
    s: GameState,
    opts: {
      onChange: (next: DecorState) => void;
      onNameChange: (name: string) => void;
      onLocked: (hint: string) => void;
      onOpenWardrobe: () => void;
      onOpenNook?: () => void;
      onTabChange?: (tab: 'atmosphere' | 'props') => void;
      done: () => void;
    },
    tab: 'atmosphere' | 'props' = 'atmosphere',
  ) {
    const groupsByTab: Record<'atmosphere' | 'props', { key: DecorCategory; label: string }[]> = {
      atmosphere: [
        { key: 'sign', label: 'Kitchen Sign Board' },
        { key: 'textile', label: 'Kitchen & Bench Textiles' },
        { key: 'lantern', label: 'Lantern Glow' },
      ],
      props: [
        { key: 'tabletop', label: 'Counter Centerpiece' },
        { key: 'wall', label: 'Back Wall Craft' },
        { key: 'garland', label: 'Eaves Garland' },
        { key: 'cookware', label: 'Simmering Pot' },
        { key: 'seating', label: 'Counter Stools' },
      ],
    };
    const unlockList = allUnlockables().filter((u) => u.where === 'kitchen');
    const unlockedCount = unlockList.filter((u) => isStyleUnlocked(u.unlock, s)).length;

    const tabs = h(
      'div',
      'style-tabs',
      ...(
        [
          ['atmosphere', 'Sign & Glow'],
          ['props', 'Props & Craft'],
        ] as const
      ).map(([id, label]) =>
        button(`style-tab${tab === id ? ' sel' : ''}`, label, () => {
          opts.onTabChange?.(id);
          this.decorate(current, s, opts, id);
        }),
      ),
    );

    const children: HTMLElement[] = [];
    if (tab === 'atmosphere') {
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'sign-input on';
      nameInput.maxLength = 24;
      nameInput.placeholder = 'Small Potatoes';
      nameInput.value = current.kitchenName;
      nameInput.setAttribute('aria-label', 'Kitchen sign name');
      nameInput.oninput = () => opts.onNameChange(nameInput.value);
      nameInput.onkeydown = (e) => {
        if (e.key === 'Escape') {
          nameInput.blur();
          return;
        }
        e.stopPropagation();
      };
      const resetName = button('btn alt compact', 'Reset', () => {
        nameInput.value = '';
        opts.onNameChange('');
      });
      children.push(
        h(
          'div',
          'decor-group',
          h('h3', '', 'Kitchen Sign Name'),
          h('div', 'sign-name-row', nameInput, resetName),
        ),
      );
    }

    for (const { key, label } of groupsByTab[tab]) {
      children.push(
        h(
          'div',
          'decor-group',
          h('h3', '', label),
          h(
            'div',
            'decor-grid',
            ...DECOR_CATALOG[key].map((opt) =>
              this.styleOption(
                opt,
                current[key] === opt.id,
                s,
                () => opts.onChange({ ...current, [key]: opt.id } as DecorState),
                opts.onLocked,
              ),
            ),
          ),
        ),
      );
    }

    const sameTab = this.modal?.classList.contains('decor-sheet') && this.modal.dataset.tab === tab;
    const prevScroll = sameTab ? (this.modal?.querySelector('.in')?.scrollTop ?? 0) : 0;
    const box = h(
      'div',
      'panel sheet decor-sheet on',
      h(
        'div',
        'style-bar',
        h('div', 'style-title', h('h2', '', 'Decorate Kitchen'), h('span', 'unlock-pill', `${unlockedCount}/${unlockList.length} earned`)),
        tabs,
        h(
          'div',
          'style-actions',
          opts.onOpenNook ? button('btn alt compact', 'Nook', opts.onOpenNook) : null,
          button('btn alt compact', 'Wardrobe', opts.onOpenWardrobe),
          button('btn compact', 'Done', opts.done, 'Esc'),
        ),
      ),
      h('div', 'in', h('div', 'decor-groups', ...children)),
    );
    box.dataset.tab = tab;
    if (this.modal?.classList.contains('decor-sheet')) box.style.animation = 'none';
    this.show(box);
    box.querySelector('.in')!.scrollTop = prevScroll;
    this.onKeyAct = () => {
      if (document.activeElement?.tagName === 'INPUT') return;
      opts.done();
    };
  }

  nook(
    current: NookState,
    s: GameState,
    opts: {
      onExpand: () => void;
      onChange: (next: NookState) => void;
      onLocked: (hint: string) => void;
      onOpenDecor: () => void;
      onOpenWardrobe: () => void;
      onTabChange?: (tab: 'expand' | 'rugs' | 'shelves' | 'trophies') => void;
      done: () => void;
    },
    tab: 'expand' | 'rugs' | 'shelves' | 'trophies' = 'expand',
    activeSlot = 0,
  ) {
    const slotsOpen = nookSlotsForStage(current.stage);
    const safeSlot = slotsOpen > 0 ? Math.min(slotsOpen - 1, Math.max(0, activeSlot)) : 0;

    const goTab = (nextTab: 'expand' | 'rugs' | 'shelves' | 'trophies', nextSlot = safeSlot) => {
      opts.onTabChange?.(nextTab);
      this.nook(current, s, opts, nextTab, nextSlot);
    };

    const tabs = h(
      'div',
      'style-tabs',
      ...(
        [
          ['expand', 'Expand'],
          ['rugs', 'Rugs'],
          ['shelves', 'Shelves'],
          ['trophies', 'Trophies'],
        ] as const
      ).map(([id, label]) =>
        button(`style-tab${tab === id ? ' sel' : ''}`, label, () => goTab(id)),
      ),
    );

    const children: HTMLElement[] = [];

    if (tab === 'expand') {
      const nextStage = current.stage < 3 ? NOOK_STAGES[current.stage + 1]! : null;
      const cards = NOOK_STAGES.map((st) => {
        const isBuilt = current.stage >= st.stage;
        const isNext = current.stage + 1 === st.stage;
        const canAfford = s.beads >= st.cost;
        const stateCls = isBuilt ? 'built' : isNext ? 'next' : 'locked';
        const statusText = isBuilt ? 'Built' : isNext ? 'Next Stage' : `Stage ${st.stage}`;
        let actionEl: HTMLElement | null = null;
        if (isNext) {
          const btn = button(
            canAfford ? 'btn compact' : 'btn alt compact',
            canAfford ? `Expand · ✦ ${st.cost} Beads` : `Need ✦ ${st.cost} Beads`,
            () => {
              if (canAfford) opts.onExpand();
              else opts.onLocked(`Earn ${st.cost - s.beads} more Sun Bead${st.cost - s.beads === 1 ? '' : 's'} from Ridge Stamps, critters, or neighbor favors.`);
            },
          );
          if (!canAfford) btn.classList.add('need-beads');
          actionEl = btn;
        } else if (isBuilt && st.stage === current.stage) {
          actionEl = h('span', 'nook-cur-tag', st.stage === 3 ? 'Sanctuary Complete' : 'Current Nook');
        } else if (!isBuilt) {
          actionEl = h('span', 'bead-cost', `✦ ${st.cost} Sun Beads`);
        }

        return h(
          'div',
          `nook-stage-card ${stateCls}`,
          h(
            'div',
            'nook-stage-head',
            h('span', 'nook-stage-num', `Stage ${st.stage}`),
            h('span', 'nook-stage-status', statusText),
          ),
          h('b', '', st.name),
          h('p', '', st.tagline),
          h('small', 'nook-stage-adds', st.adds),
          h(
            'div',
            'nook-stage-foot',
            h('span', 'nook-slot-count', st.slots === 0 ? 'Rugs only' : `${st.slots} trophy pedestal${st.slots === 1 ? '' : 's'}`),
            actionEl,
          ),
        );
      });
      const intro = nextStage
        ? `Grow your daybed corner into an open-air adobe cottage. Next up: ${nextStage.name} (✦ ${nextStage.cost} Sun Beads).`
        : 'Your Cloud-Terrace Sanctuary is complete — all 5 trophy pedestals, skylight, and adobe cottage arches are built.';
      children.push(
        h('div', 'note', intro),
        h('div', 'nook-stages', ...cards),
      );
    } else if (tab === 'rugs') {
      children.push(
        h(
          'div',
          'decor-group',
          h('h3', '', 'Woven Nook Rugs'),
          h(
            'div',
            'decor-grid',
            ...NOOK_RUGS.map((opt) =>
              this.styleOption(
                opt,
                current.rug === opt.id,
                s,
                () => opts.onChange({ ...current, rug: opt.id as NookRugId }),
                opts.onLocked,
              ),
            ),
          ),
        ),
      );
    } else if (tab === 'shelves') {
      if (current.stage < 1) {
        children.push(
          h(
            'div',
            'nook-lock-banner',
            h('b', '', 'Adobe Wall Shelf Locked'),
            h('p', '', 'Expand your nook to Stage 1 (Sun-Dried Adobe Alcove · ✦ 4 Sun Beads) to build the curved adobe wall and cedar display shelf.'),
            button('btn compact', 'Go to Expand Tab', () => goTab('expand')),
          ),
        );
      } else {
        children.push(
          h(
            'div',
            'decor-group',
            h('h3', '', 'Wall Shelf Arrangement'),
            h(
              'div',
              'decor-grid',
              ...NOOK_SHELVES.map((opt) =>
                this.styleOption(
                  opt,
                  current.shelf === opt.id,
                  s,
                  () => opts.onChange({ ...current, shelf: opt.id as NookShelfId }),
                  opts.onLocked,
                ),
              ),
            ),
          ),
        );
      }
    } else {
      const slotMeta = [
        { idx: 0, name: 'Left Shelf', req: 1 },
        { idx: 1, name: 'Right Shelf', req: 1 },
        { idx: 2, name: 'Upper Left', req: 2 },
        { idx: 3, name: 'Upper Right', req: 2 },
        { idx: 4, name: 'Grand Credenza', req: 3 },
      ];

      if (slotsOpen === 0) {
        children.push(
          h(
            'div',
            'nook-lock-banner',
            h('b', '', 'Trophy Pedestals Locked'),
            h('p', '', 'Expand to Stage 1 (✦ 4 Sun Beads) to place your first 2 milestone trophies, Stage 2 for 4, and Stage 3 for the Grand Credenza centerpiece.'),
            button('btn compact', 'Go to Expand Tab', () => goTab('expand')),
          ),
        );
      } else {
        const slotBar = h(
          'div',
          'nook-slot-bar',
          ...slotMeta.map((m) => {
            const open = current.stage >= m.req;
            const placedId = open ? (current.trophies[m.idx] ?? null) : null;
            const placed = placedId ? nookTrophyById(placedId) : null;
            const b = button(
              `nook-slot-btn${open && safeSlot === m.idx ? ' sel' : ''}${open ? '' : ' locked'}`,
              '',
              () => {
                if (open) goTab('trophies', m.idx);
                else opts.onLocked(`Expand your Cook’s Nook to Stage ${m.req} to unlock the ${m.name} pedestal.`);
              },
            );
            b.append(
              h('b', '', m.name),
              h('small', '', open ? (placed ? placed.name : 'Empty pedestal') : `Stage ${m.req}`),
            );
            return b;
          }),
        );

        const curInSlot = current.trophies[safeSlot] ?? null;
        const setSlotTrophy = (trophyId: string | null) => {
          const nextTrophies = [...current.trophies];
          while (nextTrophies.length < 5) nextTrophies.push(null);
          if (trophyId) {
            for (let i = 0; i < nextTrophies.length; i++) {
              if (nextTrophies[i] === trophyId) nextTrophies[i] = null;
            }
          }
          nextTrophies[safeSlot] = trophyId;
          opts.onChange({ ...current, trophies: nextTrophies });
        };

        const clearBtn = button(
          `decor-btn${curInSlot === null ? ' sel' : ''}`,
          '',
          () => setSlotTrophy(null),
        );
        const clearSw = h('span', 'swatch');
        clearSw.style.background = '#d9c59d';
        clearBtn.append(
          clearSw,
          h('span', 'decor-copy', h('b', '', 'Empty Pedestal'), h('small', '', 'Leave this spot clear.')),
        );

        const trophyCards = NOOK_TROPHIES.map((tr) => {
          const unlocked = isStyleUnlocked(tr.unlock, s);
          const hint = !unlocked && tr.unlock ? unlockHint(tr.unlock, s) : '';
          const placedAt = current.trophies.findIndex((id) => id === tr.id);
          const inActive = placedAt === safeSlot;
          const b = button(
            `decor-btn${inActive ? ' sel' : ''}${unlocked ? '' : ' locked'}${tr.rare ? ' rare' : ''}`,
            '',
            () => {
              if (unlocked) setSlotTrophy(tr.id);
              else opts.onLocked(hint);
            },
          );
          const sw = h('span', 'swatch');
          sw.style.background = tr.swatch;
          if (!unlocked) {
            sw.append(html(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8.5a4.5 4.5 0 0 1 9 0V11m-10.5 0h12v8.5h-12V11Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`));
          }
          const subText = !unlocked
            ? hint
            : placedAt >= 0 && placedAt !== safeSlot
              ? `Placed on ${slotMeta[placedAt]!.name} · click to move here`
              : `${tr.kind} · ${tr.note}`;
          b.append(
            sw,
            h(
              'span',
              'decor-copy',
              h('b', '', tr.name, tr.rare ? h('span', 'rare-mark', '★') : null),
              h('small', unlocked ? '' : 'lock-hint', subText),
            ),
          );
          return b;
        });

        children.push(
          slotBar,
          h(
            'div',
            'decor-group',
            h('h3', '', `Display on ${slotMeta[safeSlot]!.name}`),
            h('div', 'decor-grid', clearBtn, ...trophyCards),
          ),
        );
      }
    }

    const sameTab = this.modal?.classList.contains('nook-sheet') && this.modal.dataset.tab === tab;
    const prevScroll = sameTab ? (this.modal?.querySelector('.in')?.scrollTop ?? 0) : 0;
    const box = h(
      'div',
      'panel sheet nook-sheet on',
      h(
        'div',
        'style-bar',
        h(
          'div',
          'style-title',
          h('h2', '', 'Cook’s Nook'),
          h('div', 'bead-pill compact-beads', h('i', '', '✦'), `${s.beads}`),
        ),
        tabs,
        h(
          'div',
          'style-actions',
          button('btn alt compact', 'Decor', opts.onOpenDecor),
          button('btn alt compact', 'Wardrobe', opts.onOpenWardrobe),
          button('btn compact', 'Done', opts.done, 'Esc'),
        ),
      ),
      h('div', 'in', h('div', 'decor-groups', ...children)),
    );
    box.dataset.tab = tab;
    box.dataset.slot = String(safeSlot);
    if (this.modal?.classList.contains('nook-sheet')) box.style.animation = 'none';
    this.show(box);
    box.querySelector('.in')!.scrollTop = prevScroll;
    this.onKeyAct = opts.done;
  }

  cookSheet(
    s: GameState,
    chosen: string[],
    match: (parts: string[]) => { name: string; blurb: string; dish: Dish | null; tags: string[]; special?: boolean; specialKey?: string } | null,
    wants: { who: string; dishes: string[]; text: string } | null,
    on: { change: (parts: string[]) => void; go: () => void; cancel: () => void; fastPrep?: boolean; toggleFastPrep?: () => void },
  ) {
    const stock = pantry(s);
    const m = match(chosen);
    const heirloomUsed = chosen.some((id) => (s.heirloom[id] ?? 0) > 0);
    const hasStockFor = (parts: string[]) => {
      const need: Record<string, number> = {};
      for (const p of parts) need[p] = (need[p] ?? 0) + 1;
      return Object.entries(need).every(([id, q]) => (stock.find(([k]) => k === id)?.[1] ?? 0) >= q);
    };
    const count = (id: string) => (stock.find(([k]) => k === id)?.[1] ?? 0) - chosen.filter((c) => c === id).length;
    const toggle = (id: string) => {
      if (chosen.includes(id)) on.change(chosen.filter((c) => c !== id));
      else if (chosen.length < 3) on.change([...chosen, id]);
    };
    const fill = (d: Dish): string[] | null => {
      const out: string[] = [];
      for (const w of d.wants) {
        const id = w.find((x) => x !== '*' && !out.includes(x) && count(x) >= 0 && stock.some(([k]) => k === x)) ?? (w.includes('*') ? stock.find(([k]) => isTuber(k) && !out.includes(k))?.[0] : undefined);
        if (!id) return null;
        out.push(id);
      }
      return out;
    };

    const currentCooks = m
      ? m.special && m.specialKey
        ? (s.specials.find((sp) => sp.key === m.specialKey)?.cooked ?? 0)
        : m.dish
          ? (s.cookbook[m.dish.id]?.cooked ?? 0)
          : 0
      : 0;
    const isCurrentMastered = currentCooks >= 3;
    const anyMastered =
      Object.values(s.cookbook).some((st) => st.cooked >= 3) ||
      s.specials.some((sp) => sp.cooked >= 3);

    const ideas = DISHES.map((d) => ({ d, parts: fill(d), want: wants?.dishes.includes(d.id) ?? false })).sort((a, b) => Number(b.want) - Number(a.want) || Number(!!b.parts) - Number(!!a.parts));

    const ideaNodes: HTMLElement[] = [];
    if (s.specials.length) {
      ideaNodes.push(h('div', 'idea-group-label', 'Saved Chef’s Specials'));
      const sortedSpecials = [...s.specials].sort((a, b) => Number(hasStockFor(b.parts)) - Number(hasStockFor(a.parts)) || b.cooked - a.cooked);
      for (const sp of sortedSpecials) {
        const ok = hasStockFor(sp.parts);
        const b = button('idea special-idea', '', () => ok && on.change([...sp.parts]));
        b.append(
          h(
            'div',
            'idea-head',
            h('span', '', sp.name),
            h(
              'span',
              'idea-meta',
              sp.heirloom ? h('span', 'rare-mark', '★') : null,
              sp.cooked >= 3 ? h('span', 'mastery-tag', 'Seasoned') : null,
              h('span', 'cook-count', `×${sp.cooked}`),
            ),
          ),
          h('small', '', ok ? sp.parts.map(nameOf).join(' + ') : `Needs ${sp.parts.map(nameOf).join(' + ')}`),
        );
        b.disabled = !ok;
        ideaNodes.push(b);
      }
      ideaNodes.push(h('div', 'idea-group-label', 'Classic Highland Recipes'));
    }

    for (const { d, parts, want } of ideas) {
      const stats = s.cookbook[d.id];
      const b = button(`idea${want ? ' want' : ''}`, '', () => parts && on.change(parts));
      b.append(
        h(
          'div',
          'idea-head',
          h('span', '', d.name),
          stats?.cooked
            ? h(
                'span',
                'idea-meta',
                stats.heirloom ? h('span', 'rare-mark', '★') : null,
                stats.cooked >= 3 ? h('span', 'mastery-tag', 'Seasoned') : null,
                h('span', 'cook-count', `×${stats.cooked}`),
              )
            : null,
        ),
        h('small', '', parts ? d.blurb : `Needs ${d.wants.map((w) => (w.includes('*') ? 'any tuber' : nameOf(w[0]!))).join(' + ')}`),
      );
      b.disabled = !parts;
      ideaNodes.push(b);
    }

    const summary = m
      ? h(
          'span',
          'cook-summary',
          h('b', '', m.name),
          m.special ? h('span', 'badge-special', 'Chef’s Special') : null,
          heirloomUsed ? h('span', 'badge-heirloom', 'Heirloom') : null,
          isCurrentMastered && on.fastPrep ? h('span', 'mastery-tag', 'Seasoned Hands') : null,
          `  ${m.blurb}`,
          m.special && m.tags.length ? h('small', 'cook-tags', ` (${m.tags.slice(0, 3).join(' · ')})`) : null,
        )
      : h('span', '', 'Choose 1–3 ingredients for a classic recipe or your own Chef’s Special.');

    const fastBtn =
      on.toggleFastPrep && anyMastered
        ? button(
            `btn alt compact fast-toggle${on.fastPrep ? ' active' : ''}`,
            `Seasoned Hands: ${on.fastPrep ? 'On' : 'Off'}`,
            on.toggleFastPrep,
          )
        : null;

    const box = h('div', 'panel sheet on', h('div', 'in',
      h(
        'div',
        'top',
        h('div', '', h('h2', '', 'What shall we cook?'), h('div', 'note', wants ? `${wants.who}: “${wants.text}”` : 'Pick up to three things — classic dishes or your own Chef’s Special.')),
        fastBtn,
      ),
      h('div', 'cols',
        h('div', 'items', ...(stock.length ? stock.map(([id, n]) => this.itemButton(id, n, chosen.includes(id), (s.heirloom[id] ?? 0) > 0, () => toggle(id))) : [h('div', 'note', 'The larder is bare. The terraces are not.')])),
        h('div', 'ideas', ...ideaNodes)),
      h('div', 'foot', summary, button('btn alt', 'Leave', on.cancel, 'Esc'), (() => {
        const b = button('btn', 'Start cooking', on.go, 'E');
        b.disabled = !m;
        return b;
      })())));
    const top = this.modal?.querySelector('.items')?.scrollTop ?? 0;
    const top2 = this.modal?.querySelector('.ideas')?.scrollTop ?? 0;
    if (this.modal?.classList.contains('sheet')) box.style.animation = 'none';
    this.show(box);
    box.querySelector('.items')!.scrollTop = top;
    box.querySelector('.ideas')!.scrollTop = top2;
    this.onKeyAct = () => m && on.go();
  }

  journal(
    s: GameState,
    guests: JournalGuest[],
    done: () => void,
    tab = 'Potatoes',
    onRenameSpecial?: (key: string, name: string) => void,
  ) {
    const page = h('div', 'page');
    const pic = (id: string) => {
      const i = document.createElement('img');
      i.src = this.icons.get(id) ?? '';
      i.alt = '';
      return i;
    };
    const entry = (known: boolean, img: HTMLElement, name: string, sub: string, text: string, hidden: string) => h('div', `entry${known ? '' : ' unk'}`, img, h('div', '', h('b', '', known ? name : 'Not found yet'), h('small', '', known ? sub : ''), h('p', '', known ? text : hidden)));
    const dot = (c: string) => {
      const d = h('div', 'dot');
      d.style.background = `radial-gradient(circle at 40% 35%, #fff6, transparent 40%), radial-gradient(circle, ${c} 55%, #8d5a36 57%, #8d5a36 66%, transparent 68%)`;
      return d;
    };
    if (tab === 'Potatoes') {
      page.append(
        h(
          'div',
          'grid',
          ...TUBERS.map((t) => {
            const hCount = s.heirloom[t.id] ?? 0;
            const sub = t.processed
              ? `${t.meaning} · cured`
              : `${t.meaning}${hCount ? ` · ★ Heirloom ×${hCount}` : ''}`;
            const hidden = t.processed
              ? t.id === 'oca-dulce'
                ? 'Dry fresh Oca on the sun rack beside the kitchen.'
                : 'Leave any potato overnight on the summit frost stones.'
              : `Something grows on ${levelNames[t.home[0]]}.`;
            return entry(s.found.includes(t.id), pic(t.id), t.name, sub, `${t.note} ${t.taste}`, hidden);
          }),
          ...HERBS.map((t) => {
            const sub = t.forage ? 'mountain forage' : 'herb';
            const hidden =
              t.id === 'lucuma'
                ? 'Cross the eastern rope bridge to the Sky-Spur orchard grove.'
                : t.id === 'sal-rosada'
                  ? 'Follow the hot spring runoff west to the mineral salt terraces.'
                  : 'A herb, by the kitchen.';
            return entry(s.found.includes(t.id), pic(t.id), t.name, sub, t.note, hidden);
          }),
        ),
      );
    } else if (tab === 'Cookbook') {
      const stepLabels: Record<StepKind, string> = {
        peel: 'Peel',
        chop: 'Chop',
        batan: 'Batán',
        skillet: 'Skillet',
        stir: 'Simmer',
        oven: 'Clay Oven',
        plate: 'Plate',
        pour: 'Steep',
      };
      const masteredCount =
        Object.values(s.cookbook).filter((st) => st.cooked >= 3).length +
        s.specials.filter((sp) => sp.cooked >= 3).length;
      const heirloomCount =
        Object.values(s.cookbook).filter((st) => st.heirloom).length +
        s.specials.filter((sp) => sp.heirloom).length;
      const totalRecorded = s.dishes.length + s.specials.length;

      page.append(
        h(
          'div',
          'journal-banner',
          h(
            'div',
            '',
            h('b', '', `Personal Cookbook · ${s.dishes.length}/${DISHES.length} Classics · ${s.specials.length} Specials`),
            h('span', '', `  ${masteredCount} mastered (3+ cooks) · ${heirloomCount} heirloom seals`),
          ),
          h('div', 'bead-pill', h('i', '', '✦'), `${totalRecorded} Recorded`),
        ),
      );

      // 1. Saved Signature Chef's Specials (with inline renaming!)
      const specialsSec = h('div', 'cookbook-sec', h('h3', '', 'Signature Chef’s Specials'));
      if (!s.specials.length) {
        specialsSec.append(
          h('div', 'cookbook-empty', 'Combine any 1–3 ingredients at the counter to invent your own Chef’s Special. Every house creation is recorded here so you can name it and cook it again anytime.'),
        );
      } else {
        const spCards = [...s.specials]
          .sort((a, b) => b.cooked - a.cooked)
          .map((sp) => {
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'special-input on';
            input.maxLength = 32;
            input.value = sp.name;
            input.setAttribute('aria-label', `Rename ${sp.name}`);
            const commit = () => {
              const trimmed = input.value.trim();
              if (!trimmed || trimmed === sp.name) {
                input.value = sp.name;
                return;
              }
              onRenameSpecial?.(sp.key, trimmed);
              this.journal(s, guests, done, 'Cookbook', onRenameSpecial);
            };
            input.onkeydown = (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                commit();
                return;
              }
              if (e.key === 'Escape') {
                input.value = sp.name;
                input.blur();
                return;
              }
              e.stopPropagation();
            };
            const saveBtn = button('btn alt compact', 'Rename', commit);
            const gDef = garnishById(sp.garnish);
            const metaLine = `${sp.parts.map(nameOf).join(' + ')}${gDef ? ` · ${gDef.short}` : ''}`;
            return h(
              'div',
              `special-card${sp.heirloom ? ' heirloom' : ''}`,
              h('div', 'rename-row', input, saveBtn),
              h(
                'div',
                'cookbook-badges',
                h('span', 'badge-special', 'Chef’s Special'),
                sp.heirloom ? h('span', 'badge-heirloom', '★ Heirloom') : null,
                sp.cooked >= 3 ? h('span', 'mastery-tag', 'Seasoned') : null,
                h('span', 'cook-count', `Cooked ×${sp.cooked}`),
              ),
              h('p', 'special-parts', metaLine),
              sp.tags.length ? h('small', 'special-tags', sp.tags.slice(0, 4).join(' · ')) : null,
              h(
                'div',
                'loved-by',
                sp.lovedBy.length ? `Loved by: ${sp.lovedBy.join(', ')}` : 'Serve at the counter to note who loves this dish.',
              ),
            );
          });
        specialsSec.append(h('div', 'special-grid', ...spCards));
      }
      page.append(specialsSec);

      // 2. Classic Highland Recipes with mastery counts, heirloom seals, techniques & guest favorites
      const classicSec = h(
        'div',
        'cookbook-sec',
        h('h3', '', 'Classic Highland Recipes'),
        h(
          'div',
          'grid',
          ...DISHES.map((d) => {
            const known = s.dishes.includes(d.id);
            const st = s.cookbook[d.id];
            const cooked = st?.cooked ?? (known ? 1 : 0);
            const techniques = [...new Set(d.steps.filter((x) => x !== 'plate').map((x) => stepLabels[x]))];
            const hint = `Try ${d.wants.map((w) => (w.includes('*') ? 'any tuber' : w.slice(0, 2).map((x) => (s.found.includes(x) ? nameOf(x) : 'something new')).join(' or '))).join(' with ')}.`;
            if (!known) {
              return entry(false, dot(d.look.sauce), d.name, '', d.blurb, hint);
            }
            return h(
              'div',
              `entry cookbook-entry${st?.heirloom ? ' heirloom' : ''}`,
              dot(d.look.sauce),
              h(
                'div',
                '',
                h(
                  'div',
                  'cookbook-title-row',
                  h('b', '', d.name),
                  st?.heirloom ? h('span', 'rare-mark', '★') : null,
                ),
                h(
                  'div',
                  'cookbook-badges',
                  h('span', 'cook-count', `×${cooked}`),
                  cooked >= 3 ? h('span', 'mastery-tag', 'Seasoned') : null,
                  ...techniques.slice(0, 3).map((t) => h('span', 'tech-chip', t)),
                ),
                h('p', '', d.blurb),
                st?.lovedBy.length ? h('div', 'loved-by', `Loved by: ${st.lovedBy.join(', ')}`) : null,
              ),
            );
          }),
        ),
      );
      page.append(classicSec);
    } else if (tab === 'Terraces') {
      const cap = (v: string) => v[0]!.toUpperCase() + v.slice(1);
      const rows = [6, 5, 4, 3, 2, 1, 0].map((lv) => {
        const plots = PLOTS.filter((p) => p.bed.level === lv);
        let ready = 0;
        let growing = 0;
        let empty = 0;
        for (const p of plots) {
          const st = s.plots[p.id]!;
          if (!st.crop) empty++;
          else if (st.growth >= 1) ready++;
          else growing++;
        }
        const loves = TUBERS.filter((t) => !t.processed && lv >= t.home[0] && lv <= t.home[1]);
        const stations: HTMLElement[] = [];
        if (lv === 6) {
          stations.push(
            h('span', `station-tag${s.crestDay >= s.day ? ' active' : ' ready'}`, s.crestDay >= s.day ? 'Intihuatana Crest: attuned' : 'Intihuatana Crest: ready to attune'),
            h('span', `station-tag${s.frostStone?.ready ? ' ready' : ''}`, s.frostStone?.ready ? 'Frost Stones: Chuño ready!' : s.frostStone ? 'Frost Stones: freezing overnight' : 'Summit Frost Stones'),
            h('span', `station-tag${s.offering ? ' active' : ''}`, s.offering ? `Apacheta: ${s.offering.name} offered` : 'Apacheta Cairn'),
          );
        }
        if (lv === 5) {
          stations.push(h('span', 'station-tag active', 'Sun-Warmed Stone Hollow: all-crop heirloom greenhouse'));
        }
        if (lv === 3) {
          const nookDef = NOOK_STAGES[s.nook.stage]!;
          const canUpgradeNook = s.nook.stage < 3 && s.beads >= NOOK_STAGES[s.nook.stage + 1]!.cost;
          stations.push(
            h(
              'span',
              `station-tag${canUpgradeNook ? ' ready' : s.nook.stage > 0 ? ' active' : ''}`,
              canUpgradeNook
                ? `Cook’s Nook: Stage ${s.nook.stage}/3 · ready to expand!`
                : `Cook’s Nook: ${nookDef.name} (Stage ${s.nook.stage}/3)`,
            ),
            h('span', `station-tag${s.sunRack?.ready ? ' ready' : ''}`, s.sunRack?.ready ? 'Sun Rack: Sun-Sweet Oca ready!' : s.sunRack ? 'Sun Rack: oca drying' : 'Sun-Drying Rack'),
            h('span', `station-tag${s.saltDay < s.day ? ' ready' : ''}`, s.saltDay < s.day ? 'Salt Terraces: Sal Rosada ready!' : 'Salt Terraces: raked today'),
            h('span', `station-tag${s.fireStoked ? ' active' : ''}`, s.fireStoked ? 'Starlight Courtyard: fire stoked' : 'Starlight Courtyard'),
            h('span', `station-tag${s.groveDay < s.day ? ' ready' : ''}`, s.groveDay < s.day ? 'Sky-Spur Grove: Lúcuma ripe!' : 'Sky-Spur Grove: picked today'),
            h('span', 'station-tag', `Hot Spring · Gourd ${s.water}/5`),
          );
        }
        if (lv === 0) {
          const unreadReplies = s.inbox.filter((m) => !m.read).length;
          const mailReady = s.mailDay < s.day || unreadReplies > 0;
          stations.push(
            h(
              'span',
              `station-tag${mailReady ? ' ready' : ''}`,
              unreadReplies > 0
                ? `Cloud-Gate Postbox: ${unreadReplies} reply postcard${unreadReplies === 1 ? '' : 's'}!`
                : s.mailDay < s.day
                  ? 'Cloud-Gate Postbox: new mail!'
                  : 'Cloud-Gate Postbox: send or read mail',
            ),
          );
          if (isCaravanDay(s.day)) {
            stations.push(h('span', 'station-tag ready', 'Traveling Llama Caravan: open today!'));
          }
        }
        return h(
          'div',
          'terrace-row',
          h(
            'div',
            'terrace-head',
            h('b', '', lv === 6 ? 'Terrace 7 & Summit' : `Terrace ${lv + 1} — ${cap(levelNames[lv]!)}`),
            h('span', 'terrace-stats', `${ready} ready · ${growing} growing · ${empty} open`),
          ),
          stations.length ? h('div', 'terrace-stations', ...stations) : null,
          h(
            'div',
            'terrace-crops',
            h('small', '', 'Heirloom here: '),
            ...loves.map((t) => {
              const known = s.found.includes(t.id);
              const tag = h('span', `crop-tag${known ? '' : ' unk'}`);
              if (known) tag.append(pic(t.id));
              tag.append(known ? t.name : 'Undiscovered');
              return tag;
            }),
          ),
        );
      });
      const animals = ['capybara', 'alpaca', 'llama', 'vizcacha'].map((kind) => {
        const bond = s.bonds[kind] ?? 0;
        const gifts = Math.floor(bond / 3);
        const pip = bond % 3;
        return h(
          'div',
          'bond-card',
          h('b', '', cap(kind)),
          h('div', 'bond-hearts', '♥'.repeat(pip) + '♡'.repeat(3 - pip)),
          h('small', '', gifts ? `${bond} treats · ${gifts} wild gift${gifts === 1 ? '' : 's'}` : `${bond}/3 treats to next gift`),
        );
      });
      const allUnlocks = allUnlockables();
      const earnedUnlocks = allUnlocks.filter((u) => isStyleUnlocked(u.unlock, s)).length;
      const nookBtn = button('btn', 'Cook’s Nook', () => {
        this.close();
        this.openNook();
      });
      const wardrobeBtn = button('btn alt', 'Wardrobe', () => {
        this.close();
        this.openWardrobe();
      });
      const decorBtn = button('btn alt', 'Kitchen Decor', () => {
        this.close();
        this.openDecorate();
      });
      page.append(
        h('div', 'terrace-list', ...rows),
        h('div', 'terrace-foot',
          h('div', 'bond-section', h('h3', '', 'Animal Friends'), h('div', 'bond-grid', ...animals)),
          h(
            'div',
            'decor-callout',
            h('h3', '', 'Nook, Wardrobe & Style'),
            h('p', '', `${earnedUnlocks} of ${allUnlocks.length} special styles & trophies unlocked. Expand your open-air Cook’s Nook (Stage ${s.nook.stage}/3) or restyle your kitchen anytime.`),
            h('div', 'callout-actions', nookBtn, wardrobeBtn, decorBtn),
          ),
        ),
      );
    } else if (tab === 'Critters') {
      const foundCount = CRITTERS.filter((c) => (s.critters[c.id]?.count ?? 0) > 0).length;
      const critterSvg = (c: Critter) => {
        const a = c.colorA;
        const b = c.colorB;
        let paths = '';
        if (c.kind === 'butterfly' || c.kind === 'moth') {
          paths = `<path d="M24 22 C15 10 4 12 7 24 C9 29 17 28 24 26 C31 28 39 29 41 24 C44 12 33 10 24 22 Z" fill="${a}"/><path d="M24 26 C16 28 11 36 16 39 C20 41 23 35 24 31 C25 35 28 41 32 39 C37 36 32 28 24 26 Z" fill="${b}"/><rect x="22.5" y="16" width="3" height="19" rx="1.5" fill="#2c1d16"/>`;
        } else if (c.kind === 'dragonfly') {
          paths = `<ellipse cx="14" cy="20" rx="10" ry="3.5" transform="rotate(-12 14 20)" fill="${b}" opacity="0.9"/><ellipse cx="34" cy="20" rx="10" ry="3.5" transform="rotate(12 34 20)" fill="${b}" opacity="0.9"/><ellipse cx="15" cy="26" rx="8" ry="2.8" transform="rotate(8 15 26)" fill="${b}" opacity="0.75"/><ellipse cx="33" cy="26" rx="8" ry="2.8" transform="rotate(-8 33 26)" fill="${b}" opacity="0.75"/><rect x="22.5" y="12" width="3" height="27" rx="1.5" fill="${a}"/><circle cx="24" cy="12" r="3.4" fill="${a}"/>`;
        } else if (c.kind === 'hummingbird') {
          paths = `<path d="M12 18 L24 22 L38 14 C35 24 29 29 24 28 L16 35 L19 26 Z" fill="${b}"/><circle cx="20" cy="22" r="5" fill="${a}"/><path d="M15 21 L5 19" stroke="#2c1d16" stroke-width="2.4" stroke-linecap="round"/>`;
        } else if (c.kind === 'firefly') {
          paths = `<circle cx="24" cy="29" r="10" fill="${b}" opacity="0.45"/><circle cx="24" cy="29" r="6.2" fill="${a}"/><ellipse cx="16" cy="21" rx="7" ry="3.2" transform="rotate(-24 16 21)" fill="${b}"/><ellipse cx="32" cy="21" rx="7" ry="3.2" transform="rotate(24 32 21)" fill="${b}"/><circle cx="24" cy="17" r="4" fill="#2c1d16"/>`;
        } else {
          paths = `<ellipse cx="24" cy="26" rx="10" ry="12" fill="${a}" stroke="${b}" stroke-width="2.4"/><line x1="24" y1="15" x2="24" y2="38" stroke="${b}" stroke-width="1.6"/><circle cx="24" cy="13" r="4.5" fill="#2c1d16"/>`;
        }
        return h('div', 'critter-badge', html(`<svg viewBox="0 0 48 48" aria-hidden="true">${paths}</svg>`));
      };
      const periodLabel = (p: Critter['period']) => (p === 'day' ? 'Daytime' : p === 'night' ? 'Nighttime' : 'Day & Night');
      page.append(
        h(
          'div',
          'journal-banner',
          h('div', '', h('b', '', `Highland Critterpedia · ${foundCount} / ${CRITTERS.length}`), h('span', '', '  Each caught species lights up a sanctuary jar along the courtyard & kitchen wall.')),
          h('div', 'bead-pill', h('i', '', '✦'), `${s.beads} Sun Beads`),
        ),
        h(
          'div',
          'grid',
          ...CRITTERS.map((c) => {
            const rec = s.critters[c.id];
            const known = !!rec?.count;
            const sub = known ? `${periodLabel(c.period)} · Caught ×${rec!.count} · Best ${rec!.bestCm.toFixed(1)} cm` : '';
            const hidden = `Spotted during ${periodLabel(c.period).toLowerCase()} around: ${c.habitat}.`;
            return entry(known, critterSvg(c), c.name, sub, `${c.note} (${c.habitat})`, hidden);
          }),
        ),
      );
    } else if (tab === 'Stamps') {
      const today = dailyStampsFor(s.day);
      const stampCard = (title: string, note: string, cur: number, target: number, beads: number, doneStamp: boolean) => {
        const pct = Math.round(Math.min(1, cur / Math.max(1, target)) * 100);
        const barFill = h('i');
        barFill.style.width = `${pct}%`;
        return h(
          'div',
          `stamp-card${doneStamp ? ' done' : ''}`,
          doneStamp ? h('span', 'stamp-seal', 'Stamped') : null,
          h('b', '', title),
          h('p', '', note),
          h(
            'div',
            'stamp-meta',
            h('span', '', `${Math.min(cur, target)}/${target}`),
            h('div', 'stamp-bar', barFill),
            h('span', 'stamp-reward', `+${beads} ✦`),
          ),
        );
      };
      page.append(
        h(
          'div',
          'journal-banner',
          h('div', '', h('b', '', `Ridge Stamps · ${seasonOf(s.day).name}`), h('span', '', isCaravanDay(s.day) ? '  The Llama Caravan is camped at Cloud-Gate Waystation today!' : '  Spend Sun Beads when the Llama Caravan visits on odd days.')),
          h('div', 'bead-pill', h('i', '', '✦'), `${s.beads} Sun Beads`),
        ),
        h(
          'div',
          'stamp-sec',
          h('h3', '', `Today’s Stamps (Day ${s.day})`),
          h(
            'div',
            'stamp-grid',
            ...today.map((st) => stampCard(st.title, st.note, s.dailyProgress[st.id] ?? 0, st.target, st.beads, s.dailyDone.includes(st.id))),
          ),
        ),
        h(
          'div',
          'stamp-sec',
          h('h3', '', 'Lifetime Ridge Milestones'),
          h(
            'div',
            'stamp-grid',
            ...LIFETIME_STAMPS.map((st) => {
              const [cur, max] = st.progress(s);
              const claimed = s.stampsClaimed.includes(st.id);
              return stampCard(st.title, st.note, cur, max, st.beads, claimed);
            }),
          ),
        ),
      );
    } else if (tab === 'Guests') {
      page.append(h('div', 'grid', ...guests.map((g) => {
        const n = s.met[g.id] ?? 0;
        return entry(n > 0, dot(g.kind === 'spirit' ? '#6d78c9' : '#c98a4a'), g.name, `${g.kind}, ${n} visit${n === 1 ? '' : 's'}`, g.story.length ? g.story.slice(0, n).join(' ') : g.intro, 'Someone out in the fog.');
      })));
    } else {
      page.append(h('div', 'grid', ...Object.entries(BLESSINGS).map(([id, b]) => entry(s.blessingsSeen.includes(id), dot('#e2b04c'), b.name, s.active.some((a) => a.replace('~', '') === id) ? 'with you today' : '', b.dawn, 'A kindness you have not been paid yet.'))));
    }
    const box = h('div', 'veil on', h('div', 'panel book', h('header', '', h('h2', '', 'Journal'), ...['Potatoes', 'Cookbook', 'Critters', 'Stamps', 'Terraces', 'Guests', 'Blessings'].map((t) => button(`tab${t === tab ? ' sel' : ''}`, t, () => this.journal(s, guests, done, t, onRenameSpecial))), button('btn alt', 'Close', done, 'J')), page));
    this.show(box);
    this.onKeyAct = done;
  }

  caravan(
    s: GameState,
    stock: CaravanItem[],
    opts: { onBuy: (item: CaravanItem) => void; done: () => void },
  ) {
    const cards = stock.map((item) => {
      const ownedStyle = !!item.styleKey && s.boughtStyles.includes(item.styleKey);
      const soldToday = s.caravanBought.includes(item.id);
      const disabled = ownedStyle || soldToday || s.beads < item.cost;
      const sw = h('span', 'swatch');
      sw.style.background = item.swatch;
      const tag = item.kind === 'style' ? (item.where === 'wardrobe' ? 'Exclusive Wardrobe' : 'Exclusive Decor') : item.kind === 'seed' ? 'Rare Seed Pouch' : 'Valley Specialty';
      const btnLabel = ownedStyle ? 'Owned' : soldToday ? 'Sold out' : s.beads < item.cost ? 'Need Beads' : 'Trade';
      const b = button(disabled ? 'btn alt compact' : 'btn compact', btnLabel, () => !disabled && opts.onBuy(item));
      b.disabled = disabled;
      return h(
        'div',
        `caravan-card${ownedStyle || soldToday ? ' sold' : ''}`,
        h('div', 'caravan-head', sw, h('div', '', h('b', '', item.name), h('small', '', tag))),
        h('p', '', item.note),
        h('div', 'caravan-foot', h('span', 'bead-cost', `✦ ${item.cost} Sun Beads`), b),
      );
    });
    const box = h(
      'div',
      'panel sheet caravan-sheet on',
      h(
        'div',
        'style-bar',
        h('div', 'style-title', h('h2', '', 'Traveling Llama Caravan'), h('div', 'bead-pill', h('i', '', '✦'), `${s.beads} Sun Beads`)),
        h('div', 'style-actions', button('btn compact', 'Done', opts.done, 'Esc')),
      ),
      h(
        'div',
        'in',
        h('div', 'note', '“Bright blankets, rare mountain seeds, and festival cloth — traded gladly for Sun Beads earned from stamps, critters, and neighbor favors.”'),
        h('div', 'caravan-grid', ...cards),
      ),
    );
    if (this.modal?.classList.contains('caravan-sheet')) box.style.animation = 'none';
    this.show(box);
    this.onKeyAct = opts.done;
  }

  composeMail(
    s: GameState,
    recipients: { id: string; name: string; kind: string }[],
    onSend: (toId: string, toName: string, itemId: string) => void,
    cancel: () => void,
    selectedTo?: string,
    selectedItem?: string,
  ) {
    const stock = pantry(s);
    const to = recipients.find((r) => r.id === selectedTo) ?? recipients[0];
    const itemId = stock.some(([id]) => id === selectedItem) ? selectedItem : stock[0]?.[0];
    const sendBtn = button('btn', to && itemId ? `Mail ${nameOf(itemId)} to ${to.name}` : 'Pick a gift', () => {
      if (to && itemId) onSend(to.id, to.name, itemId);
    }, 'E');
    sendBtn.disabled = !to || !itemId;

    const box = h(
      'div',
      'panel sheet on',
      h(
        'div',
        'in',
        h('div', 'top', h('h2', '', 'Send a Letter & Gift'), h('div', 'note', 'Tuck a harvest gift into a letter pouch. Your friend will send back a reply postcard & seeds by tomorrow morning!')),
        h(
          'div',
          'mail-who-grid',
          ...recipients.map((r) => {
            const b = button(`mail-who-btn${to?.id === r.id ? ' sel' : ''}`, '', () => this.composeMail(s, recipients, onSend, cancel, r.id, itemId));
            b.append(h('span', '', r.name), h('small', '', r.kind));
            return b;
          }),
        ),
        h(
          'div',
          'items',
          ...(stock.length
            ? stock.map(([id, n]) => this.itemButton(id, n, itemId === id, false, () => this.composeMail(s, recipients, onSend, cancel, to?.id, id)))
            : [h('div', 'note', 'Your basket and larder are empty — harvest a tuber or herb first.')]),
        ),
        h('div', 'foot', button('btn alt', 'Cancel', cancel, 'Esc'), sendBtn),
      ),
    );
    if (this.modal?.classList.contains('sheet')) box.style.animation = 'none';
    this.show(box);
    this.onKeyAct = () => {
      if (to && itemId) onSend(to.id, to.name, itemId);
    };
  }

  settings(v: Settings, on: { volume: (n: number) => void; quality: (q: Quality) => void; touch: (t: TouchMode) => void; fastPrep?: (b: boolean) => void; done: () => void; reset: () => void }) {
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.value = String(Math.round(v.volume * 100));
    range.id = 'vol';
    range.oninput = () => on.volume(Number(range.value) / 100);
    const lab = h('label', '', 'Volume') as HTMLLabelElement;
    lab.htmlFor = 'vol';
    const seg = h('div', 'seg');
    const draw = (q: Quality) => seg.replaceChildren(...(['auto', 'low', 'medium', 'high'] as const).map((k) => button(k === q ? 'sel' : '', k[0]!.toUpperCase() + k.slice(1), () => { on.quality(k); draw(k); })));
    draw(v.quality);
    const tSeg = h('div', 'seg');
    const fSeg = h('div', 'seg');
    const drawFast = (b: boolean) => {
      fSeg.replaceChildren(
        button(!b ? 'sel' : '', 'Unhurried', () => { on.fastPrep?.(false); drawFast(false); }),
        button(b ? 'sel' : '', 'Seasoned Hands', () => { on.fastPrep?.(true); drawFast(true); }),
      );
    };
    drawFast(v.fastPrep);
    const keysEl = h('div', 'keys');
    const key = (k: string, t: string) => [h('div', '', ...k.split(' ').map((x) => h('kbd', '', x))), h('div', '', t)];
    const drawKeys = () => {
      if (this.touch.enabled) {
        keysEl.replaceChildren(
          ...key('Stick', 'Walk (push gently to stroll)'),
          ...key('Hurry', 'Toggle faster stride'),
          ...key('Drag', 'Look around; pinch to zoom'),
          ...key('Action', 'Touch, pick, dig, cook, serve'),
        );
      } else {
        keysEl.replaceChildren(
          ...key('W A S D', 'Walk (or arrow keys)'),
          ...key('Shift', 'Hurry, if you must'),
          ...key('E', 'Touch, pick, continue'),
          ...key('Drag', 'Look around; scroll to zoom'),
          ...key('J', 'Journal'),
        );
      }
    };
    const drawTouch = (t: TouchMode) => {
      tSeg.replaceChildren(...(['auto', 'on', 'off'] as const).map((k) => button(k === t ? 'sel' : '', k[0]!.toUpperCase() + k.slice(1), () => { on.touch(k); drawTouch(k); drawKeys(); })));
    };
    drawTouch(v.touch);
    drawKeys();
    let armed = false;
    const reset = button('btn alt', 'Start over', () => {
      if (armed) return on.reset();
      armed = true;
      reset.textContent = 'Really erase the farm?';
    });
    const box = h(
      'div',
      'veil on',
      h(
        'div',
        'panel opts',
        h(
          'div',
          'in',
          h('h2', '', 'Settings'),
          lab,
          range,
          h('label', '', 'Graphics'),
          seg,
          h('p', 'fine', 'Auto adjusts sharpness to keep things smooth.'),
          h('label', '', 'Touch controls'),
          tSeg,
          h('label', '', 'Mastered recipe prep'),
          fSeg,
          h('p', 'fine', 'Seasoned Hands speeds up peeling, chopping, batán, skillet & simmering for any dish you have cooked 3+ times.'),
          keysEl,
          h('div', 'row', reset, button('btn', 'Back', on.done, 'Esc')),
        ),
      ),
    );
    this.show(box);
    this.onKeyAct = null;
  }

  title(has: boolean, on: { start: () => void; fresh: () => void; settings: () => void }) {
    let armed = false;
    const over = button('btn alt', 'New farm', () => {
      if (armed) return on.fresh();
      armed = true;
      over.textContent = 'Erase the old one?';
    });
    const e = h('div', 'title on', h('h1', '', 'Small', document.createElement('br'), 'Potatoes'), h('div', 'sub', 'Cloud Kitchen'), h('div', 'rule'), h('div', 'go', button('btn', has ? 'Back to the ridge' : 'Begin the morning', on.start, 'E'), has && over, button('btn alt', 'Settings', on.settings)));
    this.show(e);
    this.onKeyAct = on.start;
  }

  dawn(title: string, lines: string[], seconds = 8) {
    const e = h('div', 'dawn', h('b', '', title), ...lines.map((l) => h('p', '', l)));
    this.root.append(e);
    setTimeout(() => (e.style.opacity = '0'), seconds * 1000);
    setTimeout(() => e.remove(), seconds * 1000 + 1100);
  }

  fps(text: string | null) {
    this.fpsEl.classList.toggle('hide', text === null);
    if (text !== null) this.fpsEl.textContent = text;
  }
}
