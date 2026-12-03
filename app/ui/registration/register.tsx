import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./registration.module.css";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  USERNAME_MAX,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateUsername,
} from "./authValidation";
import { AuthApiError, mapFieldErrors, postJson } from "./authApi";
import { useSession } from "@/app/ui/SessionProvider";

interface RegisterProps {
  onToggleMode: () => void;
}

type Field = "username" | "email" | "password" | "confirm";
type ServerField = Exclude<Field, "confirm">;
const SERVER_FIELDS = ["username", "email", "password"] as const;

export default function Register({ onToggleMode }: RegisterProps) {
  const router = useRouter();
  const { refresh } = useSession();

  const [values, setValues] = useState<Record<Field, string>>({
    username: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    username: false,
    email: false,
    password: false,
    confirm: false,
  });
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Partial<Record<ServerField, string>>
  >({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Confirm field stays disabled until the password itself is valid.
  const passwordError = validatePassword(values.password);
  const confirmDisabled = passwordError.length > 0;

  // Errors are derived from the current values, so changing the password
  // automatically re-checks the confirmation too.
  const errors: Record<Field, string> = {
    username: validateUsername(values.username),
    email: validateEmail(values.email),
    password: passwordError,
    confirm: confirmDisabled
      ? ""
      : validateConfirmPassword(values.confirm, values.password),
  };

  // Server-reported errors win; they clear as soon as the field is edited.
  const fieldError = (field: Field): string => {
    if (field === "confirm") {
      return touched.confirm && !confirmDisabled ? errors.confirm : "";
    }
    return serverFieldErrors[field] || (touched[field] ? errors[field] : "");
  };

  const inputClass = (field: Field) => {
    if (fieldError(field)) {
      return `form-field__input ${styles["registration__input--error"]}`;
    }
    const showValid =
      field === "confirm"
        ? touched.confirm && !confirmDisabled
        : touched[field];
    return showValid
      ? `form-field__input ${styles["registration__input--valid"]}`
      : "form-field__input";
  };

  const handleChange =
    (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [field]: e.target.value }));
      setTouched((t) => ({ ...t, [field]: true }));
      if (field !== "confirm") {
        setServerFieldErrors((s) => ({ ...s, [field]: undefined }));
      }
      setServerError("");
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ username: true, email: true, password: true, confirm: true });
    setServerError("");
    setServerFieldErrors({});

    // Confirm is disabled while the password is invalid, so it must be
    // filled in (and matching) before we accept the form.
    const confirmError = validateConfirmPassword(
      values.confirm,
      values.password,
    );
    if (errors.username || errors.email || errors.password || confirmError) {
      return;
    }

    setSubmitting(true);
    try {
      // On success the server also signs the person in (session cookie).
      await postJson("/api/auth/register", {
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      // Load the new identity before navigating so the session boundary can
      // remount the queue and notification stores for this account.
      await refresh();
      router.push("/user-dashboard");
    } catch (err) {
      if (err instanceof AuthApiError) {
        const { fieldErrors, hasUnmapped } = mapFieldErrors(
          err.fields,
          SERVER_FIELDS,
        );
        setServerFieldErrors(fieldErrors);
        if (hasUnmapped) setServerError(err.message);
      } else {
        setServerError("Sign up failed. Please try again.");
      }
      setSubmitting(false);
    }
  };

  return (
    <div className={styles["registration__card"]}>
      <h1 className={`${styles["registration__title"]} ${styles["registration__title--context-xl"]}`}>Create Account</h1>

      <form
        onSubmit={handleSubmit}
        noValidate
        className={styles["registration__form"]}
      >
        <div className="form-field">
          <label
            className={`form-field__label ${styles["registration__label--context-sm"]} ${styles["registration__required"]}`}
            htmlFor="username"
          >
            Username
          </label>
          <input
            id="username"
            type="text"
            className={inputClass("username")}
            value={values.username}
            onChange={handleChange("username")}
            placeholder="yourname"
            maxLength={USERNAME_MAX}
            required
          />
          {fieldError("username") && (
            <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
              {fieldError("username")}
            </span>
          )}
        </div>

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
            value={values.email}
            onChange={handleChange("email")}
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
            value={values.password}
            onChange={handleChange("password")}
            placeholder="••••••••"
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            required
          />
          {fieldError("password") && (
            <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
              {fieldError("password")}
            </span>
          )}
        </div>

        <div className="form-field">
          <label
            className={`form-field__label ${styles["registration__label--context-sm"]} ${styles["registration__required"]}`}
            htmlFor="password-conf"
          >
            Confirm Password
          </label>
          <input
            id="password-conf"
            type="password"
            className={inputClass("confirm")}
            value={values.confirm}
            onChange={handleChange("confirm")}
            placeholder="••••••••"
            disabled={confirmDisabled}
            required
          />
          {fieldError("confirm") && (
            <span className={`${styles["registration__error"]} ${styles["registration__error--context-xs"]}`} aria-live="polite">
              {fieldError("confirm")}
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
          {submitting ? "Creating account..." : "Sign Up"}
        </button>
      </form>

      <p className={`${styles["registration__toggle"]} ${styles["registration__toggle--context-sm"]}`}>
        Already have an account?
        <button
          type="button"
          onClick={onToggleMode}
          className={styles["registration__toggle-link"]}
        >
          Sign in
        </button>
      </p>
    </div>
  );
}
