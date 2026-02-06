-- P0: Rate limiting counters + client error reporting

-- ============================================
-- RATE LIMIT COUNTERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS rate_limit_counters (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at TIMESTAMPTZ NOT NULL
);

-- ============================================
-- CLIENT ERRORS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS client_errors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  platform TEXT,
  route TEXT,
  message TEXT NOT NULL,
  stack TEXT,
  context JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE rate_limit_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_errors ENABLE ROW LEVEL SECURITY;

-- No policies: service role only (API server)

-- ============================================
-- RATE LIMIT FUNCTION
-- ============================================
CREATE OR REPLACE FUNCTION rate_limit_hit(p_key TEXT, p_window_ms INTEGER)
RETURNS TABLE(count INTEGER, reset_at TIMESTAMPTZ) AS $$
DECLARE
  now_ts TIMESTAMPTZ := NOW();
  window_interval INTERVAL := (p_window_ms || ' milliseconds')::INTERVAL;
BEGIN
  LOOP
    UPDATE rate_limit_counters
      SET count = CASE WHEN now_ts >= reset_at THEN 1 ELSE count + 1 END,
          reset_at = CASE WHEN now_ts >= reset_at THEN now_ts + window_interval ELSE reset_at END
      WHERE key = p_key
      RETURNING rate_limit_counters.count, rate_limit_counters.reset_at
      INTO count, reset_at;

    IF FOUND THEN
      RETURN NEXT;
      RETURN;
    END IF;

    BEGIN
      INSERT INTO rate_limit_counters (key, count, reset_at)
      VALUES (p_key, 1, now_ts + window_interval)
      RETURNING rate_limit_counters.count, rate_limit_counters.reset_at
      INTO count, reset_at;
      RETURN NEXT;
      RETURN;
    EXCEPTION WHEN unique_violation THEN
      -- retry on race
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;
