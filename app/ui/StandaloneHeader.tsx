import Brand from "./Brand";
import ThemeToggle from "./ThemeToggle";
import styles from "./standalone-header/standalone-header.module.css";

export default function StandaloneHeader() {
  return (
    <header className={styles["standalone-header"]}>
      <Brand compact />
      <ThemeToggle />
    </header>
  );
}