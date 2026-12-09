import {
  SEAT_COLORS,
  createAliveSet,
  createPlayableDeck,
  shuffleCards,
} from '../shared/deck.ts';
import type {
  AliveCard,
  ClientGameState,
  GameLogEntry,
  GamePhase,
  PlayableCard,
  PublicPlayer,
  SeatColor,
  TurnDirection,
  BotDifficulty,
} from '../shared/types.ts';

export interface InternalPlayer {
  id: string;
  sessionToken: string;
  name: string;
  seatIndex: number;
  seatColor: SeatColor;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  connected: boolean;
  eliminated: boolean;
  hand: PlayableCard[];
  aliveCards: AliveCard[];
}

export interface RoomState {
  roomCode: string;
  phase: GamePhase;
  roundNumber: number;
  runningTotal: number;
  direction: TurnDirection;
  currentTurnPlayerId: string | null;
  roundStarterPlayerId: string | null;
  winnerId: string | null;
  lastRoundWinnerId: string | null;
  lastActionSummary: string;
  drawPile: PlayableCard[];
  discardPile: PlayableCard[];
  players: InternalPlayer[];
  logs: GameLogEntry[];
  rng: () => number;
}

const MAX_PLAYERS = 6;
const MIN_PLAYERS = 2;
const INITIAL_HAND_SIZE = 7;
const MAX_LOGS = 60;

let logCounter = 1;

function createLog(
  type: GameLogEntry['type'],
  message: string,
  extra?: Partial<GameLogEntry>
): GameLogEntry {
  return {
    id: `log-${Date.now()}-${logCounter++}`,
    timestamp: Date.now(),
    type,
    message,
    ...extra,
  };
}

function appendLog(room: RoomState, entry: GameLogEntry): void {
  room.logs.push(entry);
  if (room.logs.length > MAX_LOGS) {
    room.logs = room.logs.slice(room.logs.length - MAX_LOGS);
  }
}

export function createRoom(
  roomCode: string,
  hostName: string,
  hostId: string,
  sessionToken: string,
  rng: () => number = Math.random
): RoomState {
  const hostColor = SEAT_COLORS[0];
  const host: InternalPlayer = {
    id: hostId,
    sessionToken,
    name: hostName.trim() || 'Player 1',
    seatIndex: 0,
    seatColor: hostColor,
    isHost: true,
    isBot: false,
    connected: true,
    eliminated: false,
    hand: [],
    aliveCards: createAliveSet(hostColor),
  };

  const room: RoomState = {
    roomCode,
    phase: 'lobby',
    roundNumber: 0,
    runningTotal: 0,
    direction: 1,
    currentTurnPlayerId: null,
    roundStarterPlayerId: null,
    winnerId: null,
    lastRoundWinnerId: null,
    lastActionSummary: `${host.name} created room ${roomCode}.`,
    drawPile: [],
    discardPile: [],
    players: [host],
    logs: [],
    rng,
  };

  appendLog(room, createLog('system', room.lastActionSummary, { actorId: host.id, actorColor: host.seatColor }));
  return room;
}

export function getAvailableColor(room: RoomState): SeatColor | null {
  const used = new Set(room.players.map((p) => p.seatColor));
  return SEAT_COLORS.find((c) => !used.has(c)) ?? null;
}

export function joinRoom(
  room: RoomState,
  playerName: string,
  playerId: string,
  sessionToken: string
): { ok: true; player: InternalPlayer } | { ok: false; error: string } {
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'Game has already started.' };
  }
  if (room.players.length >= MAX_PLAYERS) {
    return { ok: false, error: 'Room is full (max 6 players).' };
  }

  const color = getAvailableColor(room);
  if (!color) {
    return { ok: false, error: 'No available seat colors.' };
  }

  const seatIndex = room.players.length;
  const cleanName = playerName.trim() || `Player ${seatIndex + 1}`;
  const player: InternalPlayer = {
    id: playerId,
    sessionToken,
    name: cleanName,
    seatIndex,
    seatColor: color,
    isHost: false,
    isBot: false,
    connected: true,
    eliminated: false,
    hand: [],
    aliveCards: createAliveSet(color),
  };

  room.players.push(player);
  room.lastActionSummary = `${player.name} joined the table.`;
  appendLog(room, createLog('system', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor }));
  return { ok: true, player };
}

export const BOT_DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard'];

export function isBotDifficulty(value: unknown): value is BotDifficulty {
  return typeof value === 'string' && (BOT_DIFFICULTIES as readonly string[]).includes(value);
}

