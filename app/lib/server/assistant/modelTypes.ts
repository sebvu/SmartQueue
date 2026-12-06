import type { AssistantContextScreen, AssistantReportType } from "@/app/lib/assistantTypes";

export const MODEL_BLOCK_KINDS = [
  "status", "queues", "notifications", "history", "approvals", "reports", "profile",
] as const;
export type ModelBlockKind = (typeof MODEL_BLOCK_KINDS)[number];

export type ModelAction =
  | { type: "join" | "leave"; queueIndex: number }
  | { type: "approve" | "decline"; approvalIndex: number }
  | { type: "go"; screen: AssistantContextScreen }
  | { type: "download_report"; report: AssistantReportType; format: "csv" | "pdf" }
  | { type: "mark_read_all" }
  | { type: "refresh" };

export type ModelTurn = {
  reply: string;
  blocks: ModelBlockKind[];
  actions: ModelAction[];
  suggestions: string[];
};