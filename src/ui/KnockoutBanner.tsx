import type { Knockout } from '../variant/bounty';
import { chips } from './format';

/** Big "KNOCKOUT" splash for the hand that just finished. Fades out by itself (pure CSS). */
export function KnockoutBanner({ knockouts, names, hand }: { knockouts: Knockout[]; names: (id: string) => string; hand: number }) {
  if (knockouts.length === 0) return null;
  return (
    <div className="ko-banner" key={`ko-${hand}`} aria-live="polite">
      {knockouts.map((k) => (
        <div className="ko-card" key={k.victim}>
          <div className="ko-title">KNOCKOUT</div>
          <div className="ko-line"><b>{names(k.victim)}</b> is out</div>
          <div className="ko-pay">
            {k.knockers.map((id) => (
              <span key={id}><b>{names(id)}</b> {names(id) === 'You' ? 'collect' : 'collects'} <em>{chips(k.cash[id])}</em> cash, head +{chips(k.headAdded[id])}</span>
            ))}
          </div>
          <div className="ko-coins" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 29 + 7) % 100}%`, animationDelay: `${(i % 6) * 90}ms` }} />)}</div>
        </div>
      ))}
    </div>
  );
}
