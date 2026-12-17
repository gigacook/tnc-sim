-- Save rows of the gigacook kit (P1 1d): only ever added. No route updates or deletes a row; deleting the user
-- removes theirs (ON DELETE CASCADE). `data` is the kit's SaveInput as JSON: product, scenario, unit, seed,
-- decisions, score, version.
CREATE TABLE saves (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  id          TEXT NOT NULL,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product     TEXT NOT NULL,
  scenario    TEXT NOT NULL,
  data        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE (owner_id, id) -- the id is the kit's row id; an imported row keeps it, in each account that imports it
);
CREATE INDEX saves_owner ON saves (owner_id, seq);

-- The kit's plan (P1 8b) per account: free, pro, class or company. Only an admin sets it (PATCH /admin/users/{id}).
ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
