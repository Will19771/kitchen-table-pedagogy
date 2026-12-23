-- Kitchen Table Pedagogy: the first tables.
--
-- What is kept about a learner is a code number, which tests they took, and counts of codes.
-- There is no column anywhere for a name, an email address, an answer or a recording, and no
-- time of day: only the day.

CREATE TABLE trials (
  id                TEXT PRIMARY KEY,
  registered_on     TEXT NOT NULL,
  registration_hash TEXT NOT NULL,
  plan              TEXT NOT NULL,   -- the frozen plan, as JSON
  tests             TEXT,            -- the sealed tests, as JSON; empty when marking is external
  key_hash          TEXT NOT NULL,   -- SHA-256 of the trial key; the key itself is never kept
  secret            TEXT NOT NULL,   -- drives who takes which form first; never shown
  lesson_id         TEXT NOT NULL,
  lesson_version    TEXT NOT NULL,
  taxonomy_id       TEXT NOT NULL,
  taxonomy_version  TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'main-closed', 'closed')),
  listing           TEXT NOT NULL DEFAULT 'held' CHECK (listing IN ('held', 'listed', 'refused')),
  review            TEXT NOT NULL,   -- the checklist outcome, as JSON
  result            TEXT,            -- written once, when the trial is closed
  result_hash       TEXT,
  closed_on         TEXT,
  retest            TEXT,            -- written once, when the later test is closed
  retest_hash       TEXT,
  retest_closed_on  TEXT
);

CREATE INDEX trials_by_lesson ON trials (lesson_id, taxonomy_id, taxonomy_version);
CREATE INDEX trials_by_listing ON trials (listing, registered_on);

CREATE TABLE learners (
  trial_id   TEXT NOT NULL REFERENCES trials (id),
  code       TEXT NOT NULL,
  position   INTEGER NOT NULL,       -- the order of joining, which decides the form and the version
  first_form TEXT NOT NULL CHECK (first_form IN ('A', 'B')),
  arm        TEXT CHECK (arm IN ('twist', 'parent')),
  PRIMARY KEY (trial_id, code),
  UNIQUE (trial_id, position)
);

CREATE TABLE sittings (
  trial_id   TEXT NOT NULL,
  learner    TEXT NOT NULL,
  test       INTEGER NOT NULL CHECK (test IN (1, 2, 3)),
  form       TEXT CHECK (form IN ('A', 'B', 'C')),
  source     TEXT NOT NULL CHECK (source IN ('page', 'statement')),
  started_at INTEGER,                -- held only while a test is open on the page, then cleared
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  day        TEXT,
  seconds    INTEGER,
  PRIMARY KEY (trial_id, learner, test),
  FOREIGN KEY (trial_id, learner) REFERENCES learners (trial_id, code)
);

CREATE TABLE observations (
  trial_id      TEXT NOT NULL,
  learner       TEXT NOT NULL,
  test          INTEGER NOT NULL,
  code          TEXT NOT NULL,
  opportunities INTEGER NOT NULL CHECK (opportunities >= 1),
  count         INTEGER NOT NULL CHECK (count >= 0 AND count <= opportunities),
  PRIMARY KEY (trial_id, learner, test, code),
  FOREIGN KEY (trial_id, learner, test) REFERENCES sittings (trial_id, learner, test)
);

CREATE TABLE use_records (
  trial_id     TEXT NOT NULL,
  learner      TEXT NOT NULL,
  statement_id TEXT,
  clock        TEXT NOT NULL CHECK (clock IN ('phone', 'app', 'estimate')),
  seconds      INTEGER NOT NULL CHECK (seconds >= 0),
  day          TEXT NOT NULL,
  FOREIGN KEY (trial_id, learner) REFERENCES learners (trial_id, code)
);

CREATE UNIQUE INDEX use_records_once ON use_records (trial_id, statement_id) WHERE statement_id IS NOT NULL;
CREATE INDEX use_records_by_trial ON use_records (trial_id);
