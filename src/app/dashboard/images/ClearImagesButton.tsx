"use client";

import { useTransition } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

type Props = {
  onCleared?: () => void;
};

export default function ClearImagesButton({ onCleared }: Props) {
  const { t } = useTranslation();
  const [pending, start] = useTransition();

  return (
    <Button
      variant="secondary"
      onClick={() =>
        start(async () => {
          await fetch("/api/out/clear?scope=images", { method: "POST" });
          onCleared?.();
        })
      }
      loading={pending}
    >
      {pending ? t("img.clearing") : t("img.clearImages")}
    </Button>
  );
}
