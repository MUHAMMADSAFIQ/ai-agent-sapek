DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT 'Sinematik Tenang',
  ratio TEXT NOT NULL DEFAULT '9:16',
  duration_sec INTEGER NOT NULL DEFAULT 75,
  scene_count INTEGER NOT NULL DEFAULT 15,
  language TEXT NOT NULL DEFAULT 'Bahasa Indonesia',
  voice_name TEXT NOT NULL DEFAULT 'Janu — Calm Narrator (ElevenLabs)',
  reference_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ready',
  hook TEXT NOT NULL DEFAULT '',
  script TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  scenes_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
