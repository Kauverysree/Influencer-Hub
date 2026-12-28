CREATE TABLE "messages" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"brand_id" integer,
	"influencer_id" integer,
	"from_office" boolean NOT NULL,
	"author" text NOT NULL,
	"body" text NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"read_at" timestamp with time zone,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_one_side" CHECK (("messages"."brand_id" is null) <> ("messages"."influencer_id" is null))
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payouts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"deal_id" integer NOT NULL,
	"influencer_id" integer NOT NULL,
	"step" text DEFAULT 'not_initiated' NOT NULL,
	"due_on" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_step_ok" CHECK ("payouts"."step" in ('not_initiated', 'pending_approval', 'approved', 'processing', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "deal_items" DROP CONSTRAINT "items_post_ok";--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_items" ADD COLUMN "brand_feedback" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "deal_items" ADD COLUMN "request_id" integer;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "cover" text;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "audience_women" integer;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "audience_age" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "audience_places" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "open_to" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "travels" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "barter" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "avoids" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "influencers" ADD COLUMN "notice_days" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "method_id" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reference" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "verified_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "influencer_rates" ADD COLUMN "side" text DEFAULT 'brand' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "influencer_id" integer;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "group_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "state" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "work_type_id" integer;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "brief" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "brand_price" bigint;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "offer_amount" bigint;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "question" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "reply" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "reviewed_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "answer_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "answered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "reset_asked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_influencer_id_influencers_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."influencers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_influencer_id_influencers_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."influencers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_brand" ON "messages" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "messages_influencer" ON "messages" USING btree ("influencer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payouts_one" ON "payouts" USING btree ("deal_id","influencer_id");--> statement-breakpoint
CREATE INDEX "payouts_influencer" ON "payouts" USING btree ("influencer_id");--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "deal_items_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_id_master_items_id_fk" FOREIGN KEY ("method_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_influencer_id_influencers_id_fk" FOREIGN KEY ("influencer_id") REFERENCES "public"."influencers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_work_type_id_master_items_id_fk" FOREIGN KEY ("work_type_id") REFERENCES "public"."master_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "requests_brand" ON "requests" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "requests_influencer" ON "requests" USING btree ("influencer_id");--> statement-breakpoint
CREATE INDEX "requests_state" ON "requests" USING btree ("state");--> statement-breakpoint
ALTER TABLE "deal_items" ADD CONSTRAINT "items_post_ok" CHECK ("deal_items"."post_status" in ('waiting', 'submitted', 'shared', 'brand_ok', 'brand_changes', 'changes', 'approved'));--> statement-breakpoint
ALTER TABLE "influencers" ADD CONSTRAINT "influencers_women_ok" CHECK ("influencers"."audience_women" between 0 and 100);--> statement-breakpoint
ALTER TABLE "influencer_rates" ADD CONSTRAINT "rates_side_ok" CHECK ("influencer_rates"."side" in ('brand', 'own'));--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_state_ok" CHECK ("requests"."state" in ('new', 'info', 'approved', 'accepted', 'declined', 'campaign', 'rejected', 'withdrawn'));--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_quantity_ok" CHECK ("requests"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_offer_ok" CHECK ("requests"."offer_amount" is null or "requests"."brand_price" is null or "requests"."offer_amount" <= "requests"."brand_price");