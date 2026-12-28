export type CutPattern = 'plain' | 'ring' | 'rays' | 'speckle' | 'marble' | 'heart' | 'kernel';
export type PlantStyle = 'potato' | 'vine' | 'clover' | 'succulent' | 'climber' | 'mint' | 'fern' | 'grass' | 'daisy' | 'corn';

export interface Tuber {
  id: string;
  name: string;
  meaning: string;
  /** Terrace levels (0 low .. 6 high) where it is happiest. */
  home: [number, number];
  /** True for cured ingredients (Sun-Sweet Oca, Chuño) made at world stations rather than planted directly. */
  processed?: boolean;
  note: string;
  taste: string;
  tags: string[];
  skin: string;
  skin2: string;
  flesh: string;
  flesh2: string;
  pattern: CutPattern;
  shape: { len: number; w: number; h: number; bend?: number; knobs?: number; eyes?: number; taper?: number; rings?: number; patch: number };
  plant: PlantStyle;
  leaf: string;
  flower: string;
}

export const TUBERS: Tuber[] = [
  {
    id: 'camote', name: 'Camote', meaning: 'sweet potato', home: [0, 1],
    note: 'Not a potato, not a yam, and quietly tired of the question. It likes the warm bottom terrace.',
    taste: 'Honeyed and slow.', tags: ['sweet', 'warm'], skin: '#a03a55', skin2: '#7c2743', flesh: '#f08a2c', flesh2: '#f7ab4c', pattern: 'rays',
    shape: { len: 0.3, w: 0.115, h: 0.105, bend: 0.25, taper: 0.75, eyes: 3, patch: 0.3 }, plant: 'vine', leaf: '#3f7038', flower: '#c98adf',
  },
  {
    id: 'amarilla', name: 'Amarilla Tumbay', meaning: 'the yellow one', home: [0, 2],
    note: 'Deep eyes and a yolk-yellow heart. Falls apart at the first kind word.',
    taste: 'Buttery, dry, floury.', tags: ['creamy', 'yellow', 'floury'], skin: '#d6a255', skin2: '#b67c3a', flesh: '#f7c92f', flesh2: '#fbdc62', pattern: 'plain',
    shape: { len: 0.17, w: 0.15, h: 0.135, eyes: 12, patch: 0.35 }, plant: 'potato', leaf: '#4b7d34', flower: '#f2ecff',
  },
  {
    id: 'choclo', name: 'Choclo', meaning: 'giant Andean corn', home: [0, 2],
    note: 'Kernels the size of thumbnails, plump and pale gold. Loves the sunny low terraces.',
    taste: 'Sweet, milky, crisp.', tags: ['sweet', 'creamy', 'warm', 'golden'], skin: '#f2d36b', skin2: '#d9ae3b', flesh: '#faf0bd', flesh2: '#e9c146', pattern: 'kernel',
    shape: { len: 0.24, w: 0.085, h: 0.085, taper: 0.65, rings: 12, eyes: 0, patch: 0.32 }, plant: 'corn', leaf: '#4e8438', flower: '#e6c96a',
  },
  {
    id: 'peruanita', name: 'Peruanita', meaning: 'little Peruvian', home: [1, 2],
    note: 'Dressed in red and gold, like it knew there would be a party.',
    taste: 'Rich, nutty, a little sweet.', tags: ['creamy', 'nutty', 'yellow'], skin: '#a02f3e', skin2: '#e5b355', flesh: '#f5d45a', flesh2: '#fae48f', pattern: 'plain',
    shape: { len: 0.155, w: 0.145, h: 0.13, eyes: 9, patch: 0.52 }, plant: 'potato', leaf: '#44763a', flower: '#d9a4e8',
  },
  {
    id: 'maiz-morado', name: 'Maíz Morado', meaning: 'purple highland corn', home: [1, 3],
    note: 'Ink-violet ears that turn a pot of water into dusk. Every kernel stains your fingers happily.',
    taste: 'Berry-sweet, floral, deep.', tags: ['sweet', 'floral', 'bright', 'bold'], skin: '#3b153c', skin2: '#6b2055', flesh: '#78265f', flesh2: '#d5a8cf', pattern: 'kernel',
    shape: { len: 0.23, w: 0.08, h: 0.08, taper: 0.62, rings: 12, eyes: 0, patch: 0.42 }, plant: 'corn', leaf: '#46733b', flower: '#b56bb8',
  },
  {
    id: 'huayro', name: 'Huayro', meaning: 'an old Quechua name', home: [2, 4],
    note: 'Soaks up sauce like gossip. A stew is only a rumor until huayro arrives.',
    taste: 'Earthy, made for broth.', tags: ['earthy', 'hearty'], skin: '#8a4350', skin2: '#5c2c40', flesh: '#f3e3b4', flesh2: '#b98cc0', pattern: 'ring',
    shape: { len: 0.24, w: 0.12, h: 0.11, bend: 0.12, eyes: 14, patch: 0.4 }, plant: 'potato', leaf: '#3d6d38', flower: '#a77be0',
  },
  {
    id: 'puma-maki', name: 'Puma Maki', meaning: 'puma’s paw', home: [4, 5],
    note: 'Shaped like something that walked here on its own. Count the toes.',
    taste: 'Dense, smoky, wild.', tags: ['smoky', 'earthy', 'wild'], skin: '#432a55', skin2: '#d7b98d', flesh: '#f4ead0', flesh2: '#5d3a8c', pattern: 'marble',
    shape: { len: 0.2, w: 0.165, h: 0.095, knobs: 4, eyes: 3, patch: 0.38 }, plant: 'potato', leaf: '#375f3c', flower: '#7f62d6',
  },
  {
    id: 'qachun-waqachi', name: 'Qachun Waqachi', meaning: 'makes the daughter-in-law weep', home: [5, 6],
    note: 'All knuckles. Traditionally handed to a new bride to peel, by a mother-in-law keeping score.',
    taste: 'Sweet chestnut, worth the trouble.', tags: ['nutty', 'wild', 'rare'], skin: '#2f1f38', skin2: '#8c2f4a', flesh: '#f7e9d2', flesh2: '#c0335f', pattern: 'heart',
    shape: { len: 0.21, w: 0.125, h: 0.12, knobs: 13, eyes: 2, patch: 0.45 }, plant: 'potato', leaf: '#3a5b45', flower: '#e08ab5',
  },
  {
    id: 'queqorani', name: 'Queqorani', meaning: 'the crooked one', home: [6, 7],
    note: 'Grows where the air is thin and the stars are close. The inside agrees.',
    taste: 'Cool, mineral, faintly floral.', tags: ['floral', 'rare', 'wild'], skin: '#27315f', skin2: '#6d4aa0', flesh: '#6b3fa8', flesh2: '#efe6ff', pattern: 'rays',
    shape: { len: 0.29, w: 0.095, h: 0.09, bend: 0.75, eyes: 10, patch: 0.4 }, plant: 'potato', leaf: '#456a58', flower: '#8fb0ff',
  },
  {
    id: 'olluco', name: 'Olluco', meaning: 'from ulluku', home: [3, 5],
    note: 'Painted like a toy and slippery about it. Never needs peeling.',
    taste: 'Crisp, bright, a bit like beet.', tags: ['crisp', 'bright'], skin: '#f0c63a', skin2: '#e0447d', flesh: '#e8ec8a', flesh2: '#f6f7c8', pattern: 'plain',
    shape: { len: 0.14, w: 0.075, h: 0.07, eyes: 2, patch: 0.62 }, plant: 'succulent', leaf: '#5c8f3c', flower: '#e9d25a',
  },
  {
    id: 'oca', name: 'Oca', meaning: 'from uqa', home: [4, 6],
    note: 'Leave it on the sun-drying rack outside the kitchen and it turns sweet as figs.',
    taste: 'Lemony, then sweet.', tags: ['tangy', 'sweet', 'bright'], skin: '#e06a4e', skin2: '#f3b08a', flesh: '#fbe3a6', flesh2: '#f2a37c', pattern: 'ring',
    shape: { len: 0.17, w: 0.068, h: 0.064, rings: 8, bend: 0.15, eyes: 0, patch: 0.3 }, plant: 'clover', leaf: '#5a9147', flower: '#f7cf3c',
  },
  {
    id: 'oca-dulce', name: 'Sun-Sweet Oca', meaning: 'oca cured in the sun', home: [4, 6], processed: true,
    note: 'Oca left on the kitchen drying rack until the mountain sun coaxed all its honey out.',
    taste: 'Apricot, brown sugar, warm sun.', tags: ['sweet', 'warm', 'golden', 'bright'], skin: '#c45b22', skin2: '#e99e3a', flesh: '#f9cd6e', flesh2: '#d97a26', pattern: 'ring',
    shape: { len: 0.16, w: 0.064, h: 0.06, rings: 9, bend: 0.18, eyes: 0, patch: 0.35 }, plant: 'clover', leaf: '#5a9147', flower: '#f7cf3c',
  },
  {
    id: 'chuno', name: 'Chuño', meaning: 'freeze-dried mountain potato', home: [5, 7], processed: true,
    note: 'A potato left on the summit frost stones overnight. Light as pumice, keeps for years, melts into velvet soup.',
    taste: 'Deep, earthy, smoky-chalky.', tags: ['earthy', 'hearty', 'smoky', 'rare'], skin: '#cec7b8', skin2: '#7a7266', flesh: '#e7e2d4', flesh2: '#9a9285', pattern: 'plain',
    shape: { len: 0.145, w: 0.115, h: 0.1, eyes: 8, patch: 0.45 }, plant: 'potato', leaf: '#4b7d34', flower: '#f2ecff',
  },
  {
    id: 'mashua', name: 'Mashua', meaning: 'mountain nasturtium', home: [5, 7],
    note: 'Peppery enough to keep pests, and some cousins, away.',
    taste: 'Peppery, then vanilla.', tags: ['peppery', 'warm'], skin: '#eac658', skin2: '#7b2f63', flesh: '#f9e27a', flesh2: '#8c3a78', pattern: 'speckle',
    shape: { len: 0.19, w: 0.075, h: 0.072, taper: 0.55, rings: 6, eyes: 0, patch: 0.48 }, plant: 'climber', leaf: '#4f8a56', flower: '#f0662b',
  },
];

