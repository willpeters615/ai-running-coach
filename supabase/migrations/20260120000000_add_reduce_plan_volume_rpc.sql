-- Add RPC used by adaptation apply flow
-- reduce_plan_volume(plan_id, start_date, end_date, percent)
-- Reduces target distances (and optionally duration) for all non-rest days in range.

CREATE OR REPLACE FUNCTION public.reduce_plan_volume(
  p_plan_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_percent NUMERIC
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_multiplier NUMERIC;
  v_rows INTEGER;
BEGIN
  IF p_percent IS NULL OR p_percent <= 0 THEN
    RETURN 0;
  END IF;

  IF p_percent >= 100 THEN
    RAISE EXCEPTION 'p_percent must be < 100';
  END IF;

  v_multiplier := (100 - p_percent) / 100;

  UPDATE public.plan_days
  SET
    target_distance_km = CASE
      WHEN target_distance_km IS NULL THEN NULL
      ELSE ROUND((target_distance_km * v_multiplier)::numeric, 1)
    END,
    target_duration_min = CASE
      WHEN target_duration_min IS NULL THEN NULL
      ELSE GREATEST(0, FLOOR(target_duration_min * v_multiplier)::int)
    END,
    status = CASE
      WHEN status = 'scheduled' THEN 'modified'
      ELSE status
    END
  WHERE
    plan_id = p_plan_id
    AND date >= p_start_date
    AND date <= p_end_date
    AND workout_type <> 'rest';

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;


