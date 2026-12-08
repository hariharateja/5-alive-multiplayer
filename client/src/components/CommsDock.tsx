import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { ChatMessage, ClientGameState, VoiceMember } from '@shared/types';
import { CARD_PALETTE } from './GameCard';
import { useVoiceChat } from '../useVoiceChat';

const MAX_CHAT_LENGTH = 300;

interface CommsDockProps {
  socket: Socket;
  gameState: ClientGameState;
}

/** Room text chat and voice chat for online games. */
export const CommsDock: React.FC<CommsDockProps> = ({ socket, gameState }) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const myId = gameState.myPlayerId;
  const voice = useVoiceChat(socket, myId);
  const { setMembers } = voice;
  const playerById = new Map(gameState.players.map((p) => [p.id, p]));
  const inVoice = voice.status === 'on';

  // Load history when entering a room and again after reconnecting.
  useEffect(() => {
    let needHistory = true;
    const loadHistory = () => {
      socket.emit(
        'chat_history',
        (res: { ok: boolean; messages?: ChatMessage[]; voiceMembers?: VoiceMember[] }) => {
          if (!res.ok) return;
          needHistory = false;
          setMessages(res.messages ?? []);
          setMembers(res.voiceMembers ?? []);
        }
      );
    };
    const onConnect = () => {
      needHistory = true;
    };
    const onState = () => {
      if (needHistory) loadHistory();
    };
    const onMessage = (msg: ChatMessage) => {
      setMessages((prev) => [...prev.slice(-49), msg]);
      if (!openRef.current && msg.playerId !== myId) setUnread((n) => n + 1);
    };
    loadHistory();
    socket.on('connect', onConnect);
    socket.on('game_state', onState);
    socket.on('chat_message', onMessage);
    return () => {
      socket.off('connect', onConnect);
      socket.off('game_state', onState);
      socket.off('chat_message', onMessage);
    };
  }, [socket, myId, gameState.roomCode, setMembers]);

  useEffect(() => {
    if (open) setUnread(0);
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    socket.emit('chat_send', { text }, (res: { ok: boolean; error?: string }) => {
      if (res.ok) {
        setDraft('');
        setChatError(null);
      } else {
        setChatError(res.error ?? 'Message not sent.');
      }
    });
  };

  const iAmSpeaking = voice.speaking.has(myId);

  return (
    <>
      {/* Left-edge toolbar */}
      <div className="fixed left-3 top-1/2 -translate-y-1/2 z-40 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="Chat"
          aria-label={unread > 0 ? `Chat, ${unread} unread` : 'Chat'}
          className={`relative w-11 h-11 rounded-full flex items-center justify-center shadow-lg border cursor-pointer transition ${
            open
              ? 'bg-cyan-500 border-cyan-300 text-slate-950'
              : 'bg-slate-900/90 border-slate-700 text-slate-100 hover:bg-slate-800'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={inVoice ? voice.toggleMute : voice.join}
          disabled={voice.status === 'joining'}
          title={inVoice ? (voice.muted ? 'Unmute' : 'Mute') : 'Join voice chat'}
          aria-label={inVoice ? (voice.muted ? 'Unmute' : 'Mute') : 'Join voice chat'}
          className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg border cursor-pointer transition disabled:opacity-50 ${
            !inVoice
              ? 'bg-slate-900/90 border-slate-700 text-slate-100 hover:bg-slate-800'
              : voice.muted
                ? 'bg-rose-500/90 border-rose-300 text-white'
                : `bg-emerald-500 border-emerald-300 text-slate-950 ${iAmSpeaking ? 'ring-4 ring-emerald-300/60' : ''}`
          }`}
        >
          {inVoice && voice.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>
      </div>

      {open && (
        <aside className="fixed left-16 top-16 bottom-4 w-80 max-w-[calc(100vw-5rem)] z-40 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <span className="text-sm font-bold text-white">Room {gameState.roomCode}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Voice */}
          <section className="px-4 py-3 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5" /> Voice ({voice.members.length})
              </span>
              {inVoice ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={voice.toggleMute}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      voice.muted ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {voice.muted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={voice.leave}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/90 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <PhoneOff className="w-3.5 h-3.5" /> Leave
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={voice.join}
                  disabled={voice.status === 'joining'}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {voice.status === 'joining' ? 'Joining…' : 'Join voice'}
                </button>
              )}
            </div>
            {voice.error && <p className="mt-2 text-xs text-rose-300">{voice.error}</p>}
            {voice.members.length > 0 && (
              <ul className="mt-2 space-y-1">
                {voice.members.map((m) => {
                  const p = playerById.get(m.playerId);
                  const isMe = m.playerId === myId;
                  const peerState = voice.peerStates[m.playerId];
                  const talking = voice.speaking.has(m.playerId) && !m.muted;
                  return (
                    <li key={m.playerId} className="flex items-center gap-2 text-xs">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 transition ${talking ? 'ring-4 ring-emerald-400/50' : ''}`}
                        style={{ backgroundColor: p ? CARD_PALETTE[p.seatColor].main : '#64748b' }}
                      />
                      <span className="text-slate-200 truncate">
                        {p?.name ?? 'Player'}
                        {isMe && ' (You)'}
                      </span>
                      {m.muted && <MicOff className="w-3 h-3 text-rose-300 shrink-0" aria-label="Muted" />}
                      {inVoice && !isMe && peerState !== 'connected' && (
                        <span className={`ml-auto ${peerState === 'failed' ? 'text-rose-300' : 'text-slate-500'}`}>
                          {peerState === 'failed' ? "Can't connect" : 'Connecting…'}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Chat */}
          <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500 text-center mt-6">No messages yet. Say hi!</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="text-sm leading-snug">
                  <span className="font-bold" style={{ color: CARD_PALETTE[m.seatColor].main }}>
                    {m.name}
                    {m.playerId === myId && ' (You)'}
                  </span>
                  <span className="ml-1.5 text-[10px] text-slate-500">
                    {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <p className="text-slate-100 break-words">{m.text}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={send} className="p-3 border-t border-slate-800">
            {chatError && <p className="mb-2 text-xs text-rose-300">{chatError}</p>}
            <div className="flex items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={MAX_CHAT_LENGTH}
                placeholder="Message the table…"
                aria-label="Chat message"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 cursor-pointer"
                aria-label="Send"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </aside>
      )}
    </>
  );
};
