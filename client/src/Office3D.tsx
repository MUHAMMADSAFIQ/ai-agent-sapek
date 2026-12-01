import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type AgentState3D = "done" | "active" | "idle";
export interface AgentMeta3D { name: string; shirt: number; faceIdle: string; faceActive: string; faceDone: string; }
interface Props { states: AgentState3D[]; agents: AgentMeta3D[]; activeTask: string; activeName: string; live?: boolean; }

/* ===== Peta jalur lorong (graph) — agen berjalan lewat titik-titik ini, tidak menembus dinding/perabot ===== */
const NODES: Record<string, [number, number]> = {
  hd: [-6, 1.6], cw: [-6, 5.5], cc: [2, 5.5], ce: [9, 5.5],
  li: [9, 3.4], sofa: [12.8, 2.0], tv: [6.5, 2.0],
  gi: [-6, 7.2], pp: [-3.5, 8.2], arc: [-5.7, 10.6], bean: [-8.5, 10.6], pooli: [-6.8, 8.35],
  pi: [9, 7.2], counter: [13, 8.6], disp: [6, 8.6], gym: [-4.5, -13.5], bd: [-4.5, -9.3], teras: [24.6, 9.8], wout: [22.6, 11.8], ps1: [0.3, 8.6], ps2: [1.5, 8.6], ps3: [2.7, 8.6], psdoor: [-0.6, 9.4], pswait: [1.5, 11.3], edoor: [15.6, 3.4], lib: [17.6, 0.8], wdoor: [19.2, 3.75], rest: [22.6, 7.6],
  gap: [4.6, 7.5], alley: [-1.75, 13.8], bakso: [-10.5, 13.9], kopi: [5.5, 13.9], flag: [8.5, 11.8], pside: [-5, 13.9], pool: [-11, 8.35],
  plaz: [21.8, 16.0], resto: [29.5, 19.9],
  v0: [-9.5, 1.6], v1: [-4.5, 1.6],
};
const EDGES: [string, string][] = [
  ["v0", "v1"], ["v1", "hd"], ["hd", "cw"], ["cw", "cc"], ["cc", "ce"], ["cc", "gap"],
  ["ce", "li"], ["li", "sofa"], ["li", "tv"], ["cw", "gi"], ["gi", "pp"], ["gi", "arc"], ["gi", "bean"],
  ["ce", "pi"], ["pi", "counter"], ["pi", "disp"], ["v1", "bd"], ["bd", "gym"], ["alley", "bakso"], ["alley", "kopi"], ["alley", "flag"], ["bakso", "pside"], ["pool", "pooli"], ["pooli", "gi"], ["rest", "wout"], ["wout", "teras"], ["teras", "plaz"], ["plaz", "resto"], ["pp", "psdoor"], ["psdoor", "ps1"], ["psdoor", "ps2"], ["psdoor", "ps3"], ["psdoor", "pswait"], ["psdoor", "alley"], ["ps1", "ps2"], ["ps2", "ps3"], ["li", "edoor"], ["edoor", "lib"], ["lib", "wdoor"], ["wdoor", "rest"],
];
const DESK_X = [-12, -7, -2]; const DESK_Z = [-7.5, -4, -0.5];
const deskPos = (i: number): [number, number] => [DESK_X[i % 3]!, DESK_Z[Math.floor(i / 3)]! + 1.05];
const capPos = (i: number): [number, number] => { const x = DESK_X[i % 3]!; const ax = x === -12 ? -9.5 : -4.5; return [ax, DESK_Z[Math.floor(i / 3)]! + 1.05]; };
for (let i = 0; i < 9; i++) { NODES[`d${i}`] = deskPos(i); NODES[`c${i}`] = capPos(i); EDGES.push([`d${i}`, `c${i}`], [`c${i}`, DESK_X[i % 3] === -12 ? "v0" : "v1"]); }
/* ===== Titik kumpul RUANG RAPAT (buat JAM RAPAT di jadwal kantor): masuk dari lounge lewat celah
   dinding kaca z=-1.75 (x 11.4..12.8), lalu menyebar ke kursi sisi selatan meja & titik berdiri ===== */
NODES["lidoor"] = [12.1, 0.6]; NODES["min"] = [12.1, -3.4];
NODES["ms0"] = [7.9, -4.55]; NODES["ms1"] = [9.4, -4.55]; NODES["ms2"] = [10.9, -4.55];
NODES["ms3"] = [7.0, -3.5]; NODES["ms4"] = [11.9, -3.5]; NODES["ms5"] = [6.9, -6.2];
NODES["ms6"] = [12.2, -6.4]; NODES["ms7"] = [9.4, -3.2]; NODES["ms8"] = [13.7, -5.2];
EDGES.push(["sofa", "lidoor"], ["lidoor", "min"], ["min", "ms4"], ["min", "ms7"], ["min", "ms6"], ["ms7", "ms0"], ["ms7", "ms1"], ["ms7", "ms2"], ["ms4", "ms2"], ["ms3", "ms0"], ["ms3", "ms5"], ["ms6", "ms8"]);
const MEET_SPOTS: { node: string; mode: "sit" | "stand" }[] = [
  { node: "ms1", mode: "sit" }, { node: "ms0", mode: "sit" }, { node: "ms2", mode: "sit" },
  { node: "ms8", mode: "stand" }, { node: "ms3", mode: "stand" }, { node: "ms4", mode: "stand" },
  { node: "ms5", mode: "stand" }, { node: "ms6", mode: "stand" }, { node: "ms7", mode: "stand" },
];
/* ===== Jalan pulang & rumah tiap agen di selatan kantor (hx = -28 + i*7, rumah menghadap kantor) ===== */
NODES["street"] = [0, 18.5];
for (let i = 0; i < 9; i++) { const hx = -28 + i * 7; NODES[`st${i}`] = [hx, 20.5]; NODES[`hf${i}`] = [hx, 21.9]; NODES[`hm${i}`] = [hx, 22.8]; NODES[`in${i}`] = [hx, 24.3]; EDGES.push([`st${i}`, `hf${i}`], [`hf${i}`, `hm${i}`], [`hm${i}`, `in${i}`]); if (i > 0) EDGES.push([`st${i - 1}`, `st${i}`]); }
EDGES.push(["alley", "street"], ["street", "st4"]);
const ADJ: Record<string, string[]> = {};
for (const [a, b] of EDGES) { (ADJ[a] ??= []).push(b); (ADJ[b] ??= []).push(a); }
function bfs(from: string, to: string): string[] {
  if (from === to) return [from];
  const prev: Record<string, string> = { [from]: "" }; const q = [from];
  while (q.length) { const cur = q.shift()!; for (const n of ADJ[cur] ?? []) { if (!(n in prev)) { prev[n] = cur; if (n === to) { const path = [to]; let c = to; while (prev[c]) { c = prev[c]!; path.unshift(c); } return path; } q.push(n); } } }
  return [from];
}
const CHILL: { node: string; mode: "sit" | "stand" | "swim" | "game" }[] = [
  { node: "sofa", mode: "sit" }, { node: "tv", mode: "stand" }, { node: "pp", mode: "stand" }, { node: "arc", mode: "stand" },
  { node: "bean", mode: "sit" }, { node: "counter", mode: "stand" }, { node: "disp", mode: "stand" }, { node: "bakso", mode: "stand" },
  { node: "kopi", mode: "stand" }, { node: "pool", mode: "swim" }, { node: "flag", mode: "stand" },
  { node: "gym", mode: "stand" }, { node: "teras", mode: "sit" }, { node: "ps1", mode: "game" }, { node: "ps2", mode: "game" }, { node: "ps3", mode: "game" }, { node: "pswait", mode: "sit" },
  { node: "lib", mode: "stand" }, { node: "rest", mode: "sit" }, { node: "resto", mode: "sit" },
];
/* ===== Daftar tempat menurut JADWAL kantor: jam main & jam istirahat agen tidak bebas keluyuran ke mana-mana ===== */
const MAIN_SPOTS = CHILL.filter((x) => x.mode === "game" || x.mode === "swim" || ["pp", "arc", "bean"].includes(x.node));
/* ===== Tempat ISTIRAHAT MAKAN: resto (duduk makan), pantry, gerobak bakso & teras kopi — agen makan beneran di sini ===== */
const MEAL_SPOTS = CHILL.filter((x) => ["resto", "counter", "disp", "bakso", "teras"].includes(x.node));
/* ===== Tempat tanpa atap / di luar ruangan — pas HUJAN turun agen menghindarinya & memilih tempat di dalam ===== */
const OUTDOOR_NODES = ["teras", "bakso", "kopi", "flag"];
/* ===== JADWAL KANTOR (jam berjalan dipercepat: 1 jam kantor ≈ 40 detik asli, satu hari penuh muter 05:30–19:00
   supaya siklus mataharinya lengkap: sunrise pagi, siang, sore, sunset pas jam pulang, lalu malam).
   Jam istirahat ada DUA macam yang beda: ISTIRAHAT MAKAN (ke resto/pantry/bakso) & ISTIRAHAT MAIN (ke PS/game/kolam). ===== */
export type SchedMode = "kerja" | "makan" | "rapat" | "main" | "pulang";
export interface SchedBlock { from: number; to: number; label: string; mode: SchedMode }
export const SCHEDULE: SchedBlock[] = [
  { from: 330, to: 480, label: "🌅 Pagi — Agen di Rumah", mode: "pulang" },
  { from: 480, to: 600, label: "💻 Jam Kerja Fokus", mode: "kerja" },
  { from: 600, to: 660, label: "🗣️ Jam Rapat", mode: "rapat" },
  { from: 660, to: 750, label: "💻 Jam Kerja", mode: "kerja" },
  { from: 750, to: 810, label: "🍽️ Istirahat Makan", mode: "makan" },
  { from: 810, to: 900, label: "💻 Jam Kerja", mode: "kerja" },
  { from: 900, to: 960, label: "🎮 Istirahat Main", mode: "main" },
  { from: 960, to: 1020, label: "💻 Jam Kerja Santai", mode: "kerja" },
  { from: 1020, to: 1140, label: "🏠 Jam Pulang", mode: "pulang" },
];
export const fmtMin = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
/* ===== CUACA OTOMATIS: berganti sendiri tiap ±1 menit (cerah / panas terik / berawan / hujan) ===== */
export type WeatherKind = "cerah" | "panas" | "berawan" | "hujan";
export const WEATHER_LABEL: Record<WeatherKind, string> = { cerah: "☀️ Cerah", panas: "🔥 Panas Terik", berawan: "☁️ Berawan", hujan: "🌧️ Hujan" };
/* ===== FASE MATAHARI dari jam kantor: dipakai papan jadwal & pencahayaan 3D (sunrise → siang → sore → sunset → malam) ===== */
export function phaseOf(omin: number): string {
  if (omin < 380) return "🌅 Jelang Sunrise";
  if (omin < 455) return "🌅 Sunrise";
  if (omin < 660) return "☀️ Pagi";
  if (omin < 900) return "🌞 Siang";
  if (omin < 1010) return "🌤️ Sore";
  if (omin < 1095) return "🌇 Sunset";
  return "🌙 Malam";
}

