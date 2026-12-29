import * as THREE from 'three';
import { createSoundscape, GUESTS } from '../cast';
import {
  allUnlockables,
  BLESSINGS,
  buildReplyLetter,
  caravanStock,
  dailyStampsFor,
  daytimeBanter,
  garnishById,
  herb,
  isCaravanDay,
  isFestivalNight,
  isGrowableTuber,
  isStyleUnlocked,
  isTuber,
  LIFETIME_STAMPS,
  LOST_ITEMS,
  nameOf,
  NOOK_STAGES,
  offeringBlessing,
  seasonOf,
  tuber,
  type CaravanItem,
} from '../content';
import { Input } from '../core/input';
import { clamp, damp, smooth } from '../core/math';
import { Post } from '../core/post';
import { renderIcons } from '../ui/icons';
import { levelNames, UI } from '../ui/ui';
import { setSlot, Slot } from '../world/atmosphere';
import {
  COURTYARD_FIRE,
  COURTYARD_SEAT,
  GROVE_BENCH,
  GROVE_TREE,
  GROVE_TREE_2,
  POSTBOX_POS,
  SALT_HARVEST,
  SUN_STONE_POS,
  WorldAreas,
} from '../world/areas';
import { bedSurface, Terrain } from '../world/terrain';
import { Crops, LarderView } from '../world/crops';
import { Daylight } from '../world/daylight';
import { Kitchen } from '../world/kitchen';
import { Lanterns } from '../world/lanterns';
import { COURTYARD, groundAt, INTIHUATANA, K, KITCHEN, kitchenPoint, LEVELS, PLOTS, sAt, SKY_SPUR, SPRING, SPRING_Y, zAt, type PlotPos } from '../world/layout';
import { CARAVAN_POS, LivingWorld, type ActiveCritter } from '../world/living';
import { windUniform } from '../world/materials';
import { NOOK_BOUNDS } from '../world/nook';
import { Particles } from '../world/particles';
import { Scenery, Spring } from '../world/scenery';
import { Sky } from '../world/sky';
import { APACHETA, FarmStations, FROST_STONE, SUN_RACK } from '../world/stations';
import { Cook } from './cook';
import { Cooking } from './cooking';
import { Dig, Plant } from './dig';
import { dishModel, matchRecipe, recipeFrom, showStages } from './dishes';
import type { Activity, Env } from './env';
import { Herd, type Beast } from './herd';
import { DayNeighbors, type DayNeighbor } from './neighbors';
import { Player } from './player';
import { QualityControl } from './quality';
import { Rig, type Shot } from './rig';
import { castNight, Service } from './service';
import { add, fresh, load, loadSettings, owned, pantry, save, saveSettings, take, total, type CookLook, type DecorState, type GameState, type NookState } from './state';

interface Spot {
  pos: THREE.Vector3;
  label: string;
  sub?: string;
  act: (() => void) | null;
  /** Lower wins among things in reach. */
  rank: number;
}
interface Sweep {
  to: number;
  rate: number;
  done?: () => void;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BENCH = V(-4.4, LEVELS[7]!.h + 0.6, zAt(-26.2, -4.4));
const BATH = V(SPRING.x + 0.4, SPRING_Y, SPRING.z + SPRING.rz + 0.35);
const DAY_HOLD = 16.6;
const NIGHT_HOLD = 23.4;
const TMP_FWD = new THREE.Vector3();
const TMP_FOCUS = new THREE.Vector3();
const NIGHT_TINT = new THREE.Color(0.5, 0.42, 0.55);

export class Game implements Env {
  readonly scene = new THREE.Scene();
  readonly rig = new Rig();
  readonly post: Post;
  readonly input: Input;
  readonly ui: UI;
  readonly light: Daylight;
  readonly sky = new Sky();
  readonly terrain = new Terrain();
  readonly kitchen = new Kitchen();
  readonly lanterns = new Lanterns(this.kitchen);
  readonly scenery = new Scenery();
  readonly spring = new Spring();
  readonly stations = new FarmStations();
  readonly areas = new WorldAreas();
  readonly living = new LivingWorld();
  readonly crops = new Crops();
  readonly par = new Particles();
  readonly larder: LarderView;
  readonly cook = new Cook();
  readonly player = new Player(this.cook);
  readonly accent = new THREE.PointLight(0xffd9a4, 0, 3.2, 1.6);
  readonly sound = createSoundscape();
  readonly herd: Herd;
  readonly neighbors: DayNeighbors;
  readonly service: Service;
  readonly quality: QualityControl;
  settings = loadSettings();
  state: GameState;
  time = 0;
  night = 0;
  mode: 'title' | 'play' = 'title';
  private activity: Activity | null = null;
  private seat: { shot: Shot; pos: THREE.Vector3; heading: number; line: string } | null = null;
  private sweep: Sweep | null = null;
  private wide = 0;
  private fadeTo = 0;
  private fadeRate = 1.4;
  private after: { t: number; act: () => void }[] = [];
  private petting = 0;
  private saveIn = 8;
  private lampSound = 0;
  private held: THREE.Object3D | null = null;
  private heldKey = '';
  private steamK = 0;
  private rainK = 0;
  private spot: Spot | null = null;
  private nookPeek = false;
  private titleHour = 19.75;
  private hadSave: boolean;
  private frames = { n: 0, t: 0 };
  readonly debug = new URLSearchParams(location.search).has('debug');

  constructor(readonly gl: THREE.WebGLRenderer, canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    gl.shadowMap.enabled = true;
    this.ui = new UI(uiRoot);
    this.ui.icons = renderIcons(gl);
    this.post = new Post(gl);
    this.light = new Daylight(this.scene);
    this.input = new Input(canvas);
    this.ui.touch.attach(this.input);
    this.ui.touch.setMode(this.settings.touch);
    const saved = load();
    this.hadSave = !!saved;
    this.state = saved ?? fresh();
    this.larder = new LarderView(this.kitchen.larder);
    this.herd = new Herd(this);
    this.neighbors = new DayNeighbors((o) => gl.compile(o, this.rig.camera, this.scene));
    this.service = new Service(this, (o) => gl.compile(o, this.rig.camera, this.scene));
    this.service.ground = groundAt;
    this.service.busy = () => !!this.activity;
    this.service.onServed = () => {
      this.bumpStamp();
      this.saveNow();
    };
    this.service.onEmote = (pos, kind) => {
      this.living.popEmote(pos, kind);
      this.play('emote', { gain: 0.65 });
    };
    this.herd.onCrops = () => this.refreshCrops();
    this.service.onArrive = (at) => this.herd.announce(at);
    this.service.nav = this.herd.nav;
    this.herd.onDelivered = () => this.larder.sync(this.state.larder);
    this.kitchen.cutaway(this.lanterns.gourdMat, false, 0.35);
    this.kitchen.cutaway(this.lanterns.woodMat);
    this.scene.add(this.sky.root, this.terrain.root, this.kitchen.root, this.lanterns.root, this.scenery.root, this.spring.root, this.stations.root, this.areas.root, this.living.root, this.crops.root, this.par.mesh, this.cook.root, this.accent, this.herd.root, this.neighbors.root, this.service.root);
    this.quality = new QualityControl(gl, this.post, this.light, this.sky, this.scenery);
    this.quality.set(this.settings.quality);
    this.sound.setVolume(this.settings.volume);
    this.lanterns.onLight = (p) => {
      if (this.time - this.lampSound < 0.35) return;
      this.lampSound = this.time;
      const d = p.distanceTo(this.rig.camera.position);
      const q = p.clone().project(this.rig.camera);
      this.play('lantern', { gain: clamp(1.1 - d / 40, 0.12, 0.8), pan: clamp(q.z < 1 ? q.x * 0.7 : 0, -0.8, 0.8) });
    };
    this.ui.openJournal = () => this.openJournal();
    this.ui.openSettings = () => this.openSettings();
    this.ui.openDecorate = () => this.openDecorate();
    this.ui.openWardrobe = () => this.openWardrobe();
    this.ui.openNook = () => this.openNook();
    this.ui.onVoice = (who, idx) => this.playVoice(who, idx);
    const wake = () => void this.sound.start();
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);
    addEventListener('resize', () => this.quality.resize());
    addEventListener('pagehide', () => this.mode === 'play' && this.saveNow());
    this.applyState();
    this.openTitle();
  }

  // ---- Env

  play(event: string, opts?: { gain?: number; pan?: number; rate?: number }) {
    this.sound.play(event, opts);
  }
  refreshCrops(hidden?: string) {
    this.crops.sync((p) => this.state.plots[p.id] ?? { crop: null, growth: 0 }, hidden);
  }

  // ---- lifecycle

  private applyDecor() {
    const d = this.state.decor;
    this.kitchen.applyDecor(d);
    this.lanterns.setStyle(d.lantern);
    this.scenery.setTextile(d.textile);
    this.areas.setTextile(d.textile);
  }

  private applyNook(celebrate = false) {
    const n = this.state.nook;
    this.kitchen.applyNook(n, celebrate);
    this.player.nookPaved = n.stage >= 1;
  }

  private applyState() {
    const s = this.state;
    this.refreshCrops();
    this.larder.sync(s.larder);
    this.stations.sync(s);
    this.areas.sync(s);
    this.living.syncJars(s.critters);
    this.applyDecor();
    this.applyNook(false);
    this.cook.applyLook(s.look);
    this.checkUnlocks(true);
    this.lanterns.rich = s.rich;
    this.scenery.setBloom(this.gift('bloom'));
    this.player.place(s.pos[0], s.pos[1], Math.PI);
    this.rig.yaw = 0.25;
    this.rig.snap(this.player.pos);
    this.service.clear();
    this.herd.settle();
    this.herd.sync();
    if (!s.cast.length) s.cast = castNight(s);
    this.service.prepare();
    const rainy = seasonOf(s.day).id === 'mist' || this.gift('rain') > 0.2;
    this.service.setRain(rainy);
    this.neighbors.spawnForDay(s, rainy);
    this.ensureDailyFavor();
    this.living.syncLostItem(s.favor);
    if (s.phase !== 'day') {
      this.kitchen.heat = 1;
      if (s.phase === 'night') this.service.plan();
      if (s.phase === 'dusk') this.fallDusk(false);
    } else this.kitchen.heat = 0;
  }

  private openTitle() {
    this.mode = 'title';
    this.ui.showHud(false);
    this.cook.root.visible = false;
    this.ui.title(this.hadSave, {
      start: () => this.begin(),
      fresh: () => {
        this.state = fresh();
        this.applyState();
        this.begin();
      },
      settings: () => this.openSettings(() => this.openTitle()),
    });
  }

  begin() {
    this.ui.close();
    this.play('ui');
    this.fade(() => {
      this.mode = 'play';
      this.cook.root.visible = true;
      this.ui.showHud(true);
      this.rig.to(null, 0);
      this.rig.snap(this.player.pos);
      this.kitchen.heat = this.state.phase === 'day' ? 0 : 1;
      if (!this.state.hints.length) {
        const touch = this.ui.touch.enabled;
        this.hint('walk', touch ? 'Walk with the thumbstick on the left. Drag to look around and pinch to zoom.' : 'Walk with W A S D or the arrow keys. Drag to look around.');
        this.later(9, () => !this.activity && !this.state.found.some(isTuber) && this.hint('dig', touch ? 'Something is ready under those leaves. Walk up to a plant and tap Dig.' : 'Something is ready under those leaves. Walk up to a plant and press E.'));
      }
    });
  }

  private hint(id: string, text: string) {
    if (this.state.hints.includes(id)) return;
    this.state.hints.push(id);
    this.ui.toast(text, 7);
  }
  private later(t: number, act: () => void) {
    this.after.push({ t, act });
  }
  private fade(mid: () => void, rate = 1.6) {
    this.fadeTo = 1;
    this.fadeRate = rate;
    this.later(1 / rate + 0.15, () => {
      mid();
      this.fadeTo = 0;
    });
  }
  private checkUnlocks(silent = false) {
    const s = this.state;
    const newly: { name: string; where: 'wardrobe' | 'kitchen' | 'nook' }[] = [];
    for (const u of allUnlockables()) {
      if (s.unlockedSeen.includes(u.key)) continue;
      if (isStyleUnlocked(u.unlock, s)) {
        s.unlockedSeen.push(u.key);
        newly.push({ name: u.name, where: u.where });
      }
    }
    if (silent || !newly.length) return;
    this.play('discover');
    if (newly.length === 1) {
      const item = newly[0]!;
      const where = item.where === 'wardrobe' ? 'Cook’s Wardrobe' : item.where === 'nook' ? 'Cook’s Nook' : 'Decorate Kitchen';
      this.ui.toast(`New unlock: ${item.name} — place or wear it in ${where}!`, 6.5);
    } else {
      const names = newly.slice(0, 3).map((n) => n.name).join(', ');
      const more = newly.length > 3 ? ` +${newly.length - 3} more` : '';
      this.ui.toast(`Unlocked ${newly.length} new styles & trophies (${names}${more}) — check Nook, Wardrobe & Decor!`, 7);
    }
  }

  saveNow() {
    if (this.mode !== 'play') return;
    this.checkUnlocks(false);
    this.state.pos = [this.player.pos.x, this.player.pos.z];
    save(this.state);
  }

  // ---- panels

