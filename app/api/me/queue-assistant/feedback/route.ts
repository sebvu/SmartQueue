import { ASSISTANT_CONTEXT_SCREENS } from "@/app/lib/assistantTypes";
import { requireUser } from "@/app/lib/server/auth";
import { LIMITS } from "@/app/lib/server/config";
import { created, handle, readJson } from "@/app/lib/server/http";
import * as repo from "@/app/lib/server/repo";
import { generateId } from "@/app/lib/server/store";
import { parseBody } from "@/app/lib/server/validation";

export const POST = handle(async (request: Request) => {
  const user = await requireUser(request);
  const { question, answer, helpful, screen } = parseBody<{
    question: string;
    answer: string;
    helpful: boolean;
    screen: string;
  }>(await readJson(request), {
    question: { type: "string", minLength: 1, maxLength: LIMITS.assistantMessageMax },
    answer: { type: "string", minLength: 1, maxLength: LIMITS.assistantReplyMax },
    helpful: { type: "boolean" },
    screen: { type: "enum", values: ASSISTANT_CONTEXT_SCREENS },
  });

  await repo.insertAssistantFeedback({
    feedbackId: generateId(),
    userId: user.userId,
    question,
    answer,
    helpful,
    screen,
    createdAt: new Date().toISOString(),
  });

  return created({ saved: true });
});