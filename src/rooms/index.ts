import type { Run } from '../modes.ts';
import { Tally } from '../scoring.ts';
import { antiques } from './antiques.ts';
import { diner } from './diner.ts';
import { garage } from './garage.ts';
import { greenhouse } from './greenhouse.ts';
import { lab } from './lab.ts';
import { living } from './living.ts';
import { office } from './office.ts';
import { itemsOf, type RoomPlan } from './plan.ts';
import { store } from './store.ts';

export const PLANS: Record<string, RoomPlan> = { living, office, antiques, diner, store, greenhouse, lab, garage };
export const tallyOf = (run: Run) => new Tally(run.rooms.map((id) => itemsOf(PLANS[id])), run.challenges, run.twists.double, run.marked);
