import { PLOTS } from '../world/layout';
import { isTuber } from '../content';
import { noise2 } from '../core/math';

export interface PlotState {
  crop: string | null;
  growth: number;
  /** 1 enormous, 0.5 merely ambitious. */
  giant?: number;
  /** Marked by a bird: gives a little extra. */
  sweet?: boolean;
  /** Watered today from the gourd. */
  watered?: boolean;
  /** Grown on its preferred altitude terrace for an heirloom harvest. */
  heirloom?: boolean;
}
export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type TouchMode = 'auto' | 'on' | 'off';
export type GarnishId = 'salt' | 'huacatay' | 'spice';
export interface Settings {
  volume: number;
  quality: Quality;
  touch: TouchMode;
  /** Optional speedup on hands-on prep for dishes mastered (cooked 3+ times). */
  fastPrep: boolean;
}
export interface Carry {
  dish: string;
  name: string;
  tags: string[];
  parts: string[];
  heirloom?: boolean;
  special?: boolean;
  specialKey?: string;
  garnish?: GarnishId;
}
export interface DishStats {
  cooked: number;
  heirloom: boolean;
  lovedBy: string[];
}
export interface SavedSpecial {
  key: string;
  name: string;
  customName?: boolean;
  parts: string[];
  tags: string[];
  cooked: number;
  heirloom: boolean;
  garnish?: GarnishId;
  lovedBy: string[];
}
export interface CookLook {
  hat: 'montera' | 'chullo' | 'sombrero' | 'headband' | 'retro-cap' | 'caravan-hat' | 'none';
  hair: 'braids' | 'plait' | 'bun' | 'waves';
  hairColor: 'raven' | 'espresso' | 'chestnut' | 'auburn' | 'silver';
  skin: 'bronze' | 'ochre' | 'mahogany' | 'terracotta' | 'rose';
  outfit: 'cochineal' | 'terracotta' | 'moss' | 'indigo' | 'plum' | 'sunset' | 'caravan';
  shawl: 'cochineal' | 'marigold' | 'turquoise' | 'indigo' | 'weaver-gold';
  apron: 'linen' | 'embroidered' | 'neon' | 'none';
  pin: 'silver' | 'gold' | 'turquoise';
  bundle: 'aguayo' | 'basket' | 'pack';
}
export interface DecorState {
  kitchenName: string;
  textile: 'cochineal' | 'indigo' | 'marigold' | 'turquoise' | 'weaver-gold' | 'festival';
  lantern: 'classic' | 'amber' | 'starlight' | 'rose' | 'camp';
  garland: 'simple' | 'harvest' | 'festive' | 'chimes';
  sign: 'wood' | 'flowers' | 'starlit';
  tabletop: 'cantuta' | 'candles' | 'spices' | 'feast';
  wall: 'crocks' | 'herbs' | 'tapestry';
  cookware: 'clay' | 'terracotta' | 'copper';
  seating: 'woven' | 'cedar' | 'plush';
}
export type NookRugId = 'none' | 'cochineal' | 'indigo' | 'ochre' | 'alpaca' | 'sunweave';
export type NookShelfId = 'none' | 'crocks' | 'apothecary' | 'botanical' | 'celestial';
export interface NookState {
  stage: 0 | 1 | 2 | 3;
  rug: NookRugId;
  shelf: NookShelfId;
  /** Up to 5 trophy display pedestals (unlocked progressively across stages 1–3). */
  trophies: (string | null)[];
}
export interface NeighborFavor {
  day: number;
  guestId: string;
  guestName?: string;
  kind: 'item' | 'lost';
  wantItem?: string;
  lostId?: string;
  lostName?: string;
  lostColor?: number;
  lostPos?: [number, number];
  accepted?: boolean;
  found?: boolean;
  done: boolean;
}
export interface OutboxLetter {
  guestId: string;
  guestName: string;
  itemId: string;
  itemName: string;
}
export interface InboxLetter {
  id: string;
  fromId: string;
  fromName: string;
  text: string;
  giftId: string;
  giftCount: number;
  beads: number;
  read: boolean;
}
export interface GameState {
  v: 3;
  day: number;
  hour: number;
  phase: 'day' | 'dusk' | 'night';
  plots: Record<string, PlotState>;
  basket: Record<string, number>;
  larder: Record<string, number>;
  found: string[];
  dishes: string[];
  /** Per-classic-dish mastery record: cook count, heirloom completion, and guests who loved it. */
  cookbook: Record<string, DishStats>;
  /** Permanently recorded Chef's Specials created by the player (renameable & one-click recookable). */
  specials: SavedSpecial[];
  met: Record<string, number>;
  /** Day of each guest's last visit. */
  lastSeen: Record<string, number>;
  blessingsSeen: string[];
  /** Working today. */
  active: string[];
  /** Left last night, arriving at dawn. A trailing `~` marks the smaller, first-visits form. */
  pending: string[];
  rich: number;
  servedTonight: string[];
  /** Who will come this evening, settled each morning so they can be built in time. */
  cast: string[];
  carrying: Carry | null;
  hints: string[];
  /** Beds with weeds in them this morning. */
  weeds: string[];
  /** What the capybara dug up and left out. */
  finds: { key: string; id: string; x: number; z: number }[];
  /** The plot the condor circled today. */
  scouted: string;
  /** Animal jobs already done today. */
  chores: Record<string, number>;
  /** Watering gourd charges (0..5), filled at the hot spring. */
  water: number;
  /** Heirloom harvest count per tuber species (grown on home terrace). */
  heirloom: Record<string, number>;
  /** Oca drying on the sun rack outside the kitchen. */
  sunRack: { item: string; placedDay: number; readyAt: number; ready: boolean } | null;
  /** Potato freezing overnight on the summit frost stones. */
  frostStone: { item: string; placedDay: number; ready: boolean } | null;
  /** Active offering laid at the summit Apacheta cairn. */
  offering: { item: string; name: string; blessing: string } | null;
  /** Per-species friendship score from feeding animals. */
  bonds: Record<string, number>;
  /** Cozy kitchen & terrace decorations. */
  decor: DecorState;
  /** Expandable open-air adobe Cook's Nook (stage, rugs, shelves, and display trophies). */
  nook: NookState;
  /** Player cook wardrobe and appearance. */
  look: CookLook;
  /** Unlock IDs already announced via toast so celebrations fire once. */
  unlockedSeen: string[];
  /** Day last raked pink salt at the mineral terraces. */
  saltDay: number;
  /** Day last harvested lúcuma at the Sky-Spur grove. */
  groveDay: number;
  /** Day last checked the Cloud-Gate traveler's postbox. */
  mailDay: number;
  /** Day last attuned to the Intihuatana summit sun-stone. */
  crestDay: number;
  /** Whether the east courtyard firepit has been stoked today. */
  fireStoked: boolean;
  /** Sun Beads earned from Ridge Stamps, critters, favors, and replies. */
  beads: number;
  /** Critterpedia discoveries: species id -> count caught & largest cm. */
  critters: Record<string, { count: number; bestCm: number }>;
  /** Lifetime stamp IDs already rewarded. */
  stampsClaimed: string[];
  /** Today's daily stamp progress counters (reset at dawn). */
  dailyProgress: Record<string, number>;
  /** Today's completed daily stamp IDs (reset at dawn). */
  dailyDone: string[];
  /** Style keys unlocked from the Traveling Llama Caravan. */
  boughtStyles: string[];
  /** Caravan stock item IDs already purchased today (reset at dawn). */
  caravanBought: string[];
  /** Active daytime neighbor errand / favor for today. */
  favor: NeighborFavor | null;
  /** Total daytime neighbor favors completed. */
  favorsDone: number;
  /** Total letters mailed from the Cloud-Gate postbox. */
  lettersSent: number;
  /** Letters mailed today awaiting next-dawn replies. */
  outbox: OutboxLetter[];
  /** Reply postcards waiting in the Cloud-Gate postbox. */
  inbox: InboxLetter[];
  pos: [number, number];
}

