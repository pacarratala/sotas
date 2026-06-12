-- 1. Schema: template_task_checklist_items
CREATE TABLE public.template_task_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_task_id uuid NOT NULL REFERENCES public.template_tasks(id) ON DELETE CASCADE,
  title text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_task_checklist_items TO authenticated;
GRANT ALL ON public.template_task_checklist_items TO service_role;

ALTER TABLE public.template_task_checklist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY ttci_select_visible
ON public.template_task_checklist_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.template_tasks tt
  JOIN public.templates t ON t.id = tt.template_id
  WHERE tt.id = template_task_checklist_items.template_task_id
    AND (t.origin = 'builtin' OR t.owner_id = auth.uid())
));

CREATE POLICY ttci_insert_own
ON public.template_task_checklist_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.template_tasks tt
  JOIN public.templates t ON t.id = tt.template_id
  WHERE tt.id = template_task_checklist_items.template_task_id
    AND t.owner_id = auth.uid() AND t.origin = 'custom'
));

CREATE POLICY ttci_update_own
ON public.template_task_checklist_items FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.template_tasks tt
  JOIN public.templates t ON t.id = tt.template_id
  WHERE tt.id = template_task_checklist_items.template_task_id
    AND t.owner_id = auth.uid() AND t.origin = 'custom'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.template_tasks tt
  JOIN public.templates t ON t.id = tt.template_id
  WHERE tt.id = template_task_checklist_items.template_task_id
    AND t.owner_id = auth.uid() AND t.origin = 'custom'
));

CREATE POLICY ttci_delete_own
ON public.template_task_checklist_items FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.template_tasks tt
  JOIN public.templates t ON t.id = tt.template_id
  WHERE tt.id = template_task_checklist_items.template_task_id
    AND t.owner_id = auth.uid() AND t.origin = 'custom'
));

CREATE INDEX template_task_checklist_items_task_id_idx
  ON public.template_task_checklist_items(template_task_id, sort_order);

