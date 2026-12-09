import React, { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { BotDifficulty, ClientGameState, SeatColor } from '@shared/types';
import {
  addBotToRoom,
  setBotDifficulty,
  changeSeatColor,
  createRoom,
  forfeitTurnLoseLife,
  playCard,
  removePlayerFromLobby,
  startGame,
  startNextRound,
  toClientGameState,
  type RoomState,
} from '../../server/gameEngine';
import { botThinkDelayMs, chooseBotCard } from '../../server/bot';
import { LobbyView } from './components/LobbyView';
import { TableView } from './components/TableView';
import { RuleCardModal } from './components/RuleCardModal';
import { CommsDock } from './components/CommsDock';

const SESSION_KEY = 'five_alive_session';
const LOCAL_PLAYER_ID = 'local-p1';

interface SavedSession {
  roomCode: string;
  sessionToken: string;
}

export const App: React.FC = () => {
  const socketRef = useRef<Socket | null>(null);
  const localRoomRef = useRef<RoomState | null>(null);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [serverStatus, setServerStatus] = useState<
    'connected' | 'connecting' | 'unconfigured'
  >('connecting');
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const syncLocalState = () => {
    if (!localRoomRef.current) return;
    setGameState(toClientGameState(localRoomRef.current, LOCAL_PLAYER_ID));
  };

  useEffect(() => {
    const envServerUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    let socketUrl: string | undefined;
    if (envServerUrl?.trim()) {
      socketUrl = envServerUrl.trim();
    } else if (window.location.port === '5173') {
      socketUrl = `${window.location.protocol}//${window.location.hostname}:3001`;
    } else if (!isLocalhost && window.location.hostname.endsWith('.vercel.app')) {
      // Static Vercel deployment without VITE_SERVER_URL configured yet
      setServerStatus('unconfigured');
      return;
    }
    // Otherwise (e.g. served by the Node server on Render) connect same-origin.

    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setServerStatus('connected');
      setErrorMsg(null);

      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const saved: SavedSession = JSON.parse(raw);
          if (saved.roomCode && saved.sessionToken) {
            socket.emit(
              'rejoin_room',
              saved,
              (res: { ok: boolean; error?: string }) => {
                if (!res?.ok) {
                  sessionStorage.removeItem(SESSION_KEY);
                }
              }
            );
          }
        }
      } catch {
        sessionStorage.removeItem(SESSION_KEY);
      }
    });

    socket.on('disconnect', () => {
      setServerStatus('connecting');
    });

    socket.on('connect_error', () => {
      setServerStatus('connecting');
    });

    socket.on('game_state', (state: ClientGameState) => {
      setIsLocalMode(false);
      localRoomRef.current = null;
      setGameState(state);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Drive AI bot turns automatically when in Local / Offline browser mode
  useEffect(() => {
    if (!isLocalMode || !localRoomRef.current || !gameState) return;
    const room = localRoomRef.current;
    if (room.phase !== 'playing' || !room.currentTurnPlayerId) return;

    const currentPlayer = room.players.find(
      (p) => p.id === room.currentTurnPlayerId
    );
    if (!currentPlayer || !currentPlayer.isBot || currentPlayer.eliminated) {
      return;
    }

    const timer = window.setTimeout(() => {
      const latestRoom = localRoomRef.current;
      if (
        !latestRoom ||
        latestRoom.phase !== 'playing' ||
        latestRoom.currentTurnPlayerId !== currentPlayer.id
      ) {
        return;
      }

      const cardId = chooseBotCard(latestRoom, currentPlayer.id);
      if (cardId) {
        playCard(latestRoom, currentPlayer.id, cardId);
      } else {
        forfeitTurnLoseLife(latestRoom, currentPlayer.id);
      }
      syncLocalState();
    }, botThinkDelayMs(room, currentPlayer.id));

    return () => window.clearTimeout(timer);
  }, [isLocalMode, gameState]);

  const showError = (msg?: string) => {
    if (!msg) return;
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const handleStartLocalMatch = (playerName: string) => {
    const room = createRoom('SOLO', playerName, LOCAL_PLAYER_ID, 'local-tok');
    // Pre-add 5 AI bots for an instant full 6-player table (user can remove any in lobby)
    for (let i = 0; i < 5; i++) {
      addBotToRoom(room, LOCAL_PLAYER_ID);
    }
    localRoomRef.current = room;
    setIsLocalMode(true);
    setErrorMsg(null);
    syncLocalState();
  };

  const handleCreateRoom = (playerName: string) => {
    setIsLocalMode(false);
    socketRef.current?.emit(
      'create_room',
      { playerName },
      (res: {
        ok: boolean;
        roomCode?: string;
        sessionToken?: string;
        error?: string;
      }) => {
        if (!res.ok) {
          showError(res.error);
          return;
        }
        if (res.roomCode && res.sessionToken) {
          sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify({
              roomCode: res.roomCode,
              sessionToken: res.sessionToken,
            })
          );
        }
      }
    );
  };

  const handleJoinRoom = (roomCode: string, playerName: string) => {
    setIsLocalMode(false);
    socketRef.current?.emit(
      'join_room',
      { roomCode, playerName },
      (res: {
        ok: boolean;
        roomCode?: string;
        sessionToken?: string;
        error?: string;
      }) => {
        if (!res.ok) {
          showError(res.error);
          return;
        }
        if (res.roomCode && res.sessionToken) {
          sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify({
              roomCode: res.roomCode,
              sessionToken: res.sessionToken,
            })
          );
        }
      }
    );
  };

  const handleLeaveRoom = () => {
    if (isLocalMode) {
      localRoomRef.current = null;
      setIsLocalMode(false);
      setGameState(null);
      setErrorMsg(null);
      return;
    }
    socketRef.current?.emit('leave_room');
    sessionStorage.removeItem(SESSION_KEY);
    setGameState(null);
    setErrorMsg(null);
  };

  const handleAddBot = (difficulty: BotDifficulty) => {
    if (isLocalMode && localRoomRef.current) {
      const res = addBotToRoom(localRoomRef.current, LOCAL_PLAYER_ID, difficulty);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit('add_bot', { difficulty }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handleSetBotDifficulty = (botId: string, difficulty: BotDifficulty) => {
    if (isLocalMode && localRoomRef.current) {
      const res = setBotDifficulty(localRoomRef.current, LOCAL_PLAYER_ID, botId, difficulty);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit(
      'set_bot_difficulty',
      { botId, difficulty },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleRemovePlayer = (targetPlayerId: string) => {
    if (isLocalMode && localRoomRef.current) {
      removePlayerFromLobby(localRoomRef.current, targetPlayerId);
      syncLocalState();
      return;
    }
    socketRef.current?.emit(
      'remove_player',
      { targetPlayerId },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleSelectColor = (color: SeatColor) => {
    if (isLocalMode && localRoomRef.current) {
      const res = changeSeatColor(localRoomRef.current, LOCAL_PLAYER_ID, color);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit(
      'select_color',
      { color },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleStartGame = () => {
    if (isLocalMode && localRoomRef.current) {
      const res = startGame(localRoomRef.current, LOCAL_PLAYER_ID);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit('start_game', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handlePlayCard = (cardId: string) => {
    if (isLocalMode && localRoomRef.current) {
      const res = playCard(localRoomRef.current, LOCAL_PLAYER_ID, cardId);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit(
      'play_card',
      { cardId },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleLoseLife = () => {
    if (isLocalMode && localRoomRef.current) {
      const res = forfeitTurnLoseLife(localRoomRef.current, LOCAL_PLAYER_ID);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit('lose_life', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handleNextRound = () => {
    if (isLocalMode && localRoomRef.current) {
      const res = startNextRound(localRoomRef.current, LOCAL_PLAYER_ID);
      if (!res.ok) showError(res.error);
      syncLocalState();
      return;
    }
    socketRef.current?.emit('next_round', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  return (
    <>
      {!gameState || gameState.phase === 'lobby' ? (
        <LobbyView
          gameState={gameState}
          serverStatus={serverStatus}
          errorMsg={errorMsg}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onStartLocalMatch={handleStartLocalMatch}
          onAddBot={handleAddBot}
          onSetBotDifficulty={handleSetBotDifficulty}
          onRemovePlayer={handleRemovePlayer}
          onSelectColor={handleSelectColor}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onOpenRules={() => setRulesOpen(true)}
        />
      ) : (
        <TableView
          gameState={gameState}
          errorMsg={errorMsg}
          onPlayCard={handlePlayCard}
          onLoseLife={handleLoseLife}
          onNextRound={handleNextRound}
          onPlayAgain={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {!isLocalMode && gameState && socketRef.current && (
        <CommsDock key={gameState.roomCode} socket={socketRef.current} gameState={gameState} />
      )}

      <RuleCardModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
};

export default App;
