import React, { useState } from 'react';
import {
  Bot,
  BookOpen,
  Copy,
  Check,
  Crown,
  LogOut,
  Play,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { SEAT_COLORS } from '@shared/deck';
import type { BotDifficulty, ClientGameState, SeatColor } from '@shared/types';
import { AliveCardTile } from './AliveCardTile';
import { CARD_PALETTE } from './GameCard';

const DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'hard'];

const DIFFICULTY_STYLE: Record<BotDifficulty, { label: string; className: string; hint: string }> = {
  easy: {
    label: 'EASY',
    className: 'bg-emerald-500/20 text-emerald-300',
    hint: 'Plays a random legal card',
  },
  medium: {
    label: 'MEDIUM',
    className: 'bg-cyan-500/20 text-cyan-300',
    hint: 'Plays its highest number card',
  },
  hard: {
    label: 'HARD',
    className: 'bg-rose-500/20 text-rose-300',
    hint: 'Thinks ahead by playing out the rest of the round',
  },
};

function nextDifficulty(d: BotDifficulty): BotDifficulty {
  return DIFFICULTIES[(DIFFICULTIES.indexOf(d) + 1) % DIFFICULTIES.length];
}

interface LobbyViewProps {
  gameState: ClientGameState | null;
  serverStatus: 'connected' | 'connecting' | 'unconfigured';
  errorMsg: string | null;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (roomCode: string, name: string) => void;
  onStartLocalMatch: (name: string) => void;
  onAddBot: (difficulty: BotDifficulty) => void;
  onSetBotDifficulty: (botId: string, difficulty: BotDifficulty) => void;
  onRemovePlayer: (playerId: string) => void;
  onSelectColor: (color: SeatColor) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  gameState,
  serverStatus,
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onStartLocalMatch,
  onAddBot,
  onSetBotDifficulty,
  onRemovePlayer,
  onSelectColor,
  onStartGame,
  onLeaveRoom,
  onOpenRules,
}) => {
  const [playerName, setPlayerName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [newBotDifficulty, setNewBotDifficulty] = useState<BotDifficulty>('medium');

  const connected = serverStatus === 'connected';

  if (!gameState) {
    return (
      <div className="min-h-screen table-felt flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-xl">
          {/* Logo Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-amber-300 mb-4">
              <span
                className={`w-2 h-2 rounded-full ${
                  serverStatus === 'connected'
                    ? 'bg-emerald-400'
                    : serverStatus === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-cyan-400'
                }`}
              />
              {serverStatus === 'connected'
                ? 'Online Multiplayer Server Connected'
                : serverStatus === 'connecting'
                  ? 'Connecting to online server...'
                  : 'Instant Browser Mode Ready (Online Server Not Configured)'}
            </div>

            <div className="inline-block bg-slate-900/90 border-2 border-white/20 rounded-2xl px-7 py-4 shadow-2xl mb-3">
              <div className="font-display font-black text-5xl sm:text-6xl tracking-tight text-white leading-none">
                5 <span className="text-amber-400">ALIVE</span>
              </div>
              <div
                className="h-2 w-full rounded-full mt-2"
                style={{
                  background:
                    'linear-gradient(90deg, #ef4444, #f97316, #84cc16, #06b6d4, #8b5cf6, #ec4899)',
                }}
              />
            </div>
            <p className="text-slate-300 text-sm max-w-md mx-auto">
              Real-time 2–6 player multiplayer card game. Keep the count at 21 or below,
              protect your 5 A-L-I-V-E hearts, and outlast the table!
            </p>
          </div>

          {/* Join / Create Card */}
          <div className="rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-700/70 shadow-2xl p-6 space-y-5">
            {errorMsg && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs font-medium text-rose-200">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Your Player Name
              </label>
              <input
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="e.g. Hari"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {/* Instant Solo vs AI Bots Mode */}
            <div className="rounded-xl bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-blue-500/15 border border-emerald-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
                  <Bot className="w-4 h-4 text-emerald-300" />
                  Play vs AI Bots (Instant)
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Start a 2–6 player match right in your browser — works offline too.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartLocalMatch(playerName.trim() || 'Hari')}
                className="shrink-0 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Solo
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-1">
              {/* Create Room */}
              <div className="rounded-xl bg-slate-800/50 border border-slate-700/60 p-4 flex flex-col justify-between">
                <div>
                  <h3 className="font-display font-bold text-white text-base mb-1">
                    Host Online Table
                  </h3>
                  <p className="text-xs text-slate-400 mb-4">
                    Get a 5-letter room code for up to 6 players (humans or AI bots).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!connected || !playerName.trim()}
                  onClick={() => onCreateRoom(playerName)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-lg"
                >
                  <Plus className="w-4 h-4" />
                  Create Room
                </button>
              </div>

              {/* Join Room */}
              <div className="rounded-xl bg-slate-800/50 border border-slate-700/60 p-4 flex flex-col justify-between">
                <div>
                  <h3 className="font-display font-bold text-white text-base mb-1">
                    Join With Code
                  </h3>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ROOM CODE"
                    className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-center font-display font-bold tracking-widest uppercase text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-400 mb-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={!connected || !playerName.trim() || joinCode.trim().length < 4}
                  onClick={() => onJoinRoom(joinCode, playerName)}
                  className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-lg"
                >
                  <Users className="w-4 h-4" />
                  Join Table
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-slate-800">
              <span className="text-xs text-slate-400">
                108 Cards • 47 Number • 30 Wild • 30 Alive • 1 Rule
              </span>
              <button
                type="button"
                onClick={onOpenRules}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                View Rule Card
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Inside Room Lobby
  const me = gameState.players.find((p) => p.id === gameState.myPlayerId);
  const isHost = Boolean(me?.isHost);
  const usedColors = new Set(gameState.players.map((p) => p.seatColor));

  const copyCode = () => {
    navigator.clipboard.writeText(gameState.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen table-felt flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 shadow-2xl p-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Room Lobby ({gameState.players.length}/6 Seats)
            </div>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="font-display text-3xl font-black tracking-widest text-amber-400">
                {gameState.roomCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenRules}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              Rules
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 hover:text-rose-200 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs font-medium text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Color Set Picker */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-800/50 border border-slate-700/60 px-4 py-3">
          <span className="text-xs font-semibold text-slate-300">
            Choose Your A-L-I-V-E Color Set:
          </span>
          <div className="flex items-center gap-2">
            {SEAT_COLORS.map((color) => {
              const isMine = me?.seatColor === color;
              const isTaken = usedColors.has(color) && !isMine;
              return (
                <button
                  key={color}
                  type="button"
                  disabled={isTaken}
                  onClick={() => onSelectColor(color)}
                  title={isTaken ? `${color} (taken)` : `Select ${color}`}
                  className={`w-7 h-7 rounded-full border-2 transition ${
                    isMine
                      ? 'border-white scale-110 ring-2 ring-amber-300'
                      : isTaken
                        ? 'border-slate-700 opacity-25 cursor-not-allowed'
                        : 'border-white/40 hover:scale-110 cursor-pointer'
                  }`}
                  style={{ backgroundColor: CARD_PALETTE[color].main }}
                />
              );
            })}
          </div>
        </div>

        {/* 6 Player Seats */}
        <div className="grid sm:grid-cols-2 gap-3 mb-6">
          {Array.from({ length: 6 }).map((_, idx) => {
            const player = gameState.players[idx];
            if (!player) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="rounded-xl border border-dashed border-slate-700/70 bg-slate-950/30 p-3.5 flex items-center justify-between text-slate-500"
                >
                  <span className="text-xs font-medium">Seat {idx + 1} — Waiting for player...</span>
                  {isHost && idx === gameState.players.length && (
                    <button
                      type="button"
                      onClick={() => onAddBot(newBotDifficulty)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      + AI Bot
                    </button>
                  )}
                </div>
              );
            }

            const isMe = player.id === gameState.myPlayerId;
            return (
              <div
                key={player.id}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                  isMe
                    ? 'bg-slate-800/80 border-amber-400/50'
                    : 'bg-slate-800/45 border-slate-700/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: CARD_PALETTE[player.seatColor].main }}
                    />
                    <span className="font-bold text-sm text-white truncate">
                      {player.name}
                      {isMe && ' (You)'}
                    </span>
                    {player.isHost && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    {player.isBot && (
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        BOT
                      </span>
                    )}
                    {player.isBot && (() => {
                      const level = player.botDifficulty ?? 'medium';
                      const style = DIFFICULTY_STYLE[level];
                      return isHost ? (
                        <button
                          type="button"
                          onClick={() => onSetBotDifficulty(player.id, nextDifficulty(level))}
                          title={`${style.hint}. Click to change difficulty.`}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer hover:brightness-125 ${style.className}`}
                        >
                          {style.label}
                        </button>
                      ) : (
                        <span
                          title={style.hint}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${style.className}`}
                        >
                          {style.label}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="flex items-center gap-1 mt-2">
                    {player.aliveCards.map((c) => (
                      <AliveCardTile key={c.id} card={c} size="xs" />
                    ))}
                  </div>
                </div>

                {isHost && !isMe && (
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(player.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    title="Remove from lobby"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <div className="text-xs text-slate-400">
            {gameState.players.length < 2
              ? 'Need at least 2 players (or add an AI Bot) to start.'
              : isHost
                ? 'Ready to deal 10 cards to each player!'
                : 'Waiting for host to start the game...'}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHost && gameState.players.length < 6 && (
              <div
                role="radiogroup"
                aria-label="Difficulty for new bots"
                className="flex items-center rounded-xl bg-slate-900/70 border border-slate-700 p-1"
              >
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={newBotDifficulty === d}
                    onClick={() => setNewBotDifficulty(d)}
                    title={DIFFICULTY_STYLE[d].hint}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                      newBotDifficulty === d
                        ? DIFFICULTY_STYLE[d].className
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {DIFFICULTY_STYLE[d].label}
                  </button>
                ))}
              </div>
            )}
            {isHost && gameState.players.length < 6 && (
              <button
                type="button"
                onClick={() => onAddBot(newBotDifficulty)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                Add AI Bot
              </button>
            )}
            {isHost && (
              <button
                type="button"
                disabled={gameState.players.length < 2}
                onClick={onStartGame}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 hover:from-emerald-300 hover:to-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-sm flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Match
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
