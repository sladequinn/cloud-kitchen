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
  /** True for wild/mineral specialties gathered at dedicated world landmarks rather than planted in beds. */
  forage?: boolean;
}
export const HERBS: Herb[] = [
  { id: 'muna', name: 'Muña', note: 'Andean mint. Good for the altitude and for sitting quietly.', tags: ['minty', 'calm'], plant: 'mint', leaf: '#6f9a5c', flower: '#e8e4f5' },
  { id: 'huacatay', name: 'Huacatay', note: 'Black mint, though it is really a marigold. It has made peace with this.', tags: ['herbal', 'bold'], plant: 'fern', leaf: '#3f7438', flower: '#e9c13a' },
  { id: 'hierba-luisa', name: 'Hierba luisa', note: 'Lemon in a blade of grass.', tags: ['citrus', 'bright'], plant: 'grass', leaf: '#93b558', flower: '#dfe6a0' },
  { id: 'manzanilla', name: 'Manzanilla', note: 'Chamomile. Small suns for people who have trouble with evenings.', tags: ['floral', 'calm'], plant: 'daisy', leaf: '#7ba355', flower: '#fffaf0' },
  { id: 'lucuma', name: 'Lúcuma', note: 'Gold of the Incas, gathered across the rope bridge. Velvety, maple-warm, and faintly like butterscotch.', tags: ['sweet', 'creamy', 'golden', 'rare'], plant: 'potato', leaf: '#4c7a36', flower: '#e8a232', forage: true },
  { id: 'sal-rosada', name: 'Sal Rosada', note: 'Sun-evaporated pink mountain salt raked from the mineral pools below the hot spring.', tags: ['savory', 'bright', 'bold', 'rare'], plant: 'daisy', leaf: '#f2c4c0', flower: '#ffe4df', forage: true },
];

export type StepKind = 'peel' | 'chop' | 'batan' | 'skillet' | 'stir' | 'oven' | 'plate' | 'pour';
export type DishStyle = 'sauced' | 'stew' | 'layers' | 'roast' | 'rings' | 'cup' | 'medley' | 'croquette' | 'corn';

export interface GarnishDef {
  id: 'salt' | 'huacatay' | 'spice';
  name: string;
  short: string;
  note: string;
  color: string;
  hex: number;
  tags: string[];
}

export const GARNISHES: GarnishDef[] = [
  { id: 'salt', name: 'Sal Rosada Crystals', short: 'Pink Salt', note: 'Sparkling mineral crunch from the salt pans.', color: '#f4c0b8', hex: 0xffcfd6, tags: ['savory', 'bright'] },
  { id: 'huacatay', name: 'Huacatay Herb Oil', short: 'Herb Drizzle', note: 'Fragrant black-mint droplets & fresh leaf.', color: '#58963c', hex: 0x62b444, tags: ['herbal', 'fresh'] },
  { id: 'spice', name: 'Toasted Ají & Spice', short: 'Warm Spice', note: 'Smoky golden-ochre warmth over the steam.', color: '#d87b2e', hex: 0xf4ae44, tags: ['warm', 'peppery'] },
];
export const garnishById = (id?: string) => GARNISHES.find((g) => g.id === id);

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
  { id: 'papa-huancaina', name: 'Papa a la huancaína', blurb: 'Yellow potatoes under a silky stone-ground ají amarillo and cheese sauce.', wants: [['amarilla', 'peruanita']], steps: ['peel', 'chop', 'batan', 'plate'], tags: ['creamy', 'yellow', 'warm', 'golden', 'savory'], look: { style: 'sauced', sauce: '#f2b632', garnish: '#3c2a3a' } },
  { id: 'ocopa', name: 'Ocopa', blurb: 'Potatoes in a green cloak of batán-ground huacatay and toasted peanuts.', wants: [['peruanita', 'amarilla', 'huayro'], ['huacatay']], steps: ['chop', 'batan', 'plate'], tags: ['herbal', 'nutty', 'bold', 'savory', 'homely'], look: { style: 'sauced', sauce: '#8f9d3c', garnish: '#f4e4c4' } },
  { id: 'causa', name: 'Causa', blurb: 'Cool layers of whipped potato, lime and avocado, stacked like a sunset.', wants: [['amarilla'], ['puma-maki', 'peruanita', 'camote', 'queqorani', 'qachun-waqachi']], steps: ['peel', 'stir', 'plate'], tags: ['bright', 'creamy', 'tangy', 'layered', 'fresh', 'light', 'cold'], look: { style: 'layers', sauce: '#f6cd3e', garnish: '#a8c457' } },
  { id: 'papa-rellena', name: 'Papa rellena', blurb: 'Crisp golden potato croquettes stuffed with seasoned highland filling and criolla onion.', wants: [['amarilla', 'peruanita', 'huayro'], ['olluco', 'choclo', 'oca-dulce']], steps: ['peel', 'stir', 'oven', 'plate'], tags: ['crispy', 'warm', 'savory', 'hearty', 'golden'], look: { style: 'croquette', sauce: '#c76e2a', garnish: '#c43e54' } },
  { id: 'locro', name: 'Locro', blurb: 'Squash and potato stew, thick enough to lean on.', wants: [['huayro', 'peruanita', 'amarilla'], ['huayro', 'camote', 'mashua', 'puma-maki']], steps: ['peel', 'chop', 'stir', 'plate'], tags: ['hearty', 'warm', 'earthy', 'brothy', 'mild', 'steaming', 'homely'], look: { style: 'stew', sauce: '#e08c2a', garnish: '#f6ecc8' } },
  { id: 'huatia', name: 'Huatia', blurb: 'Whole tubers baked under hot earth and clay, broken open by hand.', wants: [['*'], ['*'], ['muna', 'huacatay', '*']], steps: ['oven', 'plate'], tags: ['smoky', 'earthy', 'hearty', 'wild', 'shared', 'surprising'], look: { style: 'roast', sauce: '#6b4a2e', garnish: '#6f9a5c' } },
  { id: 'olluquito', name: 'Olluquito', blurb: 'Matchstick ollucos tossed bright and sizzling over hot embers.', wants: [['olluco']], steps: ['chop', 'skillet', 'plate'], tags: ['crisp', 'bright', 'warm', 'savory', 'stringy', 'fresh'], look: { style: 'medley', sauce: '#e2c24a', garnish: '#4f8a3c' } },
  { id: 'salteado-andino', name: 'Salteado andino', blurb: 'Blistered highland tubers tossed quick in an iron skillet until crisp at the edges.', wants: [['olluco', 'oca'], ['camote', 'mashua', 'peruanita']], steps: ['chop', 'skillet', 'plate'], tags: ['crispy', 'bright', 'warm', 'savory', 'smoky'], look: { style: 'medley', sauce: '#c9682e', garnish: '#6f9a5c' } },
  { id: 'papas-al-batan', name: 'Papas al batán', blurb: 'Hearth-seared ridge potatoes cloaked in stone-ground herb & pink salt salsa.', wants: [['huayro', 'peruanita', 'puma-maki', 'queqorani'], ['huacatay', 'muna'], ['sal-rosada']], steps: ['chop', 'batan', 'skillet', 'plate'], tags: ['herbal', 'savory', 'bold', 'warm', 'bright'], look: { style: 'sauced', sauce: '#5e8a38', garnish: '#f5c5c0' } },
  { id: 'salsa-verde-queso', name: 'Papas con salsa verde', blurb: 'Tender steamed potatoes crowned with fragrant stone-ground black mint & citrus crema.', wants: [['*'], ['huacatay'], ['hierba-luisa', 'manzanilla']], steps: ['batan', 'plate'], tags: ['herbal', 'bright', 'fresh', 'creamy', 'light'], look: { style: 'sauced', sauce: '#4e7f3a', garnish: '#faf2d8' } },
  { id: 'picante-de-papa', name: 'Picante de papa', blurb: 'Potatoes in a brick-red panca pepper sauce crushed on stone, more warm than fierce.', wants: [['huayro', 'puma-maki', 'qachun-waqachi'], ['mashua', 'huayro', 'oca']], steps: ['peel', 'chop', 'batan', 'stir', 'plate'], tags: ['peppery', 'warm', 'bold', 'spicy', 'hot', 'hearty'], look: { style: 'sauced', sauce: '#b8432a', garnish: '#e8d9a8' } },
  { id: 'picarones', name: 'Picarones', blurb: 'Sweet potato rings, crisp outside, with dark cane syrup.', wants: [['camote']], steps: ['peel', 'stir', 'oven', 'plate'], tags: ['sweet', 'warm', 'orange', 'crispy', 'surprising'], look: { style: 'rings', sauce: '#6d2f12', garnish: '#d98a34' } },
  { id: 'mazamorra-de-oca', name: 'Mazamorra de oca', blurb: 'Velvety golden pudding coaxed from sun-sweetened oca and spice.', wants: [['oca-dulce']], steps: ['chop', 'stir', 'plate'], tags: ['sweet', 'warm', 'golden', 'creamy', 'bright'], look: { style: 'stew', sauce: '#e7a436', garnish: '#7a2c48' } },
  { id: 'mazamorra-morada', name: 'Mazamorra morada', blurb: 'Deep violet highland purple-corn pudding sweetened with orchard fruit and spice.', wants: [['maiz-morado'], ['oca-dulce', 'camote', 'lucuma']], steps: ['chop', 'stir', 'plate'], tags: ['sweet', 'floral', 'warm', 'bold', 'creamy'], look: { style: 'stew', sauce: '#5e194c', garnish: '#f3d58a' } },
  { id: 'mazamorra-de-lucuma', name: 'Crema de lúcuma', blurb: 'Maple-sweet golden lúcuma crushed on stone and whipped over warm highland tubers.', wants: [['lucuma'], ['camote', 'oca-dulce', 'amarilla', '*']], steps: ['chop', 'batan', 'stir', 'plate'], tags: ['sweet', 'creamy', 'golden', 'warm', 'rare'], look: { style: 'layers', sauce: '#eb9d2e', garnish: '#f8e6b4' } },
  { id: 'papa-a-la-sal', name: 'Papas a la sal rosada', blurb: 'Crisp-skinned mountain potatoes roasted in sparkling pink mineral salt.', wants: [['*'], ['sal-rosada']], steps: ['oven', 'plate'], tags: ['savory', 'crispy', 'bright', 'earthy', 'warm'], look: { style: 'roast', sauce: '#d9988c', garnish: '#f8d6cf' } },
  { id: 'sopa-de-chuno', name: 'Sopa de chuño', blurb: 'Silky ivory mountain soup made from frost-cured chuño and fresh herbs.', wants: [['chuno']], steps: ['chop', 'stir', 'plate'], tags: ['earthy', 'hearty', 'brothy', 'steaming', 'homely'], look: { style: 'stew', sauce: '#dfd5be', garnish: '#4f7a38' } },
  { id: 'choclo-con-queso', name: 'Choclo con queso', blurb: 'Plump rounds of warm Andean choclo beside slabs of fresh highland cheese.', wants: [['choclo']], steps: ['oven', 'plate'], tags: ['sweet', 'warm', 'golden', 'creamy', 'fresh'], look: { style: 'corn', sauce: '#f5d24e', garnish: '#faf6eb' } },
  { id: 'humitas-de-choclo', name: 'Humitas de choclo', blurb: 'Stone-ground sweet choclo cakes baked fragrant with mountain herbs.', wants: [['choclo'], ['huacatay', 'muna', 'sal-rosada']], steps: ['batan', 'oven', 'plate'], tags: ['sweet', 'warm', 'golden', 'herbal', 'homely'], look: { style: 'corn', sauce: '#e8c44a', garnish: '#6f9a5c' } },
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

