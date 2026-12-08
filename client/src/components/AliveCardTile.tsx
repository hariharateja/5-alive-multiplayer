import React from 'react';
import type { AliveCard } from '@shared/types';
import { CARD_PALETTE } from './GameCard';

interface AliveCardTileProps {
  card: AliveCard;
  size?: 'xs' | 'sm' | 'md';
}

export const AliveCardTile: React.FC<AliveCardTileProps> = ({
  card,
  size = 'sm',
}) => {
  const palette = CARD_PALETTE[card.setColor];

  const sizeClass =
    size === 'xs'
      ? 'w-6 h-8 rounded-[5px] p-[1.5px]'
      : size === 'md'
        ? 'w-12 h-16 rounded-lg p-[2.5px]'
        : 'w-8 h-11 rounded-md p-[2px]';

  if (card.alive) {
    return (
      <div
        className={`relative bg-white shadow-md shrink-0 transition-transform duration-300 ${sizeClass}`}
        title={`Alive (${card.letter}) — Heart`}
      >
        <div
          className="relative w-full h-full rounded-[inherit] overflow-hidden flex items-center justify-center"
          style={{ backgroundColor: palette.main }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              clipPath: 'polygon(0 52%, 100% 34%, 100% 100%, 0 100%)',
              backgroundColor: '#141416',
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.12) 0.8px, transparent 1px)',
              backgroundSize: '4px 4px',
            }}
          />
          {/* Heart */}
          <svg
            viewBox="0 0 24 24"
            className="relative z-10 w-[62%] h-[62%] fill-white drop-shadow"
          >
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </svg>
          {/* Letter badge */}
          <span
            className={`absolute bottom-0.5 left-1 z-10 font-black text-white/90 leading-none ${
              size === 'xs' ? 'text-[7px]' : size === 'md' ? 'text-[10px]' : 'text-[8px]'
            }`}
          >
            {card.letter}
          </span>
        </div>
      </div>
    );
  }

  // Face-down Skull card (matches photos 2, 3, 4)
  return (
    <div
      className={`relative bg-slate-200/85 shadow-inner shrink-0 opacity-85 ${sizeClass}`}
      title={`Lost Life (${card.letter}) — Skull`}
    >
      <div
        className="relative w-full h-full rounded-[inherit] overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: '#1c1d21' }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            clipPath: 'polygon(0 52%, 100% 34%, 100% 100%, 0 100%)',
            backgroundColor: '#0e0f12',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.08) 0.8px, transparent 1px)',
            backgroundSize: '4px 4px',
          }}
        />
        {/* Skull SVG */}
        <svg
          viewBox="0 0 24 24"
          className="relative z-10 w-[62%] h-[62%] fill-slate-100"
        >
          <path d="M12 2C7.03 2 3 5.8 3 10.5c0 2.9 1.54 5.46 3.9 6.98V20c0 .55.45 1 1 1h8.2c.55 0 1-.45 1-1v-2.52C19.46 15.96 21 13.4 21 10.5 21 5.8 16.97 2 12 2zm-3 10.5a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zm3 3-1.2-1.8h2.4L12 15.5zm3-3a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5z" />
        </svg>
        <span
          className={`absolute bottom-0.5 left-1 z-10 font-black text-slate-500 leading-none ${
            size === 'xs' ? 'text-[7px]' : size === 'md' ? 'text-[10px]' : 'text-[8px]'
          }`}
        >
          {card.letter}
        </span>
      </div>
    </div>
  );
};
