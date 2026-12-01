import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api } from "./api";
import { Office3D, type AgentMeta3D } from "./Office3D";
import { VideoStudio } from "./VideoStudio";
import type { Actions } from "../../server/src/actions";

setFailureNoticeText((_e, m) => m);
const FIELDS = actionFields<typeof Actions>();

const STYLES = ["Sinematik Tenang","Realistis","Ilustrasi Cerita","Anime Lembut","Kartun Anak","Foto Dokumenter"] as const;
const RATIOS = ["9:16","16:9","1:1"] as const;
const VOICES = ["Narator Cowok Tenang — ElevenLabs (suara bawaan gratis)","Perempuan — Lembut & Tenang (ElevenLabs)","Laki-laki — Dalam & Pelan (ElevenLabs)"] as const;
const DURATIONS = [
  { sec:60, label:"1 menit", scenes:12 }, { sec:120, label:"2 menit", scenes:24 }, { sec:180, label:"3 menit", scenes:36 },
  { sec:300, label:"5 menit", scenes:60 }, { sec:420, label:"7 menit", scenes:84 }, { sec:600, label:"10 menit", scenes:120 },
];
const PLATFORMS = ["YouTube","TikTok","Facebook","Instagram"] as const;

const TEMPLATES = [
  { label:"💰 Investor Diam-Diam", title:"Investor Diam-Diam Punya 10 Miliar", prompt:"Cerita pria sederhana yang terlihat biasa saja, tidak pernah pamer, ternyata diam-diam investor dengan aset 10 miliar dari kebiasaan menabung dan investasi sejak muda. Pesan akhir: kekayaan sejati tidak perlu dipamerkan." },
  { label:"🏔️ Legenda Gunung", title:"Legenda Sindoro & Sumbing", prompt:"Kisah legenda dua gunung kembar Sindoro dan Sumbing, diceritakan pelan, suasana kabut pagi yang tenang, akhir yang puitis." },
  { label:"🎓 Perjuangan Skripsi", title:"Perjuangan Mahasiswa Semester Akhir", prompt:"Cerita mahasiswa semester akhir mengerjakan skripsi, menunggu revisi dosen, sempat lelah dan ragu, lalu bangkit bab demi bab sampai sidang." },
  { label:"🤖 Robo & Pip", title:"Robo Kecil Berani Bantu Teman", prompt:"Robot kecil biru Robo bersyal merah membantu burung kecil Pip yang tersesat di hutan, cerita persahabatan anak, akhir bahagia." },
  { label:"🌾 Petani Sabar", title:"Petani yang Sabar Menunggu Panen", prompt:"Cerita petani tua yang sabar merawat sawahnya dari musim ke musim, mengajarkan bahwa hasil besar selalu datang dari kesabaran kecil setiap hari." },
];

const AGENTS = [
  { icon:"🧠", char:"Safiq", name:"Agen Master Prompt", task:"Mengubah topik jadi master prompt video yang lengkap", out:"Master prompt jadi" },
  { icon:"✍️", char:"Cahyo", name:"Agen Penulis Skrip", task:"Menulis skrip / naskah lengkap yang mengalir & tenang", out:"Skrip lengkap jadi" },
  { icon:"🎙️", char:"Rifai", name:"Agen Pengisi Suara", task:"Mengisi suara narasi — ElevenLabs suara bawaan yang diizinkan paket gratis", out:"Narasi ElevenLabs jadi" },
  { icon:"🖼️", char:"Fajri", name:"Agen Gambar", task:"Membuat gambar asli tiap scene — API gambar gratis Pollinations", out:"Gambar asli per scene terpasang" },
  { icon:"🕐", char:"Irfan", name:"Agen Scene & Timestamp", task:"Membagi video jadi scene & timestamp (00:00, 00:05, ...)", out:"Peta scene & timestamp jadi" },
  { icon:"🎬", char:"Jundi", name:"Agen Perakit Video", task:"Merakit video dari gambar + suara & menyesuaikan timing tiap scene", out:"Video terakit jadi" },
  { icon:"🏷️", char:"Ilham", name:"Agen Caption & Hashtag", task:"Menulis caption + hashtag yang siap posting", out:"Caption & hashtag jadi" },
  { icon:"👀", char:"Siti", name:"Agen Pengecek", task:"Mengecek hasil — lalu giliran kamu mengecek sebelum naik", out:"Hasil lolos cek agen" },
  { icon:"🚀", char:"Sri", name:"Agen Sampul & Upload", task:"Membuat sampul & menyiapkan paket upload", out:"Sampul & paket upload siap" },
];

const ROOMS = [
  { brain:"Otak Master Prompt — Gemini/Groq", room:"Ruang Master Prompt", floor:"floor-tile", rug:"bg-sky-300/25", shirt:"bg-sky-400/80", face:{idle:"😌",active:"🧐",done:"😎"}, prop:"💡", items:[{e:"🖥️",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"⌨️",c:"right-9 top-9 text-[10px] sm:text-xs"},{e:"🖨️",c:"left-1 top-8 text-xs sm:text-sm"}] },
  { brain:"Otak Penulis Skrip — Gemini/Groq", room:"Ruang Menulis", floor:"floor-wood", rug:"bg-amber-300/25", shirt:"bg-amber-400/80", face:{idle:"😴",active:"🤔",done:"😁"}, prop:"✍️", items:[{e:"📝",c:"right-1 top-8 text-lg sm:text-xl"},{e:"💡",c:"right-8 top-8 text-xs sm:text-sm"},{e:"📚",c:"left-1 top-8 text-xs sm:text-sm"}] },
  { brain:"Otak Pengisi Suara — ElevenLabs Janu", room:"Studio VO", floor:"floor-studio", rug:"bg-fuchsia-300/25", shirt:"bg-fuchsia-400/80", face:{idle:"😌",active:"😮",done:"😄"}, prop:"🎙️", items:[{e:"🎙️",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"🎧",c:"right-9 top-9 text-xs sm:text-sm"},{e:"🔊",c:"left-1 top-8 text-xs sm:text-sm"}] },
  { brain:"Otak Perancang Gambar — Pollinations", room:"Ruang Gambar", floor:"floor-art", rug:"bg-violet-300/25", shirt:"bg-violet-400/80", face:{idle:"😊",active:"🤩",done:"😄"}, prop:"🎨", items:[{e:"🖼️",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"🎨",c:"right-9 top-9 text-xs sm:text-sm"},{e:"✏️",c:"left-1 top-8 text-[10px] sm:text-xs"}] },
  { brain:"Otak Pembagi Scene — Gemini/Groq", room:"Ruang Peta Waktu", floor:"floor-tile", rug:"bg-indigo-300/25", shirt:"bg-indigo-400/80", face:{idle:"😐",active:"🤓",done:"😊"}, prop:"🗺️", items:[{e:"🗺️",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"🕐",c:"right-9 top-8 text-xs sm:text-sm"},{e:"📌",c:"left-1 top-8 text-[10px] sm:text-xs"}] },
  { brain:"Otak Perakit Video — Studio Rakit", room:"Ruang Rakit", floor:"floor-wood", rug:"bg-orange-300/25", shirt:"bg-orange-400/80", face:{idle:"😐",active:"😤",done:"😎"}, prop:"🎬", items:[{e:"🎬",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"✂️",c:"right-9 top-9 text-[10px] sm:text-xs"},{e:"🖥️",c:"left-1 top-8 text-xs sm:text-sm"}] },
  { brain:"Otak Caption & Hashtag — Gemini/Groq", room:"Ruang Caption", floor:"floor-carpet", rug:"bg-rose-300/30", shirt:"bg-rose-400/80", face:{idle:"😊",active:"🤩",done:"😄"}, prop:"🏷️", items:[{e:"🏷️",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"💬",c:"right-9 top-9 text-[10px] sm:text-xs"},{e:"🪴",c:"left-1 top-8 text-xs sm:text-sm"}] },
  { brain:"Otak Penjamin Mutu", room:"Ruang Cek", floor:"floor-check", rug:"bg-lime-300/25", shirt:"bg-lime-400/80", face:{idle:"🧐",active:"🤨",done:"😊"}, prop:"🔍", items:[{e:"🔍",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"📋",c:"right-9 top-9 text-xs sm:text-sm"},{e:"✅",c:"left-1 top-8 text-[10px] sm:text-xs"}] },
  { brain:"Otak Sampul & Publikasi", room:"Ruang Sampul & Upload", floor:"floor-launch", rug:"bg-emerald-300/25", shirt:"bg-emerald-400/80", face:{idle:"😌",active:"😆",done:"🥳"}, prop:"🚀", items:[{e:"🚀",c:"right-1 top-8 text-xl sm:text-2xl"},{e:"📤",c:"right-9 top-9 text-xs sm:text-sm"},{e:"🖼️",c:"left-1 top-8 text-[10px] sm:text-xs"}] },
] as const;

const SHIRTS = [0xf43f5e, 0x0ea5e9, 0x6366f1, 0xf59e0b, 0xd946ef, 0x8b5cf6, 0xf97316, 0x84cc16, 0x10b981];
const AGENT3D: AgentMeta3D[] = AGENTS.map((a, i) => ({ name: a.char, shirt: SHIRTS[i]!, faceIdle: ROOMS[i]!.face.idle, faceActive: ROOMS[i]!.face.active, faceDone: ROOMS[i]!.face.done }));

function grad(s:string){ switch(s){ case "Anime Lembut": return "from-sky-400 via-indigo-400 to-pink-300"; case "Ilustrasi Cerita": return "from-amber-300 via-orange-400 to-rose-400"; case "Kartun Anak": return "from-lime-300 via-emerald-400 to-cyan-500"; case "Foto Dokumenter": return "from-stone-500 via-neutral-600 to-zinc-800"; case "Realistis": return "from-slate-500 via-slate-700 to-slate-900"; default: return "from-emerald-500 via-teal-700 to-slate-900"; } }
function fmt(sec:number){ return sec>=60 ? `${Math.round(sec/60)} menit` : `${sec} detik`; }
function scrollToId(id:string){ document.getElementById(id)?.scrollIntoView({behavior:"smooth",block:"start"}); }