export type UnlockRule =
  | { kind: 'guest'; id: string; visits: number; who: string }
  | { kind: 'spirit'; visits: number }
  | { kind: 'dishes'; count: number }
  | { kind: 'found'; count: number }
  | { kind: 'heirloom'; count: number }
  | { kind: 'served'; count: number }
  | { kind: 'bonds'; count: number }
  | { kind: 'critters'; count: number }
  | { kind: 'crest' }
  | { kind: 'favors'; count: number }
  | { kind: 'letters'; count: number }
  | { kind: 'cookbook'; count: number }
  | { kind: 'trader'; id: string };

export interface DecorOption {
  id: string;
  name: string;
  note: string;
  swatch: string;
  rare?: boolean;
  unlock?: UnlockRule;
}

export type DecorCategory = 'textile' | 'lantern' | 'garland' | 'sign' | 'tabletop' | 'wall' | 'cookware' | 'seating';
export type CookCategory = 'hat' | 'hair' | 'hairColor' | 'skin' | 'outfit' | 'shawl' | 'apron' | 'pin' | 'bundle';

export const DECOR_CATALOG: Record<DecorCategory, DecorOption[]> = {
  textile: [
    { id: 'cochineal', name: 'Cochineal Classic', note: 'Woven crimson, marigold and highland turquoise.', swatch: '#b92638' },
    { id: 'indigo', name: 'Indigo Night', note: 'Deep twilight blue stitched with starlight gold.', swatch: '#283f78' },
    { id: 'marigold', name: 'Marigold Sun', note: 'Warm saffron and terracotta from the low terraces.', swatch: '#e2a332' },
    { id: 'turquoise', name: 'Glacier Turquoise', note: 'Cool spring-water weaves with bright plum stripes.', swatch: '#238c84' },
    { id: 'weaver-gold', name: 'Master Weaver’s Gold', note: 'Sun-gold ceremonial stripes gifted from Justina’s loom.', swatch: '#dfa12a', unlock: { kind: 'guest', id: 'weaver', visits: 1, who: 'Justina the Weaver' } },
    { id: 'festival', name: 'Lantern Festival Weave', note: 'Bright ruby, saffron, and sky-teal loomwork traded from the Llama Caravan.', swatch: '#e0425f', unlock: { kind: 'trader', id: 'decor:textile:festival' } },
  ],
  lantern: [
    { id: 'classic', name: 'Warm Clay', note: 'Soft apricot gourd light.', swatch: '#ff9b3a' },
    { id: 'amber', name: 'Golden Honey', note: 'Deep golden hearth-fire.', swatch: '#ffbd42' },
    { id: 'starlight', name: 'Starlight Pearl', note: 'Pale moonlit cream with warm gold.', swatch: '#ffe9b8' },
    { id: 'rose', name: 'Rose Dusk', note: 'Cantuta blush and ember glow.', swatch: '#ff7b82' },
    { id: 'camp', name: 'Alpine Camp Glow', note: 'Crisp highland jade lantern light from the pass.', swatch: '#78d4a2', unlock: { kind: 'guest', id: 'hiker', visits: 1, who: 'the Hiker' } },
  ],
  garland: [
    { id: 'simple', name: 'Simple Herbs', note: 'A neat hanging bundle above the counter.', swatch: '#5f8b3e' },
    { id: 'harvest', name: 'Harvest Garland', note: 'Braided corn, dried herbs and peppers along the eaves.', swatch: '#d69934' },
    { id: 'festive', name: 'Cantuta Blossoms', note: 'Bright mountain bell-flowers draped across the porch.', swatch: '#d92b62' },
    { id: 'chimes', name: 'Mule-Bell Chimes', note: 'Swaying brass trail bells strung across the eaves.', swatch: '#d4a03c', unlock: { kind: 'guest', id: 'muleteer', visits: 1, who: 'the Muleteer' } },
  ],
  sign: [
    { id: 'wood', name: 'Carved Timber', note: 'Hand-lettered cedar board.', swatch: '#7a4b29' },
    { id: 'flowers', name: 'Painted Cantutas', note: 'Framed with highland blossoms.', swatch: '#c73a58' },
    { id: 'starlit', name: 'Starlit Gold', note: 'Deep indigo lacquer with gilded lettering.', swatch: '#2d375c' },
  ],
  tabletop: [
    { id: 'cantuta', name: 'Cantuta Vase', note: 'Fresh scarlet mountain bells in pale clay.', swatch: '#d3265b' },
    { id: 'candles', name: 'Beeswax Tapers', note: 'Warm clustered highland candles on clay saucers.', swatch: '#f2cf7e' },
    { id: 'spices', name: 'Spice Bowls', note: 'Nested bowls of ají, purple corn, and pink salt.', swatch: '#c95a2a', unlock: { kind: 'found', count: 5 } },
    { id: 'feast', name: 'Harvest Bread Basket', note: 'Woven reed basket overflowing with warm rolls & oca.', swatch: '#c8924a', unlock: { kind: 'dishes', count: 4 } },
  ],
  wall: [
    { id: 'crocks', name: 'Potter’s Crocks', note: 'Classic row of glazed earthenware jars.', swatch: '#8f5233' },
    { id: 'herbs', name: 'Ají & Garlic Ristras', note: 'Lush braids of crimson peppers and highland garlic.', swatch: '#c43022', unlock: { kind: 'heirloom', count: 1 } },
    { id: 'tapestry', name: 'Woven Wall Tapestry', note: 'A ceremonial hand-loomed textile draped along the wall.', swatch: '#a32042', unlock: { kind: 'guest', id: 'weaver', visits: 1, who: 'Justina the Weaver' } },
  ],
  cookware: [
    { id: 'clay', name: 'Dark Clayware', note: 'Seasoned hand-thrown mountain clay pot.', swatch: '#6e3a24' },
    { id: 'terracotta', name: 'Sun Terracotta', note: 'Warm burnished ochre ceramic glaze.', swatch: '#c46334' },
    { id: 'copper', name: 'Hammered Copper', note: 'Gleaming forged copper pot warmed by the hearth.', swatch: '#d27c42', unlock: { kind: 'served', count: 4 } },
  ],
  seating: [
    { id: 'woven', name: 'Woven Cushions', note: 'Hand-loomed cushions tied to cedar stools.', swatch: '#b92638' },
    { id: 'cedar', name: 'Carved Cedar', note: 'Clean hewn mountain timber stools.', swatch: '#8f623c' },
    { id: 'plush', name: 'Alpaca Fleece', note: 'Cloud-soft cream alpaca wool stool throws.', swatch: '#efe5d1', unlock: { kind: 'bonds', count: 3 } },
  ],
};

