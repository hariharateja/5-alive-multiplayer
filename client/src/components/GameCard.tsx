import React from 'react';
import type { CardColor, PlayableCard, WildCard } from '@shared/types';

export const CARD_PALETTE: Record<
  CardColor,
  { main: string; light: string; border: string; glow: string }
> = {
  red: {
    main: '#d91c24',
    light: '#ef333b',
    border: '#fca5a5',
    glow: 'rgba(217, 28, 36, 0.45)',
  },
  orange: {
    main: '#ea6b12',
    light: '#f9842c',
    border: '#fdba74',
    glow: 'rgba(234, 107, 18, 0.45)',
  },
  lime: {
    main: '#97c11c',
    light: '#b1d832',
    border: '#d9f99d',
    glow: 'rgba(151, 193, 28, 0.45)',
  },
  cyan: {
    main: '#0896d6',
    light: '#29b1ee',
    border: '#7dd3fc',
    glow: 'rgba(8, 150, 214, 0.45)',
  },
  blue: {
    main: '#12469c',
    light: '#1d5ec4',
    border: '#93c5fd',
    glow: 'rgba(18, 70, 156, 0.45)',
  },
  purple: {
    main: '#5c2d91',
    light: '#763fb5',
    border: '#d8b4fe',
    glow: 'rgba(92, 45, 145, 0.45)',
  },
  magenta: {
    main: '#c9186f',
    light: '#e42c86',
    border: '#f9a8d4',
    glow: 'rgba(201, 24, 111, 0.45)',
  },
};

interface GameCardProps {
  card: PlayableCard;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  disabled?: boolean;
  selected?: boolean;
  onClick?: () => void;
  title?: string;
}

function WildCenterIcon({ card }: { card: WildCard }) {
  switch (card.kind) {
    case 'bomb':
      return (
        <svg viewBox="0 0 100 110" className="w-[74%] h-[74%] drop-shadow">
          {/* Burst behind fuse */}
          <polygon
            points="54,6 61,19 76,12 69,25 82,31 66,34 68,46 56,37 46,45 48,32 34,27 48,22 44,9 53,18"
            fill="#f59e0b"
          />
          <polygon
            points="55,13 60,22 69,18 64,26 73,30 62,32 63,39 55,33 49,38 51,30 42,27 51,23"
            fill="#fde047"
          />
          {/* Fuse */}
          <path
            d="M46 42 Q43 32 52 27"
            fill="none"
            stroke="#ffffff"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Bomb cap */}
          <rect
            x="38"
            y="40"
            width="16"
            height="9"
            rx="2"
            transform="rotate(-18 46 44)"
            fill="#171717"
          />
          {/* Bomb sphere */}
          <circle cx="52" cy="70" r="28" fill="#141416" />
          {/* Gloss highlight */}
          <path
            d="M34 62 A20 20 0 0 1 48 49"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      );

    case 'hand_in_redeal':
      return (
        <svg viewBox="0 0 100 100" className="w-[76%] h-[76%]">
          {/* Fanned cards */}
          <g transform="translate(50 50)">
            <rect x="-24" y="-20" width="28" height="40" rx="4" fill="#e2e8f0" stroke="#1e293b" strokeWidth="2" transform="rotate(-24)" />
            <rect x="-18" y="-21" width="28" height="40" rx="4" fill="#f1f5f9" stroke="#1e293b" strokeWidth="2" transform="rotate(-12)" />
            <rect x="-12" y="-22" width="28" height="40" rx="4" fill="#ffffff" stroke="#1e293b" strokeWidth="2" transform="rotate(2)" />
            <rect x="-6" y="-22" width="30" height="42" rx="4" fill="#ffffff" stroke="#1e293b" strokeWidth="2" transform="rotate(14)" />
          </g>
          {/* Top curved arrow */}
          <path
            d="M30 20 A28 28 0 0 1 76 26"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polygon points="82,30 68,28 77,17" fill="#ffffff" />
          {/* Bottom curved arrow */}
          <path
            d="M70 80 A28 28 0 0 1 24 74"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polygon points="18,70 32,72 23,83" fill="#ffffff" />
        </svg>
      );

    case 'pass_me_by':
      return (
        <svg viewBox="0 0 100 100" className="w-[76%] h-[76%]">
          {/* Person head & shoulders */}
          <circle cx="48" cy="54" r="11" fill="#ffffff" />
          <path
            d="M30 82 C30 68 66 68 66 82 Z"
            fill="#ffffff"
          />
          {/* Arching arrow around player */}
          <path
            d="M23 64 A28 28 0 1 1 74 60"
            fill="none"
            stroke="#ffffff"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <polygon points="81,70 61,62 79,48" fill="#ffffff" />
        </svg>
      );

    case 'skip':
      return (
        <svg viewBox="0 0 100 100" className="w-[76%] h-[76%]">
          <path
            d="M14 42 L54 34 L50 18 L88 45 L62 82 L58 64 L18 72 Z"
            fill="#ffffff"
          />
        </svg>
      );

    case 'reverse':
      return (
        <svg viewBox="0 0 100 100" className="w-[76%] h-[76%]">
          <path
            d="M30 74 L30 44 A20 20 0 0 1 70 44 L70 50"
            fill="none"
            stroke="#ffffff"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <polygon points="70,68 52,44 88,44" fill="#ffffff" />
        </svg>
      );

    case 'draw_1':
    case 'draw_2': {
      const text = card.kind === 'draw_1' ? '+1' : '+2';
      return (
        <svg viewBox="0 0 100 110" className="w-[78%] h-[78%]">
          {/* Stacked deck */}
          <rect
            x="24"
            y="24"
            width="48"
            height="64"
            rx="7"
            fill="#e2e8f0"
            stroke="#0f172a"
            strokeWidth="2.5"
            transform="rotate(-20 48 56) translate(-4 6)"
          />
          <rect
            x="24"
            y="22"
            width="48"
            height="64"
            rx="7"
            fill="#f8fafc"
            stroke="#0f172a"
            strokeWidth="2.5"
            transform="rotate(-20 48 54) translate(-2 3)"
          />
          <g transform="rotate(-20 48 52)">
            <rect
              x="24"
              y="20"
              width="48"
              height="64"
              rx="7"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="2.5"
            />
            <text
              x="48"
              y="60"
              textAnchor="middle"
              fill="#141416"
              fontSize="26"
              fontWeight="900"
              fontFamily="Space Grotesk, Inter, sans-serif"
            >
              {text}
            </text>
          </g>
        </svg>
      );
    }

    case 'eq_0':
    case 'eq_10':
    case 'eq_21': {
      const val = card.kind === 'eq_0' ? '=0' : card.kind === 'eq_10' ? '=10' : '=21';
      return (
        <div
          className="font-display font-black text-white tracking-tighter select-none leading-none"
          style={{
            fontSize: card.kind === 'eq_0' ? '2.25em' : '1.9em',
            transform: 'rotate(-14deg)',
            textShadow: '0 3px 0 rgba(0,0,0,0.4)',
          }}
        >
          {val}
        </div>
      );
    }
  }
}

