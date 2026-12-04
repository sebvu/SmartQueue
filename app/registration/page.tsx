"use client";

import { useState } from "react";
import Login from "@/app/ui/registration/login";
import Register from "@/app/ui/registration/register";
import StandaloneHeader from "@/app/ui/StandaloneHeader";
import styles from "@/app/ui/registration/registration.module.css";

export default function RegistrationPage() {
  // Toggle between 'login' and 'register'
  const [mode, setMode] = useState<"login" | "register">("login");

  const toggleMode = () => {
    setMode((prev) => (prev === "login" ? "register" : "login"));
  };

  return (
    <>
      <StandaloneHeader />

      <main className={styles["registration"]}>
        {mode === "login" ? (
          <Login onToggleMode={toggleMode} />
        ) : (
          <Register onToggleMode={toggleMode} />
        )}
      </main>
    </>
  );
}