const KEY = 'small-potatoes-save';
const SET = 'small-potatoes-settings';

export const defaultDecor = (): DecorState => ({
  kitchenName: '',
  textile: 'cochineal',
  lantern: 'classic',
  garland: 'simple',
  sign: 'wood',
  tabletop: 'cantuta',
  wall: 'crocks',
  cookware: 'clay',
  seating: 'woven',
});

export const defaultNook = (): NookState => ({
  stage: 0,
  rug: 'cochineal',
  shelf: 'crocks',
  trophies: ['ridge-cairn', null, null, null, null],
});

export const defaultLook = (): CookLook => ({
  hat: 'montera',
  hair: 'braids',
  hairColor: 'raven',
  skin: 'bronze',
  outfit: 'cochineal',
  shawl: 'cochineal',
  apron: 'linen',
  pin: 'silver',
  bundle: 'aguayo',
});

export function fresh(): GameState {
  const plots: Record<string, PlotState> = {};
  PLOTS.forEach((p, i) => {
    const crop = p.bed.crop[p.bed.id === 'herbs' ? p.col % 4 : Math.floor(noise2(p.col * 0.6 + 3, p.bed.level * 7.1) * 1.999 * (p.bed.crop.length - 1) + 0.25)] ?? p.bed.crop[0]!;
    const n = noise2(i * 1.37, 5.5);
    const empty = p.bed.id !== 'herbs' && n < 0.24;
    plots[p.id] = { crop: empty ? null : crop, growth: empty ? 0 : n > 0.62 ? 0.35 + n * 0.4 : 1 };
  });
  return {
    v: 3, day: 1, hour: 7.6, phase: 'day', plots, basket: {}, larder: { amarilla: 4, huayro: 2, 'puma-maki': 1, muna: 2, huacatay: 1 }, found: ['muna', 'huacatay'], dishes: [], cookbook: {}, specials: [], met: {}, lastSeen: {}, blessingsSeen: [], active: [], pending: [], rich: 0,
    servedTonight: [], cast: [], carrying: null, hints: [], weeds: ['l0a', 'l2a', 'l4b'], finds: [], scouted: '', chores: {},
    water: 0, heirloom: {}, sunRack: null, frostStone: null, offering: null, bonds: {}, decor: defaultDecor(), nook: defaultNook(), look: defaultLook(), unlockedSeen: [],
    saltDay: 0, groveDay: 0, mailDay: 0, crestDay: 0, fireStoked: false,
    beads: 6, critters: {}, stampsClaimed: [], dailyProgress: {}, dailyDone: [], boughtStyles: [], caravanBought: [],
    favor: null, favorsDone: 0, lettersSent: 0, outbox: [], inbox: [],
    pos: [1.6, 24.6],
  };
}

