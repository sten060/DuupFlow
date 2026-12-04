// Harnais du CARNET DES TÂCHES (src/lib/job-journal.ts).
//   npx tsx scripts/job-journal-e2e.mts
// Aucune vraie restitution de quota : elles sont interceptées et comptées.
// Écrit/efface uniquement des lignes de test dans server_jobs (compte devlocal).
//
// Cas :
//   A. fin normale : réservé 3, livré 3 → rien rendu ; livré 1 → 2 rendus
//   B. arrêt PROPRE (SIGTERM, processus réel) en pleine tâche → non-livré rendu 1×
//   C. arrêt BRUTAL (SIGKILL) → le balayage retrouve l'orpheline et rend 1×
//   D. course fin normale / interruption simultanées → rendu UNE seule fois
//   E. (table présente) ligne « interrupted » visible pour l'avis client
import fs from "fs";
import { spawn } from "child_process";
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }

const TEST_USER = "040d29ca-0f62-4021-9c7e-34b4e4fb8e5b"; // devlocal@duupflow.com (compte de test)
const CHILD = process.argv[2] === "--child";

if (CHILD) {
  // Processus « serveur » : une tâche de 3 vidéos, 1 livrée, puis on attend d'être coupé.
  const J = await import("../src/lib/job-journal");
  J.__setRefundForTests(async (_u, type, n) => { console.log(`REFUND ${type} ${n}`); });
  J.startJobJournal({ sweep: false });
  const job = await J.openJob({ kind: "video_dup", userId: TEST_USER, label: "e2e-child", quota: { type: "videos", count: 3 } });
  job.setDelivered(1);
  console.log(`READY ${job.id ?? "sans-carnet"}`);
  setInterval(() => {}, 1000);
} else {
  const J = await import("../src/lib/job-journal");
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const refunds: number[] = [];
  J.__setRefundForTests(async (_u, _t, n) => { refunds.push(n); });
  let fails = 0;
  const ok = (c: boolean, l: string) => { console.log(`${c ? "✅" : "❌"} ${l}`); if (!c) fails++; };
  const hasTable = !(await sb.from("server_jobs").select("id").limit(1)).error;
  console.log(`table server_jobs : ${hasTable ? "présente → mode carnet" : "absente → mode repli (comme avant)"}\n`);
  const created: string[] = [];

  // A.
  refunds.length = 0;
  let j = await J.openJob({ kind: "video_dup", userId: TEST_USER, label: "e2e-A1", quota: { type: "videos", count: 3 } });
  if (j.id) created.push(j.id);
  j.setDelivered(3); await j.settle("done");
  ok(refunds.length === 0, "A1 tout livré → rien rendu");
  j = await J.openJob({ kind: "video_dup", userId: TEST_USER, label: "e2e-A2", quota: { type: "videos", count: 3 } });
  if (j.id) created.push(j.id);
  j.setDelivered(1); await j.settle("done"); await j.settle("done");
  ok(JSON.stringify(refunds) === "[2]", `A2 1/3 livré → 2 rendus, une seule fois (${JSON.stringify(refunds)})`);
  ok(hasTable === !!j.id, `A3 ${hasTable ? "inscrite au carnet" : "hors carnet (repli)"}`);

  // B. SIGTERM réel
  const runChild = (sig: NodeJS.Signals) => new Promise<{ out: string; id: string | null }>((resolve) => {
    const c = spawn(process.execPath, [...process.execArgv, "scripts/job-journal-e2e.mts", "--child"], { env: { ...process.env, SHUTDOWN_GRACE_MS: "0" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", id: string | null = null;
    c.stdout.on("data", (d) => {
      out += String(d);
      const m = out.match(/READY (\S+)/);
      if (m && id === null) { id = m[1] === "sans-carnet" ? "" : m[1]; setTimeout(() => c.kill(sig), 300); }
    });
    c.stderr.on("data", (d) => { out += String(d); });
    c.on("close", () => resolve({ out, id: id || null }));
  });
  const b = await runChild("SIGTERM");
  if (b.id) created.push(b.id);
  ok(/REFUND videos 2/.test(b.out) && (b.out.match(/REFUND/g) ?? []).length === 1, "B  arrêt propre en pleine tâche → 2 vidéos non livrées rendues, 1 fois");
  ok(/SIGTERM reçu/.test(b.out), "B  le serveur a bien vu l'arrêt (log « SIGTERM reçu »)");
  if (hasTable && b.id) {
    const { data } = await sb.from("server_jobs").select("status, delivered, refunded").eq("id", b.id).single();
    ok(data?.status === "interrupted" && data.delivered === 1 && data.refunded === 2, `B  ligne carnet : ${JSON.stringify(data)}`);
  }

  // C. SIGKILL → orpheline → balayage
  if (hasTable) {
    const c = await runChild("SIGKILL");
    if (c.id) created.push(c.id);
    ok(!/REFUND/.test(c.out), "C  arrêt brutal : rien n'a pu être rendu sur le moment");
    await sb.from("server_jobs").update({ heartbeat_at: new Date(Date.now() - 10 * 60_000).toISOString() }).eq("id", c.id!);
    refunds.length = 0;
    const n = await J.sweepOrphans();
    ok(n >= 1 && refunds.includes(2), `C  balayage : orpheline retrouvée, 2 vidéos rendues (${JSON.stringify(refunds)})`);
    refunds.length = 0;
    await J.sweepOrphans();
    ok(refunds.length === 0, "C  2e balayage : rien rendu en double");
    const { data } = await sb.from("server_jobs").select("status, refunded").eq("id", c.id!).single();
    ok(data?.status === "interrupted" && data.refunded === 2, `C  ligne carnet : ${JSON.stringify(data)}`);

    // D. course settle / interrupt
    refunds.length = 0;
    j = await J.openJob({ kind: "video_dup", userId: TEST_USER, label: "e2e-D", quota: { type: "videos", count: 4 } });
    if (j.id) created.push(j.id);
    j.setDelivered(1);
    const row = { id: j.id!, user_id: TEST_USER, quota_type: "videos", reserved: 4, delivered: 1, trial_credit: false, boot_id: "autre", heartbeat_at: new Date(0).toISOString() };
    await sb.from("server_jobs").update({ heartbeat_at: row.heartbeat_at, boot_id: "autre-instance" }).eq("id", j.id!);
    await Promise.all([j.settle("done"), J.sweepOrphans()]);
    ok(JSON.stringify(refunds) === "[3]", `D  fin normale ET balayage en même temps → rendu une seule fois (${JSON.stringify(refunds)})`);

    // E. API d'avis : la ligne B est bien « interrupted / notified=false »
    const { data: e } = await sb.from("server_jobs").select("id").eq("user_id", TEST_USER).eq("status", "interrupted").eq("notified", false).in("id", created);
    ok((e?.length ?? 0) >= 2, `E  ${e?.length ?? 0} avis d'interruption prêts pour la cloche`);
  }

  if (created.length) await sb.from("server_jobs").delete().in("id", created);
  console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ carnet OK");
  process.exit(fails ? 1 : 0);
}
