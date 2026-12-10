"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export default function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button onClick={copy} className="shrink-0">
      {copied ? "Copié ✓" : "Copier"}
    </Button>
  );
}
