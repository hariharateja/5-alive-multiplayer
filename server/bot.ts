import type { InternalPlayer, RoomState } from './gameEngine.ts';
import {
  forfeitTurnLoseLife,
  getNextActivePlayerId,
  getLivesRemaining,
  getPlayableCardIds,
  playCard,
} from './gameEngine.ts';
import { createPlayableDeck, shuffleCards } from '../shared/deck.ts';
import type { BotDifficulty, NumberCard, PlayableCard, WildCard } from '../shared/types.ts';

/**
 * Chooses a legal card for an AI bot, or returns null if the bot must lose a life.
 * Uses the bot's own difficulty unless one is passed in.
 */
export function chooseBotCard(
  room: RoomState,
  botId: string,
  difficulty?: BotDifficulty
): string | null {
  const bot = room.players.find((p) => p.id === botId);
  if (!bot) return null;
  const level = difficulty ?? bot.botDifficulty ?? 'medium';
  if (level === 'easy') return chooseEasyCard(room, bot);
  if (level === 'hard') return chooseHardCard(room, bot);
  return chooseSmartCard(room, botId);
}

/** Easy: any legal card at random. */
function chooseEasyCard(room: RoomState, bot: InternalPlayer): string | null {
  const playableIds = getPlayableCardIds(room, bot.id);
  if (playableIds.length === 0) return null;
  return playableIds[Math.floor(room.rng() * playableIds.length)];
}

/** Rollouts per candidate move for the Hard bot. */
const HARD_ROLLOUTS = 120;
/** Safety cap on moves simulated in one rollout. */
const ROLLOUT_MOVE_CAP = 400;

/**
 * Hard: looks ahead. For each legal card it plays the rest of the round out
 * many times (everyone using a fast greedy rule list) and picks the card whose
 * rounds end best for it: keeping its own lives and costing opponents theirs.
 * Opponents' hands and the draw pile are hidden, so each rollout reshuffles
 * those unseen cards into a plausible deal instead of peeking at them.
 */
function chooseHardCard(room: RoomState, bot: InternalPlayer): string | null {
  const playableIds = getPlayableCardIds(room, bot.id);
  if (playableIds.length === 0) return null;
  if (bot.hand.length === 1) return playableIds[0]; // last card wins the round

  // Cards with the same face lead to the same futures; evaluate each face once.
  const candidates = new Map<string, string>();
  for (const id of playableIds) {
    const card = bot.hand.find((c) => c.id === id)!;
    const face = card.category === 'number' ? `n${card.value}` : card.kind;
    if (!candidates.has(face)) candidates.set(face, id);
  }
  if (candidates.size === 1) return playableIds[0];

  let bestId = playableIds[0];
  let bestScore = -Infinity;
  for (const cardId of candidates.values()) {
    let total = 0;
    for (let i = 0; i < HARD_ROLLOUTS; i++) {
      // Same seed per rollout index for every candidate, so they are compared on equal deals.
      total += rolloutScore(room, bot.id, cardId, i);
    }
    if (total > bestScore) {
      bestScore = total;
      bestId = cardId;
    }
  }
  return bestId;
}

function rolloutScore(room: RoomState, botId: string, cardId: string, seed: number): number {
  const rng = seededRng(seed * 7919 + room.runningTotal * 31 + room.drawPile.length);
  const sim = cloneWithHiddenCardsReshuffled(room, botId, rng);
  const livesBefore = new Map(sim.players.map((p) => [p.id, getLivesRemaining(p)]));

  playCard(sim, botId, cardId);
  for (let moves = 0; moves < ROLLOUT_MOVE_CAP && sim.phase === 'playing'; moves++) {
    const id = sim.currentTurnPlayerId;
    if (!id) break;
    const next = chooseGreedyCard(sim, id);
    if (next) playCard(sim, id, next);
    else forfeitTurnLoseLife(sim, id);
  }

  let score = 0;
  for (const p of sim.players) {
    const lost = livesBefore.get(p.id)! - getLivesRemaining(p);
    if (p.id === botId) {
      score -= lost * 3;
      if (p.eliminated) score -= 20;
    } else {
      score += lost;
    }
  }
  if (sim.phase === 'game_over') score += sim.winnerId === botId ? 30 : -30;
  if (sim.lastRoundWinnerId === botId && sim.phase !== 'playing') score += 2;
  return score;
}

/**
 * Copies the room for simulation. The bot's own hand, the table and the
 * discard pile are known; opponents' hands and the draw pile are shuffled
 * together and redealt with the same sizes.
 */
