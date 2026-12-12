// Page admin « IA par module » — garde admin + affichage du registre des IA.
import { requireAdmin } from "@/lib/admin/guard";
import AiRegistryView from "./AiRegistryView";

export const dynamic = "force-dynamic";

export default async function AiPage() {
  await requireAdmin();
  return <AiRegistryView />;
}
