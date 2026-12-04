// GET /api/health/details — l'état de santé COMPLET du serveur, en un coup d'œil.
// Protégé par CRON_SECRET : `Authorization: Bearer <secret>` ou `?key=<secret>`
// (pratique depuis un navigateur). La route publique /api/health reste minimale.

import os from "os";
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { ffmpegGateStats } from "@/lib/ffmpeg-gate";
import { heavyStats } from "@/lib/cpu-budget";
import { journalStats } from "@/lib/job-journal";
import { diskUsage, janitorStats } from "@/lib/janitor";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") || req.nextUrl.searchParams.get("key") || "";
  const a = Buffer.from(given), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const mem = process.memoryUsage();
  const [l1, l5, l15] = os.loadavg();

  // Tâches des dernières 24 h, par type et par issue.
  let jobs24h: Record<string, Record<string, number>> | { error: string } = {};
  try {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data, error } = await createAdminClient().from("server_jobs").select("kind,status").gte("created_at", since).limit(10_000);
    if (error) throw error;
    const out: Record<string, Record<string, number>> = {};
    for (const r of data ?? []) {
      out[r.kind] ??= {};
      out[r.kind][r.status] = (out[r.kind][r.status] ?? 0) + 1;
    }
    jobs24h = out;
  } catch (e) {
    jobs24h = { error: (e as Error).message };
  }

  return NextResponse.json({
    ok: true,
    uptimeMin: Math.round(process.uptime() / 60),
    machine: { cpus: os.cpus().length, load: { "1m": +l1.toFixed(2), "5m": +l5.toFixed(2), "15m": +l15.toFixed(2) } },
    memoryMb: { rss: Math.round(mem.rss / 1e6), heap: Math.round(mem.heapUsed / 1e6), totalSystem: Math.round(os.totalmem() / 1e6), freeSystem: Math.round(os.freemem() / 1e6) },
    disk: await diskUsage(),
    ffmpeg: ffmpegGateStats(),
    heavy: heavyStats(),
    journal: journalStats(),
    janitor: janitorStats(),
    jobs24h,
  });
}