  openJournal() {
    if (this.activity || this.mode !== 'play') return;
    this.play('ui');
    this.ui.journal(
      this.state,
      GUESTS.map((g) => ({ id: g.id, name: g.name, kind: g.kind, intro: g.intro, story: g.story.map((b) => `“${b.lines[b.lines.length - 1]}”`) })),
      () => this.ui.close(),
      'Potatoes',
      (key, name) => {
        const sp = this.state.specials.find((x) => x.key === key);
        if (!sp) return;
        sp.name = name;
        if (this.state.carrying?.specialKey === key) this.state.carrying.name = name;
        this.play('ui', { gain: 0.7 });
        this.ui.toast(`Renamed house special to “${name}”.`, 3.6);
        this.saveNow();
      },
    );
  }
  openSettings(back?: () => void) {
    if (this.activity) return;
    const done = () => {
      saveSettings(this.settings);
      this.ui.close();
      back?.();
    };
    this.play('ui');
    this.ui.settings(this.settings, {
      volume: (n) => {
        this.settings.volume = n;
        this.sound.setVolume(n);
      },
      quality: (q) => {
        this.settings.quality = q;
        this.quality.set(q);
      },
      touch: (t) => {
        this.settings.touch = t;
        this.ui.touch.setMode(t);
      },
      fastPrep: (b) => {
        this.settings.fastPrep = b;
      },
      done,
      reset: () => {
        this.state = fresh();
        this.hadSave = false;
        this.sweep = null;
        this.applyState();
        save(this.state);
        done();
        if (this.mode === 'play') this.begin();
      },
    });
    this.closeWith = done;
  }
  private closeWith: (() => void) | null = null;

  // ---- time

  private moveTo(hour: number, seconds: number, done?: () => void) {
    this.sweep = { to: hour, rate: Math.max(0.02, (hour - this.state.hour) / seconds), done };
  }

  /** Lighting the oven is what lets the evening begin. */
  fallDusk(show = true) {
    const s = this.state;
    s.phase = 'dusk';
    this.neighbors.clear();
    this.kitchen.heat = Math.max(this.kitchen.heat, 0.12);
    const night = () => {
      s.phase = 'night';
      this.service.plan();
      this.wide = 0;
      this.saveNow();
    };
    const roll = () => this.moveTo(20.35, clamp((20.35 - s.hour) * 17, 4, 40), night);
    if (s.hour < 17.6) this.moveTo(17.6, show ? 8 : 3, roll);
    else roll();
    if (show) {
      this.play('sizzle', { gain: 0.8 });
      this.ui.toast('The oven catches. Down the slope, the day takes the hint.', 6);
      // Stay with the fire a moment, then dip to the valley. Flying there would go through the roof.
      const o = kitchenPoint(K.oven.x, K.oven.z);
      const y = this.player.pos.y;
      this.rig.to({ pos: V(o.x + 0.5, y + 1.3, o.z + 2.75), look: V(o.x + 0.32, y + 0.8, o.z + 0.3), fov: 42 }, 1.4);
      const still = () => this.rig.inShot && !this.activity && !this.ui.modal && !this.seat;
      this.later(3, () => {
        if (!still()) return;
        this.fade(() => {
          if (!still()) return;
          this.wide = 0.001;
          this.rig.to(this.duskShot(0), 0);
        });
      });
    }
  }
  private duskShot(t: number): Shot {
    // Out over the clouds while the sun goes, then down toward the steps and the kitchen as the lamps catch.
    const e = smooth(8, 40, t);
    return { pos: V(-13 + e * 4.4, 10 + e * 0.9, -8 + e * 9.5), look: V(7 - e * 4.6, 3.6 - e * 2.6, 16 + e * 6), fov: 50 };
  }

  private rest() {
    const s = this.state;
    this.play('ui');
    const close = () => this.ui.close();
    const until = (h: number, line: string) => () => {
      close();
      this.fade(() => {
        this.state.hour = Math.max(s.hour, h - 0.9);
        this.moveTo(h, 9);
        this.ui.toast(line, 6);
        this.saveNow();
      });
    };
    const nookLabel = s.nook.stage < 3 ? `Expand Cook’s Nook (Stage ${s.nook.stage}/3)` : 'Furnish Cook’s Nook';
    if (s.phase === 'day') {
      const o: { label: string; act: () => void; alt?: boolean }[] = [];
      if (s.hour < 11.4) o.push({ label: 'Doze until midday', act: until(12, 'You slept through nothing important.') });
      if (s.hour < 16.4) o.push({ label: 'Doze until the light turns gold', act: until(16.9, 'The light has gone long and yellow. The oven is ready when you are.') });
      o.push({ label: 'Sleep through to tomorrow', act: () => { close(); this.sleep(); }, alt: o.length > 0 });
      const opts = [...o.slice(-2), { label: nookLabel, act: () => { close(); this.openNook(); }, alt: true }, { label: 'Not yet', act: close, alt: true }];
      this.ui.talk('The daybed', 'Four blankets, one llama hair on each. The mountain will wait.', opts);
    } else {
      const busy = this.service.visits.length > 0;
      this.ui.talk('The daybed', busy ? 'There is still someone at the counter. They would understand. They might even wash up.' : 'The kettle is off the heat, the fog is all the way up, and the blankets are exactly the right weight.', [
        { label: 'Sleep until morning', act: () => { close(); this.sleep(); } },
        { label: nookLabel, act: () => { close(); this.openNook(); }, alt: true },
        { label: 'Stay up a while', act: close, alt: true },
      ]);
    }
  }

  sleep() {
    this.fade(() => this.dawn(), 0.9);
  }

  private dawn() {
    const s = this.state;
    this.herd.settle();
    this.service.clear();
    for (const [id, n] of Object.entries(s.basket)) add(s.larder, id, n);
    s.basket = {};
    s.carrying = null;
    s.active = [...s.pending];
    s.pending = [];
    const has = (b: string) => s.active.some((a) => a.replace('~', '') === b);
    const full = (b: string) => s.active.includes(b);
    const wet = has('rain') || full('bloom');
    for (const p of PLOTS) {
      const q = s.plots[p.id]!;
      q.watered = false;
      if (!q.crop || q.growth >= 1) continue;
      const t = tuber(q.crop);
      const happy = !!p.bed.greenhouse || !t || (p.bed.level >= t.home[0] && p.bed.level <= t.home[1]);
      const hollowBonus = p.bed.greenhouse ? 0.25 : 0;
      q.growth = Math.min(1, q.growth + 0.34 + (happy ? 0.2 : 0) + hollowBonus + (wet ? (full('rain') || full('bloom') ? 0.45 : 0.2) : 0) + (t ? 0 : 0.5));
      if (q.growth > 0.985) q.growth = 1;
    }
    const lines: string[] = [];
    if (s.sunRack && !s.sunRack.ready) {
      s.sunRack.ready = true;
      lines.push('The oca on your drying rack has sweetened in the mountain sun.');
    }
    if (s.frostStone && !s.frostStone.ready) {
      s.frostStone.ready = true;
      lines.push('High frost settled on the summit stones. Your potato has turned to chuño.');
    }
    if (s.offering) s.offering = null;
    for (const b of s.active) {
      const id = b.replace('~', '');
      if (!s.blessingsSeen.includes(id)) s.blessingsSeen.push(id);
      const t = BLESSINGS[id];
      if (t) lines.push(b === id ? t.dawn : t.small);
    }
    if (has('glow')) s.rich = Math.min(1, s.rich + (full('glow') ? 0.6 : 0.2));
    if (has('giant')) {
      const p = PLOTS.find((q) => q.id === 'l0b-1-0')!;
      s.plots[p.id] = { crop: 'amarilla', growth: 1, giant: full('giant') ? 1 : 0.5 };
    }
    if (has('rare-seed')) {
      const rare = ['queqorani', 'qachun-waqachi', 'choclo', 'maiz-morado', 'mashua', 'oca'].sort((a, b) => Number(s.found.includes(a)) - Number(s.found.includes(b)));
      add(s.larder, rare[0]!, full('rare-seed') ? 2 : 1);
      if (full('rare-seed')) add(s.larder, rare[1]!, 2);
    }
    if (has('helpful-llama')) {
      const ripe = PLOTS.filter((p) => s.plots[p.id]!.growth >= 1 && isGrowableTuber(s.plots[p.id]!.crop ?? '') && !s.plots[p.id]!.giant && s.found.includes(s.plots[p.id]!.crop!)).slice(0, full('helpful-llama') ? 5 : 1);
      for (const p of ripe) {
        add(s.larder, s.plots[p.id]!.crop!, 2);
        s.plots[p.id] = { crop: null, growth: 0 };
      }
      if (!ripe.length) add(s.larder, s.found.find(isGrowableTuber) ?? 'amarilla', full('helpful-llama') ? 4 : 1);
    }
    // Deliver personalized next-morning reply postcards for any letters mailed yesterday.
    if (s.outbox.length) {
      let replied = 0;
      for (const sent of s.outbox) {
        const rep = buildReplyLetter(sent.guestId, sent.guestName, sent.itemId, sent.itemName, s.day + 1);
        s.inbox.push({
          id: `reply-${s.day + 1}-${sent.guestId}-${replied}`,
          fromId: sent.guestId,
          fromName: sent.guestName,
          text: rep.text,
          giftId: rep.giftId,
          giftCount: rep.giftCount,
          beads: rep.beads,
          read: false,
        });
        replied++;
      }
      s.outbox = [];
      lines.push(
        replied === 1
          ? 'A warm reply postcard has arrived at the Cloud-Gate postbox!'
          : `${replied} reply postcards are waiting in the Cloud-Gate postbox!`,
      );
    }
    s.day++;
    s.hour = 5.35;
    s.phase = 'day';
    s.fireStoked = false;
    s.servedTonight = [];
    s.dailyProgress = {};
    s.dailyDone = [];
    s.caravanBought = [];
    s.favor = null;
    s.cast = castNight(s);
    const nextSeason = seasonOf(s.day);
    if ((s.day - 1) % 3 === 0) {
      lines.push(`${nextSeason.name} has arrived — ${nextSeason.note}`);
    }
    if (isCaravanDay(s.day)) {
      lines.push('The Traveling Llama Caravan has set out bright blankets at Cloud-Gate Waystation.');
    }
    if (isFestivalNight(s.day)) {
      lines.push('Tonight is a Lantern Festival — light the clay oven at dusk to watch sky lanterns rise.');
    }
    this.service.prepare();
    const rainy = nextSeason.id === 'mist' || has('rain');
    this.service.setRain(rainy);
    this.neighbors.spawnForDay(s, rainy);
    this.ensureDailyFavor();
    this.living.syncJars(s.critters);
    this.living.syncLostItem(s.favor);
    this.kitchen.heat = 0;
    this.herd.morning(full('helpful-llama'));
    const b = kitchenPoint(K.bed.x - 1.35, K.bed.z + 0.5);
    this.seat = null;
    this.player.place(b.x, b.z, 0.2);
    this.cook.pose = 'free';
    this.rig.yaw = -2.6;
    this.rig.pitch = 0.2;
    this.rig.snap(this.player.pos);
    this.rig.to({ pos: V(1.2, 12.6, zAt(-6.4, 1.2)), look: V(4.5, 5.2, zAt(18, 4)), fov: 48 }, 0);
    this.wide = 0;
    this.refreshCrops();
    this.larder.sync(s.larder);
    this.stations.sync(s);
    this.areas.sync(s);
    this.lanterns.rich = s.rich;
    this.scenery.setBloom(this.gift('bloom'));
    this.moveTo(7.1, 17);
    this.later(6.5, () => this.rig.inShot && this.rig.to(null, 4));
    if (!lines.length) lines.push(['The fog has gone back down. Everything is where you left it, only taller.', 'A quiet night. The potatoes used it well.', 'Morning. The alpacas have been up for hours and would like you to know.'][s.day % 3]!);
    this.ui.dawn(`Day ${s.day} · ${nextSeason.name}`, lines, 6 + lines.length * 2.2);
    if (s.active.length) this.play('blessing');
    this.saveNow();
  }

  /** Strength of a blessing today: 0, a token 0.4, or full. */
  private gift(id: string): number {
    return this.state.active.includes(id) ? 1 : this.state.active.includes(`${id}~`) ? 0.4 : 0;
  }

  private tick(dt: number) {
    const s = this.state;
    if (this.sweep) {
      s.hour = Math.min(this.sweep.to, s.hour + this.sweep.rate * dt);
      if (s.hour >= this.sweep.to) {
        const d = this.sweep.done;
        this.sweep = null;
        d?.();
      }
      return;
    }
    if (this.activity || this.ui.modal) return;
    const pace = this.seat ? 9 : 1;
    if (s.phase === 'day') s.hour = Math.max(s.hour, Math.min(DAY_HOLD, s.hour + (dt / 80) * pace));
    else if (s.phase === 'night') s.hour = Math.max(s.hour, Math.min(NIGHT_HOLD, s.hour + (dt / 110) * pace));
    if (s.sunRack && !s.sunRack.ready && (s.day > s.sunRack.placedDay || s.hour >= s.sunRack.readyAt)) {
      s.sunRack.ready = true;
      this.stations.sync(s);
      this.play('discover');
      this.ui.toast('The oca on the drying rack has turned into Sun-Sweet Oca!', 5.5);
    }
  }

  // ---- things to touch

