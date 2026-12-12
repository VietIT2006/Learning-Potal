-- Run once against the existing LearnHub Supabase database.
-- Gives new user rows a database-generated ID without changing existing IDs.
CREATE SEQUENCE IF NOT EXISTS users_id_seq;
SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 0) + 1, false);
ALTER TABLE users ALTER COLUMN id SET DEFAULT nextval('users_id_seq');
ALTER SEQUENCE users_id_seq OWNED BY users.id;
ALTER TABLE users ADD COLUMN IF NOT EXISTS balance BIGINT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- Move credentials out of the client-visible profile table. Legacy plaintext is
-- retained only in this private table until that user completes a successful login.
CREATE TABLE IF NOT EXISTS user_credentials (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  two_factor_secret TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE user_credentials ADD COLUMN IF NOT EXISTS two_factor_secret TEXT;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password'
  ) THEN
    INSERT INTO user_credentials (user_id, password_hash)
    SELECT id, password FROM users
    ON CONFLICT (user_id) DO NOTHING;
    ALTER TABLE users DROP COLUMN password;
  END IF;
END;
$$;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'two_factor_secret'
  ) THEN
    UPDATE user_credentials SET two_factor_secret = users.two_factor_secret
    FROM users WHERE users.id = user_credentials.user_id AND user_credentials.two_factor_secret IS NULL;
    ALTER TABLE users DROP COLUMN two_factor_secret;
  END IF;
END;
$$;
ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE user_credentials FROM PUBLIC, anon, authenticated;

-- Server-owned wallet top-ups. A signed PayOS webhook is the only payment signal
-- that can credit a user's balance.
CREATE TABLE IF NOT EXISTS wallet_topups (
  id BIGSERIAL PRIMARY KEY,
  order_code BIGINT NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount >= 10000 AND amount <= 50000000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  payment_link_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);
ALTER TABLE wallet_topups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE wallet_topups FROM anon, authenticated;
GRANT ALL ON TABLE wallet_topups, user_credentials TO service_role;
GRANT USAGE, SELECT ON SEQUENCE wallet_topups_id_seq, users_id_seq TO service_role;

CREATE OR REPLACE FUNCTION credit_wallet_topup(p_order_code BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  topup wallet_topups%ROWTYPE;
BEGIN
  SELECT * INTO topup FROM wallet_topups WHERE order_code = p_order_code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Top-up not found'; END IF;
  IF topup.status = 'paid' THEN RETURN FALSE; END IF;
  IF topup.status <> 'pending' THEN RAISE EXCEPTION 'Top-up is not payable'; END IF;

  UPDATE users SET balance = COALESCE(balance, 0) + topup.amount WHERE id = topup.user_id;
  UPDATE wallet_topups SET status = 'paid', paid_at = now() WHERE id = topup.id;
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION credit_wallet_topup(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION credit_wallet_topup(BIGINT) TO service_role;
