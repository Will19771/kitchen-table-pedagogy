// Everything the Worker reads from and writes to the database.

const parse = (text) => (text === null || text === undefined ? null : JSON.parse(text));

function shape(row) {
  if (!row) return null;
  return { ...row, plan: parse(row.plan), tests: parse(row.tests), review: parse(row.review), result: parse(row.result), retest: parse(row.retest) };
}

export async function trialOf(db, id) {
  return shape(await db.prepare('SELECT * FROM trials WHERE id = ?').bind(id).first());
}

export async function insertTrial(db, trial) {
  await db
    .prepare(
      `INSERT INTO trials (id, registered_on, registration_hash, plan, tests, key_hash, secret, lesson_id, lesson_version, taxonomy_id, taxonomy_version, listing, review, made_from)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      trial.id,
      trial.registered_on,
      trial.registration_hash,
      JSON.stringify(trial.plan),
      trial.tests ? JSON.stringify(trial.tests) : null,
      trial.key_hash,
      trial.secret,
      trial.plan.lesson.id,
      trial.plan.lesson.version,
      trial.plan.taxonomy.id,
      trial.plan.taxonomy.version,
      trial.listing,
      JSON.stringify(trial.review),
      trial.plan.lesson.made_from ?? null,
    )
    .run();
}

// The listed trials whose plans name this trial as the one they were started from, oldest first.
export async function startedFrom(db, id, limit = 100) {
  const { results } = await db
    .prepare(
      `SELECT id, registered_on, registration_hash, plan, status, closed_on, result FROM trials
       WHERE made_from = ? AND listing = 'listed' ORDER BY registered_on, id LIMIT ?`,
    )
    .bind(id, limit)
    .all();
  return results.map((row) => ({ ...row, plan: parse(row.plan), result: parse(row.result) }));
}

// The listed lessons a draft might be started from, newest first. A trial that ran a lesson
// again as it was (it names the trial it was started from, and no earlier version) is not a
// line of its own: it is counted, as `run_again`, on the trial it names. Counting it there,
// and not in the newest few hundred rows, keeps a lesson that many tables repeat on the list.
export async function lessonsTried(db, limit) {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.registered_on, t.registration_hash, t.plan, t.status, t.closed_on, t.result,
         (SELECT COUNT(*) FROM trials AS again
           WHERE again.made_from = t.id AND again.listing = 'listed' AND json_extract(again.plan, '$.lesson.parent') IS NULL) AS run_again
       FROM trials AS t
       WHERE t.listing = 'listed' AND (t.made_from IS NULL OR json_extract(t.plan, '$.lesson.parent') IS NOT NULL)
       ORDER BY t.registered_on DESC, t.id LIMIT ?`,
    )
    .bind(limit)
    .all();
  return results.map((row) => ({ ...row, plan: parse(row.plan), result: parse(row.result) }));
}

// Listed trials whose plans carry a taster, newest first.
export async function withTaster(db, limit) {
  const { results } = await db
    .prepare(`SELECT id, registered_on, plan FROM trials WHERE listing = 'listed' AND json_extract(plan, '$.taster') IS NOT NULL ORDER BY registered_on DESC, id LIMIT ?`)
    .bind(limit)
    .all();
  return results.map((row) => ({ ...row, plan: parse(row.plan) }));
}

// Listed trials on one list of codes that have a result, newest first.
export async function resultsOn(db, taxonomyId, taxonomyVersion, limit) {
  const { results } = await db
    .prepare(`SELECT id, plan, result FROM trials WHERE listing = 'listed' AND taxonomy_id = ? AND taxonomy_version = ? AND result IS NOT NULL ORDER BY closed_on DESC, id LIMIT ?`)
    .bind(taxonomyId, taxonomyVersion, limit)
    .all();
  return results.map((row) => ({ ...row, plan: parse(row.plan), result: parse(row.result) }));
}

export async function listed(db, limit = 200) {
  const { results } = await db
    .prepare(
      `SELECT id, registered_on, registration_hash, plan, status, closed_on, result FROM trials
       WHERE listing = 'listed' ORDER BY registered_on DESC, id LIMIT ?`,
    )
    .bind(limit)
    .all();
  return results.map((row) => ({ ...row, plan: parse(row.plan), result: parse(row.result) }));
}

export async function held(db) {
  const { results } = await db.prepare(`SELECT * FROM trials WHERE listing = 'held' ORDER BY registered_on, id LIMIT 200`).all();
  return results.map(shape);
}

export async function setListing(db, id, listing, review) {
  const done = await db.prepare(`UPDATE trials SET listing = ?, review = ? WHERE id = ? AND listing = 'held'`).bind(listing, JSON.stringify(review), id).run();
  return done.meta.changes === 1;
}

