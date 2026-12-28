CREATE TABLE public.feature_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  title text NOT NULL,
  summary text NOT NULL,
  user_value text NOT NULL,
  effort text NOT NULL CHECK (effort IN ('small', 'medium', 'large')),
  build_brief text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feature_proposals_owner_created_idx ON public.feature_proposals (owner_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.feature_proposals TO authenticated;
GRANT ALL ON public.feature_proposals TO service_role;
ALTER TABLE public.feature_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feature_proposals_owner_select" ON public.feature_proposals
FOR SELECT TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "feature_proposals_owner_insert" ON public.feature_proposals
FOR INSERT TO authenticated
WITH CHECK (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "feature_proposals_owner_update" ON public.feature_proposals
FOR UPDATE TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'))
WITH CHECK (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));