export interface Herb {
  id: string;
  name: string;
  note: string;
  tags: string[];
  plant: PlantStyle;
  leaf: string;
  flower: string;
}
export const HERBS: Herb[] = [
  { id: 'muna', name: 'Muña', note: 'Andean mint. Good for the altitude and for sitting quietly.', tags: ['minty', 'calm'], plant: 'mint', leaf: '#6f9a5c', flower: '#e8e4f5' },
  { id: 'huacatay', name: 'Huacatay', note: 'Black mint, though it is really a marigold. It has made peace with this.', tags: ['herbal', 'bold'], plant: 'fern', leaf: '#3f7438', flower: '#e9c13a' },
  { id: 'hierba-luisa', name: 'Hierba luisa', note: 'Lemon in a blade of grass.', tags: ['citrus', 'bright'], plant: 'grass', leaf: '#93b558', flower: '#dfe6a0' },
  { id: 'manzanilla', name: 'Manzanilla', note: 'Chamomile. Small suns for people who have trouble with evenings.', tags: ['floral', 'calm'], plant: 'daisy', leaf: '#7ba355', flower: '#fffaf0' },
];

export type StepKind = 'peel' | 'chop' | 'stir' | 'oven' | 'plate' | 'pour';
export type DishStyle = 'sauced' | 'stew' | 'layers' | 'roast' | 'rings' | 'cup' | 'medley' | 'croquette' | 'corn';
export interface Dish {
  id: string;
  name: string;
  blurb: string;
  /** Each slot lists ids that fit; `*` is any tuber. */
  wants: string[][];
  steps: StepKind[];
  tags: string[];
  look: { style: DishStyle; sauce: string; garnish: string };
}
export const DISHES: Dish[] = [
  { id: 'papa-huancaina', name: 'Papa a la huancaína', blurb: 'Yellow potatoes under a silky ají amarillo and cheese sauce.', wants: [['amarilla', 'peruanita']], steps: ['peel', 'chop', 'stir', 'plate'], tags: ['creamy', 'yellow', 'warm', 'golden', 'savory'], look: { style: 'sauced', sauce: '#f2b632', garnish: '#3c2a3a' } },
  { id: 'ocopa', name: 'Ocopa', blurb: 'Potatoes in a green cloak of huacatay and toasted peanuts.', wants: [['peruanita', 'amarilla', 'huayro'], ['huacatay']], steps: ['chop', 'stir', 'plate'], tags: ['herbal', 'nutty', 'bold', 'savory', 'homely'], look: { style: 'sauced', sauce: '#8f9d3c', garnish: '#f4e4c4' } },
  { id: 'causa', name: 'Causa', blurb: 'Cool layers of whipped potato, lime and avocado, stacked like a sunset.', wants: [['amarilla'], ['puma-maki', 'peruanita', 'camote', 'queqorani', 'qachun-waqachi']], steps: ['peel', 'stir', 'plate'], tags: ['bright', 'creamy', 'tangy', 'layered', 'fresh', 'light', 'cold'], look: { style: 'layers', sauce: '#f6cd3e', garnish: '#a8c457' } },
  { id: 'papa-rellena', name: 'Papa rellena', blurb: 'Crisp golden potato croquettes stuffed with seasoned highland filling and criolla onion.', wants: [['amarilla', 'peruanita', 'huayro'], ['olluco', 'choclo', 'oca-dulce']], steps: ['peel', 'stir', 'oven', 'plate'], tags: ['crispy', 'warm', 'savory', 'hearty', 'golden'], look: { style: 'croquette', sauce: '#c76e2a', garnish: '#c43e54' } },
  { id: 'locro', name: 'Locro', blurb: 'Squash and potato stew, thick enough to lean on.', wants: [['huayro', 'peruanita', 'amarilla'], ['huayro', 'camote', 'mashua', 'puma-maki']], steps: ['peel', 'chop', 'stir', 'plate'], tags: ['hearty', 'warm', 'earthy', 'brothy', 'mild', 'steaming', 'homely'], look: { style: 'stew', sauce: '#e08c2a', garnish: '#f6ecc8' } },
  { id: 'huatia', name: 'Huatia', blurb: 'Whole tubers baked under hot earth and clay, broken open by hand.', wants: [['*'], ['*'], ['muna', 'huacatay', '*']], steps: ['oven', 'plate'], tags: ['smoky', 'earthy', 'hearty', 'wild', 'shared', 'surprising'], look: { style: 'roast', sauce: '#6b4a2e', garnish: '#6f9a5c' } },
  { id: 'olluquito', name: 'Olluquito', blurb: 'Matchstick ollucos tossed bright and quick in the pan.', wants: [['olluco']], steps: ['chop', 'stir', 'plate'], tags: ['crisp', 'bright', 'warm', 'savory', 'stringy', 'fresh'], look: { style: 'medley', sauce: '#e2c24a', garnish: '#4f8a3c' } },
  { id: 'picante-de-papa', name: 'Picante de papa', blurb: 'Potatoes in a brick-red panca pepper sauce, more warm than fierce.', wants: [['huayro', 'puma-maki', 'qachun-waqachi'], ['mashua', 'huayro', 'oca']], steps: ['peel', 'chop', 'stir', 'plate'], tags: ['peppery', 'warm', 'bold', 'spicy', 'hot', 'hearty'], look: { style: 'sauced', sauce: '#b8432a', garnish: '#e8d9a8' } },
  { id: 'picarones', name: 'Picarones', blurb: 'Sweet potato rings, crisp outside, with dark cane syrup.', wants: [['camote']], steps: ['peel', 'stir', 'oven', 'plate'], tags: ['sweet', 'warm', 'orange', 'crispy', 'surprising'], look: { style: 'rings', sauce: '#6d2f12', garnish: '#d98a34' } },
  { id: 'mazamorra-de-oca', name: 'Mazamorra de oca', blurb: 'Velvety golden pudding coaxed from sun-sweetened oca and spice.', wants: [['oca-dulce']], steps: ['chop', 'stir', 'plate'], tags: ['sweet', 'warm', 'golden', 'creamy', 'bright'], look: { style: 'stew', sauce: '#e7a436', garnish: '#7a2c48' } },
  { id: 'sopa-de-chuno', name: 'Sopa de chuño', blurb: 'Silky ivory mountain soup made from frost-cured chuño and fresh herbs.', wants: [['chuno']], steps: ['chop', 'stir', 'plate'], tags: ['earthy', 'hearty', 'brothy', 'steaming', 'homely'], look: { style: 'stew', sauce: '#dfd5be', garnish: '#4f7a38' } },
  { id: 'choclo-con-queso', name: 'Choclo con queso', blurb: 'Plump rounds of warm Andean choclo beside slabs of fresh highland cheese.', wants: [['choclo']], steps: ['oven', 'plate'], tags: ['sweet', 'warm', 'golden', 'creamy', 'fresh'], look: { style: 'corn', sauce: '#f5d24e', garnish: '#faf6eb' } },
  { id: 'chicha-morada', name: 'Chicha morada', blurb: 'Spiced purple highland corn nectar, bright with citrus and cinnamon.', wants: [['maiz-morado']], steps: ['stir', 'pour'], tags: ['sweet', 'floral', 'bright', 'bold', 'cold', 'fresh'], look: { style: 'cup', sauce: '#561844', garnish: '#c9e05a' } },
  { id: 'mate-de-muna', name: 'Mate de muña', blurb: 'Hot mountain mint tea.', wants: [['muna']], steps: ['pour'], tags: ['minty', 'calm', 'tea', 'herbal', 'steaming', 'quiet', 'hot'], look: { style: 'cup', sauce: '#9caa4c', garnish: '#6f9a5c' } },
  { id: 'te-hierba-luisa', name: 'Té de hierba luisa', blurb: 'Lemongrass tea, clear as a bell.', wants: [['hierba-luisa']], steps: ['pour'], tags: ['citrus', 'bright', 'tea', 'light', 'steaming', 'herbal'], look: { style: 'cup', sauce: '#d8c65a', garnish: '#93b558' } },
  { id: 'manzanilla-tea', name: 'Manzanilla', blurb: 'Chamomile tea with small floating suns.', wants: [['manzanilla']], steps: ['pour'], tags: ['floral', 'calm', 'tea', 'mild', 'steaming', 'quiet', 'herbal'], look: { style: 'cup', sauce: '#e3b53c', garnish: '#fffaf0' } },
];