export async function countLearners(db, trialId) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM learners WHERE trial_id = ?').bind(trialId).first()).n;
}

export async function insertLearners(db, trialId, learners) {
  await db.batch(
    learners.map((learner) =>
      db.prepare('INSERT INTO learners (trial_id, code, position, first_form, arm) VALUES (?, ?, ?, ?, ?)').bind(trialId, learner.code, learner.position, learner.first_form, learner.arm),
    ),
  );
}

export async function learnerOf(db, trialId, code) {
  return db.prepare('SELECT code, position, first_form, arm FROM learners WHERE trial_id = ? AND code = ?').bind(trialId, code).first();
}

export async function sittingsOf(db, trialId, learner) {
  const { results } = await db.prepare('SELECT test, form, done, started_at, day FROM sittings WHERE trial_id = ? AND learner = ?').bind(trialId, learner).all();
  return new Map(results.map((row) => [row.test, row]));
}

// Every learner code of a trial, in the order of joining. For the page where debriefs are coded.
export async function learnersOf(db, trialId) {
  const { results } = await db.prepare('SELECT code FROM learners WHERE trial_id = ? ORDER BY position').bind(trialId).all();
  return results.map((row) => row.code);
}

export async function learnerCodes(db, trialId) {
  const { results } = await db.prepare('SELECT code FROM learners WHERE trial_id = ?').bind(trialId).all();
  return new Set(results.map((row) => row.code));
}

// The day of every finished test in a trial, keyed by "learner:test".
export async function finishedTests(db, trialId) {
  const { results } = await db.prepare('SELECT learner, test, day FROM sittings WHERE trial_id = ? AND done = 1').bind(trialId).all();
  return new Map(results.map((row) => [`${row.learner}:${row.test}`, row.day]));
}

export async function startSitting(db, trialId, learner, test, form, startedAt) {
  await db
    .prepare(`INSERT INTO sittings (trial_id, learner, test, form, source, started_at) VALUES (?, ?, ?, ?, 'page', ?) ON CONFLICT (trial_id, learner, test) DO NOTHING`)
    .bind(trialId, learner, test, form, startedAt)
    .run();
}

// Store the codes from a test taken on the page and mark the sitting as done, together or not
// at all. Each row is written only while the sitting is still open, and the codes can be
// written once, so a second submission changes nothing. Returns false in that case.
export async function finishSitting(db, trialId, learner, test, observations, day, seconds) {
  const open = 'SELECT 1 FROM sittings WHERE trial_id = ? AND learner = ? AND test = ? AND done = 0';
  try {
    const answers = await db.batch([
      ...observations.map((row) =>
        db
          .prepare(`INSERT INTO observations (trial_id, learner, test, code, opportunities, count) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (${open})`)
          .bind(trialId, learner, test, row.code, row.opportunities, row.count, trialId, learner, test),
      ),
      db.prepare('UPDATE sittings SET done = 1, day = ?, seconds = ?, started_at = NULL WHERE trial_id = ? AND learner = ? AND test = ? AND done = 0').bind(day, seconds, trialId, learner, test),
    ]);
    return answers.at(-1).meta.changes === 1;
  } catch (error) {
    if (/UNIQUE|constraint/i.test(String(error?.message))) return false;
    throw error;
  }
}

// Store one coded debrief: the fact that it took place, and the counts, together or not at
// all. It is kept as a finished sitting with no form and no time taken. Its source is 'page'
// because the ticks were made on a page served here: the table allows 'page' and 'statement',
// and a debrief did not arrive as a statement. Every row is written only while the trial
// still takes that debrief, so one that arrives as the trial closes is not slipped in
// behind a result that is already fixed. Returns 'stored', 'closed', or 'already' when that
// debrief was coded before: a record is never replaced.
export async function insertDebrief(db, trialId, learner, test, observations, day) {
  const open = `SELECT 1 FROM trials WHERE id = ? AND status IN (${test === 3 ? "'open', 'main-closed'" : "'open'"})`;
  try {
    const answers = await db.batch([
      db
        .prepare(`INSERT INTO sittings (trial_id, learner, test, form, source, done, day, seconds) SELECT ?, ?, ?, NULL, 'page', 1, ?, NULL WHERE EXISTS (${open})`)
        .bind(trialId, learner, test, day, trialId),
      ...observations.map((row) =>
        db
          .prepare(`INSERT INTO observations (trial_id, learner, test, code, opportunities, count) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (${open})`)
          .bind(trialId, learner, test, row.code, row.opportunities, row.count, trialId),
      ),
    ]);
    return answers[0].meta.changes === 1 ? 'stored' : 'closed';
  } catch (error) {
    if (/UNIQUE|constraint/i.test(String(error?.message))) return 'already';
    throw error;
  }
}

