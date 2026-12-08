import type { InternalPlayer, RoomState } from './gameEngine.ts';
import {
  forfeitTurnLoseLife,
  getLivesRemaining,
  getPlayableCardIds,
  playCard,
} from './gameEngine.ts';
import { shuffleCards } from '../shared/deck.ts';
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
  return chooseMediumCard(room, botId);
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
 * many times (everyone using the Medium strategy) and picks the card whose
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
    const next = chooseMediumCard(sim, id);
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

/** Medium: the original greedy rule list. */
function chooseMediumCard(room: RoomState, botId: string): string | null {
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
