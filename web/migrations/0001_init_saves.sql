CREATE TABLE IF NOT EXISTS saves (
  id TEXT PRIMARY KEY,
  edit_token_hash TEXT NOT NULL,
  puzzle_file TEXT NOT NULL,
  move_count INTEGER NOT NULL DEFAULT 0,
  is_solved INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saves_updated_at ON saves(updated_at);
