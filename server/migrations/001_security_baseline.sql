-- Run once against the existing LearnHub Supabase database.
-- Gives new user rows a database-generated ID without changing existing IDs.
CREATE SEQUENCE IF NOT EXISTS users_id_seq;
SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 0) + 1, false);
ALTER TABLE users ALTER COLUMN id SET DEFAULT nextval('users_id_seq');
ALTER SEQUENCE users_id_seq OWNED BY users.id;

-- Keep the credential column private to server code. Application credentials are
-- stored as scrypt hashes after registration or successful legacy login.
COMMENT ON COLUMN users.password IS 'Server-only credential hash; legacy plaintext rows are upgraded on successful login.';
