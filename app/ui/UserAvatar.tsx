"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiGet } from "@/app/lib/api";
import styles from "./user-avatar/user-avatar.module.css";

type Me = { name?: string };

function initials(name: string | undefined): string {
  const parts = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

export default function UserAvatar() {
  const [name, setName] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;

    apiGet<Me>("/api/auth/me").then((me) => {
      if (!cancelled && me?.name) setName(me.name);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const label = initials(name);

  return (
    <Link href="/profile" className={styles["user-avatar"]} aria-label="Your profile">
      {label ? (
        <span aria-hidden="true">{label}</span>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5Z"
            fill="currentColor"
          />
        </svg>
      )}
    </Link>
  );
}