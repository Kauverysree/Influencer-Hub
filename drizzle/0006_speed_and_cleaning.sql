DROP INDEX "messages_brand";--> statement-breakpoint
DROP INDEX "messages_influencer";--> statement-breakpoint
DROP INDEX "notifications_user";--> statement-breakpoint
CREATE INDEX "account_user" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "activity_user" ON "activity" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "items_request" ON "deal_items" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "files_owner" ON "files" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "messages_unread" ON "messages" USING btree ("brand_id","influencer_id") WHERE "messages"."read_at" is null and not "messages"."from_office";--> statement-breakpoint
CREATE INDEX "requests_deal" ON "requests" USING btree ("deal_id");--> statement-breakpoint
CREATE INDEX "requests_group" ON "requests" USING btree ("group_key");--> statement-breakpoint
CREATE INDEX "requests_created" ON "requests" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "session_user" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "works_shown" ON "works" USING btree ("featured","posted_on","id") WHERE "works"."visible" and "works"."approved";--> statement-breakpoint
CREATE INDEX "works_to_check" ON "works" USING btree ("id") WHERE not "works"."approved";--> statement-breakpoint
CREATE INDEX "messages_brand" ON "messages" USING btree ("brand_id","id");--> statement-breakpoint
CREATE INDEX "messages_influencer" ON "messages" USING btree ("influencer_id","id");--> statement-breakpoint
CREATE INDEX "notifications_user" ON "notifications" USING btree ("user_id","id");