export const COOK_CATALOG: Record<CookCategory, DecorOption[]> = {
  skin: [
    { id: 'bronze', name: 'Highland Bronze', note: 'Warm sun-kissed highland tone.', swatch: '#b9754c' },
    { id: 'ochre', name: 'Golden Ochre', note: 'Warm honeyed mountain glow.', swatch: '#d19868' },
    { id: 'terracotta', name: 'Warm Terracotta', note: 'Rich toasted cinnamon warmth.', swatch: '#9c5b3b' },
    { id: 'mahogany', name: 'Deep Mahogany', note: 'Deep earthy chestnut tone.', swatch: '#6d3e2a' },
    { id: 'rose', name: 'Mountain Rose', note: 'Light warm apricot tone.', swatch: '#e2b191' },
  ],
  hair: [
    { id: 'braids', name: 'Twin Plaits', note: 'Classic twin woven highland braids.', swatch: '#2a2026' },
    { id: 'plait', name: 'Single Low Braid', note: 'One thick woven plait draped down the back.', swatch: '#392c33' },
    { id: 'bun', name: 'Pinned High Bun', note: 'Neat knotted bun with carved cedar hairpins.', swatch: '#4a3638' },
    { id: 'waves', name: 'Loose Waves', note: 'Sweeping shoulder-length highland hair.', swatch: '#241c24' },
  ],
  hairColor: [
    { id: 'raven', name: 'Raven Ink', note: 'Deep midnight charcoal.', swatch: '#1a1317' },
    { id: 'espresso', name: 'Roasted Espresso', note: 'Warm dark coffee brown.', swatch: '#3b241c' },
    { id: 'chestnut', name: 'Warm Chestnut', note: 'Sunlit cedar brown.', swatch: '#6a3c26' },
    { id: 'auburn', name: 'Copper Auburn', note: 'Autumn clay & ember red.', swatch: '#8a3924' },
    { id: 'silver', name: 'Cloud Silver', note: 'Moonlit highland frost.', swatch: '#a8a3a6' },
  ],
  hat: [
    { id: 'montera', name: 'Cusco Montera', note: 'Iconic upturned crimson dish hat with woven rim.', swatch: '#8e1b30' },
    { id: 'sombrero', name: 'Highland Sombrero', note: 'Wide-brim felt sun hat with woven band.', swatch: '#705139' },
    { id: 'headband', name: 'Woven Headband', note: 'Embroidered band with a cantuta rosette.', swatch: '#d9285b' },
    { id: 'none', name: 'Bare-Headed', note: 'Let the mountain breeze catch your hair.', swatch: '#c9b394' },
    { id: 'chullo', name: 'Alpaca Chullo', note: 'Cozy knitted earflap hat with bright tassels.', swatch: '#d48d28', unlock: { kind: 'guest', id: 'weaver', visits: 1, who: 'Justina the Weaver' } },
    { id: 'retro-cap', name: 'Neon Sun Cap', note: 'A loud souvenir cap traded by a grateful traveler.', swatch: '#5b2a9d', unlock: { kind: 'guest', id: 'tourist', visits: 1, who: 'the Tourist' } },
    { id: 'caravan-hat', name: 'Chasqui Sun-Crown', note: 'Woven golden reed crown hung with caravan pom-poms.', swatch: '#e6a82e', unlock: { kind: 'trader', id: 'cook:hat:caravan-hat' } },
  ],
  outfit: [
    { id: 'cochineal', name: 'Cochineal & Teal', note: 'Deep crimson pollera with teal chaqueta.', swatch: '#7e1d34' },
    { id: 'terracotta', name: 'Terracotta Clay', note: 'Warm brick-red skirt with cream woven bodice.', swatch: '#b54d2b' },
    { id: 'moss', name: 'Terrace Moss', note: 'Forest moss skirt with sunlit marigold bodice.', swatch: '#3d6b3c' },
    { id: 'indigo', name: 'Starlit Indigo', note: 'Midnight blue skirt & slate jacket trimmed in gold.', swatch: '#25396e', unlock: { kind: 'dishes', count: 4 } },
    { id: 'plum', name: 'Spirit Plum', note: 'Twilight violet pollera gifted by mountain spirits.', swatch: '#5c2856', unlock: { kind: 'spirit', visits: 1 } },
    { id: 'sunset', name: 'Weaver’s Sunset', note: 'Ceremonial saffron & magenta festival attire.', swatch: '#d97a26', unlock: { kind: 'guest', id: 'weaver', visits: 2, who: 'Justina the Weaver' } },
    { id: 'caravan', name: 'Caravan Saffron', note: 'Spiced coral & sky-turquoise traveling silk from the Caravan.', swatch: '#df6b35', unlock: { kind: 'trader', id: 'cook:outfit:caravan' } },
  ],
  shawl: [
    { id: 'cochineal', name: 'Cochineal Lliclla', note: 'Classic crimson and turquoise mountain weave.', swatch: '#b92638' },
    { id: 'marigold', name: 'Marigold Sun', note: 'Golden saffron stripes for bright mornings.', swatch: '#e2a332' },
    { id: 'turquoise', name: 'Spring Turquoise', note: 'Cool glacier-blue shoulder wrap.', swatch: '#238c84' },
    { id: 'indigo', name: 'Midnight Weave', note: 'Deep starry indigo woven wrap.', swatch: '#283f78', unlock: { kind: 'found', count: 6 } },
    { id: 'weaver-gold', name: 'Ceremonial Gold', note: 'Master-loomed gold & cochineal festival cape.', swatch: '#dfa12a', unlock: { kind: 'guest', id: 'weaver', visits: 2, who: 'Justina the Weaver' } },
  ],
  apron: [
    { id: 'linen', name: 'Natural Linen', note: 'Crisp unbleached cotton with woven pocket.', swatch: '#eee3cb' },
    { id: 'none', name: 'No Apron', note: 'Show off the full pleated pollera skirt.', swatch: '#7e1d34' },
    { id: 'embroidered', name: 'Heirloom Harvest', note: 'Warm cream linen bordered with scarlet embroidery.', swatch: '#d85440', unlock: { kind: 'heirloom', count: 1 } },
    { id: 'neon', name: 'Souvenir Apron', note: 'Bright magenta-trimmed kitchen apron from afar.', swatch: '#ff4da6', unlock: { kind: 'guest', id: 'tourist', visits: 2, who: 'the Tourist' } },
  ],
  pin: [
    { id: 'silver', name: 'Hammered Silver', note: 'Traditional highland silver tupu spoon-pin.', swatch: '#d9dee3' },
    { id: 'gold', name: 'Sun Gold', note: 'Gleaming hammered gold festival brooch.', swatch: '#e2ad3b', unlock: { kind: 'served', count: 5 } },
    { id: 'turquoise', name: 'Spring Turquoise', note: 'Inlaid turquoise stone brooch.', swatch: '#2ba69e', unlock: { kind: 'bonds', count: 3 } },
  ],
  bundle: [
    { id: 'aguayo', name: 'Aguayo Cloth', note: 'Traditional knotted striped carrying bundle.', swatch: '#b92638' },
    { id: 'basket', name: 'Woven Reed Basket', note: 'Sturdy hand-plaited highland harvest basket.', swatch: '#b98b4d' },
    { id: 'pack', name: 'Alpine Trek Pack', note: 'Teal canvas expedition pack gifted by the Hiker.', swatch: '#1c6b70', unlock: { kind: 'guest', id: 'hiker', visits: 1, who: 'the Hiker' } },
  ],
};

