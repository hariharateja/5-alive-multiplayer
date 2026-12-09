import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  History,
  LogOut,
  RotateCcw,
  RotateCw,
  Skull,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { ClientGameState, PlayableCard, PublicPlayer } from '@shared/types';
import { AliveCardTile } from './AliveCardTile';
import { CARD_PALETTE, DrawPileCardBack, GameCard } from './GameCard';

interface TableViewProps {
  gameState: ClientGameState;
  errorMsg: string | null;
  onPlayCard: (cardId: string) => void;
  onLoseLife: () => void;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

const CARD_W = 88; // GameCard size="md" is w-22
const HAND_FAN_HEIGHT = 172;

/**
 * Where card i of n sits in the held-hand fan. Every card is rotated around one
 * shared pivot far below the hand, so the cards trace a gentle circular arc
 * the way they do when held. The radius shrinks to keep the fan inside `width`.
 */
function fanSlot(i: number, n: number, width: number) {
  if (n <= 1) return { x: 0, y: 0, angle: 0 };
  const offset = i - (n - 1) / 2;
  const maxSpread = Math.min(34, 5.5 * (n - 1)); // total arc in degrees
  const step = maxSpread / (n - 1);
  const halfRad = ((maxSpread / 2) * Math.PI) / 180;
  // Leave room for the outer cards' tilted top corners (card is 128px tall).
  const usable = Math.max(width - CARD_W - 2 * 128 * Math.sin(halfRad) - 8, 120) / 2;
  const radius = Math.min(760, usable / Math.sin(halfRad), 65 * (n - 1) / (2 * Math.sin(halfRad)));
  const theta = (offset * step * Math.PI) / 180;
  return {
    x: radius * Math.sin(theta),
    y: radius * (1 - Math.cos(theta)),
    angle: offset * step,
  };
}

export const TableView: React.FC<TableViewProps> = ({
  gameState,
  errorMsg,
  onPlayCard,
  onLoseLife,
  onNextRound,
  onPlayAgain,
  onLeaveRoom,
  onOpenRules,
}) => {
  const [showLog, setShowLog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<PlayableCard | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const [handWidth, setHandWidth] = useState(600);
  useEffect(() => {
    const el = handRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setHandWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [gameState.phase]);

  const me = gameState.players.find((p) => p.id === gameState.myPlayerId);
  const isMyTurn =
    gameState.phase === 'playing' &&
    gameState.currentTurnPlayerId === gameState.myPlayerId;
  const playableSet = useMemo(
    () => new Set(gameState.playableCardIds),
    [gameState.playableCardIds]
  );

  // Order opponents clockwise starting after me
  const opponents: PublicPlayer[] = useMemo(() => {
    const sorted = [...gameState.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = sorted.findIndex((p) => p.id === gameState.myPlayerId);
    if (myIdx === -1) return sorted;
    return [...sorted.slice(myIdx + 1), ...sorted.slice(0, myIdx)];
  }, [gameState.players, gameState.myPlayerId]);

  const currentTurnPlayer = gameState.players.find(
    (p) => p.id === gameState.currentTurnPlayerId
  );
  const roundWinner = gameState.players.find(
    (p) => p.id === gameState.lastRoundWinnerId
  );
  const matchWinner = gameState.players.find((p) => p.id === gameState.winnerId);

  const totalPct = Math.min(100, Math.round((gameState.runningTotal / 21) * 100));
  const totalZone =
    gameState.runningTotal >= 19
      ? 'danger'
      : gameState.runningTotal >= 14
        ? 'caution'
        : 'safe';

  const copyCode = () => {
    navigator.clipboard.writeText(gameState.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen table-felt flex flex-col justify-between overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950/75 backdrop-blur-md border-b border-white/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="font-display font-black text-lg tracking-tight text-white">
            5 <span className="text-amber-400">ALIVE</span>
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-bold tracking-wider text-amber-300 flex items-center gap-1.5 cursor-pointer"
            title="Copy room code"
          >
            <span>{gameState.roomCode}</span>
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold text-slate-200">
            Round {gameState.roundNumber}
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold text-cyan-200"
            title="Current turn direction"
          >
            {gameState.direction === 1 ? (
              <>
                <RotateCw className="w-3.5 h-3.5" /> Clockwise
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" /> Counter-Clockwise
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              showLog
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Feed
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Rule Card
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-200 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </header>

      {/* Main Tabletop Area */}
      <main className="relative flex-1 flex flex-col justify-between max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 gap-4">
        {/* Opponents Row / Grid */}
        <section
          className={`grid gap-2.5 ${
            opponents.length <= 2
              ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto w-full'
              : opponents.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : opponents.length === 4
                  ? 'grid-cols-2 lg:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          }`}
        >
          {opponents.map((opp) => {
            const isTurn =
              gameState.phase === 'playing' &&
              gameState.currentTurnPlayerId === opp.id;
            const palette = CARD_PALETTE[opp.seatColor];

            return (
              <div
                key={opp.id}
                className={`relative rounded-2xl border p-3 transition-all ${
                  opp.eliminated
                    ? 'bg-slate-950/60 border-slate-800/70 opacity-55'
                    : isTurn
                      ? 'bg-slate-900/95 border-amber-400 turn-spotlight'
                      : 'bg-slate-900/75 border-white/10'
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/25"
                      style={{ backgroundColor: palette.main }}
                    />
                    <span className="font-bold text-xs sm:text-sm text-white truncate">
                      {opp.name}
                    </span>
                    {opp.isHost && (
                      <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                    )}
                    {opp.isBot && (
                      <Bot className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    )}
                  </div>

                  {opp.eliminated ? (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold flex items-center gap-1">
                      <Skull className="w-3 h-3" /> OUT
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-bold text-slate-200 shrink-0">
                      {opp.handCount} {opp.handCount === 1 ? 'card' : 'cards'}
                    </span>
                  )}
                </div>

                {/* Alive Cards Row */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    {opp.aliveCards.map((c) => (
                      <AliveCardTile key={c.id} card={c} size="xs" />
                    ))}
                  </div>
                  {!opp.connected && !opp.isBot && (
                    <span className="text-[10px] text-amber-300 font-semibold">
                      Offline
                    </span>
                  )}
                </div>

                {isTurn && (
                  <div className="mt-2 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    Thinking...
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Center Felt Arena: Draw Pile + Running Total + Discard Pile */}
        <section className="flex-1 flex flex-col items-center justify-center py-2">
          <div className="w-full max-w-3xl rounded-3xl bg-slate-950/45 border border-white/10 backdrop-blur-sm p-5 sm:p-7 shadow-2xl">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10">
              {/* Draw Pile */}
              <div className="flex flex-col items-center gap-1.5">
                <DrawPileCardBack count={gameState.drawPileCount} size="lg" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Draw Pile
                </span>
              </div>

              {/* Running Total Dial */}
              <div className="flex flex-col items-center justify-center min-w-[175px]">
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                  Running Total
                </div>
                <div
                  className={`font-display font-black text-6xl sm:text-7xl leading-none tabular-nums transition-colors ${
                    totalZone === 'danger'
                      ? 'text-rose-400 drop-shadow-[0_0_24px_rgba(251,113,133,0.45)]'
                      : totalZone === 'caution'
                        ? 'text-amber-300 drop-shadow-[0_0_20px_rgba(252,211,77,0.35)]'
                        : 'text-emerald-300 drop-shadow-[0_0_20px_rgba(110,231,183,0.3)]'
                  }`}
                >
                  {gameState.runningTotal}
                </div>
                <div className="text-xs font-bold text-slate-400 mt-1">
                  Limit: <span className="text-white">21</span>
                </div>

                {/* Progress Bar */}
                <div className="w-44 h-2.5 rounded-full bg-slate-800 overflow-hidden mt-3 border border-white/10">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      totalZone === 'danger'
                        ? 'bg-gradient-to-r from-amber-400 to-rose-500'
                        : totalZone === 'caution'
                          ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${totalPct}%` }}
                  />
                </div>
              </div>

              {/* Discard Pile */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="relative w-28 h-40 flex items-center justify-center">
                  {gameState.discardPile.length === 0 ? (
                    <div className="w-28 h-40 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-900/40 flex flex-col items-center justify-center text-center p-3">
                      <span className="text-xs font-bold text-slate-500">
                        Discard Pile
                      </span>
                      <span className="text-[10px] text-slate-600 mt-1">
                        Play any card to start!
                      </span>
                    </div>
                  ) : (
                    <>
                      {gameState.discardPile.slice(-3, -1).map((c, idx) => (
                        <div
                          key={c.id}
                          className="absolute inset-0 pointer-events-none opacity-65"
                          style={{
                            transform: `rotate(${idx === 0 ? -7 : 6}deg) translate(${
                              idx === 0 ? -4 : 4
                            }px, 2px)`,
                          }}
                        >
                          <GameCard card={c} size="lg" />
                        </div>
                      ))}
                      {gameState.topDiscard && (
                        <div key={gameState.topDiscard.id} className="relative z-10 card-enter">
                          <GameCard card={gameState.topDiscard} size="lg" />
                        </div>
                      )}
                    </>
                  )}
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Top Discard
                </span>
              </div>
            </div>

            {/* Live Action Banner */}
            <div className="mt-5 pt-3.5 border-t border-white/10 text-center">
              <p className="text-xs sm:text-sm font-medium text-slate-200">
                {gameState.lastActionSummary}
              </p>
              {errorMsg && (
                <p className="mt-1.5 text-xs font-semibold text-rose-300">
                  {errorMsg}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Dock: Your Alive Cards + Your Hand */}
        {me && (
          <section
            className={`rounded-3xl border p-4 sm:p-5 backdrop-blur-md transition-all ${
              isMyTurn
                ? 'bg-slate-900/90 border-amber-400/80 turn-spotlight'
                : 'bg-slate-900/75 border-white/10'
            }`}
          >
            {/* Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full ring-2 ring-white/30"
                    style={{ backgroundColor: CARD_PALETTE[me.seatColor].main }}
                  />
                  <span className="font-display font-bold text-base text-white">
                    {me.name} (You)
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {me.aliveCards.map((c) => (
                    <AliveCardTile key={c.id} card={c} size="sm" />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {me.eliminated ? (
                  <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-200">
                    Eliminated — Spectating
                  </span>
                ) : isMyTurn ? (
                  gameState.mustLoseLife ? (
                    <button
                      type="button"
                      onClick={onLoseLife}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg animate-pulse cursor-pointer"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      Can&apos;t Play Under 21 — Flip 1 Life &amp; Reset to 0
                    </button>
                  ) : (
                    <span className="px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Your Turn — Play a Card
                    </span>
                  )
                ) : (
                  <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-slate-300">
                    {currentTurnPlayer
                      ? `Waiting for ${currentTurnPlayer.name}...`
                      : 'Round Complete'}
                  </span>
                )}
              </div>
            </div>

            {/* Hovered Card Effect Helper */}
            <div className="min-h-[20px] mb-2 text-xs text-slate-300">
              {hoveredCard ? (
                hoveredCard.category === 'wild' ? (
                  <span>
                    <strong className="text-amber-300">{hoveredCard.label}:</strong>{' '}
                    {hoveredCard.description}
                  </span>
                ) : (
                  <span>
                    <strong className="text-cyan-300">
                      Number {hoveredCard.value}:
                    </strong>{' '}
                    {gameState.runningTotal + hoveredCard.value <= 21
                      ? `Raises running total to ${
                          gameState.runningTotal + hoveredCard.value
                        }.`
                      : `Cannot play — ${gameState.runningTotal} + ${hoveredCard.value} = ${
                          gameState.runningTotal + hoveredCard.value
                        } (> 21).`}
                  </span>
                )
              ) : (
                <span className="text-slate-500">
                  {gameState.myHand.length > 0
                    ? `Your hand (${gameState.myHand.length} card${gameState.myHand.length === 1 ? '' : 's'}) — hover any card for details.`
                    : 'Hand is empty!'}
                </span>
              )}
            </div>

            {/* Hand Cards */}
            <div
              ref={handRef}
              className="relative mx-auto mt-2 mb-1"
              style={{ height: HAND_FAN_HEIGHT }}
            >
              {gameState.myHand.map((card, i) => {
                const canPlay = isMyTurn && playableSet.has(card.id);
                const wouldBust =
                  card.category === 'number' &&
                  gameState.runningTotal + card.value > 21;

                const { x, y, angle } = fanSlot(i, gameState.myHand.length, handWidth);
                const isHovered = hoveredCard?.id === card.id;

                return (
                  <div
                    key={card.id}
                    className="absolute bottom-3 transition-transform duration-200 ease-out will-change-transform"
                    style={{
                      left: `calc(50% - ${CARD_W / 2}px)`,
                      transformOrigin: '50% 100%',
                      // Place on the arc, tilt along it, then lift along the
                      // card's own axis when hovered so it slides up out of the hand.
                      transform: `translate(${x}px, ${y}px) rotate(${angle}deg) translateY(${
                        isHovered ? -26 : 0
                      }px)`,
                      zIndex: isHovered ? 50 : i,
                    }}
                    onMouseEnter={() => setHoveredCard(card)}
                    onMouseLeave={() => setHoveredCard(null)}
                  >
                    <GameCard
                      card={card}
                      size="md"
                      playable={canPlay}
                      disabled={isMyTurn && !canPlay}
                      onClick={isMyTurn ? () => onPlayCard(card.id) : undefined}
                    />
                    {isMyTurn && wouldBust && (
                      <div className="absolute -top-2 right-1 px-1.5 py-0.5 rounded bg-rose-600 text-[9px] font-black text-white shadow pointer-events-none">
                        &gt;21
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Slide-over Action Feed */}
      {showLog && (
        <aside className="fixed right-4 top-16 bottom-4 w-80 max-w-[90vw] z-40 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="font-display font-bold text-sm text-white">
              Table Feed
            </span>
            <button
              type="button"
              onClick={() => setShowLog(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {[...gameState.logs].reverse().map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl bg-slate-800/70 border border-slate-700/50 p-2.5 text-slate-200 leading-snug"
              >
                {entry.message}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Round Over Overlay */}
      {gameState.phase === 'round_over' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 shadow-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-black text-white">
              Round {gameState.roundNumber} Complete!
            </h2>
            <p className="text-sm text-slate-300 mt-1.5 mb-5">
              <strong className="text-amber-300">
                {roundWinner?.name ?? 'A player'}
              </strong>{' '}
              emptied their hand! Everyone else flipped 1 A-L-I-V-E card.
            </p>

            <div className="space-y-2 mb-6 text-left">
              {gameState.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl bg-slate-800/70 px-3 py-2"
                >
                  <span
                    className={`text-xs font-bold ${
                      p.eliminated ? 'text-slate-500 line-through' : 'text-white'
                    }`}
                  >
                    {p.name}
                    {p.id === roundWinner?.id ? ' 🏆' : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    {p.aliveCards.map((c) => (
                      <AliveCardTile key={c.id} card={c} size="xs" />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {me?.isHost ? (
              <button
                type="button"
                onClick={onNextRound}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 hover:from-emerald-300 hover:to-cyan-400 text-slate-950 font-black text-sm shadow-lg cursor-pointer"
              >
                Deal Round {gameState.roundNumber + 1}
              </button>
            ) : (
              <div className="text-xs font-semibold text-slate-400">
                Waiting for host to deal Round {gameState.roundNumber + 1}...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {gameState.phase === 'game_over' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-amber-400/50 shadow-2xl p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 flex items-center justify-center mx-auto mb-3 shadow-lg">
              <Trophy className="w-8 h-8" />
            </div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              Last Player ALIVE
            </div>
            <h2 className="font-display text-3xl font-black text-white mt-1">
              {matchWinner?.name ?? 'Champion'} Wins!
            </h2>
            <p className="text-xs text-slate-400 mt-1 mb-5">
              {gameState.lastActionSummary}
            </p>

            <div className="space-y-2 mb-6 text-left">
              {[...gameState.players]
                .sort((a, b) => b.livesRemaining - a.livesRemaining)
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-slate-800/70 px-3 py-2"
                  >
                    <span className="text-xs font-bold text-white">
                      {p.name}
                      {p.id === matchWinner?.id ? ' 👑' : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      {p.aliveCards.map((c) => (
                        <AliveCardTile key={c.id} card={c} size="xs" />
                      ))}
                    </div>
                  </div>
                ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Leave
              </button>
              {me?.isHost && (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-sm cursor-pointer"
                >
                  Play Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
