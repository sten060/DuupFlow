"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { clearCompressed } from "./actions";
import { Button } from "@/components/ui";

export default function ClearCompressedButton({ onCleared }: { onCleared?: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await clearCompressed();
          onCleared?.();
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? t("compress.clearing") : t("compress.clear")}
    </Button>
  );
}