/** `dawn` is the full gift; `small` is the token a spirit leaves on early visits. */
export const BLESSINGS: Record<string, { name: string; dawn: string; small: string }> = {
  rain: { name: 'Soft rain', dawn: 'It rained only on your terraces. The soil is dark and pleased with itself.', small: 'A light drizzle stopped by before dawn, on your terraces only.' },
  bloom: { name: 'Overnight bloom', dawn: 'Every terrace has flowered at once. The bees have called a meeting.', small: 'A few flowers have opened that were not there yesterday.' },
  glow: { name: 'Richer light', dawn: 'The lanterns kept a little of last night. They will burn warmer from now on.', small: 'The lanterns are burning a shade warmer than you left them.' },
  giant: { name: 'One enormous potato', dawn: 'Something is lifting the soil on the low terrace. It is either a potato or a hill.', small: 'One potato on the low terrace has been given ideas.' },
  'rare-seed': { name: 'A folded seed packet', dawn: 'A cloth pouch on the counter: seed potatoes you have never planted.', small: 'There is a single unfamiliar seed potato on the counter, sitting very upright.' },
  'warm-spring': { name: 'A warmer spring', dawn: 'The spring is running hot and turquoise. The capybaras have not moved since dawn.', small: 'The spring is a little warmer. The capybaras noticed first.' },
  'clear-stars': { name: 'Clear stars', dawn: 'Someone polished the sky. Look up tonight for the llama in the Milky Way.', small: 'The fog has promised to keep lower tonight.' },
  'helpful-llama': { name: 'An industrious llama', dawn: 'The llama has already dug a row and stacked it by the kitchen. She expects no thanks. She expects some thanks.', small: 'The llama has brought one potato to the kitchen, unasked, and is waiting to be told how good she is.' },
};

