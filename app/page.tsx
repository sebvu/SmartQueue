import styles from "./page.module.css";

export default function Page() {
  /* temporary  */
  return (
    <main className={`page ${styles.page}`}>
      <h1 className={`page__title ${styles.page__title} ${styles["page__title--context-xxl"]}`}>
        empty page on purpose (move along)
      </h1>
    </main>
  );
}
