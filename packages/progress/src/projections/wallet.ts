import type { Projection } from './projection';

export interface Wallet {
  crystals: number;
  xp: number;
  /** Item ids bought. */
  owned: Record<string, true>;
  /** What is worn in each slot. */
  equipped: Record<string, string>;
  /** «source:ref» of every reward already given: a reward is never given twice. */
  granted: Record<string, true>;
}

export const rewardKey = (source: string, ref: string): string => `${source}:${ref}`;

export const walletProjection: Projection<Wallet> = {
  init: () => ({ crystals: 0, xp: 0, owned: {}, equipped: {}, granted: {} }),
  apply(w, e) {
    switch (e.type) {
      case 'reward.granted': {
        const k = rewardKey(e.payload.source, e.payload.ref);
        if (w.granted[k]) break; // the same reward recorded twice (e.g. on two offline devices) counts once
        w.granted[k] = true;
        w.crystals += e.payload.crystals;
        w.xp += e.payload.xp;
        break;
      }
      case 'shop.bought':
        if (w.owned[e.payload.itemId]) break;
        w.owned[e.payload.itemId] = true;
        w.crystals -= e.payload.price;
        break;
      case 'item.equipped':
        if (e.payload.itemId === null) delete w.equipped[e.payload.slot];
        else if (w.owned[e.payload.itemId]) w.equipped[e.payload.slot] = e.payload.itemId;
        break;
    }
    return w;
  },
};
