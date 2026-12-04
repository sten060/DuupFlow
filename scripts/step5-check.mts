// Vérifs étape 5 : fetchRetry (réessais/délais/erreurs définitives), ménage des
// dossiers orphelins, mesure disque, veilleur (sans email : ALERT dry-run).
import http from "http";
import os from "os";
import path from "path";
import fs from "fs/promises";
import { fetchRetry } from "../src/lib/http-retry";

let ok = 0, ko = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? ok++ : ko++; console.log(`${cond ? "✅" : "❌"} ${name}${extra ? " — " + extra : ""}`); };

let hits = 0;
const srv = http.createServer((req, res) => {
  hits++;
  if (req.url === "/flaky") { if (hits % 3 !== 0) { res.statusCode = 503; return res.end("busy"); } return res.end("ok"); }
  if (req.url === "/404") { res.statusCode = 404; return res.end("nope"); }
  if (req.url === "/hang") return; // ne répond jamais
  if (req.url === "/ra") { res.statusCode = 429; res.setHeader("retry-after", "1"); return res.end(); }
  res.end("ok");
});
await new Promise<void>((r) => srv.listen(0, r));
const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;

hits = 0; let t = Date.now();
let r = await fetchRetry(`${base}/flaky`, { timeoutMs: 2000, label: "t" });
check("503 passager → réussit au 3e essai", r.status === 200 && hits === 3, `${hits} essais, ${Date.now() - t} ms`);

hits = 0;
r = await fetchRetry(`${base}/404`, { timeoutMs: 2000, label: "t" });
check("404 définitif → pas de nouvel essai", r.status === 404 && hits === 1);

hits = 0; t = Date.now();
try { await fetchRetry(`${base}/hang`, { timeoutMs: 300, tries: 2, label: "t" }); check("serveur muet → erreur", false); }
catch (e) { check("serveur muet → abandon après 2 essais (plus de blocage infini)", (e as Error).name === "TimeoutError" && hits === 2, `${Date.now() - t} ms`); }

hits = 0; t = Date.now();
r = await fetchRetry(`${base}/ra`, { timeoutMs: 2000, tries: 2, label: "t" });
check("429 + Retry-After: 1 → attend ~1 s puis rend la réponse", r.status === 429 && hits === 2 && Date.now() - t >= 950, `${Date.now() - t} ms`);
srv.close();

// Ménage : dossier orphelin vieux de 7 h supprimé, dossier récent gardé.
const tmp = os.tmpdir();
const oldDir = await fs.mkdtemp(path.join(tmp, "duup_cut_"));
await fs.writeFile(path.join(oldDir, "x.mp4"), "x");
const old = new Date(Date.now() - 7 * 3600_000);
await fs.utimes(oldDir, old, old);
const freshDir = await fs.mkdtemp(path.join(tmp, "duup_kf_"));
process.env.OUT_BASE = await fs.mkdtemp(path.join(tmp, "step5_out_"));
const { cleanupOldFiles } = await import("../src/app/dashboard/utils");
await cleanupOldFiles(3600_000);
const exists = (p: string) => fs.stat(p).then(() => true, () => false);
check("dossier de travail orphelin (> 6 h) supprimé", !(await exists(oldDir)));
check("dossier de travail récent conservé", await exists(freshDir));
await fs.rm(freshDir, { recursive: true, force: true });

const { diskUsage } = await import("../src/lib/janitor");
const d = await diskUsage();
check("mesure du disque", d.length >= 1 && d[0].totalGb > 0, JSON.stringify(d));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
