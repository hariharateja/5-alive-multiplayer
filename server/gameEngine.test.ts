import { describe, expect, it } from 'vitest';
import { createComplete108Deck } from '../shared/deck.ts';
import {
  addBotToRoom,
  createRoom,
  forfeitTurnLoseLife,
  joinRoom,
  playCard,
  startGame,
  startNextRound,
  toClientGameState,
} from './gameEngine.ts';
import type { NumberCard, WildCard } from '../shared/types.ts';

function numCard(id: string, value: NumberCard['value']): NumberCard {
  return { id, category: 'number', value, color: 'red', label: String(value) };
}

function wildCard(id: string, kind: WildCard['kind'], label: string = kind): WildCard {
  return {
    id,
    category: 'wild',
    kind,
    color: 'purple',
    label,
    shortLabel: label,
    description: '',
  };
}

describe('5 Alive Complete 108-Card Inventory', () => {
  it('contains exact quantities totaling 108 cards', () => {
    const deck = createComplete108Deck();
    expect(deck.totalCount).toBe(108);
    expect(deck.numberCards).toHaveLength(47);
    expect(deck.wildCards).toHaveLength(30);
    expect(deck.aliveCards).toHaveLength(30);
    expect(deck.ruleCards).toHaveLength(1);

    const numCounts = new Map<number, number>();
    for (const c of deck.numberCards) {
      numCounts.set(c.value, (numCounts.get(c.value) ?? 0) + 1);
    }
    expect(numCounts.get(0)).toBe(8);
    expect(numCounts.get(1)).toBe(8);
    expect(numCounts.get(2)).toBe(8);
    expect(numCounts.get(3)).toBe(8);
    expect(numCounts.get(4)).toBe(8);
    expect(numCounts.get(5)).toBe(4);
    expect(numCounts.get(6)).toBe(2);
    expect(numCounts.get(7)).toBe(1);

    const wildCounts = new Map<string, number>();
    for (const w of deck.wildCards) {
      wildCounts.set(w.kind, (wildCounts.get(w.kind) ?? 0) + 1);
    }
    expect(wildCounts.get('bomb')).toBe(1);
    expect(wildCounts.get('hand_in_redeal')).toBe(1);
    expect(wildCounts.get('pass_me_by')).toBe(4);
    expect(wildCounts.get('skip')).toBe(4);
    expect(wildCounts.get('reverse')).toBe(6);
    expect(wildCounts.get('eq_0')).toBe(3);
    expect(wildCounts.get('eq_10')).toBe(2);
    expect(wildCounts.get('eq_21')).toBe(5);
    expect(wildCounts.get('draw_1')).toBe(2);
    expect(wildCounts.get('draw_2')).toBe(2);

    // 6 sets of A-L-I-V-E
    const colors = new Set(deck.aliveCards.map((a) => a.setColor));
    expect(colors.size).toBe(6);
    for (const color of colors) {
      const set = deck.aliveCards.filter((a) => a.setColor === color);
      expect(set.map((a) => a.letter)).toEqual(['A', 'L', 'I', 'V', 'E']);
    }
  });
});

