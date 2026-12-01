import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const SceneSchema = z.object({
  timestamp: z.string(),
  title: z.string(),
  visual: z.string(),
  image_prompt: z.string(),
  image_query: z.string().default(""),
  duration_sec: z.number(),
  narration: z.string(),
});
const GenSchema = z.object({
  master_prompt: z.string(),
  hook: z.string(),
  script: z.string(),
  caption: z.string(),
  cover_text: z.string(),
  hashtags: z.string(),
  scenes: z.array(SceneSchema),
});
type Scene = z.infer<typeof SceneSchema>;
type Gen = z.infer<typeof GenSchema>;

function ts(sec: number) { const m = Math.floor(sec / 60); const s = sec % 60; return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; }

// ── MESIN CERITA PLATFORM (tanpa AI eksternal, tanpa token Muse) ──────────
// Sesuai aturan pengguna: saat platform DIPAKAI, tidak ada panggilan ke model
// Muse sama sekali. Naskah, scene, caption & kata kunci gambar disusun oleh
// kode platform sendiri dari prompt topik pengguna (mesin template
// deterministik), gambar diambil dari repositori gambar bebas Openverse, dan
// suara dari ElevenLabs memakai API key milik pengguna sendiri.
const ID_STOP = new Set(["yang","dan","di","ke","dari","ini","itu","dengan","untuk","pada","adalah","sebuah","dalam","tidak","akan","atau","juga","sudah","karena","saat","lalu","kemudian","ia","dia","mereka","kita","kami","ada","bisa","harus","lebih","sangat","hanya","oleh","sebagai","tentang","seperti","setelah","sebelum","ketika","hingga","sampai","agar","tapi","namun","malah","pun","lah","kah","nya","si","sang","para","aku","kamu","cerita","kisah","video","membuat","dibuat","punya","memiliki","menjadi","pergi","datang","melihat","berkata","kata","akhirnya","mulai","kecil","besar","baik","bagus","baru","lama","hari","pagi","siang","sore","malam","jalan","pulang","rumah","orang","teman","sahabat"]);
const EN_STOP = new Set(["the","a","an","of","to","in","on","and","or","with","for","at","by","is","are","was","were","it","its","this","that","as","from","story","scene","vertical","image","illustration","cartoon","style","colors","soft","warm","cute","small"]);
const ID_EN: Record<string, string> = {
  hutan: "forest", gunung: "mountain", burung: "bird", robot: "robot", anak: "child", petani: "farmer", sawah: "rice field", laut: "sea", pantai: "beach", kota: "city", pohon: "tree", sungai: "river", matahari: "sun", hujan: "rain", bintang: "star", bulan: "moon", kucing: "cat", anjing: "dog", ikan: "fish", bunga: "flower", kapal: "boat", kereta: "train", mobil: "car", sepeda: "bicycle", sekolah: "school", pasar: "market", masjid: "mosque", desa: "village", jembatan: "bridge", danau: "lake", terjun: "waterfall", kebun: "garden", taman: "park", jalan: "road", rumah: "house", sarang: "nest", sayap: "wings", lampu: "lamp", cahaya: "light", awan: "clouds", langit: "sky", senja: "sunset", fajar: "sunrise", salju: "snow", gurun: "desert", pulau: "island", raja: "king", putri: "princess", naga: "dragon", kuda: "horse", sapi: "cow", ayam: "chicken", bebek: "duck", kupu: "butterfly", lebah: "bee", semut: "ant", gajah: "elephant", harimau: "tiger", monyet: "monkey", kelinci: "rabbit", rusa: "deer", beruang: "bear", serigala: "wolf", kapal2: "ship", pesawat: "airplane", roket: "rocket", istana: "palace", kastil: "castle", gua: "cave", lembah: "valley", bukit: "hill", tebing: "cliff", ombak: "waves", pasir: "sand", batu: "stone", emas: "gold", uang: "money", koin: "coins", toko: "shop", warung: "stall", bakso: "meatballs", kopi: "coffee", buku: "book", pensil: "pencil", gitar: "guitar", piano: "piano", bola: "ball", layang: "kite", balon: "balloon", payung: "umbrella", topi: "hat", sepatu: "shoes", baju: "clothes", makanan: "food", kue: "cake", buah: "fruit", sayur: "vegetables", padi: "rice", jagung: "corn", teh: "tea", madu: "honey", susu: "milk", telur: "egg", api: "fire", air: "water", tanah: "earth", angin: "wind", pelangi: "rainbow", kunang: "fireflies", lentera: "lantern", kunci: "key", pintu: "door", jendela: "window", tangga: "stairs", kursi: "chair", meja: "table", tempat: "place", tidur: "sleep", mimpi: "dream", musik: "music", lagu: "song", tari: "dance", lukisan: "painting", foto: "photo", kamera: "camera", telepon: "phone", komputer: "computer", motor: "motorcycle", truk: "truck", bus: "bus", perahu: "boat", nelayan: "fisherman", petani2: "farmer", guru: "teacher", dokter: "doctor", polisi: "police", tentara: "soldier", mahasiswa: "student", skripsi: "thesis", kampus: "campus", kantor: "office", pabrik: "factory", bandara: "airport", stasiun: "station", pelabuhan: "harbor", perpustakaan: "library", museum: "museum", kebun2: "zoo", binatang: "animal", hewan: "animal", tumbuhan: "plant", daun: "leaf", akar: "roots", batang: "trunk", ranting: "branch", buah2: "fruit",
};
function extractKeywords(text: string, max = 6): string[] {
  // Dua lintasan: kata yang berhasil DITERJEMAHKAN kamus didahulukan (pasti
  // Inggris bersih & relevan), kata polos tak dikenal jadi pengisi belakangan
  // — supaya kata kunci gambar tidak dikotori kata judul yang tidak penting.
  const translated: string[] = [];
  const plain: string[] = [];
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || ID_STOP.has(raw) || EN_STOP.has(raw)) continue;
    const en = ID_EN[raw];
    if (en) { if (!translated.includes(en)) translated.push(en); continue; }
    if (/(nya|kan|lah|kah|tah)$/.test(raw)) continue;
    if (raw.length > 5 && /^(meng|meny|men|mem|ber|ter|per|peng|peny|pem)/.test(raw)) continue;
    if (!plain.includes(raw) && !translated.includes(raw)) plain.push(raw);
  }
  return [...translated, ...plain].slice(0, max);
}
function splitBeats(prompt: string): string[] {
  return prompt.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length >= 12);
}
const OPEN_ID = ["Cerita ini dimulai dengan tenang. ", "Di awal kisah, ", "Semuanya berawal dari satu hal sederhana. ", "Pada suatu hari yang tenang, "];
const MID_ID = ["Dan kisahnya pun berlanjut, selangkah demi selangkah. ", "Waktu berjalan, dan setiap langkah membawa cerita baru. ", "Tidak ada yang instan — semua dibangun dari kebiasaan kecil. ", "Pelan-pelan, arah cerita mulai berubah. ", "Di tengah perjalanan, ada pelajaran yang diam-diam tumbuh. ", "Langkah demi langkah, semuanya mulai terasa berbeda. ", "Suasana berubah perlahan, mengikuti arah cerita. ", "Setiap momen kecil ternyata berarti besar di akhir. "];
const CLOSE_ID = ["Dan pada akhirnya, semua perjalanan itu terbayar. ", "Di akhir kisah, satu hal jadi jelas. ", "Begitulah cerita ini menemukan akhirnya. "];
function localGen(prompt: string, style: string, needed: number, title: string, language: string): Gen {
  const en = language.toLowerCase().includes("english");
  const beats = splitBeats(prompt);
  const beat = (i: number) => beats[i % Math.max(1, beats.length)] ?? prompt.slice(0, 140);
  const kws = extractKeywords(`${title} ${prompt}`, 6);
  const kwFallback = kws.length > 0 ? kws : ["nature", "story"];
  const scenes: Scene[] = Array.from({ length: needed }, (_, i) => {
    const pos = needed <= 1 ? 0 : i / (needed - 1);
    const b = beat(i);
    const lead = en
      ? (i === 0 ? "The story begins. " : pos > 0.85 ? "And in the end, " : ["The story goes on, step by step. ", "Time passes, and every step brings a new chapter. ", "Slowly, the story takes a new turn. ", "Step by step, everything starts to feel different. "][i % 4]!)
      : (i === 0 ? OPEN_ID[i % OPEN_ID.length]! : pos > 0.85 ? CLOSE_ID[i % CLOSE_ID.length]! : MID_ID[i % MID_ID.length]!);
    const narration = i === 0 || pos > 0.85 || beats.length > 2 ? `${lead}${b}` : `${lead}${b}`;
    const rot = kwFallback.map((_, j) => kwFallback[(j + i) % kwFallback.length]!);
    const query = rot.slice(0, 3).join(" ");
    const titleWords = b.replace(/["“”]/g, "").split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
    return {
      timestamp: ts(i * 5),
      title: i === 0 ? (en ? "Opening" : "Pembuka") : i === needed - 1 ? (en ? "Closing" : "Penutup") : (titleWords ? titleWords.charAt(0).toUpperCase() + titleWords.slice(1) : `Scene ${i + 1}`),
      visual: en ? `Calm ${style} still, vertical 9:16, continuing the story: ${b.slice(0, 110)}` : `Gambar diam ${style}, vertikal 9:16, melanjutkan cerita: ${b.slice(0, 110)}`,
      image_prompt: `Vertical 9:16, ${style}, calm cinematic still, scene ${i + 1} about ${query}, rich detailed environment with atmosphere, soft light, no text, no watermark`,
      image_query: query,
      duration_sec: 5,
      narration,
    };
  });
  const tags = kwFallback.slice(0, 3).map((k) => `#${k.replace(/\s+/g, "")}`).join(" ");
  return {
    master_prompt: en
      ? `Make a vertical 9:16 story video in ${style} style from the topic "${title}": ${prompt}. Still images change every 5 seconds following the timestamps, calm narrator voice over, consistent mood from start to finish. Scene images are created by Fajri with the free Pollinations image API from per-scene image prompts; narration is written by the platform's own story engine.`
      : `Buat video cerita vertikal 9:16 bergaya ${style} dari topik "${title}": ${prompt}. Gambar diam berganti tiap 5 detik mengikuti timestamp, voice over narator tenang, suasana konsisten dari awal sampai akhir. Gambar scene dibuat Fajri memakai API gambar gratis Pollinations berdasarkan prompt gambar tiap scene; naskah disusun mesin cerita platform sendiri.`,
    hook: beats[0] ?? prompt.slice(0, 120),
    script: scenes.map((s) => s.narration).join(" "),
    caption: `${title} — ${prompt.slice(0, 110)}`,
    cover_text: title.toUpperCase().slice(0, 40),
    hashtags: `#VideoCerita #Storytelling #Cerita ${tags}`.trim(),
    scenes,
  };
}

const OutSceneSchema = SceneSchema.extend({ timestamp: z.string().default("") });
const projectOut = z.object({
  id: z.number(), title: z.string(), prompt: z.string(), style: z.string(), ratio: z.string(),
  durationSec: z.number(), sceneCount: z.number(), language: z.string(), voiceName: z.string(), referenceUrl: z.string(),
  masterPrompt: z.string(), coverText: z.string(), hashtags: z.string(), uploadPlatform: z.string(), uploadStatus: z.string(),
  status: z.string(), hook: z.string(), script: z.string(), caption: z.string(),
  scenes: z.array(OutSceneSchema), sceneImages: z.array(z.string()), sceneAudios: z.array(z.string()), created_at: z.string(),
});
type CtxLike = { blobs: { getUrl: (key: string) => Promise<string> } };
function parseScenes(r: typeof schema.projects.$inferSelect): Scene[] {
  try { const p = JSON.parse(r.scenesJson); if (Array.isArray(p)) return p.map((s: Record<string, unknown>, i: number) => ({ timestamp: typeof s.timestamp === "string" && s.timestamp ? s.timestamp : ts(i * 5), title: String(s.title ?? ""), visual: String(s.visual ?? ""), image_prompt: String(s.image_prompt ?? ""), image_query: String(s.image_query ?? ""), duration_sec: typeof s.duration_sec === "number" ? s.duration_sec : 5, narration: String(s.narration ?? "") })); } catch { /* jatuh ke kosong */ }
  return [];
}
function parseKeyList(json: string): string[] {
  try { const p = JSON.parse(json); if (Array.isArray(p)) return p.map((k: unknown) => (typeof k === "string" ? k : "")); } catch { /* jatuh ke kosong */ }
  return [];
}
async function keysToUrls(ctx: CtxLike, keys: string[], count: number): Promise<string[]> {
  return Promise.all(Array.from({ length: count }, async (_, i) => {
    const key = keys[i] ?? "";
    if (!key) return "";
    try { return await ctx.blobs.getUrl(key); } catch { return ""; }
  }));
}
async function toOut(ctx: CtxLike, r: typeof schema.projects.$inferSelect) {
  const scenes = parseScenes(r);
  const sceneImages = await keysToUrls(ctx, parseKeyList(r.imagesJson), scenes.length);
  const sceneAudios = await keysToUrls(ctx, parseKeyList(r.audiosJson), scenes.length);
  return { id: r.id, title: r.title, prompt: r.prompt, style: r.style, ratio: r.ratio, durationSec: r.durationSec, sceneCount: r.sceneCount, language: r.language, voiceName: r.voiceName, referenceUrl: r.referenceUrl, masterPrompt: r.masterPrompt, coverText: r.coverText, hashtags: r.hashtags, uploadPlatform: r.uploadPlatform, uploadStatus: r.uploadStatus, status: r.status, hook: r.hook, script: r.script, caption: r.caption, scenes, sceneImages, sceneAudios, created_at: r.createdAt.toISOString() };
}

// ── Otak teks gratis para agen teks (Gemini free tier / Groq free tier) ────
// Pemetaan otak sesuai penyesuaian pengguna: Safiq (master prompt), Cahyo
// (skrip), Irfan (scene & timestamp) dan Ilham (caption & hashtag) memakai
// otak teks yang sama — Gemini API free tier atau Groq free tier, key
// ditempel SENDIRI oleh pengguna di panel Otak platform (pola sama seperti
// ElevenLabs). Tanpa key / saat API-nya gagal, platform jatuh ke mesin
// cerita lokalnya sendiri (localGen) — tidak pernah memakai token Muse.
// Batas gratis dihormati dengan antre sabar: kena 429 → tunggu, coba lagi.
async function fetchT(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(to); }
}
async function validateBrainKey(provider: "gemini" | "groq", apiKey: string): Promise<void> {
  try {
    const res = provider === "gemini"
      ? await fetchT("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": apiKey } }, 20000)
      : await fetchT("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${apiKey}` } }, 20000);
    if (res.ok) return;
    if (res.status === 400 || res.status === 401 || res.status === 403) throw new Error(provider === "gemini" ? "API key Gemini tidak valid (ditolak Google). Cek lagi key dari AI Studio-nya ya." : "API key Groq tidak valid (ditolak Groq). Cek lagi key dari Console Groq-nya ya.");
    if (res.status === 429) throw new Error("Key-nya kena batas gratis sesaat (429) — key kemungkinan valid, coba simpan lagi sebentar lagi ya.");
    throw new Error(`Pemeriksaan key gagal (HTTP ${res.status}). Coba lagi ya.`);
  } catch (e) {
    if (e instanceof Error && /tidak valid|batas gratis|Pemeriksaan/.test(e.message)) throw e;
    throw new Error("Gagal menghubungi layanan API-nya untuk memeriksa key. Periksa koneksi lalu coba lagi.");
  }
}
function brainPrompt(prompt: string, style: string, needed: number, title: string, language: string): string {
  return `You are the story engine of a vertical story-video platform. Four agents share your output: Safiq writes the master prompt, Cahyo writes the script, Irfan splits scenes & timestamps, Ilham writes caption & hashtags.
Title: "${title}"
User topic prompt: ${prompt}
Style: ${style}. Narration/script/caption language: ${language}.
Create a complete package with exactly ${needed} scenes, each 5 seconds long.
Reply with JSON only — one object with keys:
master_prompt (string), hook (string), script (string, the full flowing narration), caption (string), cover_text (string, short, uppercase), hashtags (string),
scenes: array of exactly ${needed} objects, each { timestamp: "MM:SS", title: string, visual: string, image_prompt: string (detailed English image prompt, vertical 9:16, no text, no watermark), image_query: string (2-3 English keywords for a photo search), duration_sec: 5, narration: string (that scene's spoken text in ${language}) }.
The narrations together must form one calm, flowing story from opening to closing.`;
}
async function tryGemini(key: string, text: string): Promise<string | "retry" | null> {
  try {
    const res = await fetchT("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.8 } }),
    }, 90000);
    if (res.status === 429 || res.status >= 500) return "retry";
    if (!res.ok) return null;
    const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const out = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    return out || null;
  } catch { return null; }
}
async function tryGroq(key: string, text: string): Promise<string | "retry" | null> {
  try {
    const res = await fetchT("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "llama-3.3-70b-versatile", messages: [{ role: "user", content: text }], response_format: { type: "json_object" }, temperature: 0.8 }),
    }, 90000);
    if (res.status === 429 || res.status >= 500) return "retry";
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content || null;
  } catch { return null; }
}
function parseBrainJson(raw: string, needed: number): Gen | null {
  try {
    const clean = raw.replace(/```(?:json)?/g, "").trim();
    const start = clean.indexOf("{"); const end = clean.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    const obj = JSON.parse(clean.slice(start, end + 1)) as Record<string, unknown>;
    const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];
    if (rawScenes.length === 0) return null;
    const scenes: Scene[] = rawScenes.slice(0, needed).map((s, i) => {
      const sc = (s ?? {}) as Record<string, unknown>;
      return { timestamp: ts(i * 5), title: String(sc.title ?? `Scene ${i + 1}`), visual: String(sc.visual ?? ""), image_prompt: String(sc.image_prompt ?? ""), image_query: String(sc.image_query ?? ""), duration_sec: 5, narration: String(sc.narration ?? "") };
    });
    const last = scenes[scenes.length - 1];
    if (!last) return null;
    while (scenes.length < needed) scenes.push({ ...last, timestamp: ts(scenes.length * 5), title: `Scene ${scenes.length + 1}` });
    const gen: Gen = {
      master_prompt: String(obj.master_prompt ?? ""), hook: String(obj.hook ?? ""),
      script: String(obj.script ?? scenes.map((s) => s.narration).join(" ")),
      caption: String(obj.caption ?? ""), cover_text: String(obj.cover_text ?? ""), hashtags: String(obj.hashtags ?? ""),
      scenes,
    };
    const ok = GenSchema.safeParse(gen);
    return ok.success ? ok.data : null;
  } catch { return null; }
}
// Otak teks utama: coba Gemini dulu (kalau key-nya ada), lalu Groq; kena
// batas gratis (429) → tunggu 20–40 detik lalu coba lagi, sampai 3 putaran.
// Mengembalikan null bila semua gagal → pemanggil memakai mesin lokal.
async function remoteGen(ctx: Ctx, prompt: string, style: string, needed: number, title: string, language: string): Promise<Gen | null> {
  const providers: Array<{ kind: "gemini" | "groq"; key: string }> = [];
  const gk = await getSetting(ctx, "gemini_api_key"); if (gk) providers.push({ kind: "gemini", key: gk });
  const qk = await getSetting(ctx, "groq_api_key"); if (qk) providers.push({ kind: "groq", key: qk });
  if (providers.length === 0) return null;
  const text = brainPrompt(prompt, style, needed, title, language);
  for (let round = 0; round < 3; round++) {
    let rateLimited = false;
    for (const p of providers) {
      const r = p.kind === "gemini" ? await tryGemini(p.key, text) : await tryGroq(p.key, text);
      if (r === "retry") { rateLimited = true; continue; }
      if (r) { const gen = parseBrainJson(r, needed); if (gen) return gen; }
    }
    if (!rateLimited) return null;
    if (round < 2) await new Promise((res) => setTimeout(res, 20000 * (round + 1)));
  }
  return null;
}

// ── ElevenLabs (suara narasi bawaan — paket gratis menolak suara library) ──
// API key ditempel SENDIRI oleh pengguna lewat kolom di halaman dan disimpan
// di tabel settings milik platform ini; tidak pernah dikembalikan utuh ke
// client. Narasi digenerate server-side per scene dan disimpan sebagai blob
// audio, lalu client mencampurnya ke file video saat perakitan.
async function getSetting(ctx: Ctx, key: string): Promise<string> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, key)).limit(1);
  return rows[0]?.value ?? "";
}
async function setSetting(ctx: Ctx, key: string, value: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}
// Suara narasi Rifai: paket GRATIS ElevenLabs menolak suara LIBRARY (seperti
// "Janu") lewat API text-to-speech — permintaannya ditolak 402. Yang diizinkan
// paket gratis lewat API hanyalah suara BAWAAN (premade) ElevenLabs. Jadi
// platform memilih SATU suara premade dari akun pengguna — diutamakan suara
// cowok narator yang tenang — dan memakainya untuk semua narasi otomatis.
// Nama suara terpilih disimpan & ditampilkan di panel platform, supaya jelas
// suara apa yang benar-benar dipakai. (Audio Janu tetap bisa diunggah manual
// per scene oleh pengguna dan menang atas hasil otomatis.)
const NARRATOR_PREF = ["george", "brian", "daniel", "eric", "adam", "charlie", "callum", "liam", "bill", "roger", "harry", "dave", "fin", "paul", "clyde", "drew", "josh", "antoni"];
async function findNarrationVoice(apiKey: string): Promise<{ id: string; name: string } | null> {
  const res = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": apiKey } });
  if (!res.ok) throw new Error(res.status === 401 ? "API key ElevenLabs tidak valid (401). Cek lagi key-nya ya." : `ElevenLabs menolak membaca daftar suara (HTTP ${res.status}).`);
  const data = (await res.json()) as { voices?: Array<{ voice_id?: string; name?: string; category?: string }> };
  const voices = (Array.isArray(data.voices) ? data.voices : []).filter((v) => !!v.voice_id);
  const premade = voices.filter((v) => (v.category ?? "").toLowerCase() === "premade");
  for (const pref of NARRATOR_PREF) {
    const hit = premade.find((v) => (v.name ?? "").toLowerCase().startsWith(pref));
    if (hit) return { id: hit.voice_id!, name: hit.name ?? pref };
  }
  const first = premade[0];
  if (first) return { id: first.voice_id!, name: first.name ?? "Suara bawaan ElevenLabs" };
  return null;
}

// ── Mesin gambar gratis Fajri: Pollinations (tanpa key, tanpa token Muse) ─
// Sesuai peta arsitektur pengguna: tiap agen memakai API gratisnya sendiri.
// Agen Gambar memakai Pollinations (image.pollinations.ai) — gratis, tanpa
// API key. Batas anonimnya ketat (±1 gambar per ±45 detik), jadi platform
// memproses gambar SATU-SATU secara berurutan, mencoba lagi sekali dengan
// jeda sabar bila kena 429, dan klien mengantre antar-batch (lihat App.tsx).
// Cadangan terakhir: repositori gambar bebas Openverse (di bawah), supaya
// scene tetap dapat gambar asli walau Pollinations sedang penuh.
async function fetchPollinationsImage(prompt: string, w: number, h: number, seed: number): Promise<{ bytes: ArrayBuffer; contentType: string; ext: string } | null> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&seed=${seed}&nologo=true`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(url, 90000);
      if (res.ok) {
        const ct = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        const ext = IMG_EXT[ct];
        if (ext) {
          const bytes = await res.arrayBuffer();
          if (bytes.byteLength >= 8000 && bytes.byteLength <= 10_000_000) return { bytes, contentType: ct, ext };
        }
      }
      if (res.status !== 429 && res.status < 500 && attempt === 0) return null;
    } catch { /* jatuh ke percobaan berikutnya */ }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 20000)); // antre sabar, jangan gagal langsung
  }
  return null;
}

