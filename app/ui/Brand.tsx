import Image from "next/image";
import Link from "next/link";
import styles from "./brand/brand.module.css";

type BrandProps = {
  /** Smaller lockup for the page header. */
  compact?: boolean;
  /** Remove the link wrapper, for use inside another link. */
  static?: boolean;
};

export default function Brand({ compact = false, static: isStatic = false }: BrandProps) {
  const content = (
    <>
      <Image
        className={styles["brand__logo"]}
        src="/logo.png"
        alt=""
        width={compact ? 34 : 40}
        height={compact ? 34 : 40}
        priority
      />
      <span className={styles["brand__wordmark"]}>SmartQueue</span>
    </>
  );

  if (isStatic) {
    return <span className={styles["brand"]}>{content}</span>;
  }

  return (
    <Link
      href="/home"
      className={`${styles["brand"]} ${compact ? styles["brand--compact"] : ""}`}
    >
      {content}
      <span className="sr-only">SmartQueue home</span>
    </Link>
  );
}