-- Every user has a role: admins configure the raffle and manage users, drawers pick winners.
-- Existing users become admins, so nobody loses a right; users created later default to drawer.
ALTER TABLE users
    ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'drawer'));
ALTER TABLE users
    ALTER COLUMN role SET DEFAULT 'drawer';
