import type { Server, Socket } from 'socket.io';
import type { RoomState } from './gameEngine.ts';
import type { ChatMessage, IceServerConfig, VoiceMember, VoiceSignal } from '../shared/types.ts';

export const MAX_CHAT_LENGTH = 300;
const CHAT_HISTORY_SIZE = 50;
const CHAT_RATE_WINDOW_MS = 5000;
const CHAT_RATE_MAX = 5;

interface SocketContext {
  roomCode: string;
  playerId: string;
}

type Ack<T = object> = (res: { ok: boolean; error?: string } & Partial<T>) => void;

const chatHistory = new Map<string, ChatMessage[]>();
/** roomCode -> playerId -> voice member state */
const voiceRooms = new Map<string, Map<string, { socketId: string; muted: boolean }>>();
const chatSendTimes = new Map<string, number[]>();

/**
 * STUN lets most players connect directly. Players behind strict networks
 * also need a TURN relay: set TURN_URLS (comma-separated), TURN_USERNAME and
 * TURN_CREDENTIAL on the server to enable one.
 */
export function getIceServers(): IceServerConfig[] {
  const servers: IceServerConfig[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  const turnUrls = process.env.TURN_URLS?.split(',').map((u) => u.trim()).filter(Boolean);
  if (turnUrls?.length) {
    servers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
}

export function cleanChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_LENGTH);
  return text.length > 0 ? text : null;
}

function voiceMembers(roomCode: string): VoiceMember[] {
  const members = voiceRooms.get(roomCode);
  if (!members) return [];
  return Array.from(members, ([playerId, m]) => ({ playerId, muted: m.muted }));
}

function broadcastVoice(io: Server, roomCode: string): void {
  io.to(roomCode).emit('voice_members', voiceMembers(roomCode));
}

/** Removes this socket's player from voice in its room, if it is the one in voice. */
export function leaveVoice(io: Server, socketId: string, ctx: SocketContext | undefined): void {
  if (!ctx) return;
  const members = voiceRooms.get(ctx.roomCode);
  const entry = members?.get(ctx.playerId);
  if (!members || !entry || entry.socketId !== socketId) return;
  members.delete(ctx.playerId);
  if (members.size === 0) voiceRooms.delete(ctx.roomCode);
  broadcastVoice(io, ctx.roomCode);
}

export function forgetRoomComms(roomCode: string): void {
  chatHistory.delete(roomCode);
  voiceRooms.delete(roomCode);
}

export function forgetSocketComms(socketId: string): void {
  chatSendTimes.delete(socketId);
}

export function registerCommsHandlers(
  io: Server,
  socket: Socket,
  getContext: () => SocketContext | undefined,
  getRoom: (roomCode: string) => RoomState | undefined
): void {
  socket.on('chat_history', (ack?: Ack<{ messages: ChatMessage[]; voiceMembers: VoiceMember[] }>) => {
    const ctx = getContext();
    if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
    ack?.({
      ok: true,
      messages: chatHistory.get(ctx.roomCode) ?? [],
      voiceMembers: voiceMembers(ctx.roomCode),
    });
  });

  socket.on('chat_send', (payload: { text?: unknown }, ack?: Ack) => {
    const ctx = getContext();
    const room = ctx && getRoom(ctx.roomCode);
    const player = room?.players.find((p) => p.id === ctx?.playerId);
    if (!ctx || !room || !player) return ack?.({ ok: false, error: 'Not in a room.' });

    const text = cleanChatText(payload?.text);
    if (!text) return ack?.({ ok: false, error: 'Message is empty.' });

    const now = Date.now();
    const recent = (chatSendTimes.get(socket.id) ?? []).filter((t) => now - t < CHAT_RATE_WINDOW_MS);
    if (recent.length >= CHAT_RATE_MAX) {
      return ack?.({ ok: false, error: 'Slow down — too many messages.' });
    }
    recent.push(now);
    chatSendTimes.set(socket.id, recent);

    const message: ChatMessage = {
      id: `m-${now}-${Math.random().toString(36).slice(2, 8)}`,
      playerId: player.id,
      name: player.name,
      seatColor: player.seatColor,
      text,
      timestamp: now,
    };
    const history = chatHistory.get(ctx.roomCode) ?? [];
    history.push(message);
    chatHistory.set(ctx.roomCode, history.slice(-CHAT_HISTORY_SIZE));
    io.to(ctx.roomCode).emit('chat_message', message);
    ack?.({ ok: true });
  });

  socket.on('voice_join', (ack?: Ack<{ iceServers: IceServerConfig[]; peers: string[] }>) => {
    const ctx = getContext();
    if (!ctx || !getRoom(ctx.roomCode)) return ack?.({ ok: false, error: 'Not in a room.' });
    const members = voiceRooms.get(ctx.roomCode) ?? new Map();
    voiceRooms.set(ctx.roomCode, members);
    // The newcomer calls everyone already in voice.
    const peers = Array.from(members.keys()).filter((id) => id !== ctx.playerId);
    members.set(ctx.playerId, { socketId: socket.id, muted: false });
    ack?.({ ok: true, iceServers: getIceServers(), peers });
    broadcastVoice(io, ctx.roomCode);
  });

  socket.on('voice_leave', () => leaveVoice(io, socket.id, getContext()));

  socket.on('voice_mute', (payload: { muted?: unknown }) => {
    const ctx = getContext();
    const entry = ctx && voiceRooms.get(ctx.roomCode)?.get(ctx.playerId);
    if (!ctx || !entry || entry.socketId !== socket.id) return;
    entry.muted = payload?.muted === true;
    broadcastVoice(io, ctx.roomCode);
  });

  socket.on('voice_signal', (payload: { to?: unknown; data?: VoiceSignal }) => {
    const ctx = getContext();
    if (!ctx || typeof payload?.to !== 'string' || !payload.data) return;
    const members = voiceRooms.get(ctx.roomCode);
    const self = members?.get(ctx.playerId);
    const target = members?.get(payload.to);
    // Only relay between two members of the same room's voice channel.
    if (!self || self.socketId !== socket.id || !target) return;
    io.to(target.socketId).emit('voice_signal', { from: ctx.playerId, data: payload.data });
  });
}
