// Harnais du GUICHET UNIQUE ffmpeg (src/lib/ffmpeg-gate.ts).
//   npx tsx scripts/ffmpeg-gate-e2e.mts
// 1. capFfmpegThreads : forme des commandes (idempotence, valeurs de l'appelant respectées).
// 2. Les commandes bridées tournent VRAIMENT avec un ffmpeg réel (décodage, filtres, x264, x265, sonde).
// 3. Charge : 40 ffmpeg lourds lancés d'un coup → jamais plus de FFMPEG_MAX_PROCS en vol, 0 échec.
// 4. Annulation pendant l'attente dans la file → sort proprement, la file continue.
process.env.FFMPEG_MAX_PROCS = "4";
process.env.FFMPEG_THREADS = "2";
import fs from "fs/promises";
import os from "os";
import path from "path";
const { capFfmpegThreads, runGatedFfmpeg, ffmpegGateStats } = await import("../src/lib/ffmpeg-gate");
const { ffmpegBinPath } = await import("../src/lib/studio/pipeline");

let fails = 0;
const ok = (cond: boolean, label: string) => { console.log(`${cond ? "✅" : "❌"} ${label}`); if (!cond) fails++; };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── 1. Forme ──
const a1 = capFfmpegThreads(["-y", "-i", "in.mp4", "-c:v", "libx264", "out.mp4"], 3);
ok(eq(a1, ["-filter_threads", "3", "-filter_complex_threads", "3", "-y", "-threads", "3", "-i", "in.mp4", "-c:v", "libx264", "-threads", "3", "out.mp4"]), "entrée + encodeur bornés");
ok(eq(capFfmpegThreads(a1, 3), a1), "idempotent (2e passage identique)");
const probe = capFfmpegThreads(["-hide_banner", "-i", "x.mov"], 3);
ok(eq(probe, ["-filter_threads", "3", "-filter_complex_threads", "3", "-hide_banner", "-threads", "3", "-i", "x.mov"]), "sonde : rien glissé après le fichier lu");
const a2 = capFfmpegThreads(["-threads", "8", "-i", "a.mp4", "-i", "b.png", "-filter_complex", "x", "-threads", "6", "o.mp4"], 2);
ok(eq(a2, ["-filter_threads", "2", "-filter_complex_threads", "2", "-threads", "8", "-i", "a.mp4", "-threads", "2", "-i", "b.png", "-filter_complex", "x", "-threads", "6", "o.mp4"]), "valeurs de l'appelant respectées, 2e entrée bornée");
const a3 = capFfmpegThreads(["-i", "a", "-c:v", "libx265", "-x265-params", "log-level=none", "o.mp4"], 2);
ok(a3.includes("log-level=none:pools=2"), "x265 : pools ajouté aux x265-params existants");
const a4 = capFfmpegThreads(["-i", "a", "-c:v", "libx265", "o.mp4"], 2);
ok(a4.includes("-x265-params") && a4.includes("pools=2"), "x265 : x265-params créé si absent");
const a5 = capFfmpegThreads(["-i", "a", "-c:v", "libx265", "-x265-params", "pools=3:frame-threads=2", "o.mp4"], 2);
ok(a5.includes("pools=3:frame-threads=2") && !a5.join(" ").includes("pools=2"), "x265 : pools de l'appelant respecté");

// ── 2. Vrai ffmpeg ──
const bin = ffmpegBinPath();
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "gate_e2e_"));
const src = path.join(dir, "src.mp4");
let r = await runGatedFfmpeg(bin, ["-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=3", "-f", "lavfi", "-i", "sine=f=440:d=3", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-shortest", src]);
ok(r.code === 0, `source générée (2 entrées lavfi) ${r.code ? r.stderr.slice(-300) : ""}`);
r = await runGatedFfmpeg(bin, ["-y", "-i", src, "-filter_complex", "[0:v]scale=640:-2,boxblur=4[v]", "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-c:a", "copy", path.join(dir, "fc.mp4")]);
ok(r.code === 0, `filter_complex + x264 ${r.code ? r.stderr.slice(-300) : ""}`);
r = await runGatedFfmpeg(bin, ["-y", "-i", src, "-c:v", "libx265", "-x265-params", "log-level=none", "-t", "1", path.join(dir, "h.mp4")]);
ok(r.code === 0, `x265 ${r.code ? r.stderr.slice(-300) : ""}`);
r = await runGatedFfmpeg(bin, ["-y", "-ss", "1", "-i", src, "-frames:v", "1", "-vf", "scale=320:-2", "-f", "image2", "-c:v", "mjpeg", path.join(dir, "f.jpg")]);
ok(r.code === 0, `extraction d'une image ${r.code ? r.stderr.slice(-300) : ""}`);
r = await runGatedFfmpeg(bin, ["-hide_banner", "-i", src]);
ok(/Duration: 00:00:03/.test(r.stderr), "sonde -i lit toujours la durée");

// ── 3. Charge ──
let peak = 0;
const sampler = setInterval(() => { peak = Math.max(peak, ffmpegGateStats().active); }, 5);
const t0 = Date.now();
const results = await Promise.all(Array.from({ length: 40 }, (_, i) =>
  runGatedFfmpeg(bin, ["-y", "-i", src, "-vf", "scale=480:-2", "-c:v", "libx264", "-preset", "ultrafast", "-an", path.join(dir, `c${i}.mp4`)])
    .then((x) => x.code).catch(() => -99)));
clearInterval(sampler);
ok(results.every((c) => c === 0), `40 encodes lancés d'un coup : ${results.filter((c) => c === 0).length}/40 réussis (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
ok(peak <= 4 && peak >= 1, `pic de ffmpeg simultanés = ${peak} (plafond 4)`);
ok(ffmpegGateStats().active === 0 && ffmpegGateStats().waiting === 0, "file vide à la fin (aucune place perdue)");

// ── 4. Annulation dans la file ──
const blockers = Array.from({ length: 4 }, (_, i) => runGatedFfmpeg(bin, ["-y", "-i", src, "-vf", "scale=480:-2", "-c:v", "libx264", "-an", path.join(dir, `b${i}.mp4`)]));
const ac = new AbortController();
const waiting = runGatedFfmpeg(bin, ["-y", "-i", src, "-c:v", "libx264", "-an", path.join(dir, "w.mp4")], { signal: ac.signal }).then(() => "fini", (e) => String(e.message));
await new Promise((res) => setTimeout(res, 30));
ok(ffmpegGateStats().waiting === 1, "5e commande en attente dans la file");
ac.abort();
ok((await waiting) === "rendu annulé", "annulée pendant l'attente → sort de la file");
await Promise.all(blockers);
ok(ffmpegGateStats().active === 0 && ffmpegGateStats().waiting === 0, "aucune place perdue après annulation");

// Timeout → place rendue
const tr = await runGatedFfmpeg(bin, ["-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=60", "-c:v", "libx264", "-preset", "veryslow", path.join(dir, "slow.mp4")], { timeoutMs: 300 }).then(() => "fini", (e) => String(e.message));
ok(/timeout/.test(tr), "timeout → process tué");
ok(ffmpegGateStats().active === 0, "place rendue après timeout");

await fs.rm(dir, { recursive: true, force: true });
console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ guichet OK");
process.exit(fails ? 1 : 0);
