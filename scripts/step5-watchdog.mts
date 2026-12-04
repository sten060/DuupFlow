// Lance UNE ronde du veilleur sur la vraie base (lecture seule ; un email ne
// part que si un seuil est franchi) + affiche les compteurs bruts.
import { createAdminClient } from "../src/lib/supabase/admin";
const since = new Date(Date.now() - 30 * 60_000).toISOString();
const db = createAdminClient();
const a = await db.from("server_jobs").select("kind,status").gte("created_at", since);
const b = await db.from("api_jobs").select("status").gte("updated_at", since);
console.log("server_jobs 30 min:", a.error?.message ?? a.data?.length, "· api_jobs 30 min:", b.error?.message ?? b.data?.length);
const { runWatchdog } = await import("../src/lib/alerts");
await runWatchdog();
console.log("ronde du veilleur terminée sans erreur");
