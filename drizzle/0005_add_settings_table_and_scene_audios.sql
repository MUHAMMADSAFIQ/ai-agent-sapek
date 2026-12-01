CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN audios_json TEXT NOT NULL DEFAULT '[]';