export function addBotToRoom(
  room: RoomState,
  requestedById: string,
  difficulty: BotDifficulty = 'medium'
): { ok: true; bot: InternalPlayer } | { ok: false; error: string } {
  const requester = room.players.find((p) => p.id === requestedById);
  if (!requester?.isHost) {
    return { ok: false, error: 'Only the host can add AI bots.' };
  }
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'Cannot add bots after game starts.' };
  }
  if (room.players.length >= MAX_PLAYERS) {
    return { ok: false, error: 'Room is already full (6 players).' };
  }

  const color = getAvailableColor(room);
  if (!color) {
    return { ok: false, error: 'No available seat colors.' };
  }

  const botNumber = room.players.filter((p) => p.isBot).length + 1;
  const botNames = ['Nova Bot', 'Blitz Bot', 'Ace Bot', 'Spark Bot', 'Vega Bot'];
  const name = botNames[(botNumber - 1) % botNames.length];

  const bot: InternalPlayer = {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sessionToken: `bot-token-${Math.random().toString(36).slice(2, 10)}`,
    name,
    seatIndex: room.players.length,
    seatColor: color,
    isHost: false,
    isBot: true,
    botDifficulty: difficulty,
    connected: true,
    eliminated: false,
    hand: [],
    aliveCards: createAliveSet(color),
  };

  room.players.push(bot);
  room.lastActionSummary = `${bot.name} took a seat.`;
  appendLog(room, createLog('system', room.lastActionSummary, { actorId: bot.id, actorColor: bot.seatColor }));
  return { ok: true, bot };
}

export function setBotDifficulty(
  room: RoomState,
  requestedById: string,
  botId: string,
  difficulty: BotDifficulty
): { ok: true } | { ok: false; error: string } {
  const requester = room.players.find((p) => p.id === requestedById);
  if (!requester?.isHost) {
    return { ok: false, error: 'Only the host can change bot difficulty.' };
  }
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'Bot difficulty can only be changed in the lobby.' };
  }
  const bot = room.players.find((p) => p.id === botId);
  if (!bot?.isBot) {
    return { ok: false, error: 'That player is not a bot.' };
  }
  bot.botDifficulty = difficulty;
  return { ok: true };
}

export function removePlayerFromLobby(
  room: RoomState,
  targetPlayerId: string
): boolean {
  if (room.phase !== 'lobby') return false;
  const idx = room.players.findIndex((p) => p.id === targetPlayerId);
  if (idx === -1) return false;

  const [removed] = room.players.splice(idx, 1);
  // Re-index seats
  room.players.forEach((p, i) => {
    p.seatIndex = i;
  });

  // Promote new host if host left
  if (removed.isHost) {
    const nextHuman = room.players.find((p) => !p.isBot) ?? room.players[0];
    if (nextHuman) {
      nextHuman.isHost = true;
    }
  }

  room.lastActionSummary = `${removed.name} left the lobby.`;
  appendLog(room, createLog('system', room.lastActionSummary));
  return true;
}

export function changeSeatColor(
  room: RoomState,
  playerId: string,
  color: SeatColor
): { ok: true } | { ok: false; error: string } {
  if (room.phase !== 'lobby') {
    return { ok: false, error: 'Cannot change color after game starts.' };
  }
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Player not found.' };

  const taken = room.players.some((p) => p.id !== playerId && p.seatColor === color);
  if (taken) {
    return { ok: false, error: 'That Alive color set is already taken.' };
  }

  player.seatColor = color;
  player.aliveCards = createAliveSet(color);
  return { ok: true };
}

export function getActivePlayers(room: RoomState): InternalPlayer[] {
  return room.players.filter((p) => !p.eliminated);
}

export function getLivesRemaining(player: InternalPlayer): number {
  return player.aliveCards.filter((c) => c.alive).length;
}

function flipOneLifeCard(player: InternalPlayer): boolean {
  // Flip from right-to-left (E -> V -> I -> L -> A) or left-to-right; let's flip from left-to-right (A -> L -> I -> V -> E)
  const card = player.aliveCards.find((c) => c.alive);
  if (!card) return false;
  card.alive = false;
  return true;
}

