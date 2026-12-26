import type { Run } from '../modes.ts';
import { Tally } from '../scoring.ts';
import { antiques } from './antiques.ts';
import { living } from './living.ts';
import { office } from './office.ts';
import { itemsOf, type RoomPlan } from './plan.ts';

export const PLANS: Record<string, RoomPlan> = { living, office, antiques };
export const tallyOf = (run: Run) => new Tally(run.rooms.map((id) => itemsOf(PLANS[id])), run.challenges, run.twists.double);
