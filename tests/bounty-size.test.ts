import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/host/settings';
import { BOUNTY_SIZES, championCollects, resolveKnockouts, startingHead, type Heads } from '../src/variant/bounty';
import { CFG, play, runOut, start } from './helpers';

describe('Bounty size setting', () => {
  it('startingHead gives 20% / 40% / 80% of the stack', () => {
    expect(startingHead(1000, 0.2)).toBe(200);
    expect(startingHead(1000, 0.4)).toBe(400);
    expect(startingHead(1000, 0.8)).toBe(800);
  });

  it('the one-argument call still means Standard', () => {
    expect(startingHead(1000)).toBe(startingHead(1000, 0.4));
    expect(DEFAULT_SETTINGS.bountyPct).toBe(0.4);
    expect(BOUNTY_SIZES.map((o) => o.pct)).toEqual([0.2, 0.4, 0.8]);
  });

  it('rounds to 5s with a floor of 5', () => {
    for (const pct of [0.2, 0.4, 0.8]) {
      for (const stack of [37, 333, 1234, 10]) expect(startingHead(stack, pct) % 5).toBe(0);
    }
    expect(startingHead(333, 0.2)).toBe(65);
    expect(startingHead(10, 0.2)).toBe(5);
  });

  it('bad or missing pct falls back to Standard', () => {
    expect(startingHead(1000, undefined as unknown as number)).toBe(400);
    expect(startingHead(1000, NaN)).toBe(400);
  });

  it('legacy saved settings without bountyPct merge to Standard', () => {
    const legacy = { ...DEFAULT_SETTINGS } as Partial<typeof DEFAULT_SETTINGS>;
    delete legacy.bountyPct;
    const merged = { ...DEFAULT_SETTINGS, ...legacy };
    expect(startingHead(merged.startingStack, merged.bountyPct)).toBe(400);
  });

  it.each([0.2, 0.4, 0.8])('bounty pool is conserved through a knockout and the champion payout (%s)', (pct) => {
    const head = startingHead(1000, pct);
    const heads: Heads = { p0: { head, cash: 0 }, p1: { head, cash: 0 } };
    let s = start([1000, 200], 0, ['Ah Ad', 'Kh Kd'], 'As 9d 4c 3h 8s', CFG);
    s = runOut(play(s, 'allin', 'call'));
    while (s.phase === 'betting') s = runOut(play(s, 'check'));
    const kos = resolveKnockouts(s, heads);
    expect(kos).toHaveLength(1);
    expect(heads.p1.head).toBe(0);
    championCollects(heads, 'p0');
    const total = heads.p0.head + heads.p0.cash + heads.p1.head + heads.p1.cash;
    expect(total).toBe(head * 2);
    expect(heads.p0.cash).toBe(head * 2);
  });
});
