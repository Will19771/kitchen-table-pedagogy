// Who takes which form first, and who gets which version of the lesson.
//
// Learners are placed in small shuffled blocks as they join, so that the halves stay even
// however many join. The shuffle comes from a secret kept with the trial, so nobody can know
// the next place in advance and steer a learner into it.

import { sha256Hex } from './canonical.mjs';

const CELLS_FORMS = [{ first_form: 'A' }, { first_form: 'B' }];
const CELLS_ARMS = [
  { first_form: 'A', arm: 'twist' },
  { first_form: 'B', arm: 'twist' },
  { first_form: 'A', arm: 'parent' },
  { first_form: 'B', arm: 'parent' },
];

// The place of the learner who joins at `position` (counting from 0).
export async function placeOf(plan, secret, position) {
  const compared = plan.design.comparison === 'parent';
  const crossed = plan.design.forms === 'crossed';
  const cells = compared ? CELLS_ARMS : CELLS_FORMS;
  const block = Math.floor(position / cells.length);
  const order = await shuffled(cells.length, `${secret}:${block}`);
  const cell = cells[order[position % cells.length]];
  return { first_form: crossed ? cell.first_form : 'A', arm: compared ? cell.arm : null };
}

// A Fisher-Yates shuffle driven by a hash. Each swap takes two fresh bytes; 65,536 is not a
// multiple of every small number, so there is a bias, but it is far too small to matter for
// blocks of two and four.
async function shuffled(size, seed) {
  const hex = await sha256Hex(seed);
  const order = Array.from({ length: size }, (_, index) => index);
  for (let i = size - 1; i > 0; i -= 1) {
    const offset = (size - 1 - i) * 4;
    const j = parseInt(hex.slice(offset, offset + 4), 16) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Which form a learner takes at each test. Test 2 is always the form they have not seen. The
// delayed retest uses form C if the trial has one, and otherwise the form they took first.
export function formFor(firstForm, test, hasFormC) {
  const second = firstForm === 'A' ? 'B' : 'A';
  if (test === 1) return firstForm;
  if (test === 2) return second;
  return hasFormC ? 'C' : firstForm;
}
