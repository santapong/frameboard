import type { BoardDocument } from "../schema.js";

export type BlueprintCategory = "architecture" | "infrastructure" | "ai-packages";

export interface BlueprintSummary {
  id: string;
  key: string;
  number: string;
  category: BlueprintCategory;
  title: string;
  titleTh: string;
  badge: string;
  summary: string;
  astrolabRefs: string[];
  principles: string[];
  antiPatterns: string[];
  verifyChecklist: string[];
  frameCount: number;
  nodeCount: number;
}

export interface SystemDesignBlueprint {
  id: string;
  key: string;
  number: string;
  category: BlueprintCategory;
  title: string;
  titleTh: string;
  badge: string;
  summary: string;
  astrolabRefs: string[];
  principles: string[];
  antiPatterns: string[];
  verifyChecklist: string[];
  buildDocument: (boardId?: string) => BoardDocument;
}
