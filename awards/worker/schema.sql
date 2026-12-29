CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  voter TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cleanup_sessions ON sessions(expires);
CREATE TABLE IF NOT EXISTS ballots (
  round TEXT NOT NULL,
  voter TEXT NOT NULL,
  answers TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(round, voter)
);
