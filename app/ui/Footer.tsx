import styles from "./footer/footer.module.css";

export default function Footer() {
  return (
    <footer className={styles["footer"]}>
      <span>
        Background photos by{" "}
        <a
          href="https://unsplash.com/@jplenio"
          target="_blank"
          rel="noreferrer"
        >
          Johannes Plenio
        </a>
      </span>
      <span>
        Colors from{" "}
        <a href="https://catppuccin.com" target="_blank" rel="noreferrer">
          Catppuccin
        </a>
      </span>
    </footer>
  );
}