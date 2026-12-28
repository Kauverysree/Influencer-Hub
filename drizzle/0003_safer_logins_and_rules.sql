-- Links that point at nothing are emptied first, so the new rules below can be switched on.
UPDATE "influencers" SET "city_id" = NULL WHERE "city_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "brands" SET "city_id" = NULL WHERE "city_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "brands" SET "industry_id" = NULL WHERE "industry_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "works" SET "platform_id" = NULL WHERE "platform_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "works" SET "work_type_id" = NULL WHERE "work_type_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "requests" SET "status_id" = NULL WHERE "status_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
UPDATE "requests" SET "brand_id" = NULL WHERE "brand_id" NOT IN (SELECT "id" FROM "brands");--> statement-breakpoint
UPDATE "requests" SET "deal_id" = NULL WHERE "deal_id" NOT IN (SELECT "id" FROM "deals");--> statement-breakpoint
UPDATE "shortlists" SET "brand_id" = NULL WHERE "brand_id" NOT IN (SELECT "id" FROM "brands");--> statement-breakpoint
DELETE FROM "influencer_profiles" WHERE "platform_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
DELETE FROM "influencer_rates" WHERE "work_type_id" NOT IN (SELECT "id" FROM "master_items");--> statement-breakpoint
CREATE TABLE "attempts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "attempts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"key" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "role_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "removed_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "agreed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempts_key" ON "attempts" USING btree ("key","at");--> statement-breakpoint
CREATE INDEX "two_factor_user" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_industry_id_master_items_id_fk" FOREIGN KEY ("industry_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_city_id_master_items_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "deal_items_work_type_id_master_items_id_fk" FOREIGN KEY ("work_type_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_stage_id_master_items_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "influencers" ADD CONSTRAINT "influencers_city_id_master_items_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_influencer_id_influencers_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."influencers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "influencer_profiles" ADD CONSTRAINT "influencer_profiles_platform_id_master_items_id_fk" FOREIGN KEY ("platform_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "influencer_rates" ADD CONSTRAINT "influencer_rates_work_type_id_master_items_id_fk" FOREIGN KEY ("work_type_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_status_id_master_items_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shortlists" ADD CONSTRAINT "shortlists_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_influencer_id_influencers_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."influencers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "works" ADD CONSTRAINT "works_platform_id_master_items_id_fk" FOREIGN KEY ("platform_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "works" ADD CONSTRAINT "works_work_type_id_master_items_id_fk" FOREIGN KEY ("work_type_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deals_stage" ON "deals" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "payments_influencer" ON "payments" USING btree ("influencer_id");--> statement-breakpoint
CREATE INDEX "user_influencer" ON "user" USING btree ("influencer_id");--> statement-breakpoint
CREATE INDEX "user_brand" ON "user" USING btree ("brand_id");--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_status_ok" CHECK ("brands"."status" in ('pending', 'active', 'inactive'));--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_answer_ok" CHECK ("deal_items"."answer" in ('draft', 'offered', 'accepted', 'declined'));--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_post_ok" CHECK ("deal_items"."post_status" in ('waiting', 'submitted', 'changes', 'approved'));--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_commission_ok" CHECK ("deal_items"."commission_type" in ('percent', 'fixed'));--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_quantity_ok" CHECK ("deal_items"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_amounts_ok" CHECK ("deal_items"."brand_amount" >= 0 and "deal_items"."commission_amount" >= 0 and "deal_items"."influencer_amount" >= 0 and "deal_items"."commission_amount" + "deal_items"."influencer_amount" = "deal_items"."brand_amount");--> statement-breakpoint
ALTER TABLE "influencers" ADD CONSTRAINT "influencers_status_ok" CHECK ("influencers"."status" in ('pending', 'active', 'inactive'));--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_direction_ok" CHECK ("payments"."direction" in ('in', 'out', 'back'));--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_ok" CHECK ("payments"."amount" > 0);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_person_ok" CHECK (("payments"."direction" = 'out') = ("payments"."influencer_id" is not null));--> statement-breakpoint
ALTER TABLE "influencer_rates" ADD CONSTRAINT "rates_amount_ok" CHECK ("influencer_rates"."amount" >= 0);--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_status_ok" CHECK ("user"."status" in ('pending', 'active', 'blocked'));