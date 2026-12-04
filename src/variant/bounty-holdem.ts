import { STANDARD_RULES } from '../engine/rules';
import { bountyDecide, syncHeads } from './bounty';
import type { Variant } from './types';

export const bountyRules = { ...STANDARD_RULES, id: 'bounty-holdem' };

export const bountyHoldem: Variant = {
  rules: bountyRules,
  name: "Bounty Hold'em",
  tagline: 'A price on every head. Knock a player out and collect.',
  howToPlay: [
    'It is a freezeout: no rebuys, blinds go up, last player with chips wins the table.',
    'Every player starts with a bounty on their head (the 🎯 number on their seat).',
    'Knock someone out and you collect their bounty: half is cash in your pocket, half is added to your own head.',
    'So every knockout makes you richer and a bigger target. The cash total is your haul.',
    'If several players win chips from the busted player, they share the bounty.',
    'The last player standing also collects the bounty still on their own head.',
    'Bots know the prices: they will call lighter against a short stack with a fat bounty.',
  ],
  feltLabel: "BOUNTY HOLD'EM",
  seats: { min: 2, max: 6 },
  bounties: true,
  bots: { decide: bountyDecide, sync: syncHeads },
};
