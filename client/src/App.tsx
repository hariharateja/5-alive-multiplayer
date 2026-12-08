import React, { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientGameState, SeatColor } from '@shared/types';
import { LobbyView } from './components/LobbyView';
import { TableView } from './components/TableView';
import { RuleCardModal } from './components/RuleCardModal';

const SESSION_KEY = 'five_alive_session';

interface SavedSession {
  roomCode: string;
  sessionToken: string;
}

export const App: React.FC = () => {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    const envServerUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
    const socketUrl = envServerUrl?.trim()
      ? envServerUrl.trim()
      : window.location.port === '5173'
        ? `${window.location.protocol}//${window.location.hostname}:3001`
        : undefined;
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setErrorMsg(null);

      // Attempt automatic session restore on refresh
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
      setConnected(false);
    });

    socket.on('game_state', (state: ClientGameState) => {
      setGameState(state);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const showError = (msg?: string) => {
    if (!msg) return;
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const handleCreateRoom = (playerName: string) => {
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
    socketRef.current?.emit('leave_room');
    sessionStorage.removeItem(SESSION_KEY);
    setGameState(null);
    setErrorMsg(null);
  };

  const handleAddBot = () => {
    socketRef.current?.emit('add_bot', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handleRemovePlayer = (targetPlayerId: string) => {
    socketRef.current?.emit(
      'remove_player',
      { targetPlayerId },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleSelectColor = (color: SeatColor) => {
    socketRef.current?.emit(
      'select_color',
      { color },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleStartGame = () => {
    socketRef.current?.emit('start_game', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handlePlayCard = (cardId: string) => {
    socketRef.current?.emit(
      'play_card',
      { cardId },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) showError(res.error);
      }
    );
  };

  const handleLoseLife = () => {
    socketRef.current?.emit('lose_life', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  const handleNextRound = () => {
    socketRef.current?.emit('next_round', (res: { ok: boolean; error?: string }) => {
      if (!res.ok) showError(res.error);
    });
  };

  return (
    <>
      {!gameState || gameState.phase === 'lobby' ? (
        <LobbyView
          gameState={gameState}
          connected={connected}
          errorMsg={errorMsg}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onAddBot={handleAddBot}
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

      <RuleCardModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
};

export default App;
