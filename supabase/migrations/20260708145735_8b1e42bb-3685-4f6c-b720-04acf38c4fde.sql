CREATE TABLE public.pwa_install_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event TEXT NOT NULL CHECK (event IN ('prompt_shown','prompt_accepted','prompt_dismissed','installed','ios_guide_shown')),
  platform TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.pwa_install_events TO authenticated;
GRANT INSERT ON public.pwa_install_events TO anon, authenticated;
GRANT ALL ON public.pwa_install_events TO service_role;

ALTER TABLE public.pwa_install_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can log install events"
  ON public.pwa_install_events FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

CREATE POLICY "Super admins can read install events"
  ON public.pwa_install_events FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::app_role));

CREATE INDEX pwa_install_events_created_at_idx ON public.pwa_install_events (created_at DESC);
CREATE INDEX pwa_install_events_event_idx ON public.pwa_install_events (event);