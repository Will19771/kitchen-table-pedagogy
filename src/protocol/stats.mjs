// The few statistics the protocol uses. Each is exact, small enough to check by hand, and
// reported in counts a person can picture.

// The sign test. Of the learners who changed, `better` improved and `worse` got worse. If the
// teaching made no difference, each of them was as likely to go one way as the other, like a
// coin. The answer is the chance of a split at least this uneven, in either direction.
export function signTest(better, worse) {
  const changed = better + worse;
  if (changed === 0) return 1;
  const most = Math.max(better, worse);
  const logHalfToTheN = -changed * Math.LN2;
  let logChoose = 0; // log of "changed choose 0"
  let tail = 0;
  for (let k = 0; k <= changed; k += 1) {
    if (k > 0) logChoose += Math.log(changed - k + 1) - Math.log(k);
    if (k >= most) tail += Math.exp(logChoose + logHalfToTheN);
  }
  return Math.min(1, 2 * tail);
}

// Fisher's exact test for two separate groups: `a` of `n1` against `b` of `n2`. Two-sided: the
// chance of a table at least as unlikely as this one if both groups were really the same.
export function fisherExact(a, n1, b, n2) {
  const successes = a + b;
  const total = n1 + n2;
  if (total === 0) return 1;
  const logFactorial = [0];
  for (let i = 1; i <= total; i += 1) logFactorial.push(logFactorial[i - 1] + Math.log(i));
  const logChoose = (n, k) => logFactorial[n] - logFactorial[k] - logFactorial[n - k];
  const chance = (x) => Math.exp(logChoose(n1, x) + logChoose(n2, successes - x) - logChoose(total, successes));
  const seen = chance(a);
  let sum = 0;
  for (let x = Math.max(0, successes - n2); x <= Math.min(n1, successes); x += 1) {
    const p = chance(x);
    if (p <= seen * (1 + 1e-9)) sum += p;
  }
  return Math.min(1, sum);
}

// Holm's step-down correction. Claiming several codes gives several chances of a lucky
// result, so each claim has to be stronger. Returns adjusted values in the order given.
export function holm(values) {
  const order = values.map((value, index) => [value, index]).sort((x, y) => x[0] - y[0]);
  const adjusted = new Array(values.length);
  let running = 0;
  order.forEach(([value, index], rank) => {
    running = Math.max(running, Math.min(1, (values.length - rank) * value));
    adjusted[index] = running;
  });
  return adjusted;
}

export function median(numbers) {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((x, y) => x - y);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// A chance in words a person can picture: "about 1 time in 15".
export function oneIn(p) {
  if (p >= 0.5) return 'more often than not';
  if (p >= 0.2) return 'about 1 time in ' + Math.round(1 / p);
  const times = Math.round(1 / p);
  return times > 1000 ? 'less than 1 time in 1,000' : 'about 1 time in ' + times.toLocaleString('en-GB');
}

// The protocol's one threshold, fixed here so that nobody chooses it after seeing a result.
// One in twenty is a convention, not a law of nature.
export const THRESHOLD = 0.05;
