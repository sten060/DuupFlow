// Vérifie que le registre des IA (src/lib/ai-registry.ts) colle au code :
//   · chaque fichier cité existe ;
//   · le modèle par défaut déclaré apparaît bien dans un des fichiers cités
//     (ou leur config) — sinon quelqu'un a changé de modèle sans le dire ;
//   · chaque fichier qui appelle une IA connue est cité dans le registre.
// Lancer : npx tsx scripts/ai-registry-check.mts  (exit 1 si incohérent)
import { readFileSync, existsSync } from "fs";
import { execSync } from "child_process";
const { AI_ROLES } = await import("../src/lib/ai-registry");

const errors: string[] = [];
const path = (f: string) => f.split(" ")[0];
const EXTRA: Record<string, string[]> = { // où vit la constante du modèle
  "ai-dup.planner": ["src/lib/ai-dup/config.ts"], "ai-dup.verify": ["src/lib/ai-dup/config.ts"],
  "ai-dup.inspect": ["src/lib/ai-editor/analysis-config.ts"], "ai-editor.reference": ["src/lib/ai-editor/analysis-config.ts"],
  "ai-editor.material": ["src/lib/ai-editor/analysis-config.ts"],
};
for (const r of AI_ROLES) {
  for (const f of r.files) if (!existsSync(path(f))) errors.push(`${r.id} : fichier introuvable ${path(f)}`);
  if (r.provider === "Claude du user (MCP)") continue;
  const needle = r.model.split(" ")[0].split("/").pop()!.replace(/^ggml-/, "");
  const src = [...r.files.map(path), ...(EXTRA[r.id] ?? [])].filter(existsSync).map((f) => readFileSync(f, "utf8")).join("\n");
  if (!src.includes(needle)) errors.push(`${r.id} : modèle « ${r.model} » absent des fichiers cités`);
}
const cited = new Set(AI_ROLES.flatMap((r) => r.files.map(path)));
const callers = execSync(`grep -rlE "api\\.anthropic\\.com|new Anthropic\\(|api\\.deepgram\\.com|api\\.groq\\.com|generativelanguage|api\\.wavespeed\\.ai|api\\.replicate\\.com|messages\\.create\\(|messages\\.stream\\(" src || true`).toString().trim().split("\n").filter(Boolean);
for (const f of callers) if (!cited.has(f)) errors.push(`${f} appelle une IA mais n'est cité dans aucune entrée du registre`);

if (errors.length) { console.error("✗ Registre IA incohérent :\n  " + errors.join("\n  ")); process.exit(1); }
console.log(`✓ Registre IA cohérent : ${AI_ROLES.length} entrées, ${callers.length} fichiers appelants tous cités.`);
