import { requireUser } from "@/app/lib/server/auth";
import { LIMITS } from "@/app/lib/server/config";
import { handle, ok, readJson } from "@/app/lib/server/http";
import { answerQueueQuestion } from "@/app/lib/server/queueAssistant";
import { parseBody } from "@/app/lib/server/validation";

export const POST = handle(async (request: Request) => {
  const user = requireUser(request);
  const { question } = parseBody<{ question: string }>(await readJson(request), {
    question: { type: "string", maxLength: LIMITS.queueQuestionMax },
  });
  return ok(await answerQueueQuestion(user.userId, question), {
    headers: { "Cache-Control": "private, no-store" },
  });
});
