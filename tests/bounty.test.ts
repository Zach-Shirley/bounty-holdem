import { afterEach, describe, expect, it, vi } from 'vitest';
import { decide, PERSONALITIES } from '../src/bots/bot';
import { LocalTable, type Snapshot } from '../src/host/table';
import type { GameSettings } from '../src/host/settings';
import { applyAction, startHand } from '../src/engine/hand';
import { seededRandomInt } from '../src/engine/deck';
import type { HandState } from '../src/engine/types';
import { viewFor } from '../src/engine/view';
import { VARIANT } from '../src/variant';
import { bountyHoldem } from '../src/variant/bounty-holdem';
import { bountyDecide, cashPart, championCollects, huntValue, resolveKnockouts, startingHead, syncHeads, type Heads } from '../src/variant/bounty';
import { CFG, play, runOut, start } from './helpers';

const heads = (n: number, head = 400): Heads => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, { head, cash: 0 }]));
const finish = (s: HandState) => { s = runOut(s); while (s.phase === 'betting') s = play(s, 'check'); return runOut(s); };
const stacks = (s: HandState) => s.players.map((p) => p.stack);

describe('Bounty Hold\'em: wiring and money rules', () => {
  it('is the active variant with bounties on', () => {
    expect(VARIANT).toBe(bountyHoldem);
    expect(bountyHoldem.bounties).toBe(true);
    expect(bountyHoldem.rules.id).toBe('bounty-holdem');
  });

  it('starting bounty is 40% of the stack, in 5s, and the cash half rounds down', () => {
    expect(startingHead(1000)).toBe(400);
    expect(startingHead(300)).toBe(120);
    expect(startingHead(10)).toBe(5);
    expect(cashPart(400)).toBe(200);
    expect(cashPart(5)).toBe(2);
  });
});

