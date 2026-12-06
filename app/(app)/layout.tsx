import { ensureSession } from "@/app/lib/server/pageAuth";
import { buildSession } from "@/app/lib/server/sessionService";
import { SessionProvider } from "@/app/lib/SessionContext";
import { NotificationProvider } from "@/app/lib/NotificationContext";
import { QueueProvider } from "@/app/lib/QueueContext";
import { AssistantProvider } from "@/app/lib/AssistantContext";
import AppShell from "@/app/ui/AppShell";
import Toast from "@/app/ui/Toast";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await ensureSession();
  const snapshot = await buildSession(user.userId);
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

  return (
    <SessionProvider initial={snapshot}>
      <NotificationProvider>
        <QueueProvider>
          <AssistantProvider aiConfigured={aiConfigured}>
            <Toast />
            <AppShell>{children}</AppShell>
          </AssistantProvider>
        </QueueProvider>
      </NotificationProvider>
    </SessionProvider>
  );
}