CREATE TABLE IF NOT EXISTS company_email_integrations (
  company_id BIGINT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'gmail' CHECK (provider = 'gmail'),
  sender_email TEXT NOT NULL,
  refresh_token_encrypted TEXT NOT NULL,
  connected_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
