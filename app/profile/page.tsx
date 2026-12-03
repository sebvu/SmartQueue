"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/app/lib/api";
import { apiErrorMessage } from "@/app/ui/apiError";
import { useSession } from "@/app/ui/SessionProvider";
import styles from "@/app/ui/profile/profile.module.css";

type ProfileStatus = "loading" | "ready" | "signed-out" | "error";
type ManagedStatus = "idle" | "loading" | "ready" | "error";
type SaveState = "idle" | "saving" | "saved";
type FormField = "fullName" | "phone" | "preferences";
type FieldErrors = Partial<Record<FormField, string>>;

type ProfileResponse = {
  userId: string;
  fullName: string | null;
  email: string;
  phone: string | null;
  preferences: Record<string, unknown> | null;
};

type FormValues = {
  fullName: string;
  phone: string;
  preferences: string;
};

type ManagedQueue = {
  queueId: string;
  orgId: string;
  name: string;
  isOpen: boolean;
};

type ProfileSaveResult = {
  ok: boolean;
  status: number;
  data: ProfileResponse | null;
  message: string | null;
  fields: FieldErrors;
};

const MAX_FULL_NAME = 100;
const MAX_PHONE = 30;
const MAX_PREFERENCES = 1000;

function emptyForm(values?: ProfileResponse | null): FormValues {
  return {
    fullName: values?.fullName ?? "",
    phone: values?.phone ?? "",
    preferences: values?.preferences
      ? JSON.stringify(values.preferences, null, 2)
      : "",
  };
}

// Mirrors the server rules in app/api/me/profile/route.ts without editing it.
function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  const fullName = values.fullName.trim();
  const phone = values.phone.trim();
  const preferences = values.preferences.trim();

  if (fullName.length > MAX_FULL_NAME) {
    errors.fullName = `Full name must be at most ${MAX_FULL_NAME} characters.`;
  }
  if (phone.length > MAX_PHONE) {
    errors.phone = `Phone must be at most ${MAX_PHONE} characters.`;
  }

  if (preferences) {
    try {
      const parsed = JSON.parse(preferences) as unknown;
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        errors.preferences = "Preferences must be a JSON object.";
      } else if (JSON.stringify(parsed).length > MAX_PREFERENCES) {
        errors.preferences = `Preferences must be at most ${MAX_PREFERENCES} characters as JSON.`;
      }
    } catch {
      errors.preferences = "Preferences must be valid JSON.";
    }
  }

  return errors;
}

// Like apiRequest, but also returns the server's per-field validation errors.
async function saveProfile(body: Record<string, unknown>): Promise<ProfileSaveResult> {
  try {
    const res = await fetch("/api/me/profile", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: ProfileResponse;
      error?: { message?: string; fields?: FieldErrors };
    };
    return {
      ok: res.ok,
      status: res.status,
      data: json.data ?? null,
      message: json.error?.message ?? null,
      fields: json.error?.fields ?? {},
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      message: "Could not reach the server.",
      fields: {},
    };
  }
}