export function load(): GameState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<GameState> | null;
    if (!s || s.v !== 3) return null;
    const base = fresh();
    const rawNook = s.nook;
    const nook = {
      ...base.nook,
      ...(rawNook ?? {}),
      stage: (typeof rawNook?.stage === 'number' && rawNook.stage >= 0 && rawNook.stage <= 3 ? rawNook.stage : base.nook.stage) as 0 | 1 | 2 | 3,
      trophies: Array.isArray(rawNook?.trophies)
        ? [0, 1, 2, 3, 4].map((i) => (typeof rawNook!.trophies![i] === 'string' ? rawNook!.trophies![i]! : null))
        : [...base.nook.trophies],
    };
    const rawCookbook: Record<string, DishStats> =
      s.cookbook && typeof s.cookbook === 'object' ? { ...s.cookbook } : {};
    if (Array.isArray(s.dishes)) {
      for (const id of s.dishes) {
        if (!rawCookbook[id]) rawCookbook[id] = { cooked: 1, heirloom: false, lovedBy: [] };
      }
    }
    const specials: SavedSpecial[] = Array.isArray(s.specials)
      ? s.specials
          .filter((sp): sp is SavedSpecial => !!sp && typeof sp.key === 'string' && Array.isArray(sp.parts))
          .map((sp) => ({
            ...sp,
            cooked: typeof sp.cooked === 'number' ? sp.cooked : 1,
            heirloom: !!sp.heirloom,
            tags: Array.isArray(sp.tags) ? sp.tags : [],
            lovedBy: Array.isArray(sp.lovedBy) ? sp.lovedBy : [],
          }))
      : [];
    return {
      ...base,
      ...s,
      plots: { ...base.plots, ...s.plots },
      cookbook: rawCookbook,
      specials,
      heirloom: { ...base.heirloom, ...(s.heirloom ?? {}) },
      bonds: { ...base.bonds, ...(s.bonds ?? {}) },
      decor: { ...base.decor, ...(s.decor ?? {}) },
      nook,
      look: { ...base.look, ...(s.look ?? {}) },
      unlockedSeen: Array.isArray(s.unlockedSeen) ? s.unlockedSeen : [],
      beads: typeof s.beads === 'number' ? s.beads : base.beads,
      critters: s.critters && typeof s.critters === 'object' ? s.critters : {},
      stampsClaimed: Array.isArray(s.stampsClaimed) ? s.stampsClaimed : [],
      dailyProgress: s.dailyProgress && typeof s.dailyProgress === 'object' ? s.dailyProgress : {},
      dailyDone: Array.isArray(s.dailyDone) ? s.dailyDone : [],
      boughtStyles: Array.isArray(s.boughtStyles) ? s.boughtStyles : [],
      caravanBought: Array.isArray(s.caravanBought) ? s.caravanBought : [],
      favor: s.favor ?? null,
      favorsDone: typeof s.favorsDone === 'number' ? s.favorsDone : 0,
      lettersSent: typeof s.lettersSent === 'number' ? s.lettersSent : 0,
      outbox: Array.isArray(s.outbox) ? s.outbox : [],
      inbox: Array.isArray(s.inbox) ? s.inbox : [],
    };
  } catch {
    return null;
  }
}
export function save(s: GameState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private browsing: the farm simply is not remembered */
  }
}
export const loadSettings = (): Settings => {
  try {
    return { volume: 0.7, quality: 'auto', touch: 'auto', fastPrep: false, ...(JSON.parse(localStorage.getItem(SET) ?? '{}') as Partial<Settings>) };
  } catch {
    return { volume: 0.7, quality: 'auto', touch: 'auto', fastPrep: false };
  }
};
export const saveSettings = (s: Settings) => {
  try {
    localStorage.setItem(SET, JSON.stringify(s));
  } catch {
    /* settings last for this visit only */
  }
};

export const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
export const add = (r: Record<string, number>, id: string, n = 1) => {
  r[id] = (r[id] ?? 0) + n;
  if (r[id]! <= 0) delete r[id];
};
export const owned = (s: GameState, id: string) => (s.basket[id] ?? 0) + (s.larder[id] ?? 0);
export const take = (s: GameState, id: string) => {
  if (s.larder[id]) add(s.larder, id, -1);
  else if (s.basket[id]) add(s.basket, id, -1);
};
export const pantry = (s: GameState): [string, number][] => {
  const ids = new Set([...Object.keys(s.larder), ...Object.keys(s.basket)]);
  return [...ids].map((id) => [id, owned(s, id)] as [string, number]).sort((a, b) => Number(isTuber(b[0])) - Number(isTuber(a[0])) || b[1] - a[1]);
};