  private spots(): Spot[] {
    const s = this.state;
    const p = this.player.pos;
    const out: Spot[] = [];
    const near = (v: THREE.Vector3, r: number) => Math.hypot(v.x - p.x, v.z - p.z) < r && Math.abs(v.y - p.y) < 2;
    const carrying = s.carrying;
    const kp = (x: number, y: number, z: number) => V(KITCHEN.x + x, KITCHEN.y + K.deck + y, KITCHEN.z + z);

    const v = this.service.nearest(p);
    if (v) {
      const at = v.g.speechPoint(V(0, 0, 0)).add(V(0, 0.3, 0));
      if (carrying && v.phase === 'ordered') out.push({ pos: at, label: `Serve ${v.def.name}`, sub: carrying.name, act: () => void this.service.serve(v), rank: -3 });
      else if (carrying) out.push({ pos: at, label: `Ask what ${v.def.name} would like`, act: () => this.service.greet(v), rank: -3 });
      else out.push({ pos: at, label: `Talk with ${v.def.name}`, act: () => this.service.greet(v), rank: v.phase === 'waiting' ? -2 : 0.6 });
    }
    const counter = kp(0.2, 1.25, K.counterZ - 0.2);
    if (p.z < KITCHEN.z + K.counterZ && Math.abs(p.z - KITCHEN.z - K.counterZ) < 1.5 && Math.abs(p.x - KITCHEN.x) < K.counterHalf + 0.4 && Math.abs(p.y - KITCHEN.y) < 1) {
      const c = counter.clone().setX(clamp(p.x, counter.x - 1.6, counter.x + 1.6));
      if (carrying) out.push({ pos: c, label: `Taste the ${carrying.name} yourself`, act: () => this.taste(), rank: 0.8 });
      else out.push({ pos: c, label: 'Cook something', act: () => this.openCook(), rank: 0 });
    }
    const oven = kp(K.oven.x, 1.7, K.oven.z);
    if (near(oven, 2.1)) {
      if (s.phase === 'day') out.push({ pos: oven, label: 'Light the oven', sub: 'and let evening come', act: () => this.lightOven(), rank: -0.5 });
      else out.push({ pos: oven, label: 'Warm your hands', act: () => this.warm(), rank: 1.2 });
    }
    const bed = kp(K.bed.x, 0.9, K.bed.z);
    if (near(bed, 1.8)) out.push({ pos: bed, label: 'Rest', sub: s.phase === 'day' ? 'until later' : 'until morning', act: () => this.rest(), rank: 0.1 });
    const nookSpot = kp(4.92, 1.15, -1.72);
    if (near(nookSpot, 2.05)) {
      const canExpand = s.nook.stage < 3 && s.beads >= NOOK_STAGES[s.nook.stage + 1]!.cost;
      out.push({
        pos: nookSpot,
        label: 'Cook’s Nook',
        sub: canExpand
          ? `ready to expand to Stage ${s.nook.stage + 1}!`
          : s.nook.stage === 0
            ? 'expand into adobe cottage · rugs'
            : `Stage ${s.nook.stage}/3 · rugs, shelves & trophies`,
        act: () => this.openNook(),
        rank: canExpand ? -0.15 : 0.25,
      });
    }
    const shelf = kp(0.8, 1.4, -2.35);
    if (near(shelf, 1.75)) out.push({ pos: shelf, label: 'Decorate the kitchen', sub: 'sign, textiles & cookware', act: () => this.openDecorate(), rank: 0.7 });
    const wardrobe = kp(K.wardrobe.x, 0.85, K.wardrobe.z);
    if (near(wardrobe, 2.0)) out.push({ pos: wardrobe, label: 'Change outfit', sub: 'wardrobe, hats & hair', act: () => this.openWardrobe(), rank: 0.5 });
    if (near(BENCH, 1.7)) out.push({ pos: BENCH.clone().add(V(0, 0.7, 0)), label: 'Sit with the view', act: () => this.sit('bench'), rank: 0 });
    if (near(BATH, 1.65)) {
      if (s.water < 5) out.push({ pos: BATH.clone().add(V(0, 0.8, 0)), label: 'Hot spring', sub: 'fill gourd or soak', act: () => this.springChoice(), rank: 0.35 });
      else out.push({ pos: BATH.clone().add(V(0, 0.8, 0)), label: 'Put your feet in', act: () => this.sit('spring'), rank: 0.4 });
    }
    const rack = V(SUN_RACK.x, SUN_RACK.y + 0.95, SUN_RACK.z);
    if (near(rack, 1.75)) {
      if (s.sunRack?.ready) out.push({ pos: rack, label: 'Collect Sun-Sweet Oca', sub: '×2 ready', act: () => this.collectSunRack(), rank: -0.3 });
      else if (s.sunRack) out.push({ pos: rack, label: 'Oca sun-sweetening', sub: 'ready in a little while', act: null, rank: 1.1 });
      else out.push({ pos: rack, label: 'Sun-drying rack', sub: owned(s, 'oca') ? 'dry oca in the sun' : 'bring oca here to sweeten', act: () => this.useSunRack(), rank: 0.35 });
    }
    const frost = V(FROST_STONE.x, FROST_STONE.y + 0.65, FROST_STONE.z);
    if (near(frost, 1.85)) {
      if (s.frostStone?.ready) out.push({ pos: frost, label: 'Collect Chuño', sub: '×2 ready', act: () => this.collectFrostStone(), rank: -0.3 });
      else if (s.frostStone) out.push({ pos: frost, label: 'Freezing on the frost stones', sub: 'ready at dawn', act: null, rank: 1.1 });
      else out.push({ pos: frost, label: 'Summit frost stones', sub: 'leave a potato overnight for chuño', act: () => this.openFrostStone(), rank: 0.35 });
    }
    const cairn = V(APACHETA.bowlX, APACHETA.y + 0.75, APACHETA.bowlZ);
    if (near(cairn, 1.9)) {
      if (s.offering) out.push({ pos: cairn, label: 'Apacheta cairn', sub: 'offering laid for tomorrow’s dawn', act: null, rank: 1.1 });
      else out.push({ pos: cairn, label: 'Make an Apacheta offering', sub: 'invite a dawn blessing', act: () => this.openOffering(), rank: 0.25 });
    }

    // ---- Six Expanded Ridge Areas ----
    if (near(COURTYARD_FIRE, 2.55)) {
      const fireAt = COURTYARD_FIRE.clone().add(V(0, 1.0, 0));
      if (!s.fireStoked) out.push({ pos: fireAt, label: 'Starlight firepit', sub: 'sit or stoke the embers', act: () => this.firepitChoice(), rank: 0.25 });
      else out.push({ pos: fireAt, label: 'Sit by the firepit', sub: 'warm embers glowing', act: () => this.sit('firepit'), rank: 0.3 });
    }
    const groveNear = near(GROVE_TREE, 2.4) ? GROVE_TREE : near(GROVE_TREE_2, 2.4) ? GROVE_TREE_2 : null;
    if (groveNear) {
      const at = groveNear.clone().add(V(0, 1.45, 0));
      if (s.groveDay < s.day) out.push({ pos: at, label: 'Harvest Lúcuma', sub: 'golden grove fruit ×2', act: () => this.harvestLucuma(groveNear), rank: -0.25 });
      else out.push({ pos: at, label: 'Lúcuma grove', sub: 'fresh fruit ripens tomorrow', act: null, rank: 1.2 });
    }
    if (near(GROVE_BENCH, 1.95)) {
      out.push({ pos: GROVE_BENCH.clone().add(V(0, 0.95, 0)), label: 'Rest at the tea pavilion', sub: 'overlook the ridge & kitchen', act: () => this.sit('pavilion'), rank: 0.2 });
    }
    if (near(SALT_HARVEST, 2.65)) {
      const saltAt = SALT_HARVEST.clone().add(V(0, 0.9, 0));
      if (s.saltDay < s.day) out.push({ pos: saltAt, label: 'Rake Andean Pink Salt', sub: 'sal rosada ×2', act: () => this.harvestSalt(), rank: -0.25 });
      else out.push({ pos: saltAt, label: 'Mineral salt terraces', sub: 'fresh blush crystals by dawn', act: null, rank: 1.2 });
    }
    if (near(POSTBOX_POS, 2.15)) {
      const boxAt = POSTBOX_POS.clone().add(V(0, 1.55, 0));
      const unread = s.inbox.filter((m) => !m.read).length;
      out.push({
        pos: boxAt,
        label: 'Check traveler’s postbox',
        sub: unread > 0
          ? `${unread} reply postcard${unread === 1 ? '' : 's'} & gift!`
          : s.mailDay < s.day
            ? 'flag up · valley mail & send letters'
            : 'read notes or send a letter & gift',
        act: () => this.checkPostbox(),
        rank: unread > 0 || s.mailDay < s.day ? -0.35 : 0.25,
      });
    }
    if (isCaravanDay(s.day) && near(CARAVAN_POS, 2.85)) {
      out.push({
        pos: CARAVAN_POS.clone().add(V(0.35, 1.7, 0.35)),
        label: 'Browse Llama Caravan',
        sub: `✦ ${s.beads} Sun Beads · rare seeds & styles`,
        act: () => this.openCaravan(),
        rank: -0.25,
      });
    }
    if (near(SUN_STONE_POS, 2.3)) {
      const stoneAt = SUN_STONE_POS.clone().add(V(0, 1.75, 0));
      out.push({
        pos: stoneAt,
        label: 'Intihuatana Sun-Stone',
        sub: s.crestDay < s.day ? 'attune to the stars or gaze' : 'gaze from the summit crest',
        act: () => this.sunStoneChoice(),
        rank: 0.1,
      });
    }

    // ---- Daytime Neighbors, Lost Favor Item & Highland Critters ----
    const nb = this.neighbors.nearest(p);
    if (nb) {
      const fav = s.favor;
      const isFavOwner = fav && fav.guestId === nb.id && !fav.done;
      let sub = `visiting ${nb.spot.label}`;
      if (isFavOwner) {
        if (fav.kind === 'item' && fav.wantItem && owned(s, fav.wantItem) > 0) sub = `give ${nameOf(fav.wantItem)}!`;
        else if (fav.kind === 'lost' && fav.found) sub = `return ${fav.lostName}!`;
        else sub = fav.accepted ? 'favor in progress' : 'has a small favor';
      }
      out.push({
        pos: nb.g.root.position.clone().add(V(0, 1.75, 0)),
        label: `Chat with ${nb.def.name}`,
        sub,
        act: () => this.chatNeighbor(nb),
        rank: -0.5,
      });
    }
    if (s.favor?.kind === 'lost' && !s.favor.found && !s.favor.done && s.favor.lostPos) {
      const [lx, lz] = s.favor.lostPos;
      const lpos = V(lx, groundAt(lx, lz) + 0.55, lz);
      if (near(lpos, 2.15)) {
        out.push({
          pos: lpos,
          label: `Pick up ${s.favor.lostName ?? 'lost keepsake'}`,
          sub: `return to ${s.favor.guestName}`,
          act: () => this.pickLostItem(),
          rank: -0.55,
        });
      }
    }
    const crit = this.living.nearestCritter(p);
    if (crit) {
      out.push({
        pos: crit.pos.clone().add(V(0, 0.32, 0)),
        label: `Catch ${crit.def.name}`,
        sub: s.critters[crit.def.id] ? 'swing woven net' : 'new species!',
        act: () => this.catchCritter(crit),
        rank: -0.45,
      });
    }

    const beast = this.herd.nearest(p);
    if (beast) {
      const at = beast.a.root.position.clone().add(V(0, beast.kind === 'llama' ? 1.9 : beast.kind === 'alpaca' ? 1.45 : 0.95, 0));
      const n = total(s.basket);
      if (beast.kind === 'llama' && n && this.herd.llamaFree) out.push({ pos: at, label: 'Load the llama', sub: `${n} to carry`, act: () => { this.pose('pet', 0.9); this.herd.load(); }, rank: -1 });
      else if (beast.a.behavior === 'haul') out.push({ pos: at, label: 'She is working', sub: 'and would like you to notice', act: null, rank: 1 });
      else if (pantry(s).length > 0) out.push({ pos: at, label: `Greet the ${beast.kind}`, sub: 'pet or offer a treat', act: () => this.greetBeast(beast), rank: 0.3 });
      else out.push({ pos: at, label: `Pet the ${beast.kind}`, act: () => this.pet(beast.a), rank: 0.3 });
    }

    const found = this.herd.find(p);
    if (found) out.push({ pos: V(found.x, groundAt(found.x, found.z) + 0.5, found.z), label: s.found.includes(found.id) ? `Pick up the ${nameOf(found.id)}` : 'Pick up… whatever this is', act: () => this.pickUp(found), rank: -0.6 });
    let plot: PlotPos | null = null;
    let d = 1.25;
    const fx = p.x + Math.sin(this.player.heading) * 0.45;
    const fz = p.z + Math.cos(this.player.heading) * 0.45;
    for (const q of PLOTS) {
      if (Math.abs(q.y - p.y) > 0.8) continue;
      const k = Math.hypot(q.x - fx, q.z - fz);
      if (k < d) {
        d = k;
        plot = q;
      }
    }
    if (plot) out.push(this.plotSpot(plot));
    return out;
  }

