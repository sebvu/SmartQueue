import { ensureSession } from "@/app/lib/server/pageAuth";
import { buildSession } from "@/app/lib/server/sessionService";
import { SessionProvider } from "@/app/lib/SessionContext";
import { NotificationProvider } from "@/app/lib/NotificationContext";
import { QueueProvider } from "@/app/lib/QueueContext";
import AppShell from "@/app/ui/AppShell";
import Toast from "@/app/ui/Toast";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await ensureSession();
  const snapshot = await buildSession(user.userId);

  return (
    <SessionProvider initial={snapshot}>
      <NotificationProvider>
        <QueueProvider>
          <Toast />
          <AppShell>{children}</AppShell>
        </QueueProvider>
      </NotificationProvider>
    </SessionProvider>
  );
}