function CornerBadge({ card }: { card: PlayableCard }) {
  if (card.category === 'number') {
    return (
      <span className="font-display font-black leading-none tracking-tight">
        {card.value}
        {card.value === 6 && (
          <span className="block h-[2px] w-full bg-white rounded-full mt-[1px]" />
        )}
      </span>
    );
  }

  switch (card.kind) {
    case 'eq_0':
      return <span className="font-display font-black leading-none">=0</span>;
    case 'eq_10':
      return <span className="font-display font-black leading-none">=10</span>;
    case 'eq_21':
      return <span className="font-display font-black leading-none">=21</span>;
    case 'draw_1':
      return <span className="font-display font-black leading-none">+1</span>;
    case 'draw_2':
      return <span className="font-display font-black leading-none">+2</span>;
    case 'skip':
      return <span className="font-black leading-none">➔</span>;
    case 'reverse':
      return <span className="font-black leading-none">↶</span>;
    case 'pass_me_by':
      return <span className="font-black leading-none">↷</span>;
    case 'hand_in_redeal':
      return <span className="font-black leading-none">⇄</span>;
    case 'bomb':
      return <span className="leading-none">💣</span>;
  }
}

export const GameCard: React.FC<GameCardProps> = ({
  card,
  size = 'md',
  playable = false,
  disabled = false,
  selected = false,
  onClick,
  title,
}) => {
  const palette = CARD_PALETTE[card.color];

  const sizeClasses =
    size === 'sm'
      ? 'w-14 h-20 rounded-lg p-[3px] text-[10px]'
      : size === 'lg'
        ? 'w-28 h-40 rounded-2xl p-[6px] text-sm'
        : 'w-22 h-32 rounded-xl p-[5px] text-xs';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || disabled}
      title={
        title ??
        (card.category === 'wild'
          ? `${card.label}: ${card.description}`
          : `Number ${card.value}`)
      }
      className={`relative shrink-0 bg-white select-none transition-all duration-150 ${sizeClasses} ${
        playable
          ? 'cursor-pointer hover:-translate-y-3 hover:scale-105 active:scale-95 ring-2 ring-amber-300/80'
          : onClick && disabled
            ? 'cursor-not-allowed opacity-45 grayscale-[35%]'
            : onClick
              ? 'cursor-pointer hover:-translate-y-1'
              : 'cursor-default'
      } ${selected ? '-translate-y-3 ring-4 ring-yellow-300' : ''}`}
      style={{
        boxShadow: playable
          ? `0 10px 24px -4px ${palette.glow}, 0 4px 10px rgba(0,0,0,0.45)`
          : '0 6px 14px rgba(0,0,0,0.45)',
      }}
    >
      {/* Inner card canvas */}
      <div
        className="relative w-full h-full rounded-[inherit] overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: palette.main }}
      >
        {/* Top-right lighter geometric facet */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(155deg, ${palette.light} 0%, ${palette.light} 38%, transparent 38.5%)`,
          }}
        />

        {/* Diagonal black halftone shadow stripe (matches Hasbro 2021 5 Alive) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            clipPath: 'polygon(0 45%, 72% 18%, 100% 62%, 58% 100%, 0 100%)',
            backgroundColor: '#141416',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1.2px)',
            backgroundSize: '5px 5px',
          }}
        />

        {/* Top-left corner badge */}
        <div className="absolute top-1.5 left-1.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] z-10">
          <CornerBadge card={card} />
        </div>

        {/* Bottom-right corner badge (upside down) */}
        <div className="absolute bottom-1.5 right-1.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] rotate-180 z-10">
          <CornerBadge card={card} />
        </div>

        {/* Center artwork */}
        <div className="relative z-10 flex flex-col items-center justify-center w-full h-full">
          {card.category === 'number' ? (
            <div
              className="font-display font-black text-white leading-none flex flex-col items-center"
              style={{
                fontSize: size === 'sm' ? '1.75rem' : size === 'lg' ? '3.5rem' : '2.7rem',
                transform: 'rotate(-10deg)',
                textShadow: '0 4px 0 rgba(0,0,0,0.45)',
              }}
            >
              <span>{card.value}</span>
              {card.value === 6 && (
                <span className="block h-[3px] w-7 bg-white rounded-full -mt-1" />
              )}
            </div>
          ) : (
            <WildCenterIcon card={card} />
          )}
        </div>

        {/* Subtle label pill on bottom-left for non-numeric wilds in larger sizes */}
        {card.category === 'wild' && size !== 'sm' && (
          <div className="absolute bottom-1 left-1.5 z-10 px-1 py-0.5 rounded bg-black/55 text-[8px] font-bold uppercase tracking-wider text-white/90">
            {card.shortLabel}
          </div>
        )}
      </div>
    </button>
  );
};

export const DrawPileCardBack: React.FC<{ count: number; size?: 'md' | 'lg' }> = ({
  count,
  size = 'lg',
}) => {
  const sizeClasses =
    size === 'lg' ? 'w-28 h-40 rounded-2xl p-[6px]' : 'w-20 h-28 rounded-xl p-[4px]';

  return (
    <div
      className={`relative bg-white select-none shadow-2xl ${sizeClasses}`}
      title={`${count} cards remaining in Draw Pile`}
    >
      <div
        className="relative w-full h-full rounded-[inherit] overflow-hidden flex flex-col items-center justify-center"
        style={{
          background: 'linear-gradient(155deg, #27272a 0%, #111113 55%, #09090b 100%)',
        }}
      >
        <div
          className="font-display font-black text-white leading-none tracking-tighter"
          style={{
            fontSize: size === 'lg' ? '3.4rem' : '2.2rem',
            transform: 'skewX(-8deg)',
          }}
        >
          5
        </div>
        <div
          className="font-display font-black text-white tracking-wider leading-none -mt-1"
          style={{
            fontSize: size === 'lg' ? '1.15rem' : '0.8rem',
            transform: 'skewX(-8deg)',
          }}
        >
          ALIVE
        </div>
        {/* Rainbow accent stripe from photo 4 */}
        <div
          className="w-4/5 h-1.5 rounded-full mt-1.5"
          style={{
            background:
              'linear-gradient(90deg, #ef4444, #f97316, #eab308, #84cc16, #06b6d4, #8b5cf6, #ec4899)',
          }}
        />
        <div className="mt-2 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-slate-200 border border-white/15">
          {count} left
        </div>
      </div>
    </div>
  );
};
