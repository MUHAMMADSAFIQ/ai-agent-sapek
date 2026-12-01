ALTER TABLE projects ADD COLUMN master_prompt TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN cover_text TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN hashtags TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN upload_platform TEXT NOT NULL DEFAULT 'YouTube';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN upload_status TEXT NOT NULL DEFAULT 'Menunggu Pengecekan';
