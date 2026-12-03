"use client";

import type { ReactNode } from "react";
import { NotificationProvider } from "@/app/lib/NotificationContext";
import { QueueProvider } from "@/app/lib/QueueContext";
import { useSession } from "@/app/ui/SessionProvider";
import Toast from "@/app/ui/Toast";

// The queue and notification providers keep their data in local state. Keying
// them by the signed-in account remounts them whenever the session changes, so
// one account's queue, notification, and toast state never leak into another's.
export default function SessionBoundary({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const identity = loading ? "loading" : user?.userId ?? "signed-out";

  return (
    <NotificationProvider key={identity}>
      <QueueProvider>{children}</QueueProvider>
      <Toast />
    </NotificationProvider>
  );
}