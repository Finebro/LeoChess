import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, look, SHOP, SHOP_SLOTS, shopItem } from './shop';

describe('shop catalog', () => {
  it('has unique ids, known slots, sane prices and free defaults', () => {
    expect(new Set(SHOP.map((i) => i.id)).size).toBe(SHOP.length);
    for (const i of SHOP) {
      expect(SHOP_SLOTS).toContain(i.slot);
      expect(Number.isInteger(i.price) && i.price >= 0).toBe(true);
      expect(i.name && i.art).toBeTruthy();
    }
    for (const [slot, id] of Object.entries(DEFAULT_LOOK)) {
      expect(shopItem(id)).toMatchObject({ slot, price: 0 });
    }
  });

  it('look() falls back to defaults and ignores unknown or misplaced ids', () => {
    expect(look({})).toEqual({ avatar: shopItem('av-leo') });
    expect(look({ avatar: 'av-fox', frame: 'fr-gold', title: 'gone' })).toEqual({
      avatar: shopItem('av-fox'),
      frame: shopItem('fr-gold'),
    });
    expect(look({ frame: 'av-fox' }).frame).toBeUndefined();
  });
});
