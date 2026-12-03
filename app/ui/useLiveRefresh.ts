"use client";

import { useEffect, useRef } from "react";

// Background refresh cadence for live queue and notification state.
export const LIVE_REFRESH_INTERVAL_MS = 20_000;

// Collapse the focus + visibilitychange pair into one request on tab return.
const MIN_REFRESH_GAP_MS = 4_000;

/**
 * Re-runs a refresh callback on an interval and when the tab becomes visible
 * or regains focus, so queue position and notifications update without a
 * manual reload. Hidden tabs do not poll, and overlapping runs are skipped.
 */
export function useLiveRefresh(
  refresh: () => void | Promise<void>,
  enabled = true
) {
  const refreshRef = useRef(refresh);
  const runningRef = useRef(false);
  const lastRunRef = useRef(0);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    async function run() {
      if (document.visibilityState !== "visible") return;
      if (runningRef.current) return;

      const now = Date.now();
      if (now - lastRunRef.current < MIN_REFRESH_GAP_MS) return;

      lastRunRef.current = now;
      runningRef.current = true;

      try {
        await refreshRef.current();
      } catch {
        // The refresh callback owns its error state.
      } finally {
        runningRef.current = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void run();
    }

    function handleFocus() {
      void run();
    }

    const interval = window.setInterval(
      () => void run(),
      LIVE_REFRESH_INTERVAL_MS
    );

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [enabled]);
}