import { requireUser } from "@/app/lib/server/auth";
import { LIMITS } from "@/app/lib/server/config";
import { handle, ok, readJson } from "@/app/lib/server/http";
import { answerQueueQuestion, ASSISTANT_SCREENS, type AssistantScreen } from "@/app/lib/server/queueAssistant";
import { parseBody } from "@/app/lib/server/validation";

export const POST = handle(async (request: Request) => {
  const user = await requireUser(request);
  const { question, screen } = parseBody<{ question: string; screen?: AssistantScreen }>(await readJson(request), {
    question: { type: "string", maxLength: LIMITS.queueQuestionMax },
    screen: { type: "enum", values: ASSISTANT_SCREENS, required: false },
  });
  return ok(await answerQueueQuestion(user, question, screen), {
    headers: { "Cache-Control": "private, no-store" },
  });
});