/* ===== Helper tekstur canvas (wajah emoji, label ruangan, balon ucapan, papan tulis, bendera) ===== */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!; draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const faceCache = new Map<string, THREE.CanvasTexture>();
function faceTex(emoji: string): THREE.CanvasTexture {
  let t = faceCache.get(emoji);
  if (!t) { t = canvasTex(160, 160, (g) => { g.font = "118px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(emoji, 80, 88); }); faceCache.set(emoji, t); }
  return t;
}
function labelSprite(text: string, bg = "rgba(12,18,16,0.72)"): THREE.Sprite {
  const t = canvasTex(512, 112, (g) => { g.fillStyle = bg; g.beginPath(); g.roundRect(6, 14, 500, 84, 40); g.fill(); g.font = "bold 44px 'Plus Jakarta Sans',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(text, 256, 58); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(3.1, 0.68, 1); return s;
}
function balloonSprite(text: string): THREE.Sprite {
  const t = canvasTex(640, 220, (g) => {
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(8, 8, 624, 168, 34); g.fill();
    g.beginPath(); g.moveTo(280, 176); g.lineTo(330, 176); g.lineTo(305, 214); g.closePath(); g.fill();
    g.fillStyle = "#14201a"; g.font = "bold 37px 'Plus Jakarta Sans',sans-serif"; g.textAlign = "center";
    const words = text.split(" "); const lines: string[] = []; let line = "";
    for (const w of words) { if ((line + " " + w).trim().length > 26 && line) { lines.push(line); line = w; } else line = (line + " " + w).trim(); }
    if (line) lines.push(line);
    lines.slice(0, 3).forEach((l, i) => g.fillText(l, 320, 58 + i * 46));
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(6.6, 2.27, 1); return s;
}

const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.95 }),
  wallLow: new THREE.MeshStandardMaterial({ color: 0xd9cbae, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc59f76, roughness: 0.85 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.8 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fd8ef, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false }),
  frame: new THREE.MeshStandardMaterial({ color: 0x3c4650, roughness: 0.4, metalness: 0.6 }),
};
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; return m;
}
function wallSeg(x: number, z: number, len: number, alongX: boolean, h = 2.3, mat: THREE.Material = MAT.wall): THREE.Mesh {
  return alongX ? box(len, h, 0.25, mat, x, h / 2, z) : box(0.25, h, len, mat, x, h / 2, z);
}

export function Office3D({ states, agents, activeTask, activeName, live = false }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const statesRef = useRef(states); statesRef.current = states;
  const liveRef = useRef(live); liveRef.current = live;
  const taskRef = useRef({ text: activeTask, name: activeName }); taskRef.current = { text: activeTask, name: activeName };
  const labelVisRef = useRef<((v: boolean) => void) | null>(null);
  const [labelsOn, setLabelsOn] = useState(true);
  const [showLegend, setShowLegend] = useState(false);
  /* ===== JAM KANTOR berjalan (dipercepat: 1 jam kantor ≈ 40 detik asli, satu hari penuh muter 05:30–19:00).
     Mulai di 07:52 (blok Pagi) supaya Jam Kerja 08:00 cepat mulai; siklus mataharinya lengkap:
     sunrise → pagi → siang → sore → sunset (pas jam pulang) → malam. Mode jadwal dibaca loop 3D
     lewat ref — agen beneran ngikutin: rapat kumpul di ruang rapat, kerja duduk di meja, dst.
     Menit kantor & cuaca saat ini juga disimpan di ref supaya loop 3D bisa menggerakkan matahari,
     langit, lampu & hujan OTOMATIS mengikuti jam dan cuaca. ===== */
  const schedModeRef = useRef<string>("pulang");
  const ominRef = useRef<number>(472);
  const weatherRef = useRef<WeatherKind>("cerah");
  const wxNextRef = useRef<number>(Date.now() + 50000);
  const clockStartRef = useRef<number>(Date.now());
  const [clock, setClock] = useState<{ time: string; idx: number; phase: string; weather: WeatherKind }>({ time: "07:52", idx: 0, phase: phaseOf(472), weather: "cerah" });
  useEffect(() => {
    const CYCLE = 810; const START = 142; // 05:30 + 142 menit = 07:52
    const tick = () => {
      const elMin = (Date.now() - clockStartRef.current) / 1000 * 1.5;
      const omin = 330 + ((START + elMin) % CYCLE);
      ominRef.current = omin;
      // Cuaca berganti sendiri tiap ±55–85 detik; "panas terik" cuma muncul di tengah hari
      if (Date.now() >= wxNextRef.current) {
        wxNextRef.current = Date.now() + 55000 + Math.random() * 30000;
        const r = Math.random(); const midday = omin >= 600 && omin <= 900;
        weatherRef.current = r < 0.2 ? "hujan" : r < 0.45 ? "berawan" : midday && r < 0.68 ? "panas" : "cerah";
      }
      let idx = SCHEDULE.findIndex((b) => omin >= b.from && omin < b.to); if (idx < 0) idx = 0;
      schedModeRef.current = SCHEDULE[idx]!.mode;
      const time = fmtMin(Math.floor(omin)); const phase = phaseOf(omin); const weather = weatherRef.current;
      setClock((prev) => (prev.idx === idx && prev.time === time && prev.phase === phase && prev.weather === weather ? prev : { time, idx, phase, weather }));
    };
    tick(); const iv = window.setInterval(tick, 500); return () => window.clearInterval(iv);
  }, []);

  useEffect(() => { labelVisRef.current?.(labelsOn); }, [labelsOn]);
  const [err, setErr] = useState("");

  /* ===== PERINTAH LANGSUNG KE AGEN: pengguna memilih satu agen & mengetik perintahnya; perintah
     diteruskan ke loop 3D lewat ref — agennya menjawab "Oke siap…", jalan ke mejanya, mengerjakan,
     lalu melapor selesai. ===== */
  const cmdRef = useRef<{ id: number; i: number; text: string } | null>(null);
  const cmdIdRef = useRef(0);
  const [cmdAgent, setCmdAgent] = useState(5);
  const [cmdText, setCmdText] = useState("");
  const [cmdNote, setCmdNote] = useState("");
  const sendCmd = () => {
    const text = cmdText.trim();
    if (!text) { setCmdNote("Tulis perintahnya dulu ya, baru kirim ke agennya."); return; }
    cmdIdRef.current += 1;
    cmdRef.current = { id: cmdIdRef.current, i: cmdAgent, text: text.slice(0, 120) };
    setCmdNote(`Perintah terkirim ke ${agents[cmdAgent]?.name ?? "agen"} — lihat, dia langsung bergerak mengerjakannya di kantor 3D.`);
    setCmdText("");
  };

  /* ===== Musik latar santai (lo-fi kantor) dibangkitkan WebAudio — tanpa file eksternal, ada tombol mute ===== */
  interface MusicBox { ctx: AudioContext; timer: number | null; step: number; play: () => void }
  const musicRef = useRef<MusicBox | null>(null);
  const [musicOn, setMusicOn] = useState(false);
  useEffect(() => () => { const m = musicRef.current; if (m) { if (m.timer) window.clearInterval(m.timer); void m.ctx.close(); } }, []);
  const toggleMusic = () => {
    if (!musicRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const actx = new AC();
      const master = actx.createGain(); master.gain.value = 0.15;
      const filt = actx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 950;
      master.connect(filt); filt.connect(actx.destination);
      const mb: MusicBox = { ctx: actx, timer: null, step: 0, play: () => {} };
      const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 392], [164.81, 196, 246.94, 329.63]];
      mb.play = () => {
        const ch = chords[mb.step % chords.length]!; mb.step++;
        const t0 = actx.currentTime;
        for (const f of ch) { const o = actx.createOscillator(); o.type = "sine"; o.frequency.value = f; const gn = actx.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(0.045, t0 + 0.9); gn.gain.linearRampToValueAtTime(0.0001, t0 + 3.9); o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 4); }
        const mel = ch[Math.floor(Math.random() * ch.length)]! * 2;
        const o2 = actx.createOscillator(); o2.type = "triangle"; o2.frequency.value = mel; const g2 = actx.createGain(); const t1 = t0 + 1.1 + Math.random() * 0.8;
        g2.gain.setValueAtTime(0.0001, t1); g2.gain.linearRampToValueAtTime(0.03, t1 + 0.15); g2.gain.exponentialRampToValueAtTime(0.0001, t1 + 1.4);
        o2.connect(g2); g2.connect(master); o2.start(t1); o2.stop(t1 + 1.5);
      };
      musicRef.current = mb;
      mb.play(); mb.timer = window.setInterval(mb.play, 4000);
      setMusicOn(true);
    } else {
      const m = musicRef.current;
      if (musicOn) { if (m.timer) window.clearInterval(m.timer); m.timer = null; void m.ctx.suspend(); setMusicOn(false); }
      else { void m.ctx.resume(); m.play(); m.timer = window.setInterval(m.play, 4000); setMusicOn(true); }
    }
  };

  useEffect(() => {
    const mount = mountRef.current; if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch { setErr("WebGL tidak tersedia di perangkat ini — denah 3D tidak bisa ditampilkan, tapi daftar status agen di bawah tetap jalan."); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none;cursor:grab;";

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fd3e8); scene.fog = new THREE.Fog(0x9fd3e8, 95, 200);
    // Semua label ruangan masuk satu grup: kecil-kecil saja di scene, dan bisa disembunyikan sekaligus
    // lewat tombol Label — keterangan detailnya pindah ke panel Keterangan Ruangan di bawah kantor 3D.
    const labelGroup = new THREE.Group(); scene.add(labelGroup);
    const extraLabels: THREE.Object3D[] = [];
    labelVisRef.current = (v: boolean) => { labelGroup.visible = v; for (const o of extraLabels) o.visible = v; };
    const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 300);
    const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x8a7a5f, 1.3); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.95); sun.position.set(18, 30, 14); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -44; sun.shadow.camera.right = 44; sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34; sun.shadow.bias = -0.0004;
    scene.add(sun);
    const lamps: THREE.PointLight[] = [];
    for (const [x, z] of [[-7, -4], [9.5, -6], [9.5, 2], [-7, 8], [11, 8], [1.5, 9.4]] as const) { const p = new THREE.PointLight(0xffc978, 0, 13, 1.6); p.position.set(x, 3.4, z); scene.add(p); lamps.push(p); }

    /* ===== Tanah, lantai gedung, halaman & kolam ===== */
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 140), new THREE.MeshStandardMaterial({ color: 0x77a75a, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.06, 6); ground.receiveShadow = true; scene.add(ground);
    // Deretan gedung tinggi ala Jakarta mengelilingi kantor — kantor terasa di tengah kota, tidak kosong
    const cityTex = canvasTex(128, 256, (g) => { g.fillStyle = "#7d8ea1"; g.fillRect(0, 0, 128, 256); let rnd = 7; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }; for (let wy = 8; wy < 248; wy += 14) for (let wx = 8; wx < 120; wx += 12) { g.fillStyle = rand() > 0.45 ? "#ffe4a3" : "#93a5b8"; g.fillRect(wx, wy, 7, 9); } });
    const cityGlowTex = canvasTex(128, 256, (g) => { g.fillStyle = "#000000"; g.fillRect(0, 0, 128, 256); let rnd = 7; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }; for (let wy = 8; wy < 248; wy += 14) for (let wx = 8; wx < 120; wx += 12) { if (rand() > 0.45) { g.fillStyle = "#ffd98a"; g.fillRect(wx, wy, 7, 9); } } });
    const cityMats = [0xb3c2d2, 0x9db1c4, 0xc3d0dd, 0x8ea4ba].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, map: cityTex, emissive: 0xffffff, emissiveMap: cityGlowTex, emissiveIntensity: 0.85 }));
    const citySpots: [number, number][] = [];
    for (let bx = -56; bx <= 56; bx += 14) { citySpots.push([bx + ((bx * 7) % 5) - 2, -47 - Math.abs(bx % 9)]); citySpots.push([bx + ((bx * 3) % 5) - 2, 58 + Math.abs(bx % 7)]); }
    for (let bz = -16; bz <= 34; bz += 14) { citySpots.push([-62 - Math.abs(bz % 6), bz]); citySpots.push([62 + Math.abs(bz % 5), bz]); }
    citySpots.forEach(([bx, bz], ci) => { const h = 7 + ((ci * 37) % 11); const b = box(7 + (ci % 3) * 2, h, 7 + (ci % 2) * 2, cityMats[ci % cityMats.length]!, bx, h / 2, bz, false); b.receiveShadow = false; scene.add(b); });
    // Alun-alun kota di sisi timur: pelataran paving, air mancur, bangku taman
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(20, 18), new THREE.MeshStandardMaterial({ color: 0xb9b3a4, roughness: 1 }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.set(27, -0.03, 14); plaza.receiveShadow = true; scene.add(plaza);
    const fountain = new THREE.Group();
    const fbowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.6, 20), new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.7 })); fbowl.position.y = 0.3; fbowl.castShadow = true; fountain.add(fbowl);
    const fwater = new THREE.Mesh(new THREE.CircleGeometry(2.0, 20), new THREE.MeshStandardMaterial({ color: 0x4fc3f7, roughness: 0.15, transparent: true, opacity: 0.85 })); fwater.rotation.x = -Math.PI / 2; fwater.position.y = 0.58; fountain.add(fwater);
    const fpole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 10), MAT.frame); fpole.position.y = 1.1; fountain.add(fpole);
    const ftop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9fd8ef, roughness: 0.2 })); ftop.position.y = 1.95; fountain.add(ftop);
    fountain.position.set(27, 0, 14); scene.add(fountain);
    for (const [px, pz] of [[32.5, 8], [21.5, 20], [36.5, 12], [21, 22.6]] as const) scene.add(box(1.9, 0.12, 0.5, MAT.darkWood, px, 0.45, pz, false));
    const labelCity = labelSprite("🏙️ ALUN-ALUN KOTA"); labelCity.position.set(27, 4.6, 14); labelGroup.add(labelCity);
    /* ===== Jalan kota beneran: aspal bergaris marka putus-putus — jalan depan kantor (barat→plaza),
       jalan timur di samping alun-alun, dan jalan belakang di utara gym. Plus LAMPU JALAN berjajar
       (tiang + kepala lampu menyala) biar kotanya tidak kelihatan kosong/gelap. ===== */
    const roadTexBase = canvasTex(256, 64, (g) => { g.fillStyle = "#3a3f45"; g.fillRect(0, 0, 256, 64); let rnd = 5; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }; for (let sp = 0; sp < 260; sp++) { g.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.05})`; g.fillRect(rand() * 256, rand() * 64, 2, 2); } g.fillStyle = "#f3ecd2"; g.fillRect(24, 29, 74, 6); g.fillStyle = "#d8d2c0"; g.fillRect(0, 2, 256, 3); g.fillRect(0, 59, 256, 3); });
    const mkRoad = (w: number, len: number, x: number, z: number, alongX: boolean) => {
      const t = roadTexBase.clone(); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(2, Math.round(len / 9)), 1); t.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
      m.rotation.x = -Math.PI / 2; if (!alongX) m.rotation.z = Math.PI / 2;
      m.position.set(x, -0.015, z); m.receiveShadow = true; scene.add(m);
    };
    mkRoad(3.6, 85, -19.5, 17.6, true);
    mkRoad(3.6, 62, 40.5, -7, false);
    mkRoad(4.0, 124, 0, -21.5, true);
    const streetLights: THREE.PointLight[] = [];
    const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x554a2e, emissive: 0xffd98a, emissiveIntensity: 2.2, roughness: 0.4 });
    const mkLamp = (x: number, z: number) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.3, 8), MAT.frame); pole.position.y = 1.65; pole.castShadow = true; g.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), lampHeadMat); head.position.y = 3.35; g.add(head);
      g.position.set(x, 0, z); scene.add(g);
    };
    for (let lx = -52; lx <= 20; lx += 14.5) mkLamp(lx, 15.5);
    for (let lz = -22; lz <= 20; lz += 16) mkLamp(38.3, lz);
    for (let lx = -44; lx <= 44; lx += 22) mkLamp(lx, -19.2);
    for (const [lx, lz] of [[-30, 17.6], [10, 17.6], [40.5, 0], [0, -21.5]] as const) { const p = new THREE.PointLight(0xffc978, 0, 17, 1.6); p.position.set(lx, 3.3, lz); scene.add(p); streetLights.push(p); }
    const slab = box(31.5, 0.22, 21.5, new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 1 }), 0, 0.05, 0); scene.add(slab);
    // Lantai kayu hangat bertekstur papan seperti kantor di video referensi (bukan warna polos lagi)
    const woodTex = canvasTex(256, 256, (g) => {
      g.fillStyle = "#c99a68"; g.fillRect(0, 0, 256, 256);
      let rnd = 31; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
      for (let row = 0; row < 4; row++) { const y = row * 64; g.fillStyle = `rgba(${140 + Math.floor(rand() * 40)},${95 + Math.floor(rand() * 25)},${55 + Math.floor(rand() * 18)},0.25)`; g.fillRect(0, y, 256, 64); g.fillStyle = "rgba(90,60,30,0.55)"; g.fillRect(0, y, 256, 2); g.fillRect(((row * 97) % 200) + 20, y, 2, 64); for (let gl = 0; gl < 7; gl++) { g.strokeStyle = `rgba(120,80,40,${0.10 + rand() * 0.12})`; g.lineWidth = 1.4; g.beginPath(); const gy = y + 8 + rand() * 48; g.moveTo(0, gy); g.bezierCurveTo(80, gy + rand() * 4 - 2, 170, gy + rand() * 4 - 2, 256, gy); g.stroke(); } }
    });
    woodTex.wrapS = THREE.RepeatWrapping; woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(5, 3.4);
    const floorMain = new THREE.Mesh(new THREE.PlaneGeometry(30.6, 20.6), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 })); floorMain.rotation.x = -Math.PI / 2; floorMain.position.y = 0.17; floorMain.receiveShadow = true; scene.add(floorMain);
    // Lantai + pelat tambahan untuk perluasan ruang game
    const floorExt = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 2.3), MAT.floor); floorExt.rotation.x = -Math.PI / 2; floorExt.position.set(-5.8, 0.17, 11.25); floorExt.receiveShadow = true; scene.add(floorExt);
    const slabExt = box(19.4, 0.22, 2.9, new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 1 }), -5.8, 0.05, 11.3); scene.add(slabExt);
    const alleyFloor = new THREE.Mesh(new THREE.PlaneGeometry(31.5, 5.6), new THREE.MeshStandardMaterial({ color: 0x9aa0a3, roughness: 1 }));
    alleyFloor.rotation.x = -Math.PI / 2; alleyFloor.position.set(0, 0.02, 13.2); alleyFloor.receiveShadow = true; scene.add(alleyFloor);
    // Kolam renang INDOOR di dalam gedung, bersebelahan dengan ruang kerja (sisi barat lantai bawah):
    // bak terbuka — bibir keramik putih, dasar biru, air jernih di atasnya, lantai dek keramik di sekelilingnya.
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 4.6), new THREE.MeshStandardMaterial({ color: 0xd7eef5, roughness: 0.9 }));
    deck.rotation.x = -Math.PI / 2; deck.position.set(-11, 0.185, 8.35); deck.receiveShadow = true; scene.add(deck);
    const pool = new THREE.Group();
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf2ede1, roughness: 0.55 });
    pool.add(box(7.6, 0.5, 0.3, rimMat, 0, 0.25, -1.5)); pool.add(box(7.6, 0.5, 0.3, rimMat, 0, 0.25, 1.5));
    pool.add(box(0.3, 0.5, 2.7, rimMat, -3.65, 0.25, 0)); pool.add(box(0.3, 0.5, 2.7, rimMat, 3.65, 0.25, 0));
    // Dasar kolam bertekstur keramik biru + pola cahaya caustics seperti kolam beneran di referensi
    const basinTex = canvasTex(256, 128, (g) => {
      g.fillStyle = "#0288d1"; g.fillRect(0, 0, 256, 128);
      g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1;
      for (let gx = 0; gx <= 256; gx += 16) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, 128); g.stroke(); }
      for (let gy = 0; gy <= 128; gy += 16) { g.beginPath(); g.moveTo(0, gy); g.lineTo(256, gy); g.stroke(); }
      let rnd = 17; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
      for (let ci = 0; ci < 46; ci++) { const cx = rand() * 256, cy = rand() * 128, cr = 5 + rand() * 13; const gr = g.createRadialGradient(cx, cy, 1, cx, cy, cr); gr.addColorStop(0, "rgba(190,240,255,0.5)"); gr.addColorStop(1, "rgba(190,240,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fill(); }
    });
    const basin = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.7), new THREE.MeshStandardMaterial({ map: basinTex, roughness: 0.3 })); basin.rotation.x = -Math.PI / 2; basin.position.y = 0.1; basin.receiveShadow = true; pool.add(basin);
    for (const lx of [-1.75, 0, 1.75]) pool.add(box(0.09, 0.02, 2.7, MAT.white, lx, 0.11, 0, false));
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x4fc3f7, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.55 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.7), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = 0.4; pool.add(water);
    // Lapisan kilau caustics yang BERGERAK di permukaan air — airnya terasa hidup, bukan bidang datar
    const causticTex = canvasTex(256, 128, (g) => {
      g.clearRect(0, 0, 256, 128);
      let rnd = 43; const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
      g.strokeStyle = "rgba(230,250,255,0.75)"; g.lineWidth = 1.6;
      for (let ci = 0; ci < 34; ci++) { const cx = rand() * 256, cy = rand() * 128, cr = 4 + rand() * 10; g.beginPath(); g.arc(cx, cy, cr, rand() * 3, rand() * 3 + 2.2); g.stroke(); }
    });
    causticTex.wrapS = THREE.RepeatWrapping; causticTex.wrapT = THREE.RepeatWrapping;
    const shimmer = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.7), new THREE.MeshBasicMaterial({ map: causticTex, transparent: true, opacity: 0.5, depthWrite: false }));
    shimmer.rotation.x = -Math.PI / 2; shimmer.position.y = 0.43; pool.add(shimmer);
    // Tangga kolam stainless di ujung timur + anak tangga masuk di ujung barat + dua kursi santai di dek
    const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde2, metalness: 0.85, roughness: 0.25 });
    for (const lz of [-0.35, 0.35]) { const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 10), steel); rail.position.set(3.3, 0.55, lz); pool.add(rail); }
    for (const ly of [0.28, 0.52, 0.76]) pool.add(box(0.05, 0.04, 0.74, steel, 3.3, ly, 0, false));
    pool.add(box(0.8, 0.1, 2.2, rimMat, -3.05, 0.3, 0)); pool.add(box(0.55, 0.1, 2.2, rimMat, -2.6, 0.18, 0));
    for (const lz of [-0.85, 0.85]) { const lounger = box(1.7, 0.1, 0.55, MAT.white, 0.4, 0.32, lz + 1.5); lounger.rotation.z = 0.1; pool.add(lounger); }
    pool.position.set(-11, 0.16, 8.35); scene.add(pool);
    const labelPool = labelSprite("🏊 KOLAM RENANG INDOOR"); labelPool.position.set(-11, 3.9, 8.35); labelGroup.add(labelPool);

    /* ===== Dinding luar (utara & barat tinggi; selatan & timur rendah ala rumah boneka) ===== */
    const W = new THREE.Group();
    // Dinding utara dengan CELAH PINTU BELAKANG di x -5.4..-3.6 (lorong meja x=-4.5) menuju gym outdoor di halaman belakang
    W.add(wallSeg(-10.35, -10.2, 9.9, true)); W.add(wallSeg(5.85, -10.2, 18.9, true)); W.add(box(1.9, 0.55, 0.25, MAT.wall, -4.5, 2.05, -10.2));
    W.add(wallSeg(-15.2, 0, 20.6, false));
    W.add(wallSeg(15.2, -5, 10.4, false, 1.05, MAT.wallLow)); W.add(wallSeg(15.2, 1.6, 2.8, false, 1.05, MAT.wallLow)); W.add(wallSeg(15.2, 7.0, 6.4, false, 1.05, MAT.wallLow));
    // Dinding selatan sisi barat digeser ke z=12.3 — RUANG GAME DIPERBESAR (±2 m lebih dalam, x -15..3.6)
    W.add(wallSeg(-9.6, 12.3, 11.2, true, 1.05, MAT.wallLow)); W.add(wallSeg(2.05, 12.3, 3.1, true, 1.05, MAT.wallLow));
    W.add(wallSeg(-15.2, 11.35, 2.1, false, 1.05, MAT.wallLow)); W.add(wallSeg(3.55, 11.35, 2.1, false, 1.05, MAT.wallLow));
    W.add(wallSeg(9.4, 10.2, 11.4, true, 1.05, MAT.wallLow));
    // Partisi ruang kerja <-> sisi timur (x=3.5): kaca ruang rapat + solid ke lounge, ada pintu
    W.add(wallSeg(3.5, -8.2, 3.6, false, 2.2, MAT.glass)); W.add(wallSeg(3.5, -3.4, 2.8, false, 2.2, MAT.glass));
    W.add(wallSeg(3.5, -0.6, 2.8, false, 2.0)); W.add(wallSeg(3.5, 3.1, 1.8, false, 2.0));
    // Partisi ruang rapat (kaca) <-> lounge (z=-1.75)
    W.add(wallSeg(7.7, -1.75, 7.4, true, 2.2, MAT.glass)); W.add(wallSeg(13.9, -1.75, 2.2, true, 2.2, MAT.glass));
    // Dinding koridor z=4.5 (pintu ruang kerja x=-6, pintu lounge x=9)
    W.add(wallSeg(-11.2, 4.5, 7.6, true, 2.0)); W.add(wallSeg(-1.4, 4.5, 8.8, true, 2.0)); W.add(wallSeg(6.4, 4.5, 4.8, true, 2.0)); W.add(wallSeg(12.4, 4.5, 5.2, true, 2.0));
    // Dinding koridor z=6.5 (pintu game room x=-6, pintu pantry x=9)
    W.add(wallSeg(-11.2, 6.5, 7.6, true, 2.0)); W.add(wallSeg(-1.4, 6.5, 8.8, true, 2.0)); W.add(wallSeg(6.4, 6.5, 4.8, true, 2.0)); W.add(wallSeg(12.4, 6.5, 5.2, true, 2.0));
    // Partisi RUANG PS khusus — ruangan sendiri berdinding penuh di sisi timur game room (bukan lagi pojok):
    // dinding barat x=-0.6 dengan celah pintu z 8.6..10.2 (node psdoor) + kusen atasnya, dinding timur x=3.55 penuh
    W.add(wallSeg(-0.6, 7.55, 2.1, false, 2.0)); W.add(wallSeg(-0.6, 11.25, 2.1, false, 2.0));
    W.add(box(0.25, 0.35, 1.7, MAT.wall, -0.6, 2.15, 9.4));
    W.add(wallSeg(3.55, 8.4, 3.8, false, 2.0));
    // Rangka kaca ruang rapat
    for (const z of [-10, -1.75]) W.add(box(11.6, 0.18, 0.3, MAT.frame, 9.4, 2.28, z));
    W.add(box(0.3, 0.18, 8.4, MAT.frame, 3.5, 2.28, -5.9));
    scene.add(W);
    // Jendela di dinding utara & barat: rangka gelap + kaca bening + palang tengah
    const winFrame = new THREE.MeshStandardMaterial({ color: 0x37414c, roughness: 0.5, metalness: 0.4 });
    for (const wx of [-12, -7, -2, 2.5, 7, 12]) {
      W.add(box(2.0, 1.15, 0.12, winFrame, wx, 1.5, -10.14));
      W.add(box(1.8, 0.95, 0.14, MAT.glass, wx, 1.5, -10.14, false));
      W.add(box(0.07, 0.95, 0.15, winFrame, wx, 1.5, -10.14, false));
      W.add(box(1.8, 0.07, 0.15, winFrame, wx, 1.5, -10.14, false));
    }
    for (const wz of [-6.5, -2.5, 1.5]) {
      W.add(box(0.12, 1.15, 2.0, winFrame, -15.14, 1.5, wz));
      W.add(box(0.14, 0.95, 1.8, MAT.glass, -15.14, 1.5, wz, false));
      W.add(box(0.15, 0.95, 0.07, winFrame, -15.14, 1.5, wz, false));
    }
    // Papan nama kantor di depan gedung: "AI ENGINE MUHAMMAD SAFIQ"
    const signTex = canvasTex(1024, 168, (g) => {
      g.fillStyle = "#0c1a14"; g.fillRect(0, 0, 1024, 168);
      g.strokeStyle = "#d4af37"; g.lineWidth = 6; g.strokeRect(10, 10, 1004, 148);
      g.fillStyle = "#ffd94d"; g.font = "bold 62px 'Plus Jakarta Sans',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("AI AGENT MUHAMMAD SAFIQ", 512, 86);
    });
    const sign = new THREE.Group();
    sign.add(box(11.9, 2.1, 0.16, winFrame, 0, 0, 0));
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.9), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.28 }));
    signFace.position.z = 0.09; sign.add(signFace);
    sign.add(box(0.18, 3.4, 0.18, MAT.frame, -4.8, -2.6, 0)); sign.add(box(0.18, 3.4, 0.18, MAT.frame, 4.8, -2.6, 0));
    sign.position.set(0, 3.6, 12.6); scene.add(sign);
    const labelWork = labelSprite("💼 RUANG KERJA — 9 MEJA AGEN"); labelWork.position.set(-6, 3.6, -9); labelGroup.add(labelWork);
    const labelMeet = labelSprite("🪟 RUANG RAPAT KACA"); labelMeet.position.set(9.5, 3.6, -9.2); labelGroup.add(labelMeet);
    const labelLounge = labelSprite("🛋️ LOUNGE"); labelLounge.position.set(10, 3.4, 3.6); labelGroup.add(labelLounge);
    const labelGame = labelSprite("🎮 GAME ROOM"); labelGame.position.set(-8.5, 4.2, 9.8); labelGroup.add(labelGame);
    const labelPS = labelSprite("🎮 RUANG PS"); labelPS.position.set(1.5, 2.9, 9.4); labelGroup.add(labelPS);
    const labelPantry = labelSprite("🍜 PANTRY"); labelPantry.position.set(13.5, 4.1, 9.8); labelGroup.add(labelPantry);
    const labelGym = labelSprite("🏋️ GYM BERATAP"); labelGym.position.set(-4.5, 3.9, -15.2); labelGroup.add(labelGym);
    const labelAlley = labelSprite("🛵 GANG — BAKSO & KOPI KELILING"); labelAlley.position.set(2.5, 3.4, 14.6); labelGroup.add(labelAlley);

    /* ===== 9 meja kerja + monitor ===== */
    const screens: THREE.MeshStandardMaterial[] = [];
    const screenTexs: THREE.CanvasTexture[] = [];
    // Tekstur layar berisi baris-baris "kode" warna-warni — dianimasikan mengalir (scroll) di loop utama
    const codeTex = (seed: number): THREE.CanvasTexture => {
      const t = canvasTex(256, 160, (g) => {
        g.fillStyle = "#0b1220"; g.fillRect(0, 0, 256, 160);
        g.fillStyle = "#1e293b"; g.fillRect(0, 0, 256, 20);
        for (const [cx, cc] of [[10, "#f87171"], [26, "#fbbf24"], [42, "#34d399"]] as const) { g.fillStyle = cc; g.beginPath(); g.arc(cx, 10, 4, 0, Math.PI * 2); g.fill(); }
        const cols = ["#7dd3fc", "#a5b4fc", "#f0abfc", "#86efac", "#fcd34d", "#e2e8f0"];
        let rnd = seed * 7919 + 13;
        const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
        for (let r = 0; r < 9; r++) { const y = 32 + r * 14; let x = 10 + rand() * 26; const segs = 2 + Math.floor(rand() * 3); for (let s2 = 0; s2 < segs; s2++) { const w = 22 + rand() * 52; g.fillStyle = cols[Math.floor(rand() * cols.length)]!; g.beginPath(); g.roundRect(x, y, w, 6, 3); g.fill(); x += w + 8; if (x > 215) break; } }
      });
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; return t;
    };
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x9c6b46, roughness: 0.7 });
    const leafDeskMat = new THREE.MeshStandardMaterial({ color: 0x3e8e4f, roughness: 1 });
    const kbMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    for (let i = 0; i < 9; i++) {
      const [dx, dz] = [DESK_X[i % 3]!, DESK_Z[Math.floor(i / 3)]!];
      const g = new THREE.Group();
      g.add(box(2.5, 0.09, 1.0, deskMat, 0, 0.74, 0));
      g.add(box(0.09, 0.74, 0.9, MAT.darkWood, -1.15, 0.37, 0)); g.add(box(0.09, 0.74, 0.9, MAT.darkWood, 1.15, 0.37, 0));
      const ctex = codeTex(i + 1); screenTexs.push(ctex);
      const scrMat = new THREE.MeshStandardMaterial({ color: 0x1a2433, emissive: 0xffffff, emissiveMap: ctex, map: ctex, emissiveIntensity: 0.05, roughness: 0.3 });
      const mon = box(1.1, 0.66, 0.05, new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.35, metalness: 0.3 }), 0, 1.16, -0.3);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.56), scrMat); scr.position.set(0, 1.16, -0.27); g.add(mon); g.add(scr); screens.push(scrMat);
      g.add(box(0.09, 0.34, 0.09, MAT.frame, 0, 0.95, -0.3)); // leher monitor
      g.add(box(0.44, 0.04, 0.3, MAT.frame, 0, 0.79, -0.3)); // kaki monitor
      const kb = box(0.72, 0.035, 0.26, kbMat, 0, 0.8, 0.16); kb.rotation.x = 0.06; g.add(kb); // keyboard
      g.add(box(0.11, 0.035, 0.17, kbMat, 0.52, 0.8, 0.16)); // mouse
      g.add(box(0.34, 0.62, 0.7, new THREE.MeshStandardMaterial({ color: 0x151a20, roughness: 0.45, metalness: 0.35 }), 0.92, 0.33, -0.05)); // tower PC di bawah meja
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.028, 10), new THREE.MeshBasicMaterial({ color: 0x34d399 })); dot.position.set(0.92, 0.52, 0.31); g.add(dot); // lampu power
      // Tanaman kecil di sudut tiap meja — seperti deretan meja di video referensi
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0xb4552d, roughness: 0.8 })); pot.position.set(-0.98, 0.83, -0.28); pot.castShadow = true; g.add(pot);
      const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), leafDeskMat); leaf1.position.set(-0.98, 0.95, -0.28); leaf1.castShadow = true; g.add(leaf1);
      const leaf2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), leafDeskMat); leaf2.position.set(-0.9, 0.9, -0.22); g.add(leaf2);
      g.add(box(0.55, 0.42, 0.55, new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8 }), 0, 0.38, 1.05));
      g.add(box(0.55, 0.6, 0.09, new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8 }), 0, 0.95, 1.3));
      g.position.set(dx, 0.16, dz); scene.add(g);
    }

    /* ===== Ruang rapat: meja panjang, TV, whiteboard ===== */
    const meet = new THREE.Group();
    meet.add(box(4.6, 0.1, 1.7, MAT.darkWood, 0, 0.78, 0)); meet.add(box(0.12, 0.78, 1.4, MAT.frame, -2, 0.39, 0)); meet.add(box(0.12, 0.78, 1.4, MAT.frame, 2, 0.39, 0));
    for (const sx of [-1.5, 0, 1.5]) for (const sz of [-1.35, 1.35]) meet.add(box(0.55, 0.5, 0.55, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }), sx, 0.42, sz));
    const tvMat = new THREE.MeshStandardMaterial({ color: 0x0b1c26, emissive: 0x155e75, emissiveIntensity: 0.7, roughness: 0.25 });
    const tv = box(3.2, 1.8, 0.08, tvMat, 0, 1.7, 0); meet.add(tv); tv.position.set(0, 1.7, -3.85);
    const boardTex = canvasTex(512, 320, (g) => { g.fillStyle = "#fdfdf8"; g.fillRect(0, 0, 512, 320); g.strokeStyle = "#2563eb"; g.lineWidth = 5; g.beginPath(); g.moveTo(40, 240); g.bezierCurveTo(150, 120, 260, 260, 380, 110); g.stroke(); g.strokeStyle = "#dc2626"; g.beginPath(); g.arc(400, 90, 42, 0, Math.PI * 2); g.stroke(); g.fillStyle = "#334155"; g.font = "bold 30px sans-serif"; g.fillText("STRATEGI VIDEO", 36, 52); g.font = "24px sans-serif"; g.fillText("hook → scene → VO → upload", 36, 292); });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.35 }));
    board.position.set(5.55, 1.6, 0); board.rotation.y = -Math.PI / 2; meet.add(board);
    meet.position.set(9.4, 0.16, -5.9); scene.add(meet);

    /* ===== Lounge: sofa, TV, karpet ===== */
    const lounge = new THREE.Group();
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.9 });
    lounge.add(box(1.1, 0.55, 3.2, sofaMat, 0, 0.45, 0)); lounge.add(box(0.35, 1.05, 3.2, sofaMat, 0.42, 0.7, 0));
    lounge.add(box(1.0, 0.18, 0.9, sofaMat, -0.05, 0.78, -1.05)); lounge.add(box(1.0, 0.18, 0.9, sofaMat, -0.05, 0.78, 1.05));
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2), new THREE.MeshStandardMaterial({ color: 0xc2703d, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-2.6, 0.02, 0); lounge.add(rug);
    const tvLoungeMat = new THREE.MeshStandardMaterial({ color: 0x10151a, emissive: 0x7c2d12, emissiveIntensity: 0.55, roughness: 0.3 });
    lounge.add(box(0.12, 1.15, 2.2, tvLoungeMat, -5.4, 1.25, 0));
    lounge.position.set(13.9, 0.16, 2.0); scene.add(lounge);

    /* ===== Game room: ping-pong, arcade, beanbag ===== */
    const game = new THREE.Group();
    const ppMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 });
    game.add(box(2.9, 0.08, 1.6, ppMat, -2, 0.78, 0)); game.add(box(0.08, 0.78, 1.4, MAT.frame, -3.2, 0.39, 0)); game.add(box(0.08, 0.78, 1.4, MAT.frame, -0.8, 0.39, 0));
    game.add(box(0.04, 0.16, 1.6, MAT.white, -2, 0.9, 0));
    const arcMat = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0xdb2777, emissiveIntensity: 0.8, roughness: 0.3 });
    game.add(box(0.95, 1.9, 0.85, new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.5 }), -4.2, 0.95, 0.4));
    const arcScr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), arcMat); arcScr.position.set(-4.2, 1.35, 0.84); game.add(arcScr);
    const beanMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 1 });
    const bean = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), beanMat); bean.scale.set(1, 0.55, 1); bean.position.set(-7, 0.32, 1.3); bean.castShadow = true; game.add(bean);
    const bean2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 1 })); bean2.scale.set(1, 0.55, 1); bean2.position.set(-6.1, 0.3, 0.5); bean2.castShadow = true; game.add(bean2);
    // Isi area baru ruang game yang diperbesar: meja foosball + sofa panjang buat nonton yang main PS
    game.add(box(1.7, 0.75, 1.0, new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.6 }), -0.5, 0.55, 1.8));
    game.add(box(0.06, 0.06, 1.1, MAT.frame, -1.1, 0.98, 1.8)); game.add(box(0.06, 0.06, 1.1, MAT.frame, 0.1, 0.98, 1.8));
    game.add(box(2.6, 0.55, 0.95, new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.9 }), -3.5, 0.42, 2.5));
    game.add(box(2.6, 0.75, 0.25, new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.9 }), -3.5, 0.85, 2.9));
    game.position.set(-1.5, 0.16, 9.3); scene.add(game);

    /* ===== RUANG PS — ruangan KHUSUS berdinding sendiri di sisi timur game room (bukan lagi sekadar pojok):
       karpet gelap, TV besar di dinding utara + strip LED, meja konsol & konsol berlampu,
       TIGA kursi gaming berjajar (satu agen satu kursi), sofa penonton di selatan, poster di dinding pintu.
       Semua agen main bergantian di sini lewat pintu psdoor. ===== */
    const psroom = new THREE.Group();
    const psFloor = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 5.6), new THREE.MeshStandardMaterial({ color: 0x2e2a4a, roughness: 1 }));
    psFloor.rotation.x = -Math.PI / 2; psFloor.position.set(1.47, 0.02, 9.4); psFloor.receiveShadow = true; psroom.add(psFloor);
    psroom.add(box(2.7, 1.5, 0.09, new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.35, metalness: 0.3 }), 1.47, 1.5, 6.68));
    // Layar PS menampilkan GAME beneran ala GTA (dunia terbuka), BUKAN ungu polos lagi: langit senja di atas
    // kota ala Los Santos, gedung + pohon palem, jalanan dengan mobil sport yang lagi dikendarai pemain,
    // plus HUD khasnya — minimap persegi panjang kiri bawah + 2 bar (biru & emas), bintang wanted kanan
    // atas (3 dari 5 terisi), dan uang hijau di bawah bintang.
    const psGameTex = canvasTex(512, 288, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 190);
      sky.addColorStop(0, "#2f6db4"); sky.addColorStop(0.55, "#7db3e8"); sky.addColorStop(1, "#f6c177");
      g.fillStyle = sky; g.fillRect(0, 0, 512, 190);
      g.fillStyle = "#fff3b0"; g.beginPath(); g.arc(408, 52, 22, 0, Math.PI * 2); g.fill();
      const towers: [number, number, number][] = [[8, 92, 44], [58, 66, 52], [118, 104, 38], [162, 54, 58], [228, 84, 42], [276, 70, 48], [330, 98, 36], [372, 60, 54], [432, 88, 40], [478, 74, 30]];
      for (const [tx, th, tw] of towers) { g.fillStyle = "#33465e"; g.fillRect(tx, 190 - th, tw, th); g.fillStyle = "#ffd98a"; for (let wy = 190 - th + 8; wy < 182; wy += 11) for (let wx = tx + 5; wx < tx + tw - 6; wx += 9) if ((wx * 7 + wy * 13) % 3 !== 0) g.fillRect(wx, wy, 4, 5); }
      for (const px of [36, 148, 262, 470]) { g.strokeStyle = "#3d2f23"; g.lineWidth = 5; g.beginPath(); g.moveTo(px, 190); g.quadraticCurveTo(px + 6, 150, px + 12, 128); g.stroke(); g.strokeStyle = "#2e7d3e"; g.lineWidth = 4; for (let f = 0; f < 6; f++) { const a = Math.PI * (0.08 + f * 0.17); g.beginPath(); g.moveTo(px + 12, 128); g.quadraticCurveTo(px + 12 + Math.cos(a) * 20, 128 - Math.sin(a) * 16 - 4, px + 12 + Math.cos(a) * 30, 128 - Math.sin(a) * 10 + 8); g.stroke(); } }
      g.fillStyle = "#3a3f45"; g.fillRect(0, 190, 512, 98);
      g.fillStyle = "#565d64"; g.fillRect(0, 190, 512, 10);
      g.strokeStyle = "#f5f0dc"; g.lineWidth = 4; g.setLineDash([22, 18]); g.beginPath(); g.moveTo(0, 244); g.lineTo(512, 244); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#c22525"; g.beginPath(); g.roundRect(196, 208, 128, 30, 10); g.fill();
      g.fillStyle = "#8f1a1a"; g.beginPath(); g.roundRect(226, 190, 66, 24, 9); g.fill();
      g.fillStyle = "#bfe6f5"; g.beginPath(); g.roundRect(236, 194, 46, 15, 5); g.fill();
      g.fillStyle = "#14181c"; for (const wx of [222, 292]) { g.beginPath(); g.arc(wx, 240, 13, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#cfd6dd"; for (const wx of [222, 292]) { g.beginPath(); g.arc(wx, 240, 5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "rgba(16,20,24,0.88)"; g.fillRect(14, 190, 112, 78);
      g.strokeStyle = "#0a0c0e"; g.lineWidth = 3; g.strokeRect(14, 190, 112, 78);
      g.strokeStyle = "#6b7280"; g.lineWidth = 5; g.beginPath(); g.moveTo(14, 222); g.lineTo(126, 222); g.moveTo(58, 190); g.lineTo(58, 268); g.moveTo(14, 250); g.lineTo(90, 250); g.lineTo(90, 268); g.stroke();
      g.fillStyle = "#4ade80"; g.beginPath(); g.arc(104, 206, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(70, 218); g.lineTo(77, 234); g.lineTo(70, 230); g.lineTo(63, 234); g.closePath(); g.fill();
      g.fillStyle = "#3b82f6"; g.fillRect(14, 272, 112, 5);
      g.fillStyle = "#eab308"; g.fillRect(14, 279, 112, 5);
      const star = (cx: number, cy: number, r: number, fill: string) => { g.fillStyle = fill; g.beginPath(); for (let s2 = 0; s2 < 10; s2++) { const ang = -Math.PI / 2 + s2 * Math.PI / 5; const rr = s2 % 2 === 0 ? r : r * 0.45; const X = cx + Math.cos(ang) * rr, Y = cy + Math.sin(ang) * rr; if (s2 === 0) g.moveTo(X, Y); else g.lineTo(X, Y); } g.closePath(); g.fill(); };
      for (let s2 = 0; s2 < 5; s2++) star(404 + s2 * 22, 26, 9, s2 < 3 ? "#ffd94d" : "rgba(255,255,255,0.45)");
      g.fillStyle = "#7ee787"; g.font = "bold 25px 'Courier New',monospace"; g.textAlign = "right"; g.fillText("$00024873", 498, 66);
      g.textAlign = "left";
    });
    const psTvMat = new THREE.MeshStandardMaterial({ color: 0x0b1c26, map: psGameTex, emissive: 0xffffff, emissiveMap: psGameTex, emissiveIntensity: 0.85, roughness: 0.25 });
    const psScr = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.3), psTvMat); psScr.position.set(1.47, 1.5, 6.74); psroom.add(psScr);
    psroom.add(box(3.9, 0.07, 0.07, new THREE.MeshStandardMaterial({ color: 0x0e2a38, emissive: 0x22d3ee, emissiveIntensity: 1.4, roughness: 0.4 }), 1.47, 2.3, 6.7));
    psroom.add(box(1.8, 0.42, 0.45, MAT.darkWood, 1.47, 0.37, 6.95));
    psroom.add(box(0.65, 0.16, 0.3, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 }), 1.47, 0.66, 6.95));
    const psDot = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), new THREE.MeshBasicMaterial({ color: 0x60a5fa })); psDot.position.set(1.47, 0.66, 7.11); psroom.add(psDot);
    const chairCols = [0x991b1b, 0x1e3a8a, 0x581c87];
    [0.3, 1.5, 2.7].forEach((cx, ci) => { const cm = new THREE.MeshStandardMaterial({ color: chairCols[ci]!, roughness: 0.85 }); psroom.add(box(0.58, 0.42, 0.58, cm, cx, 0.35, 8.6)); psroom.add(box(0.58, 0.62, 0.1, cm, cx, 0.85, 8.92)); });
    psroom.add(box(2.4, 0.5, 0.9, new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 0.95 }), 1.47, 0.4, 11.35));
    psroom.add(box(2.4, 0.7, 0.22, new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 0.95 }), 1.47, 0.8, 11.85));
    const psPosterTex = canvasTex(256, 176, (g) => { g.fillStyle = "#171233"; g.fillRect(0, 0, 256, 176); g.font = "74px serif"; g.textAlign = "center"; g.fillText("🎮", 128, 84); g.fillStyle = "#a5f3fc"; g.font = "bold 34px 'Plus Jakarta Sans',sans-serif"; g.fillText("RUANG PS", 128, 140); });
    const psPoster = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.03), new THREE.MeshStandardMaterial({ map: psPosterTex, roughness: 0.6 }));
    psPoster.position.set(-0.46, 1.45, 7.5); psPoster.rotation.y = Math.PI / 2; psroom.add(psPoster);
    psroom.position.set(0, 0.16, 0); scene.add(psroom);

    /* ===== Pantry: meja counter, dispenser galon, kompor kecil ===== */
    const pantry = new THREE.Group();
    pantry.add(box(0.9, 0.95, 4.6, new THREE.MeshStandardMaterial({ color: 0xd6c7a8, roughness: 0.7 }), 0, 0.48, 0));
    pantry.add(box(1.0, 0.07, 4.7, MAT.white, 0, 0.99, 0));
    pantry.add(box(0.5, 0.35, 0.7, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }), 0, 1.2, -1.4));
    const dispG = new THREE.Group();
    dispG.add(box(0.55, 1.05, 0.55, MAT.white, 0, 0.53, 0));
    const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.52, 18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, transparent: true, opacity: 0.75 }));
    galon.position.y = 1.32; galon.castShadow = true; dispG.add(galon);
    dispG.position.set(-7.6, 0, 0.9); pantry.add(dispG);
    pantry.position.set(13.9, 0.16, 8.6); scene.add(pantry);

    /* ===== Gym OUTDOOR di halaman BELAKANG kantor (dipindah dari band selatan yang sesak — biar ruangan
       tersebar: sebagian ke belakang, sebagian ke alun-alun, sebagian ke barat, tidak menumpuk di satu tempat) ===== */
    const gym = new THREE.Group();
    const gymFloor = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 5.6), new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 1 })); gymFloor.rotation.x = -Math.PI / 2; gymFloor.position.set(0.5, -0.14, 0); gymFloor.receiveShadow = true; gym.add(gymFloor);
    const tread = (x: number): THREE.Group => { const tg = new THREE.Group(); tg.add(box(0.85, 0.16, 2.0, new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }), 0, 0.12, 0)); tg.add(box(0.07, 1.05, 0.07, MAT.frame, -0.32, 0.6, -0.95)); tg.add(box(0.07, 1.05, 0.07, MAT.frame, 0.32, 0.6, -0.95)); tg.add(box(0.85, 0.5, 0.06, new THREE.MeshStandardMaterial({ color: 0x0e2a38, emissive: 0x0b3b4d, emissiveIntensity: 0.6, roughness: 0.3 }), 0, 1.2, -0.95)); tg.position.set(x, 0, 0); return tg; };
    gym.add(tread(-2.2)); gym.add(tread(-0.6));
    gym.add(box(1.6, 0.35, 0.5, new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 }), 1.6, 0.35, -1.2));
    gym.add(box(1.5, 0.9, 0.4, MAT.frame, 3.1, 0.45, -1.5));
    for (let di = 0; di < 4; di++) { const db = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.5 })); db.position.set(2.55 + di * 0.36, 0.98, -1.5); db.castShadow = true; gym.add(db); }
    const gymMat = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.9), new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 1 })); gymMat.rotation.x = -Math.PI / 2; gymMat.position.set(1.9, 0.02, 1.15); gym.add(gymMat);
    // ATAP PERGOLA di atas gym — gym-nya memang di halaman belakang, tapi sekarang beratap:
    // 4 tiang sudut + rangka balok + atap panel gelap sedikit miring, alat-alat di bawahnya terlindung.
    const pergolaMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6, metalness: 0.3 });
    for (const [px2, pz2] of [[-3.9, -2.5], [4.9, -2.5], [-3.9, 2.5], [4.9, 2.5]] as const) gym.add(box(0.18, 2.9, 0.18, pergolaMat, px2, 1.45, pz2));
    gym.add(box(10.6, 0.16, 0.24, pergolaMat, 0.5, 2.92, -2.5)); gym.add(box(10.6, 0.16, 0.24, pergolaMat, 0.5, 2.92, 2.5));
    gym.add(box(0.24, 0.16, 5.2, pergolaMat, -3.9, 2.92, 0)); gym.add(box(0.24, 0.16, 5.2, pergolaMat, 4.9, 2.92, 0));
    const gymRoof = box(11.2, 0.12, 6.6, new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 }), 0.5, 3.12, 0); gymRoof.rotation.z = 0.035; gym.add(gymRoof);
    for (const bx2 of [-2.2, 0.5, 3.2]) gym.add(box(0.14, 0.1, 6.0, pergolaMat, bx2, 3.0, 0));
    gym.position.set(-6.5, 0.16, -15.2); scene.add(gym);

    /* ===== Sayap timur baru: PERPUSTAKAAN + RUANG ISTIRAHAT — kantor makin luas ===== */
    const wing = new THREE.Group();
    wing.add(box(8.6, 0.22, 12.6, new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 1 }), 19.4, 0.05, 4));
    const floorW = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 12.2), new THREE.MeshStandardMaterial({ color: 0xcbb59a, roughness: 0.9 })); floorW.rotation.x = -Math.PI / 2; floorW.position.set(19.4, 0.17, 4); floorW.receiveShadow = true; wing.add(floorW);
    wing.add(wallSeg(23.5, 4, 12.6, false, 1.05, MAT.wallLow));
    wing.add(wallSeg(19.4, -2.3, 8.4, true, 1.05, MAT.wallLow));
    wing.add(wallSeg(18.45, 10.2, 6.5, true, 1.05, MAT.wallLow)); // celah pintu selatan x 21.7..23.6 menuju alun-alun & teras kopi
    wing.add(wallSeg(17.0, 3.75, 3.4, true, 1.6)); wing.add(wallSeg(21.6, 3.75, 3.8, true, 1.6));
    for (const sz of [-1.2, 0.6, 2.4]) {
      wing.add(box(0.45, 2.0, 1.5, MAT.darkWood, 23.1, 1.0, sz));
      for (let r = 0; r < 3; r++) for (let bk = 0; bk < 5; bk++) wing.add(box(0.3, 0.32, 0.16, new THREE.MeshStandardMaterial({ color: [0xb91c1c, 0x1d4ed8, 0x15803d, 0xd97706, 0x7c3aed][(bk + r) % 5]!, roughness: 0.8 }), 23.05, 0.45 + r * 0.55, sz - 0.55 + bk * 0.27));
    }
    wing.add(box(2.6, 0.09, 1.2, MAT.darkWood, 19.4, 0.74, 0.8));
    for (const [cx, cz] of [[18.2, 0.1], [20.6, 0.1], [18.2, 1.5], [20.6, 1.5]] as const) wing.add(box(0.5, 0.5, 0.5, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }), cx, 0.4, cz));
    wing.add(box(1.1, 0.4, 2.6, new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.95 }), 22.6, 0.35, 7.6));
    wing.add(box(1.0, 0.18, 0.7, MAT.white, 22.6, 0.62, 6.6));
    const rugW = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 1 })); rugW.rotation.x = -Math.PI / 2; rugW.position.set(19.6, 0.19, 7.6); rugW.receiveShadow = true; wing.add(rugW);
    scene.add(wing);
    const labelLib = labelSprite("📚 PERPUSTAKAAN"); labelLib.position.set(19.4, 3.2, 0.6); labelGroup.add(labelLib);
    const labelRest = labelSprite("🛏️ RUANG ISTIRAHAT"); labelRest.position.set(19.4, 3.2, 8.8); labelGroup.add(labelRest);

    /* ===== Rumah tiap agen di selatan kantor — rumah BENERAN bisa dimasuki: dinding utara bercelah pintu,
       daun pintu berengsel yang membuka saat penghuninya melintas masuk/keluar, interior (kasur, meja + layar)
       yang kelihatan karena dinding selatan rendah ala rumah boneka & atap memudar selama pemiliknya di dalam ===== */
    const homeWinMats: THREE.MeshStandardMaterial[] = [];
    const homeDoors: THREE.Group[] = [];
    const homeRoofMats: THREE.MeshStandardMaterial[] = [];
    const homeScreenMats: THREE.MeshStandardMaterial[] = [];
    const HOME_WALLS = [0xfdf6e3, 0xfde8e8, 0xe3f2fd, 0xe8f5e9, 0xfff3e0, 0xf3e5f5, 0xe0f2f1, 0xfff8e1, 0xefebe9];
    for (let hi = 0; hi < agents.length; hi++) {
      const a = agents[hi]!; const hx = -28 + hi * 7;
      const home = new THREE.Group();
      const hw = new THREE.MeshStandardMaterial({ color: HOME_WALLS[hi % HOME_WALLS.length]!, roughness: 0.9 });
      home.add(box(4.4, 0.08, 3.8, MAT.darkWood, 0, 0.04, 0)); // lantai kayu rumah
      // Dinding utara dengan CELAH PINTU di tengah (lebar 0,95) + kusen di atasnya
      home.add(box(1.72, 2.4, 0.25, hw, -1.34, 1.2, -1.9)); home.add(box(1.72, 2.4, 0.25, hw, 1.34, 1.2, -1.9));
      home.add(box(0.95, 0.72, 0.25, hw, 0, 2.04, -1.9));
      home.add(box(0.25, 2.4, 3.8, hw, -2.08, 1.2, 0)); home.add(box(0.25, 2.4, 3.8, hw, 2.08, 1.2, 0)); // dinding barat & timur
      home.add(box(4.4, 1.05, 0.25, hw, 0, 0.53, 1.9)); // dinding selatan RENDAH — interior kelihatan dari kamera
      // Daun pintu berengsel di tepi kanan celah; membuka ke dalam saat penghuni melintas (dianimasikan di loop utama)
      const doorPivot = new THREE.Group(); doorPivot.position.set(0.48, 0, -1.9);
      doorPivot.add(box(0.92, 1.64, 0.07, MAT.darkWood, -0.46, 0.82, 0));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), MAT.frame); knob.position.set(-0.82, 0.85, 0.07); doorPivot.add(knob);
      home.add(doorPivot); homeDoors.push(doorPivot);
      const roofMat = new THREE.MeshStandardMaterial({ color: a.shirt, roughness: 0.8, transparent: true });
      homeRoofMats.push(roofMat);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.7, 4), roofMat);
      roof.position.y = 3.25; roof.rotation.y = Math.PI / 4; roof.castShadow = true; home.add(roof);
      const winMat = new THREE.MeshStandardMaterial({ color: 0x2b3a42, emissive: 0xffca7a, emissiveIntensity: 0.05, roughness: 0.3 });
      homeWinMats.push(winMat);
      home.add(box(0.85, 0.8, 0.06, winMat, -1.3, 1.45, -2.04)); home.add(box(0.85, 0.8, 0.06, winMat, 1.3, 1.45, -2.04));
      // Interior: karpet, kasur + bantal + selimut warna baju pemilik, meja kecil + layar yang menyala selama ia di rumah
      const rugH = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.7), new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 1 })); rugH.rotation.x = -Math.PI / 2; rugH.position.set(0, 0.09, 0.35); home.add(rugH);
      home.add(box(0.95, 0.32, 1.9, MAT.white, -1.45, 0.24, 0.55));
      home.add(box(0.8, 0.14, 0.45, MAT.white, -1.45, 0.44, -0.25));
      home.add(box(0.95, 0.1, 1.15, new THREE.MeshStandardMaterial({ color: a.shirt, roughness: 0.9 }), -1.45, 0.42, 0.95));
      home.add(box(1.25, 0.07, 0.55, MAT.darkWood, 1.35, 0.56, -1.5));
      home.add(box(0.07, 0.56, 0.5, MAT.darkWood, 0.78, 0.28, -1.5)); home.add(box(0.07, 0.56, 0.5, MAT.darkWood, 1.92, 0.28, -1.5));
      const hScrTex = codeTex(hi + 21);
      const hScrMat = new THREE.MeshStandardMaterial({ color: 0x1a2433, emissive: 0xffffff, emissiveMap: hScrTex, map: hScrTex, emissiveIntensity: 0.05, roughness: 0.3 });
      homeScreenMats.push(hScrMat);
      home.add(box(0.66, 0.44, 0.04, new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.35 }), 1.35, 0.88, -1.66));
      const hScr = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.36), hScrMat); hScr.position.set(1.35, 0.88, -1.63); home.add(hScr);
      const htag = labelSprite(`🏠 Rumah ${a.name}`); htag.scale.set(2.5, 0.55, 1); htag.position.set(0, 4.7, 0); home.add(htag); extraLabels.push(htag);
      home.position.set(hx, 0, 25); scene.add(home);
    }
    const labelHomes = labelSprite("🏠 PERUMAHAN AGEN"); labelHomes.position.set(0, 5.6, 20.5); labelGroup.add(labelHomes);

    /* ===== Bendera Merah Putih ===== */
    const flagGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.6, 10), MAT.frame); pole.position.y = 2.3; pole.castShadow = true; flagGroup.add(pole);
    const flagTex = canvasTex(256, 160, (g) => { g.fillStyle = "#e70011"; g.fillRect(0, 0, 256, 80); g.fillStyle = "#ffffff"; g.fillRect(0, 80, 256, 80); });
    const flagGeo = new THREE.PlaneGeometry(1.9, 1.15, 10, 5); flagGeo.translate(0.95, 0, 0);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 }));
    flag.position.set(0.05, 3.9, 0); flagGroup.add(flag);
    flagGroup.position.set(8.5, 0, 11.3); scene.add(flagGroup);
    const labelFlag = labelSprite("🇮🇩 MERAH PUTIH"); labelFlag.position.set(8.5, 5.4, 11.3); labelGroup.add(labelFlag);

    /* ===== Gerobak bakso & sepeda kopi keliling di gang ===== */
    const bakso = new THREE.Group();
    const cartMat = new THREE.MeshStandardMaterial({ color: 0x2e7d5b, roughness: 0.7 });
    bakso.add(box(2.0, 1.05, 0.95, cartMat, 0, 0.85, 0)); bakso.add(box(2.3, 0.07, 1.25, new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }), 0, 1.85, 0));
    for (const sx of [-0.95, 0.95]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 18), MAT.frame); w.rotation.x = Math.PI / 2; w.position.set(sx, 0.34, 0.5); bakso.add(w); }
    for (const sx of [-0.55, 0.1, 0.7]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 14), new THREE.MeshStandardMaterial({ color: 0xc0c6cc, metalness: 0.8, roughness: 0.3 })); pot.position.set(sx, 1.5, 0); bakso.add(pot); }
    const baksoSign = labelSprite("🍜 BAKSO", "rgba(120,53,15,0.85)"); baksoSign.scale.set(2.2, 0.48, 1); baksoSign.position.set(0, 2.5, 0); bakso.add(baksoSign);
    bakso.position.set(-11.8, 0, 13.5); scene.add(bakso);
    const kopi = new THREE.Group();
    const bikeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.4 });
    for (const sx of [-0.75, 0.75]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 10, 22), MAT.frame); w.position.set(sx, 0.34, 0); kopi.add(w); }
    kopi.add(box(1.3, 0.07, 0.07, bikeMat, 0, 0.55, 0)); kopi.add(box(0.07, 0.6, 0.07, bikeMat, 0.55, 0.6, 0));
    kopi.add(box(0.85, 0.7, 0.6, new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }), -0.15, 0.95, 0));
    const kopiSign = labelSprite("☕ KOPI KELILING", "rgba(69,26,3,0.85)"); kopiSign.scale.set(2.6, 0.55, 1); kopiSign.position.set(0, 1.9, 0); kopi.add(kopiSign);
    kopi.position.set(5.6, 0, 13.6); scene.add(kopi);
    // Ruang kopi area outdoor: dek kayu, meja + payung, bangku, asbak di meja (boleh sambil ngerokok), asap tipis melayang
    const terrace = new THREE.Group();
    const deckT = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.6), new THREE.MeshStandardMaterial({ color: 0xa9743f, roughness: 0.95 })); deckT.rotation.x = -Math.PI / 2; deckT.position.y = 0.03; deckT.receiveShadow = true; terrace.add(deckT);
    for (const [tx2, tz2] of [[-1.4, -0.3], [1.4, 0.3]] as const) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), MAT.frame); pole.position.set(tx2, 1.1, tz2); terrace.add(pole);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 })); umb.position.set(tx2, 2.3, tz2); umb.castShadow = true; terrace.add(umb);
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), MAT.white); tbl.position.set(tx2, 0.72, tz2); tbl.castShadow = true; terrace.add(tbl);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), MAT.frame); leg.position.set(tx2, 0.36, tz2); terrace.add(leg);
      const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.7, roughness: 0.3 })); ash.position.set(tx2 + 0.2, 0.78, tz2 + 0.1); terrace.add(ash);
      for (const a of [0.8, 2.4, 4.2]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.45, 10), MAT.darkWood); st.position.set(tx2 + Math.cos(a) * 0.95, 0.22, tz2 + Math.sin(a) * 0.95); st.castShadow = true; terrace.add(st); }
    }
    terrace.position.set(26, 0, 9.5); scene.add(terrace);
    const labelTeras = labelSprite("☕ TERAS KOPI"); labelTeras.position.set(26, 3.6, 9.5); labelGroup.add(labelTeras);
    /* ===== RESTO — bangunan khusus BERDIRI SENDIRI di sisi selatan alun-alun timur (bukan di dalam gedung):
       berdinding + beratap, pintu lebar menghadap air mancur, papan nama RESTO di atas atap (dua sisi) +
       label 3D besar, meja-kursi makan & counter di dalam. Agen bisa duduk makan di sini (node "resto"). ===== */
    const restoG = new THREE.Group();
    const restoWall = new THREE.MeshStandardMaterial({ color: 0xf3e3c2, roughness: 0.9 });
    const restoTrim = new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.8 });
    restoG.add(box(9.0, 0.18, 6.8, new THREE.MeshStandardMaterial({ color: 0x9a8f7d, roughness: 1 }), 0, 0.09, 0));
    const restoFloor = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 6.4), new THREE.MeshStandardMaterial({ color: 0xd9b98c, roughness: 0.9 })); restoFloor.rotation.x = -Math.PI / 2; restoFloor.position.y = 0.19; restoFloor.receiveShadow = true; restoG.add(restoFloor);
    // Dinding utara (z=-3.2) dengan BUKAAN PINTU LEBAR di tengah menghadap alun-alun & air mancur
    restoG.add(box(2.3, 2.4, 0.25, restoWall, -3.15, 1.2, -3.2)); restoG.add(box(2.3, 2.4, 0.25, restoWall, 3.15, 1.2, -3.2));
    restoG.add(box(4.1, 0.55, 0.25, restoWall, 0, 2.13, -3.2));
    restoG.add(box(0.85, 0.8, 0.06, MAT.glass, -3.15, 1.5, -3.34, false)); restoG.add(box(0.85, 0.8, 0.06, MAT.glass, 3.15, 1.5, -3.34, false));
    restoG.add(box(0.25, 2.4, 6.4, restoWall, -4.3, 1.2, 0)); restoG.add(box(0.25, 2.4, 6.4, restoWall, 4.3, 1.2, 0));
    restoG.add(box(8.6, 1.05, 0.25, restoWall, 0, 0.53, 3.2)); // dinding selatan rendah ala rumah boneka — interior kelihatan
    // Atap resto: pelat lebar ber-overhang + lis trim + pelat atas lebih kecil
    restoG.add(box(10.0, 0.16, 7.8, new THREE.MeshStandardMaterial({ color: 0x9c3d2e, roughness: 0.8 }), 0, 2.62, 0));
    restoG.add(box(10.1, 0.1, 7.9, restoTrim, 0, 2.5, 0));
    restoG.add(box(6.4, 0.14, 4.6, new THREE.MeshStandardMaterial({ color: 0x84352a, roughness: 0.8 }), 0, 2.77, 0));
    // Papan nama RESTO di atas atap, dua sisi (menghadap alun-alun & menghadap kamera selatan)
    const restoSignTex = canvasTex(1024, 200, (g) => { g.fillStyle = "#14532d"; g.fillRect(0, 0, 1024, 200); g.strokeStyle = "#fbbf24"; g.lineWidth = 7; g.strokeRect(12, 12, 1000, 176); g.font = "118px serif"; g.textAlign = "center"; g.fillText("🍽️", 150, 148); g.fillStyle = "#fef3c7"; g.font = "bold 104px 'Plus Jakarta Sans',sans-serif"; g.fillText("RESTO", 560, 140); });
    const restoSign = new THREE.Group();
    restoSign.add(box(6.4, 1.3, 0.14, MAT.frame, 0, 0, 0));
    for (const rz of [0.08, -0.08]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.2), new THREE.MeshStandardMaterial({ map: restoSignTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: restoSignTex, emissiveIntensity: 0.3 })); f.position.z = rz; if (rz < 0) f.rotation.y = Math.PI; restoSign.add(f); }
    restoSign.add(box(0.14, 1.1, 0.14, MAT.frame, -2.2, -1.15, 0)); restoSign.add(box(0.14, 1.1, 0.14, MAT.frame, 2.2, -1.15, 0));
    restoSign.position.set(0, 3.6, 0); restoG.add(restoSign);
    // Interior: counter kasir di selatan + papan menu, 3 meja makan bundar + kursi, lampu gantung di atas meja
    restoG.add(box(3.6, 0.95, 0.8, MAT.darkWood, -1.6, 0.48, 2.35));
    restoG.add(box(3.7, 0.07, 0.9, MAT.white, -1.6, 0.99, 2.35));
    const menuTex = canvasTex(256, 176, (g) => { g.fillStyle = "#1c1917"; g.fillRect(0, 0, 256, 176); g.fillStyle = "#fbbf24"; g.font = "bold 30px 'Plus Jakarta Sans',sans-serif"; g.textAlign = "center"; g.fillText("MENU", 128, 42); g.fillStyle = "#fef3c7"; g.font = "23px 'Plus Jakarta Sans',sans-serif"; g.fillText("Nasi Goreng  15rb", 128, 82); g.fillText("Mie Ayam     12rb", 128, 114); g.fillText("Es Teh        5rb", 128, 146); });
    const menuBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.17), new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.5 })); menuBoard.position.set(-4.14, 1.6, 0.6); menuBoard.rotation.y = Math.PI / 2; restoG.add(menuBoard);
    const tableMat = new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.5 });
    const chairMatR = new THREE.MeshStandardMaterial({ color: 0x9c3d2e, roughness: 0.85 });
    for (const [tx3, tz3] of [[0, -1.05], [-2.6, 0.9], [2.6, 1.0]] as const) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 18), tableMat); top.position.set(tx3, 0.74, tz3); top.castShadow = true; restoG.add(top);
      const legT = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), MAT.frame); legT.position.set(tx3, 0.37, tz3); restoG.add(legT);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14), MAT.white); plate.position.set(tx3 + 0.15, 0.79, tz3 + 0.1); restoG.add(plate);
      const cupR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 })); cupR.position.set(tx3 - 0.2, 0.82, tz3 - 0.12); restoG.add(cupR);
      for (const a of [0.4, 2.2, 3.9, 5.6]) restoG.add(box(0.42, 0.45, 0.42, chairMatR, tx3 + Math.cos(a) * 0.95, 0.32, tz3 + Math.sin(a) * 0.95));
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 6), MAT.frame); cord.position.set(tx3, 2.2, tz3); restoG.add(cord);
      const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: 0x77663a, emissive: 0xffca7a, emissiveIntensity: 1.6, roughness: 0.4 })); lampR.position.set(tx3, 1.78, tz3); restoG.add(lampR);
    }
    restoG.position.set(29.5, 0, 20.2); scene.add(restoG);
    const labelResto = labelSprite("🍽️ RESTO"); labelResto.scale.set(4.8, 1.05, 1); labelResto.position.set(29.5, 5.1, 20.2); labelGroup.add(labelResto);
    const smokeTex = canvasTex(96, 96, (g) => { const gr = g.createRadialGradient(48, 48, 4, 48, 48, 44); gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 96, 96); });
    const smokes: THREE.Sprite[] = [];
    for (let si = 0; si < 4; si++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.3, depthWrite: false })); sp.scale.set(0.5, 0.5, 1); sp.position.set(24.8, 1.3, 8.8); sp.userData.seed = si * 0.27; scene.add(sp); smokes.push(sp); }

    /* ===== Penjual beneran di gang: penjual bakso di gerobaknya & penjual kopi di sepedanya ===== */
    interface Vendor { grp: THREE.Group; body: THREE.Group; armL: THREE.Group; armR: THREE.Group; seed: number; name: string; lines: string[] }
    const makeVendor = (label: string, shirt: number, pants: number, emoji: string): Omit<Vendor, "name" | "lines"> => {
      const grp = new THREE.Group(); const body = new THREE.Group(); grp.add(body);
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c79b, roughness: 0.65 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.85 });
      body.add(box(0.56, 0.62, 0.3, shirtMat, 0, 0.99, 0));
      body.add(box(0.44, 0.44, 0.42, skinMat, 0, 1.53, 0));
      const limb = (mat: THREE.Material, w: number, len: number, d: number): THREE.Group => { const g = new THREE.Group(); g.add(box(w, len, d, mat, 0, -len / 2 + 0.05, 0)); return g; };
      const armL = limb(shirtMat, 0.17, 0.6, 0.2); armL.position.set(-0.37, 1.27, 0); body.add(armL);
      const armR = limb(shirtMat, 0.17, 0.6, 0.2); armR.position.set(0.37, 1.27, 0); body.add(armR);
      const legL = limb(pantsMat, 0.21, 0.66, 0.24); legL.position.set(-0.14, 0.69, 0); body.add(legL);
      const legR = limb(pantsMat, 0.21, 0.66, 0.24); legR.position.set(0.14, 0.69, 0); body.add(legR);
      const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTex(emoji), transparent: true, depthWrite: false })); face.scale.set(0.8, 0.8, 1); face.position.y = 1.55; body.add(face);
      const tag = labelSprite(label); tag.scale.set(3.0, 0.65, 1); tag.position.y = 2.2; grp.add(tag);
      grp.scale.setScalar(1.08);
      return { grp, body, armL, armR, seed: Math.random() * 10 };
    };
    const vb = makeVendor("🍜 PENJUAL BAKSO", 0x2e7d5b, 0x44403c, "😄"); vb.grp.position.set(-11.8, 0, 12.6); scene.add(vb.grp);
    const vk = makeVendor("☕ PENJUAL KOPI", 0xb91c1c, 0x1e3a8a, "😊"); vk.grp.position.set(6.6, 0, 12.9); vk.grp.rotation.y = 0.5; scene.add(vk.grp);
    const vendors: Vendor[] = [
      { ...vb, name: "Penjual Bakso", lines: ["Baksoo… bakso anget! 🍜", "Monggo, baksonya ready!", "Satu porsi sepuluh ribu aja", "Bakso urat, bakso telur, lengkap!"] },
      { ...vk, name: "Penjual Kopi", lines: ["Kopiii… kopi keliling ☕", "Kopi tubruk ada, sachet juga ada", "Monggo ngopi dulu biar melek"] },
    ];
    // Pohon-pohon halaman: batang bercabang + tajuk berlapis tiga warna hijau biar terasa nyata
    const leafMats = [0x2f7d3e, 0x3e8e4f, 0x57a773].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    const makeTree = (s: number): THREE.Group => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.22 * s, 1.5 * s, 8), MAT.darkWood); trunk.position.y = 0.75 * s; trunk.castShadow = true; tree.add(trunk);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.09 * s, 0.95 * s, 6), MAT.darkWood); branch.position.set(0.32 * s, 1.65 * s, 0); branch.rotation.z = -0.6; tree.add(branch);
      const branch2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.08 * s, 0.8 * s, 6), MAT.darkWood); branch2.position.set(-0.28 * s, 1.8 * s, 0.1 * s); branch2.rotation.z = 0.65; tree.add(branch2);
      const blobs: [number, number, number, number, number][] = [[0, 2.35, 0, 1.25, 0], [0.78, 1.95, 0.2, 0.85, 1], [-0.72, 2.05, -0.15, 0.9, 2], [0.12, 2.95, -0.3, 0.8, 1], [-0.2, 2.6, 0.55, 0.7, 0]];
      for (const [bx, by, bz, br, mi] of blobs) { const crown = new THREE.Mesh(new THREE.SphereGeometry(br * s, 14, 10), leafMats[mi]!); crown.position.set(bx * s, by * s, bz * s); crown.castShadow = true; tree.add(crown); }
      return tree;
    };
    // Pohon secukupnya saja, hanya di pinggir-pinggir tanah — tidak menutupi depan kantor
    for (const [tx, tz, ts2] of [[-17, 13, 1.2], [17.5, 12.5, 1.35], [-17.5, 17.5, 1.0], [18, 18, 1.15], [-11, 19.5, 1.25], [12, 19.8, 1.05], [-19, 6, 1.1], [19.5, 5, 1.2]] as const) { const tree = makeTree(ts2); tree.position.set(tx, 0, tz); tree.rotation.y = tx * 1.7; scene.add(tree); }

    /* ===== RUMAH MUHAMMAD SAFIQ — rumah modern PUTIH 3 LANTAI di sebelah KIRI (barat) kantor, seperti
       rumah di film-film: fasad putih bersih berpadu kaca lebar & lis gelap, tiap lantai mundur sedikit
       dengan atap datar berlis, balkon kaca di lantai 2 dan teras atap di lantai 3. GARASI menempel di
       sisi timur rumah (pintu garasi menghadap depan), TERAS kayu berkanopi di depan sisi barat rumah,
       PAGAR modern (pilar putih + bilah gelap + gerbang) mengelilingi halaman depannya, dan di driveway
       depan garasi parkir MOBIL BMW serta MOTOR sport ZX-25R hijau. Papan nama "MUHAMMAD SAFIQ"
       terpasang besar di fasad depan rumah, di atas pintu utama. ===== */
    const ownerHouse = new THREE.Group();
    const ohWhite = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.55 });
    const ohWhite2 = new THREE.MeshStandardMaterial({ color: 0xedeade, roughness: 0.6 });
    const ohTrim = new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: 0.45, metalness: 0.35 });
    const ohGlass = new THREE.MeshStandardMaterial({ color: 0xa8d4e6, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.78 });
    const ohWarm = new THREE.MeshStandardMaterial({ color: 0xffe3ae, emissive: 0xffbe78, emissiveIntensity: 0.65, roughness: 0.3 });
    const ohConcrete = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.95 });
    // Kapling: pelat dasar, halaman rumput, driveway beton ke garasi & alas parkir motor
    ownerHouse.add(box(17.5, 0.14, 14.5, new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 1 }), 0, 0.03, 1.2, false));
    const ohLawn = new THREE.Mesh(new THREE.PlaneGeometry(16.9, 13.9), new THREE.MeshStandardMaterial({ color: 0x6da653, roughness: 1 }));
    ohLawn.rotation.x = -Math.PI / 2; ohLawn.position.set(0, 0.11, 1.2); ohLawn.receiveShadow = true; ownerHouse.add(ohLawn);
    ownerHouse.add(box(4.4, 0.06, 10.4, ohConcrete, 3.9, 0.13, 3.2, false));
    ownerHouse.add(box(1.7, 0.05, 2.7, ohConcrete, 0.9, 0.13, 4.3, false));
    // Badan rumah 3 lantai — tiap lantai sedikit mundur & lebih kecil, atap datar berlis gelap
    const MX = -3.0, MZ = -2.4;
    ownerHouse.add(box(8.9, 0.26, 6.9, ohConcrete, MX, 0.22, MZ, false));
    ownerHouse.add(box(8.4, 2.3, 6.4, ohWhite, MX, 1.5, MZ));
    ownerHouse.add(box(8.0, 2.3, 6.0, ohWhite2, MX - 0.2, 3.8, MZ - 0.2));
    ownerHouse.add(box(7.4, 2.3, 5.6, ohWhite, MX - 0.4, 6.1, MZ - 0.4));
    ownerHouse.add(box(8.8, 0.18, 6.8, ohTrim, MX, 2.74, MZ));
    ownerHouse.add(box(8.4, 0.18, 6.4, ohTrim, MX - 0.2, 5.04, MZ - 0.2));
    ownerHouse.add(box(7.9, 0.2, 6.0, ohTrim, MX - 0.4, 7.34, MZ - 0.4));
    // Teras atap lantai 3: parapet rendah keliling + dua pot tanaman
    ownerHouse.add(box(7.4, 0.4, 0.12, ohWhite, MX - 0.4, 7.62, 0.0)); ownerHouse.add(box(7.4, 0.4, 0.12, ohWhite, MX - 0.4, 7.62, -5.6));
    ownerHouse.add(box(0.12, 0.4, 5.6, ohWhite, MX - 4.1, 7.62, -2.8)); ownerHouse.add(box(0.12, 0.4, 5.6, ohWhite, MX + 3.3, 7.62, -2.8));
    for (const px of [-6.2, -1.2]) { ownerHouse.add(box(0.55, 0.4, 0.55, MAT.darkWood, px, 7.62, -5.1)); const bush = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), leafMats[1]!); bush.position.set(px, 7.95, -5.1); bush.castShadow = true; ownerHouse.add(bush); }
    // Jendela-jendela lebar fasad depan (selatan) + pintu utama kayu gelap
    const ohWin = (w: number, h: number, x: number, y: number, z: number, warm = false, ry = 0) => {
      const g = new THREE.Group();
      g.add(box(w + 0.16, h + 0.16, 0.07, ohTrim, 0, 0, 0));
      g.add(box(w, h, 0.09, warm ? ohWarm : ohGlass, 0, 0, 0.012, false));
      g.add(box(0.05, h, 0.1, ohTrim, 0, 0, 0.015, false));
      g.position.set(x, y, z); g.rotation.y = ry; ownerHouse.add(g);
    };
    ohWin(2.8, 1.35, MX - 2.5, 1.55, 0.82, true); ohWin(1.7, 1.35, MX + 0.9, 1.55, 0.82, false);
    ohWin(2.4, 1.4, MX + 1.8, 3.9, 0.42, true); ohWin(0.9, 1.4, MX + 3.35, 3.9, 0.42, false);
    ohWin(3.0, 1.35, MX - 1.9, 6.15, 0.02, true); ohWin(1.5, 1.35, MX + 1.9, 6.15, 0.02, false);
    ohWin(2.2, 1.3, MX - 4.22, 1.6, MZ - 0.6, false, -Math.PI / 2); ohWin(2.0, 1.3, MX - 4.22, 3.9, MZ - 0.6, true, -Math.PI / 2); ohWin(1.8, 1.25, MX - 4.12, 6.15, MZ - 0.7, false, -Math.PI / 2);
    ownerHouse.add(box(1.15, 2.05, 0.09, MAT.darkWood, MX + 3.0, 1.38, 0.84));
    ownerHouse.add(box(0.48, 1.25, 0.1, ohGlass, MX + 3.0, 1.5, 0.85, false));
    ownerHouse.add(box(1.6, 0.12, 0.8, ohConcrete, MX + 3.0, 0.17, 1.25, false));
    // Papan nama pemilik di fasad depan: "MUHAMMAD SAFIQ" emas di atas papan gelap berbingkai emas
    const ohSignTex = canvasTex(1024, 150, (g) => {
      g.fillStyle = "#101613"; g.fillRect(0, 0, 1024, 150);
      g.strokeStyle = "#d4af37"; g.lineWidth = 6; g.strokeRect(9, 9, 1006, 132);
      g.fillStyle = "#ffd94d"; g.font = "bold 66px 'Plus Jakarta Sans',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("MUHAMMAD SAFIQ", 512, 78);
    });
    ownerHouse.add(box(5.0, 0.78, 0.07, ohTrim, MX + 0.2, 2.47, 1.0));
    const ohSignFace = new THREE.Mesh(new THREE.PlaneGeometry(4.85, 0.68), new THREE.MeshStandardMaterial({ map: ohSignTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: ohSignTex, emissiveIntensity: 0.3 }));
    ohSignFace.position.set(MX + 0.2, 2.47, 1.05); ownerHouse.add(ohSignFace);
    // Balkon kaca lantai 2 di depan pintu balkon
    ownerHouse.add(box(1.0, 1.9, 0.07, ohTrim, MX - 1.7, 3.75, 0.42));
    ownerHouse.add(box(4.4, 0.14, 1.15, ohWhite2, MX - 1.7, 2.95, 0.95));
    ownerHouse.add(box(4.4, 0.6, 0.05, ohGlass, MX - 1.7, 3.32, 1.5, false));
    ownerHouse.add(box(0.05, 0.6, 1.15, ohGlass, MX - 3.9, 3.32, 0.95, false)); ownerHouse.add(box(0.05, 0.6, 1.15, ohGlass, MX + 0.5, 3.32, 0.95, false));
    ownerHouse.add(box(4.4, 0.06, 0.08, ohTrim, MX - 1.7, 3.64, 1.5, false));
    // GARASI menempel di sisi timur rumah: badan putih, atap datar, pintu garasi abu bergaris menghadap depan
    const GX = 3.9, GZ = -2.2;
    ownerHouse.add(box(4.3, 2.6, 5.8, ohWhite2, GX, 1.43, GZ));
    ownerHouse.add(box(4.7, 0.16, 6.2, ohTrim, GX, 2.82, GZ));
    ownerHouse.add(box(3.3, 1.95, 0.08, new THREE.MeshStandardMaterial({ color: 0xc9ccce, roughness: 0.35, metalness: 0.55 }), GX, 1.12, 0.72));
    for (const ly of [0.5, 0.92, 1.34, 1.76]) ownerHouse.add(box(3.3, 0.045, 0.02, ohTrim, GX, ly, 0.77, false));
    ownerHouse.add(box(3.0, 0.3, 0.09, ohGlass, GX, 1.98, 0.72, false));
    ohWin(1.6, 1.1, GX + 2.17, 1.6, GZ, false, Math.PI / 2);
    // TERAS depan sisi barat: dek kayu berkanopi bilah, sofa santai, meja & pot tanaman
    ownerHouse.add(box(6.4, 0.14, 3.0, MAT.darkWood, MX - 1.8, 0.2, 2.3, false));
    for (const [px, pz] of [[MX - 4.8, 1.0], [MX - 4.8, 3.6], [MX + 1.2, 1.0], [MX + 1.2, 3.6]] as const) ownerHouse.add(box(0.1, 2.3, 0.1, ohTrim, px, 1.3, pz));
    for (let si = 0; si < 5; si++) ownerHouse.add(box(6.6, 0.09, 0.34, ohTrim, MX - 1.8, 2.5, 1.05 + si * 0.62, false));
    ownerHouse.add(box(2.3, 0.5, 0.85, new THREE.MeshStandardMaterial({ color: 0x5b7a72, roughness: 0.95 }), MX - 3.1, 0.55, 2.9));
    ownerHouse.add(box(2.3, 0.65, 0.22, new THREE.MeshStandardMaterial({ color: 0x5b7a72, roughness: 0.95 }), MX - 3.1, 0.95, 3.28));
    const ohTable = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), MAT.white); ohTable.position.set(MX - 0.9, 0.62, 2.7); ohTable.castShadow = true; ownerHouse.add(ohTable);
    ownerHouse.add(box(0.07, 0.4, 0.07, ohTrim, MX - 0.9, 0.4, 2.7, false));
    for (const px of [-7.9, 0.6]) { ownerHouse.add(box(0.5, 0.42, 0.5, MAT.darkWood, px, 0.35, 1.15)); const bush2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), leafMats[2]!); bush2.position.set(px, 0.78, 1.15); bush2.castShadow = true; ownerHouse.add(bush2); }
    // PAGAR modern keliling halaman depan: pilar putih + bilah horizontal gelap, GERBANG di depan driveway
    for (const px of [-8.4, -5.6, -2.8, 0, 2.2, 5.6, 8.4]) ownerHouse.add(box(0.3, 1.32, 0.3, ohWhite, px, 0.72, 6.6));
    for (const [sx, ex] of [[-8.4, -5.6], [-5.6, -2.8], [-2.8, 0], [0, 2.2], [5.6, 8.4]] as const) { const len = ex - sx - 0.3; const cx = (sx + ex) / 2; for (const sy of [0.48, 0.82, 1.16]) ownerHouse.add(box(len, 0.15, 0.05, ohTrim, cx, sy, 6.6, false)); }
    for (const gx2 of [3.02, 4.78]) { for (const sy of [0.48, 0.82, 1.16]) ownerHouse.add(box(1.55, 0.15, 0.06, MAT.darkWood, gx2, sy, 6.6, false)); ownerHouse.add(box(0.07, 1.25, 0.07, ohTrim, gx2, 0.72, 6.6, false)); }
    for (const fx of [-8.4, 8.4]) { for (const pz of [3.6, 0.6]) ownerHouse.add(box(0.3, 1.32, 0.3, ohWhite, fx, 0.72, pz)); for (const cz of [5.1, 2.1]) for (const sy of [0.48, 0.82, 1.16]) ownerHouse.add(box(0.05, 0.15, 2.7, ohTrim, fx, sy, cz, false)); }
    // MOBIL BMW di driveway depan garasi — sedan biru metalik: bodi, kabin kaca, 4 roda, gril ginjal & lampu
    const bmw = new THREE.Group();
    const bmwBody = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.28, metalness: 0.65 });
    const bmwGlass = new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.15, metalness: 0.4 });
    bmw.add(box(1.78, 0.52, 4.25, bmwBody, 0, 0.52, 0));
    bmw.add(box(1.7, 0.16, 1.05, bmwBody, 0, 0.42, 1.85));
    bmw.add(box(1.58, 0.48, 2.05, bmwGlass, 0, 1.0, -0.3));
    bmw.add(box(1.5, 0.07, 1.85, bmwBody, 0, 1.27, -0.3));
    for (const [wx, wz] of [[-0.84, 1.35], [0.84, 1.35], [-0.84, -1.35], [0.84, -1.35]] as const) { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0x131313, roughness: 0.6 })); wheel.rotation.z = Math.PI / 2; wheel.position.set(wx, 0.34, wz); wheel.castShadow = true; bmw.add(wheel); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.21, 12), new THREE.MeshStandardMaterial({ color: 0xd7dde2, metalness: 0.85, roughness: 0.25 })); hub.rotation.z = Math.PI / 2; hub.position.set(wx, 0.34, wz); bmw.add(hub); }
    for (const gx3 of [-0.19, 0.19]) bmw.add(box(0.3, 0.24, 0.05, new THREE.MeshStandardMaterial({ color: 0xd7dde2, metalness: 0.8, roughness: 0.3 }), gx3, 0.6, 2.14, false));
    for (const hx2 of [-0.62, 0.62]) { bmw.add(box(0.42, 0.11, 0.05, ohWarm, hx2, 0.68, 2.14, false)); bmw.add(box(0.42, 0.1, 0.05, new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.7 }), hx2, 0.68, -2.14, false)); }
    bmw.position.set(3.9, 0.12, 3.35); ownerHouse.add(bmw);
    // MOTOR ZX-25R di sebelah mobil — sportbike hijau Kawasaki: 2 roda, fairing lancip, tangki, jok & windshield
    const zx = new THREE.Group();
    const zxGreen = new THREE.MeshStandardMaterial({ color: 0x00a651, roughness: 0.35, metalness: 0.3 });
    const zxBlack = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.5 });
    for (const wz of [0.62, -0.62]) { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 10, 22), zxBlack); wheel.position.set(0, 0.32, wz); wheel.castShadow = true; zx.add(wheel); const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xd7dde2, metalness: 0.85, roughness: 0.25 })); disc.rotation.x = Math.PI / 2; disc.position.set(0, 0.32, wz); zx.add(disc); }
    const zxFair = box(0.36, 0.46, 0.62, zxGreen, 0, 0.58, 0.5); zxFair.rotation.x = -0.28; zx.add(zxFair);
    zx.add(box(0.3, 0.1, 0.5, new THREE.MeshStandardMaterial({ color: 0x9be11c, roughness: 0.4 }), 0, 0.42, 0.42, false));
    zx.add(box(0.34, 0.3, 0.95, zxGreen, 0, 0.52, -0.15));
    zx.add(box(0.37, 0.28, 0.55, zxGreen, 0, 0.74, -0.02));
    zx.add(box(0.3, 0.13, 0.6, zxBlack, 0, 0.82, -0.52));
    const zxTail = box(0.26, 0.16, 0.4, zxGreen, 0, 0.9, -0.78); zxTail.rotation.x = 0.35; zx.add(zxTail);
    const zxShield = box(0.3, 0.36, 0.04, bmwGlass, 0, 0.98, 0.58, false); zxShield.rotation.x = -0.5; zx.add(zxShield);
    zx.add(box(0.52, 0.05, 0.05, MAT.frame, 0, 0.94, 0.32, false));
    const zxPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xd7dde2, metalness: 0.85, roughness: 0.25 })); zxPipe.rotation.x = Math.PI / 2 - 0.12; zxPipe.position.set(0.2, 0.3, -0.35); zx.add(zxPipe);
    zx.position.set(0.9, 0.12, 4.3); zx.rotation.y = 0.45; ownerHouse.add(zx);
    // Dua pohon kecil di halaman rumah biar asri
    const ohTree1 = makeTree(0.85); ohTree1.position.set(-7.5, 0.1, -5.7); ownerHouse.add(ohTree1);
    const ohTree2 = makeTree(0.7); ohTree2.position.set(7.7, 0.1, 4.6); ownerHouse.add(ohTree2);
    ownerHouse.position.set(-26, 0, -1.5); scene.add(ownerHouse);
    const labelOwner = labelSprite("🏠 RUMAH MUHAMMAD SAFIQ"); labelOwner.scale.set(5.4, 1.18, 1); labelOwner.position.set(-26, 9.2, -1.5); labelGroup.add(labelOwner);

    /* ===== Agen: manusia balok gaya Roblox (kepala, badan, tangan, kaki) + wajah emoji (sprite) ===== */
    const PANTS = [0x334155, 0x1e3a8a, 0x3f3f46, 0x713f12, 0x14532d, 0x581c87, 0x7f1d1d, 0x164e63, 0x44403c];
    interface Rt { grp: THREE.Group; body: THREE.Group; face: THREE.Sprite; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; prop: THREE.Group; node: string; path: string[]; dwell: number; mode: "sit" | "stand" | "swim" | "walk" | "work" | "game"; seed: number; workSince: number; reportPending: boolean; released: boolean; }
    const cupSteams: THREE.Sprite[] = [];
    const rts: Rt[] = agents.map((a, i) => {
      const grp = new THREE.Group(); const body = new THREE.Group(); grp.add(body);
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; grp.add(shadow);
      // Manusia balok gaya Roblox: kepala kotak, badan kotak, tangan & kaki berporos di bahu/pinggul
      const shirtMat = new THREE.MeshStandardMaterial({ color: a.shirt, roughness: 0.75 });
      const SKINS = [0xf6cf9f, 0xeec39b, 0xe3ac7c, 0xd29a66, 0xbd7f4a, 0xa06a38, 0x8c5a2e, 0xe8b088, 0xcaa06a];
      const skinMat = new THREE.MeshStandardMaterial({ color: SKINS[i % SKINS.length]!, roughness: 0.65 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS[i % PANTS.length]!, roughness: 0.85 });
      const torso = box(0.56, 0.62, 0.3, shirtMat, 0, 0.99, 0); body.add(torso);
      const head = box(0.44, 0.44, 0.42, skinMat, 0, 1.53, 0); body.add(head);
      // Rambut beneran seperti orang di video referensi (bukan kepala polos lagi): penutup atas + belakang;
      // Siti & Sri (indeks 7 & 8) berhijab — panel samping & belakang lebih panjang, warna marun / teal.
      const HAIR = [0x191919, 0x2e1c10, 0x0f0f0f, 0x4a2c14, 0x232323, 0x3a2410, 0x171717, 0x7f1d3a, 0x134e4a];
      const hairMat = new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length]!, roughness: 0.92 });
      body.add(box(0.48, 0.15, 0.46, hairMat, 0, 1.79, 0));
      body.add(box(0.48, i >= 7 ? 0.52 : 0.3, 0.12, hairMat, 0, i >= 7 ? 1.62 : 1.68, -0.19));
      if (i >= 7) { body.add(box(0.12, 0.5, 0.46, hairMat, -0.24, 1.6, 0)); body.add(box(0.12, 0.5, 0.46, hairMat, 0.24, 1.6, 0)); }
      const limb = (mat: THREE.Material, w: number, len: number, d: number): THREE.Group => { const g = new THREE.Group(); g.add(box(w, len, d, mat, 0, -len / 2 + 0.05, 0)); return g; };
      const armL = limb(shirtMat, 0.17, 0.6, 0.2); armL.position.set(-0.37, 1.27, 0); body.add(armL);
      const armR = limb(shirtMat, 0.17, 0.6, 0.2); armR.position.set(0.37, 1.27, 0); body.add(armR);
      const legL = limb(pantsMat, 0.21, 0.66, 0.24); legL.position.set(-0.14, 0.69, 0); body.add(legL);
      const legR = limb(pantsMat, 0.21, 0.66, 0.24); legR.position.set(0.14, 0.69, 0); body.add(legR);
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.5 });
      legL.add(box(0.23, 0.09, 0.36, shoeMat, 0, -0.6, 0.05)); legR.add(box(0.23, 0.09, 0.36, shoeMat, 0, -0.6, 0.05));
      const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTex(a.faceIdle), transparent: true, depthWrite: false }));
      face.scale.set(0.66, 0.66, 1); face.position.y = 1.55; body.add(face);
      // Label nama KECIL persis di atas kepala, seperti di video referensi (pil gelap mungil, nama saja)
      const tag = labelSprite(a.name); tag.scale.set(1.8, 0.4, 1); tag.position.y = 2.04; grp.add(tag);
      // Barang di tangan kanan, bergantian per agen: cangkir kopi / lembar kertas / buku — dibuat BESAR & JELAS
      // (cangkir beruap + gagang, kertas berkas berteks + stempel, buku bersampul tebal) dan di loop utama
      // tangan kanannya terangkat ke depan memegangnya (pose membawa), bukan menggantung tak terlihat di samping.
      const prop = new THREE.Group();
      if (i % 3 === 0) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.18, 14), MAT.white); cup.castShadow = true; prop.add(cup);
        const cof = new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), new THREE.MeshStandardMaterial({ color: 0x4b2e1e, roughness: 0.35 })); cof.rotation.x = -Math.PI / 2; cof.position.y = 0.092; prop.add(cof);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 16), MAT.white); handle.position.set(0.12, 0, 0); prop.add(handle);
        const steam = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.3, depthWrite: false })); steam.scale.set(0.12, 0.12, 1); steam.position.set(0, 0.2, 0); steam.userData.seed = Math.random(); prop.add(steam); cupSteams.push(steam);
      } else if (i % 3 === 1) {
        const papTex = canvasTex(128, 168, (g) => { g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 168); g.fillStyle = "#334155"; g.fillRect(14, 14, 70, 9); g.fillStyle = "#94a3b8"; for (let ly = 36; ly < 140; ly += 13) g.fillRect(14, ly, 100 - ((ly * 7) % 30), 5); g.fillStyle = "#dc2626"; g.beginPath(); g.arc(100, 146, 11, 0, Math.PI * 2); g.fill(); g.fillStyle = "#ffffff"; g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.fillText("OK", 100, 150); });
        const pap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.6), new THREE.MeshStandardMaterial({ map: papTex, roughness: 0.9 })); pap.castShadow = true; pap.rotation.x = 0.5; prop.add(pap);
      } else {
        prop.add(box(0.38, 0.11, 0.48, new THREE.MeshStandardMaterial({ color: a.shirt, roughness: 0.7 }), 0, 0, 0));
        prop.add(box(0.34, 0.08, 0.44, MAT.white, 0.02, 0.01, 0, false));
        prop.add(box(0.38, 0.115, 0.1, new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 }), 0, 0, -0.19, false));
      }
      prop.position.set(0, -0.62, 0.1); armR.add(prop);
      const [sx, sz] = NODES[`d${i}`]!; grp.position.set(sx, 0.16, sz); grp.scale.setScalar(1.12); scene.add(grp);
      return { grp, body, face, armL, armR, legL, legR, prop, node: `d${i}`, path: [], dwell: 4 + i * 3.5, mode: "stand", seed: Math.random() * 10, workSince: 0, reportPending: false, released: false };
    });
    const balloon = balloonSprite(""); balloon.visible = false; scene.add(balloon);
    // Efek partikel cahaya melayang di seluruh kantor + cincin emas berdenyut di bawah agen yang sedang aktif
    const pCount = 130; const pGeo = new THREE.BufferGeometry(); const pPos = new Float32Array(pCount * 3); const pSeed: number[] = [];
    for (let pi = 0; pi < pCount; pi++) { pPos[pi * 3] = -14 + Math.random() * 28; pPos[pi * 3 + 1] = 0.6 + Math.random() * 3.2; pPos[pi * 3 + 2] = -9 + Math.random() * 24; pSeed.push(Math.random() * 10); }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(particles);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.74, 36), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
    /* ===== HUJAN beneran: ratusan garis air jatuh di sekitar kantor & kota — cuma tampil pas cuaca hujan ===== */
    const RAIN_N = 650;
    const rainPos = new Float32Array(RAIN_N * 6);
    const rainDrops: { x: number; y: number; z: number; sp: number }[] = [];
    for (let ri = 0; ri < RAIN_N; ri++) { const d = { x: -48 + Math.random() * 100, y: Math.random() * 14, z: -30 + Math.random() * 72, sp: 13 + Math.random() * 7 }; rainDrops.push(d); rainPos[ri * 6] = d.x; rainPos[ri * 6 + 1] = d.y; rainPos[ri * 6 + 2] = d.z; rainPos[ri * 6 + 3] = d.x + 0.05; rainPos[ri * 6 + 4] = d.y - 0.55; rainPos[ri * 6 + 5] = d.z; }
    const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xd6ecfa, transparent: true, opacity: 0.5 }));
    rain.visible = false; rain.frustumCulled = false; scene.add(rain);
    let balloonKey = "";
    /* ===== Estafet tugas: dipanggil -> "Oke, siap laksanakan" -> ke meja & kerja -> "Lapor, ini udah selesai" -> agen berikut dipanggil ===== */
    interface Ann { i: number; text: string; start: number | null; dur: number }
    let anns: Ann[] = [];
    let prevSts: AgentState3D[] = [];
    const setBalloon = (name: string, text: string) => {
      const key = name + "|" + text; if (key === balloonKey) return; balloonKey = key;
      const fresh = balloonSprite(`💬 ${name}: ${text}`); balloon.material.map = fresh.material.map; balloon.material.needsUpdate = true;
    };
    /* ===== Obrolan santai antar agen — balon kedua khusus ngobrol biar kantor terasa hidup ===== */
    const CHAT_LINES = ["Ayo ngopi dulu ☕", "Kok enggak ada kerjaan lagi ya…", "Si itu ke mana ya? 🤔", "Kita kapan libur ya 🏖️", "Kapan kita gajian ya 💸", "Bentar lagi makan siang nih 🍜", "Ada bakso lewat tuh di gang", "Cuaca enak banget buat santai", "Nanti sore futsal yuk ⚽", "WiFi kantor kenceng banget hari ini", "Habis ini ke gym yuk 💪", "Ngopi di teras enak nih", "Ruang PS baru enak banget 🎮", "Nanti aku pulang dulu ah, istirahat di rumah 🏠", "Kopi bikinan sendiri emang beda ☕", "Layar mejaku barusan aku matiin, hemat listrik 💡", "Besok kita kerja bareng lagi ya", "Ada yang mau bakso? Aku pesenin 🍜", "Hari ini cerah banget ya ☀️", "Mejaku udah rapi nih, enak dilihat", "Siapa yang terakhir matiin lampu kantor?", "Semangat tim! 💪", "Habis kerja main PS lagi yuk", "Aku bawa bekal dari rumah nih 🍱", "Rumahku deket kok, jalan kaki aja", "Tadi aku baca buku di perpustakaan 📚", "Kopiku masih anget nih, beruap ☕", "Berkas ini kubawa ke meja dulu ya 📄", "Buku yang kubawa ini seru banget 📚", "Pintu rumahku kubuka dulu, masuk ah 🏠", "Di rumah layarku kunyalain lagi bentar 💻"];
    const PS_LINES = ["Gantian lah, aku bosan nih kerja terus, aku main game 🎮", "Sebentar, lagi tanggung nih!", "Aku dulu ya, kamu dari tadi", "Gol! Hahaha 😆", "Rematch ya habis ini", "Kamu jago juga ternyata"];
    const BAKSO_LINES = ["Bang, bakso satu ya! 🍜", "Bang, yang pedas satu!", "Bakso urat satu ya bang", "Bang, baksonya dibungkus satu"];
    const KOPI_LINES = ["Kopi satu ya bang ☕", "Kopinya satu, jangan terlalu manis", "Bang, kopi tubruk satu"];
    const MEET_LINES = ["Oke, agenda hari ini… 📋", "Aku catat ya ✍️", "Setuju, lanjut! 👍", "Hook videonya harus kuat di awal", "Nanti aku kerjain bagian itu", "Deadline upload jangan sampai lewat 🚀", "Rapatnya produktif banget hari ini", "Fokus: kualitas scene naik terus 📈"];
    const MAKAN_LINES = ["Nasgor resto emang juara 🍽️", "Makan dulu biar kuat kerja lagi 💪", "Bakso gang depan enak banget 🍜", "Habis makan lanjut kerja ya", "Es tehnya seger banget 🧊", "Makan bareng-bareng gini seru ya", "Porsinya pas, kenyang nih 😋"];
    const chatBalloon = balloonSprite(""); chatBalloon.visible = false; scene.add(chatBalloon);
    let chatKey = "";
    let chat = { i: -1, text: "", until: 0, nextAt: 2.5 };
    const setChatBalloon = (name: string, text: string) => {
      const key = name + "|" + text; if (key === chatKey) return; chatKey = key;
      const fresh = balloonSprite(`💬 ${name}: ${text}`); chatBalloon.material.map = fresh.material.map; chatBalloon.material.needsUpdate = true;
    };

    /* ===== Siklus matahari OTOMATIS mengikuti jam kantor (bukan tombol manual lagi): keyframe warna
       langit, warna & kekuatan matahari, dan cahaya ambient per menit kantor — loop animasi
       menginterpolasinya mulus, lalu cuaca (cerah/panas/berawan/hujan) memodifikasinya lagi. ===== */
    const SKY_KEYS: [number, number, number, number, number][] = [ // [menit, langit, matahari, kecerahan matahari, kecerahan ambient]
      [330, 0x27354f, 0xff9a5c, 0.25, 0.5],
      [390, 0xe8906f, 0xffa04e, 0.8, 0.75],
      [450, 0x9fd3e8, 0xffd9a0, 1.45, 1.1],
      [660, 0x8ecfec, 0xfff3da, 1.95, 1.3],
      [840, 0x93d2ee, 0xfff3da, 2.0, 1.32],
      [990, 0xa9c9e2, 0xffdf9e, 1.5, 1.15],
      [1050, 0xf08a4b, 0xff8c42, 1.05, 0.85],
      [1095, 0x584a75, 0xb08cff, 0.35, 0.55],
      [1140, 0x0d1526, 0x9db8ff, 0.14, 0.42],
    ];
    const cTmpA = new THREE.Color(); const cTmpB = new THREE.Color();
    const cGrey = new THREE.Color(0x6b7683); const cHaze = new THREE.Color(0xd7ecf3);

    /* ===== Orbit: seret memutar, scroll/pinch zoom ===== */
    let theta = 0.5, phi = 1.07, radius = 35, fit = 1; const target = new THREE.Vector3(-1.5, 0.2, 2.0);
    const pointers = new Map<number, { x: number; y: number }>(); let pinchDist = 0;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing"; };
    const onMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { theta -= dx * 0.005; phi = THREE.MathUtils.clamp(phi - dy * 0.004, 0.35, 1.3); }
      else if (pointers.size === 2) { const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinchDist > 0) radius = THREE.MathUtils.clamp(radius - (d - pinchDist) * 0.06, 17, 66); pinchDist = d; }
    };
    const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchDist = 0; el.style.cursor = "grab"; };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); radius = THREE.MathUtils.clamp(radius + e.deltaY * 0.03, 17, 66); };
    el.addEventListener("pointerdown", onDown); el.addEventListener("pointermove", onMove); el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    const resize = () => { const w = mount.clientWidth, h = mount.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; fit = camera.aspect < 1 ? THREE.MathUtils.clamp(1.02 / camera.aspect, 1, 1.3) : 1; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(mount);

    const onErr = (e: ErrorEvent) => { setErr("Ada kendala merender kantor 3D: " + (e.message || "error")); };
    window.addEventListener("error", onErr);

    /* ===== Loop animasi: agen berjalan / duduk kerja / santai berpindah tiap ~30 detik ===== */
    const clock = new THREE.Clock(); let raf = 0; const tmpV = new THREE.Vector3();
    let lastSched = "";
    // Batas minimum agen DUDUK bekerja di meja sebelum boleh bangkit / melapor selesai — berlaku semua agen
    const MIN_WORK = 3.5;
    /* ===== PERINTAH LANGSUNG dari pengguna ke satu agen (datang lewat cmdRef): agen menjawab
       "Oke siap…" -> jalan ke mejanya -> bekerja ±11 detik -> melapor selesai -> bebas lagi ===== */
    interface Cmd { id: number; i: number; text: string; phase: "ack" | "go" | "work" | "report"; tPhase: number }
    let cmd: Cmd | null = null;
    const pickChill = (rt: Rt, idx: number) => {
      // Kadang agen pulang dulu ke rumahnya sendiri (±14%): jalan lewat gang → jalan perumahan → pintu rumahnya,
      // MASUK ke dalam lewat pintu (node interior "in", bukan cuma berhenti di teras "hm"), santai di sana, nanti balik lagi
      const homeNode = `in${idx}`;
      if (Math.random() < 0.14 && rt.node !== homeNode) { rt.path = bfs(rt.node, homeNode).slice(1); rt.mode = "walk"; (rt as Rt & { pending?: string }).pending = "stand"; return; }
      // Satu agen satu kursi: tempat yang sedang ditempati / sedang dituju agen lain tidak boleh dipilih lagi
      const taken = new Set<string>();
      rts.forEach((o, oi) => { if (oi !== idx) { taken.add(o.node); if (o.path.length) taken.add(o.path[o.path.length - 1]!); } });
      const free = CHILL.filter((x) => x.node !== rt.node && !taken.has(x.node));
      const poolOpts = free.length ? free : CHILL.filter((x) => x.node !== rt.node);
      let c: (typeof CHILL)[number] | undefined;
      // Semua agen bergantian main PS kalau lagi santai (±35% kesempatan menuju kursi PS yang kosong)
      if (Math.random() < 0.35) { const ps = poolOpts.filter((x) => x.mode === "game"); if (ps.length) c = ps[Math.floor(Math.random() * ps.length)]; }
      if (!c) c = poolOpts[Math.floor(Math.random() * poolOpts.length)]!;
      rt.path = bfs(rt.node, c.node).slice(1); rt.mode = "walk"; (rt as Rt & { pending?: string }).pending = c.mode;
    };
    /* ===== Tujuan agen menurut JADWAL kantor — agen tidak lagi bebas keluyuran / main PS terus:
       jam rapat semua kumpul di ruang rapat kaca (kursi & titik berdiri per agen), jam kerja semua
       duduk bekerja di meja masing-masing, jam main baru boleh ke PS/game/kolam, jam istirahat ke
       teras kopi/pantry/resto/lounge, jam pulang semua pulang ke rumahnya. Agen yang sedang dipanggil
       pipeline (status active) TIDAK diatur di sini — tugas pipeline selalu didahulukan. ===== */
    const pickSched = (rt: Rt, idx: number, sched: string, tNow: number) => {
      const go = (node: string, mode: string) => { rt.path = bfs(rt.node, node).slice(1); rt.mode = "walk"; (rt as Rt & { pending?: string }).pending = mode; };
      if (sched === "rapat") { const spot = MEET_SPOTS[idx]!; if (rt.node === spot.node) { rt.mode = spot.mode; rt.dwell = 24 + Math.random() * 8; return; } go(spot.node, spot.mode); return; }
      if (sched === "kerja") { const dn = `d${idx}`; if (rt.node === dn) { if (rt.mode !== "work") { rt.mode = "work"; rt.workSince = tNow; } rt.dwell = 24 + Math.random() * 8; return; } go(dn, "work"); return; }
      if (sched === "pulang") { const hn = `in${idx}`; if (rt.node === hn) { rt.mode = "stand"; rt.dwell = 24 + Math.random() * 8; return; } go(hn, "stand"); return; }
      if (sched === "main" || sched === "makan") {
        const list = sched === "main" ? MAIN_SPOTS : MEAL_SPOTS;
        const raining = weatherRef.current === "hujan";
        const taken = new Set<string>();
        rts.forEach((o, oi) => { if (oi !== idx) { taken.add(o.node); if (o.path.length) taken.add(o.path[o.path.length - 1]!); } });
        // Pas hujan, tempat tanpa atap (teras, gerobak bakso) disingkirkan — agen memilih yang di dalam ruangan
        const dry = (x: (typeof CHILL)[number]) => !(raining && OUTDOOR_NODES.includes(x.node));
        const free = list.filter((x) => x.node !== rt.node && !taken.has(x.node) && dry(x));
        const opts = free.length ? free : list.filter((x) => x.node !== rt.node && dry(x));
        const c = opts[Math.floor(Math.random() * opts.length)];
        if (!c) { pickChill(rt, idx); return; }
        go(c.node, c.mode); return;
      }
      pickChill(rt, idx);
    };
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05); const t = clock.elapsedTime;
      try {
        const camR = radius * fit;
        camera.position.set(target.x + camR * Math.sin(phi) * Math.sin(theta), target.y + camR * Math.cos(phi), target.z + camR * Math.sin(phi) * Math.cos(theta));
        camera.lookAt(target);
        // Bendera berkibar & air kolam beriak
        const pos = flagGeo.attributes.position as THREE.BufferAttribute;
        for (let vi = 0; vi < pos.count; vi++) { const x = pos.getX(vi); pos.setZ(vi, Math.sin(x * 3.2 - t * 6) * 0.09 * (x / 1.9)); }
        pos.needsUpdate = true; flagGeo.computeVertexNormals();
        water.position.y = 0.4 + Math.sin(t * 1.7) * 0.012;
        causticTex.offset.x = (t * 0.02) % 1; causticTex.offset.y = Math.sin(t * 0.4) * 0.03;
        psTvMat.emissiveIntensity = 0.85 + Math.sin(t * 2.4) * 0.07; // layar game PS berdenyut hidup

        const sts = statesRef.current;
        const liveNow = liveRef.current;
        // Deteksi perpindahan status untuk balon estafet (antre, jangan menumpuk)
        sts.forEach((st, i) => {
          const prev = prevSts[i];
          if (prev !== undefined && prev !== st) {
            if (st === "active") { if (anns.length >= 3) anns.splice(1, 1); anns.push({ i, text: "Oke, siap laksanakan! 💪", start: null, dur: 1.0 }); }
            else if (st === "done" && prev === "active") {
              const rtD = rts[i]!;
              // Jangan lapor selesai selagi masih di jalan / belum sempat duduk bekerja:
              // laporan ditunda sampai agen benar-benar sampai meja & kerja sebentar.
              if ((rtD.mode === "walk" && (rtD as Rt & { pending?: string }).pending === "work") || (rtD.mode === "work" && t - rtD.workSince < MIN_WORK)) rtD.reportPending = true;
              else { if (anns.length >= 3) anns.splice(1, 1); anns.push({ i, text: "Lapor, ini udah selesai! ✅", start: null, dur: 1.1 }); }
            }
          }
        });
        prevSts = [...sts];
        anns = anns.filter((a) => a.start === null || t - a.start < a.dur);
        const headAnn = anns[0];
        if (headAnn && headAnn.start === null) headAnn.start = t;
        // Jadwal berganti blok -> semua agen yang tidak sedang bertugas pipeline langsung ganti tujuan
        const schedNow = schedModeRef.current;
        if (schedNow !== lastSched) { lastSched = schedNow; rts.forEach((r) => { r.dwell = Math.min(r.dwell, 0.05); }); }
        // PERINTAH LANGSUNG: ada perintah baru dari pengguna? Jalankan urutannya buat agen itu —
        // menjawab dulu (±2 detik), lalu bergegas ke mejanya, bekerja ±11 detik, melapor, bebas lagi.
        const cmdIn = cmdRef.current;
        if (cmdIn && (!cmd || cmd.id !== cmdIn.id)) {
          cmd = { id: cmdIn.id, i: cmdIn.i, text: cmdIn.text, phase: "ack", tPhase: t };
          if (anns.length >= 3) anns.splice(1, 1);
          anns.push({ i: cmdIn.i, text: "Oke siap bang, saya langsung kerjakan! 💪", start: null, dur: 2.2 });
        }
        if (cmd) {
          const crt = rts[cmd.i]!;
          if (cmd.phase === "ack" && t - cmd.tPhase >= 2.1) {
            cmd.phase = "go"; cmd.tPhase = t;
            crt.path = bfs(crt.node, `d${cmd.i}`).slice(1); crt.mode = "walk"; (crt as Rt & { pending?: string }).pending = "work";
          } else if (cmd.phase === "go" && crt.node === `d${cmd.i}` && crt.mode === "work") { cmd.phase = "work"; cmd.tPhase = t; }
          else if (cmd.phase === "work" && t - cmd.tPhase >= 11) {
            cmd.phase = "report"; cmd.tPhase = t;
            if (anns.length >= 3) anns.splice(1, 1);
            anns.push({ i: cmd.i, text: "Lapor bang, perintahnya udah selesai saya kerjakan! ✅", start: null, dur: 2.4 });
          } else if (cmd.phase === "report" && t - cmd.tPhase >= 2.5) {
            const doneId = cmd.id; cmd = null;
            if (cmdRef.current?.id === doneId) cmdRef.current = null;
            crt.mode = "stand"; crt.dwell = 0.4;
          }
        }
        let activeRt: Rt | null = null;
        rts.forEach((rt, i) => {
          const rawSt = sts[i] ?? "idle";
          // ANTI-MACET: agen yang statusnya "active" TERUS padahal pipeline TIDAK sedang berjalan
          // (mis. Siti menunggu cek dari pengguna, atau Safiq sebelum ada proyek terpilih) dulu
          // dipaksa duduk bekerja di mejanya SELAMANYA — tidak pernah bangkit, tidak pernah
          // jalan-jalan, terlihat membeku diam di satu titik. Sekarang: setelah bekerja ±18 detik
          // di mejanya, agen "dilepas" (released) dan ikut santai keliling kantor seperti agen
          // lain, sampai statusnya berubah atau pipeline baru berjalan (live) — saat itu ia
          // langsung kembali dipanggil ke mejanya seperti biasa.
          if (rawSt !== "active" || liveNow) rt.released = false;
          else if (!rt.released && rt.mode === "work" && rt.node === `d${i}` && t - rt.workSince > 18) rt.released = true;
          const st: AgentState3D = rawSt === "active" && rt.released ? "idle" : rawSt;
          const meta = agents[i]!;
          const wantFace = st === "active" ? meta.faceActive : st === "done" ? meta.faceDone : meta.faceIdle;
          const curMap = (rt.face.material as THREE.SpriteMaterial).map;
          const want = faceTex(wantFace); if (curMap !== want) { (rt.face.material as THREE.SpriteMaterial).map = want; rt.face.material.needsUpdate = true; }

          if (st === "active") {
            // Balon tugas menempel ke agen yang NAMANYA disebut App (agen aktif
            // utama); agen aktif lain yang bekerja paralel (mis. Rifai + Fajri)
            // tetap duduk bekerja di mejanya masing-masing.
            if (agents[i]!.name === taskRef.current.name || !activeRt) activeRt = rt;
            const deskNode = `d${i}`;
            const pendNow = (rt as Rt & { pending?: string }).pending;
            // Dipanggil = LANGSUNG putar balik ke meja, dari mana pun ia berada: walau sedang di tengah
            // jalan santai ke tempat lain, rutenya diganti saat itu juga ke mejanya (sebelumnya agen
            // menuntaskan jalan santainya dulu, jadi sering terlambat sampai & tugas keburu "selesai").
            if (rt.node !== deskNode && !(rt.mode === "walk" && pendNow === "work")) { rt.path = bfs(rt.node, deskNode).slice(1); rt.mode = "walk"; (rt as Rt & { pending?: string }).pending = "work"; }
            if (rt.node === deskNode && rt.mode !== "work") { rt.mode = "work"; rt.workSince = t; rt.path = []; }
          } else if (rt.mode === "work") {
            // Wajib kerja sungguhan minimal ±3,5 detik DUDUK di meja sebelum boleh bangkit / lapor.
            // Selama JAM KERJA di jadwal kantor, agen memang tetap duduk bekerja di mejanya.
            // Agen yang sedang menjalankan PERINTAH LANGSUNG pengguna tidak diganggu aturan ini.
            if (schedNow !== "kerja" && t - rt.workSince >= MIN_WORK && !(cmd && cmd.i === i && cmd.phase !== "report")) {
              rt.mode = "stand"; rt.dwell = 0;
              if (rt.reportPending) { rt.reportPending = false; if (anns.length >= 3) anns.splice(1, 1); anns.push({ i, text: "Lapor, ini udah selesai! ✅", start: null, dur: 1.1 }); }
            }
          }

          if (rt.mode === "walk" && rt.path.length) {
            const nextId = rt.path[0]!; const [nx, nz] = NODES[nextId]!;
            tmpV.set(nx - rt.grp.position.x, 0, nz - rt.grp.position.z);
            const dist = tmpV.length();
            if (dist < 0.09) { rt.node = nextId; rt.path.shift(); if (!rt.path.length) { const pend = (rt as Rt & { pending?: string }).pending; rt.mode = pend === "work" ? "work" : pend === "sit" ? "sit" : pend === "swim" ? "swim" : pend === "game" ? "game" : "stand"; if (rt.mode === "work") rt.workSince = t; rt.dwell = 26 + Math.random() * 10; } }
            else { tmpV.normalize(); const hurrying = (rt as Rt & { pending?: string }).pending === "work"; const sp = (hurrying ? 6.0 : 3.1) * dt; rt.grp.position.x += tmpV.x * Math.min(sp, dist); rt.grp.position.z += tmpV.z * Math.min(sp, dist); const targetRot = Math.atan2(tmpV.x, tmpV.z); rt.grp.rotation.y += ((targetRot - rt.grp.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 10); }
          } else if (rt.mode !== "work" && st !== "active") {
            // Agen yang lagi menjalankan perintah langsung pengguna tidak dialihkan jadwal dulu
            if (!(cmd && cmd.i === i)) { rt.dwell -= dt; if (rt.dwell <= 0) pickSched(rt, i, schedNow, t); }
          }

          // Pose & animasi hidup sesuai mode — tangan & kaki ikut bergerak seperti orang beneran
          rt.prop.visible = rt.mode !== "work" && rt.mode !== "swim" && rt.mode !== "game";
          const swA = Math.sin(t * 9 + rt.seed), swB = Math.sin(t * 9 + rt.seed + Math.PI);
          if (rt.mode === "work") {
            rt.body.position.y = -0.34 + Math.sin(t * 7 + rt.seed) * 0.012; rt.body.rotation.x = 0;
            rt.grp.rotation.y += ((Math.PI - rt.grp.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 6);
            const boot = t - rt.workSince;
            const sm = screens[i];
            // Sampai di meja: agen NYALAIN LAYARNYA DULU — layar berkedip booting ±1 detik, baru terang & kodenya mengalir
            if (sm) sm.emissiveIntensity = boot < 1.0 ? (Math.sin(t * 42) > -0.2 ? 0.2 + boot * 0.85 : 0.04) : 1.15 + Math.sin(t * 3 + rt.seed) * 0.15;
            rt.legL.rotation.x = -1.25; rt.legR.rotation.x = -1.25; // duduk: kaki menekuk ke depan
            if (boot < 1.0) { rt.armR.rotation.x = -1.5; rt.armL.rotation.x = -0.3; } // tangan kanan menekan tombol power monitor
            else { rt.armL.rotation.x = -0.95 + Math.sin(t * 11 + rt.seed) * 0.15; rt.armR.rotation.x = -0.95 + Math.sin(t * 11 + rt.seed + 1.3) * 0.15; } // mengetik
          } else if (rt.mode === "sit") {
            rt.body.position.y = -0.36 + Math.sin(t * 1.6 + rt.seed) * 0.015; rt.body.rotation.x = 0;
            rt.legL.rotation.x = -1.25; rt.legR.rotation.x = -1.25;
            rt.armL.rotation.x = -0.2 + Math.sin(t * 1.6 + rt.seed) * 0.04; rt.armR.rotation.x = -0.2;
          } else if (rt.mode === "swim") {
            rt.body.position.y = -0.52 + Math.sin(t * 2.2 + rt.seed) * 0.05; rt.body.rotation.x = 0.25 + Math.sin(t * 2.2 + rt.seed) * 0.06;
            rt.armL.rotation.x = Math.sin(t * 3.4 + rt.seed) * 1.5; rt.armR.rotation.x = Math.sin(t * 3.4 + rt.seed + Math.PI) * 1.5; // gaya bebas
            rt.legL.rotation.x = Math.sin(t * 6 + rt.seed) * 0.45; rt.legR.rotation.x = Math.sin(t * 6 + rt.seed + Math.PI) * 0.45; // tendangan air
          } else if (rt.mode === "game") {
            rt.body.position.y = -0.36 + Math.sin(t * 2 + rt.seed) * 0.01; rt.body.rotation.x = 0.05;
            rt.grp.rotation.y += ((Math.PI - rt.grp.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 6); // menghadap TV PS
            rt.legL.rotation.x = -1.25; rt.legR.rotation.x = -1.25; // duduk di kursi gaming
            rt.armL.rotation.x = -0.75 + Math.sin(t * 13 + rt.seed) * 0.09; // memegang stik
            rt.armR.rotation.x = -0.75 + Math.sin(t * 13 + rt.seed + 0.7) * 0.09;
          } else if (rt.mode === "walk") {
            rt.body.position.y = Math.abs(swA) * 0.07; rt.body.rotation.x = 0.07;
            rt.legL.rotation.x = swA * 0.7; rt.legR.rotation.x = swB * 0.7; // langkah bergantian
            rt.armL.rotation.x = swB * 0.55; rt.armR.rotation.x = swA * 0.55; // ayunan tangan berlawanan
          } else {
            rt.body.position.y = Math.sin(t * 1.8 + rt.seed) * 0.012; rt.body.rotation.x = 0;
            rt.legL.rotation.x = 0; rt.legR.rotation.x = 0;
            rt.armL.rotation.x = Math.sin(t * 1.8 + rt.seed) * 0.05; rt.armR.rotation.x = Math.sin(t * 1.8 + rt.seed + 1) * 0.05;
          }
          // POSE MEMBAWA: selama properti di tangan kanan terlihat (kopi / kertas / buku), tangan kanan
          // terangkat ke depan badan memegangnya — barangnya jelas kelihatan, bukan menggantung di samping.
          if (rt.prop.visible) rt.armR.rotation.x = -0.58 + Math.sin(t * 1.8 + rt.seed) * 0.05;
        });

        if (headAnn && headAnn.start !== null) { const rtA = rts[headAnn.i]!; setBalloon(agents[headAnn.i]!.name, headAnn.text); balloon.visible = true; balloon.position.set(rtA.grp.position.x, 3.35 + Math.sin(t * 2) * 0.05, rtA.grp.position.z); }
        else if (activeRt) { const a = activeRt as Rt; setBalloon(taskRef.current.name, taskRef.current.text); balloon.visible = true; balloon.position.set(a.grp.position.x, 3.35 + Math.sin(t * 2) * 0.05, a.grp.position.z); }
        else balloon.visible = false;

        // Obrolan santai: jalan TERUS memakai balonnya sendiri — juga selagi ada agen yang sedang bekerja
        // (sebelumnya obrolan mati total selama pipeline jalan, makanya kantor terasa sepi). Pembicara tidak
        // pernah agen yang sedang aktif / sedang diumumkan; jeda antar obrolan pendek (±1–3,5 dtk) & tampil
        // ±4,5 dtk biar kantor terasa hidup. Kadang penjual bakso/kopi yang menawarkan dagangannya.
        if (chat.i >= 0 && chat.i < 100 && (((sts[chat.i] ?? "idle") === "active" && !rts[chat.i]!.released) || headAnn?.i === chat.i)) { chat.i = -1; chat.nextAt = t + 0.8; }
        if (chat.i >= 0 && t > chat.until) { chat.i = -1; chat.nextAt = t + 1.2 + Math.random() * 2.3; }
        if (chat.i < 0 && t >= chat.nextAt) {
          if (Math.random() < 0.22) { const vi = Math.floor(Math.random() * vendors.length); chat.i = 100 + vi; chat.text = vendors[vi]!.lines[Math.floor(Math.random() * vendors[vi]!.lines.length)]!; chat.until = t + 4.5; }
          else {
            const cands = rts.map((r, idx) => ({ r, idx })).filter(({ r, idx }) => ((sts[idx] ?? "idle") !== "active" || r.released) && idx !== headAnn?.i && (r.mode === "sit" || r.mode === "stand" || r.mode === "swim" || r.mode === "game"));
            if (cands.length) { const pick = cands[Math.floor(Math.random() * cands.length)]!; chat.i = pick.idx; chat.text = schedNow === "rapat" ? MEET_LINES[Math.floor(Math.random() * MEET_LINES.length)]! : schedNow === "makan" ? MAKAN_LINES[Math.floor(Math.random() * MAKAN_LINES.length)]! : pick.r.mode === "game" ? PS_LINES[Math.floor(Math.random() * PS_LINES.length)]! : pick.r.node === "bakso" ? BAKSO_LINES[Math.floor(Math.random() * BAKSO_LINES.length)]! : pick.r.node === "kopi" ? KOPI_LINES[Math.floor(Math.random() * KOPI_LINES.length)]! : CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)]!; chat.until = t + 4.5; }
          }
        }
        if (chat.i >= 100) { const v = vendors[chat.i - 100]!; setChatBalloon(v.name, chat.text); chatBalloon.visible = true; chatBalloon.position.set(v.grp.position.x, 3.35 + Math.sin(t * 2) * 0.05, v.grp.position.z); }
        else if (chat.i >= 0) { const rtC = rts[chat.i]!; setChatBalloon(agents[chat.i]!.name, chat.text); chatBalloon.visible = true; chatBalloon.position.set(rtC.grp.position.x, 3.3 + Math.sin(t * 2) * 0.05, rtC.grp.position.z); }
        else chatBalloon.visible = false;

        // Penjual hidup: bergoyang pelan & sesekali melambai menawarkan dagangan
        for (const v of vendors) { v.body.position.y = Math.sin(t * 1.7 + v.seed) * 0.015; v.armR.rotation.x = Math.sin(t * 0.9 + v.seed) > 0.55 ? -2.7 + Math.sin(t * 6 + v.seed) * 0.25 : -0.08; v.armL.rotation.x = -0.15; }

        // Asap tipis dari teras kopi naik perlahan
        for (const sp of smokes) { const ph = (t * 0.22 + (sp.userData.seed as number)) % 1; sp.position.y = 1.25 + ph * 1.2; sp.position.x = 24.8 + Math.sin(t * 0.8 + ph * 5) * 0.12 + ph * 0.3; (sp.material as THREE.SpriteMaterial).opacity = 0.32 * (1 - ph); const sc = 0.35 + ph * 0.55; sp.scale.set(sc, sc, 1); }
        // Uap tipis naik dari cangkir kopi yang sedang dibawa agen
        for (const sp of cupSteams) { const ph = (t * 0.45 + (sp.userData.seed as number)) % 1; sp.position.y = 0.17 + ph * 0.3; (sp.material as THREE.SpriteMaterial).opacity = 0.38 * (1 - ph); const sc = 0.09 + ph * 0.15; sp.scale.set(sc, sc, 1); }

        // Layar komputer: kode hanya mengalir kalau agennya sedang kerja & booting selesai;
        // layar agen yang tidak di meja meredup sampai mati (dimatiin karakternya pas pergi);
        // jendela rumah menyala terang selama pemiliknya pulang, mati lagi saat ia balik ke kantor
        screenTexs.forEach((tx, i) => { const r = rts[i]; if (r && r.mode === "work" && t - r.workSince > 1.0) tx.offset.y = (tx.offset.y - dt * 0.045) % 1; });
        screens.forEach((sm, i) => { const r = rts[i]; if (r && r.mode !== "work") sm.emissiveIntensity += (0.05 - sm.emissiveIntensity) * Math.min(1, dt * 6); });
        homeWinMats.forEach((m, i) => { const r = rts[i]; const atHome = !!r && r.node === `in${i}` && r.mode !== "walk"; m.emissiveIntensity += ((atHome ? 0.95 : 0.05) - m.emissiveIntensity) * Math.min(1, dt * 4); });
        // Pintu rumah MEMBUKA saat penghuninya melintas (masuk/keluar) lalu menutup lagi di belakangnya;
        // atap memudar & layar di dalam rumah menyala selama pemiliknya di dalam — kelihatan jelas ia
        // benar-benar masuk dan beraktivitas di rumahnya, bukan cuma berdiri di depan rumah.
        homeDoors.forEach((d, i) => { const r = rts[i]; const crossing = !!r && (r.node === `hm${i}` || r.path[0] === `hm${i}` || r.path[0] === `in${i}` || (r.node === `in${i}` && r.path.length > 0)); const target = crossing ? 1.85 : 0; d.rotation.y += (target - d.rotation.y) * Math.min(1, dt * 5); });
        homeRoofMats.forEach((m, i) => { const r = rts[i]; const inside = !!r && r.node === `in${i}`; m.opacity += ((inside ? 0.16 : 1) - m.opacity) * Math.min(1, dt * 4); });
        homeScreenMats.forEach((m, i) => { const r = rts[i]; const inside = !!r && r.node === `in${i}` && r.mode !== "walk"; m.emissiveIntensity += ((inside ? 1.1 : 0.05) - m.emissiveIntensity) * Math.min(1, dt * 4); });
        // Partikel melayang; cincin mengikuti agen aktif
        const ppAttr = pGeo.attributes.position as THREE.BufferAttribute;
        for (let pi = 0; pi < pCount; pi++) ppAttr.setY(pi, 0.7 + ((pi * 37) % 30) / 10 + Math.sin(t * 0.6 + pSeed[pi]!) * 0.3);
        ppAttr.needsUpdate = true;
        if (activeRt) { const a2 = activeRt as Rt; ring.visible = true; ring.position.set(a2.grp.position.x, 0.24, a2.grp.position.z); ring.scale.setScalar(1 + Math.sin(t * 4) * 0.12); (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 4) * 0.25; }
        else ring.visible = false;

        // ===== MATAHARI, LANGIT & CUACA OTOMATIS — semuanya mengikuti jam kantor & cuaca saat ini =====
        {
          const omin = ominRef.current;
          let k0 = SKY_KEYS[0]!, k1 = SKY_KEYS[SKY_KEYS.length - 1]!;
          for (let ki = 0; ki < SKY_KEYS.length - 1; ki++) { if (omin >= SKY_KEYS[ki]![0] && omin <= SKY_KEYS[ki + 1]![0]) { k0 = SKY_KEYS[ki]!; k1 = SKY_KEYS[ki + 1]!; break; } }
          const f = THREE.MathUtils.clamp((omin - k0[0]) / Math.max(1, k1[0] - k0[0]), 0, 1);
          const wx = weatherRef.current;
          cTmpA.setHex(k0[1]); cTmpB.setHex(k1[1]); cTmpA.lerp(cTmpB, f);
          if (wx === "hujan") cTmpA.lerp(cGrey, 0.5); else if (wx === "berawan") cTmpA.lerp(cGrey, 0.32); else if (wx === "panas") cTmpA.lerp(cHaze, 0.18);
          const bg = scene.background as THREE.Color; bg.lerp(cTmpA, Math.min(1, dt * 1.6)); if (scene.fog) scene.fog.color.copy(bg);
          cTmpA.setHex(k0[2]); cTmpB.setHex(k1[2]); cTmpA.lerp(cTmpB, f); sun.color.lerp(cTmpA, Math.min(1, dt * 1.6));
          let sunT = k0[3] + (k1[3] - k0[3]) * f; let hemiT = k0[4] + (k1[4] - k0[4]) * f;
          if (wx === "hujan") { sunT *= 0.3; hemiT *= 0.8; } else if (wx === "berawan") { sunT *= 0.55; hemiT *= 0.92; } else if (wx === "panas") { sunT *= 1.12; hemiT *= 1.05; }
          sun.intensity += (sunT - sun.intensity) * Math.min(1, dt * 1.6);
          hemi.intensity += (hemiT - hemi.intensity) * Math.min(1, dt * 1.6);
          const ang = THREE.MathUtils.clamp((omin - 360) / 720, 0, 1) * Math.PI; // terbit di timur 06:00, tenggelam di barat 18:00
          sun.position.set(Math.cos(ang) * 30, Math.max(Math.sin(ang) * 27, 4), 13);
          const dark = sunT < 0.62; // senja/malam: lampu kantor & lampu jalan menyala sendiri
          for (const p of lamps) p.intensity += ((dark ? 27 : 7) - p.intensity) * Math.min(1, dt * 2);
          for (const p of streetLights) p.intensity += ((dark ? 27 : 0) - p.intensity) * Math.min(1, dt * 2);
          rain.visible = wx === "hujan";
          if (rain.visible) {
            for (let ri = 0; ri < RAIN_N; ri++) { const d = rainDrops[ri]!; d.y -= d.sp * dt; if (d.y < 0) { d.y = 13 + Math.random() * 2; d.x = -48 + Math.random() * 100; d.z = -30 + Math.random() * 72; } rainPos[ri * 6] = d.x; rainPos[ri * 6 + 1] = d.y; rainPos[ri * 6 + 2] = d.z; rainPos[ri * 6 + 3] = d.x + 0.05; rainPos[ri * 6 + 4] = d.y - 0.55; rainPos[ri * 6 + 5] = d.z; }
            (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          }
        }

        renderer.render(scene, camera);
      } catch (e) { setErr("Ada kendala merender kantor 3D: " + (e instanceof Error ? e.message : String(e))); cancelAnimationFrame(raf); }
    };
    animate();

    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("error", onErr); labelVisRef.current = null; renderer.dispose(); mount.removeChild(renderer.domElement); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const curBlock = SCHEDULE[clock.idx] ?? SCHEDULE[0]!;
  const nextBlock = SCHEDULE[(clock.idx + 1) % SCHEDULE.length] ?? SCHEDULE[0]!;
  return (
    <>
    {/* PAPAN JADWAL KANTOR — jam berjalan dipercepat; para agen di kantor 3D beneran ngikutin jadwal ini */}
    <div className="mb-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-sm font-extrabold text-zinc-100">🕐 Jam Kantor {clock.time}</span>
        <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-1 text-xs font-extrabold text-amber-200">{curBlock.label} • {fmtMin(curBlock.from)}–{fmtMin(curBlock.to)}</span>
        <span className="rounded-full bg-sky-400/15 border border-sky-300/40 px-3 py-1 text-xs font-extrabold text-sky-200">{clock.phase}</span>
        <span className="rounded-full bg-white/5 border border-white/10 px-3 py-1 text-xs font-extrabold text-zinc-200">{WEATHER_LABEL[clock.weather]}</span>
        <span className="text-xs text-zinc-400">Berikutnya: {nextBlock.label} {fmtMin(nextBlock.from)}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {SCHEDULE.map((b, bi) => (
          <span key={bi} className={`rounded-full px-2.5 py-1 text-[11px] font-bold border ${bi === clock.idx ? "bg-emerald-400/25 border-emerald-300/50 text-emerald-100" : "bg-white/5 border-white/10 text-zinc-400"}`}>{b.label} {fmtMin(b.from)}</span>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">Para agen ngikutin jam ini: jam rapat semua kumpul di ruang rapat kaca, jam kerja duduk di meja masing-masing. Jam istirahatnya ada DUA: 🍽️ Istirahat Makan — agen makan di resto, pantry, teras kopi atau gerobak bakso; 🎮 Istirahat Main — baru boleh ke ruang PS, game room & kolam. Jam pulang semua pulang ke rumahnya masing-masing. Siang, sore, sunset, sunrise & malam jalan OTOMATIS ngikutin jam ini (matahari beneran bergerak, lampu menyala sendiri pas gelap), dan cuacanya juga otomatis berganti: cerah, panas terik, berawan, sampai hujan — pas hujan agen memilih tempat yang ada atapnya. Jam kantor jalan lebih cepat dari jam asli biar satu hari penuh kelihatan muter.</p>
    </div>
    {/* PERINTAH LANGSUNG KE AGEN — pilih agennya, ketik perintahnya, agennya menjawab & langsung bergerak mengerjakan */}
    <div className="mb-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
      <p className="text-sm font-extrabold text-zinc-100">🎤 Perintah Langsung ke Agen</p>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Pilih agennya, ketik perintahmu, lalu kirim — agennya menjawab “Oke siap bang, saya langsung kerjakan!”, jalan ke mejanya, mengerjakan perintahmu, lalu melapor selesai.</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Pilih agen yang mau diperintah">
        {agents.map((a, ai) => (
          <button key={a.name} onClick={() => setCmdAgent(ai)} aria-pressed={cmdAgent === ai} aria-label={`Perintah ke ${a.name}`} className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs font-extrabold border ${cmdAgent === ai ? "bg-emerald-400/25 border-emerald-300/50 text-emerald-100" : "bg-white/5 border-white/10 text-zinc-300"}`}>{a.name}</button>
        ))}
      </div>
      <div className="mt-2.5 flex gap-2">
        <label htmlFor="cmd-input" className="sr-only">Perintah untuk {agents[cmdAgent]?.name ?? "agen"}</label>
        <input id="cmd-input" value={cmdText} onChange={(e) => setCmdText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") sendCmd(); }} maxLength={120} placeholder={`Perintah buat ${agents[cmdAgent]?.name ?? "agen"}… contoh: “buatin ini dong skripnya” / “minta tolong cek ini ya”`} className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-black/30 border border-white/15 px-3.5 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-emerald-300/60" />
        <button onClick={sendCmd} aria-label={`Kirim perintah ke ${agents[cmdAgent]?.name ?? "agen"}`} className="min-h-[44px] shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-white">Kirim ➤</button>
      </div>
      {cmdNote && <p className="mt-2 text-xs font-semibold text-emerald-200">{cmdNote}</p>}
    </div>
    <div className="relative">
      <div ref={mountRef} className="h-[600px] w-full overflow-hidden rounded-xl bg-[#9fd3e8] sm:h-[780px] lg:h-[900px]" role="img" aria-label="Kantor 3D AI Agent Muhammad Safiq (ada papan nama itu di depan gedung): ruang kerja sembilan meja dengan komputer beneran — agen menyalakan layarnya dulu saat sampai di meja (layar berkedip booting lalu terang dan kodenya mengalir selama ia bekerja, dan mati lagi saat ia pergi), ruang rapat kaca, lounge, game room besar, ruang PS khusus berdinding sendiri dengan pintu, TV besar yang layarnya menampilkan game dunia terbuka ala GTA — kota, pohon palem, mobil di jalanan, minimap persegi panjang, bintang wanted dan uang hijau di layarnya — dan tiga kursi gaming tempat semua agen main bergantian, ruang gym, pantry, perpustakaan dan ruang istirahat di sayap timur, kolam renang indoor biru di dalam gedung dekat ruang kerja, ruang kopi dengan area outdoor, pohon-pohon di pinggir halaman, dan di gang ada penjual bakso dengan gerobak dorong serta penjual kopi keliling dengan sepedanya — agen bisa memesan ke mereka. Satu agen duduk di satu kursi, tidak bertumpuk. Karakternya manusia balok gaya Roblox berkepala, berbadan, bertangan dan berkaki, dan agen yang santai saling ngobrol lewat balon ucapan — obrolan jalan terus juga selagi ada agen lain yang sedang bekerja. Ada musik latar santai dengan tombol mute. Setiap agen memakai label nama di atas kepalanya. Agen yang dipanggil berkata oke siap laksanakan, berjalan ke mejanya dan bekerja, lalu melapor selesai sebelum agen berikutnya dipanggil. Agen yang santai berjalan-jalan di lorong ke lounge, game room, ruang PS, pantry, kolam, bakso atau kopi, dan kadang pulang dulu ke rumahnya masing-masing di deretan perumahan agen bernama di selatan kantor — pintunya membuka, ia masuk ke dalam rumah (atap rumah memudar supaya kelihatan ia di dalam, layar di dalam rumahnya menyala, jendela rumahnya menyala) — lalu balik lagi ke kantor. Tangan kanan agen terangkat ke depan memegang cangkir kopi beruap, lembar kertas berkas, atau buku bergantian biar kelihatan sibuk. Pencahayaan kantor terang di siang hari. Agen yang sedang menunggu giliran, misalnya agen pengecek yang menunggu hasil dicek pengguna, tidak membeku diam di mejanya: setelah bekerja sebentar ia bangkit dan ikut berjalan-jalan santai seperti agen lain sampai ada tugas baru yang memanggilnya. Mengikuti referensi video kantor AI yang dikirim pengguna: karakter kini punya rambut (Siti dan Sri berhijab), warna kulit dan sepatu yang bervariasi, label nama kecil persis di atas kepala, lantai kayu bertekstur papan, dan tanaman kecil di tiap meja. Label ruangan di scene kini kecil-kecil dan bisa disembunyikan dengan tombol Label; keterangan detail tiap ruangan ada di panel Keterangan Ruangan di bawah kantor. Ruangan kini tersebar, tidak menumpuk di satu tempat: gym pindah ke halaman belakang kantor lewat pintu belakang, teras kopi pindah ke alun-alun kota di timur, dan gerobak bakso bergeser ke ujung barat gang. Kolam renang makin nyata dengan dasar keramik biru berpola cahaya caustics, lapisan kilau caustics yang bergerak di permukaan air, tangga stainless, anak tangga masuk, dan kursi santai di deknya. Gym di halaman belakang sekarang beratap pergola. Kantor kini punya JAM KANTOR dan jadwal harian yang ditampilkan di papan jadwal di atas kantor dan benar-benar diikuti para agen: jam rapat semua agen kumpul di ruang rapat kaca, jam kerja semua duduk bekerja di mejanya, ada DUA jam istirahat yang beda: Istirahat Makan — agen makan di resto, pantry, teras kopi atau gerobak bakso — dan Istirahat Main ke ruang PS, game room dan kolam, dan jam pulang semua pulang ke rumahnya masing-masing — jadi tidak ada lagi agen yang main PS atau jalan-jalan terus di luar waktunya. Siang dan malam kini OTOMATIS mengikuti jam kantor: matahari terbit (sunrise) di pagi hari, siang terang, sore, lalu sunset jingga pas jam pulang, dan malam gelap dengan lampu kantor, lampu jalan dan jendela rumah menyala sendiri. Cuaca juga otomatis berganti-ganti: cerah, panas terik, berawan, dan hujan yang kelihatan turun sebagai garis-garis air di sekitar kantor — pas hujan para agen memilih tempat di dalam ruangan atau yang beratap. Di atas kantor ada panel Perintah Langsung: pengguna bisa memilih satu agen, mengetik perintah untuknya, dan agen itu menjawab oke siap bang saya langsung kerjakan, berjalan ke mejanya, mengerjakan perintahnya, lalu melapor selesai. Di sisi selatan alun-alun kini berdiri RESTO sebagai bangunan khusus tersendiri di luar gedung: berdinding, beratap, ada papan nama RESTO besar dua sisi di atas atapnya dan label 3D besar, di dalamnya ada tiga meja makan bundar dengan kursi, piring dan gelas, counter kasir dan papan menu — agen bisa duduk makan di sana. Kota di sekelilingnya makin hidup: gedung-gedung tinggi kini jendelanya menyala, ada jalan aspal bergaris marka di depan kantor, di samping alun-alun dan di belakang kantor, lengkap dengan lampu jalan berjajar yang menyala di malam hari. Di sebelah kiri (barat) kantor kini berdiri Rumah Muhammad Safiq: rumah modern putih tiga lantai seperti di film-film, dengan kaca lebar, balkon kaca di lantai dua, teras atap di lantai tiga, garasi menempel di sisi timurnya, teras kayu berkanopi di depannya, pagar modern bergerbang mengelilingi halaman depannya, mobil BMW dan motor sport ZX-25R hijau parkir di driveway depan garasinya, dan papan nama MUHAMMAD SAFIQ terpasang di fasad depan rumah." />
      <div className="absolute right-2 top-2 flex gap-2">
        <button onClick={toggleMusic} aria-label={musicOn ? "Matikan musik latar kantor" : "Nyalakan musik latar kantor"} className="min-h-[40px] rounded-full bg-black/55 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur">
          {musicOn ? "🔊 Musik Nyala" : "🔇 Musik"}
        </button>
        <span aria-label={`Waktu dan cuaca otomatis: sekarang ${clock.phase}, cuaca ${WEATHER_LABEL[clock.weather]}`} className="flex min-h-[40px] items-center rounded-full bg-black/55 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur">
          {clock.phase} • {WEATHER_LABEL[clock.weather]} — Otomatis
        </span>
        <button onClick={() => setLabelsOn(!labelsOn)} aria-label={labelsOn ? "Sembunyikan label ruangan di kantor 3D" : "Tampilkan label ruangan di kantor 3D"} aria-pressed={labelsOn} className="min-h-[40px] rounded-full bg-black/55 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur">
          {labelsOn ? "🏷️ Label Nyala" : "🏷️ Label"}
        </button>
      </div>
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/50 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur">🖱️ Seret untuk memutar • Scroll / cubit untuk zoom</span>
      {err && <p className="absolute inset-x-2 bottom-10 rounded-xl bg-red-950/85 px-3 py-2 text-xs font-semibold text-red-200">{err}</p>}
    </div>
    {/* Keterangan detail ruangan PINDAH ke sini — di scene 3D labelnya kecil saja, jadi area kantor lega */}
    <div className="mt-3">
        <button onClick={() => setShowLegend(!showLegend)} aria-expanded={showLegend} className="min-h-[44px] w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-left text-sm font-bold text-zinc-200">
          🗺️ Keterangan Ruangan — detail tiap ruangan ada di sini {showLegend ? "▲" : "▼"}
        </button>
        {showLegend && (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["💼 Ruang Kerja", "9 meja agen berjajar, tiap meja ada komputer, tanaman kecil, dan kursi — di sinilah agen bekerja saat dipanggil."],
              ["🪟 Ruang Rapat Kaca", "Meja panjang, TV, dan whiteboard strategi di sisi timur ruang kerja."],
              ["🛋️ Lounge", "Sofa & TV untuk santai, di sebelah ruang rapat."],
              ["🎮 Game Room", "Ping-pong, arcade, beanbag, foosball — di sisi barat band selatan."],
              ["🎮 Ruang PS", "Ruangan khusus berdinding sendiri di timur game room: TV game ala GTA + 3 kursi gaming, semua agen main bergantian."],
              ["🏊 Kolam Renang Indoor", "Di dalam gedung sebelah barat ruang kerja: air biru jernih berpola caustics, tangga stainless, kursi santai di dek."],
              ["🍜 Pantry", "Counter, dispenser galon, dan kompor kecil di ujung timur band selatan."],
              ["🏋️ Gym Beratap", "Di halaman belakang kantor (lewat pintu belakang) — sekarang BERATAP pergola, jadi alat-alatnya terlindung: treadmill, bangku beban, rak dumbbell, matras."],
              ["📚 Perpustakaan", "Sayap timur: rak buku warna-warni + meja baca."],
              ["🛏️ Ruang Istirahat", "Sayap timur sebelah perpustakaan: daybed untuk rebahan."],
              ["☕ Teras Kopi", "PINDAH ke alun-alun kota di timur: dek kayu, meja payung, asbak — tempat ngopi outdoor para agen."],
              ["🛵 Gang Selatan", "Gerobak bakso kini di ujung BARAT gang, sepeda kopi keliling di tengah — penjualnya beneran ada orangnya."],
              ["🏙️ Alun-Alun Kota", "Pelataran paving + air mancur di timur kantor, dikelilingi gedung-gedung tinggi ala Jakarta yang kini lebih jauh & terang."],
              ["🍽️ Resto", "Bangunan khusus berdiri sendiri di sisi selatan alun-alun (bukan di dalam gedung): berdinding, beratap, papan nama RESTO besar di atas atap, 3 meja makan + kursi & counter — agen duduk makan di sini pas Istirahat Makan."],
              ["🏠 Perumahan Agen", "9 rumah bernama di selatan — agen bisa pulang, masuk lewat pintu, menyalakan layar & lampu rumahnya, lalu balik lagi."],
              ["🏠 Rumah Muhammad Safiq", "Di sebelah KIRI (barat) kantor: rumah modern putih 3 lantai seperti di film — kaca lebar, balkon kaca lantai 2, teras atap lantai 3, garasi menempel di sisi timur, teras kayu berkanopi di depan, pagar modern bergerbang di halaman depan, dan di driveway-nya parkir mobil BMW serta motor ZX-25R hijau. Papan nama MUHAMMAD SAFIQ terpasang di fasad depan rumah."],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-3">
                <p className="text-xs font-extrabold text-zinc-100">{t}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{d}</p>
              </div>
            ))}
          </div>
        )}
    </div>
    </>
  );
}
