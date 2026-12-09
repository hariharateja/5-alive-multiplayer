import { describe, expect, it } from 'vitest';
import {
  addBotToRoom,
  createRoom,
  forfeitTurnLoseLife,
  playCard,
  setBotDifficulty,
  startGame,
  startNextRound,
  toClientGameState,
  type RoomState,
} from './gameEngine.ts';
import { botThinkDelayMs, chooseBotCard, chooseGreedyCard } from './bot.ts';
import type { BotDifficulty, NumberCard, WildCard } from '../shared/types.ts';

function numCard(id: string, value: NumberCard['value']): NumberCard {
  return { id, category: 'number', value, color: 'red', label: String(value) };
}

function wildCard(id: string, kind: WildCard['kind']): WildCard {
  return { id, category: 'wild', kind, color: 'purple', label: kind, shortLabel: kind, description: '' };
}

/** Small seeded RNG so simulations are repeatable. */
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

function twoPlayerRoom(): RoomState {
  const room = createRoom('BOTS1', 'Host', 'p1', 't1');
  addBotToRoom(room, 'p1', 'hard');
  startGame(room, 'p1');
  return room;
}

/** Plays a full game where seat i uses levels[i]; returns the winner's seat index. */
function simulateGame(levels: BotDifficulty[], seed: number): number {
  const room = createRoom('SIM01', 'Seat0', 'p0', 't0', seededRng(seed));
  for (let i = 1; i < levels.length; i++) addBotToRoom(room, 'p0', levels[i]);
  const levelOf = new Map(room.players.map((p, i) => [p.id, levels[i]]));
  startGame(room, 'p0');

  for (let guard = 0; guard < 20000; guard++) {
    if (room.phase === 'game_over') break;
    if (room.phase === 'round_over') {
      startNextRound(room, 'p0');
      continue;
    }
    const id = room.currentTurnPlayerId!;
    const cardId = chooseBotCard(room, id, levelOf.get(id));
    if (cardId) playCard(room, id, cardId);
    else forfeitTurnLoseLife(room, id);
  }
  expect(room.phase).toBe('game_over');
  return room.players.findIndex((p) => p.id === room.winnerId);
}

/** Win rate of `level` against `opponent` in 2-player games, alternating seats. */
function winRate(level: BotDifficulty, opponent: BotDifficulty, games: number): number {
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const first = g % 2 === 0;
    const winner = simulateGame(first ? [level, opponent] : [opponent, level], 1000 + g);
    if ((winner === 0) === first) wins++;
  }
  return wins / games;
}

