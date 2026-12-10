"use client";
import { useState } from "react";
import { enhanceAction } from "./actions";
import { usePlanGate } from "../components/PlanGate";
import { Button, Card } from "@/components/ui";

export default function EnhancePage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  const [restore, setRestore] = useState(0.7);
  const [smooth, setSmooth] = useState(0.5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = (e: any) => {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      setPreview(URL.createObjectURL(f));
    }
  };

  const { guard: planGuard } = usePlanGate();
  const onSubmit = async (e: any) => {
    e.preventDefault();
    if (!file) return;
    // Plan gratuit : fenêtre « ce module nécessite un plan » (src/lib/free-plan.ts).
    if (!planGuard("enhance")) return;
    setLoading(true);
    setError(null);
    const fd = new FormData();
    fd.set("image", file);
    fd.set("restore", String(restore));
    fd.set("smooth", String(smooth));
    const res = await enhanceAction(fd);
    setLoading(false);

    if (res.ok) setOutput(res.url ?? null);
    else setError(res.error);
  };

  return (
    <main className="p-6 space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Amélioration IA de l’image</h1>
      <p className="text-sm text-ink-muted">Rend ta photo plus propre, plus nette et plus lisse sans rien changer d’autre.</p>

      <form onSubmit={onSubmit} className="space-y-6">
        <input type="file" accept="image/*" onChange={onFile} />
        {preview && <img src={preview} alt="preview" className="rounded-control w-64" />}

        <Card padding="sm" className="space-y-4">
          <div>
            <label className="block text-sm text-ink-muted mb-1">Qualité (fidélité visage)</label>
            <input
              type="range"
              min="0.3"
              max="1"
              step="0.01"
              value={restore}
              onChange={(e) => setRestore(parseFloat(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm text-ink-muted mb-1">Lissage peau</label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={smooth}
              onChange={(e) => setSmooth(parseFloat(e.target.value))}
              className="w-full"
            />
          </div>
        </Card>

        <Button type="submit" loading={loading}>
          {loading ? "Amélioration en cours..." : "Améliorer l’image"}
        </Button>

        {error && <p className="text-danger text-sm">{error}</p>}
      </form>

      {output && (
        <Card padding="sm">
          <h2 className="text-ink mb-2">Résultat</h2>
          <img src={output} alt="enhanced" className="rounded-control w-full max-w-md" />
        </Card>
      )}
    </main>
  );
}