describe('Bounty Hold\'em: knockouts', () => {
  it('heads-up all-in: the winner collects half as cash, half goes on their own head', () => {
    let s = start([1000, 200], 0, ['Ah Ad', 'Kh Kd'], 'As 9d 4c 3h 8s', CFG);
    s = finish(play(s, 'allin', 'call'));
    expect(s.phase).toBe('complete');
    expect(stacks(s)).toEqual([1200, 0]);
    const h = heads(2);
    const kos = resolveKnockouts(s, h);
    expect(kos).toHaveLength(1);
    expect(kos[0]).toMatchObject({ victim: 'p1', knockers: ['p0'], bounty: 400 });
    expect(h.p0).toEqual({ head: 600, cash: 200 });
    expect(h.p1).toEqual({ head: 0, cash: 0 });
  });

  it('a bounty keeps growing with each knockout (progressive)', () => {
    const h = heads(3);
    // p0 knocks out p1, then p2
    let s = finish(play(start([1000, 100], 0, ['Ah Ad', 'Kh Kd'], 'As 9d 4c 3h 8s', CFG), 'allin', 'call'));
    resolveKnockouts(s, h);
    expect(h.p0).toEqual({ head: 600, cash: 200 });
    s = finish(play(start([1100, 100], 0, ['Ah Ad', 'Qh Qd'], 'As 9d 4c 3h 8s', CFG), 'allin', 'call'));
    const h2: Heads = { p0: h.p0, p1: { head: 400, cash: 0 } };
    resolveKnockouts(s, h2);
    expect(h2.p0).toEqual({ head: 600 + 200, cash: 200 + 200 });
  });

  it('nobody busted: nothing happens', () => {
    const s = finish(play(start([1000, 1000], 0, ['Ah Ad', 'Kh Kd'], 'As 9d 4c 3h 8s', CFG), 'raise 50', 'call'));
    const h = heads(2);
    expect(resolveKnockouts(s, h)).toEqual([]);
    expect(h).toEqual(heads(2));
  });

  it('everyone else folds: no bust, no bounty', () => {
    const s = play(start([1000, 1000], 0, ['Ah Ad', 'Kh Kd'], '', CFG), 'raise 50', 'fold');
    expect(resolveKnockouts(s, heads(2))).toEqual([]);
  });

  it('a chopped pot shares the bounty between the winners', () => {
    // p2 busts; p0 and p1 chop with the same hand (board plays)
    let s = start([1000, 1000, 100], 0, ['Kc Qc', 'Kd Qd', '4h 5h'], 'Ac Ad 9s 9d 2h', CFG);
    s = finish(play(s, 'allin', 'allin', 'call'));
    const h = heads(3);
    const kos = resolveKnockouts(s, h);
    expect(stacks(s)[2]).toBe(0);
    expect(kos[0].knockers.sort()).toEqual(['p0', 'p1']);
    expect(kos[0].cash.p0 + kos[0].cash.p1 + kos[0].headAdded.p0 + kos[0].headAdded.p1).toBe(400);
    expect(h.p0.cash).toBe(100);
    expect(h.p1.cash).toBe(100);
  });

  it('an odd bounty splits with the remainder to the first knocker, losing nothing', () => {
    let s = start([1000, 1000, 100], 0, ['Kc Qc', 'Kd Qd', '4h 5h'], 'Ac Ad 9s 9d 2h', CFG);
    s = finish(play(s, 'allin', 'allin', 'call'));
    const h = heads(3, 5);
    const [ko] = resolveKnockouts(s, h);
    const total = Object.values(ko.cash).reduce((a, b) => a + b, 0) + Object.values(ko.headAdded).reduce((a, b) => a + b, 0);
    expect(total).toBe(5);
  });

  it('side pots: only winners of pots the busted player could win are knockers', () => {
    // p1 (short) loses to p0 in the main pot; p2 (medium) is beaten by p0 too; p0 has the best hand.
    let s = start([1000, 100, 300], 0, ['Ah Ad', 'Kh Kd', 'Qh Qd'], 'As 9d 4c 3h 8s', CFG);
    s = finish(play(s, 'allin', 'allin', 'allin'));
    const h = heads(3);
    const kos = resolveKnockouts(s, h);
    const victims = kos.map((k) => k.victim).sort();
    expect(victims).toEqual(['p1', 'p2']);
    for (const k of kos) expect(k.knockers).toEqual(['p0']);
    expect(h.p0.cash).toBe(200 + 200);
  });

  it('a bust that loses several pots is credited to the winners of all of them', () => {
    // stacks 100/300/300: AA (p0, short) wins the main pot, KK (p1) wins the side pot; QQ (p2) loses both.
    let s = start([100, 300, 300], 0, ['Ah Ad', 'Kh Kd', 'Qh Qd'], 'As 9d 4c 3h 8s', CFG);
    s = finish(play(s, 'allin', 'allin', 'allin'));
    const h = heads(3);
    const kos = resolveKnockouts(s, h);
    expect(kos.map((k) => k.victim)).toEqual(['p2']);
    expect(kos[0].knockers.sort()).toEqual(['p0', 'p1']);
  });

  it('two players busting on the same hand are both paid out, short stack processed first', () => {
    let s = start([100, 300, 300], 0, ['Qh Qd', 'Kh Kd', 'Ah Ad'], 'As 9d 4c 3h 8s', CFG);
    s = finish(play(s, 'allin', 'allin', 'allin'));
    const h = heads(3);
    const kos = resolveKnockouts(s, h);
    expect(kos.map((k) => k.victim)).toEqual(['p0', 'p1']);
    expect(h.p2.cash).toBe(200 + 200);
    for (const k of kos) expect(k.knockers).toEqual(['p2']);
  });

  it('the last player standing collects the bounty still on their head', () => {
    const h = heads(2);
    h.p0 = { head: 700, cash: 150 };
    expect(championCollects(h, 'p0')).toBe(700);
    expect(h.p0).toEqual({ head: 0, cash: 850 });
  });
});

