-- The trial a lesson was started from, for a plan that names one.
--
-- The same id is inside the frozen plan, as "lesson.made_from". It is kept in a column of its
-- own as well, so that the page of a trial can list the trials that were started from it
-- without reading every plan. It is the id of a trial, and says nothing about a learner.

ALTER TABLE trials ADD COLUMN made_from TEXT;

CREATE INDEX trials_by_made_from ON trials (made_from);