export function getNextActivePlayerId(
  room: RoomState,
  fromPlayerId: string,
  steps: number = 1
): string | null {
  const ordered = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const active = ordered.filter((p) => !p.eliminated);
  if (active.length === 0) return null;

  let currentIdx = ordered.findIndex((p) => p.id === fromPlayerId);
  if (currentIdx === -1) {
    return active[0].id;
  }

  let remainingSteps = steps;
  let guard = 0;
  while (remainingSteps > 0 && guard < ordered.length * (steps + 2)) {
    currentIdx = (currentIdx + room.direction + ordered.length) % ordered.length;
    if (!ordered[currentIdx].eliminated) {
      remainingSteps--;
    }
    guard++;
  }

  return ordered[currentIdx].id;
}

function getOtherActivePlayersInOrder(
  room: RoomState,
  fromPlayerId: string
): InternalPlayer[] {
  const ordered = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const startIdx = ordered.findIndex((p) => p.id === fromPlayerId);
  if (startIdx === -1) return ordered.filter((p) => !p.eliminated && p.id !== fromPlayerId);

  const result: InternalPlayer[] = [];
  for (let offset = 1; offset < ordered.length; offset++) {
    const idx =
      (startIdx + offset * room.direction + ordered.length * 4) % ordered.length;
    const p = ordered[idx];
    if (!p.eliminated && p.id !== fromPlayerId) {
      result.push(p);
    }
  }
  return result;
}

function drawOneCard(room: RoomState): PlayableCard | null {
  if (room.drawPile.length === 0) {
    // Reshuffle discard pile except top card
    if (room.discardPile.length <= 1) {
      return null;
    }
    const topCard = room.discardPile[room.discardPile.length - 1];
    const recyclable = room.discardPile.slice(0, -1);
    room.drawPile = shuffleCards(recyclable, room.rng);
    room.discardPile = [topCard];
    appendLog(room, createLog('system', 'Draw pile reshuffled from discard pile.'));
  }
  return room.drawPile.pop() ?? null;
}

function dealRoundHands(room: RoomState): void {
  const deck = shuffleCards(createPlayableDeck(), room.rng);
  const active = getActivePlayers(room);

  for (const p of room.players) {
    p.hand = [];
  }

  for (let i = 0; i < INITIAL_HAND_SIZE; i++) {
    for (const p of active) {
      const card = deck.pop();
      if (card) {
        p.hand.push(card);
      }
    }
  }

  room.drawPile = deck;
  room.discardPile = [];
  room.runningTotal = 0;
  room.direction = 1;
}

export function startGame(
  room: RoomState,
  requesterId: string
): { ok: true } | { ok: false; error: string } {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Only the host can start the game.' };
  }
  if (room.players.length < MIN_PLAYERS) {
    return { ok: false, error: 'At least 2 players are required to start.' };
  }
  if (room.phase !== 'lobby' && room.phase !== 'game_over') {
    return { ok: false, error: 'Game is already in progress.' };
  }

  room.roundNumber = 1;
  room.winnerId = null;
  room.lastRoundWinnerId = null;
  for (const p of room.players) {
    p.eliminated = false;
    p.aliveCards = createAliveSet(p.seatColor);
  }

  dealRoundHands(room);
  room.phase = 'playing';
  const starter = room.players[0];
  room.roundStarterPlayerId = starter.id;
  room.currentTurnPlayerId = starter.id;
  room.lastActionSummary = `Round 1 started! ${starter.name} goes first.`;
  appendLog(
    room,
    createLog('round', room.lastActionSummary, {
      actorId: starter.id,
      actorColor: starter.seatColor,
    })
  );

  return { ok: true };
}

export function startNextRound(
  room: RoomState,
  requesterId: string
): { ok: true } | { ok: false; error: string } {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester) return { ok: false, error: 'Player not found.' };
  if (!requester.isHost) {
    return { ok: false, error: 'Only the host can deal the next round.' };
  }
  if (room.phase !== 'round_over') {
    return { ok: false, error: 'Not waiting for next round.' };
  }

  const active = getActivePlayers(room);
  if (active.length <= 1) {
    room.phase = 'game_over';
    room.winnerId = active[0]?.id ?? null;
    return { ok: true };
  }

  room.roundNumber += 1;
  dealRoundHands(room);
  room.phase = 'playing';

  const nextStarterId =
    (room.roundStarterPlayerId &&
      getNextActivePlayerId(room, room.roundStarterPlayerId, 1)) ||
    active[0].id;
  room.roundStarterPlayerId = nextStarterId;
  room.currentTurnPlayerId = nextStarterId;

  const starter = room.players.find((p) => p.id === nextStarterId)!;
  room.lastActionSummary = `Round ${room.roundNumber} started! ${starter.name} leads.`;
  appendLog(
    room,
    createLog('round', room.lastActionSummary, {
      actorId: starter.id,
      actorColor: starter.seatColor,
    })
  );

  return { ok: true };
}

