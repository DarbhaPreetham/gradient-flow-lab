CREATE TABLE public.campaign_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 source text NOT NULL CHECK (source ~ '^[a-z0-9_-]{1,80}$'),
 medium text NOT NULL CHECK (medium ~ '^[a-z0-9_-]{1,80}$'),
 campaign text NOT NULL CHECK (campaign ~ '^[a-z0-9_-]{1,80}$')
);
GRANT ALL ON public.campaign_sessions TO service_role;
REVOKE ALL ON public.campaign_sessions FROM anon, authenticated;
ALTER TABLE public.campaign_sessions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.campaign_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 session_id uuid NOT NULL REFERENCES public.campaign_sessions(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 event_name text NOT NULL CHECK (event_name IN ('campaign_visit','game_start','puzzle_complete')),
 attempt_id uuid NOT NULL,
 level_id text CHECK (level_id ~ '^l([1-9]|1[0-2])$'),
 UNIQUE (session_id, event_name, attempt_id)
);
GRANT ALL ON public.campaign_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.campaign_events_id_seq TO service_role;
REVOKE ALL ON public.campaign_events FROM anon, authenticated;
ALTER TABLE public.campaign_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX campaign_events_session_idx ON public.campaign_events(session_id);
CREATE OR REPLACE FUNCTION public.begin_campaign_session(p_source text, p_medium text, p_campaign text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
 IF p_source IS NULL OR p_medium IS NULL OR p_campaign IS NULL OR
 p_source !~ '^[a-z0-9_-]{1,80}$' OR p_medium !~ '^[a-z0-9_-]{1,80}$' OR p_campaign !~ '^[a-z0-9_-]{1,80}$' THEN
 RAISE EXCEPTION 'Invalid campaign';
 END IF;
 INSERT INTO public.campaign_sessions(source,medium,campaign) VALUES(p_source,p_medium,p_campaign) RETURNING id INTO v_id;
 INSERT INTO public.campaign_events(session_id,event_name,attempt_id) VALUES(v_id,'campaign_visit',v_id);
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.begin_campaign_session(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.begin_campaign_session(text,text,text) TO anon, authenticated;
CREATE OR REPLACE FUNCTION public.record_campaign_event(p_session_id uuid, p_event_name text, p_attempt_id uuid, p_level_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF p_event_name IS NULL OR p_event_name NOT IN ('game_start','puzzle_complete') OR p_attempt_id IS NULL OR
 p_level_id IS NULL OR p_level_id !~ '^l([1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Invalid event'; END IF;
 PERFORM 1 FROM public.campaign_sessions WHERE id = p_session_id AND created_at > now() - interval '30 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF (SELECT count(*) FROM public.campaign_events WHERE session_id=p_session_id) >= 100 THEN RETURN false; END IF;
 IF p_event_name = 'puzzle_complete' AND NOT EXISTS (
 SELECT 1 FROM public.campaign_events WHERE session_id=p_session_id AND event_name='game_start' AND attempt_id=p_attempt_id AND level_id=p_level_id
 ) THEN RETURN false; END IF;
 INSERT INTO public.campaign_events(session_id,event_name,attempt_id,level_id)
 VALUES(p_session_id,p_event_name,p_attempt_id,p_level_id) ON CONFLICT DO NOTHING;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.record_campaign_event(uuid,text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_campaign_event(uuid,text,uuid,text) TO anon, authenticated;
COMMENT ON TABLE public.campaign_sessions IS 'Short-lived campaign session capabilities; no public reads or direct writes. Self-reported analytics, not verified identities.';
COMMENT ON TABLE public.campaign_events IS 'Private campaign conversion events, capped at 100 per session. No account identifiers.';