const SPIRIT_IDS = new Set(['huchuy', 'ukuku', 'muki', 'amaru', 'apacheta', 'phuska', 'phuyu', 'chicotillos']);

export interface UnlockProgressState {
  met: Record<string, number>;
  dishes: string[];
  specials?: { key: string }[];
  found: string[];
  heirloom: Record<string, number>;
  bonds: Record<string, number>;
  boughtStyles?: string[];
  critters?: Record<string, { count: number; bestCm: number }>;
  crestDay?: number;
  favorsDone?: number;
  lettersSent?: number;
}

export function isStyleUnlocked(rule: UnlockRule | undefined, s: UnlockProgressState): boolean {
  if (!rule) return true;
  if (rule.kind === 'trader') return (s.boughtStyles ?? []).includes(rule.id);
  if (rule.kind === 'guest') return (s.met[rule.id] ?? 0) >= rule.visits;
  if (rule.kind === 'spirit') {
    const totalSpirits = Object.entries(s.met).reduce((acc, [id, n]) => acc + (SPIRIT_IDS.has(id) ? n : 0), 0);
    return totalSpirits >= rule.visits;
  }
  if (rule.kind === 'dishes') return s.dishes.length >= rule.count;
  if (rule.kind === 'cookbook') return s.dishes.length + (s.specials?.length ?? 0) >= rule.count;
  if (rule.kind === 'found') return s.found.length >= rule.count;
  if (rule.kind === 'heirloom') return Object.values(s.heirloom).reduce((a, b) => a + b, 0) >= rule.count;
  if (rule.kind === 'served') return Object.values(s.met).reduce((a, b) => a + b, 0) >= rule.count;
  if (rule.kind === 'bonds') return Object.values(s.bonds).reduce((a, b) => a + b, 0) >= rule.count;
  if (rule.kind === 'critters') return Object.keys(s.critters ?? {}).length >= rule.count;
  if (rule.kind === 'crest') return (s.crestDay ?? 0) > 0;
  if (rule.kind === 'favors') return (s.favorsDone ?? 0) >= rule.count;
  if (rule.kind === 'letters') return (s.lettersSent ?? 0) >= rule.count;
  return true;
}

