"use client";

// Copy-to-clipboard code block for blog articles. Header with a label + a
// "Copier" button that flips to "Copié ✔" briefly. Used for the Claude Code
// prompt readers paste to reproduce the automation.

import { useState } from "react";
import { Button } from "@/components/ui";

export default function CopyBlock({
  code,
  label = "Prompt Claude Code",
}: {
  code: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="not-prose relative overflow-hidden rounded-card border border-line bg-subtle shadow-1">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-line bg-surface">
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          {label}
        </span>
        <Button
          variant={copied ? "primary" : "secondary"}
          className="shrink-0"
          onClick={() => {
            try { navigator.clipboard.writeText(code); } catch {}
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? "Copié ✔" : "Copier"}
        </Button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-ink whitespace-pre-wrap font-mono">{code}</pre>
    </div>
  );
}
