import type { Metadata } from "next";
import { LIMITS } from "@/app/lib/server/config";
import QueueAssistant from "@/app/ui/queue-assistant/QueueAssistant";

export const metadata: Metadata = { title: "Queue assistant" };

export default function Page() {
  return (
    <QueueAssistant
      maxLength={LIMITS.queueQuestionMax}
      aiConfigured={Boolean(process.env.GEMINI_API_KEY?.trim())}
    />
  );
}
