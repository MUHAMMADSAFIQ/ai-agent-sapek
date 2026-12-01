# Sapek Sapek Video — Platform Agen Video AI

Platform multi-agent untuk membuat video cerita dari topik apa pun: ketik
topik, 9 agen AI bekerja berurutan di kantor virtual 3D — master prompt,
pembagian scene, naskah lengkap, gambar per scene, voice over, lalu dirakit
jadi video beneran (MP4/WebM) yang bisa diputar dan diunduh.

## Agen (9)

| Agen | Tugas |
| --- | --- |
| Safiq | Master prompt |
| Cahyo | Naskah & storyboard |
| Rifai | Voice over (ElevenLabs) |
| Fajri | Gambar per scene |
| Irfan | Penjadwalan scene |
| Jundi | Perakitan video |
| Ilham | Caption & hashtag |
| Siti | Pengecekan kualitas |
| Sri | Upload & sampul |

## Fitur

- Kantor virtual 3D (three.js): 9 meja kerja, ruang rapat kaca, ruang PS,
  gym beratap, resto di alun-alun, kolam renang, rumah para agen — lengkap
  dengan jadwal kerja, siklus siang–malam otomatis, dan cuaca.
- Otak tiap agen bisa diganti: API gratis Gemini / Groq untuk naskah,
  Pollinations untuk gambar, ElevenLabs untuk suara. Key dimasukkan lewat
  panel "Otak Para Agen" di aplikasi — **jangan pernah commit key ke repo**.
- Sekali klik "Jalankan 9 Agen", semua agen jalan otomatis berurutan; visual
  kantor mengikuti kerja nyata tiap agen.
- Studio Rakit Video: gambar + narasi dirakit jadi file video di perangkat.

## Teknologi

React 19 + TypeScript + three.js + Tailwind CSS, server actions (Bun),
Drizzle ORM + SQLite. Dibangun sebagai Muse TypeScript space
(`space.json`); dependensi `@hatch/space-sdk` menunjuk ke runtime Muse,
jadi repo ini adalah arsip source, bukan aplikasi standalone.

## Menjalankan

```bash
bun install
bun run typecheck
bun run build
```

## Catatan

- Database lokal (`app.db`) berisi key API pengguna — tidak ikut di-commit.
- Folder build (`dist/`, `.space-build/`), `node_modules/`, dan cache Bun
  juga tidak ikut di-commit (lihat `.gitignore`).