export function getPlayableCardIds(room: RoomState, playerId: string): string[] {
  const player = room.players.find((p) => p.id === playerId);
  if (!player || player.eliminated) return [];

  return player.hand
    .filter((card) => {
      if (card.category === 'wild') return true;
      return room.runningTotal + card.value <= 21;
    })
    .map((c) => c.id);
}

function checkWinnerOrRoundOver(room: RoomState, roundWinner: InternalPlayer): void {
  const opponents = getOtherActivePlayersInOrder(room, roundWinner.id);
  const eliminatedNames: string[] = [];

  for (const opp of opponents) {
    flipOneLifeCard(opp);
    if (getLivesRemaining(opp) === 0) {
      opp.eliminated = true;
      eliminatedNames.push(opp.name);
    }
  }

  const remaining = getActivePlayers(room);
  if (remaining.length <= 1) {
    const champion = remaining[0] ?? roundWinner;
    room.phase = 'game_over';
    room.winnerId = champion.id;
    room.lastRoundWinnerId = roundWinner.id;
    room.currentTurnPlayerId = null;
    room.lastActionSummary = `${roundWinner.name} went out! ${champion.name} is the last player ALIVE and wins!`;
    appendLog(
      room,
      createLog('win', room.lastActionSummary, {
        actorId: champion.id,
        actorColor: champion.seatColor,
      })
    );
    return;
  }

  room.phase = 'round_over';
  room.lastRoundWinnerId = roundWinner.id;
  room.currentTurnPlayerId = null;
  const elimNote =
    eliminatedNames.length > 0
      ? ` Eliminated: ${eliminatedNames.join(', ')}.`
      : '';
  room.lastActionSummary = `${roundWinner.name} played their last card and won Round ${room.roundNumber}! All other players lose 1 life.${elimNote}`;
  appendLog(
    room,
    createLog('round', room.lastActionSummary, {
      actorId: roundWinner.id,
      actorColor: roundWinner.seatColor,
    })
  );
}

function handlePlayerElimination(room: RoomState, player: InternalPlayer): boolean {
  player.eliminated = true;
  if (player.hand.length > 0) {
    // Keep their hand cards in the discard pool beneath the top card
    if (room.discardPile.length > 0) {
      const top = room.discardPile[room.discardPile.length - 1];
      room.discardPile = [...player.hand, ...room.discardPile.slice(0, -1), top];
    } else {
      room.discardPile = [...player.hand];
    }
    player.hand = [];
  }

  const remaining = getActivePlayers(room);
  if (remaining.length <= 1) {
    const champion = remaining[0];
    room.phase = 'game_over';
    room.winnerId = champion?.id ?? null;
    room.currentTurnPlayerId = null;
    if (champion) {
      room.lastActionSummary = `${player.name} was eliminated! ${champion.name} is the last player ALIVE and wins!`;
      appendLog(
        room,
        createLog('win', room.lastActionSummary, {
          actorId: champion.id,
          actorColor: champion.seatColor,
        })
      );
    }
    return true;
  }
  return false;
}

