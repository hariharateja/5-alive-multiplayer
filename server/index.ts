import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { Server } from 'socket.io';
import {
  addBotToRoom,
  changeSeatColor,
  createRoom,
  forfeitTurnLoseLife,
  isBotDifficulty,
  setBotDifficulty,
  joinRoom,
  playCard,
  removePlayerFromLobby,
  startGame,
  startNextRound,
  toClientGameState,
  type RoomState,
} from './gameEngine.ts';
import { botThinkDelayMs, chooseBotCard } from './bot.ts';
import {
  forgetRoomComms,
  forgetSocketComms,
  leaveVoice,
  registerCommsHandlers,
} from './comms.ts';
import type { SeatColor } from '../shared/types.ts';

const PORT = Number(process.env.PORT ?? 3001);

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const rooms = new Map<string, RoomState>();
const socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
const botTimers = new Map<string, NodeJS.Timeout>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = Array.from({ length: 5 }, () =>
      chars[Math.floor(Math.random() * chars.length)]
    ).join('');
  } while (rooms.has(code));
  return code;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function broadcastRoomState(room: RoomState): void {
  for (const player of room.players) {
    if (player.isBot || !player.connected) continue;
    const sockets = io.sockets.sockets;
    for (const [sid, mapping] of socketToRoom.entries()) {
      if (mapping.roomCode === room.roomCode && mapping.playerId === player.id) {
        const sock = sockets.get(sid);
        if (sock) {
          sock.emit('game_state', toClientGameState(room, player.id));
        }
      }
    }
  }
  scheduleBotTurnIfNeeded(room);
}

function clearBotTimer(roomCode: string): void {
  const existing = botTimers.get(roomCode);
  if (existing) {
    clearTimeout(existing);
    botTimers.delete(roomCode);
  }
}

