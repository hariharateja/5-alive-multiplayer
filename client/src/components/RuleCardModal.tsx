import React from 'react';
import { X, BookOpen } from 'lucide-react';
import { NUMBER_CARD_COUNTS, WILD_CARD_SPECS } from '@shared/deck';

interface RuleCardModalProps {
  open: boolean;
  onClose: () => void;
}

export const RuleCardModal: React.FC<RuleCardModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-6 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 via-amber-400 to-cyan-500 flex items-center justify-center text-slate-950 font-black">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                5 ALIVE — Official Rule Card (Card #108)
              </h2>
              <p className="text-xs text-slate-400">
                Complete 108-card deck &amp; Hasbro 5 Alive rules
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            aria-label="Close rules"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-5 text-sm">
          {/* Core Rules */}
          <div className="space-y-4">
            <section className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-4">
              <h3 className="font-display font-bold text-amber-300 mb-2">
                Core Gameplay
              </h3>
              <ul className="space-y-1.5 text-slate-300 text-xs leading-relaxed">
                <li>• Each player starts with <strong>5 A-L-I-V-E Heart cards</strong> and a <strong>10-card hand</strong>.</li>
                <li>• On your turn, play 1 card onto the discard pile.</li>
                <li>• <strong>Stay at or under 21:</strong> Number cards add to the running total and cannot push it past 21.</li>
                <li>• <strong>Can&apos;t play under 21?</strong> Flip 1 Alive card to a Skull, reset the running total to <strong>0</strong>, and pass the turn.</li>
                <li>• <strong>Going Out:</strong> Empty your hand to win the round — all other active players flip 1 Alive card!</li>
                <li>• <strong>Last Player Alive:</strong> Lose all 5 lives and you&apos;re eliminated. Last survivor wins!</li>
              </ul>
            </section>

            <section className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-4">
              <h3 className="font-display font-bold text-cyan-300 mb-2">
                Complete 108-Card Inventory
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-700/50">
                  <div className="text-slate-400">Number Cards</div>
                  <div className="font-display text-lg font-bold text-white">47</div>
                </div>
                <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-700/50">
                  <div className="text-slate-400">Wild Cards</div>
                  <div className="font-display text-lg font-bold text-white">30</div>
                </div>
                <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-700/50">
                  <div className="text-slate-400">Alive Cards (6×5)</div>
                  <div className="font-display text-lg font-bold text-white">30</div>
                </div>
                <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-700/50">
                  <div className="text-slate-400">Rule Card</div>
                  <div className="font-display text-lg font-bold text-white">1</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {NUMBER_CARD_COUNTS.map((n) => (
                  <span
                    key={n.value}
                    className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-200 font-semibold"
                  >
                    #{n.value}: ×{n.count}
                  </span>
                ))}
              </div>
            </section>
          </div>

          {/* Wild Card Guide */}
          <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-4">
            <h3 className="font-display font-bold text-fuchsia-300 mb-2.5">
              Special / Wild Cards (30 Total)
            </h3>
            <div className="space-y-2 text-xs">
              {WILD_CARD_SPECS.map((w) => (
                <div
                  key={w.kind}
                  className="flex items-start justify-between gap-2 pb-2 border-b border-slate-700/40 last:border-none last:pb-0"
                >
                  <div>
                    <span className="font-bold text-white">{w.label}</span>
                    <p className="text-slate-400 leading-snug">{w.description}</p>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-slate-900 text-slate-300 font-bold">
                    ×{w.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
