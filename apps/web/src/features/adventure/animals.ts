import type { Stats } from '@sevenchess/progress';
import { localDay } from '@sevenchess/progress';

/**
 * The two animals of SevenChess. The animal is the whole look of the app: the wolf — a calm night blue,
 * the leopard — warm savanna sand. Each brings its photo for the banner, the coach's portrait and his name.
 * The photos live in assets/kids (copied to public/kids by scripts/prepare-assets.mjs).
 */
export type Animal = 'wolf' | 'leo';
export const ANIMALS: readonly Animal[] = ['leo', 'wolf'];

export interface AnimalLook {
  /** The wide photo of the banner on «Граю». */
  hero: string;
  /** The round portrait of the coach and of the child in the header. */
  face: string;
  /** The coach's name, as the child calls him. */
  coach: string;
}

export const LOOK: Record<Animal, AnimalLook> = {
  leo: { hero: 'kids/leo-hero.webp', face: 'kids/cub-av.webp', coach: 'Леопардик Лео' },
  wolf: { hero: 'kids/wolf-hero.webp', face: 'kids/wolf-face-av.webp', coach: 'Вовчик Вітер' },
};

/**
 * The photo cards to collect. A card opens when enough lines are passed (the same count as on the profile);
 * a locked card shows only its riddle. Every fact is true — a child may repeat it at school.
 */
export interface PhotoCard {
  id: string;
  photo: string;
  name: string;
  fact: string;
  /** A riddle on the locked card: who is waiting there. */
  riddle: string;
  /** Lines passed to open it. */
  need: number;
}

export const CARDS: readonly PhotoCard[] = [
  {
    id: 'cub',
    photo: 'kids/cub-card.webp',
    name: 'Леопардик',
    fact: 'Леопардята народжуються сліпими й розплющують очі приблизно через тиждень.',
    riddle: 'Хтось маленький і плямистий ховається в траві…',
    need: 1,
  },
  {
    id: 'wolf-face',
    photo: 'kids/wolf-face-card.webp',
    name: 'Сірий вовк',
    fact: 'Вовки живуть родинами — зграями — і разом доглядають вовченят.',
    riddle: 'Хтось сірий уважно дивиться на тебе з лісу…',
    need: 3,
  },
  {
    id: 'leo-tree',
    photo: 'kids/leo-hero.webp',
    name: 'Леопард на акації',
    fact: 'Леопард чудово лазить по деревах і навіть затягує туди свою здобич.',
    riddle: 'Хтось чекає на тебе на гілці в савані…',
    need: 6,
  },
  {
    id: 'wolf-snow',
    photo: 'kids/wolf-hero.webp',
    name: 'Вовк у зимовому лісі',
    fact: 'Густе зимове хутро гріє вовка навіть у сильний мороз.',
    riddle: 'Хтось іде засніженим лісом при місяці…',
    need: 10,
  },
];

/** Lines passed at least once — what opens the cards. */
export const linesPassed = (stats: Stats | undefined): number =>
  stats ? Object.keys(stats.lines).length : 0;

/** The first card still locked, or null when the whole collection is open. */
export const nextCard = (passed: number): PhotoCard | null => CARDS.find((c) => c.need > passed) ?? null;

/** Today's goal: lines trained today (a line twice counts once). */
export const GOAL = 3;
export function linesToday(stats: Stats | undefined, now = Date.now()): number {
  if (!stats) return 0;
  const today = localDay(now);
  return Object.values(stats.lines).filter((r) => localDay(r.last) === today).length;
}

/** «Лізи», «Олі» — for «шахові пригоди Лізи». Names of other shapes are left as they are. */
export function genitive(name: string): string | null {
  const n = name.trim();
  if (/[^аеєиіїоуюя]а$/i.test(n)) return `${n.slice(0, -1)}и`;
  if (/я$/i.test(n)) return `${n.slice(0, -1)}і`;
  return null;
}

/** «Лізо», «Олю» — calling the child by name; other names stay as they are. */
export function vocative(name: string): string {
  const n = name.trim();
  if (/[^аеєиіїоуюя]а$/i.test(n)) return `${n.slice(0, -1)}о`;
  if (/[^аеєиіїоуюя]я$/i.test(n)) return `${n.slice(0, -1)}ю`;
  return n;
}
