-- The number of winners a day allows: the single row of default_winner_limit applies to every day
-- without an override in winner_limits. Picks lock the default row shared and limit changes lock it
-- exclusively, so a pick and a limit change on the same day can never interleave.
CREATE TABLE default_winner_limit
(
    id          BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    max_winners SMALLINT NOT NULL CHECK (max_winners BETWEEN 0 AND 26)
);
INSERT INTO default_winner_limit (max_winners) VALUES (8);

CREATE TABLE winner_limits
(
    day         DATE PRIMARY KEY,
    max_winners SMALLINT NOT NULL CHECK (max_winners BETWEEN 0 AND 26)
);
