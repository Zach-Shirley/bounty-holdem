# Bounty Hold'em

Progressive-knockout No-Limit Hold'em. Every player has a bounty on their head. Knock someone out and you collect it: half is cash in your pocket, half is added to your own head. Every kill makes you richer and a bigger target.

**Play:** https://bounty-holdem.vercel.app

**Status:** Playable (December 2026). Desktop browser is the target; phones work but aren't polished. Bots or friends passing one screen; no online multiplayer.

## How to play

1. It is a freezeout: no rebuys, blinds rise, the last player with chips wins the table.
2. Each seat shows a 🎯 number: the bounty on that player's head. It starts at 40% of the starting stack.
3. Bust a player and you collect their bounty. **Half is cash** (your haul) and **half goes on your own head**. Two players who split the pot that busted someone share the bounty.
4. The last player standing also collects the bounty still on their own head.
5. Two prizes: **champion** (last one standing) and **bounty hunter** (most cash). They are often different people.

Chips are for staying alive; cash is for bragging. Calling a short stack with a fat bounty on it can be right even with a thin hand, and the bots know it.

## The bots

Every bot sees the bounties. When it covers a player who already has chips in the pot, it adds the cash half of that bounty to the pot it is pricing and plays a little looser when facing a bet, so it calls lighter against a short stack with a fat bounty. It never gets forced into folds, only shaded towards calls and raises.

## Rules decided here

- Bounty money is separate from chips (the pool never changes: knocking someone out only moves bounty between heads and pockets).
- Players who bust on the same hand are paid out one by one, shortest starting stack first.
- The knockers of a player are the winners of the pots that player could have won; several knockers split the bounty evenly (any odd chip goes to the first).
- A game also ends when every human is out, so you aren't left watching bots.

## Extras

- **Bounty size:** pick Small (20% of a stack), Standard (40%) or Huge (80%) heads on the setup screen.
- **Bounty board:** the Stats tab ranks every player by the head on their shoulders and the haul they have banked, with a knockout count.
- **Stats tab:** your win rate, net chips and a hand-by-hand history, kept across reloads.

## Verification

- `npm test`: starter tests plus 18 for this variant: single and progressive knockouts, chopped pots and odd bounties, side pots, two busts on one hand, the champion collecting their head, the bot pricing a hunt, and a full table played to the end with the bounty pool checked after every hand.
- `npm run build`, and a browser play-through. The build also works under a base path (`BASE_PATH=/play/bounty-holdem/`).

## Run it

```
npm ci
npm run dev    # http://127.0.0.1:5481
npm test
```

## Story and credits

A variant of the Foundry poker starter (engine, bots, table UI). The variant is `src/variant/bounty-holdem.ts`; the money rules are `src/variant/bounty.ts`; the host keeps the books in `src/host/table.ts`.

Zach Shirley directed the project and chose the rules; the code was written with AI assistance (Claude). Fonts: Inter and Unbounded via Fontsource (OFL).

All rights reserved; source is public to read.