export function unlockHint(rule: UnlockRule, s: UnlockProgressState): string {
  if (rule.kind === 'trader') return 'Trade with the Llama Caravan at Cloud-Gate Waystation';
  if (rule.kind === 'guest') {
    const have = s.met[rule.id] ?? 0;
    return rule.visits === 1 ? `Serve ${rule.who} once` : `Serve ${rule.who} ${rule.visits} times (${have}/${rule.visits})`;
  }
  if (rule.kind === 'spirit') return 'Serve any mountain spirit once';
  if (rule.kind === 'dishes') return `Cook ${rule.count} different dishes (${s.dishes.length}/${rule.count})`;
  if (rule.kind === 'cookbook') {
    const have = s.dishes.length + (s.specials?.length ?? 0);
    return `Record ${rule.count} dishes & Chef’s Specials in your Cookbook (${have}/${rule.count})`;
  }
  if (rule.kind === 'found') return `Discover ${rule.count} ingredients (${s.found.length}/${rule.count})`;
  if (rule.kind === 'heirloom') return 'Harvest an heirloom crop on its home terrace';
  if (rule.kind === 'served') {
    const have = Object.values(s.met).reduce((a, b) => a + b, 0);
    return `Serve ${rule.count} guests (${have}/${rule.count})`;
  }
  if (rule.kind === 'critters') {
    const have = Object.keys(s.critters ?? {}).length;
    return `Catch ${rule.count} critter species (${have}/${rule.count})`;
  }
  if (rule.kind === 'crest') return 'Attune to the summit Intihuatana Sun-Stone';
  if (rule.kind === 'favors') {
    const have = s.favorsDone ?? 0;
    return `Complete ${rule.count} daytime neighbor favor${rule.count === 1 ? '' : 's'} (${have}/${rule.count})`;
  }
  if (rule.kind === 'letters') {
    const have = s.lettersSent ?? 0;
    return `Mail ${rule.count} gift letter${rule.count === 1 ? '' : 's'} at Cloud-Gate postbox (${have}/${rule.count})`;
  }
  const have = Object.values(s.bonds).reduce((a, b) => a + b, 0);
  return `Feed animals ${rule.count} treats (${have}/${rule.count})`;
}

export interface UnlockableEntry {
  key: string;
  name: string;
  where: 'wardrobe' | 'kitchen' | 'nook';
  unlock: UnlockRule;
}

export function allUnlockables(): UnlockableEntry[] {
  const out: UnlockableEntry[] = [];
  for (const [cat, list] of Object.entries(COOK_CATALOG)) {
    for (const opt of list) if (opt.unlock) out.push({ key: `cook:${cat}:${opt.id}`, name: opt.name, where: 'wardrobe', unlock: opt.unlock });
  }
  for (const [cat, list] of Object.entries(DECOR_CATALOG)) {
    for (const opt of list) if (opt.unlock) out.push({ key: `decor:${cat}:${opt.id}`, name: opt.name, where: 'kitchen', unlock: opt.unlock });
  }
  for (const opt of NOOK_RUGS) {
    if (opt.unlock) out.push({ key: `nook:rug:${opt.id}`, name: opt.name, where: 'nook', unlock: opt.unlock });
  }
  for (const opt of NOOK_SHELVES) {
    if (opt.unlock) out.push({ key: `nook:shelf:${opt.id}`, name: opt.name, where: 'nook', unlock: opt.unlock });
  }
  for (const t of NOOK_TROPHIES) {
    if (t.unlock) out.push({ key: `nook:trophy:${t.id}`, name: t.name, where: 'nook', unlock: t.unlock });
  }
  return out;
}

// ---- Highland Critters & Critterpedia ----

export type CritterKind = 'butterfly' | 'dragonfly' | 'beetle' | 'hummingbird' | 'firefly' | 'moth' | 'cicada';

export interface Critter {
  id: string;
  name: string;
  kind: CritterKind;
  period: 'day' | 'night' | 'any';
  habitat: string;
  colorA: string;
  colorB: string;
  minCm: number;
  maxCm: number;
  note: string;
  catchLine: string;
}

export const CRITTERS: Critter[] = [
  {
    id: 'cloud-morpho',
    name: 'Cloud Morpho',
    kind: 'butterfly',
    period: 'day',
    habitat: 'Lower potato terraces',
    colorA: '#2b4d8a',
    colorB: '#efe2c4',
    minCm: 7,
    maxCm: 12,
    note: 'Flashes glacial indigo between potato blossoms whenever the morning fog lifts.',
    catchLine: 'Like catching a folded piece of clear morning sky.',
  },
  {
    id: 'cantuta-swallowtail',
    name: 'Cantuta Swallowtail',
    kind: 'butterfly',
    period: 'day',
    habitat: 'Kitchen eaves & courtyard flowers',
    colorA: '#b51932',
    colorB: '#cf7430',
    minCm: 6,
    maxCm: 10,
    note: 'Velvet cochineal wings dusted with ochre pollen. Loves warm terracotta.',
    catchLine: 'It matched your kitchen garland so well it almost escaped notice.',
  },
  {
    id: 'spring-darner',
    name: 'Hot Spring Darner',
    kind: 'dragonfly',
    period: 'day',
    habitat: 'Hot spring & mineral salt pools',
    colorA: '#233b6e',
    colorB: '#c96f34',
    minCm: 8,
    maxCm: 13,
    note: 'Darts over steaming glacial pools and skims the pink salt brine without getting wet.',
    catchLine: 'Fast as a mountain breeze, steady as a compass needle.',
  },
  {
    id: 'jewel-beetle',
    name: 'Andean Jewel Beetle',
    kind: 'beetle',
    period: 'any',
    habitat: 'Upper terraces & Stone Hollow',
    colorA: '#b82eff',
    colorB: '#ffdd1a',
    minCm: 3,
    maxCm: 5,
    note: 'Rare iridescent amethyst carapace that glints like electric gold near warm stone walls.',
    catchLine: 'A tiny walking brooch that prefers sun-warmed basalt.',
  },
  {
    id: 'sun-hummingbird',
    name: 'Sun-Crest Hummingbird',
    kind: 'hummingbird',
    period: 'day',
    habitat: 'Sky-Spur grove & summit ridge',
    colorA: '#b51932',
    colorB: '#35507d',
    minCm: 9,
    maxCm: 13,
    note: 'Hovers beside ripening lúcuma blossoms, humming a quick cochineal-throated chord.',
    catchLine: 'You admired it for a heartbeat, sketched its crest, and let it zip back to the orchard.',
  },
  {
    id: 'lantern-firefly',
    name: 'Lantern Firefly',
    kind: 'firefly',
    period: 'night',
    habitat: 'Starlight Courtyard & steps',
    colorA: '#ffdd1a',
    colorB: '#fff4a3',
    minCm: 2,
    maxCm: 4,
    note: 'Rare nocturnal lantern-bug blinking in electric gold waltzes once evening service begins.',
    catchLine: 'Bright enough to light a teacup — it will glow happily in a sanctuary jar.',
  },
  {
    id: 'starlight-moth',
    name: 'Starlight Luna Moth',
    kind: 'moth',
    period: 'night',
    habitat: 'Summit Intihuatana & lantern posts',
    colorA: '#b82eff',
    colorB: '#ffdd1a',
    minCm: 8,
    maxCm: 14,
    note: 'Rare ultraviolet wings trailing electric-gold ribbons; drawn to high granite and starlight.',
    catchLine: 'Rare as a comet and twice as luminous.',
  },
  {
    id: 'quinoa-cicada',
    name: 'Quinoa Cicada',
    kind: 'cicada',
    period: 'night',
    habitat: 'Sky-Spur trees & kitchen terrace',
    colorA: '#c96a30',
    colorB: '#efe2c4',
    minCm: 4,
    maxCm: 6,
    note: 'Sings a gentle dusk rattle from high cedar branches until the kettle boils.',
    catchLine: 'Its ochre wings still hum a little evening tune.',
  },
];