function scheduleBotTurnIfNeeded(room: RoomState): void {
  clearBotTimer(room.roomCode);

  if (room.phase !== 'playing' || !room.currentTurnPlayerId) return;
  const currentPlayer = room.players.find(
    (p) => p.id === room.currentTurnPlayerId
  );
  if (!currentPlayer || !currentPlayer.isBot || currentPlayer.eliminated) return;

  const timer = setTimeout(() => {
    botTimers.delete(room.roomCode);
    if (room.phase !== 'playing' || room.currentTurnPlayerId !== currentPlayer.id) {
      return;
    }

    const chosenCardId = chooseBotCard(room, currentPlayer.id);
    if (chosenCardId) {
      playCard(room, currentPlayer.id, chosenCardId);
    } else {
      forfeitTurnLoseLife(room, currentPlayer.id);
    }
    broadcastRoomState(room);
  }, botThinkDelayMs(room, currentPlayer.id));

  botTimers.set(room.roomCode, timer);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Serve built React app in production
const distClientDir = path.resolve(process.cwd(), 'dist', 'client');
if (fs.existsSync(distClientDir)) {
  app.use(express.static(distClientDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distClientDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  registerCommsHandlers(
    io,
    socket,
    () => socketToRoom.get(socket.id),
    (code) => rooms.get(code)
  );

  socket.on(
    'create_room',
    (
      payload: { playerName: string },
      ack?: (res: { ok: boolean; roomCode?: string; playerId?: string; sessionToken?: string; error?: string }) => void
    ) => {
      const playerName = payload?.playerName?.trim();
      if (!playerName) {
        ack?.({ ok: false, error: 'Please enter your name.' });
        return;
      }

      const roomCode = generateRoomCode();
      const playerId = generateId('p');
      const sessionToken = generateId('tok');
      const room = createRoom(roomCode, playerName, playerId, sessionToken);
      rooms.set(roomCode, room);

      socket.join(roomCode);
      socketToRoom.set(socket.id, { roomCode, playerId });

      ack?.({ ok: true, roomCode, playerId, sessionToken });
      broadcastRoomState(room);
    }
  );

  socket.on(
    'join_room',
    (
      payload: { roomCode: string; playerName: string },
      ack?: (res: { ok: boolean; roomCode?: string; playerId?: string; sessionToken?: string; error?: string }) => void
    ) => {
      const code = payload?.roomCode?.trim().toUpperCase();
      const playerName = payload?.playerName?.trim();
      if (!code || !playerName) {
        ack?.({ ok: false, error: 'Room code and player name are required.' });
        return;
      }

      const room = rooms.get(code);
      if (!room) {
        ack?.({ ok: false, error: `Room "${code}" not found.` });
        return;
      }

      const playerId = generateId('p');
      const sessionToken = generateId('tok');
      const result = joinRoom(room, playerName, playerId, sessionToken);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      socket.join(code);
      socketToRoom.set(socket.id, { roomCode: code, playerId });
      ack?.({ ok: true, roomCode: code, playerId, sessionToken });
      broadcastRoomState(room);
    }
  );

  socket.on(
    'rejoin_room',
    (
      payload: { roomCode: string; sessionToken: string },
      ack?: (res: { ok: boolean; roomCode?: string; playerId?: string; error?: string }) => void
    ) => {
      const code = payload?.roomCode?.trim().toUpperCase();
      const token = payload?.sessionToken;
      const room = code ? rooms.get(code) : undefined;
      if (!room || !token) {
        ack?.({ ok: false, error: 'Session expired or room closed.' });
        return;
      }

      const player = room.players.find((p) => p.sessionToken === token);
      if (!player) {
        ack?.({ ok: false, error: 'Player session not found in room.' });
        return;
      }

      player.connected = true;
      socket.join(code);
      socketToRoom.set(socket.id, { roomCode: code, playerId: player.id });
      ack?.({ ok: true, roomCode: code, playerId: player.id });
      broadcastRoomState(room);
    }
  );

  type Ack = (res: { ok: boolean; error?: string }) => void;

  // Accepts either (ack) from older clients or ({ difficulty }, ack).
  socket.on('add_bot', (payloadOrAck?: { difficulty?: unknown } | Ack, maybeAck?: Ack) => {
    const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
    const payload = typeof payloadOrAck === 'function' ? undefined : payloadOrAck;
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    const difficulty = isBotDifficulty(payload?.difficulty) ? payload.difficulty : 'medium';
    const result = addBotToRoom(room, ctx.playerId, difficulty);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastRoomState(room);
  });

  socket.on(
    'set_bot_difficulty',
    (payload: { botId?: unknown; difficulty?: unknown }, ack?: Ack) => {
      const ctx = socketToRoom.get(socket.id);
      if (!ctx) return;
      const room = rooms.get(ctx.roomCode);
      if (!room) return;
      if (typeof payload?.botId !== 'string' || !isBotDifficulty(payload.difficulty)) {
        ack?.({ ok: false, error: 'Invalid bot difficulty.' });
        return;
      }
      const result = setBotDifficulty(room, ctx.playerId, payload.botId, payload.difficulty);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoomState(room);
    }
  );

  socket.on(
    'remove_player',
    (
      payload: { targetPlayerId: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const ctx = socketToRoom.get(socket.id);
      if (!ctx) return;
      const room = rooms.get(ctx.roomCode);
      if (!room) return;

      const requester = room.players.find((p) => p.id === ctx.playerId);
      if (!requester?.isHost && payload?.targetPlayerId !== ctx.playerId) {
        ack?.({ ok: false, error: 'Only the host can remove other players.' });
        return;
      }

      const removed = removePlayerFromLobby(room, payload.targetPlayerId);
      if (!removed) {
        ack?.({ ok: false, error: 'Could not remove player.' });
        return;
      }
      ack?.({ ok: true });
      broadcastRoomState(room);
    }
  );

  socket.on(
    'select_color',
    (
      payload: { color: SeatColor },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const ctx = socketToRoom.get(socket.id);
      if (!ctx) return;
      const room = rooms.get(ctx.roomCode);
      if (!room) return;

      const result = changeSeatColor(room, ctx.playerId, payload.color);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoomState(room);
    }
  );

  socket.on('start_game', (ack?: (res: { ok: boolean; error?: string }) => void) => {
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    const result = startGame(room, ctx.playerId);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastRoomState(room);
  });

  socket.on('next_round', (ack?: (res: { ok: boolean; error?: string }) => void) => {
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    const result = startNextRound(room, ctx.playerId);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastRoomState(room);
  });

  socket.on(
    'play_card',
    (
      payload: { cardId: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const ctx = socketToRoom.get(socket.id);
      if (!ctx) return;
      const room = rooms.get(ctx.roomCode);
      if (!room) return;

      const result = playCard(room, ctx.playerId, payload.cardId);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastRoomState(room);
    }
  );

  socket.on('lose_life', (ack?: (res: { ok: boolean; error?: string }) => void) => {
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    const result = forfeitTurnLoseLife(room, ctx.playerId);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastRoomState(room);
  });

  socket.on('leave_room', () => {
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    leaveVoice(io, socket.id, ctx);
    socketToRoom.delete(socket.id);
    socket.leave(ctx.roomCode);

    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    if (room.phase === 'lobby') {
      removePlayerFromLobby(room, ctx.playerId);
      const hasHumans = room.players.some((p) => !p.isBot && p.connected);
      if (!hasHumans) {
        clearBotTimer(room.roomCode);
        rooms.delete(room.roomCode);
        forgetRoomComms(room.roomCode);
        return;
      }
    } else {
      const player = room.players.find((p) => p.id === ctx.playerId);
      if (player) player.connected = false;
    }
    broadcastRoomState(room);
  });

  socket.on('disconnect', () => {
    forgetSocketComms(socket.id);
    const ctx = socketToRoom.get(socket.id);
    if (!ctx) return;
    leaveVoice(io, socket.id, ctx);
    socketToRoom.delete(socket.id);

    const room = rooms.get(ctx.roomCode);
    if (!room) return;

    // Only mark disconnected if no other socket for this player exists
    const stillConnected = Array.from(socketToRoom.values()).some(
      (m) => m.roomCode === ctx.roomCode && m.playerId === ctx.playerId
    );
    if (!stillConnected) {
      const player = room.players.find((p) => p.id === ctx.playerId);
      if (player) {
        player.connected = false;
        broadcastRoomState(room);
      }
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`5 Alive multiplayer server listening on http://localhost:${PORT}`);
});