function cloneWithHiddenCardsReshuffled(
  room: RoomState,
  botId: string,
  rng: () => number
): RoomState {
  const players = room.players.map((p) => ({
    ...p,
    hand: [...p.hand],
    aliveCards: p.aliveCards.map((c) => ({ ...c })),
  }));
  const opponents = players.filter((p) => p.id !== botId && !p.eliminated);
  const unseen = shuffleCards(
    [...opponents.flatMap((p) => p.hand), ...room.drawPile],
    rng
  );
  let idx = 0;
  for (const opp of opponents) {
    const size = opp.hand.length;
    opp.hand = unseen.slice(idx, idx + size);
    idx += size;
  }
  return {
    ...room,
    players,
    drawPile: unseen.slice(idx),
    discardPile: [...room.discardPile],
    logs: [],
    rng,
  };
}

function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Medium: card-counting heuristic
// ---------------------------------------------------------------------------

type Face = string;

function faceOf(card: PlayableCard): Face {
  return card.category === 'number' ? `n${card.value}` : card.kind;
}

/** How many of each face the full playable deck holds. */
const FULL_DECK_COUNTS: ReadonlyMap<Face, number> = (() => {
  const counts = new Map<Face, number>();
  for (const c of createPlayableDeck()) counts.set(faceOf(c), (counts.get(faceOf(c)) ?? 0) + 1);
  return counts;
})();

/**
 * What the bot can't see: every card that is neither in its own hand nor on
 * the discard pile. Those are spread over opponents' hands and the draw pile.
 */
function unseenCounts(room: RoomState, bot: InternalPlayer): Map<Face, number> {
  const counts = new Map(FULL_DECK_COUNTS);
  for (const c of [...bot.hand, ...room.discardPile]) {
    const f = faceOf(c);
    counts.set(f, Math.max(0, (counts.get(f) ?? 0) - 1));
  }
  return counts;
}

/** P(a hand of `handSize` unseen cards holds at least one of `hits` specific cards out of `total`). */
function probHoldsAny(hits: number, total: number, handSize: number): number {
  if (hits <= 0 || handSize <= 0 || total <= 0) return 0;
  let pNone = 1;
  for (let i = 0; i < handSize; i++) {
    const remaining = total - i;
    if (remaining <= 0) break;
    pNone *= Math.max(0, remaining - hits) / remaining;
  }
  return 1 - pNone;
}

const WILD_KINDS = [
  'bomb', 'hand_in_redeal', 'pass_me_by', 'skip', 'reverse',
  'eq_0', 'eq_10', 'eq_21', 'draw_1', 'draw_2',
] as const;

/** Unseen cards a player could legally play when the total is `total`. */
function unseenPlayableAt(unseen: Map<Face, number>, total: number): number {
  let n = 0;
  for (const k of WILD_KINDS) n += unseen.get(k) ?? 0;
  for (let v = 0; v <= 21 - total && v <= 7; v++) n += unseen.get(`n${v}`) ?? 0;
  return n;
}

/** How much an escape card is worth keeping for later (higher = keep it). */
const ESCAPE_VALUE: Record<WildCard['kind'], number> = {
  pass_me_by: 4,
  skip: 4,
  reverse: 4,
  eq_0: 4.5,
  eq_10: 3.5,
  eq_21: 3.5,
  draw_1: 2.5,
  draw_2: 2.5,
  bomb: 3,
  hand_in_redeal: 2,
};

/**
 * Medium: scores every legal card and plays the best. It counts cards it has
 * seen to estimate whether the next player will be stuck, dumps high numbers
 * while they still fit, keeps wilds as escapes for high totals, and targets
 * whoever is closest to going out. `noise` adds a little randomness (used in
 * Hard's rollouts so simulated opponents aren't perfectly predictable).
 */
export interface SmartWeights {
  shed: number;
  numberValue: number;
  zeroKeep: number;
  zeroKeepBomb: number;
  escapeScale: number;
  lowTotalWildPenalty: number;
  pressure: number;
  threat: number;
  lastLife: number;
  eq21: number;
  eq0Penalty: number;
  reverseAgain: number;
  drawPer: number;
  drawThreat: number;
  bomb: number;
  handIn: number;
}

/**
 * Learned by self-play: an evolution strategy nudged these weights and kept
 * changes that won more games against the previous bot across 2-, 4- and
 * 6-player tables (600 iterations x 2,000 games; checked on 3,000 unseen deals).
 */
