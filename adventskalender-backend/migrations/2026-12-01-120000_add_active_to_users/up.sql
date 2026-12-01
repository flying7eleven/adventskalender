-- Users are deactivated instead of deleted, since winners and audit entries reference them. A
-- deactivated user cannot log in and its sessions are rejected.
ALTER TABLE users
    ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