  private plotSpot(plot: PlotPos): Spot {
    const s = this.state;
    const st = s.plots[plot.id]!;
    const at = V(plot.x, plot.y + (st.crop && st.growth >= 0.6 ? 0.95 : 0.55), plot.z);
    if (!st.crop) return { pos: at, label: 'Plant here', act: () => this.openSeeds(plot), rank: 0.5 };
    const known = s.found.includes(st.crop);
    const name = known ? nameOf(st.crop) : 'something new';
    if (st.growth < 1) {
      if (s.water > 0 && !st.watered) {
        return { pos: at, label: `Water young ${known ? name : 'leaves'}`, sub: `gourd ${s.water}/5`, act: () => this.waterPlot(plot), rank: 0.35 };
      }
      const left = Math.ceil((1 - st.growth) / 0.5);
      const dampNote = st.watered ? 'freshly watered · ' : '';
      return { pos: at, label: `Young ${known ? name : 'leaves'}`, sub: `${dampNote}${left > 1 ? 'a couple of nights yet' : 'ready tomorrow, or thereabouts'}`, act: null, rank: 2 };
    }
    if (!isTuber(st.crop)) return { pos: at, label: `Pick ${name}`, act: () => this.pickHerb(plot), rank: 0.5 };
    const sub = st.sweet ? 'there is something extra under here' : st.heirloom ? 'heirloom terrace · bonus harvest' : undefined;
    return { pos: at, label: st.giant ? 'Dig up… all of that' : `Dig up ${name}`, sub, act: () => this.dig(plot), rank: 0.4 };
  }

  private pose(p: 'pet' | 'cheer' | 'work', t: number) {
    this.cook.pose = p;
    this.petting = t;
  }
  private pet(a: { pet(): void; root: THREE.Object3D }) {
    a.pet();
    const q = a.root.position;
    this.player.heading = Math.atan2(q.x - this.player.pos.x, q.z - this.player.pos.z);
    this.pose('pet', 1.8);
    this.par.burst(5, () => ({ pos: q.clone().add(V(0, 0.9, 0)), spread: 0.25, size: 0.05, kind: 2, life: 1.8, alpha: 0.9, color: 0xffb27a, vel: V(0, 0.4, 0) }));
    this.bumpStamp('pet');
  }
  private warm() {
    this.pose('work', 2.4);
    this.play('ui');
    this.ui.toast('Clay holds the heat long after the fire has stopped trying.');
  }
  private taste() {
    const c = this.state.carrying!;
    this.state.carrying = null;
    this.pose('cheer', 1.6);
    this.play('serve');
    this.ui.toast(`You eat the ${c.name} standing up, as all cooks do. It is very good.`);
  }
  private pickUp(f: GameState['finds'][number]) {
    const s = this.state;
    s.finds = s.finds.filter((q) => q !== f);
    add(s.basket, f.id, 1);
    this.herd.sync();
    this.pose('pet', 0.8);
    this.play('pluck');
    if (!s.found.includes(f.id)) {
      s.found.push(f.id);
      this.play('discover');
      this.ui.toast(`${nameOf(f.id)}. New in the journal, with thanks to the capybara.`, 6);
    }
    this.saveNow();
  }
  private pickHerb(plot: PlotPos) {
    const s = this.state;
    const st = s.plots[plot.id]!;
    const id = st.crop!;
    add(s.basket, id, st.sweet ? 3 : 2);
    st.sweet = false;
    st.growth = 0.3;
    if (!s.found.includes(id)) {
      s.found.push(id);
      this.play('discover');
      this.ui.toast(`${nameOf(id)}. New in the journal.`);
    }
    this.play('pluck');
    this.pose('pet', 0.8);
    const y = plot.y + bedSurface(plot.bed, plot.x, sAt(plot.x, plot.z));
    this.par.burst(12, () => ({ pos: V(plot.x, y + 0.4, plot.z), spread: 0.2, size: 0.05, kind: 1, alpha: 1, life: 1.2, gravity: 1.4, color: 0x6f9a4c, vel: V((Math.random() - 0.5) * 1.1, 1.0, (Math.random() - 0.5) * 1.1) }));
    this.refreshCrops();
    this.bumpStamp('harvest');
    this.saveNow();
  }

  private start(a: Activity) {
    this.ui.close();
    this.ui.prompt(null);
    this.ui.showHud(false);
    this.activity = a;
  }
  private finish() {
    this.activity?.dispose();
    this.activity = null;
    this.herd.part(null);
    this.ui.showHud(true);
    this.cook.pose = 'free';
    this.player.sync(0, true);
    this.rig.to(null, 0.9);
    this.refreshCrops();
    this.larder.sync(this.state.larder);
    this.saveNow();
  }

  dig(plot: PlotPos) {
    this.herd.part(plot);
    this.start(
      new Dig(this, plot, (got) => {
        if (!got) return;
        this.bumpStamp('harvest');
        const n = total(this.state.basket);
        this.later(1.2, () => this.hint('replant', 'The bed is free again. Planting costs one potato and is over in three pats.'));
        if (n >= 4) this.later(5, () => this.hint('oven', 'When you fancy an evening, light the clay oven up in the kitchen. Until then it stays day.'));
      }),
    );
  }
  private openSeeds(plot: PlotPos) {
    this.play('ui');
    if (![...Object.keys(this.state.larder), ...Object.keys(this.state.basket)].some(isGrowableTuber)) {
      this.ui.toast('No seed potatoes in the bundle or the larder just now. Dig one up first.');
      return;
    }
    this.ui.seeds(
      this.state, plot.bed.level,
      (id) => {
        take(this.state, id);
        this.larder.sync(this.state.larder);
        const t = tuber(id)!;
        this.herd.part(plot);
        this.start(
          new Plant(this, plot, id, () => {
            const lv = plot.bed.level;
            const heirloom = !!plot.bed.greenhouse || (lv >= t.home[0] && lv <= t.home[1]);
            this.state.plots[plot.id] = { crop: id, growth: 0, heirloom };
            const msg = plot.bed.greenhouse
              ? `${t.name} settles into the Sun-Warmed Hollow — expect a fast heirloom harvest!`
              : heirloom
                ? `${t.name} loves ${levelNames[lv]} — expect an heirloom harvest!`
                : `${t.name} would rather be ${lv < t.home[0] ? 'higher up' : 'lower down'}, but it will make the best of it.`;
            this.ui.toast(msg);
          }),
        );
      },
      () => this.ui.close(),
      !!plot.bed.greenhouse,
    );
  }

  private openCook() {
    this.play('ui');
    const w = this.service.openOrder;
    const wants = w ? { who: w.def.name, dishes: [w.order], text: w.line } : null;
    const matchWithSaved = (p: string[]) => matchRecipe(p, this.state.specials);
    const draw = (parts: string[]) =>
      this.ui.cookSheet(this.state, parts, matchWithSaved, wants, {
        change: (p) => {
          this.play('ui', { gain: 0.6 });
          draw(p);
        },
        go: () => this.cookWith(parts),
        cancel: () => this.ui.close(),
        fastPrep: this.settings.fastPrep,
        toggleFastPrep: () => {
          this.settings.fastPrep = !this.settings.fastPrep;
          saveSettings(this.settings);
          this.play('ui', { gain: 0.65 });
          draw(parts);
        },
      });
    draw([]);
  }
  cookWith(parts: string[]) {
    const r = matchRecipe(parts, this.state.specials);
    if (!r || parts.some((p) => !owned(this.state, p))) return;
    const heirloom = parts.some((id) => (this.state.heirloom[id] ?? 0) > 0);
    const prevCooks =
      r.special && r.specialKey
        ? (this.state.specials.find((sp) => sp.key === r.specialKey)?.cooked ?? 0)
        : r.dish
          ? (this.state.cookbook[r.id]?.cooked ?? 0)
          : 0;
    const fast = this.settings.fastPrep && prevCooks >= 3;
    for (const p of parts) take(this.state, p);
    this.larder.sync(this.state.larder);
    const warm = this.kitchen.heat;
    this.kitchen.heat = Math.max(warm, 0.55);
    this.start(
      new Cooking(this, r, fast, (garnish, extraTags = []) => {
        const s = this.state;
        const gTags = garnishById(garnish)?.tags ?? [];
        const mergedTags = [...new Set([...r.tags, ...gTags, ...extraTags])];
        s.carrying = {
          dish: r.id,
          name: r.name,
          tags: mergedTags,
          parts: r.parts,
          heirloom,
          special: !!r.special,
          specialKey: r.specialKey,
          garnish,
        };
        if (r.dish) {
          const isNew = !s.dishes.includes(r.id);
          if (isNew) s.dishes.push(r.id);
          const st = (s.cookbook[r.id] ??= { cooked: 0, heirloom: false, lovedBy: [] });
          st.cooked++;
          if (heirloom) st.heirloom = true;
          if (isNew) {
            this.play('discover');
            this.ui.toast(`${r.name}. Recorded in your Cookbook.`, 5);
          } else if (st.cooked === 3) {
            this.play('discover');
            this.ui.toast(`Mastered ${r.name}! Seasoned Hands prep unlocked.`, 5.5);
          }
        } else if (r.special && r.specialKey) {
          const existing = s.specials.find((sp) => sp.key === r.specialKey);
          if (existing) {
            existing.cooked++;
            if (heirloom) existing.heirloom = true;
            if (garnish) existing.garnish = garnish;
            existing.tags = [...new Set([...existing.tags, ...mergedTags])];
            if (existing.cooked === 3) {
              this.play('discover');
              this.ui.toast(`Mastered ${existing.name}! Seasoned Hands prep unlocked.`, 5.5);
            }
          } else {
            s.specials.push({
              key: r.specialKey,
              name: r.name,
              parts: [...r.parts],
              tags: mergedTags,
              cooked: 1,
              heirloom,
              lovedBy: [],
              garnish,
            });
            this.play('discover');
            this.ui.toast(`Saved to your Cookbook: ${r.name}! Rename it in your Journal anytime.`, 6);
          }
        }
        if (s.phase === 'day') this.kitchen.heat = 0;
        this.bumpStamp('cook');
        this.hint('serve', this.service.openOrder ? 'Carry it along the counter to whoever is hungry.' : 'Nobody is at the counter yet, so this one is yours. Guests come in the evening.');
      }),
    );
  }

  private springChoice() {
    this.play('ui');
    this.ui.talk('Hot spring', 'Warm turquoise water steams against the mountain air.', [
      { label: 'Fill watering gourd (5/5)', act: () => { this.ui.close(); this.fillGourd(); } },
      { label: 'Put your feet in', act: () => { this.ui.close(); this.sit('spring'); }, alt: true },
    ]);
  }
  private fillGourd() {
    this.state.water = 5;
    this.pose('pet', 0.9);
    this.play('pour', { gain: 0.75 });
    this.par.burst(18, () => ({
      pos: BATH.clone().add(V(0, 0.25, -0.35)),
      spread: 0.28,
      size: 0.032,
      kind: 1,
      alpha: 0.9,
      life: 0.9,
      gravity: 4.5,
      color: 0x9ce2ee,
      vel: V((Math.random() - 0.5) * 0.9, 1.1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9),
    }));
    this.ui.toast('Watering gourd filled (5/5). Water young sprouts on the terraces to boost their growth.', 5);
    this.saveNow();
  }
  private waterPlot(plot: PlotPos) {
    const s = this.state;
    const st = s.plots[plot.id]!;
    if (s.water <= 0 || !st.crop || st.growth >= 1) return;
    s.water--;
    st.watered = true;
    st.growth = Math.min(1, st.growth + 0.55);
    if (st.growth > 0.985) st.growth = 1;
    this.player.heading = Math.atan2(plot.x - this.player.pos.x, plot.z - this.player.pos.z);
    this.pose('pet', 0.95);
    this.play('pour', { gain: 0.7 });
    const y = plot.y + bedSurface(plot.bed, plot.x, sAt(plot.x, plot.z));
    this.par.burst(20, () => ({
      pos: V(plot.x, y + 0.35, plot.z),
      spread: 0.24,
      size: 0.028,
      kind: 1,
      alpha: 0.9,
      life: 0.85,
      gravity: 4.8,
      color: 0x8cd8ec,
      vel: V((Math.random() - 0.5) * 0.75, 0.85 + Math.random() * 0.5, (Math.random() - 0.5) * 0.75),
    }));
    if (st.growth >= 1) this.ui.toast('The watered leaves perked right up — ready to harvest!', 4);
    else this.ui.toast(`Watered! Gourd ${s.water}/5 left.`, 2.8);
    this.refreshCrops();
    this.bumpStamp('water');
    this.saveNow();
  }