export const DEFAULT_WEIGHTS: SmartWeights = {
  shed: 1.842,
  numberValue: 0.551,
  zeroKeep: 5.599,
  zeroKeepBomb: 3.154,
  escapeScale: 0.004,
  lowTotalWildPenalty: 1.438,
  pressure: 3.667,
  threat: 0.291,
  lastLife: 13.883,
  eq21: 0.144,
  eq0Penalty: 5.54,
  reverseAgain: 2.829,
  drawPer: 0,
  drawThreat: 12.811,
  bomb: 0,
  handIn: 4.647,
};

export function chooseSmartCard(
  room: RoomState,
  botId: string,
  noise = 0,
  w: SmartWeights = DEFAULT_WEIGHTS
): string | null {
  const playableIds = new Set(getPlayableCardIds(room, botId));
  if (playableIds.size === 0) return null;
  const bot = room.players.find((p) => p.id === botId);
  if (!bot) return null;
  const playable = bot.hand.filter((c) => playableIds.has(c.id));

  // Last card: play it and win the round.
  if (bot.hand.length === 1) return playable[0].id;

  const unseen = unseenCounts(room, bot);
  let unseenTotal = 0;
  for (const n of unseen.values()) unseenTotal += n;
  const opponents = room.players.filter((p) => p.id !== botId && !p.eliminated);
  const activeCount = opponents.length + 1;
  const minOppHand = Math.min(...opponents.map((p) => p.hand.length));
  const avgOppHand = opponents.reduce((s, p) => s + p.hand.length, 0) / Math.max(opponents.length, 1);
  const total = room.runningTotal;
  const playableNumbers = playable.filter((c) => c.category === 'number').length;

  /** Expected reward for leaving `target` to face `newTotal`. */
  const pressure = (targetId: string | null, newTotal: number): number => {
    if (!targetId || targetId === botId) return 0;
    const target = room.players.find((p) => p.id === targetId);
    if (!target) return 0;
    const pStuck = 1 - probHoldsAny(unseenPlayableAt(unseen, newTotal), unseenTotal, target.hand.length);
    // A stuck player loses a life; it hurts more the fewer lives they have,
    // and stopping someone about to go out is extra valuable.
    const threat = target.hand.length <= 2 ? w.threat : 1;
    const lives = getLivesRemaining(target);
    return pStuck * w.pressure * threat * (lives <= 1 ? w.lastLife : 1);
  };

  const nextAfter = (steps: number) => getNextActivePlayerId(room, botId, steps);
  const reverseNext = (): string | null => {
    if (activeCount === 2) return botId;
    room.direction = room.direction === 1 ? -1 : 1;
    const id = getNextActivePlayerId(room, botId, 1);
    room.direction = room.direction === 1 ? -1 : 1;
    return id;
  };

  const score = (card: PlayableCard): number => {
    if (card.category === 'number') {
      const newTotal = total + card.value;
      let s = w.shed + card.value * w.numberValue; // shed a card; big numbers get harder to play later
      if (card.value === 0) {
        // A 0 is a Bomb shield and an escape at 21; keep it if there's anything else.
        const bombOut = (unseen.get('bomb') ?? 0) > 0;
        s -= playable.length > 1 ? (bombOut ? w.zeroKeepBomb : w.zeroKeep) : 0;
      }
      s += pressure(nextAfter(1), newTotal);
      return s;
    }

    // Wild cards: shedding one is good, but it's an escape we lose.
    const needEscape = playableNumbers === 0;
    let s =
      w.shed -
      (needEscape ? 0 : ESCAPE_VALUE[card.kind] * w.escapeScale + (total <= 12 ? w.lowTotalWildPenalty : 0));
    switch (card.kind) {
      case 'eq_21':
        s += pressure(nextAfter(1), 21) * w.eq21;
        break;
      case 'eq_10':
        s += pressure(nextAfter(1), 10);
        break;
      case 'eq_0':
        s -= total >= 15 ? 0 : w.eq0Penalty; // only useful as an escape
        break;
      case 'pass_me_by':
        s += pressure(nextAfter(1), total);
        break;
      case 'skip':
        s += pressure(nextAfter(2), total);
        break;
      case 'reverse': {
        const nextId = reverseNext();
        if (nextId === botId) s += w.reverseAgain; // 2-player: we go again
        else s += pressure(nextId, total);
        break;
      }
      case 'draw_1':
      case 'draw_2': {
        const k = card.kind === 'draw_1' ? 1 : 2;
        s += opponents.length * k * w.drawPer + (minOppHand <= 2 ? w.drawThreat * k : 0);
        break;
      }
      case 'bomb': {
        const zeros = unseen.get('n0') ?? 0;
        for (const opp of opponents) {
          const pNoZero = 1 - probHoldsAny(zeros, unseenTotal, opp.hand.length);
          s += pNoZero * w.bomb * (getLivesRemaining(opp) <= 1 ? 1.4 : 1);
        }
        break;
      }
      case 'hand_in_redeal':
        // Great when we hold far more cards than everyone else, awful otherwise.
        s += (bot.hand.length - 1 - avgOppHand) * w.handIn;
        break;
    }
    return s;
  };

  let bestId = playable[0].id;
  let best = -Infinity;
  for (const card of playable) {
    const s = score(card) + (noise > 0 ? (room.rng() - 0.5) * noise : 0);
    if (s > best) {
      best = s;
      bestId = card.id;
    }
  }
  return bestId;
}

