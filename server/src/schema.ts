import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Pengaturan platform (key-value). Di sini API key ElevenLabs milik pengguna
// disimpan — ditempel sendiri oleh pengguna lewat kolom di halaman, TIDAK
// pernah dikembalikan utuh ke client (hanya status terhubung + 4 huruf akhir).
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  prompt: text("prompt").notNull(),
  style: text("style", { enum: ["Sinematik Tenang", "Realistis", "Ilustrasi Cerita", "Anime Lembut", "Kartun Anak", "Foto Dokumenter"] }).notNull().default("Sinematik Tenang"),
  ratio: text("ratio", { enum: ["9:16", "16:9", "1:1"] }).notNull().default("9:16"),
  durationSec: integer("duration_sec").notNull().default(75),
  sceneCount: integer("scene_count").notNull().default(15),
  language: text("language").notNull().default("Bahasa Indonesia"),
  voiceName: text("voice_name").notNull().default("Janu — Calm Narrator (ElevenLabs)"),
  referenceUrl: text("reference_url").notNull().default(""),
  masterPrompt: text("master_prompt").notNull().default(""),
  coverText: text("cover_text").notNull().default(""),
  hashtags: text("hashtags").notNull().default(""),
  uploadPlatform: text("upload_platform").notNull().default("YouTube"),
  uploadStatus: text("upload_status").notNull().default("Menunggu Pengecekan"),
  status: text("status", { enum: ["ready", "draft"] }).notNull().default("ready"),
  hook: text("hook").notNull().default(""),
  script: text("script").notNull().default(""),
  caption: text("caption").notNull().default(""),
  scenesJson: text("scenes_json").notNull().default("[]"),
  imagesJson: text("images_json").notNull().default("[]"),
  audiosJson: text("audios_json").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