export default function Page() {
  const router = useRouter();
  const { role, logout } = useSession();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [status, setStatus] = useState<ProfileStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const [managedQueues, setManagedQueues] = useState<ManagedQueue[]>([]);
  const [managedStatus, setManagedStatus] = useState<ManagedStatus>("idle");
  const [managedErrorMessage, setManagedErrorMessage] = useState<string | null>(null);
  const [managedReloadKey, setManagedReloadKey] = useState(0);

  const [values, setValues] = useState<FormValues>(emptyForm());
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FormField, boolean>>>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  const retryManaged = useCallback(() => {
    setManagedReloadKey((key) => key + 1);
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    // The session store clears the user, which remounts queue/notification
    // state through SessionBoundary before we send the user to sign in.
    await logout();
    router.replace("/registration");
  };

  // The account role is the only management signal /api/auth/me exposes. The
  // queue list is active-only because /api/queues hides deactivated queues.
  useEffect(() => {
    if (role !== "ADMIN") return;

    let cancelled = false;

    async function loadManagedQueues() {
      setManagedStatus("loading");
      setManagedErrorMessage(null);
      const result = await apiRequest<ManagedQueue[]>("/api/queues", "GET");
      if (cancelled) return;

      if (!result.ok || !result.data) {
        setManagedErrorMessage(
          apiErrorMessage(result, "Could not load the queues you can manage.", {
            401: "Your session expired. Sign in again to see manageable queues.",
            403: "You do not have permission to view manageable queues.",
          }),
        );
        setManagedStatus("error");
        return;
      }

      setManagedQueues(result.data);
      setManagedStatus("ready");
    }

    void loadManagedQueues();

    return () => {
      cancelled = true;
    };
  }, [role, managedReloadKey]);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setStatus("loading");
      setErrorMessage(null);

      const result = await apiRequest<ProfileResponse>("/api/me/profile", "GET");

      if (cancelled) return;

      // A 401 means the session expired, which is different from a real
      // failure and should not leave stale account details on screen.
      if (result.status === 401) {
        setStatus("signed-out");
        return;
      }

      if (!result.ok || !result.data) {
        setErrorMessage(
          apiErrorMessage(result, "Could not load your profile. Please try again."),
        );
        setStatus("error");
        return;
      }

      setProfile(result.data);
      setValues(emptyForm(result.data));
      setStatus("ready");
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const change =
    (field: FormField) =>
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement
      >
    ) => {
      const value = event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setTouched((current) => ({ ...current, [field]: true }));
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
      setSaveState("idle");
      setSaveMessage(null);
    };

  const blur = (field: FormField) => () => {
    setTouched((current) => ({ ...current, [field]: true }));
  };

  const fieldError = (field: FormField) =>
    fieldErrors[field] ??
    (touched[field] ? validate(values)[field] : undefined);

  const inputClass = (field: FormField) =>
    fieldError(field)
      ? `form-field__input ${styles["profile__input--error"]}`
      : "form-field__input";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ fullName: true, phone: true, preferences: true });
    setFieldErrors({});
    setSaveMessage(null);

    const errors = validate(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSaveState("idle");
      return;
    }

    const fullName = values.fullName.trim();
    const phone = values.phone.trim();
    const preferences = values.preferences.trim();

    const body: Record<string, unknown> = {};
    if (fullName) body.fullName = fullName;
    if (phone) body.phone = phone;
    if (preferences) body.preferences = JSON.parse(preferences) as unknown;

    setSaveState("saving");
    const result = await saveProfile(body);

    if (result.status === 401) {
      setStatus("signed-out");
      return;
    }

    if (!result.ok || !result.data) {
      setFieldErrors(result.fields);
      setSaveMessage(
        apiErrorMessage(result, "Could not save your profile. Please try again."),
      );
      setSaveState("idle");
      return;
    }

    setProfile(result.data);
    setValues(emptyForm(result.data));
    setTouched({});
    setFieldErrors({});
    setSaveState("saved");
    setSaveMessage("Profile saved.");
  };

  const manageableOrgs = Array.from(
    managedQueues.reduce((groups, queue) => {
      const existing = groups.get(queue.orgId);
      if (existing) {
        existing.push(queue);
      } else {
        groups.set(queue.orgId, [queue]);
      }
      return groups;
    }, new Map<string, ManagedQueue[]>())
  );

  return (
    <main className={`page ${styles.profile}`}>
      <header className="page__header">
        <h1
          className={`page__title ${styles["profile__title"]} ${styles["profile__title--context-xl"]}`}
        >
          Profile Page (unstyled)
        </h1>
      </header>

      {status === "error" && (
        <div className={styles["profile__error-banner"]} role="alert">
          <p
            className={`${styles["profile__error-text"]} ${styles["profile__error-text--context-sm"]}`}
          >
            {errorMessage ?? "Your profile could not be loaded."}
          </p>
          <button
            type="button"
            className="button button--secondary"
            onClick={retry}
          >
            Try again
          </button>
        </div>
      )}

      {status === "loading" ? (
        <section className="card" aria-busy="true">
          <div
            className={styles["profile__skeleton"]}
            role="status"
            aria-live="polite"
          >
            <span
              className={`${styles["profile__skeleton-line"]} ${styles["profile__skeleton-line--short"]}`}
              aria-hidden="true"
            />
            <span
              className={styles["profile__skeleton-line"]}
              aria-hidden="true"
            />
            <span
              className={`${styles["profile__skeleton-line"]} ${styles["profile__skeleton-line--wide"]}`}
              aria-hidden="true"
            />
            <span className={styles["profile__sr-only"]}>
              Loading your profile...
            </span>
          </div>
        </section>
      ) : status === "signed-out" ? (
        <section className={`empty-state ${styles["profile__empty"]}`}>
          <h2
            className={`${styles["profile__empty-title"]} ${styles["profile__empty-title--context-md"]}`}
          >
            You&apos;re signed out
          </h2>
          <p
            className={`${styles["profile__empty-text"]} ${styles["profile__empty-text--context-sm"]}`}
          >
            Sign in to see your account details.
          </p>
          <Link
            href="/registration"
            className={`button button--primary ${styles["profile__empty-link"]}`}
          >
            Sign in
          </Link>
        </section>
      ) : status === "error" ? (
        <section className={`empty-state ${styles["profile__empty"]}`}>
          <h2
            className={`${styles["profile__empty-title"]} ${styles["profile__empty-title--context-md"]}`}
          >
            Couldn&apos;t load your profile
          </h2>
          <p
            className={`${styles["profile__empty-text"]} ${styles["profile__empty-text--context-sm"]}`}
          >
            Your details reappear once the connection is back.
          </p>
        </section>
      ) : (
        <>
          <section className="card" aria-labelledby="profile-details-heading">
            <h2
              id="profile-details-heading"
              className={`${styles["profile__heading"]} ${styles["profile__heading--context-md"]}`}
            >
              Account details
            </h2>

            <dl className={styles["profile__details"]}>
              <div className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>Full name</dt>
                <dd
                  className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
                  title={profile?.fullName || "Not set"}
                >
                  {profile?.fullName || "Not set"}
                </dd>
              </div>
              <div className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>Email</dt>
                <dd
                  className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]} ${styles["profile__value--readonly"]}`}
                >
                  <span title={profile?.email || "Not set"}>{profile?.email || "Not set"}</span>
                  <span className="badge badge--neutral">Read-only</span>
                </dd>
              </div>
              <div className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>Phone</dt>
                <dd
                  className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
                  title={profile?.phone || "Not set"}
                >
                  {profile?.phone || "Not set"}
                </dd>
              </div>
              <div className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>Preferences</dt>
                <dd
                  className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
                  title={profile?.preferences ? JSON.stringify(profile.preferences) : "Not set"}
                >
                  {profile?.preferences
                    ? JSON.stringify(profile.preferences)
                    : "Not set"}
                </dd>
              </div>
              <div className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>Account role</dt>
                <dd
                  className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
                >
                  <span
                    className={
                      role === "ADMIN"
                        ? "badge badge--success"
                        : "badge badge--neutral"
                    }
                  >
                    {role === "ADMIN" ? "Administrator" : "User"}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="card" aria-labelledby="profile-access-heading">
            <h2
              id="profile-access-heading"
              className={`${styles["profile__heading"]} ${styles["profile__heading--context-md"]}`}
            >
              Account access
            </h2>

            {role === "ADMIN" ? (
              <>
                <p
                  className={`${styles["profile__hint"]} ${styles["profile__hint--context-sm"]}`}
                >
                  Administrators can manage every active queue, grouped by
                  organization.
                </p>

                {managedStatus === "loading" ? (
                  <div className={styles["profile__skeleton"]} role="status" aria-live="polite">
                    <span
                      className={`${styles["profile__skeleton-line"]} ${styles["profile__skeleton-line--short"]}`}
                      aria-hidden="true"
                    />
                    <span
                      className={styles["profile__skeleton-line"]}
                      aria-hidden="true"
                    />
                    <span className={styles["profile__sr-only"]}>
                      Loading manageable queues...
                    </span>
                  </div>
                ) : managedStatus === "error" ? (
                  <div className={styles["profile__admin-error"]} role="alert">
                    <p
                      className={`${styles["profile__error-text"]} ${styles["profile__error-text--context-sm"]}`}
                    >
                      {managedErrorMessage ?? "Could not load the queues you can manage."}
                    </p>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={retryManaged}
                    >
                      Try again
                    </button>
                  </div>
                ) : managedStatus === "ready" && manageableOrgs.length === 0 ? (
                  <p
                    className={`${styles["profile__hint"]} ${styles["profile__hint--context-sm"]}`}
                  >
                    No active queues are available to manage yet.
                  </p>
                ) : managedStatus === "ready" ? (
                  <ul className={styles["profile__org-list"]}>
                    {manageableOrgs.map(([orgId, queues]) => (
                      <li key={orgId} className={styles["profile__org"]}>
                        <h3
                          className={`${styles["profile__org-title"]} ${styles["profile__org-title--context-sm"]}`}
                          title={`Organization ${orgId}`}
                        >
                          Organization <code>{orgId}</code>
                        </h3>
                        <ul className={styles["profile__queue-list"]}>
                          {queues.map((queue) => (
                            <li
                              key={queue.queueId}
                              className={`${styles["profile__queue"]} ${styles["profile__queue--context-sm"]}`}
                            >
                              <span className={styles["profile__queue-name"]} title={queue.name}>{queue.name}</span>
                              <span
                                className={
                                  queue.isOpen
                                    ? "badge badge--success"
                                    : "badge badge--warning"
                                }
                              >
                                {queue.isOpen ? "Open" : "Closed"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className={styles["profile__actions"]}>
                  <Link
                    href="/admin-dashboard"
                    className={`button button--secondary ${styles["profile__admin-link"]}`}
                  >
                    Open admin dashboard
                  </Link>
                </div>
              </>
            ) : (
              <p
                className={`${styles["profile__hint"]} ${styles["profile__hint--context-sm"]}`}
              >
                This is a standard user account. Queue management appears here
                for administrators.
              </p>
            )}
          </section>

          <section className="card" aria-labelledby="profile-edit-heading">
            <h2
              id="profile-edit-heading"
              className={`${styles["profile__heading"]} ${styles["profile__heading--context-md"]}`}
            >
              Edit profile
            </h2>
            <p
              className={`${styles["profile__hint"]} ${styles["profile__hint--context-sm"]}`}
            >
              Leave a field blank to keep its current value. Email is read-only
              until an email-change endpoint exists.
            </p>

            <form className={styles["profile__form"]} onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label className="form-field__label" htmlFor="profile-email">
                  Email
                </label>
                <input
                  id="profile-email"
                  className={`form-field__input ${styles["profile__input--readonly"]}`}
                  type="email"
                  value={profile?.email ?? ""}
                  readOnly
                  autoComplete="email"
                  aria-describedby="profile-email-hint"
                />
                <p
                  id="profile-email-hint"
                  className={`form-field__hint ${styles["profile__hint--context-sm"]}`}
                >
                  Read-only. Email changes need an email-change endpoint.
                </p>
              </div>

              <div className="form-field">
                <label
                  className="form-field__label"
                  htmlFor="profile-full-name"
                >
                  Full name
                </label>
                <input
                  id="profile-full-name"
                  className={inputClass("fullName")}
                  type="text"
                  value={values.fullName}
                  onChange={change("fullName")}
                  onBlur={blur("fullName")}
                  maxLength={MAX_FULL_NAME}
                  autoComplete="name"
                  aria-invalid={Boolean(fieldError("fullName"))}
                  aria-describedby={
                    fieldError("fullName") ? "profile-full-name-error" : undefined
                  }
                />
                {fieldError("fullName") && (
                  <p
                    id="profile-full-name-error"
                    className={`form-field__error ${styles["profile__field-error--context-sm"]}`}
                  >
                    {fieldError("fullName")}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label className="form-field__label" htmlFor="profile-phone">
                  Phone
                </label>
                <input
                  id="profile-phone"
                  className={inputClass("phone")}
                  type="tel"
                  value={values.phone}
                  onChange={change("phone")}
                  onBlur={blur("phone")}
                  maxLength={MAX_PHONE}
                  autoComplete="tel"
                  aria-invalid={Boolean(fieldError("phone"))}
                  aria-describedby={
                    fieldError("phone") ? "profile-phone-error" : undefined
                  }
                />
                {fieldError("phone") && (
                  <p
                    id="profile-phone-error"
                    className={`form-field__error ${styles["profile__field-error--context-sm"]}`}
                  >
                    {fieldError("phone")}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label
                  className="form-field__label"
                  htmlFor="profile-preferences"
                >
                  Preferences (JSON object)
                </label>
                <textarea
                  id="profile-preferences"
                  className={`${inputClass("preferences")} ${styles["profile__textarea"]}`}
                  value={values.preferences}
                  onChange={change("preferences")}
                  onBlur={blur("preferences")}
                  rows={5}
                  spellCheck={false}
                  placeholder='{ "emailAlerts": true }'
                  aria-invalid={Boolean(fieldError("preferences"))}
                  aria-describedby={
                    fieldError("preferences")
                      ? "profile-preferences-error"
                      : "profile-preferences-hint"
                  }
                />
                {fieldError("preferences") ? (
                  <p
                    id="profile-preferences-error"
                    className={`form-field__error ${styles["profile__field-error--context-sm"]}`}
                  >
                    {fieldError("preferences")}
                  </p>
                ) : (
                  <p
                    id="profile-preferences-hint"
                    className={`form-field__hint ${styles["profile__hint--context-sm"]}`}
                  >
                    Stored as a JSON object, up to {MAX_PREFERENCES} characters.
                  </p>
                )}
              </div>

              {saveMessage && (
                <p
                  className={
                    saveState === "saved"
                      ? `${styles["profile__save-status"]} ${styles["profile__save-status--success"]} ${styles["profile__save-status--context-sm"]}`
                      : `${styles["profile__save-status"]} ${styles["profile__save-status--error"]} ${styles["profile__save-status--context-sm"]}`
                  }
                  role={saveState === "saved" ? "status" : "alert"}
                >
                  {saveMessage}
                </p>
              )}

              <div className={styles["profile__actions"]}>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={saveState === "saving"}
                >
                  {saveState === "saving" ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>

          <section className="card" aria-labelledby="profile-actions-heading">
            <h2
              id="profile-actions-heading"
              className={`${styles["profile__heading"]} ${styles["profile__heading--context-md"]}`}
            >
              Account actions
            </h2>
            <p
              className={`${styles["profile__hint"]} ${styles["profile__hint--context-sm"]}`}
            >
              Adjust the app appearance in Settings, or sign out of this device.
            </p>
            <div className={styles["profile__actions"]}>
              <Link
                href="/settings"
                className={`button button--secondary ${styles["profile__action-link"]}`}
              >
                Open Settings
              </Link>
              <button
                type="button"
                className="button button--danger"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