export interface DecorOption {
  id: string;
  name: string;
  note: string;
  swatch: string;
}
export const DECOR_CATALOG: Record<'textile' | 'lantern' | 'garland' | 'sign', DecorOption[]> = {
  textile: [
    { id: 'cochineal', name: 'Cochineal Classic', note: 'Woven crimson, marigold and highland turquoise.', swatch: '#b92638' },
    { id: 'indigo', name: 'Indigo Night', note: 'Deep twilight blue stitched with starlight gold.', swatch: '#283f78' },
    { id: 'marigold', name: 'Marigold Sun', note: 'Warm saffron and terracotta from the low terraces.', swatch: '#e2a332' },
    { id: 'turquoise', name: 'Glacier Turquoise', note: 'Cool spring-water weaves with bright plum stripes.', swatch: '#238c84' },
  ],
  lantern: [
    { id: 'classic', name: 'Warm Clay', note: 'Soft apricot gourd light.', swatch: '#ff9b3a' },
    { id: 'amber', name: 'Golden Honey', note: 'Deep golden hearth-fire.', swatch: '#ffbd42' },
    { id: 'starlight', name: 'Starlight Pearl', note: 'Pale moonlit cream with warm gold.', swatch: '#ffe9b8' },
    { id: 'rose', name: 'Rose Dusk', note: 'Cantuta blush and ember glow.', swatch: '#ff7b82' },
  ],
  garland: [
    { id: 'simple', name: 'Simple Herbs', note: 'A neat hanging bundle above the counter.', swatch: '#5f8b3e' },
    { id: 'harvest', name: 'Harvest Garland', note: 'Braided corn, dried herbs and peppers along the eaves.', swatch: '#d69934' },
    { id: 'festive', name: 'Cantuta Blossoms', note: 'Bright mountain bell-flowers draped across the porch.', swatch: '#d92b62' },
  ],
  sign: [
    { id: 'wood', name: 'Carved Timber', note: 'Hand-lettered cedar board.', swatch: '#7a4b29' },
    { id: 'flowers', name: 'Painted Cantutas', note: 'Framed with highland blossoms.', swatch: '#c73a58' },
    { id: 'starlit', name: 'Starlit Gold', note: 'Deep indigo lacquer with gilded lettering.', swatch: '#2d375c' },
  ],
};

/** Maps flavor tags of an Apacheta offering to a gentle dawn blessing. */
export function offeringBlessing(tags: string[]): string {
  const has = (...t: string[]) => t.some((x) => tags.includes(x));
  if (has('rare', 'wild')) return 'rare-seed';
  if (has('floral', 'calm', 'minty')) return 'bloom';
  if (has('sweet', 'golden')) return 'warm-spring';
  if (has('smoky', 'peppery', 'bold')) return 'glow';
  if (has('citrus', 'bright', 'fresh')) return 'clear-stars';
  if (has('creamy', 'yellow')) return 'giant';
  return 'rain';
}

export const tuber = (id: string) => TUBERS.find((t) => t.id === id);
export const herb = (id: string) => HERBS.find((t) => t.id === id);
export const dish = (id: string) => DISHES.find((d) => d.id === id);
export const isTuber = (id: string) => TUBERS.some((t) => t.id === id);
export const isGrowableTuber = (id: string) => TUBERS.some((t) => t.id === id && !t.processed);
export const nameOf = (id: string) => tuber(id)?.name ?? herb(id)?.name ?? dish(id)?.name ?? id;
