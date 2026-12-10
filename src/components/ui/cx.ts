import { extendTailwindMerge } from "tailwind-merge";

/**
 * Fusion de classes du design system.
 *
 * Ignore les valeurs vides (false, null, undefined) ET résout les conflits :
 * la classe passée en dernier gagne. Ex. cx("relative px-4", "fixed px-2")
 * → "fixed px-2". Indispensable pour que le `className` passé à <Button>,
 * <Card>… puisse surcharger leurs classes de base.
 *
 * tailwind-merge connaît la plupart des classes ; on lui déclare ici nos
 * tokens d'arrondi et d'ombre (tailwind.config.js) qu'il ne devinerait pas.
 */
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      rounded: [{ rounded: ["field", "control", "card", "pill"] }],
      shadow: [{ shadow: ["1", "2"] }],
    },
  },
});

export function cx(...parts: Array<string | false | null | undefined>): string {
  return merge(parts.filter(Boolean).join(" "));
}
