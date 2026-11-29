CREATE TABLE invitations (
  github_id INTEGER PRIMARY KEY CHECK (github_id > 0),
  login TEXT NOT NULL CHECK (length(login) BETWEEN 1 AND 39),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'invited', 'member', 'retry')),
  updated_at INTEGER NOT NULL CHECK (updated_at > 0)
);
