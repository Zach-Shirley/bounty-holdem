/**
 * THE ONE PLACE a variant plugs in.
 *
 * A variant repo replaces this import with its own variant file. Everything else
 * (engine, bots, table, setup screen, rules panel, saved data, offline cache)
 * reads the active variant from here. See VARIANT_GUIDE.md.
 */
import { bountyHoldem } from './bounty-holdem';
import type { Variant } from './types';

export const VARIANT: Variant = bountyHoldem;

export type { Variant } from './types';
