-- Safe to run again: nothing here replaces what is already stored.
CREATE TABLE IF NOT EXISTS secrets (id INTEGER PRIMARY KEY CHECK (id = 1), ticket_key TEXT NOT NULL);
INSERT OR IGNORE INTO secrets VALUES (1, hex(randomblob(32)));

-- `id` is a hash of the secret key kept on the player's device. The name is only ever read by the owner.
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL) WITHOUT ROWID;

-- The best run of each player on each board.
CREATE TABLE IF NOT EXISTS scores (player TEXT, board TEXT, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, board)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS scores_by_rank ON scores (board, score);

-- Tickets already used. The id starts with the time, so old ones can be cleared by key.
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, score INTEGER NOT NULL) WITHOUT ROWID;

-- How many players sit in each $500 step of a board, so a rank never needs to read everybody. BAND in board.ts must match.
CREATE TABLE IF NOT EXISTS bands (board TEXT, band INTEGER, players INTEGER NOT NULL, PRIMARY KEY (board, band)) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS score_added AFTER INSERT ON scores BEGIN
  INSERT INTO bands VALUES (new.board, new.score / 500, 1) ON CONFLICT DO UPDATE SET players = players + 1;
END;
CREATE TRIGGER IF NOT EXISTS score_raised AFTER UPDATE OF score ON scores WHEN old.score / 500 <> new.score / 500 BEGIN
  UPDATE bands SET players = players - 1 WHERE board = old.board AND band = old.score / 500;
  INSERT INTO bands VALUES (new.board, new.score / 500, 1) ON CONFLICT DO UPDATE SET players = players + 1;
END;
CREATE TRIGGER IF NOT EXISTS score_removed AFTER DELETE ON scores BEGIN
  UPDATE bands SET players = players - 1 WHERE board = old.board AND band = old.score / 500;
END;
