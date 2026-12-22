CREATE TABLE IF NOT EXISTS pocket_traveler_names (
  member_id INTEGER PRIMARY KEY CHECK(member_id BETWEEN 1 AND 16),
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 24)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pocket_traveler_check (
  member_id INTEGER NOT NULL CHECK(member_id BETWEEN 1 AND 16),
  task_id TEXT NOT NULL,
  done INTEGER NOT NULL CHECK(done IN (0,1)),
  PRIMARY KEY(member_id,task_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pocket_traveler_task (
  member_id INTEGER NOT NULL CHECK(member_id BETWEEN 1 AND 16),
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(member_id,id)
);
