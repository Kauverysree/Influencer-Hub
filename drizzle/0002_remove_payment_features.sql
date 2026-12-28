UPDATE "payments" SET "amount" = "amount" + "tds";--> statement-breakpoint
DROP TABLE "counters" CASCADE;--> statement-breakpoint
DROP TABLE "invoices" CASCADE;--> statement-breakpoint
ALTER TABLE "brands" DROP COLUMN "gstin";--> statement-breakpoint
ALTER TABLE "deals" DROP COLUMN "tax_percent";--> statement-breakpoint
ALTER TABLE "influencers" DROP COLUMN "payout";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "brand_id";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "tds";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "method_id";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "reference";--> statement-breakpoint
DELETE FROM "master_types" WHERE "key" IN ('payment_method', 'tax_rate') AND "system";--> statement-breakpoint
DELETE FROM "templates" WHERE "name" IN ('Payment reminder', 'Payment sent');--> statement-breakpoint
UPDATE "roles" SET "permissions" = "permissions" - 'invoices.manage';--> statement-breakpoint
UPDATE "settings" SET "value" = "value" - 'legalName' - 'gstin' - 'pan' - 'sac' - 'prefix' - 'bank' - 'invoiceNote' WHERE "key" = 'money';--> statement-breakpoint
UPDATE "settings" SET "value" = "value" - 'invoices' WHERE "key" = 'modules';
