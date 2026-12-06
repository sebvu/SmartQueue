"use client";

import { useEffect } from "react";

import { useAssistant } from "@/app/lib/AssistantContext";
import AssistantPanel from "@/app/ui/assistant/AssistantPanel";

export default function AssistantPage() {
  const { openPanel } = useAssistant();

  useEffect(() => {
    openPanel("page");
  }, [openPanel]);

  return <AssistantPanel variant="page" />;
}