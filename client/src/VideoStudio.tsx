import { useEffect, useRef, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// STUDIO RAKIT VIDEO SUNGGUHAN
// Merakit video beneran di perangkat pengguna: tiap scene digambar ke canvas
// (gambar unggahan pengguna bila ada, kalau tidak visual scene digambar dari
// gaya + teks scene), direkam dengan MediaRecorder menjadi file video asli
// (MP4 bila browser mendukung, selain itu WebM) yang bisa diputar & diunduh.
// Narasi tiap scene dibacakan Text-to-Speech bawaan browser, sinkron dengan
// tampilnya scene — saat perakitan maupun saat video jadi diputar memakai
// mode "Putar + Narasi".
// ─────────────────────────────────────────────────────────────────────────────

export type StudioScene = {
  timestamp: string;
  title: string;
  visual: string;
  narration: string;
  duration_sec: number;
};

type Props = {
  title: string;
  style: string;
  ratio: string;
  language: string;
  voiceName: string;
  scenes: StudioScene[];
  sceneImages: Record<number, string>; // index scene -> URL gambar (generate otomatis Fajri, atau unggahan pengguna)
  sceneAudios: Record<number, string>; // index scene -> object URL audio ElevenLabs Janu unggahan pengguna
  // true begitu SEMUA scene sudah bergambar asli DAN narasi Janu sudah tuntas
  // (atau memang tidak bisa digenerate otomatis): studio langsung merakit
  // video hasil akhir sendiri, tanpa pengguna menekan tombol apa pun.
  autoAssemble?: boolean;
  // Melaporkan fase perakitan + tanda tangan isi ke App, supaya status agen
  // perakit (Jundi) di pipeline & kantor 3D mengikuti pekerjaan ASLI studio:
  // "selesai" hanya bila video untuk isi terkini benar-benar sudah terakit.
  onStudioStatus?: (s: { phase: "idle" | "rendering" | "done" | "error"; sig: string }) => void;
};

const GRADIENTS: Record<string, [string, string, string]> = {
  "Anime Lembut": ["#38bdf8", "#818cf8", "#f9a8d4"],
  "Ilustrasi Cerita": ["#fcd34d", "#fb923c", "#fb7185"],
  "Kartun Anak": ["#bef264", "#34d399", "#06b6d4"],
  "Foto Dokumenter": ["#78716c", "#525252", "#27272a"],
  "Realistis": ["#64748b", "#334155", "#0f172a"],
};
const DEFAULT_GRAD: [string, string, string] = ["#10b981", "#0f766e", "#0f172a"];

function dimsFor(ratio: string): { w: number; h: number } {
  if (ratio === "16:9") return { w: 1280, h: 720 };
  if (ratio === "1:1") return { w: 960, h: 960 };
  return { w: 720, h: 1280 };
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawScene(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  scene: StudioScene, idx: number, total: number,
  img: HTMLImageElement | null, grad: [string, string, string],
  t01: number, videoTitle: string,
) {
  // Latar: gambar scene (efek Ken Burns pelan) atau gradasi gaya + dekorasi
  ctx.save();
  const scale = 1 + 0.07 * t01;
  ctx.translate(w / 2, h / 2); ctx.scale(scale, scale); ctx.translate(-w / 2, -h / 2);
  if (img) {
    const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
    const cr = w / h;
    let dw = w, dh = h;
    if (ir > cr) { dh = w / ir; } else { dw = h * ir; }
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    const g = ctx.createLinearGradient(0, 0, w * 0.3, h);
    g.addColorStop(0, grad[0]); g.addColorStop(0.55, grad[1]); g.addColorStop(1, grad[2]);
    ctx.fillStyle = g; ctx.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2);
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    const seed = (idx * 37) % 5;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(w * (0.18 + 0.3 * ((seed + k) % 3)), h * (0.16 + 0.14 * k), w * (0.10 + 0.05 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.beginPath(); ctx.ellipse(w / 2, h * 1.02, w * 0.75, h * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Gelapkan tepi atas & bawah supaya teks selalu terbaca
  const shadeTop = ctx.createLinearGradient(0, 0, 0, h * 0.34);
  shadeTop.addColorStop(0, "rgba(0,0,0,0.55)"); shadeTop.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shadeTop; ctx.fillRect(0, 0, w, h * 0.34);
  const shadeBot = ctx.createLinearGradient(0, h * 0.58, 0, h);
  shadeBot.addColorStop(0, "rgba(0,0,0,0)"); shadeBot.addColorStop(1, "rgba(0,0,0,0.66)");
  ctx.fillStyle = shadeBot; ctx.fillRect(0, h * 0.58, w, h * 0.42);

  const pad = Math.round(w * 0.055);
  const font = (weight: number, px: number) => `${weight} ${px}px 'Plus Jakarta Sans', system-ui, sans-serif`;

  // Lencana scene + timestamp
  ctx.font = font(800, Math.round(w * 0.032));
  const badge = `SCENE ${idx + 1}/${total} • ${scene.timestamp}`;
  const bw = ctx.measureText(badge).width + pad * 0.9;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  roundRect(ctx, pad, pad, bw, Math.round(w * 0.058), Math.round(w * 0.028)); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  ctx.fillText(badge, pad + pad * 0.45, pad + Math.round(w * 0.03));

  // Judul video kecil di kanan atas
  ctx.font = font(700, Math.round(w * 0.028));
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textAlign = "right";
  const vt = videoTitle.length > 34 ? `${videoTitle.slice(0, 34)}…` : videoTitle;
  ctx.fillText(vt, w - pad, pad + Math.round(w * 0.03));
  ctx.textAlign = "left";

  // Judul scene
  let y = pad + Math.round(h * 0.085);
  ctx.fillStyle = "#fff";
  ctx.font = font(800, Math.round(w * 0.062));
  const titleLines = wrapLines(ctx, scene.title || `Scene ${idx + 1}`, w - pad * 2).slice(0, 3);
  for (const ln of titleLines) { ctx.fillText(ln, pad, y); y += Math.round(w * 0.075); }

  // Deskripsi visual (hanya bila tidak ada gambar unggahan — gambar sudah bercerita sendiri)
  if (!img && scene.visual) {
    ctx.font = font(600, Math.round(w * 0.036));
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    const visLines = wrapLines(ctx, scene.visual, w - pad * 2).slice(0, 4);
    y += Math.round(w * 0.02);
    for (const ln of visLines) { ctx.fillText(ln, pad, y); y += Math.round(w * 0.05); }
  }

  // Bilah subtitle narasi di bawah
  const nar = scene.narration.trim();
  if (nar) {
    ctx.font = font(600, Math.round(w * 0.04));
    const lines = wrapLines(ctx, nar, w - pad * 2 - Math.round(w * 0.05)).slice(0, 3);
    const lh = Math.round(w * 0.056);
    const boxH = lines.length * lh + Math.round(w * 0.05);
    const boxY = h - boxH - Math.round(h * 0.035);
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    roundRect(ctx, pad * 0.7, boxY, w - pad * 1.4, boxH, Math.round(w * 0.03)); ctx.fill();
    ctx.fillStyle = "#fff";
    let ly = boxY + Math.round(w * 0.025) + lh / 2;
    for (const ln of lines) { ctx.fillText(ln, pad, ly); ly += lh; }
  }

  // Bilah kemajuan keseluruhan di dasar frame
  ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(0, h - 6, w, 6);
  ctx.fillStyle = "#10b981"; ctx.fillRect(0, h - 6, w * ((idx + t01) / total), 6);
}

function pickMime(): { mime: string; ext: string } {
  const candidates = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const c of candidates) {
    try { if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) return { mime: c, ext: c.includes("mp4") ? "mp4" : "webm" }; } catch { /* lanjut */ }
  }
  return { mime: "", ext: "webm" };
}

// Petunjuk gender dari nama suara proyek: "Janu" & "Laki-laki" = cowok natural,
// "Perempuan" = cewek. Dipakai memilih suara TTS perangkat yang paling cocok.
const FEMALE_HINTS = ["gadis", "damayanti", "siti", "dewi", "female", "woman", "zira", "samantha", "sari", "ayu", "putri", "laras"];
const MALE_HINTS = ["andika", "male", "man ", "david", "daniel", "ardi", "bimo", "rama", "george", "brian", "ryan", "christopher"];

function speak(text: string, lang: string, female: boolean): { promise: Promise<void>; cancel: () => void } {
  if (!("speechSynthesis" in window) || !text.trim()) return { promise: Promise.resolve(), cancel: () => {} };
  let done = false;
  let timer = 0;
  const promise = new Promise<void>((resolve) => {
    const finish = () => { if (!done) { done = true; window.clearTimeout(timer); resolve(); } };
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    // Janu = narator cowok yang tenang & natural: tempo sedikit lebih pelan,
    // nada sedikit lebih rendah dari bawaan supaya terasa seperti suara cowok.
    u.rate = female ? 1.0 : 0.96;
    u.pitch = female ? 1.0 : 0.88;
    try {
      const voices = window.speechSynthesis.getVoices();
      const langVoices = voices.filter((x) => x.lang.toLowerCase().replace("_", "-").startsWith(lang.slice(0, 2)));
      const pool = langVoices.length > 0 ? langVoices : voices;
      const hints = female ? FEMALE_HINTS : MALE_HINTS;
      const anti = female ? MALE_HINTS : FEMALE_HINTS;
      const scored = pool.map((v) => {
        const n = ` ${v.name.toLowerCase()} `;
        let s = langVoices.includes(v) ? 4 : 0;
        if (hints.some((h) => n.includes(h))) s += 6;
        if (anti.some((h) => n.includes(h))) s -= 6;
        return { v, s };
      }).sort((a, b) => b.s - a.s);
      const best = scored[0];
      if (best && best.s > -6) u.voice = best.v;
    } catch { /* suara bawaan tetap dipakai */ }
    u.onend = finish;
    u.onerror = finish;
    // Jaga-jaga: sebagian browser tidak memicu onend bila tab tidak aktif
    const words = text.trim().split(/\s+/).length;
    timer = window.setTimeout(finish, Math.min(45000, Math.max(4000, (words / 2.2) * 1000 + 3500)));
    try { window.speechSynthesis.speak(u); } catch { finish(); }
  });
  return { promise, cancel: () => { try { window.speechSynthesis.cancel(); } catch { /* abaikan */ } } };
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export function VideoStudio({ title, style, ratio, language, voiceName, scenes, sceneImages, sceneAudios, autoAssemble, onStudioStatus }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playAudioRef = useRef<HTMLAudioElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "rendering" | "done" | "error">("idle");
  const [sceneNow, setSceneNow] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoMeta, setVideoMeta] = useState<{ sizeMb: string; durSec: number; ext: string } | null>(null);
  const [durations, setDurations] = useState<number[]>([]);
  const [narrate, setNarrate] = useState(true);
  const [errMsg, setErrMsg] = useState("");
  const cancelRef = useRef(false);
  const rafRef = useRef(0);
  const frameRef = useRef<{ idx: number; start: number; slot: number; img: HTMLImageElement | null }>({ idx: 0, start: 0, slot: 5, img: null });
  const spokenIdxRef = useRef(-1);
  const narrateRef = useRef(true);
  narrateRef.current = narrate;

  const { w, h } = dimsFor(ratio);
  const grad = GRADIENTS[style] ?? DEFAULT_GRAD;
  const lang = language.toLowerCase().includes("english") ? "en-US" : "id-ID";
  const femaleVoice = voiceName.toLowerCase().includes("perempuan");
  const audioCount = scenes.filter((_, i) => !!sceneAudios[i]).length;
  const imageCount = scenes.filter((_, i) => !!sceneImages[i]).length;
  const totalPlanSec = scenes.reduce((s, sc) => s + Math.max(sc.duration_sec || 5, 4), 0);
  const totalLabel = `${Math.floor(totalPlanSec / 60)}:${String(totalPlanSec % 60).padStart(2, "0")}`;
  const recorderOk = typeof window !== "undefined" && "MediaRecorder" in window && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;

  // ── RAKIT OTOMATIS ──────────────────────────────────────────────────────
  // Begitu semua scene bergambar asli & narasi tuntas, video hasil akhir
  // dirakit SENDIRI — sekali per kombinasi judul/jumlah scene/gambar/audio —
  // tanpa pengguna menekan tombol apa pun. Tombol manual tetap ada untuk
  // merakit ulang. Kalau pengguna membatalkan rakitan otomatis, tanda
  // kombinasi ini tetap terpakai supaya tidak mulai lagi sendiri.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const renderRef = useRef<() => void>(() => {});
  renderRef.current = () => { void render(); };
  const autoSig = `${title}|${scenes.length}|${imageCount}|${audioCount}`;
  // Laporkan fase + tanda tangan isi ke App: status Jundi (agen perakit) di
  // pipeline & kantor 3D mengikuti laporan ini — ia baru "selesai" bila video
  // untuk tanda tangan isi TERKINI benar-benar sudah terakit di sini.
  const statusRef = useRef(onStudioStatus);
  statusRef.current = onStudioStatus;
  useEffect(() => { statusRef.current?.({ phase, sig: autoSig }); }, [phase, autoSig]);
  const autoConsumedRef = useRef("");
  useEffect(() => {
    if (!autoAssemble || !recorderOk) return;
    if (autoConsumedRef.current === autoSig) return;
    if (phaseRef.current !== "idle") return;
    const t = window.setTimeout(() => {
      if (autoConsumedRef.current === autoSig || phaseRef.current !== "idle" || cancelRef.current) return;
      autoConsumedRef.current = autoSig;
      renderRef.current();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [autoAssemble, autoSig, recorderOk, phase]);

  // Gambar pratayang scene pertama saat panel dibuka / proyek berganti
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const first = scenes[0]; if (!first) return;
    const url = sceneImages[0];
    if (url) {
      const im = new Image();
      im.onload = () => drawScene(ctx, w, h, first, 0, scenes.length, im, grad, 0, title);
      im.onerror = () => drawScene(ctx, w, h, first, 0, scenes.length, null, grad, 0, title);
      im.src = url;
    } else {
      drawScene(ctx, w, h, first, 0, scenes.length, null, grad, 0, title);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, scenes, sceneImages, w, h]);

  // Bersihkan saat komponen ditutup
  useEffect(() => () => {
    cancelRef.current = true;
    cancelAnimationFrame(rafRef.current);
    try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
    try { playAudioRef.current?.pause(); } catch { /* abaikan */ }
  }, []);

  async function render() {
    const canvas = canvasRef.current;
    if (!canvas || scenes.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    cancelRef.current = false;
    setPhase("rendering"); setSceneNow(0); setElapsed(0); setErrMsg("");
    setVideoUrl(""); setVideoMeta(null); setDurations([]);
    spokenIdxRef.current = -1;

    // Muat semua gambar scene lebih dulu (hasil generate Fajri / unggahan pengguna)
    const imgs = new Map<number, HTMLImageElement | null>();
    await Promise.all(Object.entries(sceneImages).map(async ([k, url]) => {
      const idx = Number(k);
      imgs.set(idx, await new Promise<HTMLImageElement | null>((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = url;
      }));
    }));
    if (cancelRef.current) { setPhase("idle"); return; }

    // Muat audio ElevenLabs Janu unggahan pengguna + siapkan mixer WebAudio:
    // audio yang diputar lewat mixer ini ikut TEREKAM ke dalam file video,
    // jadi file unduhan nanti benar-benar berisi suara Janu, bukan cuma gambar.
    const audioEls = new Map<number, HTMLAudioElement>();
    const audioDur = new Map<number, number>();
    await Promise.all(Object.entries(sceneAudios).map(async ([k, url]) => {
      const idx = Number(k);
      const el = new Audio();
      el.preload = "auto";
      el.src = url;
      audioEls.set(idx, el);
      const d = await new Promise<number>((resolve) => {
        const to = window.setTimeout(() => resolve(0), 4000);
        el.onloadedmetadata = () => { window.clearTimeout(to); resolve(Number.isFinite(el.duration) ? el.duration : 0); };
        el.onerror = () => { window.clearTimeout(to); resolve(0); };
      });
      audioDur.set(idx, d);
    }));
    if (cancelRef.current) { setPhase("idle"); return; }
    let actx: AudioContext | null = null;
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    const audioSrcs: MediaElementAudioSourceNode[] = [];
    if (audioEls.size > 0) {
      try {
        actx = new AudioContext();
        audioDest = actx.createMediaStreamDestination();
        for (const el of audioEls.values()) {
          const srcNode = actx.createMediaElementSource(el);
          srcNode.connect(audioDest);
          srcNode.connect(actx.destination); // pengguna ikut mendengar Janu saat perakitan
          audioSrcs.push(srcNode);
        }
        await actx.resume();
      } catch { actx = null; audioDest = null; }
    }

    const { mime, ext } = pickMime();
    let recorder: MediaRecorder;
    let stream: MediaStream;
    try {
      const canvasStream = (canvas as HTMLCanvasElement & { captureStream: (fps: number) => MediaStream }).captureStream(24);
      stream = audioDest ? new MediaStream([...canvasStream.getVideoTracks(), ...audioDest.stream.getAudioTracks()]) : canvasStream;
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 }) : new MediaRecorder(stream, { videoBitsPerSecond: 5_000_000 });
    } catch {
      setPhase("error"); setErrMsg("Browser ini tidak mendukung perekaman video. Coba Chrome / Edge / Safari terbaru ya.");
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });

    // Putaran gambar: menggambar scene aktif terus-menerus (efek gerak halus)
    const drawLoop = () => {
      const f = frameRef.current;
      const t01 = Math.min(1, Math.max(0, (performance.now() - f.start) / (f.slot * 1000)));
      const sc = scenes[f.idx];
      if (sc) drawScene(ctx, w, h, sc, f.idx, scenes.length, f.img, grad, t01, title);
      rafRef.current = requestAnimationFrame(drawLoop);
    };

    const renderStart = performance.now();
    const tick = window.setInterval(() => setElapsed(Math.floor((performance.now() - renderStart) / 1000)), 500);
    const realDurations: number[] = [];

    try {
      recorder.start(1000);
      drawLoop();
      for (let i = 0; i < scenes.length; i++) {
        if (cancelRef.current) break;
        const sc = scenes[i]!;
        setSceneNow(i);
        // Perkiraan lama bicara narasi: ±2,4 kata/detik
        const words = sc.narration.trim().split(/\s+/).filter(Boolean).length;
        const speechSec = words > 0 ? words / 2.4 : 0;
        const el = actx ? audioEls.get(i) : undefined;
        const aDur = audioDur.get(i) ?? 0;
        // Scene yang punya audio Janu mengikuti panjang audionya persis;
        // scene tanpa audio mengikuti rencana / perkiraan TTS seperti biasa.
        const slot = el && aDur > 0 ? Math.max(sc.duration_sec || 5, aDur + 0.4) : Math.min(40, Math.max(sc.duration_sec || 5, speechSec * 1.12));
        frameRef.current = { idx: i, start: performance.now(), slot, img: imgs.get(i) ?? null };
        const sceneStart = performance.now();
        if (el) {
          // Putar audio Janu lewat mixer -> suaranya terekam ke file video.
          try { el.currentTime = 0; await el.play(); } catch { /* lanjut tanpa audio scene ini */ }
          while (!cancelRef.current && performance.now() - sceneStart < slot * 1000) {
            await sleep(Math.min(200, slot * 1000 - (performance.now() - sceneStart)));
          }
          try { el.pause(); } catch { /* abaikan */ }
        } else {
          const sp = speak(sc.narration, lang, femaleVoice);
          await sp.promise;
          // Tahan scene sampai durasi rencananya tercapai
          while (!cancelRef.current && performance.now() - sceneStart < slot * 1000) {
            await sleep(Math.min(200, slot * 1000 - (performance.now() - sceneStart)));
          }
          if (cancelRef.current) sp.cancel();
        }
        realDurations.push((performance.now() - sceneStart) / 1000);
      }
    } finally {
      window.clearInterval(tick);
      cancelAnimationFrame(rafRef.current);
      try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
      for (const el of audioEls.values()) { try { el.pause(); } catch { /* abaikan */ } }
      if (recorder.state !== "inactive") { try { recorder.stop(); } catch { /* abaikan */ } }
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      if (actx) { try { await actx.close(); } catch { /* abaikan */ } }
    }

    if (cancelRef.current) { setPhase("idle"); setSceneNow(0); return; }
    const type = mime || "video/webm";
    const blob = new Blob(chunks, { type });
    if (blob.size === 0) { setPhase("error"); setErrMsg("Hasil rekaman kosong. Coba rakit lagi ya."); return; }
    const url = URL.createObjectURL(blob);
    setVideoUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
    const durSec = realDurations.reduce((s, d) => s + d, 0);
    setDurations(realDurations);
    setVideoMeta({ sizeMb: (blob.size / 1_000_000).toFixed(1), durSec: Math.round(durSec), ext });
    setPhase("done");
  }

  function cancelRender() {
    cancelRef.current = true;
    try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
  }

  // Mode "Putar + Narasi": selama video jadi diputar, narasi scene yang sedang
  // tampil dibunyikan mengikuti durasi scene hasil rakitan — audio Janu
  // unggahan pengguna bila scene itu punya, selain itu TTS perangkat.
  useEffect(() => {
    if (phase !== "done" || durations.length === 0) return;
    const iv = window.setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      if (!narrateRef.current || v.paused || v.ended) return;
      const t = v.currentTime;
      let acc = 0; let idx = -1;
      for (let i = 0; i < durations.length; i++) { acc += durations[i]!; if (t < acc) { idx = i; break; } }
      if (idx === -1) idx = durations.length - 1;
      if (idx !== spokenIdxRef.current) {
        spokenIdxRef.current = idx;
        const sc = scenes[idx];
        if (!sc) return;
        const aUrl = sceneAudios[idx];
        if (aUrl) {
          try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
          if (!playAudioRef.current) playAudioRef.current = new Audio();
          const pa = playAudioRef.current;
          if (pa.src !== new URL(aUrl, window.location.href).href) pa.src = aUrl;
          pa.currentTime = 0;
          pa.play().catch(() => {});
        } else {
          try { playAudioRef.current?.pause(); } catch { /* abaikan */ }
          speak(sc.narration, lang, femaleVoice);
        }
      }
    }, 300);
    return () => window.clearInterval(iv);
  }, [phase, durations, scenes, lang, sceneAudios, femaleVoice]);

  function onVideoPause() {
    try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
    try { playAudioRef.current?.pause(); } catch { /* abaikan */ }
    spokenIdxRef.current = -1;
  }

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "video";
  const progressPct = phase === "rendering" && scenes.length > 0 ? Math.round(((sceneNow) / scenes.length) * 100) : phase === "done" ? 100 : 0;
  const portrait = ratio !== "16:9";

  return (
    <div className="mt-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold">🎬 Studio Rakit Video — Hasil Akhir Sungguhan</h3>
        <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-[10px] font-bold">{scenes.length} scene • rencana ±{totalLabel} • {ratio}</span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        Jundi merakit video beneran di perangkatmu: gambar ASLI tiap scene — dibuat Fajri (Agen Gambar) memakai API gambar gratis Pollinations, atau unggahanmu — direkam jadi satu file video yang bisa diputar di bawah dan diunduh, bukan lagi frame gradasi polos bertuliskan teks. <b className="text-[var(--text)]">Semuanya otomatis:</b> begitu semua scene sudah bergambar asli dan narasi ElevenLabs tuntas, video hasil akhir langsung dirakit sendiri di sini dan muncul sebagai output yang bisa diputar &amp; diunduh — kamu tidak perlu menekan tombol apa pun. Suaranya: narasi ElevenLabs yang digenerate Rifai otomatis dari API key kamu — memakai <b className="text-[var(--text)]">suara bawaan ElevenLabs yang diizinkan paket gratis</b> (nama suaranya tampil di panel Suara Narasi; suara library seperti Janu ditolak paket gratis lewat API) — atau audio unggahanmu per scene, diputar lewat mixer dan <b className="text-[var(--text)]"> ikut terekam ke dalam file video</b>. Scene yang belum punya audio ElevenLabs dibacakan suara TTS perangkat (suara cowok Bahasa Indonesia yang natural, tempo tenang) saat perakitan &amp; saat "Putar + Narasi". Durasi video mengikuti panjang narasi/audionya, jadi bisa sedikit lebih panjang dari rencana.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${imageCount === scenes.length && scenes.length > 0 ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400" : "bg-[var(--surface)] border-[var(--border)]"}`}>🖼️ Gambar asli: {imageCount}/{scenes.length} scene</span>
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${audioCount > 0 ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400" : "bg-[var(--surface)] border-[var(--border)]"}`}>🎙️ Narasi ElevenLabs terekam ke file: {audioCount}/{scenes.length} scene</span>
        <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-[10px] font-bold">🎧 Suara proyek: {voiceName}</span>
      </div>

      <div className={`mt-4 grid gap-5 ${portrait ? "sm:grid-cols-[240px_1fr]" : ""}`}>
        <div className="mx-auto w-full max-w-[260px] sm:mx-0" style={portrait ? undefined : { maxWidth: 460 }}>
          <canvas ref={canvasRef} width={w} height={h} className="w-full rounded-xl border border-[var(--border)] bg-black" aria-label="Pratayang frame video yang sedang dirakit" />
          <p className="mt-1 text-center text-[10px] font-bold text-[var(--dim)]">{phase === "rendering" ? `🎥 MEREKAM — SCENE ${sceneNow + 1}/${scenes.length}` : "PRATAYANG FRAME VIDEO"}</p>
        </div>

        <div className="min-w-0">
          {!recorderOk && <p className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2.5 text-sm text-red-500 dark:text-red-400">Browser ini tidak mendukung perekaman video (MediaRecorder). Coba buka di Chrome / Edge / Safari terbaru ya.</p>}
          {phase === "error" && <p className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2.5 text-sm text-red-500 dark:text-red-400">{errMsg}</p>}

          {phase === "rendering" ? (
            <div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Kemajuan perakitan video">
                <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progressPct}%` }} />
              </div>
              <p className="mt-2 text-sm font-bold">Sedang merakit scene {sceneNow + 1} dari {scenes.length}… <span className="font-normal text-[var(--dim)]">({elapsed} detik berjalan)</span></p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Perakitan berjalan real-time mengikuti durasi tiap scene dan narasinya dibacakan langsung — biarkan halaman ini tetap terbuka & suara perangkat menyala. Video panjang (10 menit) memang dirakit selama itu juga.</p>
              <button onClick={cancelRender} className="mt-3 min-h-[44px] rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm font-bold text-red-500 dark:text-red-400">⏹ Batalkan Perakitan</button>
            </div>
          ) : (
            <div>
              {autoAssemble && phase === "idle" && (
                <p className="mb-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2.5 text-sm font-bold text-emerald-600 dark:text-emerald-400" role="status">✅ Semua scene sudah bergambar asli &amp; narasi tuntas — video hasil akhir dirakit OTOMATIS sekarang, tunggu sebentar ya…</p>
              )}
              <button onClick={render} disabled={!recorderOk || scenes.length === 0} className="min-h-[48px] w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60 sm:w-auto">
                {phase === "done" ? "↻ Rakit Ulang Video" : "▶ Rakit Jadi Video Beneran"}
              </button>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">Gambar tiap scene dibuatkan otomatis oleh Fajri memakai API gambar gratis Pollinations begitu proyek jadi, dan narasi ElevenLabs digenerate otomatis oleh Rifai begitu API key ElevenLabs kamu terpasang — sesudah keduanya tuntas, video hasil akhir terakit sendiri di sini tanpa kamu menekan apa pun (tombol di atas hanya untuk merakit ulang / merakit lebih awal). Mau gambar lain? Unggah lewat tombol di kartu scene, gambar unggahanmu yang dipakai. Mau mengganti suara scene tertentu? Unggah audio lewat tombol "🎙️ Audio Janu" di kartu scene — unggahanmu menang atas hasil otomatis.</p>
            </div>
          )}

          {phase === "done" && videoUrl && (
            <div className="mt-4">
              <p className="text-sm font-extrabold">✅ Video jadi! {videoMeta ? `Durasi ${Math.floor(videoMeta.durSec / 60)}:${String(videoMeta.durSec % 60).padStart(2, "0")} • Ukuran ${videoMeta.sizeMb} MB • Format ${videoMeta.ext.toUpperCase()}` : ""}</p>
              <video ref={videoRef} src={videoUrl} controls playsInline onPause={onVideoPause} onEnded={onVideoPause} className="mt-2 w-full max-w-[420px] rounded-xl border border-[var(--border)] bg-black" aria-label="Video hasil rakitan" />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a href={videoUrl} download={`sapek-${slug}.${videoMeta?.ext ?? "webm"}`} className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white">⬇ Unduh File Video</a>
                <button onClick={() => setNarrate(!narrate)} aria-pressed={narrate} className={`min-h-[44px] rounded-xl border px-4 py-2.5 text-sm font-bold ${narrate ? "bg-[var(--accent)] text-white border-transparent" : "bg-[var(--surface)] border-[var(--border)]"}`}>🔊 Putar + Narasi: {narrate ? "Nyala" : "Mati"}</button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">Tekan play pada video di atas untuk mengecek hasilnya. File unduhan adalah file video asli berisi gambar-gambar asli scene-nya, bisa diputar di pemutar video mana pun dan dibagikan. Narasi ElevenLabs (hasil generate otomatis Rifai dengan suara bawaan paket gratis, atau audio unggahanmu per scene) sudah terekam di dalam file ini; scene tanpa audio ElevenLabs suaranya dibacakan TTS perangkat di pemutar halaman ini lewat mode "Putar + Narasi" (suara TTS perangkat tidak bisa terekam ke file — itu batasan browser).</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
