-- Every old request asked for a list of influencers. Now one request is about one person, so each name gets its own.
UPDATE "requests" r SET "state" = CASE WHEN r."deal_id" IS NOT NULL THEN 'campaign' ELSE COALESCE((SELECT CASE m."meta"->>'kind' WHEN 'won' THEN 'campaign' WHEN 'lost' THEN 'rejected' ELSE 'new' END FROM "master_items" m WHERE m."id" = r."status_id"), 'new') END, "group_key" = 'old-' || r."id";--> statement-breakpoint
INSERT INTO "requests" ("brand_id","company","name","phone","email","message","budget","needed_by","deal_id","source","notes","is_sample","created_at","state","group_key","influencer_id")
SELECT r."brand_id",r."company",r."name",r."phone",r."email",r."message",r."budget",r."needed_by",r."deal_id",r."source",r."notes",r."is_sample",r."created_at",r."state",r."group_key",p.person
FROM "requests" r CROSS JOIN LATERAL unnest(r."influencer_ids") WITH ORDINALITY AS p(person, place)
WHERE p.place > 1 AND EXISTS (SELECT 1 FROM "influencers" i WHERE i."id" = p.person);--> statement-breakpoint
UPDATE "requests" r SET "influencer_id" = r."influencer_ids"[1] WHERE EXISTS (SELECT 1 FROM "influencers" i WHERE i."id" = r."influencer_ids"[1]);--> statement-breakpoint
ALTER TABLE "requests" DROP CONSTRAINT "requests_status_id_master_items_id_fk";
--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "influencer_ids";--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "status_id";--> statement-breakpoint
DELETE FROM "master_items" WHERE "type" = 'request_status';--> statement-breakpoint
INSERT INTO "master_items" ("type","name","color","meta","sort") SELECT 'request_status', v.name, v.color, jsonb_build_object('kind', v.kind), v.sort FROM (VALUES ('new','Waiting for review','#B45309',0), ('info','More details needed','#7C3AED',1), ('approved','Sent to the influencer','#1D4ED8',2), ('accepted','Influencer accepted','#0F766E',3), ('declined','Influencer declined','#B42318',4), ('campaign','Campaign created','#15803D',5), ('rejected','Rejected','#B42318',6), ('withdrawn','Taken back by the brand','#667085',7)) AS v(kind,name,color,sort) WHERE EXISTS (SELECT 1 FROM "master_types" WHERE "key" = 'request_status');--> statement-breakpoint
INSERT INTO "master_types" ("key","name","hint","system","sort") SELECT 'payment_method','Payment methods','How money was sent or received',true,9 WHERE EXISTS (SELECT 1 FROM "roles") ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "master_items" ("type","name","sort") SELECT 'payment_method', v.name, v.sort FROM (VALUES ('UPI',0),('Bank transfer',1),('Cash',2),('Cheque',3)) AS v(name,sort) WHERE EXISTS (SELECT 1 FROM "roles");--> statement-breakpoint
UPDATE "settings" SET "value" = "value" - 'primary' - 'accent' WHERE "key" = 'brand' AND lower("value"->>'primary') = '#5b45e8' AND lower("value"->>'accent') = '#1e1f36';