describe('Bounty Hold\'em: bots', () => {
  const rand = () => 0.5;
  /** p1 shoves all-in short; the bot (p0) covers it and decides. */
  function facingShove(headOnP1: number): HandState {
    const s = start([1000, 120], 1, ['9h 8h', 'Kc 4d'], 'As 9d 4c 3h 8s', CFG);
    syncHeads({ p0: { head: 400, cash: 0 }, p1: { head: headOnP1, cash: 0 } });
    return s;
  }

  it('values a hunt: the cash half of the bounty of a covered player already in the pot', () => {
    const s = facingShove(800);
    const s2 = applyAction(s, { type: 'raise', to: 120 }); // p1 (button/SB) shoves
    expect(huntValue(viewFor(s2, 'p0'))).toBe(400);
    syncHeads({ p0: { head: 400, cash: 0 }, p1: { head: 0, cash: 0 } });
    expect(huntValue(viewFor(s2, 'p0'))).toBe(0);
  });

  it('does not count a player who has not put chips in, or one it does not cover', () => {
    const s = start([100, 1000], 0, ['9h 8h', 'Kc 4d'], '', CFG);
    syncHeads({ p0: { head: 400, cash: 0 }, p1: { head: 900, cash: 0 } });
    // p0 (100 behind) cannot cover p1
    expect(huntValue(viewFor(s, 'p0'))).toBe(0);
  });

  it('calls lighter for a fat bounty: over many hands the bounty bot calls at least as often and strictly more somewhere', () => {
    const r = seededRandomInt(5);
    const rr = () => r(1 << 30) / (1 << 30);
    let fat = 0;
    let thin = 0;
    for (let h = 0; h < 160; h++) {
      let s = startHand(CFG, [{ id: 'p0', name: 'P0', seat: 0, stack: 1000 }, { id: 'p1', name: 'P1', seat: 1, stack: 150 }], 1, { rand: r });
      s = applyAction(s, { type: 'raise', to: 150 });
      const view = viewFor(s, 'p0');
      for (const [head, add] of [[1200, 'fat'], [0, 'thin']] as const) {
        syncHeads({ p0: { head: 400, cash: 0 }, p1: { head, cash: 0 } });
        const a = bountyDecide({ view, personality: PERSONALITIES[4], difficulty: 'hard', rand: rr, rules: VARIANT.rules }, decide);
        if (a.type === 'call' || a.type === 'raise' || a.type === 'bet') { if (add === 'fat') fat++; else thin++; }
      }
    }
    expect(fat).toBeGreaterThan(thin);
  });

  it('always returns a legal action with bounties on the table', () => {
    const s = facingShove(1500);
    const id = s.players[s.toAct!].id;
    syncHeads({ p0: { head: 900, cash: 0 }, p1: { head: 900, cash: 0 } });
    const a = bountyHoldem.bots!.decide!({ view: viewFor(s, id), personality: PERSONALITIES[0], difficulty: 'medium', rand, rules: VARIANT.rules }, decide);
    expect(() => applyAction(s, a)).not.toThrow();
  });
});

describe('Bounty Hold\'em: the table keeps the books', () => {
  afterEach(() => vi.useRealTimers());
  const PREFS = { speed: 0.01, sound: false, fourColor: false, autoDeal: false };
  const settings = (kinds: ('human' | 'bot')[], stack = 300): GameSettings => ({
    seats: kinds.map((kind, i) => ({ kind, name: `${kind}${i}`, level: 'easy' as const })),
    startingStack: stack, smallBlind: 5, bigBlind: 10, blindsUp: true, handsPerLevel: 5,
  });

  it('plays to game over: the bounty pool never changes, knockouts are recorded, the champion banks their head', () => {
    vi.useFakeTimers();
    const t = new LocalTable(settings(['human', 'bot', 'bot', 'bot']), { variant: bountyHoldem, prefs: PREFS });
    const start0 = startingHead(300);
    expect(t.getSnapshot().players.every((p) => p.bounty === start0 && p.cash === 0)).toBe(true);
    t.nextHand();
    let kos = 0;
    let snap: Snapshot = t.getSnapshot();
    for (let guard = 0; guard < 200000; guard++) {
      snap = t.getSnapshot();
      if (snap.status === 'game-over') break;
      if (snap.status === 'hand-over') {
        kos += snap.knockouts.length;
        expect(snap.players.reduce((a, p) => a + p.bounty + p.cash, 0)).toBe(4 * start0);
        t.nextHand();
        continue;
      }
      const la = snap.view?.legal;
      if (la) { if (la.canRaise) t.act({ type: la.raiseKind, to: la.maxRaiseTo }); else t.act(la.canCheck ? { type: 'check' } : { type: 'call' }); continue; }
      vi.advanceTimersByTime(50);
    }
    expect(snap.status).toBe('game-over');
    kos += snap.knockouts.length;
    const out = snap.players.filter((p) => p.busted).length;
    expect(kos).toBe(out); // every player who busted was knocked out exactly once, by someone
    expect(out).toBeGreaterThanOrEqual(1);
    const alive = snap.players.filter((p) => !p.busted);
    if (alive.length === 1) {
      expect(alive[0].bounty).toBe(0); // the champion banked their own head
      expect(snap.players.reduce((a, p) => a + p.cash, 0)).toBe(4 * start0);
    }
    t.destroy();
  });

  it('plain starting state for a plain-Hold\'em variant has no bounty', () => {
    const t = new LocalTable(settings(['human', 'bot']), { variant: { ...bountyHoldem, bounties: false }, prefs: PREFS });
    expect(t.getSnapshot().players.every((p) => p.bounty === 0)).toBe(true);
    t.destroy();
  });
});