  private useSunRack() {
    const s = this.state;
    if (!owned(s, 'oca')) {
      this.play('ui');
      this.ui.toast('Bring fresh Oca from the upper terraces to cure into Sun-Sweet Oca here.', 5);
      return;
    }
    take(s, 'oca');
    this.larder.sync(s.larder);
    s.sunRack = { item: 'oca', placedDay: s.day, readyAt: Math.min(16.3, s.hour + 1.5), ready: false };
    this.stations.sync(s);
    this.pose('work', 1.1);
    this.play('plant');
    this.ui.toast('Oca laid out in the sun. Check back in a little while (or at dawn) for Sun-Sweet Oca!', 5.5);
    this.saveNow();
  }
  private collectSunRack() {
    const s = this.state;
    if (!s.sunRack?.ready) return;
    s.sunRack = null;
    add(s.basket, 'oca-dulce', 2);
    if (!s.found.includes('oca-dulce')) {
      s.found.push('oca-dulce');
      this.play('discover');
    } else this.play('pluck');
    this.pose('pet', 0.9);
    this.par.burst(18, () => ({
      pos: V(SUN_RACK.x, SUN_RACK.y + 0.9, SUN_RACK.z),
      spread: 0.35,
      size: 0.036,
      kind: 2,
      alpha: 1,
      life: 1.7,
      color: 0xffd25a,
      vel: V((Math.random() - 0.5) * 0.8, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
      drag: 0.7,
    }));
    this.stations.sync(s);
    this.ui.toast('Collected Sun-Sweet Oca ×2! Try cooking Mazamorra de oca.', 5);
    this.saveNow();
  }

  private openFrostStone() {
    const s = this.state;
    this.play('ui');
    const items = pantry(s).filter(([id]) => isGrowableTuber(id) && tuber(id)?.plant !== 'corn');
    if (!items.length) {
      this.ui.toast('Bring any fresh potato up to the summit stones to freeze overnight into Chuño.', 5);
      return;
    }
    this.ui.pickItem(
      'Summit frost stones',
      'Leave a potato in the high mountain chill overnight. At dawn it cures into Chuño.',
      items,
      (id) => {
        this.ui.close();
        take(s, id);
        this.larder.sync(s.larder);
        s.frostStone = { item: id, placedDay: s.day, ready: false };
        this.stations.sync(s);
        this.pose('pet', 1.0);
        this.play('plant');
        this.ui.toast(`${nameOf(id)} laid on the frost stones. Come back at dawn for Chuño!`, 5);
        this.saveNow();
      },
      () => this.ui.close(),
    );
  }
  private collectFrostStone() {
    const s = this.state;
    if (!s.frostStone?.ready) return;
    s.frostStone = null;
    add(s.basket, 'chuno', 2);
    if (!s.found.includes('chuno')) {
      s.found.push('chuno');
      this.play('discover');
    } else this.play('pluck');
    this.pose('pet', 0.9);
    this.par.burst(20, () => ({
      pos: V(FROST_STONE.x, FROST_STONE.y + 0.35, FROST_STONE.z),
      spread: 0.36,
      size: 0.036,
      kind: 2,
      alpha: 1,
      life: 1.8,
      color: 0xc2e6ff,
      vel: V((Math.random() - 0.5) * 0.8, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
      drag: 0.7,
    }));
    this.stations.sync(s);
    this.ui.toast('Collected Chuño ×2! Cook Sopa de chuño down in the kitchen.', 5);
    this.saveNow();
  }

  private openOffering() {
    const s = this.state;
    this.play('ui');
    const items = pantry(s);
    const submit = (itemKey: string, label: string, tags: string[]) => {
      const blessing = offeringBlessing(tags);
      s.pending.push(blessing);
      s.offering = { item: itemKey, name: label, blessing };
      this.stations.sync(s);
      this.pose('pet', 1.2);
      this.play('blessing');
      this.par.burst(28, () => ({
        pos: V(APACHETA.bowlX, APACHETA.y + 0.36, APACHETA.bowlZ),
        spread: 0.38,
        size: 0.04,
        kind: 2,
        alpha: 1,
        life: 2.6,
        color: Math.random() < 0.6 ? 0xffd97a : 0xc5dcff,
        vel: V((Math.random() - 0.5) * 0.7, 0.55 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7),
        drag: 0.65,
      }));
      const bName = BLESSINGS[blessing]?.name.toLowerCase() ?? 'a quiet kindness';
      this.ui.toast(`You lay ${label} at the Apacheta. Tomorrow’s dawn will bring ${bName}.`, 6);
      this.saveNow();
    };
    const pickFromPantry = () => {
      if (!items.length) {
        this.ui.toast('Bring a tuber, herb, or warm dish to offer at the Apacheta.', 4.5);
        return;
      }
      this.ui.pickItem(
        'Apacheta offering',
        'Leave a harvest gift for the mountain. Its flavor calls a matching blessing at dawn.',
        items,
        (id) => {
          this.ui.close();
          take(s, id);
          this.larder.sync(s.larder);
          const tags = tuber(id)?.tags ?? herb(id)?.tags ?? [];
          submit(id, nameOf(id), tags);
        },
        () => this.ui.close(),
      );
    };
    if (s.carrying) {
      const c = s.carrying;
      this.ui.talk('Apacheta cairn', 'The stacked stones catch the ridge wind. Leave a warm plate or a harvest from your bundle?', [
        {
          label: `Offer ${c.name}`,
          act: () => {
            this.ui.close();
            s.carrying = null;
            submit('dish', c.name, c.tags);
          },
        },
        ...(items.length ? [{ label: 'Offer from pantry', act: () => { this.ui.close(); pickFromPantry(); }, alt: true }] : []),
        { label: 'Not now', act: () => this.ui.close(), alt: true },
      ]);
    } else pickFromPantry();
  }

  private greetBeast(beast: Beast) {
    this.play('ui');
    const title = beast.kind[0]!.toUpperCase() + beast.kind.slice(1);
    const bond = this.state.bonds[beast.kind] ?? 0;
    const toNext = 3 - (bond % 3);
    const note = bond > 0
      ? `Friendship: ${bond} treat${bond === 1 ? '' : 's'} shared (${toNext} more for a wild mountain gift).`
      : 'Offer a potato or herb to build friendship. Every third treat brings a wild gift.';
    this.ui.talk(title, note, [
      { label: 'Pet', act: () => { this.ui.close(); this.pet(beast.a); } },
      { label: 'Offer a snack', act: () => { this.ui.close(); this.openFeed(beast); } },
      { label: 'Leave', act: () => this.ui.close(), alt: true },
    ]);
  }
  private openFeed(beast: Beast) {
    const s = this.state;
    const items = pantry(s);
    if (!items.length) {
      this.pet(beast.a);
      return;
    }
    const title = beast.kind[0]!.toUpperCase() + beast.kind.slice(1);
    this.ui.pickItem(
      `Offer a snack to the ${title}`,
      'They love fresh highland tubers and herbs.',
      items,
      (id) => {
        this.ui.close();
        take(s, id);
        this.larder.sync(s.larder);
        const q = beast.a.root.position;
        this.player.heading = Math.atan2(q.x - this.player.pos.x, q.z - this.player.pos.z);
        this.pose('pet', 1.6);
        this.play('pluck');
        const res = this.herd.feed(beast);
        if (res.gift) {
          this.ui.toast(`The ${beast.kind} adores the ${nameOf(id)} and nudges a wild ${nameOf(res.gift)} into your basket!`, 6);
        } else {
          const left = 3 - (res.bond % 3);
          this.ui.toast(`The ${beast.kind} munches the ${nameOf(id)} happily (${left} more treat${left === 1 ? '' : 's'} for a gift).`, 4.5);
        }
        this.bumpStamp('pet');
        this.saveNow();
      },
      () => this.ui.close(),
    );
  }

  openWardrobe(initialTab: 'face' | 'hat' | 'attire' = 'attire') {
    if (this.activity || this.mode !== 'play') return;
    this.play('ui');
    this.cook.previewSpin = 0;

    // Aim the cook cleanly into open space (center of kitchen if under the roof, open courtyard/valley otherwise) and frame above the bottom drawer.
    const p = this.player.pos;
    const inKitchen = Math.abs(p.x - KITCHEN.x) < 4.1 && Math.abs(p.z - KITCHEN.z) < 3.1;
    const face = inKitchen ? Math.atan2(KITCHEN.x + 0.4 - p.x, KITCHEN.z + 0.1 - p.z) : 0.18;
    this.player.heading = face;
    this.cook.root.rotation.y = face;
    const fx = Math.sin(face);
    const fz = Math.cos(face);
    const camPos = V(p.x + fx * 2.05 - fz * 0.16, p.y + 1.12, p.z + fz * 2.05 + fx * 0.16);
    const camLook = V(p.x, p.y + 0.56, p.z);
    this.rig.to({ pos: camPos, look: camLook, fov: 44 }, 0.85);

    const close = (returnCam = true) => {
      this.closeWith = null;
      this.cook.previewSpin = 0;
      this.ui.close();
      if (returnCam) this.rig.to(null, 0.75);
    };

    let tab = initialTab;
    const draw = () => {
      this.ui.wardrobe(
        this.state.look,
        this.state,
        {
          onChange: (next: CookLook) => {
            this.state.look = next;
            this.cook.applyLook(next);
            this.play('ui', { gain: 0.6 });
            this.saveNow();
            tab = (this.ui.modal?.dataset.tab as 'face' | 'hat' | 'attire') ?? tab;
            draw();
          },
          onTurn: () => {
            this.cook.previewSpin += Math.PI / 3;
            this.play('ui', { gain: 0.45 });
          },
          onLocked: (hint: string) => {
            this.play('ui', { gain: 0.35 });
            this.ui.toast(`Locked — ${hint}`, 4);
          },
          onOpenDecor: () => {
            close(false);
            this.openDecorate();
          },
          onOpenNook: () => {
            close(false);
            this.openNook();
          },
          done: () => close(true),
        },
        tab,
      );
      this.closeWith = () => close(true);
    };
    draw();
  }

  openDecorate(initialTab: 'atmosphere' | 'props' = 'atmosphere') {
    if (this.activity || this.mode !== 'play') return;
    this.play('ui');

    const frameTab = (t: 'atmosphere' | 'props') => {
      if (t === 'props') {
        this.rig.to(
          {
            pos: V(KITCHEN.x - 0.1, KITCHEN.y + 2.0, KITCHEN.z + 4.95),
            look: V(KITCHEN.x + 0.1, KITCHEN.y + 0.85, KITCHEN.z - 0.4),
            fov: 45,
          },
          0.95,
        );
      } else {
        this.rig.to(
          {
            pos: V(KITCHEN.x + 0.35, KITCHEN.y + 2.35, KITCHEN.z + 7.45),
            look: V(KITCHEN.x, KITCHEN.y + 1.35, KITCHEN.z + 0.9),
            fov: 46,
          },
          0.95,
        );
      }
    };

    const close = (returnCam = true) => {
      this.closeWith = null;
      this.ui.close();
      if (returnCam) this.rig.to(null, 0.8);
    };

    let tab = initialTab;
    frameTab(tab);
    const draw = () => {
      this.ui.decorate(
        this.state.decor,
        this.state,
        {
          onChange: (next: DecorState) => {
            this.state.decor = next;
            this.applyDecor();
            this.play('ui', { gain: 0.6 });
            this.saveNow();
            tab = (this.ui.modal?.dataset.tab as 'atmosphere' | 'props') ?? tab;
            draw();
          },
          onNameChange: (name: string) => {
            this.state.decor = { ...this.state.decor, kitchenName: name.slice(0, 24) };
            this.applyDecor();
            this.saveNow();
          },
          onLocked: (hint: string) => {
            this.play('ui', { gain: 0.35 });
            this.ui.toast(`Locked — ${hint}`, 4);
          },
          onOpenWardrobe: () => {
            close(false);
            this.openWardrobe();
          },
          onOpenNook: () => {
            close(false);
            this.openNook();
          },
          onTabChange: (nextTab) => {
            tab = nextTab;
            frameTab(nextTab);
          },
          done: () => close(true),
        },
        tab,
      );
      this.closeWith = () => close(true);
    };
    draw();
  }

  openNook(initialTab: 'expand' | 'rugs' | 'shelves' | 'trophies' = 'expand') {
    if (this.activity || this.mode !== 'play') return;
    this.play('ui');

    const cx = KITCHEN.x + NOOK_BOUNDS.cx;
    const cy = KITCHEN.y;
    const cz = KITCHEN.z + NOOK_BOUNDS.cz;

    const frameTab = (t: 'expand' | 'rugs' | 'shelves' | 'trophies') => {
      if (t === 'expand') {
        this.nookPeek = false;
        this.rig.to(
          {
            pos: V(KITCHEN.x + 2.45, cy + 2.35, KITCHEN.z + 5.35),
            look: V(cx + 0.05, cy + 1.15, cz - 0.25),
            fov: 45,
          },
          0.95,
        );
      } else if (t === 'rugs') {
        this.nookPeek = true;
        this.rig.to(
          {
            pos: V(KITCHEN.x + 3.05, cy + 2.45, KITCHEN.z + 4.15),
            look: V(cx - 0.05, cy + 0.12, cz + 0.35),
            fov: 44,
          },
          0.95,
        );
      } else {
        this.nookPeek = true;
        this.rig.to(
          {
            pos: V(KITCHEN.x + 4.95, cy + 1.65, KITCHEN.z + 1.65),
            look: V(cx - 0.05, cy + 1.15, KITCHEN.z - 2.08),
            fov: 44,
          },
          0.95,
        );
      }
    };

    const close = (returnCam = true) => {
      this.closeWith = null;
      this.nookPeek = false;
      this.ui.close();
      if (returnCam) this.rig.to(null, 0.8);
    };

    let tab = initialTab;
    let activeSlot = 0;
    frameTab(tab);

    const draw = () => {
      this.ui.nook(
        this.state.nook,
        this.state,
        {
          onExpand: () => {
            const s = this.state;
            if (s.nook.stage >= 3) return;
            const nextDef = NOOK_STAGES[s.nook.stage + 1]!;
            if (s.beads < nextDef.cost) return;
            s.beads -= nextDef.cost;
            s.nook = { ...s.nook, stage: nextDef.stage };
            this.applyNook(true);
            this.play('blessing', { gain: 0.9 });
            this.play('stamp', { gain: 0.75 });
            this.par.burst(42, () => ({
              pos: V(cx + (Math.random() - 0.5) * 1.8, cy + 0.5 + Math.random() * 1.9, cz + (Math.random() - 0.5) * 2.6),
              spread: 0.45,
              size: 0.048,
              kind: 2,
              alpha: 1,
              life: 2.4,
              color: Math.random() < 0.5 ? 0xffdd1a : Math.random() < 0.7 ? 0xc9682e : 0xb51932,
              vel: V((Math.random() - 0.5) * 0.9, 0.8 + Math.random() * 0.85, (Math.random() - 0.5) * 0.9),
              drag: 0.55,
            }));
            this.ui.toast(`Cook’s Nook expanded to ${nextDef.name}! ${nextDef.adds}`, 6.5);
            this.saveNow();
            tab = (this.ui.modal?.dataset.tab as 'expand' | 'rugs' | 'shelves' | 'trophies') ?? tab;
            activeSlot = Number(this.ui.modal?.dataset.slot ?? activeSlot) || 0;
            draw();
          },
          onChange: (next: NookState) => {
            this.state.nook = next;
            this.applyNook(true);
            this.play('pluck', { gain: 0.65 });
            const burstPos =
              tab === 'rugs'
                ? V(cx, cy + 0.2, cz + 0.35)
                : V(cx, cy + 1.25, KITCHEN.z - 1.75);
            this.par.burst(14, () => ({
              pos: burstPos.clone(),
              spread: 0.55,
              size: 0.036,
              kind: 2,
              alpha: 1,
              life: 1.4,
              color: Math.random() < 0.5 ? 0xffdd1a : 0xf3e6ca,
              vel: V((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6),
              drag: 0.65,
            }));
            this.saveNow();
            tab = (this.ui.modal?.dataset.tab as 'expand' | 'rugs' | 'shelves' | 'trophies') ?? tab;
            activeSlot = Number(this.ui.modal?.dataset.slot ?? activeSlot) || 0;
            draw();
          },
          onLocked: (hint: string) => {
            this.play('ui', { gain: 0.35 });
            this.ui.toast(`Locked — ${hint}`, 4.5);
          },
          onOpenDecor: () => {
            close(false);
            this.openDecorate();
          },
          onOpenWardrobe: () => {
            close(false);
            this.openWardrobe();
          },
          onTabChange: (nextTab) => {
            tab = nextTab;
            frameTab(nextTab);
          },
          done: () => close(true),
        },
        tab,
        activeSlot,
      );
      this.closeWith = () => close(true);
    };
    draw();
  }

  private lightOven() {
    const o = kitchenPoint(K.oven.x, K.oven.z);
    this.player.heading = Math.atan2(o.x - this.player.pos.x, o.z - this.player.pos.z);
    this.pose('work', 2);
    this.fallDusk();
  }

  private firepitChoice() {
    this.play('ui');
    this.ui.talk('Starlight Courtyard', 'Carved volcanic stone holds a ring of mountain cedar. Warm the night or sit awhile?', [
      { label: 'Stoke the embers', act: () => { this.ui.close(); this.stokeFirepit(); } },
      { label: 'Sit by the firepit', act: () => { this.ui.close(); this.sit('firepit'); }, alt: true },
    ]);
  }

  private stokeFirepit() {
    const s = this.state;
    s.fireStoked = true;
    this.player.heading = Math.atan2(COURTYARD_FIRE.x - this.player.pos.x, COURTYARD_FIRE.z - this.player.pos.z);
    this.pose('work', 1.3);
    this.play('sizzle', { gain: 0.72 });
    this.par.burst(24, () => ({
      pos: COURTYARD_FIRE.clone().add(V(0, 0.48, 0)),
      spread: 0.34,
      size: 0.036,
      kind: 2,
      alpha: 1,
      life: 1.8,
      color: Math.random() < 0.55 ? 0xffa03c : 0xffe07a,
      vel: V((Math.random() - 0.5) * 0.7, 0.95 + Math.random() * 0.7, (Math.random() - 0.5) * 0.7),
      drag: 0.55,
    }));
    this.ui.toast('The cedar logs catch with a warm crackle. Lantern light spills across the courtyard.', 5.5);
    this.bumpStamp('fire');
    this.saveNow();
  }

  private harvestLucuma(treeAt: THREE.Vector3) {
    const s = this.state;
    if (s.groveDay >= s.day) return;
    s.groveDay = s.day;
    add(s.basket, 'lucuma', 2);
    const isNew = !s.found.includes('lucuma');
    if (isNew) s.found.push('lucuma');
    this.areas.sync(s);
    this.player.heading = Math.atan2(treeAt.x - this.player.pos.x, treeAt.z - this.player.pos.z);
    this.pose('pet', 1.1);
    this.play(isNew ? 'discover' : 'pluck');
    this.par.burst(22, () => ({
      pos: treeAt.clone().add(V(0, 2.0, 0)),
      spread: 0.55,
      size: 0.044,
      kind: 1,
      alpha: 1,
      life: 1.5,
      gravity: 1.6,
      color: Math.random() < 0.6 ? 0xe5b23a : 0x6c9c42,
      vel: V((Math.random() - 0.5) * 1.0, 0.6 + Math.random() * 0.5, (Math.random() - 0.5) * 1.0),
    }));
    if (isNew) {
      const h = herb('lucuma')!;
      this.ui.card(
        {
          flag: 'SKY-SPUR GROVE DISCOVERY',
          title: h.name,
          mean: 'Gold of the Incas · High-Valley Orchard Fruit',
          note: h.note,
          taste: 'Cook with Oca or Camote for a velvety Crema de lúcuma.',
          chips: h.tags,
          cta: 'Tuck into basket',
        },
        () => {},
      );
    } else {
      this.ui.toast('Harvested Lúcuma ×2 from the Sky-Spur grove!', 4.5);
    }
    this.bumpStamp('harvest');
    this.saveNow();
  }

  private harvestSalt() {
    const s = this.state;
    if (s.saltDay >= s.day) return;
    s.saltDay = s.day;
    add(s.basket, 'sal-rosada', 2);
    const isNew = !s.found.includes('sal-rosada');
    if (isNew) s.found.push('sal-rosada');
    this.areas.sync(s);
    this.player.heading = Math.atan2(SALT_HARVEST.x - this.player.pos.x, SALT_HARVEST.z - this.player.pos.z);
    this.pose('work', 1.15);
    this.play(isNew ? 'discover' : 'dig', { gain: 0.65 });
    this.par.burst(24, () => ({
      pos: SALT_HARVEST.clone().add(V(0, 0.35, 0)),
      spread: 0.45,
      size: 0.036,
      kind: 2,
      alpha: 1,
      life: 1.5,
      color: Math.random() < 0.5 ? 0xf8c6bf : 0xfff0ec,
      vel: V((Math.random() - 0.5) * 0.85, 0.75 + Math.random() * 0.55, (Math.random() - 0.5) * 0.85),
      drag: 0.65,
    }));
    if (isNew) {
      const h = herb('sal-rosada')!;
      this.ui.card(
        {
          flag: 'SALINERAS DISCOVERY',
          title: h.name,
          mean: 'Andean Mineral Salt · Evaporated from the Hot Spring',
          note: h.note,
          taste: 'Crust any highland potato in Sal Rosada for Papas a la sal rosada.',
          chips: h.tags,
          cta: 'Tuck into basket',
        },
        () => {},
      );
    } else {
      this.ui.toast('Raked Sal Rosada ×2 from the mineral evaporation pans!', 4.5);
    }
    this.bumpStamp('harvest');
    this.saveNow();
  }

  // ---- Highland Critters, Stamps, Daytime Neighbors, Caravan & Two-Way Mail ----

  private playVoice(who: string, idx: number) {
    if (this.mode !== 'play') return;
    let hash = 0;
    for (let i = 0; i < who.length; i++) hash = (hash * 31 + who.charCodeAt(i)) & 0xffff;
    const scale = [0.84, 0.94, 1.0, 1.12, 1.26, 1.41];
    const base = 0.86 + (hash % 5) * 0.07;
    const rate = base * scale[(hash + idx * 3) % scale.length]!;
    this.play('chirp', { gain: 0.24, rate });
  }

  private bumpStamp(dailyId?: string) {
    const s = this.state;
    if (dailyId) {
      const today = dailyStampsFor(s.day);
      const def = today.find((d) => d.id === dailyId);
      if (def && !s.dailyDone.includes(def.id)) {
        const next = (s.dailyProgress[def.id] ?? 0) + 1;
        s.dailyProgress[def.id] = next;
        if (next >= def.target) {
          s.dailyDone.push(def.id);
          s.beads += def.beads;
          this.play('stamp', { gain: 0.85 });
          this.ui.toast(`Ridge Stamp earned: ${def.title} (+${def.beads} ✦ Sun Beads)!`, 5.5);
        }
      }
    }
    for (const st of LIFETIME_STAMPS) {
      if (s.stampsClaimed.includes(st.id)) continue;
      const [cur, max] = st.progress(s);
      if (cur >= max) {
        s.stampsClaimed.push(st.id);
        s.beads += st.beads;
        this.play('stamp', { gain: 0.9 });
        this.ui.toast(`Milestone Stamp: ${st.title} (+${st.beads} ✦ Sun Beads)!`, 6);
      }
    }
  }

  private ensureDailyFavor() {
    const s = this.state;
    if (s.phase !== 'day' || !this.neighbors.list.length) return;
    if (s.favor && s.favor.day === s.day) return;
    const nb = this.neighbors.list[s.day % this.neighbors.list.length]!;
    const isLost = s.day % 2 === 0;
    if (isLost) {
      const lost = LOST_ITEMS[(s.day + nb.id.length) % LOST_ITEMS.length]!;
      const spots: [number, number][] = [
        [SKY_SPUR.x - 2.4, SKY_SPUR.z - 1.4],
        [SPRING.x + 4.4, SPRING.z - 1.6],
        [COURTYARD.x - 1.8, COURTYARD.z + 2.0],
        [4.2, zAt(16.8, 4.2)],
      ];
      const lostPos = spots[(s.day + 1) % spots.length]!;
      s.favor = {
        day: s.day,
        guestId: nb.id,
        guestName: nb.def.name,
        kind: 'lost',
        lostId: lost.id,
        lostName: lost.name,
        lostPos,
        accepted: false,
        found: false,
        done: false,
      };
    } else {
      const wants = ['amarilla', 'camote', 'peruanita', 'huayro', 'muna', 'manzanilla', 'olluco', 'oca'];
      const wantItem = wants[(s.day + nb.id.length) % wants.length]!;
      s.favor = {
        day: s.day,
        guestId: nb.id,
        guestName: nb.def.name,
        kind: 'item',
        wantItem,
        accepted: false,
        found: false,
        done: false,
      };
    }
  }

  private catchCritter(inst: ActiveCritter) {
    const s = this.state;
    const target = inst.pos.clone();
    this.player.heading = Math.atan2(target.x - this.player.pos.x, target.z - this.player.pos.z);
    this.cook.swingNet(0.65);
    this.play('net', { gain: 0.82 });
    const caught = this.living.catchCritter(inst);
    const prev = s.critters[caught.def.id];
    const isNew = !prev;
    const isBest = !!prev && caught.cm > prev.bestCm;
    s.critters[caught.def.id] = {
      count: (prev?.count ?? 0) + 1,
      bestCm: Math.max(prev?.bestCm ?? 0, caught.cm),
    };
    const beadBonus = isNew ? 3 : 1;
    s.beads += beadBonus;
    this.living.syncJars(s.critters);
    const col = new THREE.Color(caught.def.colorA).getHex();
    this.par.burst(24, () => ({
      pos: caught.pos.clone(),
      spread: 0.35,
      size: 0.04,
      kind: 2,
      alpha: 1,
      life: 1.7,
      color: Math.random() < 0.55 ? col : 0xffe488,
      vel: V((Math.random() - 0.5) * 1.1, 0.7 + Math.random() * 0.7, (Math.random() - 0.5) * 1.1),
      drag: 0.6,
    }));
    if (isNew) {
      this.play('discover');
      const periodText = caught.def.period === 'day' ? 'Daytime' : caught.def.period === 'night' ? 'Nighttime' : 'Day & Night';
      this.ui.card(
        {
          flag: 'NEW CRITTERPEDIA DISCOVERY',
          title: caught.def.name,
          mean: `${caught.cm.toFixed(1)} cm · ${periodText} · +${beadBonus} ✦ Sun Beads`,
          note: caught.def.catchLine,
          taste: `${caught.def.note} Its sanctuary jar is now glowing along the courtyard!`,
          chips: [caught.def.kind, caught.def.habitat],
          cta: 'Add to Critterpedia',
        },
        () => {},
      );
    } else {
      this.ui.toast(
        `Caught ${caught.def.name} (${caught.cm.toFixed(1)} cm${isBest ? ' · New Record!' : ''})! +${beadBonus} ✦ Sun Bead`,
        4.5,
      );
    }
    this.bumpStamp('critter');
    this.saveNow();
  }

  private pickLostItem() {
    const s = this.state;
    const fav = s.favor;
    if (!fav || fav.kind !== 'lost' || fav.found || fav.done) return;
    fav.found = true;
    this.living.syncLostItem(fav);
    this.pose('pet', 0.9);
    this.play('discover');
    this.ui.toast(`Found ${fav.lostName}! Bring it back to ${fav.guestName}.`, 5.5);
    this.saveNow();
  }

  private chatNeighbor(nb: DayNeighbor) {
    const s = this.state;
    this.play('ui', { gain: 0.6 });
    this.living.popEmote(nb.g.root.position, 'music');
    this.play('emote', { gain: 0.6 });
    this.bumpStamp('chat');

    const fav = s.favor;
    const isOwner = fav && fav.guestId === nb.id && !fav.done;
    const completeFavor = (thanksLine: string) => {
      if (!fav) return;
      fav.done = true;
      s.favorsDone++;
      s.beads += 4;
      s.met[nb.id] = Math.max(1, (s.met[nb.id] ?? 0) + 1);
      const bonusPool = ['queqorani', 'qachun-waqachi', 'choclo', 'maiz-morado', 'mashua', 'oca'];
      const rewardSeed = bonusPool[(s.day + s.favorsDone) % bonusPool.length]!;
      add(s.basket, rewardSeed, 2);
      this.living.syncLostItem(fav);
      this.living.popEmote(nb.g.root.position, 'heart');
      this.play('discover');
      this.bumpStamp();
      this.saveNow();
      this.ui.talk(nb.def.name, `${thanksLine} Here — take 4 Sun Beads and this pouch of ${nameOf(rewardSeed)} ×2!`, [
        { label: 'Anytime!', act: () => this.ui.close() },
      ]);
    };

    if (isOwner && fav.kind === 'item' && fav.wantItem) {
      const wantName = nameOf(fav.wantItem);
      const have = owned(s, fav.wantItem) > 0;
      const opts: { label: string; act: () => void; alt?: boolean }[] = [];
      if (have) {
        opts.push({
          label: `Give ${wantName}`,
          act: () => {
            take(s, fav.wantItem!);
            this.larder.sync(s.larder);
            completeFavor(`Oh, fresh ${wantName} right off the ridge! You’ve completely made my morning.`);
          },
        });
      }
      opts.push({
        label: fav.accepted ? 'I’ll look around' : 'Sure, I’ll bring one',
        act: () => {
          fav.accepted = true;
          this.saveNow();
          this.ui.close();
        },
        alt: have,
      });
      const ask = fav.accepted
        ? `Still hoping to tuck a fresh ${wantName} into my satchel before I head down the pass!`
        : `${daytimeBanter(nb.id, seasonOf(s.day).id, s.day)} Say — if you happen to have a fresh ${wantName} to spare, I’d gladly trade some Sun Beads and rare seeds for it!`;
      this.ui.talk(nb.def.name, ask, opts);
      return;
    }

    if (isOwner && fav.kind === 'lost' && fav.lostName) {
      if (fav.found) {
        this.ui.talk(nb.def.name, `Wait — is that my ${fav.lostName}?! You actually found it on the ridge!`, [
          {
            label: `Return ${fav.lostName}`,
            act: () => completeFavor(`I thought the mountain wind had claimed my ${fav.lostName} for good!`),
          },
        ]);
        return;
      }
      const ask = fav.accepted
        ? `My ${fav.lostName} must be glinting somewhere along the terraces, courtyard, spring, or Sky-Spur path.`
        : `${daytimeBanter(nb.id, seasonOf(s.day).id, s.day)} Oh dear — I dropped my ${fav.lostName} somewhere on the ridge! If you spot it shining in the grass, could you bring it back to me?`;
      this.ui.talk(nb.def.name, ask, [
        {
          label: 'I’ll keep an eye out',
          act: () => {
            fav.accepted = true;
            this.saveNow();
            this.ui.close();
          },
        },
      ]);
      return;
    }

    this.ui.talk(nb.def.name, daytimeBanter(nb.id, seasonOf(s.day).id, s.day), [
      { label: 'See you around', act: () => this.ui.close() },
    ]);
  }

  private openCaravan() {
    const s = this.state;
    this.play('ui');
    const stock = caravanStock(s.day);
    const draw = () => {
      this.ui.caravan(s, stock, {
        onBuy: (item: CaravanItem) => {
          if (s.beads < item.cost) return;
          s.beads -= item.cost;
          if (item.kind === 'style' && item.styleKey) {
            if (!s.boughtStyles.includes(item.styleKey)) s.boughtStyles.push(item.styleKey);
            this.play('discover');
            const where = item.where === 'wardrobe' ? 'Cook’s Wardrobe' : 'Decorate Kitchen';
            this.ui.toast(`Traded for ${item.name}! Equip it anytime in ${where}.`, 5.5);
          } else if (item.itemId) {
            s.caravanBought.push(item.id);
            add(s.larder, item.itemId, item.qty ?? 2);
            if (!s.found.includes(item.itemId)) s.found.push(item.itemId);
            this.larder.sync(s.larder);
            this.play('pluck');
            this.ui.toast(`Tucked ${nameOf(item.itemId)} ×${item.qty ?? 2} straight into your larder!`, 4.5);
          }
          this.bumpStamp();
          this.saveNow();
          draw();
        },
        done: () => this.ui.close(),
      });
    };
    draw();
  }

  private checkPostbox() {
    const s = this.state;
    this.play('ui');
    this.bumpStamp('mail');

    // 1. Check unread reply postcards first so every reply feels special and rewarding.
    const unread = s.inbox.find((m) => !m.read);
    if (unread) {
      unread.read = true;
      add(s.larder, unread.giftId, unread.giftCount);
      s.beads += unread.beads;
      this.larder.sync(s.larder);
      this.areas.sync(s);
      this.play('discover');
      this.saveNow();
      const more = s.inbox.some((m) => !m.read);
      this.ui.talk(`Postcard from ${unread.fromName}`, unread.text, [
        {
          label: more ? 'Read next postcard' : 'Send a letter & gift',
          act: () => {
            this.ui.close();
            if (more) this.checkPostbox();
            else this.openComposeMail();
          },
        },
        { label: 'Tuck away', act: () => this.ui.close(), alt: true },
      ]);
      return;
    }

    // 2. Otherwise show daily valley dispatch & seed gift + option to send a letter.
    const names = s.cast
      .map((id) => GUESTS.find((g) => g.id === id)?.name)
      .filter((n): n is string => !!n);
    const guestLine = names.length
      ? `Word on the valley trail says ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`} plan to climb the steps once you light the oven tonight.`
      : 'The valley trail is quiet, though someone always climbs when the oven smoke rises.';
    const notes = [
      'A muleteer pinned a warm note inside the lid with a sprig of dried muña.',
      'Tucked under a flat river stone sits a folded dispatch from the lower valley.',
      'Someone tied a bright yarn ribbon around a small canvas pouch of seed potatoes.',
    ];
    let giftText = '';
    if (s.mailDay < s.day) {
      s.mailDay = s.day;
      const pool = ['camote', 'amarilla', 'peruanita', 'huayro', 'olluco', 'oca', 'choclo', 'maiz-morado', 'mashua'];
      const giftId = pool[(s.day + s.found.length) % pool.length]!;
      add(s.larder, giftId, 2);
      this.larder.sync(s.larder);
      this.areas.sync(s);
      this.play('discover');
      giftText = ` Inside is a thank-you packet of ${nameOf(giftId)} ×2, tucked straight into your larder.`;
      this.saveNow();
    }
    this.ui.talk('Traveler’s Postbox', `${notes[s.day % notes.length]} ${guestLine}${giftText}`, [
      { label: 'Send a letter & gift', act: () => { this.ui.close(); this.openComposeMail(); } },
      { label: 'Fold the letter', act: () => this.ui.close(), alt: true },
    ]);
  }

  private openComposeMail() {
    const s = this.state;
    const recipients = GUESTS.filter((g) => g.kind === 'traveler' || (s.met[g.id] ?? 0) > 0).map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind === 'traveler' ? 'Valley neighbor' : 'Highland spirit',
    }));
    this.ui.composeMail(
      s,
      recipients,
      (toId, toName, itemId) => {
        take(s, itemId);
        this.larder.sync(s.larder);
        s.outbox.push({ guestId: toId, guestName: toName, itemId, itemName: nameOf(itemId) });
        s.lettersSent++;
        this.ui.close();
        this.play('pluck');
        this.bumpStamp('mail');
        this.ui.toast(`Dropped a parcel with ${nameOf(itemId)} for ${toName}! Look for their reply postcard tomorrow morning.`, 5.5);
        this.saveNow();
      },
      () => this.ui.close(),
    );
  }

  private sunStoneChoice() {
    const s = this.state;
    this.play('ui');
    const opts: { label: string; act: () => void; alt?: boolean }[] = [];
    if (s.crestDay < s.day) {
      opts.push({ label: 'Attune to the Sun-Stone', act: () => { this.ui.close(); this.attuneSunStone(); } });
    }
    opts.push({ label: 'Gaze from the Summit Crest', act: () => { this.ui.close(); this.sit('crest'); }, alt: opts.length > 0 });
    opts.push({ label: 'Step back', act: () => this.ui.close(), alt: true });
    this.ui.talk(
      'Intihuatana Sun-Stone',
      s.crestDay < s.day
        ? 'The carved granite gnomon hums softly in the thin sky. Attune to invite clear starlight and the Celestial Llama tonight.'
        : 'The Sun-Stone is attuned for today. The ridge stretches below you in every direction.',
      opts,
    );
  }

  private attuneSunStone() {
    const s = this.state;
    if (s.crestDay >= s.day) return;
    s.crestDay = s.day;
    if (!s.active.includes('clear-stars')) s.active.push('clear-stars');
    if (!s.blessingsSeen.includes('clear-stars')) s.blessingsSeen.push('clear-stars');
    let rackNote = '';
    if (s.sunRack && !s.sunRack.ready) {
      s.sunRack.ready = true;
      this.stations.sync(s);
      rackNote = ' The warm sun-beam also finished sweetening your oca on the drying rack!';
    }
    this.areas.sync(s);
    this.player.heading = Math.atan2(SUN_STONE_POS.x - this.player.pos.x, SUN_STONE_POS.z - this.player.pos.z);
    this.pose('cheer', 1.5);
    this.play('blessing');
    this.par.burst(34, () => ({
      pos: SUN_STONE_POS.clone().add(V(0, 1.35, 0)),
      spread: 0.55,
      size: 0.044,
      kind: 2,
      alpha: 1,
      life: 2.6,
      color: Math.random() < 0.6 ? 0xffe48c : 0xc8e0ff,
      vel: V((Math.random() - 0.5) * 0.85, 0.75 + Math.random() * 0.75, (Math.random() - 0.5) * 0.85),
      drag: 0.55,
    }));
    this.ui.toast(`The Intihuatana hums with clear mountain light — the Celestial Llama will shine brightly tonight.${rackNote}`, 6.5);
    this.saveNow();
  }

  private sit(where: 'bench' | 'spring' | 'firepit' | 'pavilion' | 'crest') {
    this.play(where === 'spring' ? 'pour' : 'ui', { gain: 0.5 });
    if (where === 'bench') {
      this.seat = {
        pos: V(BENCH.x, BENCH.y - 0.48, BENCH.z + 0.1),
        heading: 0,
        line: 'The whole ridge, and then the clouds.',
        shot: { pos: V(BENCH.x + 1.7, BENCH.y + 1.25, BENCH.z - 3.4), look: V(BENCH.x + 1.3, BENCH.y - 1.4, BENCH.z + 12), fov: 50 },
      };
    } else if (where === 'spring') {
      this.seat = {
        pos: V(BATH.x, SPRING_Y - 0.28, BATH.z - 0.1),
        heading: Math.PI,
        line: 'Hot. Then warm. Then you stop noticing where you end.',
        shot: { pos: V(BATH.x + 2.7, SPRING_Y + 1.35, BATH.z + 2.5), look: V(BATH.x - 0.5, SPRING_Y + 0.35, BATH.z - 1.6), fov: 46 },
      };
    } else if (where === 'firepit') {
      const heading = Math.atan2(COURTYARD_FIRE.x - COURTYARD_SEAT.x, COURTYARD_FIRE.z - COURTYARD_SEAT.z);
      this.seat = {
        pos: V(COURTYARD_SEAT.x, COURTYARD.y + 0.04, COURTYARD_SEAT.z),
        heading,
        line: 'Cedar smoke, warm stone, and the lanterns swaying overhead.',
        shot: { pos: V(COURTYARD.x - 3.2, COURTYARD.y + 1.9, COURTYARD.z + 3.5), look: V(COURTYARD.x + 0.4, COURTYARD.y + 0.6, COURTYARD.z - 0.2), fov: 48 },
      };
    } else if (where === 'pavilion') {
      const heading = Math.atan2(COURTYARD.x - GROVE_BENCH.x, COURTYARD.z - GROVE_BENCH.z);
      this.seat = {
        pos: V(GROVE_BENCH.x, SKY_SPUR.y + 0.08, GROVE_BENCH.z),
        heading,
        line: 'From the Sky-Spur pavilion, the kitchen glows like a lantern on the ridge.',
        shot: { pos: V(GROVE_BENCH.x + 2.8, SKY_SPUR.y + 2.1, GROVE_BENCH.z + 1.4), look: V(KITCHEN.x + 3.5, KITCHEN.y + 1.1, KITCHEN.z + 0.4), fov: 50 },
      };
    } else {
      this.seat = {
        pos: V(INTIHUATANA.x, INTIHUATANA.y - 0.06, INTIHUATANA.z + 1.15),
        heading: 0,
        line: 'At the Intihuatana crest, the clouds drift below your boots and the peaks answer in silence.',
        shot: { pos: V(INTIHUATANA.x + 3.4, INTIHUATANA.y + 2.6, INTIHUATANA.z - 3.6), look: V(INTIHUATANA.x - 0.4, INTIHUATANA.y - 1.2, INTIHUATANA.z + 14), fov: 54 },
      };
    }
    this.ui.toast(`${this.seat.line} Time drifts faster while you sit.`, 6);
    this.rig.to(this.seat.shot, 2.2);
  }

  // ---- frame

  update(dt: number) {
    this.time += dt;
    const s = this.state;
    const inp = this.input;
    inp.begin();
    for (const a of [...this.after]) {
      a.t -= dt;
      if (a.t <= 0) {
        this.after.splice(this.after.indexOf(a), 1);
        a.act();
      }
    }
    this.post.fade += Math.sign(this.fadeTo - this.post.fade) * Math.min(Math.abs(this.fadeTo - this.post.fade), dt * this.fadeRate);

    const playing = this.mode === 'play';
    if (playing) this.tick(dt);
    const hour = playing ? s.hour : this.titleHour;

    this.keys();
    const free = playing && !this.activity && !this.ui.modal && this.fadeTo === 0 && !this.seat;
    if (this.petting > 0) {
      this.petting -= dt;
      if (this.petting <= 0) this.cook.pose = 'free';
    }
    if (!this.activity) {
      const ax = inp.axis();
      const moving = !!(ax.x || ax.y);
      if (moving && free && this.rig.inShot) {
        this.rig.to(null, 1.6);
        this.wide = 0;
      }
      if (this.seat) {
        if ((moving || inp.use('KeyE', 'Escape')) && !this.ui.modal) {
          this.seat = null;
          this.cook.pose = 'free';
          this.player.sync(0, true);
          this.rig.to(null, 1.4);
        } else {
          this.cook.pose = 'sit';
          this.cook.root.position.copy(this.seat.pos);
          this.cook.root.rotation.y = this.seat.heading;
        }
      }
      if (!this.seat) this.player.update(dt, free && this.petting <= 0 ? inp : null, this.rig.yaw, this);
      if (this.cook.pose === 'free' || this.cook.pose === 'carry') this.cook.pose = s.carrying ? 'carry' : 'free';
    }
    if (this.wide) {
      this.wide += dt;
      this.rig.steer(this.duskShot(this.wide));
      if (this.wide > 44) {
        this.wide = 0;
        this.rig.to(null, 3.5);
      }
    }
    if (this.activity?.update(dt)) this.finish();
    this.cook.load = clamp(total(s.basket) / 14);
    this.cook.update(dt, this.activity || this.seat ? 0 : this.player.speed, this.time, this.player.onStairs);
    this.showCarried();

    if (!playing) {
      const a = this.time * 0.035;
      this.rig.steer({ pos: V(-4.4 + Math.sin(a) * 1.6, 9.6 + Math.sin(a * 1.7) * 0.25, zAt(16.4, -4) + 1.4), look: V(1.6 + Math.sin(a) * 0.5, 7.2, zAt(-1, 3)), fov: 44 });
      this.kitchen.heat = 1;
    }
    this.rig.update(dt, this.player.pos, this.player.heading, this.player.speed, free ? inp : null, this.time);

    this.atmosphere(dt, hour);
    const ctx = { time: this.time, hour, night: this.night, playerPos: this.player.pos, groundAt };
    this.herd.update(dt, ctx, playing);
    this.neighbors.update(dt, ctx, this.player.pos);
    this.service.update(dt, ctx);
    this.stations.update(dt, s, this.par);
    const pp = playing ? this.player.pos : V(3, 5.4, 6);
    const reach = (x: number, z: number, r: number) => clamp(1 - Math.hypot(pp.x - x, pp.z - z) / r);
    const courtyardFire = (s.fireStoked ? 0.85 : 0.35 * this.night) * reach(COURTYARD.x, COURTYARD.z, 8.5);
    this.sound.update(dt, {
      ...ctx,
      fireNear: Math.max(this.kitchen.heat * reach(KITCHEN.x + K.oven.x, KITCHEN.z + K.oven.z, 9), courtyardFire),
      potNear: (this.kitchen.heat > 0.3 ? 1 : 0) * reach(KITCHEN.x + K.potX, KITCHEN.z + K.counterZ, 6),
      springNear: reach(SPRING.x, SPRING.z, 13),
    });

    if (playing) {
      this.ui.setTime(s.day, s.hour, s.phase);
      this.ui.setBasket(s);
      this.ui.touch.setFreeRoam(!this.activity && !this.ui.modal && this.fadeTo === 0);
      this.spot = null;
      if (free && !this.wide && !this.rig.inShot && this.petting <= 0) {
        const p = this.player.pos;
        const list = this.spots().sort((a, b) => a.rank + Math.hypot(a.pos.x - p.x, a.pos.z - p.z) * 0.3 - b.rank - Math.hypot(b.pos.x - p.x, b.pos.z - p.z) * 0.3);
        this.spot = list[0] ?? null;
      }
      const k = this.spot;
      if (this.seat && !this.ui.modal) {
        const stand = () => this.input.press('KeyE');
        this.ui.prompt({ label: 'Stand up' }, this.cook.root.position.clone().add(V(0, 1.5, 0)), this.rig.camera);
        this.ui.onKeyAct = stand;
        this.ui.touch.setAction('Stand up', stand);
      } else {
        this.ui.prompt(k ? { label: k.label, sub: k.sub, passive: !k.act } : null, k?.pos, this.rig.camera);
        if (!this.ui.modal) this.ui.onKeyAct = k?.act ?? null;
        this.ui.touch.setAction(k?.act ? k.label : null, k?.act ?? null);
      }
      if (k?.act && !this.ui.modal && inp.use('KeyE', 'Enter')) k.act();
      if ((this.saveIn -= dt) < 0) {
        this.saveIn = 10;
        if (!this.activity) this.saveNow();
      }
    } else {
      this.ui.touch.setFreeRoam(false);
      this.ui.touch.setAction(null, null);
    }
    inp.end();
  }

  private keys() {
    const inp = this.input;
    const m = this.ui.modal;
    if (m) {
      if (document.activeElement?.tagName === 'INPUT') {
        if (inp.use('Escape')) (document.activeElement as HTMLElement).blur();
        return;
      }
      if (inp.use('KeyE', 'Enter')) this.ui.onKeyAct?.();
      else if (inp.use('Escape', 'KeyJ') && this.mode === 'play' && !this.activity) {
        if (this.closeWith) {
          const fn = this.closeWith;
          this.closeWith = null;
          fn();
        } else if (!m.classList.contains('talk')) this.ui.close();
      } else if (inp.use('Escape') && this.closeWith) {
        const fn = this.closeWith;
        this.closeWith = null;
        fn();
      }
      return;
    }
    if (this.activity || this.mode !== 'play' || this.fadeTo) return;
    if (inp.use('KeyJ')) this.openJournal();
    else if (!this.seat && inp.use('Escape')) this.openSettings();
  }

  private showCarried() {
    const c = this.state.carrying;
    const key = c ? `${c.dish}|${c.parts.join()}|${c.garnish ?? ''}` : '';
    if (key !== this.heldKey) {
      this.heldKey = key;
      this.held?.removeFromParent();
      this.held = null;
      if (c) {
        const m = dishModel(recipeFrom(c.dish, c.parts, this.state.specials), c.garnish);
        showStages(m, 99, 9);
        this.held = m.root;
        m.root.position.set(0, 0.96, 0.36);
        this.cook.root.add(m.root);
      }
    }
    if (this.held) this.held.visible = !this.activity;
  }

  private atmosphere(dt: number, hour: number) {
    const s = this.state;
    const L = this.light;
    const t = this.time;
    const playing = this.mode === 'play';
    const season = seasonOf(s.day);
    const clearGift = playing ? Math.max(this.gift('clear-stars'), s.crestDay >= s.day ? 0.95 : 0, season.id === 'frost' ? 0.65 : 0) : 0;
    L.clarity = damp(L.clarity, clearGift, 0.6, dt);
    const cam = this.rig.camera;
    const fwd = cam.getWorldDirection(TMP_FWD);
    L.apply(hour, t, TMP_FOCUS.set(cam.position.x + fwd.x * 17, 5, cam.position.z + fwd.z * 17));
    this.night = L.night;
    this.sky.update(t, L);
    this.lanterns.update(dt, t, hour, L.night);
    if (s.phase !== 'day' && playing) this.kitchen.heat = damp(this.kitchen.heat, 1, 0.5, dt);
    this.kitchen.update(dt, t, L.night, this.rig.roofBlocks(this.player.pos) || this.nookPeek, this.player.pos);
    this.areas.update(dt, t, L.night, s.fireStoked, this.par);
    this.living.update(dt, t, L.night, isFestivalNight(s.day), isCaravanDay(s.day), s.phase === 'day' ? 'day' : 'evening');
    this.lanterns.setKitchenGlow(L.night, this.kitchen.heat * (0.25 + L.night * 0.75));
    const warm = playing ? this.gift('warm-spring') : 0;
    this.spring.update(dt, warm, L.hor);
    windUniform.value += dt * (0.8 + Math.sin(t * 0.13) * 0.25);
    const mistSeason = playing && season.id === 'mist';
    const rain = playing ? Math.max(s.phase === 'day' ? this.gift('rain') : 0, mistSeason ? 0.58 : 0) : 0;
    this.rainK = damp(this.rainK, rain, 0.8, dt);
    this.neighbors.setRain(this.rainK > 0.25);
    this.service.setRain(this.rainK > 0.25);
    setSlot(Slot.Weather, this.rainK, 0, 0, 0);
    this.post.exposure = L.exposure * (0.94 + L.night * 0.06);
    this.post.bloom = 0.26 + L.night * 0.29;
    this.post.night = L.night;

    const P = this.par;
    P.light.copy(L.cloudLit).multiplyScalar(0.72).lerp(NIGHT_TINT, L.night * 0.35);
    this.steamK += dt;
    if (this.steamK > 0.06) {
      const n = this.steamK;
      this.steamK = 0;
      const r = Math.random;
      if (r() < n * (6 + warm * 8)) P.emit({ pos: V(SPRING.x + (r() - 0.5) * 5, SPRING_Y + 0.15, SPRING.z + (r() - 0.5) * 3.4), size: 0.9, grow: 0.55, alpha: 0.15 + warm * 0.05, life: 4.5, vel: V(0.12, 0.34, -0.05) });
      if (r() < n * 4 * (0.25 + this.kitchen.heat)) P.emit({ pos: this.kitchen.chimney, spread: 0.06, size: 0.35, grow: 0.42, alpha: 0.15, life: 5, vel: V(0.25, 0.75, -0.08), drag: 0.15 });
      if (this.kitchen.heat > 0.3 && !this.activity && r() < n * 6) P.emit({ pos: this.kitchen.pot, spread: 0.09, size: 0.16, grow: 0.22, alpha: 0.2, life: 1.9, vel: V(0, 0.42, 0) });
      if (this.kitchen.heat > 0.5 && r() < n * 2.2) P.emit({ pos: this.kitchen.ovenMouth, spread: 0.12, size: 0.016, kind: 2, alpha: 1, life: 1.4, color: 0xff8a3a, vel: V((r() - 0.5) * 0.3, 0.7, 0.35), drag: 0.4 });
      if (L.night > 0.5 && r() < n * 5) {
        const q = playing ? this.player.pos : V(0, 5.4, 6);
        const x = q.x + (r() - 0.5) * 22;
        const z = q.z + (r() - 0.5) * 18;
        P.emit({ pos: V(x, groundAt(x, z) + 0.4 + r() * 1.3, z), size: 0.035, kind: 2, alpha: 0.9, life: 4.5, color: 0xd9f08a, vel: V((r() - 0.5) * 0.4, 0.08, (r() - 0.5) * 0.4) });
      }
      if (this.rainK > 0.2 && (mistSeason || s.hour < 10)) for (let i = 0; i < (mistSeason ? 4 : 5); i++) {
        const x = cam.position.x + fwd.x * 6 + (r() - 0.5) * 14;
        const z = cam.position.z + fwd.z * 6 + (r() - 0.5) * 14;
        P.emit({ pos: V(x, this.player.pos.y + 5 + r() * 2, z), size: 0.02, kind: 1, alpha: 0.52, life: 1.1, color: 0xcfe2ee, gravity: 5, vel: V(0.1, -2.6, 0.1) });
      }
      if (playing && (this.gift('bloom') || season.id !== 'mist') && r() < n * (this.gift('bloom') ? 5.5 : 3.2)) {
        const x = this.player.pos.x + (r() - 0.5) * 17;
        const z = this.player.pos.z + (r() - 0.5) * 15;
        const col = r() < 0.5 ? season.particleColorA : season.particleColorB;
        const isFrost = season.id === 'frost';
        P.emit({
          pos: V(x, groundAt(x, z) + 1.8 + r() * 1.6, z),
          size: isFrost ? 0.034 : 0.052,
          kind: isFrost ? 2 : 1,
          alpha: isFrost ? 0.8 : 0.92,
          life: 4.8,
          color: col,
          vel: V(isFrost ? 0.12 : 0.35, isFrost ? -0.14 : -0.22, 0.18),
        });
      }
    }
    P.update(dt, cam.position);
    this.crops.root.visible = true;
  }

  render() {
    return this.post.render(this.scene, this.rig.camera, this.time);
  }

  /** Real frame pacing for auto quality and the debug readout. */
  measured(dt: number, info: { calls: number; triangles: number }) {
    this.quality.frame(dt);
    if (!this.debug) return;
    this.frames.n++;
    this.frames.t += dt;
    if (this.frames.t < 0.5) return;
    this.ui.fps(`${(this.frames.n / this.frames.t).toFixed(1)} fps, ${info.calls} calls, ${(info.triangles / 1e6).toFixed(2)}M tris, tier ${this.quality.tier}`);
    this.frames = { n: 0, t: 0 };
  }
}
