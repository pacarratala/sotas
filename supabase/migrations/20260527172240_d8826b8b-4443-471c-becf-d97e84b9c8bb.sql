
DO $$
DECLARE
  tpl_id uuid;
BEGIN
  -- 1. SEO Onboarding
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='SEO Onboarding' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('SEO Onboarding','Complete onboarding sequence for a new SEO client. Covers initial audits, setup, and kick-off.','onboarding','indigo','ti-rocket','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Kick-off call with client','high',0,'Discovery',1),
      (tpl_id,'Collect access (GA, GSC, CMS, hosting)','high',1,'Discovery',2),
      (tpl_id,'Define KPIs and reporting cadence','high',2,'Discovery',3),
      (tpl_id,'Technical SEO audit','high',5,'Audits',4),
      (tpl_id,'Content audit','medium',7,'Audits',5),
      (tpl_id,'Backlink profile audit','medium',7,'Audits',6),
      (tpl_id,'Competitor analysis (top 5)','medium',10,'Audits',7),
      (tpl_id,'Keyword research and mapping','high',12,'Strategy',8),
      (tpl_id,'Quick-win recommendations document','high',14,'Strategy',9),
      (tpl_id,'Set up rank tracking','medium',14,'Setup',10),
      (tpl_id,'Set up reporting dashboard','medium',14,'Setup',11),
      (tpl_id,'Present 90-day roadmap to client','high',18,'Delivery',12);
  END IF;

  -- 2. Monthly SEO Maintenance
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='Monthly SEO Maintenance' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('Monthly SEO Maintenance','Recurring monthly tasks to maintain and report on SEO performance.','seo','teal','ti-calendar-month','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Rank tracking review','medium',0,'Tracking',1),
      (tpl_id,'GSC and GA performance review','medium',1,'Tracking',2),
      (tpl_id,'Identify content gaps from queries','medium',3,'Content',3),
      (tpl_id,'Refresh 2-3 underperforming pages','medium',7,'Content',4),
      (tpl_id,'Outreach: 5 backlink prospects','low',5,'Off-page',5),
      (tpl_id,'Compile monthly performance report','high',25,'Reporting',6),
      (tpl_id,'Monthly client review call','high',28,'Reporting',7);
  END IF;

  -- 3. Content Marketing Sprint
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='Content Marketing Sprint' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('Content Marketing Sprint','Two-week sprint to research, brief, write, and publish a batch of 4 articles.','content','amber','ti-edit','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Identify 4 target topics','high',0,'Research',1),
      (tpl_id,'Keyword + SERP analysis for each topic','high',2,'Research',2),
      (tpl_id,'Write detailed brief for article 1','medium',3,'Briefs',3),
      (tpl_id,'Write detailed brief for article 2','medium',3,'Briefs',4),
      (tpl_id,'Write detailed brief for article 3','medium',4,'Briefs',5),
      (tpl_id,'Write detailed brief for article 4','medium',4,'Briefs',6),
      (tpl_id,'Draft article 1','medium',7,'Drafts',7),
      (tpl_id,'Draft article 2','medium',8,'Drafts',8),
      (tpl_id,'Draft article 3','medium',9,'Drafts',9),
      (tpl_id,'Draft article 4','medium',10,'Drafts',10),
      (tpl_id,'Edit and proof all articles','medium',12,'Review',11),
      (tpl_id,'Format and publish in CMS','medium',13,'Publish',12),
      (tpl_id,'Schedule social distribution','low',14,'Publish',13);
  END IF;

  -- 4. Quarterly Business Review
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='Quarterly Business Review' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('Quarterly Business Review','Prepare and deliver a quarterly review meeting with strategic insights.','reporting','violet','ti-presentation','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Pull quarterly data (GA, GSC, rank, conversions)','high',0,'Data',1),
      (tpl_id,'Compare to previous quarter and YoY','high',2,'Data',2),
      (tpl_id,'Identify 3 wins and 3 opportunities','high',4,'Insights',3),
      (tpl_id,'Draft strategic recommendations for next quarter','high',6,'Insights',4),
      (tpl_id,'Build slide deck','high',8,'Deliverable',5),
      (tpl_id,'Internal review of deck','medium',10,'Deliverable',6),
      (tpl_id,'Send agenda to client','medium',11,'Meeting',7),
      (tpl_id,'Run the QBR meeting','high',14,'Meeting',8),
      (tpl_id,'Send recap email with action items','high',15,'Follow-up',9);
  END IF;

  -- 5. Backlink Outreach Campaign
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='Backlink Outreach Campaign' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('Backlink Outreach Campaign','Structured 3-week link-building outreach for a single target page.','seo','rose','ti-link','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Define target page and angle','high',0,'Setup',1),
      (tpl_id,'Build prospect list (50 sites)','high',3,'Setup',2),
      (tpl_id,'Qualify prospects (DR, relevance, contact info)','medium',5,'Setup',3),
      (tpl_id,'Personalize and send first wave (25)','medium',7,'Outreach',4),
      (tpl_id,'Send first follow-up','medium',12,'Outreach',5),
      (tpl_id,'Personalize and send second wave (25)','medium',14,'Outreach',6),
      (tpl_id,'Send second follow-up','low',18,'Outreach',7),
      (tpl_id,'Track responses and placements','medium',21,'Tracking',8),
      (tpl_id,'Report results to client','medium',21,'Wrap-up',9);
  END IF;

  -- 6. Website Migration Checklist
  IF NOT EXISTS (SELECT 1 FROM public.templates WHERE name='Website Migration Checklist' AND origin='builtin') THEN
    INSERT INTO public.templates (name, description, category, color, icon, origin, owner_id)
    VALUES ('Website Migration Checklist','Pre-launch, launch-day, and post-launch checklist for a website migration to avoid SEO disasters.','audit','pink','ti-arrows-transfer-up','builtin',NULL)
    RETURNING id INTO tpl_id;
    INSERT INTO public.template_tasks (template_id, title, priority, due_offset_days, sub_project_label, sort_order) VALUES
      (tpl_id,'Crawl old site and save URL inventory','high',-14,'Pre-launch',1),
      (tpl_id,'Build 301 redirect map','high',-10,'Pre-launch',2),
      (tpl_id,'Validate redirect map on staging','high',-5,'Pre-launch',3),
      (tpl_id,'Check robots.txt and sitemap on staging','high',-3,'Pre-launch',4),
      (tpl_id,'Verify analytics + GSC tracking on staging','high',-2,'Pre-launch',5),
      (tpl_id,'Push redirects live','high',0,'Launch day',6),
      (tpl_id,'Verify HTTPS, sitemap, robots.txt on production','high',0,'Launch day',7),
      (tpl_id,'Resubmit sitemap in GSC','high',0,'Launch day',8),
      (tpl_id,'Daily monitoring of GSC errors (7 days)','high',1,'Post-launch',9),
      (tpl_id,'Recrawl site and compare to inventory','high',3,'Post-launch',10),
      (tpl_id,'Check rank positions for top 20 keywords','medium',7,'Post-launch',11),
      (tpl_id,'Final migration report','medium',14,'Post-launch',12);
  END IF;
END $$;
