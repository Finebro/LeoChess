/**
 * Glicko-2 (Mark Glickman, «Example of the Glicko-2 system», 2013). Ratings are on the familiar Elo-like scale;
 * the algorithm works internally on the Glicko-2 scale (÷173.7178).
 */
export interface Rating {
  rating: number;
  rd: number;
  vol: number;
}

export interface GameResult {
  opponent: Pick<Rating, 'rating' | 'rd'>;
  /** 1 win, 0.5 draw, 0 loss. */
  score: number;
}

export const DEFAULT_RATING: Rating = { rating: 1500, rd: 350, vol: 0.06 };
const SCALE = 173.7178;
const TAU = 0.5;
const EPS = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const E = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

/** The player's new rating after one rating period with these games (none: the RD just grows). */
export function updateRating(p: Rating, games: readonly GameResult[], tau = TAU): Rating {
  const mu = (p.rating - 1500) / SCALE;
  const phi = p.rd / SCALE;
  if (!games.length) {
    const phiStar = Math.sqrt(phi * phi + p.vol * p.vol);
    return { ...p, rd: Math.min(350, phiStar * SCALE) };
  }
  let vInv = 0;
  let deltaSum = 0;
  for (const r of games) {
    const muJ = (r.opponent.rating - 1500) / SCALE;
    const phiJ = r.opponent.rd / SCALE;
    const e = E(mu, muJ, phiJ);
    vInv += g(phiJ) ** 2 * e * (1 - e);
    deltaSum += g(phiJ) * (r.score - e);
  }
  const v = 1 / vInv;
  const delta = v * deltaSum;

  // New volatility: solve f(x) = 0 by the Illinois algorithm (step 5 of the paper).
  const a = Math.log(p.vol * p.vol);
  const f = (x: number) => {
    const ex = Math.exp(x);
    return (
      (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (tau * tau)
    );
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * tau) < 0) k++;
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > EPS) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const vol = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * deltaSum;
  return { rating: muNew * SCALE + 1500, rd: phiNew * SCALE, vol };
}

/** Expected score against an opponent (0–1). */
export function expectedScore(p: Pick<Rating, 'rating' | 'rd'>, o: Pick<Rating, 'rating' | 'rd'>): number {
  return E((p.rating - 1500) / SCALE, (o.rating - 1500) / SCALE, Math.sqrt(p.rd ** 2 + o.rd ** 2) / SCALE);
}

/** Few games yet: the number is still a guess (Lichess shows «?» above RD 110). */
export const isProvisional = (p: Rating): boolean => p.rd > 110;
