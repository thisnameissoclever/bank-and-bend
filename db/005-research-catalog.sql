CREATE TABLE IF NOT EXISTS public.research_catalog (
 id integer PRIMARY KEY CHECK (id = 1),
 revision integer NOT NULL CHECK (revision > 0),
 source_commit text NOT NULL CHECK (source_commit ~ '^[0-9a-f]{40}$'),
 digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
 payload text NOT NULL CHECK (length(payload) > 0 AND payload ~ '^[A-Za-z0-9+/]+={0,2}$' AND length(payload) % 4 = 0)
);

ALTER TABLE public.research_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.research_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.research_catalog TO service_role;