-- 2. Idempotent seed for builtin templates
DO $$
DECLARE
  _ttid uuid;
  _pairs jsonb := '[
    {"tpl":"SEO Onboarding","task":"Kick-off call with client","items":["Prepare agenda","Introduce the team","Confirm goals and success criteria","Schedule next check-in"]},
    {"tpl":"SEO Onboarding","task":"Collect access (GA, GSC, CMS, hosting)","items":["Request GA access","Request GSC access","Get CMS login","Get hosting / FTP credentials","Store credentials securely"]},
    {"tpl":"SEO Onboarding","task":"Technical SEO audit","items":["Crawl with Screaming Frog","Check robots.txt and sitemap","Validate hreflang","Review Core Web Vitals","Identify duplicate content","Document findings"]},
    {"tpl":"SEO Onboarding","task":"Content audit","items":["Inventory all URLs","Classify pages by topic and intent","Identify thin or duplicate content","Flag underperformers","Recommend keep / update / merge / remove"]},
    {"tpl":"SEO Onboarding","task":"Keyword research and mapping","items":["Build seed keyword list","Expand via SEMrush or Ahrefs","Cluster by intent","Map keywords to existing pages","Identify content gaps"]},
    {"tpl":"SEO Onboarding","task":"Quick-win recommendations document","items":["Identify top 10 quick wins","Estimate impact and effort","Write actionable steps","Share document with client"]},

    {"tpl":"Monthly SEO Maintenance","task":"GSC and GA performance review","items":["Pull last 30 days of GSC data","Pull last 30 days of GA data","Compare to previous period","Flag anomalies and outliers"]},
    {"tpl":"Monthly SEO Maintenance","task":"Refresh 2-3 underperforming pages","items":["Pick target pages","Audit current content","Update copy and metadata","Republish and resubmit in GSC"]},
    {"tpl":"Monthly SEO Maintenance","task":"Compile monthly performance report","items":["Pull GA data","Pull GSC data","Pull rank tracking data","Build executive summary","Add insights and next steps"]},
    {"tpl":"Monthly SEO Maintenance","task":"Monthly client review call","items":["Prepare slides","Send agenda 24h before","Run the call","Send recap email"]},

    {"tpl":"Content Marketing Sprint","task":"Keyword + SERP analysis for each topic","items":["Pull keyword volumes","Analyze top 10 SERPs","Identify content angles","Map secondary keywords"]},
    {"tpl":"Content Marketing Sprint","task":"Write detailed brief for article 1","items":["Define target keyword and intent","Outline H2 / H3 structure","List internal links to include","Suggest sources and references"]},
    {"tpl":"Content Marketing Sprint","task":"Write detailed brief for article 2","items":["Define target keyword and intent","Outline H2 / H3 structure","List internal links to include","Suggest sources and references"]},
    {"tpl":"Content Marketing Sprint","task":"Draft article 1","items":["Write intro","Develop main sections","Add examples and visuals","Self-review pass"]},
    {"tpl":"Content Marketing Sprint","task":"Edit and proof all articles","items":["Grammar and style pass","Fact-check claims","SEO check (title, meta, headings)","Add CTA"]},
    {"tpl":"Content Marketing Sprint","task":"Format and publish in CMS","items":["Upload draft to CMS","Set metadata","Add featured image","Publish or schedule"]},

    {"tpl":"Quarterly Business Review","task":"Pull quarterly data (GA, GSC, rank, conversions)","items":["GA quarterly export","GSC quarterly export","Rank tracking quarterly export","Conversions / CRM export"]},
    {"tpl":"Quarterly Business Review","task":"Compare to previous quarter and YoY","items":["Build comparison tables","Calculate deltas","Identify trends and outliers"]},
    {"tpl":"Quarterly Business Review","task":"Build slide deck","items":["Cover + agenda","Performance section","Insights section","Roadmap for next quarter","Q&A slide"]},
    {"tpl":"Quarterly Business Review","task":"Run the QBR meeting","items":["Open with summary","Walk through wins","Walk through opportunities","Align on priorities for next quarter"]},

    {"tpl":"Backlink Outreach Campaign","task":"Build prospect list (50 sites)","items":["Identify niche directories","Search for guest post opportunities","Find broken links to target","Verify domains in tools (DR, traffic)","Add to spreadsheet with contact info"]},
    {"tpl":"Backlink Outreach Campaign","task":"Qualify prospects (DR, relevance, contact info)","items":["Check DR / DA","Check organic traffic","Validate topical relevance","Find decision-maker contact"]},
    {"tpl":"Backlink Outreach Campaign","task":"Personalize and send first wave (25)","items":["Draft outreach templates","Personalize 25 emails","Send via outreach tool","Log activity in CRM"]},
    {"tpl":"Backlink Outreach Campaign","task":"Track responses and placements","items":["Monitor inbox daily","Update outreach tracker","Confirm published links","Capture screenshots of placements"]},

    {"tpl":"Website Migration Checklist","task":"Crawl old site and save URL inventory","items":["Run Screaming Frog crawl","Export URL inventory","Categorize URLs","Save baseline ranking data"]},
    {"tpl":"Website Migration Checklist","task":"Build 301 redirect map","items":["Map all old URLs to new equivalents","Identify pages with no equivalent (404 strategy)","Handle parameter URLs","Validate mappings with stakeholder"]},
    {"tpl":"Website Migration Checklist","task":"Validate redirect map on staging","items":["Spot-check 20 redirects","Test edge cases","Verify status codes"]},
    {"tpl":"Website Migration Checklist","task":"Push redirects live","items":["Coordinate with dev team","Deploy redirects","Smoke-test top 50 URLs"]},
    {"tpl":"Website Migration Checklist","task":"Verify HTTPS, sitemap, robots.txt on production","items":["Check HTTPS on all key pages","Validate sitemap.xml","Validate robots.txt","Submit sitemap in GSC"]},
    {"tpl":"Website Migration Checklist","task":"Daily monitoring of GSC errors (7 days)","items":["Check coverage report daily","Resolve new errors","Log issues found","Daily standup update"]}
  ]'::jsonb;
  _row jsonb;
  _item text;
  _i int;
BEGIN
  FOR _row IN SELECT * FROM jsonb_array_elements(_pairs)
  LOOP
    SELECT tt.id INTO _ttid
    FROM public.template_tasks tt
    JOIN public.templates t ON t.id = tt.template_id
    WHERE t.origin = 'builtin'
      AND t.name = (_row->>'tpl')
      AND tt.title = (_row->>'task')
    LIMIT 1;

    IF _ttid IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.template_task_checklist_items WHERE template_task_id = _ttid
    ) THEN
      _i := 0;
      FOR _item IN SELECT jsonb_array_elements_text(_row->'items')
      LOOP
        _i := _i + 1;
        INSERT INTO public.template_task_checklist_items(template_task_id, title, sort_order)
        VALUES (_ttid, _item, _i * 10);
      END LOOP;
    END IF;
  END LOOP;
END $$;