// Store records that arrived as statements, all of them or none.
export async function insertRecords(db, trialId, records) {
  const statements = [];
  for (const record of records) {
    if (record.kind === 'test') {
      statements.push(
        db
          .prepare(`INSERT INTO sittings (trial_id, learner, test, form, source, done, day, seconds) VALUES (?, ?, ?, ?, 'statement', 1, ?, ?)`)
          .bind(trialId, record.learner, record.test, record.form, record.day, record.seconds),
      );
      for (const row of record.observations) {
        statements.push(
          db.prepare('INSERT INTO observations (trial_id, learner, test, code, opportunities, count) VALUES (?, ?, ?, ?, ?, ?)').bind(trialId, record.learner, record.test, row.code, row.opportunities, row.count),
        );
      }
    } else {
      statements.push(
        db
          .prepare('INSERT INTO use_records (trial_id, learner, statement_id, clock, seconds, day) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
          .bind(trialId, record.learner, record.id, record.clock, record.seconds, record.day),
      );
    }
  }
  if (statements.length > 0) await db.batch(statements);
}

export async function recordsOf(db, trialId) {
  const [learners, sittings, observations, uses] = await Promise.all([
    db.prepare('SELECT code, arm FROM learners WHERE trial_id = ?').bind(trialId).all(),
    db.prepare('SELECT learner, test, form, seconds FROM sittings WHERE trial_id = ? AND done = 1').bind(trialId).all(),
    db.prepare('SELECT learner, test, code, opportunities, count FROM observations WHERE trial_id = ?').bind(trialId).all(),
    db.prepare('SELECT learner, clock, seconds FROM use_records WHERE trial_id = ?').bind(trialId).all(),
  ]);
  return { learners: learners.results, sittings: sittings.results, observations: observations.results, uses: uses.results };
}

// Close the first part of a trial. The result is written only if no record has arrived since
// it was worked out, so a result always covers every record that was accepted.
export async function closeMain(db, trialId, { result, resultHash, closedOn, next, observations, uses }) {
  const done = await db
    .prepare(
      `UPDATE trials SET status = ?, result = ?, result_hash = ?, closed_on = ?
       WHERE id = ? AND status = 'open'
         AND (SELECT COUNT(*) FROM observations WHERE trial_id = ?) = ?
         AND (SELECT COUNT(*) FROM use_records WHERE trial_id = ?) = ?`,
    )
    .bind(next, JSON.stringify(result), resultHash, closedOn, trialId, trialId, observations, trialId, uses)
    .run();
  return done.meta.changes === 1;
}

// A test that was opened and never handed in holds the moment it was opened and nothing else.
// Once that test can no longer be taken, the row is erased.
export async function dropUnfinished(db, trialId, upToTest) {
  await db.prepare('DELETE FROM sittings WHERE trial_id = ? AND done = 0 AND test <= ?').bind(trialId, upToTest).run();
}

export async function closeRetest(db, trialId, { retest, retestHash, closedOn, observations }) {
  const done = await db
    .prepare(
      `UPDATE trials SET status = 'closed', retest = ?, retest_hash = ?, retest_closed_on = ?
       WHERE id = ? AND status = 'main-closed' AND (SELECT COUNT(*) FROM observations WHERE trial_id = ?) = ?`,
    )
    .bind(JSON.stringify(retest), retestHash, closedOn, trialId, trialId, observations)
    .run();
  return done.meta.changes === 1;
}

// Closed, listed trials of the same lesson and taxonomy, for the educator's comparison.
export async function siblings(db, trial) {
  const { results } = await db
    .prepare(
      `SELECT result FROM trials WHERE listing = 'listed' AND result IS NOT NULL AND id != ?
         AND lesson_id = ? AND taxonomy_id = ? AND taxonomy_version = ? LIMIT 200`,
    )
    .bind(trial.id, trial.lesson_id, trial.taxonomy_id, trial.taxonomy_version)
    .all();
  return results.map((row) => parse(row.result));
}

// People who asked for news of the opening. An address already on the list is left as it is.
export async function addInterest(db, email, wants, day) {
  await db.prepare('INSERT OR IGNORE INTO interest (email, wants, day) VALUES (?, ?, ?)').bind(email, wants, day).run();
}

export async function dropInterest(db, email) {
  await db.prepare('DELETE FROM interest WHERE email = ?').bind(email).run();
}

export async function interestList(db, limit = 10_000) {
  const { results } = await db.prepare('SELECT email, wants, day FROM interest ORDER BY day, email LIMIT ?').bind(limit).all();
  return results;
}
