"use client";

import type { ReactNode } from "react";
import { NotificationProvider } from "@/app/ui/NotificationProvider";
import { QueueProvider } from "@/app/lib/QueueContext";
import { useSession } from "@/app/ui/SessionProvider";
import Toast from "@/app/ui/Toast";

// The queue and notification providers keep their data in local state. Keying
// them by the signed-in account and session version remounts them whenever the
// session changes or is refreshed, so one account's queue, notification, and
// toast state never leak into another's.
export default function SessionBoundary({ children }: { children: ReactNode }) {
  const { user, sessionVersion } = useSession();
  const identity = `${user?.userId ?? "signed-out"}:${sessionVersion}`;

  return (
    <NotificationProvider key={identity}>
      <QueueProvider>{children}</QueueProvider>
      <Toast />
    </NotificationProvider>
  );
}