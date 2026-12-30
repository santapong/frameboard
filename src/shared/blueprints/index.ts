import { CORE_SYSTEM_BLUEPRINTS } from "./coreSystems.js";
import { INFRA_AND_AI_BLUEPRINTS } from "./infraAndAi.js";
import type {
  BlueprintCategory,
  BlueprintSummary,
  SystemDesignBlueprint,
} from "./types.js";

export type { BlueprintCategory, BlueprintSummary, SystemDesignBlueprint };

export const SYSTEM_DESIGN_BLUEPRINTS: readonly SystemDesignBlueprint[] = [
  ...CORE_SYSTEM_BLUEPRINTS,
  ...INFRA_AND_AI_BLUEPRINTS,
] as const;

export const BLUEPRINT_KEYS = SYSTEM_DESIGN_BLUEPRINTS.map((b) => b.key) as [
  string,
  ...string[],
];

export function getBlueprintByKey(key: string): SystemDesignBlueprint | undefined {
  return SYSTEM_DESIGN_BLUEPRINTS.find((b) => b.key === key || b.id === key);
}

export function toBlueprintSummary(bp: SystemDesignBlueprint): BlueprintSummary {
  const sample = bp.buildDocument("bp_preview");
  return {
    id: bp.id,
    key: bp.key,
    number: bp.number,
    category: bp.category,
    title: bp.title,
    titleTh: bp.titleTh,
    badge: bp.badge,
    summary: bp.summary,
    astrolabRefs: [...bp.astrolabRefs],
    principles: [...bp.principles],
    antiPatterns: [...bp.antiPatterns],
    verifyChecklist: [...bp.verifyChecklist],
    frameCount: sample.nodes.filter((n) => n.kind === "frame").length,
    nodeCount: sample.nodes.filter((n) => n.kind !== "frame").length,
  };
}

export function listBlueprintSummaries(): BlueprintSummary[] {
  return SYSTEM_DESIGN_BLUEPRINTS.map(toBlueprintSummary);
}

export function searchBlueprints(
  query?: string,
  category?: BlueprintCategory,
): BlueprintSummary[] {
  const q = query?.trim().toLowerCase() ?? "";
  return SYSTEM_DESIGN_BLUEPRINTS.filter((bp) => {
    if (category && bp.category !== category) return false;
    if (!q) return true;
    const hay = [
      bp.key,
      bp.number,
      bp.category,
      bp.title,
      bp.titleTh,
      bp.summary,
      ...bp.principles,
      ...bp.antiPatterns,
      ...bp.astrolabRefs,
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  }).map(toBlueprintSummary);
}
