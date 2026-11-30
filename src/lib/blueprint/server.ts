import { getTranslations } from "next-intl/server";
import { blueprints } from "./social-media-team";
import { resolveBlueprint, type BlueprintTranslator } from "./resolve";
import type { BlueprintVariant } from "./types";

export async function getResolvedBlueprint(locale: string, id = "social-media-team", variant?: BlueprintVariant) {
  const t = await getTranslations({ locale, namespace: "blueprint" });
  return resolveBlueprint(blueprints[id], t as unknown as BlueprintTranslator, variant);
}
