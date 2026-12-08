export type CardColor =
  | 'red'
  | 'orange'
  | 'lime'
  | 'cyan'
  | 'blue'
  | 'purple'
  | 'magenta';

export type SeatColor = 'red' | 'orange' | 'lime' | 'cyan' | 'purple' | 'magenta';

export type WildKind =
  | 'bomb'
  | 'hand_in_redeal'
  | 'pass_me_by'
  | 'skip'
  | 'reverse'
  | 'eq_0'
  | 'eq_10'
  | 'eq_21'
  | 'draw_1'
  | 'draw_2';

export interface NumberCard {
  id: string;
  category: 'number';
  value: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  color: CardColor;
  label: string;
}

export interface WildCard {
  id: string;
  category: 'wild';
  kind: WildKind;
  color: CardColor;
  label: string;
  shortLabel: string;
  description: string;
}

export type PlayableCard = NumberCard | WildCard;

export type AliveLetter = 'A' | 'L' | 'I' | 'V' | 'E';

export interface AliveCard {
  id: string;
  category: 'alive';
  setColor: SeatColor;
  letter: AliveLetter;
  alive: boolean; // true = Heart face-up, false = Skull face-down
}

export interface RuleCard {
  id: string;
  category: 'rule';
  title: string;
  totalCards: 108;
}

export type AnyDeckCard = PlayableCard | AliveCard | RuleCard;

export type TurnDirection = 1 | -1; // 1 = clockwise, -1 = counter-clockwise

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type GamePhase = 'lobby' | 'playing' | 'round_over' | 'game_over';

export interface PublicPlayer {
  id: string;
  name: string;
  seatIndex: number;
  seatColor: SeatColor;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  connected: boolean;
  eliminated: boolean;
  handCount: number;
  aliveCards: AliveCard[];
  livesRemaining: number;
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  type: 'play' | 'wild' | 'penalty' | 'round' | 'system' | 'win';
  message: string;
  actorId?: string;
  actorColor?: SeatColor;
  card?: PlayableCard;
}

export interface ClientGameState {
  roomCode: string;
  phase: GamePhase;
  roundNumber: number;
  runningTotal: number;
  direction: TurnDirection;
  currentTurnPlayerId: string | null;
  winnerId: string | null;
  lastRoundWinnerId: string | null;
  lastActionSummary: string;
  drawPileCount: number;
  discardPile: PlayableCard[]; // top card is last element (we send top few or all for visuals)
  topDiscard: PlayableCard | null;
  players: PublicPlayer[];
  myPlayerId: string;
  myHand: PlayableCard[];
  playableCardIds: string[];
  mustLoseLife: boolean;
  logs: GameLogEntry[];
}

export interface RoomSummary {
  roomCode: string;
  playerCount: number;
  maxPlayers: 6;
  phase: GamePhase;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  seatColor: SeatColor;
  text: string;
  timestamp: number;
}

export interface VoiceMember {
  playerId: string;
  muted: boolean;
}

/** WebRTC signalling payload relayed by the server between two voice members. */
export type VoiceSignal =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'candidate'; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } };

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}
