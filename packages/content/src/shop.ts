/**
 * The crystal shop: things a learner buys with crystals from the path and wears in their profile card.
 * Data only; buying and wearing are progress events (`shop.bought`, `item.equipped`). An item id never changes
 * (it is stored in the event log); a price may (an item already bought stays bought).
 */
export type ShopSlot = 'avatar' | 'frame' | 'title';

export interface ShopItem {
  id: string;
  slot: ShopSlot;
  name: string;
  /** Crystals; 0 = free (taken without buying). */
  price: number;
  /** avatar: an emoji; frame: a CSS colour or gradient for the ring; title: the text under the name. */
  art: string;
}

export const SHOP_SLOTS: readonly ShopSlot[] = ['avatar', 'frame', 'title'];

export const SHOP: readonly ShopItem[] = [
  { id: 'av-leo', slot: 'avatar', name: 'Леопардик Лео', price: 0, art: '🐆' },
  { id: 'av-wolf', slot: 'avatar', name: 'Вовчик Вітер', price: 0, art: '🐺' },
  { id: 'av-fox', slot: 'avatar', name: 'Лисичка', price: 20, art: '🦊' },
  { id: 'av-owl', slot: 'avatar', name: 'Мудра сова', price: 30, art: '🦉' },
  { id: 'av-panda', slot: 'avatar', name: 'Панда', price: 30, art: '🐼' },
  { id: 'av-tiger', slot: 'avatar', name: 'Тигреня', price: 40, art: '🐯' },
  { id: 'av-unicorn', slot: 'avatar', name: 'Єдиноріг', price: 60, art: '🦄' },
  { id: 'av-dragon', slot: 'avatar', name: 'Дракончик', price: 80, art: '🐉' },
  {
    id: 'fr-silver',
    slot: 'frame',
    name: 'Срібна рамка',
    price: 15,
    art: 'linear-gradient(135deg,#e8edf2,#9aa7b4)',
  },
  {
    id: 'fr-gold',
    slot: 'frame',
    name: 'Золота рамка',
    price: 35,
    art: 'linear-gradient(135deg,#f6bd57,#d9822b)',
  },
  {
    id: 'fr-emerald',
    slot: 'frame',
    name: 'Смарагдова рамка',
    price: 35,
    art: 'linear-gradient(135deg,#5fd3a0,#1f6f54)',
  },
  {
    id: 'fr-rainbow',
    slot: 'frame',
    name: 'Веселкова рамка',
    price: 70,
    art: 'conic-gradient(#ff6b6b,#ffd93d,#6bcb77,#4d96ff,#c77dff,#ff6b6b)',
  },
  { id: 'ti-pawn', slot: 'title', name: 'Звання «Сміливий пішак»', price: 10, art: 'Сміливий пішак' },
  { id: 'ti-knight', slot: 'title', name: 'Звання «Вправний кінь»', price: 25, art: 'Вправний кінь' },
  { id: 'ti-rook', slot: 'title', name: 'Звання «Міцна тура»', price: 40, art: 'Міцна тура' },
  { id: 'ti-queen', slot: 'title', name: 'Звання «Шахова королева»', price: 75, art: 'Шахова королева' },
];

/** Worn when nothing is chosen in a slot (avatar only; frame and title stay empty). */
export const DEFAULT_LOOK: Readonly<Partial<Record<ShopSlot, string>>> = { avatar: 'av-leo' };

const byId = new Map(SHOP.map((i) => [i.id, i]));
export const shopItem = (id: string): ShopItem | undefined => byId.get(id);

/** What a learner wears: equipped items (only known ones of the right slot), else the defaults. */
export function look(equipped: Readonly<Record<string, string>>): Partial<Record<ShopSlot, ShopItem>> {
  const out: Partial<Record<ShopSlot, ShopItem>> = {};
  for (const slot of SHOP_SLOTS) {
    const id = equipped[slot] ?? DEFAULT_LOOK[slot];
    const item = id ? byId.get(id) : undefined;
    if (item && item.slot === slot) out[slot] = item;
  }
  return out;
}