// ---------------------------------------------------------------------------
// Thinking time
// ---------------------------------------------------------------------------

/**
 * How long a bot should "think" before playing, in ms. Randomised so bots feel
 * human: quick when the move is forced, slower with more options or a tense
 * total, Hard bots deliberate longer, and now and then one takes a long pause.
 */
export function botThinkDelayMs(
  room: RoomState,
  botId: string,
  rand: () => number = Math.random
): number {
  const bot = room.players.find((p) => p.id === botId);
  const options = getPlayableCardIds(room, botId).length;
  const level = bot?.botDifficulty ?? 'medium';
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

  if (options === 0) return Math.round(between(900, 1500)); // realising they're stuck
  if (options === 1 || (bot && bot.hand.length === 1)) return Math.round(between(550, 1000));

  const base = level === 'easy' ? between(650, 1300) : level === 'hard' ? between(1100, 2200) : between(850, 1700);
  const choices = Math.min(options - 1, 5) * between(60, 140);
  const tension = room.runningTotal >= 17 ? between(250, 650) : 0;
  const longPause = rand() < 0.1 ? between(700, 1600) : 0;
  return Math.round(Math.min(base + choices + tension + longPause, 4500));
}

/** Fast greedy rule list: the policy Hard uses to play out simulated rounds. */
export function chooseGreedyCard(room: RoomState, botId: string): string | null {
  const playableIds = new Set(getPlayableCardIds(room, botId));
  if (playableIds.size === 0) return null;

  const bot = room.players.find((p) => p.id === botId);
  if (!bot) return null;

  const playableCards = bot.hand.filter((c) => playableIds.has(c.id));
  const numberCards = playableCards.filter(
    (c): c is NumberCard => c.category === 'number'
  );
  const wildCards = playableCards.filter(
    (c): c is WildCard => c.category === 'wild'
  );

  // If bot has only 1 card left, play it immediately to win the round!
  if (bot.hand.length === 1 && playableCards.length === 1) {
    return playableCards[0].id;
  }

  // If running total is high (>= 17), try to play a safe number card or offensive wild (=21, skip, reverse, pass_me_by, =0)
  if (numberCards.length > 0) {
    // Prefer hitting 21 or getting close to 21 to pressure the next player,
    // while saving low cards (0) as Bomb shields if possible.
    const sortedNumbers = [...numberCards].sort((a, b) => {
      // Keep 0 in reserve when another number card is available
      if (a.value === 0 && b.value !== 0) return 1;
      if (b.value === 0 && a.value !== 0) return -1;
      return b.value - a.value;
    });

    const bestNum = sortedNumbers[0];
    // If hitting >= 19 with a number card, that's great pressure
    if (room.runningTotal + bestNum.value >= 19 || wildCards.length === 0) {
      return bestNum.id;
    }

    // Play highest non-zero number if safe, or occasional wild
    if (bestNum.value > 0) {
      return bestNum.id;
    }
  }

  // Pick strategically among wild cards
  const findWild = (kind: WildCard['kind']): PlayableCard | undefined =>
    wildCards.find((w) => w.kind === kind);

  // If total is already high (>= 18), Pass Me By, Skip, Reverse, or =21 keeps pressure on!
  if (room.runningTotal >= 18) {
    const pressureWild =
      findWild('eq_21') ??
      findWild('skip') ??
      findWild('reverse') ??
      findWild('pass_me_by');
    if (pressureWild) return pressureWild.id;
  }

  // Drop Bomb or +2/+1 if opponents have low hand counts or randomly
  const aggressiveWild =
    findWild('bomb') ??
    findWild('draw_2') ??
    findWild('draw_1') ??
    findWild('eq_21') ??
    findWild('skip') ??
    findWild('reverse') ??
    findWild('eq_10') ??
    findWild('pass_me_by') ??
    findWild('eq_0') ??
    findWild('hand_in_redeal');

  if (aggressiveWild) return aggressiveWild.id;

  return playableCards[0].id;
}
