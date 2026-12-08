import type {
  AliveCard,
  AliveLetter,
  CardColor,
  NumberCard,
  PlayableCard,
  RuleCard,
  SeatColor,
  WildCard,
  WildKind,
} from './types.ts';

export const SEAT_COLORS: SeatColor[] = [
  'magenta',
  'orange',
  'lime',
  'purple',
  'cyan',
  'red',
];

export const ALIVE_LETTERS: AliveLetter[] = ['A', 'L', 'I', 'V', 'E'];

export const NUMBER_CARD_COUNTS: Array<{
  value: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  count: number;
  colors: CardColor[];
}> = [
  { value: 0, count: 8, colors: ['red', 'red', 'orange', 'cyan', 'red', 'purple', 'red', 'lime'] },
  { value: 1, count: 8, colors: ['orange', 'orange', 'cyan', 'lime', 'orange', 'red', 'orange', 'purple'] },
  { value: 2, count: 8, colors: ['orange', 'cyan', 'orange', 'lime', 'magenta', 'orange', 'blue', 'orange'] },
  { value: 3, count: 8, colors: ['purple', 'purple', 'cyan', 'orange', 'purple', 'red', 'purple', 'lime'] },
  { value: 4, count: 8, colors: ['cyan', 'blue', 'cyan', 'purple', 'orange', 'cyan', 'blue', 'lime'] },
  { value: 5, count: 4, colors: ['magenta', 'magenta', 'red', 'purple'] },
  { value: 6, count: 2, colors: ['lime', 'lime'] },
  { value: 7, count: 1, colors: ['red'] },
];

export const WILD_CARD_SPECS: Array<{
  kind: WildKind;
  count: number;
  color: CardColor;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    kind: 'bomb',
    count: 1,
    color: 'red',
    label: 'Bomb',
    shortLabel: 'BOMB',
    description:
      'Every other player must discard a number 0 card or flip 1 Alive card face-down. Resets total to 0.',
  },
  {
    kind: 'hand_in_redeal',
    count: 1,
    color: 'magenta',
    label: 'Hand-in & Re-deal',
    shortLabel: 'REDEAL',
    description:
      'Collect all remaining hands, shuffle them together, and re-deal starting to your left. Resets total to 0.',
  },
  {
    kind: 'pass_me_by',
    count: 4,
    color: 'orange',
    label: 'Pass Me By',
    shortLabel: 'PASS',
    description:
      'Play passes to the next player without changing the running total (counts as 0).',
  },
  {
    kind: 'skip',
    count: 4,
    color: 'magenta',
    label: 'Skip',
    shortLabel: 'SKIP',
    description:
      'The next player loses their turn. Running total stays unchanged. (In 2-player, you go again.)',
  },
  {
    kind: 'reverse',
    count: 6,
    color: 'purple',
    label: 'Reverse',
    shortLabel: 'REV',
    description:
      'Reverses turn direction. Running total stays unchanged. (In 2-player, acts like Skip.)',
  },
  {
    kind: 'eq_0',
    count: 3,
    color: 'lime',
    label: '= 0',
    shortLabel: '=0',
    description: 'Sets the running total immediately to 0.',
  },
  {
    kind: 'eq_10',
    count: 2,
    color: 'cyan',
    label: '= 10',
    shortLabel: '=10',
    description: 'Sets the running total immediately to 10.',
  },
  {
    kind: 'eq_21',
    count: 5,
    color: 'purple',
    label: '= 21',
    shortLabel: '=21',
    description: 'Sets the running total immediately to 21.',
  },
  {
    kind: 'draw_1',
    count: 2,
    color: 'blue',
    label: 'Draw 1 (+1)',
    shortLabel: '+1',
    description:
      'Every other active player immediately draws 1 card. Running total stays unchanged.',
  },
  {
    kind: 'draw_2',
    count: 2,
    color: 'cyan',
    label: 'Draw 2 (+2)',
    shortLabel: '+2',
    description:
      'Every other active player immediately draws 2 cards. Running total stays unchanged.',
  },
];

export const RULE_CARD: RuleCard = {
  id: 'rule-card-1',
  category: 'rule',
  title: '5 Alive Official Rules & 108-Card Inventory',
  totalCards: 108,
};

/**
 * Creates the 47 Number cards (0-7) per the exact inventory.
 */
export function createNumberCards(): NumberCard[] {
  const cards: NumberCard[] = [];
  for (const spec of NUMBER_CARD_COUNTS) {
    for (let i = 0; i < spec.count; i++) {
      cards.push({
        id: `num-${spec.value}-${i + 1}`,
        category: 'number',
        value: spec.value,
        color: spec.colors[i % spec.colors.length],
        label: String(spec.value),
      });
    }
  }
  return cards;
}

/**
 * Creates the 30 Special / Wild cards per the exact inventory.
 */
export function createWildCards(): WildCard[] {
  const cards: WildCard[] = [];
  for (const spec of WILD_CARD_SPECS) {
    for (let i = 0; i < spec.count; i++) {
      cards.push({
        id: `wild-${spec.kind}-${i + 1}`,
        category: 'wild',
        kind: spec.kind,
        color: spec.color,
        label: spec.label,
        shortLabel: spec.shortLabel,
        description: spec.description,
      });
    }
  }
  return cards;
}

/**
 * Creates the 77 playable draw-deck cards (47 Number + 30 Wild).
 */
export function createPlayableDeck(): PlayableCard[] {
  return [...createNumberCards(), ...createWildCards()];
}

/**
 * Creates one player's 5-card A-L-I-V-E set in a given color.
 */
export function createAliveSet(setColor: SeatColor): AliveCard[] {
  return ALIVE_LETTERS.map((letter) => ({
    id: `alive-${setColor}-${letter}`,
    category: 'alive',
    setColor,
    letter,
    alive: true,
  }));
}

/**
 * Creates all 6 sets of A-L-I-V-E cards (30 Alive cards total).
 */
export function createAllAliveSets(): AliveCard[][] {
  return SEAT_COLORS.map((color) => createAliveSet(color));
}

/**
 * Returns the complete 108-card inventory:
 * 47 Number + 30 Wild + 30 Alive + 1 Rule Card = 108.
 */
export function createComplete108Deck() {
  const numberCards = createNumberCards();
  const wildCards = createWildCards();
  const aliveCards = createAllAliveSets().flat();
  const ruleCards = [RULE_CARD];

  return {
    numberCards,
    wildCards,
    aliveCards,
    ruleCards,
    totalCount:
      numberCards.length + wildCards.length + aliveCards.length + ruleCards.length,
  };
}

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
