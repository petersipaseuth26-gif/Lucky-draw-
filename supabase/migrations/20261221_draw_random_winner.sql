ALTER TABLE public.draw_logs
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.draw_random_winner(
  p_prize_id UUID
)
RETURNS TABLE (
  winner_log_id UUID,
  participant_id UUID,
  full_name TEXT,
  ticket_code TEXT,
  contact_info TEXT,
  prize_title TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_prize RECORD;
  v_participant RECORD;
  v_log RECORD;
  v_drawn_count INT;
BEGIN
  SELECT * INTO v_prize
  FROM public.prizes
  WHERE id = p_prize_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prize not found';
  END IF;

  SELECT COUNT(*) INTO v_drawn_count
  FROM public.draw_logs
  WHERE prize_id = p_prize_id;

  IF v_drawn_count >= v_prize.total_quantity THEN
    RAISE EXCEPTION 'Prize quota reached (% / %)', v_drawn_count, v_prize.total_quantity;
  END IF;

  SELECT p.* INTO v_participant
  FROM public.participants p
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.draw_logs dl
    WHERE dl.participant_id = p.id
  )
  ORDER BY random()
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No eligible participants left';
  END IF;

  INSERT INTO public.draw_logs (prize_id, participant_id)
  VALUES (p_prize_id, v_participant.id)
  RETURNING * INTO v_log;

  RETURN QUERY
  SELECT
    v_log.id,
    v_participant.id,
    v_participant.full_name,
    v_participant.ticket_code,
    v_participant.contact_info,
    v_prize.title;
END;
$$;