export const critterById = (id: string) => CRITTERS.find((c) => c.id === id);

// ---- Highland Mini-Seasons & Festival Schedule ----

export type SeasonId = 'bloom' | 'harvest' | 'mist' | 'frost';

export interface SeasonDef {
  id: SeasonId;
  name: string;
  note: string;
  particleColorA: number;
  particleColorB: number;
}

export const SEASONS: SeasonDef[] = [
  { id: 'bloom', name: 'Cantuta Bloom', note: 'Warm breezes scatter bright cantuta blossoms down every terrace.', particleColorA: 0xc21e3a, particleColorB: 0xefe2c4 },
  { id: 'harvest', name: 'Golden Harvest', note: 'Crisp ochre leaves drift across the sunlit stones.', particleColorA: 0xd67c32, particleColorB: 0xb54426 },
  { id: 'mist', name: 'Misty Showers', note: 'Gentle alpine rain taps on woven umbrellas and darkens the rich soil.', particleColorA: 0x5c7db8, particleColorB: 0x9cb4dd },
  { id: 'frost', name: 'Starlight Frost', note: 'Clear indigo skies and delicate frost motes above the clouds.', particleColorA: 0xefe2c4, particleColorB: 0x6c8cc8 },
];

export function seasonOf(day: number): SeasonDef {
  return SEASONS[Math.floor((Math.max(1, day) - 1) / 3) % SEASONS.length]!;
}

/** Every 3rd night brings a Lantern Festival where glowing sky lanterns drift up from the clouds. */
export const isFestivalNight = (day: number) => day > 0 && day % 3 === 0;

/** The Traveling Llama Caravan visits Cloud-Gate Waystation on odd days (including Day 1). */
export const isCaravanDay = (day: number) => day > 0 && day % 2 === 1;

// ---- Cozy Ridge Stamps & Sun Beads ----

export interface DailyStampDef {
  id: string;
  title: string;
  note: string;
  target: number;
  beads: number;
}

export const DAILY_STAMPS: DailyStampDef[] = [
  { id: 'harvest', title: 'Terrace Harvest', note: 'Dig up, pick, or forage 2 ingredients.', target: 2, beads: 3 },
  { id: 'critter', title: 'Net & Wonder', note: 'Catch a highland critter fluttering around the ridge.', target: 1, beads: 3 },
  { id: 'chat', title: 'Ridge Hello', note: 'Chat with a daytime neighbor visiting the ridge.', target: 1, beads: 2 },
  { id: 'water', title: 'Mountain Spring', note: 'Water a young sprout with the hot-spring gourd.', target: 1, beads: 2 },
  { id: 'pet', title: 'Kind Hands', note: 'Pet or share a snack with one of the animals.', target: 1, beads: 2 },
  { id: 'fire', title: 'Courtyard Hearth', note: 'Stoke the cedar firepit in the Starlight Courtyard.', target: 1, beads: 2 },
  { id: 'cook', title: 'Warm Kettle', note: 'Cook any dish or tea at the kitchen counter.', target: 1, beads: 3 },
  { id: 'mail', title: 'Valley Post', note: 'Check or send a letter at the Cloud-Gate postbox.', target: 1, beads: 2 },
];

export function dailyStampsFor(day: number): DailyStampDef[] {
  const n = DAILY_STAMPS.length;
  const start = ((Math.max(1, day) - 1) * 3) % n;
  return [DAILY_STAMPS[start]!, DAILY_STAMPS[(start + 1) % n]!, DAILY_STAMPS[(start + 2) % n]!];
}

export interface LifetimeStampDef {
  id: string;
  title: string;
  note: string;
  beads: number;
  progress: (s: {
    critters: Record<string, { count: number; bestCm: number }>;
    favorsDone: number;
    lettersSent: number;
    boughtStyles: string[];
    met: Record<string, number>;
    found: string[];
    dishes?: string[];
    specials?: { key: string }[];
  }) => [number, number];
}

export const LIFETIME_STAMPS: LifetimeStampDef[] = [
  {
    id: 'critter-1',
    title: 'First Winged Friend',
    note: 'Catch your first highland critter with the woven net.',
    beads: 4,
    progress: (s) => [Math.min(1, Object.keys(s.critters).length), 1],
  },
  {
    id: 'critter-4',
    title: 'Sanctuary Keeper',
    note: 'Record 4 different species in the Critterpedia.',
    beads: 6,
    progress: (s) => [Math.min(4, Object.keys(s.critters).length), 4],
  },
  {
    id: 'critter-8',
    title: 'Master Naturalist',
    note: 'Light every sanctuary jar by recording all 8 critter species.',
    beads: 10,
    progress: (s) => [Math.min(8, Object.keys(s.critters).length), 8],
  },
  {
    id: 'favor-1',
    title: 'Good Neighbor',
    note: 'Complete a daytime favor for a visiting neighbor.',
    beads: 4,
    progress: (s) => [Math.min(1, s.favorsDone), 1],
  },
  {
    id: 'favor-3',
    title: 'Heart of the Ridge',
    note: 'Help daytime neighbors with 3 errands.',
    beads: 7,
    progress: (s) => [Math.min(3, s.favorsDone), 3],
  },
  {
    id: 'mail-1',
    title: 'Highland Pen Pal',
    note: 'Send a letter and gift from the Cloud-Gate postbox.',
    beads: 4,
    progress: (s) => [Math.min(1, s.lettersSent), 1],
  },
  {
    id: 'caravan-1',
    title: 'Caravan Collector',
    note: 'Trade Sun Beads for a special style from the Llama Caravan.',
    beads: 5,
    progress: (s) => [Math.min(1, s.boughtStyles.length), 1],
  },
  {
    id: 'guests-4',
    title: 'Lantern Hospitality',
    note: 'Serve 4 evening guests at the cloud kitchen.',
    beads: 6,
    progress: (s) => [Math.min(4, Object.values(s.met).reduce((a, b) => a + b, 0)), 4],
  },
  {
    id: 'cookbook-5',
    title: 'Signature Cookbook',
    note: 'Record 5 classic dishes and Chef’s Specials in your personal Cookbook.',
    beads: 7,
    progress: (s) => [Math.min(5, (s.dishes?.length ?? 0) + (s.specials?.length ?? 0)), 5],
  },
];

// ---- Traveling Llama Caravan Stock ----

export interface CaravanItem {
  id: string;
  kind: 'seed' | 'specialty' | 'style';
  name: string;
  note: string;
  cost: number;
  swatch: string;
  itemId?: string;
  qty?: number;
  styleKey?: string;
  where?: 'wardrobe' | 'kitchen';
}

