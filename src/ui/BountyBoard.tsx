import type { Snapshot } from '../host/table';
import { chips } from './format';
import type { HandRecord } from './stats';

/** Who is holding the most bounty value: head still on their shoulders plus cash already banked. */
export function BountyBoard({ snap, history }: { snap: Snapshot; history: HandRecord[] }) {
  const kos = (id: string) => history.reduce((a, h) => a + (h.kos?.[id] ?? 0), 0);
  const solo = snap.players.filter((p) => p.isHuman).length === 1;
  const rows = [...snap.players]
    .map((p) => ({ p, head: p.bounty ?? 0, haul: p.cash ?? 0, ko: kos(p.id), out: p.stack <= 0 && snap.status !== 'playing' }))
    .sort((a, b) => b.head + b.haul - (a.head + a.haul));
  return (
    <div className="bboard">
      <h3>Bounty board</h3>
      <div className="bb-row bb-head"><span className="bb-name">Player</span><span>KOs</span><span>Head</span><span>Haul</span></div>
      {rows.map(({ p, head, haul, ko, out }, i) => (
        <div key={p.id} className={`bb-row ${out ? 'out' : ''} ${p.isHuman ? 'me' : ''}`}>
          <span className="bb-name">{i === 0 && head + haul > rows[1].head + rows[1].haul ? '👑 ' : ''}{p.isHuman && solo ? 'You' : p.name}</span>
          <span>{ko ? `🎯 ${ko}` : '-'}</span>
          <span>{out ? 'out' : chips(head)}</span>
          <b>{chips(haul)}</b>
        </div>
      ))}
    </div>
  );
}
