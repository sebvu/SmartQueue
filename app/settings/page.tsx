import ThemeToggle from "@/app/ui/ThemeToggle";
import styles from "@/app/ui/settings/settings.module.css";

export default function SettingsPage() {
  return (
    <main className="page">
      <header className="page__header">
        <h1 className={`page__title ${styles.settings__title} ${styles["settings__title--context-xl"]}`}>
          Settings
        </h1>
        <p className={`page__subtitle ${styles.settings__subtitle} ${styles["settings__subtitle--context-sm"]}`}>
          Manage how SmartQueue looks and feels.
        </p>
      </header>

      <section className={`card ${styles.settings__card}`} aria-labelledby="appearance-heading">
        <div className="card__header">
          <h2
            id="appearance-heading"
            className={`card__title ${styles.settings__heading} ${styles["settings__heading--context-md"]}`}
          >
            Appearance
          </h2>
        </div>
        <div className={`card__body ${styles.settings__row}`}>
          <p className={`${styles.settings__hint} ${styles["settings__hint--context-sm"]}`}>
            Choose a light or dark appearance.
          </p>
          <ThemeToggle />
        </div>
      </section>
    </main>
  );
}