import type { AuthMode } from "@/app/lib/authMode";
import Login from "@/app/ui/registration/login";
import Register from "@/app/ui/registration/register";
import styles from "@/app/ui/registration/registration.module.css";

export default function RegistrationForm({
  mode,
  next,
}: {
  mode: AuthMode;
  next: string;
}) {
  // The URL owns the mode so refresh, Back and shared links keep the same form.
  const otherMode = mode === "login" ? "register" : "login";
  const toggleHref = `/registration?mode=${otherMode}&next=${encodeURIComponent(next)}`;

  return (
    <main className={styles["registration"]}>
      {mode === "login" ? (
        <Login toggleHref={toggleHref} next={next} />
      ) : (
        <Register toggleHref={toggleHref} next={next} />
      )}
    </main>
  );
}