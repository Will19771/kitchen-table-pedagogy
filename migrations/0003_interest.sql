-- People who asked to be told when the site opens to home educating families.
--
-- This is the one table that holds a contact detail. It is about an adult who typed their own
-- address into the form at /join, and it says nothing about a learner. Only the day is kept,
-- not the time of day, and nothing about the device or connection.

CREATE TABLE interest (
  email TEXT PRIMARY KEY,
  wants TEXT,
  day   TEXT NOT NULL
);
