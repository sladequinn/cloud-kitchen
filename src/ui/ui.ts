import './style.css';
import { BLESSINGS, DECOR_CATALOG, DISHES, HERBS, isGrowableTuber, isTuber, nameOf, TUBERS, tuber, type Dish } from '../content';
import { type DecorState, type GameState, pantry, type Quality, type Settings, type TouchMode } from '../game/state';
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

  constructor(root: HTMLElement) {
    this.root = root;
    const svg = html(`<svg viewBox="0 0 66 40"><path d="M4 34 A29 29 0 0 1 62 34" fill="none" stroke="#f6ead0" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 5.4"/><path d="M1 37 L18 30 L27 34 L41 26 L65 37" fill="none" stroke="#f6ead0" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle r="6.5" fill="#ffc34d"/></svg>`);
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
    const k = `${day}${label}${night}`;
    if (k === this.dialKey) return;
    this.dialKey = k;
    this.sunMark.setAttribute('fill', night ? '#dfe4ff' : '#ffc34d');
    this.dialText.replaceChildren(h('b', '', `Day ${day}`), h('span', '', label));
    void phase;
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

  tool(t: { title: string; hint: string; progress?: number } | null) {
    if (!t) {
      this.toolEl.classList.add('hide');
      this.toolKey = '';
      return;
    }
    const k = `${t.title}|${t.hint}|${t.progress === undefined}`;
    if (k !== this.toolKey) {
      this.toolKey = k;
      this.toolEl.replaceChildren(h('div', 't', t.title), h('div', 'h', t.hint), ...(t.progress === undefined ? [] : [h('div', 'bar', h('i'))]));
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
    const tick = () => {
      if (!box.isConnected) return;
      say.textContent += words[i++] ?? '';
      if (i < words.length) setTimeout(tick, 24);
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

  seeds(s: GameState, level: number, pickFn: (id: string) => void, cancel: () => void) {
    const list = pantry(s).filter(([id]) => isGrowableTuber(id));
    const fits = (id: string) => {
      const t = tuber(id)!;
      return level >= t.home[0] && level <= t.home[1];
    };
    const first = list.find(([id]) => fits(id)) ?? list[0];
    this.show(
      h('div', 'panel sheet on', h('div', 'in',
        h('div', 'top', h('h2', '', 'Plant a seed crop'), h('div', 'note', `This is ${levelNames[level]}. A teal dot marks crops that yield an heirloom harvest here; the rest will still grow.`)),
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

  decorate(current: DecorState, onChange: (next: DecorState) => void, done: () => void) {
    const sections: { key: keyof DecorState; label: string }[] = [
      { key: 'textile', label: 'Kitchen & Bench Textiles' },
      { key: 'lantern', label: 'Lantern Glow' },
      { key: 'garland', label: 'Eaves Garland' },
      { key: 'sign', label: 'Kitchen Sign' },
    ];
    const body = h(
      'div',
      'decor-groups',
      ...sections.map(({ key, label }) =>
        h(
          'div',
          'decor-group',
          h('h3', '', label),
          h(
            'div',
            'decor-grid',
            ...DECOR_CATALOG[key].map((opt) => {
              const active = current[key] === opt.id;
              const b = button(`decor-btn${active ? ' sel' : ''}`, '', () => onChange({ ...current, [key]: opt.id } as DecorState));
              const sw = h('span', 'swatch');
              sw.style.background = opt.swatch;
              b.append(sw, h('span', 'decor-copy', h('b', '', opt.name), h('small', '', opt.note)));
              return b;
            }),
          ),
        ),
      ),
    );
    const prevScroll = this.modal?.querySelector('.in')?.scrollTop ?? 0;
    const box = h(
      'div',
      'panel sheet decor-sheet on',
      h('div', 'in',
        h('div', 'top', h('h2', '', 'Decorate the Kitchen'), h('div', 'note', 'Changes appear live across your kitchen, lanterns, and overlook bench.')),
        body,
        h('div', 'foot', button('btn', 'Done', done, 'Esc')),
      ),
    );
    if (this.modal?.classList.contains('decor-sheet')) box.style.animation = 'none';
    this.show(box);
    box.querySelector('.in')!.scrollTop = prevScroll;
    this.onKeyAct = done;
  }

  cookSheet(s: GameState, chosen: string[], match: (parts: string[]) => { name: string; blurb: string; dish: Dish | null; tags: string[]; special?: boolean } | null, wants: { who: string; dishes: string[]; text: string } | null, on: { change: (parts: string[]) => void; go: () => void; cancel: () => void }) {
    const stock = pantry(s);
    const m = match(chosen);
    const heirloomUsed = chosen.some((id) => (s.heirloom[id] ?? 0) > 0);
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
    const ideas = DISHES.map((d) => ({ d, parts: fill(d), want: wants?.dishes.includes(d.id) ?? false })).sort((a, b) => Number(b.want) - Number(a.want) || Number(!!b.parts) - Number(!!a.parts));
    const summary = m
      ? h(
          'span',
          'cook-summary',
          h('b', '', m.name),
          m.special ? h('span', 'badge-special', 'Chef’s Special') : null,
          heirloomUsed ? h('span', 'badge-heirloom', 'Heirloom') : null,
          `  ${m.blurb}`,
          m.special && m.tags.length ? h('small', 'cook-tags', ` (${m.tags.slice(0, 3).join(' · ')})`) : null,
        )
      : h('span', '', 'Choose 1–3 ingredients for a classic recipe or your own Chef’s Special.');
    const box = h('div', 'panel sheet on', h('div', 'in',
      h('div', 'top', h('h2', '', 'What shall we cook?'), h('div', 'note', wants ? `${wants.who}: “${wants.text}”` : 'Pick up to three things — classic dishes or your own Chef’s Special.')),
      h('div', 'cols',
        h('div', 'items', ...(stock.length ? stock.map(([id, n]) => this.itemButton(id, n, chosen.includes(id), (s.heirloom[id] ?? 0) > 0, () => toggle(id))) : [h('div', 'note', 'The larder is bare. The terraces are not.')])),
        h('div', 'ideas', ...ideas.map(({ d, parts, want }) => {
          const b = button(`idea${want ? ' want' : ''}`, d.name, () => parts && on.change(parts));
          b.append(h('small', '', parts ? d.blurb : `Needs ${d.wants.map((w) => (w.includes('*') ? 'any tuber' : nameOf(w[0]!))).join(' + ')}`));
          b.disabled = !parts;
          return b;
        }))),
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

  journal(s: GameState, guests: JournalGuest[], done: () => void, tab = 'Potatoes') {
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
          ...HERBS.map((t) => entry(s.found.includes(t.id), pic(t.id), t.name, 'herb', t.note, 'A herb, by the kitchen.')),
        ),
      );
    } else if (tab === 'Dishes') {
      page.append(h('div', 'grid', ...DISHES.map((d) => entry(s.dishes.includes(d.id), dot(d.look.sauce), d.name, d.tags.filter((x) => x !== 'tea').slice(0, 3).join(', '), d.blurb, `Try ${d.wants.map((w) => (w.includes('*') ? 'any tuber' : w.slice(0, 2).map((x) => (s.found.includes(x) ? nameOf(x) : 'something new')).join(' or '))).join(' with ')}.`))));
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
            h('span', `station-tag${s.frostStone?.ready ? ' ready' : ''}`, s.frostStone?.ready ? 'Frost Stones: Chuño ready!' : s.frostStone ? 'Frost Stones: freezing overnight' : 'Summit Frost Stones'),
            h('span', `station-tag${s.offering ? ' active' : ''}`, s.offering ? `Apacheta: ${s.offering.name} offered` : 'Apacheta Cairn'),
          );
        }
        if (lv === 3) {
          stations.push(
            h('span', `station-tag${s.sunRack?.ready ? ' ready' : ''}`, s.sunRack?.ready ? 'Sun Rack: Sun-Sweet Oca ready!' : s.sunRack ? 'Sun Rack: oca drying' : 'Sun-Drying Rack'),
            h('span', 'station-tag', `Hot Spring · Gourd ${s.water}/5`),
          );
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
      const decorBtn = button('btn', 'Decorate Kitchen', () => {
        this.close();
        this.openDecorate();
      });
      page.append(
        h('div', 'terrace-list', ...rows),
        h('div', 'terrace-foot',
          h('div', 'bond-section', h('h3', '', 'Animal Friends'), h('div', 'bond-grid', ...animals)),
          h('div', 'decor-callout', h('h3', '', 'Kitchen Style'), h('p', '', 'Swap woven textiles, lantern glow, eaves garlands, and sign art anytime.'), decorBtn),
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
    const box = h('div', 'veil on', h('div', 'panel book', h('header', '', h('h2', '', 'Journal'), ...['Potatoes', 'Dishes', 'Terraces', 'Guests', 'Blessings'].map((t) => button(`tab${t === tab ? ' sel' : ''}`, t, () => this.journal(s, guests, done, t))), button('btn alt', 'Close', done, 'J')), page));
    this.show(box);
    this.onKeyAct = done;
  }

  settings(v: Settings, on: { volume: (n: number) => void; quality: (q: Quality) => void; touch: (t: TouchMode) => void; done: () => void; reset: () => void }) {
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
    const box = h('div', 'veil on', h('div', 'panel opts', h('div', 'in', h('h2', '', 'Settings'), lab, range, h('label', '', 'Graphics'), seg, h('p', 'fine', 'Auto adjusts sharpness to keep things smooth.'), h('label', '', 'Touch controls'), tSeg, keysEl, h('div', 'row', reset, button('btn', 'Back', on.done, 'Esc')))));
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