const inputCls = "mt-1.5 block w-full max-w-full min-w-0 rounded-xl bg-[var(--surface2)] border border-[var(--border)] px-3.5 py-3 text-base sm:text-sm outline-none focus:border-[var(--accent)] min-h-[44px]";
const labelCls = "block text-[11px] font-bold tracking-wide text-[var(--dim)]";

export function App(){
  const qc = useQueryClient();
  const [title,setTitle]=useState(""); const [prompt,setPrompt]=useState("");
  const [style,setStyle]=useState<(typeof STYLES)[number]>("Sinematik Tenang");
  const [ratio,setRatio]=useState<(typeof RATIOS)[number]>("9:16");
  const [targetDurationSec,setTargetDurationSec]=useState<number>(180);
  const [language,setLanguage]=useState("Bahasa Indonesia");
  const [voiceName,setVoiceName]=useState<string>(VOICES[0]);
  const [referenceUrl,setReferenceUrl]=useState("");
  const [uploadPlatform,setUploadPlatform]=useState<string>("YouTube");
  const [error,setError]=useState(""); const [liveIdx,setLiveIdx]=useState(-1);
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [copied,setCopied]=useState(""); const [refEdit,setRefEdit]=useState("");
  const [showAllScenes,setShowAllScenes]=useState(false);
  // Gambar unggahan pengguna per scene (kunci: `${projectId}:${sceneIndex}` -> object URL).
  // Dipakai Studio Rakit Video sebagai gambar scene di video sungguhan; tanpa unggahan,
  // visual scene digambar otomatis dari naskah oleh studio.
  const [sceneImages,setSceneImages]=useState<Record<string,string>>({});
  function onSceneImage(projectId:number, idx:number, file:File|undefined){ if(!file) return; const url=URL.createObjectURL(file); setSceneImages(prev=>{ const k=`${projectId}:${idx}`; const old=prev[k]; if(old) URL.revokeObjectURL(old); return {...prev,[k]:url}; }); }
  // Audio ElevenLabs Janu unggahan pengguna per scene (kunci sama seperti gambar).
  // Audio ini diputar Studio Rakit Video lewat mixer WebAudio sehingga ikut
  // TEREKAM ke dalam file video hasil unduhan — suara Janu beneran di output.
  const [sceneAudios,setSceneAudios]=useState<Record<string,string>>({});
  function onSceneAudio(projectId:number, idx:number, file:File|undefined){ if(!file) return; const url=URL.createObjectURL(file); setSceneAudios(prev=>{ const k=`${projectId}:${idx}`; const old=prev[k]; if(old) URL.revokeObjectURL(old); return {...prev,[k]:url}; }); }
  // Generate gambar asli OTOMATIS oleh Fajri begitu proyek tampil: tanpa langkah
  // manual apa pun, scene yang belum bergambar dibuatkan gambar benerannya
  // batch demi batch sampai semua scene punya gambar (bisa dihentikan).
  const [imgGen,setImgGen]=useState<{projectId:number; done:number; total:number}|null>(null);
  const [imgWait,setImgWait]=useState(0); // hitung mundur antre mesin gambar gratis (Pollinations) saat kena batas gratis
  const imgGenCancelRef = useRef(false);
  const imgGenRunningRef = useRef<number|null>(null);
  const imgGenFailedRef = useRef("");
  // URL gambar/audio TERBARU dari respons aksi generate (per proyek) — sumber
  // hitungan TUNGGAL untuk panel status, kartu scene, dan Studio Rakit Video,
  // supaya ketiganya tidak pernah menampilkan angka yang berbeda. Query
  // listProjects tetap jadi sumber dasar; live menimpanya begitu aksi menjawab.
  const [liveImages,setLiveImages]=useState<Record<number,string[]>>({});
  const [liveAudios,setLiveAudios]=useState<Record<number,string[]>>({});
  // Generate narasi Janu OTOMATIS (ElevenLabs) begitu key pengguna terhubung.
  const [narrGen,setNarrGen]=useState<{projectId:number; done:number; total:number}|null>(null);
  const [narrError,setNarrError]=useState("");
  const [imgStoppedFor,setImgStoppedFor]=useState<number|null>(null);
  const [narrStoppedFor,setNarrStoppedFor]=useState<number|null>(null);
  // Status Studio Rakit Video (dilaporkan VideoStudio lewat onStudioStatus):
  // fase perakitan + tanda tangan isi (judul|jumlah scene|gambar|audio) saat
  // video selesai dirakit. Ini dasar status ASLI Jundi: ia baru "selesai"
  // bila video untuk isi TERKINI benar-benar sudah terakit.
  const [studioInfo,setStudioInfo]=useState<{pid:number; phase:string; sig:string}|null>(null);
  const selectedIdRef = useRef<number|null>(null);
  const narrCancelRef = useRef(false);
  const narrRunningRef = useRef<number|null>(null);
  const narrFailedRef = useRef("");
  // Kolom API key ElevenLabs: pengguna menempel SENDIRI key-nya di sini;
  // key hanya dikirim ke aksi saveElevenLabsKey dan tidak pernah ditampilkan lagi.
  const [apiKeyInput,setApiKeyInput]=useState("");
  const [keyMsg,setKeyMsg]=useState("");
  const [keyError,setKeyError]=useState("");
  const [showBrains,setShowBrains]=useState(false);
  const [showAdvanced,setShowAdvanced]=useState(false);
  const [showMaster,setShowMaster]=useState(false);
  // Alur panggung pipeline: tiap agen dapat jatah waktu tampil yang realistis —
  // dipanggil & bergegas ke meja (±5 dtk) → duduk bekerja di meja (±5,2 dtk) → lapor selesai (±1,8 dtk).
  // Hasil dari server TIDAK langsung ditampilkan: ditahan sampai urutan panggung selesai,
  // jadi tidak ada lagi agen yang "sudah selesai" padahal masih di luar / belum sampai meja.
  // Jatah jalan dibuat lega karena agen bisa sedang jauh (kolam, perpustakaan, ruang PS, bahkan rumahnya):
  // di kantor 3D agen yang dipanggil langsung putar balik ke meja & bergegas, dan wajib duduk
  // bekerja minimal ±3,5 detik sebelum boleh melapor — ritme ini berlaku untuk SEMUA agen.
  const STEP_MS = 12000;
  const [seqRunning,setSeqRunning]=useState(false);
  const [phase,setPhase]=useState(0);
  const [waitSec,setWaitSec]=useState(0);
  const pendingProjectRef = useRef<number|null>(null);
  const stepStartRef = useRef(0);
  const PHASE_LABELS = ["🚶 Dipanggil — bergegas ke mejanya dulu…","💻 Sudah sampai meja — lagi ngerjain, tunggu sebentar ya…","📣 Lapor — tugasnya selesai, agen berikutnya dipanggil"];

  const list = useQuery({ queryKey:["projects"], queryFn:()=>api.listProjects({limit:50}) });
  const projects = list.data?.projects ?? [];
  const selected = useMemo(()=> projects.find(p=>p.id===selectedId) ?? projects[0] ?? null,[projects,selectedId]);
  selectedIdRef.current = selected?.id ?? null;
  const onStudioStatus = (s:{phase:string; sig:string})=>{ const pid = selectedIdRef.current; if(!pid) return; setStudioInfo(prev=> (prev && prev.pid===pid && prev.phase===s.phase && prev.sig===s.sig) ? prev : { pid, phase:s.phase, sig:s.sig }); };
  useEffect(()=>{ if(selected) setRefEdit(selected.referenceUrl||""); },[selected?.id, selected?.referenceUrl]);

  const create = useMutation({
    mutationFn: async()=> await api.createProject({ title:title.trim(), prompt:prompt.trim(), style, ratio, targetDurationSec, language, voiceName, referenceUrl:referenceUrl.trim(), uploadPlatform }),
    onSuccess:(data)=>{ pendingProjectRef.current = data.project.id; qc.invalidateQueries({queryKey:["projects"]}); },
    onError:()=>{ setSeqRunning(false); setLiveIdx(-1); setError("Gagal menjalankan agen. Coba lagi ya."); }
  });
  const del = useMutation({ mutationFn: async(id:number)=> await api.deleteProject({id}), onSuccess:()=>qc.invalidateQueries({queryKey:["projects"]}), onError:()=>{} });
  const dup = useMutation({ mutationFn: async(id:number)=> await api.duplicateProject({id}), onSuccess:(d)=>{ qc.invalidateQueries({queryKey:["projects"]}); setSelectedId(d.project.id); }, onError:()=>{} });
  const updRef = useMutation({ mutationFn: async()=> await api.updateReference({ id:selected!.id, referenceUrl:refEdit.trim() }), onSuccess:()=>qc.invalidateQueries({queryKey:["projects"]}), onError:()=>{} });
  const setStatus = useMutation({ mutationFn: async(s:"Menunggu Pengecekan"|"Sudah Dicek — Siap Upload"|"Sudah Diupload")=> await api.setUploadStatus({ id:selected!.id, uploadStatus:s }), onSuccess:()=>qc.invalidateQueries({queryKey:["projects"]}), onError:()=>{} });
  const voiceSettings = useQuery({ queryKey:["voiceSettings"], queryFn:()=>api.getVoiceSettings({}) });
  // Panel Otak: key API gratis para agen teks (Gemini / Groq) — ditempel
  // sendiri oleh pengguna, pola sama seperti key ElevenLabs.
  const brainSettings = useQuery({ queryKey:["brainSettings"], queryFn:()=>api.getBrainSettings({}) });
  const [geminiKeyInput,setGeminiKeyInput]=useState("");
  const [groqKeyInput,setGroqKeyInput]=useState("");
  const [brainMsg,setBrainMsg]=useState<{p:string;t:string}|null>(null);
  const [brainError,setBrainError]=useState<{p:string;t:string}|null>(null);
  const saveBrain = useMutation({ mutationFn: async(v:{provider:"gemini"|"groq";apiKey:string})=> await api.saveBrainKey(v), onSuccess:(res,v)=>{ if(res.connected){ setBrainMsg({p:v.provider,t:res.message}); setBrainError(null); if(v.provider==="gemini") setGeminiKeyInput(""); else setGroqKeyInput(""); } else { setBrainError({p:v.provider,t:res.message}); setBrainMsg(null); } qc.invalidateQueries({queryKey:["brainSettings"]}); }, onError:()=>setBrainError({p:"",t:"Gagal menyimpan key. Coba lagi ya."}) });
  const clearBrain = useMutation({ mutationFn: async(p:"gemini"|"groq")=> await api.clearBrainKey({ provider:p }), onSuccess:()=>{ setBrainMsg(null); qc.invalidateQueries({queryKey:["brainSettings"]}); }, onError:()=>{} });
  function submitBrainKey(provider:"gemini"|"groq"){ setBrainError(null); const k = (provider==="gemini" ? geminiKeyInput : groqKeyInput).trim(); if(k.length < 10){ setBrainError({ p:provider, t:"Tempel API key-nya dulu ya." }); return; } saveBrain.mutate({ provider, apiKey:k }); }
  const saveKey = useMutation({ mutationFn: async(k:string)=> await api.saveElevenLabsKey({ apiKey:k }), onSuccess:(res)=>{ setKeyMsg(res.message); setApiKeyInput(""); narrFailedRef.current=""; setNarrError(""); qc.invalidateQueries({queryKey:["voiceSettings"]}); }, onError:()=>setKeyMsg("Gagal menyimpan key. Coba lagi ya.") });
  const clearKey = useMutation({ mutationFn: async()=> await api.clearElevenLabsKey({}), onSuccess:()=>{ setKeyMsg(""); narrFailedRef.current=""; qc.invalidateQueries({queryKey:["voiceSettings"]}); }, onError:()=>{} });
  function submitKey(){ setKeyError(""); const k = apiKeyInput.trim(); if(k.length < 10){ setKeyError("Tempel API key ElevenLabs-nya dulu ya — biasanya diawali \"sk_\"."); return; } saveKey.mutate(k); }

  // Mesin urutan panggung: satu agen tampil ±8 detik (jalan ke meja → kerja → lapor).
  // Agen terakhir (Ilham) tetap "bekerja" kalau jawaban server belum datang;
  // hasil baru dibuka setelah server selesai DAN urutan panggung tuntas.
  useEffect(()=>{
    if(!seqRunning) return;
    stepStartRef.current = Date.now(); setPhase(0);
    const iv = window.setInterval(()=>{
      const elapsed = Date.now() - stepStartRef.current;
      const waitingServer = liveIdx >= 6 && pendingProjectRef.current == null;
      setPhase(waitingServer && elapsed >= STEP_MS ? 1 : elapsed < 5000 ? 0 : elapsed < STEP_MS - 1800 ? 1 : 2);
      // Penanda hidup saat menunggu server: angka detik yang terus naik membuktikan prosesnya
      // TIDAK berhenti/macet di langkah terakhir — server memang sedang menyusun scene.
      setWaitSec(waitingServer ? Math.floor(elapsed / 1000) : 0);
      if(elapsed >= STEP_MS){
        if(liveIdx < 6){ setLiveIdx(liveIdx + 1); stepStartRef.current = Date.now(); setPhase(0); }
        else if(pendingProjectRef.current != null){
          const pid = pendingProjectRef.current; pendingProjectRef.current = null;
          window.clearInterval(iv);
          setLiveIdx(8);
          setTimeout(()=>{ setSelectedId(pid); setSeqRunning(false); setLiveIdx(-1); scrollToId("hasil"); }, 1800);
        }
      }
    }, 250);
    return ()=>window.clearInterval(iv);
  },[seqRunning, liveIdx]);

  useEffect(()=>{ if(!seqRunning) setWaitSec(0); },[seqRunning]);

  // Gambar/audio EFEKTIF proyek terpilih: hasil live dari aksi generate menimpa
  // data query, jadi panel status, kartu scene & studio selalu seia sekata.
  const effImages = selected ? (liveImages[selected.id] ?? selected.sceneImages) : [];
  const effAudios = selected ? (liveAudios[selected.id] ?? selected.sceneAudios) : [];

  // Mesin generate gambar otomatis: jalan sendiri setiap proyek yang tampil
  // masih punya scene tanpa gambar asli. Berhenti saat semua scene bergambar,
  // saat pengguna menekan Berhenti, atau saat proyek berganti.
  useEffect(()=>{
    if(!selected || seqRunning) return;
    const pid = selected.id;
    const total = selected.scenes.length;
    const missing = effImages.filter(u=>!u).length;
    if(total===0 || missing===0){ if(imgGenRunningRef.current===pid){ imgGenRunningRef.current=null; setImgGen(null); } return; }
    if(imgGenRunningRef.current===pid) return;
    if(imgGenFailedRef.current===`${pid}:${missing}`) return; // batch sebelumnya gagal di titik ini — jangan mengulang otomatis tanpa henti
    imgGenRunningRef.current = pid;
    imgGenCancelRef.current = false;
    setImgStoppedFor(null);
    setImgGen({ projectId: pid, done: total - missing, total });
    (async()=>{
      let remaining = missing;
      let failed = false;
      let emptyStreak = 0;
      // Tunggu sabar antar-batch: mesin gambar gratis (Pollinations) berbatas
      // ±1 gambar/45 detik untuk anonim — kena antre BUKAN kegagalan. Platform
      // menunggu 45 detik (dengan hitung mundur yang terlihat) lalu mencoba
      // lagi, sampai 6 kali antre berturut-turut sebelum menyerah.
      const patientWait = async(sec:number):Promise<boolean>=>{
        for(let s=sec; s>0; s--){
          if(imgGenCancelRef.current || imgGenRunningRef.current!==pid){ setImgWait(0); return false; }
          setImgWait(s);
          await new Promise(r=>setTimeout(r,1000));
        }
        setImgWait(0);
        return !imgGenCancelRef.current && imgGenRunningRef.current===pid;
      };
      while(!imgGenCancelRef.current && remaining > 0 && imgGenRunningRef.current===pid){
        let res: Awaited<ReturnType<typeof api.generateSceneImages>> | null = null;
        try{ res = await api.generateSceneImages({ projectId: pid, batch: 2 }); }catch{ res = null; }
        if(res){
          setLiveImages(prev=>({ ...prev, [pid]: res.images }));
          remaining = res.remaining;
          setImgGen({ projectId: pid, done: res.total - res.remaining, total: res.total });
          if(res.generated > 0){ emptyStreak = 0; continue; }
        }
        if(remaining <= 0) break;
        emptyStreak++;
        if(emptyStreak > 6){ failed = true; break; }
        if(!(await patientWait(45))) break;
      }
      if(failed) imgGenFailedRef.current = `${pid}:${remaining}`;
      if(imgGenRunningRef.current===pid){ imgGenRunningRef.current=null; setImgGen(null); }
      setImgWait(0);
      qc.invalidateQueries({queryKey:["projects"]});
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selected?.id, effImages, seqRunning]);
  function stopImgGen(){ imgGenCancelRef.current = true; imgGenRunningRef.current = null; if(imgGen) setImgStoppedFor(imgGen.projectId); setImgGen(null); }
  function restartImgGen(){ if(!selected) return; imgGenFailedRef.current = ""; imgGenRunningRef.current = null; imgGenCancelRef.current = false; setImgStoppedFor(null); setImgGen(null); qc.invalidateQueries({queryKey:["projects"]}); }

  // Mesin generate narasi Janu otomatis: jalan sendiri begitu API key
  // ElevenLabs pengguna terhubung & suara Janu ketemu, untuk proyek yang
  // tampil dan masih punya scene tanpa audio. Error dari ElevenLabs (kredit
  // habis / key dicabut) menghentikan putaran dan ditampilkan apa adanya.
  useEffect(()=>{
    if(!selected || seqRunning) return;
    const vs = voiceSettings.data;
    if(!vs?.connected || !vs.voiceFound) return;
    const pid = selected.id;
    const total = selected.scenes.length;
    const missing = effAudios.filter(u=>!u).length;
    if(total===0 || missing===0){ if(narrRunningRef.current===pid){ narrRunningRef.current=null; setNarrGen(null); } return; }
    if(narrRunningRef.current===pid) return;
    if(narrFailedRef.current.startsWith(`${pid}:`)) return;
    narrRunningRef.current = pid;
    narrCancelRef.current = false;
    setNarrStoppedFor(null);
    setNarrError("");
    setNarrGen({ projectId: pid, done: total - missing, total });
    (async()=>{
      let remaining = missing;
      let err = "";
      while(!narrCancelRef.current && remaining > 0 && narrRunningRef.current===pid){
        try{
          const res = await api.generateNarration({ projectId: pid, batch: 2 });
          setLiveAudios(prev=>({ ...prev, [pid]: res.audios }));
          remaining = res.remaining;
          setNarrGen({ projectId: pid, done: res.total - res.remaining, total: res.total });
          if(res.error){ err = res.error; break; }
          if(res.generated===0 && res.remaining>0){ err = "Generate narasi berhenti tanpa hasil."; break; }
        }catch{ err = "Gagal menghubungi server untuk generate narasi Janu."; break; }
      }
      if(err){ narrFailedRef.current = `${pid}:${err}`; setNarrError(err); }
      if(narrRunningRef.current===pid){ narrRunningRef.current=null; setNarrGen(null); }
      qc.invalidateQueries({queryKey:["projects"]});
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selected?.id, effAudios, seqRunning, voiceSettings.data?.connected, voiceSettings.data?.voiceFound]);
  function stopNarrGen(){ narrCancelRef.current = true; narrRunningRef.current = null; if(narrGen) setNarrStoppedFor(narrGen.projectId); setNarrGen(null); }
  function restartNarrGen(){ narrFailedRef.current = ""; setNarrError(""); narrRunningRef.current = null; narrCancelRef.current = false; setNarrStoppedFor(null); setNarrGen(null); qc.invalidateQueries({queryKey:["projects"]}); }

  const running = seqRunning;
  // ── KEMAJUAN ASLI proyek terpilih ──────────────────────────────────────────
  // Status agen TIDAK lagi ditebak dari urutan panggung / status upload saja:
  // Fajri (gambar) selesai hanya bila SEMUA scene benar-benar sudah bergambar
  // asli; Rifai (suara) selesai hanya bila SEMUA scene benar-benar sudah punya
  // audio narasi ElevenLabs (generate otomatis suara bawaan / unggahan manual);
  // Jundi (perakit) selesai hanya bila Studio Rakit Video benar-benar sudah
  // merakit video untuk isi TERKINI (tanda tangan isinya sama). Selama
  // pekerjaan aslinya masih berjalan, agennya tampil AKTIF — di kantor 3D ia
  // duduk bekerja di mejanya; begitu output nyatanya ada, barulah ia selesai.
  const selImgTotal = selected ? selected.scenes.length : 0;
  const selImgDone = selected ? selected.scenes.filter((_,i)=> !!sceneImages[`${selected.id}:${i}`] || !!effImages[i]).length : 0;
  const selAutoAudioCount = effAudios.filter(u=>!!u).length;
  const selAudioCount = selected ? selected.scenes.filter((_,i)=> !!sceneAudios[`${selected.id}:${i}`] || !!effAudios[i]).length : 0;
  const imagesComplete = !!selected && selImgTotal>0 && selImgDone>=selImgTotal;
  const audioComplete = !!selected && selImgTotal>0 && selAudioCount>=selImgTotal;
  const canAutoNarrate = !!voiceSettings.data?.connected && !!voiceSettings.data?.voiceFound;
  const imgStalled = !!selected && !imagesComplete && imgGen===null && (imgGenFailedRef.current.startsWith(`${selected.id}:`) || imgStoppedFor===selected.id);
  const narrStalled = !!selected && !audioComplete && narrGen===null && (!!narrError || narrStoppedFor===selected.id);
  const coverImg = selected ? (selected.scenes.map((_,i)=> sceneImages[`${selected.id}:${i}`] || effImages[i]).find(u=>!!u) ?? "") : "";
  const allScenesImaged = imagesComplete;
  // Narasi dianggap "tuntas" untuk perakitan otomatis hanya bila semua scene
  // memang sudah bersuara ElevenLabs, ATAU memang tidak bisa digenerate
  // otomatis (key belum dipasang / tidak ada suara bawaan yang bisa dipilih).
  // Error di tengah jalan BUKAN tuntas — video tidak boleh terakit diam-diam
  // memakai suara browser padahal narasinya belum jadi.
  const narrationSettled = !canAutoNarrate || audioComplete;
  const autoAssemble = allScenesImaged && narrationSettled;
  const contentSig = selected ? `${selected.title}|${selImgTotal}|${selImgDone}|${selAudioCount}` : "";
  const jundiDone = !!selected && studioInfo!==null && studioInfo.pid===selected.id && studioInfo.phase==="done" && studioInfo.sig===contentSig;
  const studioRendering = !!selected && studioInfo!==null && studioInfo.pid===selected.id && studioInfo.phase==="rendering";
  const agentState = (i:number): "done"|"active"|"idle" => {
    if(running) return i===0||i<liveIdx ? "done" : i===liveIdx ? "active" : "idle";
    if(liveIdx===8) return "done";
    if(!selected) return i===0 ? "active" : "idle";
    switch(i){
      case 0: case 1: case 4: case 6: return "done"; // paket teks (master prompt, skrip, scene & timestamp, caption) memang sudah ada di proyek
      case 2: return audioComplete ? "done" : (canAutoNarrate && !narrStalled) ? "active" : "idle"; // Rifai — selesai hanya bila semua scene sudah bersuara
      case 3: return imagesComplete ? "done" : imgStalled ? "idle" : "active"; // Fajri — selesai hanya bila semua scene sudah bergambar asli
      case 5: return jundiDone ? "done" : (studioRendering || autoAssemble) ? "active" : "idle"; // Jundi — selesai hanya bila video isi terkini sudah terakit
      case 7: return jundiDone ? "done" : "idle"; // Siti — pengecekan agen berlaku atas video yang sudah terakit
      case 8: return selected.uploadStatus!=="Menunggu Pengecekan" ? "done" : jundiDone ? "active" : "idle"; // Sri — paket upload siap; tuntas saat pengguna menandai sudah dicek / diupload
      default: return "idle";
    }
  };
  const doneCount = AGENTS.filter((_,i)=>agentState(i)==="done").length;
  const activeAgent = AGENTS.find((_,i)=>agentState(i)==="active");
  const activeIdx = AGENTS.findIndex((_,i)=>agentState(i)==="active");
  // Teks tugas ASLI untuk balon kantor 3D & baris "Sekarang:" — menyebut angka
  // kemajuan sebenarnya, bukan teks tugas umum.
  const activeTaskText = !selected || running ? (activeAgent?.task ?? "") :
    activeIdx===3 ? `Membuat gambar asli tiap scene — baru ${selImgDone}/${selImgTotal} scene yang bergambar (Pollinations)` :
    activeIdx===2 ? `Menggenerate narasi ElevenLabs — baru ${selAudioCount}/${selImgTotal} scene yang bersuara` :
    activeIdx===5 ? (studioRendering ? "Merakit video hasil akhir — gambar + suara digabung jadi satu file" : "Menyiapkan perakitan video hasil akhir") :
    activeIdx===8 ? "Sampul & paket upload sudah siap — menunggu kamu mengecek hasilnya (Langkah 8)" :
    (activeAgent?.task ?? "");
  // "Live" untuk kantor 3D = ada pekerjaan ASLI yang sedang berjalan saat ini
  // juga (panggung awal, Fajri menggambar, Rifai menggenerate, Jundi merakit).
  // Selama live, agen aktif TIDAK dilepas dari mejanya oleh mekanisme santai
  // kantor — ia tetap duduk bekerja sampai pekerjaan aslinya benar-benar usai.
  const realWorkLive = running || (imgGen!==null && imgGen.projectId===selected?.id) || (narrGen!==null && narrGen.projectId===selected?.id) || studioRendering;

  function submit(){ setError(""); if(!title.trim()){ setError("Isi judul videonya dulu ya."); scrollToId("buat"); return; } if(prompt.trim().length<10){ setError("Tulis prompt topiknya minimal 10 karakter, biar para agen paham mau bikin cerita apa."); scrollToId("buat"); return; } pendingProjectRef.current = null; setSeqRunning(true); setLiveIdx(0); scrollToId("proses"); create.mutate(); }
  function useTemplate(t:(typeof TEMPLATES)[number]){ setTitle(t.title); setPrompt(t.prompt); scrollToId("buat"); }
  async function copyText(label:string,text:string){ try{ await navigator.clipboard.writeText(text); setCopied(label); setTimeout(()=>setCopied(""),1600);}catch{} }
  const dur = DURATIONS.find(d=>d.sec===targetDurationSec) ?? DURATIONS[2]!;
  const visibleScenes = selected ? (showAllScenes ? selected.scenes : selected.scenes.slice(0,8)) : [];
  // selImgDone / selImgTotal / selAudioCount / selAutoAudioCount / coverImg /
  // allScenesImaged / narrationSettled / autoAssemble sekarang dihitung SEKALI
  // di blok "KEMAJUAN ASLI" di atas (sebelum agentState), supaya status agen,
  // panel Hasil, dan Studio Rakit Video selalu memakai angka yang sama.

  // Roster otak tiap agen untuk panel Otak: agen teks berbagi satu otak
  // (Gemini/Groq key pengguna, cadangan mesin lokal), Rifai = ElevenLabs Janu,
  // Fajri = Pollinations, sisanya mesin platform sendiri.
  const bsData = brainSettings.data;
  const textBrainName = bsData?.geminiConnected ? "Google Gemini — free tier (key kamu)" : bsData?.groqConnected ? "Groq — free tier (key kamu)" : "Mesin cerita platform (lokal)";
  const textBrainStatus = (bsData?.geminiConnected || bsData?.groqConnected) ? "Terhubung ✓" : "Mode lokal — pasang key di bawah biar ditulis AI beneran";
  const BRAINS: { brain: string; status: string }[] = [
    { brain: textBrainName, status: textBrainStatus },
    { brain: textBrainName, status: textBrainStatus },
    { brain: "ElevenLabs — suara bawaan paket gratis (key kamu)", status: voiceSettings.data?.voiceFound ? `Terhubung ✓ — suara narasi: "${voiceSettings.data.voiceName}"` : voiceSettings.data?.connected ? "Key terpasang, tapi belum ada suara bawaan yang bisa dipilih" : "Belum dipasang — tempel key-nya di bawah" },
    { brain: "Pollinations — gratis, tanpa key (+ cadangan Openverse)", status: "Aktif ✓ — antre sabar ±1 gambar/45 detik" },
    { brain: textBrainName, status: textBrainStatus },
    { brain: "Studio Rakit Video — mesin perakit di perangkatmu", status: "Aktif ✓" },
    { brain: textBrainName, status: textBrainStatus },
    { brain: "Mesin pemeriksa platform", status: "Aktif ✓" },
    { brain: "Mesin sampul & paket upload platform", status: "Aktif ✓" },
  ];

  const navBtn = "shrink-0 rounded-full px-3.5 py-2 text-xs font-bold bg-[var(--surface)] border border-[var(--border)] min-h-[40px]";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] overflow-x-clip" style={{fontFamily:"'Plus Jakarta Sans',system-ui,sans-serif"}}>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-[1600px] px-5 pb-28 pt-6 sm:px-10 sm:pb-16 sm:pt-10 lg:px-16">
        <header>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] shadow-lg shadow-emerald-500/25 sm:h-12 sm:w-12" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-6 w-6 sm:h-7 sm:w-7" fill="none" aria-hidden>
                <path d="M8.5 5.75v12.5c0 .83.9 1.34 1.6.9l10-6.25a1.04 1.04 0 0 0 0-1.8l-10-6.25c-.7-.44-1.6.07-1.6.9Z" fill="#fff" />
              </svg>
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold leading-tight sm:text-4xl">Sapek Sapek Video</h1>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-[var(--accent)]"><span className="live-dot inline-block h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />PLATFORM MULTI-AGEN • LIVE</p>
            </div>
          </div>
          <p className="mt-4 text-base font-bold leading-snug sm:text-xl">Satu Topik, Sembilan Agen Bekerja</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)] sm:max-w-2xl sm:text-[15px]">Topik apa pun jadi paket video: master prompt → scene → naskah → voice over → gambar → rakit → cek → upload. Sampai ±10 menit.</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-3.5 py-2 text-xs font-bold">{projects.length} Video</span>
            <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-3.5 py-2 text-xs font-bold">{fmt(list.data?.totalDuration ?? 0)} Total Durasi</span>
            <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-3.5 py-2 text-xs font-bold">{dur.label} • {dur.scenes} scene dipilih</span>
          </div>
        </header>

        <nav aria-label="Navigasi halaman" className="sticky top-0 z-30 -mx-5 mt-6 border-b border-[var(--border)] bg-[var(--bg)]/90 px-5 py-3 backdrop-blur sm:-mx-10 sm:px-10 lg:-mx-16 lg:px-16">
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto">
            <button onClick={()=>scrollToId("buat")} className={navBtn}>✏️ Buat</button>
            <button onClick={()=>scrollToId("proses")} className={navBtn}>⚡ Proses Agen{running ? " • Live" : ""}</button>
            <button onClick={()=>{ setShowBrains(true); scrollToId("otak"); }} className={navBtn}>🧠 Otak Agen</button>
            {selected && <button onClick={()=>scrollToId("hasil")} className={navBtn}>🎬 Hasil</button>}
            <button onClick={()=>scrollToId("koleksi")} className={navBtn}>🗂️ Koleksi ({projects.length})</button>
          </div>
        </nav>

        <div className="mt-8 flex w-full min-w-0 flex-col gap-8 lg:mt-10 lg:gap-10">
          <section id="proses" className="w-full min-w-0 max-w-full scroll-mt-20 rounded-2xl bg-[#0A0F0D] border border-[var(--border)] p-6 text-white sm:rounded-3xl sm:p-9">
            <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-[15px] font-extrabold sm:text-base"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${running?"live-dot bg-emerald-400":"bg-zinc-600"}`} /> Pipeline Multi-Agen — LIVE</h2><span className="shrink-0 text-[10px] font-bold tracking-widest text-zinc-400">{running?"● BEKERJA":selected?(doneCount>=9?"○ SELESAI":activeAgent?"● BEKERJA":"● MENUNGGU CEK KAMU"):"○ MENUNGGU"}</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={9} aria-label="Kemajuan agen">
              <div className="h-full rounded-full bg-emerald-400 transition-all duration-700" style={{width:`${Math.round(doneCount/9*100)}%`}} />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-zinc-400 sm:text-[13px]">{doneCount}/9 langkah selesai{activeAgent ? <> • Sekarang: <b className="text-amber-300">{activeAgent.char} — {activeAgent.name}</b>{running ? <> • <span className="text-zinc-200">{PHASE_LABELS[phase]}</span>{waitSec >= 12 ? <span className="text-zinc-400"> • Server masih menyusun scene — sudah {waitSec} detik; video yang panjang memang butuh waktu lebih lama, prosesnya tetap jalan kok.</span> : ""}</> : ""}</> : ""}{selected && !running ? <> • <span className="text-zinc-200">Kemajuan asli: gambar {selImgDone}/{selImgTotal} scene • narasi {selAudioCount}/{selImgTotal} scene • video {jundiDone ? "sudah terakit ✓" : studioRendering ? "sedang dirakit…" : "belum terakit"}</span>{!audioComplete && !canAutoNarrate ? <span> • Rifai belum bisa bekerja: pasang API key ElevenLabs (panel Otak Agen / Suara Narasi) supaya narasinya digenerate beneran, bukan suara browser.</span> : ""}{narrError ? <span className="text-red-300"> • Narasi berhenti: {narrError}</span> : ""}</> : ""}</p>
            {/* KANTOR 3D AGEN — diadaptasi dari konsep "Ruang · Hermes 3D Virtual Office" (GitHub yugienugraha/ruang, lisensi MIT) sebagai acuan visual & perilaku, BUKAN menjalankan aplikasi Ruang. Status tiap agen tetap dari pipeline asli platform. */}
            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold tracking-wide text-zinc-300">🏢 AI AGENT MUHAMMAD SAFIQ — KANTOR 3D AGEN</p>
                <span className="shrink-0 text-[10px] font-bold text-zinc-500">9 AGEN • 3D • BISA DIPUTAR</span>
              </div>
              <div className="mt-2.5">
                <Office3D states={AGENTS.map((_, i) => agentState(i))} agents={AGENT3D} activeTask={activeTaskText} activeName={activeAgent ? activeAgent.char : ""} live={realWorkLive} />
              </div>
            </div>
          </section>

          <section id="otak" className="w-full min-w-0 max-w-full scroll-mt-20 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:rounded-3xl sm:p-9">
            <button onClick={()=>setShowBrains(!showBrains)} aria-expanded={showBrains} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className="block font-extrabold">🧠 Otak Para Agen</span>
                <span className="mt-0.5 block truncate text-xs font-semibold text-[var(--dim)]">
                  Gemini {bsData?.geminiConnected ? "✓" : "—"} • Groq {bsData?.groqConnected ? "✓" : "—"} • ElevenLabs {voiceSettings.data?.connected ? "✓" : "—"} • Gambar ✓
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-[var(--surface2)] border border-[var(--border)] px-3.5 py-2 text-xs font-bold">{showBrains ? "Sembunyikan ▲" : "Atur Key ▼"}</span>
            </button>
            {showBrains && (<>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">Tiap agen punya otaknya sendiri. Platform ini <b className="text-[var(--text)]">tidak pernah memakai token Muse</b> saat dipakai. Tiap agen bekerja dengan API gratisnya masing-masing / mesin platform sendiri. Key API ditempel <b className="text-[var(--text)]">oleh kamu sendiri</b> di kolom bawah ini, tersimpan di server platform, dan tidak pernah ditampilkan lagi. Kena batas gratis? Platform <b className="text-[var(--text)]">mengantre &amp; mencoba lagi dengan sabar</b> — bukan gagal langsung.</p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {AGENTS.map((a,i)=>(
                <div key={a.char} className="rounded-xl bg-[var(--surface2)] border border-[var(--border)] p-3.5">
                  <p className="text-sm font-extrabold">{a.icon} {a.char} — {a.name.replace("Agen ","")}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Otak: <b className="text-[var(--text)]">{BRAINS[i]!.brain}</b></p>
                  <p className="mt-0.5 text-xs font-bold text-[var(--accent)]">{BRAINS[i]!.status}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              <div className="rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
                <h3 className="text-sm font-extrabold">✍️ Otak Teks — Google Gemini (free tier)</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Untuk Safiq (master prompt), Cahyo (skrip), Irfan (scene) &amp; Ilham (caption). Buat key gratis di <b className="text-[var(--text)]">aistudio.google.com → Get API Key</b>.</p>
                {bsData?.geminiConnected ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold">Terhubung ✓ • Key {bsData.geminiHint}</p>
                    <button onClick={()=>clearBrain.mutate("gemini")} className="min-h-[36px] rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">Lepas Key</button>
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <label htmlFor="geminikey" className={labelCls}>API KEY GEMINI KAMU</label>
                    <div className="mt-1.5 flex gap-2">
                      <input id="geminikey" type="password" autoComplete="off" {...FIELDS.saveBrainKey.apiKey} value={geminiKeyInput} onChange={e=>setGeminiKeyInput(e.target.value)} placeholder="Tempel API key Gemini (AIza...)" className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)] sm:text-sm" />
                      <button onClick={()=>submitBrainKey("gemini")} disabled={saveBrain.isPending} className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60">{saveBrain.isPending ? "Memeriksa…" : "Pasang"}</button>
                    </div>
                  </div>
                )}
                {brainError?.p==="gemini" && <p className="mt-2 text-xs font-bold text-red-500 dark:text-red-400">{brainError.t}</p>}
                {brainMsg?.p==="gemini" && <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{brainMsg.t}</p>}
              </div>

              <div className="rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
                <h3 className="text-sm font-extrabold">⚡ Otak Teks — Groq (free tier)</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Cadangan/pilihan lain otak teks yang sama — cepat &amp; gratis ±200 ribu token/hari. Buat key gratis di <b className="text-[var(--text)]">console.groq.com → API Keys</b>.</p>
                {bsData?.groqConnected ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold">Terhubung ✓ • Key {bsData.groqHint}</p>
                    <button onClick={()=>clearBrain.mutate("groq")} className="min-h-[36px] rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">Lepas Key</button>
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <label htmlFor="groqkey" className={labelCls}>API KEY GROQ KAMU</label>
                    <div className="mt-1.5 flex gap-2">
                      <input id="groqkey" type="password" autoComplete="off" {...FIELDS.saveBrainKey.apiKey} value={groqKeyInput} onChange={e=>setGroqKeyInput(e.target.value)} placeholder="Tempel API key Groq (gsk_...)" className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)] sm:text-sm" />
                      <button onClick={()=>submitBrainKey("groq")} disabled={saveBrain.isPending} className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60">{saveBrain.isPending ? "Memeriksa…" : "Pasang"}</button>
                    </div>
                  </div>
                )}
                {brainError?.p==="groq" && <p className="mt-2 text-xs font-bold text-red-500 dark:text-red-400">{brainError.t}</p>}
                {brainMsg?.p==="groq" && <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{brainMsg.t}</p>}
              </div>

              <div className="rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
                <h3 className="text-sm font-extrabold">🎙️ Otak Suara — ElevenLabs (Rifai)</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Rifai, agen pengisi suara, memakai key ini untuk narasi. Paket gratis ElevenLabs <b className="text-[var(--text)]">menolak suara library (seperti Janu) lewat API — ditolak 402</b> — jadi Rifai memakai <b className="text-[var(--text)]">suara bawaan ElevenLabs</b> yang diizinkan paket gratis, dipilih otomatis (diutamakan suara cowok narator yang tenang). Gratis ±10.000 kredit/bulan; buat key di elevenlabs.io → API Keys (izin Text to Speech + Voices: Read).</p>
                {voiceSettings.data?.connected ? (
                  <div className="mt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold">Terhubung ✓ • Key {voiceSettings.data.keyHint}{voiceSettings.data.voiceFound ? <> • Suara narasi: {voiceSettings.data.voiceName}</> : <> • <span className="text-red-500 dark:text-red-400">Suara bawaan belum terpilih</span></>}</p>
                      <button onClick={()=>clearKey.mutate()} className="min-h-[36px] shrink-0 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">Lepas Key</button>
                    </div>
                    {keyMsg && <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">{keyMsg}</p>}
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <label htmlFor="elevenkey2" className={labelCls}>API KEY ELEVENLABS KAMU</label>
                    <div className="mt-1.5 flex gap-2">
                      <input id="elevenkey2" type="password" autoComplete="off" {...FIELDS.saveElevenLabsKey.apiKey} value={apiKeyInput} onChange={e=>setApiKeyInput(e.target.value)} placeholder="Tempel API key di sini (sk_...)" className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)] sm:text-sm" />
                      <button onClick={submitKey} disabled={saveKey.isPending} className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60">{saveKey.isPending ? "Memeriksa…" : "Pasang"}</button>
                    </div>
                    {keyError && <p className="mt-2 text-xs font-bold text-red-500 dark:text-red-400">{keyError}</p>}
                    {keyMsg && <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{keyMsg}</p>}
                  </div>
                )}
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--dim)]">Fajri (gambar) tidak butuh key — Pollinations gratis tanpa key. Jundi, Siti &amp; Sri memakai mesin platform sendiri, juga tanpa key.</p>
              </div>
            </div>
            </>)}
          </section>

          <section id="buat" className="w-full min-w-0 max-w-full scroll-mt-20 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:rounded-3xl sm:p-9">
            <h2 className="font-extrabold">👤 Langkah 1 — Prompt Topik Kamu</h2>
            <label htmlFor="title" className={`${labelCls} mt-5`}>JUDUL VIDEO</label>
            <input id="title" {...FIELDS.createProject.title} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Contoh: Investor Diam-Diam Punya 10 Miliar" className={inputCls} />
            <label htmlFor="prompt" className={`${labelCls} mt-5`}>PROMPT TOPIK / CERITA</label>
            <textarea id="prompt" {...FIELDS.createProject.prompt} value={prompt} onChange={e=>setPrompt(e.target.value)} rows={4} placeholder="Tulis topik apa pun... tokohnya siapa, alurnya bagaimana, pesan akhirnya apa." className={`${inputCls} resize-none leading-relaxed`} />

            <p className={`${labelCls} mt-5`}>CONTOH TOPIK — GESER & KETUK</p>
            <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:-mx-7 sm:px-7">
              {TEMPLATES.map(t=> <button key={t.label} onClick={()=>useTemplate(t)} className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full bg-[var(--surface2)] border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">{t.label}</button>)}
            </div>

            <div className="mt-5">
              <p className={labelCls}>⏱️ DURASI — 1 SCENE = ±5 DETIK</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2.5">{DURATIONS.map(d=> <button key={d.sec} onClick={()=>setTargetDurationSec(d.sec)} aria-label={`Durasi ${d.label}`} className={`min-h-[52px] rounded-xl px-2 py-2.5 text-xs font-bold border ${targetDurationSec===d.sec?"bg-[var(--accent)] text-white border-transparent":"bg-[var(--surface2)] border-[var(--border)]"}`}>{d.label}<br/><span className="font-normal opacity-80">{d.scenes} scene</span></button>)}</div>
            </div>

            <div className="mt-5">
              <p className={labelCls}>GAYA GAMBAR</p>
              <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:-mx-7 sm:flex-wrap sm:px-7">{STYLES.map(s=> <button key={s} onClick={()=>setStyle(s)} aria-label={`Gaya ${s}`} className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-bold border ${style===s?"bg-[var(--accent)] text-white border-transparent":"bg-[var(--surface2)] border-[var(--border)]"}`}>{s}</button>)}</div>
            </div>

            <button onClick={()=>setShowAdvanced(!showAdvanced)} aria-expanded={showAdvanced} className="mt-6 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl bg-[var(--surface2)] border border-[var(--border)] px-4 py-3 text-sm font-bold">
              <span className="shrink-0">⚙️ Pengaturan lainnya</span><span className="truncate text-xs font-semibold text-[var(--dim)]">{ratio} • {uploadPlatform} • {voiceName.split(" — ")[0]} {showAdvanced ? "▲" : "▼"}</span>
            </button>
            {showAdvanced && (
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="ref" className={labelCls}>🔗 LINK REFERENSI GAYA VIDEO (OPSIONAL)</label>
                  <input id="ref" {...FIELDS.createProject.referenceUrl} value={referenceUrl} onChange={e=>setReferenceUrl(e.target.value)} placeholder="Tempel link referensi gayanya di sini... boleh diisi nanti" className={`${inputCls} border-dashed`} />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div><p className={labelCls}>RASIO</p><div className="mt-2 flex gap-2">{RATIOS.map(r=> <button key={r} onClick={()=>setRatio(r)} aria-label={`Rasio ${r}`} className={`min-h-[44px] flex-1 rounded-xl px-3 py-2.5 text-xs font-bold border ${ratio===r?"bg-[var(--accent)] text-white border-transparent":"bg-[var(--surface2)] border-[var(--border)]"}`}>{r}</button>)}</div></div>
                  <div><p className={labelCls}>TUJUAN UPLOAD</p><div className="mt-2 flex flex-wrap gap-2">{PLATFORMS.map(p=> <button key={p} onClick={()=>setUploadPlatform(p)} aria-label={`Platform ${p}`} className={`min-h-[44px] rounded-xl px-3 py-2.5 text-xs font-bold border ${uploadPlatform===p?"bg-[var(--accent)] text-white border-transparent":"bg-[var(--surface2)] border-[var(--border)]"}`}>{p}</button>)}</div></div>
                </div>
                <div>
                  <label htmlFor="voice" className={labelCls}>🎙️ SUARA VO — ELEVENLABS</label>
                  <select id="voice" value={voiceName} onChange={e=>setVoiceName(e.target.value)} className={inputCls}>{VOICES.map(v=><option key={v}>{v}</option>)}</select>
                  <p className="mt-1 text-[11px] text-[var(--dim)]">Narasi otomatis memakai suara bawaan ElevenLabs yang diizinkan paket gratis (nama suaranya tampil di panel Suara Narasi pada Hasil) — suara library seperti Janu ditolak API paket gratis. ElevenLabs gratis 10.000 kredit untuk mulai.</p>
                </div>
                <div>
                  <label htmlFor="lang" className={labelCls}>BAHASA NASKAH</label>
                  <select id="lang" value={language} onChange={e=>setLanguage(e.target.value)} className={inputCls}><option>Bahasa Indonesia</option><option>English</option></select>
                </div>
              </div>
            )}
            {error && <p className="mt-3 rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2.5 text-sm text-red-500 dark:text-red-400">{error}</p>}
            <button onClick={submit} disabled={running} className="mt-5 hidden min-h-[52px] w-full rounded-2xl bg-[var(--accent)] py-3.5 text-base font-extrabold text-white disabled:opacity-60 sm:block">{running ? "● LIVE — Para Agen Sedang Bekerja..." : `▶  Jalankan 9 Agen — Buat Video ${dur.label} (${dur.scenes} Scene)`}</button>
            <p className="mt-3 text-center text-xs text-[var(--dim)] sm:hidden">Tombol buat ada di bawah layar — selalu gampang dijangkau jempol.</p>
          </section>

        </div>

        {selected && (
          <section id="hasil" className="mt-8 w-full min-w-0 max-w-full scroll-mt-20 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:mt-10 sm:rounded-3xl sm:p-9">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[11px] font-bold tracking-widest text-[var(--accent)]">HASIL PIPELINE — SIAP DICEK (LANGKAH 8)</p><h2 className="mt-1 break-words text-lg font-extrabold leading-snug sm:text-xl">{selected.title}</h2><p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{selected.style} • {selected.ratio} • {selected.sceneCount} scene • {fmt(selected.durationSec)} • VO: {selected.voiceName} • Upload ke: {selected.uploadPlatform} • Status: <b className="text-[var(--text)]">{selected.uploadStatus}</b></p></div>
              <div className="flex gap-2"><button onClick={()=>dup.mutate(selected.id)} className="min-h-[44px] rounded-xl bg-[var(--surface2)] border border-[var(--border)] px-3.5 py-2.5 text-xs font-bold">Duplikat</button><button onClick={()=>del.mutate(selected.id)} className="min-h-[44px] rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs font-bold text-red-500 dark:text-red-400">Hapus</button></div>
            </div>

            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface2)] p-4 sm:p-5" role="status" aria-label="Status gambar dan audio hasil akhir">
              {imgGen && imgGen.projectId===selected.id ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold">{imgWait > 0 ? <>⏳ Antre mesin gambar gratis — mencoba lagi dalam {imgWait} detik… (gambar jadi {imgGen.done}/{imgGen.total})</> : <>🖼️ Fajri sedang membuat gambar asli scene (mesin gratis Pollinations)… {imgGen.done}/{imgGen.total}</>}</p>
                    <button onClick={stopImgGen} className="min-h-[36px] rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-1.5 text-xs font-bold text-red-500 dark:text-red-400">⏹ Berhenti</button>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-valuenow={imgGen.done} aria-valuemin={0} aria-valuemax={imgGen.total} aria-label="Kemajuan gambar scene">
                    <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-500" style={{width:`${imgGen.total?Math.round(imgGen.done/imgGen.total*100):0}%`}} />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">Otomatis — gambar beneran dibuat per scene oleh Fajri memakai API gambar gratis Pollinations (tanpa key, tanpa token Muse), disimpan di platform ini, langsung muncul di kartu scene &amp; dipakai Studio Rakit Video. Mesin gratisnya berbatas ±1 gambar/45 detik, jadi platform mengantre &amp; mencoba lagi dengan sabar (ada hitung mundur saat menunggu) — biarkan halaman terbuka sampai semua scene bergambar.</p>
                </div>
              ) : selImgDone < selImgTotal ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">🖼️ Gambar asli scene: {selImgDone}/{selImgTotal} — masih ada scene yang belum bergambar.</p>
                  <button onClick={restartImgGen} className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-white">🖼️ Buatkan Gambar Otomatis</button>
                </div>
              ) : (
                <p className="text-sm font-bold">🖼️ Semua {selImgTotal} scene sudah punya gambar asli ✓ — hasil akhir di Studio Rakit Video penuh gambar beneran, bukan polosan teks, dan videonya langsung dirakit otomatis di sana begitu narasi juga tuntas.</p>
              )}
              <div className="mt-4 border-t border-[var(--border)] pt-3">
                <p className="text-sm font-extrabold">🎙️ Suara Narasi — ElevenLabs</p>
                {voiceSettings.isPending ? (
                  <p className="mt-1 text-xs text-[var(--dim)]">Memeriksa koneksi ElevenLabs…</p>
                ) : !voiceSettings.data?.connected ? (
                  <div className="mt-2">
                    <p className="text-xs leading-relaxed text-[var(--dim)]">Pasang API key ElevenLabs kamu di sini — sesudah itu Rifai (Agen Pengisi Suara) <b className="text-[var(--text)]">menggenerate narasi otomatis per scene</b> untuk semua proyek, dan audionya terekam ke file video saat dirakit. Catatan jujur: paket gratis ElevenLabs <b className="text-[var(--text)]">menolak suara library seperti Janu lewat API (402)</b>, jadi narasi otomatis memakai <b className="text-[var(--text)]">suara bawaan ElevenLabs</b> yang diizinkan paket gratis — nama suaranya tampil di panel ini begitu key terpasang. Audio Janu tetap bisa kamu unggah manual per scene. Key hanya tersimpan di server platform ini dan tidak pernah ditampilkan lagi. Belum punya key? Buat gratis di elevenlabs.io → menu API Keys (nama bebas, mis. "Sapek Sapek Video"), izinnya cukup <b className="text-[var(--text)]">Text to Speech: Access</b> + <b className="text-[var(--text)]">Voices: Read → Access</b>; gratis ±10.000 kredit/bulan.</p>
                    <label htmlFor="elevenkey" className={`${labelCls} mt-3`}>API KEY ELEVENLABS KAMU</label>
                    <div className="mt-1.5 flex gap-2">
                      <input id="elevenkey" type="password" autoComplete="off" {...FIELDS.saveElevenLabsKey.apiKey} value={apiKeyInput} onChange={e=>setApiKeyInput(e.target.value)} placeholder="Tempel API key di sini (sk_...)" className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)] sm:text-sm" />
                      <button onClick={submitKey} disabled={saveKey.isPending} className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60">{saveKey.isPending ? "Memeriksa…" : "Pasang Key"}</button>
                    </div>
                    {keyError && <p className="mt-2 text-xs font-bold text-red-500 dark:text-red-400">{keyError}</p>}
                    {keyMsg && <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{keyMsg}</p>}
                  </div>
                ) : (
                  <div className="mt-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs leading-relaxed text-[var(--dim)]">Terhubung ✓ • Key {voiceSettings.data.keyHint}{voiceSettings.data.voiceFound ? <> • Suara narasi yang dipakai Rifai: <b className="text-[var(--text)]">{voiceSettings.data.voiceName}</b> (suara bawaan ElevenLabs — yang diizinkan paket gratis lewat API; suara library seperti Janu ditolak 402)</> : <> • <b className="text-red-500 dark:text-red-400">Belum ada suara bawaan yang bisa dipilih di akun ini</b> — narasi otomatis belum bisa jalan, tapi unggahan audio manual per scene tetap bisa.</>}</p>
                      <button onClick={()=>clearKey.mutate()} className="min-h-[36px] shrink-0 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">Lepas Key</button>
                    </div>
                    {keyMsg && <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{keyMsg}</p>}
                    {voiceSettings.data.voiceFound && (narrGen && narrGen.projectId===selected.id ? (
                      <div className="mt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold">🎙️ Rifai sedang menggenerate narasi (suara {voiceSettings.data.voiceName})… {narrGen.done}/{narrGen.total} scene</p>
                          <button onClick={stopNarrGen} className="min-h-[36px] rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-1.5 text-xs font-bold text-red-500 dark:text-red-400">⏹ Berhenti</button>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-valuenow={narrGen.done} aria-valuemin={0} aria-valuemax={narrGen.total} aria-label="Kemajuan narasi ElevenLabs">
                          <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-500" style={{width:`${narrGen.total?Math.round(narrGen.done/narrGen.total*100):0}%`}} />
                        </div>
                      </div>
                    ) : narrError ? (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-red-500 dark:text-red-400">Narasi berhenti: {narrError} (sudah jadi {selAutoAudioCount}/{selImgTotal} scene)</p>
                        <button onClick={restartNarrGen} className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-white">🎙️ Coba Generate Lagi</button>
                      </div>
                    ) : selAutoAudioCount < selImgTotal ? (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold">Narasi ElevenLabs otomatis (suara {voiceSettings.data.voiceName}): {selAutoAudioCount}/{selImgTotal} scene sudah bersuara.</p>
                        <button onClick={restartNarrGen} className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-white">🎙️ Generate Narasi</button>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs font-bold">🎙️ Semua {selImgTotal} scene sudah punya narasi ElevenLabs asli (suara {voiceSettings.data.voiceName}) ✓ — otomatis terekam ke file video saat dirakit.</p>
                    ))}
                    <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">Audio Janu per scene juga bisa diganti manual lewat tombol "🎙️ Audio Janu" di kartu scene (unggahanmu menang atas hasil otomatis). Total audio narasi siap di proyek ini: {selAudioCount}/{selImgTotal} scene.</p>
                  </div>
                )}
                {!voiceSettings.data?.connected && <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">Selama key belum dipasang, narasi dibacakan TTS perangkat bersuara cowok natural ala Janu saat perakitan &amp; pengecekan (tidak terekam ke file — batasan browser).</p>}
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold">🧠 Master Prompt</h3><div className="flex shrink-0 gap-3"><button onClick={()=>setShowMaster(!showMaster)} className="min-h-[36px] text-xs font-bold text-[var(--dim)]">{showMaster?"Tutup":"Lihat"}</button><button onClick={()=>copyText("master",selected.masterPrompt)} className="min-h-[36px] text-xs font-bold text-[var(--accent)]">{copied==="master"?"Tersalin ✓":"Salin"}</button></div></div>
              {showMaster ? <p className="mt-1 text-sm leading-relaxed">{selected.masterPrompt || "—"}</p> : <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--dim)]">{selected.masterPrompt || "—"}</p>}
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
                <div className="flex justify-between gap-2"><h3 className="text-sm font-extrabold">✍️ Skrip Lengkap — Cahyo, Agen Penulis Skrip</h3><button onClick={()=>copyText("script",selected.script)} className="min-h-[36px] shrink-0 text-xs font-bold text-[var(--accent)]">{copied==="script"?"Tersalin ✓":"Salin"}</button></div>
                <p className="mt-1 max-h-56 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed sm:max-h-64">{selected.script}</p>
                <p className="mt-2 text-xs font-bold">🎯 Hook: <span className="font-normal">{selected.hook}</span></p>
              </div>
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 sm:p-5">
                <div className="flex justify-between gap-2"><h3 className="text-sm font-extrabold">🎙️ Voice Over — Rifai, Agen Pengisi Suara</h3><button onClick={()=>copyText("vo",selected.scenes.map(s=>s.narration).join(" "))} className="min-h-[36px] shrink-0 text-xs font-bold text-[var(--accent)]">{copied==="vo"?"Tersalin ✓":"Salin Naskah VO"}</button></div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Suara proyek ini: <b className="text-[var(--text)]">{selected.voiceName}</b>. Suara narasi otomatis yang benar-benar dipakai Rifai: <b className="text-[var(--text)]">{voiceSettings.data?.voiceName || "suara bawaan ElevenLabs"}</b> — suara bawaan ElevenLabs yang diizinkan paket gratis lewat API (suara library seperti Janu ditolak paket gratis, 402). Jalur suaranya sekarang begini:</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--dim)]">
                  <li><b className="text-[var(--text)]">Otomatis (jalur utama):</b> pasang API key ElevenLabs kamu di panel <b className="text-[var(--text)]">Suara Narasi</b> di atas — Rifai langsung menggenerate narasi tiap scene pakai suara bawaan ElevenLabs itu beneran, tanpa kamu unggah apa pun. Saat video dirakit, audionya diputar lewat mixer dan <b className="text-[var(--text)]">terekam masuk ke file video</b>.</li>
                  <li><b className="text-[var(--text)]">Manual (opsional):</b> tombol <b className="text-[var(--text)]">"🎙️ Audio Janu"</b> di kartu scene untuk mengganti audio scene itu dengan file unggahanmu sendiri — unggahan menang atas hasil otomatis.</li>
                  <li><b className="text-[var(--text)]">Selama key belum dipasang:</b> narasi dibacakan TTS perangkat yang dipilih paling mendekati Janu (suara cowok Bahasa Indonesia natural, tempo tenang) — cukup untuk mengecek isi &amp; timing; TTS perangkat tidak bisa terekam ke file (batasan browser).</li>
                  <li>Scroll ke <b className="text-[var(--text)]">Studio Rakit Video</b>, tekan <b className="text-[var(--text)]">"Rakit Jadi Video Beneran"</b>, putar hasilnya untuk mengecek, lalu unduh file videonya.</li>
                </ol>
              </div>
            </div>

            <h3 className="mt-8 font-extrabold">🕐 Timestamp & Scene — Irfan ({selected.sceneCount} scene)</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Semua scene disusun Irfan dari hasil otak teks yang terhubung (Gemini/Groq key kamu) atau mesin cerita platform — tanpa token Muse; scene lanjutan diteruskan dengan pola yang sama agar timeline pas dengan durasi.</p>
            <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visibleScenes.map((sc,i)=>(
                <article key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--surface2)] p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-2"><p className="min-w-0 text-sm font-bold leading-snug"><span className="mr-1.5 inline-block rounded-lg bg-[var(--accent)] px-2 py-0.5 text-xs text-white">{sc.timestamp}</span>{sc.title}</p><span className="shrink-0 text-xs font-bold">{sc.duration_sec}s</span></div>
                  <div className={`relative mt-3 flex h-24 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br sm:h-28 ${grad(selected.style)} text-xs font-bold text-white/90`}>
                    {(sceneImages[`${selected.id}:${i}`] || effImages[i]) ? <img src={sceneImages[`${selected.id}:${i}`] || effImages[i]} alt={`Gambar asli scene ${i+1}: ${sc.title}`} className="absolute inset-0 h-full w-full object-cover" /> : <span className="px-2 text-center">{imgGen && imgGen.projectId===selected.id ? "⏳ FAJRI SEDANG MEMBUAT GAMBAR…" : `GAMBAR SCENE ${i+1} • ${selected.ratio}`}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label htmlFor={`imgfile-${i}`} className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">🖼️ {sceneImages[`${selected.id}:${i}`] ? "Ganti Gambar" : "Unggah Gambar"}</label>
                    <input id={`imgfile-${i}`} type="file" accept="image/*" className="sr-only" onChange={e=>{ onSceneImage(selected.id, i, e.target.files?.[0]); e.target.value=""; }} />
                    <label htmlFor={`audfile-${i}`} className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold">🎙️ {sceneAudios[`${selected.id}:${i}`] ? "Ganti Audio Janu" : "Audio Janu"}</label>
                    <input id={`audfile-${i}`} type="file" accept="audio/*" className="sr-only" onChange={e=>{ onSceneAudio(selected.id, i, e.target.files?.[0]); e.target.value=""; }} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    {sceneImages[`${selected.id}:${i}`] ? <span className="text-[11px] font-bold text-[var(--accent)]">Gambar unggahanmu dipakai di video ✓</span> : effImages[i] ? <span className="text-[11px] font-bold text-[var(--accent)]">Gambar asli scene ✓ dipakai di video (Fajri)</span> : <span className="text-[11px] font-bold text-[var(--dim)]">Belum ada gambar — dibuatkan otomatis oleh Fajri (mesin gratis Pollinations)</span>}
                    {sceneAudios[`${selected.id}:${i}`] ? <span className="text-[11px] font-bold text-[var(--accent)]">Audio Janu unggahanmu ✓ terekam ke video</span> : effAudios[i] ? <span className="text-[11px] font-bold text-[var(--accent)]">🎙️ Narasi ElevenLabs otomatis ✓ terekam ke video</span> : narrGen && narrGen.projectId===selected.id ? <span className="text-[11px] font-bold text-[var(--dim)]">⏳ Narasi sedang digenerate Rifai…</span> : null}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed">{sc.visual}</p>
                  <div className="mt-2 rounded-xl bg-[var(--surface)] p-3"><div className="flex justify-between gap-2"><span className="text-xs font-bold">🎨 Prompt Gambar</span><button onClick={()=>copyText(`img${i}`,sc.image_prompt)} className="min-h-[32px] shrink-0 text-xs font-bold text-[var(--accent)]">{copied===`img${i}`?"Tersalin ✓":"Salin"}</button></div><p className="mt-0.5 break-words text-xs leading-relaxed text-[var(--dim)]">{sc.image_prompt}</p></div>
                  <p className="mt-2 text-xs leading-relaxed"><b>🎙️ VO:</b> <span className="italic">"{sc.narration}"</span></p>
                </article>
              ))}
            </div>
            {selected.scenes.length>8 && <button onClick={()=>setShowAllScenes(!showAllScenes)} className="mt-3 min-h-[48px] w-full rounded-2xl bg-[var(--surface2)] border border-[var(--border)] py-3 text-sm font-bold">{showAllScenes?`Tampilkan Lebih Sedikit`:`Tampilkan Semua ${selected.scenes.length} Scene`}</button>}

            <VideoStudio title={selected.title} style={selected.style} ratio={selected.ratio} language={selected.language} voiceName={selected.voiceName} scenes={selected.scenes} autoAssemble={autoAssemble} onStudioStatus={onStudioStatus} sceneImages={Object.fromEntries(selected.scenes.map((_,i)=>{ const up=sceneImages[`${selected.id}:${i}`]; const gen=effImages[i]; const url=up||gen; return url ? [i, url] as const : null; }).filter((e):e is readonly [number,string]=>e!==null))} sceneAudios={Object.fromEntries(selected.scenes.map((_,i)=>{ const up=sceneAudios[`${selected.id}:${i}`]; const auto=effAudios[i]; const url=up||auto; return url ? [i, url] as const : null; }).filter((e):e is readonly [number,string]=>e!==null))} />

            <div className="mt-8 grid gap-5 md:grid-cols-[220px_1fr]">
              <div className="flex gap-4 md:block">
                <div className="min-w-0 flex-1 md:flex-none"><h3 className="text-sm font-extrabold">🖼️ Sampul — Sri, Agen Sampul & Upload</h3><p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Sampul memakai gambar asli scene pertama begitu gambarnya jadi — bukan polosan lagi. Teks sampul dibuat otomatis dari judul videomu.</p></div>
                <div className={`relative flex aspect-[9/16] w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br sm:rounded-3xl md:mt-2 md:w-full md:max-w-[200px] ${grad(selected.style)}`}>{coverImg && <img src={coverImg} alt={`Gambar asli scene pertama untuk sampul ${selected.title}`} className="absolute inset-0 h-full w-full object-cover" />}<div className="absolute inset-0 bg-black/30" /><p className="relative px-2 text-center text-sm font-extrabold leading-tight text-white drop-shadow md:px-3 md:text-lg">{selected.coverText || selected.title}</p><span className="absolute bottom-2 rounded-full bg-black/60 px-2 py-1 text-[9px] font-bold text-white md:bottom-3 md:text-[10px]">SAMPUL {selected.ratio}</span></div>
              </div>
              <div className="rounded-2xl bg-[var(--surface2)] border border-[var(--border)] p-4 sm:p-5">
                <div className="flex justify-between gap-2"><h3 className="text-sm font-extrabold">🚀 Paket Upload — Sri ({selected.uploadPlatform}) • Caption & hashtag oleh Ilham</h3><button onClick={()=>copyText("upload",`${selected.caption}\n\n${selected.hashtags}`)} className="min-h-[36px] shrink-0 text-xs font-bold text-[var(--accent)]">{copied==="upload"?"Tersalin ✓":"Salin Caption + Hashtag"}</button></div>
                <p className="mt-2 break-words text-sm leading-relaxed"><b>Caption:</b> {selected.caption}</p>
                <p className="mt-1 break-words text-sm leading-relaxed"><b>Hashtag:</b> <span className="text-[var(--accent)]">{selected.hashtags}</span></p>
                <p className="mt-1 text-sm"><b>Teks Sampul:</b> {selected.coverText}</p>
                <div className="mt-4">
                  <p className="text-xs font-bold text-[var(--dim)]">👀 LANGKAH 8 — CEK DULU, LALU TANDAI:</p>
                  <div className="mt-2 grid gap-2 sm:flex sm:flex-wrap">
                    <button onClick={()=>setStatus.mutate("Sudah Dicek — Siap Upload")} className="min-h-[44px] rounded-xl bg-[var(--accent)] px-4 py-3 text-xs font-bold text-white">✓ Sudah Saya Cek — Siap Upload</button>
                    <button onClick={()=>setStatus.mutate("Sudah Diupload")} className="min-h-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 text-xs font-bold">🚀 Tandai Sudah Diupload</button>
                    <button onClick={()=>setStatus.mutate("Menunggu Pengecekan")} className="min-h-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 text-xs font-bold">↺ Kembalikan ke Menunggu</button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--dim)]">Paket upload (caption, sampul, hashtag) disiapkan otomatis oleh agen, dan file videonya kamu rakit & unduh dari Studio Rakit Video di atas. Upload final ke {selected.uploadPlatform} dilakukan setelah kamu mengecek — tombol di atas menandai statusnya di sini.</p>
                </div>
                <div className="mt-4">
                  <label htmlFor="refedit" className={labelCls}>🔗 LINK REFERENSI GAYA — BISA DITAMBAH KAPAN PUN</label>
                  <div className="mt-1.5 flex gap-2"><input id="refedit" {...FIELDS.updateReference.referenceUrl} value={refEdit} onChange={e=>setRefEdit(e.target.value)} placeholder="Tempel link referensi di sini nanti" className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2.5 text-base outline-none sm:text-sm" /><button onClick={()=>updRef.mutate()} className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white">Simpan</button></div>
                  {selected.referenceUrl && <p className="mt-1 break-all text-xs">Tersimpan: <a href={selected.referenceUrl} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">{selected.referenceUrl}</a></p>}
                </div>
              </div>
            </div>
          </section>
        )}

        <section id="koleksi" className="mt-12 scroll-mt-20">
          <h2 className="text-lg font-extrabold">Semua Video dari Platform</h2>
          {list.isPending ? <p className="mt-3 text-sm text-[var(--dim)]">Memuat...</p> : projects.length===0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center sm:rounded-3xl sm:p-10"><p className="text-4xl">🎬</p><p className="mt-3 font-bold">Belum ada video. Beri topik pertamamu ke para agen!</p><p className="mt-1 text-sm text-[var(--dim)]">Topik apa pun bisa — cerita, legenda, tutorial, motivasi, sejarah, dan lainnya.</p></div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projects.map(p=>(
                <button key={p.id} onClick={()=>{ setSelectedId(p.id); scrollToId("hasil"); }} className={`flex gap-3 rounded-2xl border bg-[var(--surface)] p-3.5 text-left sm:block sm:rounded-3xl sm:p-5 ${selected?.id===p.id?"border-[var(--accent)] ring-1 ring-[var(--accent)]":"border-[var(--border)]"}`}>
                  <div className={`relative flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br px-1.5 text-center text-[10px] font-extrabold leading-tight text-white sm:h-24 sm:w-full sm:rounded-2xl sm:px-3 sm:text-sm ${grad(p.style)}`}>{(liveImages[p.id] ?? p.sceneImages).find(u=>!!u) ? <><img src={(liveImages[p.id] ?? p.sceneImages).find(u=>!!u)} alt={`Gambar asli scene pertama ${p.title}`} className="absolute inset-0 h-full w-full object-cover" /><span className="absolute inset-0 bg-black/35" /><span className="relative drop-shadow">{p.coverText || p.title}</span></> : (p.coverText || p.title)}</div>
                  <div className="min-w-0 flex-1 sm:mt-3">
                    <p className="line-clamp-1 text-sm font-bold">{p.title}</p><p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--dim)]">{p.prompt}</p>
                    <p className="mt-1.5 text-[11px] font-bold text-[var(--dim)]">{p.sceneCount} scene • {fmt(p.durationSec)} • {p.uploadPlatform} • {p.uploadStatus}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur sm:hidden">
        <button onClick={submit} disabled={running} className="min-h-[52px] w-full rounded-2xl bg-[var(--accent)] py-3.5 text-base font-extrabold text-white shadow-lg disabled:opacity-60">{running ? "● LIVE — Agen Bekerja..." : `▶ Buat Video ${dur.label} • ${dur.scenes} Scene`}</button>
      </div>
    </div>
  );
}
