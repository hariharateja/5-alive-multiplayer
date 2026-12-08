import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as connect, type Socket as ClientSocket } from 'socket.io-client';
import { createRoom, joinRoom, type RoomState } from './gameEngine.ts';
import { cleanChatText, leaveVoice, registerCommsHandlers } from './comms.ts';
import type { ChatMessage, VoiceMember } from '../shared/types.ts';

/** Minimal server: each client says which player it is, then uses the comms events. */
let httpServer: http.Server;
let io: Server;
let url: string;
let room: RoomState;
const clients: ClientSocket[] = [];

beforeEach(async () => {
  room = createRoom('CHAT1', 'Alice', 'pa', 'ta');
  joinRoom(room, 'Bob', 'pb', 'tb');
  joinRoom(room, 'Cara', 'pc', 'tc');

  httpServer = http.createServer();
  io = new Server(httpServer);
  const ctxBySocket = new Map<string, { roomCode: string; playerId: string }>();
  io.on('connection', (socket) => {
    const playerId = socket.handshake.auth.playerId as string;
    ctxBySocket.set(socket.id, { roomCode: room.roomCode, playerId });
    socket.join(room.roomCode);
    registerCommsHandlers(io, socket, () => ctxBySocket.get(socket.id), () => room);
    socket.on('disconnect', () => leaveVoice(io, socket.id, ctxBySocket.get(socket.id)));
  });
  await new Promise<void>((r) => httpServer.listen(0, r));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  clients.splice(0).forEach((c) => c.disconnect());
  await new Promise<void>((r) => io.close(() => r()));
});

async function client(playerId: string): Promise<ClientSocket> {
  const c = connect(url, { auth: { playerId }, transports: ['websocket'], forceNew: true });
  clients.push(c);
  await new Promise<void>((r) => c.on('connect', () => r()));
  return c;
}

function call<T>(c: ClientSocket, event: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve) => c.emit(event, ...args, resolve));
}

function next<T>(c: ClientSocket, event: string): Promise<T> {
  return new Promise((resolve) => c.once(event, resolve));
}

/** Resolves with the first `voice_members` update that passes the check. */
function membersUntil(c: ClientSocket, check: (list: VoiceMember[]) => boolean): Promise<VoiceMember[]> {
  return new Promise((resolve) => {
    const onMembers = (list: VoiceMember[]) => {
      if (!check(list)) return;
      c.off('voice_members', onMembers);
      resolve(list);
    };
    c.on('voice_members', onMembers);
  });
}

describe('cleanChatText', () => {
  it('trims, collapses whitespace, caps length and rejects empty input', () => {
    expect(cleanChatText('  hi   there \n ')).toBe('hi there');
    expect(cleanChatText('   ')).toBeNull();
    expect(cleanChatText(42)).toBeNull();
    expect(cleanChatText('x'.repeat(500))).toHaveLength(300);
  });
});

describe('Room chat', () => {
  it('broadcasts messages with the sender identity and keeps history', async () => {
    const alice = await client('pa');
    const bob = await client('pb');
    const received = next<ChatMessage>(bob, 'chat_message');
    const res = await call<{ ok: boolean }>(alice, 'chat_send', { text: 'good luck all' });
    expect(res.ok).toBe(true);
    const msg = await received;
    expect(msg).toMatchObject({ playerId: 'pa', name: 'Alice', text: 'good luck all' });

    const history = await call<{ ok: boolean; messages: ChatMessage[] }>(bob, 'chat_history');
    expect(history.messages.map((m) => m.text)).toEqual(['good luck all']);
  });

  it('rate-limits a flood of messages', async () => {
    const alice = await client('pa');
    const results: boolean[] = [];
    for (let i = 0; i < 7; i++) {
      results.push((await call<{ ok: boolean }>(alice, 'chat_send', { text: `m${i}` })).ok);
    }
    expect(results).toEqual([true, true, true, true, true, false, false]);
  });
});

describe('Voice signalling', () => {
  it('tells a newcomer who to call and relays signals only to the addressed member', async () => {
    const alice = await client('pa');
    const bob = await client('pb');
    const cara = await client('pc');

    const first = await call<{ ok: boolean; peers: string[]; iceServers: unknown[] }>(alice, 'voice_join');
    expect(first.ok).toBe(true);
    expect(first.peers).toEqual([]);
    expect(first.iceServers.length).toBeGreaterThan(0);

    const membersSeen = membersUntil(cara, (list) => list.length === 2);
    const second = await call<{ ok: boolean; peers: string[] }>(bob, 'voice_join');
    expect(second.peers).toEqual(['pa']);
    expect((await membersSeen).map((m) => m.playerId).sort()).toEqual(['pa', 'pb']);

    // Bob -> Alice is relayed with Bob as the sender.
    const atAlice = next<{ from: string; data: unknown }>(alice, 'voice_signal');
    bob.emit('voice_signal', { to: 'pa', data: { type: 'offer', sdp: 'x' } });
    expect(await atAlice).toEqual({ from: 'pb', data: { type: 'offer', sdp: 'x' } });

    // Cara is not in voice, so her signals are dropped.
    let leaked = false;
    alice.once('voice_signal', () => (leaked = true));
    cara.emit('voice_signal', { to: 'pa', data: { type: 'offer', sdp: 'y' } });
    await new Promise((r) => setTimeout(r, 100));
    expect(leaked).toBe(false);
  });

  it('shares mute state and removes members who leave or disconnect', async () => {
    const alice = await client('pa');
    const bob = await client('pb');
    await call(alice, 'voice_join');
    await call(bob, 'voice_join');

    const muted = membersUntil(alice, (list) => list.some((m) => m.playerId === 'pb' && m.muted));
    bob.emit('voice_mute', { muted: true });
    expect(await muted).toContainEqual({ playerId: 'pb', muted: true });

    const gone = membersUntil(alice, (list) => list.length === 1);
    bob.disconnect();
    expect(await gone).toEqual([{ playerId: 'pa', muted: false }]);
  });
});