export function playCard(
  room: RoomState,
  playerId: string,
  cardId: string
): { ok: true } | { ok: false; error: string } {
  if (room.phase !== 'playing') {
    return { ok: false, error: 'Game is not actively playing.' };
  }
  if (room.currentTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player || player.eliminated) {
    return { ok: false, error: 'Player is not active.' };
  }

  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { ok: false, error: 'Card not found in your hand.' };
  }

  const card = player.hand[cardIdx];
  if (card.category === 'number' && room.runningTotal + card.value > 21) {
    return { ok: false, error: 'Playing that card would exceed 21!' };
  }

  // Remove card from hand & place on discard pile
  player.hand.splice(cardIdx, 1);
  room.discardPile.push(card);

  if (card.category === 'number') {
    room.runningTotal += card.value;

    if (player.hand.length === 0) {
      appendLog(
        room,
        createLog('play', `${player.name} played ${card.value} (Total: ${room.runningTotal}) and went out!`, {
          actorId: player.id,
          actorColor: player.seatColor,
          card,
        })
      );
      checkWinnerOrRoundOver(room, player);
      return { ok: true };
    }

    room.lastActionSummary = `${player.name} played ${card.value}. Total is now ${room.runningTotal}.`;
    appendLog(
      room,
      createLog('play', room.lastActionSummary, {
        actorId: player.id,
        actorColor: player.seatColor,
        card,
      })
    );
    room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
    return { ok: true };
  }

  // Wild card handling
  // First update running total if this wild sets it, then check if player went out
  switch (card.kind) {
    case 'eq_0':
      room.runningTotal = 0;
      break;
    case 'eq_10':
      room.runningTotal = 10;
      break;
    case 'eq_21':
      room.runningTotal = 21;
      break;
    case 'bomb':
    case 'hand_in_redeal':
      room.runningTotal = 0;
      break;
    default:
      break;
  }

  // If this was the player's last card, they win the round immediately!
  if (player.hand.length === 0) {
    appendLog(
      room,
      createLog('wild', `${player.name} played ${card.label} as their last card!`, {
        actorId: player.id,
        actorColor: player.seatColor,
        card,
      })
    );
    checkWinnerOrRoundOver(room, player);
    return { ok: true };
  }

  const activeBefore = getActivePlayers(room);

  switch (card.kind) {
    case 'eq_0':
    case 'eq_10':
    case 'eq_21': {
      room.lastActionSummary = `${player.name} played ${card.label}! Total is now ${room.runningTotal}.`;
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
      room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      break;
    }

    case 'pass_me_by': {
      room.lastActionSummary = `${player.name} played Pass Me By. Total stays ${room.runningTotal}.`;
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
      room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      break;
    }

    case 'skip': {
      const skippedId = getNextActivePlayerId(room, player.id, 1);
      const skippedPlayer = room.players.find((p) => p.id === skippedId);
      const nextId = getNextActivePlayerId(room, player.id, 2);
      room.lastActionSummary = `${player.name} played Skip! ${skippedPlayer?.name ?? 'Next player'} is skipped.`;
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
      room.currentTurnPlayerId = nextId;
      break;
    }

    case 'reverse': {
      room.direction = room.direction === 1 ? -1 : 1;
      const dirLabel = room.direction === 1 ? 'Clockwise' : 'Counter-Clockwise';
      if (activeBefore.length === 2) {
        // In 2-player 5 Alive, Reverse acts like Skip so the player goes again
        room.lastActionSummary = `${player.name} played Reverse (${dirLabel}) — goes again!`;
        appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
        room.currentTurnPlayerId = player.id;
      } else {
        room.lastActionSummary = `${player.name} played Reverse! Direction is now ${dirLabel}.`;
        appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
        room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      }
      break;
    }

    case 'draw_1':
    case 'draw_2': {
      const count = card.kind === 'draw_1' ? 1 : 2;
      const opponents = getOtherActivePlayersInOrder(room, player.id);
      for (const opp of opponents) {
        for (let i = 0; i < count; i++) {
          const drawn = drawOneCard(room);
          if (drawn) opp.hand.push(drawn);
        }
      }
      room.lastActionSummary = `${player.name} played +${count}! Every other player draws ${count} card${count > 1 ? 's' : ''}.`;
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
      room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      break;
    }

    case 'bomb': {
      const opponents = getOtherActivePlayersInOrder(room, player.id);
      const discardedZeros: string[] = [];
      const lostLifeNames: string[] = [];
      const eliminatedNames: string[] = [];
      let bombRoundWinner: InternalPlayer | null = null;

      for (const opp of opponents) {
        const zeroIdx = opp.hand.findIndex(
          (c) => c.category === 'number' && c.value === 0
        );
        if (zeroIdx !== -1) {
          const [zeroCard] = opp.hand.splice(zeroIdx, 1);
          // Insert beneath top Bomb card so Bomb stays visible on discard pile
          const topBomb = room.discardPile.pop()!;
          room.discardPile.push(zeroCard, topBomb);
          discardedZeros.push(opp.name);
          if (opp.hand.length === 0 && !bombRoundWinner) {
            bombRoundWinner = opp;
          }
        } else {
          flipOneLifeCard(opp);
          lostLifeNames.push(opp.name);
          if (getLivesRemaining(opp) === 0) {
            eliminatedNames.push(opp.name);
            const gameEnded = handlePlayerElimination(room, opp);
            if (gameEnded) {
              return { ok: true };
            }
          }
        }
      }

      const parts: string[] = [`${player.name} dropped the BOMB! Total reset to 0.`];
      if (discardedZeros.length > 0) {
        parts.push(`Discarded 0: ${discardedZeros.join(', ')}.`);
      }
      if (lostLifeNames.length > 0) {
        parts.push(`No 0 — lost a life: ${lostLifeNames.join(', ')}.`);
      }
      if (eliminatedNames.length > 0) {
        parts.push(`Eliminated: ${eliminatedNames.join(', ')}!`);
      }

      room.lastActionSummary = parts.join(' ');
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));

      if (bombRoundWinner) {
        checkWinnerOrRoundOver(room, bombRoundWinner);
        return { ok: true };
      }

      room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      break;
    }

    case 'hand_in_redeal': {
      const ordered = getOtherActivePlayersInOrder(room, player.id);
      const dealTargets = [...ordered, player]; // Starts at player's left, ends at player
      const pool: PlayableCard[] = [];

      for (const p of dealTargets) {
        pool.push(...p.hand);
        p.hand = [];
      }

      const shuffled = shuffleCards(pool, room.rng);
      let idx = 0;
      for (const c of shuffled) {
        dealTargets[idx % dealTargets.length].hand.push(c);
        idx++;
      }

      room.lastActionSummary = `${player.name} played Hand-in & Re-deal! All hands shuffled & re-dealt; total reset to 0.`;
      appendLog(room, createLog('wild', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor, card }));
      room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
      break;
    }
  }

  return { ok: true };
}

