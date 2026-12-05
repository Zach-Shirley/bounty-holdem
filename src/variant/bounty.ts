import type { BotContext } from '../bots/bot';
import type { HandState, PlayerAction } from '../engine/types';

/**
 * Progressive knockout bounties.
 *
 * Every player starts with a bounty on their head. Knock someone out and you collect
 * their bounty: half is paid to you as cash, the other half is added to YOUR head, so
 * the more you win the bigger a target you become. The last player standing also
 * collects their own head. The table champion is the last one left, but the bounty
 * hunter is whoever finishes with the most cash.
 */
export interface Head { head: number; cash: number }
export type Heads = Record<string, Head>;

export interface Knockout {
  victim: string;
  /** Everyone who won chips from the victim's pots (they share the bounty). */
  knockers: string[];
  bounty: number;
  /** Cash and head increase for each knocker. */
  cash: Record<string, number>;
  headAdded: Record<string, number>;
}

/** Bounty size presets: share of the starting stack put on each head. */
export const BOUNTY_SIZES = [
  { id: 'small', label: 'Small', pct: 0.2, blurb: 'Heads worth 20% of a stack. Chips matter more than hunting.' },
  { id: 'standard', label: 'Standard', pct: 0.4, blurb: 'Heads worth 40% of a stack. Balanced.' },
  { id: 'huge', label: 'Huge', pct: 0.8, blurb: 'Heads worth 80% of a stack. Everyone is a target.' },
] as const;
export const DEFAULT_BOUNTY_PCT = 0.4;

/** The starting bounty: `pct` (default 40%) of the starting stack, in 5s. */
export function startingHead(startingStack: number, pct: number = DEFAULT_BOUNTY_PCT): number {
  const p = Number.isFinite(pct) && pct > 0 ? pct : DEFAULT_BOUNTY_PCT;
  return Math.max(5, Math.round((startingStack * p) / 5) * 5);
}

/** The cash part of a bounty (the rest goes on the knocker's head). */
export const cashPart = (bounty: number) => Math.floor(bounty / 2);

/**
 * Work out knockouts for a finished hand and update `heads` in place.
 * Busted players: no chips left after the hand. Knockers: the winners of the pots the busted
 * player could have won. Several knockers split the bounty evenly (remainder to the first).
 */
export function resolveKnockouts(hand: HandState, heads: Heads): Knockout[] {
  const out: Knockout[] = [];
  const busted = hand.players
    .filter((p) => p.stack === 0 && (hand.startStacks[p.id] ?? 0) > 0)
    // Players who bust together: the one who started with more chips finishes higher, so is processed last.
    .sort((a, b) => (hand.startStacks[a.id] ?? 0) - (hand.startStacks[b.id] ?? 0));
  for (const v of busted) {
    const knockers: string[] = [];
    for (const r of hand.results ?? []) {
      if (!r.eligible.includes(v.id)) continue;
      for (const w of r.winners) {
        if (w !== v.id && (r.shares[w] ?? 0) > 0 && !knockers.includes(w)) knockers.push(w);
      }
    }
    const bounty = heads[v.id]?.head ?? 0;
    if (knockers.length === 0 || bounty <= 0) continue;
    const base = Math.floor(bounty / knockers.length);
    const ko: Knockout = { victim: v.id, knockers, bounty, cash: {}, headAdded: {} };
    knockers.forEach((id, k) => {
      const amount = base + (k === 0 ? bounty - base * knockers.length : 0);
      const cash = cashPart(amount);
      ko.cash[id] = cash;
      ko.headAdded[id] = amount - cash;
      heads[id] = { head: (heads[id]?.head ?? 0) + amount - cash, cash: (heads[id]?.cash ?? 0) + cash };
    });
    heads[v.id] = { head: 0, cash: heads[v.id]?.cash ?? 0 };
    out.push(ko);
  }
  return out;
}

/** The last player standing collects the bounty still on their own head. */
export function championCollects(heads: Heads, winnerId: string): number {
  const h = heads[winnerId];
  if (!h) return 0;
  const got = h.head;
  heads[winnerId] = { head: 0, cash: h.cash + got };
  return got;
}

/* ---------- bots ---------- */

let board: Heads = {};
/** The host keeps this up to date so bots can see who is worth hunting. */
export function syncHeads(heads: Heads) {
  board = heads;
}

/**
 * Cash a bot stands to win by knocking out someone it covers who is already in the pot:
 * the cash half of their bounty, shared out when several players are in.
 */
export function huntValue(view: BotContext['view']): number {
  const me = view.players.find((p) => p.id === view.viewerId);
  if (!me) return 0;
  let best = 0;
  for (const p of view.players) {
    if (p.id === me.id || p.folded || p.total === 0) continue;
    const covered = me.stack + me.committed >= p.stack + p.committed;
    if (!covered) continue;
    best = Math.max(best, cashPart(board[p.id]?.head ?? 0));
  }
  return best;
}

/**
 * Bounties change the maths of a call: knocking out a covered player is worth extra
 * cash on top of the pot. So a bot sees a bigger pot, and plays looser when facing a bet.
 * It does not get reckless with its own stack: only calls and raises are shaded, never folds forced.
 */
export function bountyDecide(ctx: BotContext, fallback: (c: BotContext) => PlayerAction): PlayerAction {
  const { view } = ctx;
  // Easy bots under-weigh the prize; hard bots chase it hard.
  const hunt = huntValue(view) * ({ easy: 0.5, medium: 1, hard: 1.5 }[ctx.difficulty] ?? 1);
  if (hunt <= 0 || !view.legal) return fallback(ctx);
  const bb = view.config.bigBlind;
  const facing = view.legal.callAmount > 0;
  const loosen = facing ? Math.min(3, hunt / (bb * 10)) : 0;
  return fallback({
    ...ctx,
    view: { ...view, pot: view.pot + (facing ? hunt : 0) },
    personality: { ...ctx.personality, tightness: ctx.personality.tightness - loosen },
  });
}