export function caravanStock(day: number): CaravanItem[] {
  const seedPool: { itemId: string; note: string; cost: number; swatch: string }[] = [
    { itemId: 'queqorani', note: 'Rare crooked purple highland seed tubers (×2).', cost: 4, swatch: '#4a3d8f' },
    { itemId: 'qachun-waqachi', note: 'Knobby sweet-chestnut heritage tubers (×2).', cost: 4, swatch: '#782644' },
    { itemId: 'choclo', note: 'Giant golden Andean corn seed ears (×2).', cost: 3, swatch: '#e8c448' },
    { itemId: 'maiz-morado', note: 'Deep violet highland corn for chicha (×2).', cost: 3, swatch: '#591e52' },
    { itemId: 'oca', note: 'Bright coral oca tubers ready to plant or sun-dry (×2).', cost: 3, swatch: '#e06a4e' },
    { itemId: 'mashua', note: 'Peppery-vanilla mountain nasturtium tubers (×2).', cost: 3, swatch: '#c2923c' },
  ];
  const specPool: { itemId: string; note: string; cost: number; swatch: string }[] = [
    { itemId: 'oca-dulce', note: 'Sun-cured honeyed oca straight from the valley flats (×2).', cost: 4, swatch: '#d97a26' },
    { itemId: 'chuno', note: 'Frost-cured mountain chuño for velvet soup (×2).', cost: 4, swatch: '#bfb6a2' },
    { itemId: 'lucuma', note: 'Butterscotch-sweet orchard lúcuma (×2).', cost: 4, swatch: '#e5a332' },
    { itemId: 'sal-rosada', note: 'Sparkling blush mineral salt pouch (×2).', cost: 4, swatch: '#f2b8b0' },
  ];
  const s1 = seedPool[(day - 1) % seedPool.length]!;
  const s2 = seedPool[(day + 2) % seedPool.length]!;
  const sp = specPool[day % specPool.length]!;

  return [
    { id: `seed-${s1.itemId}`, kind: 'seed', name: `${nameOf(s1.itemId)} Pouch`, note: s1.note, cost: s1.cost, swatch: s1.swatch, itemId: s1.itemId, qty: 2 },
    { id: `seed-${s2.itemId}`, kind: 'seed', name: `${nameOf(s2.itemId)} Pouch`, note: s2.note, cost: s2.cost, swatch: s2.swatch, itemId: s2.itemId, qty: 2 },
    { id: `spec-${sp.itemId}`, kind: 'specialty', name: `${nameOf(sp.itemId)} Pack`, note: sp.note, cost: sp.cost, swatch: sp.swatch, itemId: sp.itemId, qty: 2 },
    {
      id: 'style-caravan-hat',
      kind: 'style',
      name: 'Chasqui Sun-Crown',
      note: 'Woven golden reed sun hat with caravan tassels (Wardrobe).',
      cost: 6,
      swatch: '#e6a82e',
      styleKey: 'cook:hat:caravan-hat',
      where: 'wardrobe',
    },
    {
      id: 'style-caravan-outfit',
      kind: 'style',
      name: 'Caravan Saffron Pollera',
      note: 'Spiced coral & sky-turquoise traveling silk attire (Wardrobe).',
      cost: 7,
      swatch: '#df6b35',
      styleKey: 'cook:outfit:caravan',
      where: 'wardrobe',
    },
    {
      id: 'style-festival-weave',
      kind: 'style',
      name: 'Lantern Festival Weave',
      note: 'Vibrant ruby & saffron loomwork for your kitchen & benches (Decor).',
      cost: 6,
      swatch: '#e0425f',
      styleKey: 'decor:textile:festival',
      where: 'kitchen',
    },
  ];
}

// ---- Daytime Neighbors, Favors & Reply Postcards ----

export const LOST_ITEMS: { id: string; name: string; color: number }[] = [
  { id: 'shuttle', name: 'Woven Loom Shuttle', color: 0xd93860 },
  { id: 'flute', name: 'Cedar Trail Flute', color: 0xe2a83b },
  { id: 'charm', name: 'Turquoise Ridge Charm', color: 0x26b5a8 },
  { id: 'bell', name: 'Brass Caravan Bell', color: 0xe8b942 },
];

export function daytimeBanter(guestId: string, season: SeasonId, day: number): string {
  const bySeason: Record<SeasonId, string[]> = {
    bloom: [
      'The cantuta petals keep landing in my hair! I climbed up early just to see the terraces in bloom.',
      'Everything smells like warm earth and mountain mint today. What a spot for a kitchen.',
    ],
    harvest: [
      'Golden Harvest already — the ridge looks like someone brushed honey across the stones.',
      'I swear the potatoes grow bolder whenever the autumn leaves start drifting past.',
    ],
    mist: [
      'Good thing I packed my woven umbrella! Soft rain makes the terraces look painted in emerald.',
      'Misty Showers always make me crave something steaming straight from your clay oven.',
    ],
    frost: [
      'Air’s crisp enough to ring like a bell! You can see peaks three valleys away in Starlight Frost.',
      'My fingers are chilly, but standing by your terrace wall in the bright sun feels wonderful.',
    ],
  };
  const personal: Record<string, string[]> = {
    weaver: [
      'I’m sketching the stripe of the terraces for my next loom warp — crimson soil, pale stone, green leaf.',
      'The light up here before noon gives cochineal dye a glow you can’t find down in town.',
    ],
    hiker: [
      'Checked the views from the ridge trail already! My boots practically steer themselves toward your terrace.',
      'Best rest stop in the whole cordillera — and the alpacas didn’t even judge my map reading today.',
    ],
    muleteer: [
      'Left the mules nibbling clover down by the Cloud-Gate archway. Figured I’d stretch my legs up here.',
      'Word’s spreading along the salt road: finest potatoes above the cloud line.',
    ],
    tourist: [
      'I took forty photos of the llamas before breakfast and not one of them blinked! This ridge is magic.',
      'Wait, is that a real Inca rope bridge over there?! I’m telling everyone back home about this place.',
    ],
  };
  const list = [...(personal[guestId] ?? []), ...bySeason[season]];
  return list[(day + guestId.length) % list.length]!;
}

export function buildReplyLetter(
  guestId: string,
  guestName: string,
  itemId: string,
  itemName: string,
  day: number,
): { text: string; giftId: string; giftCount: number; beads: number } {
  const gifts = ['camote', 'peruanita', 'olluco', 'oca', 'choclo', 'maiz-morado', 'mashua', 'muna', 'manzanilla'];
  const giftId = gifts[(day + guestId.length * 3 + itemId.length) % gifts.length]!;
  const openers: Record<string, string> = {
    weaver: `Dearest friend of the ridge — your parcel with ${itemName} arrived smelling of mountain cedar! I dyed a fresh skein of yarn in its honor.`,
    hiker: `Greetings from the high pass! Unpacking ${itemName} beside my camp stove made the whole trail feel ten miles shorter.`,
    muleteer: `Much obliged for the ${itemName} — shared a bite by the road lantern and even the lead mule perked his ears up.`,
    tourist: `OH! Getting real mountain mail with ${itemName} inside made my whole trip! I pressed the envelope ribbon right into my scrapbook.`,
  };
  const opener =
    openers[guestId] ??
    `A warm note carried back up the cloud steps: thank you kindly for sending ${itemName} down the ridge!`;
  const text = `${opener} Please tuck this ${nameOf(giftId)} ×2 and 3 Sun Beads into your apron pocket until we meet again! — ${guestName}`;
  return { text, giftId, giftCount: 2, beads: 3 };
}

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

// ---- Expandable Cook's Nook (Stages, Rugs, Shelves & Milestone Trophies) ----

export interface NookStageDef {
  stage: 0 | 1 | 2 | 3;
  name: string;
  tagline: string;
  cost: number;
  slots: number;
  adds: string;
}