export function forfeitTurnLoseLife(
  room: RoomState,
  playerId: string
): { ok: true } | { ok: false; error: string } {
  if (room.phase !== 'playing') {
    return { ok: false, error: 'Game is not actively playing.' };
  }
  if (room.currentTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }

  const playable = getPlayableCardIds(room, playerId);
  if (playable.length > 0) {
    return { ok: false, error: 'You still have playable cards!' };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player || player.eliminated) {
    return { ok: false, error: 'Player is not active.' };
  }

  flipOneLifeCard(player);
  room.runningTotal = 0;

  if (getLivesRemaining(player) === 0) {
    const nextId = getNextActivePlayerId(room, player.id, 1);
    const gameEnded = handlePlayerElimination(room, player);
    if (!gameEnded) {
      room.lastActionSummary = `${player.name} could not play under 21, lost their last life, and was ELIMINATED! Total reset to 0.`;
      appendLog(room, createLog('penalty', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor }));
      room.currentTurnPlayerId = nextId;
    }
    return { ok: true };
  }

  room.lastActionSummary = `${player.name} couldn't play under 21 and lost 1 life! Total reset to 0.`;
  appendLog(room, createLog('penalty', room.lastActionSummary, { actorId: player.id, actorColor: player.seatColor }));
  room.currentTurnPlayerId = getNextActivePlayerId(room, player.id, 1);
  return { ok: true };
}

export function toClientGameState(
  room: RoomState,
  viewerPlayerId: string
): ClientGameState {
  const viewer = room.players.find((p) => p.id === viewerPlayerId);
  const isViewerTurn =
    room.phase === 'playing' && room.currentTurnPlayerId === viewerPlayerId;

  const playableCardIds = isViewerTurn
    ? getPlayableCardIds(room, viewerPlayerId)
    : [];

  const publicPlayers: PublicPlayer[] = [...room.players]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      seatColor: p.seatColor,
      isHost: p.isHost,
      isBot: p.isBot,
      botDifficulty: p.isBot ? (p.botDifficulty ?? 'medium') : undefined,
      connected: p.connected,
      eliminated: p.eliminated,
      handCount: p.hand.length,
      aliveCards: p.aliveCards.map((c) => ({ ...c })),
      livesRemaining: getLivesRemaining(p),
    }));

  return {
    roomCode: room.roomCode,
    phase: room.phase,
    roundNumber: room.roundNumber,
    runningTotal: room.runningTotal,
    direction: room.direction,
    currentTurnPlayerId: room.currentTurnPlayerId,
    winnerId: room.winnerId,
    lastRoundWinnerId: room.lastRoundWinnerId,
    lastActionSummary: room.lastActionSummary,
    drawPileCount: room.drawPile.length,
    discardPile: room.discardPile.slice(-6),
    topDiscard: room.discardPile[room.discardPile.length - 1] ?? null,
    players: publicPlayers,
    myPlayerId: viewerPlayerId,
    myHand: viewer ? [...viewer.hand] : [],
    playableCardIds,
    mustLoseLife: isViewerTurn && playableCardIds.length === 0,
    logs: room.logs.slice(-25),
  };
}
