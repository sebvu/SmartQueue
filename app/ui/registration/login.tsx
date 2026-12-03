import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./registration.module.css";
import { PASSWORD_MAX, validateEmail } from "./authValidation";
import { AuthApiError, mapFieldErrors, postJson } from "./authApi";
import { useSession } from "@/app/ui/SessionProvider";

interface LoginProps {
  onToggleMode: () => void;
}

type Field = "email" | "password";
const FIELDS = ["email", "password"] as const;

export default function Login({ onToggleMode }: LoginProps) {
  const router = useRouter();
  const { refresh } = useSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    email: false,
    password: false,
  });
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const errors: Record<Field, string> = {
    email: validateEmail(email),
    password: password.length === 0 ? "Please enter a password." : "",
  };

  // Server-reported errors win; they clear as soon as the field is edited.
  const fieldError = (field: Field) =>
    serverFieldErrors[field] || (touched[field] ? errors[field] : "");

  const inputClass = (field: Field) => {
    if (fieldError(field)) {
      return `form-field__input ${styles["registration__input--error"]}`;
    }
    return touched[field]
      ? `form-field__input ${styles["registration__input--valid"]}`
      : "form-field__input";
  };

  const markEdited = (field: Field) => {
    setTouched((t) => ({ ...t, [field]: true }));
    setServerFieldErrors((s) => ({ ...s, [field]: undefined }));
    setServerError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    setServerError("");
    setServerFieldErrors({});

    if (errors.email || errors.password) return;

    setSubmitting(true);
    try {
      // The server sets the session cookie on success.
      await postJson("/api/auth/login", { email: email.trim(), password });
      // Load the new identity before navigating so the session boundary can
      // remount the queue and notification stores for this account.
      await refresh();
      router.push("/user-dashboard");
    } catch (err) {
      if (err instanceof AuthApiError) {
        const { fieldErrors, hasUnmapped } = mapFieldErrors(err.fields, FIELDS);
        setServerFieldErrors(fieldErrors);
        if (hasUnmapped) setServerError(err.message);
      } else {
        setServerError("Login failed. Please try again.");
      }
      setSubmitting(false);
    }
  };

  return (
    <div className={styles["registration__card"]}>
      <h1 className={`${styles["registration__title"]} ${styles["registration__title--context-xl"]}`}>Welcome Back</h1>

      <form
        onSubmit={handleSubmit}
        noValidate
        className={styles["registration__form"]}
      >
        <div className="form-field">
          <label
            className={`form-field__label ${styles["registration__label--context-sm"]} ${styles["registration__required"]}`}
            htmlFor="email"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            className={inputClass("email")}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              markEdited("email");
            }}
            placeholder="you@example.com"
            required
          />
          {fieldError("email") && (
            <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
              {fieldError("email")}
            </span>
          )}
        </div>

        <div className="form-field">
          <label
            className={`form-field__label ${styles["registration__label--context-sm"]} ${styles["registration__required"]}`}
            htmlFor="password"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            className={inputClass("password")}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              markEdited("password");
            }}
            placeholder="••••••••"
            maxLength={PASSWORD_MAX}
            required
          />
          {fieldError("password") && (
            <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
              {fieldError("password")}
            </span>
          )}
        </div>

        {serverError && (
          <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
            {serverError}
          </span>
        )}

        <button
          type="submit"
          className={`button button--primary ${styles["registration__submit"]}`}
          disabled={submitting}
        >
          {submitting ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <p className={`${styles["registration__toggle"]} ${styles["registration__toggle--context-sm"]}`}>
        Don&apos;t have an account?
        <button
          type="button"
          onClick={onToggleMode}
          className={styles["registration__toggle-link"]}
        >
          Sign up
        </button>
      </p>
    </div>
  );
}
