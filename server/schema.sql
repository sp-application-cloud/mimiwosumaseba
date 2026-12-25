CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, secret_hash TEXT NOT NULL,
  nickname TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scores (
  session_id TEXT PRIMARY KEY, player_id TEXT NOT NULL, mode TEXT NOT NULL, level INTEGER NOT NULL,
  score INTEGER NOT NULL, correct INTEGER NOT NULL, total INTEGER NOT NULL, avg_ms INTEGER NOT NULL, max_streak INTEGER NOT NULL,
  seed TEXT NOT NULL, finished_at INTEGER NOT NULL, received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scores_time ON scores (received_at);
CREATE INDEX IF NOT EXISTS scores_player ON scores (player_id, mode);
CREATE TABLE IF NOT EXISTS reports (reporter_id TEXT NOT NULL, target_public_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (reporter_id, target_public_id));
CREATE TABLE IF NOT EXISTS rejections (id INTEGER PRIMARY KEY AUTOINCREMENT, player_id TEXT NOT NULL, reason TEXT NOT NULL, received_at INTEGER NOT NULL);