describe('Bot difficulty', () => {
  it('stores difficulty on bots and exposes it to clients', () => {
    const room = createRoom('LOBBY', 'Host', 'p1', 't1');
    addBotToRoom(room, 'p1', 'easy');
    addBotToRoom(room, 'p1');
    const state = toClientGameState(room, 'p1');
    expect(state.players.map((p) => p.botDifficulty)).toEqual([undefined, 'easy', 'medium']);
  });

  it('lets only the host change difficulty, and only in the lobby', () => {
    const room = createRoom('LOBBY', 'Host', 'p1', 't1');
    const res = addBotToRoom(room, 'p1', 'easy');
    if (!res.ok) throw new Error(res.error);
    const botId = res.bot.id;

    expect(setBotDifficulty(room, botId, botId, 'hard').ok).toBe(false);
    expect(setBotDifficulty(room, 'p1', 'p1', 'hard').ok).toBe(false);
    expect(setBotDifficulty(room, 'p1', botId, 'hard').ok).toBe(true);
    expect(res.bot.botDifficulty).toBe('hard');

    startGame(room, 'p1');
    expect(setBotDifficulty(room, 'p1', botId, 'easy').ok).toBe(false);
  });

  it('returns null at every level when the bot has no legal card', () => {
    const room = twoPlayerRoom();
    const bot = room.players[1];
    room.currentTurnPlayerId = bot.id;
    room.runningTotal = 20;
    bot.hand = [numCard('n5', 5), numCard('n3', 3)];
    for (const level of ['easy', 'medium', 'hard'] as const) {
      expect(chooseBotCard(room, bot.id, level)).toBeNull();
    }
  });

  it('easy only ever picks legal cards', () => {
    const room = twoPlayerRoom();
    const bot = room.players[1];
    room.runningTotal = 18;
    bot.hand = [numCard('n7', 7), numCard('n2', 2), wildCard('w1', 'skip'), numCard('n6', 6)];
    for (let i = 0; i < 50; i++) {
      expect(['n2', 'w1']).toContain(chooseBotCard(room, bot.id, 'easy'));
    }
  });

  it('hard only picks legal cards and never peeks at the deck order', () => {
    const room = twoPlayerRoom();
    const bot = room.players[1];
    room.currentTurnPlayerId = bot.id;
    room.runningTotal = 17;
    bot.hand = [numCard('n7', 7), numCard('n3', 3), wildCard('w1', 'eq_21'), numCard('n6', 6)];
    const handBefore = room.players[0].hand.map((c) => c.id);
    const drawBefore = room.drawPile.map((c) => c.id);
    expect(['n3', 'w1']).toContain(chooseBotCard(room, bot.id, 'hard'));
    // Simulation must not change the real game.
    expect(room.players[0].hand.map((c) => c.id)).toEqual(handBefore);
    expect(room.drawPile.map((c) => c.id)).toEqual(drawBefore);
    expect(room.runningTotal).toBe(17);
    expect(room.currentTurnPlayerId).toBe(bot.id);
  });

  it('medium beats easy and hard beats both over many games', () => {
    expect(winRate('medium', 'easy', 200)).toBeGreaterThan(0.7);
    expect(winRate('hard', 'medium', 120)).toBeGreaterThan(0.55);
  }, 60000);
});

describe('Bot thinking time', () => {
  it('varies, stays within bounds, and is quick when the move is forced', () => {
    const room = twoPlayerRoom();
    const bot = room.players[1];
    room.currentTurnPlayerId = bot.id;
    room.runningTotal = 5;
    bot.hand = [numCard('a', 1), numCard('b', 2), numCard('c', 3), wildCard('w', 'skip')];
    const delays = Array.from({ length: 200 }, () => botThinkDelayMs(room, bot.id));
    expect(Math.min(...delays)).toBeGreaterThanOrEqual(500);
    expect(Math.max(...delays)).toBeLessThanOrEqual(4500);
    expect(new Set(delays).size).toBeGreaterThan(50);

    bot.hand = [numCard('a', 1)];
    for (let i = 0; i < 50; i++) expect(botThinkDelayMs(room, bot.id)).toBeLessThanOrEqual(1000);
  });
});

describe('Learned Medium bot', () => {
  it('beats the old greedy rules at a 6-player table', () => {
    let wins = 0;
    const games = 600;
    for (let g = 0; g < games; g++) {
      const room = createRoom('SIX01', 'Seat0', 'p0', 't0', seededRng(7000 + g));
      for (let i = 1; i < 6; i++) addBotToRoom(room, 'p0', 'medium');
      const smartSeat = room.players[g % 6].id;
      startGame(room, 'p0');
      for (let guard = 0; guard < 20000 && room.phase !== 'game_over'; guard++) {
        if (room.phase === 'round_over') {
          startNextRound(room, 'p0');
          continue;
        }
        const id = room.currentTurnPlayerId!;
        const cardId = id === smartSeat ? chooseBotCard(room, id, 'medium') : chooseGreedyCard(room, id);
        if (cardId) playCard(room, id, cardId);
        else forfeitTurnLoseLife(room, id);
      }
      if (room.winnerId === smartSeat) wins++;
    }
    expect(wins / games).toBeGreaterThan(0.2); // fair share is 1/6 ≈ 0.167
  }, 60000);
});