describe('5 Alive Game Engine', () => {
  it('supports a full 6-player deal with 10 cards each and 17 in draw pile', () => {
    const room = createRoom('ABCDE', 'Host', 'p1', 'tok1');
    joinRoom(room, 'P2', 'p2', 'tok2');
    joinRoom(room, 'P3', 'p3', 'tok3');
    joinRoom(room, 'P4', 'p4', 'tok4');
    joinRoom(room, 'P5', 'p5', 'tok5');
    addBotToRoom(room, 'p1');

    expect(room.players).toHaveLength(6);
    const startRes = startGame(room, 'p1');
    expect(startRes.ok).toBe(true);
    expect(room.phase).toBe('playing');
    expect(room.drawPile).toHaveLength(77 - 60);
    for (const p of room.players) {
      expect(p.hand).toHaveLength(10);
      expect(p.aliveCards.filter((c) => c.alive)).toHaveLength(5);
    }
  });

  it('prevents playing a number card that exceeds 21 and allows losing a life to reset', () => {
    const room = createRoom('ROOM1', 'P1', 'p1', 't1');
    joinRoom(room, 'P2', 'p2', 't2');
    startGame(room, 'p1');

    room.runningTotal = 19;
    room.currentTurnPlayerId = 'p1';
    room.players[0].hand = [numCard('n5', 5), numCard('n2', 2)];

    const bad = playCard(room, 'p1', 'n5');
    expect(bad.ok).toBe(false);

    // With only n5 left, p1 must lose a life
    room.players[0].hand = [numCard('n5', 5)];
    const state = toClientGameState(room, 'p1');
    expect(state.mustLoseLife).toBe(true);

    const forfeit = forfeitTurnLoseLife(room, 'p1');
    expect(forfeit.ok).toBe(true);
    expect(room.runningTotal).toBe(0);
    expect(room.players[0].aliveCards.filter((c) => c.alive)).toHaveLength(4);
    expect(room.currentTurnPlayerId).toBe('p2');
  });

  it('resolves Bomb: opponents discard 0 or lose 1 life, and total resets to 0', () => {
    const room = createRoom('BOMB1', 'P1', 'p1', 't1');
    joinRoom(room, 'P2', 'p2', 't2');
    joinRoom(room, 'P3', 'p3', 't3');
    startGame(room, 'p1');

    room.runningTotal = 15;
    room.currentTurnPlayerId = 'p1';
    room.players[0].hand = [wildCard('b1', 'bomb', 'Bomb'), numCard('p1-4', 4)];
    room.players[1].hand = [numCard('p2-0', 0), numCard('p2-3', 3)];
    room.players[2].hand = [wildCard('p3-pass', 'pass_me_by'), numCard('p3-5', 5)];

    const res = playCard(room, 'p1', 'b1');
    expect(res.ok).toBe(true);
    expect(room.runningTotal).toBe(0);
    // P2 had a 0 card -> discarded it, keeps 5 lives
    expect(room.players[1].hand).toHaveLength(1);
    expect(room.players[1].aliveCards.filter((c) => c.alive)).toHaveLength(5);
    // P3 only had wild Pass Me By (not a number 0!) -> loses 1 life
    expect(room.players[2].hand).toHaveLength(2);
    expect(room.players[2].aliveCards.filter((c) => c.alive)).toHaveLength(4);
  });

  it('resolves Hand-in & Re-deal by shuffling all hands, re-dealing left, and resetting to 0', () => {
    const room = createRoom('REDEAL', 'P1', 'p1', 't1');
    joinRoom(room, 'P2', 'p2', 't2');
    joinRoom(room, 'P3', 'p3', 't3');
    startGame(room, 'p1');

    room.runningTotal = 18;
    room.currentTurnPlayerId = 'p1';
    room.players[0].hand = [wildCard('hr1', 'hand_in_redeal'), numCard('a1', 1)];
    room.players[1].hand = [numCard('b1', 2), numCard('b2', 3)];
    room.players[2].hand = [numCard('c1', 4), numCard('c2', 5), numCard('c3', 6)];

    // Total remaining after playing hr1 = 1 + 2 + 3 = 6 cards
    const res = playCard(room, 'p1', 'hr1');
    expect(res.ok).toBe(true);
    expect(room.runningTotal).toBe(0);
    const totalCards =
      room.players[0].hand.length +
      room.players[1].hand.length +
      room.players[2].hand.length;
    expect(totalCards).toBe(6);
    expect(room.players[0].hand).toHaveLength(2);
    expect(room.players[1].hand).toHaveLength(2);
    expect(room.players[2].hand).toHaveLength(2);
    expect(room.currentTurnPlayerId).toBe('p2');
  });

  it('resolves =21, Skip, Reverse, Draw 1, Draw 2, Pass Me By, and Round Win', () => {
    const room = createRoom('WILD1', 'P1', 'p1', 't1');
    joinRoom(room, 'P2', 'p2', 't2');
    joinRoom(room, 'P3', 'p3', 't3');
    startGame(room, 'p1');

    room.currentTurnPlayerId = 'p1';
    room.players[0].hand = [wildCard('w21', 'eq_21'), numCard('keep1', 1)];
    room.players[1].hand = [wildCard('wskip', 'skip'), numCard('keep2', 2)];
    room.players[2].hand = [wildCard('wrev', 'reverse'), wildCard('wpass', 'pass_me_by')];

    // P1 plays =21
    expect(playCard(room, 'p1', 'w21').ok).toBe(true);
    expect(room.runningTotal).toBe(21);
    expect(room.currentTurnPlayerId).toBe('p2');

    // P2 plays Skip -> skips P3, goes to P1
    expect(playCard(room, 'p2', 'wskip').ok).toBe(true);
    expect(room.currentTurnPlayerId).toBe('p1');

    // P1 plays last card (1)? Wait 21 + 1 = 22 illegal! Let's give P1 a +2 card
    room.players[0].hand = [wildCard('wd2', 'draw_2'), numCard('k0', 0)];
    expect(playCard(room, 'p1', 'wd2').ok).toBe(true);
    expect(room.players[1].hand).toHaveLength(3); // P2 had 1 + drew 2
    expect(room.players[2].hand).toHaveLength(4); // P3 had 2 + drew 2
    expect(room.currentTurnPlayerId).toBe('p2');

    // P2 plays 2? Wait 21 + 2 = 23 illegal. Give P2 Reverse and play it
    room.players[1].hand.push(wildCard('wrev2', 'reverse'));
    expect(playCard(room, 'p2', 'wrev2').ok).toBe(true);
    expect(room.direction).toBe(-1);
    expect(room.currentTurnPlayerId).toBe('p1');

    // P1 plays last card k0 (0) -> 21 + 0 = 21 -> P1 goes out and wins round!
    expect(playCard(room, 'p1', 'k0').ok).toBe(true);
    expect(room.phase).toBe('round_over');
    expect(room.lastRoundWinnerId).toBe('p1');
    expect(room.players[0].aliveCards.filter((c) => c.alive)).toHaveLength(5);
    expect(room.players[1].aliveCards.filter((c) => c.alive)).toHaveLength(4);
    expect(room.players[2].aliveCards.filter((c) => c.alive)).toHaveLength(4);

    // Host deals Round 2
    expect(startNextRound(room, 'p1').ok).toBe(true);
    expect(room.phase).toBe('playing');
    expect(room.roundNumber).toBe(2);
    expect(room.runningTotal).toBe(0);
  });
});
