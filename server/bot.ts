import type { RoomState } from './gameEngine.ts';
import { getPlayableCardIds } from './gameEngine.ts';
import type { NumberCard, PlayableCard, WildCard } from '../shared/types.ts';

/**
 * Chooses a smart legal card for an AI bot, or returns null if the bot must lose a life.
 */
export function chooseBotCard(room: RoomState, botId: string): string | null {
  const playableIds = new Set(getPlayableCardIds(room, botId));
  if (playableIds.size === 0) return null;

  const bot = room.players.find((p) => p.id === botId);
  if (!bot) return null;

  const playableCards = bot.hand.filter((c) => playableIds.has(c.id));
  const numberCards = playableCards.filter(
    (c): c is NumberCard => c.category === 'number'
  );
  const wildCards = playableCards.filter(
    (c): c is WildCard => c.category === 'wild'
  );

  // If bot has only 1 card left, play it immediately to win the round!
  if (bot.hand.length === 1 && playableCards.length === 1) {
    return playableCards[0].id;
  }

  // If running total is high (>= 17), try to play a safe number card or offensive wild (=21, skip, reverse, pass_me_by, =0)
  if (numberCards.length > 0) {
    // Prefer hitting 21 or getting close to 21 to pressure the next player,
    // while saving low cards (0) as Bomb shields if possible.
    const sortedNumbers = [...numberCards].sort((a, b) => {
      // Keep 0 in reserve when another number card is available
      if (a.value === 0 && b.value !== 0) return 1;
      if (b.value === 0 && a.value !== 0) return -1;
      return b.value - a.value;
    });

    const bestNum = sortedNumbers[0];
    // If hitting >= 19 with a number card, that's great pressure
    if (room.runningTotal + bestNum.value >= 19 || wildCards.length === 0) {
      return bestNum.id;
    }

    // Play highest non-zero number if safe, or occasional wild
    if (bestNum.value > 0) {
      return bestNum.id;
    }
  }

  // Pick strategically among wild cards
  const findWild = (kind: WildCard['kind']): PlayableCard | undefined =>
    wildCards.find((w) => w.kind === kind);

  // If total is already high (>= 18), Pass Me By, Skip, Reverse, or =21 keeps pressure on!
  if (room.runningTotal >= 18) {
    const pressureWild =
      findWild('eq_21') ??
      findWild('skip') ??
      findWild('reverse') ??
      findWild('pass_me_by');
    if (pressureWild) return pressureWild.id;
  }

  // Drop Bomb or +2/+1 if opponents have low hand counts or randomly
  const aggressiveWild =
    findWild('bomb') ??
    findWild('draw_2') ??
    findWild('draw_1') ??
    findWild('eq_21') ??
    findWild('skip') ??
    findWild('reverse') ??
    findWild('eq_10') ??
    findWild('pass_me_by') ??
    findWild('eq_0') ??
    findWild('hand_in_redeal');

  if (aggressiveWild) return aggressiveWild.id;

  return playableCards[0].id;
}