// ── Repositori gambar bebas: Openverse (tanpa API key, tanpa token Muse) ──
// Cadangan Fajri bila Pollinations penuh: mencari foto/ilustrasi berlisensi
// bebas (CC / public domain) di Openverse (api.openverse.org) berdasarkan
// kata kunci cerita, mengunduh byte gambarnya, dan menyimpannya sebagai blob
// milik platform sendiri.
const IMG_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { headers: { "User-Agent": "SapekSapekVideo/1.0 (platform video cerita)" }, signal: ctrl.signal, redirect: "follow" });
  } finally { clearTimeout(to); }
}
async function fetchRepoImage(query: string, pick: number): Promise<{ bytes: ArrayBuffer; contentType: string; ext: string } | null> {
  let results: Array<{ url?: string }> = [];
  try {
    const res = await fetchWithTimeout(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=8&license_type=all&filter_dead=false`, 15000);
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: Array<{ url?: string }> };
    results = Array.isArray(data.results) ? data.results : [];
  } catch { return null; }
  const urls = results.map((r) => r.url ?? "").filter((u) => /^https?:\/\//.test(u));
  if (urls.length === 0) return null;
  const start = ((pick % urls.length) + urls.length) % urls.length;
  for (let t = 0; t < Math.min(4, urls.length); t++) {
    const url = urls[(start + t) % urls.length]!;
    try {
      const res = await fetchWithTimeout(url, 20000);
      if (!res.ok) continue;
      const ct = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      const ext = IMG_EXT[ct];
      if (!ext) continue;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < 8000 || bytes.byteLength > 10_000_000) continue;
      return { bytes, contentType: ct, ext };
    } catch { /* coba kandidat berikutnya */ }
  }
  return null;
}

export const Actions = {
  listProjects: defineAction({
    description: "Lists all story video projects from the multi-agent platform, newest first.",
    request: z.object({ limit: z.number().int().positive().max(100).default(50) }),
    response: z.object({ projects: z.array(projectOut), totalDuration: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.projects).orderBy(desc(schema.projects.id)).limit(args.limit);
      const projects = await Promise.all(rows.map((r) => toOut(ctx, r)));
      return { projects, totalDuration: rows.reduce((s, r) => s + r.durationSec, 0) };
    },
  }),

  createProject: defineAction({
    description: "Runs the multi-agent pipeline for any topic with the agents' assigned brains: Safiq (master prompt), Cahyo (script), Irfan (scenes & timestamps) and Ilham (caption & hashtags) use the user's own free-tier text brain — Gemini or Groq API key pasted into the platform's Otak panel — with patient queue-and-retry at free limits and the platform's own local story engine as fallback; NO Muse tokens are ever used at runtime. Scene count follows target duration.",
    request: z.object({
      title: z.string().trim().min(1).max(120),
      prompt: z.string().trim().min(10).max(1500),
      style: z.enum(["Sinematik Tenang", "Realistis", "Ilustrasi Cerita", "Anime Lembut", "Kartun Anak", "Foto Dokumenter"]),
      ratio: z.enum(["9:16", "16:9", "1:1"]),
      targetDurationSec: z.number().int().min(30).max(600),
      language: z.string().trim().min(2).max(40),
      voiceName: z.string().trim().min(2).max(80),
      referenceUrl: z.string().trim().max(500).default(""),
      uploadPlatform: z.string().trim().min(2).max(40).default("YouTube"),
    }),
    response: z.object({ project: projectOut }),
    async handler(ctx, args) {
      const needed = Math.max(6, Math.round(args.targetDurationSec / 5));
      const gen = (await remoteGen(ctx, args.prompt, args.style, needed, args.title, args.language)) ?? localGen(args.prompt, args.style, needed, args.title, args.language);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.projects).values({
        title: args.title, prompt: args.prompt, style: args.style, ratio: args.ratio, durationSec: needed * 5, sceneCount: needed, language: args.language, voiceName: args.voiceName, referenceUrl: args.referenceUrl, uploadPlatform: args.uploadPlatform, uploadStatus: "Menunggu Pengecekan",
        masterPrompt: gen.master_prompt, coverText: gen.cover_text, hashtags: gen.hashtags,
        status: "ready", hook: gen.hook, script: gen.script, caption: gen.caption, scenesJson: JSON.stringify(gen.scenes),
      }).returning();
      if (!row) throw new Error("Gagal menyimpan proyek");
      ctx.invalidateQueries();
      return { project: await toOut(ctx, row) };
    },
  }),

  generateSceneImages: defineAction({
    description: "Creates REAL images for a project's scenes that don't have one yet (Fajri, Agen Gambar) with the free Pollinations image API — no API key, no Muse tokens; if Pollinations is rate-limited/full it patiently retries once, then falls back to free Openverse repository photos. Images are processed one-by-one (free-tier limit) and the bytes are stored in the platform's own blob storage. The client queues batches patiently until every scene has a picture, so the final video output automatically contains real pictures instead of blank gradient frames. Returns per-scene image URLs plus how many scenes still lack an image.",
    request: z.object({ projectId: z.number().int().positive(), batch: z.number().int().min(1).max(4).default(3) }),
    response: z.object({ images: z.array(z.string()), generated: z.number(), remaining: z.number(), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.projects).where(eq(schema.projects.id, args.projectId)).limit(1);
      const row = rows[0]; if (!row) throw new Error("Proyek tidak ditemukan");
      const scenes = parseScenes(row);
      const keys = parseKeyList(row.imagesJson);
      while (keys.length < scenes.length) keys.push("");
      const projKws = extractKeywords(`${row.title} ${row.prompt}`, 6);
      const dims = row.ratio === "16:9" ? { w: 1280, h: 720 } : row.ratio === "1:1" ? { w: 960, h: 960 } : { w: 720, h: 1280 };
      const targets: number[] = [];
      for (let i = 0; i < scenes.length && targets.length < args.batch; i++) if (!keys[i]) targets.push(i);
      let generated = 0;
      // Berurutan, BUKAN paralel: batas gratis Pollinations ±1 gambar dalam
      // satu waktu — antre yang benar adalah satu per satu.
      for (const i of targets) {
        const sc = scenes[i]!;
        try {
          let got = await fetchPollinationsImage(sc.image_prompt, dims.w, dims.h, args.projectId * 1000 + i);
          if (!got) {
            const primary = sc.image_query.trim() || projKws.slice(0, 3).join(" ");
            if (primary) got = await fetchRepoImage(primary, i);
            if (!got && projKws.length > 0) got = await fetchRepoImage(projKws.slice(0, 2).join(" "), i + 3);
            if (!got && projKws[0]) got = await fetchRepoImage(projKws[0], i + 5);
          }
          if (!got) continue;
          const key = `scene-img/project-${args.projectId}/scene-${i}.${got.ext}`;
          await ctx.blobs.put(key, got.bytes, { contentType: got.contentType });
          keys[i] = key;
          generated++;
        } catch { /* scene ini dicoba lagi pada antrean berikutnya */ }
      }
      if (generated > 0) {
        await db.update(schema.projects).set({ imagesJson: JSON.stringify(keys) }).where(eq(schema.projects.id, args.projectId));
        ctx.invalidateQueries();
      }
      const images = await Promise.all(scenes.map(async (_, i) => {
        const key = keys[i] ?? "";
        if (!key) return "";
        try { return await ctx.blobs.getUrl(key); } catch { return ""; }
      }));
      const remaining = scenes.filter((_, i) => !keys[i]).length;
      return { images, generated, remaining, total: scenes.length };
    },
  }),

  getBrainSettings: defineAction({
    description: "Reports which free text brains (Gemini / Groq) the user has connected for the text agents (Safiq, Cahyo, Irfan, Ilham). Never returns the keys themselves — only masked hints.",
    request: z.object({}),
    response: z.object({ geminiConnected: z.boolean(), geminiHint: z.string(), groqConnected: z.boolean(), groqHint: z.string() }),
    async handler(ctx) {
      const g = await getSetting(ctx, "gemini_api_key");
      const q = await getSetting(ctx, "groq_api_key");
      return { geminiConnected: g.length > 0, geminiHint: g ? `••••${g.slice(-4)}` : "", groqConnected: q.length > 0, groqHint: q ? `••••${q.slice(-4)}` : "" };
    },
  }),

  saveBrainKey: defineAction({
    description: "Saves a free-tier text API key (Google Gemini or Groq) that the user pasted into the platform's Otak panel, after validating it against the provider. The key is stored server-side only and never returned; it powers the text agents (Safiq master prompt, Cahyo script, Irfan scenes, Ilham caption) so the hosted platform never spends Muse tokens.",
    request: z.object({ provider: z.enum(["gemini", "groq"]), apiKey: z.string().trim().min(10).max(300) }),
    response: z.object({ connected: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      try {
        await validateBrainKey(args.provider, args.apiKey);
      } catch (e) {
        return { connected: false, message: e instanceof Error ? e.message : "Gagal memeriksa key." };
      }
      await setSetting(ctx, args.provider === "gemini" ? "gemini_api_key" : "groq_api_key", args.apiKey);
      ctx.invalidateQueries();
      return { connected: true, message: args.provider === "gemini"
        ? "Otak Gemini terhubung ✓ — Safiq, Cahyo, Irfan & Ilham sekarang menulis memakai Gemini free tier (key kamu sendiri). Kena batas gratis? Platform antre & coba lagi dengan sabar, atau jatuh ke mesin lokal."
        : "Otak Groq terhubung ✓ — Safiq, Cahyo, Irfan & Ilham sekarang menulis memakai Groq free tier (key kamu sendiri, ±200 ribu token/hari). Kena batas gratis? Platform antre & coba lagi dengan sabar, atau jatuh ke mesin lokal." };
    },
  }),

  clearBrainKey: defineAction({
    description: "Removes a stored free text brain API key (Gemini or Groq) from the platform settings.",
    request: z.object({ provider: z.enum(["gemini", "groq"]) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      await setSetting(ctx, args.provider === "gemini" ? "gemini_api_key" : "groq_api_key", "");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getVoiceSettings: defineAction({
    description: "Reports whether the user's own ElevenLabs API key is connected and which built-in (premade) narration voice Rifai will use — the free plan rejects library voices like Janu via the API (402), so a premade voice is auto-selected and its name is shown in the panel. Never returns the key itself — only a masked hint.",
    request: z.object({}),
    response: z.object({ connected: z.boolean(), keyHint: z.string(), voiceFound: z.boolean(), voiceName: z.string() }),
    async handler(ctx) {
      const apiKey = await getSetting(ctx, "elevenlabs_api_key");
      let voiceName = await getSetting(ctx, "elevenlabs_voice_name");
      // Pilihkan suaranya sekalian saat panel dibuka (bila key ada tapi suara
      // belum dipilih), supaya nama suara yang dipakai langsung kelihatan.
      if (apiKey && !voiceName) {
        try {
          const v = await findNarrationVoice(apiKey);
          if (v) {
            await setSetting(ctx, "elevenlabs_voice_id", v.id);
            await setSetting(ctx, "elevenlabs_voice_name", v.name);
            voiceName = v.name;
          }
        } catch { /* panel tetap tampil; generate narasi akan melaporkan errornya */ }
      }
      return { connected: apiKey.length > 0, keyHint: apiKey ? `••••${apiKey.slice(-4)}` : "", voiceFound: voiceName.length > 0, voiceName };
    },
  }),

  saveElevenLabsKey: defineAction({
    description: "Saves the ElevenLabs API key the user pasted into the platform's own key field, validates it against ElevenLabs, and auto-selects the built-in (premade) narration voice Rifai will use — library voices such as Janu are rejected by the free plan via the API (402), so they are never picked. The key is stored server-side only and never returned.",
    request: z.object({ apiKey: z.string().trim().min(10).max(200) }),
    response: z.object({ connected: z.boolean(), voiceFound: z.boolean(), voiceName: z.string(), message: z.string() }),
    async handler(ctx, args) {
      let voice: { id: string; name: string } | null = null;
      try {
        voice = await findNarrationVoice(args.apiKey);
      } catch (e) {
        return { connected: false, voiceFound: false, voiceName: "", message: e instanceof Error ? e.message : "Gagal memeriksa key ke ElevenLabs." };
      }
      await setSetting(ctx, "elevenlabs_api_key", args.apiKey);
      await setSetting(ctx, "elevenlabs_voice_id", voice?.id ?? "");
      await setSetting(ctx, "elevenlabs_voice_name", voice?.name ?? "");
      ctx.invalidateQueries();
      return voice
        ? { connected: true, voiceFound: true, voiceName: voice.name, message: `Terhubung ✓ — suara narasi Rifai: "${voice.name}", suara bawaan ElevenLabs yang diizinkan paket gratis lewat API. Suara library seperti Janu ditolak paket gratis (402), jadi narasi otomatis memakai suara ini; audio Janu tetap bisa kamu unggah manual per scene lewat tombol "🎙️ Audio Janu" di kartu scene.` }
        : { connected: true, voiceFound: false, voiceName: "", message: "Key tersimpan & valid, tapi tidak ada suara bawaan (premade) ElevenLabs yang bisa dipilih di akun ini. Narasi otomatis belum bisa jalan; kamu tetap bisa mengunggah audio per scene secara manual." };
    },
  }),

  clearElevenLabsKey: defineAction({
    description: "Removes the stored ElevenLabs API key and selected narration voice from the platform settings.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      await setSetting(ctx, "elevenlabs_api_key", "");
      await setSetting(ctx, "elevenlabs_voice_id", "");
      await setSetting(ctx, "elevenlabs_voice_name", "");
      await setSetting(ctx, "elevenlabs_janu_voice_id", "");
      await setSetting(ctx, "elevenlabs_janu_name", "");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generateNarration: defineAction({
    description: "Generates REAL ElevenLabs narration audio for a project's scenes that don't have audio yet (Rifai, Agen Pengisi Suara), in small batches, using the user's own stored API key and the auto-selected built-in (premade) voice — the free plan rejects library voices like Janu via the API (402), so Janu itself is never requested; per-scene manual Janu uploads still override. Audio is stored as blobs and mixed into the final video file by the studio.",
    request: z.object({ projectId: z.number().int().positive(), batch: z.number().int().min(1).max(3).default(2) }),
    response: z.object({ audios: z.array(z.string()), generated: z.number(), remaining: z.number(), total: z.number(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.projects).where(eq(schema.projects.id, args.projectId)).limit(1);
      const row = rows[0]; if (!row) throw new Error("Proyek tidak ditemukan");
      const scenes = parseScenes(row);
      const keys = parseKeyList(row.audiosJson);
      while (keys.length < scenes.length) keys.push("");
      const total = scenes.length;
      const remaining0 = scenes.filter((_, i) => !keys[i]).length;
      const out = async (generated: number, error: string) => ({ audios: await keysToUrls(ctx, keys, total), generated, remaining: scenes.filter((_, i) => !keys[i]).length, total, error });
      if (remaining0 === 0) return out(0, "");
      const apiKey = await getSetting(ctx, "elevenlabs_api_key");
      if (!apiKey) return out(0, "API key ElevenLabs belum dipasang — tempel key kamu di panel Suara Narasi dulu ya.");
      let voiceId = await getSetting(ctx, "elevenlabs_voice_id");
      if (!voiceId) {
        try {
          const voice = await findNarrationVoice(apiKey);
          if (!voice) return out(0, "Tidak ada suara bawaan (premade) ElevenLabs yang bisa dipilih di akun ini untuk narasi otomatis.");
          voiceId = voice.id;
          await setSetting(ctx, "elevenlabs_voice_id", voice.id);
          await setSetting(ctx, "elevenlabs_voice_name", voice.name);
        } catch (e) {
          return out(0, e instanceof Error ? e.message : "Gagal memeriksa daftar suara ElevenLabs.");
        }
      }
      const targets: number[] = [];
      for (let i = 0; i < scenes.length && targets.length < args.batch; i++) if (!keys[i] && scenes[i]!.narration.trim()) targets.push(i);
      let generated = 0;
      let error = "";
      for (const i of targets) {
        try {
          const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: "POST",
            headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
            body: JSON.stringify({ text: scenes[i]!.narration.trim(), model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.55, similarity_boost: 0.75 } }),
          });
          if (!res.ok) {
            let detail = "";
            try { const j = (await res.json()) as { detail?: { message?: string } | string }; detail = typeof j.detail === "string" ? j.detail : (j.detail?.message ?? ""); } catch { /* abaikan */ }
            error = res.status === 401 ? "API key ElevenLabs tidak valid / sudah dicabut (401)." : res.status === 402 ? "Paket gratis ElevenLabs menolak permintaan ini (402) — biasanya karena suaranya suara library. Platform sudah memakai suara bawaan; coba generate lagi, atau unggah audio per scene secara manual." : res.status === 429 || /quota|credit/i.test(detail) ? "Kredit ElevenLabs habis / kena batas (429). Coba lagi nanti atau upgrade paketnya." : `ElevenLabs gagal membuat narasi (HTTP ${res.status})${detail ? `: ${detail}` : ""}`;
            if (res.status === 402) { await setSetting(ctx, "elevenlabs_voice_id", ""); await setSetting(ctx, "elevenlabs_voice_name", ""); }
            break;
          }
          const buf = await res.arrayBuffer();
          if (buf.byteLength === 0) { error = "ElevenLabs mengembalikan audio kosong."; break; }
          const blobKey = `narration/project-${args.projectId}/scene-${i}.mp3`;
          await ctx.blobs.put(blobKey, buf, { contentType: "audio/mpeg" });
          keys[i] = blobKey;
          generated++;
        } catch {
          error = "Gagal menghubungi ElevenLabs. Periksa koneksi lalu coba lagi.";
          break;
        }
      }
      if (generated > 0) {
        await db.update(schema.projects).set({ audiosJson: JSON.stringify(keys) }).where(eq(schema.projects.id, args.projectId));
        ctx.invalidateQueries();
      }
      return out(generated, error);
    },
  }),

  updateReference: defineAction({
    description: "Saves or updates the reference style video link for a project.",
    request: z.object({ id: z.number().int().positive(), referenceUrl: z.string().trim().max(500) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.projects).set({ referenceUrl: args.referenceUrl }).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  setUploadStatus: defineAction({
    description: "Updates the review/upload status of a project (user check, ready to upload, uploaded).",
    request: z.object({ id: z.number().int().positive(), uploadStatus: z.enum(["Menunggu Pengecekan", "Sudah Dicek — Siap Upload", "Sudah Diupload"]) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.projects).set({ uploadStatus: args.uploadStatus }).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  deleteProject: defineAction({
    description: "Deletes one story video project by id.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.projects).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  duplicateProject: defineAction({
    description: "Duplicates a story video project.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.projects).where(eq(schema.projects.id, args.id)).limit(1);
      const src = rows[0]; if (!src) throw new Error("Proyek tidak ditemukan");
      const [row] = await db.insert(schema.projects).values({
        title: src.title + " (Salinan)", prompt: src.prompt, style: src.style, ratio: src.ratio, durationSec: src.durationSec, sceneCount: src.sceneCount, language: src.language, voiceName: src.voiceName, referenceUrl: src.referenceUrl, masterPrompt: src.masterPrompt, coverText: src.coverText, hashtags: src.hashtags, uploadPlatform: src.uploadPlatform, uploadStatus: "Menunggu Pengecekan",
        status: src.status, hook: src.hook, script: src.script, caption: src.caption, scenesJson: src.scenesJson, imagesJson: src.imagesJson, audiosJson: src.audiosJson,
      }).returning();
      if (!row) throw new Error("Gagal menyalin");
      ctx.invalidateQueries(); return { project: await toOut(ctx, row) };
    },
  }),
} satisfies ActionsModule;
