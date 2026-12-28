-- Moves the built-in colours to the new theme. Colours someone chose themselves are left alone.
UPDATE master_items SET color='#6A55EE', meta=meta||'{"border":"#E3DEFF"}'::jsonb WHERE type='niche' AND name='Food' AND color='#B3261E';
--> statement-breakpoint
UPDATE master_items SET color='#23243F', meta=meta||'{"border":"#A79FFB"}'::jsonb WHERE type='niche' AND name='Fashion' AND color='#8E1B5B';
--> statement-breakpoint
UPDATE master_items SET color='#9A8CF5', meta=meta||'{"border":"#FFFFFF"}'::jsonb WHERE type='niche' AND name='Beauty' AND color='#C2446E';
--> statement-breakpoint
UPDATE master_items SET color='#3D31B8', meta=meta||'{"border":"#BFEFF5"}'::jsonb WHERE type='niche' AND name='Travel' AND color='#0B5563';
--> statement-breakpoint
UPDATE master_items SET color='#2C2F56', meta=meta||'{"border":"#86E1EE"}'::jsonb WHERE type='niche' AND name='Tech' AND color='#23306E';
--> statement-breakpoint
UPDATE master_items SET color='#5647CF', meta=meta||'{"border":"#CFC8FF"}'::jsonb WHERE type='niche' AND name='Fitness' AND color='#1E6B3A';
--> statement-breakpoint
UPDATE master_items SET color='#B3A9F8', meta=meta||'{"border":"#2A2C4D"}'::jsonb WHERE type='niche' AND name='Family' AND color='#C65A11';
--> statement-breakpoint
UPDATE master_items SET color='#7B5CE6', meta=meta||'{"border":"#FFE0B0"}'::jsonb WHERE type='niche' AND name='Comedy' AND color='#E0A100';
--> statement-breakpoint
UPDATE master_items SET color='#383B70', meta=meta||'{"border":"#C9C3FF"}'::jsonb WHERE type='niche' AND name='Education' AND color='#3E4A89';
--> statement-breakpoint
UPDATE master_items SET color='#4A35A8', meta=meta||'{"border":"#FFDCA6"}'::jsonb WHERE type='niche' AND name='Devotional' AND color='#7A1E2C';
--> statement-breakpoint
UPDATE master_items SET color='#1A1B30', meta=meta||'{"border":"#8B80F0"}'::jsonb WHERE type='niche' AND name='Business' AND color='#2F4858';
--> statement-breakpoint
UPDATE master_items SET color='#CDC6FB', meta=meta||'{"border":"#4335BE"}'::jsonb WHERE type='niche' AND name='Home and decor' AND color='#4E6E58';
--> statement-breakpoint
UPDATE master_items SET color='#6E6B8A' WHERE type IN ('deal_stage','request_status') AND name='Enquiry' AND color='#6B6478';
--> statement-breakpoint
UPDATE master_items SET color='#5B45E8' WHERE type IN ('deal_stage','request_status') AND name='Quote sent' AND color='#3E4A89';
--> statement-breakpoint
UPDATE master_items SET color='#0E93A8' WHERE type IN ('deal_stage','request_status') AND name='Confirmed' AND color='#0B5563';
--> statement-breakpoint
UPDATE master_items SET color='#D07A00' WHERE type IN ('deal_stage','request_status') AND name='Content in progress' AND color='#A65F00';
--> statement-breakpoint
UPDATE master_items SET color='#1F9D57' WHERE type IN ('deal_stage','request_status') AND name='Completed' AND color='#1E6B3A';
--> statement-breakpoint
UPDATE master_items SET color='#E0463A' WHERE type IN ('deal_stage','request_status') AND name='Cancelled' AND color='#A3262A';
--> statement-breakpoint
UPDATE master_items SET color='#D07A00' WHERE type IN ('deal_stage','request_status') AND name='New' AND color='#A65F00';
--> statement-breakpoint
UPDATE master_items SET color='#5B45E8' WHERE type IN ('deal_stage','request_status') AND name='Contacted' AND color='#3E4A89';
--> statement-breakpoint
UPDATE master_items SET color='#1F9D57' WHERE type IN ('deal_stage','request_status') AND name='Converted to deal' AND color='#1E6B3A';
--> statement-breakpoint
UPDATE master_items SET color='#6E6B8A' WHERE type IN ('deal_stage','request_status') AND name='Closed' AND color='#6B6478';
--> statement-breakpoint
UPDATE settings SET value=value||'{"primary":"#5B45E8","accent":"#1E1F36"}'::jsonb WHERE key='brand' AND value->>'primary'='#0B5563' AND value->>'accent'='#F5B61A';