export const NOOK_STAGES: NookStageDef[] = [
  {
    stage: 0,
    name: 'Open Daybed Corner',
    tagline: 'Blankets in the mountain breeze beside the kitchen deck.',
    cost: 0,
    slots: 0,
    adds: 'Woven floor rugs ready to lay right beneath the daybed.',
  },
  {
    stage: 1,
    name: 'Sun-Dried Adobe Alcove',
    tagline: 'Flagstone patio, curved terracotta adobe wall & cedar reed trellis.',
    cost: 4,
    slots: 2,
    adds: 'Unlocks wall shelf arrangements & 2 trophy display pedestals.',
  },
  {
    stage: 2,
    name: 'Open-Air Adobe Cottage',
    tagline: 'Arched breeze window, pitched terracotta-tile roof & warm hanging lantern.',
    cost: 8,
    slots: 4,
    adds: 'Adds window cantuta box, plush bolsters & 2 upper trophy brackets (4 total).',
  },
  {
    stage: 3,
    name: 'Cloud-Terrace Sanctuary',
    tagline: 'Carved chakana gable, star-tile skylight, sconces & sanctuary credenza.',
    cost: 14,
    slots: 5,
    adds: 'Adds Torito roof guardians, hanging herb baskets & the 5th centerpiece pedestal.',
  },
];

export const nookSlotsForStage = (stage: number) => NOOK_STAGES[Math.max(0, Math.min(3, stage))]!.slots;

export const NOOK_RUGS: DecorOption[] = [
  { id: 'cochineal', name: 'Cochineal Warp Rug', note: 'Hand-loomed Andean cochineal red with ochre diamonds and knotted fringes.', swatch: '#b51932' },
  { id: 'indigo', name: 'Glacial Indigo Loom', note: 'Deep twilight indigo weave shot with unbleached cream stripes.', swatch: '#233a6b' },
  { id: 'ochre', name: 'Terracotta Sun-Runner', note: 'Warm earth-dyed ochre and obsidian stepped-fret geometry.', swatch: '#c9682e' },
  { id: 'alpaca', name: 'Plush Alpaca Fleece', note: 'Cloud-soft carded cream wool pelt with scalloped fleece borders.', swatch: '#efe2c4', unlock: { kind: 'bonds', count: 2 } },
  { id: 'sunweave', name: 'Intihuatana Star-Weave', note: 'Rare obsidian ceremonial weave threaded in electric gold & acid purple.', swatch: '#b026ff', rare: true, unlock: { kind: 'crest' } },
  { id: 'none', name: 'Bare Flagstone', note: 'Let the sun-warmed stone and terracotta floor breathe.', swatch: '#7c766c' },
];

export const NOOK_SHELVES: DecorOption[] = [
  { id: 'crocks', name: 'Potter’s Earthenware', note: 'Glazed terracotta amphorae, indigo slip bowls & carved cedar mortar.', swatch: '#c9682e' },
  { id: 'apothecary', name: 'Highland Apothecary', note: 'Cobalt & amber herb bottles, dried muña bundles & spice tins.', swatch: '#233a6b' },
  { id: 'botanical', name: 'Cantuta & Moss Pots', note: 'Trailing clay planters, scarlet mountain bells & pressed botanicals.', swatch: '#b51932', unlock: { kind: 'found', count: 5 } },
  { id: 'celestial', name: 'Star-Chart & Scrolls', note: 'Rare woven star maps, brass astrolabe & electric-gold prism candle.', swatch: '#b026ff', rare: true, unlock: { kind: 'spirit', visits: 1 } },
  { id: 'none', name: 'Clean Cedar Ledge', note: 'Bare hand-planed cedar planks so your trophies take center stage.', swatch: '#7a5233' },
];

export interface NookTrophyDef extends DecorOption {
  /** Short category tag shown on trophy cards. */
  kind: string;
}

export const NOOK_TROPHIES: NookTrophyDef[] = [
  {
    id: 'ridge-cairn',
    name: 'Cook’s Miniature Apacheta',
    kind: 'Keepsake',
    note: 'Stacked basalt river pebbles tied with cochineal yarn from your first morning.',
    swatch: '#5a6275',
  },
  {
    id: 'heirloom-potato',
    name: 'Gilded Heirloom Tuber',
    kind: 'Rare Harvest',
    note: 'A knobby heirloom potato cast in electric gold upon an obsidian plinth.',
    swatch: '#ffdd1a',
    rare: true,
    unlock: { kind: 'heirloom', count: 1 },
  },
  {
    id: 'first-dish',
    name: 'Hammered Copper Cauldron',
    kind: 'Culinary',
    note: 'Miniature burnished copper cooking pot honoring your first signature dishes.',
    swatch: '#c9682e',
    unlock: { kind: 'dishes', count: 2 },
  },
  {
    id: 'critter-dome',
    name: 'Starlight Moth Cloche',
    kind: 'Rare Naturalist',
    note: 'Blown-glass dome cradling a luminous acid-purple & electric-gold highland moth.',
    swatch: '#b026ff',
    rare: true,
    unlock: { kind: 'critters', count: 2 },
  },
  {
    id: 'spirit-mask',
    name: 'Mask of Apu Huch’uy',
    kind: 'Rare Spirit Relic',
    note: 'Carved obsidian mountain mask inlaid with electric gold rays and violet eyes.',
    swatch: '#b026ff',
    rare: true,
    unlock: { kind: 'spirit', visits: 1 },
  },
  {
    id: 'sun-orrery',
    name: 'Intihuatana Star Orrery',
    kind: 'Rare Celestial',
    note: 'Spinning electric-gold armillary rings orbiting a glowing acid-purple star crystal.',
    swatch: '#ffdd1a',
    rare: true,
    unlock: { kind: 'crest' },
  },
  {
    id: 'animal-bell',
    name: 'Herdmaster’s Llama Bell',
    kind: 'Pastoral',
    note: 'Cast highland brass trail bell hung from a carved cedar yoke with crimson tassels.',
    swatch: '#d6a03c',
    unlock: { kind: 'bonds', count: 3 },
  },
  {
    id: 'valley-seal',
    name: 'Wax-Sealed Valley Scroll',
    kind: 'Correspondence',
    note: 'Rolled valley dispatches stamped in cochineal wax beside a brass inkwell.',
    swatch: '#b51932',
    unlock: { kind: 'letters', count: 1 },
  },
  {
    id: 'neighbor-loom',
    name: 'Weaver’s Ceremonial Loom',
    kind: 'Craft',
    note: 'Miniature Andean frame loom strung with cochineal, ochre, and indigo warp yarn.',
    swatch: '#233a6b',
    unlock: { kind: 'favors', count: 1 },
  },
  {
    id: 'golden-batan',
    name: 'Grand Chef’s Batán & Ledger',
    kind: 'Rare Culinary',
    note: 'Carved obsidian grinding stone beside a recipe ledger bound in electric gold & violet silk.',
    swatch: '#ffdd1a',
    rare: true,
    unlock: { kind: 'cookbook', count: 5 },
  },
];

export const nookTrophyById = (id: string) => NOOK_TROPHIES.find((t) => t.id === id);


